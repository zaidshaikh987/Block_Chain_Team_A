import { AnchorStatus } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { AppConfigService } from '../../config/app-config.service';
import { AmoyTransport, AnchorTransport, MockTransport } from './anchor-transport';
import { AnchoringService } from './anchoring.service';

describe('AnchoringService', () => {
  it('skips empty windows and anchors unanchored entries via MockTransport', async () => {
    const config = {
      openApiGen: false,
      isTest: true,
      anchorEnabled: true,
      anchorIntervalMs: 60000,
      anchorMinEvents: 1,
      chainMode: 'mock',
    } as AppConfigService;

    const emptyPrisma = {
      ledgerEntry: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const emptySvc = new AnchoringService(emptyPrisma as never, config, new MockTransport());
    expect(await emptySvc.anchorPendingEntries(0)).toBeNull();

    const updateAnchor = vi.fn().mockImplementation(async ({ data }) => ({ id: 'anc-1', ...data }));
    const updateEntries = vi.fn().mockResolvedValue({ count: 2 });
    const updateEvents = vi.fn().mockResolvedValue({ count: 2 });

    const prisma = {
      ledgerEntry: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'le-2', eventId: 'e-2', batchId: 'b-1', payloadHash: '2'.repeat(64), event: { seq: 2 } },
          { id: 'le-1', eventId: 'e-1', batchId: 'b-1', payloadHash: '1'.repeat(64), event: { seq: 1 } },
        ]),
        updateMany: updateEntries,
      },
      anchor: {
        create: vi.fn().mockResolvedValue({ id: 'anc-1', status: AnchorStatus.PENDING }),
        update: updateAnchor,
      },
      custodyEvent: { updateMany: updateEvents },
      $transaction: vi.fn().mockImplementation(async (fn: (t: unknown) => Promise<unknown>) =>
        fn({
          anchor: { update: updateAnchor },
          ledgerEntry: { updateMany: updateEntries },
          custodyEvent: { updateMany: updateEvents },
        }),
      ),
    };

    const svc = new AnchoringService(prisma as never, config, new MockTransport());
    const result = (await svc.anchorPendingEntries(0)) as { status: AnchorStatus; txHash: string };
    expect(result.status).toBe(AnchorStatus.ANCHORED);
    expect(result.txHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(updateEntries).toHaveBeenCalledWith({
      where: { id: { in: ['le-1', 'le-2'] }, anchorId: null },
      data: { anchorId: 'anc-1' },
    });
    expect(updateEvents).toHaveBeenCalledTimes(1);
  });

  it('retries 5 times and marks anchor FAILED while leaving entries queued', async () => {
    const config = {
      openApiGen: false,
      isTest: true,
      anchorEnabled: true,
      anchorIntervalMs: 60000,
      anchorMinEvents: 1,
      chainMode: 'mock',
    } as AppConfigService;

    const failingTransport: AnchorTransport = {
      chainId: 80002,
      contractAddr: '0x0000000000000000000000000000000000000001',
      submitAnchor: vi.fn().mockRejectedValue(new Error('RPC timeout')),
      getPolygonScanUrl: () => null,
    };
    const updateEntries = vi.fn();
    const updateAnchor = vi.fn().mockImplementation(async ({ data }) => ({ id: 'anc-fail', ...data }));
    const prisma = {
      ledgerEntry: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'le-1', eventId: 'e-1', batchId: 'b-1', payloadHash: '1'.repeat(64), event: { seq: 1 } },
        ]),
        updateMany: updateEntries,
      },
      anchor: {
        create: vi.fn().mockResolvedValue({ id: 'anc-fail', status: AnchorStatus.PENDING }),
        update: updateAnchor,
      },
    };

    const svc = new AnchoringService(prisma as never, config, failingTransport);
    const result = (await svc.anchorPendingEntries(0)) as { status: AnchorStatus; lastError: string };
    expect(result.status).toBe(AnchorStatus.FAILED);
    expect(result.lastError).toBe('RPC timeout');
    expect(failingTransport.submitAnchor).toHaveBeenCalledTimes(5);
    expect(updateEntries).not.toHaveBeenCalled();

    const amoy = new AmoyTransport(
      'https://rpc-amoy.polygon.technology',
      80002,
      '0x0000000000000000000000000000000000000001',
      '',
    );
    expect(amoy.getPolygonScanUrl('0xabc')).toBe('https://amoy.polygonscan.com/tx/0xabc');
  });
});
