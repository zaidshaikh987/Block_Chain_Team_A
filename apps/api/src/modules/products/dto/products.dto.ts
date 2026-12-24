import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { z } from 'zod';
import { paginationQuerySchema } from '../../../common/utils/pagination';

export const productCodeRegex = /^PRD-[A-Z0-9]{8}$/;

export const createProductSchema = z.object({
  productCode: z
    .string()
    .regex(productCodeRegex, 'productCode must match ^PRD-[A-Z0-9]{8}$')
    .optional(),
  name: z.string().min(2).max(160).trim(),
  brand: z.string().min(1).max(120).trim().nullable().optional(),
  description: z.string().max(2000).trim().nullable().optional(),
  category: z.string().min(1).max(100).trim().nullable().optional(),
  sku: z.string().min(1).max(80).trim().nullable().optional(),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;

export const updateProductSchema = z.object({
  name: z.string().min(2).max(160).trim().optional(),
  brand: z.string().min(1).max(120).trim().nullable().optional(),
  description: z.string().max(2000).trim().nullable().optional(),
  category: z.string().min(1).max(100).trim().nullable().optional(),
  sku: z.string().min(1).max(80).trim().nullable().optional(),
});

export type UpdateProductInput = z.infer<typeof updateProductSchema>;

export const listProductsQuerySchema = paginationQuerySchema.extend({
  search: z.string().max(120).trim().optional(),
  category: z.string().max(100).trim().optional(),
});

export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;

export class CreateProductDto {
  @ApiPropertyOptional({ example: 'PRD-A1B2C3D4', pattern: '^PRD-[A-Z0-9]{8}$' })
  productCode?: string;

  @ApiProperty({ example: 'Paracetamol 500mg Tablets' })
  name!: string;

  @ApiPropertyOptional({ type: String, example: 'ApexRelief', nullable: true })
  brand?: string | null;

  @ApiPropertyOptional({ type: String, example: 'Blister pack of 10 tablets', nullable: true })
  description?: string | null;

  @ApiPropertyOptional({ type: String, example: 'Pharmaceuticals', nullable: true })
  category?: string | null;

  @ApiPropertyOptional({ type: String, example: 'APEX-PARA-500', nullable: true })
  sku?: string | null;
}

export class UpdateProductDto {
  @ApiPropertyOptional({ example: 'Paracetamol 500mg Film-Coated' })
  name?: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'ApexRelief' })
  brand?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Updated pack description' })
  description?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Pharmaceuticals' })
  category?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'APEX-PARA-500' })
  sku?: string | null;
}

export class ProductResponseDto {
  @ApiProperty({ example: '33333333-3333-4333-8333-333333333301' })
  id!: string;

  @ApiProperty({ example: 'PRD-APEX0001' })
  productCode!: string;

  @ApiProperty({ example: 'Paracetamol 500mg Tablets' })
  name!: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'ApexRelief' })
  brand!: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'GMP-certified analgesic blister pack (10x10 tablets).',
  })
  description!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Pharmaceuticals' })
  category!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'APEX-PARA-500' })
  sku!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: null })
  imageKey!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: null })
  imageUrl!: string | null;

  @ApiProperty({ example: '11111111-1111-4111-8111-111111111101' })
  manufacturerId!: string;
}
