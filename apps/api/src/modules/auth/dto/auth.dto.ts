import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OrgType } from '@prisma/client';
import { z } from 'zod';
import { isCommonPassword } from '../common-passwords';

export const passwordSchema = z
  .string()
  .min(12, 'Password must be at least 12 characters')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one digit')
  .refine((value) => !isCommonPassword(value), {
    message: 'Password is too common; choose a stronger password',
  });

export const registerSchema = z.object({
  email: z.string().email().max(255).transform((v) => v.trim().toLowerCase()),
  password: passwordSchema,
  fullName: z.string().min(2).max(120).trim(),
  organizationName: z.string().min(2).max(160).trim(),
  organizationType: z.enum(['MANUFACTURER', 'DISTRIBUTOR', 'WAREHOUSE', 'RETAILER']),
  organizationEmail: z.string().email().max(255).transform((v) => v.trim().toLowerCase()).optional(),
  phone: z.string().min(5).max(40).trim().optional(),
  address: z.string().min(3).max(300).trim().optional(),
  country: z
    .string()
    .regex(/^[A-Z]{2}$/, 'Country must be an ISO 3166-1 alpha-2 uppercase code')
    .optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().email().max(255).transform((v) => v.trim().toLowerCase()),
  password: z.string().min(1).max(128),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordSchema,
});

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().email().max(255).transform((v) => v.trim().toLowerCase()),
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().min(20).max(256),
  newPassword: passwordSchema,
});

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export class RegisterDto {
  @ApiProperty({ example: 'ops@acme-pharma.example' })
  email!: string;

  @ApiProperty({ example: 'Str0ng!Pass#2026', minLength: 12 })
  password!: string;

  @ApiProperty({ example: 'Asha Mehta' })
  fullName!: string;

  @ApiProperty({ example: 'Acme Pharma Labs' })
  organizationName!: string;

  @ApiProperty({ enum: OrgType, example: OrgType.MANUFACTURER })
  organizationType!: OrgType;

  @ApiPropertyOptional({ example: 'contact@acme-pharma.example' })
  organizationEmail?: string;

  @ApiPropertyOptional({ example: '+91-22-5555-0100' })
  phone?: string;

  @ApiPropertyOptional({ example: 'Plot 14, MIDC Industrial Estate, Mumbai' })
  address?: string;

  @ApiPropertyOptional({ example: 'IN' })
  country?: string;
}

export class LoginDto {
  @ApiProperty({ example: 'manufacturer@supplychain.local' })
  email!: string;

  @ApiProperty({ example: 'Str0ng!Pass#2026' })
  password!: string;
}

export class ChangePasswordDto {
  @ApiProperty({ example: 'Str0ng!Pass#2026' })
  currentPassword!: string;

  @ApiProperty({ example: 'N3w!Str0ngPass#2027', minLength: 12 })
  newPassword!: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'manufacturer@supplychain.local' })
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty({ example: 'opaque-reset-token-from-email' })
  token!: string;

  @ApiProperty({ example: 'R3set!Str0ngPass#2027', minLength: 12 })
  newPassword!: string;
}

export class AuthUserResponseDto {
  @ApiProperty({ example: '22222222-2222-4222-8222-222222222201' })
  id!: string;

  @ApiProperty({ example: 'manufacturer@supplychain.local' })
  email!: string;

  @ApiProperty({ example: 'Asha Mehta' })
  fullName!: string;

  @ApiProperty({
    enum: ['MANUFACTURER', 'DISTRIBUTOR', 'WAREHOUSE', 'RETAILER', 'ADMIN'],
    example: 'MANUFACTURER',
  })
  role!: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '11111111-1111-4111-8111-111111111101',
  })
  organizationId!: string | null;

  @ApiPropertyOptional({
    type: Object,
    nullable: true,
    example: {
      id: '11111111-1111-4111-8111-111111111101',
      name: 'Apex BioPharma Labs',
      type: 'MANUFACTURER',
      status: 'APPROVED',
      country: 'IN',
    },
  })
  organization!: {
    id: string;
    name: string;
    type: string;
    status: string;
    country: string | null;
  } | null;

  @ApiProperty({ example: 'vK7n2Qm9xR4pL8sT1wY6bC3dF5gH0jN2' })
  csrfToken!: string;
}
