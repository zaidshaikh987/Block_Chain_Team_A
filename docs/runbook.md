# Operations Runbook

## 1. Local Bootstrap (Clean Clone)

```bash
cp .env.example .env
# Edit .env to set strong JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, QR_HMAC_SECRET

docker compose -f infra/docker-compose.yml up -d
npm run setup
npm run dev
```

Verify health:
```bash
curl http://localhost:4000/api/v1/health
curl http://localhost:4000/api/v1/health/ready
```

## 2. Database Role Separation & Migrations

Docker Compose initializes PostgreSQL with superuser `postgres` and non-superuser runtime role `app` via [infra/postgres-init.sql](../infra/postgres-init.sql).

- Run migrations using the privileged account:
  ```bash
  DATABASE_URL="$DATABASE_MIGRATE_URL" npm run prisma:migrate:deploy
  ```
- Run the API using the restricted `app` role (`DATABASE_URL=postgresql://app:app@...`) so both `REVOKE UPDATE, DELETE` and PL/pgSQL triggers actively protect `custody_events` and `ledger_entries`.
- Seed (safe to run multiple times):
  ```bash
  npm run seed
  npm run seed
  ```

### Proving Append-Only Trigger Enforcement

```sql
UPDATE custody_events SET location_text = 'TAMPERED' WHERE seq = 1;
-- ERROR: custody_events is append-only: only a one-time NULL to value update on merkle_root is allowed

DELETE FROM ledger_entries;
-- ERROR: ledger_entries is append-only: DELETE is prohibited
```

## 3. Deploying `SupplyChainLedger.sol`

### Local Hardhat Node
```bash
npm run contracts:compile
npm run contracts:deploy:local
# Copy printed LEDGER_CONTRACT_ADDRESS into .env and set CHAIN_MODE=local
```

### Polygon Amoy Testnet (`chainId 80002`)
1. Fund a dedicated testnet deployer wallet with Amoy POL from the Polygon faucet.
2. Set in `.env` (never commit private keys):
   ```env
   AMOY_RPC_URL=https://rpc-amoy.polygon.technology
   AMOY_CHAIN_ID=80002
   DEPLOYER_PRIVATE_KEY=0x<your-funded-testnet-private-key>
   ```
3. Compile, test, and deploy:
   ```bash
   npm run contracts:compile
   npm run test:contracts
   npm run contracts:deploy:amoy
   ```
4. Record the printed contract address in `LEDGER_CONTRACT_ADDRESS` and set `CHAIN_MODE=amoy`.

> Note: Keep `CHAIN_MODE=mock` for offline demos, local unit tests, and CI where no funded Amoy key is present.

## 4. Troubleshooting

| Symptom | Check / Resolution |
| --- | --- |
| API refuses to boot | Read Zod validation message in logs; ensure `JWT_ACCESS_SECRET !== JWT_REFRESH_SECRET` and ≥32 chars in production. |
| `403 ORG_PENDING` on business routes | Admin must `PATCH /api/v1/organizations/:id/status` with `{ "status": "APPROVED" }`. |
| `403 CSRF_INVALID` on write | Send `X-CSRF-Token` header matching the `csrf` cookie (refresh cookie jar after login/refresh). |
| Anchors stuck in `FAILED` | Check `GET /api/v1/organizations/anchors` for `lastError`, RPC availability, deployer gas balance, and `anchorers[deployer] == true`. Unanchored `ledger_entries` remain safely queued (`anchor_id IS NULL`) and are picked up automatically on the next cycle. |
| Image upload fails `422` | Ensure multipart field name is `file`, size ≤ 5 MB, and file magic bytes are valid PNG/JPEG/WebP. |

## 5. Production Container & Cloud Deployment

- **Docker:** Multi-stage build using `node:22-alpine`, non-root user `appuser`, and `tini` PID 1 (`apps/api/Dockerfile`).
  ```bash
  docker build -f apps/api/Dockerfile -t supply-chain-api:latest .
  ```
- **Railway:** Configuration committed in [railway.json](../railway.json) (`preDeployCommand` runs `prisma:migrate:deploy`, readiness check `/api/v1/health/ready`).
- **Fly.io:** Configuration committed in [fly.toml](../fly.toml) (`release_command` runs `prisma:migrate:deploy`, region `bom`).
- **Graceful Shutdown:** `app.enableShutdownHooks()` triggers `AnchoringService.onModuleDestroy()`, which awaits any in-flight anchor and drains pending entries before process exit.
