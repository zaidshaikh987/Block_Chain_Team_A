import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { OrgStatus, OrgType, Role } from '@prisma/client';
import { ERROR_CODES } from '@supply-chain/contracts';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppConfigService } from '../src/config/app-config.service';
import type { AnchoringService } from '../src/modules/anchoring/anchoring.service';
import type { AuthService } from '../src/modules/auth/auth.service';
import { hashPassword } from '../src/modules/auth/password.util';
import type { QrService } from '../src/modules/qr/qr.service';
import type { PrismaService } from '../src/prisma/prisma.service';

interface SessionJar {
  cookies: string[];
  csrf: string;
}

function extractCookies(res: request.Response): SessionJar {
  const raw: unknown = res.headers['set-cookie'];
  const list: string[] = Array.isArray(raw)
    ? raw.map((item) => String(item))
    : typeof raw === 'string'
      ? [raw]
      : [];
  const pairs = list.map((c) => c.split(';')[0] ?? '');
  const csrfPair = pairs.find((p) => p.startsWith('csrf='));
  const csrf = csrfPair ? decodeURIComponent(csrfPair.slice('csrf='.length)) : '';
  return { cookies: pairs, csrf };
}

function mergeCookies(prev: SessionJar, res: request.Response): SessionJar {
  const next = extractCookies(res);
  if (next.cookies.length === 0) {
    return prev;
  }
  const map = new Map<string, string>();
  for (const pair of [...prev.cookies, ...next.cookies]) {
    const idx = pair.indexOf('=');
    if (idx > 0) {
      map.set(pair.slice(0, idx), pair);
    }
  }
  return {
    cookies: Array.from(map.values()),
    csrf: next.csrf || prev.csrf,
  };
}

const RUN_E2E = Boolean(process.env.DATABASE_URL);
const describeE2E = RUN_E2E ? describe : describe.skip;

describeE2E('Supply Chain API (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let config: AppConfigService;
  let authService: AuthService;
  let anchoring: AnchoringService;
  let qrService: QrService;

  const password = 'K9#mV2!pL7@qX4Strong';
  let adminJar: SessionJar;
  let mfgJar: SessionJar;
  let mfg2Jar: SessionJar;
  let distJar: SessionJar;
  let whJar: SessionJar;
  let retJar: SessionJar;

  let mfgOrgId = '';
  let distOrgId = '';
  let whOrgId = '';
  let retOrgId = '';

  const stamp = Date.now();

  async function createSessionViaService(email: string, pwd = password): Promise<SessionJar> {
    const result = await authService.login({ email, password: pwd }, { ip: '127.0.0.1', userAgent: 'e2e' });
    return {
      cookies: [
        `at=${result.cookies.accessToken}`,
        `rt=${result.cookies.refreshToken}`,
        `csrf=${result.cookies.csrfToken}`,
      ],
      csrf: result.cookies.csrfToken,
    };
  }

  async function loginAs(email: string, pwd = password): Promise<SessionJar> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: pwd })
      .expect(200);
    return extractCookies(res);
  }

  async function createApprovedOrgAndUser(
    label: string,
    type: OrgType,
    role: Role,
  ): Promise<{ orgId: string; userId: string; email: string }> {
    const email = `${label}-${stamp}@e2e.local`;
    const orgEmail = `org-${label}-${stamp}@e2e.local`;
    const org = await prisma.organization.create({
      data: {
        name: `E2E ${label} Org`,
        type,
        status: OrgStatus.APPROVED,
        email: orgEmail,
        country: 'IN',
      },
    });
    const user = await prisma.user.create({
      data: {
        email,
        fullName: `E2E ${label} User`,
        passwordHash: await hashPassword(password),
        role,
        organizationId: org.id,
        emailVerified: true,
        isActive: true,
      },
    });
    return { orgId: org.id, userId: user.id, email };
  }

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.WORKFLOW_MODE = 'linear';
    process.env.CHAIN_MODE = 'mock';
    process.env.ANCHOR_ENABLED = 'false';
    process.env.JWT_ACCESS_SECRET =
      process.env.JWT_ACCESS_SECRET || 'e2e-access-secret-1234567890-abcdef';
    process.env.JWT_REFRESH_SECRET =
      process.env.JWT_REFRESH_SECRET || 'e2e-refresh-secret-0987654321-fedcba';
    process.env.QR_HMAC_SECRET =
      process.env.QR_HMAC_SECRET || 'e2e-qr-hmac-secret-1234567890-abcdef';

    const [
      { AppModule },
      { configureApp },
      { AppConfigService: AppConfigToken },
      { AnchoringService: AnchoringToken },
      { AuthService: AuthToken },
      { QrService: QrToken },
      { PrismaService: PrismaToken },
    ] = await Promise.all([
      import('../src/app.module'),
      import('../src/main'),
      import('../src/config/app-config.service'),
      import('../src/modules/anchoring/anchoring.service'),
      import('../src/modules/auth/auth.service'),
      import('../src/modules/qr/qr.service'),
      import('../src/prisma/prisma.service'),
    ]);

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    prisma = app.get(PrismaToken);
    config = app.get(AppConfigToken);
    authService = app.get(AuthToken);
    anchoring = app.get(AnchoringToken);
    qrService = app.get(QrToken);

    const adminEmail = `admin-${stamp}@e2e.local`;
    await prisma.user.create({
      data: {
        email: adminEmail,
        fullName: 'E2E Admin',
        passwordHash: await hashPassword(password),
        role: Role.ADMIN,
        organizationId: null,
        emailVerified: true,
        isActive: true,
      },
    });

    const mfg = await createApprovedOrgAndUser('mfg', OrgType.MANUFACTURER, Role.MANUFACTURER);
    const mfg2 = await createApprovedOrgAndUser('mfg2', OrgType.MANUFACTURER, Role.MANUFACTURER);
    const dist = await createApprovedOrgAndUser('dist', OrgType.DISTRIBUTOR, Role.DISTRIBUTOR);
    const wh = await createApprovedOrgAndUser('wh', OrgType.WAREHOUSE, Role.WAREHOUSE);
    const ret = await createApprovedOrgAndUser('ret', OrgType.RETAILER, Role.RETAILER);

    mfgOrgId = mfg.orgId;
    distOrgId = dist.orgId;
    whOrgId = wh.orgId;
    retOrgId = ret.orgId;

    adminJar = await loginAs(adminEmail);
    mfgJar = await loginAs(mfg.email);
    mfg2Jar = await createSessionViaService(mfg2.email);
    distJar = await createSessionViaService(dist.email);
    whJar = await createSessionViaService(wh.email);
    retJar = await createSessionViaService(ret.email);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('serves liveness and readiness health probes', async () => {
    await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    const ready = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(200);
    expect(ready.body.status).toBe('ready');
    expect(ready.body.database).toBe('up');
    expect(ready.headers['x-request-id']).toBeTruthy();
  });

  it('enforces auth rotation, reuse detection, CSRF, expired JWT, pending, and suspended org guards', async () => {
    // Weak password rejected
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: `weak-${stamp}@e2e.local`,
        password: 'Password1234',
        fullName: 'Weak User',
        organizationName: 'Weak Org',
        organizationType: 'MANUFACTURER',
      })
      .expect(422);

    // Register pending org
    const pendingEmail = `pending-${stamp}@e2e.local`;
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: pendingEmail,
        password,
        fullName: 'Pending User',
        organizationName: 'Pending Pharma',
        organizationType: 'MANUFACTURER',
        country: 'IN',
      })
      .expect(201);

    let pendingJar = extractCookies(regRes);
    const pendingOrgId: string = regRes.body.organizationId;

    // Pending allowed on allowlist
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', pendingJar.cookies)
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/v1/organizations/me')
      .set('Cookie', pendingJar.cookies)
      .expect(200);
    await request(app.getHttpServer())
      .patch('/api/v1/organizations/me')
      .set('Cookie', pendingJar.cookies)
      .set('X-CSRF-Token', pendingJar.csrf)
      .send({ phone: '+91-22-9999-0000' })
      .expect(200);

    // Pending blocked from business routes
    const blocked = await request(app.getHttpServer())
      .get('/api/v1/products')
      .set('Cookie', pendingJar.cookies)
      .expect(403);
    expect(blocked.body.error.code).toBe(ERROR_CODES.ORG_PENDING);

    // Missing CSRF -> 403
    const csrfFail = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Cookie', mfgJar.cookies)
      .send({ name: 'No CSRF Product' })
      .expect(403);
    expect(csrfFail.body.error.code).toBe(ERROR_CODES.CSRF_INVALID);

    // Expired access token -> 401 AUTH_TOKEN_EXPIRED
    const jwt = new JwtService();
    const expiredAccess = await jwt.signAsync(
      { sub: regRes.body.id, role: Role.MANUFACTURER, orgId: pendingOrgId, jti: 'expired' },
      { secret: config.jwtAccessSecret, expiresIn: -10 },
    );
    const expRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', [`at=${expiredAccess}`])
      .expect(401);
    expect(expRes.body.error.code).toBe(ERROR_CODES.AUTH_TOKEN_EXPIRED);

    // Missing CSRF on refresh -> 403 CSRF_INVALID (DIV-03)
    const refreshCsrfFail = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', pendingJar.cookies)
      .expect(403);
    expect(refreshCsrfFail.body.error.code).toBe(ERROR_CODES.CSRF_INVALID);

    // Refresh rotation + reuse kills entire family
    const oldJar = pendingJar;
    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', oldJar.cookies)
      .set('X-CSRF-Token', oldJar.csrf)
      .expect(200);
    pendingJar = mergeCookies(oldJar, refreshRes);

    const reuseRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', oldJar.cookies)
      .set('X-CSRF-Token', oldJar.csrf)
      .expect(401);
    expect(reuseRes.body.error.code).toBe(ERROR_CODES.AUTH_REFRESH_REUSED);

    // New token from the same family is now also revoked!
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', pendingJar.cookies)
      .set('X-CSRF-Token', pendingJar.csrf)
      .expect(401);

    // Suspend org -> blocked everywhere including /auth/me and /auth/login
    const freshJar = await loginAs(pendingEmail);
    await request(app.getHttpServer())
      .patch(`/api/v1/organizations/${pendingOrgId}/status`)
      .set('Cookie', adminJar.cookies)
      .set('X-CSRF-Token', adminJar.csrf)
      .send({ status: 'SUSPENDED', reason: 'E2E test' })
      .expect(200);

    const suspMe = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', freshJar.cookies)
      .expect(403);
    expect(suspMe.body.error.code).toBe(ERROR_CODES.ORG_SUSPENDED);

    const suspLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: pendingEmail, password })
      .expect(403);
    expect(suspLogin.body.error.code).toBe(ERROR_CODES.ORG_SUSPENDED);
  });

  it('executes full custody lifecycle, concurrency double-accept, live expiry, recall, ledger trigger immutability, anchoring, and public QR checks', async () => {
    // Idempotent product creation
    const idemKey = `prod-create-${stamp}`;
    const prodRes1 = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Cookie', mfgJar.cookies)
      .set('X-CSRF-Token', mfgJar.csrf)
      .set('Idempotency-Key', idemKey)
      .send({ name: 'E2E Amoxicillin 250mg', brand: 'ApexCare', category: 'Pharmaceuticals' })
      .expect(201);
    expect(prodRes1.body.productCode).toMatch(/^PRD-[A-Z0-9]{8}$/);
    const productId: string = prodRes1.body.id;

    // Replay returns identical response with X-Idempotent-Replay header
    const prodReplay = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Cookie', mfgJar.cookies)
      .set('X-CSRF-Token', mfgJar.csrf)
      .set('Idempotency-Key', idemKey)
      .send({ name: 'E2E Amoxicillin 250mg', brand: 'ApexCare', category: 'Pharmaceuticals' })
      .expect(201);
    expect(prodReplay.headers['x-idempotent-replay']).toBe('true');
    expect(prodReplay.body.id).toBe(productId);

    // Same key + different body -> 409 IDEMPOTENCY_CONFLICT
    const idemConflict = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Cookie', mfgJar.cookies)
      .set('X-CSRF-Token', mfgJar.csrf)
      .set('Idempotency-Key', idemKey)
      .send({ name: 'Different Product Name' })
      .expect(409);
    expect(idemConflict.body.error.code).toBe(ERROR_CODES.IDEMPOTENCY_CONFLICT);

    // Cross-org read/write denied
    await request(app.getHttpServer())
      .get(`/api/v1/products/${productId}`)
      .set('Cookie', mfg2Jar.cookies)
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/v1/products/${productId}`)
      .set('Cookie', mfg2Jar.cookies)
      .set('X-CSRF-Token', mfg2Jar.csrf)
      .send({ name: 'Hijacked' })
      .expect(403);

    // Admin sees all
    await request(app.getHttpServer())
      .get(`/api/v1/products/${productId}`)
      .set('Cookie', adminJar.cookies)
      .expect(200);

    // Create batch
    const batchRes = await request(app.getHttpServer())
      .post('/api/v1/batches')
      .set('Cookie', mfgJar.cookies)
      .set('X-CSRF-Token', mfgJar.csrf)
      .send({
        productId,
        batchNumber: `E2E-B1-${stamp}`,
        quantity: 500,
        manufacturingDate: '2026-01-10T00:00:00.000Z',
        expiryDate: '2028-01-10T00:00:00.000Z',
        locationText: 'Pune Plant',
      })
      .expect(201);
    const batchId: string = batchRes.body.id;
    const initialQrPayload: string = batchRes.body.qr.payload;

    // Pre-transfer patch succeeds
    await request(app.getHttpServer())
      .patch(`/api/v1/batches/${batchId}`)
      .set('Cookie', mfgJar.cookies)
      .set('X-CSRF-Token', mfgJar.csrf)
      .send({ quantity: 600 })
      .expect(200);

    // Illegal linear skip (MANUFACTURER -> WAREHOUSE) rejected
    await request(app.getHttpServer())
      .post('/api/v1/custody/transfers')
      .set('Cookie', mfgJar.cookies)
      .set('X-CSRF-Token', mfgJar.csrf)
      .send({ batchId, toOrgId: whOrgId })
      .expect(409);

    // Non-holder initiate rejected
    const notHolder = await request(app.getHttpServer())
      .post('/api/v1/custody/transfers')
      .set('Cookie', distJar.cookies)
      .set('X-CSRF-Token', distJar.csrf)
      .send({ batchId, toOrgId: whOrgId })
      .expect(403);
    expect(notHolder.body.error.code).toBe(ERROR_CODES.CUSTODY_NOT_HOLDER);

    // Valid transfer MFG -> DIST
    const tr1 = await request(app.getHttpServer())
      .post('/api/v1/custody/transfers')
      .set('Cookie', mfgJar.cookies)
      .set('X-CSRF-Token', mfgJar.csrf)
      .send({ batchId, toOrgId: distOrgId, locationText: 'Pune Dock' })
      .expect(201);
    const tr1Id: string = tr1.body.transfer.id;

    // Second pending transfer rejected
    const dupTr = await request(app.getHttpServer())
      .post('/api/v1/custody/transfers')
      .set('Cookie', mfgJar.cookies)
      .set('X-CSRF-Token', mfgJar.csrf)
      .send({ batchId, toOrgId: distOrgId })
      .expect(409);
    expect(dupTr.body.error.code).toBe(ERROR_CODES.TRANSFER_ALREADY_PENDING);

    // Non-target accept rejected
    const notTarget = await request(app.getHttpServer())
      .post(`/api/v1/custody/transfers/${tr1Id}/accept`)
      .set('Cookie', whJar.cookies)
      .set('X-CSRF-Token', whJar.csrf)
      .send({})
      .expect(403);
    expect(notTarget.body.error.code).toBe(ERROR_CODES.CUSTODY_NOT_TARGET);

    // Double concurrent accept: exactly one succeeds (200), one fails (409)
    const [accA, accB] = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/v1/custody/transfers/${tr1Id}/accept`)
        .set('Cookie', distJar.cookies)
        .set('X-CSRF-Token', distJar.csrf)
        .send({ locationText: 'Mumbai Hub' }),
      request(app.getHttpServer())
        .post(`/api/v1/custody/transfers/${tr1Id}/accept`)
        .set('Cookie', distJar.cookies)
        .set('X-CSRF-Token', distJar.csrf)
        .send({ locationText: 'Mumbai Hub' }),
    ]);
    const statuses = [accA.status, accB.status].sort();
    expect(statuses).toEqual([200, 409]);

    // Post-transfer edit rejected
    await request(app.getHttpServer())
      .patch(`/api/v1/batches/${batchId}`)
      .set('Cookie', mfgJar.cookies)
      .set('X-CSRF-Token', mfgJar.csrf)
      .send({ quantity: 700 })
      .expect(409);

    // Continue DIST -> WH (test live expiry!)
    const trExp = await request(app.getHttpServer())
      .post('/api/v1/custody/transfers')
      .set('Cookie', distJar.cookies)
      .set('X-CSRF-Token', distJar.csrf)
      .send({ batchId, toOrgId: whOrgId })
      .expect(201);
    const trExpId: string = trExp.body.transfer.id;
    await prisma.transfer.update({
      where: { id: trExpId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const expAccept = await request(app.getHttpServer())
      .post(`/api/v1/custody/transfers/${trExpId}/accept`)
      .set('Cookie', whJar.cookies)
      .set('X-CSRF-Token', whJar.csrf)
      .send({})
      .expect(410);
    expect(expAccept.body.error.code).toBe(ERROR_CODES.TRANSFER_EXPIRED);

    // Complete DIST -> WH -> RET -> SOLD
    const tr2 = await request(app.getHttpServer())
      .post('/api/v1/custody/transfers')
      .set('Cookie', distJar.cookies)
      .set('X-CSRF-Token', distJar.csrf)
      .send({ batchId, toOrgId: whOrgId })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/custody/transfers/${tr2.body.transfer.id}/accept`)
      .set('Cookie', whJar.cookies)
      .set('X-CSRF-Token', whJar.csrf)
      .send({ locationText: 'Bengaluru Depot' })
      .expect(200);

    const tr3 = await request(app.getHttpServer())
      .post('/api/v1/custody/transfers')
      .set('Cookie', whJar.cookies)
      .set('X-CSRF-Token', whJar.csrf)
      .send({ batchId, toOrgId: retOrgId })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/custody/transfers/${tr3.body.transfer.id}/accept`)
      .set('Cookie', retJar.cookies)
      .set('X-CSRF-Token', retJar.csrf)
      .send({ locationText: 'Chennai Store' })
      .expect(200);

    // Sell batch
    await request(app.getHttpServer())
      .post(`/api/v1/custody/batches/${batchId}/sell`)
      .set('Cookie', retJar.cookies)
      .set('X-CSRF-Token', retJar.csrf)
      .send({ locationText: 'Counter 1' })
      .expect(200);

    // Transfer after SOLD rejected
    await request(app.getHttpServer())
      .post('/api/v1/custody/transfers')
      .set('Cookie', retJar.cookies)
      .set('X-CSRF-Token', retJar.csrf)
      .send({ batchId, toOrgId: distOrgId })
      .expect(409);

    // Anchor pending ledger entries and verify chain + proof
    await anchoring.anchorPendingEntries(0);
    const verifyRes = await request(app.getHttpServer())
      .get(`/api/v1/ledger/batches/${batchId}/verify`)
      .set('Cookie', mfgJar.cookies)
      .expect(200);
    expect(verifyRes.body.valid).toBe(true);

    const proofRes = await request(app.getHttpServer())
      .get(`/api/v1/ledger/batches/${batchId}/proof`)
      .set('Cookie', mfgJar.cookies)
      .expect(200);
    expect(proofRes.body.anchored).toBe(true);
    expect(proofRes.body.verifiedLocally).toBe(true);

    // Public verification projection contains zero leaked fields
    const pubRes = await request(app.getHttpServer())
      .get(`/api/v1/public/verify/${encodeURIComponent(initialQrPayload)}`)
      .expect(200);
    expect(pubRes.body.authentic).toBe(true);
    expect(pubRes.body.batch.stage).toBe('SOLD');
    expect(pubRes.body.anchored.merkleRoot).toBeTruthy();
    const pubStr = JSON.stringify(pubRes.body);
    expect(pubStr).not.toContain('@e2e.local');
    expect(pubStr).not.toContain(mfgOrgId);
    expect(pubStr).not.toContain(batchId);
    expect(pubStr).not.toContain('isActive');
    expect(pubStr).not.toContain('APPROVED');

    // Append-only enforcement proved by failing UPDATE and DELETE (privilege revoke and/or trigger)
    await expect(
      prisma.$executeRawUnsafe(`UPDATE "custody_events" SET "location_text" = 'HACKED' WHERE "batch_id" = '${batchId}'`),
    ).rejects.toThrow(/append-only|permission denied/i);
    await expect(
      prisma.$executeRawUnsafe(`DELETE FROM "custody_events" WHERE "batch_id" = '${batchId}'`),
    ).rejects.toThrow(/append-only|permission denied/i);
    await expect(
      prisma.$executeRawUnsafe(`UPDATE "custody_events" SET "merkle_root" = '${'f'.repeat(64)}' WHERE "batch_id" = '${batchId}'`),
    ).rejects.toThrow(/append-only|permission denied/i);
    await expect(
      prisma.$executeRawUnsafe(`UPDATE "ledger_entries" SET "payload_hash" = '${'0'.repeat(64)}' WHERE "batch_id" = '${batchId}'`),
    ).rejects.toThrow(/append-only|permission denied/i);
    await expect(
      prisma.$executeRawUnsafe(`DELETE FROM "ledger_entries" WHERE "batch_id" = '${batchId}'`),
    ).rejects.toThrow(/append-only|permission denied/i);

    // Directory excludeSelf omits caller org (DIV-10)
    const dirRes = await request(app.getHttpServer())
      .get('/api/v1/organizations/directory?excludeSelf=true')
      .set('Cookie', mfgJar.cookies)
      .expect(200);
    expect(dirRes.body.data.some((o: { id: string }) => o.id === mfgOrgId)).toBe(false);

    // Transfer list embeds fromOrg and toOrg summaries (DIV-10)
    const trListRes = await request(app.getHttpServer())
      .get('/api/v1/custody/transfers')
      .set('Cookie', mfgJar.cookies)
      .expect(200);
    expect(trListRes.body.data[0].fromOrg?.name).toBeTruthy();
    expect(trListRes.body.data[0].toOrg?.name).toBeTruthy();

    // Non-manufacturer holders (RETAILER, DISTRIBUTOR) cannot rotate or revoke QR (DIV-01)
    await request(app.getHttpServer())
      .post(`/api/v1/batches/${batchId}/qr/rotate`)
      .set('Cookie', retJar.cookies)
      .set('X-CSRF-Token', retJar.csrf)
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/v1/batches/${batchId}/qr/revoke`)
      .set('Cookie', distJar.cookies)
      .set('X-CSRF-Token', distJar.csrf)
      .expect(403);

    // Recall batch cascades QR revocation
    const batch2Res = await request(app.getHttpServer())
      .post('/api/v1/batches')
      .set('Cookie', mfgJar.cookies)
      .set('X-CSRF-Token', mfgJar.csrf)
      .send({
        productId,
        batchNumber: `E2E-B2-${stamp}`,
        quantity: 200,
        manufacturingDate: '2026-01-10T00:00:00.000Z',
        expiryDate: '2028-01-10T00:00:00.000Z',
      })
      .expect(201);
    const batch2Id: string = batch2Res.body.id;
    const batch2Qr: string = batch2Res.body.qr.payload;

    await request(app.getHttpServer())
      .post(`/api/v1/custody/batches/${batch2Id}/recall`)
      .set('Cookie', adminJar.cookies)
      .set('X-CSRF-Token', adminJar.csrf)
      .send({ reason: 'E2E recall verification' })
      .expect(200);

    const activeQrCount = await prisma.qrToken.count({
      where: { batchId: batch2Id, status: 'ACTIVE' },
    });
    expect(activeQrCount).toBe(0);

    const revokedPub = await request(app.getHttpServer())
      .get(`/api/v1/public/verify/${encodeURIComponent(batch2Qr)}`)
      .expect(200);
    expect(revokedPub.body.authentic).toBe(false);
    expect(revokedPub.body.reason).toBe('RECALLED');
    expect(revokedPub.body.recallReason).toBe('E2E recall verification');

    // Direct QrService check for valid PNG/SVG & tampered payload
    const png = await qrService.renderPng(batchId);
    expect(png.buffer.length).toBeGreaterThan(100);
    const tamperedPub = await request(app.getHttpServer())
      .get(`/api/v1/public/verify/${encodeURIComponent(`${initialQrPayload}bad`)}`)
      .expect(200);
    expect(tamperedPub.body.authentic).toBe(false);
    expect(tamperedPub.body.reason).toBe('BAD_SIGNATURE');
  });
});
