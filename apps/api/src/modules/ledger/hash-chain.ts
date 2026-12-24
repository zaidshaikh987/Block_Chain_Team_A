import { BatchStatus, CustodyEventType } from '@prisma/client';
import { canonicalJson, sha256Hex } from '../../common/utils/crypto';

export const GENESIS_PREV_HASH = '0'.repeat(64);

export interface ChainEventPayload {
  batchId: string;
  seq: number;
  type: CustodyEventType;
  actorUserId: string;
  actorOrgId: string;
  fromStatus: BatchStatus | null;
  toStatus: BatchStatus | null;
  locationText: string | null;
  latitude: number | null;
  longitude: number | null;
  metadata: unknown;
  occurredAt: Date;
}

export interface ChainEventRecord extends ChainEventPayload {
  prevHash: string;
  hash: string;
}

export interface ChainVerificationResult {
  valid: boolean;
  checkedEvents: number;
  brokenAtSeq?: number;
  reason?: string;
}

export function serializeEventPayload(event: ChainEventPayload): string {
  return canonicalJson({
    batchId: event.batchId,
    seq: event.seq,
    type: event.type,
    actorUserId: event.actorUserId,
    actorOrgId: event.actorOrgId,
    fromStatus: event.fromStatus ?? null,
    toStatus: event.toStatus ?? null,
    locationText: event.locationText ?? null,
    latitude: event.latitude ?? null,
    longitude: event.longitude ?? null,
    metadata: event.metadata ?? null,
    occurredAt: event.occurredAt.toISOString(),
  });
}

export function computeEventHash(prevHash: string, event: ChainEventPayload): string {
  return sha256Hex(`${prevHash}${serializeEventPayload(event)}`);
}

export function verifyHashChain(events: readonly ChainEventRecord[]): ChainVerificationResult {
  const ordered = [...events].sort((a, b) => a.seq - b.seq);
  let expectedPrevHash = GENESIS_PREV_HASH;
  let expectedSeq = 1;

  for (const event of ordered) {
    if (event.seq !== expectedSeq) {
      return {
        valid: false,
        checkedEvents: expectedSeq - 1,
        brokenAtSeq: event.seq,
        reason: `Sequence discontinuity: expected ${expectedSeq}, found ${event.seq}`,
      };
    }
    if (event.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        checkedEvents: expectedSeq - 1,
        brokenAtSeq: event.seq,
        reason: 'prevHash does not match previous event hash',
      };
    }
    const recomputed = computeEventHash(event.prevHash, event);
    if (recomputed !== event.hash) {
      return {
        valid: false,
        checkedEvents: expectedSeq - 1,
        brokenAtSeq: event.seq,
        reason: 'Recomputed event hash does not match stored hash',
      };
    }
    expectedPrevHash = event.hash;
    expectedSeq += 1;
  }

  return {
    valid: true,
    checkedEvents: ordered.length,
  };
}
