import { OrgStatus, OrgType, Role } from '@prisma/client';
import { Request } from 'express';

export interface AccessTokenPayload {
  sub: string;
  role: Role;
  orgId: string | null;
  jti: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  orgId: string | null;
  orgType: OrgType | null;
  orgStatus: OrgStatus | null;
  jti: string;
}

export interface AuthRequest extends Request {
  user: AuthenticatedUser;
  requestId?: string;
}
