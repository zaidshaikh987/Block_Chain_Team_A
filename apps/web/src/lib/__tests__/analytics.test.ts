import { describe, expect, it } from 'vitest';
import {
  computeAnchorStats,
  computeBatchStatusSlices,
  computeExpiryBuckets,
  computeOrgStatusSlices,
  computeProductStats,
  computeScansByBatch,
  computeStageDistribution,
  computeTotalScans,
  computeTotalUnits,
  computeTransferStatusSlices,
  getInitials,
  pct,
} from '../analytics';
import type { AnchorRecord, BatchRecord, OrganizationRecord, ProductRecord, TransferRecord } from '../api';

const NOW = new Date('2026-06-01T00:00:00.000Z').getTime();

function makeBatch(overrides: Partial<BatchRecord>): BatchRecord {
  return {
    id: 'b-1',
    batchNumber: 'BATCH-2026-001',
    productId: 'p-1',
    quantity: 100,
    manufacturingDate: '2026-01-01T00:00:00.000Z',
    expiryDate: '2027-01-01T00:00:00.000Z',
    status: 'ACTIVE',
    stage: 'AT_MANUFACTURER',
    currentHolderId: 'o-1',
    recallReason: null,
    ...overrides,
  };
}

describe('analytics.ts', () => {
  it('computes batch status, stage, unit, and scan aggregations accurately', () => {
    const batches: BatchRecord[] = [
      makeBatch({ id: '1', batchNumber: 'BATCH-2026-001', status: 'ACTIVE', stage: 'AT_RETAILER', quantity: 500, qrTokens: [{ id: 'q1', status: 'ACTIVE', expiresAt: '', scanCount: 12, lastScanAt: null }] }),
      makeBatch({ id: '2', batchNumber: 'BATCH-2026-002', status: 'IN_TRANSIT', stage: 'AT_DISTRIBUTOR', quantity: 200 }),
      makeBatch({ id: '3', batchNumber: 'BATCH-2026-003', status: 'SOLD', stage: 'SOLD', quantity: 300, qrTokens: [{ id: 'q2', status: 'ACTIVE', expiresAt: '', scanCount: 8, lastScanAt: null }] }),
    ];

    const status = computeBatchStatusSlices(batches);
    expect(status.find((s) => s.key === 'ACTIVE')?.value).toBe(1);
    expect(status.find((s) => s.key === 'IN_TRANSIT')?.value).toBe(1);
    expect(status.find((s) => s.key === 'SOLD')?.value).toBe(1);
    expect(status.find((s) => s.key === 'RECALLED')?.value).toBe(0);

    const stages = computeStageDistribution(batches);
    expect(stages.find((s) => s.key === 'AT_RETAILER')?.value).toBe(1);
    expect(stages.find((s) => s.key === 'AT_WAREHOUSE')?.value).toBe(0);

    expect(computeTotalUnits(batches)).toBe(1000);
    expect(computeTotalScans(batches)).toBe(20);
    expect(computeScansByBatch(batches, 2).map((s) => s.value)).toEqual([12, 8]);
  });

  it('buckets expiry dates into expired, <=30d, 31-90d, and healthy', () => {
    const batches = [
      makeBatch({ expiryDate: '2026-05-01T00:00:00.000Z' }),
      makeBatch({ expiryDate: '2026-06-15T00:00:00.000Z' }),
      makeBatch({ expiryDate: '2026-08-01T00:00:00.000Z' }),
      makeBatch({ expiryDate: '2027-06-01T00:00:00.000Z' }),
    ];
    expect(computeExpiryBuckets(batches, NOW)).toEqual({
      expired: 1,
      soon30: 1,
      mid90: 1,
      healthy: 1,
    });
  });

  it('computes transfer, org, product, and anchor metrics', () => {
    const transfers = [
      { status: 'PENDING' },
      { status: 'PENDING' },
      { status: 'ACCEPTED' },
    ] as TransferRecord[];
    const tSlices = computeTransferStatusSlices(transfers);
    expect(tSlices.find((s) => s.key === 'PENDING')?.value).toBe(2);
    expect(tSlices.find((s) => s.key === 'ACCEPTED')?.value).toBe(1);

    const orgs = [
      { status: 'APPROVED', type: 'MANUFACTURER' },
      { status: 'PENDING', type: 'DISTRIBUTOR' },
      { status: 'SUSPENDED', type: 'WAREHOUSE' },
    ] as OrganizationRecord[];
    const oSlices = computeOrgStatusSlices(orgs);
    expect(oSlices.map((s) => s.value)).toEqual([1, 1, 1]);

    const products = [
      { category: 'Pharma', imageUrl: 'https://x/a.png', _count: { batches: 3 } },
      { category: 'Pharma', imageUrl: null, _count: { batches: 2 } },
      { category: 'Nutrition', imageUrl: null, _count: { batches: 1 } },
    ] as ProductRecord[];
    expect(computeProductStats(products)).toEqual({
      totalBatches: 6,
      withImage: 1,
      categoryCount: 2,
    });

    const anchors = [
      { status: 'ANCHORED', eventCount: 4 },
      { status: 'ANCHORED', eventCount: 6 },
      { status: 'FAILED', eventCount: 2 },
    ] as AnchorRecord[];
    expect(computeAnchorStats(anchors)).toEqual({
      anchoredCount: 2,
      failedCount: 1,
      pendingCount: 0,
      totalEvents: 10,
      avgEvents: 5,
    });
  });

  it('computes safe percentages and initials', () => {
    expect(pct(3, 4)).toBe(75);
    expect(pct(1, 0)).toBe(0);
    expect(getInitials('Asha Mehta')).toBe('AM');
    expect(getInitials('Admin')).toBe('AD');
    expect(getInitials(null)).toBe('VC');
  });
});
