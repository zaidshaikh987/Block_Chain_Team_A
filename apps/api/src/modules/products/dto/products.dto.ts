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

  @ApiPropertyOptional({ example: 'AcmeRelief', nullable: true })
  brand?: string | null;

  @ApiPropertyOptional({ example: 'Blister pack of 10 tablets', nullable: true })
  description?: string | null;

  @ApiPropertyOptional({ example: 'Pharmaceuticals', nullable: true })
  category?: string | null;

  @ApiPropertyOptional({ example: 'ACME-PARA-500', nullable: true })
  sku?: string | null;
}

export class UpdateProductDto {
  @ApiPropertyOptional({ example: 'Paracetamol 500mg Film-Coated' })
  name?: string;

  @ApiPropertyOptional({ nullable: true })
  brand?: string | null;

  @ApiPropertyOptional({ nullable: true })
  description?: string | null;

  @ApiPropertyOptional({ nullable: true })
  category?: string | null;

  @ApiPropertyOptional({ nullable: true })
  sku?: string | null;
}

export class ProductResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'PRD-A1B2C3D4' })
  productCode!: string;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  brand!: string | null;

  @ApiPropertyOptional({ nullable: true })
  description!: string | null;

  @ApiPropertyOptional({ nullable: true })
  category!: string | null;

  @ApiPropertyOptional({ nullable: true })
  sku!: string | null;

  @ApiPropertyOptional({ nullable: true })
  imageKey!: string | null;

  @ApiPropertyOptional({ nullable: true })
  imageUrl!: string | null;

  @ApiProperty()
  manufacturerId!: string;
}
