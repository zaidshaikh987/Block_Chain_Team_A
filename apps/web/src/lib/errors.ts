import { ERROR_CODES, type ApiErrorBody, type ErrorCode } from '@supply-chain/contracts';
import { ApiClientError } from '@supply-chain/contracts/client';

export interface ErrorMeta {
  http: number;
  copy: string;
  retryable: boolean;
}

export const ERROR_META: Record<ErrorCode, ErrorMeta> = {
  [ERROR_CODES.VALIDATION_FAILED]: {
    http: 422,
    copy: 'Please fix the highlighted fields and try again.',
    retryable: true,
  },
  [ERROR_CODES.AUTH_INVALID_CREDENTIALS]: {
    http: 401,
    copy: 'Incorrect email or password.',
    retryable: true,
  },
  [ERROR_CODES.AUTH_TOKEN_EXPIRED]: {
    http: 401,
    copy: 'Session expired. Please sign in again.',
    retryable: true,
  },
  [ERROR_CODES.AUTH_REFRESH_REUSED]: {
    http: 401,
    copy: 'For your security, all sessions on this device were signed out. Please log in again.',
    retryable: false,
  },
  [ERROR_CODES.FORBIDDEN_ROLE]: {
    http: 403,
    copy: "You don't have permission to perform this action.",
    retryable: false,
  },
  [ERROR_CODES.CSRF_INVALID]: {
    http: 403,
    copy: 'Security verification failed. Refresh the page and try again.',
    retryable: true,
  },
  [ERROR_CODES.ORG_PENDING]: {
    http: 403,
    copy: 'Your organization is awaiting administrator approval. Business features unlock once approved.',
    retryable: true,
  },
  [ERROR_CODES.ORG_SUSPENDED]: {
    http: 403,
    copy: 'Your organization has been suspended. Contact your system administrator for help.',
    retryable: false,
  },
  [ERROR_CODES.CUSTODY_NOT_HOLDER]: {
    http: 403,
    copy: 'Only the organization currently holding this batch can perform this action.',
    retryable: false,
  },
  [ERROR_CODES.CUSTODY_NOT_TARGET]: {
    http: 403,
    copy: 'Only the destination organization can accept or reject this transfer.',
    retryable: false,
  },
  [ERROR_CODES.NOT_FOUND]: {
    http: 404,
    copy: "We couldn't find that item. It may have been removed or you may have an outdated link.",
    retryable: false,
  },
  [ERROR_CODES.CONFLICT]: {
    http: 409,
    copy: 'This action conflicts with the current record state. Refresh and try again.',
    retryable: false,
  },
  [ERROR_CODES.TRANSFER_ALREADY_PENDING]: {
    http: 409,
    copy: 'This batch already has a pending transfer. Cancel or resolve it before starting a new one.',
    retryable: false,
  },
  [ERROR_CODES.TRANSFER_EXPIRED]: {
    http: 410,
    copy: 'This transfer expired before it could be accepted. The batch has returned to the sender.',
    retryable: false,
  },
  [ERROR_CODES.QR_REVOKED]: {
    http: 410,
    copy: 'No active QR code exists for this batch. It has been revoked.',
    retryable: false,
  },
  [ERROR_CODES.BATCH_RECALLED]: {
    http: 409,
    copy: 'This batch has been recalled and is locked from further custody changes or QR rotation.',
    retryable: false,
  },
  [ERROR_CODES.IDEMPOTENCY_CONFLICT]: {
    http: 409,
    copy: 'A duplicate submission was detected with different details. Please refresh and submit again.',
    retryable: true,
  },
  [ERROR_CODES.RATE_LIMITED]: {
    http: 429,
    copy: 'Too many requests right now. Please wait a moment and try again.',
    retryable: true,
  },
  [ERROR_CODES.INTERNAL]: {
    http: 500,
    copy: 'Something went wrong on our side.',
    retryable: true,
  },
};

const KNOWN_CODES = new Set<string>(Object.values(ERROR_CODES));

export function parseApiErrorBody(err: unknown): ApiErrorBody['error'] | null {
  if (!(err instanceof ApiClientError)) {
    return null;
  }
  const body = err.body;
  if (typeof body !== 'object' || body === null || !('error' in body)) {
    return null;
  }
  const inner = (body as { error?: unknown }).error;
  if (typeof inner !== 'object' || inner === null) {
    return null;
  }
  const rec = inner as {
    code?: unknown;
    message?: unknown;
    details?: unknown;
    requestId?: unknown;
  };
  if (typeof rec.code !== 'string' || !KNOWN_CODES.has(rec.code)) {
    return null;
  }
  return {
    code: rec.code as ErrorCode,
    message: typeof rec.message === 'string' ? rec.message : ERROR_META[rec.code as ErrorCode].copy,
    details: rec.details ?? null,
    requestId: typeof rec.requestId === 'string' ? rec.requestId : '',
  };
}

export function getErrorCode(err: unknown): ErrorCode | null {
  return parseApiErrorBody(err)?.code ?? null;
}

export function getRequestId(err: unknown): string | null {
  const id = parseApiErrorBody(err)?.requestId;
  return id && id.length > 0 ? id : null;
}

export function isRetryableError(err: unknown): boolean {
  const code = getErrorCode(err);
  if (code) {
    return ERROR_META[code].retryable;
  }
  if (err instanceof ApiClientError) {
    return err.status >= 500 || err.status === 429;
  }
  return true;
}

export function getErrorMessage(
  err: unknown,
  context?: 'login' | 'reset' | 'protected',
): string {
  const parsed = parseApiErrorBody(err);
  if (parsed) {
    if (parsed.code === ERROR_CODES.AUTH_INVALID_CREDENTIALS) {
      if (context === 'reset') return 'This reset link is invalid or expired.';
      if (context === 'protected') return 'Please sign in to continue.';
      return ERROR_META[parsed.code].copy;
    }
    if (parsed.code === ERROR_CODES.CONFLICT && parsed.message.trim().length > 0) {
      return parsed.message;
    }
    if (parsed.code === ERROR_CODES.INTERNAL) {
      return parsed.requestId
        ? `Something went wrong on our side. Reference ID: ${parsed.requestId}.`
        : ERROR_META[parsed.code].copy;
    }
    return ERROR_META[parsed.code].copy;
  }
  if (err instanceof ApiClientError) {
    return err.message || `Request failed (${err.status}).`;
  }
  if (err instanceof TypeError) {
    return 'Unable to reach the server. Check that the API is running and try again.';
  }
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return 'An unexpected error occurred.';
}

export interface ValidationIssue {
  path: string;
  message: string;
  code?: string;
}

export interface ParsedFieldErrors {
  fields: Record<string, string>;
  formError: string | null;
}

const PRISMA_COLUMN_TO_FIELD: Record<string, string> = {
  email: 'email',
  product_code: 'productCode',
  sku: 'sku',
  batch_number: 'batchNumber',
  manufacturer_id: 'manufacturerId',
};

export function getFieldErrors(err: unknown): ParsedFieldErrors {
  const parsed = parseApiErrorBody(err);
  const fields: Record<string, string> = {};
  let formError: string | null = null;

  if (!parsed) {
    return { fields, formError };
  }

  if (parsed.code === ERROR_CODES.VALIDATION_FAILED && Array.isArray(parsed.details)) {
    for (const raw of parsed.details) {
      if (typeof raw !== 'object' || raw === null) continue;
      const issue = raw as Partial<ValidationIssue>;
      const message = typeof issue.message === 'string' ? issue.message : 'Invalid value';
      const path = typeof issue.path === 'string' ? issue.path : '';
      if (path.length === 0) {
        formError = formError ? `${formError} ${message}` : message;
      } else if (!(path in fields)) {
        fields[path] = message;
      }
    }
  } else if (
    parsed.code === ERROR_CODES.CONFLICT &&
    typeof parsed.details === 'object' &&
    parsed.details !== null &&
    'target' in parsed.details
  ) {
    const target = (parsed.details as { target?: unknown }).target;
    if (Array.isArray(target)) {
      for (const col of target) {
        if (typeof col !== 'string') continue;
        const fieldName = PRISMA_COLUMN_TO_FIELD[col] ?? col;
        if (fieldName !== 'manufacturerId') {
          fields[fieldName] = parsed.message || 'This value is already in use.';
        }
      }
    }
  }

  return { fields, formError };
}
