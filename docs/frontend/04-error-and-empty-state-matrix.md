# 04 — Error & Empty State Matrix

Source of truth:
- [packages/contracts/src/index.ts](../../packages/contracts/src/index.ts) (`ERROR_CODES`)
- [apps/api/src/common/errors/app-error.ts](../../apps/api/src/common/errors/app-error.ts)
- [apps/api/src/common/filters/http-exception.filter.ts](../../apps/api/src/common/filters/http-exception.filter.ts)
- [apps/api/src/common/pipes/zod-validation.pipe.ts](../../apps/api/src/common/pipes/zod-validation.pipe.ts)

Every error response uses this envelope + header `X-Request-Id`:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable detail from server",
    "details": null,
    "requestId": "7f3a2c10-9c41-4d8e-b8d1-5f20a4c11b02"
  }
}
```

---

## 1. Complete Error Code Matrix (All 19 Codes)

| Code | HTTP | User-Facing Copy | UI Component | Retryable? |
| --- | --- | --- | --- | --- |
| `VALIDATION_FAILED` | `422` | "Please fix the highlighted fields and try again." | Inline field errors mapped from `error.details[]` + form summary banner | Yes (after user edits input) |
| `AUTH_INVALID_CREDENTIALS` | `401` | On login: "Incorrect email or password." On password reset: "This reset link is invalid or expired." On protected route: "Please sign in to continue." | Form inline alert (`/login`, `/reset-password`) or redirect to `/login` | Yes (with corrected input) |
| `AUTH_TOKEN_EXPIRED` | `401` | "Your session expired. Refreshing…" (silent) → "Session expired. Please sign in again." | Handled silently by `client.ts` single-flight refresh; redirect to `/login` if refresh fails | Yes (once via `/auth/refresh`) |
| `AUTH_REFRESH_REUSED` | `401` | "For your security, all sessions on this device were signed out. Please log in again." | Full-width session-ended toast/banner on `/login` | No (must re-authenticate) |
| `FORBIDDEN_ROLE` | `403` | "You don't have permission to perform this action." | Toast (for blocked button/action) or 403 empty-state panel (for direct route visit) | No |
| `CSRF_INVALID` | `403` | "Security verification failed. Refresh the page and try again." | Error toast with "Reload page" CTA | Yes (after fetching fresh `csrf` via `GET /auth/me`) |
| `ORG_PENDING` | `403` | "Your organization is awaiting administrator approval. Business features unlock once approved." | Dedicated `/pending-approval` full-page waiting screen | Yes (re-check via `GET /auth/me`) |
| `ORG_SUSPENDED` | `403` | "Your organization has been suspended. Contact your system administrator for help." | Dedicated `/suspended` full-page lockout screen | No |
| `CUSTODY_NOT_HOLDER` | `403` | "Only the organization currently holding this batch can perform this action." | Action error banner inside Batch Detail / Transfer modal (also refetch batch) | No (refetch batch state) |
| `CUSTODY_NOT_TARGET` | `403` | "Only the destination organization can accept or reject this transfer." | Error toast/banner on Transfer row (also refetch queue) | No |
| `NOT_FOUND` | `404` | "We couldn't find that item. It may have been removed or you may have an outdated link." | Dedicated 404 state card with back link to list | No |
| `CONFLICT` | `409` | Context-specific: use `error.message` when clear (e.g., duplicate code/email, illegal transfer route under `WORKFLOW_MODE`, already-resolved transfer, post-transfer batch edit). | Inline error banner or toast + refetch affected resource | Conditional (refetch & inspect state) |
| `TRANSFER_ALREADY_PENDING` | `409` | "This batch already has a pending transfer. Cancel or resolve it before starting a new one." | Inline alert inside Transfer Initiate modal with link to pending transfer | No (resolve existing transfer first) |
| `TRANSFER_EXPIRED` | `410` | "This transfer expired before it could be accepted. The batch has returned to the sender." | Warning banner on transfer row + auto-refresh inbox/batch state | No (sender must re-initiate) |
| `QR_REVOKED` | `410` | "No active QR code exists for this batch. It has been revoked." | Warning card inside QR Panel (offer "Rotate QR" only if role permitted and batch not `RECALLED`) | No |
| `BATCH_RECALLED` | `409` | "This batch has been recalled and is locked from further custody changes or QR rotation." | Dominant red alert banner at top of Batch Detail (refetch batch immediately) | No |
| `IDEMPOTENCY_CONFLICT` | `409` | "A duplicate submission was detected with different details. Please refresh and submit again." | Form alert banner; regenerate a new `Idempotency-Key` before retrying | Yes (only with a new key after checking state) |
| `RATE_LIMITED` | `429` | "Too many requests right now. Please wait a moment and try again." | Toast / inline cooldown alert (disable submit briefly) | Yes (after backoff window) |
| `INTERNAL` | `500` | "Something went wrong on our side. Reference ID: `<requestId>`." | Toast or error boundary showing copyable `error.requestId` | Yes (with exponential backoff) |

> Note: `GET /api/v1/public/verify/:payload` returns HTTP `200` for **all** verification outcomes (`authentic: false` + `reason`) — it does **not** use the error codes above except for `429 RATE_LIMITED` and `500 INTERNAL`. See [07-public-verification-ux.md](./07-public-verification-ux.md).

---

## 2. Field-Level Mapping for `VALIDATION_FAILED` (`422`)

`ZodValidationPipe` emits `error.details` as an array of Zod issues:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Validation failed",
    "details": [
      {
        "path": "expiryDate",
        "message": "expiryDate must be later than manufacturingDate",
        "code": "custom"
      },
      {
        "path": "password",
        "message": "Password must be at least 12 characters",
        "code": "too_small"
      }
    ],
    "requestId": "7f3a2c10-9c41-4d8e-b8d1-5f20a4c11b02"
  }
}
```

Frontend mapping rule:
1. Loop over `error.details` (guard with `Array.isArray(error.details)`).
2. Map each `issue.path` to the matching form field (`setError(issue.path, { message: issue.message })`).
3. Note special `issue.path` values:
   - `"file"` — multipart image upload errors (empty, > 5 MB, or magic bytes not PNG/JPEG/WebP).
   - `"Idempotency-Key"` — header exceeded 128 characters.
   - `""` (empty string) — root object validation failure; render in top form banner.
4. For `Prisma P2002` (`409 CONFLICT`), `error.details` is `{ target: string[] | null }` (e.g., `["email"]` or `["manufacturer_id", "product_code"]`) — highlight those fields when present.

---

## 3. Empty State Matrix

| Screen / Widget | Empty Condition | Recommended Copy | Primary CTA |
| --- | --- | --- | --- |
| Products List (`/products`) | `data.length === 0` (no filters) | "No products registered yet." | `MANUFACTURER`: **Register product**. Others: none ("Products appear here once your organization handles a batch.") |
| Products List (filtered) | `data.length === 0` (search/category active) | "No products match your filters." | **Clear filters** |
| Batches List (`/batches`) | `data.length === 0` (no filters) | "No batches tracked yet." | `MANUFACTURER`: **Create batch**. Others: none ("Batches appear once transferred to your organization.") |
| Batches List (filtered) | `data.length === 0` (search/status/productId active) | "No batches match your selected filters." | **Clear filters** |
| Incoming Transfers (`/transfers/incoming`) | `data.length === 0` | "No incoming transfers right now. You're all caught up." | **View batches** |
| Outgoing / All Transfers (`/transfers`) | `data.length === 0` | "No custody transfers recorded yet." | Holder orgs: **Go to batches** |
| Batch History / Custody Timeline | `data.length === 0` (unexpected — created batches always have `seq: 1`) | "No custody events recorded for this batch." | **Refresh** (and offer **Verify ledger**) |
| QR Scan Count (`qrTokens[0].scanCount === 0` or `scans === 0`) | Zero scans yet | "Not scanned yet — 0 scans." | **Download QR PNG / SVG** |
| Batch Proof (`anchored === false`) | No anchored event yet | "Pending blockchain anchoring. Your events are hash-chained locally and queued for the next anchor cycle." | **Refresh proof** |
| Admin Pending Org Queue | `data.length === 0` with `status=PENDING` | "No organizations waiting for approval." | **View all organizations** |
| Admin Audit Logs | `data.length === 0` | "No audit events match this filter." | **Clear filters** |
| Admin Anchors | `data.length === 0` | "No Merkle roots have been anchored yet." | None (wait for `ANCHOR_INTERVAL_MS` cycle) |
| Ledger Events | `data.length === 0` | "No ledger entries recorded for this scope." | **Clear filters** |
