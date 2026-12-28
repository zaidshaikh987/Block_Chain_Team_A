import { Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma, QrStatus } from '@prisma/client';
import { PublicVerificationResponse, PublicVerifyReason } from '@supply-chain/contracts';
import { createHmac } from 'crypto';
import QRCode from 'qrcode';
import { AppError } from '../../common/errors/app-error';
import { randomTokenBase32, timingSafeEqualStrings } from '../../common/utils/crypto';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ANCHOR_TRANSPORT, AnchorTransport } from '../anchoring/anchor-transport';
import { deriveBatchStage } from '../custody/custody-policy';

export interface QrPayloadObject {
  v: 1;
  t: string;
  b: string;
  e: number;
}

export interface SignedQrBundle {
  token: string;
  encodedPayload: string;
  signature: string;
  signedPayload: string;
  verifyUrl: string;
  expiresAt: Date;
}

export interface PublicSampleItem {
  key: string;
  category: 'valid' | 'warning';
  label: string;
  batch: string;
  detail: string;
  tag: string;
  payload: string;
}

const DEMO_SAMPLE_SPECS: ReadonlyArray<{
  key: string;
  token: string;
  category: 'valid' | 'warning';
  label: string;
  detail: string;
  tag: string;
}> = [
  {
    key: 'activeAnchored',
    token: 'SEEDACTIVEQRTOKEN001',
    category: 'valid',
    label: 'Authentic (Anchored)',
    detail: 'At Retailer · Full 4-step journey + Merkle proof',
    tag: 'Verified',
  },
  {
    key: 'activeUnanchored',
    token: 'SEEDUNANCHOREDQR0004',
    category: 'valid',
    label: 'Authentic (Anchor Pending)',
    detail: 'Verified locally · Queued for next on-chain anchor',
    tag: 'Pending',
  },
  {
    key: 'sold',
    token: 'SEEDSOLDQRTOKEN00007',
    category: 'valid',
    label: 'Sold Terminal',
    detail: 'Completed retail handoff to end consumer',
    tag: 'Sold',
  },
  {
    key: 'recalled',
    token: 'SEEDRECALLEDQRTOK003',
    category: 'warning',
    label: 'Recalled Batch',
    detail: 'Safety recall overrides active/revoked QR status',
    tag: 'RECALLED',
  },
  {
    key: 'revoked',
    token: 'SEEDROTATEDQRTOKN001',
    category: 'warning',
    label: 'Revoked / Rotated QR',
    detail: 'Blocked immediately when a label is rotated or revoked',
    tag: 'REVOKED',
  },
  {
    key: 'expired',
    token: 'SEEDEXPIREDQRTOKN008',
    category: 'warning',
    label: 'Expired QR Code',
    detail: 'Past validity window · check printed package expiry',
    tag: 'EXPIRED',
  },
];

@Injectable()
export class QrService {
  private readonly logger = new Logger(QrService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    @Inject(ANCHOR_TRANSPORT) private readonly anchorTransport: AnchorTransport,
  ) {}

  signPayloadObject(payload: QrPayloadObject): {
    encodedPayload: string;
    signature: string;
    signedPayload: string;
  } {
    const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const signature = createHmac('sha256', this.config.qrHmacSecret)
      .update(encodedPayload)
      .digest('base64url');
    return {
      encodedPayload,
      signature,
      signedPayload: `${encodedPayload}.${signature}`,
    };
  }

  buildVerifyUrl(signedPayload: string): string {
    return `${this.config.publicBaseUrl}/v/${signedPayload}`;
  }

  buildSignedPayloadFromToken(batchId: string, token: string, expiresAt: Date): SignedQrBundle {
    const expUnix = Math.floor(expiresAt.getTime() / 1000);
    const { encodedPayload, signature, signedPayload } = this.signPayloadObject({
      v: 1,
      t: token,
      b: batchId,
      e: expUnix,
    });
    return {
      token,
      encodedPayload,
      signature,
      signedPayload,
      verifyUrl: this.buildVerifyUrl(signedPayload),
      expiresAt,
    };
  }

  async createActiveTokenTx(tx: Prisma.TransactionClient, batchId: string, expiresAt?: Date) {
    const token = randomTokenBase32(this.config.qrTokenBytes);
    const expiry =
      expiresAt ?? new Date(Date.now() + this.config.qrDefaultTtlDays * 24 * 60 * 60 * 1000);
    const bundle = this.buildSignedPayloadFromToken(batchId, token, expiry);

    const record = await tx.qrToken.create({
      data: {
        batchId,
        token: bundle.token,
        signature: bundle.signature,
        status: QrStatus.ACTIVE,
        expiresAt: bundle.expiresAt,
      },
    });
    return { record, bundle };
  }

  async getActiveBundleForBatch(batchId: string): Promise<SignedQrBundle> {
    const active = await this.prisma.qrToken.findFirst({
      where: { batchId, status: QrStatus.ACTIVE },
      orderBy: { createdAt: 'desc' },
    });
    if (!active) {
      throw AppError.qrRevoked('No active QR token exists for this batch');
    }
    return this.buildSignedPayloadFromToken(active.batchId, active.token, active.expiresAt);
  }

  async renderPng(batchId: string): Promise<{ buffer: Buffer; signedPayload: string }> {
    const bundle = await this.getActiveBundleForBatch(batchId);
    const buffer = await QRCode.toBuffer(bundle.verifyUrl, {
      errorCorrectionLevel: 'M',
      type: 'png',
      width: 320,
      margin: 2,
    });
    return { buffer, signedPayload: bundle.signedPayload };
  }

  async renderSvg(batchId: string): Promise<{ svg: string; signedPayload: string }> {
    const bundle = await this.getActiveBundleForBatch(batchId);
    const svg = await QRCode.toString(bundle.verifyUrl, {
      errorCorrectionLevel: 'M',
      type: 'svg',
      margin: 2,
    });
    return { svg, signedPayload: bundle.signedPayload };
  }

  async rotateForBatch(batchId: string) {
    return this.prisma.$transaction(async (tx) => {
      const batch = await tx.batch.findUnique({ where: { id: batchId } });
      if (!batch) {
        throw AppError.notFound('Batch not found');
      }
      if (batch.status === 'RECALLED') {
        throw AppError.batchRecalled('Cannot rotate QR token for a recalled batch');
      }
      await tx.qrToken.updateMany({
        where: { batchId, status: QrStatus.ACTIVE },
        data: { status: QrStatus.ROTATED },
      });
      const { record, bundle } = await this.createActiveTokenTx(tx, batchId);
      return {
        id: record.id,
        status: record.status,
        expiresAt: record.expiresAt,
        payload: bundle.signedPayload,
        verifyUrl: bundle.verifyUrl,
      };
    });
  }

  async revokeForBatch(batchId: string) {
    const batch = await this.prisma.batch.findUnique({ where: { id: batchId } });
    if (!batch) {
      throw AppError.notFound('Batch not found');
    }
    const result = await this.prisma.qrToken.updateMany({
      where: { batchId, status: QrStatus.ACTIVE },
      data: { status: QrStatus.REVOKED },
    });
    return {
      batchId,
      revokedCount: result.count,
    };
  }

  async revokeAllForBatchTx(tx: Prisma.TransactionClient, batchId: string): Promise<number> {
    const result = await tx.qrToken.updateMany({
      where: { batchId, status: QrStatus.ACTIVE },
      data: { status: QrStatus.REVOKED },
    });
    return result.count;
  }

  async getPublicSamples(): Promise<{ data: PublicSampleItem[] }> {
    if (!this.config.publicDemoSamplesEnabled) {
      return { data: [] };
    }

    const tokens = DEMO_SAMPLE_SPECS.map((spec) => spec.token);
    const records = await this.prisma.qrToken.findMany({
      where: { token: { in: tokens } },
      select: {
        token: true,
        batchId: true,
        signature: true,
        expiresAt: true,
        batch: {
          select: {
            batchNumber: true,
          },
        },
      },
    });
    const recordMap = new Map(records.map((record) => [record.token, record]));

    const data: PublicSampleItem[] = [];
    let firstValidPayload: string | null = null;

    for (const spec of DEMO_SAMPLE_SPECS) {
      const record = recordMap.get(spec.token);
      if (!record) {
        continue;
      }
      const bundle = this.buildSignedPayloadFromToken(
        record.batchId,
        record.token,
        record.expiresAt,
      );
      // Skip any seed token whose stored signature was created with a different QR_HMAC_SECRET.
      if (!timingSafeEqualStrings(record.signature, bundle.signature)) {
        continue;
      }
      if (spec.key === 'activeAnchored' && !firstValidPayload) {
        firstValidPayload = bundle.signedPayload;
      }
      data.push({
        key: spec.key,
        category: spec.category,
        label: spec.label,
        batch: record.batch.batchNumber,
        detail: spec.detail,
        tag: spec.tag,
        payload: bundle.signedPayload,
      });
    }

    if (firstValidPayload) {
      data.push({
        key: 'tampered',
        category: 'warning',
        label: 'Tampered Signature',
        batch: 'Modified payload',
        detail: '1 extra character fails timing-safe HMAC verification',
        tag: 'BAD_SIGNATURE',
        payload: `${firstValidPayload}X`,
      });
      data.push({
        key: 'malformed',
        category: 'warning',
        label: 'Malformed Format',
        batch: 'Invalid string',
        detail: 'Unreadable or corrupted non-v1 QR format',
        tag: 'BAD_VERSION',
        payload: 'not-a-valid-payload',
      });
    }

    return { data };
  }

  async verifyPublicPayload(signedPayload: string): Promise<PublicVerificationResponse> {
    // 1. Parse and check version
    const parts = signedPayload.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      return this.negativeResult('BAD_VERSION');
    }
    const [encodedPayload, providedSig] = parts;

    let decoded: unknown;
    try {
      const jsonStr = Buffer.from(encodedPayload, 'base64url').toString('utf8');
      decoded = JSON.parse(jsonStr);
    } catch {
      return this.negativeResult('BAD_VERSION');
    }

    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      (decoded as Record<string, unknown>)['v'] !== 1
    ) {
      return this.negativeResult('BAD_VERSION');
    }

    const parsed = decoded as Record<string, unknown>;
    const token = parsed['t'];
    const batchId = parsed['b'];
    const expUnix = parsed['e'];
    if (
      typeof token !== 'string' ||
      typeof batchId !== 'string' ||
      typeof expUnix !== 'number' ||
      !Number.isFinite(expUnix)
    ) {
      return this.negativeResult('BAD_VERSION');
    }

    // 2. Timing-safe HMAC-SHA256 verification
    const expectedSig = createHmac('sha256', this.config.qrHmacSecret)
      .update(encodedPayload)
      .digest('base64url');
    if (!timingSafeEqualStrings(expectedSig, providedSig)) {
      return this.negativeResult('BAD_SIGNATURE');
    }

    // 3. Token existence check
    const qrRecord = await this.prisma.qrToken.findUnique({
      where: { token },
      include: {
        batch: {
          include: {
            product: {
              include: {
                organization: {
                  select: { name: true, country: true },
                },
              },
            },
            currentHolder: {
              select: { type: true },
            },
            events: {
              orderBy: { seq: 'asc' },
              include: {
                ledgerEntry: {
                  include: { anchor: true },
                },
              },
            },
          },
        },
      },
    });

    if (
      !qrRecord ||
      qrRecord.batchId !== batchId ||
      !timingSafeEqualStrings(qrRecord.signature, providedSig)
    ) {
      return this.negativeResult('UNKNOWN_TOKEN');
    }

    // 4. Batch recall check MUST run before token status check because recall cascades QR revocation.
    const batch = qrRecord.batch;
    if (batch.status === 'RECALLED') {
      return this.negativeResult('RECALLED', batch.recallReason ?? null);
    }

    // 5. Token status check (ROTATED and REVOKED both fail public verification)
    if (qrRecord.status !== QrStatus.ACTIVE) {
      return this.negativeResult('REVOKED');
    }

    // 6. Expiry check
    const nowMs = Date.now();
    if (qrRecord.expiresAt.getTime() <= nowMs || expUnix * 1000 <= nowMs) {
      return this.negativeResult('EXPIRED');
    }

    // Increment scan counter asynchronously (never delays or fails verification response)
    this.incrementScanAsync(qrRecord.id);

    const actorOrgIds = Array.from(new Set(batch.events.map((event) => event.actorOrgId)));
    const orgs =
      actorOrgIds.length > 0
        ? await this.prisma.organization.findMany({
            where: { id: { in: actorOrgIds } },
            select: { id: true, name: true, type: true },
          })
        : [];
    const orgMap = new Map(orgs.map((org) => [org.id, org]));

    const anchoredEntry = [...batch.events]
      .reverse()
      .find((event) => event.ledgerEntry?.anchor?.status === 'ANCHORED')?.ledgerEntry?.anchor;

    const journey = batch.events
      .map((event) => {
        const org = orgMap.get(event.actorOrgId);
        if (!org) {
          return null;
        }
        return {
          type: event.type,
          orgType: org.type,
          orgName: org.name,
          locationText: event.locationText,
          occurredAt: event.occurredAt.toISOString(),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    // Public projection is a strict whitelist: zero emails, UUIDs, prices, user names, isActive, or org status.
    return {
      authentic: true,
      reason: null,
      recallReason: null,
      product: {
        productCode: batch.product.productCode,
        name: batch.product.name,
        brand: batch.product.brand,
        category: batch.product.category,
      },
      batch: {
        batchNumber: batch.batchNumber,
        manufacturingDate: batch.manufacturingDate.toISOString(),
        expiryDate: batch.expiryDate.toISOString(),
        stage: deriveBatchStage(batch.currentHolder.type, batch.status),
        status: batch.status,
      },
      manufacturer: {
        name: batch.product.organization.name,
        country: batch.product.organization.country,
      },
      journey,
      anchored: anchoredEntry
        ? {
            merkleRoot: `0x${anchoredEntry.merkleRoot.replace(/^0x/i, '')}`,
            txHash: anchoredEntry.txHash ?? '',
            polygonScanUrl:
              anchoredEntry.chainId === this.anchorTransport.chainId
                ? this.anchorTransport.getPolygonScanUrl(anchoredEntry.txHash)
                : null,
          }
        : null,
      scans: qrRecord.scanCount + 1,
    };
  }

  private negativeResult(
    reason: PublicVerifyReason,
    recallReason: string | null = null,
  ): PublicVerificationResponse {
    return {
      authentic: false,
      reason,
      recallReason,
      product: null,
      batch: null,
      manufacturer: null,
      journey: [],
      anchored: null,
      scans: 0,
    };
  }

  private incrementScanAsync(qrTokenId: string): void {
    void this.prisma.qrToken
      .update({
        where: { id: qrTokenId },
        data: {
          scanCount: { increment: 1 },
          lastScanAt: new Date(),
        },
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Failed to increment QR scanCount for ${qrTokenId}: ${msg}`);
      });
  }
}
