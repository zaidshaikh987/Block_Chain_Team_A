import { SetMetadata, createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthenticatedUser, AuthRequest } from '../types/auth-user';

export const IS_PUBLIC_KEY = 'isPublic';
export const IS_SKIP_JWT_KEY = 'isSkipJwt';
export const ROLES_KEY = 'roles';
export const ALLOW_PENDING_KEY = 'allowPending';
export const SKIP_CSRF_KEY = 'skipCsrf';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const SkipJwt = () => SetMetadata(IS_SKIP_JWT_KEY, true);
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
export const AllowPending = () => SetMetadata(ALLOW_PENDING_KEY, true);
export const SkipCsrf = () => SetMetadata(SKIP_CSRF_KEY, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const req = ctx.switchToHttp().getRequest<AuthRequest>();
    return req.user;
  },
);
