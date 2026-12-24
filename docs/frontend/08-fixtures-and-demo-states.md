# 08 — Fixtures & Demo States (`npm run seed`)

Running `npm run seed` (idempotent — safe to run repeatedly even with append-only DB triggers active) populates all demo accounts, org states, products, batches, transfer queues, anchor proof, and QR token states deterministically.

> **QR Secret Note:** The signed payloads below were computed with the default `.env.example` secret (`replace-with-at-least-32-char-random-qr-hmac-secret`). If you set a custom `QR_HMAC_SECRET`, copy the freshly printed payloads from `npm run seed` stdout.

---

## 1. Demo Accounts (Password: `ChangeMe12345!` unless `SEED_DEFAULT_PASSWORD` overridden)

| Role | Email | Org Name | Org Status | Org ID | Screens Exercised |
| --- | --- | --- | --- | --- | --- |
| `ADMIN` | `admin@supplychain.local` | *(none)* | `[no-org]` | `null` | Admin Org Queue, User Management, Audit Logs, Anchors, Recall |
| `MANUFACTURER` | `manufacturer@supplychain.local` | Apex BioPharma Labs | `APPROVED` | `11111111-1111-4111-8111-111111111101` | Products CRUD, Batch Create, Transfer Initiate, Outgoing |
| `DISTRIBUTOR` | `distributor@supplychain.local` | SwiftMed Distribution Pvt Ltd | `APPROVED` | `11111111-1111-4111-8111-111111111102` | Incoming (`trPendingDist`, `trStalePending`), Transfer → `WH` |
| `WAREHOUSE` | `warehouse@supplychain.local` | Central ColdChain Warehouse | `APPROVED` | `11111111-1111-4111-8111-111111111103` | Incoming (`trPendingWh`), Transfer → `RET` |
| `RETAILER` | `retailer@supplychain.local` | CareFirst Pharmacy Retail | `APPROVED` | `11111111-1111-4111-8111-111111111104` | Incoming (`trPendingRet`), Mark `SOLD`, Public QR |
| `DISTRIBUTOR` | `pending@supplychain.local` | NovaMed Imports (Pending) | `PENDING` | `11111111-1111-4111-8111-111111111105` | `/pending-approval` (`ORG_PENDING` branch), Admin Approve Queue |
| `WAREHOUSE` | `suspended@supplychain.local` | Helios Logistics (Suspended) | `SUSPENDED` | `11111111-1111-4111-8111-111111111106` | `/suspended` (`ORG_SUSPENDED` on login & authenticated routes) |

---

## 2. Seeded Products

| Product ID | `productCode` | Name | Brand | SKU |
| --- | --- | --- | --- | --- |
| `33333333-3333-4333-8333-333333333301` | `PRD-APEX0001` | Paracetamol 500mg Tablets | ApexRelief | `APEX-PARA-500` |
| `33333333-3333-4333-8333-333333333302` | `PRD-APEX0002` | Electrolyte ORS Sachets | ApexHydra | `APEX-ORS-021` |

---

## 3. Seeded Batches (Every Status, Anchored & Unanchored)

| Batch ID | `batchNumber` | Status | Derived `stage` | Holder | Anchor Proof? | QR Tokens on Batch | Screen Consuming It |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `44444444-4444-4444-8444-444444444401` | `BATCH-2026-001` | `ACTIVE` | `AT_RETAILER` | `RETAILER` | **Anchored** (full 4-event journey + valid Merkle proof) | 1 `ACTIVE` + 1 `ROTATED` | Batch Detail, Timeline, Ledger Proof, Public Verify (authentic + anchored + rotated→`REVOKED`) |
| `44444444-4444-4444-8444-444444444402` | `BATCH-2026-002` | `IN_TRANSIT` | `AT_MANUFACTURER` | `MANUFACTURER` | Unanchored | 1 `ACTIVE` | Distributor Incoming Inbox (`trPendingDist`) |
| `44444444-4444-4444-8444-444444444403` | `BATCH-2025-099` | `RECALLED` | `RECALLED` | `DISTRIBUTOR` | Unanchored | 1 `REVOKED` (production recall cascade) | Batch Detail (dominant Recall banner), Public Verify (`reason: 'REVOKED'`) |
| `44444444-4444-4444-8444-444444444404` | `BATCH-2026-003` | `ACTIVE` | `AT_MANUFACTURER` | `MANUFACTURER` | **`anchored: null`** | 1 `ACTIVE` | Pre-transfer Edit, Transfer Initiate, Public Verify (`anchored: null` pending state) |
| `44444444-4444-4444-8444-444444444405` | `BATCH-2026-004` | `IN_TRANSIT` | `AT_DISTRIBUTOR` | `DISTRIBUTOR` | Unanchored | 1 `ACTIVE` | Warehouse Incoming Inbox (`trPendingWh`) |
| `44444444-4444-4444-8444-444444444406` | `BATCH-2026-005` | `IN_TRANSIT` | `AT_WAREHOUSE` | `WAREHOUSE` | Unanchored | 1 `ACTIVE` | Retailer Incoming Inbox (`trPendingRet`) |
| `44444444-4444-4444-8444-444444444407` | `BATCH-2026-006` | `SOLD` | `SOLD` | `RETAILER` | Unanchored | 1 `ACTIVE` (`scanCount: 7`) | Sold terminal Batch Detail, `LISTED_FOR_SALE` + `SOLD` (`buyerActor: CUSTOMER`), historical `EXPIRED` transfer |
| `44444444-4444-4444-8444-444444444408` | `BATCH-2024-010` | `ACTIVE` | `AT_WAREHOUSE` | `WAREHOUSE` | Unanchored | 1 `ACTIVE` with **past `expiresAt`** (`2025-01-01`) | Public Verify (`reason: 'EXPIRED'`) + past product expiry date warning |
| `44444444-4444-4444-8444-444444444409` | `BATCH-2026-007` | `IN_TRANSIT` | `AT_MANUFACTURER` | `MANUFACTURER` | Unanchored | 1 `ACTIVE` | Live `410 TRANSFER_EXPIRED` when `DISTRIBUTOR` clicks Accept on `trStalePending` |

---

## 4. Seeded Transfer Records

| Label | Transfer ID | Batch | Route | Status | `expiresAt` | Screen |
| --- | --- | --- | --- | --- | --- | --- |
| `pending->DIST` | `55555555-5555-4555-8555-555555555501` | `BATCH-2026-002` | `MFG → DIST` | `PENDING` | `now + 72h` | Distributor Incoming Inbox |
| `pending->WH` | `55555555-5555-4555-8555-555555555502` | `BATCH-2026-004` | `DIST → WH` | `PENDING` | `now + 72h` | Warehouse Incoming Inbox |
| `pending->RET` | `55555555-5555-4555-8555-555555555503` | `BATCH-2026-005` | `WH → RET` | `PENDING` | `now + 72h` | Retailer Incoming Inbox |
| `expired (hist)` | `55555555-5555-4555-8555-555555555504` | `BATCH-2026-006` | `MFG → DIST` | `EXPIRED` | `2026-04-04T08:00:00Z` | Transfer History (already expired badge) |
| `stale pending` | `55555555-5555-4555-8555-555555555505` | `BATCH-2026-007` | `MFG → DIST` | `PENDING` | `2026-05-04T08:00:00Z` *(past)* | Live `410 TRANSFER_EXPIRED` demo on Accept |

---

## 5. Seeded Signed QR Payloads (Verbatim from `npm run seed`)

| Label | DB QR Status | Public Verify Outcome | Signed Payload |
| --- | --- | --- | --- |
| `activeAnchored` | `ACTIVE` | `authentic: true`, `anchored: { ... }`, `stage: AT_RETAILER` | `eyJ2IjoxLCJ0IjoiU0VFREFDVElWRVFSVE9LRU4wMDEiLCJiIjoiNDQ0NDQ0NDQtNDQ0NC00NDQ0LTg0NDQtNDQ0NDQ0NDQ0NDAxIiwiZSI6MTgzMTEwNDAwMH0.wq7fj7Ksg_OW266ZMUdiDHmCPQv9luMqXl_2zq8QSI0` |
| `rotated` | `ROTATED` | `authentic: false`, `reason: 'REVOKED'` *(see [DIV-07](./DIVERGENCES.md#div-07))* | `eyJ2IjoxLCJ0IjoiU0VFRFJPVEFURURRUlRPS04wMDEiLCJiIjoiNDQ0NDQ0NDQtNDQ0NC00NDQ0LTg0NDQtNDQ0NDQ0NDQ0NDAxIiwiZSI6MTgxMjYxNDQwMH0.GTI-VfkJec26bwDYmMO0L3sPlIKnm0L2z5a6H6sHSuo` |
| `pendingDist` | `ACTIVE` | `authentic: true`, `status: IN_TRANSIT`, `stage: AT_MANUFACTURER` | `eyJ2IjoxLCJ0IjoiU0VFRFRSQU5TSVRRUlRPS04wMDIiLCJiIjoiNDQ0NDQ0NDQtNDQ0NC00NDQ0LTg0NDQtNDQ0NDQ0NDQ0NDAyIiwiZSI6MTgzMzAwNDgwMH0.mVCyRZus3wtv754IBAIx9iEV8wJYDLyTgAiGM7kFoY4` |
| `revokedRecalled` | `REVOKED` | `authentic: false`, `reason: 'REVOKED'` *(see [DIV-08](./DIVERGENCES.md#div-08))* | `eyJ2IjoxLCJ0IjoiU0VFRFJFQ0FMTEVEUVJUT0swMDMiLCJiIjoiNDQ0NDQ0NDQtNDQ0NC00NDQ0LTg0NDQtNDQ0NDQ0NDQ0NDAzIiwiZSI6MTgyNjI2NTYwMH0.BiHvaVxjqcMR_FPEtB_SIFoJEc5X9Eip7UmfqGeUCHY` |
| `activeUnanchored` | `ACTIVE` | `authentic: true`, **`anchored: null`** | `eyJ2IjoxLCJ0IjoiU0VFRFVOQU5DSE9SRURRUjAwMDQiLCJiIjoiNDQ0NDQ0NDQtNDQ0NC00NDQ0LTg0NDQtNDQ0NDQ0NDQ0NDA0IiwiZSI6MTgzNTUxMDQwMH0.xZZuQLwxynYXWK6Xo-Tz0XOZA2no8AHon2O3__ZNBw4` |
| `pendingWh` | `ACTIVE` | `authentic: true`, `status: IN_TRANSIT`, `stage: AT_DISTRIBUTOR` | `eyJ2IjoxLCJ0IjoiU0VFRFdIUEVORElOR1FSVE8wMDUiLCJiIjoiNDQ0NDQ0NDQtNDQ0NC00NDQ0LTg0NDQtNDQ0NDQ0NDQ0NDA1IiwiZSI6MTgzNTg1NjAwMH0.LnfCZo4vKcdZ3nyxRTGNBB5lCLTzJ7-EZ-fGeyDSdAQ` |
| `pendingRet` | `ACTIVE` | `authentic: true`, `status: IN_TRANSIT`, `stage: AT_WAREHOUSE` | `eyJ2IjoxLCJ0IjoiU0VFRFJFVFBFTkRJTkdRUlQwMDYiLCJiIjoiNDQ0NDQ0NDQtNDQ0NC00NDQ0LTg0NDQtNDQ0NDQ0NDQ0NDA2IiwiZSI6MTgzNjI4ODAwMH0.1FYgvPqyzo5182SnKzkTnr440pI-AE91-u0pxTRyeDE` |
| `sold` | `ACTIVE` | `authentic: true`, `status: SOLD`, `stage: SOLD`, `scans: 8` | `eyJ2IjoxLCJ0IjoiU0VFRFNPTERRUlRPS0VOMDAwMDciLCJiIjoiNDQ0NDQ0NDQtNDQ0NC00NDQ0LTg0NDQtNDQ0NDQ0NDQ0NDA3IiwiZSI6MTgzODE4ODgwMH0.Rios1ppWm0XwzuCb0ILxOq-nmGRkPqCnOPLnnb_71Zc` |
| `expired` | `ACTIVE` *(expired date)* | `authentic: false`, `reason: 'EXPIRED'` | `eyJ2IjoxLCJ0IjoiU0VFREVYUElSRURRUlRPS04wMDgiLCJiIjoiNDQ0NDQ0NDQtNDQ0NC00NDQ0LTg0NDQtNDQ0NDQ0NDQ0NDA4IiwiZSI6MTczNTY4OTYwMH0.iJaqLXkzlWFCK1jNFK8IMdYztsRFRKlPDEAmLGW0sT0` |
| `staleTransfer` | `ACTIVE` | `authentic: true`, `status: IN_TRANSIT` | `eyJ2IjoxLCJ0IjoiU0VFRFNUQUxFVFJRUlRPS04wMDkiLCJiIjoiNDQ0NDQ0NDQtNDQ0NC00NDQ0LTg0NDQtNDQ0NDQ0NDQ0NDA5IiwiZSI6MTg0MDc4MDgwMH0.BZwExygRlokOosz8Z0OuY9pCEHEGf96z0KHrGQMq7Gw` |

### Additional Synthetic Negative Public States (No DB Row Needed)
- `BAD_VERSION`: `/api/v1/public/verify/not-a-valid-payload`
- `BAD_SIGNATURE`: append `X` to the end of `activeAnchored` payload
- `UNKNOWN_TOKEN`: requires a valid HMAC over a nonexistent token `t` (covered in unit tests; cannot be forged without `QR_HMAC_SECRET`).
- `RECALLED` reason: in production, recalling a batch cascades QR status to `REVOKED`, which is checked before `batch.status === 'RECALLED'` (see [DIV-08](./DIVERGENCES.md#div-08)). To preview the `RECALLED` UI screen before DIV-08 is changed, mock `{ authentic: false, reason: 'RECALLED', product: null, batch: null, manufacturer: null, journey: [], anchored: null, scans: 0 }` in Storybook/MSW.
