import { z } from 'zod';
import { PaginationMeta } from '@supply-chain/contracts';

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.string().optional(),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const uuidParamSchema = z.string().uuid('Must be a valid UUID');

export function buildPaginationMeta(page: number, limit: number, total: number): PaginationMeta {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export function parseSortOrder(
  sort: string | undefined,
  allowedFields: readonly string[],
  defaultField: string,
  defaultDirection: 'asc' | 'desc' = 'desc',
): Record<string, 'asc' | 'desc'> {
  if (!sort) {
    return { [defaultField]: defaultDirection };
  }
  const descending = sort.startsWith('-');
  const rawField = descending ? sort.slice(1) : sort;
  const parts = rawField.split(':');
  const field = parts[0] ?? defaultField;
  const explicitDir = parts[1];

  if (!allowedFields.includes(field)) {
    return { [defaultField]: defaultDirection };
  }
  if (explicitDir === 'asc' || explicitDir === 'desc') {
    return { [field]: explicitDir };
  }
  return { [field]: descending ? 'desc' : 'asc' };
}
