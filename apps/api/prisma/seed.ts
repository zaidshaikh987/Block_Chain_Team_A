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
import { sha256Hex } from '../src/common/utils/crypto';
import { hashPassword } from '../src/modules/auth/password.util';
import { computeEventHash, GENESIS_PREV_HASH } from '../src/modules/ledger/hash-chain';
import { buildMerkleTree, computeLeafHash, sortMerkleWindow } from '../src/modules/ledger/merkle';

const prisma = new PrismaClient();

const DEFAULT_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || 'ChangeMe12345!';
const QR_SECRET =
  process.env.QR_HMAC_SECRET || 'replace-with-at-least-32-char-random-qr-hmac-secret';

const SEED_IDS = {
  mfgOrg: '11111111-1111-4111-8111-111111111101',
  distOrg: '11111111-1111-4111-8111-111111111102',
  whOrg: '11111111-1111-4111-8111-111111111103',
  retOrg: '11111111-1111-4111-8111-111111111104',
  pendingOrg: '11111111-1111-4111-8111-111111111105',
  suspendedOrg: '11111111-1111-4111-8111-111111111106',
  adminUser: '22222222-2222-4222-8222-222222222200',
  mfgUser: '22222222-2222-4222-8222-222222222201',
  distUser: '22222222-2222-4222-8222-222222222202',
  whUser: '22222222-2222-4222-8222-222222222203',
  retUser: '22222222-2222-4222-8222-222222222204',
  pendingUser: '22222222-2222-4222-8222-222222222205',
  suspendedUser: '22222222-2222-4222-8222-222222222206',
  prod1: '33333333-3333-4333-8333-333333333301',
  prod2: '33333333-3333-4333-8333-333333333302',
  batchAnchored: '44444444-4444-4444-8444-444444444401',
  batchPendingDist: '44444444-4444-4444-8444-444444444402',
  batchRecalled: '44444444-4444-4444-8444-444444444403',
  batchUnanchored: '44444444-4444-4444-8444-444444444404',
  batchPendingWh: '44444444-4444-4444-8444-444444444405',
  batchPendingRet: '44444444-4444-4444-8444-444444444406',
  batchSold: '44444444-4444-4444-8444-444444444407',
  batchExpiredQr: '44444444-4444-4444-8444-444444444408',
  batchStaleTransfer: '44444444-4444-4444-8444-444444444409',
  trPendingDist: '55555555-5555-4555-8555-555555555501',
  trPendingWh: '55555555-5555-4555-8555-555555555502',
  trPendingRet: '55555555-5555-4555-8555-555555555503',
  trExpired: '55555555-5555-4555-8555-555555555504',
  trStalePending: '55555555-5555-4555-8555-555555555505',
} as const;

const QR_FIXTURES = {
  activeAnchored: {
    batchId: SEED_IDS.batchAnchored,
    token: 'SEEDACTIVEQRTOKEN001',
    expiresAt: new Date('2028-01-10T08:00:00.000Z'),
  },
  rotated: {
    batchId: SEED_IDS.batchAnchored,
    token: 'SEEDROTATEDQRTOKN001',
    expiresAt: new Date('2027-06-10T08:00:00.000Z'),
  },
  pendingDist: {
    batchId: SEED_IDS.batchPendingDist,
    token: 'SEEDTRANSITQRTOKN002',
    expiresAt: new Date('2028-02-01T08:00:00.000Z'),
  },
  revokedRecalled: {
    batchId: SEED_IDS.batchRecalled,
    token: 'SEEDRECALLEDQRTOK003',
    expiresAt: new Date('2027-11-15T08:00:00.000Z'),
  },
  activeUnanchored: {
    batchId: SEED_IDS.batchUnanchored,
    token: 'SEEDUNANCHOREDQR0004',
    expiresAt: new Date('2028-03-01T08:00:00.000Z'),
  },
  pendingWh: {
    batchId: SEED_IDS.batchPendingWh,
    token: 'SEEDWHPENDINGQRTO005',
    expiresAt: new Date('2028-03-05T08:00:00.000Z'),
  },
  pendingRet: {
    batchId: SEED_IDS.batchPendingRet,
    token: 'SEEDRETPENDINGQRT006',
    expiresAt: new Date('2028-03-10T08:00:00.000Z'),
  },
  sold: {
    batchId: SEED_IDS.batchSold,
    token: 'SEEDSOLDQRTOKEN00007',
    expiresAt: new Date('2028-04-01T08:00:00.000Z'),
  },
  expired: {
    batchId: SEED_IDS.batchExpiredQr,
    token: 'SEEDEXPIREDQRTOKN008',
    expiresAt: new Date('2025-01-01T00:00:00.000Z'),
  },
  staleTransfer: {
    batchId: SEED_IDS.batchStaleTransfer,
    token: 'SEEDSTALETRQRTOKN009',
    expiresAt: new Date('2028-05-01T08:00:00.000Z'),
  },
} as const;

function buildSeedQr(batchId: string, token: string, expiresAt: Date) {
  const payloadObj = { v: 1, t: token, b: batchId, e: Math.floor(expiresAt.getTime() / 1000) };
  const encoded = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const signature = createHmac('sha256', QR_SECRET).update(encoded).digest('base64url');
  return {
    encoded,
    signature,
    signedPayload: `${encoded}.${signature}`,
  };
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
      status: OrgStatus.APPROVED,
      email: 'org-mfg@supplychain.local',
      phone: '+91-20-5555-0101',
      address: 'Plot 14, Hinjawadi Phase II, Pune',
      country: 'IN',
    },
    {
      id: SEED_IDS.distOrg,
      name: 'SwiftMed Distribution Pvt Ltd',
      type: OrgType.DISTRIBUTOR,
      status: OrgStatus.APPROVED,
      email: 'org-dist@supplychain.local',
      phone: '+91-22-5555-0102',
      address: 'Unit 8, Bhiwandi Logistics Park, Mumbai',
      country: 'IN',
    },
    {
      id: SEED_IDS.whOrg,
      name: 'Central ColdChain Warehouse',
      type: OrgType.WAREHOUSE,
      status: OrgStatus.APPROVED,
      email: 'org-wh@supplychain.local',
      phone: '+91-80-5555-0103',
      address: 'NH-44 Depot, Devanahalli, Bengaluru',
      country: 'IN',
    },
    {
      id: SEED_IDS.retOrg,
      name: 'CareFirst Pharmacy Retail',
      type: OrgType.RETAILER,
      status: OrgStatus.APPROVED,
      email: 'org-ret@supplychain.local',
      phone: '+91-44-5555-0104',
      address: '42 Anna Salai, Teynampet, Chennai',
      country: 'IN',
    },
    {
      id: SEED_IDS.pendingOrg,
      name: 'NovaMed Imports (Pending)',
      type: OrgType.DISTRIBUTOR,
      status: OrgStatus.PENDING,
      email: 'org-pending@supplychain.local',
      phone: '+91-11-5555-0105',
      address: 'Sector 62, Noida',
      country: 'IN',
    },
    {
      id: SEED_IDS.suspendedOrg,
      name: 'Helios Logistics (Suspended)',
      type: OrgType.WAREHOUSE,
      status: OrgStatus.SUSPENDED,
      email: 'org-suspended@supplychain.local',
      phone: '+91-40-5555-0106',
      address: 'Gachibowli Park, Hyderabad',
      country: 'IN',
    },
  ];

  for (const org of orgSpecs) {
    await prisma.organization.upsert({
      where: { email: org.email },
      update: { name: org.name, country: org.country, status: org.status },
      create: org,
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
    {
      id: SEED_IDS.pendingUser,
      email: 'pending@supplychain.local',
      fullName: 'Kabir Shah',
      role: Role.DISTRIBUTOR,
      organizationId: SEED_IDS.pendingOrg,
    },
    {
      id: SEED_IDS.suspendedUser,
      email: 'suspended@supplychain.local',
      fullName: 'Meera Rao',
      role: Role.WAREHOUSE,
      organizationId: SEED_IDS.suspendedOrg,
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

  // 1. BATCH-2026-001: ACTIVE at RETAILER, full journey, ANCHORED proof, ACTIVE QR + ROTATED QR
  if (!(await prisma.batch.findUnique({ where: { id: SEED_IDS.batchAnchored } }))) {
    await prisma.$transaction(async (tx) => {
      await tx.batch.create({
        data: {
          id: SEED_IDS.batchAnchored,
          batchNumber: 'BATCH-2026-001',
          productId: SEED_IDS.prod1,
          quantity: 5000,
          manufacturingDate: new Date('2026-01-10T08:00:00.000Z'),
          expiryDate: new Date('2028-01-10T08:00:00.000Z'),
          status: BatchStatus.ACTIVE,
          currentHolderId: SEED_IDS.retOrg,
        },
      });

      const rotated = buildSeedQr(
        QR_FIXTURES.rotated.batchId,
        QR_FIXTURES.rotated.token,
        QR_FIXTURES.rotated.expiresAt,
      );
      await tx.qrToken.create({
        data: {
          batchId: QR_FIXTURES.rotated.batchId,
          token: QR_FIXTURES.rotated.token,
          signature: rotated.signature,
          status: QrStatus.ROTATED,
          expiresAt: QR_FIXTURES.rotated.expiresAt,
          createdAt: new Date('2026-01-10T08:00:00.000Z'),
        },
      });

      const active = buildSeedQr(
        QR_FIXTURES.activeAnchored.batchId,
        QR_FIXTURES.activeAnchored.token,
        QR_FIXTURES.activeAnchored.expiresAt,
      );
      await tx.qrToken.create({
        data: {
          batchId: QR_FIXTURES.activeAnchored.batchId,
          token: QR_FIXTURES.activeAnchored.token,
          signature: active.signature,
          status: QrStatus.ACTIVE,
          expiresAt: QR_FIXTURES.activeAnchored.expiresAt,
          createdAt: new Date('2026-01-11T08:00:00.000Z'),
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
        {
          id: e1.ledgerEntry.id,
          eventId: e1.event.id,
          batchId: SEED_IDS.batchAnchored,
          seq: 1,
          payloadHash: e1.ledgerEntry.payloadHash,
        },
        {
          id: e2.ledgerEntry.id,
          eventId: e2.event.id,
          batchId: SEED_IDS.batchAnchored,
          seq: 2,
          payloadHash: e2.ledgerEntry.payloadHash,
        },
        {
          id: e3.ledgerEntry.id,
          eventId: e3.event.id,
          batchId: SEED_IDS.batchAnchored,
          seq: 3,
          payloadHash: e3.ledgerEntry.payloadHash,
        },
        {
          id: e4.ledgerEntry.id,
          eventId: e4.event.id,
          batchId: SEED_IDS.batchAnchored,
          seq: 4,
          payloadHash: e4.ledgerEntry.payloadHash,
        },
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

  // 2. BATCH-2026-002: IN_TRANSIT, PENDING transfer awaiting DISTRIBUTOR
  if (!(await prisma.batch.findUnique({ where: { id: SEED_IDS.batchPendingDist } }))) {
    await prisma.$transaction(async (tx) => {
      await tx.batch.create({
        data: {
          id: SEED_IDS.batchPendingDist,
          batchNumber: 'BATCH-2026-002',
          productId: SEED_IDS.prod2,
          quantity: 2500,
          manufacturingDate: new Date('2026-02-01T08:00:00.000Z'),
          expiryDate: new Date('2028-02-01T08:00:00.000Z'),
          status: BatchStatus.IN_TRANSIT,
          currentHolderId: SEED_IDS.mfgOrg,
        },
      });
      const qr = buildSeedQr(
        QR_FIXTURES.pendingDist.batchId,
        QR_FIXTURES.pendingDist.token,
        QR_FIXTURES.pendingDist.expiresAt,
      );
      await tx.qrToken.create({
        data: {
          batchId: QR_FIXTURES.pendingDist.batchId,
          token: QR_FIXTURES.pendingDist.token,
          signature: qr.signature,
          status: QrStatus.ACTIVE,
          expiresAt: QR_FIXTURES.pendingDist.expiresAt,
        },
      });
      await tx.transfer.create({
        data: {
          id: SEED_IDS.trPendingDist,
          batchId: SEED_IDS.batchPendingDist,
          fromOrgId: SEED_IDS.mfgOrg,
          toOrgId: SEED_IDS.distOrg,
          status: TransferStatus.PENDING,
          initiatedById: SEED_IDS.mfgUser,
          note: 'Awaiting Distributor acceptance',
          expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
        },
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchPendingDist,
        type: CustodyEventType.BATCH_CREATED,
        actorUserId: SEED_IDS.mfgUser,
        actorOrgId: SEED_IDS.mfgOrg,
        fromStatus: null,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Pune Manufacturing Plant',
        occurredAt: new Date('2026-02-01T09:00:00.000Z'),
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchPendingDist,
        type: CustodyEventType.TRANSFER_INITIATED,
        actorUserId: SEED_IDS.mfgUser,
        actorOrgId: SEED_IDS.mfgOrg,
        fromStatus: BatchStatus.ACTIVE,
        toStatus: BatchStatus.IN_TRANSIT,
        locationText: 'Pune Dispatch Bay',
        metadata: { transferId: SEED_IDS.trPendingDist, toOrgId: SEED_IDS.distOrg },
        occurredAt: new Date('2026-02-02T07:30:00.000Z'),
      });
    });
  }

  // 3. BATCH-2025-099: RECALLED with REVOKED QR token (production cascade)
  if (!(await prisma.batch.findUnique({ where: { id: SEED_IDS.batchRecalled } }))) {
    await prisma.$transaction(async (tx) => {
      await tx.batch.create({
        data: {
          id: SEED_IDS.batchRecalled,
          batchNumber: 'BATCH-2025-099',
          productId: SEED_IDS.prod1,
          quantity: 1000,
          manufacturingDate: new Date('2025-11-15T08:00:00.000Z'),
          expiryDate: new Date('2027-11-15T08:00:00.000Z'),
          status: BatchStatus.RECALLED,
          currentHolderId: SEED_IDS.distOrg,
          recallReason: 'Moisture seal defect reported during QA sampling',
        },
      });
      const qr = buildSeedQr(
        QR_FIXTURES.revokedRecalled.batchId,
        QR_FIXTURES.revokedRecalled.token,
        QR_FIXTURES.revokedRecalled.expiresAt,
      );
      await tx.qrToken.create({
        data: {
          batchId: QR_FIXTURES.revokedRecalled.batchId,
          token: QR_FIXTURES.revokedRecalled.token,
          signature: qr.signature,
          status: QrStatus.REVOKED,
          expiresAt: QR_FIXTURES.revokedRecalled.expiresAt,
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

  // 4. BATCH-2026-003: ACTIVE at MANUFACTURER, unanchored (public verify returns anchored: null)
  if (!(await prisma.batch.findUnique({ where: { id: SEED_IDS.batchUnanchored } }))) {
    await prisma.$transaction(async (tx) => {
      await tx.batch.create({
        data: {
          id: SEED_IDS.batchUnanchored,
          batchNumber: 'BATCH-2026-003',
          productId: SEED_IDS.prod1,
          quantity: 1200,
          manufacturingDate: new Date('2026-03-01T08:00:00.000Z'),
          expiryDate: new Date('2028-03-01T08:00:00.000Z'),
          status: BatchStatus.ACTIVE,
          currentHolderId: SEED_IDS.mfgOrg,
        },
      });
      const qr = buildSeedQr(
        QR_FIXTURES.activeUnanchored.batchId,
        QR_FIXTURES.activeUnanchored.token,
        QR_FIXTURES.activeUnanchored.expiresAt,
      );
      await tx.qrToken.create({
        data: {
          batchId: QR_FIXTURES.activeUnanchored.batchId,
          token: QR_FIXTURES.activeUnanchored.token,
          signature: qr.signature,
          status: QrStatus.ACTIVE,
          expiresAt: QR_FIXTURES.activeUnanchored.expiresAt,
        },
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchUnanchored,
        type: CustodyEventType.BATCH_CREATED,
        actorUserId: SEED_IDS.mfgUser,
        actorOrgId: SEED_IDS.mfgOrg,
        fromStatus: null,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Pune Manufacturing Line B',
        metadata: { batchNumber: 'BATCH-2026-003', quantity: 1200 },
        occurredAt: new Date('2026-03-01T09:00:00.000Z'),
      });
    });
  }

  // 5. BATCH-2026-004: IN_TRANSIT, PENDING transfer awaiting WAREHOUSE
  if (!(await prisma.batch.findUnique({ where: { id: SEED_IDS.batchPendingWh } }))) {
    await prisma.$transaction(async (tx) => {
      await tx.batch.create({
        data: {
          id: SEED_IDS.batchPendingWh,
          batchNumber: 'BATCH-2026-004',
          productId: SEED_IDS.prod2,
          quantity: 3000,
          manufacturingDate: new Date('2026-03-05T08:00:00.000Z'),
          expiryDate: new Date('2028-03-05T08:00:00.000Z'),
          status: BatchStatus.IN_TRANSIT,
          currentHolderId: SEED_IDS.distOrg,
        },
      });
      const qr = buildSeedQr(
        QR_FIXTURES.pendingWh.batchId,
        QR_FIXTURES.pendingWh.token,
        QR_FIXTURES.pendingWh.expiresAt,
      );
      await tx.qrToken.create({
        data: {
          batchId: QR_FIXTURES.pendingWh.batchId,
          token: QR_FIXTURES.pendingWh.token,
          signature: qr.signature,
          status: QrStatus.ACTIVE,
          expiresAt: QR_FIXTURES.pendingWh.expiresAt,
        },
      });
      await tx.transfer.create({
        data: {
          id: SEED_IDS.trPendingWh,
          batchId: SEED_IDS.batchPendingWh,
          fromOrgId: SEED_IDS.distOrg,
          toOrgId: SEED_IDS.whOrg,
          status: TransferStatus.PENDING,
          initiatedById: SEED_IDS.distUser,
          note: 'Awaiting Warehouse cold-room intake',
          expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
        },
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchPendingWh,
        type: CustodyEventType.BATCH_CREATED,
        actorUserId: SEED_IDS.mfgUser,
        actorOrgId: SEED_IDS.mfgOrg,
        fromStatus: null,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Pune Manufacturing Plant',
        occurredAt: new Date('2026-03-05T09:00:00.000Z'),
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchPendingWh,
        type: CustodyEventType.TRANSFER_ACCEPTED,
        actorUserId: SEED_IDS.distUser,
        actorOrgId: SEED_IDS.distOrg,
        fromStatus: BatchStatus.IN_TRANSIT,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Mumbai Logistics Hub',
        occurredAt: new Date('2026-03-06T11:00:00.000Z'),
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchPendingWh,
        type: CustodyEventType.TRANSFER_INITIATED,
        actorUserId: SEED_IDS.distUser,
        actorOrgId: SEED_IDS.distOrg,
        fromStatus: BatchStatus.ACTIVE,
        toStatus: BatchStatus.IN_TRANSIT,
        locationText: 'Mumbai Outbound Gate',
        metadata: { transferId: SEED_IDS.trPendingWh, toOrgId: SEED_IDS.whOrg },
        occurredAt: new Date('2026-03-07T08:00:00.000Z'),
      });
    });
  }

  // 6. BATCH-2026-005: IN_TRANSIT, PENDING transfer awaiting RETAILER
  if (!(await prisma.batch.findUnique({ where: { id: SEED_IDS.batchPendingRet } }))) {
    await prisma.$transaction(async (tx) => {
      await tx.batch.create({
        data: {
          id: SEED_IDS.batchPendingRet,
          batchNumber: 'BATCH-2026-005',
          productId: SEED_IDS.prod1,
          quantity: 1500,
          manufacturingDate: new Date('2026-03-10T08:00:00.000Z'),
          expiryDate: new Date('2028-03-10T08:00:00.000Z'),
          status: BatchStatus.IN_TRANSIT,
          currentHolderId: SEED_IDS.whOrg,
        },
      });
      const qr = buildSeedQr(
        QR_FIXTURES.pendingRet.batchId,
        QR_FIXTURES.pendingRet.token,
        QR_FIXTURES.pendingRet.expiresAt,
      );
      await tx.qrToken.create({
        data: {
          batchId: QR_FIXTURES.pendingRet.batchId,
          token: QR_FIXTURES.pendingRet.token,
          signature: qr.signature,
          status: QrStatus.ACTIVE,
          expiresAt: QR_FIXTURES.pendingRet.expiresAt,
        },
      });
      await tx.transfer.create({
        data: {
          id: SEED_IDS.trPendingRet,
          batchId: SEED_IDS.batchPendingRet,
          fromOrgId: SEED_IDS.whOrg,
          toOrgId: SEED_IDS.retOrg,
          status: TransferStatus.PENDING,
          initiatedById: SEED_IDS.whUser,
          note: 'Awaiting Retailer counter intake',
          expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
        },
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchPendingRet,
        type: CustodyEventType.BATCH_CREATED,
        actorUserId: SEED_IDS.mfgUser,
        actorOrgId: SEED_IDS.mfgOrg,
        fromStatus: null,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Pune Manufacturing Plant',
        occurredAt: new Date('2026-03-10T09:00:00.000Z'),
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchPendingRet,
        type: CustodyEventType.TRANSFER_ACCEPTED,
        actorUserId: SEED_IDS.distUser,
        actorOrgId: SEED_IDS.distOrg,
        fromStatus: BatchStatus.IN_TRANSIT,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Mumbai Logistics Hub',
        occurredAt: new Date('2026-03-11T10:00:00.000Z'),
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchPendingRet,
        type: CustodyEventType.TRANSFER_ACCEPTED,
        actorUserId: SEED_IDS.whUser,
        actorOrgId: SEED_IDS.whOrg,
        fromStatus: BatchStatus.IN_TRANSIT,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Bengaluru Cold Storage',
        occurredAt: new Date('2026-03-12T10:00:00.000Z'),
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchPendingRet,
        type: CustodyEventType.TRANSFER_INITIATED,
        actorUserId: SEED_IDS.whUser,
        actorOrgId: SEED_IDS.whOrg,
        fromStatus: BatchStatus.ACTIVE,
        toStatus: BatchStatus.IN_TRANSIT,
        locationText: 'Bengaluru Dispatch Dock',
        metadata: { transferId: SEED_IDS.trPendingRet, toOrgId: SEED_IDS.retOrg },
        occurredAt: new Date('2026-03-13T08:30:00.000Z'),
      });
    });
  }

  // 7. BATCH-2026-006: SOLD terminal batch + historical EXPIRED transfer record
  if (!(await prisma.batch.findUnique({ where: { id: SEED_IDS.batchSold } }))) {
    await prisma.$transaction(async (tx) => {
      await tx.batch.create({
        data: {
          id: SEED_IDS.batchSold,
          batchNumber: 'BATCH-2026-006',
          productId: SEED_IDS.prod1,
          quantity: 800,
          manufacturingDate: new Date('2026-04-01T08:00:00.000Z'),
          expiryDate: new Date('2028-04-01T08:00:00.000Z'),
          status: BatchStatus.SOLD,
          currentHolderId: SEED_IDS.retOrg,
        },
      });
      const qr = buildSeedQr(
        QR_FIXTURES.sold.batchId,
        QR_FIXTURES.sold.token,
        QR_FIXTURES.sold.expiresAt,
      );
      await tx.qrToken.create({
        data: {
          batchId: QR_FIXTURES.sold.batchId,
          token: QR_FIXTURES.sold.token,
          signature: qr.signature,
          status: QrStatus.ACTIVE,
          expiresAt: QR_FIXTURES.sold.expiresAt,
          scanCount: 7,
          lastScanAt: new Date('2026-04-15T12:00:00.000Z'),
        },
      });
      await tx.transfer.create({
        data: {
          id: SEED_IDS.trExpired,
          batchId: SEED_IDS.batchSold,
          fromOrgId: SEED_IDS.mfgOrg,
          toOrgId: SEED_IDS.distOrg,
          status: TransferStatus.EXPIRED,
          initiatedById: SEED_IDS.mfgUser,
          note: 'Initial dispatch window elapsed prior to pickup',
          expiresAt: new Date('2026-04-04T08:00:00.000Z'),
          resolvedAt: new Date('2026-04-04T08:05:00.000Z'),
        },
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchSold,
        type: CustodyEventType.BATCH_CREATED,
        actorUserId: SEED_IDS.mfgUser,
        actorOrgId: SEED_IDS.mfgOrg,
        fromStatus: null,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Pune Manufacturing Plant',
        occurredAt: new Date('2026-04-01T09:00:00.000Z'),
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchSold,
        type: CustodyEventType.TRANSFER_EXPIRED,
        actorUserId: SEED_IDS.mfgUser,
        actorOrgId: SEED_IDS.mfgOrg,
        fromStatus: BatchStatus.IN_TRANSIT,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Pune Dispatch Bay',
        metadata: { transferId: SEED_IDS.trExpired, reason: 'ttl_cleanup_job' },
        occurredAt: new Date('2026-04-04T08:05:00.000Z'),
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchSold,
        type: CustodyEventType.TRANSFER_ACCEPTED,
        actorUserId: SEED_IDS.distUser,
        actorOrgId: SEED_IDS.distOrg,
        fromStatus: BatchStatus.IN_TRANSIT,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Mumbai Logistics Hub',
        occurredAt: new Date('2026-04-06T10:00:00.000Z'),
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchSold,
        type: CustodyEventType.TRANSFER_ACCEPTED,
        actorUserId: SEED_IDS.whUser,
        actorOrgId: SEED_IDS.whOrg,
        fromStatus: BatchStatus.IN_TRANSIT,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Bengaluru Cold Storage',
        occurredAt: new Date('2026-04-08T10:00:00.000Z'),
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchSold,
        type: CustodyEventType.TRANSFER_ACCEPTED,
        actorUserId: SEED_IDS.retUser,
        actorOrgId: SEED_IDS.retOrg,
        fromStatus: BatchStatus.IN_TRANSIT,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Chennai Flagship Pharmacy',
        occurredAt: new Date('2026-04-10T10:00:00.000Z'),
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchSold,
        type: CustodyEventType.LISTED_FOR_SALE,
        actorUserId: SEED_IDS.retUser,
        actorOrgId: SEED_IDS.retOrg,
        fromStatus: BatchStatus.ACTIVE,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Aisle 3, Shelf B',
        occurredAt: new Date('2026-04-11T09:00:00.000Z'),
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchSold,
        type: CustodyEventType.SOLD,
        actorUserId: SEED_IDS.retUser,
        actorOrgId: SEED_IDS.retOrg,
        fromStatus: BatchStatus.ACTIVE,
        toStatus: BatchStatus.SOLD,
        locationText: 'Counter 1, Chennai Flagship Pharmacy',
        metadata: { buyerActor: 'CUSTOMER', note: 'Sold to end consumer' },
        occurredAt: new Date('2026-04-12T16:45:00.000Z'),
      });
    });
  }

  // 8. BATCH-2024-010: ACTIVE at WAREHOUSE with EXPIRED QR token
  if (!(await prisma.batch.findUnique({ where: { id: SEED_IDS.batchExpiredQr } }))) {
    await prisma.$transaction(async (tx) => {
      await tx.batch.create({
        data: {
          id: SEED_IDS.batchExpiredQr,
          batchNumber: 'BATCH-2024-010',
          productId: SEED_IDS.prod2,
          quantity: 600,
          manufacturingDate: new Date('2024-01-01T08:00:00.000Z'),
          expiryDate: new Date('2025-01-01T00:00:00.000Z'),
          status: BatchStatus.ACTIVE,
          currentHolderId: SEED_IDS.whOrg,
        },
      });
      const qr = buildSeedQr(
        QR_FIXTURES.expired.batchId,
        QR_FIXTURES.expired.token,
        QR_FIXTURES.expired.expiresAt,
      );
      await tx.qrToken.create({
        data: {
          batchId: QR_FIXTURES.expired.batchId,
          token: QR_FIXTURES.expired.token,
          signature: qr.signature,
          status: QrStatus.ACTIVE,
          expiresAt: QR_FIXTURES.expired.expiresAt,
        },
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchExpiredQr,
        type: CustodyEventType.BATCH_CREATED,
        actorUserId: SEED_IDS.mfgUser,
        actorOrgId: SEED_IDS.mfgOrg,
        fromStatus: null,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Pune Manufacturing Plant',
        occurredAt: new Date('2024-01-01T09:00:00.000Z'),
      });
    });
  }

  // 9. BATCH-2026-007: IN_TRANSIT with stale PENDING transfer past expiresAt (triggers live 410 on Accept)
  if (!(await prisma.batch.findUnique({ where: { id: SEED_IDS.batchStaleTransfer } }))) {
    await prisma.$transaction(async (tx) => {
      await tx.batch.create({
        data: {
          id: SEED_IDS.batchStaleTransfer,
          batchNumber: 'BATCH-2026-007',
          productId: SEED_IDS.prod2,
          quantity: 900,
          manufacturingDate: new Date('2026-05-01T08:00:00.000Z'),
          expiryDate: new Date('2028-05-01T08:00:00.000Z'),
          status: BatchStatus.IN_TRANSIT,
          currentHolderId: SEED_IDS.mfgOrg,
        },
      });
      const qr = buildSeedQr(
        QR_FIXTURES.staleTransfer.batchId,
        QR_FIXTURES.staleTransfer.token,
        QR_FIXTURES.staleTransfer.expiresAt,
      );
      await tx.qrToken.create({
        data: {
          batchId: QR_FIXTURES.staleTransfer.batchId,
          token: QR_FIXTURES.staleTransfer.token,
          signature: qr.signature,
          status: QrStatus.ACTIVE,
          expiresAt: QR_FIXTURES.staleTransfer.expiresAt,
        },
      });
      await tx.transfer.create({
        data: {
          id: SEED_IDS.trStalePending,
          batchId: SEED_IDS.batchStaleTransfer,
          fromOrgId: SEED_IDS.mfgOrg,
          toOrgId: SEED_IDS.distOrg,
          status: TransferStatus.PENDING,
          initiatedById: SEED_IDS.mfgUser,
          note: 'Past TTL — clicking Accept triggers live 410 TRANSFER_EXPIRED',
          expiresAt: new Date('2026-05-04T08:00:00.000Z'),
        },
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchStaleTransfer,
        type: CustodyEventType.BATCH_CREATED,
        actorUserId: SEED_IDS.mfgUser,
        actorOrgId: SEED_IDS.mfgOrg,
        fromStatus: null,
        toStatus: BatchStatus.ACTIVE,
        locationText: 'Pune Manufacturing Plant',
        occurredAt: new Date('2026-05-01T09:00:00.000Z'),
      });
      await appendSeedEvent(tx, {
        batchId: SEED_IDS.batchStaleTransfer,
        type: CustodyEventType.TRANSFER_INITIATED,
        actorUserId: SEED_IDS.mfgUser,
        actorOrgId: SEED_IDS.mfgOrg,
        fromStatus: BatchStatus.ACTIVE,
        toStatus: BatchStatus.IN_TRANSIT,
        locationText: 'Pune Dispatch Bay',
        metadata: { transferId: SEED_IDS.trStalePending, toOrgId: SEED_IDS.distOrg },
        occurredAt: new Date('2026-05-01T12:00:00.000Z'),
      });
    });
  }

  console.log('\nSeed completed cleanly (idempotent).');
  console.log(`\nDemo accounts (password: ${DEFAULT_PASSWORD}):`);
  for (const user of userSpecs) {
    const org = orgSpecs.find((o) => o.id === user.organizationId);
    const orgStatus = org ? ` [${org.status}]` : ' [no-org]';
    console.log(`  - ${user.role.padEnd(13)} ${user.email}${orgStatus}`);
  }

  console.log('\nSeeded QR payloads (signed with current QR_HMAC_SECRET):');
  for (const [label, fixture] of Object.entries(QR_FIXTURES)) {
    const qr = buildSeedQr(fixture.batchId, fixture.token, fixture.expiresAt);
    console.log(`  - ${label.padEnd(18)} batch=${fixture.batchId} payload=${qr.signedPayload}`);
  }

  console.log('\nSeeded transfer IDs:');
  console.log(`  - pending->DIST  : ${SEED_IDS.trPendingDist}`);
  console.log(`  - pending->WH    : ${SEED_IDS.trPendingWh}`);
  console.log(`  - pending->RET   : ${SEED_IDS.trPendingRet}`);
  console.log(`  - expired (hist) : ${SEED_IDS.trExpired}`);
  console.log(`  - stale pending  : ${SEED_IDS.trStalePending}`);
}

main()
  .catch((err: unknown) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
