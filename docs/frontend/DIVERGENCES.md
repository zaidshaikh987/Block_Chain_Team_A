# Divergences & Known Backend Gaps (Code Wins)

Every item below is a confirmed difference between the frontend handoff brief (or earlier docs) and the actual backend source code. **In every case, the docs in `docs/frontend/` describe what the code actually does today**, alongside the smallest proposed backend fix if Team E decides to align behavior.

---

### DIV-01 — `RETAILER` Can Currently Rotate/Revoke QR Codes via API
- **Brief says:** "`RETAILER` never sees QR rotation."
- **Code does:** [batches.service.ts](../../apps/api/src/modules/batches/batches.service.ts#L304-L322) (`assertCanManageQr`) allows `ADMIN`, `batch.product.manufacturerId === user.orgId`, **or `batch.currentHolderId === user.orgId`** — so a `RETAILER` holding a batch can call `POST /batches/:id/qr/rotate` and `POST /batches/:id/qr/revoke` without receiving `403`.
- **Frontend guidance:** Keep QR Rotate/Revoke hidden for `RETAILER` (and `DISTRIBUTOR`/`WAREHOUSE` if desired).
- **Smallest backend change:** Restrict `assertCanManageQr` to `user.role === Role.ADMIN || (user.role === Role.MANUFACTURER && batch.product.manufacturerId === user.orgId)`.

### DIV-02 — `POST /custody/transfers` and `accept`/`reject` Have No `@Roles` Guard
- **Brief says:** "`MANUFACTURER` never sees transfer-accept."
- **Code does:** [custody.controller.ts](../../apps/api/src/modules/custody/custody.controller.ts#L37-L96) has no `@Roles(...)` decorator. Enforcement lives in `custody-policy.ts` based on `WORKFLOW_MODE`:
  - Under default `linear` mode, `MANUFACTURER` can never be a transfer target (gets `403 CUSTODY_NOT_TARGET` on foreign transfers), and `RETAILER` attempting to initiate gets `409 CONFLICT` (illegal route).
  - Under `flexible` mode, `MANUFACTURER → MANUFACTURER` and `RETAILER → RETAILER` (different orgs) **are** legal.
- **Frontend guidance:** Follow `05-role-navigation.md` for `linear` mode (hide transfer-accept for `MANUFACTURER`, hide transfer-initiate for `RETAILER`).

### DIV-03 — `POST /api/v1/auth/refresh` Currently Skips `CsrfGuard`
- **Docs/brief say:** Every non-public write (including `/auth/refresh`) requires `X-CSRF-Token`.
- **Code does:** [auth.controller.ts](../../apps/api/src/modules/auth/auth.controller.ts#L78-L80) annotates `refresh` with `@Public()`, and [csrf.guard.ts](../../apps/api/src/common/guards/csrf.guard.ts#L20-L30) skips CSRF checks whenever `IS_PUBLIC_KEY` is true.
- **Frontend guidance:** Keep sending `X-CSRF-Token` on `/auth/refresh` (as `packages/contracts/client.ts` already does).
- **Smallest backend change:** Introduce `@SkipJwt()` distinct from `@Public()`, use `@SkipJwt()` on `refresh`, and keep `CsrfGuard` checking non-`@SkipCsrf()` routes regardless of `@SkipJwt()`.

### DIV-04 — Mock Server Port (`4010` vs `4015`) & Client `baseUrl`
- **Brief says:** mock `http://localhost:4015`.
- **Code does:** [package.json](../../package.json#L37) defines `"api:mock": "prism mock apps/api/openapi.json -p 4010 -h 0.0.0.0"` (port `4010`, also cited in [docs/frontend-integration.md](../frontend-integration.md)). Also `packages/contracts/client.ts` prepends `/api/v1/...` to every path, so `createSupplyChainClient({ baseUrl })` **must** receive the origin without `/api/v1` (e.g. `http://localhost:4000` or `http://localhost:4010`).
- **Smallest backend change:** Change `-p 4010` to `-p 4015` in `package.json` if Team E standardizes on `4015`, or keep `4010` (current script default).

### DIV-05 — No Global Admin User List Endpoint
- **Brief asks for:** an Admin user management screen.
- **Code does:** [organizations.controller.ts](../../apps/api/src/modules/organizations/organizations.controller.ts#L89-L129) exposes `PATCH /api/v1/organizations/users/:id/role` and `PATCH /api/v1/organizations/users/:id/active`, **but there is no `GET /api/v1/organizations/users` or `GET /api/v1/users` endpoint**. Users are only returned embedded inside `GET /api/v1/organizations/:id` (so org-less `ADMIN` accounts cannot be listed either).
- **Smallest backend change:** Add `@Roles(Role.ADMIN) @Get('users')` in `OrganizationsController` supporting `?page&limit&role&isActive&organizationId`.

### DIV-06 — Active QR Payload & Token History Not Returned in `GET /batches/:id`
- **Code does:** [batches.service.ts](../../apps/api/src/modules/batches/batches.service.ts#L275-L280) returns `qrTokens: [{ id, status, expiresAt, scanCount, lastScanAt }]` with `where: { status: 'ACTIVE' }, take: 1` — omitting the signed `payload` string and omitting `ROTATED`/`REVOKED` history.
- **Frontend workaround:** Capture `qr.payload` from `POST /batches` or `POST /batches/:id/qr/rotate`, or read the `X-QR-Payload` response header exposed by CORS on `GET /batches/:id/qr.png` and `GET /batches/:id/qr.svg`.
- **Smallest backend change:** Compute and include `payload` on `qrTokens[0]` (or add `GET /api/v1/batches/:id/qr/tokens`).

### DIV-07 — `ROTATED` QR Tokens Return `reason: 'REVOKED'` (No `'ROTATED'` Enum Value)
- **Code does:** [packages/contracts/src/index.ts](../../packages/contracts/src/index.ts#L59-L66) defines `PUBLIC_VERIFY_REASONS = ['UNKNOWN_TOKEN', 'BAD_SIGNATURE', 'EXPIRED', 'REVOKED', 'RECALLED', 'BAD_VERSION']`. [qr.service.ts](../../apps/api/src/modules/qr/qr.service.ts#L257-L259) checks `if (qrRecord.status !== QrStatus.ACTIVE) return this.negativeResult('REVOKED')`.
- **Impact:** Both `ROTATED` and `REVOKED` QR tokens return `authentic: false, reason: 'REVOKED'`.

### DIV-08 — Recalled Batch QR Returns `reason: 'REVOKED'` Before `'RECALLED'`, and Omits `recallReason`
- **Code does:** `CustodyService.recallBatch` cascades all `ACTIVE` QR tokens on the batch to `REVOKED` ([custody.service.ts](../../apps/api/src/modules/custody/custody.service.ts#L544)). Then `QrService.verifyPublicPayload` checks `qrRecord.status !== QrStatus.ACTIVE` (line 257) **before** `batch.status === 'RECALLED'` (line 269). Additionally, `negativeResult` sets `product: null, batch: null, manufacturer: null, anchored: null, journey: [], scans: 0`.
- **Impact:** Scanning a recalled batch's QR returns `reason: 'REVOKED'` (not `'RECALLED'`), and the public screen receives no `recallReason`, product name, or batch number.
- **Smallest backend change:** Check `if (batch.status === 'RECALLED')` before `if (qrRecord.status !== 'ACTIVE')` in `QrService.verifyPublicPayload` (and optionally add a whitelisted `recallReason` field when `reason === 'RECALLED'`).

### DIV-09 — `RECALLED` Event Uses Holding Org as `actorOrgId`
- **Code does:** [custody.service.ts](../../apps/api/src/modules/custody/custody.service.ts#L557-L569) records `actorOrgId: batch.current_holder_id` because `ADMIN` has `organizationId: null`.
- **Impact:** On `GET /batches/:id/history`, check `event.actor.role === 'ADMIN'` to display "Administrator Recall" instead of the holding org's name. On `/public/verify/:payload`, if a `RECALLED` event ever appeared in `journey[]`, it would carry the holding org's `orgType`/`orgName`.

### DIV-10 — `GET /api/v1/custody/transfers` Omits Org Names & `directory` Includes Caller Org
- **Code does:** [custody.service.ts](../../apps/api/src/modules/custody/custody.service.ts#L658-L673) returns `fromOrgId` and `toOrgId` UUIDs without org names. [organizations.service.ts](../../apps/api/src/modules/organizations/organizations.service.ts#L52-L68) (`directory`) returns all `APPROVED` orgs without excluding the caller's own org or filtering by `WORKFLOW_MODE`.
- **Smallest backend change:** Attach `{ fromOrg, toOrg }` summaries in `listTransfers` and accept `?excludeSelf=true` on `directory`.

### DIV-11 — QR Rotate/Revoke Return HTTP `201`, Not `200`; `directory` and `history` Omit `meta`
- **Code does:**
  - `POST /api/v1/batches/:id/qr/rotate` and `POST /api/v1/batches/:id/qr/revoke` omit `@HttpCode(200)` so NestJS returns **`201 Created`**.
  - `GET /api/v1/organizations/directory` returns `{ data: [...] }` (no `meta`).
  - `GET /api/v1/batches/:id/history` returns `{ batchId, data: [...] }` (no `meta`).

### DIV-12 — `contracts/contracts/SupplyChainLedger.sol` Path Fixed
- **Previously:** double-nested at `contracts/contracts/SupplyChainLedger.sol`.
- **Now:** moved to [contracts/src/SupplyChainLedger.sol](../../contracts/src/SupplyChainLedger.sol) with `sources: './src'` in [hardhat.config.ts](../../contracts/hardhat.config.ts). Verified with `npm run contracts:compile` and `npm run test:contracts` (5/5 passing).
