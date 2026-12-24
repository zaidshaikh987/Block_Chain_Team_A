import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AnchorStatus } from '@prisma/client';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../prisma/prisma.service';
import { buildMerkleTree, computeLeafHash, sortMerkleWindow } from '../ledger/merkle';
import { ANCHOR_TRANSPORT, AnchorTransport } from './anchor-transport';

const MAX_ANCHOR_ATTEMPTS = 5;

@Injectable()
export class AnchoringService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AnchoringService.name);
  private timer: NodeJS.Timeout | null = null;
  private inFlight: Promise<unknown> | null = null;
  private shuttingDown = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    @Inject(ANCHOR_TRANSPORT) private readonly transport: AnchorTransport,
  ) {}

  onModuleInit(): void {
    if (this.config.openApiGen || this.config.isTest || !this.config.anchorEnabled) {
      return;
    }
    this.timer = setInterval(() => {
      void this.triggerScheduledRun();
    }, this.config.anchorIntervalMs);
    this.timer.unref();
    this.logger.log(
      `Anchoring scheduler started (mode=${this.config.chainMode}, intervalMs=${this.config.anchorIntervalMs})`,
    );
  }

  async onModuleDestroy(): Promise<void> {
    this.shuttingDown = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.inFlight) {
      await this.inFlight.catch(() => undefined);
    }
    if (!this.config.openApiGen && !this.config.isTest && this.config.anchorEnabled) {
      try {
        await this.anchorPendingEntries(0);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Final shutdown anchor drain failed: ${msg}`);
      }
    }
  }

  private async triggerScheduledRun(): Promise<void> {
    if (this.shuttingDown || this.inFlight) {
      return;
    }
    try {
      await this.anchorPendingEntries();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Scheduled anchor cycle failed: ${msg}`);
    }
  }

  async anchorPendingEntries(backoffBaseMs = 250) {
    if (this.inFlight) {
      return this.inFlight;
    }
    const run = this.executeAnchorWindow(backoffBaseMs);
    this.inFlight = run;
    try {
      return await run;
    } finally {
      this.inFlight = null;
    }
  }

  private async executeAnchorWindow(backoffBaseMs: number) {
    const unanchored = await this.prisma.ledgerEntry.findMany({
      where: { anchorId: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: { event: { select: { seq: true } } },
    });

    if (unanchored.length < this.config.anchorMinEvents) {
      return null;
    }

    const sorted = sortMerkleWindow(
      unanchored.map((entry) => ({
        id: entry.id,
        eventId: entry.eventId,
        batchId: entry.batchId,
        seq: entry.event.seq,
        payloadHash: entry.payloadHash,
      })),
    );

    const leaves = sorted.map((item) => computeLeafHash(item.seq, item.payloadHash));
    const tree = buildMerkleTree(leaves);

    const anchor = await this.prisma.anchor.create({
      data: {
        merkleRoot: tree.rootHex,
        eventCount: sorted.length,
        status: AnchorStatus.PENDING,
        chainId: this.transport.chainId,
        contractAddr: this.transport.contractAddr,
        attempts: 0,
      },
    });

    let lastError = '';
    for (let attempt = 1; attempt <= MAX_ANCHOR_ATTEMPTS; attempt += 1) {
      await this.prisma.anchor.update({
        where: { id: anchor.id },
        data: { attempts: attempt },
      });

      try {
        const result = await this.transport.submitAnchor(tree.rootHex, sorted.length);
        const entryIds = sorted.map((item) => item.id);
        const eventIds = sorted.map((item) => item.eventId);

        const finalized = await this.prisma.$transaction(async (tx) => {
          const updatedAnchor = await tx.anchor.update({
            where: { id: anchor.id },
            data: {
              status: AnchorStatus.ANCHORED,
              txHash: result.txHash,
              blockNumber: result.blockNumber,
              chainId: result.chainId,
              contractAddr: result.contractAddr,
              anchoredAt: result.anchoredAt,
              lastError: null,
            },
          });

          await tx.ledgerEntry.updateMany({
            where: { id: { in: entryIds }, anchorId: null },
            data: { anchorId: updatedAnchor.id },
          });

          await tx.custodyEvent.updateMany({
            where: { id: { in: eventIds }, merkleRoot: null },
            data: { merkleRoot: tree.rootHex },
          });

          return updatedAnchor;
        });

        this.logger.log(
          `Anchored ${sorted.length} ledger entries: root=${tree.rootHex} tx=${finalized.txHash}`,
        );
        return finalized;
      } catch (err: unknown) {
        lastError = err instanceof Error ? err.message : String(err);
        await this.prisma.anchor.update({
          where: { id: anchor.id },
          data: { lastError },
        });
        if (attempt < MAX_ANCHOR_ATTEMPTS && backoffBaseMs > 0) {
          const delayMs = Math.min(backoffBaseMs * 2 ** (attempt - 1), 10_000);
          await sleep(delayMs);
        }
      }
    }

    const failed = await this.prisma.anchor.update({
      where: { id: anchor.id },
      data: {
        status: AnchorStatus.FAILED,
        lastError,
      },
    });
    this.logger.error(
      `Anchor ${anchor.id} marked FAILED after ${MAX_ANCHOR_ATTEMPTS} attempts; entries remain queued: ${lastError}`,
    );
    return failed;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
