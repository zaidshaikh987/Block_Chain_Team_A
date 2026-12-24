import { describe, expect, it } from 'vitest';
import { sha256Bytes, sha256Hex } from '../../common/utils/crypto';
import {
  buildMerkleTree,
  computeLeafHash,
  computeNodeHash,
  sortMerkleWindow,
  verifyMerkleProof,
} from './merkle';

describe('merkle', () => {
  it('orders leaves deterministically by ascending (batchId, seq) across runs', () => {
    const input = [
      { id: 'c', batchId: 'b-2', seq: 2, payloadHash: sha256Hex('2-2') },
      { id: 'a', batchId: 'b-1', seq: 3, payloadHash: sha256Hex('1-3') },
      { id: 'b', batchId: 'b-1', seq: 1, payloadHash: sha256Hex('1-1') },
      { id: 'd', batchId: 'b-2', seq: 1, payloadHash: sha256Hex('2-1') },
    ];
    const run1 = sortMerkleWindow(input).map((x) => `${x.batchId}:${x.seq}`);
    const run2 = sortMerkleWindow([...input].reverse()).map((x) => `${x.batchId}:${x.seq}`);
    expect(run1).toEqual(['b-1:1', 'b-1:3', 'b-2:1', 'b-2:2']);
    expect(run2).toEqual(run1);
  });

  it('rejects empty leaf list and invalid payloadHash byte length', () => {
    expect(() => buildMerkleTree([])).toThrow(/empty/);
    expect(() => computeLeafHash(1, 'abcd')).toThrow(/32-byte/);
  });

  it('handles single-leaf tree with root equal to leaf and empty proof', () => {
    const leaf = computeLeafHash(1, sha256Hex('genesis'));
    const tree = buildMerkleTree([leaf]);
    expect(Buffer.compare(tree.root, leaf)).toBe(0);
    expect(tree.proofs).toEqual([[]]);
    expect(verifyMerkleProof(leaf, [], tree.root)).toBe(true);
    expect(verifyMerkleProof(leaf, [], sha256Bytes('other'))).toBe(false);
  });

  it('promotes odd node unchanged across multiple levels (3, 5, 7 leaves)', () => {
    for (const count of [3, 5, 7]) {
      const leaves = Array.from({ length: count }, (_, i) =>
        computeLeafHash(i + 1, sha256Hex(`event-${i + 1}`)),
      );
      const tree = buildMerkleTree(leaves);

      if (count === 3) {
        // Explicit check: level 1 = [hash(l0, l1), l2 (promoted unchanged)]
        const expectedRoot = computeNodeHash(computeNodeHash(leaves[0], leaves[1]), leaves[2]);
        expect(tree.rootHex).toBe(expectedRoot.toString('hex'));
        expect(tree.proofs[2]).toHaveLength(1);
      }

      for (let i = 0; i < count; i += 1) {
        expect(verifyMerkleProof(leaves[i], tree.proofs[i], tree.root)).toBe(true);
        const wrongLeaf = computeLeafHash(i + 100, sha256Hex(`event-${i + 1}`));
        expect(verifyMerkleProof(wrongLeaf, tree.proofs[i], tree.root)).toBe(false);
      }
    }
  });

  it('enforces domain separation: leaf (0x00) differs from node (0x01) for identical bytes', () => {
    const seq = 1n;
    const seqBuf = Buffer.alloc(8);
    seqBuf.writeBigUInt64BE(seq);
    const payload = sha256Bytes('identical-bytes');
    const leafHash = computeLeafHash(1, payload.toString('hex'));
    const nodeWithSameConcat = sha256Bytes(Buffer.concat([Buffer.from([0x01]), seqBuf, payload]));
    expect(Buffer.compare(leafHash, nodeWithSameConcat)).not.toBe(0);

    const a = sha256Bytes('left-32-bytes');
    const b = sha256Bytes('right-32-bytes');
    const [left, right] = Buffer.compare(a, b) <= 0 ? [a, b] : [b, a];
    const nodeHash = computeNodeHash(a, b);
    const fakeLeafWith00 = sha256Bytes(Buffer.concat([Buffer.from([0x00]), left, right]));
    expect(Buffer.compare(nodeHash, fakeLeafWith00)).not.toBe(0);
    expect(verifyMerkleProof(a, [b], fakeLeafWith00)).toBe(false);
    expect(verifyMerkleProof(a, [b], nodeHash)).toBe(true);
  });
});
