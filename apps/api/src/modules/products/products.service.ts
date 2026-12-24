import { Injectable, Logger } from '@nestjs/common';
import { Prisma, Product, Role } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import { AuthenticatedUser } from '../../common/types/auth-user';
import { generateProductCode } from '../../common/utils/crypto';
import { buildPaginationMeta, parseSortOrder } from '../../common/utils/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { CreateProductInput, ListProductsQuery, UpdateProductInput } from './dto/products.dto';

const ALLOWED_PRODUCT_SORTS = ['createdAt', 'updatedAt', 'name', 'productCode'] as const;

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
  ) {}

  async create(input: CreateProductInput, user: AuthenticatedUser) {
    if (!user.orgId || user.role !== Role.MANUFACTURER) {
      throw AppError.forbidden('Only manufacturer organizations may register products');
    }

    const productCode = input.productCode ?? generateProductCode();
    const product = await this.prisma.product.create({
      data: {
        productCode,
        name: input.name,
        brand: input.brand ?? null,
        description: input.description ?? null,
        category: input.category ?? null,
        sku: input.sku ?? null,
        manufacturerId: user.orgId,
      },
      include: {
        organization: {
          select: { id: true, name: true, country: true },
        },
      },
    });

    return this.attachImageUrl(product);
  }

  async list(query: ListProductsQuery, user: AuthenticatedUser) {
    const where: Prisma.ProductWhereInput = { deletedAt: null };

    if (user.role === Role.MANUFACTURER) {
      where.manufacturerId = user.orgId ?? '';
    } else if (user.role !== Role.ADMIN) {
      where.batches = {
        some: {
          OR: [
            { currentHolderId: user.orgId ?? '' },
            { events: { some: { actorOrgId: user.orgId ?? '' } } },
          ],
        },
      };
    }

    if (query.category) {
      where.category = query.category;
    }
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { productCode: { contains: query.search, mode: 'insensitive' } },
        { brand: { contains: query.search, mode: 'insensitive' } },
        { sku: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const orderBy = parseSortOrder(query.sort, ALLOWED_PRODUCT_SORTS, 'createdAt', 'desc');
    const skip = (query.page - 1) * query.limit;

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        orderBy,
        skip,
        take: query.limit,
        include: {
          organization: {
            select: { id: true, name: true, country: true },
          },
          _count: { select: { batches: true } },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    const data = await Promise.all(rows.map((row) => this.attachImageUrl(row)));
    return {
      data,
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getById(id: string, user: AuthenticatedUser) {
    const product = await this.prisma.product.findFirst({
      where: { id, deletedAt: null },
      include: {
        organization: {
          select: { id: true, name: true, country: true },
        },
        _count: { select: { batches: true } },
      },
    });
    if (!product) {
      throw AppError.notFound('Product not found');
    }

    await this.assertCanRead(product, user);
    return this.attachImageUrl(product);
  }

  async update(id: string, input: UpdateProductInput, user: AuthenticatedUser) {
    const product = await this.prisma.product.findFirst({ where: { id, deletedAt: null } });
    if (!product) {
      throw AppError.notFound('Product not found');
    }
    this.assertCanWrite(product, user);

    const updated = await this.prisma.product.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.brand !== undefined ? { brand: input.brand } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.sku !== undefined ? { sku: input.sku } : {}),
      },
      include: {
        organization: {
          select: { id: true, name: true, country: true },
        },
      },
    });
    return this.attachImageUrl(updated);
  }

  async softDelete(id: string, user: AuthenticatedUser) {
    const product = await this.prisma.product.findFirst({ where: { id, deletedAt: null } });
    if (!product) {
      throw AppError.notFound('Product not found');
    }
    this.assertCanWrite(product, user);

    await this.prisma.product.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { deleted: true, id };
  }

  async uploadImage(id: string, file: Express.Multer.File | undefined, user: AuthenticatedUser) {
    const product = await this.prisma.product.findFirst({ where: { id, deletedAt: null } });
    if (!product) {
      throw AppError.notFound('Product not found');
    }
    this.assertCanWrite(product, user);

    if (!file || !file.buffer) {
      throw AppError.validationFailed([{ path: 'file', message: 'Image file is required' }]);
    }

    const uploaded = await this.storageService.uploadProductImage(product.id, file.buffer);
    const updated = await this.prisma.product.update({
      where: { id },
      data: { imageKey: uploaded.key },
      include: {
        organization: {
          select: { id: true, name: true, country: true },
        },
      },
    });

    const imageUrl = await this.safePresignedUrl(uploaded.key);
    return {
      ...updated,
      imageUrl,
      upload: {
        key: uploaded.key,
        contentType: uploaded.contentType,
        size: uploaded.size,
      },
    };
  }

  private async assertCanRead(product: Product, user: AuthenticatedUser): Promise<void> {
    if (user.role === Role.ADMIN) {
      return;
    }
    if (user.role === Role.MANUFACTURER && product.manufacturerId === user.orgId) {
      return;
    }
    if (!user.orgId) {
      throw AppError.forbidden();
    }
    const associated = await this.prisma.batch.findFirst({
      where: {
        productId: product.id,
        OR: [
          { currentHolderId: user.orgId },
          { events: { some: { actorOrgId: user.orgId } } },
        ],
      },
      select: { id: true },
    });
    if (!associated) {
      throw AppError.forbidden('You do not have access to this product');
    }
  }

  private assertCanWrite(product: Product, user: AuthenticatedUser): void {
    if (user.role === Role.ADMIN) {
      return;
    }
    if (user.role === Role.MANUFACTURER && product.manufacturerId === user.orgId) {
      return;
    }
    throw AppError.forbidden('Only the owning manufacturer or an administrator may modify this product');
  }

  private async attachImageUrl<T extends { imageKey: string | null }>(
    product: T,
  ): Promise<T & { imageUrl: string | null }> {
    const imageUrl = product.imageKey ? await this.safePresignedUrl(product.imageKey) : null;
    return { ...product, imageUrl };
  }

  private async safePresignedUrl(key: string): Promise<string | null> {
    try {
      return await this.storageService.getPresignedUrl(key);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Failed to generate presigned URL for key=${key}: ${msg}`);
      return null;
    }
  }
}
