import { BatchStatus, OrgStatus, OrgType, Role, TransferStatus } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { ERROR_CODES } from '@supply-chain/contracts';
import { AppError } from '../../common/errors/app-error';
import { AuthenticatedUser } from '../../common/types/auth-user';
import { AppConfigService } from '../../config/app-config.service';
import { LedgerService } from '../ledger/ledger.service';
import { MailService } from '../mail/mail.service';
import { QrService } from '../qr/qr.service';
import { CustodyService } from './custody.service';

const MFG_ORG = '11111111-1111-4111-8111-111111111101';
const DIST_ORG = '11111111-1111-4111-8111-111111111102';
const WH_ORG = '11111111-1111-4111-8111-111111111103';
const RET_ORG = '11111111-1111-4111-8111-111111111104';
const BATCH_ID = '44444444-4444-4444-8444-444444444401';
const TR_ID = '55555555-5555-4555-8555-555555555501';

const mfgUser: AuthenticatedUser = {
  id: '22222222-2222-4222-8222-222222222201',
  email: 'mfg@test.local',
  fullName: 'Mfg',
  role: Role.MANUFACTURER,
  orgId: MFG_ORG,
  orgType: OrgType.MANUFACTURER,
  orgStatus: OrgStatus.APPROVED,
  jti: 'j1',
};
const distUser: AuthenticatedUser = {
  ...mfgUser,
  id: '22222222-2222-4222-8222-222222222202',
  role: Role.DISTRIBUTOR,
  orgId: DIST_ORG,
  orgType: OrgType.DISTRIBUTOR,
};
const retUser: AuthenticatedUser = {
  ...mfgUser,
  id: '22222222-2222-4222-8222-222222222204',
  role: Role.RETAILER,
  orgId: RET_ORG,
  orgType: OrgType.RETAILER,
};
const adminUser: AuthenticatedUser = {
  ...mfgUser,
  id: '22222222-2222-4222-8222-222222222200',
  role: Role.ADMIN,
  orgId: null,
  orgType: null,
  orgStatus: null,
};

function makeDeps(overrides: {
  batchRow?: Record<string, unknown> | null;
  transferRow?: Record<string, unknown> | null;
  pendingTransfer?: Record<string, unknown> | null;
  toOrg?: Record<string, unknown> | null;
  workflowMode?: 'linear' | 'flexible';
  isTest?: boolean;
}) {
  const tx = {
    $queryRaw: vi.fn().mockImplementation((strings: TemplateStringsArray) => {
      const sql = strings.join(' ');
      if (sql.includes('"transfers"')) {
        return Promise.resolve(overrides.transferRow === null ? [] : [overrides.transferRow]);
      }
      return Promise.resolve(overrides.batchRow === null ? [] : [overrides.batchRow]);
    }),
    transfer: {
      findFirst: vi.fn().mockResolvedValue(overrides.pendingTransfer ?? null),
      findUnique: vi.fn().mockResolvedValue({ initiatedById: mfgUser.id }),
      create: vi.fn().mockImplementation(async ({ data }) => ({ id: TR_ID, ...data })),
      update: vi.fn().mockImplementation(async ({ data }) => ({ id: TR_ID, ...data })),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    batch: {
      update: vi.fn().mockImplementation(async ({ data }) => ({
        id: BATCH_ID,
        batchNumber: 'BATCH-1',
        currentHolderId: data.currentHolderId ?? MFG_ORG,
        product: { name: 'Prod', manufacturerId: MFG_ORG },
        ...data,
      })),
    },
    organization: {
      findUnique: vi.fn().mockImplementation(async ({ where }) => {
        if (overrides.toOrg !== undefined && where.id !== MFG_ORG && where.id !== DIST_ORG) {
          return overrides.toOrg;
        }
        return overrides.toOrg ?? { id: DIST_ORG, name: 'Dist', type: OrgType.DISTRIBUTOR, status: OrgStatus.APPROVED };
      }),
    },
  };

  const prisma = {
    $transaction: vi.fn().mockImplementation(async (fnOrOps: unknown) => {
      if (typeof fnOrOps === 'function') {
        return (fnOrOps as (t: typeof tx) => Promise<unknown>)(tx);
      }
      return Promise.all(fnOrOps as Promise<unknown>[]);
    }),
    user: {
      findMany: vi.fn().mockResolvedValue([{ email: 'notify@test.local' }]),
    },
    organization: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    transfer: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
    batch: {
      findUnique: vi.fn().mockResolvedValue({
        id: BATCH_ID,
        currentHolderId: MFG_ORG,
        product: { manufacturerId: MFG_ORG },
        events: [{ actorOrgId: MFG_ORG }],
      }),
    },
    custodyEvent: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
  };

  const config = {
    workflowMode: overrides.workflowMode ?? 'linear',
    transferTtlHours: 72,
    openApiGen: false,
    isTest: overrides.isTest ?? true,
  } as AppConfigService;

  const ledgerService = {
    appendEventTx: vi.fn().mockResolvedValue({ event: { id: 'evt-1', seq: 1 } }),
  } as unknown as LedgerService;

  const qrService = {
    revokeAllForBatchTx: vi.fn().mockResolvedValue(2),
  } as unknown as QrService;

  const mailService = {
    sendTransferReceived: vi.fn().mockResolvedValue(undefined),
    sendTransferAccepted: vi.fn().mockResolvedValue(undefined),
    sendRecallNotice: vi.fn().mockResolvedValue(undefined),
  } as unknown as MailService;

  return {
    service: new CustodyService(prisma as never, config, ledgerService, qrService, mailService),
    prisma,
    tx,
    ledgerService,
    qrService,
    mailService,
  };
}

describe('CustodyService', () => {
  it('enforces initiate guards and executes valid transfer initiation', async () => {
    const activeBatch = {
      id: BATCH_ID,
      status: BatchStatus.ACTIVE,
      current_holder_id: MFG_ORG,
      batch_number: 'B-1',
      product_id: 'p-1',
    };

    // Admin (no org) rejected
    await expect(
      makeDeps({ batchRow: activeBatch }).service.initiateTransfer({ batchId: BATCH_ID, toOrgId: DIST_ORG }, adminUser),
    ).rejects.toThrow(AppError);

    // Missing batch -> 404
    await expect(
      makeDeps({ batchRow: null }).service.initiateTransfer({ batchId: BATCH_ID, toOrgId: DIST_ORG }, mfgUser),
    ).rejects.toMatchObject({ code: ERROR_CODES.NOT_FOUND });

    // Non-holder -> 403 CUSTODY_NOT_HOLDER
    await expect(
      makeDeps({ batchRow: activeBatch }).service.initiateTransfer({ batchId: BATCH_ID, toOrgId: WH_ORG }, distUser),
    ).rejects.toMatchObject({ code: ERROR_CODES.CUSTODY_NOT_HOLDER });

    // Recalled / Sold / Already pending
    await expect(
      makeDeps({ batchRow: { ...activeBatch, status: BatchStatus.RECALLED } }).service.initiateTransfer(
        { batchId: BATCH_ID, toOrgId: DIST_ORG },
        mfgUser,
      ),
    ).rejects.toMatchObject({ code: ERROR_CODES.BATCH_RECALLED });

    await expect(
      makeDeps({ batchRow: { ...activeBatch, status: BatchStatus.SOLD } }).service.initiateTransfer(
        { batchId: BATCH_ID, toOrgId: DIST_ORG },
        mfgUser,
      ),
    ).rejects.toMatchObject({ code: ERROR_CODES.CONFLICT });

    await expect(
      makeDeps({ batchRow: activeBatch, pendingTransfer: { id: 'p' } }).service.initiateTransfer(
        { batchId: BATCH_ID, toOrgId: DIST_ORG },
        mfgUser,
      ),
    ).rejects.toMatchObject({ code: ERROR_CODES.TRANSFER_ALREADY_PENDING });

    // Missing / unapproved target / illegal route
    await expect(
      makeDeps({ batchRow: activeBatch, toOrg: null }).service.initiateTransfer(
        { batchId: BATCH_ID, toOrgId: WH_ORG },
        mfgUser,
      ),
    ).rejects.toMatchObject({ code: ERROR_CODES.NOT_FOUND });

    await expect(
      makeDeps({
        batchRow: activeBatch,
        toOrg: { id: DIST_ORG, name: 'PendingDist', type: OrgType.DISTRIBUTOR, status: OrgStatus.PENDING },
      }).service.initiateTransfer({ batchId: BATCH_ID, toOrgId: DIST_ORG }, mfgUser),
    ).rejects.toMatchObject({ code: ERROR_CODES.CONFLICT });

    await expect(
      makeDeps({
        batchRow: activeBatch,
        toOrg: { id: WH_ORG, name: 'WH', type: OrgType.WAREHOUSE, status: OrgStatus.APPROVED },
      }).service.initiateTransfer({ batchId: BATCH_ID, toOrgId: WH_ORG }, mfgUser),
    ).rejects.toMatchObject({ code: ERROR_CODES.CONFLICT });

    // Happy path
    const deps = makeDeps({ batchRow: activeBatch });
    const res = await deps.service.initiateTransfer({ batchId: BATCH_ID, toOrgId: DIST_ORG }, mfgUser);
    expect(res.transfer.status).toBe(TransferStatus.PENDING);
    expect(deps.ledgerService.appendEventTx).toHaveBeenCalledTimes(1);
  });

  it('checks live expiry on accept even when cleanup job has never run, and handles accept/reject/cancel', async () => {
    const inTransitBatch = {
      id: BATCH_ID,
      status: BatchStatus.IN_TRANSIT,
      current_holder_id: MFG_ORG,
      batch_number: 'B-1',
      product_id: 'p-1',
    };
    const pendingTr = {
      id: TR_ID,
      batch_id: BATCH_ID,
      from_org_id: MFG_ORG,
      to_org_id: DIST_ORG,
      status: TransferStatus.PENDING,
      expires_at: new Date(Date.now() + 60_000),
    };

    // Missing transfer
    await expect(
      makeDeps({ transferRow: null, batchRow: inTransitBatch }).service.acceptTransfer(TR_ID, {}, distUser),
    ).rejects.toMatchObject({ code: ERROR_CODES.NOT_FOUND });

    // No org
    await expect(
      makeDeps({ transferRow: pendingTr, batchRow: inTransitBatch }).service.acceptTransfer(TR_ID, {}, adminUser),
    ).rejects.toMatchObject({ code: ERROR_CODES.FORBIDDEN_ROLE });

    // Non-target
    await expect(
      makeDeps({ transferRow: pendingTr, batchRow: inTransitBatch }).service.acceptTransfer(TR_ID, {}, mfgUser),
    ).rejects.toMatchObject({ code: ERROR_CODES.CUSTODY_NOT_TARGET });

    // Recalled batch
    await expect(
      makeDeps({
        transferRow: pendingTr,
        batchRow: { ...inTransitBatch, status: BatchStatus.RECALLED },
      }).service.acceptTransfer(TR_ID, {}, distUser),
    ).rejects.toMatchObject({ code: ERROR_CODES.BATCH_RECALLED });

    // Already accepted
    await expect(
      makeDeps({
        transferRow: { ...pendingTr, status: TransferStatus.ACCEPTED },
        batchRow: inTransitBatch,
      }).service.acceptTransfer(TR_ID, {}, distUser),
    ).rejects.toMatchObject({ code: ERROR_CODES.CONFLICT });

    // Expired live check returns 410 AND commits EXPIRED event
    const expiredDeps = makeDeps({
      transferRow: { ...pendingTr, expires_at: new Date(Date.now() - 10_000) },
      batchRow: inTransitBatch,
    });
    await expect(expiredDeps.service.acceptTransfer(TR_ID, {}, distUser)).rejects.toMatchObject({
      code: ERROR_CODES.TRANSFER_EXPIRED,
    });
    expect(expiredDeps.tx.transfer.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: TransferStatus.EXPIRED }) }),
    );
    expect(expiredDeps.ledgerService.appendEventTx).toHaveBeenCalledTimes(1);

    // Valid accept
    const acceptDeps = makeDeps({ transferRow: pendingTr, batchRow: inTransitBatch });
    const accepted = await acceptDeps.service.acceptTransfer(TR_ID, { note: 'OK' }, distUser);
    expect(accepted.transfer.status).toBe(TransferStatus.ACCEPTED);

    // Reject guards + happy path
    await expect(
      makeDeps({ transferRow: pendingTr, batchRow: inTransitBatch }).service.rejectTransfer(TR_ID, {}, mfgUser),
    ).rejects.toMatchObject({ code: ERROR_CODES.CUSTODY_NOT_TARGET });
    await expect(
      makeDeps({ transferRow: pendingTr, batchRow: inTransitBatch }).service.rejectTransfer(TR_ID, {}, adminUser),
    ).rejects.toMatchObject({ code: ERROR_CODES.FORBIDDEN_ROLE });
    await expect(
      makeDeps({ transferRow: null, batchRow: inTransitBatch }).service.rejectTransfer(TR_ID, {}, distUser),
    ).rejects.toMatchObject({ code: ERROR_CODES.NOT_FOUND });
    await expect(
      makeDeps({ transferRow: pendingTr, batchRow: { ...inTransitBatch, status: BatchStatus.RECALLED } }).service.rejectTransfer(TR_ID, {}, distUser),
    ).rejects.toMatchObject({ code: ERROR_CODES.BATCH_RECALLED });
    await expect(
      makeDeps({ transferRow: { ...pendingTr, status: TransferStatus.REJECTED }, batchRow: inTransitBatch }).service.rejectTransfer(TR_ID, {}, distUser),
    ).rejects.toMatchObject({ code: ERROR_CODES.CONFLICT });
    const rejected = await makeDeps({ transferRow: pendingTr, batchRow: inTransitBatch }).service.rejectTransfer(TR_ID, { note: 'Damaged' }, distUser);
    expect(rejected.transfer.status).toBe(TransferStatus.REJECTED);

    // Cancel guards + happy path
    await expect(
      makeDeps({ transferRow: pendingTr, batchRow: inTransitBatch }).service.cancelTransfer(TR_ID, {}, adminUser),
    ).rejects.toMatchObject({ code: ERROR_CODES.FORBIDDEN_ROLE });
    await expect(
      makeDeps({ transferRow: null, batchRow: inTransitBatch }).service.cancelTransfer(TR_ID, {}, mfgUser),
    ).rejects.toMatchObject({ code: ERROR_CODES.NOT_FOUND });
    await expect(
      makeDeps({ transferRow: pendingTr, batchRow: inTransitBatch }).service.cancelTransfer(TR_ID, {}, distUser),
    ).rejects.toMatchObject({ code: ERROR_CODES.CUSTODY_NOT_HOLDER });
    await expect(
      makeDeps({ transferRow: { ...pendingTr, status: TransferStatus.CANCELLED }, batchRow: inTransitBatch }).service.cancelTransfer(TR_ID, {}, mfgUser),
    ).rejects.toMatchObject({ code: ERROR_CODES.CONFLICT });
    const cancelled = await makeDeps({ transferRow: pendingTr, batchRow: inTransitBatch }).service.cancelTransfer(TR_ID, { note: 'Oops' }, mfgUser);
    expect(cancelled.transfer.status).toBe(TransferStatus.CANCELLED);
  });

  it('handles sell, recall cascade QR revocation, milestone events, lists, and expiry cleanup job', async () => {
    const retBatch = {
      id: BATCH_ID,
      status: BatchStatus.ACTIVE,
      current_holder_id: RET_ORG,
      batch_number: 'B-1',
      product_id: 'p-1',
    };

    // Sell guards + happy path
    await expect(makeDeps({ batchRow: retBatch }).service.sellBatch(BATCH_ID, {}, mfgUser)).rejects.toMatchObject({ code: ERROR_CODES.FORBIDDEN_ROLE });
    await expect(makeDeps({ batchRow: null }).service.sellBatch(BATCH_ID, {}, retUser)).rejects.toMatchObject({ code: ERROR_CODES.NOT_FOUND });
    await expect(makeDeps({ batchRow: { ...retBatch, current_holder_id: MFG_ORG } }).service.sellBatch(BATCH_ID, {}, retUser)).rejects.toMatchObject({ code: ERROR_CODES.CUSTODY_NOT_HOLDER });
    await expect(makeDeps({ batchRow: { ...retBatch, status: BatchStatus.RECALLED } }).service.sellBatch(BATCH_ID, {}, retUser)).rejects.toMatchObject({ code: ERROR_CODES.BATCH_RECALLED });
    await expect(makeDeps({ batchRow: { ...retBatch, status: BatchStatus.SOLD } }).service.sellBatch(BATCH_ID, {}, retUser)).rejects.toMatchObject({ code: ERROR_CODES.CONFLICT });
    await expect(makeDeps({ batchRow: { ...retBatch, status: BatchStatus.IN_TRANSIT } }).service.sellBatch(BATCH_ID, {}, retUser)).rejects.toMatchObject({ code: ERROR_CODES.CONFLICT });
    const sold = await makeDeps({ batchRow: retBatch }).service.sellBatch(BATCH_ID, { note: 'Sold' }, retUser);
    expect(sold.batch.status).toBe(BatchStatus.SOLD);

    // Recall guards + happy path (revokes QR)
    await expect(makeDeps({ batchRow: retBatch }).service.recallBatch(BATCH_ID, { reason: 'Defect found' }, mfgUser)).rejects.toMatchObject({ code: ERROR_CODES.FORBIDDEN_ROLE });
    await expect(makeDeps({ batchRow: null }).service.recallBatch(BATCH_ID, { reason: 'Defect found' }, adminUser)).rejects.toMatchObject({ code: ERROR_CODES.NOT_FOUND });
    await expect(makeDeps({ batchRow: { ...retBatch, status: BatchStatus.RECALLED } }).service.recallBatch(BATCH_ID, { reason: 'Defect found' }, adminUser)).rejects.toMatchObject({ code: ERROR_CODES.BATCH_RECALLED });
    await expect(makeDeps({ batchRow: { ...retBatch, status: BatchStatus.SOLD } }).service.recallBatch(BATCH_ID, { reason: 'Defect found' }, adminUser)).rejects.toMatchObject({ code: ERROR_CODES.CONFLICT });
    const recallDeps = makeDeps({ batchRow: { ...retBatch, status: BatchStatus.IN_TRANSIT } });
    const recalled = await recallDeps.service.recallBatch(BATCH_ID, { reason: 'Packaging breach' }, adminUser);
    expect(recalled.revokedQrCount).toBe(2);
    expect(recallDeps.qrService.revokeAllForBatchTx).toHaveBeenCalledTimes(1);

    // Milestone events
    await expect(makeDeps({ batchRow: retBatch }).service.recordMilestoneEvent(BATCH_ID, { type: 'STORED' }, adminUser)).rejects.toMatchObject({ code: ERROR_CODES.FORBIDDEN_ROLE });
    await expect(makeDeps({ batchRow: null }).service.recordMilestoneEvent(BATCH_ID, { type: 'STORED' }, retUser)).rejects.toMatchObject({ code: ERROR_CODES.NOT_FOUND });
    await expect(makeDeps({ batchRow: { ...retBatch, current_holder_id: MFG_ORG } }).service.recordMilestoneEvent(BATCH_ID, { type: 'STORED' }, retUser)).rejects.toMatchObject({ code: ERROR_CODES.CUSTODY_NOT_HOLDER });
    await expect(makeDeps({ batchRow: { ...retBatch, status: BatchStatus.RECALLED } }).service.recordMilestoneEvent(BATCH_ID, { type: 'STORED' }, retUser)).rejects.toMatchObject({ code: ERROR_CODES.BATCH_RECALLED });
    await expect(makeDeps({ batchRow: { ...retBatch, status: BatchStatus.SOLD } }).service.recordMilestoneEvent(BATCH_ID, { type: 'STORED' }, retUser)).rejects.toMatchObject({ code: ERROR_CODES.CONFLICT });
    await makeDeps({ batchRow: retBatch }).service.recordMilestoneEvent(BATCH_ID, { type: 'LISTED_FOR_SALE', note: 'Shelf A' }, retUser);

    // List transfers & events
    const listDeps = makeDeps({ batchRow: retBatch });
    await listDeps.service.listTransfers({ page: 1, limit: 10, incoming: false, batchId: BATCH_ID }, adminUser);
    await listDeps.service.listTransfers({ page: 1, limit: 10, incoming: true, status: TransferStatus.PENDING }, distUser);
    await listDeps.service.listTransfers({ page: 1, limit: 10, incoming: false, batchId: BATCH_ID }, mfgUser);
    await listDeps.service.listEvents({ page: 1, limit: 10 }, adminUser);
    await listDeps.service.listEvents({ page: 1, limit: 10 }, mfgUser);
    await listDeps.service.listEvents({ page: 1, limit: 10, batchId: BATCH_ID }, mfgUser);
    await expect(listDeps.service.listEvents({ page: 1, limit: 10, batchId: BATCH_ID }, distUser)).rejects.toMatchObject({ code: ERROR_CODES.FORBIDDEN_ROLE });

    // Cron skipped in test mode
    expect(await listDeps.service.expireStaleTransfersJob()).toBe(0);

    // Direct expiry cleanup job
    const jobDeps = makeDeps({
      transferRow: {
        id: TR_ID,
        batch_id: BATCH_ID,
        from_org_id: MFG_ORG,
        to_org_id: DIST_ORG,
        status: TransferStatus.PENDING,
        expires_at: new Date(Date.now() - 5000),
      },
      batchRow: { ...retBatch, status: BatchStatus.IN_TRANSIT },
    });
    jobDeps.prisma.transfer.findMany.mockResolvedValueOnce([{ id: TR_ID }]);
    expect(await jobDeps.service.expireStaleTransfers()).toBe(1);
  });
});
