import { BatchStatus, CustodyEventType, OrgStatus, OrgType, Role } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { AuthenticatedUser } from '../../common/types/auth-user';
import { PrismaService } from '../../prisma/prisma.service';
import { MockTransport } from '../anchoring/anchor-transport';
import { computeEventHash, GENESIS_PREV_HASH } from './hash-chain';
import { LedgerService } from './ledger.service';
import { buildMerkleTree, computeLeafHash } from './merkle';

const MFG_ORG = '11111111-1111-4111-8111-111111111101';
const OTHER_ORG = '11111111-1111-4111-8111-111111111199';
const USER_ID = '22222222-2222-4222-8222-222222222201';
const BATCH_ID = '44444444-4444-4444-8444-444444444401';

const mfgUser: AuthenticatedUser = {
  id: USER_ID,
  email: 'mfg@test.local',
  fullName: 'Mfg',
  role: Role.MANUFACTURER,
  orgId: MFG_ORG,
  orgType: OrgType.MANUFACTURER,
  orgStatus: OrgStatus.APPROVED,
  jti: 'jti-1',
};

const adminUser: AuthenticatedUser = {
  ...mfgUser,
  role: Role.ADMIN,
  orgId: null,
  orgType: null,
  orgStatus: null,
};

const otherUser: AuthenticatedUser = {
  ...mfgUser,
  orgId: OTHER_ORG,
};

describe('LedgerService', () => {
  it('appends genesis and sequential custody events atomically with ledger entry', async () => {
    const createEvent = vi.fn().mockImplementation(async ({ data }) => ({
      id: `evt-${data.seq}`,
      ...data,
    }));
    const createEntry = vi.fn().mockImplementation(async ({ data }) => ({
      id: `led-${data.leafIndex}`,
      ...data,
    }));
    const findFirst = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ seq: 1, hash: 'a'.repeat(64) });

    const tx = {
      custodyEvent: { findFirst, create: createEvent },
      ledgerEntry: { create: createEntry },
    };
    const service = new LedgerService({} as PrismaService, new MockTransport());

    const occurredAt = new Date('2026-01-01T00:00:00.000Z');
    const first = await service.appendEventTx(tx as never, {
      batchId: BATCH_ID,
      type: CustodyEventType.BATCH_CREATED,
      actorUserId: USER_ID,
      actorOrgId: MFG_ORG,
      fromStatus: null,
      toStatus: BatchStatus.ACTIVE,
      occurredAt,
    });
    expect(first.event.seq).toBe(1);
    expect(first.event.prevHash).toBe(GENESIS_PREV_HASH);
    expect(first.ledgerEntry.leafIndex).toBe(0);

    const second = await service.appendEventTx(tx as never, {
      batchId: BATCH_ID,
      type: CustodyEventType.STORED,
      actorUserId: USER_ID,
      actorOrgId: MFG_ORG,
      fromStatus: BatchStatus.ACTIVE,
      toStatus: BatchStatus.ACTIVE,
      locationText: 'Bay 1',
      metadata: { tempC: 4 },
    });
    expect(second.event.seq).toBe(2);
    expect(second.event.prevHash).toBe('a'.repeat(64));
    expect(second.ledgerEntry.leafIndex).toBe(1);
  });

  it('lists events with admin, batchId, and org scoping', async () => {
    const prisma = {
      batch: {
        findUnique: vi.fn().mockResolvedValue({
          id: BATCH_ID,
          currentHolderId: MFG_ORG,
          product: { manufacturerId: MFG_ORG },
          events: [{ actorOrgId: MFG_ORG }],
        }),
      },
      ledgerEntry: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
      },
      $transaction: vi.fn().mockImplementation(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    };

    const service = new LedgerService(prisma as never, new MockTransport());
    await service.listEvents({ page: 1, limit: 10 }, adminUser);
    await service.listEvents({ page: 1, limit: 10 }, mfgUser);
    await service.listEvents({ page: 1, limit: 10, batchId: BATCH_ID }, mfgUser);

    await expect(
      service.listEvents({ page: 1, limit: 10, batchId: BATCH_ID }, otherUser),
    ).rejects.toThrow(/do not have access/);

    const prismaMissing = {
      ...prisma,
      batch: { findUnique: vi.fn().mockResolvedValue(null) },
    };
    const svcMissing = new LedgerService(prismaMissing as never, new MockTransport());
    await expect(
      svcMissing.listEvents({ page: 1, limit: 10, batchId: BATCH_ID }, mfgUser),
    ).rejects.toThrow(/not found/);
  });

  it('verifies valid hash chain and detects broken chain or mismatched ledger entry', async () => {
    const occurredAt = new Date('2026-01-10T09:00:00.000Z');
    const payload = {
      batchId: BATCH_ID,
      seq: 1,
      type: CustodyEventType.BATCH_CREATED,
      actorUserId: USER_ID,
      actorOrgId: MFG_ORG,
      fromStatus: null,
      toStatus: BatchStatus.ACTIVE,
      locationText: null,
      latitude: null,
      longitude: null,
      metadata: null,
      occurredAt,
    };
    const validHash = computeEventHash(GENESIS_PREV_HASH, payload);

    const makePrisma = (events: unknown[]) => ({
      batch: {
        findUnique: vi.fn().mockResolvedValue({
          id: BATCH_ID,
          currentHolderId: MFG_ORG,
          product: { manufacturerId: MFG_ORG },
          events: [{ actorOrgId: MFG_ORG }],
        }),
      },
      custodyEvent: { findMany: vi.fn().mockResolvedValue(events) },
    });

    const svcOk = new LedgerService(
      makePrisma([{ ...payload, prevHash: GENESIS_PREV_HASH, hash: validHash, ledgerEntry: { payloadHash: validHash } }]) as never,
      new MockTransport(),
    );
    expect(await svcOk.verifyBatch(BATCH_ID, adminUser)).toEqual({ valid: true, checkedEvents: 1 });

    const svcBroken = new LedgerService(
      makePrisma([{ ...payload, locationText: 'tampered', prevHash: GENESIS_PREV_HASH, hash: validHash, ledgerEntry: { payloadHash: validHash } }]) as never,
      new MockTransport(),
    );
    expect(await svcBroken.verifyBatch(BATCH_ID, mfgUser)).toMatchObject({
      valid: false,
      brokenAtSeq: 1,
    });

    const svcMismatch = new LedgerService(
      makePrisma([{ ...payload, prevHash: GENESIS_PREV_HASH, hash: validHash, ledgerEntry: { payloadHash: '0'.repeat(64) } }]) as never,
      new MockTransport(),
    );
    expect(await svcMismatch.verifyBatch(BATCH_ID, mfgUser)).toMatchObject({
      valid: false,
      brokenAtSeq: 1,
    });
  });

  it('returns unanchored placeholder or verified Merkle proof', async () => {
    const baseBatch = {
      id: BATCH_ID,
      currentHolderId: MFG_ORG,
      product: { manufacturerId: MFG_ORG },
      events: [{ actorOrgId: MFG_ORG }],
    };

    const svcUnanchored = new LedgerService(
      {
        batch: { findUnique: vi.fn().mockResolvedValue(baseBatch) },
        ledgerEntry: { findFirst: vi.fn().mockResolvedValue(null) },
      } as never,
      new MockTransport(),
    );
    expect(await svcUnanchored.getBatchProof(BATCH_ID, mfgUser)).toMatchObject({
      batchId: BATCH_ID,
      anchored: false,
      proof: [],
    });

    const p1 = '1'.repeat(64);
    const p2 = '2'.repeat(64);
    const tree = buildMerkleTree([computeLeafHash(1, p1), computeLeafHash(2, p2)]);
    const anchor = {
      id: 'anchor-1',
      merkleRoot: tree.rootHex,
      txHash: `0x${'a'.repeat(64)}`,
      blockNumber: 1001,
      chainId: 31337,
      contractAddr: '0x000000000000000000000000000000000000dEaD',
      anchoredAt: new Date('2026-01-10T10:00:00.000Z'),
    };
    const svcAnchored = new LedgerService(
      {
        batch: { findUnique: vi.fn().mockResolvedValue(baseBatch) },
        ledgerEntry: {
          findFirst: vi.fn().mockResolvedValue({
            id: 'entry-1',
            eventId: 'evt-1',
            batchId: BATCH_ID,
            payloadHash: p1,
            anchorId: 'anchor-1',
            event: { seq: 1 },
            anchor,
          }),
          findMany: vi.fn().mockResolvedValue([
            { id: 'entry-2', eventId: 'evt-2', batchId: BATCH_ID, payloadHash: p2, event: { seq: 2 } },
            { id: 'entry-1', eventId: 'evt-1', batchId: BATCH_ID, payloadHash: p1, event: { seq: 1 } },
          ]),
        },
      } as never,
      new MockTransport(),
    );
    const proofRes = await svcAnchored.getBatchProof(BATCH_ID, mfgUser);
    expect(proofRes.anchored).toBe(true);
    expect(proofRes.verifiedLocally).toBe(true);
    expect(proofRes.leafIndex).toBe(0);
    expect(proofRes.proof).toHaveLength(1);
    expect(proofRes.merkleRoot).toBe(`0x${tree.rootHex}`);
  });
});
