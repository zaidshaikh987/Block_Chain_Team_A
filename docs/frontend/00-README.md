# 00 — Frontend Handoff Package (Start Here)

**Project:** Blockchain-Based Supply Chain Tracking System (Team E, SRS v1.0 XMEGA)  
**Source of Truth:** [apps/api/openapi.json](../../apps/api/openapi.json) · [packages/contracts/client.ts](../../packages/contracts/client.ts) · [packages/contracts/src/index.ts](../../packages/contracts/src/index.ts)  
**Companion Doc:** [docs/frontend-integration.md](../frontend-integration.md)

Where the handoff brief and the actual backend code differ, **the code wins** and every difference is logged in [DIVERGENCES.md](./DIVERGENCES.md).

---

## 1. Base URLs

| Environment | API Base URL | Client `baseUrl` Option (no `/api/v1`!) |
| --- | --- | --- |
| Local dev API (`npm run dev`) | `http://localhost:4000/api/v1` | `http://localhost:4000` |
| Prism mock (`npm run api:mock`) | `http://localhost:4010/api/v1` *(script default — see [DIV-04](./DIVERGENCES.md#div-04))* | `http://localhost:4010` |
| Prism mock (if overriding to `4015`) | `http://localhost:4015/api/v1` | `http://localhost:4015` |
| Swagger UI (dev API running) | `http://localhost:4000/api/v1/docs` | — |

> **Important:** `packages/contracts/client.ts` prepends `/api/v1/...` to every path automatically. Always pass the **origin** (`http://localhost:4000`), never `http://localhost:4000/api/v1`.

---

## 2. Running the Mock Server

Default (port `4010`, defined in root [package.json](../../package.json)):
```bash
npm run api:mock
```

Or on port `4015` (if your `.env.local` points at `4015`):
```bash
npx prism mock apps/api/openapi.json -p 4015 -h 0.0.0.0
```

Both serve directly from `apps/api/openapi.json` (OpenAPI 3.1.0). All 51 endpoints carry realistic examples.

---

## 3. Importing the Typed Client & Regenerating Contracts

```ts
import { createSupplyChainClient, ApiClientError } from '@supply-chain/contracts/client';
import {
  ERROR_CODES,
  PUBLIC_VERIFY_REASONS,
  BATCH_STATUSES,
  CUSTODY_EVENT_TYPES,
  type PublicVerificationResponse,
} from '@supply-chain/contracts';

export const api = createSupplyChainClient({
  baseUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000',
});
```

Regenerate `openapi.json`, `openapi-types.ts`, and `client.ts` whenever the backend changes:
```bash
npm run openapi:gen && npm run contracts:gen
```

Note: `apps/api/openapi.json` is copied to `packages/contracts/openapi.json` automatically during `npm run contracts:gen`.

---

## 4. Non-Negotiable Browser Transport Rules

1. **`credentials: 'include'` is mandatory** on every authenticated call. Session tokens live exclusively in HTTP-only `SameSite=Lax` cookies (`at` and `rt`) — never in `localStorage`.
2. **Every non-public mutating request (`POST`, `PUT`, `PATCH`, `DELETE`) requires `X-CSRF-Token`** matching the readable `csrf` cookie (see [01-auth-and-session.md](./01-auth-and-session.md) for the exact exempt list and the `DIV-03` note on `/auth/refresh`).
3. **`client.ts` handles both automatically** (reads `document.cookie` for `csrf`, sets `credentials: 'include'`, attaches `Idempotency-Key` when passed, and performs single-flight refresh with retry-once on `401`).

---

## 5. Package Contents

| File | Purpose |
| --- | --- |
| [00-README.md](./00-README.md) | Base URLs, mock server, client import, regeneration, E2E verification |
| [01-auth-and-session.md](./01-auth-and-session.md) | Session state machine, exact cookies, CSRF, refresh, `ORG_PENDING`, `ORG_SUSPENDED`, `ADMIN` |
| [02-screen-to-endpoint-map.md](./02-screen-to-endpoint-map.md) | Screen × route × role × endpoints × states × fixture + explicit API gaps |
| [03-endpoint-reference.md](./03-endpoint-reference.md) | All 51 endpoints with params, errors, and live Prism mock request/response pairs |
| [04-error-and-empty-state-matrix.md](./04-error-and-empty-state-matrix.md) | All 19 error codes, `VALIDATION_FAILED` field mapping, all empty states |
| [05-role-navigation.md](./05-role-navigation.md) | Role × screen matrix across all 5 roles + anonymous |
| [06-batch-stage-timeline.md](./06-batch-stage-timeline.md) | `BatchStatus`, derived `stage`, all 12 `CustodyEventType` nodes, `RECALLED` takeover |
| [07-public-verification-ux.md](./07-public-verification-ux.md) | Public `/v/[payload]` contract, all 6 `reason` values, layout order, whitelist/denylist |
| [08-fixtures-and-demo-states.md](./08-fixtures-and-demo-states.md) | Complete deterministic seed matrix, demo accounts, transfer IDs, signed QR payloads |
| [09-integration-checklist.md](./09-integration-checklist.md) | Sign-off checklist before connecting `apps/web` |
| [DIVERGENCES.md](./DIVERGENCES.md) | Every confirmed mismatch or API gap between brief and code (code wins) |

---

## 6. Latest Real-PostgreSQL E2E Verification Result

Executed against a real PostgreSQL instance (non-superuser `app` runtime role, migrations applied, `prisma migrate diff` reporting zero drift, `npm run seed` run twice idempotently, and all 9 `REVOKE` + PL/pgSQL append-only trigger checks passing):

```text
>>> npm run test:e2e

> supply-chain-backend@1.0.0 test:e2e
> npm --workspace=apps/api run test:e2e


> @supply-chain/api@1.0.0 test:e2e
> vitest run --config vitest.e2e.config.ts


 RUN  v3.2.7 C:/Users/MD.ZAID SHAIKH/Documents/Team_A_Blockchain/apps/api

 ✓ test/app.e2e-spec.ts (3 tests) 27823ms
   ✓ Supply Chain API (E2E) > enforces auth rotation, reuse detection, CSRF, expired JWT, pending, and suspended org guards  799ms
   ✓ Supply Chain API (E2E) > executes full custody lifecycle, concurrency double-accept, live expiry, recall, ledger trigger immutability, anchoring, and public QR checks  2493ms

 Test Files  1 passed (1)
      Tests  3 passed (3)
   Start at  14:15:52
   Duration  42.11s (transform 5.95s, setup 0ms, collect 12.57s, tests 27.82s, environment 1ms, prepare 991ms)


ALL REAL POSTGRESQL VERIFICATIONS PASSED!
```
