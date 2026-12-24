# 06 — Batch Stage & Custody Timeline

Source of truth:
- [apps/api/src/modules/custody/custody-policy.ts](../../apps/api/src/modules/custody/custody-policy.ts)
- [apps/api/prisma/schema.prisma](../../apps/api/prisma/schema.prisma)
- [apps/api/src/modules/batches/batches.service.ts](../../apps/api/src/modules/batches/batches.service.ts)

---

## 1. Coarse `BatchStatus` vs Derived `stage`

`Batch.status` only has **4** coarse values (`ACTIVE`, `IN_TRANSIT`, `SOLD`, `RECALLED`). The API computes a human-friendly **`stage`** string on read (`deriveBatchStage(currentHolder.type, status)`):
- `status === 'SOLD'` → `stage: 'SOLD'`
- `status === 'RECALLED'` → `stage: 'RECALLED'`
- otherwise → `stage: 'AT_MANUFACTURER' | 'AT_DISTRIBUTOR' | 'AT_WAREHOUSE' | 'AT_RETAILER'`

### `BatchStatus` Visual Mapping

| `BatchStatus` | Display Label | Derived `stage` Example(s) | Icon (Lucide suggestion) | Colour Token | Terminal? |
| --- | --- | --- | --- | --- | --- |
| `ACTIVE` | Active | `AT_MANUFACTURER`, `AT_DISTRIBUTOR`, `AT_WAREHOUSE`, `AT_RETAILER` | `CheckCircle2` | `--color-status-active` (`#15803d` / emerald-700, soft bg emerald-50) | No |
| `IN_TRANSIT` | In Transit | `AT_<sender>` *(holder stays sender until accepted)* | `Truck` | `--color-status-transit` (`#b45309` / amber-700, soft bg amber-50) | No |
| `SOLD` | Sold to Customer | `SOLD` | `ShoppingBag` | `--color-status-sold` (`#1d4ed8` / blue-700, soft bg blue-50) | **Yes** |
| `RECALLED` | Recalled | `RECALLED` | `AlertOctagon` | `--color-status-recalled` (`#b91c1c` / red-700, solid red-600 banner) | **Yes** |

### Derived `stage` Display Labels

| `stage` | Label | Icon |
| --- | --- | --- |
| `AT_MANUFACTURER` | At Manufacturer | `Factory` |
| `AT_DISTRIBUTOR` | At Distributor | `Truck` |
| `AT_WAREHOUSE` | At Warehouse | `Warehouse` |
| `AT_RETAILER` | At Retailer | `Store` |
| `SOLD` | Sold (Customer) | `ShoppingBag` |
| `RECALLED` | Recalled — Do Not Distribute | `AlertOctagon` |

---

## 2. Building the Timeline from `CustodyEvent`

Fetch `GET /api/v1/batches/:id/history`. The response returns `{ batchId, data: CustodyEvent[] }` sorted ascending by `seq` (`1, 2, 3, ...`).

Render one vertical timeline node per row with:
- **Order:** `seq` badge (`#1`, `#2`, …) — never re-sort only by `occurredAt` (use `seq` as the authoritative chain order).
- **Event label & icon:** mapped from `event.type` below.
- **Actor & location:** `event.actorOrg?.name` (`event.actorOrg?.type`), `event.actor?.fullName` (authenticated view only — never on public page!), `event.locationText`, and formatted `event.occurredAt`.
- **Verifiability chip (always visible or one-click expandable):**
  - `seq`: integer sequence number
  - `hash`: truncated SHA-256 hex (`a1b2c3d4…e8f90`) with **Copy full hash** button (64 hex chars)
  - `prevHash`: optional expandable link to previous event's hash (`64` zeros for genesis `seq === 1`)
  - Anchor state pill: if `event.ledgerEntry?.anchor?.status === 'ANCHORED'`, show **"Anchored"** pill (clicking links to proof tab); else **"Pending anchor"**.

### All 12 `CustodyEventType` Values

| `CustodyEventType` | Label | Icon | Colour Token | Status Transition |
| --- | --- | --- | --- | --- |
| `BATCH_CREATED` | Batch Created | `PackagePlus` | `--color-event-origin` (slate-700 / emerald) | `null → ACTIVE` |
| `TRANSFER_INITIATED` | Transfer Initiated | `Send` | `--color-event-transit` (amber-600) | `ACTIVE → IN_TRANSIT` |
| `TRANSFER_ACCEPTED` | Custody Accepted | `PackageCheck` | `--color-event-accepted` (emerald-600) | `IN_TRANSIT → ACTIVE` |
| `TRANSFER_REJECTED` | Transfer Rejected | `XCircle` | `--color-event-rejected` (rose-600) | `IN_TRANSIT → ACTIVE` |
| `TRANSFER_EXPIRED` | Transfer Expired | `ClockAlert` | `--color-event-expired` (orange-600) | `IN_TRANSIT → ACTIVE` |
| `TRANSFER_CANCELLED` | Transfer Cancelled | `Ban` | `--color-event-neutral` (slate-500) | `IN_TRANSIT → ACTIVE` |
| `SHIPPED` | Shipped | `Truck` | `--color-event-transit` (sky-600) | Unchanged |
| `RECEIVED` | Received | `Inbox` | `--color-event-accepted` (teal-600) | Unchanged |
| `STORED` | Stored | `Warehouse` | `--color-event-neutral` (indigo-600) | Unchanged |
| `LISTED_FOR_SALE` | Listed for Sale | `Tag` | `--color-event-listed` (violet-600) | Unchanged |
| `SOLD` | Sold to Customer | `ShoppingBag` | `--color-event-sold` (blue-700) | `ACTIVE → SOLD` (terminal) |
| `RECALLED` | Batch Recalled | `AlertOctagon` | `--color-event-recalled` (red-700) | `* → RECALLED` (terminal) |

> **Important quirk on `RECALLED` event actor:** Because `ADMIN` has `organizationId: null`, `CustodyService.recallBatch` writes `actorOrgId: batch.current_holder_id` and `actorUserId: admin.id`. On the authenticated timeline, render `event.actor.role === 'ADMIN'` ("Administrator Recall") instead of attributing the recall to `event.actorOrg.name`. See [DIVERGENCES.md](./DIVERGENCES.md#div-09).

---

## 3. Dominant `RECALLED` Rendering

When `batch.status === 'RECALLED'`, **the recall state must dominate the entire Batch Detail page**:

1. **Full-width sticky top alert bar** (high-contrast red `--color-status-recalled`, `AlertOctagon` icon):
   - Heading: **"BATCH RECALLED — DO NOT DISTRIBUTE OR SELL"**
   - Sub-text: render `batch.recallReason` verbatim.
   - Badge: **"All QR codes revoked"** (do not offer QR Download as if active; QR Rotate returns `409 BATCH_RECALLED`).
2. **Disable all mutating controls** (Edit, Transfer, Milestone, Sell, Recall, Rotate QR) with tooltip `"Locked: batch has been recalled."`
3. **Grey/desaturate non-recall status cards** while keeping the **custody timeline**, **hash chain verification**, and **Merkle proof** fully readable for investigation.
4. **Highlight the `RECALLED` timeline node** with a full red border and expanded `metadata.reason`.
