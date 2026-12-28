# Use Cases & Actor Workflows

**Project:** VeriChain — Blockchain-Based Supply Chain Tracking System  
**Reference:** XMEGA SRS v1.0 (§3, §4, §7)

This document details every actor, end-to-end use case, precondition, main flow, alternate/error path, and security guarantee implemented across the backend API and web console.

---

## 1. Actor Overview

```mermaid
flowchart LR
    M["Manufacturer"] --> UC1["Register Product & Create Batch"]
    M --> UC2["Generate / Rotate / Revoke QR"]
    M --> UC3["Initiate Transfer to Distributor"]
    D["Distributor"] --> UC4["Accept / Reject Transfer & Log Milestones"]
    W["Warehouse"] --> UC5["Accept / Reject Transfer & Store Batch"]
    R["Retailer"] --> UC6["Accept Transfer & Mark SOLD (CUSTOMER)"]
    A["Admin"] --> UC7["Approve / Suspend Orgs & Manage Users"]
    A --> UC8["Recall Batch (Cascade QR Revoke)"]
    A --> UC9["Inspect Audit Logs & On-Chain Anchors"]
    C["Customer (Unauthenticated)"] --> UC10["Scan QR / Paste URL & Verify Authenticity"]
    M & D & W & R & A --> UC11["Verify SHA-256 Chain & Merkle Proof"]
```

> **Note:** **Customer is NOT an account.** Customers hold no credentials, own no database rows, and access only `/`, `/verify`, `/v/:payload`, and `/api/v1/public/*`.

---

## 2. Detailed Use Case Catalog

### UC-01 — Register Organization & KYB Approval
- **Actors:** Prospective Supply-Chain Partner (`PENDING`), `ADMIN`
- **Preconditions:** Email is not already registered; password meets ≥12 char complexity + common-password check.
- **Main Flow:**
  1. Partner submits `POST /api/v1/auth/register` (`/register`) with org details (`MANUFACTURER`, `DISTRIBUTOR`, `WAREHOUSE`, or `RETAILER`).
  2. Account is created in `PENDING` state; user sees `/pending-approval` waiting screen.
  3. `ADMIN` reviews the queue at `/admin/organizations` and calls `PATCH /api/v1/organizations/:id/status` with `APPROVED`.
  4. Partner unlocks full role console immediately.
- **Alternate / Error Flows:**
  - Unapproved org hits any business route → `403 ORG_PENDING`.
  - Suspended org hits any route (refresh tokens revoked) → `403 ORG_SUSPENDED`.
- **Audit:** `REGISTER`, `ORG_APPROVE`, `SUSPEND`, `ORG_STATUS_CHANGE`.

### UC-02 — Register Product
- **Actor:** `MANUFACTURER` (`APPROVED`)
- **Main Flow:**
  1. Manufacturer submits `POST /api/v1/products` (`/products/new`) with optional `Idempotency-Key`.
  2. Server assigns unique human-readable `productCode` (`PRD-{8 upper alnum}`) alongside internal UUID PK.
  3. Optional image upload (`POST /api/v1/products/:id/image`) validates magic bytes (`png|jpeg|webp`, ≤5 MB) and stores under S3/MinIO.
- **Postcondition:** Product visible to owning manufacturer, `ADMIN`, and downstream partners holding/handling its batches.

### UC-03 — Create Batch & Issue Genesis Event + Signed QR
- **Actor:** `MANUFACTURER`
- **Main Flow:**
  1. Manufacturer submits `POST /api/v1/batches` (`/batches/new`) with `productId`, `batchNumber`, `quantity`, `manufacturingDate`, `expiryDate`, and origin location.
  2. Inside a single DB transaction: batch is created (`ACTIVE`), genesis `BATCH_CREATED` custody event (`seq = 1`, `prevHash = 64 zeros`) is appended, `LedgerEntry` is queued, and HMAC-SHA256 signed QR token (`ACTIVE`, ECC `M`) is issued.
- **Alternate Flow:** Pre-transfer edits (`PATCH /api/v1/batches/:id`) allowed only while `ACTIVE` with zero transfers; post-transfer returns `409 CONFLICT`.

### UC-04 — Custody Transfer Handoff (`linear` default / `flexible` optional)
- **Actors:** Current holder org (sender) and eligible target org (receiver)
- **Main Flow:**
  1. Sender clicks **Initiate Custody Transfer** (`POST /api/v1/custody/transfers`) targeting an `APPROVED` downstream org (in `linear` mode: `MANUFACTURER → DISTRIBUTOR → WAREHOUSE → RETAILER`).
  2. Batch transitions `ACTIVE → IN_TRANSIT`; `TRANSFER_INITIATED` event appended; 72-hour `expiresAt` TTL starts.
  3. Target sees live badge in **Incoming Transfers** (`/transfers?tab=incoming`) and clicks **Accept** (`POST /api/v1/custody/transfers/:id/accept`).
  4. Row-locked `$transaction` (`SELECT ... FOR UPDATE`) verifies live expiry, transfers `currentHolderId`, flips status `IN_TRANSIT → ACTIVE`, and appends `TRANSFER_ACCEPTED`.
- **Error / Guard Paths:**
  - Non-holder initiates → `403 CUSTODY_NOT_HOLDER`.
  - Non-target accepts/rejects → `403 CUSTODY_NOT_TARGET`.
  - Second pending transfer → `409 TRANSFER_ALREADY_PENDING`.
  - Accept past `expiresAt` (even before cleanup cron) → `410 TRANSFER_EXPIRED`.
  - Concurrent double-accept → exactly one `200`, the other `409`.
  - Sender may cancel (`TRANSFER_CANCELLED`); receiver may reject (`TRANSFER_REJECTED`).

### UC-05 — Record Handling Milestones
- **Actor:** Current holder org (`ACTIVE` or `IN_TRANSIT`, non-terminal)
- **Main Flow:** Holder records `SHIPPED`, `RECEIVED`, `STORED`, or `LISTED_FOR_SALE` via `POST /api/v1/custody/batches/:id/events`. Event appends to the SHA-256 hash chain without altering coarse batch status.

### UC-06 — Final Retail Sale (`SOLD`)
- **Actor:** Holding `RETAILER`
- **Main Flow:** Retailer clicks **Mark Sold to Customer** (`POST /api/v1/custody/batches/:id/sell`). Status becomes terminal `SOLD`; metadata records buyer label `CUSTOMER`. Subsequent transfers return `409 CONFLICT`.

### UC-07 — QR Label Rotation & Revocation
- **Actors:** `ADMIN` or owning `MANUFACTURER` only *(enforced server-side & in UI)*
- **Main Flow:**
  - **Rotate** (`POST /api/v1/batches/:id/qr/rotate`): marks old active token `ROTATED`, issues new signed `ACTIVE` token.
  - **Revoke** (`POST /api/v1/batches/:id/qr/revoke`): marks active token(s) `REVOKED`.
- **Guard:** `DISTRIBUTOR`, `WAREHOUSE`, and `RETAILER` receive `403`.

### UC-08 — Emergency Batch Recall
- **Actor:** `ADMIN`
- **Main Flow:**
  1. Admin triggers `POST /api/v1/custody/batches/:id/recall` with mandatory `reason`.
  2. Atomically: cancels any `PENDING` transfer, **cascades all `ACTIVE` QR tokens to `REVOKED`**, marks batch terminal `RECALLED`, stores `recallReason`, and appends `RECALLED` event.
  3. Any consumer scanning the QR immediately receives `HTTP 200` with `authentic: false, reason: 'RECALLED', recallReason`.

### UC-09 — Public Customer QR Verification (No Login)
- **Actor:** Unauthenticated `CUSTOMER`
- **Main Flow:**
  1. Customer opens `/verify`, scans via camera (`BarcodeDetector` or `jsQR` fallback) or pastes `/v/...` link / payload.
  2. `GET /api/v1/public/verify/:payload` checks in order: payload v1 format → timing-safe HMAC-SHA256 → token exists → **batch `RECALLED`** → token `ACTIVE` → unexpired.
  3. Returns **HTTP `200`** in *both* valid and invalid cases using a strict whitelist (product code/name/brand/category, batch number/dates/stage/status, manufacturer name/country, journey, anchor proof or pending banner, scan count). Zero emails, UUIDs, user names, prices, or org status.

### UC-10 — Hash Chain & Merkle Inclusion Proof Verification
- **Actors:** Authorized batch orgs & `ADMIN`
- **Main Flow:**
  1. `GET /api/v1/ledger/batches/:id/verify` recomputes every event's SHA-256 hash sequentially from genesis; reports `{ valid, checkedEvents, brokenAtSeq? }`.
  2. `GET /api/v1/ledger/batches/:id/proof` returns leaf hash, sibling proof nodes, anchored `merkleRoot`, `txHash`, `blockNumber`, `chainId`, `polygonScanUrl` (only when `anchor.chainId` matches active transport), and a copyable standalone Node.js verification one-liner.

### UC-11 — Periodic Blockchain Anchoring (`SupplyChainLedger.sol`)
- **Actor:** System (`AnchoringService`)
- **Main Flow:** Every `ANCHOR_INTERVAL_MS`, collects unanchored `LedgerEntry` rows, sorts deterministically by `(batchId, seq)`, builds binary SHA-256 Merkle tree (`0x00`/`0x01` prefixes, sorted pairs, odd-node promotion), calls `anchor(bytes32 merkleRoot, uint256 eventCount)` on **Polygon Amoy (`80002`)** (or `local`/`mock`), persists `txHash`/`blockNumber`/`anchoredAt`, and stamps write-once `merkle_root` and `anchor_id` columns.
- **Resilience:** Retries up to 5 attempts with exponential backoff; marks `FAILED` without dropping queued entries.

### UC-12 — Admin User & Oversight Management
- **Actor:** `ADMIN`
- **Main Flow:**
  - `/admin/users` (`GET /api/v1/organizations/users`): search/filter all users including org-less `ADMIN` accounts, update role (`PATCH /users/:id/role`), activate/deactivate (`PATCH /users/:id/active`).
  - `/admin/oversight`: inspect security `AuditLog` entries and `Anchor` records.
