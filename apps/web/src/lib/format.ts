import type {
  AnchorStatus,
  BatchStatus,
  CustodyEventType,
  OrgStatus,
  OrgType,
  PublicVerifyReason,
  QrStatus,
  TransferStatus,
} from '@supply-chain/contracts';

const DATE_FMT = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});

const DATETIME_FMT = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const REGION_DISPLAY =
  typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : DATE_FMT.format(d);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : DATETIME_FMT.format(d);
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const diffMs = d.getTime() - Date.now();
  const abs = Math.abs(diffMs);
  const mins = Math.round(abs / 60_000);
  if (mins < 1) return diffMs >= 0 ? 'in <1 min' : 'just now';
  if (mins < 60) return diffMs >= 0 ? `in ${mins}m` : `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return diffMs >= 0 ? `in ${hrs}h` : `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return diffMs >= 0 ? `in ${days}d` : `${days}d ago`;
}

export function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export function isExpired(iso: string | null | undefined): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  return !Number.isNaN(d.getTime()) && d.getTime() <= Date.now();
}

export function isExpiringSoon(iso: string | null | undefined, days = 30): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const remaining = d.getTime() - Date.now();
  return remaining > 0 && remaining <= days * 86_400_000;
}

export function truncateHash(hash: string | null | undefined, start = 10, end = 6): string {
  if (!hash) return '—';
  if (hash.length <= start + end + 3) return hash;
  return `${hash.slice(0, start)}…${hash.slice(-end)}`;
}

export function formatCountry(code: string | null | undefined): string {
  if (!code) return '—';
  const upper = code.toUpperCase();
  try {
    const name = REGION_DISPLAY?.of(upper);
    return name ? `${name} (${upper})` : upper;
  } catch {
    return upper;
  }
}

export function makeIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export const NEXT_ORG_TYPE_LINEAR: Record<OrgType, OrgType | null> = {
  MANUFACTURER: 'DISTRIBUTOR',
  DISTRIBUTOR: 'WAREHOUSE',
  WAREHOUSE: 'RETAILER',
  RETAILER: null,
};

export interface BadgeTone {
  label: string;
  classes: string;
  dot: string;
}

export const BATCH_STATUS_META: Record<BatchStatus, BadgeTone & { terminal: boolean }> = {
  ACTIVE: {
    label: 'Active',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-600',
    terminal: false,
  },
  IN_TRANSIT: {
    label: 'In Transit',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    terminal: false,
  },
  SOLD: {
    label: 'Sold to Customer',
    classes: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-600',
    terminal: true,
  },
  RECALLED: {
    label: 'Recalled',
    classes: 'bg-red-600 text-white border-red-700',
    dot: 'bg-white',
    terminal: true,
  },
};

export const STAGE_LABELS: Record<string, string> = {
  AT_MANUFACTURER: 'At Manufacturer',
  AT_DISTRIBUTOR: 'At Distributor',
  AT_WAREHOUSE: 'At Warehouse',
  AT_RETAILER: 'At Retailer',
  SOLD: 'Sold (Customer)',
  RECALLED: 'Recalled — Do Not Distribute',
};

export function getStageLabel(stage: string | null | undefined): string {
  if (!stage) return 'Unknown Stage';
  return STAGE_LABELS[stage] ?? stage.replace(/_/g, ' ');
}

export const ORG_TYPE_META: Record<OrgType, BadgeTone> = {
  MANUFACTURER: {
    label: 'Manufacturer',
    classes: 'bg-teal-50 text-teal-800 border-teal-200',
    dot: 'bg-teal-600',
  },
  DISTRIBUTOR: {
    label: 'Distributor',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-600',
  },
  WAREHOUSE: {
    label: 'Warehouse',
    classes: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    dot: 'bg-indigo-600',
  },
  RETAILER: {
    label: 'Retailer',
    classes: 'bg-sky-50 text-sky-800 border-sky-200',
    dot: 'bg-sky-600',
  },
};

export const ORG_STATUS_META: Record<OrgStatus, BadgeTone> = {
  PENDING: {
    label: 'Pending Approval',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
  },
  APPROVED: {
    label: 'Approved',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-600',
  },
  SUSPENDED: {
    label: 'Suspended',
    classes: 'bg-red-50 text-red-700 border-red-200',
    dot: 'bg-red-600',
  },
};

export const TRANSFER_STATUS_META: Record<TransferStatus, BadgeTone> = {
  PENDING: {
    label: 'Pending',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
  },
  ACCEPTED: {
    label: 'Accepted',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-600',
  },
  REJECTED: {
    label: 'Rejected',
    classes: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'bg-rose-600',
  },
  EXPIRED: {
    label: 'Expired',
    classes: 'bg-orange-50 text-orange-800 border-orange-200',
    dot: 'bg-orange-500',
  },
  CANCELLED: {
    label: 'Cancelled',
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-500',
  },
};

export const QR_STATUS_META: Record<QrStatus, BadgeTone> = {
  ACTIVE: {
    label: 'Active',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-600',
  },
  ROTATED: {
    label: 'Rotated',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
  },
  REVOKED: {
    label: 'Revoked',
    classes: 'bg-red-50 text-red-700 border-red-200',
    dot: 'bg-red-600',
  },
};

export const ANCHOR_STATUS_META: Record<AnchorStatus, BadgeTone> = {
  PENDING: {
    label: 'Pending',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
  },
  ANCHORED: {
    label: 'Anchored',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-600',
  },
  FAILED: {
    label: 'Failed',
    classes: 'bg-red-50 text-red-700 border-red-200',
    dot: 'bg-red-600',
  },
};

export interface EventTypeMeta {
  label: string;
  transition: string;
  nodeBg: string;
  nodeText: string;
  badgeClasses: string;
}

export const EVENT_TYPE_META: Record<CustodyEventType, EventTypeMeta> = {
  BATCH_CREATED: {
    label: 'Batch Created',
    transition: 'Origin → ACTIVE',
    nodeBg: 'bg-teal-100 border-teal-300',
    nodeText: 'text-teal-700',
    badgeClasses: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  TRANSFER_INITIATED: {
    label: 'Transfer Initiated',
    transition: 'ACTIVE → IN_TRANSIT',
    nodeBg: 'bg-amber-100 border-amber-300',
    nodeText: 'text-amber-700',
    badgeClasses: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  TRANSFER_ACCEPTED: {
    label: 'Custody Accepted',
    transition: 'IN_TRANSIT → ACTIVE',
    nodeBg: 'bg-emerald-100 border-emerald-300',
    nodeText: 'text-emerald-700',
    badgeClasses: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  TRANSFER_REJECTED: {
    label: 'Transfer Rejected',
    transition: 'IN_TRANSIT → ACTIVE',
    nodeBg: 'bg-rose-100 border-rose-300',
    nodeText: 'text-rose-700',
    badgeClasses: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  TRANSFER_EXPIRED: {
    label: 'Transfer Expired',
    transition: 'IN_TRANSIT → ACTIVE',
    nodeBg: 'bg-orange-100 border-orange-300',
    nodeText: 'text-orange-700',
    badgeClasses: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  TRANSFER_CANCELLED: {
    label: 'Transfer Cancelled',
    transition: 'IN_TRANSIT → ACTIVE',
    nodeBg: 'bg-slate-100 border-slate-300',
    nodeText: 'text-slate-600',
    badgeClasses: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  SHIPPED: {
    label: 'Shipped',
    transition: 'Status unchanged',
    nodeBg: 'bg-sky-100 border-sky-300',
    nodeText: 'text-sky-700',
    badgeClasses: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  RECEIVED: {
    label: 'Received',
    transition: 'Status unchanged',
    nodeBg: 'bg-teal-100 border-teal-300',
    nodeText: 'text-teal-700',
    badgeClasses: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  STORED: {
    label: 'Stored',
    transition: 'Status unchanged',
    nodeBg: 'bg-indigo-100 border-indigo-300',
    nodeText: 'text-indigo-700',
    badgeClasses: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  LISTED_FOR_SALE: {
    label: 'Listed for Sale',
    transition: 'Status unchanged',
    nodeBg: 'bg-violet-100 border-violet-300',
    nodeText: 'text-violet-700',
    badgeClasses: 'bg-violet-50 text-violet-800 border-violet-200',
  },
  SOLD: {
    label: 'Sold to Customer',
    transition: 'ACTIVE → SOLD',
    nodeBg: 'bg-blue-100 border-blue-300',
    nodeText: 'text-blue-700',
    badgeClasses: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  RECALLED: {
    label: 'Batch Recalled',
    transition: 'Terminal → RECALLED',
    nodeBg: 'bg-red-600 border-red-700',
    nodeText: 'text-white',
    badgeClasses: 'bg-red-600 text-white border-red-700',
  },
};

export interface PublicReasonMeta {
  headline: string;
  body: string;
  tone: 'solid-red' | 'rose' | 'amber' | 'slate';
}

export const PUBLIC_REASON_META: Record<PublicVerifyReason, PublicReasonMeta> = {
  RECALLED: {
    headline: 'Product Recalled — Do Not Use',
    body: 'This batch has been recalled for safety or quality reasons. Do not consume or distribute it; return it to your retailer.',
    tone: 'solid-red',
  },
  REVOKED: {
    headline: 'QR Code No Longer Valid',
    body: 'This QR code has been revoked or replaced by a newer label (it may also belong to a recalled batch). Contact the seller before use.',
    tone: 'rose',
  },
  EXPIRED: {
    headline: 'Verification Code Expired',
    body: 'This QR verification link has passed its validity window. Check the printed expiry date on the packaging before use.',
    tone: 'amber',
  },
  BAD_SIGNATURE: {
    headline: 'Invalid Signature — Possible Counterfeit',
    body: 'The cryptographic signature on this QR code failed verification. The link may have been tampered with or copied.',
    tone: 'solid-red',
  },
  UNKNOWN_TOKEN: {
    headline: 'Unrecognized Product Code',
    body: 'We have no record of this QR code in our registry. Avoid using this product until confirmed with the manufacturer.',
    tone: 'rose',
  },
  BAD_VERSION: {
    headline: 'Unreadable QR Code Format',
    body: 'This QR code format is not recognized or is corrupted. Try rescanning the label clearly.',
    tone: 'slate',
  },
};

export function extractQrPayload(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const vMatch = trimmed.match(/\/v\/([^/?#]+)/);
  if (vMatch && vMatch[1]) {
    try {
      return decodeURIComponent(vMatch[1]);
    } catch {
      return vMatch[1];
    }
  }
  return trimmed;
}
