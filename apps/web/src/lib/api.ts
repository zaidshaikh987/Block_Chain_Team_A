import type {
  AnchorStatus,
  AuditAction,
  BatchStatus,
  CustodyEventType,
  OrgStatus,
  OrgType,
  PaginatedResponse,
  PublicVerificationResponse,
  QrStatus,
  Role,
  TransferStatus,
} from '@supply-chain/contracts';
import { ApiClientError, createSupplyChainClient } from '@supply-chain/contracts/client';

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD && typeof window !== 'undefined'
    ? window.location.origin
    : 'http://localhost:4000')
).replace(/\/+$/, '');

export const api = createSupplyChainClient({
  baseUrl: API_BASE_URL,
});

// ---- Typed Domain Models matching apps/api responses ----

export interface AuthOrgSummary {
  id: string;
  name: string;
  type: OrgType;
  status: OrgStatus;
  country: string | null;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  organizationId: string | null;
  organization: AuthOrgSummary | null;
  csrfToken?: string;
}

export interface OrganizationRecord {
  id: string;
  name: string;
  type: OrgType;
  status: OrgStatus;
  email: string;
  phone: string | null;
  address: string | null;
  country: string | null;
  createdAt?: string;
  updatedAt?: string;
  _count?: {
    users: number;
    heldBatches: number;
    products: number;
  };
}

export interface OrgMemberUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface OrganizationDetail extends OrganizationRecord {
  users: OrgMemberUser[];
}

export interface AdminUserRecord {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  organizationId: string | null;
  isActive: boolean;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  organization: {
    id: string;
    name: string;
    type: OrgType;
    status: OrgStatus;
  } | null;
}

export interface DirectoryOrg {
  id: string;
  name: string;
  type: OrgType;
  country: string | null;
}

export interface AuditLogRecord {
  id: string;
  userId: string | null;
  action: AuditAction;
  ip: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    role: Role;
  } | null;
}

export interface AnchorRecord {
  id: string;
  merkleRoot: string;
  eventCount: number;
  status: AnchorStatus;
  txHash: string | null;
  blockNumber: number | null;
  chainId: number;
  contractAddr: string;
  attempts: number;
  lastError: string | null;
  anchoredAt: string | null;
  createdAt: string;
}

export interface ProductRecord {
  id: string;
  productCode: string;
  name: string;
  brand: string | null;
  description: string | null;
  category: string | null;
  sku: string | null;
  imageKey: string | null;
  imageUrl: string | null;
  manufacturerId: string;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
  organization?: {
    id: string;
    name: string;
    country: string | null;
  };
  _count?: {
    batches: number;
  };
}

export interface QrTokenSummary {
  id: string;
  status: QrStatus;
  expiresAt: string;
  scanCount: number;
  lastScanAt: string | null;
}

export interface BatchRecord {
  id: string;
  batchNumber: string;
  productId: string;
  quantity: number;
  manufacturingDate: string;
  expiryDate: string;
  status: BatchStatus;
  stage: string;
  currentHolderId: string;
  recallReason: string | null;
  createdAt?: string;
  updatedAt?: string;
  product?: {
    id: string;
    productCode: string;
    name: string;
    manufacturerId: string;
    brand?: string | null;
  };
  currentHolder?: {
    id: string;
    name: string;
    type: OrgType;
    country: string | null;
  };
  qrTokens?: QrTokenSummary[];
}

export interface BatchCreatedResponse extends BatchRecord {
  genesisEventHash?: string;
  qr?: {
    payload: string;
    verifyUrl: string;
    expiresAt: string;
  };
}

export interface QrRotateResponse {
  id: string;
  status: QrStatus;
  expiresAt: string;
  payload: string;
  verifyUrl: string;
}

export interface QrRevokeResponse {
  batchId: string;
  revokedCount: number;
}

export interface CustodyEventRecord {
  id: string;
  batchId: string;
  type: CustodyEventType;
  actorUserId: string;
  actorOrgId: string;
  fromStatus: BatchStatus | null;
  toStatus: BatchStatus | null;
  locationText: string | null;
  latitude: number | null;
  longitude: number | null;
  metadata: Record<string, unknown> | null;
  seq: number;
  hash: string;
  prevHash: string;
  merkleRoot: string | null;
  occurredAt: string;
  actor?: {
    id: string;
    fullName: string;
    role: Role;
  };
  actorOrg?: {
    id: string;
    name: string;
    type: OrgType;
    country: string | null;
  };
  ledgerEntry?: {
    id: string;
    eventId: string;
    batchId: string;
    payloadHash: string;
    leafIndex: number;
    anchorId: string | null;
    createdAt: string;
    anchor?: {
      id: string;
      status: AnchorStatus;
      merkleRoot: string;
      txHash: string | null;
      blockNumber: number | null;
      chainId: number;
      anchoredAt: string | null;
    } | null;
  } | null;
}

export interface TransferRecord {
  id: string;
  batchId: string;
  fromOrgId: string;
  toOrgId: string;
  status: TransferStatus;
  initiatedById: string;
  acceptedById: string | null;
  note: string | null;
  expiresAt: string;
  createdAt: string;
  resolvedAt: string | null;
  fromOrg?: DirectoryOrg | null;
  toOrg?: DirectoryOrg | null;
  batch?: {
    id: string;
    batchNumber: string;
    status: BatchStatus;
    product?: {
      productCode: string;
      name: string;
    };
  };
}

export interface ChainVerifyResult {
  valid: boolean;
  checkedEvents: number;
  brokenAtSeq?: number;
  reason?: string;
}

export interface MerkleProofResponse {
  batchId: string;
  anchored: boolean;
  anchorId: string | null;
  eventId: string | null;
  seq: number | null;
  payloadHash: string | null;
  leafHash: string | null;
  leafIndex: number | null;
  merkleRoot: string | null;
  proof: string[];
  verifiedLocally: boolean;
  txHash: string | null;
  blockNumber: number | null;
  chainId: number | null;
  contractAddr: string | null;
  polygonScanUrl: string | null;
  anchoredAt: string | null;
}

export interface HealthReadyResponse {
  status: 'ready' | 'not_ready';
  database: 'up' | 'down';
  databaseError: string | null;
  chainMode: string;
  workflowMode: string;
  timestamp: string;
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

export type Paginated<T> = PaginatedResponse<T>;
export type { PublicVerificationResponse };

// ---- Binary QR image fetcher (preserves X-QR-Payload header & handles 401 refresh once) ----

export interface QrBlobResult {
  objectUrl: string;
  payload: string | null;
  contentType: string;
}

export async function fetchBatchQrBlob(
  batchId: string,
  format: 'png' | 'svg',
  retried = false,
): Promise<QrBlobResult> {
  const url = format === 'png' ? api.batches.qrPngUrl(batchId) : api.batches.qrSvgUrl(batchId);
  const response = await fetch(url, {
    method: 'GET',
    credentials: 'include',
  });

  if (response.status === 401 && !retried) {
    try {
      await api.auth.refresh();
      return fetchBatchQrBlob(batchId, format, true);
    } catch {
      // Fall through and throw the 401 below
    }
  }

  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? '';
    const body = contentType.includes('application/json')
      ? await response.json()
      : await response.text();
    const message =
      typeof body === 'object' &&
      body !== null &&
      'error' in body &&
      typeof (body as { error?: { message?: unknown } }).error?.message === 'string'
        ? (body as { error: { message: string } }).error.message
        : `Failed to fetch QR code (${response.status})`;
    throw new ApiClientError(response.status, body, message);
  }

  const blob = await response.blob();
  const payload = response.headers.get('X-QR-Payload');
  return {
    objectUrl: URL.createObjectURL(blob),
    payload,
    contentType: response.headers.get('content-type') ?? (format === 'svg' ? 'image/svg+xml' : 'image/png'),
  };
}
