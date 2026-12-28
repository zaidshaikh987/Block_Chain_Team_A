import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AnchorStatus, AuditAction, OrgStatus, OrgType, Role } from '@prisma/client';
import { z } from 'zod';
import { paginationQuerySchema } from '../../../common/utils/pagination';

export const updateMyOrgSchema = z.object({
  name: z.string().min(2).max(160).trim().optional(),
  phone: z.string().min(5).max(40).trim().nullable().optional(),
  address: z.string().min(3).max(300).trim().nullable().optional(),
  country: z
    .string()
    .regex(/^[A-Z]{2}$/, 'Country must be ISO 3166-1 alpha-2 uppercase')
    .nullable()
    .optional(),
});

export type UpdateMyOrgInput = z.infer<typeof updateMyOrgSchema>;

export const listOrgsQuerySchema = paginationQuerySchema.extend({
  type: z.nativeEnum(OrgType).optional(),
  status: z.nativeEnum(OrgStatus).optional(),
});

export type ListOrgsQuery = z.infer<typeof listOrgsQuerySchema>;

export const directoryQuerySchema = z.object({
  type: z.nativeEnum(OrgType).optional(),
  excludeSelf: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export type DirectoryQuery = z.infer<typeof directoryQuerySchema>;

export const updateOrgStatusSchema = z.object({
  status: z.nativeEnum(OrgStatus),
  reason: z.string().max(300).trim().optional(),
});

export type UpdateOrgStatusInput = z.infer<typeof updateOrgStatusSchema>;

export const updateUserRoleSchema = z.object({
  role: z.nativeEnum(Role),
});

export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;

export const updateUserActiveSchema = z.object({
  isActive: z.boolean(),
});

export type UpdateUserActiveInput = z.infer<typeof updateUserActiveSchema>;

export const listAuditLogsQuerySchema = paginationQuerySchema.extend({
  action: z.nativeEnum(AuditAction).optional(),
  userId: z.string().uuid().optional(),
});

export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>;

export const listAnchorsQuerySchema = paginationQuerySchema.extend({
  status: z.nativeEnum(AnchorStatus).optional(),
});

export type ListAnchorsQuery = z.infer<typeof listAnchorsQuerySchema>;

export const listUsersQuerySchema = paginationQuerySchema.extend({
  role: z.nativeEnum(Role).optional(),
  isActive: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  organizationId: z.string().uuid().optional(),
  search: z.string().max(120).trim().optional(),
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

export class UpdateMyOrgDto {
  @ApiPropertyOptional({ example: 'Acme Pharma Labs Pvt Ltd' })
  name?: string;

  @ApiPropertyOptional({ type: String, example: '+91-22-5555-0199', nullable: true })
  phone?: string | null;

  @ApiPropertyOptional({ type: String, example: 'Plot 14, MIDC, Mumbai', nullable: true })
  address?: string | null;

  @ApiPropertyOptional({ type: String, example: 'IN', nullable: true })
  country?: string | null;
}

export class UpdateOrgStatusDto {
  @ApiProperty({ enum: OrgStatus, example: OrgStatus.APPROVED })
  status!: OrgStatus;

  @ApiPropertyOptional({ example: 'KYB documents verified' })
  reason?: string;
}

export class UpdateUserRoleDto {
  @ApiProperty({ enum: Role, example: Role.WAREHOUSE })
  role!: Role;
}

export class UpdateUserActiveDto {
  @ApiProperty({ example: false })
  isActive!: boolean;
}

export class OrganizationResponseDto {
  @ApiProperty({ example: '11111111-1111-4111-8111-111111111101' })
  id!: string;

  @ApiProperty({ example: 'Apex BioPharma Labs' })
  name!: string;

  @ApiProperty({ enum: OrgType, example: OrgType.MANUFACTURER })
  type!: OrgType;

  @ApiProperty({ enum: OrgStatus, example: OrgStatus.APPROVED })
  status!: OrgStatus;

  @ApiProperty({ example: 'org-mfg@supplychain.local' })
  email!: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: '+91-20-5555-0101' })
  phone!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Plot 14, Hinjawadi Phase II, Pune' })
  address!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'IN' })
  country!: string | null;
}
