import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BatchStatus } from '@prisma/client';
import { z } from 'zod';
import { paginationQuerySchema } from '../../../common/utils/pagination';

export const createBatchSchema = z
  .object({
    productId: z.string().uuid(),
    batchNumber: z.string().min(2).max(80).trim(),
    quantity: z.coerce.number().int().positive().max(100_000_000),
    manufacturingDate: z.coerce.date(),
    expiryDate: z.coerce.date(),
    locationText: z.string().max(200).trim().optional(),
  })
  .refine((data) => data.expiryDate.getTime() > data.manufacturingDate.getTime(), {
    path: ['expiryDate'],
    message: 'expiryDate must be later than manufacturingDate',
  });

export type CreateBatchInput = z.infer<typeof createBatchSchema>;

export const updateBatchSchema = z.object({
  quantity: z.coerce.number().int().positive().max(100_000_000).optional(),
  manufacturingDate: z.coerce.date().optional(),
  expiryDate: z.coerce.date().optional(),
});

export type UpdateBatchInput = z.infer<typeof updateBatchSchema>;

export const listBatchesQuerySchema = paginationQuerySchema.extend({
  status: z.nativeEnum(BatchStatus).optional(),
  productId: z.string().uuid().optional(),
  search: z.string().max(80).trim().optional(),
});

export type ListBatchesQuery = z.infer<typeof listBatchesQuerySchema>;

export class CreateBatchDto {
  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty({ example: 'BATCH-2026-001' })
  batchNumber!: string;

  @ApiProperty({ example: 1000, minimum: 1 })
  quantity!: number;

  @ApiProperty({ example: '2026-01-15T00:00:00.000Z' })
  manufacturingDate!: string;

  @ApiProperty({ example: '2028-01-15T00:00:00.000Z' })
  expiryDate!: string;

  @ApiPropertyOptional({ example: 'Plant A, Pune' })
  locationText?: string;
}

export class UpdateBatchDto {
  @ApiPropertyOptional({ example: 1200, minimum: 1 })
  quantity?: number;

  @ApiPropertyOptional({ example: '2026-01-15T00:00:00.000Z' })
  manufacturingDate?: string;

  @ApiPropertyOptional({ example: '2028-06-15T00:00:00.000Z' })
  expiryDate?: string;
}

export class BatchResponseDto {
  @ApiProperty({ example: '44444444-4444-4444-8444-444444444401' })
  id!: string;

  @ApiProperty({ example: 'BATCH-2026-001' })
  batchNumber!: string;

  @ApiProperty({ example: '33333333-3333-4333-8333-333333333301' })
  productId!: string;

  @ApiProperty({ example: 5000 })
  quantity!: number;

  @ApiProperty({ example: '2026-01-10T08:00:00.000Z' })
  manufacturingDate!: string;

  @ApiProperty({ example: '2028-01-10T08:00:00.000Z' })
  expiryDate!: string;

  @ApiProperty({ enum: BatchStatus, example: BatchStatus.ACTIVE })
  status!: BatchStatus;

  @ApiProperty({ example: 'AT_RETAILER' })
  stage!: string;

  @ApiProperty({ example: '11111111-1111-4111-8111-111111111104' })
  currentHolderId!: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: null })
  recallReason!: string | null;
}
