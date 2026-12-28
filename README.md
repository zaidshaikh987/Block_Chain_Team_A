<div align="center">

<h1>🛡️ VeriChain</h1>

<p><strong>Blockchain-Based Supply Chain Tracking &amp; Public QR Verification System</strong></p>

<p>
  Track every batch from <strong>Manufacturer → Distributor → Warehouse → Retailer → Customer</strong> with
  append-only PostgreSQL hash chains, HMAC-signed QR labels, zero-login public verification, and
  <strong>SHA-256 Merkle-root anchoring on Polygon Amoy (<code>chainId 80002</code>)</strong>.
</p>

<p>
  <a href="https://blockchainteama.vercel.app"><img src="https://img.shields.io/badge/Live_Demo-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo on Vercel"/></a>
  <a href="https://verichain-api-96yg.onrender.com/api/v1/docs"><img src="https://img.shields.io/badge/Swagger_API-OpenAPI_3.1-85EA2D?style=for-the-badge&logo=swagger&logoColor=000000" alt="Swagger API"/></a>
  <a href="https://amoy.polygonscan.com/address/0x12994315D49b0eD495Ef8e661a94e220aD2A8A2B"><img src="https://img.shields.io/badge/Polygon_Amoy-0x1299...8A2B-8247E5?style=for-the-badge&logo=polygon&logoColor=white" alt="Polygon Amoy Contract"/></a>
  <a href="docs/srs-alignment.md"><img src="https://img.shields.io/badge/SRS-v1.0_XMEGA-0f766e?style=for-the-badge" alt="SRS v1.0"/></a>
</p>

<p>
  <img src="https://img.shields.io/badge/React_19-Vite_6-61DAFB?style=flat-square&logo=react&logoColor=000" alt="React 19"/>
  <img src="https://img.shields.io/badge/NestJS_11-TypeScript-E0234E?style=flat-square&logo=nestjs&logoColor=white" alt="NestJS 11"/>
  <img src="https://img.shields.io/badge/PostgreSQL_16-Prisma-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 16"/>
  <img src="https://img.shields.io/badge/Solidity-0.8.24-363636?style=flat-square&logo=solidity&logoColor=white" alt="Solidity"/>
  <img src="https://img.shields.io/badge/Tests-60%2B_Passing-16a34a?style=flat-square" alt="Tests Passing"/>
</p>

<p>
  <a href="#-live-deployments">Live App</a> ·
  <a href="#-product-showcase">Screenshots</a> ·
  <a href="#-architecture">Architecture</a> ·
  <a href="#-quick-start">Quick Start</a> ·
  <a href="#-demo-accounts">Demo Logins</a> ·
  <a href="#-documentation">Docs</a>
</p>

<br/>

<img src="docs/screenshots/01-landing.png" alt="VeriChain Public Landing Page" width="100%"/>

</div>

---

## ✨ Why VeriChain?

| Problem | How VeriChain Solves It |
| :--- | :--- |
| **Fake or tampered medicines & goods** | Every batch gets an **HMAC-SHA256 signed QR label** — changing 1 byte fails timing-safe signature verification immediately (`BAD_SIGNATURE`). |
| **Silent database edits / fraud** | Every custody handoff is appended to a **PostgreSQL append-only table** (role revokes + PL/pgSQL triggers) chained with **SHA-256** and anchored as a **Merkle root on Polygon Amoy**. |
| **High blockchain gas & privacy leaks** | **Hybrid architecture**: business data & PII stay private off-chain in PostgreSQL; **only a 32-byte Merkle root** goes on-chain at O(1) gas cost. |
| **Consumer login friction** | **Customers never create an account.** Scan via camera (`BarcodeDetector` + `jsQR` fallback) or paste any `/v/...` link for instant authenticity proof with zero PII exposed. |
| **Unsafe or recalled stock** | One-click **Admin Recall** cancels pending transfers, cascades QR revocation, and immediately displays a dominant red recall warning with the official reason on every scan. |

---

## 🌐 Live Deployments

| Service | Link | Status / Details |
| :--- | :--- | :--- |
| **Frontend Console** | **[blockchainteama.vercel.app](https://blockchainteama.vercel.app)** | React 19 + Vite SPA · Same-origin `/api/v1/*` proxy to Render |
| **Public QR Scanner** | **[blockchainteama.vercel.app/verify](https://blockchainteama.vercel.app/verify)** | Zero-login verification · Paste URL or Camera Scan (`jsQR`) |
| **Backend REST API** | **[verichain-api-96yg.onrender.com/api/v1](https://verichain-api-96yg.onrender.com/api/v1)** | NestJS 11 Docker service + PostgreSQL 16 |
| **Health & Readiness** | **[`/api/v1/health/ready`](https://verichain-api-96yg.onrender.com/api/v1/health/ready)** | Live DB status, `chainMode`, and `workflowMode` |
| **Interactive Swagger** | **[`/api/v1/docs`](https://verichain-api-96yg.onrender.com/api/v1/docs)** | OpenAPI 3.1 contract & try-it-out explorer |
| **Smart Contract** | **[`0x12994315D49b0eD495Ef8e661a94e220aD2A8A2B`](https://amoy.polygonscan.com/address/0x12994315D49b0eD495Ef8e661a94e220aD2A8A2B)** | `SupplyChainLedger.sol` on **Polygon Amoy (`80002`)** |
| **Contract Deploy Tx** | **[`0xca9c5700...d90e4`](https://amoy.polygonscan.com/tx/0xca9c57006a7cbdb4663cf6518730056bb72de15b2a8ccee860fde65f560d90e4)** | Confirmed deployment on Amoy PolygonScan |

> **Note:** On Render's free tier, the very first request after idle sleep can take ~25–30 seconds to wake up.

---

## 📸 Product Showcase

Browse all **14 live captures** in **[docs/screenshots/](docs/screenshots/README.md)**.

### Public Verification (Zero Login Required)

| Public Verify Hub (`/verify`) | Authentic Verified Passport |
| :---: | :---: |
| <img src="docs/screenshots/02-verify-hub.png" alt="Public Verify Hub"/> | <img src="docs/screenshots/03-verify-authentic.png" alt="Authentic Verified Passport"/> |
| <sub>Paste URL or cross-browser camera scan + live dynamic sample cards</sub> | <sub>Strict whitelist projection — origin, dates, journey &amp; Merkle proof (zero PII)</sub> |

| Safety Recall Warning (`RECALLED`) | Tampered Signature (`BAD_SIGNATURE`) |
| :---: | :---: |
| <img src="docs/screenshots/04-verify-recalled.png" alt="Recalled Batch Warning"/> | <img src="docs/screenshots/05-verify-tampered.png" alt="Tampered Signature"/> |
| <sub>Overrides revoked QR status &amp; surfaces official recall notice</sub> | <sub>1 modified character fails timing-safe HMAC-SHA256 verification</sub> |

### Role-Scoped Dashboards, QR Labels & On-Chain Proofs

| Partner Sign In (`/login`) | Manufacturer Dashboard |
| :---: | :---: |
| <img src="docs/screenshots/06-login.png" alt="Partner Sign In"/> | <img src="docs/screenshots/07-manufacturer-dashboard.png" alt="Manufacturer Dashboard"/> |
| <sub>HTTP-only <code>SameSite=Lax</code> cookies + double-submit CSRF</sub> | <sub>Live KPIs, status donut, stage funnel, scans &amp; expiry horizon</sub> |

| Product Registry | Signed Batch QR Label |
| :---: | :---: |
| <img src="docs/screenshots/08-products.png" alt="Product Registry"/> | <img src="docs/screenshots/09-batch-qr.png" alt="Signed Batch QR Label"/> |
| <sub>Human-readable <code>PRD-XXXXXXXX</code> codes &amp; studio previews</sub> | <sub>PNG/SVG export, Print Label &amp; Manufacturer/Admin-only Rotate/Revoke</sub> |

| Ledger Verify & Merkle Proof | Admin Oversight (Audits & Anchors) |
| :---: | :---: |
| <img src="docs/screenshots/10-batch-ledger-proof.png" alt="Ledger Verify and Merkle Proof"/> | <img src="docs/screenshots/12-admin-oversight.png" alt="Admin Oversight"/> |
| <sub>Leaf/root hashes, sibling path &amp; copyable Node.js verifier</sub> | <sub>Security audit trail &amp; blockchain anchor queue across all orgs</sub> |

<details>
<summary><b>📱 View Retailer Dashboard &amp; Mobile Responsive Screenshots (390×844)</b></summary>
<br/>

| Retailer Console | Mobile Verify Hub | Mobile Passport |
| :---: | :---: | :---: |
| <img src="docs/screenshots/11-retailer-dashboard.png" alt="Retailer Dashboard"/> | <img src="docs/screenshots/13-mobile-verify.png" alt="Mobile Verify Hub" width="240"/> | <img src="docs/screenshots/14-mobile-authentic.png" alt="Mobile Authentic Passport" width="240"/> |

</details>

---

## 🏗️ Architecture

### System Flow

```mermaid
flowchart LR
    U["Customer / Supply-Chain Partner"] --> V["Vercel SPA (apps/web · React 19)"]
    V -->|"Same-origin /api/v1/* rewrite"| R["Render API (apps/api · NestJS 11)"]
    R --> DB[("PostgreSQL 16 (Append-Only + SHA-256 Chain)")]
    R --> S3[("S3 / MinIO (Product Images · optional)")]
    R -->|"Every ANCHOR_INTERVAL_MS"| M["Merkle Tree Builder (0x00 / 0x01)"]
    M -->|"anchor(merkleRoot, eventCount)"| SC["Polygon Amoy: SupplyChainLedger.sol (80002)"]
    SC --> EX["amoy.polygonscan.com (Public Proof)"]
```

### Custody State Machine

```mermaid
stateDiagram-v2
    [*] --> ACTIVE: BATCH_CREATED (Manufacturer)
    ACTIVE --> IN_TRANSIT: TRANSFER_INITIATED
    IN_TRANSIT --> ACTIVE: ACCEPTED / REJECTED / CANCELLED / EXPIRED
    ACTIVE --> SOLD: SOLD (Retailer -> CUSTOMER)
    ACTIVE --> RECALLED: RECALLED (Admin · revokes QRs)
    IN_TRANSIT --> RECALLED: RECALLED (Admin · cancels transfer & revokes QRs)
    SOLD --> [*]
    RECALLED --> [*]
```

### Cryptographic Integrity Spec

```text
Hash Chain (per batch) : hash = sha256(prevHash || canonicalJSON(payload))      [genesis = 64 zeros]
Merkle Leaf            : sha256(0x00 || uint64_be(seq) || payloadHash_bytes)    [domain-separated]
Merkle Internal Node   : sha256(0x01 || min(a, b) || max(a, b))                 [odd node promoted]
Signed QR Payload      : base64url(JSON({v:1, t, b, e})) + "." + base64url(hmacSha256(secret, body))
On-Chain Verifier      : SupplyChainLedger.verifyProof() using Solidity sha256 precompile
```

---

## 🔑 Demo Accounts

> **Customer requires NO account** — visit **[`/verify`](https://blockchainteama.vercel.app/verify)** directly.  
> Default password for all seeded demo accounts: **`ChangeMe12345!`**

| Role | Email | Capabilities |
| :--- | :--- | :--- |
| **Admin** | `admin@supplychain.local` | Approve/suspend orgs, manage all users (`/admin/users`), recall batches, view audit logs & anchors |
| **Manufacturer** | `manufacturer@supplychain.local` | Register products, create/edit batches, rotate/revoke QRs, transfer to Distributor |
| **Distributor** | `distributor@supplychain.local` | Accept/reject transfers, log milestones (`SHIPPED`/`RECEIVED`), transfer to Warehouse |
| **Warehouse** | `warehouse@supplychain.local` | Accept/reject transfers, log storage milestones (`STORED`), transfer to Retailer |
| **Retailer** | `retailer@supplychain.local` | Accept/reject transfers, list for sale, mark batch `SOLD` (QR Rotate/Revoke blocked) |
| **Pending / Demo** | `pending@supplychain.local` | Demonstrates `ORG_PENDING` gate screen (until approved by Admin) |
| **Suspended** | `suspended@supplychain.local` | Demonstrates `ORG_SUSPENDED` lockout screen (when suspended by Admin) |

---

## 🚀 Quick Start (Local)

**Prerequisites:** Node.js `>= 22`, npm `>= 10`, Docker Desktop *(for local Postgres 16, MinIO, Hardhat node)*.

```bash
git clone https://github.com/zaidshaikh987/Block_Chain_Team_A.git
cd Block_Chain_Team_A
cp .env.example .env

# 1. Start PostgreSQL 16, MinIO (:9000/:9001), and local Hardhat node (:8545)
docker compose -f infra/docker-compose.yml up -d

# 2. Install workspaces, generate Prisma client, migrate, seed, compile contracts
npm run setup

# 3. Run API (port 4000) and Web Console (port 3000) in two terminals
npm run dev
npm run dev:web
```

| Endpoint | URL |
| :--- | :--- |
| Web App | `http://localhost:3000` |
| Public Verify Hub | `http://localhost:3000/verify` |
| REST API Base | `http://localhost:4000/api/v1` |
| Swagger UI | `http://localhost:4000/api/v1/docs` |
| Readiness Probe | `http://localhost:4000/api/v1/health/ready` |
| MinIO Console | `http://localhost:9001` (`minio` / `minio12345`) |

---

## 🧰 Tech Stack & Repository Layout

```text
apps/
├── api/          # NestJS 11 API · Prisma (13 tables + triggers) · Vitest + Supertest · Dockerfile
└── web/          # React 19 + Vite 6 + Tailwind v4 · Role consoles · jsQR scanner · vercel.json
packages/
└── contracts/    # Shared enums/types · openapi.json · Generated typed fetch client
contracts/
├── src/          # SupplyChainLedger.sol (Solidity 0.8.24 · Polygon Amoy 80002)
├── scripts/      # deploy.ts (local & Amoy)
└── test/         # Hardhat Mocha/Chai test suite
infra/            # docker-compose.yml & postgres-init.sql (restricted `app` DB role)
docs/             # Architecture, use-cases, security, SRS alignment, runbook, screenshots
```

---

## ⚙️ Environment Variables

All backend vars are **Zod-validated at startup** ([`env.schema.ts`](apps/api/src/config/env.schema.ts)) — invalid configs fail fast at boot.

<details>
<summary><b>Expand complete environment variable reference (<code>.env.example</code>)</b></summary>
<br/>

| Group | Variable | Required | Default / Notes |
| :--- | :--- | :---: | :--- |
| **Runtime** | `NODE_ENV` | Yes | `development` \| `test` \| `production` |
| | `PORT` | No | `4000` |
| **Database** | `DATABASE_URL` | **Yes** | PostgreSQL 16 URL (append `?schema=public`; use `app` role in multi-role setups) |
| | `DATABASE_MIGRATE_URL` | Ops | Owner URL for `prisma migrate deploy` |
| **Auth & Cookies** | `JWT_ACCESS_SECRET` | **Yes** | `>= 32` chars in prod; must differ from refresh secret |
| | `JWT_REFRESH_SECRET` | **Yes** | `>= 32` chars in prod |
| | `JWT_ACCESS_TTL` / `JWT_REFRESH_TTL` | No | `900` / `604800` (seconds) |
| | `COOKIE_DOMAIN` | No | Leave **blank** behind Vercel's `/api/v1` proxy (host-only cookies) |
| | `CORS_ORIGINS` | **Yes** | Comma-separated allowed origins (no trailing slash) |
| | `PUBLIC_BASE_URL` | **Yes** | Origin embedded inside QR labels |
| | `PUBLIC_DEMO_SAMPLES_ENABLED` | No | `true` (set `false` in strict prod to hide `/api/v1/public/samples`) |
| **QR & Workflow** | `QR_HMAC_SECRET` | **Yes** | `>= 32` chars in prod — **back up; changing invalidates printed QRs** |
| | `QR_TOKEN_BYTES` / `QR_DEFAULT_TTL_DAYS` | No | `12` / `365` |
| | `WORKFLOW_MODE` | No | `linear` (mandatory Warehouse) \| `flexible` |
| | `TRANSFER_TTL_HOURS` | No | `72` (checked live at accept time → `410`) |
| **Blockchain** | `CHAIN_MODE` | No | `mock` \| `local` \| `amoy` |
| | `AMOY_RPC_URL` | For `amoy` | Recommended: `https://polygon-amoy-bor-rpc.publicnode.com` (backup: `https://polygon-amoy.drpc.org`) |
| | `AMOY_CHAIN_ID` | For `amoy` | `80002` |
| | `DEPLOYER_PRIVATE_KEY` | For `amoy` | Funded testnet wallet private key (`0x...`) |
| | `LEDGER_CONTRACT_ADDRESS` | For `amoy`/`local` | Deployed `SupplyChainLedger.sol` address |
| | `ANCHOR_INTERVAL_MS` / `ANCHOR_MIN_EVENTS` / `ANCHOR_ENABLED` | No | `60000` / `1` / `true` |
| **Storage (S3)** | `S3_ENDPOINT` / `S3_BUCKET` / `S3_ACCESS_KEY` / `S3_SECRET_KEY` / `S3_REGION` | For uploads | MinIO, R2, Supabase Storage, or AWS S3 |
| | `S3_FORCE_PATH_STYLE` | No | `true` (MinIO/R2) \| `false` (AWS S3) |
| **Mail (SMTP)** | `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | No | Blank `SMTP_HOST` uses console log transport |
| **Frontend** | `VITE_API_URL` | No | Defaults to `http://localhost:4000` (dev) or `window.location.origin` (prod) |
| **Seed** | `SEED_DEFAULT_PASSWORD` | No | `ChangeMe12345!` |

Generate 3 fresh secrets locally (never commit them):

```bash
node -e "const c=require('crypto'); for(const k of ['JWT_ACCESS_SECRET','JWT_REFRESH_SECRET','QR_HMAC_SECRET']) console.log(k+'='+c.randomBytes(32).toString('base64url'))"
```

</details>

<details>
<summary><b>Expand Render + Vercel + Polygon Amoy deployment guide</b></summary>
<br/>

1. **Render PostgreSQL 16 + Backend Web Service:**
   - Runtime: `Docker` · Dockerfile: `apps/api/Dockerfile` · Context: `.` · Health Check: `/api/v1/health`.
   - Set env vars (`COOKIE_DOMAIN` blank, `NODE_ENV=production`).
   - Run migrations & optional seed once using the External Database URL:
     ```bash
     DATABASE_URL="<EXTERNAL_DB_URL>?sslmode=require&schema=public" npm run prisma:migrate:deploy
     DATABASE_URL="<EXTERNAL_DB_URL>?sslmode=require&schema=public" QR_HMAC_SECRET="<SAME_SECRET>" npm run seed
     ```
2. **Vercel Frontend:**
   - Import repo with **Root Directory** = `apps/web` (`Vite` preset). Leave env vars empty — [`apps/web/vercel.json`](apps/web/vercel.json) builds `@supply-chain/contracts` + `apps/web/dist` and proxies `/api/v1/*` same-origin to Render.
   - Update `CORS_ORIGINS` and `PUBLIC_BASE_URL` on Render to your `https://<app>.vercel.app` URL.
3. **Polygon Amoy (`chainId 80002`):**
   ```bash
   DEPLOYER_PRIVATE_KEY="0x<TESTNET_KEY>" AMOY_RPC_URL="https://polygon-amoy-bor-rpc.publicnode.com" AMOY_CHAIN_ID=80002 npm run contracts:deploy:amoy
   ```
   Set `CHAIN_MODE=amoy`, `AMOY_RPC_URL`, `DEPLOYER_PRIVATE_KEY`, and `LEDGER_CONTRACT_ADDRESS` on Render.  
   *(Note: each ongoing `anchor()` transaction costs ~`0.005 POL`; set `CHAIN_MODE=mock` for free unlimited testing without gas.)*

</details>

---

## ✅ Verification & Test Results

| Suite | Command | Result |
| :--- | :--- | :--- |
| **Lint & Strict Typecheck** | `npm run lint && npm run typecheck` | `0` errors (`api`, `contracts`, `packages/contracts`) |
| **Backend Unit Tests** | `npm run test:unit` | **10/10 files · 34/34 passed** |
| **Smart Contract Tests** | `npm run test:contracts` | **5/5 passed** (Hardhat + `sha256` precompile) |
| **Frontend Unit Tests** | `npm --workspace=apps/web run test` | **3/3 files · 18/18 passed** |
| **Real PostgreSQL E2E** | `npm run test:e2e` | **3/3 passed · 0 schema drift · 9/9 append-only trigger checks blocked** |
| **Production Builds** | `npm run build && npm run build:web` | Passed |

Useful generator commands: `npm run openapi:gen` · `npm run contracts:gen` · `npm run api:mock` · `npm run seed`

---

## 📚 Documentation

| Document | What's Inside |
| :--- | :--- |
| **[docs/use-cases.md](docs/use-cases.md)** | Actor diagram & full `UC-01`–`UC-12` specifications |
| **[docs/security-and-testing.md](docs/security-and-testing.md)** | STRIDE threat model, test matrix & production roadmap |
| **[docs/screenshots/](docs/screenshots/README.md)** | Complete gallery of 14 live screenshots |
| [docs/srs-alignment.md](docs/srs-alignment.md) | Documented deviations & additions vs. SRS v1.0 (viva defense) |
| [docs/architecture.md](docs/architecture.md) | Modules, trust boundaries & hybrid design rationale |
| [docs/api.md](docs/api.md) | REST endpoints, error codes, auth/CSRF/idempotency |
| [docs/state-machine.md](docs/state-machine.md) | Custody transition rules (`linear` & `flexible`) |
| [docs/ledger-and-anchoring.md](docs/ledger-and-anchoring.md) | SHA-256 chain, Merkle algorithm & DB triggers |
| [docs/runbook.md](docs/runbook.md) | Deployment, operations & troubleshooting |
| [docs/demo-script.md](docs/demo-script.md) | Curl walkthrough & independent proof verification |
| [docs/postman-collection.json](docs/postman-collection.json) | Ready-to-import Postman v2.1 collection |

---

<div align="center">

<sub>Built for <strong>XMEGA SRS v1.0</strong> — Blockchain-Based Supply Chain Tracking System</sub>

</div>
