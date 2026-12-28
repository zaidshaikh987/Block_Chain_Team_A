import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService, TokenExpiredError } from '@nestjs/jwt';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ALLOW_PENDING_KEY, IS_PUBLIC_KEY, IS_SKIP_JWT_KEY } from '../decorators/auth.decorators';
import { AppError } from '../errors/app-error';
import { AccessTokenPayload, AuthRequest } from '../types/auth-user';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly config: AppConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const skipJwt = this.reflector.getAllAndOverride<boolean>(IS_SKIP_JWT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic || skipJwt) {
      return true;
    }

    const req = context.switchToHttp().getRequest<AuthRequest>();
    const token = this.extractToken(req);
    if (!token) {
      throw AppError.invalidCredentials('Authentication token required');
    }

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token, {
        secret: this.config.jwtAccessSecret,
      });
    } catch (err: unknown) {
      if (err instanceof TokenExpiredError) {
        throw AppError.tokenExpired();
      }
      throw AppError.invalidCredentials('Invalid authentication token');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        organizationId: true,
        organization: {
          select: {
            type: true,
            status: true,
          },
        },
      },
    });

    if (!user || !user.isActive) {
      throw AppError.invalidCredentials('Account is inactive or no longer exists');
    }

    const orgStatus = user.organization?.status ?? null;
    if (orgStatus === 'SUSPENDED') {
      throw AppError.orgSuspended();
    }

    const allowPending = this.reflector.getAllAndOverride<boolean>(ALLOW_PENDING_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (orgStatus === 'PENDING' && !allowPending) {
      throw AppError.orgPending();
    }

    req.user = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      orgId: user.organizationId,
      orgType: user.organization?.type ?? null,
      orgStatus,
      jti: payload.jti,
    };

    return true;
  }

  private extractToken(req: AuthRequest): string | null {
    const cookies = req.cookies as Record<string, unknown> | undefined;
    const cookieToken = cookies?.['at'];
    if (typeof cookieToken === 'string' && cookieToken.length > 0) {
      return cookieToken;
    }
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      const bearer = authHeader.slice(7).trim();
      if (bearer.length > 0) {
        return bearer;
      }
    }
    return null;
  }
}
