import { ERROR_CODES } from '@supply-chain/contracts';
import { ApiClientError } from '@supply-chain/contracts/client';
import { describe, expect, it } from 'vitest';
import {
  ERROR_META,
  getErrorCode,
  getErrorMessage,
  getFieldErrors,
  getRequestId,
  isRetryableError,
  parseApiErrorBody,
} from '../errors';

function makeApiError(
  status: number,
  code: string,
  message: string,
  details: unknown = null,
  requestId = 'req-1234',
) {
  return new ApiClientError(
    status,
    { error: { code, message, details, requestId } },
    message,
  );
}

describe('errors.ts', () => {
  it('maps every single ERROR_CODE in contracts', () => {
    const allCodes = Object.values(ERROR_CODES);
    expect(allCodes).toHaveLength(19);
    for (const code of allCodes) {
      expect(ERROR_META[code]).toBeDefined();
      expect(ERROR_META[code].http).toBeGreaterThanOrEqual(400);
      expect(ERROR_META[code].copy.length).toBeGreaterThan(5);
    }
  });

  it('parses API error envelope, code, and requestId', () => {
    const err = makeApiError(409, ERROR_CODES.TRANSFER_ALREADY_PENDING, 'Already pending', null, 'abc-999');
    expect(parseApiErrorBody(err)?.code).toBe(ERROR_CODES.TRANSFER_ALREADY_PENDING);
    expect(getErrorCode(err)).toBe(ERROR_CODES.TRANSFER_ALREADY_PENDING);
    expect(getRequestId(err)).toBe('abc-999');
    expect(isRetryableError(err)).toBe(false);
  });

  it('returns context-specific AUTH_INVALID_CREDENTIALS copy', () => {
    const err = makeApiError(401, ERROR_CODES.AUTH_INVALID_CREDENTIALS, 'Unauthorized');
    expect(getErrorMessage(err, 'login')).toBe('Incorrect email or password.');
    expect(getErrorMessage(err, 'reset')).toBe('This reset link is invalid or expired.');
    expect(getErrorMessage(err, 'protected')).toBe('Please sign in to continue.');
  });

  it('preserves server conflict message and appends requestId on 500 INTERNAL', () => {
    const conflict = makeApiError(409, ERROR_CODES.CONFLICT, 'Batch already transferred');
    expect(getErrorMessage(conflict)).toBe('Batch already transferred');

    const internal = makeApiError(500, ERROR_CODES.INTERNAL, 'Boom', null, 'trace-xyz');
    expect(getErrorMessage(internal)).toContain('trace-xyz');
    expect(isRetryableError(internal)).toBe(true);
  });

  it('handles network TypeError cleanly', () => {
    expect(getErrorMessage(new TypeError('Failed to fetch'))).toMatch(/Unable to reach the server/i);
    expect(isRetryableError(new TypeError('Failed to fetch'))).toBe(true);
  });

  it('maps Zod VALIDATION_FAILED details[] to fields and root formError', () => {
    const err = makeApiError(422, ERROR_CODES.VALIDATION_FAILED, 'Validation failed', [
      { path: 'expiryDate', message: 'Must be after manufacturingDate', code: 'custom' },
      { path: 'file', message: 'File must be PNG, JPEG, or WebP', code: 'custom' },
      { path: '', message: 'Payload cannot be empty', code: 'custom' },
    ]);
    const parsed = getFieldErrors(err);
    expect(parsed.fields).toEqual({
      expiryDate: 'Must be after manufacturingDate',
      file: 'File must be PNG, JPEG, or WebP',
    });
    expect(parsed.formError).toBe('Payload cannot be empty');
  });

  it('maps Prisma P2002 CONFLICT target columns to frontend field names', () => {
    const err = makeApiError(409, ERROR_CODES.CONFLICT, 'Duplicate productCode', {
      target: ['manufacturer_id', 'product_code'],
    });
    const parsed = getFieldErrors(err);
    expect(parsed.fields).toEqual({
      productCode: 'Duplicate productCode',
    });
  });

  it('ignores non-ApiClientError and unknown codes safely', () => {
    const unknown = makeApiError(400, 'NON_EXISTENT_CODE', 'Mystery');
    expect(parseApiErrorBody(unknown)).toBeNull();
    expect(getErrorCode(unknown)).toBeNull();
    expect(getErrorMessage(unknown)).toBe('Mystery');
    expect(getRequestId(new Error('plain'))).toBeNull();
  });
});
