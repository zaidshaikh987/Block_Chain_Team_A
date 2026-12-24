# 03 — Complete Endpoint Reference (`/api/v1`)

Every request and response example below was **captured directly from the live Stoplight Prism mock** running `apps/api/openapi.json` (`51/51` endpoints returning `200`/`201`).

## Global Conventions

- **Base URL:** `http://localhost:4000/api/v1` (mock: `http://localhost:4010/api/v1` via `npm run api:mock`)
- **Pagination:** `?page=1&limit=20&sort=-createdAt` — **`limit` caps at `100`** (`Zod` rejects `> 100` with `422 VALIDATION_FAILED`). Response envelope: `{ data: [...], meta: { page, limit, total, totalPages } }` *(exceptions: `GET /organizations/directory` returns `{ data }`, `GET /batches/:id/history` returns `{ batchId, data }`)*.
- **Sort syntax:** `sort=field` (asc), `sort=-field` (desc), or `sort=field:asc` / `sort=field:desc` (see `parseSortOrder` in [pagination.ts](../../apps/api/src/common/utils/pagination.ts)). Unknown fields silently fall back to each endpoint's default sort.
- **`Idempotency-Key` header:** Accepted on all mutating endpoints (max 128 chars, 24 h TTL, scoped per `userId` or `ip` when unauthenticated). Exact replay returns the stored status/body with header `X-Idempotent-Replay: true`. Reusing a key with a different method, path, or body returns `409 IDEMPOTENCY_CONFLICT`. Binary responses skip caching.
- **Correlation ID:** Every response includes `X-Request-Id`.

---

## Auth

### `POST /api/v1/auth/register`

- **Auth:** Public (no CSRF)
- **Required Role:** Anonymous
- **Params / Body:** Body: `email` (email, ≤255), `password` (12–128, upper+lower+digit, non-common), `fullName` (2–120), `organizationName` (2–160), `organizationType` (`MANUFACTURER|DISTRIBUTOR|WAREHOUSE|RETAILER`), optional `organizationEmail`, `phone` (5–40), `address` (3–300), `country` (`^[A-Z]{2}$`).
- **Possible Errors:** `409 CONFLICT`, `422 VALIDATION_FAILED`, `429 RATE_LIMITED` (3/h/IP), `500 INTERNAL`

**Request (sent to Prism):** `POST /api/v1/auth/register`
```json
{
  "email": "ops@acme-pharma.example",
  "password": "Str0ng!Pass#2026",
  "fullName": "Asha Mehta",
  "organizationName": "Acme Pharma Labs",
  "organizationType": "MANUFACTURER",
  "organizationEmail": "contact@acme-pharma.example",
  "phone": "+91-22-5555-0100",
  "address": "Plot 14, MIDC Industrial Estate, Mumbai",
  "country": "IN"
}
```

**Response from Prism:** HTTP `201` (`application/json`)
```json
{
  "id": "22222222-2222-4222-8222-222222222201",
  "email": "manufacturer@supplychain.local",
  "fullName": "Asha Mehta",
  "role": "MANUFACTURER",
  "organizationId": "11111111-1111-4111-8111-111111111101",
  "organization": {
    "id": "11111111-1111-4111-8111-111111111101",
    "name": "Apex BioPharma Labs",
    "type": "MANUFACTURER",
    "status": "APPROVED",
    "country": "IN"
  },
  "csrfToken": "vK7n2Qm9xR4pL8sT1wY6bC3dF5gH0jN2"
}
```

---

### `POST /api/v1/auth/login`

- **Auth:** Public (no CSRF)
- **Required Role:** Anonymous
- **Params / Body:** Body: `email` (email, ≤255), `password` (1–128). Sets `at`, `rt`, `csrf` cookies.
- **Possible Errors:** `401 AUTH_INVALID_CREDENTIALS`, `403 ORG_SUSPENDED`, `422 VALIDATION_FAILED`, `429 RATE_LIMITED` (5/min/IP)

**Request (sent to Prism):** `POST /api/v1/auth/login`
```json
{
  "email": "manufacturer@supplychain.local",
  "password": "ChangeMe12345!"
}
```

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "id": "22222222-2222-4222-8222-222222222201",
  "email": "manufacturer@supplychain.local",
  "fullName": "Asha Mehta",
  "role": "MANUFACTURER",
  "organizationId": "11111111-1111-4111-8111-111111111101",
  "organization": {
    "id": "11111111-1111-4111-8111-111111111101",
    "name": "Apex BioPharma Labs",
    "type": "MANUFACTURER",
    "status": "APPROVED",
    "country": "IN"
  },
  "csrfToken": "vK7n2Qm9xR4pL8sT1wY6bC3dF5gH0jN2"
}
```

---

### `POST /api/v1/auth/refresh`

- **Auth:** `rt` cookie *(see DIV-03 on CSRF)*
- **Required Role:** Session holder
- **Params / Body:** Cookie: `rt` (Path `/api/v1/auth`). Header: `X-CSRF-Token` (recommended; see DIV-03). Rotates `at`, `rt`, `csrf`.
- **Possible Errors:** `401 AUTH_INVALID_CREDENTIALS`, `401 AUTH_TOKEN_EXPIRED`, `401 AUTH_REFRESH_REUSED`, `403 ORG_SUSPENDED`

**Request (sent to Prism):** `POST /api/v1/auth/refresh`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "id": "22222222-2222-4222-8222-222222222201",
  "email": "manufacturer@supplychain.local",
  "fullName": "Asha Mehta",
  "role": "MANUFACTURER",
  "organizationId": "11111111-1111-4111-8111-111111111101",
  "organization": {
    "id": "11111111-1111-4111-8111-111111111101",
    "name": "Apex BioPharma Labs",
    "type": "MANUFACTURER",
    "status": "APPROVED",
    "country": "IN"
  },
  "csrfToken": "vK7n2Qm9xR4pL8sT1wY6bC3dF5gH0jN2"
}
```

---

### `POST /api/v1/auth/logout`

- **Auth:** `at` cookie + CSRF (`@AllowPending`)
- **Required Role:** Any authenticated
- **Params / Body:** Optional `rt` cookie (revokes session family). Clears `at`, `rt`, `csrf`.
- **Possible Errors:** `401 AUTH_INVALID_CREDENTIALS`, `401 AUTH_TOKEN_EXPIRED`, `403 CSRF_INVALID`, `403 ORG_SUSPENDED`

**Request (sent to Prism):** `POST /api/v1/auth/logout`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "message": "Logged out"
}
```

---

### `POST /api/v1/auth/logout-all`

- **Auth:** `at` cookie + CSRF (`@AllowPending`)
- **Required Role:** Any authenticated
- **Params / Body:** None. Revokes all refresh families for user and clears cookies.
- **Possible Errors:** `401 AUTH_INVALID_CREDENTIALS`, `401 AUTH_TOKEN_EXPIRED`, `403 CSRF_INVALID`, `403 ORG_SUSPENDED`

**Request (sent to Prism):** `POST /api/v1/auth/logout-all`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "message": "All sessions revoked"
}
```

---

### `GET /api/v1/auth/me`

- **Auth:** `at` cookie (`@AllowPending`)
- **Required Role:** Any authenticated
- **Params / Body:** None. Mints `csrf` cookie if missing.
- **Possible Errors:** `401 AUTH_INVALID_CREDENTIALS`, `401 AUTH_TOKEN_EXPIRED`, `403 ORG_SUSPENDED`, `404 NOT_FOUND`

**Request (sent to Prism):** `GET /api/v1/auth/me`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "id": "22222222-2222-4222-8222-222222222201",
  "email": "manufacturer@supplychain.local",
  "fullName": "Asha Mehta",
  "role": "MANUFACTURER",
  "organizationId": "11111111-1111-4111-8111-111111111101",
  "organization": {
    "id": "11111111-1111-4111-8111-111111111101",
    "name": "Apex BioPharma Labs",
    "type": "MANUFACTURER",
    "status": "APPROVED",
    "country": "IN"
  },
  "csrfToken": "vK7n2Qm9xR4pL8sT1wY6bC3dF5gH0jN2"
}
```

---

### `POST /api/v1/auth/password/change`

- **Auth:** `at` cookie + CSRF (`@AllowPending`)
- **Required Role:** Any authenticated
- **Params / Body:** Body: `currentPassword` (1–128), `newPassword` (12–128 strong). Rotates session.
- **Possible Errors:** `401 AUTH_INVALID_CREDENTIALS`, `403 CSRF_INVALID`, `403 ORG_SUSPENDED`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `POST /api/v1/auth/password/change`
```json
{
  "currentPassword": "ChangeMe12345!",
  "newPassword": "N3w!Str0ngPass#2027"
}
```

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "message": "Password updated",
  "csrfToken": "vK7n2Qm9xR4pL8sT1wY6bC3dF5gH0jN2"
}
```

---

### `POST /api/v1/auth/password/forgot`

- **Auth:** Public (no CSRF)
- **Required Role:** Anonymous
- **Params / Body:** Body: `email` (email, ≤255). Non-enumerating response.
- **Possible Errors:** `422 VALIDATION_FAILED`, `429 RATE_LIMITED` (3/h/email, 10/h/IP)

**Request (sent to Prism):** `POST /api/v1/auth/password/forgot`
```json
{
  "email": "manufacturer@supplychain.local"
}
```

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "message": "If an account exists for that email, a password reset link has been sent."
}
```

---

### `POST /api/v1/auth/password/reset`

- **Auth:** Public (no CSRF)
- **Required Role:** Anonymous
- **Params / Body:** Body: `token` (20–256), `newPassword` (12–128 strong).
- **Possible Errors:** `401 AUTH_INVALID_CREDENTIALS`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `POST /api/v1/auth/password/reset`
```json
{
  "token": "opaque-reset-token-from-email-123456",
  "newPassword": "R3set!Str0ngPass#2027"
}
```

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "message": "Password has been reset successfully. Please sign in."
}
```

---

## Organizations & Admin

### `GET /api/v1/organizations/me`

- **Auth:** `at` cookie (`@AllowPending`)
- **Required Role:** Org users (`ADMIN` → `404`)
- **Params / Body:** None.
- **Possible Errors:** `401`, `403 ORG_SUSPENDED`, `404 NOT_FOUND` (for `ADMIN`)

**Request (sent to Prism):** `GET /api/v1/organizations/me`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "id": "11111111-1111-4111-8111-111111111101",
  "name": "Apex BioPharma Labs",
  "type": "MANUFACTURER",
  "status": "PENDING",
  "email": "org-mfg@supplychain.local",
  "phone": "+91-20-5555-0101",
  "address": "Plot 14, Hinjawadi Phase II, Pune",
  "country": "IN"
}
```

---

### `PATCH /api/v1/organizations/me`

- **Auth:** `at` cookie + CSRF (`@AllowPending`)
- **Required Role:** Org users (`ADMIN` → `404`)
- **Params / Body:** Body (all optional): `name` (2–160), `phone` (5–40 | null), `address` (3–300 | null), `country` (`^[A-Z]{2}$` | null).
- **Possible Errors:** `401`, `403 CSRF_INVALID`, `403 ORG_SUSPENDED`, `404 NOT_FOUND`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `PATCH /api/v1/organizations/me`
```json
{
  "name": "Apex BioPharma Labs Pvt Ltd",
  "phone": "+91-20-5555-0199",
  "country": "IN"
}
```

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "id": "11111111-1111-4111-8111-111111111101",
  "name": "Apex BioPharma Labs",
  "type": "MANUFACTURER",
  "status": "PENDING",
  "email": "org-mfg@supplychain.local",
  "phone": "+91-20-5555-0101",
  "address": "Plot 14, Hinjawadi Phase II, Pune",
  "country": "IN"
}
```

---

### `GET /api/v1/organizations/directory`

- **Auth:** `at` cookie
- **Required Role:** Any approved user
- **Params / Body:** Query: `type` (optional `OrgType`). Returns `{ data }` (no `meta`).
- **Possible Errors:** `401`, `403 ORG_PENDING`, `403 ORG_SUSPENDED`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `GET /api/v1/organizations/directory?type=DISTRIBUTOR`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "data": [
    {
      "id": "11111111-1111-4111-8111-111111111102",
      "name": "SwiftMed Distribution Pvt Ltd",
      "type": "DISTRIBUTOR",
      "country": "IN"
    },
    {
      "id": "11111111-1111-4111-8111-111111111103",
      "name": "Central ColdChain Warehouse",
      "type": "WAREHOUSE",
      "country": "IN"
    },
    {
      "id": "11111111-1111-4111-8111-111111111104",
      "name": "CareFirst Pharmacy Retail",
      "type": "RETAILER",
      "country": "IN"
    }
  ]
}
```

---

### `GET /api/v1/organizations/audit-logs`

- **Auth:** `at` cookie
- **Required Role:** `ADMIN`
- **Params / Body:** Query: `page` (≥1, default 1), `limit` (1–100, default 20), `sort` (`createdAt|action`), `action` (`AuditAction`), `userId` (UUID).
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `GET /api/v1/organizations/audit-logs?page=1&limit=20`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "data": [
    {
      "id": "99999999-9999-4999-8999-999999999901",
      "userId": "22222222-2222-4222-8222-222222222200",
      "action": "ORG_APPROVE",
      "ip": "127.0.0.1",
      "userAgent": "Mozilla/5.0",
      "metadata": {
        "organizationId": "11111111-1111-4111-8111-111111111102",
        "previousStatus": "PENDING",
        "newStatus": "APPROVED",
        "reason": "KYB documents verified"
      },
      "createdAt": "2026-01-02T10:00:00.000Z",
      "user": {
        "id": "22222222-2222-4222-8222-222222222200",
        "email": "admin@supplychain.local",
        "fullName": "System Administrator",
        "role": "ADMIN"
      }
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1
  }
}
```

---

### `GET /api/v1/organizations/anchors`

- **Auth:** `at` cookie
- **Required Role:** `ADMIN`
- **Params / Body:** Query: `page`, `limit` (≤100), `sort` (`createdAt|anchoredAt|status|eventCount`), `status` (`AnchorStatus`).
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `GET /api/v1/organizations/anchors?page=1&limit=20`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "data": [
    {
      "id": "77777777-7777-4777-8777-777777777701",
      "merkleRoot": "a4b8f19c2d6e7f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a",
      "eventCount": 4,
      "status": "ANCHORED",
      "txHash": "0x5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e",
      "blockNumber": 1001,
      "chainId": 31337,
      "contractAddr": "0x000000000000000000000000000000000000dEaD",
      "attempts": 1,
      "lastError": null,
      "anchoredAt": "2026-01-18T10:05:00.000Z",
      "createdAt": "2026-01-18T10:04:55.000Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1
  }
}
```

---

### `PATCH /api/v1/organizations/users/:id/role`

- **Auth:** `at` cookie + CSRF
- **Required Role:** `ADMIN`
- **Params / Body:** Path: `id` (UUID). Body: `role` (`Role`). Rejects `ADMIN` on org user and non-`ADMIN` on null-org user.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 CSRF_INVALID`, `404 NOT_FOUND`, `409 CONFLICT`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `PATCH /api/v1/organizations/users/22222222-2222-4222-8222-222222222203/role`
```json
{
  "role": "WAREHOUSE"
}
```

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "id": "22222222-2222-4222-8222-222222222203",
  "email": "warehouse@supplychain.local",
  "fullName": "Priya Nair",
  "role": "WAREHOUSE",
  "organizationId": "11111111-1111-4111-8111-111111111103",
  "isActive": true,
  "updatedAt": "2026-02-10T09:15:00.000Z"
}
```

---

### `PATCH /api/v1/organizations/users/:id/active`

- **Auth:** `at` cookie + CSRF
- **Required Role:** `ADMIN`
- **Params / Body:** Path: `id` (UUID). Body: `isActive` (boolean). Revokes refresh tokens when `false`; prevents self-deactivation.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 CSRF_INVALID`, `404 NOT_FOUND`, `409 CONFLICT`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `PATCH /api/v1/organizations/users/22222222-2222-4222-8222-222222222203/active`
```json
{
  "isActive": false
}
```

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "id": "22222222-2222-4222-8222-222222222203",
  "email": "warehouse@supplychain.local",
  "fullName": "Priya Nair",
  "role": "WAREHOUSE",
  "organizationId": "11111111-1111-4111-8111-111111111103",
  "isActive": true,
  "updatedAt": "2026-02-10T09:15:00.000Z"
}
```

---

### `GET /api/v1/organizations`

- **Auth:** `at` cookie
- **Required Role:** `ADMIN`
- **Params / Body:** Query: `page`, `limit` (≤100), `sort` (`createdAt|name|type|status`), `type` (`OrgType`), `status` (`OrgStatus`).
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `GET /api/v1/organizations?page=1&limit=20`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "data": [
    {
      "id": "11111111-1111-4111-8111-111111111101",
      "name": "Apex BioPharma Labs",
      "type": "MANUFACTURER",
      "status": "APPROVED",
      "email": "org-mfg@supplychain.local",
      "phone": "+91-20-5555-0101",
      "address": "Plot 14, Hinjawadi Phase II, Pune",
      "country": "IN",
      "createdAt": "2026-01-01T08:00:00.000Z",
      "updatedAt": "2026-01-01T08:00:00.000Z",
      "_count": {
        "users": 1,
        "heldBatches": 2,
        "products": 2
      }
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 6,
    "totalPages": 1
  }
}
```

---

### `GET /api/v1/organizations/:id`

- **Auth:** `at` cookie
- **Required Role:** `ADMIN`
- **Params / Body:** Path: `id` (UUID). Embeds `users[]`.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `404 NOT_FOUND`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `GET /api/v1/organizations/11111111-1111-4111-8111-111111111101`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "id": "11111111-1111-4111-8111-111111111101",
  "name": "Apex BioPharma Labs",
  "type": "MANUFACTURER",
  "status": "APPROVED",
  "email": "org-mfg@supplychain.local",
  "phone": "+91-20-5555-0101",
  "address": "Plot 14, Hinjawadi Phase II, Pune",
  "country": "IN",
  "createdAt": "2026-01-01T08:00:00.000Z",
  "updatedAt": "2026-01-01T08:00:00.000Z",
  "users": [
    {
      "id": "22222222-2222-4222-8222-222222222201",
      "email": "manufacturer@supplychain.local",
      "fullName": "Asha Mehta",
      "role": "MANUFACTURER",
      "isActive": true,
      "lastLoginAt": "2026-02-10T09:12:00.000Z",
      "createdAt": "2026-01-01T08:00:00.000Z"
    }
  ]
}
```

---

### `PATCH /api/v1/organizations/:id/status`

- **Auth:** `at` cookie + CSRF
- **Required Role:** `ADMIN`
- **Params / Body:** Path: `id` (UUID). Body: `status` (`OrgStatus`), optional `reason` (≤300). Suspending revokes member refresh tokens.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 CSRF_INVALID`, `404 NOT_FOUND`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `PATCH /api/v1/organizations/11111111-1111-4111-8111-111111111101/status`
```json
{
  "status": "APPROVED",
  "reason": "KYB documents verified"
}
```

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "id": "11111111-1111-4111-8111-111111111101",
  "name": "Apex BioPharma Labs",
  "type": "MANUFACTURER",
  "status": "PENDING",
  "email": "org-mfg@supplychain.local",
  "phone": "+91-20-5555-0101",
  "address": "Plot 14, Hinjawadi Phase II, Pune",
  "country": "IN"
}
```

---

## Products

### `POST /api/v1/products`

- **Auth:** `at` cookie + CSRF
- **Required Role:** `MANUFACTURER`
- **Params / Body:** Body: `name` (2–160, required), optional `productCode` (`^PRD-[A-Z0-9]{8}$`, auto-generated if omitted), `brand` (1–120 | null), `description` (≤2000 | null), `category` (1–100 | null), `sku` (1–80 | null). Supports `Idempotency-Key`.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 CSRF_INVALID`, `403 ORG_PENDING`, `409 CONFLICT`, `409 IDEMPOTENCY_CONFLICT`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `POST /api/v1/products`
```json
{
  "productCode": "PRD-A1B2C3D4",
  "name": "Paracetamol 500mg Tablets",
  "brand": "ApexRelief",
  "description": "Blister pack of 10 tablets",
  "category": "Pharmaceuticals",
  "sku": "APEX-PARA-500"
}
```

**Response from Prism:** HTTP `201` (`application/json`)
```json
{
  "id": "33333333-3333-4333-8333-333333333301",
  "productCode": "PRD-APEX0001",
  "name": "Paracetamol 500mg Tablets",
  "brand": "ApexRelief",
  "description": "GMP-certified analgesic blister pack (10x10 tablets).",
  "category": "Pharmaceuticals",
  "sku": "APEX-PARA-500",
  "imageKey": null,
  "imageUrl": null,
  "manufacturerId": "11111111-1111-4111-8111-111111111101"
}
```

---

### `GET /api/v1/products`

- **Auth:** `at` cookie
- **Required Role:** Any approved user (org-scoped; `ADMIN` all)
- **Params / Body:** Query: `page`, `limit` (≤100), `sort` (`createdAt|updatedAt|name|productCode`), `search` (≤120), `category` (≤100).
- **Possible Errors:** `401`, `403 ORG_PENDING`, `403 ORG_SUSPENDED`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `GET /api/v1/products?page=1&limit=20`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "data": [
    {
      "id": "33333333-3333-4333-8333-333333333301",
      "productCode": "PRD-APEX0001",
      "name": "Paracetamol 500mg Tablets",
      "brand": "ApexRelief",
      "description": "GMP-certified analgesic blister pack (10x10 tablets).",
      "category": "Pharmaceuticals",
      "sku": "APEX-PARA-500",
      "imageKey": null,
      "imageUrl": null,
      "manufacturerId": "11111111-1111-4111-8111-111111111101",
      "createdAt": "2026-01-05T08:00:00.000Z",
      "updatedAt": "2026-01-05T08:00:00.000Z",
      "deletedAt": null,
      "organization": {
        "id": "11111111-1111-4111-8111-111111111101",
        "name": "Apex BioPharma Labs",
        "country": "IN"
      },
      "_count": {
        "batches": 4
      }
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 4,
    "totalPages": 1
  }
}
```

---

### `GET /api/v1/products/:id`

- **Auth:** `at` cookie
- **Required Role:** Scoped org or `ADMIN`
- **Params / Body:** Path: `id` (UUID). Returns presigned `imageUrl` (15-min TTL) if `imageKey` set.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 ORG_PENDING`, `404 NOT_FOUND`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `GET /api/v1/products/33333333-3333-4333-8333-333333333301`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "id": "33333333-3333-4333-8333-333333333301",
  "productCode": "PRD-APEX0001",
  "name": "Paracetamol 500mg Tablets",
  "brand": "ApexRelief",
  "description": "GMP-certified analgesic blister pack (10x10 tablets).",
  "category": "Pharmaceuticals",
  "sku": "APEX-PARA-500",
  "imageKey": null,
  "imageUrl": null,
  "manufacturerId": "11111111-1111-4111-8111-111111111101"
}
```

---

### `PATCH /api/v1/products/:id`

- **Auth:** `at` cookie + CSRF
- **Required Role:** Owning `MANUFACTURER` or `ADMIN`
- **Params / Body:** Path: `id` (UUID). Body (optional): `name`, `brand`, `description`, `category`, `sku`.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 CSRF_INVALID`, `404 NOT_FOUND`, `409 CONFLICT`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `PATCH /api/v1/products/33333333-3333-4333-8333-333333333301`
```json
{
  "name": "Paracetamol 500mg Film-Coated"
}
```

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "id": "33333333-3333-4333-8333-333333333301",
  "productCode": "PRD-APEX0001",
  "name": "Paracetamol 500mg Tablets",
  "brand": "ApexRelief",
  "description": "GMP-certified analgesic blister pack (10x10 tablets).",
  "category": "Pharmaceuticals",
  "sku": "APEX-PARA-500",
  "imageKey": null,
  "imageUrl": null,
  "manufacturerId": "11111111-1111-4111-8111-111111111101"
}
```

---

### `DELETE /api/v1/products/:id`

- **Auth:** `at` cookie + CSRF
- **Required Role:** Owning `MANUFACTURER` or `ADMIN`
- **Params / Body:** Path: `id` (UUID). Soft-delete (`deletedAt`).
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 CSRF_INVALID`, `404 NOT_FOUND`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `DELETE /api/v1/products/33333333-3333-4333-8333-333333333301`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "deleted": true,
  "id": "33333333-3333-4333-8333-333333333301"
}
```

---

### `POST /api/v1/products/:id/image`

- **Auth:** `at` cookie + CSRF
- **Required Role:** Owning `MANUFACTURER` or `ADMIN`
- **Params / Body:** Path: `id` (UUID). Multipart field `file` (PNG/JPEG/WebP verified by magic bytes, ≤ 5 MB).
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 CSRF_INVALID`, `404 NOT_FOUND`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `POST /api/v1/products/33333333-3333-4333-8333-333333333301/image`

> Body: multipart/form-data (field: file)

**Response from Prism:** HTTP `201` (`application/json`)
```json
{
  "id": "33333333-3333-4333-8333-333333333301",
  "productCode": "PRD-APEX0001",
  "name": "Paracetamol 500mg Tablets",
  "brand": "ApexRelief",
  "description": "GMP-certified analgesic blister pack (10x10 tablets).",
  "category": "Pharmaceuticals",
  "sku": "APEX-PARA-500",
  "imageKey": null,
  "imageUrl": null,
  "manufacturerId": "11111111-1111-4111-8111-111111111101"
}
```

---

## Batches

### `POST /api/v1/batches`

- **Auth:** `at` cookie + CSRF
- **Required Role:** `MANUFACTURER`
- **Params / Body:** Body: `productId` (UUID), `batchNumber` (2–80), `quantity` (int ≥1, ≤100M), `manufacturingDate` (ISO), `expiryDate` (ISO, > `manufacturingDate`), optional `locationText` (≤200). Atomically creates genesis event + active QR. Supports `Idempotency-Key`.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 CSRF_INVALID`, `404 NOT_FOUND`, `409 CONFLICT`, `409 IDEMPOTENCY_CONFLICT`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `POST /api/v1/batches`
```json
{
  "productId": "33333333-3333-4333-8333-333333333301",
  "batchNumber": "BATCH-2026-004",
  "quantity": 1200,
  "manufacturingDate": "2026-01-15T00:00:00.000Z",
  "expiryDate": "2028-01-15T00:00:00.000Z",
  "locationText": "Plant A, Pune"
}
```

**Response from Prism:** HTTP `201` (`application/json`)
```json
{
  "id": "44444444-4444-4444-8444-444444444401",
  "batchNumber": "BATCH-2026-001",
  "productId": "33333333-3333-4333-8333-333333333301",
  "quantity": 5000,
  "manufacturingDate": "2026-01-10T08:00:00.000Z",
  "expiryDate": "2028-01-10T08:00:00.000Z",
  "status": "ACTIVE",
  "stage": "AT_RETAILER",
  "currentHolderId": "11111111-1111-4111-8111-111111111104",
  "recallReason": null
}
```

---

### `GET /api/v1/batches`

- **Auth:** `at` cookie
- **Required Role:** Any approved user (org-scoped; `ADMIN` all)
- **Params / Body:** Query: `page`, `limit` (≤100), `sort` (`createdAt|updatedAt|expiryDate|batchNumber|status`), `status` (`BatchStatus`), `productId` (UUID), `search` (≤80).
- **Possible Errors:** `401`, `403 ORG_PENDING`, `403 ORG_SUSPENDED`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `GET /api/v1/batches?page=1&limit=20`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "data": [
    {
      "id": "44444444-4444-4444-8444-444444444401",
      "batchNumber": "BATCH-2026-001",
      "productId": "33333333-3333-4333-8333-333333333301",
      "quantity": 5000,
      "manufacturingDate": "2026-01-10T08:00:00.000Z",
      "expiryDate": "2028-01-10T08:00:00.000Z",
      "status": "ACTIVE",
      "stage": "AT_RETAILER",
      "currentHolderId": "11111111-1111-4111-8111-111111111104",
      "recallReason": null,
      "createdAt": "2026-01-10T08:00:00.000Z",
      "updatedAt": "2026-01-18T10:00:00.000Z",
      "product": {
        "id": "33333333-3333-4333-8333-333333333301",
        "productCode": "PRD-APEX0001",
        "name": "Paracetamol 500mg Tablets",
        "manufacturerId": "11111111-1111-4111-8111-111111111101",
        "brand": "ApexRelief"
      },
      "currentHolder": {
        "id": "11111111-1111-4111-8111-111111111104",
        "name": "CareFirst Pharmacy Retail",
        "type": "RETAILER",
        "country": "IN"
      },
      "qrTokens": [
        {
          "id": "66666666-6666-4666-8666-666666666601",
          "status": "ACTIVE",
          "expiresAt": "2028-01-10T08:00:00.000Z",
          "scanCount": 12,
          "lastScanAt": "2026-02-10T10:30:00.000Z"
        }
      ]
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 4,
    "totalPages": 1
  }
}
```

---

### `GET /api/v1/batches/:id`

- **Auth:** `at` cookie
- **Required Role:** Scoped org or `ADMIN`
- **Params / Body:** Path: `id` (UUID). Includes derived `stage` and latest `ACTIVE` `qrTokens[0]` (without signed `payload`; see DIV-06).
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `404 NOT_FOUND`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `GET /api/v1/batches/44444444-4444-4444-8444-444444444401`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "id": "44444444-4444-4444-8444-444444444401",
  "batchNumber": "BATCH-2026-001",
  "productId": "33333333-3333-4333-8333-333333333301",
  "quantity": 5000,
  "manufacturingDate": "2026-01-10T08:00:00.000Z",
  "expiryDate": "2028-01-10T08:00:00.000Z",
  "status": "ACTIVE",
  "stage": "AT_RETAILER",
  "currentHolderId": "11111111-1111-4111-8111-111111111104",
  "recallReason": null
}
```

---

### `PATCH /api/v1/batches/:id`

- **Auth:** `at` cookie + CSRF
- **Required Role:** Owning `MANUFACTURER` (pre-transfer only)
- **Params / Body:** Path: `id` (UUID). Body (optional): `quantity`, `manufacturingDate`, `expiryDate` (`expiryDate > manufacturingDate`). Blocked once any transfer exists.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 CSRF_INVALID`, `404 NOT_FOUND`, `409 CONFLICT`, `409 BATCH_RECALLED`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `PATCH /api/v1/batches/44444444-4444-4444-8444-444444444401`
```json
{
  "quantity": 1500,
  "expiryDate": "2028-06-15T00:00:00.000Z"
}
```

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "id": "44444444-4444-4444-8444-444444444401",
  "batchNumber": "BATCH-2026-001",
  "productId": "33333333-3333-4333-8333-333333333301",
  "quantity": 5000,
  "manufacturingDate": "2026-01-10T08:00:00.000Z",
  "expiryDate": "2028-01-10T08:00:00.000Z",
  "status": "ACTIVE",
  "stage": "AT_RETAILER",
  "currentHolderId": "11111111-1111-4111-8111-111111111104",
  "recallReason": null
}
```

---

### `GET /api/v1/batches/:id/history`

- **Auth:** `at` cookie
- **Required Role:** Scoped org or `ADMIN`
- **Params / Body:** Path: `id` (UUID). Returns `{ batchId, data }` sorted `seq ASC` (no `meta`).
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `404 NOT_FOUND`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `GET /api/v1/batches/44444444-4444-4444-8444-444444444401/history`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "batchId": "44444444-4444-4444-8444-444444444401",
  "data": [
    {
      "id": "88888888-8888-4888-8888-888888888801",
      "batchId": "44444444-4444-4444-8444-444444444401",
      "type": "BATCH_CREATED",
      "actorUserId": "22222222-2222-4222-8222-222222222201",
      "actorOrgId": "11111111-1111-4111-8111-111111111101",
      "fromStatus": null,
      "toStatus": "ACTIVE",
      "locationText": "Pune Manufacturing Plant",
      "latitude": null,
      "longitude": null,
      "metadata": {
        "batchNumber": "BATCH-2026-001",
        "quantity": 5000
      },
      "seq": 1,
      "hash": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90",
      "prevHash": "0000000000000000000000000000000000000000000000000000000000000000",
      "merkleRoot": "a4b8f19c2d6e7f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a",
      "occurredAt": "2026-01-10T09:00:00.000Z",
      "actor": {
        "id": "22222222-2222-4222-8222-222222222201",
        "fullName": "Asha Mehta",
        "role": "MANUFACTURER"
      },
      "actorOrg": {
        "id": "11111111-1111-4111-8111-111111111101",
        "name": "Apex BioPharma Labs",
        "type": "MANUFACTURER",
        "country": "IN"
      },
      "ledgerEntry": {
        "id": "eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01",
        "eventId": "88888888-8888-4888-8888-888888888801",
        "batchId": "44444444-4444-4444-8444-444444444401",
        "payloadHash": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90",
        "leafIndex": 0,
        "anchorId": "77777777-7777-4777-8777-777777777701",
        "createdAt": "2026-01-10T09:00:00.000Z",
        "anchor": {
          "id": "77777777-7777-4777-8777-777777777701",
          "status": "ANCHORED",
          "merkleRoot": "a4b8f19c2d6e7f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a",
          "txHash": "0x5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e",
          "blockNumber": 1001,
          "chainId": 31337,
          "anchoredAt": "2026-01-18T10:05:00.000Z"
        }
      }
    }
  ]
}
```

---

### `GET /api/v1/batches/:id/qr.png`

- **Auth:** `at` cookie
- **Required Role:** Scoped org or `ADMIN`
- **Params / Body:** Path: `id` (UUID). Binary `image/png` (ECC M). Exposes `X-QR-Payload` header.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `404 NOT_FOUND`, `410 QR_REVOKED`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `GET /api/v1/batches/44444444-4444-4444-8444-444444444401/qr.png`

**Response from Prism:** HTTP `200`
```text
<binary response, 0 bytes>
```

---

### `GET /api/v1/batches/:id/qr.svg`

- **Auth:** `at` cookie
- **Required Role:** Scoped org or `ADMIN`
- **Params / Body:** Path: `id` (UUID). `image/svg+xml` (ECC M). Exposes `X-QR-Payload` header.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `404 NOT_FOUND`, `410 QR_REVOKED`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `GET /api/v1/batches/44444444-4444-4444-8444-444444444401/qr.svg`

**Response from Prism:** HTTP `200`
```text
<binary response, 0 bytes>
```

---

### `POST /api/v1/batches/:id/qr/rotate`

- **Auth:** `at` cookie + CSRF
- **Required Role:** Owning `MFG`, current holder *(see DIV-01)*, or `ADMIN`
- **Params / Body:** Path: `id` (UUID). Returns **201** with new active `payload` and `verifyUrl`. Old token becomes `ROTATED`.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 CSRF_INVALID`, `404 NOT_FOUND`, `409 BATCH_RECALLED`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `POST /api/v1/batches/44444444-4444-4444-8444-444444444401/qr/rotate`

**Response from Prism:** HTTP `201` (`application/json`)
```json
{
  "id": "66666666-6666-4666-8666-666666666699",
  "status": "ACTIVE",
  "expiresAt": "2027-12-24T00:00:00.000Z",
  "payload": "eyJ2IjoxLCJ0IjoiTkVXQUNUSVZFUFJUT0tFTjAxIiwiYiI6IjQ0NDQ0NDQ0LTQ0NDQtNDQ0NC04NDQ0LTQ0NDQ0NDQ0NDQwMSIsImUiOjE4Mjk2OTkyMDB9.newSigBase64Url",
  "verifyUrl": "http://localhost:3000/v/eyJ2IjoxLCJ0IjoiTkVXQUNUSVZFUFJUT0tFTjAxIiwiYiI6IjQ0NDQ0NDQ0LTQ0NDQtNDQ0NC04NDQ0LTQ0NDQ0NDQ0NDQwMSIsImUiOjE4Mjk2OTkyMDB9.newSigBase64Url"
}
```

---

### `POST /api/v1/batches/:id/qr/revoke`

- **Auth:** `at` cookie + CSRF
- **Required Role:** Owning `MFG`, current holder *(see DIV-01)*, or `ADMIN`
- **Params / Body:** Path: `id` (UUID). Returns **201** with `{ batchId, revokedCount }`.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 CSRF_INVALID`, `404 NOT_FOUND`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `POST /api/v1/batches/44444444-4444-4444-8444-444444444401/qr/revoke`

**Response from Prism:** HTTP `201` (`application/json`)
```json
{
  "batchId": "44444444-4444-4444-8444-444444444401",
  "revokedCount": 1
}
```

---

### `GET /api/v1/batches/:id/proof`

- **Auth:** `at` cookie
- **Required Role:** Scoped org or `ADMIN`
- **Params / Body:** Path: `id` (UUID). Same handler as `GET /api/v1/ledger/batches/:id/proof`.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `404 NOT_FOUND`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `GET /api/v1/batches/44444444-4444-4444-8444-444444444401/proof`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "batchId": "44444444-4444-4444-8444-444444444401",
  "anchored": true,
  "anchorId": "77777777-7777-4777-8777-777777777701",
  "eventId": "88888888-8888-4888-8888-888888888804",
  "seq": 4,
  "payloadHash": "d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3",
  "leafHash": "0x111122223333444455556666777788889999aaaabbbbccccddddeeeeffff0000",
  "leafIndex": 3,
  "merkleRoot": "0xa4b8f19c2d6e7f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a",
  "proof": [
    "0x9999888877776666555544443333222211110000aaaabbbbccccddddeeeeffff",
    "0xaaaa1111bbbb2222cccc3333dddd4444eeee5555ffff66660000777788889999"
  ],
  "verifiedLocally": true,
  "txHash": "0x5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e",
  "blockNumber": 1001,
  "chainId": 31337,
  "contractAddr": "0x000000000000000000000000000000000000dEaD",
  "polygonScanUrl": null,
  "anchoredAt": "2026-01-18T10:05:00.000Z"
}
```

---

## Custody

### `POST /api/v1/custody/transfers`

- **Auth:** `at` cookie + CSRF
- **Required Role:** Current holder org *(no `@Roles`; policy enforced — see DIV-02)*
- **Params / Body:** Body: `batchId` (UUID), `toOrgId` (UUID), optional `note` (≤500), `locationText` (≤200), `latitude` (−90..90), `longitude` (−180..180). Supports `Idempotency-Key`.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 CSRF_INVALID`, `403 CUSTODY_NOT_HOLDER`, `404 NOT_FOUND`, `409 CONFLICT`, `409 TRANSFER_ALREADY_PENDING`, `409 BATCH_RECALLED`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `POST /api/v1/custody/transfers`
```json
{
  "batchId": "44444444-4444-4444-8444-444444444401",
  "toOrgId": "11111111-1111-4111-8111-111111111102",
  "note": "Dispatched via refrigerated van #12",
  "locationText": "Pune Hub",
  "latitude": 18.5204,
  "longitude": 73.8567
}
```

**Response from Prism:** HTTP `201` (`application/json`)
```json
{
  "transfer": {
    "id": "55555555-5555-4555-8555-555555555501",
    "batchId": "44444444-4444-4444-8444-444444444402",
    "fromOrgId": "11111111-1111-4111-8111-111111111101",
    "toOrgId": "11111111-1111-4111-8111-111111111102",
    "status": "PENDING",
    "initiatedById": "22222222-2222-4222-8222-222222222201",
    "acceptedById": null,
    "note": "Scheduled highway dispatch",
    "expiresAt": "2026-12-27T12:00:00.000Z",
    "createdAt": "2026-12-24T12:00:00.000Z",
    "resolvedAt": null
  },
  "event": {
    "id": "88888888-8888-4888-8888-888888888802",
    "batchId": "44444444-4444-4444-8444-444444444402",
    "type": "TRANSFER_INITIATED",
    "actorUserId": "22222222-2222-4222-8222-222222222201",
    "actorOrgId": "11111111-1111-4111-8111-111111111101",
    "fromStatus": "ACTIVE",
    "toStatus": "IN_TRANSIT",
    "locationText": "Pune Dispatch Bay",
    "latitude": null,
    "longitude": null,
    "metadata": {
      "toOrgId": "11111111-1111-4111-8111-111111111102"
    },
    "seq": 2,
    "hash": "b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1",
    "prevHash": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90",
    "merkleRoot": null,
    "occurredAt": "2026-02-02T07:30:00.000Z"
  }
}
```

---

### `GET /api/v1/custody/transfers`

- **Auth:** `at` cookie
- **Required Role:** Any approved user (`ADMIN` sees all)
- **Params / Body:** Query: `page`, `limit` (≤100), `sort` (`createdAt|expiresAt|resolvedAt|status`), `incoming` (`"true"|"false"`), `status` (`TransferStatus`), `batchId` (UUID).
- **Possible Errors:** `401`, `403 ORG_PENDING`, `403 ORG_SUSPENDED`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `GET /api/v1/custody/transfers?incoming=true&page=1&limit=20`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "data": [
    {
      "id": "55555555-5555-4555-8555-555555555501",
      "batchId": "44444444-4444-4444-8444-444444444402",
      "fromOrgId": "11111111-1111-4111-8111-111111111101",
      "toOrgId": "11111111-1111-4111-8111-111111111102",
      "status": "PENDING",
      "initiatedById": "22222222-2222-4222-8222-222222222201",
      "acceptedById": null,
      "note": "Scheduled highway dispatch",
      "expiresAt": "2026-12-27T12:00:00.000Z",
      "createdAt": "2026-12-24T12:00:00.000Z",
      "resolvedAt": null,
      "batch": {
        "id": "44444444-4444-4444-8444-444444444402",
        "batchNumber": "BATCH-2026-002",
        "status": "IN_TRANSIT",
        "product": {
          "productCode": "PRD-APEX0002",
          "name": "Electrolyte ORS Sachets"
        }
      }
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1
  }
}
```

---

### `POST /api/v1/custody/transfers/:id/accept`

- **Auth:** `at` cookie + CSRF
- **Required Role:** Target org (`toOrgId`)
- **Params / Body:** Path: `id` (UUID). Body (optional): `note`, `locationText`, `latitude`, `longitude`. Live expiry check runs before accepting.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 CSRF_INVALID`, `403 CUSTODY_NOT_TARGET`, `404 NOT_FOUND`, `409 CONFLICT`, `409 BATCH_RECALLED`, `410 TRANSFER_EXPIRED`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `POST /api/v1/custody/transfers/55555555-5555-4555-8555-555555555501/accept`
```json
{
  "note": "Seal intact, temperature logged at 4C",
  "locationText": "Mumbai Depot"
}
```

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "transfer": {
    "id": "55555555-5555-4555-8555-555555555501",
    "batchId": "44444444-4444-4444-8444-444444444402",
    "fromOrgId": "11111111-1111-4111-8111-111111111101",
    "toOrgId": "11111111-1111-4111-8111-111111111102",
    "status": "ACCEPTED",
    "initiatedById": "22222222-2222-4222-8222-222222222201",
    "acceptedById": "22222222-2222-4222-8222-222222222202",
    "note": "Scheduled highway dispatch",
    "expiresAt": "2026-12-27T12:00:00.000Z",
    "createdAt": "2026-12-24T12:00:00.000Z",
    "resolvedAt": null
  },
  "batch": {
    "id": "44444444-4444-4444-8444-444444444401",
    "batchNumber": "BATCH-2026-001",
    "productId": "33333333-3333-4333-8333-333333333301",
    "quantity": 5000,
    "manufacturingDate": "2026-01-10T08:00:00.000Z",
    "expiryDate": "2028-01-10T08:00:00.000Z",
    "status": "ACTIVE",
    "stage": "AT_RETAILER",
    "currentHolderId": "11111111-1111-4111-8111-111111111104",
    "recallReason": null,
    "createdAt": "2026-01-10T08:00:00.000Z",
    "updatedAt": "2026-01-18T10:00:00.000Z",
    "product": {
      "id": "33333333-3333-4333-8333-333333333301",
      "productCode": "PRD-APEX0001",
      "name": "Paracetamol 500mg Tablets",
      "manufacturerId": "11111111-1111-4111-8111-111111111101",
      "brand": "ApexRelief"
    },
    "currentHolder": {
      "id": "11111111-1111-4111-8111-111111111104",
      "name": "CareFirst Pharmacy Retail",
      "type": "RETAILER",
      "country": "IN"
    },
    "qrTokens": [
      {
        "id": "66666666-6666-4666-8666-666666666601",
        "status": "ACTIVE",
        "expiresAt": "2028-01-10T08:00:00.000Z",
        "scanCount": 12,
        "lastScanAt": "2026-02-10T10:30:00.000Z"
      }
    ]
  },
  "event": {
    "id": "88888888-8888-4888-8888-888888888802",
    "batchId": "44444444-4444-4444-8444-444444444402",
    "type": "TRANSFER_ACCEPTED",
    "actorUserId": "22222222-2222-4222-8222-222222222201",
    "actorOrgId": "11111111-1111-4111-8111-111111111101",
    "fromStatus": "ACTIVE",
    "toStatus": "IN_TRANSIT",
    "locationText": "Pune Dispatch Bay",
    "latitude": null,
    "longitude": null,
    "metadata": {
      "toOrgId": "11111111-1111-4111-8111-111111111102"
    },
    "seq": 2,
    "hash": "b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1",
    "prevHash": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90",
    "merkleRoot": null,
    "occurredAt": "2026-02-02T07:30:00.000Z"
  }
}
```

---

### `POST /api/v1/custody/transfers/:id/reject`

- **Auth:** `at` cookie + CSRF
- **Required Role:** Target org (`toOrgId`)
- **Params / Body:** Path: `id` (UUID). Body (optional): `note`, `locationText`, `latitude`, `longitude`.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 CSRF_INVALID`, `403 CUSTODY_NOT_TARGET`, `404 NOT_FOUND`, `409 CONFLICT`, `409 BATCH_RECALLED`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `POST /api/v1/custody/transfers/55555555-5555-4555-8555-555555555501/reject`
```json
{
  "note": "Outer carton seal damaged",
  "locationText": "Mumbai Depot"
}
```

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "transfer": {
    "id": "55555555-5555-4555-8555-555555555501",
    "batchId": "44444444-4444-4444-8444-444444444402",
    "fromOrgId": "11111111-1111-4111-8111-111111111101",
    "toOrgId": "11111111-1111-4111-8111-111111111102",
    "status": "REJECTED",
    "initiatedById": "22222222-2222-4222-8222-222222222201",
    "acceptedById": null,
    "note": "Scheduled highway dispatch",
    "expiresAt": "2026-12-27T12:00:00.000Z",
    "createdAt": "2026-12-24T12:00:00.000Z",
    "resolvedAt": null
  },
  "batch": {
    "id": "44444444-4444-4444-8444-444444444401",
    "batchNumber": "BATCH-2026-001",
    "productId": "33333333-3333-4333-8333-333333333301",
    "quantity": 5000,
    "manufacturingDate": "2026-01-10T08:00:00.000Z",
    "expiryDate": "2028-01-10T08:00:00.000Z",
    "status": "ACTIVE",
    "stage": "AT_RETAILER",
    "currentHolderId": "11111111-1111-4111-8111-111111111104",
    "recallReason": null,
    "createdAt": "2026-01-10T08:00:00.000Z",
    "updatedAt": "2026-01-18T10:00:00.000Z",
    "product": {
      "id": "33333333-3333-4333-8333-333333333301",
      "productCode": "PRD-APEX0001",
      "name": "Paracetamol 500mg Tablets",
      "manufacturerId": "11111111-1111-4111-8111-111111111101",
      "brand": "ApexRelief"
    },
    "currentHolder": {
      "id": "11111111-1111-4111-8111-111111111104",
      "name": "CareFirst Pharmacy Retail",
      "type": "RETAILER",
      "country": "IN"
    },
    "qrTokens": [
      {
        "id": "66666666-6666-4666-8666-666666666601",
        "status": "ACTIVE",
        "expiresAt": "2028-01-10T08:00:00.000Z",
        "scanCount": 12,
        "lastScanAt": "2026-02-10T10:30:00.000Z"
      }
    ]
  },
  "event": {
    "id": "88888888-8888-4888-8888-888888888802",
    "batchId": "44444444-4444-4444-8444-444444444402",
    "type": "TRANSFER_REJECTED",
    "actorUserId": "22222222-2222-4222-8222-222222222201",
    "actorOrgId": "11111111-1111-4111-8111-111111111101",
    "fromStatus": "ACTIVE",
    "toStatus": "IN_TRANSIT",
    "locationText": "Pune Dispatch Bay",
    "latitude": null,
    "longitude": null,
    "metadata": {
      "toOrgId": "11111111-1111-4111-8111-111111111102"
    },
    "seq": 2,
    "hash": "b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1",
    "prevHash": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90",
    "merkleRoot": null,
    "occurredAt": "2026-02-02T07:30:00.000Z"
  }
}
```

---

### `POST /api/v1/custody/transfers/:id/cancel`

- **Auth:** `at` cookie + CSRF
- **Required Role:** Initiating org (`fromOrgId`)
- **Params / Body:** Path: `id` (UUID). Body (optional): `note`, `locationText`, `latitude`, `longitude`.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 CSRF_INVALID`, `403 CUSTODY_NOT_HOLDER`, `404 NOT_FOUND`, `409 CONFLICT`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `POST /api/v1/custody/transfers/55555555-5555-4555-8555-555555555501/cancel`
```json
{
  "note": "Dispatch rescheduled"
}
```

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "transfer": {
    "id": "55555555-5555-4555-8555-555555555501",
    "batchId": "44444444-4444-4444-8444-444444444402",
    "fromOrgId": "11111111-1111-4111-8111-111111111101",
    "toOrgId": "11111111-1111-4111-8111-111111111102",
    "status": "CANCELLED",
    "initiatedById": "22222222-2222-4222-8222-222222222201",
    "acceptedById": null,
    "note": "Scheduled highway dispatch",
    "expiresAt": "2026-12-27T12:00:00.000Z",
    "createdAt": "2026-12-24T12:00:00.000Z",
    "resolvedAt": null
  },
  "batch": {
    "id": "44444444-4444-4444-8444-444444444401",
    "batchNumber": "BATCH-2026-001",
    "productId": "33333333-3333-4333-8333-333333333301",
    "quantity": 5000,
    "manufacturingDate": "2026-01-10T08:00:00.000Z",
    "expiryDate": "2028-01-10T08:00:00.000Z",
    "status": "ACTIVE",
    "stage": "AT_RETAILER",
    "currentHolderId": "11111111-1111-4111-8111-111111111104",
    "recallReason": null,
    "createdAt": "2026-01-10T08:00:00.000Z",
    "updatedAt": "2026-01-18T10:00:00.000Z",
    "product": {
      "id": "33333333-3333-4333-8333-333333333301",
      "productCode": "PRD-APEX0001",
      "name": "Paracetamol 500mg Tablets",
      "manufacturerId": "11111111-1111-4111-8111-111111111101",
      "brand": "ApexRelief"
    },
    "currentHolder": {
      "id": "11111111-1111-4111-8111-111111111104",
      "name": "CareFirst Pharmacy Retail",
      "type": "RETAILER",
      "country": "IN"
    },
    "qrTokens": [
      {
        "id": "66666666-6666-4666-8666-666666666601",
        "status": "ACTIVE",
        "expiresAt": "2028-01-10T08:00:00.000Z",
        "scanCount": 12,
        "lastScanAt": "2026-02-10T10:30:00.000Z"
      }
    ]
  },
  "event": {
    "id": "88888888-8888-4888-8888-888888888802",
    "batchId": "44444444-4444-4444-8444-444444444402",
    "type": "TRANSFER_CANCELLED",
    "actorUserId": "22222222-2222-4222-8222-222222222201",
    "actorOrgId": "11111111-1111-4111-8111-111111111101",
    "fromStatus": "ACTIVE",
    "toStatus": "IN_TRANSIT",
    "locationText": "Pune Dispatch Bay",
    "latitude": null,
    "longitude": null,
    "metadata": {
      "toOrgId": "11111111-1111-4111-8111-111111111102"
    },
    "seq": 2,
    "hash": "b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1",
    "prevHash": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90",
    "merkleRoot": null,
    "occurredAt": "2026-02-02T07:30:00.000Z"
  }
}
```

---

### `POST /api/v1/custody/batches/:id/sell`

- **Auth:** `at` cookie + CSRF
- **Required Role:** `RETAILER` holding `ACTIVE` batch
- **Params / Body:** Path: `id` (UUID). Body (optional): `locationText`, `latitude`, `longitude`, `note`. Records `buyerActor: "CUSTOMER"`.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 CSRF_INVALID`, `403 CUSTODY_NOT_HOLDER`, `404 NOT_FOUND`, `409 CONFLICT`, `409 BATCH_RECALLED`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `POST /api/v1/custody/batches/44444444-4444-4444-8444-444444444401/sell`
```json
{
  "locationText": "CityCare Pharmacy, Bandra",
  "note": "Counter sale to end consumer"
}
```

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "batch": {
    "id": "44444444-4444-4444-8444-444444444401",
    "batchNumber": "BATCH-2026-001",
    "productId": "33333333-3333-4333-8333-333333333301",
    "quantity": 5000,
    "manufacturingDate": "2026-01-10T08:00:00.000Z",
    "expiryDate": "2028-01-10T08:00:00.000Z",
    "status": "SOLD",
    "stage": "AT_RETAILER",
    "currentHolderId": "11111111-1111-4111-8111-111111111104",
    "recallReason": null,
    "createdAt": "2026-01-10T08:00:00.000Z",
    "updatedAt": "2026-01-18T10:00:00.000Z",
    "product": {
      "id": "33333333-3333-4333-8333-333333333301",
      "productCode": "PRD-APEX0001",
      "name": "Paracetamol 500mg Tablets",
      "manufacturerId": "11111111-1111-4111-8111-111111111101",
      "brand": "ApexRelief"
    },
    "currentHolder": {
      "id": "11111111-1111-4111-8111-111111111104",
      "name": "CareFirst Pharmacy Retail",
      "type": "RETAILER",
      "country": "IN"
    },
    "qrTokens": [
      {
        "id": "66666666-6666-4666-8666-666666666601",
        "status": "ACTIVE",
        "expiresAt": "2028-01-10T08:00:00.000Z",
        "scanCount": 12,
        "lastScanAt": "2026-02-10T10:30:00.000Z"
      }
    ]
  },
  "event": {
    "id": "88888888-8888-4888-8888-888888888802",
    "batchId": "44444444-4444-4444-8444-444444444402",
    "type": "SOLD",
    "actorUserId": "22222222-2222-4222-8222-222222222201",
    "actorOrgId": "11111111-1111-4111-8111-111111111101",
    "fromStatus": "ACTIVE",
    "toStatus": "SOLD",
    "locationText": "Pune Dispatch Bay",
    "latitude": null,
    "longitude": null,
    "metadata": {
      "buyerActor": "CUSTOMER",
      "note": "Counter sale"
    },
    "seq": 2,
    "hash": "b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1",
    "prevHash": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90",
    "merkleRoot": null,
    "occurredAt": "2026-02-02T07:30:00.000Z"
  }
}
```

---

### `POST /api/v1/custody/batches/:id/recall`

- **Auth:** `at` cookie + CSRF
- **Required Role:** `ADMIN`
- **Params / Body:** Path: `id` (UUID). Body: `reason` (5–500), optional `locationText` (≤200). Cancels pending transfer & revokes all active QRs.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 CSRF_INVALID`, `404 NOT_FOUND`, `409 CONFLICT`, `409 BATCH_RECALLED`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `POST /api/v1/custody/batches/44444444-4444-4444-8444-444444444401/recall`
```json
{
  "reason": "Quality deviation detected during stability testing",
  "locationText": "Regulatory QA Desk"
}
```

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "batch": {
    "id": "44444444-4444-4444-8444-444444444401",
    "batchNumber": "BATCH-2026-001",
    "productId": "33333333-3333-4333-8333-333333333301",
    "quantity": 5000,
    "manufacturingDate": "2026-01-10T08:00:00.000Z",
    "expiryDate": "2028-01-10T08:00:00.000Z",
    "status": "RECALLED",
    "stage": "AT_RETAILER",
    "currentHolderId": "11111111-1111-4111-8111-111111111104",
    "recallReason": "Quality deviation detected during stability testing",
    "createdAt": "2026-01-10T08:00:00.000Z",
    "updatedAt": "2026-01-18T10:00:00.000Z",
    "product": {
      "id": "33333333-3333-4333-8333-333333333301",
      "productCode": "PRD-APEX0001",
      "name": "Paracetamol 500mg Tablets",
      "manufacturerId": "11111111-1111-4111-8111-111111111101",
      "brand": "ApexRelief"
    },
    "currentHolder": {
      "id": "11111111-1111-4111-8111-111111111104",
      "name": "CareFirst Pharmacy Retail",
      "type": "RETAILER",
      "country": "IN"
    },
    "qrTokens": [
      {
        "id": "66666666-6666-4666-8666-666666666601",
        "status": "ACTIVE",
        "expiresAt": "2028-01-10T08:00:00.000Z",
        "scanCount": 12,
        "lastScanAt": "2026-02-10T10:30:00.000Z"
      }
    ]
  },
  "event": {
    "id": "88888888-8888-4888-8888-888888888802",
    "batchId": "44444444-4444-4444-8444-444444444402",
    "type": "RECALLED",
    "actorUserId": "22222222-2222-4222-8222-222222222201",
    "actorOrgId": "11111111-1111-4111-8111-111111111101",
    "fromStatus": "ACTIVE",
    "toStatus": "RECALLED",
    "locationText": "Pune Dispatch Bay",
    "latitude": null,
    "longitude": null,
    "metadata": {
      "toOrgId": "11111111-1111-4111-8111-111111111102"
    },
    "seq": 2,
    "hash": "b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1",
    "prevHash": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90",
    "merkleRoot": null,
    "occurredAt": "2026-02-02T07:30:00.000Z"
  },
  "revokedQrCount": 1
}
```

---

### `POST /api/v1/custody/batches/:id/events`

- **Auth:** `at` cookie + CSRF
- **Required Role:** Current holder org (non-terminal)
- **Params / Body:** Path: `id` (UUID). Body: `type` (`SHIPPED|RECEIVED|STORED|LISTED_FOR_SALE`), optional `note`, `locationText`, `latitude`, `longitude`.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `403 CSRF_INVALID`, `403 CUSTODY_NOT_HOLDER`, `404 NOT_FOUND`, `409 CONFLICT`, `409 BATCH_RECALLED`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `POST /api/v1/custody/batches/44444444-4444-4444-8444-444444444401/events`
```json
{
  "type": "STORED",
  "locationText": "Cold room B2",
  "note": "Stored at 4C"
}
```

**Response from Prism:** HTTP `201` (`application/json`)
```json
{
  "event": {
    "id": "88888888-8888-4888-8888-888888888802",
    "batchId": "44444444-4444-4444-8444-444444444402",
    "type": "STORED",
    "actorUserId": "22222222-2222-4222-8222-222222222201",
    "actorOrgId": "11111111-1111-4111-8111-111111111101",
    "fromStatus": "ACTIVE",
    "toStatus": "IN_TRANSIT",
    "locationText": "Pune Dispatch Bay",
    "latitude": null,
    "longitude": null,
    "metadata": {
      "toOrgId": "11111111-1111-4111-8111-111111111102"
    },
    "seq": 2,
    "hash": "b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1",
    "prevHash": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90",
    "merkleRoot": null,
    "occurredAt": "2026-02-02T07:30:00.000Z"
  }
}
```

---

### `GET /api/v1/custody/events`

- **Auth:** `at` cookie
- **Required Role:** Scoped org or `ADMIN`
- **Params / Body:** Query: `page`, `limit` (≤100), `batchId` (UUID). Ordered `occurredAt DESC, seq DESC`.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `404 NOT_FOUND`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `GET /api/v1/custody/events?batchId=44444444-4444-4444-8444-444444444401&page=1&limit=20`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "data": [
    {
      "id": "88888888-8888-4888-8888-888888888802",
      "batchId": "44444444-4444-4444-8444-444444444402",
      "type": "TRANSFER_INITIATED",
      "actorUserId": "22222222-2222-4222-8222-222222222201",
      "actorOrgId": "11111111-1111-4111-8111-111111111101",
      "fromStatus": "ACTIVE",
      "toStatus": "IN_TRANSIT",
      "locationText": "Pune Dispatch Bay",
      "latitude": null,
      "longitude": null,
      "metadata": {
        "toOrgId": "11111111-1111-4111-8111-111111111102"
      },
      "seq": 2,
      "hash": "b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1",
      "prevHash": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90",
      "merkleRoot": null,
      "occurredAt": "2026-02-02T07:30:00.000Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 4,
    "totalPages": 1
  }
}
```

---

## Ledger

### `GET /api/v1/ledger/events`

- **Auth:** `at` cookie
- **Required Role:** Scoped org or `ADMIN`
- **Params / Body:** Query: `page`, `limit` (≤100), `batchId` (UUID). Ordered `createdAt DESC, id DESC`.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `404 NOT_FOUND`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `GET /api/v1/ledger/events?batchId=44444444-4444-4444-8444-444444444401&page=1&limit=20`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "data": [
    {
      "id": "eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01",
      "eventId": "88888888-8888-4888-8888-888888888801",
      "batchId": "44444444-4444-4444-8444-444444444401",
      "payloadHash": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90",
      "leafIndex": 0,
      "anchorId": "77777777-7777-4777-8777-777777777701",
      "createdAt": "2026-01-10T09:00:00.000Z",
      "event": {
        "id": "88888888-8888-4888-8888-888888888801",
        "type": "BATCH_CREATED",
        "seq": 1,
        "prevHash": "0000000000000000000000000000000000000000000000000000000000000000",
        "hash": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90",
        "merkleRoot": "a4b8f19c2d6e7f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a",
        "occurredAt": "2026-01-10T09:00:00.000Z",
        "actorOrgId": "11111111-1111-4111-8111-111111111101"
      },
      "anchor": {
        "id": "77777777-7777-4777-8777-777777777701",
        "status": "ANCHORED",
        "merkleRoot": "a4b8f19c2d6e7f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a",
        "txHash": "0x5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e",
        "blockNumber": 1001,
        "chainId": 31337,
        "anchoredAt": "2026-01-18T10:05:00.000Z"
      }
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 4,
    "totalPages": 1
  }
}
```

---

### `GET /api/v1/ledger/batches/:id/verify`

- **Auth:** `at` cookie
- **Required Role:** Scoped org or `ADMIN`
- **Params / Body:** Path: `id` (UUID). Note: Prism mock synthesizes optional `brokenAtSeq`/`reason` alongside `valid: true`; live API omits them when valid.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `404 NOT_FOUND`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `GET /api/v1/ledger/batches/44444444-4444-4444-8444-444444444401/verify`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "valid": true,
  "checkedEvents": 4,
  "brokenAtSeq": 0,
  "reason": "string"
}
```

---

### `GET /api/v1/ledger/batches/:id/proof`

- **Auth:** `at` cookie
- **Required Role:** Scoped org or `ADMIN`
- **Params / Body:** Path: `id` (UUID). Returns `anchored: false` with `proof: []` if unanchored.
- **Possible Errors:** `401`, `403 FORBIDDEN_ROLE`, `404 NOT_FOUND`, `422 VALIDATION_FAILED`

**Request (sent to Prism):** `GET /api/v1/ledger/batches/44444444-4444-4444-8444-444444444401/proof`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "batchId": "44444444-4444-4444-8444-444444444401",
  "anchored": true,
  "anchorId": "77777777-7777-4777-8777-777777777701",
  "eventId": "88888888-8888-4888-8888-888888888804",
  "seq": 4,
  "payloadHash": "d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3",
  "leafHash": "0x111122223333444455556666777788889999aaaabbbbccccddddeeeeffff0000",
  "leafIndex": 3,
  "merkleRoot": "0xa4b8f19c2d6e7f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a",
  "proof": [
    "0x9999888877776666555544443333222211110000aaaabbbbccccddddeeeeffff",
    "0xaaaa1111bbbb2222cccc3333dddd4444eeee5555ffff66660000777788889999"
  ],
  "verifiedLocally": true,
  "txHash": "0x5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e",
  "blockNumber": 1001,
  "chainId": 31337,
  "contractAddr": "0x000000000000000000000000000000000000dEaD",
  "polygonScanUrl": null,
  "anchoredAt": "2026-01-18T10:05:00.000Z"
}
```

---

## Public Verification

### `GET /api/v1/public/verify/:payload`

- **Auth:** Public (no cookies, no CSRF)
- **Required Role:** Anonymous (`CUSTOMER`)
- **Params / Body:** Path: `payload` (URL-encoded signed QR payload). **Always returns `200` on invalid tokens** — branch on `authentic`. Note: Prism mock synthesizes optional `reason` alongside `authentic: true`; live API returns `reason: null` when `authentic: true`.
- **Possible Errors:** `429 RATE_LIMITED` (30/min/IP), `500 INTERNAL`

**Request (sent to Prism):** `GET /api/v1/public/verify/eyJ2IjoxLCJ0IjoiU0VFREFDVElWRVFSUEFZTE9BRDEiLCJiIjoiNDQ0NDQ0NDQtNDQ0NC00NDQ0LTg0NDQtNDQ0NDQ0NDQ0NDAxIiwiZSI6MTgzMTExMzYwMH0.sampleSig`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "authentic": true,
  "reason": "UNKNOWN_TOKEN",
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
    },
    {
      "type": "TRANSFER_ACCEPTED",
      "orgType": "DISTRIBUTOR",
      "orgName": "SwiftMed Distribution Pvt Ltd",
      "locationText": "Mumbai Logistics Hub",
      "occurredAt": "2026-01-12T11:30:00.000Z"
    },
    {
      "type": "TRANSFER_ACCEPTED",
      "orgType": "WAREHOUSE",
      "orgName": "Central ColdChain Warehouse",
      "locationText": "Bengaluru Cold Storage",
      "occurredAt": "2026-01-15T14:15:00.000Z"
    },
    {
      "type": "TRANSFER_ACCEPTED",
      "orgType": "RETAILER",
      "orgName": "CareFirst Pharmacy Retail",
      "locationText": "Chennai Flagship Pharmacy",
      "occurredAt": "2026-01-18T10:00:00.000Z"
    }
  ],
  "anchored": {
    "merkleRoot": "0xa4b8f19c2d6e7f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a",
    "txHash": "0x5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e",
    "polygonScanUrl": null
  },
  "scans": 13
}
```

---

### `GET /api/v1/public/health`

- **Auth:** Public
- **Required Role:** Anonymous
- **Params / Body:** None.
- **Possible Errors:** `429 RATE_LIMITED` (30/min/IP)

**Request (sent to Prism):** `GET /api/v1/public/health`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "status": "ok",
  "timestamp": "2026-12-24T08:30:00.000Z"
}
```

---

## Health

### `GET /api/v1/health`

- **Auth:** Public
- **Required Role:** Anonymous / Ops
- **Params / Body:** None.
- **Possible Errors:** None

**Request (sent to Prism):** `GET /api/v1/health`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "status": "ok",
  "service": "supply-chain-api",
  "uptimeSeconds": 1842,
  "timestamp": "2026-12-24T08:30:00.000Z"
}
```

---

### `GET /api/v1/health/ready`

- **Auth:** Public
- **Required Role:** Anonymous / Ops
- **Params / Body:** None. Returns `200` when DB up, `503` when DB down.
- **Possible Errors:** `503` (`status: "not_ready"`)

**Request (sent to Prism):** `GET /api/v1/health/ready`

**Response from Prism:** HTTP `200` (`application/json`)
```json
{
  "status": "ready",
  "database": "up",
  "databaseError": null,
  "chainMode": "mock",
  "workflowMode": "linear",
  "timestamp": "2026-12-24T08:30:00.000Z"
}
```

---

