# Supply Chain Tracking System — Backend (Team E)

Production-grade REST API, PostgreSQL 16 append-only ledger, QR integrity layer, and Solidity Merkle anchoring contract for the **Blockchain-Based Supply Chain Tracking System** (SRS v1.0, XMEGA).

## Quick Start

```bash
cp .env.example .env
docker compose -f infra/docker-compose.yml up -d
npm run setup
npm run dev
```

- API Base URL: `http://localhost:4000/api/v1`
- Frontend Console (`apps/web`): `npm run dev:web` (`http://localhost:3000`)
- Swagger UI: `http://localhost:4000/api/v1/docs`
- Mock Server (Prism): `npm run api:mock` (`http://localhost:4010`)
- Health Check: `http://localhost:4000/api/v1/health/ready`

## Workspace Structure

```
apps/api/           NestJS 11 REST API, Prisma schema/migrations/seed, Vitest + Supertest tests
apps/web/           React 19 + Vite + TypeScript + Tailwind CSS v4 frontend console & public QR verify page
packages/contracts/ Shared TypeScript types, OpenAPI spec copy, and generated typed fetch client
contracts/          SupplyChainLedger.sol (Solidity 0.8.24, Polygon Amoy chainId 80002) via Hardhat
infra/              Docker Compose (PostgreSQL 16, MinIO, Hardhat node) & DB role init SQL
docs/               Architecture, SRS alignment, API, frontend guide, state machine, runbook, demo
scripts/            OpenAPI typed client generator
```

## Key Commands

| Command | Description |
| --- | --- |
| `npm run dev:web` | Start React + Vite frontend dev server on port `3000` |
| `npm run build:web` | Typecheck and build `apps/web` production bundle |
| `npm run typecheck:web` | Typecheck `apps/web` with strict TypeScript |
| `npm run verify` | Lint + strict typecheck + unit/e2e/contract tests + full build |
| `npm run test:unit` | Run backend unit tests |
| `npm run test:cov` | Run backend unit tests with coverage thresholds (100% custody/ledger, 85% elsewhere) |
| `npm run test:e2e` | Run Supertest E2E suite (requires `DATABASE_URL`) |
| `npm run test:contracts` | Run Hardhat Solidity contract test suite |
| `npm run openapi:gen` | Export OpenAPI 3.1 spec to `apps/api/openapi.json` |
| `npm run contracts:gen` | Generate `packages/contracts/openapi-types.ts` and `client.ts` |
| `npm run api:mock` | Start Stoplight Prism mock server on port `4010` |
| `npm run seed` | Run idempotent database seed |
| `npm run contracts:deploy:amoy` | Deploy `SupplyChainLedger.sol` to Polygon Amoy (`chainId 80002`) |

## Documentation

- **[docs/frontend/](docs/frontend/00-README.md)** — Complete frontend handoff package (`00`–`09` + `DIVERGENCES.md`)
- [docs/srs-alignment.md](docs/srs-alignment.md) — Documented deviations from SRS v1.0
- [docs/architecture.md](docs/architecture.md) — Modules, trust boundaries, threat model
- [docs/api.md](docs/api.md) — Endpoint reference, error codes, auth/CSRF/idempotency
- [docs/frontend-integration.md](docs/frontend-integration.md) — Cookie auth, CSRF, refresh flow, typed client
- [docs/state-machine.md](docs/state-machine.md) — Custody transitions & workflow modes
- [docs/ledger-and-anchoring.md](docs/ledger-and-anchoring.md) — Hash chain, Merkle spec, triggers
- [docs/runbook.md](docs/runbook.md) — Setup, Amoy deployment, troubleshooting, Docker/Railway/Fly
- [docs/demo-script.md](docs/demo-script.md) — Curl walkthrough & independent Merkle proof verification
- [docs/postman-collection.json](docs/postman-collection.json) — Postman v2.1 collection
