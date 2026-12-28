import { Inject, Injectable } from '@nestjs/common';
import { BatchStatus, CustodyEventType, Prisma, Role } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import { AuthenticatedUser } from '../../common/types/auth-user';
import { buildPaginationMeta } from '../../common/utils/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { ANCHOR_TRANSPORT, AnchorTransport } from '../anchoring/anchor-transport';
import { ListLedgerEventsQuery } from './dto/ledger.dto';
import {
  ChainVerificationResult,
  computeEventHash,
  GENESIS_PREV_HASH,
  verifyHashChain,
} from './hash-chain';
import {
  buildMerkleTree,
  computeLeafHash,
  sortMerkleWindow,
  verifyMerkleProof,
} from './merkle';

export interface AppendEventInput {
  batchId: string;
  type: CustodyEventType;
  actorUserId: string;
  actorOrgId: string;
  fromStatus: BatchStatus | null;
  toStatus: BatchStatus | null;
  locationText?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  metadata?: Record<string, unknown> | null;
  occurredAt?: Date;
}

@Injectable()
export class LedgerService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ANCHOR_TRANSPORT) private readonly anchorTransport: AnchorTransport,
  ) {}

  async appendEventTx(tx: Prisma.TransactionClient, input: AppendEventInput) {
    const lastEvent = await tx.custodyEvent.findFirst({
      where: { batchId: input.batchId },
      orderBy: { seq: 'desc' },
      select: { seq: true, hash: true },
    });

    const seq = (lastEvent?.seq ?? 0) + 1;
    const prevHash = lastEvent?.hash ?? GENESIS_PREV_HASH;
    const occurredAt = input.occurredAt ?? new Date();
    const locationText = input.locationText ?? null;
    const latitude = input.latitude ?? null;
    const longitude = input.longitude ?? null;
    const metadata = input.metadata ?? null;

    const hash = computeEventHash(prevHash, {
      batchId: input.batchId,
      seq,
      type: input.type,
      actorUserId: input.actorUserId,
      actorOrgId: input.actorOrgId,
      fromStatus: input.fromStatus,
      toStatus: input.toStatus,
      locationText,
      latitude,
      longitude,
      metadata,
      occurredAt,
    });

    const event = await tx.custodyEvent.create({
      data: {
        batchId: input.batchId,
        type: input.type,
        actorUserId: input.actorUserId,
        actorOrgId: input.actorOrgId,
        fromStatus: input.fromStatus,
        toStatus: input.toStatus,
        locationText,
        latitude,
        longitude,
        metadata: metadata !== null ? (metadata as Prisma.InputJsonValue) : Prisma.JsonNull,
        seq,
        hash,
        prevHash,
        occurredAt,
      },
    });

    const ledgerEntry = await tx.ledgerEntry.create({
      data: {
        eventId: event.id,
        batchId: input.batchId,
        payloadHash: hash,
        leafIndex: seq - 1,
      },
    });

    return { event, ledgerEntry };
  }

  async listEvents(query: ListLedgerEventsQuery, user: AuthenticatedUser) {
    const where: Prisma.LedgerEntryWhereInput = {};
    if (query.batchId) {
      await this.assertBatchAccess(query.batchId, user);
      where.batchId = query.batchId;
    } else if (user.role !== Role.ADMIN) {
      where.event = {
        batch: {
          OR: [
            { currentHolderId: user.orgId ?? '' },
            { product: { manufacturerId: user.orgId ?? '' } },
            { events: { some: { actorOrgId: user.orgId ?? '' } } },
          ],
        },
      };
    }

    const skip = (query.page - 1) * query.limit;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.ledgerEntry.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: query.limit,
        include: {
          event: {
            select: {
              id: true,
              type: true,
              seq: true,
              prevHash: true,
              hash: true,
              merkleRoot: true,
              occurredAt: true,
              actorOrgId: true,
            },
          },
          anchor: {
            select: {
              id: true,
              status: true,
              merkleRoot: true,
              txHash: true,
              blockNumber: true,
              chainId: true,
              anchoredAt: true,
            },
          },
        },
      }),
      this.prisma.ledgerEntry.count({ where }),
    ]);

    return {
      data: rows,
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async verifyBatch(batchId: string, user: AuthenticatedUser): Promise<ChainVerificationResult> {
    await this.assertBatchAccess(batchId, user);

    const events = await this.prisma.custodyEvent.findMany({
      where: { batchId },
      orderBy: { seq: 'asc' },
      include: {
        ledgerEntry: {
          select: { payloadHash: true },
        },
      },
    });

    const chainResult = verifyHashChain(events);
    if (!chainResult.valid) {
      return chainResult;
    }

    for (const event of events) {
      if (!event.ledgerEntry || event.ledgerEntry.payloadHash !== event.hash) {
        return {
          valid: false,
          checkedEvents: event.seq - 1,
          brokenAtSeq: event.seq,
          reason: 'Ledger entry payloadHash mismatch or missing ledger entry',
        };
      }
    }

    return chainResult;
  }

  async getBatchProof(batchId: string, user: AuthenticatedUser) {
    await this.assertBatchAccess(batchId, user);

    const targetEntry = await this.prisma.ledgerEntry.findFirst({
      where: {
        batchId,
        anchorId: { not: null },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        event: { select: { seq: true } },
        anchor: true,
      },
    });

    if (!targetEntry || !targetEntry.anchor || !targetEntry.anchorId) {
      return {
        batchId,
        anchored: false,
        anchorId: null,
        eventId: null,
        seq: null,
        payloadHash: null,
        leafHash: null,
        leafIndex: null,
        merkleRoot: null,
        proof: [] as string[],
        verifiedLocally: false,
        txHash: null,
        blockNumber: null,
        chainId: null,
        contractAddr: null,
        polygonScanUrl: null,
        anchoredAt: null,
      };
    }

    const windowEntries = await this.prisma.ledgerEntry.findMany({
      where: { anchorId: targetEntry.anchorId },
      include: {
        event: { select: { seq: true } },
      },
    });

    const sorted = sortMerkleWindow(
      windowEntries.map((entry) => ({
        id: entry.id,
        eventId: entry.eventId,
        batchId: entry.batchId,
        seq: entry.event.seq,
        payloadHash: entry.payloadHash,
      })),
    );

    const leaves = sorted.map((item) => computeLeafHash(item.seq, item.payloadHash));
    const tree = buildMerkleTree(leaves);
    const leafIndex = sorted.findIndex((item) => item.id === targetEntry.id);
    const leafHash = leaves[leafIndex];
    const proof = tree.proofs[leafIndex];
    const expectedRoot = Buffer.from(targetEntry.anchor.merkleRoot.replace(/^0x/i, ''), 'hex');
    const verifiedLocally = verifyMerkleProof(leafHash, proof, expectedRoot);

    return {
      batchId,
      anchored: true,
      anchorId: targetEntry.anchor.id,
      eventId: targetEntry.eventId,
      seq: targetEntry.event.seq,
      payloadHash: targetEntry.payloadHash,
      leafHash: `0x${leafHash.toString('hex')}`,
      leafIndex,
      merkleRoot: `0x${targetEntry.anchor.merkleRoot.replace(/^0x/i, '')}`,
      proof: proof.map((node) => `0x${node.toString('hex')}`),
      verifiedLocally,
      txHash: targetEntry.anchor.txHash,
      blockNumber: targetEntry.anchor.blockNumber,
      chainId: targetEntry.anchor.chainId,
      contractAddr: targetEntry.anchor.contractAddr,
      polygonScanUrl:
        targetEntry.anchor.chainId === this.anchorTransport.chainId
          ? this.anchorTransport.getPolygonScanUrl(targetEntry.anchor.txHash)
          : null,
      anchoredAt: targetEntry.anchor.anchoredAt?.toISOString() ?? null,
    };
  }

  private async assertBatchAccess(batchId: string, user: AuthenticatedUser): Promise<void> {
    const batch = await this.prisma.batch.findUnique({
      where: { id: batchId },
      select: {
        id: true,
        currentHolderId: true,
        product: { select: { manufacturerId: true } },
        events: { select: { actorOrgId: true } },
      },
    });
    if (!batch) {
      throw AppError.notFound('Batch not found');
    }
    if (user.role === Role.ADMIN) {
      return;
    }
    const orgId = user.orgId;
    const allowed =
      orgId !== null &&
      (batch.currentHolderId === orgId ||
        batch.product.manufacturerId === orgId ||
        batch.events.some((event) => event.actorOrgId === orgId));
    if (!allowed) {
      throw AppError.forbidden('You do not have access to this batch ledger');
    }
  }
}
