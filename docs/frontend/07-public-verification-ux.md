# 07 — Public Verification UX (`/v/[payload]`)

**This is the highest-stakes screen in the application.** End consumers (`CUSTOMER`) are unauthenticated public visitors holding no account and seeing only this page.

Source of truth:
- [packages/contracts/src/index.ts](../../packages/contracts/src/index.ts) (`PUBLIC_VERIFY_REASONS`, `PublicVerificationResponse`)
- [apps/api/src/modules/public/public.controller.ts](../../apps/api/src/modules/public/public.controller.ts)
- [apps/api/src/modules/qr/qr.service.ts](../../apps/api/src/modules/qr/qr.service.ts)

---

## 1. Critical Rule: Branch on Body, NEVER on HTTP Status

`GET /api/v1/public/verify/:payload` returns **HTTP `200 OK` for every verification outcome** — valid, revoked, expired, recalled, bad signature, unknown token, and bad version alike.

- Check `response.authentic === true` vs `response.authentic === false`.
- **Never** treat HTTP `200` as "authentic" or wait for `404`/`410` to show a warning screen!
- The only non-`200` responses this endpoint can emit are `429 RATE_LIMITED` (30 req/min/IP) and `500 INTERNAL` (or network failure).

---

## 2. Exact Response Shape (`PublicVerificationResponse`)

```json
{
  "authentic": true,
  "reason": null,
  "product": {
    "productCode": "PRD-APEX0001",
    "name": "Paracetamol 500mg Tablets",
    "brand": "ApexRelief",
    "category": "Pharmaceuticals"
  },
  "batch": {
    "batchNumber": "BATCH-2026-001",
    "manufacturingDate": "2026-01-10T08:00:00.000Z",
    "expiryDate": "2028-01-10T08:00:00.000Z",
    "stage": "AT_RETAILER",
    "status": "ACTIVE"
  },
  "manufacturer": {
    "name": "Apex BioPharma Labs",
    "country": "IN"
  },
  "journey": [
    {
      "type": "BATCH_CREATED",
      "orgType": "MANUFACTURER",
      "orgName": "Apex BioPharma Labs",
      "locationText": "Pune Manufacturing Plant",
      "occurredAt": "2026-01-10T09:00:00.000Z"
    }
  ],
  "anchored": {
    "merkleRoot": "0xa4b8f19c...",
    "txHash": "0x5f4e3d2c...",
    "polygonScanUrl": null
  },
  "scans": 13
}
```

When `authentic === false`: `product`, `batch`, `manufacturer`, and `anchored` are all `null`, `journey` is `[]`, and `scans` is `0`.

---

## 3. Exact `reason` Enum (6 Members — Verified Against Code)

Verification executes in this exact order inside `QrService.verifyPublicPayload`:
1. Parse & version check (`v === 1`) → `BAD_VERSION`
2. Timing-safe HMAC-SHA256 compare → `BAD_SIGNATURE`
3. Token exists in DB & `batchId` matches & stored signature matches → `UNKNOWN_TOKEN`
4. `qrRecord.status !== 'ACTIVE'` (**both `ROTATED` and `REVOKED`!**) → `REVOKED`
5. `qrRecord.expiresAt <= now` or `payload.e * 1000 <= now` → `EXPIRED`
6. `batch.status === 'RECALLED'` → `RECALLED`

| `reason` | Headline Copy | Supporting Copy | Visual Treatment |
| --- | --- | --- | --- |
| `RECALLED` | "Product Recalled — Do Not Use" | "This batch has been recalled for safety or quality reasons. Do not consume or distribute it; return it to your retailer." | Full-width solid **red** (`AlertOctagon`) dominant warning screen |
| `REVOKED` | "QR Code No Longer Valid" | "This QR code has been revoked or replaced by a newer label (it may also belong to a recalled batch). Contact the seller before use." | Full-width **red** / rose (`ShieldX`) warning card |
| `EXPIRED` | "Verification Code Expired" | "This QR verification link has passed its validity window. Check the printed expiry date on the packaging before use." | Full-width **amber** (`ClockAlert`) warning card |
| `BAD_SIGNATURE` | "Invalid Signature — Possible Counterfeit" | "The cryptographic signature on this QR code failed verification. The link may have been tampered with or copied." | Full-width solid **red** (`ShieldAlert`) danger card |
| `UNKNOWN_TOKEN` | "Unrecognized Product Code" | "We have no record of this QR code in our registry. Avoid using this product until confirmed with the manufacturer." | Full-width **red** (`HelpCircle`) danger card |
| `BAD_VERSION` | "Unreadable QR Code Format" | "This QR code format is not recognized or is corrupted. Try rescanning the label clearly." | Full-width **slate/amber** (`QrCode`) error card |

> **Important backend caveat (see [DIVERGENCES.md](./DIVERGENCES.md#div-07) & [#div-08](./DIVERGENCES.md#div-08)):**
> 1. There is **no** `'ROTATED'` reason value — rotated tokens return `reason: 'REVOKED'`.
> 2. When a batch is recalled via `POST /custody/batches/:id/recall`, its QR tokens are cascaded to `REVOKED`. Because check #4 (`status !== ACTIVE`) runs **before** check #6 (`batch.status === 'RECALLED'`), scanning a recalled batch's QR currently returns `reason: 'REVOKED'` rather than `'RECALLED'`.
> 3. On `authentic: false`, `product`, `batch`, and `recallReason` are omitted (`null`).

---

## 4. Layout Order (Top → Bottom)

1. **Authenticity Banner** — green `Authentic Product Verified` (`CheckCircle2`) OR negative full-width warning mapped to `reason`.
2. **Recall Warning** — when `reason === 'RECALLED'` (or `batch?.status === 'RECALLED'`, should backend return it in the future), render a dominant red recall block directly beneath the banner before any product details.
3. **Product Block** — `product.name`, `product.brand` (if non-null), `product.category` (if non-null), `product.productCode`.
4. **Manufacturer + Country** — `manufacturer.name`, `manufacturer.country` (render ISO 3166-1 alpha-2 country code with human name/flag if desired).
5. **Dates & Batch Summary** — `batch.batchNumber`, `batch.manufacturingDate`, `batch.expiryDate`, derived `batch.stage` badge, `batch.status`.
   - **Expiry warning (client-side):** if `new Date(batch.expiryDate) <= now`, show a prominent red/amber **"Product past expiry date"** alert even when `authentic: true` (QR validity ≠ product shelf-life!). If within 30 days of expiry, show an amber **"Expiring soon"** note.
6. **Journey Timeline** — render `journey[]` in order received (`BATCH_CREATED` → `TRANSFER_ACCEPTED` …). Show `type` label, `orgType` badge, `orgName`, `locationText` (if non-null), and `occurredAt`.
7. **Anchor Proof Section**:
   - If `anchored !== null`: show **"Anchored on Blockchain"** badge, truncated `anchored.merkleRoot` + copy button, truncated `anchored.txHash` + copy button, and external link if `anchored.polygonScanUrl !== null` (note: `null` in `mock` and `local` modes — hide link cleanly when `null`).
   - If `anchored === null`: **DO NOT hide this section.** Render a neutral amber/slate card: **"Blockchain anchor pending"** — *"This product's journey is verified in our tamper-evident ledger and is queued for its next on-chain Merkle root anchor."*
8. **Scan Counter** — subtle badge showing `scans` (e.g., `"Scanned 13 times"`). Copy note: if `scans > 100` (or unusually high), you may optionally add a subtle tip: *"Multiple scans? Ensure you are holding the original sealed packaging."* Note that `scans` reflects `scanCount + 1` optimistically as the DB increments asynchronously.

---

## 5. Strict Whitelist vs Never-Render Denylist

### Whitelist (ONLY fields returned and permitted on `/v/[payload]`)
- `authentic`, `reason`, `scans`
- `product.productCode`, `product.name`, `product.brand`, `product.category`
- `batch.batchNumber`, `batch.manufacturingDate`, `batch.expiryDate`, `batch.stage`, `batch.status`
- `manufacturer.name`, `manufacturer.country`
- `journey[].type`, `journey[].orgType`, `journey[].orgName`, `journey[].locationText`, `journey[].occurredAt`
- `anchored.merkleRoot`, `anchored.txHash`, `anchored.polygonScanUrl`

### Denylist (MUST NEVER appear on the public page — even if ever added to a response)
- Internal UUIDs (`id`, `productId`, `batchId`, `organizationId`, `actorOrgId`, `actorUserId`, `eventId`, `anchorId`, `qrTokenId`, `transferId`)
- Emails or phone numbers or street addresses
- Prices / commercial terms / quantities / internal transfer notes
- Individual user full names (`actor.fullName`)
- `isActive`, `emailVerified`, `lastLoginAt`
- Organization `status` (`PENDING` / `APPROVED` / `SUSPENDED`)
- Raw QR `token`, `signature`, or `QR_HMAC_SECRET`
- Session/CSRF cookies (public endpoint sends and needs none)
