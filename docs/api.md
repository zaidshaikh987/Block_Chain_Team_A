# API Contract Reference (`/api/v1`)

Machine-readable OpenAPI 3.1 spec: [openapi.json](../apps/api/openapi.json) (and copied to [packages/contracts/openapi.json](../packages/contracts/openapi.json)).  
Interactive Swagger UI (when running): `http://localhost:4000/api/v1/docs`.

---

## 1. Conventions

- **Base URL:** `/api/v1`
- **Authentication:** HTTP-only `at` cookie (15 min JWT) and `rt` cookie (7 d rotating refresh, scoped to `/api/v1/auth`). Optional `Authorization: Bearer <token>` header fallback for CLI tooling.
- **CSRF:** All non-public mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) require header `X-CSRF-Token` matching cookie `csrf` (exempt: `/auth/login`, `/auth/register`, `/auth/password/forgot`, `/auth/password/reset`).
- **Idempotency:** All mutating endpoints accept `Idempotency-Key` (max 128 chars, 24 h replay window). Same key + different body/path returns `409 IDEMPOTENCY_CONFLICT`; replay returns header `X-Idempotent-Replay: true`.
- **Pagination:** List endpoints accept `?page=1&limit=20&sort=...` (`limit` ≤ 100) and return `{ data: [...], meta: { page, limit, total, totalPages } }`.
- **Correlation:** Every response includes `X-Request-Id`.

## 2. Error Envelope & Codes

```json
{
  "error": {
    "code": "CUSTODY_NOT_HOLDER",
    "message": "Only the current holding organization may perform this action",
    "details": null,
    "requestId": "c6f0d0f2-..."
  }
}
```

| Code | HTTP | Meaning |
| --- | --- | --- |
| `VALIDATION_FAILED` | 422 | Zod request/param/query validation failure |
| `AUTH_INVALID_CREDENTIALS` | 401 | Missing/invalid login, token, or inactive account |
| `AUTH_TOKEN_EXPIRED` | 401 | Access or refresh token expired |
| `AUTH_REFRESH_REUSED` | 401 | Rotated refresh token reused; token family revoked |
| `FORBIDDEN_ROLE` | 403 | Role or org ownership denies access |
| `CSRF_INVALID` | 403 | Missing or mismatched double-submit CSRF token |
| `ORG_PENDING` | 403 | Pending org blocked outside onboarding allowlist |
| `ORG_SUSPENDED` | 403 | Suspended org blocked on all authenticated routes and login |
| `CUSTODY_NOT_HOLDER` | 403 | Caller org is not the current holder / initiator |
| `CUSTODY_NOT_TARGET` | 403 | Caller org is not the transfer target |
| `NOT_FOUND` | 404 | Resource does not exist |
| `CONFLICT` | 409 | Unique constraint or invalid state transition |
| `TRANSFER_ALREADY_PENDING` | 409 | Batch already has an active pending transfer |
| `TRANSFER_EXPIRED` | 410 | Transfer TTL elapsed (checked live on accept) |
| `QR_REVOKED` | 410 | No active QR token available for batch |
| `BATCH_RECALLED` | 409 | Operation blocked because batch is recalled |
| `IDEMPOTENCY_CONFLICT` | 409 | Same `Idempotency-Key` reused with a different request |
| `RATE_LIMITED` | 429 | Request throttled |
| `INTERNAL` | 500 | Unhandled server error |

## 3. Endpoints Summary

### Auth (`/api/v1/auth`)
- `POST /register` (Public, 3/h/IP) — creates `PENDING` org + user, issues cookies.
- `POST /login` (Public, 5/min/IP) — authenticates via Argon2id, sets `at`, `rt`, `csrf` cookies.
- `POST /refresh` (Public + CSRF) — rotates `rt` in same `familyId`, detects reuse.
- `POST /logout` (`@AllowPending`) — revokes current refresh family, clears cookies.
- `POST /logout-all` (`@AllowPending`) — revokes all refresh families for current user.
- `GET /me` (`@AllowPending`) — returns user profile, org status, and `csrfToken`.
- `POST /password/change` (`@AllowPending`) — verifies current password, rotates session.
- `POST /password/forgot` (Public, 3/h/email) — sends reset email (non-enumerating).
- `POST /password/reset` (Public) — validates single-use hashed token, revokes sessions.

### Organizations & Admin (`/api/v1/organizations`)
- `GET /me` (`@AllowPending`) — caller organization profile.
- `PATCH /me` (`@AllowPending`) — update `name`, `phone`, `address`, `country`.
- `GET /directory` — approved organizations (`id`, `name`, `type`, `country`) for transfer targets.
- `GET /` (ADMIN) — paginated org list (`?type=&status=`).
- `GET /:id` (ADMIN) — org detail + member users.
- `PATCH /:id/status` (ADMIN) — approve, suspend, or transition org status.
- `PATCH /users/:id/role` (ADMIN) — change user role.
- `PATCH /users/:id/active` (ADMIN) — activate/deactivate user.
- `GET /audit-logs` (ADMIN) — paginated security/admin audit logs.
- `GET /anchors` (ADMIN) — paginated blockchain anchor records.

### Products (`/api/v1/products`)
- `POST /` (MANUFACTURER) — register product (`productCode` optional `^PRD-[A-Z0-9]{8}$`).
- `GET /` — scoped product list.
- `GET /:id` — scoped product detail with presigned `imageUrl`.
- `PATCH /:id` (owning MANUFACTURER or ADMIN) — update product fields.
- `DELETE /:id` (owning MANUFACTURER or ADMIN) — soft-delete product.
- `POST /:id/image` (owning MANUFACTURER or ADMIN) — multipart upload (`file`, PNG/JPEG/WebP, ≤ 5 MB).

### Batches (`/api/v1/batches`)
- `POST /` (MANUFACTURER) — creates batch + genesis `BATCH_CREATED` event + active QR token.
- `GET /` — scoped batch list.
- `GET /:id` — scoped batch detail including derived `stage`.
- `PATCH /:id` (owning MANUFACTURER) — edit dates/quantity prior to any transfer.
- `GET /:id/history` — ordered custody events (`seq ASC`) with anchor metadata.
- `GET /:id/qr.png` — PNG QR code (ECC M) + `X-QR-Payload` header.
- `GET /:id/qr.svg` — SVG QR code (ECC M) + `X-QR-Payload` header.
- `POST /:id/qr/rotate` — rotates active QR token to `ROTATED` and issues a new `ACTIVE` token.
- `POST /:id/qr/revoke` — revokes all `ACTIVE` QR tokens for the batch.
- `GET /:id/proof` — Merkle inclusion proof for the latest anchored event of the batch.

### Custody (`/api/v1/custody`)
- `POST /transfers` — initiate custody transfer (enforces policy table & holder check).
- `GET /transfers` — list transfers (`?incoming=true&status=&batchId=`).
- `POST /transfers/:id/accept` — accept pending transfer (live expiry check + `FOR UPDATE` lock).
- `POST /transfers/:id/reject` — reject pending transfer (target org only).
- `POST /transfers/:id/cancel` — cancel pending transfer (initiating org only).
- `POST /batches/:id/sell` — mark active retailer batch as `SOLD` (records `buyerActor: "CUSTOMER"`).
- `POST /batches/:id/recall` (ADMIN) — recall non-terminal batch, cancel pending transfers, revoke all active QRs.
- `POST /batches/:id/events` — record `SHIPPED`, `RECEIVED`, `STORED`, or `LISTED_FOR_SALE` milestone event.
- `GET /events` — paginated custody event feed.

### Ledger (`/api/v1/ledger`)
- `GET /events` — paginated immutable `LedgerEntry` feed (`?batchId=`).
- `GET /batches/:id/verify` — `{ valid, checkedEvents, brokenAtSeq?, reason? }`.
- `GET /batches/:id/proof` — Merkle inclusion proof against anchored root.

### Public Verification (`/api/v1/public`, no auth, 30/min/IP)
- `GET /verify/:payload` — always HTTP `200`; returns `{ authentic, reason, product, batch, manufacturer, journey, anchored, scans }`.
  `reason` ∈ `UNKNOWN_TOKEN | BAD_SIGNATURE | EXPIRED | REVOKED | RECALLED | BAD_VERSION`.
- `GET /health` — public health status.

### Operations
- `GET /api/v1/health` — liveness probe.
- `GET /api/v1/health/ready` — readiness probe (checks PostgreSQL connectivity).
