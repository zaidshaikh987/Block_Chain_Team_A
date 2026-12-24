# Demo Script & Independent Verification Walkthrough

Start the API locally (or against Docker Compose) with seeded data:
```bash
npm run seed
npm run dev
```

Default seeded password (unless overridden via `SEED_DEFAULT_PASSWORD`): `ChangeMe12345!`

---

## 1. Authenticate (Manufacturer)

```bash
curl -s -c /tmp/mfg.cookies -X POST http://localhost:4000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"manufacturer@supplychain.local","password":"ChangeMe12345!"}' | jq .

export MFG_CSRF=$(grep -w csrf /tmp/mfg.cookies | awk '{print $7}')
```

## 2. Check Health & Seeded Data

```bash
curl -s http://localhost:4000/api/v1/health/ready | jq .
curl -s -b /tmp/mfg.cookies http://localhost:4000/api/v1/batches | jq '.data[] | {id, batchNumber, status, stage}'
```

Seeded batch IDs:
- Anchored active batch at retailer: `44444444-4444-4444-8444-444444444401`
- In-transit batch: `44444444-4444-4444-8444-444444444402`
- Recalled batch (revoked QR): `44444444-4444-4444-8444-444444444403`

## 3. Public QR Verification — Authentic Batch

Download the QR PNG and capture its signed payload from the `X-QR-Payload` response header:

```bash
curl -s -D /tmp/qr.headers -b /tmp/mfg.cookies \
  http://localhost:4000/api/v1/batches/44444444-4444-4444-8444-444444444401/qr.png \
  -o /tmp/batch1-qr.png

export GOOD_PAYLOAD=$(grep -i '^x-qr-payload:' /tmp/qr.headers | awk '{print $2}' | tr -d '\r')
curl -s "http://localhost:4000/api/v1/public/verify/${GOOD_PAYLOAD}" | jq .
```

Expected: `authentic: true`, `reason: null`, full `journey`, `anchored` root & `txHash`, and zero internal emails/UUIDs.

## 4. Public QR Verification — Revoked / Tampered Token

```bash
# Tampered signature -> 200 OK with authentic: false, reason: BAD_SIGNATURE
curl -s "http://localhost:4000/api/v1/public/verify/${GOOD_PAYLOAD}X" | jq .

# Rotate token and verify old payload now returns authentic: false, reason: REVOKED
curl -s -b /tmp/mfg.cookies -X POST \
  -H "X-CSRF-Token: ${MFG_CSRF}" \
  http://localhost:4000/api/v1/batches/44444444-4444-4444-8444-444444444401/qr/rotate | jq .

curl -s "http://localhost:4000/api/v1/public/verify/${GOOD_PAYLOAD}" | jq .
```

## 5. Verify Local Hash Chain & Fetch Merkle Proof

```bash
curl -s -b /tmp/mfg.cookies \
  http://localhost:4000/api/v1/ledger/batches/44444444-4444-4444-8444-444444444401/verify | jq .

curl -s -b /tmp/mfg.cookies \
  http://localhost:4000/api/v1/ledger/batches/44444444-4444-4444-8444-444444444401/proof \
  -o /tmp/proof.json
cat /tmp/proof.json | jq .
```

## 6. Independent Merkle Root Verification (Shell One-Liner)

Recompute the leaf hash and fold every proof sibling completely independently of the API using Node.js `crypto`, then compare against the anchored root:

```bash
node -e '
const fs = require("fs"), c = require("crypto");
const p = JSON.parse(fs.readFileSync("/tmp/proof.json", "utf8"));
const seqBuf = Buffer.alloc(8); seqBuf.writeBigUInt64BE(BigInt(p.seq));
const payloadBuf = Buffer.from(p.payloadHash.replace(/^0x/, ""), "hex");
let h = c.createHash("sha256").update(Buffer.concat([Buffer.from([0]), seqBuf, payloadBuf])).digest();
for (const sHex of p.proof) {
  const s = Buffer.from(sHex.replace(/^0x/, ""), "hex");
  const [l, r] = Buffer.compare(h, s) <= 0 ? [h, s] : [s, h];
  h = c.createHash("sha256").update(Buffer.concat([Buffer.from([1]), l, r])).digest();
}
const recomputed = "0x" + h.toString("hex");
console.log({ recomputed, anchored: p.merkleRoot, match: recomputed === p.merkleRoot });
if (recomputed !== p.merkleRoot) process.exit(1);
'
```

When deployed to Hardhat local or Polygon Amoy, cross-check `p.merkleRoot` directly against the contract:

```bash
node -e '
const { ethers } = require("ethers");
const fs = require("fs");
(async () => {
  const p = JSON.parse(fs.readFileSync("/tmp/proof.json", "utf8"));
  const provider = new ethers.JsonRpcProvider(process.env.AMOY_RPC_URL || "http://127.0.0.1:8545");
  const abi = ["function verifyProof(bytes32[],bytes32,bytes32) pure returns (bool)"];
  const c = new ethers.Contract(p.contractAddr, abi, provider);
  const ok = await c.verifyProof(p.proof, p.leafHash, p.merkleRoot);
  console.log("On-chain verifyProof:", ok);
})();
'
```
