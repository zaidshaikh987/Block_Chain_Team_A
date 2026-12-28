import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  BatchStatus,
  CustodyEventType,
  OrgStatus,
  OrgType,
  Prisma,
  Role,
  TransferStatus,
} from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import { AuthenticatedUser } from '../../common/types/auth-user';
import { buildPaginationMeta, parseSortOrder } from '../../common/utils/pagination';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../prisma/prisma.service';
import { LedgerService } from '../ledger/ledger.service';
import { MailService } from '../mail/mail.service';
import { QrService } from '../qr/qr.service';
import {
  isBatchStatusTransitionAllowed,
  isTerminalBatchStatus,
  isTransferRouteAllowed,
} from './custody-policy';
import {
  InitiateTransferInput,
  ListCustodyEventsQuery,
  ListTransfersQuery,
  MilestoneEventInput,
  RecallBatchInput,
  ResolveTransferInput,
  SellBatchInput,
} from './dto/custody.dto';

interface LockedBatchRow {
  id: string;
  status: BatchStatus;
  current_holder_id: string;
  batch_number: string;
  product_id: string;
}

interface LockedTransferRow {
  id: string;
  batch_id: string;
  from_org_id: string;
  to_org_id: string;
  status: TransferStatus;
  expires_at: Date;
}

const ALLOWED_TRANSFER_SORTS = ['createdAt', 'expiresAt', 'resolvedAt', 'status'] as const;

@Injectable()
export class CustodyService {
  private readonly logger = new Logger(CustodyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly ledgerService: LedgerService,
    private readonly qrService: QrService,
    private readonly mailService: MailService,
  ) {}

  async initiateTransfer(input: InitiateTransferInput, user: AuthenticatedUser) {
    if (!user.orgId || !user.orgType) {
      throw AppError.forbidden('Only organization-affiliated users may initiate transfers');
    }
    const actorOrgId = user.orgId;
    const actorOrgType = user.orgType;

    const result = await this.prisma.$transaction(async (tx) => {
      const batchRows = await tx.$queryRaw<LockedBatchRow[]>`
        SELECT id, status, current_holder_id, batch_number, product_id
        FROM "batches"
        WHERE id = ${input.batchId}::uuid
        FOR UPDATE
      `;
      const batch = batchRows[0];
      if (!batch) {
        throw AppError.notFound('Batch not found');
      }

      if (batch.current_holder_id !== actorOrgId) {
        throw AppError.notHolder();
      }
      if (batch.status === BatchStatus.RECALLED) {
        throw AppError.batchRecalled();
      }
      if (batch.status === BatchStatus.SOLD) {
        throw AppError.conflict('Cannot transfer a batch that has already been sold');
      }

      const pendingTransfer = await tx.transfer.findFirst({
        where: { batchId: batch.id, status: TransferStatus.PENDING },
        select: { id: true },
      });
      if (pendingTransfer || batch.status === BatchStatus.IN_TRANSIT) {
        throw AppError.transferAlreadyPending();
      }

      const toOrg = await tx.organization.findUnique({ where: { id: input.toOrgId } });
      if (!toOrg) {
        throw AppError.notFound('Target organization not found');
      }
      if (toOrg.status !== OrgStatus.APPROVED) {
        throw AppError.conflict('Target organization must be APPROVED to receive transfers');
      }

      if (
        !isTransferRouteAllowed(
          this.config.workflowMode,
          actorOrgType,
          toOrg.type,
          actorOrgId,
          toOrg.id,
        )
      ) {
        throw AppError.conflict(
          `Transfer from ${actorOrgType} to ${toOrg.type} is not permitted under WORKFLOW_MODE=${this.config.workflowMode}`,
        );
      }

      if (!isBatchStatusTransitionAllowed(batch.status, BatchStatus.IN_TRANSIT)) {
        throw AppError.conflict(`Cannot transition batch from ${batch.status} to IN_TRANSIT`);
      }

      const expiresAt = new Date(Date.now() + this.config.transferTtlHours * 60 * 60 * 1000);
      const transfer = await tx.transfer.create({
        data: {
          batchId: batch.id,
          fromOrgId: actorOrgId,
          toOrgId: toOrg.id,
          status: TransferStatus.PENDING,
          initiatedById: user.id,
          note: input.note ?? null,
          expiresAt,
        },
      });

      await tx.batch.update({
        where: { id: batch.id },
        data: { status: BatchStatus.IN_TRANSIT },
      });

      const { event } = await this.ledgerService.appendEventTx(tx, {
        batchId: batch.id,
        type: CustodyEventType.TRANSFER_INITIATED,
        actorUserId: user.id,
        actorOrgId,
        fromStatus: batch.status,
        toStatus: BatchStatus.IN_TRANSIT,
        locationText: input.locationText ?? null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        metadata: {
          transferId: transfer.id,
          toOrgId: toOrg.id,
          toOrgType: toOrg.type,
          note: input.note ?? null,
        },
      });

      const fromOrg = await tx.organization.findUnique({
        where: { id: actorOrgId },
        select: { name: true },
      });

      return { transfer, event, batchNumber: batch.batch_number, toOrg, fromOrgName: fromOrg?.name ?? '' };
    });

    this.notifyTransferReceived(
      result.toOrg.id,
      result.batchNumber,
      result.fromOrgName,
      result.transfer.id,
    );

    return { transfer: result.transfer, event: result.event };
  }

  async acceptTransfer(transferId: string, input: ResolveTransferInput, user: AuthenticatedUser) {
    if (!user.orgId) {
      throw AppError.forbidden('Only organization-affiliated users may accept transfers');
    }
    const actorOrgId = user.orgId;

    const outcome = await this.prisma.$transaction(async (tx) => {
      const transferRows = await tx.$queryRaw<LockedTransferRow[]>`
        SELECT id, batch_id, from_org_id, to_org_id, status, expires_at
        FROM "transfers"
        WHERE id = ${transferId}::uuid
        FOR UPDATE
      `;
      const lockedTransfer = transferRows[0];
      if (!lockedTransfer) {
        throw AppError.notFound('Transfer not found');
      }

      if (lockedTransfer.to_org_id !== actorOrgId) {
        throw AppError.notTarget();
      }

      const batchRows = await tx.$queryRaw<LockedBatchRow[]>`
        SELECT id, status, current_holder_id, batch_number, product_id
        FROM "batches"
        WHERE id = ${lockedTransfer.batch_id}::uuid
        FOR UPDATE
      `;
      const batch = batchRows[0];
      if (!batch) {
        throw AppError.notFound('Batch not found');
      }

      if (batch.status === BatchStatus.RECALLED) {
        throw AppError.batchRecalled();
      }
      if (lockedTransfer.status !== TransferStatus.PENDING) {
        throw AppError.conflict(`Transfer cannot be accepted because it is ${lockedTransfer.status}`);
      }

      // Live expiry check: authoritative even if cleanup cron has not run.
      if (new Date(lockedTransfer.expires_at).getTime() <= Date.now()) {
        await tx.transfer.update({
          where: { id: lockedTransfer.id },
          data: { status: TransferStatus.EXPIRED, resolvedAt: new Date() },
        });
        await tx.batch.update({
          where: { id: batch.id },
          data: { status: BatchStatus.ACTIVE },
        });
        await this.ledgerService.appendEventTx(tx, {
          batchId: batch.id,
          type: CustodyEventType.TRANSFER_EXPIRED,
          actorUserId: user.id,
          actorOrgId,
          fromStatus: batch.status,
          toStatus: BatchStatus.ACTIVE,
          metadata: {
            transferId: lockedTransfer.id,
            reason: 'expired_on_accept_attempt',
          },
        });
        return { kind: 'EXPIRED' as const };
      }

      const transfer = await tx.transfer.update({
        where: { id: lockedTransfer.id },
        data: {
          status: TransferStatus.ACCEPTED,
          acceptedById: user.id,
          resolvedAt: new Date(),
          ...(input.note !== undefined ? { note: input.note } : {}),
        },
      });

      const updatedBatch = await tx.batch.update({
        where: { id: batch.id },
        data: {
          status: BatchStatus.ACTIVE,
          currentHolderId: actorOrgId,
        },
      });

      const { event } = await this.ledgerService.appendEventTx(tx, {
        batchId: batch.id,
        type: CustodyEventType.TRANSFER_ACCEPTED,
        actorUserId: user.id,
        actorOrgId,
        fromStatus: batch.status,
        toStatus: BatchStatus.ACTIVE,
        locationText: input.locationText ?? null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        metadata: {
          transferId: transfer.id,
          fromOrgId: lockedTransfer.from_org_id,
          note: input.note ?? null,
        },
      });

      const toOrg = await tx.organization.findUnique({
        where: { id: actorOrgId },
        select: { name: true },
      });

      return {
        kind: 'ACCEPTED' as const,
        transfer,
        batch: updatedBatch,
        event,
        fromOrgId: lockedTransfer.from_org_id,
        toOrgName: toOrg?.name ?? '',
      };
    });

    if (outcome.kind === 'EXPIRED') {
      throw AppError.transferExpired();
    }

    this.notifyTransferAccepted(
      outcome.fromOrgId,
      outcome.batch.batchNumber,
      outcome.toOrgName,
      outcome.transfer.id,
    );

    return {
      transfer: outcome.transfer,
      batch: outcome.batch,
      event: outcome.event,
    };
  }

  async rejectTransfer(transferId: string, input: ResolveTransferInput, user: AuthenticatedUser) {
    if (!user.orgId) {
      throw AppError.forbidden('Only organization-affiliated users may reject transfers');
    }
    const actorOrgId = user.orgId;

    return this.prisma.$transaction(async (tx) => {
      const transferRows = await tx.$queryRaw<LockedTransferRow[]>`
        SELECT id, batch_id, from_org_id, to_org_id, status, expires_at
        FROM "transfers"
        WHERE id = ${transferId}::uuid
        FOR UPDATE
      `;
      const lockedTransfer = transferRows[0];
      if (!lockedTransfer) {
        throw AppError.notFound('Transfer not found');
      }
      if (lockedTransfer.to_org_id !== actorOrgId) {
        throw AppError.notTarget();
      }

      const batchRows = await tx.$queryRaw<LockedBatchRow[]>`
        SELECT id, status, current_holder_id, batch_number, product_id
        FROM "batches"
        WHERE id = ${lockedTransfer.batch_id}::uuid
        FOR UPDATE
      `;
      const batch = batchRows[0];
      if (!batch) {
        throw AppError.notFound('Batch not found');
      }

      if (batch.status === BatchStatus.RECALLED) {
        throw AppError.batchRecalled();
      }
      if (lockedTransfer.status !== TransferStatus.PENDING) {
        throw AppError.conflict(`Transfer cannot be rejected because it is ${lockedTransfer.status}`);
      }

      const transfer = await tx.transfer.update({
        where: { id: lockedTransfer.id },
        data: {
          status: TransferStatus.REJECTED,
          resolvedAt: new Date(),
          ...(input.note !== undefined ? { note: input.note } : {}),
        },
      });

      const updatedBatch = await tx.batch.update({
        where: { id: batch.id },
        data: { status: BatchStatus.ACTIVE },
      });

      const { event } = await this.ledgerService.appendEventTx(tx, {
        batchId: batch.id,
        type: CustodyEventType.TRANSFER_REJECTED,
        actorUserId: user.id,
        actorOrgId,
        fromStatus: batch.status,
        toStatus: BatchStatus.ACTIVE,
        locationText: input.locationText ?? null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        metadata: {
          transferId: transfer.id,
          note: input.note ?? null,
        },
      });

      return { transfer, batch: updatedBatch, event };
    });
  }

  async cancelTransfer(transferId: string, input: ResolveTransferInput, user: AuthenticatedUser) {
    if (!user.orgId) {
      throw AppError.forbidden('Only organization-affiliated users may cancel transfers');
    }
    const actorOrgId = user.orgId;

    return this.prisma.$transaction(async (tx) => {
      const transferRows = await tx.$queryRaw<LockedTransferRow[]>`
        SELECT id, batch_id, from_org_id, to_org_id, status, expires_at
        FROM "transfers"
        WHERE id = ${transferId}::uuid
        FOR UPDATE
      `;
      const lockedTransfer = transferRows[0];
      if (!lockedTransfer) {
        throw AppError.notFound('Transfer not found');
      }
      if (lockedTransfer.from_org_id !== actorOrgId) {
        throw AppError.notHolder('Only the initiating organization may cancel this transfer');
      }

      const batchRows = await tx.$queryRaw<LockedBatchRow[]>`
        SELECT id, status, current_holder_id, batch_number, product_id
        FROM "batches"
        WHERE id = ${lockedTransfer.batch_id}::uuid
        FOR UPDATE
      `;
      const batch = batchRows[0];
      if (!batch) {
        throw AppError.notFound('Batch not found');
      }

      if (lockedTransfer.status !== TransferStatus.PENDING) {
        throw AppError.conflict(`Transfer cannot be cancelled because it is ${lockedTransfer.status}`);
      }

      const transfer = await tx.transfer.update({
        where: { id: lockedTransfer.id },
        data: {
          status: TransferStatus.CANCELLED,
          resolvedAt: new Date(),
          ...(input.note !== undefined ? { note: input.note } : {}),
        },
      });

      const nextBatchStatus =
        batch.status === BatchStatus.IN_TRANSIT ? BatchStatus.ACTIVE : batch.status;
      const updatedBatch = await tx.batch.update({
        where: { id: batch.id },
        data: { status: nextBatchStatus },
      });

      const { event } = await this.ledgerService.appendEventTx(tx, {
        batchId: batch.id,
        type: CustodyEventType.TRANSFER_CANCELLED,
        actorUserId: user.id,
        actorOrgId,
        fromStatus: batch.status,
        toStatus: nextBatchStatus,
        locationText: input.locationText ?? null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        metadata: {
          transferId: transfer.id,
          note: input.note ?? null,
        },
      });

      return { transfer, batch: updatedBatch, event };
    });
  }

  async sellBatch(batchId: string, input: SellBatchInput, user: AuthenticatedUser) {
    if (!user.orgId || user.orgType !== OrgType.RETAILER) {
      throw AppError.forbidden('Only retailer organizations may mark batches as SOLD');
    }
    const actorOrgId = user.orgId;

    return this.prisma.$transaction(async (tx) => {
      const batchRows = await tx.$queryRaw<LockedBatchRow[]>`
        SELECT id, status, current_holder_id, batch_number, product_id
        FROM "batches"
        WHERE id = ${batchId}::uuid
        FOR UPDATE
      `;
      const batch = batchRows[0];
      if (!batch) {
        throw AppError.notFound('Batch not found');
      }
      if (batch.current_holder_id !== actorOrgId) {
        throw AppError.notHolder();
      }
      if (batch.status === BatchStatus.RECALLED) {
        throw AppError.batchRecalled();
      }
      if (batch.status === BatchStatus.SOLD) {
        throw AppError.conflict('Batch has already been marked SOLD');
      }
      if (batch.status !== BatchStatus.ACTIVE) {
        throw AppError.conflict(`Cannot sell batch while status is ${batch.status}`);
      }

      const updatedBatch = await tx.batch.update({
        where: { id: batch.id },
        data: { status: BatchStatus.SOLD },
      });

      const { event } = await this.ledgerService.appendEventTx(tx, {
        batchId: batch.id,
        type: CustodyEventType.SOLD,
        actorUserId: user.id,
        actorOrgId,
        fromStatus: batch.status,
        toStatus: BatchStatus.SOLD,
        locationText: input.locationText ?? null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        metadata: {
          buyerActor: 'CUSTOMER',
          note: input.note ?? null,
        },
      });

      return { batch: updatedBatch, event };
    });
  }

  async recallBatch(batchId: string, input: RecallBatchInput, admin: AuthenticatedUser) {
    if (admin.role !== Role.ADMIN) {
      throw AppError.forbidden('Only administrators may recall batches');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const batchRows = await tx.$queryRaw<LockedBatchRow[]>`
        SELECT id, status, current_holder_id, batch_number, product_id
        FROM "batches"
        WHERE id = ${batchId}::uuid
        FOR UPDATE
      `;
      const batch = batchRows[0];
      if (!batch) {
        throw AppError.notFound('Batch not found');
      }
      if (batch.status === BatchStatus.RECALLED) {
        throw AppError.batchRecalled('Batch is already recalled');
      }
      if (isTerminalBatchStatus(batch.status)) {
        throw AppError.conflict(`Cannot recall batch from terminal status ${batch.status}`);
      }

      await tx.transfer.updateMany({
        where: { batchId: batch.id, status: TransferStatus.PENDING },
        data: { status: TransferStatus.CANCELLED, resolvedAt: new Date() },
      });

      const revokedQrCount = await this.qrService.revokeAllForBatchTx(tx, batch.id);

      const updatedBatch = await tx.batch.update({
        where: { id: batch.id },
        data: {
          status: BatchStatus.RECALLED,
          recallReason: input.reason,
        },
        include: {
          product: { select: { name: true, manufacturerId: true } },
        },
      });

      const { event } = await this.ledgerService.appendEventTx(tx, {
        batchId: batch.id,
        type: CustodyEventType.RECALLED,
        actorUserId: admin.id,
        actorOrgId: batch.current_holder_id,
        fromStatus: batch.status,
        toStatus: BatchStatus.RECALLED,
        locationText: input.locationText ?? null,
        metadata: {
          reason: input.reason,
          recalledByAdminId: admin.id,
          revokedQrCount,
        },
      });

      return { batch: updatedBatch, event, revokedQrCount };
    });

    this.notifyRecall(
      [result.batch.currentHolderId, result.batch.product.manufacturerId],
      result.batch.batchNumber,
      result.batch.product.name,
      input.reason,
    );

    return result;
  }

  async recordMilestoneEvent(
    batchId: string,
    input: MilestoneEventInput,
    user: AuthenticatedUser,
  ) {
    if (!user.orgId) {
      throw AppError.forbidden('Only organization-affiliated users may record milestone events');
    }
    const actorOrgId = user.orgId;

    return this.prisma.$transaction(async (tx) => {
      const batchRows = await tx.$queryRaw<LockedBatchRow[]>`
        SELECT id, status, current_holder_id, batch_number, product_id
        FROM "batches"
        WHERE id = ${batchId}::uuid
        FOR UPDATE
      `;
      const batch = batchRows[0];
      if (!batch) {
        throw AppError.notFound('Batch not found');
      }
      if (batch.current_holder_id !== actorOrgId) {
        throw AppError.notHolder();
      }
      if (batch.status === BatchStatus.RECALLED) {
        throw AppError.batchRecalled();
      }
      if (batch.status === BatchStatus.SOLD) {
        throw AppError.conflict('Cannot append milestone events to a sold batch');
      }

      const { event } = await this.ledgerService.appendEventTx(tx, {
        batchId: batch.id,
        type: input.type,
        actorUserId: user.id,
        actorOrgId,
        fromStatus: batch.status,
        toStatus: batch.status,
        locationText: input.locationText ?? null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        metadata: input.note ? { note: input.note } : null,
      });

      return { event };
    });
  }

  async listTransfers(query: ListTransfersQuery, user: AuthenticatedUser) {
    const where: Prisma.TransferWhereInput = {};
    if (user.role === Role.ADMIN) {
      if (query.batchId) {
        where.batchId = query.batchId;
      }
    } else {
      const orgId = user.orgId ?? '';
      if (query.incoming) {
        where.toOrgId = orgId;
      } else {
        where.OR = [{ fromOrgId: orgId }, { toOrgId: orgId }];
      }
      if (query.batchId) {
        where.batchId = query.batchId;
      }
    }
    if (query.status) {
      where.status = query.status;
    }

    const orderBy = parseSortOrder(query.sort, ALLOWED_TRANSFER_SORTS, 'createdAt', 'desc');
    const skip = (query.page - 1) * query.limit;

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.transfer.findMany({
        where,
        orderBy,
        skip,
        take: query.limit,
        include: {
          batch: {
            select: {
              id: true,
              batchNumber: true,
              status: true,
              product: { select: { productCode: true, name: true } },
            },
          },
        },
      }),
      this.prisma.transfer.count({ where }),
    ]);

    const orgIds = Array.from(
      new Set(rows.flatMap((row) => [row.fromOrgId, row.toOrgId])),
    );
    const orgs =
      orgIds.length > 0
        ? await this.prisma.organization.findMany({
            where: { id: { in: orgIds } },
            select: { id: true, name: true, type: true, country: true },
          })
        : [];
    const orgMap = new Map(orgs.map((org) => [org.id, org]));

    return {
      data: rows.map((row) => ({
        ...row,
        fromOrg: orgMap.get(row.fromOrgId) ?? null,
        toOrg: orgMap.get(row.toOrgId) ?? null,
      })),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async listEvents(query: ListCustodyEventsQuery, user: AuthenticatedUser) {
    const where: Prisma.CustodyEventWhereInput = {};
    if (query.batchId) {
      const batch = await this.prisma.batch.findUnique({
        where: { id: query.batchId },
        select: {
          id: true,
          currentHolderId: true,
          product: { select: { manufacturerId: true } },
          events: { select: { actorOrgId: true } },
        },
      });
      if (!batch) {
        throw AppError.notFound('Batch not found');
      }
      if (user.role !== Role.ADMIN) {
        const orgId = user.orgId ?? '';
        const allowed =
          batch.currentHolderId === orgId ||
          batch.product.manufacturerId === orgId ||
          batch.events.some((event) => event.actorOrgId === orgId);
        if (!allowed) {
          throw AppError.forbidden('You do not have access to this batch history');
        }
      }
      where.batchId = query.batchId;
    } else if (user.role !== Role.ADMIN) {
      const orgId = user.orgId ?? '';
      where.batch = {
        OR: [
          { currentHolderId: orgId },
          { product: { manufacturerId: orgId } },
          { events: { some: { actorOrgId: orgId } } },
        ],
      };
    }

    const skip = (query.page - 1) * query.limit;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.custodyEvent.findMany({
        where,
        orderBy: [{ occurredAt: 'desc' }, { seq: 'desc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.custodyEvent.count({ where }),
    ]);

    return {
      data: rows,
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async expireStaleTransfersJob(): Promise<number> {
    if (this.config.openApiGen || this.config.isTest) {
      return 0;
    }
    return this.expireStaleTransfers();
  }

  async expireStaleTransfers(): Promise<number> {
    const candidates = await this.prisma.transfer.findMany({
      where: {
        status: TransferStatus.PENDING,
        expiresAt: { lte: new Date() },
      },
      select: { id: true },
    });

    let expiredCount = 0;
    for (const candidate of candidates) {
      const didExpire = await this.prisma.$transaction(async (tx) => {
        const transferRows = await tx.$queryRaw<LockedTransferRow[]>`
          SELECT id, batch_id, from_org_id, to_org_id, status, expires_at
          FROM "transfers"
          WHERE id = ${candidate.id}::uuid
          FOR UPDATE
        `;
        const transfer = transferRows[0];
        if (
          !transfer ||
          transfer.status !== TransferStatus.PENDING ||
          new Date(transfer.expires_at).getTime() > Date.now()
        ) {
          return false;
        }

        const batchRows = await tx.$queryRaw<LockedBatchRow[]>`
          SELECT id, status, current_holder_id, batch_number, product_id
          FROM "batches"
          WHERE id = ${transfer.batch_id}::uuid
          FOR UPDATE
        `;
        const batch = batchRows[0];
        if (!batch) {
          return false;
        }

        await tx.transfer.update({
          where: { id: transfer.id },
          data: { status: TransferStatus.EXPIRED, resolvedAt: new Date() },
        });

        const nextStatus =
          batch.status === BatchStatus.IN_TRANSIT ? BatchStatus.ACTIVE : batch.status;
        if (nextStatus !== batch.status) {
          await tx.batch.update({
            where: { id: batch.id },
            data: { status: nextStatus },
          });
        }

        const initiator = await tx.transfer.findUnique({
          where: { id: transfer.id },
          select: { initiatedById: true },
        });
        if (!initiator) {
          return false;
        }
        await this.ledgerService.appendEventTx(tx, {
          batchId: batch.id,
          type: CustodyEventType.TRANSFER_EXPIRED,
          actorUserId: initiator.initiatedById,
          actorOrgId: transfer.from_org_id,
          fromStatus: batch.status,
          toStatus: nextStatus,
          metadata: { transferId: transfer.id, reason: 'ttl_cleanup_job' },
        });
        return true;
      });

      if (didExpire) {
        expiredCount += 1;
      }
    }

    if (expiredCount > 0) {
      this.logger.log(`Expired ${expiredCount} stale pending transfers`);
    }
    return expiredCount;
  }

  private notifyTransferReceived(
    toOrgId: string,
    batchNumber: string,
    fromOrgName: string,
    transferId: string,
  ): void {
    void this.prisma.user
      .findMany({ where: { organizationId: toOrgId, isActive: true }, select: { email: true } })
      .then((users) =>
        Promise.all(
          users.map((u) =>
            this.mailService.sendTransferReceived(u.email, batchNumber, fromOrgName, transferId),
          ),
        ),
      )
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Failed sending transferReceived mail: ${msg}`);
      });
  }

  private notifyTransferAccepted(
    fromOrgId: string,
    batchNumber: string,
    toOrgName: string,
    transferId: string,
  ): void {
    void this.prisma.user
      .findMany({ where: { organizationId: fromOrgId, isActive: true }, select: { email: true } })
      .then((users) =>
        Promise.all(
          users.map((u) =>
            this.mailService.sendTransferAccepted(u.email, batchNumber, toOrgName, transferId),
          ),
        ),
      )
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Failed sending transferAccepted mail: ${msg}`);
      });
  }

  private notifyRecall(
    orgIds: string[],
    batchNumber: string,
    productName: string,
    reason: string,
  ): void {
    const uniqueOrgIds = Array.from(new Set(orgIds));
    void this.prisma.user
      .findMany({
        where: { organizationId: { in: uniqueOrgIds }, isActive: true },
        select: { email: true },
      })
      .then((users) =>
        Promise.all(
          users.map((u) =>
            this.mailService.sendRecallNotice(u.email, batchNumber, productName, reason),
          ),
        ),
      )
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Failed sending recall mail: ${msg}`);
      });
  }
}
