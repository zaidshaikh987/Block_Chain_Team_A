import { BatchStatus, OrgType } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  deriveBatchStage,
  isBatchStatusTransitionAllowed,
  isTerminalBatchStatus,
  isTransferRouteAllowed,
} from './custody-policy';

const ALL_TYPES: OrgType[] = [
  OrgType.MANUFACTURER,
  OrgType.DISTRIBUTOR,
  OrgType.WAREHOUSE,
  OrgType.RETAILER,
];

describe('custody-policy', () => {
  it('enforces every legal and illegal pair in linear workflow mode', () => {
    const expectedLinear = new Set([
      'MANUFACTURER->DISTRIBUTOR',
      'DISTRIBUTOR->WAREHOUSE',
      'WAREHOUSE->RETAILER',
    ]);

    for (const from of ALL_TYPES) {
      for (const to of ALL_TYPES) {
        const allowed = isTransferRouteAllowed('linear', from, to, 'org-a', 'org-b');
        expect(allowed).toBe(expectedLinear.has(`${from}->${to}`));
        // Self-transfer always illegal
        expect(isTransferRouteAllowed('linear', from, to, 'org-a', 'org-a')).toBe(false);
      }
    }
  });

  it('enforces every legal and illegal pair in flexible workflow mode', () => {
    const rank: Record<OrgType, number> = {
      MANUFACTURER: 0,
      DISTRIBUTOR: 1,
      WAREHOUSE: 2,
      RETAILER: 3,
    };

    for (const from of ALL_TYPES) {
      for (const to of ALL_TYPES) {
        const allowed = isTransferRouteAllowed('flexible', from, to, 'org-a', 'org-b');
        expect(allowed).toBe(rank[to] >= rank[from]);
        expect(isTransferRouteAllowed('flexible', from, to, 'org-a', 'org-a')).toBe(false);
      }
    }
  });

  it('validates batch status transition graph and terminal statuses', () => {
    expect(isBatchStatusTransitionAllowed(BatchStatus.ACTIVE, BatchStatus.IN_TRANSIT)).toBe(true);
    expect(isBatchStatusTransitionAllowed(BatchStatus.ACTIVE, BatchStatus.SOLD)).toBe(true);
    expect(isBatchStatusTransitionAllowed(BatchStatus.ACTIVE, BatchStatus.RECALLED)).toBe(true);
    expect(isBatchStatusTransitionAllowed(BatchStatus.IN_TRANSIT, BatchStatus.ACTIVE)).toBe(true);
    expect(isBatchStatusTransitionAllowed(BatchStatus.IN_TRANSIT, BatchStatus.RECALLED)).toBe(true);
    expect(isBatchStatusTransitionAllowed(BatchStatus.IN_TRANSIT, BatchStatus.SOLD)).toBe(false);
    expect(isBatchStatusTransitionAllowed(BatchStatus.SOLD, BatchStatus.IN_TRANSIT)).toBe(false);
    expect(isBatchStatusTransitionAllowed(BatchStatus.SOLD, BatchStatus.RECALLED)).toBe(false);
    expect(isBatchStatusTransitionAllowed(BatchStatus.RECALLED, BatchStatus.ACTIVE)).toBe(false);

    expect(isTerminalBatchStatus(BatchStatus.SOLD)).toBe(true);
    expect(isTerminalBatchStatus(BatchStatus.RECALLED)).toBe(true);
    expect(isTerminalBatchStatus(BatchStatus.ACTIVE)).toBe(false);
    expect(isTerminalBatchStatus(BatchStatus.IN_TRANSIT)).toBe(false);
  });

  it('derives display stage from current holder type and batch status', () => {
    expect(deriveBatchStage(OrgType.MANUFACTURER, BatchStatus.ACTIVE)).toBe('AT_MANUFACTURER');
    expect(deriveBatchStage(OrgType.RETAILER, BatchStatus.ACTIVE)).toBe('AT_RETAILER');
    expect(deriveBatchStage(OrgType.RETAILER, BatchStatus.SOLD)).toBe('SOLD');
    expect(deriveBatchStage(OrgType.WAREHOUSE, BatchStatus.RECALLED)).toBe('RECALLED');
  });
});
