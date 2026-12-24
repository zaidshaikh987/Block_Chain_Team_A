# System Architecture

**Project:** Blockchain-Based Supply Chain Tracking System (Team E, SRS v1.0 XMEGA)  
**Runtime:** NestJS 11 · TypeScript Strict · PostgreSQL 16 · Prisma · Solidity 0.8.24 (Polygon Amoy)

---

## 1. High-Level Architecture

```mermaid
flowchart LR
  Web["Frontend / Admin Dashboard (apps/web)"]
  Customer["Customer Scanner (Unauthenticated)"]
  API["NestJS 11 REST API (/api/v1)"]
  PG["PostgreSQL 16 (Availability + Append-Only Triggers)"]
  S3["MinIO / S3 Object Storage (Product Images)"]
  Mail["SMTP / Console Mailer"]
  Chain["SupplyChainLedger.sol (Polygon Amoy 80002 / Hardhat Local)"]

  Web -->|"Cookies (at, rt, csrf) + X-CSRF-Token"| API
  Customer -->|"GET /public/verify/:payload (no auth)"| API
  API --> PG
  API --> S3
  API --> Mail
  API -->|"AnchoringService (Merkle root bytes32)"| Chain
```

## 2. Backend Module Layout

All business logic lives in services; controllers only parse HTTP inputs (via `ZodValidationPipe`), delegate to services, and map outputs.

| Module | Responsibility |
| --- | --- |
| `config` | Zod-validated environment schema (`env.schema.ts`); fails fast on invalid boot config. |
| `prisma` | Shared Prisma client with lifecycle hooks; skipped offline during `OPENAPI_GEN=true`. |
| `common` | Global `JwtAuthGuard`, `RolesGuard`, `CsrfGuard`, `ThrottlerGuard`, `RequestIdInterceptor`, `IdempotencyInterceptor`, `GlobalExceptionFilter`, `JsonLoggerService`, crypto/pagination utilities. |
| `auth` | Registration (`PENDING` org), login, Argon2id (`m=19456, t=2, p=1`), rotating refresh families with reuse detection, logout/logout-all, password change/forgot/reset, common password filter. |
| `users` | Admin user role management and activation/deactivation (with token revocation). |
| `organizations` | Self profile (`PENDING` allowed), approved directory for transfer routing, admin oversight (list, status approval/suspension, audit logs, anchors). |
| `products` | Manufacturer product CRUD, server-generated `PRD-{8 alnum}` code, soft delete, S3 image upload with magic-byte validation. |
| `batches` | Batch issuance (atomic batch + genesis `BATCH_CREATED` event + initial active QR token), pre-transfer updates, history, QR PNG/SVG rendering, rotate/revoke, proofs. |
| `custody` | Declarative policy-table state machine (`linear` / `flexible`), `SELECT ... FOR UPDATE` row locking, live expiry enforcement, `SOLD` (`CUSTOMER` actor label), `RECALLED` cascade, milestone events, expiry cleanup cron. |
| `ledger` | Per-batch SHA-256 hash chaining over canonical JSON, chain recomputation verifier (`brokenAtSeq`), deterministic Merkle proof builder. |
| `anchoring` | Periodic Merkle aggregation, `AnchorTransport` abstraction (`AmoyTransport`, `LocalTransport`, `MockTransport`), 5-attempt exponential backoff, graceful shutdown queue drain. |
| `qr` | CSPRNG base32 tokens, HMAC-SHA256 payload signing, ECC level M PNG/SVG generation, strict ordered verification, async scan counter. |
| `public` | Unauthenticated whitelist-projected verification endpoint (`30/min/IP`) and public health probe. |
| `storage` | `@aws-sdk/client-s3` upload (PNG/JPEG/WebP magic bytes, ≤ 5 MB) and 15-minute presigned GET URLs; dev auto-bucket creation. |
| `mail` | `nodemailer` SMTP transport when `SMTP_HOST` is set, structured JSON console logger otherwise. |
| `audit` | Append-only security & administrative audit log (`AuditLog`). |
| `health` | Liveness (`/api/v1/health`) and PostgreSQL readiness (`/api/v1/health/ready`). |

## 3. Why Hybrid Blockchain?

- **Cost & Throughput:** Individual custody events stay in PostgreSQL for sub-10ms queries, rich filtering, and zero per-event gas fees.
- **Privacy & Compliance:** Business data (addresses, emails, quantities, internal notes, organization phone numbers) never lands permanently on a public ledger.
- **Tamper-Evidence:** Periodic Merkle roots anchored to `SupplyChainLedger.sol` bind every event hash (`0x00 || uint64_be(seq) || payloadHash`) into an immutable on-chain commitment. Rewriting or deleting any historical database row invalidates both the local hash chain and the on-chain Merkle inclusion proof.

## 4. Trust Boundaries

1. **Public Internet → Public Verification API:** Zero credentials, strict 30 req/min/IP rate limit, whitelist projection only (no UUIDs, emails, prices, user names, `isActive`, or org statuses).
2. **Browser → Authenticated API:** HTTP-only `SameSite=Lax` cookies (`at`, `rt`), double-submit `csrf` cookie + `X-CSRF-Token`, CORS origin allowlist with `credentials: true`, Helmet headers, 1 MB JSON body cap.
3. **API Runtime → PostgreSQL (`app` role):** Non-superuser runtime role with `UPDATE`/`DELETE` revoked on `custody_events` and `ledger_entries`, backed by `BEFORE UPDATE OR DELETE` PL/pgSQL triggers (blocking even superusers).
4. **API Anchoring Worker → Polygon Amoy:** Only the `anchor(bytes32 merkleRoot, uint256 eventCount)` signer wallet (registered in `anchorers` mapping) may publish roots; verification (`verifyProof`) is `pure` and open to anyone.

## 5. Threat Model Summary

| Threat | Mitigation |
| --- | --- |
| Double-spend custody via concurrent transfer accepts | `SELECT ... FOR UPDATE` locks both `transfers` and `batches` rows inside a single DB transaction. |
| Silent DB rewrite or row deletion | Revoked DB privileges + PL/pgSQL `BEFORE UPDATE OR DELETE` triggers + SHA-256 chain + on-chain Merkle root. |
| Stolen/replayed refresh cookie | Rotating opaque 32-byte refresh tokens stored as SHA-256 hashes; reuse revokes entire `familyId`. |
| Cross-site request forgery | `SameSite=Lax` cookies + double-submit `csrf` cookie matched against `X-CSRF-Token` via `timingSafeEqual`. |
| Counterfeit or replayed QR codes | Timing-safe HMAC-SHA256 verification + token status (`ACTIVE`/`ROTATED`/`REVOKED`) + expiry + batch recall status. |
| Cross-organization IDOR | Service-layer org scoping checks on every product, batch, transfer, custody event, and ledger query. |
| Malicious image uploads | Magic-byte inspection (PNG/JPEG/WebP), 5 MB cap, random UUID object keys, private bucket with 15 min presigned GETs. |
| Brute force & credential stuffing | Argon2id (`m=19456, t=2, p=1`), ≥12 char complexity + common-password denylist, login 5/min/IP, register 3/h/IP, forgot 3/h/email. |
| Pending or suspended org abuse | Fresh DB lookup on every request in `JwtAuthGuard`: `SUSPENDED` → `403 ORG_SUSPENDED` everywhere; `PENDING` → `403 ORG_PENDING` outside allowlist. |
