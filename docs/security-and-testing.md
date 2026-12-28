# Security Threat Model & Verification Matrix

**Project:** VeriChain — Blockchain-Based Supply Chain Tracking System  
**Last Verified Commit Range:** `91798dd`–`7b4effe` (28 Dec 2026)

---

## 1. Threat Model & Mitigations

| Threat | Mitigation Implemented |
| :--- | :--- |
| **Database record tampering (SQL `UPDATE`/`DELETE`)** | Runtime `app` DB role has `UPDATE`/`DELETE` revoked on `custody_events` and `ledger_entries`; PL/pgSQL `BEFORE UPDATE OR DELETE` triggers block tampering even for superusers; only one-time `NULL → value` transitions permitted on `merkle_root` and `anchor_id`. |
| **Silent ledger history rewriting** | Per-batch SHA-256 hash chain (`prevHash || canonicalJSON`) + deterministic binary Merkle tree (`0x00` leaf / `0x01` node domain separation) anchored on Polygon Amoy (`SupplyChainLedger.sol`). Any rewrite fails chain verification and mismatches the on-chain root. |
| **Forged or modified QR labels** | Payloads signed with HMAC-SHA256 and verified using `crypto.timingSafeEqual`. Altering a single byte triggers `BAD_SIGNATURE`. |
| **Reused old / recalled QR labels** | Rotation marks old token `ROTATED` (`REVOKED` publicly); recall cascades all active tokens to `REVOKED` and returns `RECALLED` + official notice (checked before `REVOKED`). |
| **Unauthorized QR overwrite by retailer/distributor** | `assertCanManageQr` restricts rotate/revoke strictly to `ADMIN` and owning `MANUFACTURER` (both API `403` and UI). |
| **Double-spend / concurrent custody accept race** | `SELECT ... FOR UPDATE` row-level lock inside Prisma `$transaction`. Exactly one concurrent accept returns `200`, the other `409`. |
| **Stale pending transfer accepted after TTL** | Live check against `expiresAt` inside accept handler returns `410 TRANSFER_EXPIRED` even if the background cleanup cron has not run. |
| **Session theft / refresh token replay** | HTTP-only `SameSite=Lax` cookies (`at` 15m, `rt` 7d scoped to `/api/v1/auth`). Rotating refresh tokens share a `familyId`; reusing a rotated token revokes the entire family. |
| **CSRF on cookie-authenticated mutations** | Double-submit `csrf` cookie + `X-CSRF-Token` header enforced by global `CsrfGuard` on non-public writes, including `POST /api/v1/auth/refresh` (`@SkipJwt()`). |
| **Credential stuffing / brute force** | Argon2id (`memoryCost: 19456, timeCost: 2, parallelism: 1`), ≥12 char policy + top-1000 common password blacklist, throttling (login 5/min/IP, register 3/h/IP, public verify 30/min/IP). |
| **Cross-org data leakage** | Global `JwtAuthGuard` + `RolesGuard` + explicit org-ownership checks on products, batches, transfers, events, ledger proofs, and QR actions. |
| **PII leakage on public verification page** | Strict whitelist projection on `GET /api/v1/public/verify/:payload` — zero emails, UUIDs, prices, user names, `isActive`, or org statuses. |
| **Duplicate write requests (network retries)** | Optional `Idempotency-Key` header with 24h replay cache (`409 IDEMPOTENCY_CONFLICT` on mismatched body). |
| **Malicious image uploads** | Magic-byte MIME inspection (`png|jpeg|webp`), 5 MB size cap, UUID object keys, 15-min presigned GET URLs. |

---

## 2. Automated Test & Verification Matrix

| Suite | Command | Latest Recorded Result | Coverage Highlights |
| :--- | :--- | :--- | :--- |
| **Lint & Strict Typecheck** | `npm run lint && npm run typecheck` | **0 errors** across `apps/api`, `packages/contracts`, `contracts` | ESLint + strict `tsc --noEmit` |
| **Backend Unit Tests** | `npm run test:unit` | **10/10 files, 34/34 passed** | Env schema, Argon2 common passwords, custody policy (`linear`/`flexible`), custody service, hash chain, Merkle tree (`0x00`/`0x01`, odd node, single leaf), ledger verify, anchoring retries, QR sign/verify/samples, storage MIME checks |
| **Smart Contract Tests** | `npm run test:contracts` | **5/5 passed** (Hardhat) | Owner/anchorer auth, `setAnchorer`, anchor storage/indexing, `sha256` precompile `verifyProof`, domain separation |
| **Frontend Unit Tests** | `npm --workspace=apps/web run test` | **3/3 files, 18/18 passed** | Error mapping, formatters/URL extractor, analytics calculations |
| **Real PostgreSQL Verification & E2E** | `npm run test:e2e` *(against embedded PG)* | **3/3 passed**, schema drift **0**, double-seed idempotent, **9/9** append-only checks blocked | Auth rotation/reuse/CSRF (incl. `/auth/refresh`), `ORG_PENDING`/`ORG_SUSPENDED`, full custody lifecycle, concurrent double-accept, live `410` expiry, `DIV-01` QR 403, `DIV-08` `RECALLED` + reason, `DIV-10` org summaries + `excludeSelf`, privilege revokes & superuser triggers |
| **Production Builds** | `npm run build && npm run build:web` | **Passed** (`0` TS errors) | NestJS `dist/`, Hardhat artifacts, `@supply-chain/contracts`, Vite SPA bundle |

---

## 3. Production Hardening Roadmap (Beyond Capstone Scope)

1. **Key Management:** Replace raw `DEPLOYER_PRIVATE_KEY` env var with AWS KMS / HSM / Turnkey signer and transfer contract `owner` to a `Safe` multisig.
2. **QR Secret Versioning:** Add key ID (`kid`) to QR payloads so `QR_HMAC_SECRET` can rotate smoothly without invalidating previously printed labels.
3. **Managed Infra & Scaling:** Upgrade to always-on Postgres with daily backups/PITR, PgBouncer pooling, Redis-backed rate limiting/queues, S3/R2 bucket with CDN, and transactional SMTP with SPF/DKIM/DMARC.
4. **Observability & Compliance:** Add Sentry, OpenTelemetry/Grafana alerts on anchor lag/failures, `ADMIN` MFA/2FA, `apps/web` + Playwright E2E steps in GitHub Actions, and external smart-contract audit.
5. **Unit-Level Anti-Counterfeiting:** Extend batch-level QR to serialized per-unit QR tokens with geo-velocity clone detection where required.
