import { sha256Bytes } from '../../common/utils/crypto';

export interface MerkleLeafInput {
  batchId: string;
  seq: number;
  payloadHash: string;
}

export interface MerkleTreeResult {
  root: Buffer;
  rootHex: string;
  leaves: Buffer[];
  proofs: Buffer[][];
}

export function computeLeafHash(seq: number | bigint, payloadHashHex: string): Buffer {
  const cleanHex = payloadHashHex.replace(/^0x/i, '');
  const hashBytes = Buffer.from(cleanHex, 'hex');
  if (hashBytes.length !== 32) {
    throw new Error(`Expected 32-byte payload hash (64 hex chars), got ${hashBytes.length} bytes`);
  }
  const seqBuf = Buffer.alloc(8);
  seqBuf.writeBigUInt64BE(BigInt(seq));
  return sha256Bytes(Buffer.concat([Buffer.from([0x00]), seqBuf, hashBytes]));
}

export function computeNodeHash(a: Buffer, b: Buffer): Buffer {
  const [left, right] = Buffer.compare(a, b) <= 0 ? [a, b] : [b, a];
  return sha256Bytes(Buffer.concat([Buffer.from([0x01]), left, right]));
}

export function sortMerkleWindow<T extends { batchId: string; seq: number }>(
  entries: readonly T[],
): T[] {
  return [...entries].sort((a, b) => {
    if (a.batchId < b.batchId) return -1;
    if (a.batchId > b.batchId) return 1;
    return a.seq - b.seq;
  });
}

export function buildMerkleTree(leaves: readonly Buffer[]): MerkleTreeResult {
  if (leaves.length === 0) {
    throw new Error('Cannot build Merkle tree from empty leaf list');
  }

  const copiedLeaves = leaves.map((leaf) => Buffer.from(leaf));
  const proofs: Buffer[][] = copiedLeaves.map(() => []);

  let level: Array<{ hash: Buffer; indices: number[] }> = copiedLeaves.map((hash, index) => ({
    hash,
    indices: [index],
  }));

  while (level.length > 1) {
    const nextLevel: Array<{ hash: Buffer; indices: number[] }> = [];

    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1];

      if (!right) {
        // Odd node at any level is promoted unchanged to the next level.
        nextLevel.push(left);
        continue;
      }

      for (const idx of left.indices) {
        proofs[idx].push(right.hash);
      }
      for (const idx of right.indices) {
        proofs[idx].push(left.hash);
      }

      nextLevel.push({
        hash: computeNodeHash(left.hash, right.hash),
        indices: [...left.indices, ...right.indices],
      });
    }

    level = nextLevel;
  }

  const root = level[0].hash;
  return {
    root,
    rootHex: root.toString('hex'),
    leaves: copiedLeaves,
    proofs,
  };
}

export function verifyMerkleProof(
  leaf: Buffer,
  proof: readonly Buffer[],
  expectedRoot: Buffer,
): boolean {
  let hash: Buffer = Buffer.from(leaf);
  for (const sibling of proof) {
    hash = computeNodeHash(hash, sibling);
  }
  return Buffer.compare(hash, expectedRoot) === 0;
}
