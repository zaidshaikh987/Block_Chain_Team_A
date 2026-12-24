import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Response } from 'express';
import { Observable, of } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { PrismaService } from '../../prisma/prisma.service';
import { AppError } from '../errors/app-error';
import { AuthRequest } from '../types/auth-user';
import { canonicalJson, sha256Hex } from '../utils/crypto';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const req = context.switchToHttp().getRequest<AuthRequest>();
    const res = context.switchToHttp().getResponse<Response>();

    if (!WRITE_METHODS.has(req.method.toUpperCase())) {
      return next.handle();
    }

    const rawKey = req.headers['idempotency-key'];
    const key = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!key) {
      return next.handle();
    }
    if (key.length > 128) {
      throw AppError.validationFailed(
        [{ path: 'Idempotency-Key', message: 'Must not exceed 128 characters', code: 'too_big' }],
        'Invalid Idempotency-Key header',
      );
    }

    const scope = req.user?.id ?? req.ip ?? 'anonymous';
    const path = req.originalUrl.split('?')[0] ?? req.url;
    const bodyPayload: unknown = req.body ?? null;
    const requestHash = sha256Hex(
      canonicalJson({
        method: req.method.toUpperCase(),
        path,
        body: bodyPayload,
      }),
    );

    const existing = await this.prisma.idempotencyRecord.findUnique({
      where: { scope_key: { scope, key } },
    });

    if (existing) {
      if (existing.expiresAt.getTime() <= Date.now()) {
        await this.prisma.idempotencyRecord.delete({ where: { id: existing.id } });
      } else {
        if (existing.requestHash !== requestHash) {
          throw AppError.idempotencyConflict();
        }
        res.status(existing.statusCode);
        res.setHeader('X-Idempotent-Replay', 'true');
        return of(existing.responseBody);
      }
    }

    return next.handle().pipe(
      mergeMap(async (responseData: unknown) => {
        if (responseData === undefined || Buffer.isBuffer(responseData)) {
          return responseData;
        }
        const statusCode = res.statusCode || 200;
        const jsonBody = JSON.parse(JSON.stringify(responseData)) as Prisma.InputJsonValue;
        try {
          await this.prisma.idempotencyRecord.create({
            data: {
              key,
              scope,
              method: req.method.toUpperCase(),
              path,
              requestHash,
              statusCode,
              responseBody: jsonBody,
              expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
            },
          });
        } catch (err: unknown) {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
            return responseData;
          }
          throw err;
        }
        return responseData;
      }),
    );
  }
}
