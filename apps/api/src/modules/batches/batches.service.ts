import { Injectable } from '@nestjs/common';
import { BatchStatus, CustodyEventType, Prisma, Role } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import { AuthenticatedUser } from '../../common/types/auth-user';
import { buildPaginationMeta, parseSortOrder } from '../../common/utils/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { deriveBatchStage } from '../custody/custody-policy';
import { LedgerService } from '../ledger/ledger.service';
import { QrService } from '../qr/qr.service';
import { CreateBatchInput, ListBatchesQuery, UpdateBatchInput } from './dto/batches.dto';

const ALLOWED_BATCH_SORTS = ['createdAt', 'updatedAt', 'expiryDate', 'batchNumber', 'status'] as const;

@Injectable()
export class BatchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledgerService: LedgerService,
    private readonly qrService: QrService,
  ) {}

  async create(input: CreateBatchInput, user: AuthenticatedUser) {
    if (!user.orgId || user.role !== Role.MANUFACTURER) {
      throw AppError.forbidden('Only manufacturer organizations may create batches');
    }
    const actorOrgId = user.orgId;

    const product = await this.prisma.product.findFirst({
      where: { id: input.productId, deletedAt: null },
    });
    if (!product) {
      throw AppError.notFound('Product not found');
    }
    if (product.manufacturerId !== actorOrgId) {
      throw AppError.forbidden('You may only create batches for your own products');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const batch = await tx.batch.create({
        data: {
          productId: product.id,
          batchNumber: input.batchNumber,
          quantity: input.quantity,
          manufacturingDate: input.manufacturingDate,
          expiryDate: input.expiryDate,
          status: BatchStatus.ACTIVE,
          currentHolderId: actorOrgId,
        },
        include: {
          product: { select: { id: true, productCode: true, name: true, manufacturerId: true } },
          currentHolder: { select: { id: true, name: true, type: true, country: true } },
        },
      });

      const { event } = await this.ledgerService.appendEventTx(tx, {
        batchId: batch.id,
        type: CustodyEventType.BATCH_CREATED,
        actorUserId: user.id,
        actorOrgId,
        fromStatus: null,
        toStatus: BatchStatus.ACTIVE,
        locationText: input.locationText ?? null,
        metadata: {
          batchNumber: batch.batchNumber,
          quantity: batch.quantity,
          productCode: product.productCode,
        },
      });

      const { bundle } = await this.qrService.createActiveTokenTx(tx, batch.id);

      return {
        ...batch,
        stage: deriveBatchStage(batch.currentHolder.type, batch.status),
        genesisEventHash: event.hash,
        qr: {
          payload: bundle.signedPayload,
          verifyUrl: bundle.verifyUrl,
          expiresAt: bundle.expiresAt,
        },
      };
    });

    return created;
  }

  async list(query: ListBatchesQuery, user: AuthenticatedUser) {
    const where: Prisma.BatchWhereInput = {};
    if (user.role !== Role.ADMIN) {
      const orgId = user.orgId ?? '';
      where.OR = [
        { currentHolderId: orgId },
        { product: { manufacturerId: orgId } },
        { events: { some: { actorOrgId: orgId } } },
        { transfers: { some: { toOrgId: orgId } } },
      ];
    }
    if (query.status) {
      where.status = query.status;
    }
    if (query.productId) {
      where.productId = query.productId;
    }
    if (query.search) {
      where.batchNumber = { contains: query.search, mode: 'insensitive' };
    }

    const orderBy = parseSortOrder(query.sort, ALLOWED_BATCH_SORTS, 'createdAt', 'desc');
    const skip = (query.page - 1) * query.limit;

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.batch.findMany({
        where,
        orderBy,
        skip,
        take: query.limit,
        include: {
          product: { select: { id: true, productCode: true, name: true, manufacturerId: true } },
          currentHolder: { select: { id: true, name: true, type: true, country: true } },
        },
      }),
      this.prisma.batch.count({ where }),
    ]);

    return {
      data: rows.map((row) => ({
        ...row,
        stage: deriveBatchStage(row.currentHolder.type, row.status),
      })),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getById(id: string, user: AuthenticatedUser) {
    const batch = await this.findAndAuthorizeRead(id, user);
    return {
      ...batch,
      stage: deriveBatchStage(batch.currentHolder.type, batch.status),
    };
  }

  async update(id: string, input: UpdateBatchInput, user: AuthenticatedUser) {
    const batch = await this.prisma.batch.findUnique({
      where: { id },
      include: {
        product: { select: { manufacturerId: true } },
        _count: { select: { transfers: true } },
      },
    });
    if (!batch) {
      throw AppError.notFound('Batch not found');
    }
    if (user.role !== Role.MANUFACTURER || batch.product.manufacturerId !== user.orgId) {
      throw AppError.forbidden('Only the owning manufacturer may edit a batch');
    }
    if (batch.status === BatchStatus.RECALLED) {
      throw AppError.batchRecalled();
    }
    if (
      batch.status !== BatchStatus.ACTIVE ||
      batch.currentHolderId !== user.orgId ||
      batch._count.transfers > 0
    ) {
      throw AppError.conflict('Batches may only be edited prior to any transfer');
    }

    const nextMfg = input.manufacturingDate ?? batch.manufacturingDate;
    const nextExp = input.expiryDate ?? batch.expiryDate;
    if (nextExp.getTime() <= nextMfg.getTime()) {
      throw AppError.validationFailed([
        { path: 'expiryDate', message: 'expiryDate must be later than manufacturingDate' },
      ]);
    }

    const updated = await this.prisma.batch.update({
      where: { id },
      data: {
        ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
        ...(input.manufacturingDate !== undefined
          ? { manufacturingDate: input.manufacturingDate }
          : {}),
        ...(input.expiryDate !== undefined ? { expiryDate: input.expiryDate } : {}),
      },
      include: {
        product: { select: { id: true, productCode: true, name: true, manufacturerId: true } },
        currentHolder: { select: { id: true, name: true, type: true, country: true } },
      },
    });

    return {
      ...updated,
      stage: deriveBatchStage(updated.currentHolder.type, updated.status),
    };
  }

  async getHistory(id: string, user: AuthenticatedUser) {
    await this.findAndAuthorizeRead(id, user);

    const events = await this.prisma.custodyEvent.findMany({
      where: { batchId: id },
      orderBy: { seq: 'asc' },
      include: {
        actor: { select: { id: true, fullName: true, role: true } },
        ledgerEntry: {
          include: {
            anchor: {
              select: {
                id: true,
                status: true,
                merkleRoot: true,
                txHash: true,
                blockNumber: true,
                chainId: true,
                anchoredAt: true,
              },
            },
          },
        },
      },
    });

    const orgIds = Array.from(new Set(events.map((event) => event.actorOrgId)));
    const orgs =
      orgIds.length > 0
        ? await this.prisma.organization.findMany({
            where: { id: { in: orgIds } },
            select: { id: true, name: true, type: true, country: true },
          })
        : [];
    const orgMap = new Map(orgs.map((org) => [org.id, org]));

    return {
      batchId: id,
      data: events.map((event) => ({
        ...event,
        actorOrg: orgMap.get(event.actorOrgId) ?? null,
      })),
    };
  }

  async getQrPng(id: string, user: AuthenticatedUser) {
    await this.findAndAuthorizeRead(id, user);
    return this.qrService.renderPng(id);
  }

  async getQrSvg(id: string, user: AuthenticatedUser) {
    await this.findAndAuthorizeRead(id, user);
    return this.qrService.renderSvg(id);
  }

  async rotateQr(id: string, user: AuthenticatedUser) {
    await this.assertCanManageQr(id, user);
    return this.qrService.rotateForBatch(id);
  }

  async revokeQr(id: string, user: AuthenticatedUser) {
    await this.assertCanManageQr(id, user);
    return this.qrService.revokeForBatch(id);
  }

  async getProof(id: string, user: AuthenticatedUser) {
    return this.ledgerService.getBatchProof(id, user);
  }

  private async findAndAuthorizeRead(id: string, user: AuthenticatedUser) {
    const batch = await this.prisma.batch.findUnique({
      where: { id },
      include: {
        product: {
          select: { id: true, productCode: true, name: true, manufacturerId: true, brand: true },
        },
        currentHolder: { select: { id: true, name: true, type: true, country: true } },
        events: { select: { actorOrgId: true } },
        transfers: { select: { toOrgId: true, fromOrgId: true } },
        qrTokens: {
          where: { status: 'ACTIVE' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { id: true, status: true, expiresAt: true, scanCount: true, lastScanAt: true },
        },
      },
    });
    if (!batch) {
      throw AppError.notFound('Batch not found');
    }

    if (user.role !== Role.ADMIN) {
      const orgId = user.orgId;
      const allowed =
        orgId !== null &&
        (batch.currentHolderId === orgId ||
          batch.product.manufacturerId === orgId ||
          batch.events.some((event) => event.actorOrgId === orgId) ||
          batch.transfers.some((tr) => tr.toOrgId === orgId || tr.fromOrgId === orgId));
      if (!allowed) {
        throw AppError.forbidden('You do not have access to this batch');
      }
    }

    const { events: _events, transfers: _transfers, ...rest } = batch;
    return rest;
  }

  private async assertCanManageQr(id: string, user: AuthenticatedUser): Promise<void> {
    const batch = await this.prisma.batch.findUnique({
      where: { id },
      include: { product: { select: { manufacturerId: true } } },
    });
    if (!batch) {
      throw AppError.notFound('Batch not found');
    }
    if (user.role === Role.ADMIN) {
      return;
    }
    if (
      user.orgId &&
      (batch.currentHolderId === user.orgId || batch.product.manufacturerId === user.orgId)
    ) {
      return;
    }
    throw AppError.forbidden('Only the owning manufacturer, current holder, or admin may manage QR tokens');
  }
}
