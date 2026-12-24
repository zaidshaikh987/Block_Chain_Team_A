# 01 — Auth, Session Lifecycle & Org Status Branches

Source of truth:
- [auth.controller.ts](../../apps/api/src/modules/auth/auth.controller.ts)
- [auth.service.ts](../../apps/api/src/modules/auth/auth.service.ts)
- [jwt-auth.guard.ts](../../apps/api/src/common/guards/jwt-auth.guard.ts)
- [csrf.guard.ts](../../apps/api/src/common/guards/csrf.guard.ts)
- [packages/contracts/client.ts](../../packages/contracts/client.ts)

---

## 1. Session Lifecycle State Diagram

```mermaid
stateDiagram-v2
  [*] --> Anonymous
  Anonymous --> Authenticated: POST /auth/login or /auth/register (200/201)
  Anonymous --> SuspendedBlocked: POST /auth/login (403 ORG_SUSPENDED)
  Authenticated --> PendingGate: user.organization.status === 'PENDING'
  Authenticated --> SuspendedBlocked: 403 ORG_SUSPENDED (live DB check)
  PendingGate --> Authenticated: Admin approves org (refetch GET /auth/me)
  PendingGate --> Anonymous: POST /auth/logout or /auth/logout-all
  Authenticated --> Refreshing: Any non-auth API call returns 401
  Refreshing --> Authenticated: POST /auth/refresh returns 200 (retry original once)
  Refreshing --> Expired: Refresh returns 401 (AUTH_REFRESH_REUSED / AUTH_TOKEN_EXPIRED)
  Expired --> Anonymous: Hard logout, clear UI state, redirect /login
  Authenticated --> Anonymous: POST /auth/logout or /auth/logout-all (200)
```

---

## 2. Exact Cookies

| Cookie | `httpOnly` | `sameSite` | `path` | `maxAge` (env default) | `secure` & `domain` |
| --- | --- | --- | --- | --- | --- |
| `at` | `true` | `lax` | `/` | `JWT_ACCESS_TTL` (`900` s / 15 min) | Only when `NODE_ENV=production` (`domain: COOKIE_DOMAIN`) |
| `rt` | `true` | `lax` | `/api/v1/auth` | `JWT_REFRESH_TTL` (`604800` s / 7 d) | Only when `NODE_ENV=production` (`domain: COOKIE_DOMAIN`) |
| `csrf` | `false` | `lax` | `/` | `JWT_REFRESH_TTL` (`604800` s / 7 d) | Only when `NODE_ENV=production` (`domain: COOKIE_DOMAIN`) |

Additional notes:
- `JwtAuthGuard` reads `at` from the cookie first, with an `Authorization: Bearer <token>` fallback intended for CLI/API tooling (browsers should rely on cookies only with `credentials: 'include'`).
- On `GET /api/v1/auth/me`, if the `csrf` cookie is absent, the API automatically mints and sets a new `csrf` cookie and returns `{ ...user, csrfToken }`.
- `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, and `POST /auth/password/change` also return `csrfToken` in JSON for convenience.

---

## 3. Double-Submit CSRF Rules

- Every non-public mutating request (`POST`, `PUT`, `PATCH`, `DELETE`) must send:
  ```http
  X-CSRF-Token: <value of the "csrf" cookie>
  ```
- Comparison is timing-safe (`timingSafeEqualStrings`). Missing or mismatched token returns `403 CSRF_INVALID`.
- Explicitly exempt (`@Public()` + `@SkipCsrf()`):
  - `POST /api/v1/auth/login`
  - `POST /api/v1/auth/register`
  - `POST /api/v1/auth/password/forgot`
  - `POST /api/v1/auth/password/reset`
- **Important divergence (`POST /api/v1/auth/refresh`):** `auth.controller.ts` marks `refresh` with `@Public()`, and `CsrfGuard` currently returns `true` for all `@Public()` routes. So the backend does **not** currently reject missing `X-CSRF-Token` on `/auth/refresh` — however, **`client.ts` still sends `X-CSRF-Token` on `/auth/refresh`, and the frontend should keep doing so** so nothing breaks when the guard is tightened. See [DIVERGENCES.md](./DIVERGENCES.md#div-03).

---

## 4. Single-Flight Refresh & Retry-Once on `401`

`packages/contracts/client.ts` already implements single-flight refresh:

1. If any request returns `401`, and:
   - it has **not** already been retried (`!retried`),
   - `skipAuthRefresh` is false,
   - path is not `/api/v1/auth/login`, `/api/v1/auth/refresh`, or `/api/v1/public/*`,
2. Share one `refreshInFlight` promise across concurrent failing requests so only a single `POST /api/v1/auth/refresh` executes.
3. Because refresh tokens **rotate inside a `familyId`**, never fire two parallel refresh calls manually — reusing a just-rotated `rt` triggers `401 AUTH_REFRESH_REUSED` and revokes the entire session family!
4. If refresh succeeds (`200`), replay the original request **once** (re-reading the updated `csrf` cookie for mutating requests).
5. **Hard logout on second `401`:** `client.ts` throws `ApiClientError` (`status: 401`) if refresh fails **or** if the retried request returns `401` again. Your global API error handler must catch that, clear client auth state (React Query/Zustand/context), and redirect to `/login`.

---

## 5. Password Rules & Auth Rate Limits

From `apps/api/src/modules/auth/dto/auth.dto.ts` (`passwordSchema`):
- Length: `12`–`128` characters
- Must include at least one uppercase letter (`[A-Z]`), one lowercase letter (`[a-z]`), and one digit (`[0-9]`)
- Must not match the common password denylist (`isCommonPassword`, including stripping trailing digits/symbols)

Exact rate limits in code:
- `POST /api/v1/auth/login`: `5` requests / `60s` / IP (`@Throttle`)
- `POST /api/v1/auth/register`: `3` requests / `1h` / IP (`@Throttle`)
- `POST /api/v1/auth/password/forgot`: `10` requests / `1h` / IP (`@Throttle`) **plus** `3` requests / `1h` / email in `AuthService` (in-memory per process)
- Global default for authenticated routes: `120` requests / `60s` / IP (`ThrottlerModule`)
- Public verification routes (`/api/v1/public/*`): `30` requests / `60s` / IP

---

## 6. Two Distinct Org-Status UI Branches

`JwtAuthGuard` queries PostgreSQL on **every** authenticated request, so status transitions take effect immediately (no waiting for JWT expiry).

### Branch A: `ORG_PENDING` (`organization.status === 'PENDING'`)
- The user **can** register and log in successfully (`200`/`201`).
- Show a dedicated **"Awaiting Administrator Approval"** waiting screen at `/pending-approval`.
- Exact routes decorated with `@AllowPending()` (everything else returns `403 ORG_PENDING`):
  1. `GET /api/v1/auth/me`
  2. `POST /api/v1/auth/logout`
  3. `POST /api/v1/auth/logout-all`
  4. `POST /api/v1/auth/password/change`
  5. `GET /api/v1/organizations/me`
  6. `PATCH /api/v1/organizations/me` (user may still correct org name/phone/address/country while waiting)
- Provide a "Check approval status" button that calls `GET /api/v1/auth/me` and navigates to the role dashboard once `user.organization.status === 'APPROVED'`.

### Branch B: `ORG_SUSPENDED` (`organization.status === 'SUSPENDED'`)
- `POST /api/v1/auth/login` immediately returns `403 ORG_SUSPENDED` (no cookies issued).
- `POST /api/v1/auth/refresh` immediately returns `403 ORG_SUSPENDED`.
- Every authenticated route (including `GET /api/v1/auth/me` and `POST /api/v1/auth/logout`!) immediately returns `403 ORG_SUSPENDED`.
- Show a **"Your organization has been suspended — contact your administrator"** screen at `/suspended`. Note that calling `POST /auth/logout` will also return `403 ORG_SUSPENDED`, so clear local client state and redirect to `/login` when the user clicks "Sign out" (existing refresh tokens were already revoked server-side when the org was suspended).

---

## 7. `ADMIN` Account Shape

- `ADMIN` has `role: 'ADMIN'`, `organizationId: null`, and `organization: null`.
- Never render organization-scoped navigation items ("My Organization", "Edit Organization Profile", org-specific transfer inbox) for `ADMIN`.
- Calling `GET /api/v1/organizations/me` or `PATCH /api/v1/organizations/me` as `ADMIN` returns `404 NOT_FOUND` (`"Administrator accounts are not associated with an organization"`).
