import { expect } from 'chai';
import { createHash } from 'crypto';
import { ethers } from 'hardhat';

function sha256Bytes(buf: Buffer): Buffer {
  return createHash('sha256').update(buf).digest();
}

function makeLeaf(seq: bigint, payloadHashHex: string): Buffer {
  const seqBuf = Buffer.alloc(8);
  seqBuf.writeBigUInt64BE(seq);
  const hashBuf = Buffer.from(payloadHashHex.replace(/^0x/, ''), 'hex');
  return sha256Bytes(Buffer.concat([Buffer.from([0x00]), seqBuf, hashBuf]));
}

function makeNode(a: Buffer, b: Buffer): Buffer {
  const [left, right] = Buffer.compare(a, b) <= 0 ? [a, b] : [b, a];
  return sha256Bytes(Buffer.concat([Buffer.from([0x01]), left, right]));
}

function buildTree(leaves: Buffer[]): { root: Buffer; proofs: Buffer[][] } {
  const proofs: Buffer[][] = leaves.map(() => []);
  let level = leaves.map((leaf, index) => ({ hash: leaf, indices: [index] }));

  while (level.length > 1) {
    const nextLevel: Array<{ hash: Buffer; indices: number[] }> = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1];
      if (!left) continue;
      if (!right) {
        nextLevel.push(left);
        continue;
      }
      for (const idx of left.indices) {
        proofs[idx]?.push(right.hash);
      }
      for (const idx of right.indices) {
        proofs[idx]?.push(left.hash);
      }
      nextLevel.push({
        hash: makeNode(left.hash, right.hash),
        indices: [...left.indices, ...right.indices],
      });
    }
    level = nextLevel;
  }

  const root = level[0]?.hash;
  if (!root) {
    throw new Error('Cannot build empty Merkle tree');
  }
  return { root, proofs };
}

function toHex(buf: Buffer): string {
  return `0x${buf.toString('hex')}`;
}

describe('SupplyChainLedger', () => {
  it('sets deployer as owner and authorized anchorer', async () => {
    const [owner, other] = await ethers.getSigners();
    const factory = await ethers.getContractFactory('SupplyChainLedger');
    const ledger = await factory.deploy();
    await ledger.waitForDeployment();

    expect(await ledger.owner()).to.equal(owner.address);
    expect(await ledger.anchorers(owner.address)).to.equal(true);
    expect(await ledger.anchorers(other.address)).to.equal(false);
    expect(await ledger.anchorCount()).to.equal(0n);
  });

  it('restricts setAnchorer and anchor to authorized callers', async () => {
    const [owner, anchorer, attacker] = await ethers.getSigners();
    const factory = await ethers.getContractFactory('SupplyChainLedger');
    const ledger = await factory.deploy();
    await ledger.waitForDeployment();

    const sampleRoot = toHex(sha256Bytes(Buffer.from('root')));

    await expect(ledger.connect(attacker).setAnchorer(attacker.address, true)).to.be.revertedWithCustomError(
      ledger,
      'NotAuthorized',
    );
    await expect(ledger.connect(attacker).anchor(sampleRoot, 1n)).to.be.revertedWithCustomError(
      ledger,
      'NotAuthorized',
    );

    await ledger.connect(owner).setAnchorer(anchorer.address, true);
    expect(await ledger.anchorers(anchorer.address)).to.equal(true);

    await expect(ledger.connect(anchorer).anchor(sampleRoot, 3n))
      .to.emit(ledger, 'Anchored')
      .withArgs(0n, sampleRoot, 3n, anchorer.address);

    await ledger.connect(owner).setAnchorer(anchorer.address, false);
    await expect(ledger.connect(anchorer).anchor(sampleRoot, 1n)).to.be.revertedWithCustomError(
      ledger,
      'NotAuthorized',
    );
  });

  it('stores and returns indexed anchor records accurately', async () => {
    const [owner] = await ethers.getSigners();
    const factory = await ethers.getContractFactory('SupplyChainLedger');
    const ledger = await factory.deploy();
    await ledger.waitForDeployment();

    const root1 = toHex(sha256Bytes(Buffer.from('batch-window-1')));
    const root2 = toHex(sha256Bytes(Buffer.from('batch-window-2')));

    await ledger.anchor(root1, 2n);
    await ledger.anchor(root2, 5n);

    expect(await ledger.anchorCount()).to.equal(2n);

    const rec0 = await ledger.getAnchor(0n);
    expect(rec0.merkleRoot).to.equal(root1);
    expect(rec0.eventCount).to.equal(2n);
    expect(rec0.submitter).to.equal(owner.address);
    expect(rec0.timestamp).to.be.greaterThan(0n);

    const rec1 = await ledger.getAnchor(1n);
    expect(rec1.merkleRoot).to.equal(root2);
    expect(rec1.eventCount).to.equal(5n);
  });

  it('verifies single-leaf and odd-node Merkle proofs using sha256 precompile', async () => {
    const factory = await ethers.getContractFactory('SupplyChainLedger');
    const ledger = await factory.deploy();
    await ledger.waitForDeployment();

    // Single leaf tree
    const singleLeaf = makeLeaf(1n, sha256Bytes(Buffer.from('only-event')).toString('hex'));
    expect(await ledger.verifyProof([], toHex(singleLeaf), toHex(singleLeaf))).to.equal(true);
    expect(
      await ledger.verifyProof([], toHex(singleLeaf), toHex(sha256Bytes(Buffer.from('wrong')))),
    ).to.equal(false);

    // 3-leaf tree (tests odd-node promotion unchanged)
    const leaves = [
      makeLeaf(1n, sha256Bytes(Buffer.from('event-1')).toString('hex')),
      makeLeaf(2n, sha256Bytes(Buffer.from('event-2')).toString('hex')),
      makeLeaf(3n, sha256Bytes(Buffer.from('event-3')).toString('hex')),
    ];
    const { root, proofs } = buildTree(leaves);

    for (let i = 0; i < leaves.length; i += 1) {
      const leaf = leaves[i];
      const proof = proofs[i];
      if (!leaf || !proof) continue;
      expect(await ledger.verifyProof(proof.map(toHex), toHex(leaf), toHex(root))).to.equal(true);
    }

    // Tampered leaf fails verification
    const tampered = makeLeaf(99n, sha256Bytes(Buffer.from('event-3')).toString('hex'));
    expect(await ledger.verifyProof((proofs[2] ?? []).map(toHex), toHex(tampered), toHex(root))).to.equal(
      false,
    );
  });

  it('enforces domain separation (leaf prefix 0x00 vs node prefix 0x01)', async () => {
    const factory = await ethers.getContractFactory('SupplyChainLedger');
    const ledger = await factory.deploy();
    await ledger.waitForDeployment();

    const a = sha256Bytes(Buffer.from('same-bytes-a'));
    const b = sha256Bytes(Buffer.from('same-bytes-b'));
    const [left, right] = Buffer.compare(a, b) <= 0 ? [a, b] : [b, a];
    const fakeLeafRoot = sha256Bytes(Buffer.concat([Buffer.from([0x00]), left, right]));
    const realNodeRoot = makeNode(left, right);

    expect(toHex(fakeLeafRoot)).to.not.equal(toHex(realNodeRoot));
    expect(await ledger.verifyProof([toHex(right)], toHex(left), toHex(fakeLeafRoot))).to.equal(false);
    expect(await ledger.verifyProof([toHex(right)], toHex(left), toHex(realNodeRoot))).to.equal(true);
  });
});
