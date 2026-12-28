import { BatchStatus, CustodyEventType, OrgType, QrStatus } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { AppConfigService } from '../../config/app-config.service';
import { MockTransport } from '../anchoring/anchor-transport';
import { QrService } from './qr.service';

const BATCH_ID = '44444444-4444-4444-8444-444444444401';

function makeQrService(qrRow: Record<string, unknown> | null) {
  const config = {
    qrHmacSecret: 'unit-test-qr-hmac-secret-1234567890',
    qrTokenBytes: 12,
    qrDefaultTtlDays: 365,
    publicBaseUrl: 'http://localhost:3000',
    publicDemoSamplesEnabled: true,
  } as AppConfigService;

  const prisma = {
    qrToken: {
      findUnique: vi.fn().mockResolvedValue(qrRow),
      findMany: vi.fn().mockResolvedValue([]),
      update: vi.fn().mockResolvedValue({}),
      findFirst: vi.fn().mockResolvedValue(qrRow),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    organization: {
      findMany: vi.fn().mockResolvedValue([
        { id: 'org-mfg', name: 'Apex Labs', type: OrgType.MANUFACTURER },
      ]),
    },
  };

  return {
    service: new QrService(prisma as never, config, new MockTransport()),
    prisma,
  };
}

describe('QrService', () => {
  it('round-trips sign/verify and strictly projects public fields without internal leaks', async () => {
    const expiresAt = new Date(Date.now() + 86_400_000);
    const { service: helper } = makeQrService(null);
    const bundle = helper.buildSignedPayloadFromToken(BATCH_ID, 'ABCDEF1234567890ABCD', expiresAt);

    const { service, prisma } = makeQrService({
      id: 'qr-internal-uuid',
      batchId: BATCH_ID,
      token: bundle.token,
      signature: bundle.signature,
      status: QrStatus.ACTIVE,
      expiresAt,
      scanCount: 5,
      batch: {
        batchNumber: 'BATCH-2026-001',
        manufacturingDate: new Date('2026-01-01T00:00:00.000Z'),
        expiryDate: new Date('2028-01-01T00:00:00.000Z'),
        status: BatchStatus.ACTIVE,
        product: {
          productCode: 'PRD-A1B2C3D4',
          name: 'Sample Med',
          brand: 'Apex',
          category: 'Pharma',
          organization: { name: 'Apex Labs', country: 'IN', email: 'secret@apex.local' },
        },
        currentHolder: { type: OrgType.RETAILER, status: 'APPROVED' },
        events: [
          {
            type: CustodyEventType.BATCH_CREATED,
            actorOrgId: 'org-mfg',
            locationText: 'Pune',
            occurredAt: new Date('2026-01-01T01:00:00.000Z'),
            ledgerEntry: {
              anchor: {
                status: 'ANCHORED',
                merkleRoot: 'a'.repeat(64),
                txHash: `0x${'b'.repeat(64)}`,
              },
            },
          },
        ],
      },
    });

    const result = await service.verifyPublicPayload(bundle.signedPayload);
    expect(result.authentic).toBe(true);
    expect(result.reason).toBeNull();
    expect(result.product?.productCode).toBe('PRD-A1B2C3D4');
    expect(result.batch?.stage).toBe('AT_RETAILER');
    expect(result.scans).toBe(6);

    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain('secret@apex.local');
    expect(serialized).not.toContain('qr-internal-uuid');
    expect(serialized).not.toContain('isActive');
    expect(serialized).not.toContain('APPROVED');
    expect(prisma.qrToken.update).toHaveBeenCalledTimes(1);
  });

  it('returns exact reason enums for bad version, bad signature, unknown, rotated, revoked, expired, and recalled', async () => {
    const expiresAt = new Date(Date.now() + 86_400_000);
    const { service: helper } = makeQrService(null);
    const bundle = helper.buildSignedPayloadFromToken(BATCH_ID, 'ABCDEF1234567890ABCD', expiresAt);

    expect(await helper.verifyPublicPayload('not-valid')).toMatchObject({
      authentic: false,
      reason: 'BAD_VERSION',
    });

    const badVerPayload = Buffer.from(JSON.stringify({ v: 2, t: 'x', b: BATCH_ID, e: 9999999999 })).toString('base64url');
    expect(await helper.verifyPublicPayload(`${badVerPayload}.sig`)).toMatchObject({
      authentic: false,
      reason: 'BAD_VERSION',
    });

    expect(await helper.verifyPublicPayload(`${bundle.encodedPayload}.tampered-sig`)).toMatchObject({
      authentic: false,
      reason: 'BAD_SIGNATURE',
    });

    expect(await helper.verifyPublicPayload(bundle.signedPayload)).toMatchObject({
      authentic: false,
      reason: 'UNKNOWN_TOKEN',
    });

    const baseRow = {
      id: 'qr-1',
      batchId: BATCH_ID,
      token: bundle.token,
      signature: bundle.signature,
      status: QrStatus.ACTIVE,
      expiresAt,
      scanCount: 0,
      batch: {
        status: BatchStatus.ACTIVE,
        product: { productCode: 'PRD-1', name: 'P', brand: null, category: null, organization: { name: 'M', country: 'IN' } },
        currentHolder: { type: OrgType.MANUFACTURER },
        events: [],
      },
    };

    expect(await makeQrService({ ...baseRow, status: QrStatus.ROTATED }).service.verifyPublicPayload(bundle.signedPayload)).toMatchObject({
      authentic: false,
      reason: 'REVOKED',
    });
    expect(await makeQrService({ ...baseRow, status: QrStatus.REVOKED }).service.verifyPublicPayload(bundle.signedPayload)).toMatchObject({
      authentic: false,
      reason: 'REVOKED',
    });
    expect(await makeQrService({ ...baseRow, expiresAt: new Date(Date.now() - 10_000) }).service.verifyPublicPayload(bundle.signedPayload)).toMatchObject({
      authentic: false,
      reason: 'EXPIRED',
    });
    expect(
      await makeQrService({
        ...baseRow,
        status: QrStatus.REVOKED,
        batch: { ...baseRow.batch, status: BatchStatus.RECALLED, recallReason: 'Quality deviation' },
      }).service.verifyPublicPayload(bundle.signedPayload),
    ).toMatchObject({
      authentic: false,
      reason: 'RECALLED',
      recallReason: 'Quality deviation',
    });
  });

  it('renders QR PNG and SVG buffers at ECC level M', async () => {
    const expiresAt = new Date(Date.now() + 86_400_000);
    const { service } = makeQrService({
      id: 'qr-1',
      batchId: BATCH_ID,
      token: 'ABCDEF1234567890ABCD',
      signature: 'sig',
      status: QrStatus.ACTIVE,
      expiresAt,
    });
    const png = await service.renderPng(BATCH_ID);
    expect(png.buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true);
    const svg = await service.renderSvg(BATCH_ID);
    expect(svg.svg).toContain('<svg');
  });

  it('serves live-signed demo samples via getPublicSamples and skips stale signatures', async () => {
    const expiresAt = new Date('2028-01-10T08:00:00.000Z');
    const { service, prisma } = makeQrService(null);
    const activeBundle = service.buildSignedPayloadFromToken(
      BATCH_ID,
      'SEEDACTIVEQRTOKEN001',
      expiresAt,
    );
    const recalledBundle = service.buildSignedPayloadFromToken(
      BATCH_ID,
      'SEEDRECALLEDQRTOK003',
      expiresAt,
    );
    prisma.qrToken.findMany.mockResolvedValue([
      {
        token: 'SEEDACTIVEQRTOKEN001',
        batchId: BATCH_ID,
        signature: activeBundle.signature,
        expiresAt,
        batch: { batchNumber: 'BATCH-2026-001' },
      },
      {
        token: 'SEEDRECALLEDQRTOK003',
        batchId: BATCH_ID,
        signature: recalledBundle.signature,
        expiresAt,
        batch: { batchNumber: 'BATCH-2026-003' },
      },
      {
        token: 'SEEDEXPIREDQRTOKN008',
        batchId: BATCH_ID,
        signature: 'stale-signature-from-old-secret',
        expiresAt,
        batch: { batchNumber: 'BATCH-2024-010' },
      },
    ]);

    const res = await service.getPublicSamples();
    expect(res.data.map((item) => item.key)).toEqual([
      'activeAnchored',
      'recalled',
      'tampered',
      'malformed',
    ]);
    expect(res.data[0]?.payload).toBe(activeBundle.signedPayload);
    expect(res.data[2]?.payload).toBe(`${activeBundle.signedPayload}X`);
    expect(JSON.stringify(res)).not.toContain('unit-test-qr-hmac-secret');
    expect(JSON.stringify(res)).not.toContain(BATCH_ID);
  });
});
