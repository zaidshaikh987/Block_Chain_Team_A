import {
  BATCH_STATUSES,
  ORG_STATUSES,
  TRANSFER_STATUSES,
  type BatchStatus,
  type OrgStatus,
  type OrgType,
  type TransferStatus,
} from '@supply-chain/contracts';
import type {
  AnchorRecord,
  BatchRecord,
  OrganizationRecord,
  ProductRecord,
  TransferRecord,
} from './api';

export interface ChartSlice {
  key: string;
  label: string;
  value: number;
  color: string;
}

export interface ExpiryBuckets {
  expired: number;
  soon30: number;
  mid90: number;
  healthy: number;
}

const BATCH_COLORS: Record<BatchStatus, string> = {
  ACTIVE: '#10b981',
  IN_TRANSIT: '#f59e0b',
  SOLD: '#2563eb',
  RECALLED: '#dc2626',
};

const BATCH_LABELS: Record<BatchStatus, string> = {
  ACTIVE: 'Active',
  IN_TRANSIT: 'In Transit',
  SOLD: 'Sold',
  RECALLED: 'Recalled',
};

const STAGE_ORDER: Array<{ key: string; label: string; color: string }> = [
  { key: 'AT_MANUFACTURER', label: 'At Manufacturer', color: '#0d9488' },
  { key: 'AT_DISTRIBUTOR', label: 'At Distributor', color: '#f59e0b' },
  { key: 'AT_WAREHOUSE', label: 'At Warehouse', color: '#4f46e5' },
  { key: 'AT_RETAILER', label: 'At Retailer', color: '#0284c7' },
  { key: 'SOLD', label: 'Sold to Customer', color: '#2563eb' },
  { key: 'RECALLED', label: 'Recalled', color: '#dc2626' },
];

const TRANSFER_COLORS: Record<TransferStatus, string> = {
  PENDING: '#f59e0b',
  ACCEPTED: '#10b981',
  REJECTED: '#e11d48',
  EXPIRED: '#ea580c',
  CANCELLED: '#64748b',
};

const ORG_STATUS_COLORS: Record<OrgStatus, string> = {
  APPROVED: '#10b981',
  PENDING: '#f59e0b',
  SUSPENDED: '#dc2626',
};

const ORG_STATUS_LABELS: Record<OrgStatus, string> = {
  APPROVED: 'Approved',
  PENDING: 'Pending',
  SUSPENDED: 'Suspended',
};

export function computeBatchStatusSlices(batches: BatchRecord[]): ChartSlice[] {
  const counts = new Map<BatchStatus, number>();
  for (const s of BATCH_STATUSES) counts.set(s, 0);
  for (const b of batches) counts.set(b.status, (counts.get(b.status) ?? 0) + 1);
  return BATCH_STATUSES.map((s) => ({
    key: s,
    label: BATCH_LABELS[s],
    value: counts.get(s) ?? 0,
    color: BATCH_COLORS[s],
  }));
}

export function computeStageDistribution(batches: BatchRecord[]): ChartSlice[] {
  const counts = new Map<string, number>();
  for (const b of batches) counts.set(b.stage, (counts.get(b.stage) ?? 0) + 1);
  return STAGE_ORDER.map((item) => ({
    key: item.key,
    label: item.label,
    value: counts.get(item.key) ?? 0,
    color: item.color,
  }));
}

export function computeExpiryBuckets(batches: BatchRecord[], nowMs = Date.now()): ExpiryBuckets {
  const buckets: ExpiryBuckets = { expired: 0, soon30: 0, mid90: 0, healthy: 0 };
  for (const b of batches) {
    const exp = new Date(b.expiryDate).getTime();
    if (Number.isNaN(exp)) continue;
    const diffDays = (exp - nowMs) / 86_400_000;
    if (diffDays <= 0) buckets.expired += 1;
    else if (diffDays <= 30) buckets.soon30 += 1;
    else if (diffDays <= 90) buckets.mid90 += 1;
    else buckets.healthy += 1;
  }
  return buckets;
}

export function computeTotalScans(batches: BatchRecord[]): number {
  let total = 0;
  for (const b of batches) {
    total += b.qrTokens?.[0]?.scanCount ?? 0;
  }
  return total;
}

export function computeScansByBatch(batches: BatchRecord[], maxItems = 6): ChartSlice[] {
  return [...batches]
    .map((b) => ({
      key: b.id,
      label: b.batchNumber.replace(/^BATCH-/, ''),
      value: b.qrTokens?.[0]?.scanCount ?? 0,
      color: b.status === 'RECALLED' ? '#dc2626' : b.status === 'SOLD' ? '#2563eb' : '#107c62',
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, maxItems);
}

export function computeTotalUnits(batches: BatchRecord[]): number {
  return batches.reduce((sum, b) => sum + b.quantity, 0);
}

export function computeTransferStatusSlices(transfers: TransferRecord[]): ChartSlice[] {
  const counts = new Map<TransferStatus, number>();
  for (const s of TRANSFER_STATUSES) counts.set(s, 0);
  for (const t of transfers) counts.set(t.status, (counts.get(t.status) ?? 0) + 1);
  return TRANSFER_STATUSES.map((s) => ({
    key: s,
    label: s.charAt(0) + s.slice(1).toLowerCase(),
    value: counts.get(s) ?? 0,
    color: TRANSFER_COLORS[s],
  }));
}

export function computeOrgStatusSlices(orgs: OrganizationRecord[]): ChartSlice[] {
  const counts = new Map<OrgStatus, number>();
  for (const s of ORG_STATUSES) counts.set(s, 0);
  for (const o of orgs) counts.set(o.status, (counts.get(o.status) ?? 0) + 1);
  return ORG_STATUSES.map((s) => ({
    key: s,
    label: ORG_STATUS_LABELS[s],
    value: counts.get(s) ?? 0,
    color: ORG_STATUS_COLORS[s],
  }));
}

export function computeOrgTypeCounts(orgs: OrganizationRecord[]): Record<OrgType, number> {
  const out: Record<OrgType, number> = {
    MANUFACTURER: 0,
    DISTRIBUTOR: 0,
    WAREHOUSE: 0,
    RETAILER: 0,
  };
  for (const o of orgs) out[o.type] += 1;
  return out;
}

export function computeProductStats(products: ProductRecord[]) {
  const categories = new Set<string>();
  let totalBatches = 0;
  let withImage = 0;
  for (const p of products) {
    if (p.category) categories.add(p.category);
    totalBatches += p._count?.batches ?? 0;
    if (p.imageUrl) withImage += 1;
  }
  return {
    totalBatches,
    withImage,
    categoryCount: categories.size,
  };
}

export function computeAnchorStats(anchors: AnchorRecord[]) {
  let anchoredCount = 0;
  let failedCount = 0;
  let pendingCount = 0;
  let totalEvents = 0;
  for (const a of anchors) {
    if (a.status === 'ANCHORED') {
      anchoredCount += 1;
      totalEvents += a.eventCount;
    } else if (a.status === 'FAILED') {
      failedCount += 1;
    } else {
      pendingCount += 1;
    }
  }
  const avgEvents = anchoredCount > 0 ? Math.round((totalEvents / anchoredCount) * 10) / 10 : 0;
  return { anchoredCount, failedCount, pendingCount, totalEvents, avgEvents };
}

export function computeAnchorColumnSeries(anchors: AnchorRecord[], maxItems = 7): ChartSlice[] {
  return [...anchors]
    .slice(0, maxItems)
    .reverse()
    .map((a, idx) => ({
      key: a.id,
      label: a.blockNumber !== null ? `#${a.blockNumber}` : `Run ${idx + 1}`,
      value: a.eventCount,
      color: a.status === 'ANCHORED' ? '#107c62' : a.status === 'FAILED' ? '#dc2626' : '#f59e0b',
    }));
}

export function pct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 100);
}

export function getInitials(fullName: string | null | undefined): string {
  if (!fullName) return 'VC';
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'VC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
