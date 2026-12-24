# Frontend Integration Guide

**Audience:** Frontend developer (`apps/web`)  
**API Base URL (local):** `http://localhost:4000/api/v1`  
**Mock Server (Prism):** `http://localhost:4010/api/v1` (`npm run api:mock`)  
**Generated Client:** [packages/contracts/client.ts](../packages/contracts/client.ts)

---

## 1. Cookies & Credentials

Always send requests with `credentials: 'include'`.

| Cookie | HttpOnly | SameSite | Path | Purpose |
| --- | --- | --- | --- | --- |
| `at` | `true` | `Lax` | `/` | 15-minute JWT access token |
| `rt` | `true` | `Lax` | `/api/v1/auth` | 7-day rotating refresh token |
| `csrf` | `false` | `Lax` | `/` | Double-submit CSRF token readable by JS |

In production (`NODE_ENV=production`), all three cookies set `Secure` and `Domain=${COOKIE_DOMAIN}`.

## 2. Double-Submit CSRF Header

Every **non-public mutating request** (`POST`, `PUT`, `PATCH`, `DELETE`) — including `/auth/refresh`, `/auth/logout`, and `/auth/logout-all` — must include:

```http
X-CSRF-Token: <value of the "csrf" cookie>
```

Exempt entrypoints (no session yet):
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/password/forgot`
- `POST /api/v1/auth/password/reset`

Login, register, refresh, and `GET /api/v1/auth/me` also return `csrfToken` in the JSON body for SSR or cross-subdomain convenience.

## 3. Refresh Flow & 401-Retry-Once

1. When an API call returns `401`, check that you have not already retried this request and that the path is not `/auth/login`, `/auth/refresh`, or `/public/*`.
2. Deduplicate concurrent refresh calls with a single shared promise.
3. Call `POST /api/v1/auth/refresh` with `credentials: 'include'` and `X-CSRF-Token`.
4. If refresh returns `200`, the browser automatically receives rotated `at`, `rt`, and `csrf` cookies. Retry the original request **once** (reading the updated `csrf` cookie for mutating retries).
5. If refresh fails (`401 AUTH_REFRESH_REUSED` or `AUTH_TOKEN_EXPIRED`), redirect the user to the login screen and clear client auth state.

## 4. Using the Generated Typed Client

```ts
import { createSupplyChainClient, ApiClientError } from '@supply-chain/contracts/client';

export const api = createSupplyChainClient({
  baseUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000',
});

// Login sets at, rt, and csrf cookies automatically
await api.auth.login({
  email: 'manufacturer@supplychain.local',
  password: 'ChangeMe12345!',
});

// Subsequent calls include credentials + X-CSRF-Token + single-flight 401 refresh
try {
  const products = await api.products.list({ page: 1, limit: 20 });
  console.log(products);
} catch (err) {
  if (err instanceof ApiClientError) {
    console.error(err.status, err.body);
  }
}
```

To regenerate the OpenAPI schema, types, and client after API changes:

```bash
npm run openapi:gen && npm run contracts:gen
```

## 5. Pending Organization UX

Self-registered organizations start with `status: "PENDING"` and receive `403 ORG_PENDING` everywhere except:
- `GET /api/v1/auth/me`
- `POST /api/v1/auth/password/change`
- `POST /api/v1/auth/logout`
- `POST /api/v1/auth/logout-all`
- `GET /api/v1/organizations/me`
- `PATCH /api/v1/organizations/me`

Render an "Awaiting administrator approval" screen when `user.organization.status === 'PENDING'`.

## 6. QR Public Verification Route

QR codes encode `${PUBLIC_BASE_URL}/v/{signedPayload}`. Your frontend route `/v/[payload]` should call:

```http
GET /api/v1/public/verify/{payload}
```

No cookies or auth headers are needed. The endpoint always returns HTTP `200`:
- `authentic: true` → render green verification card with `product`, `batch`, `manufacturer`, `journey`, `anchored`, and `scans`.
- `authentic: false` → render negative warning card mapped to `reason` (`UNKNOWN_TOKEN`, `BAD_SIGNATURE`, `EXPIRED`, `REVOKED`, `RECALLED`, `BAD_VERSION`).

## 7. Running the Mock Server

```bash
npm run api:mock
```

Starts Stoplight Prism on `http://localhost:4010` backed directly by `apps/api/openapi.json`.
