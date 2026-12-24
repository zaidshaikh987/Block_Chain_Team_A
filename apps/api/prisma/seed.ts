import {
  AnchorStatus,
  BatchStatus,
  CustodyEventType,
  OrgStatus,
  OrgType,
  Prisma,
  PrismaClient,
  QrStatus,
  Role,
  TransferStatus,
} from '@prisma/client';
import { createHmac } from 'crypto';
import { hashPassword } from '../src/modules/auth/password.util';
import { computeEventHash, GENESIS_PREV_HASH } from '../src/modules/ledger/hash-chain';
import {
  buildMerkleTree,
  computeLeafHash,
  sortMerkleWindow,
} from '../src/modules/ledger/merkle';
import { sha256Hex } from '../src/common/utils/crypto';

const prisma = new PrismaClient();

const DEFAULT_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || 'ChangeMe12345!';
const QR_SECRET = process.env.QR_HMAC_SECRET || 'replace-with-at-least-32-char-random-qr-hmac-secret';

const SEED_IDS = {
  mfgOrg: '11111111-1111-4111-8111-111111111101',
  distOrg: '11111111-1111-4111-8111-111111111102',
  whOrg: '11111111-1111-4111-8111-111111111103',
  retOrg: '11111111-1111-4111-8111-111111111104',
  adminUser: '22222222-2222-4222-8222-222222222200',
  mfgUser: '22222222-2222-4222-8222-222222222201',
  distUser: '22222222-2222-4222-8222-222222222202',
  whUser: '22222222-2222-4222-8222-222222222203',
  retUser: '22222222-2222-4222-8222-222222222204',
  prod1: '33333333-3333-4333-8333-333333333301',
  prod2: '33333333-3333-4333-8333-333333333302',
  batchAnchored: '44444444-4444-4444-8444-444444444401',
  batchInTransit: '44444444-4444-4444-8444-444444444402',
  batchRecalled: '44444444-4444-4444-8444-444444444403',
} as const;

function signSeedQr(batchId: string, token: string, expiresAt: Date): string {
  const payloadObj = { v: 1, t: token, b: batchId, e: Math.floor(expiresAt.getTime() / 1000) };
  const encoded = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  return createHmac('sha256', QR_SECRET).update(encoded).digest('base64url');
}

async function appendSeedEvent(
  tx: Prisma.TransactionClient,
  input: {
    batchId: string;
    type: CustodyEventType;
    actorUserId: string;
    actorOrgId: string;
    fromStatus: BatchStatus | null;
    toStatus: BatchStatus | null;
    locationText: string;
    metadata?: Record<string, unknown>;
    occurredAt: Date;
  },
) {
  const last = await tx.custodyEvent.findFirst({
    where: { batchId: input.batchId },
    orderBy: { seq: 'desc' },
    select: { seq: true, hash: true },
  });
  const seq = (last?.seq ?? 0) + 1;
  const prevHash = last?.hash ?? GENESIS_PREV_HASH;
  const metadata = input.metadata ?? null;
  const hash = computeEventHash(prevHash, {
    batchId: input.batchId,
    seq,
    type: input.type,
    actorUserId: input.actorUserId,
    actorOrgId: input.actorOrgId,
    fromStatus: input.fromStatus,
    toStatus: input.toStatus,
    locationText: input.locationText,
    latitude: null,
    longitude: null,
    metadata,
    occurredAt: input.occurredAt,
  });

  const event = await tx.custodyEvent.create({
    data: {
      batchId: input.batchId,
      type: input.type,
      actorUserId: input.actorUserId,
      actorOrgId: input.actorOrgId,
      fromStatus: input.fromStatus,
      toStatus: input.toStatus,
      locationText: input.locationText,
      metadata: metadata ? (metadata as Prisma.InputJsonValue) : Prisma.JsonNull,
      seq,
      hash,
      prevHash,
      occurredAt: input.occurredAt,
    },
  });

  const ledgerEntry = await tx.ledgerEntry.create({
    data: {
      eventId: event.id,
      batchId: input.batchId,
      payloadHash: hash,
      leafIndex: seq - 1,
    },
  });

  return { event, ledgerEntry };
}

async function main(): Promise<void> {
  const passwordHash = await hashPassword(DEFAULT_PASSWORD);

  const orgSpecs = [
    {
      id: SEED_IDS.mfgOrg,
      name: 'Apex BioPharma Labs',
      type: OrgType.MANUFACTURER,
      email: 'org-mfg@supplychain.local',
      phone: '+91-20-5555-0101',
      address: 'Plot 14, Hinjawadi Phase II, Pune',
      country: 'IN',
    },
    {
      id: SEED_IDS.distOrg,
      name: 'SwiftMed Distribution Pvt Ltd',
      type: OrgType.DISTRIBUTOR,
      email: 'org-dist@supplychain.local',
      phone: '+91-22-5555-0102',
      address: 'Unit 8, Bhiwandi Logistics Park, Mumbai',
      country: 'IN',
    },
    {
      id: SEED_IDS.whOrg,
      name: 'Central ColdChain Warehouse',
      type: OrgType.WAREHOUSE,
      email: 'org-wh@supplychain.local',
      phone: '+91-80-5555-0103',
      address: 'NH-44 Depot, Devanahalli, Bengaluru',
      country: 'IN',
    },
    {
      id: SEED_IDS.retOrg,
      name: 'CareFirst Pharmacy Retail',
      type: OrgType.RETAILER,
      email: 'org-ret@supplychain.local',
      phone: '+91-44-5555-0104',
      address: '42 Anna Salai, Teynampet, Chennai',
      country: 'IN',
    },
  ];

  for (const org of orgSpecs) {
    await prisma.organization.upsert({
      where: { email: org.email },
      update: { name: org.name, country: org.country, status: OrgStatus.APPROVED },
      create: { ...org, status: OrgStatus.APPROVED },
    });
  }

  const userSpecs = [
    {
      id: SEED_IDS.adminUser,
      email: 'admin@supplychain.local',
      fullName: 'System Administrator',
      role: Role.ADMIN,
      organizationId: null,
    },
    {
      id: SEED_IDS.mfgUser,
      email: 'manufacturer@supplychain.local',
      fullName: 'Asha Mehta',
      role: Role.MANUFACTURER,
      organizationId: SEED_IDS.mfgOrg,
    },
    {
      id: SEED_IDS.distUser,
      email: 'distributor@supplychain.local',
      fullName: 'Rohan Kulkarni',
      role: Role.DISTRIBUTOR,
      organizationId: SEED_IDS.distOrg,
    },
    {
      id: SEED_IDS.whUser,
      email: 'warehouse@supplychain.local',
      fullName: 'Priya Nair',
      role: Role.WAREHOUSE,
      organizationId: SEED_IDS.whOrg,
    },
    {
      id: SEED_IDS.retUser,
      email: 'retailer@supplychain.local',
      fullName: 'Vikram Iyer',
      role: Role.RETAILER,
      organizationId: SEED_IDS.retOrg,
    },
  ];

  for (const user of userSpecs) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: { fullName: user.fullName, isActive: true, emailVerified: true },
      create: {
        ...user,
        passwordHash,
        emailVerified: true,
        isActive: true,
      },
    });
  }

  await prisma.product.upsert({
    where: {
      manufacturerId_productCode: {
        manufacturerId: SEED_IDS.mfgOrg,
        productCode: 'PRD-APEX0001',
      },
    },
    update: {},
    create: {
      id: SEED_IDS.prod1,
      productCode: 'PRD-APEX0001',
      name: 'Paracetamol 500mg Tablets',
      brand: 'ApexRelief',
      description: 'GMP-certified analgesic blister pack (10x10 tablets).',
      category: 'Pharmaceuticals',
      sku: 'APEX-PARA-500',
      manufacturerId: SEED_IDS.mfgOrg,
    },
  });

  await prisma.product.upsert({
    where: {
      manufacturerId_productCode: {
        manufacturerId: SEED_IDS.mfgOrg,
        productCode: 'PRD-APEX0002',
      },
    },
    update: {},
    create: {
      id: SEED_IDS.prod2,
      productCode: 'PRD-APEX0002',
      name: 'Electrolyte ORS Sachets',
      brand: 'ApexHydra',
      description: 'WHO-formula oral rehydration salts (21g sachets).',
      category: 'Healthcare',
      sku: 'APEX-ORS-021',
      manufacturerId: SEED_IDS.mfgOrg,
    },
  });

  // Batch 1: Completed full linear journey to retailer & anchored with a real Merkle proof
  const existingBatch1 = await prisma.batch.findUnique({ where: { id: SEED_IDS.batchAnchored } });
  if (!existingBatch1) {
    await prisma.$transaction(async (tx) => {
      const mfgDate = new Date('2026-01-10T08:00:00.000Z');
      const expDate = new Date('2028-01-10T08:00:00.000Z');
      const qrExp = new Date('2028-01-10T08:00:00.000Z');

      await tx.batch.create({
        data: {
          id: SEED_IDS.batchAnchored,
          batchNumber: 'BATCH-2026-001',
          productId: SEED_IDS.prod1,
          quantity: 5000,
          manufacturingDate: mfgDate,
          expiryDate: expDate,
          status: BatchStatus.ACTIVE,
          currentHolderId: SEED_IDS.retOrg,
        },
      });

      const qrToken = 'SEEDACTIVEQRTOKEN001';
      await tx.qrToken.create({
        data: {
          batchId: SEED_IDS.batchAnchored,
          token: qrToken,
          signature: signSeedQr(SEED_IDS.batchAnchored, qrToken, qrExp),
          status: QrStatus.ACTIVE,
          expiresAt: qrExp,
        },
      });

      const e1 = await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchAnchored,
        type: CustodyEventType.BATCH_CREATED,
        actorUserId: SEED_IDS.mfgUser,
        actorOrgId: SEED_IDS.mfgOrg,
        fromStatus: null,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Pune Manufacturing Plant',
        metadata: { batchNumber: 'BATCH-2026-001', quantity: 5000 },
        occurredAt: new Date('2026-01-10T09:00:00.000Z'),
      });
      const e2 = await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchAnchored,
        type: CustodyEventType.TRANSFER_ACCEPTED,
        actorUserId: SEED_IDS.distUser,
        actorOrgId: SEED_IDS.distOrg,
        fromStatus: BatchStatus.IN_TRANSIT,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Mumbai Logistics Hub',
        occurredAt: new Date('2026-01-12T11:30:00.000Z'),
      });
      const e3 = await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchAnchored,
        type: CustodyEventType.TRANSFER_ACCEPTED,
        actorUserId: SEED_IDS.whUser,
        actorOrgId: SEED_IDS.whOrg,
        fromStatus: BatchStatus.IN_TRANSIT,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Bengaluru Cold Storage',
        occurredAt: new Date('2026-01-15T14:15:00.000Z'),
      });
      const e4 = await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchAnchored,
        type: CustodyEventType.TRANSFER_ACCEPTED,
        actorUserId: SEED_IDS.retUser,
        actorOrgId: SEED_IDS.retOrg,
        fromStatus: BatchStatus.IN_TRANSIT,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Chennai Flagship Pharmacy',
        occurredAt: new Date('2026-01-18T10:00:00.000Z'),
      });

      const items = sortMerkleWindow([
        { id: e1.ledgerEntry.id, eventId: e1.event.id, batchId: SEED_IDS.batchAnchored, seq: 1, payloadHash: e1.ledgerEntry.payloadHash },
        { id: e2.ledgerEntry.id, eventId: e2.event.id, batchId: SEED_IDS.batchAnchored, seq: 2, payloadHash: e2.ledgerEntry.payloadHash },
        { id: e3.ledgerEntry.id, eventId: e3.event.id, batchId: SEED_IDS.batchAnchored, seq: 3, payloadHash: e3.ledgerEntry.payloadHash },
        { id: e4.ledgerEntry.id, eventId: e4.event.id, batchId: SEED_IDS.batchAnchored, seq: 4, payloadHash: e4.ledgerEntry.payloadHash },
      ]);
      const tree = buildMerkleTree(items.map((item) => computeLeafHash(item.seq, item.payloadHash)));
      const txHash = `0x${sha256Hex(`seed-anchor:${tree.rootHex}`)}`;

      const anchor = await tx.anchor.create({
        data: {
          merkleRoot: tree.rootHex,
          eventCount: items.length,
          status: AnchorStatus.ANCHORED,
          txHash,
          blockNumber: 1001,
          chainId: 31337,
          contractAddr: '0x000000000000000000000000000000000000dEaD',
          attempts: 1,
          anchoredAt: new Date('2026-01-18T10:05:00.000Z'),
        },
      });

      await tx.ledgerEntry.updateMany({
        where: { id: { in: items.map((item) => item.id) }, anchorId: null },
        data: { anchorId: anchor.id },
      });
      await tx.custodyEvent.updateMany({
        where: { id: { in: items.map((item) => item.eventId) }, merkleRoot: null },
        data: { merkleRoot: tree.rootHex },
      });
    });
  }

  // Batch 2: Currently IN_TRANSIT from Manufacturer -> Distributor
  const existingBatch2 = await prisma.batch.findUnique({ where: { id: SEED_IDS.batchInTransit } });
  if (!existingBatch2) {
    await prisma.$transaction(async (tx) => {
      const mfgDate = new Date('2026-02-01T08:00:00.000Z');
      const expDate = new Date('2028-02-01T08:00:00.000Z');
      const qrExp = new Date('2028-02-01T08:00:00.000Z');

      await tx.batch.create({
        data: {
          id: SEED_IDS.batchInTransit,
          batchNumber: 'BATCH-2026-002',
          productId: SEED_IDS.prod2,
          quantity: 2500,
          manufacturingDate: mfgDate,
          expiryDate: expDate,
          status: BatchStatus.IN_TRANSIT,
          currentHolderId: SEED_IDS.mfgOrg,
        },
      });

      const qrToken = 'SEEDTRANSITQRTOKN002';
      await tx.qrToken.create({
        data: {
          batchId: SEED_IDS.batchInTransit,
          token: qrToken,
          signature: signSeedQr(SEED_IDS.batchInTransit, qrToken, qrExp),
          status: QrStatus.ACTIVE,
          expiresAt: qrExp,
        },
      });

      await tx.transfer.create({
        data: {
          batchId: SEED_IDS.batchInTransit,
          fromOrgId: SEED_IDS.mfgOrg,
          toOrgId: SEED_IDS.distOrg,
          status: TransferStatus.PENDING,
          initiatedById: SEED_IDS.mfgUser,
          note: 'Scheduled highway dispatch',
          expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
        },
      });

      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchInTransit,
        type: CustodyEventType.BATCH_CREATED,
        actorUserId: SEED_IDS.mfgUser,
        actorOrgId: SEED_IDS.mfgOrg,
        fromStatus: null,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Pune Manufacturing Plant',
        occurredAt: new Date('2026-02-01T09:00:00.000Z'),
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchInTransit,
        type: CustodyEventType.TRANSFER_INITIATED,
        actorUserId: SEED_IDS.mfgUser,
        actorOrgId: SEED_IDS.mfgOrg,
        fromStatus: BatchStatus.ACTIVE,
        toStatus: BatchStatus.IN_TRANSIT,
        locationText: 'Pune Dispatch Bay',
        metadata: { toOrgId: SEED_IDS.distOrg },
        occurredAt: new Date('2026-02-02T07:30:00.000Z'),
      });
    });
  }

  // Batch 3: RECALLED with revoked QR token
  const existingBatch3 = await prisma.batch.findUnique({ where: { id: SEED_IDS.batchRecalled } });
  if (!existingBatch3) {
    await prisma.$transaction(async (tx) => {
      const mfgDate = new Date('2025-11-15T08:00:00.000Z');
      const expDate = new Date('2027-11-15T08:00:00.000Z');
      const qrExp = new Date('2027-11-15T08:00:00.000Z');

      await tx.batch.create({
        data: {
          id: SEED_IDS.batchRecalled,
          batchNumber: 'BATCH-2025-099',
          productId: SEED_IDS.prod1,
          quantity: 1000,
          manufacturingDate: mfgDate,
          expiryDate: expDate,
          status: BatchStatus.RECALLED,
          currentHolderId: SEED_IDS.distOrg,
          recallReason: 'Moisture seal defect reported during QA sampling',
        },
      });

      const qrToken = 'SEEDRECALLEDQRTOK003';
      await tx.qrToken.create({
        data: {
          batchId: SEED_IDS.batchRecalled,
          token: qrToken,
          signature: signSeedQr(SEED_IDS.batchRecalled, qrToken, qrExp),
          status: QrStatus.REVOKED,
          expiresAt: qrExp,
        },
      });

      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchRecalled,
        type: CustodyEventType.BATCH_CREATED,
        actorUserId: SEED_IDS.mfgUser,
        actorOrgId: SEED_IDS.mfgOrg,
        fromStatus: null,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Pune Manufacturing Plant',
        occurredAt: new Date('2025-11-15T09:00:00.000Z'),
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchRecalled,
        type: CustodyEventType.RECALLED,
        actorUserId: SEED_IDS.adminUser,
        actorOrgId: SEED_IDS.distOrg,
        fromStatus: BatchStatus.ACTIVE,
        toStatus: BatchStatus.RECALLED,
        locationText: 'Central QA Oversight',
        metadata: { reason: 'Moisture seal defect reported during QA sampling' },
        occurredAt: new Date('2025-12-01T12:00:00.000Z'),
      });
    });
  }

  console.log('Seed completed cleanly (idempotent).');
  console.log('Demo accounts (password:', DEFAULT_PASSWORD, '):');
  for (const user of userSpecs) {
    console.log(`  - ${user.role}: ${user.email}`);
  }
}

main()
  .catch((err: unknown) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
