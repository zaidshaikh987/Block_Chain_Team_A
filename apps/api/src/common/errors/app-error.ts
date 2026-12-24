import { HttpException, HttpStatus } from '@nestjs/common';
import { ERROR_CODES, ErrorCode } from '@supply-chain/contracts';

export class AppError extends HttpException {
  public readonly code: ErrorCode;
  public readonly details: unknown;

  constructor(code: ErrorCode, status: HttpStatus, message: string, details: unknown = null) {
    super({ code, message, details }, status);
    this.code = code;
    this.details = details;
  }

  static validationFailed(details: unknown, message = 'Validation failed'): AppError {
    return new AppError(ERROR_CODES.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, message, details);
  }

  static invalidCredentials(message = 'Invalid credentials'): AppError {
    return new AppError(ERROR_CODES.AUTH_INVALID_CREDENTIALS, HttpStatus.UNAUTHORIZED, message);
  }

  static tokenExpired(message = 'Access token expired'): AppError {
    return new AppError(ERROR_CODES.AUTH_TOKEN_EXPIRED, HttpStatus.UNAUTHORIZED, message);
  }

  static refreshReused(message = 'Refresh token reuse detected; session family revoked'): AppError {
    return new AppError(ERROR_CODES.AUTH_REFRESH_REUSED, HttpStatus.UNAUTHORIZED, message);
  }

  static forbidden(message = 'Insufficient role permissions'): AppError {
    return new AppError(ERROR_CODES.FORBIDDEN_ROLE, HttpStatus.FORBIDDEN, message);
  }

  static csrfInvalid(message = 'Missing or invalid CSRF token'): AppError {
    return new AppError(ERROR_CODES.CSRF_INVALID, HttpStatus.FORBIDDEN, message);
  }

  static orgPending(message = 'Organization is pending administrator approval'): AppError {
    return new AppError(ERROR_CODES.ORG_PENDING, HttpStatus.FORBIDDEN, message);
  }

  static orgSuspended(message = 'Organization has been suspended'): AppError {
    return new AppError(ERROR_CODES.ORG_SUSPENDED, HttpStatus.FORBIDDEN, message);
  }

  static notHolder(message = 'Only the current holding organization may perform this action'): AppError {
    return new AppError(ERROR_CODES.CUSTODY_NOT_HOLDER, HttpStatus.FORBIDDEN, message);
  }

  static notTarget(message = 'Only the target organization may resolve this transfer'): AppError {
    return new AppError(ERROR_CODES.CUSTODY_NOT_TARGET, HttpStatus.FORBIDDEN, message);
  }

  static notFound(message = 'Resource not found'): AppError {
    return new AppError(ERROR_CODES.NOT_FOUND, HttpStatus.NOT_FOUND, message);
  }

  static conflict(message: string, details: unknown = null): AppError {
    return new AppError(ERROR_CODES.CONFLICT, HttpStatus.CONFLICT, message, details);
  }

  static transferAlreadyPending(message = 'Batch already has a pending transfer'): AppError {
    return new AppError(ERROR_CODES.TRANSFER_ALREADY_PENDING, HttpStatus.CONFLICT, message);
  }

  static transferExpired(message = 'Transfer has expired'): AppError {
    return new AppError(ERROR_CODES.TRANSFER_EXPIRED, HttpStatus.GONE, message);
  }

  static qrRevoked(message = 'QR token has been revoked'): AppError {
    return new AppError(ERROR_CODES.QR_REVOKED, HttpStatus.GONE, message);
  }

  static batchRecalled(message = 'Batch has been recalled'): AppError {
    return new AppError(ERROR_CODES.BATCH_RECALLED, HttpStatus.CONFLICT, message);
  }

  static idempotencyConflict(message = 'Idempotency-Key reused with different request payload'): AppError {
    return new AppError(ERROR_CODES.IDEMPOTENCY_CONFLICT, HttpStatus.CONFLICT, message);
  }

  static rateLimited(message = 'Too many requests'): AppError {
    return new AppError(ERROR_CODES.RATE_LIMITED, HttpStatus.TOO_MANY_REQUESTS, message);
  }
}
