# SRS Alignment & Documented Deviations

**Reference:** XMEGA Software Development Requirement Document, v1.0  
**Project:** Blockchain-Based Supply Chain Tracking System  
**Team:** Team E  

This document records deliberate architectural decisions that refine, tighten, or extend the baseline XMEGA SRS v1.0 (Sections 3–7). Each entry explains the rationale, trade-offs, and viva defense so reviewers can distinguish intentional engineering choices from omissions.

---

## 1. Documented Deviations from SRS v1.0

### 1.1 Hybrid Blockchain Model (Off-Chain Availability + On-Chain Tamper-Evidence)

- **SRS Baseline (§1, §4.3):** States that important supply chain transactions are recorded on the blockchain and cryptographically linked to detect unauthorized modifications.
- **Decision:** Individual transaction records and business data are **not** written directly to Polygon Amoy. Instead:
  1. Every custody event is appended to PostgreSQL with a SHA-256 hash chain: `hash = sha256(prevHash || canonicalJSON(payload))`.
  2. `LedgerEntry` rows are periodically aggregated into a deterministic binary Merkle tree (`0x00` leaf prefix, `0x01` internal node prefix, sorted pair hashing, odd-node promotion).
  3. Only the 32-byte `merkleRoot` and `eventCount` are anchored to `SupplyChainLedger.sol` on Polygon Amoy (`chainId 80002`).
  4. Verification checks the local hash chain and recomputes the Merkle inclusion proof against the anchored on-chain root via the `sha256` precompile.
- **Trust Boundary:** PostgreSQL is the *availability and query layer*. Polygon Amoy is the *tamper-evidence layer*. Neither secrets, PII, nor commercial records appear on-chain. Any retroactive edit or deletion in PostgreSQL breaks either the per-batch SHA-256 hash chain or the recomputed Merkle root against the immutable on-chain anchor.
- **Rationale:** Storing raw business payloads on a public chain incurs prohibitive gas costs, leaks commercial metadata permanently, prevents GDPR-compatible minimization, and breaks low-latency queries. A hybrid Merkle-anchoring architecture delivers equivalent cryptographic tamper-evidence at constant O(1) on-chain storage per anchoring window.

### 1.2 Batch-Level QR Codes (Not Per-Unit Serialization)

- **SRS Baseline (§4.4):** Mentions generating QR codes "for individual products or batches."
- **Decision:** Each QR token identifies a **Batch** and its parent **Product**. Manufacturing date, expiry date, quantity, custody history, and recall state belong to the batch.
- **Rationale:** In Team E's capstone scope, batch tracking avoids unbounded unit-level issuance while supporting complete origin verification, recall cascading across all active tokens of a compromised batch, and rotation/revocation per batch.

### 1.3 Customer as Unauthenticated Public Visitor

- **SRS Baseline (§3.5):** Lists Customer as a user role that scans QR codes, views product information, and checks origin and supply chain history.
- **Decision:** Customers are **not** represented as authenticated accounts. There is no `CUSTOMER` value in the `Role` enum, no `customers` table, and no customer session cookie. Unauthenticated visitors reach only the public verification endpoint (`GET /api/v1/public/verify/:payload`) and public health endpoint (`GET /api/v1/public/health`). The word `CUSTOMER` appears only as the terminal actor label recorded in metadata when a retailer executes the `SOLD` event.
- **Rationale:** Requiring end consumers to register an account solely to verify a product creates adoption friction and collects unnecessary PII. Public whitelist projection guarantees zero exposure of emails, UUIDs, prices, user names, `isActive`, or internal org statuses.

### 1.4 Defined Linear Workflow (Configurable via `WORKFLOW_MODE`)

- **SRS Baseline (§4.2, §7):** Describes movement through Manufacturer → Distributor → Warehouse → Retailer without specifying whether roles may be skipped or repeated.
- **Decision:** Default policy `WORKFLOW_MODE=linear` enforces strict sequential handoffs:
  `MANUFACTURER → DISTRIBUTOR → WAREHOUSE → RETAILER`, requiring an `APPROVED` organization at each stage (warehouse mandatory).
  Setting `WORKFLOW_MODE=flexible` allows transfers to any *approved* organization at the same or later tier in chain order (excluding self-transfers), permitting warehouse skipping and repeated roles (e.g., Distributor A → Distributor B).
- **Rationale:** Making the transition graph a declarative policy table gives strict compliance by default while keeping the architecture adaptable to real-world distribution topologies.

### 1.5 Internal UUID Primary Key + External `productCode`

- **SRS Baseline (§4.1):** Requires maintaining a human-readable Product ID.
- **Decision:** Internal primary key `Product.id` is a random UUIDv4 (`@db.Uuid`). External human-readable identifier is `Product.productCode` matching `^PRD-[A-Z0-9]{8}$` (server-generated when omitted), unique per manufacturer (`@@unique([manufacturerId, productCode])`).
- **Rationale:** UUID PKs prevent ID enumeration and simplify distributed/seeded references, while `productCode` satisfies human readability on labels, APIs, and public verification pages.

---

## 2. Narrow Append-Only Exceptions (PostgreSQL Integrity Layer)

Both `custody_events` and `ledger_entries` revoke `UPDATE` and `DELETE` from the runtime `app` role and install `BEFORE UPDATE OR DELETE` PL/pgSQL triggers as defense in depth (even against superusers). Two narrow, one-way write-once column exceptions support asynchronous anchoring:

1. `custody_events.merkle_root`: permitted to transition **once** from `NULL` to a non-null 64-char hex root, only when all other columns remain `IS NOT DISTINCT FROM OLD`.
2. `ledger_entries.anchor_id`: permitted to transition **once** from `NULL` to a non-null `anchors.id` UUID, only when all other columns remain `IS NOT DISTINCT FROM OLD`.

All `DELETE` operations and all subsequent updates to already-stamped rows are unconditionally rejected by the database engine.

---

## 3. Additional Operational Features (Beyond Minimum SRS Wording)

Logged explicitly per project governance:

| Addition | Purpose |
| --- | --- |
| `ADMIN` oversight role | Approves/suspends organizations, manages user roles/activation, recalls batches, views audit logs and anchors. Not tied to any organization (`organizationId = null`). |
| `Organization` status lifecycle (`PENDING` / `APPROVED` / `SUSPENDED`) | Prevents unverified self-registered organizations from issuing products or initiating transfers until admin approval. |
| Transfer TTL + expiry enforcement | Prevents stale pending custody handoffs (`410 TRANSFER_EXPIRED` checked live at accept time; background job handles cleanup). |
| QR rotation & revocation | Supports revoking compromised labels or cascading revocation when a batch is `RECALLED`. |
| `IdempotencyRecord` table | Backs `Idempotency-Key` 24-hour replay protection on mutating endpoints. |
| `PasswordResetToken` table | Stores hashed, single-use, expiring tokens for `POST /auth/password/forgot` and `POST /auth/password/reset`. |
| Double-submit CSRF + rotating refresh families | Mitigates browser session hijacking and CSRF on cookie-authenticated API calls. |
| Optional milestone event endpoint (`POST /custody/batches/:id/events`) | Exposes `SHIPPED`, `RECEIVED`, `STORED`, and `LISTED_FOR_SALE` custody event types defined in the schema while keeping status coarse. |
| `GET /organizations/directory` | Exposes minimal `{ id, name, type, country }` of `APPROVED` organizations so authenticated holders can select valid transfer targets without granting `ADMIN` list privileges. |
| `GET /products/:id` presigned `imageUrl` | Returns short-lived (15 min) presigned S3/MinIO GET URLs when a product has an uploaded image. |
| `CHAIN_MODE=mock` | Enables offline development, deterministic CI testing, and local verification of the entire Merkle + anchoring pipeline without testnet funds. |
| `GET /organizations/users` & `/admin/users` console | Lets `ADMIN` list, search, filter, and manage all platform accounts (including org-less `ADMIN` accounts) from a dedicated console. |
| `GET /organizations/directory?excludeSelf=true` & transfer org summaries | Prevents self-selection in transfer modals and embeds `{ fromOrg, toOrg }` summaries directly in `GET /custody/transfers`. |
| Role-tailored analytics charts & KPI strips | Client-side visual summaries on dashboards and list views derived strictly from existing scoped API responses (no extra business logic or ML). |
| Public landing carousel & studio product photos | Static editorial photography illustrating the 5-stage supply-chain journey and local demo product cards when S3/MinIO is offline. |
| Print Label / Print Certificate controls | Browser print stylesheets allowing organizations to print batch QR labels and consumers to print verification certificates. |
| Cross-browser `jsQR` camera fallback | Ensures live QR scanning works in Firefox and Safari where native `BarcodeDetector` is unavailable, processing frames purely client-side. |
