# Custody State Machine

All custody transitions are defined declaratively in [custody-policy.ts](../apps/api/src/modules/custody/custody-policy.ts). Batch **status** is coarse; **stage** is always derived from `currentHolder.type` (never stored redundantly as a status column).

---

## 1. Batch Status Lifecycle

```mermaid
stateDiagram-v2
  [*] --> ACTIVE: BATCH_CREATED (Manufacturer)
  ACTIVE --> IN_TRANSIT: TRANSFER_INITIATED (current holder)
  IN_TRANSIT --> ACTIVE: TRANSFER_ACCEPTED (target becomes holder)
  IN_TRANSIT --> ACTIVE: TRANSFER_REJECTED (holder unchanged)
  IN_TRANSIT --> ACTIVE: TRANSFER_CANCELLED (holder unchanged)
  IN_TRANSIT --> ACTIVE: TRANSFER_EXPIRED (live check or cleanup job)
  ACTIVE --> SOLD: SOLD (Retailer -> CUSTOMER label)
  ACTIVE --> RECALLED: RECALLED (Admin, revokes all active QRs)
  IN_TRANSIT --> RECALLED: RECALLED (Admin, cancels pending transfer & revokes QRs)
  SOLD --> [*]
  RECALLED --> [*]
```

## 2. Role Routing Policy (`WORKFLOW_MODE`)

### `WORKFLOW_MODE=linear` (default)

```mermaid
flowchart LR
  M["MANUFACTURER"] --> D["DISTRIBUTOR"] --> W["WAREHOUSE"] --> R["RETAILER"] --> C["CUSTOMER (SOLD actor label)"]
```

Warehouse stage is mandatory. Only `APPROVED` organizations of exact type `next(from.type)` are legal targets.

### `WORKFLOW_MODE=flexible`

Any `APPROVED` organization whose tier is **equal to or later** in chain order (`MANUFACTURER ≤ DISTRIBUTOR ≤ WAREHOUSE ≤ RETAILER`) is a legal target, excluding self-transfers (`fromOrgId !== toOrgId`). Warehouse is skippable and the same role tier may handle a batch multiple times (e.g., Distributor A → Distributor B → Retailer).

| From Org Type | `linear` allowed targets | `flexible` allowed targets (different org) |
| --- | --- | --- |
| `MANUFACTURER` | `DISTRIBUTOR` | `MANUFACTURER`, `DISTRIBUTOR`, `WAREHOUSE`, `RETAILER` |
| `DISTRIBUTOR` | `WAREHOUSE` | `DISTRIBUTOR`, `WAREHOUSE`, `RETAILER` |
| `WAREHOUSE` | `RETAILER` | `WAREHOUSE`, `RETAILER` |
| `RETAILER` | *(none — sell to CUSTOMER)* | `RETAILER` |

## 3. Invariants & Concurrency Guarantees

1. **Row Locking:** Every transition executes inside `prisma.$transaction` with `SELECT ... FOR UPDATE` on `transfers` and `batches`, preventing concurrent double-accepts from double-spending custody.
2. **Holder/Target Authorization:** Only `currentHolderId` may initiate (`403 CUSTODY_NOT_HOLDER`) or cancel; only `toOrgId` may accept or reject (`403 CUSTODY_NOT_TARGET`).
3. **Single Pending Transfer:** At most one `PENDING` transfer per batch (`409 TRANSFER_ALREADY_PENDING`).
4. **Authoritative Live Expiry:** `acceptTransfer` compares `expires_at <= now()` directly inside the transaction. If expired, it commits `EXPIRED` + `TRANSFER_EXPIRED` + `ACTIVE` rollback and throws `410 TRANSFER_EXPIRED`. The 5-minute cron job is cleanup only.
5. **Terminal Immutability:** `SOLD` and `RECALLED` cannot transition further. `RECALLED` atomically cancels any pending transfer, revokes all `ACTIVE` QR tokens on the batch, and appends one `RECALLED` event.
6. **Atomic Ledger Append:** Every state transition writes exactly one `CustodyEvent` and one `LedgerEntry` in the same transaction.
7. **Derived Stage:** `stage` is computed at read time: `SOLD` if status is `SOLD`, `RECALLED` if `RECALLED`, else `AT_${currentHolder.type}`.
