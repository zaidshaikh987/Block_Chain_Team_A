import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { Prisma } from '@prisma/client';
import { ERROR_CODES, ErrorCode } from '@supply-chain/contracts';
import { Request, Response } from 'express';
import { randomUUID } from 'crypto';
import { AppError } from '../errors/app-error';

interface RequestWithId extends Request {
  requestId?: string;
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<RequestWithId>();
    const res = ctx.getResponse<Response>();

    const headerReqId = req.headers['x-request-id'];
    const requestId =
      req.requestId ??
      (typeof headerReqId === 'string' && headerReqId.length > 0 ? headerReqId : randomUUID());

    res.setHeader('X-Request-Id', requestId);

    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: ErrorCode = ERROR_CODES.INTERNAL;
    let message = 'An unexpected internal error occurred';
    let details: unknown = null;

    if (exception instanceof AppError) {
      status = exception.getStatus();
      code = exception.code;
      message = exception.message;
      details = exception.details;
    } else if (exception instanceof ThrottlerException) {
      status = HttpStatus.TOO_MANY_REQUESTS;
      code = ERROR_CODES.RATE_LIMITED;
      message = 'Too many requests; please retry later';
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        code = ERROR_CODES.CONFLICT;
        message = 'A record with the same unique identifier already exists';
        details = { target: exception.meta?.target ?? null };
      } else if (exception.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        code = ERROR_CODES.NOT_FOUND;
        message = 'Requested record was not found';
      } else if (exception.code === 'P2003') {
        status = HttpStatus.CONFLICT;
        code = ERROR_CODES.CONFLICT;
        message = 'Operation violates a relational reference constraint';
      }
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null) {
        const record = body as Record<string, unknown>;
        if (typeof record.message === 'string') {
          message = record.message;
        } else if (Array.isArray(record.message)) {
          message = record.message.join('; ');
        }
      }
      code = this.mapStatusToCode(status);
    } else {
      const errMessage = exception instanceof Error ? exception.message : String(exception);
      const errStack = exception instanceof Error ? exception.stack : undefined;
      this.logger.error(`Unhandled exception [${requestId}]: ${errMessage}`, errStack);
    }

    res.status(status).json({
      error: {
        code,
        message,
        details,
        requestId,
      },
    });
  }

  private mapStatusToCode(status: number): ErrorCode {
    switch (status) {
      case 401:
        return ERROR_CODES.AUTH_INVALID_CREDENTIALS;
      case 403:
        return ERROR_CODES.FORBIDDEN_ROLE;
      case 404:
        return ERROR_CODES.NOT_FOUND;
      case 409:
        return ERROR_CODES.CONFLICT;
      case 410:
        return ERROR_CODES.TRANSFER_EXPIRED;
      case 400:
      case 422:
        return ERROR_CODES.VALIDATION_FAILED;
      case 429:
        return ERROR_CODES.RATE_LIMITED;
      default:
        return ERROR_CODES.INTERNAL;
    }
  }
}
