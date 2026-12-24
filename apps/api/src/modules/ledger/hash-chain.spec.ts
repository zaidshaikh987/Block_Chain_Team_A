import { BatchStatus, CustodyEventType } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { canonicalJson } from '../../common/utils/crypto';
import {
  ChainEventRecord,
  computeEventHash,
  GENESIS_PREV_HASH,
  verifyHashChain,
} from './hash-chain';

function makeEvent(
  seq: number,
  prevHash: string,
  overrides: Partial<ChainEventRecord> = {},
): ChainEventRecord {
  const base = {
    batchId: '44444444-4444-4444-8444-444444444401',
    seq,
    type: seq === 1 ? CustodyEventType.BATCH_CREATED : CustodyEventType.TRANSFER_ACCEPTED,
    actorUserId: '22222222-2222-4222-8222-222222222201',
    actorOrgId: '11111111-1111-4111-8111-111111111101',
    fromStatus: seq === 1 ? null : BatchStatus.IN_TRANSIT,
    toStatus: BatchStatus.ACTIVE,
    locationText: 'Pune Plant',
    latitude: 18.5204,
    longitude: 73.8567,
    metadata: { b: 2, a: 1 },
    occurredAt: new Date('2026-01-10T09:00:00.000Z'),
    prevHash,
    ...overrides,
  };
  return {
    ...base,
    hash: overrides.hash ?? computeEventHash(base.prevHash, base),
  };
}

describe('hash-chain', () => {
  it('serializes JSON canonically regardless of key insertion order', () => {
    expect(canonicalJson({ z: 1, a: { d: 4, c: 3 }, skip: undefined })).toBe(
      canonicalJson({ a: { c: 3, d: 4 }, z: 1 }),
    );
  });

  it('verifies an empty chain and a valid multi-event chain', () => {
    expect(verifyHashChain([])).toEqual({ valid: true, checkedEvents: 0 });

    const e1 = makeEvent(1, GENESIS_PREV_HASH);
    const e2 = makeEvent(2, e1.hash, { locationText: 'Mumbai Hub' });
    const e3 = makeEvent(3, e2.hash, { locationText: 'Chennai Store' });

    expect(verifyHashChain([e3, e1, e2])).toEqual({ valid: true, checkedEvents: 3 });
  });

  it('detects a mutated event payload and reports exact brokenAtSeq', () => {
    const e1 = makeEvent(1, GENESIS_PREV_HASH);
    const e2 = makeEvent(2, e1.hash, { locationText: 'Mumbai Hub' });
    const e3 = makeEvent(3, e2.hash, { locationText: 'Chennai Store' });

    const tamperedE2: ChainEventRecord = { ...e2, locationText: 'TAMPERED HUB' };
    const result = verifyHashChain([e1, tamperedE2, e3]);
    expect(result.valid).toBe(false);
    expect(result.brokenAtSeq).toBe(2);
    expect(result.checkedEvents).toBe(1);
  });

  it('detects broken prevHash links and sequence gaps', () => {
    const e1 = makeEvent(1, GENESIS_PREV_HASH);
    const e2BadPrev = makeEvent(2, 'f'.repeat(64));
    expect(verifyHashChain([e1, e2BadPrev])).toMatchObject({
      valid: false,
      brokenAtSeq: 2,
    });

    const e3Gap = makeEvent(3, e1.hash);
    expect(verifyHashChain([e1, e3Gap])).toMatchObject({
      valid: false,
      brokenAtSeq: 3,
    });
  });
});
