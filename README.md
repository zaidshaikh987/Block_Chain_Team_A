# VeriChain — Blockchain-Based Supply Chain Tracking System

[![Frontend](https://img.shields.io/badge/Frontend-Vercel-000000?logo=vercel)](https://blockchainteama.vercel.app)
[![Backend API](https://img.shields.io/badge/Backend-Render-46E3B7?logo=render&logoColor=000000)](https://verichain-api-96yg.onrender.com/api/v1/health/ready)
[![Smart Contract](https://img.shields.io/badge/Polygon_Amoy-chainId_80002-8247E5?logo=polygon)](https://amoy.polygonscan.com/address/0x12994315D49b0eD495Ef8e661a94e220aD2A8A2B)
[![License](https://img.shields.io/badge/SRS-v1.0_XMEGA-0f766e)](docs/srs-alignment.md)

**VeriChain** is an end-to-end web platform for tracking product batches from **Manufacturer → Distributor → Warehouse → Retailer → Customer** with cryptographically tamper-evident custody logs, HMAC-signed QR labels, zero-login public verification, and **Merkle-root anchoring on Polygon Amoy (`chainId 80002`)**.

Business data stays fast and private in **PostgreSQL 16** (append-only tables protected by role revokes + PL/pgSQL triggers). Only 32-byte **SHA-256 Merkle roots** go on-chain — giving verifiable tamper-evidence at O(1) gas cost per anchoring window.

---

## Live Deployments

| Component | URL / Address | Notes |
| --- | --- | --- |
| **Web App (Vercel)** | https://blockchainteama.vercel.app | React 19 + Vite SPA; proxies `/api/v1/*` same-origin to Render |
| **Public QR Scanner** | https://blockchainteama.vercel.app/verify | No account required; native `BarcodeDetector` + `jsQR` fallback |
| **Backend API (Render)** | https://verichain-api-96yg.onrender.com/api/v1 | NestJS 11 REST API + PostgreSQL 16 |
| **Readiness Health** | https://verichain-api-96yg.onrender.com/api/v1/health/ready | Returns DB status, `chainMode`, and `workflowMode` |
| **Swagger / OpenAPI 3.1** | https://verichain-api-96yg.onrender.com/api/v1/docs | Interactive API documentation |
| **Smart Contract (`SupplyChainLedger`)** | [`0x12994315D49b0eD495Ef8e661a94e220aD2A8A2B`](https://amoy.polygonscan.com/address/0x12994315D49b0eD495Ef8e661a94e220aD2A8A2B) | Deployed on Polygon Amoy (`chainId 80002`) |
| **Contract Deploy Tx** | [`0xca9c5700...d90e4`](https://amoy.polygonscan.com/tx/0xca9c57006a7cbdb4663cf6518730056bb72de15b2a8ccee860fde65f560d90e4) | Immutable deployment transaction on Amoy PolygonScan |

---

## Application Screenshots

Live captures from [https://blockchainteama.vercel.app](https://blockchainteama.vercel.app) — see all 14 screens in [docs/screenshots/](docs/screenshots/README.md).

### Public Landing & Customer Verification (No Login Required)

| Landing Page | Public Verify Hub (`/verify`) |
| :---: | :---: |
| ![Landing Page](docs/screenshots/01-landing.png) | ![Verify Hub](docs/screenshots/02-verify-hub.png) |

| Authentic Verified Passport | Safety Recall Warning (`RECALLED`) | Tampered Signature (`BAD_SIGNATURE`) |
| :---: | :---: | :---: |
| ![Authentic Passport](docs/screenshots/03-verify-authentic.png) | ![Recalled Batch](docs/screenshots/04-verify-recalled.png) | ![Tampered Signature](docs/screenshots/05-verify-tampered.png) |

### Role-Scoped Consoles, QR Labels & Cryptographic Proofs

| Partner Sign In | Manufacturer Dashboard |
| :---: | :---: |
| ![Partner Sign In](docs/screenshots/06-login.png) | ![Manufacturer Dashboard](docs/screenshots/07-manufacturer-dashboard.png) |

| Product Registry | Signed Batch QR Label |
| :---: | :---: |
| ![Product Registry](docs/screenshots/08-products.png) | ![Batch QR Label](docs/screenshots/09-batch-qr.png) |

| Ledger Verify & Merkle Proof | Retailer Dashboard |
| :---: | :---: |
| ![Ledger Proof](docs/screenshots/10-batch-ledger-proof.png) | ![Retailer Dashboard](docs/screenshots/11-retailer-dashboard.png) |

| Admin Oversight (Audits & Anchors) | Mobile Public Verify (`390×844`) | Mobile Passport (`390×844`) |
| :---: | :---: | :---: |
| ![Admin Oversight](docs/screenshots/12-admin-oversight.png) | ![Mobile Verify](docs/screenshots/13-mobile-verify.png) | ![Mobile Passport](docs/screenshots/14-mobile-authentic.png) |

---

## Key Features

- **Product & Batch Registry (`MANUFACTURER`):** Register products with human-readable `productCode` (`PRD-{8 alnum}`), create batches with manufacturing/expiry dates and quantities, edit batches pre-transfer, and upload product photos (S3 / MinIO with magic-byte MIME validation).
- **Custody State Machine & Transfers:** Enforces `linear` workflow (`MANUFACTURER → DISTRIBUTOR → WAREHOUSE → RETAILER`) by default, configurable to `flexible`. Atomic `$transaction` with `SELECT ... FOR UPDATE` prevents double-accept races; live expiry check returns `410 TRANSFER_EXPIRED` even before cleanup cron runs.
- **Handling Milestones:** Current holder can record `SHIPPED`, `RECEIVED`, `STORED`, and `LISTED_FOR_SALE` events without altering coarse custody status.
- **Append-Only Ledger & Hash Chaining:** Every custody event appends a sequential SHA-256 hash chain (`hash = sha256(prevHash || canonicalJSON(payload))`). `UPDATE`/`DELETE` are revoked from the runtime `app` DB role and blocked by PL/pgSQL triggers even for superusers.
- **Merkle Tree & Polygon Amoy Anchoring:** Background scheduler folds unanchored events into a deterministic binary Merkle tree (`0x00` leaf prefix, `0x01` internal node prefix, sorted pairs, odd-node promotion) and submits `anchor(bytes32 merkleRoot, uint256 eventCount)` to `SupplyChainLedger.sol` using Solidity's `sha256` precompile.
- **Signed Batch QR Codes:** `qrcode` PNG/SVG generation at ECC level `M` with HMAC-SHA256 signed payloads (`base64url(JSON({v:1,t,b,e})).base64url(hmac)`). Rotation/revocation strictly restricted to `ADMIN` and owning `MANUFACTURER`; batch recall cascades QR revocation immediately.
- **Public Customer Verification (No Account Required):** Customers scan via camera (`BarcodeDetector` + cross-browser `jsQR` fallback) or paste a URL/payload at `/verify`. API always returns `200` with strict whitelist projection (zero emails, UUIDs, prices, user names, or org status) and branches cleanly on `authentic` and `reason` (`RECALLED`, `REVOKED`, `EXPIRED`, `BAD_SIGNATURE`, `UNKNOWN_TOKEN`, `BAD_VERSION`).
- **Admin Governance & Oversight (`ADMIN`):** Organization approval/suspension queue (`PENDING → APPROVED / SUSPENDED`), global user directory & role/active controls (`/admin/users`), batch recalls with live recall reason, security audit logs, and anchor history with clickable PolygonScan links.
- **Role-Tailored Analytics Dashboards:** Every role gets live KPI cards and visual charts computed strictly from its scoped API responses.

---

## Architecture

### System Overview

```mermaid
flowchart LR
    U["Customer / Supply-Chain Partner"] --> V["Vercel Frontend (apps/web, React 19 + Vite)"]
    V -->|"Same-origin /api/v1/* rewrite"| R["Render Backend (apps/api, NestJS 11)"]
    R --> DB[("PostgreSQL 16 (Append-Only + SHA-256 Chain)")]
    R --> S3[("S3 / MinIO (Product Images, optional)")]
    R -->|"Every ANCHOR_INTERVAL_MS"| M["Merkle Tree Builder (0x00 / 0x01)"]
    M -->|"anchor(merkleRoot, eventCount)"| SC["Polygon Amoy: SupplyChainLedger.sol (80002)"]
    SC --> EX["amoy.polygonscan.com (Public Proof)"]
```

### Trust Boundaries (Hybrid Blockchain Model)

| Layer | Component | Responsibility |
| --- | --- | --- |
| **Availability Layer** (off-chain) | PostgreSQL 16 + Prisma | Fast relational queries, pagination, RBAC scoping, privacy, append-only history |
| **Tamper-Evidence Layer** (on-chain) | Polygon Amoy (`SupplyChainLedger.sol`) | Immutable 32-byte `merkleRoot`, `eventCount`, `timestamp`, `submitter` — zero PII or business data |
| **Edge / Auth Proxy** | Vercel `rewrites` | Serves SPA and proxies `/api/v1/*` same-origin so `SameSite=Lax` cookies (`at`, `rt`, `csrf`) work in all browsers without third-party cookie issues |

If anyone alters a past row in PostgreSQL, recomputing the per-batch SHA-256 chain fails **and** the recomputed Merkle root no longer matches the immutable root anchored on Polygon Amoy.

### Custody State Machine

```mermaid
stateDiagram-v2
    [*] --> ACTIVE: BATCH_CREATED (Manufacturer)
    ACTIVE --> IN_TRANSIT: TRANSFER_INITIATED
    IN_TRANSIT --> ACTIVE: TRANSFER_ACCEPTED / REJECTED / CANCELLED / EXPIRED
    ACTIVE --> SOLD: SOLD (Retailer -> CUSTOMER label)
    ACTIVE --> RECALLED: RECALLED (Admin, revokes active QRs)
    IN_TRANSIT --> RECALLED: RECALLED (Admin, cancels pending transfer & revokes QRs)
    SOLD --> [*]
    RECALLED --> [*]
```

*Note: Stage (`AT_MANUFACTURER`, `AT_DISTRIBUTOR`, `AT_WAREHOUSE`, `AT_RETAILER`, `SOLD`, `RECALLED`) is derived dynamically from `currentHolder.type` and `status`.*

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend (`apps/web`)** | React 19, TypeScript (strict), Vite 6, Tailwind CSS v4, React Router 7, Lucide Icons, `jsQR` + `BarcodeDetector`, Vitest |
| **Backend (`apps/api`)** | NestJS 11, TypeScript (strict), Prisma ORM, Zod validation, Argon2id, JWT HTTP-only cookies + rotating refresh families, Double-submit CSRF, Helmet, `@nestjs/throttler`, `qrcode`, `@aws-sdk/client-s3`, Nodemailer, Swagger/OpenAPI 3.1, Vitest + Supertest |
| **Database** | PostgreSQL 16 (two-role separation: owner for migrations + restricted `app` role + PL/pgSQL immutability triggers) |
| **Smart Contracts (`contracts`)** | Solidity `0.8.24`, Hardhat, ethers v6, `sha256` precompile, Polygon Amoy (`chainId 80002`) |
| **Shared Contracts (`packages/contracts`)** | Shared enums/types, exported OpenAPI 3.1 spec, generated typed fetch client |
| **Infra & Hosting** | Docker Compose (local Postgres, MinIO, Hardhat), multi-stage non-root `tini` Dockerfile, Render (API + Postgres), Vercel (SPA + API proxy), GitHub Actions CI |

---

## Roles & Demo Accounts

**Customer is intentionally NOT an account.** Customers never register or log in — they only access `/`, `/verify`, `/v/:payload`, and `/api/v1/public/*`.

After running `npm run seed` (default password: `ChangeMe12345!`):

| Role | Email | Org Status | Access Summary |
| --- | --- | --- | --- |
| `ADMIN` | `admin@supplychain.local` | *(no org)* | Org approval/suspension, `/admin/users`, batch recalls, audit logs, anchors |
| `MANUFACTURER` | `manufacturer@supplychain.local` | `APPROVED` | Products, batch create/edit, QR rotate/revoke, initiate transfer to Distributor |
| `DISTRIBUTOR` | `distributor@supplychain.local` | `APPROVED` | Accept/reject incoming, milestones, forward transfer to Warehouse |
| `WAREHOUSE` | `warehouse@supplychain.local` | `APPROVED` | Accept/reject incoming, milestones, forward transfer to Retailer |
| `RETAILER` | `retailer@supplychain.local` | `APPROVED` | Accept/reject incoming, milestones, mark batch `SOLD` (to `CUSTOMER`) |
| `DISTRIBUTOR` | `pending@supplychain.local` | `PENDING` | Blocked from business routes (`403 ORG_PENDING`); sees waiting screen |
| `WAREHOUSE` | `suspended@supplychain.local` | `SUSPENDED` | Blocked everywhere (`403 ORG_SUSPENDED`); sees contact-admin screen |

---

## Repository Structure

```text
apps/
├── api/                  # NestJS 11 REST API, Prisma schema/migrations/seed, unit & E2E tests, Dockerfile
└── web/                  # React 19 + Vite frontend, role dashboards, /verify scanner, Vercel config
packages/
└── contracts/            # Shared enums/types, openapi.json, generated typed fetch client
contracts/
├── src/                  # SupplyChainLedger.sol (Solidity 0.8.24)
├── scripts/deploy.ts     # Hardhat deployment script (local & Polygon Amoy)
└── test/                 # Hardhat unit tests (auth, indexing, Merkle proofs, domain separation)
infra/
├── docker-compose.yml    # Local PostgreSQL 16, MinIO (:9000/:9001), Hardhat node (:8545)
└── postgres-init.sql     # Creates restricted non-superuser `app` database role
scripts/
└── generate-client.mjs   # Generates packages/contracts/openapi-types.ts and client.ts
docs/                     # Architecture, SRS alignment, API, state machine, ledger, runbook, demo script
.github/workflows/ci.yml  # CI pipeline (migrate, lint, typecheck, unit, e2e, build, spec)
vercel.json               # Root Vercel rewrite config (same-origin /api/v1 proxy to Render)
```

---

## Local Setup & Quick Start

### Prerequisites
- **Node.js** `>= 22.0.0` and **npm** `>= 10.0.0`
- **Docker Desktop** *(for local PostgreSQL 16, MinIO S3, and Hardhat node)*

### 1. Clone, Configure & Start Infra

```bash
git clone https://github.com/zaidshaikh987/Block_Chain_Team_A.git
cd Block_Chain_Team_A
cp .env.example .env
docker compose -f infra/docker-compose.yml up -d
```

### 2. Install, Migrate, Seed & Compile

```bash
npm run setup
```

*(Runs `npm install`, `prisma generate`, `prisma migrate dev`, `seed`, and `hardhat compile`.)*

### 3. Run Backend & Frontend

In two terminals:

```bash
# Terminal 1 — Backend API (http://localhost:4000)
npm run dev

# Terminal 2 — Frontend Console (http://localhost:3000)
npm run dev:web
```

- Web App: `http://localhost:3000`
- Public QR Verify: `http://localhost:3000/verify`
- API Base URL: `http://localhost:4000/api/v1`
- Swagger UI: `http://localhost:4000/api/v1/docs`
- Readiness Probe: `http://localhost:4000/api/v1/health/ready`
- MinIO Console: `http://localhost:9001` (`minio` / `minio12345`)

---

## How to Use (End-to-End Flow)

1. **Manufacturer** logs in → registers a **Product** (`PRD-XXXXXXXX`) → creates a **Batch** (auto-generates genesis hash-chained event + signed QR token).
2. **Manufacturer** opens the **QR** tab to download PNG/SVG or print the label, then clicks **Initiate Transfer** to an approved **Distributor**.
3. **Distributor** opens **Incoming Transfers** → **Accept** (live expiry checked against `expiresAt`) → records milestones (`SHIPPED`, `RECEIVED`, etc.) → transfers to **Warehouse**.
4. **Warehouse** accepts → stores batch (`STORED`) → transfers to **Retailer**.
5. **Retailer** accepts → lists for sale (`LISTED_FOR_SALE`) → clicks **Mark as Sold** (`SOLD`, terminal actor `CUSTOMER`).
6. **Blockchain Anchoring** runs automatically every `ANCHOR_INTERVAL_MS` (60 s default) and anchors the Merkle root to Polygon Amoy (or mock/local depending on `CHAIN_MODE`).
7. **Customer** scans the QR code (or pastes its `/v/...` link) at `/verify` — no login needed — to inspect authenticity, origin, manufacturing/expiry dates, full journey, and the on-chain Merkle root / PolygonScan link.
8. **Auditor / Partner** opens a batch's **Ledger** tab to run chain recomputation (`GET /ledger/batches/:id/verify`), view the Merkle proof, and copy the standalone Node.js verification one-liner.
9. **Admin** approves/suspends organizations (`/admin/organizations`), manages users (`/admin/users`), reviews audit logs & anchors (`/admin/oversight`), and recalls compromised batches (cascading QR revocation).

---

## Environment Variables Reference

All backend variables are **Zod-validated at startup** ([env.schema.ts](apps/api/src/config/env.schema.ts)) — the API refuses to boot on invalid config. Copy from [.env.example](.env.example).

### Runtime & Database

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | Yes | `development` | `development` \| `test` \| `production` (`production` enforces 32+ char secrets & `Secure` cookies) |
| `PORT` | No | `4000` | HTTP port bound by NestJS |
| `DATABASE_URL` | **Yes** | — | PostgreSQL connection URL (use non-superuser `app` role in multi-role setups; add `?schema=public`) |
| `DATABASE_MIGRATE_URL` | Local/Ops | — | Privileged owner URL used only by `prisma migrate deploy` |

### Auth, Cookies & CORS

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `JWT_ACCESS_SECRET` | **Yes** | — | Signing secret for 15 min access token (`>=32` chars in prod, must differ from refresh secret) |
| `JWT_REFRESH_SECRET` | **Yes** | — | Secret for 7 day rotating refresh token (`>=32` chars in prod) |
| `JWT_ACCESS_TTL` | No | `900` | Access token TTL in seconds |
| `JWT_REFRESH_TTL` | No | `604800` | Refresh token TTL in seconds |
| `COOKIE_DOMAIN` | No | `""` | Leave **blank** behind Vercel's `/api/v1` proxy (host-only cookies); set `.yourdomain.com` only for shared custom-domain subdomains |
| `CORS_ORIGINS` | **Yes** | `http://localhost:3000` | Comma-separated allowed origins (no trailing slash) |
| `PUBLIC_BASE_URL` | **Yes** | `http://localhost:3000` | Base URL embedded inside QR codes (`${PUBLIC_BASE_URL}/v/{payload}`) |

### QR Codes & Custody Workflow

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `QR_HMAC_SECRET` | **Yes** | — | HMAC-SHA256 signing key for QR payloads (`>=32` chars in prod — **back up; changing it invalidates printed QRs**) |
| `QR_TOKEN_BYTES` | No | `12` | CSPRNG entropy bytes per QR token (min `12`, max `32`) |
| `QR_DEFAULT_TTL_DAYS` | No | `365` | Default QR validity window in days |
| `WORKFLOW_MODE` | No | `linear` | `linear` (mandatory Warehouse) \| `flexible` (skip stages, repeat tiers) |
| `TRANSFER_TTL_HOURS` | No | `72` | Pending transfer expiry window enforced live at accept time |

### Blockchain Anchoring

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `CHAIN_MODE` | No | `mock` | `amoy` (real Polygon Amoy) \| `local` (Hardhat node) \| `mock` (offline deterministic pipeline) |
| `AMOY_RPC_URL` | For `amoy` | `https://rpc-amoy.polygon.technology` | Recommended working public RPC: `https://polygon-amoy-bor-rpc.publicnode.com` (backup: `https://polygon-amoy.drpc.org`) |
| `AMOY_CHAIN_ID` | For `amoy` | `80002` | Polygon Amoy chain ID |
| `LOCAL_RPC_URL` | For `local` | `http://127.0.0.1:8545` | Local Hardhat RPC URL |
| `LOCAL_CHAIN_ID` | For `local` | `31337` | Local Hardhat chain ID |
| `DEPLOYER_PRIVATE_KEY` | For `amoy` | `""` | Testnet-only wallet private key (`0x...`) authorized to call `anchor()` |
| `LEDGER_CONTRACT_ADDRESS` | For `amoy`/`local` | `""` | Deployed `SupplyChainLedger.sol` address (`0x` + 40 hex chars) |
| `ANCHOR_INTERVAL_MS` | No | `60000` | Scheduler polling interval in milliseconds |
| `ANCHOR_MIN_EVENTS` | No | `1` | Minimum unanchored events required to build a tree |
| `ANCHOR_ENABLED` | No | `true` | Toggle background anchoring scheduler |

### Object Storage (Product Image Uploads — Optional)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `S3_ENDPOINT` | For uploads | `http://localhost:9000` | MinIO / Cloudflare R2 / AWS S3 / Supabase S3 endpoint |
| `S3_BUCKET` | For uploads | `supplychain` | Bucket name |
| `S3_ACCESS_KEY` | For uploads | `minio` | Access key |
| `S3_SECRET_KEY` | For uploads | `minio12345` | Secret key |
| `S3_REGION` | For uploads | `us-east-1` | Bucket region |
| `S3_FORCE_PATH_STYLE` | No | `true` | `true` for MinIO / R2 path-style; `false` for AWS S3 |

### Email (SMTP — Optional) & Seed

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `SMTP_HOST` | No | `""` | Leave blank to use console log transport |
| `SMTP_PORT` | No | `587` | SMTP server port |
| `SMTP_USER` / `SMTP_PASS` | No | `""` | SMTP credentials |
| `SMTP_FROM` | No | `no-reply@supplychain.local` | Sender address |
| `SEED_DEFAULT_PASSWORD` | No | `ChangeMe12345!` | Password used by `apps/api/prisma/seed.ts` |

### Frontend (`apps/web/.env`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_URL` | No | `http://localhost:4000` (dev) / `window.location.origin` (prod) | Leave unset on Vercel so requests go same-origin through `apps/web/vercel.json` proxy |

Generate strong secrets locally (never commit them):

```bash
node -e "const c=require('crypto'); for(const k of ['JWT_ACCESS_SECRET','JWT_REFRESH_SECRET','QR_HMAC_SECRET']) console.log(k+'='+c.randomBytes(32).toString('base64url'))"
```

---

## Deploying to Render + Vercel + Polygon Amoy

1. **PostgreSQL & Backend on Render:**
   - Create a **PostgreSQL 16** database (`supplychain`) in Singapore/your nearest region.
   - Create a **Web Service** from this repo: **Runtime** `Docker`, **Dockerfile Path** `apps/api/Dockerfile`, **Docker Context** `.`, **Health Check Path** `/api/v1/health`.
   - Add the environment variables above (`COOKIE_DOMAIN` blank, `NODE_ENV=production`, `CHAIN_MODE=mock` initially).
   - Run migrations & optional seed once from your terminal using the External Database URL:
     ```powershell
     $env:DATABASE_URL="<EXTERNAL_DB_URL>?sslmode=require&schema=public"
     $env:QR_HMAC_SECRET="<SAME_QR_HMAC_SECRET_AS_RENDER>"
     npm run prisma:migrate:deploy
     npm run seed
     ```
2. **Frontend on Vercel:**
   - Import the repo in Vercel and set **Root Directory** to `apps/web` (preset `Vite`).
   - Leave Environment Variables empty — [apps/web/vercel.json](apps/web/vercel.json) builds `@supply-chain/contracts` + `apps/web/dist`, serves SPA routes, and proxies `/api/v1/*` to Render.
   - Update `CORS_ORIGINS` and `PUBLIC_BASE_URL` on Render to your exact `https://<app>.vercel.app` URL (no trailing slash).
3. **Smart Contract on Polygon Amoy (`chainId 80002`):**
   - Generate a **testnet-only** wallet and fund it with free Amoy **POL**.
   - Deploy:
     ```powershell
     $env:DEPLOYER_PRIVATE_KEY="0x<TESTNET_PRIVATE_KEY>"
     $env:AMOY_RPC_URL="https://polygon-amoy-bor-rpc.publicnode.com"
     $env:AMOY_CHAIN_ID="80002"
     npm run contracts:deploy:amoy
     ```
   - Set `CHAIN_MODE=amoy`, `AMOY_RPC_URL`, `DEPLOYER_PRIVATE_KEY`, and `LEDGER_CONTRACT_ADDRESS` on Render and redeploy.

---

## Testing & Verification Commands

| Command | Description |
| --- | --- |
| `npm run verify` | Runs ESLint + strict `tsc` + backend unit/e2e + Hardhat tests + full build |
| `npm run test:unit` | Backend unit tests (`apps/api`, Vitest) |
| `npm run test:e2e` | Supertest E2E suite against PostgreSQL (requires `DATABASE_URL`) |
| `npm run test:contracts` | Hardhat Solidity test suite (`SupplyChainLedger.sol`) |
| `npm --workspace=apps/web run test` | Frontend unit tests (`errors`, `format`, `analytics`) |
| `npm run build:web` | Typecheck + Vite production build for `apps/web` |
| `npm run openapi:gen` | Exports OpenAPI 3.1 spec to `apps/api/openapi.json` |
| `npm run contracts:gen` | Regenerates `packages/contracts/openapi-types.ts` and `client.ts` |
| `npm run seed` | Runs idempotent database seed |
| `npm run contracts:deploy:amoy` | Deploys `SupplyChainLedger.sol` to Polygon Amoy (`80002`) |

---

## Security Controls

- **Passwords:** Argon2id (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`), `>=12` chars with upper/lower/digit and common-password blacklist.
- **Sessions:** HTTP-only `SameSite=Lax` cookies (`at` 15m, `rt` 7d scoped to `/api/v1/auth`). Refresh token reuse revokes the entire token family.
- **CSRF & Replay:** Double-submit CSRF (`csrf` cookie + `X-CSRF-Token`) enforced on non-public writes including `/auth/refresh`; optional `Idempotency-Key` 24-hour replay protection.
- **Hardening:** Global `JwtAuthGuard` + `RolesGuard`, Zod validation, Helmet, CORS allowlist, 1 MB JSON body cap, rate limiting (login 5/min/IP, register 3/h/IP, public verify 30/min/IP).
- **Public Data Protection:** `/api/v1/public/verify/:payload` uses a strict response whitelist — never exposes emails, internal UUIDs, user names, prices, `isActive`, or org statuses.
- **Immutable Ledger:** `UPDATE` and `DELETE` revoked from `app` DB role plus PL/pgSQL triggers on `custody_events` and `ledger_entries` (allowing only one-time `NULL -> value` writes on anchoring columns).

---

## Documentation

- **[docs/use-cases.md](docs/use-cases.md)** — Actor diagram & detailed use-case catalog (`UC-01`–`UC-12`)
- **[docs/security-and-testing.md](docs/security-and-testing.md)** — STRIDE threat model, verified test matrix & production roadmap
- **[docs/screenshots/](docs/screenshots/README.md)** — Full gallery of 14 live application screenshots
- [docs/srs-alignment.md](docs/srs-alignment.md) — Documented deviations & additions vs. SRS v1.0 (viva defense)
- [docs/architecture.md](docs/architecture.md) — Module architecture, trust boundaries, and threat model
- [docs/api.md](docs/api.md) — REST API endpoint reference, error codes, auth/CSRF/idempotency
- [docs/state-machine.md](docs/state-machine.md) — Custody transitions & `linear` / `flexible` workflow modes
- [docs/ledger-and-anchoring.md](docs/ledger-and-anchoring.md) — SHA-256 hash chain, Merkle tree spec, triggers
- [docs/runbook.md](docs/runbook.md) — Operations, deployment, troubleshooting, recovery
- [docs/demo-script.md](docs/demo-script.md) — Curl walkthrough & independent Merkle proof verification
- [docs/postman-collection.json](docs/postman-collection.json) — Postman v2.1 API collection
