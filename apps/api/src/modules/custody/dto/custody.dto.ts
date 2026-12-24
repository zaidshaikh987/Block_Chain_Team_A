import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TransferStatus } from '@prisma/client';
import { z } from 'zod';
import { paginationQuerySchema } from '../../../common/utils/pagination';

const locationFields = {
  locationText: z.string().max(200).trim().optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
};

export const initiateTransferSchema = z.object({
  batchId: z.string().uuid(),
  toOrgId: z.string().uuid(),
  note: z.string().max(500).trim().optional(),
  ...locationFields,
});

export type InitiateTransferInput = z.infer<typeof initiateTransferSchema>;

export const resolveTransferSchema = z.object({
  note: z.string().max(500).trim().optional(),
  ...locationFields,
});

export type ResolveTransferInput = z.infer<typeof resolveTransferSchema>;

export const sellBatchSchema = z.object({
  locationText: z.string().max(200).trim().optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  note: z.string().max(500).trim().optional(),
});

export type SellBatchInput = z.infer<typeof sellBatchSchema>;

export const recallBatchSchema = z.object({
  reason: z.string().min(5).max(500).trim(),
  locationText: z.string().max(200).trim().optional(),
});

export type RecallBatchInput = z.infer<typeof recallBatchSchema>;

export const milestoneEventSchema = z.object({
  type: z.enum(['SHIPPED', 'RECEIVED', 'STORED', 'LISTED_FOR_SALE']),
  note: z.string().max(500).trim().optional(),
  ...locationFields,
});

export type MilestoneEventInput = z.infer<typeof milestoneEventSchema>;

export const listTransfersQuerySchema = paginationQuerySchema.extend({
  incoming: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  status: z.nativeEnum(TransferStatus).optional(),
  batchId: z.string().uuid().optional(),
});

export type ListTransfersQuery = z.infer<typeof listTransfersQuerySchema>;

export const listCustodyEventsQuerySchema = paginationQuerySchema.extend({
  batchId: z.string().uuid().optional(),
});

export type ListCustodyEventsQuery = z.infer<typeof listCustodyEventsQuerySchema>;

export class InitiateTransferDto {
  @ApiProperty({ format: 'uuid' })
  batchId!: string;

  @ApiProperty({ format: 'uuid' })
  toOrgId!: string;

  @ApiPropertyOptional({ example: 'Dispatched via refrigerated van #12' })
  note?: string;

  @ApiPropertyOptional({ example: 'Pune Hub' })
  locationText?: string;

  @ApiPropertyOptional({ example: 18.5204 })
  latitude?: number;

  @ApiPropertyOptional({ example: 73.8567 })
  longitude?: number;
}

export class ResolveTransferDto {
  @ApiPropertyOptional({ example: 'Seal intact, temperature logged at 4C' })
  note?: string;

  @ApiPropertyOptional({ example: 'Mumbai Depot' })
  locationText?: string;

  @ApiPropertyOptional()
  latitude?: number;

  @ApiPropertyOptional()
  longitude?: number;
}

export class SellBatchDto {
  @ApiPropertyOptional({ example: 'CityCare Pharmacy, Bandra' })
  locationText?: string;

  @ApiPropertyOptional()
  latitude?: number;

  @ApiPropertyOptional()
  longitude?: number;

  @ApiPropertyOptional({ example: 'Counter sale to end consumer' })
  note?: string;
}

export class RecallBatchDto {
  @ApiProperty({ example: 'Quality deviation detected during stability testing' })
  reason!: string;

  @ApiPropertyOptional({ example: 'Regulatory QA Desk' })
  locationText?: string;
}

export class MilestoneEventDto {
  @ApiProperty({ enum: ['SHIPPED', 'RECEIVED', 'STORED', 'LISTED_FOR_SALE'] })
  type!: 'SHIPPED' | 'RECEIVED' | 'STORED' | 'LISTED_FOR_SALE';

  @ApiPropertyOptional({ example: 'Cold room B2' })
  locationText?: string;

  @ApiPropertyOptional()
  latitude?: number;

  @ApiPropertyOptional()
  longitude?: number;

  @ApiPropertyOptional()
  note?: string;
}
