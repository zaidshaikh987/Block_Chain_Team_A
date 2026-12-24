# 05 — Role Navigation & Action Matrix

**Legend:**
- **Visible** — nav item / action shown and enabled.
- **Hidden** — nav item / action must NOT be rendered.
- **Disabled (reason)** — visible only as context with tooltip/copy explaining why it cannot be clicked.

> **Important:** UI visibility mirrors intended product workflow, while backend enforcement always wins. Rows marked **⚠ Divergence** indicate where the backend API currently permits a broader role than the UX specification recommends; see [DIVERGENCES.md](./DIVERGENCES.md).

---

## 1. Navigation & Screen Access Matrix (5 Roles + Anonymous)

| Screen / Action | `ANONYMOUS` | `MANUFACTURER` | `DISTRIBUTOR` | `WAREHOUSE` | `RETAILER` | `ADMIN` |
| --- | --- | --- | --- | --- | --- | --- |
| Login / Register / Forgot / Reset | Visible | Hidden (redirect dashboard) | Hidden | Hidden | Hidden | Hidden |
| Public Verify (`/v/[payload]`) | Visible | Visible | Visible | Visible | Visible | Visible |
| Pending Approval (`/pending-approval`) | Hidden | Visible *only* if `ORG_PENDING` | Visible *only* if `ORG_PENDING` | Visible *only* if `ORG_PENDING` | Visible *only* if `ORG_PENDING` | Hidden |
| My Organization (`/settings/org`) | Hidden | Visible | Visible | Visible | Visible | **Hidden** (`ADMIN` has no org; API returns `404`) |
| Admin Org Queue (`/admin/organizations`) | Hidden | Hidden | Hidden | Hidden | Hidden | Visible |
| Admin User Management (`/admin/users`) | Hidden | Hidden | Hidden | Hidden | Hidden | Visible *(uses `GET /organizations/:id` until global list added)* |
| Admin Audit Logs & Anchors (`/admin/oversight`) | Hidden | Hidden | Hidden | Hidden | Hidden | Visible |
| Products List (`/products`) | Hidden | Visible (own) | Visible (handled only) | Visible (handled only) | Visible (handled only) | Visible (all) |
| Product Create / Edit / Soft-Delete / Image Upload | Hidden | Visible (own) | Hidden | Hidden | Hidden | Edit/Delete/Image: Visible; **Create: Hidden** (`@Roles(MANUFACTURER)`) |
| Batches List (`/batches`) | Hidden | Visible (own) | Visible (scoped) | Visible (scoped) | Visible (scoped) | Visible (all) |
| Batch Create (`/batches/new`) | Hidden | Visible | Hidden | Hidden | Hidden | Hidden (`@Roles(MANUFACTURER)`) |
| Batch Edit (dates/qty) | Hidden | Visible *(pre-transfer & `ACTIVE` only)*; Disabled ("Locked after transfer") post-transfer | Hidden | Hidden | Hidden | Hidden (`@Roles(MANUFACTURER)`) |
| Batch Detail & History (`/batches/[id]`) | Hidden | Visible (scoped) | Visible (scoped) | Visible (scoped) | Visible (scoped) | Visible (all) |
| Transfer Initiate (`POST /custody/transfers`) | Hidden | Visible if holder & `ACTIVE` | Visible if holder & `ACTIVE` | Visible if holder & `ACTIVE` | **Hidden in `linear` mode** (sell to `CUSTOMER` instead); Disabled if `IN_TRANSIT`/`SOLD`/`RECALLED` *(⚠ Divergence #2)* | Hidden (`403`, no org) |
| Incoming Transfers / Accept / Reject | Hidden | **Hidden** *(never receives transfers in `linear` mode; ⚠ Divergence #2 for `flexible`)* | Visible | Visible | Visible | Hidden (`403`, no org; can view read-only transfer list) |
| Outgoing Transfer Cancel | Hidden | Visible (`PENDING` initiated by org) | Visible (`PENDING` initiated by org) | Visible (`PENDING` initiated by org) | Hidden in `linear` | Hidden (`403`, no org) |
| Record Milestone (`SHIPPED`, `RECEIVED`, `STORED`, `LISTED_FOR_SALE`) | Hidden | Visible if holder & non-terminal | Visible if holder & non-terminal | Visible if holder & non-terminal | Visible if holder & non-terminal | Hidden (`403`, no org) |
| Mark Batch `SOLD` (`POST /custody/batches/:id/sell`) | Hidden | Hidden | Hidden | Hidden | Visible if holder & `ACTIVE`; Disabled if `IN_TRANSIT`/`SOLD`/`RECALLED` | Hidden |
| Recall Batch (`POST /custody/batches/:id/recall`) | Hidden | **Hidden** | **Hidden** | **Hidden** | **Hidden** | Visible *(non-terminal only)* |
| QR Download (PNG / SVG) | Hidden | Visible (scoped) | Visible (scoped) | Visible (scoped) | Visible (scoped) | Visible (all) |
| QR Rotate / Revoke | Hidden | Visible (own, non-`RECALLED`) | Visible if holder *(⚠ Divergence #1)* | Visible if holder *(⚠ Divergence #1)* | **Hidden per UX brief** *(⚠ Divergence #1: API currently allows `currentHolderId`!)* | Visible (non-`RECALLED`) |
| Ledger Verify & Proof (`/batches/[id]/ledger`) | Hidden | Visible (scoped) | Visible (scoped) | Visible (scoped) | Visible (scoped) | Visible (all) |

---

## 2. Explicit Policy Callouts

1. **`MANUFACTURER` never sees transfer-accept:** Under default `WORKFLOW_MODE=linear`, a manufacturer is the origin node and can never be the target of a transfer. Hide the "Incoming Transfers" nav item and all Accept/Reject buttons for `MANUFACTURER`. (Note: under `WORKFLOW_MODE=flexible`, `MANUFACTURER → MANUFACTURER` is allowed by `custody-policy.ts`; see [DIVERGENCES.md](./DIVERGENCES.md#div-02).)
2. **`RETAILER` never sees QR rotation (UX rule vs current API):** Per product brief, hide QR Rotate/Revoke buttons for `RETAILER`. **However, flag clearly** that `batches.service.ts` lines 304–322 (`assertCanManageQr`) currently allows `ADMIN`, `manufacturerId`, **or `currentHolderId`**, so a `RETAILER` holding a batch would NOT get `403` from the API if they called `/qr/rotate` directly. See [DIVERGENCES.md](./DIVERGENCES.md#div-01) for the proposed backend guard.
3. **No non-admin sees recall:** Only `ADMIN` sees the Recall button; all other roles receive `403 FORBIDDEN_ROLE` from `@Roles(Role.ADMIN)`.
4. **`ADMIN` has no organization:** Hide "My Organization", "Create Product", "Create Batch", "Transfer Initiate", "Transfer Accept", "Sell", and "Record Milestone" from `ADMIN` navigation.
5. **`ORG_PENDING` overrides everything above:** Regardless of role, if `user.organization.status === 'PENDING'`, show only the `/pending-approval` waiting shell (+ Logout & Account Password Change).
