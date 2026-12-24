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
  @ApiProperty()
  id!: string;

  @ApiProperty()
  batchNumber!: string;

  @ApiProperty()
  productId!: string;

  @ApiProperty()
  quantity!: number;

  @ApiProperty()
  manufacturingDate!: string;

  @ApiProperty()
  expiryDate!: string;

  @ApiProperty({ enum: BatchStatus })
  status!: BatchStatus;

  @ApiProperty({ example: 'AT_MANUFACTURER' })
  stage!: string;

  @ApiProperty()
  currentHolderId!: string;

  @ApiPropertyOptional({ nullable: true })
  recallReason!: string | null;
}
