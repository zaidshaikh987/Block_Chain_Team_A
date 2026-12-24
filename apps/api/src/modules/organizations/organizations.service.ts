import { Injectable } from '@nestjs/common';
import { AuditAction, OrgStatus, Prisma } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import { AuthenticatedUser } from '../../common/types/auth-user';
import { buildPaginationMeta, parseSortOrder } from '../../common/utils/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  DirectoryQuery,
  ListAnchorsQuery,
  ListOrgsQuery,
  UpdateMyOrgInput,
  UpdateOrgStatusInput,
} from './dto/organizations.dto';

const ALLOWED_ORG_SORTS = ['createdAt', 'name', 'type', 'status'] as const;
const ALLOWED_ANCHOR_SORTS = ['createdAt', 'anchoredAt', 'status', 'eventCount'] as const;

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getMyOrg(user: AuthenticatedUser) {
    if (!user.orgId) {
      throw AppError.notFound('Administrator accounts are not associated with an organization');
    }
    const org = await this.prisma.organization.findUnique({ where: { id: user.orgId } });
    if (!org) {
      throw AppError.notFound('Organization not found');
    }
    return org;
  }

  async updateMyOrg(user: AuthenticatedUser, input: UpdateMyOrgInput) {
    if (!user.orgId) {
      throw AppError.notFound('Administrator accounts are not associated with an organization');
    }
    return this.prisma.organization.update({
      where: { id: user.orgId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.country !== undefined ? { country: input.country } : {}),
      },
    });
  }

  async directory(query: DirectoryQuery) {
    const where: Prisma.OrganizationWhereInput = { status: OrgStatus.APPROVED };
    if (query.type) {
      where.type = query.type;
    }
    const data = await this.prisma.organization.findMany({
      where,
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        type: true,
        country: true,
      },
    });
    return { data };
  }

  async list(query: ListOrgsQuery) {
    const where: Prisma.OrganizationWhereInput = {};
    if (query.type) {
      where.type = query.type;
    }
    if (query.status) {
      where.status = query.status;
    }
    const orderBy = parseSortOrder(query.sort, ALLOWED_ORG_SORTS, 'createdAt', 'desc');
    const skip = (query.page - 1) * query.limit;

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.organization.findMany({
        where,
        orderBy,
        skip,
        take: query.limit,
        include: {
          _count: {
            select: {
              users: true,
              heldBatches: true,
              products: true,
            },
          },
        },
      }),
      this.prisma.organization.count({ where }),
    ]);

    return {
      data: rows,
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getById(id: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id },
      include: {
        users: {
          select: {
            id: true,
            email: true,
            fullName: true,
            role: true,
            isActive: true,
            lastLoginAt: true,
            createdAt: true,
          },
        },
      },
    });
    if (!org) {
      throw AppError.notFound('Organization not found');
    }
    return org;
  }

  async updateStatus(
    id: string,
    input: UpdateOrgStatusInput,
    admin: AuthenticatedUser,
    ip: string | null,
    userAgent: string | null,
  ) {
    const existing = await this.prisma.organization.findUnique({ where: { id } });
    if (!existing) {
      throw AppError.notFound('Organization not found');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.update({
        where: { id },
        data: { status: input.status },
      });

      if (input.status === OrgStatus.SUSPENDED) {
        const users = await tx.user.findMany({
          where: { organizationId: id },
          select: { id: true },
        });
        const userIds = users.map((u) => u.id);
        if (userIds.length > 0) {
          await tx.refreshToken.updateMany({
            where: { userId: { in: userIds }, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
      }

      return org;
    });

    const action: AuditAction =
      existing.status === OrgStatus.PENDING && input.status === OrgStatus.APPROVED
        ? AuditAction.ORG_APPROVE
        : input.status === OrgStatus.SUSPENDED
          ? AuditAction.SUSPEND
          : AuditAction.ORG_STATUS_CHANGE;

    await this.auditService.record({
      userId: admin.id,
      action,
      ip,
      userAgent,
      metadata: {
        organizationId: id,
        previousStatus: existing.status,
        newStatus: input.status,
        reason: input.reason ?? null,
      },
    });

    return updated;
  }

  async listAnchors(query: ListAnchorsQuery) {
    const where: Prisma.AnchorWhereInput = {};
    if (query.status) {
      where.status = query.status;
    }
    const orderBy = parseSortOrder(query.sort, ALLOWED_ANCHOR_SORTS, 'createdAt', 'desc');
    const skip = (query.page - 1) * query.limit;

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.anchor.findMany({
        where,
        orderBy,
        skip,
        take: query.limit,
      }),
      this.prisma.anchor.count({ where }),
    ]);

    return {
      data: rows,
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }
}
