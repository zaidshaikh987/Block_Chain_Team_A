# 09 — Frontend Integration Checklist

Tick every box before connecting `apps/web` to staging/production.

### Client & Transport
- [ ] Imported `createSupplyChainClient` and `ApiClientError` from `@supply-chain/contracts/client` (and shared enums/types from `@supply-chain/contracts`).
- [ ] `baseUrl` set to origin **without** `/api/v1` suffix (`http://localhost:4000` dev, `http://localhost:4010` default Prism mock or `:4015` if overridden).
- [ ] Verified `credentials: 'include'` is sent on every authenticated request (never store `at`/`rt` in `localStorage`).
- [ ] Confirmed `X-CSRF-Token` header is automatically read from the `csrf` cookie and sent on every non-public mutation (`POST`, `PUT`, `PATCH`, `DELETE`), including `/auth/refresh`, `/auth/logout`, and `/auth/logout-all`.
- [ ] Verified `Idempotency-Key` header is attached on create/initiate buttons to prevent duplicate submissions on double-click/retry.
- [ ] Handled `limit <= 100` on all paginated list controls.

### Session & Error Handling
- [ ] Implemented single-flight refresh on `401` (already inside `client.ts`) and wired app-level **hard logout + redirect to `/login`** on second `401` or refresh failure (`AUTH_REFRESH_REUSED` / `AUTH_TOKEN_EXPIRED`).
- [ ] Handled `ORG_PENDING` by routing to `/pending-approval` with only the 6 `@AllowPending()` endpoints accessible.
- [ ] Handled `ORG_SUSPENDED` by routing to `/suspended` (local sign-out clearing client state without blocking on `/auth/logout`).
- [ ] Mapped all **19** error codes from [04-error-and-empty-state-matrix.md](./04-error-and-empty-state-matrix.md) including field-level `VALIDATION_FAILED` `details[]` mapping.
- [ ] Handled `410 TRANSFER_EXPIRED` live on Accept by updating UI state and refetching the transfer inbox.
- [ ] Displayed `error.requestId` on `500 INTERNAL` error boundaries/toasts.

### Empty States & Timelines
- [ ] Built every empty state from [04-error-and-empty-state-matrix.md](./04-error-and-empty-state-matrix.md) (no products, no batches, no incoming transfers, no history, no scans, pending anchor, empty admin queues).
- [ ] Batch timeline sorts by `seq ASC`, maps all 12 `CustodyEventType` values, and renders `seq` + copyable `hash`.
- [ ] `RECALLED` state dominates the entire Batch Detail page and disables mutating actions.
- [ ] Product images handle `imageUrl: null` gracefully and refresh presigned URLs on reload (15-min TTL).

### Public Verification Page (`/v/[payload]`)
- [ ] Branches **exclusively on `body.authentic` and `body.reason`** — never on HTTP status code (`200` is returned on failures too).
- [ ] Handles all 6 `reason` values (`UNKNOWN_TOKEN`, `BAD_SIGNATURE`, `EXPIRED`, `REVOKED`, `RECALLED`, `BAD_VERSION`).
- [ ] Renders explicit **"Blockchain anchor pending"** copy when `anchored === null` (does not hide section).
- [ ] Renders client-side expiry warning when `batch.expiryDate` is past or expiring soon, even when `authentic: true`.
- [ ] Verified **zero UUIDs, emails, phone numbers, addresses, user names, prices, quantities, `isActive`, or org statuses** appear anywhere on `/v/[payload]`.
- [ ] Handles `429 RATE_LIMITED` (30 req/min/IP) gracefully.

### Roles & Fixtures
- [ ] Verified all 5 role navs + anonymous nav match [05-role-navigation.md](./05-role-navigation.md).
- [ ] Confirmed `ADMIN` sees zero org-scoped nav items and never calls `/organizations/me`.
- [ ] Confirmed `MANUFACTURER` never sees transfer-accept, `RETAILER` never sees QR rotation, and no non-admin sees recall.
- [ ] Tested every seeded fixture from [08-fixtures-and-demo-states.md](./08-fixtures-and-demo-states.md) green against live API (`npm run seed`).
