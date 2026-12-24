import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuditAction, OrgStatus, OrgType, Role } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AppError } from '../../common/errors/app-error';
import { AccessTokenPayload, AuthenticatedUser } from '../../common/types/auth-user';
import { randomTokenBase64Url, sha256Hex } from '../../common/utils/crypto';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MailService } from '../mail/mail.service';
import {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from './dto/auth.dto';
import { hashPassword, verifyPassword } from './password.util';

export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

export interface SessionCookies {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
}

export interface AuthResult {
  user: {
    id: string;
    email: string;
    fullName: string;
    role: Role;
    organizationId: string | null;
    organization: {
      id: string;
      name: string;
      type: OrgType;
      status: OrgStatus;
      country: string | null;
    } | null;
  };
  cookies: SessionCookies;
}

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
const EMAIL_RATE_LIMIT_MAX = 3;
const EMAIL_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly resetEmailHits = new Map<string, number[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: AppConfigService,
    private readonly auditService: AuditService,
    private readonly mailService: MailService,
  ) {}

  async register(input: RegisterInput, meta: RequestMeta): Promise<AuthResult> {
    const orgEmail = input.organizationEmail ?? input.email;

    const [existingUser, existingOrg] = await this.prisma.$transaction([
      this.prisma.user.findUnique({ where: { email: input.email } }),
      this.prisma.organization.findUnique({ where: { email: orgEmail } }),
    ]);

    if (existingUser) {
      throw AppError.conflict('An account with this email already exists');
    }
    if (existingOrg) {
      throw AppError.conflict('An organization with this email already exists');
    }

    const passwordHash = await hashPassword(input.password);
    const role: Role = input.organizationType;

    const created = await this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: input.organizationName,
          type: input.organizationType,
          status: OrgStatus.PENDING,
          email: orgEmail,
          phone: input.phone ?? null,
          address: input.address ?? null,
          country: input.country ?? null,
        },
      });

      const user = await tx.user.create({
        data: {
          email: input.email,
          passwordHash,
          fullName: input.fullName,
          role,
          organizationId: org.id,
        },
        include: {
          organization: {
            select: {
              id: true,
              name: true,
              type: true,
              status: true,
              country: true,
            },
          },
        },
      });

      return user;
    });

    await this.auditService.record({
      userId: created.id,
      action: AuditAction.REGISTER,
      ip: meta.ip,
      userAgent: meta.userAgent,
      metadata: {
        organizationId: created.organizationId,
        organizationType: input.organizationType,
      },
    });

    this.mailService
      .sendVerifyEmail(
        created.email,
        created.fullName,
        `${this.config.publicBaseUrl}/verify-account`,
      )
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Failed to dispatch verification email: ${msg}`);
      });

    const cookies = await this.issueSession(created.id, created.role, created.organizationId, meta);
    return {
      user: this.projectUser(created),
      cookies,
    };
  }

  async login(input: LoginInput, meta: RequestMeta): Promise<AuthResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            type: true,
            status: true,
            country: true,
          },
        },
      },
    });

    if (!user || !(await verifyPassword(user.passwordHash, input.password))) {
      await this.auditService.record({
        userId: user?.id ?? null,
        action: AuditAction.LOGIN_FAILED,
        ip: meta.ip,
        userAgent: meta.userAgent,
        metadata: { email: input.email },
      });
      throw AppError.invalidCredentials();
    }

    if (!user.isActive) {
      await this.auditService.record({
        userId: user.id,
        action: AuditAction.LOGIN_FAILED,
        ip: meta.ip,
        userAgent: meta.userAgent,
        metadata: { reason: 'inactive_user' },
      });
      throw AppError.invalidCredentials('Account is inactive');
    }

    if (user.organization?.status === OrgStatus.SUSPENDED) {
      await this.auditService.record({
        userId: user.id,
        action: AuditAction.LOGIN_FAILED,
        ip: meta.ip,
        userAgent: meta.userAgent,
        metadata: { reason: 'org_suspended' },
      });
      throw AppError.orgSuspended();
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const cookies = await this.issueSession(user.id, user.role, user.organizationId, meta);

    await this.auditService.record({
      userId: user.id,
      action: AuditAction.LOGIN,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return {
      user: this.projectUser(user),
      cookies,
    };
  }

  async refresh(rawRefreshToken: string | undefined, meta: RequestMeta): Promise<AuthResult> {
    if (!rawRefreshToken) {
      throw AppError.invalidCredentials('Refresh token required');
    }

    const tokenHash = sha256Hex(rawRefreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            organization: {
              select: {
                id: true,
                name: true,
                type: true,
                status: true,
                country: true,
              },
            },
          },
        },
      },
    });

    if (!stored) {
      throw AppError.invalidCredentials('Invalid refresh token');
    }

    if (stored.revokedAt !== null || stored.replacedBy !== null) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: stored.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      this.logger.warn(
        `Refresh token reuse detected for user=${stored.userId} family=${stored.familyId}`,
      );
      throw AppError.refreshReused();
    }

    if (stored.expiresAt.getTime() <= Date.now()) {
      throw AppError.tokenExpired('Refresh token expired');
    }

    if (!stored.user.isActive) {
      throw AppError.invalidCredentials('Account is inactive');
    }

    if (stored.user.organization?.status === OrgStatus.SUSPENDED) {
      throw AppError.orgSuspended();
    }

    const newRawRefresh = randomTokenBase64Url(32);
    const newHash = sha256Hex(newRawRefresh);
    const expiresAt = new Date(Date.now() + this.config.jwtRefreshTtl * 1000);

    await this.prisma.$transaction(async (tx) => {
      const replacement = await tx.refreshToken.create({
        data: {
          userId: stored.userId,
          tokenHash: newHash,
          familyId: stored.familyId,
          expiresAt,
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      });

      await tx.refreshToken.update({
        where: { id: stored.id },
        data: {
          revokedAt: new Date(),
          replacedBy: replacement.id,
        },
      });
    });

    const accessToken = await this.signAccessToken(
      stored.user.id,
      stored.user.role,
      stored.user.organizationId,
    );
    const csrfToken = randomTokenBase64Url(24);

    await this.auditService.record({
      userId: stored.userId,
      action: AuditAction.REFRESH,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return {
      user: this.projectUser(stored.user),
      cookies: {
        accessToken,
        refreshToken: newRawRefresh,
        csrfToken,
      },
    };
  }

  async logout(
    rawRefreshToken: string | undefined,
    user: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<void> {
    if (rawRefreshToken) {
      const tokenHash = sha256Hex(rawRefreshToken);
      const token = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
      if (token && token.userId === user.id) {
        await this.prisma.refreshToken.updateMany({
          where: { familyId: token.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    }

    await this.auditService.record({
      userId: user.id,
      action: AuditAction.LOGOUT,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  }

  async logoutAll(user: AuthenticatedUser, meta: RequestMeta): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await this.auditService.record({
      userId: user.id,
      action: AuditAction.LOGOUT,
      ip: meta.ip,
      userAgent: meta.userAgent,
      metadata: { scope: 'all_sessions' },
    });
  }

  async me(user: AuthenticatedUser) {
    const dbUser = await this.prisma.user.findUnique({
      where: { id: user.id },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            type: true,
            status: true,
            country: true,
          },
        },
      },
    });
    if (!dbUser) {
      throw AppError.notFound('User not found');
    }
    return this.projectUser(dbUser);
  }

  async changePassword(
    user: AuthenticatedUser,
    input: ChangePasswordInput,
    meta: RequestMeta,
  ): Promise<SessionCookies> {
    const dbUser = await this.prisma.user.findUnique({ where: { id: user.id } });
    if (!dbUser) {
      throw AppError.notFound('User not found');
    }

    const matches = await verifyPassword(dbUser.passwordHash, input.currentPassword);
    if (!matches) {
      throw AppError.invalidCredentials('Current password is incorrect');
    }

    const newHash = await hashPassword(input.newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: dbUser.id },
        data: { passwordHash: newHash },
      });
      await tx.refreshToken.updateMany({
        where: { userId: dbUser.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    await this.auditService.record({
      userId: dbUser.id,
      action: AuditAction.PASSWORD_CHANGE,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return this.issueSession(dbUser.id, dbUser.role, dbUser.organizationId, meta);
  }

  async forgotPassword(input: ForgotPasswordInput, meta: RequestMeta): Promise<{ message: string }> {
    this.enforceResetEmailRateLimit(input.email);

    const genericMessage = {
      message: 'If an account exists for that email, a password reset link has been sent.',
    };

    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (!user || !user.isActive) {
      return genericMessage;
    }

    const rawToken = randomTokenBase64Url(32);
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    const resetUrl = `${this.config.publicBaseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
    this.mailService.sendPasswordReset(user.email, user.fullName, resetUrl).catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Failed to send password reset email: ${msg}`);
    });

    await this.auditService.record({
      userId: user.id,
      action: AuditAction.PASSWORD_RESET,
      ip: meta.ip,
      userAgent: meta.userAgent,
      metadata: { stage: 'requested' },
    });

    return genericMessage;
  }

  async resetPassword(input: ResetPasswordInput, meta: RequestMeta): Promise<{ message: string }> {
    const tokenHash = sha256Hex(input.token);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!record || record.usedAt !== null || record.expiresAt.getTime() <= Date.now()) {
      throw AppError.invalidCredentials('Reset token is invalid or expired');
    }

    const newHash = await hashPassword(input.newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash: newHash },
      });
      await tx.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      });
      await tx.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    await this.auditService.record({
      userId: record.userId,
      action: AuditAction.PASSWORD_RESET,
      ip: meta.ip,
      userAgent: meta.userAgent,
      metadata: { stage: 'completed' },
    });

    return { message: 'Password has been reset successfully. Please sign in.' };
  }

  private enforceResetEmailRateLimit(email: string): void {
    const now = Date.now();
    const history = (this.resetEmailHits.get(email) ?? []).filter(
      (timestamp) => now - timestamp < EMAIL_RATE_LIMIT_WINDOW_MS,
    );
    if (history.length >= EMAIL_RATE_LIMIT_MAX) {
      throw AppError.rateLimited('Too many password reset requests for this email');
    }
    history.push(now);
    this.resetEmailHits.set(email, history);
  }

  private async issueSession(
    userId: string,
    role: Role,
    orgId: string | null,
    meta: RequestMeta,
  ): Promise<SessionCookies> {
    const accessToken = await this.signAccessToken(userId, role, orgId);
    const rawRefresh = randomTokenBase64Url(32);
    const tokenHash = sha256Hex(rawRefresh);
    const familyId = randomUUID();
    const expiresAt = new Date(Date.now() + this.config.jwtRefreshTtl * 1000);

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        familyId,
        expiresAt,
        ip: meta.ip,
        userAgent: meta.userAgent,
      },
    });

    return {
      accessToken,
      refreshToken: rawRefresh,
      csrfToken: randomTokenBase64Url(24),
    };
  }

  private async signAccessToken(
    userId: string,
    role: Role,
    orgId: string | null,
  ): Promise<string> {
    const payload: AccessTokenPayload = {
      sub: userId,
      role,
      orgId,
      jti: randomUUID(),
    };
    return this.jwtService.signAsync(payload, {
      secret: this.config.jwtAccessSecret,
      expiresIn: this.config.jwtAccessTtl,
    });
  }

  private projectUser(user: {
    id: string;
    email: string;
    fullName: string;
    role: Role;
    organizationId: string | null;
    organization: {
      id: string;
      name: string;
      type: OrgType;
      status: OrgStatus;
      country: string | null;
    } | null;
  }) {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      organizationId: user.organizationId,
      organization: user.organization,
    };
  }
}
