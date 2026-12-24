import { BatchStatus, OrgType } from '@prisma/client';

export type WorkflowMode = 'linear' | 'flexible';

export const LINEAR_TRANSFER_POLICY: Readonly<Record<OrgType, readonly OrgType[]>> = {
  MANUFACTURER: ['DISTRIBUTOR'],
  DISTRIBUTOR: ['WAREHOUSE'],
  WAREHOUSE: ['RETAILER'],
  RETAILER: [],
};

export const FLEXIBLE_TRANSFER_POLICY: Readonly<Record<OrgType, readonly OrgType[]>> = {
  MANUFACTURER: ['MANUFACTURER', 'DISTRIBUTOR', 'WAREHOUSE', 'RETAILER'],
  DISTRIBUTOR: ['DISTRIBUTOR', 'WAREHOUSE', 'RETAILER'],
  WAREHOUSE: ['WAREHOUSE', 'RETAILER'],
  RETAILER: ['RETAILER'],
};

export const TRANSFER_POLICIES: Readonly<
  Record<WorkflowMode, Readonly<Record<OrgType, readonly OrgType[]>>>
> = {
  linear: LINEAR_TRANSFER_POLICY,
  flexible: FLEXIBLE_TRANSFER_POLICY,
};

export const BATCH_STATUS_TRANSITIONS: Readonly<Record<BatchStatus, readonly BatchStatus[]>> = {
  ACTIVE: ['IN_TRANSIT', 'SOLD', 'RECALLED'],
  IN_TRANSIT: ['ACTIVE', 'RECALLED'],
  SOLD: [],
  RECALLED: [],
};

export function isTransferRouteAllowed(
  mode: WorkflowMode,
  fromType: OrgType,
  toType: OrgType,
  fromOrgId: string,
  toOrgId: string,
): boolean {
  if (fromOrgId === toOrgId) {
    return false;
  }
  return TRANSFER_POLICIES[mode][fromType].includes(toType);
}

export function isBatchStatusTransitionAllowed(from: BatchStatus, to: BatchStatus): boolean {
  return BATCH_STATUS_TRANSITIONS[from].includes(to);
}

export function isTerminalBatchStatus(status: BatchStatus): boolean {
  return status === BatchStatus.SOLD || status === BatchStatus.RECALLED;
}

export function deriveBatchStage(currentHolderType: OrgType, status: BatchStatus): string {
  if (status === BatchStatus.SOLD) {
    return 'SOLD';
  }
  if (status === BatchStatus.RECALLED) {
    return 'RECALLED';
  }
  return `AT_${currentHolderType}`;
}
