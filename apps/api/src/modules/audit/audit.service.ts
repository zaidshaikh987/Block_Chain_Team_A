import { Injectable } from '@nestjs/common';
import { AuditAction, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { buildPaginationMeta, PaginationQuery, parseSortOrder } from '../../common/utils/pagination';

export interface AuditRecordInput {
  userId?: string | null;
  action: AuditAction;
  ip?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
}

const ALLOWED_AUDIT_SORTS = ['createdAt', 'action'] as const;

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: AuditRecordInput): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        userId: input.userId ?? null,
        action: input.action,
        ip: input.ip ?? null,
        userAgent: input.userAgent ? input.userAgent.slice(0, 500) : null,
        metadata: input.metadata ? (input.metadata as Prisma.InputJsonValue) : Prisma.JsonNull,
      },
    });
  }

  async list(query: PaginationQuery & { action?: AuditAction; userId?: string }) {
    const where: Prisma.AuditLogWhereInput = {};
    if (query.action) {
      where.action = query.action;
    }
    if (query.userId) {
      where.userId = query.userId;
    }

    const orderBy = parseSortOrder(query.sort, ALLOWED_AUDIT_SORTS, 'createdAt', 'desc');
    const skip = (query.page - 1) * query.limit;

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy,
        skip,
        take: query.limit,
        include: {
          user: {
            select: {
              id: true,
              email: true,
              fullName: true,
              role: true,
            },
          },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      data: rows,
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }
}
