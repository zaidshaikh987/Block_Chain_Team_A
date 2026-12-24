# Ledger Hashing, Merkle Trees & On-Chain Anchoring

Implementation references:
- Hash chain: [hash-chain.ts](../apps/api/src/modules/ledger/hash-chain.ts)
- Merkle tree: [merkle.ts](../apps/api/src/modules/ledger/merkle.ts)
- Anchoring worker: [anchoring.service.ts](../apps/api/src/modules/anchoring/anchoring.service.ts)
- Smart contract: [SupplyChainLedger.sol](../contracts/contracts/SupplyChainLedger.sol)

---

## 1. Append-Only Database Guarantees

Migration [20261224000100_append_only_triggers](../apps/api/prisma/migrations/20261224000100_append_only_triggers/migration.sql) installs two defense-in-depth layers on `custody_events` and `ledger_entries`:

1. **Role Privileges:** `REVOKE UPDATE, DELETE` from `PUBLIC` and runtime role `app`; column-level `GRANT UPDATE (merkle_root)` on `custody_events` and `GRANT UPDATE (anchor_id)` on `ledger_entries`.
2. **PL/pgSQL Triggers:** `BEFORE UPDATE OR DELETE` triggers block every `DELETE` unconditionally (even for superusers) and allow `UPDATE` only for a one-time `NULL -> non-NULL` write to `merkle_root` / `anchor_id` while verifying every other column is `IS NOT DISTINCT FROM OLD`.

## 2. Per-Batch SHA-256 Hash Chain

- **Genesis `prevHash`:** 64 ASCII zero characters (`"0".repeat(64)`).
- **Sequence (`seq`):** Monotonic positive integer per batch starting at `1`.
- **Canonical JSON:** Recursive object serializer sorting keys ascending (ASCII code-unit order), omitting `undefined`, serializing dates as ISO-8601 UTC strings (`toISOString()`).
- **Formula:**
  ```text
  hash = lowercase_hex(SHA-256(utf8(prevHash + canonicalJSON(payload))))
  ```
- **Payload Fields:** `batchId`, `seq`, `type`, `actorUserId`, `actorOrgId`, `fromStatus`, `toStatus`, `locationText`, `latitude`, `longitude`, `metadata`, `occurredAt`.

`GET /api/v1/ledger/batches/:id/verify` replays this exact calculation from `seq = 1` and cross-checks `ledger_entries.payload_hash === custody_events.hash`. Any mismatch returns `{ valid: false, brokenAtSeq, reason }`.

## 3. Deterministic Binary Merkle Tree Specification

Any deviation breaks on-chain verifiability.

- **Window Selection:** Unanchored `ledger_entries` (`anchor_id IS NULL`) loaded in `(created_at ASC, id ASC)` order.
- **Canonical Leaf Order:** Sorted ascending by `(batchId, seq)` (ASCII string comparison on UUID `batchId`, numeric ascending on `seq`).
- **Leaf Hash (`0x00` domain separation):**
  ```text
  leaf = SHA-256(0x00 || uint64_be(seq) || payloadHash_32_bytes)
  ```
- **Internal Node Hash (`0x01` domain separation, sorted pairs):**
  ```text
  node(a, b) = SHA-256(0x01 || min(a, b) || max(a, b))
  ```
  where `min/max` is unsigned byte-wise lexicographical comparison (`Buffer.compare(a, b) <= 0`).
- **Odd Node Promotion:** An unpaired node at the end of any level is **promoted unchanged** to the next level (never hashed with itself).
- **Single-Leaf Tree:** Root equals the single leaf; inclusion proof is `[]`.
- **Empty Window:** No anchor transaction is emitted.

Because leaves use prefix `0x00` and internal nodes use prefix `0x01`, a leaf preimage can never collide with an internal node preimage (second-preimage attack resistance).

## 4. On-Chain Contract (`SupplyChainLedger.sol`)

- Target network: **Polygon Amoy testnet (`chainId 80002`)** (plus Hardhat local `31337` and offline `CHAIN_MODE=mock`).
- `anchor(bytes32 merkleRoot, uint256 eventCount)`: restricted to `anchorers[msg.sender]`, appends `AnchorRecord`, emits `Anchored(index, merkleRoot, eventCount, submitter)`.
- `verifyProof(bytes32[] proof, bytes32 leaf, bytes32 expectedRoot)`: pure function using Solidity's `sha256` precompile with exact `uint8(1)` domain separation and sorted pair ordering.

## 5. Retry & Graceful Shutdown Semantics

- `AnchoringService` runs on `ANCHOR_INTERVAL_MS` with a single-flight guard.
- Failures increment `attempts`, save `lastError`, wait exponential backoff, and mark `Anchor.status = FAILED` after 5 attempts.
- **Entries never leave the queue:** `ledger_entries.anchor_id` stays `NULL` until the transaction succeeds and receipt `status === 1` is confirmed, ensuring failed windows are retried automatically in subsequent runs.
- On `SIGTERM` / `SIGINT`, `onModuleDestroy` awaits any in-flight anchor and performs a final drain before exiting.

## 6. Independent Verification Procedure

Given a response from `GET /api/v1/ledger/batches/:id/proof`:
1. Take `leafHash` (or recompute `sha256(0x00 || uint64_be(seq) || bytes(payloadHash))`).
2. Fold each sibling `s` in `proof`: `h = sha256(0x01 || min(h, s) || max(h, s))`.
3. Compare final `h` with `merkleRoot` AND with `SupplyChainLedger.getAnchor(index).merkleRoot` on Polygon Amoy (or call `verifyProof(proof, leafHash, merkleRoot)` directly).

A runnable shell one-liner is included in [demo-script.md](./demo-script.md).
