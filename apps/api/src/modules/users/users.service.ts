import { Injectable } from '@nestjs/common';
import { AuditAction, Role } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import { AuthenticatedUser } from '../../common/types/auth-user';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async updateRole(
    targetUserId: string,
    newRole: Role,
    admin: AuthenticatedUser,
    ip: string | null,
    userAgent: string | null,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!user) {
      throw AppError.notFound('User not found');
    }

    if (newRole === Role.ADMIN && user.organizationId !== null) {
      throw AppError.conflict('ADMIN role cannot be assigned to an organization-bound user');
    }
    if (newRole !== Role.ADMIN && user.organizationId === null) {
      throw AppError.conflict('Non-ADMIN role requires an associated organization');
    }

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { role: newRole },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        organizationId: true,
        isActive: true,
        updatedAt: true,
      },
    });

    await this.auditService.record({
      userId: admin.id,
      action: AuditAction.ROLE_CHANGE,
      ip,
      userAgent,
      metadata: { targetUserId, previousRole: user.role, newRole },
    });

    return updated;
  }

  async updateActive(
    targetUserId: string,
    isActive: boolean,
    admin: AuthenticatedUser,
    ip: string | null,
    userAgent: string | null,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!user) {
      throw AppError.notFound('User not found');
    }
    if (targetUserId === admin.id && !isActive) {
      throw AppError.conflict('Administrators cannot deactivate their own account');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.user.update({
        where: { id: targetUserId },
        data: { isActive },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          organizationId: true,
          isActive: true,
          updatedAt: true,
        },
      });
      if (!isActive) {
        await tx.refreshToken.updateMany({
          where: { userId: targetUserId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      return row;
    });

    await this.auditService.record({
      userId: admin.id,
      action: AuditAction.SUSPEND,
      ip,
      userAgent,
      metadata: { targetUserId, isActive },
    });

    return updated;
  }
}
