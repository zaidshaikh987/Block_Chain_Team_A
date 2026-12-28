export const ROLES = ['MANUFACTURER', 'DISTRIBUTOR', 'WAREHOUSE', 'RETAILER', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const ORG_TYPES = ['MANUFACTURER', 'DISTRIBUTOR', 'WAREHOUSE', 'RETAILER'] as const;
export type OrgType = (typeof ORG_TYPES)[number];

export const ORG_STATUSES = ['PENDING', 'APPROVED', 'SUSPENDED'] as const;
export type OrgStatus = (typeof ORG_STATUSES)[number];

export const BATCH_STATUSES = ['ACTIVE', 'IN_TRANSIT', 'SOLD', 'RECALLED'] as const;
export type BatchStatus = (typeof BATCH_STATUSES)[number];

export const TRANSFER_STATUSES = [
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'EXPIRED',
  'CANCELLED',
] as const;
export type TransferStatus = (typeof TRANSFER_STATUSES)[number];

export const CUSTODY_EVENT_TYPES = [
  'BATCH_CREATED',
  'TRANSFER_INITIATED',
  'TRANSFER_ACCEPTED',
  'TRANSFER_REJECTED',
  'TRANSFER_EXPIRED',
  'TRANSFER_CANCELLED',
  'SHIPPED',
  'RECEIVED',
  'STORED',
  'LISTED_FOR_SALE',
  'SOLD',
  'RECALLED',
] as const;
export type CustodyEventType = (typeof CUSTODY_EVENT_TYPES)[number];

export const QR_STATUSES = ['ACTIVE', 'ROTATED', 'REVOKED'] as const;
export type QrStatus = (typeof QR_STATUSES)[number];

export const ANCHOR_STATUSES = ['PENDING', 'ANCHORED', 'FAILED'] as const;
export type AnchorStatus = (typeof ANCHOR_STATUSES)[number];

export const AUDIT_ACTIONS = [
  'LOGIN',
  'LOGIN_FAILED',
  'LOGOUT',
  'REFRESH',
  'REGISTER',
  'PASSWORD_CHANGE',
  'PASSWORD_RESET',
  'ROLE_CHANGE',
  'SUSPEND',
  'ORG_APPROVE',
  'ORG_STATUS_CHANGE',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const PUBLIC_VERIFY_REASONS = [
  'UNKNOWN_TOKEN',
  'BAD_SIGNATURE',
  'EXPIRED',
  'REVOKED',
  'RECALLED',
  'BAD_VERSION',
] as const;
export type PublicVerifyReason = (typeof PUBLIC_VERIFY_REASONS)[number];

export const ERROR_CODES = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  AUTH_INVALID_CREDENTIALS: 'AUTH_INVALID_CREDENTIALS',
  AUTH_TOKEN_EXPIRED: 'AUTH_TOKEN_EXPIRED',
  AUTH_REFRESH_REUSED: 'AUTH_REFRESH_REUSED',
  FORBIDDEN_ROLE: 'FORBIDDEN_ROLE',
  CSRF_INVALID: 'CSRF_INVALID',
  ORG_PENDING: 'ORG_PENDING',
  ORG_SUSPENDED: 'ORG_SUSPENDED',
  CUSTODY_NOT_HOLDER: 'CUSTODY_NOT_HOLDER',
  CUSTODY_NOT_TARGET: 'CUSTODY_NOT_TARGET',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  TRANSFER_ALREADY_PENDING: 'TRANSFER_ALREADY_PENDING',
  TRANSFER_EXPIRED: 'TRANSFER_EXPIRED',
  QR_REVOKED: 'QR_REVOKED',
  BATCH_RECALLED: 'BATCH_RECALLED',
  IDEMPOTENCY_CONFLICT: 'IDEMPOTENCY_CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL: 'INTERNAL',
} as const;
export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    details: unknown;
    requestId: string;
  };
}

export interface PublicVerificationResponse {
  authentic: boolean;
  reason: PublicVerifyReason | null;
  recallReason?: string | null;
  product: {
    productCode: string;
    name: string;
    brand: string | null;
    category: string | null;
  } | null;
  batch: {
    batchNumber: string;
    manufacturingDate: string;
    expiryDate: string;
    stage: string;
    status: BatchStatus;
  } | null;
  manufacturer: {
    name: string;
    country: string | null;
  } | null;
  journey: Array<{
    type: CustodyEventType;
    orgType: OrgType;
    orgName: string;
    locationText: string | null;
    occurredAt: string;
  }>;
  anchored: {
    merkleRoot: string;
    txHash: string;
    polygonScanUrl: string | null;
  } | null;
  scans: number;
}
