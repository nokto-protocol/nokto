import { describe, it, expect } from 'vitest';
import { Contract, ledger } from './managed/merkle/contract/index.js';
import { Sim } from './harness.js';

// Task 1 Step 6 — HistoricMerkleTree<20> behaviour under load.

const leaf = (i: number) => {
  const b = new Uint8Array(32);
  new DataView(b.buffer).setUint32(0, i);
  return b;
};

const N = 1000;

async function treeWith(n: number) {
  const t = await Sim.create(new Contract({}), ledger, {});
  for (let i = 0; i < n; i++) {
    await t.call('insertBoth', leaf(i));
    await t.call('insertPreHashed', leaf(i));
  }
  return t;
}

describe('HistoricMerkleTree<20, Bytes<32>>', () => {
  it('accepts a path built against an earlier root; MerkleTree does not', async () => {
    const t = await treeWith(50);

    // Snapshot a path for leaf 10 while the tree has 50 leaves.
    const oldPath = t.ledger().historic.findPathForLeaf(leaf(10))!;
    expect(oldPath).toBeDefined();

    // Keep inserting — the current root moves on.
    for (let i = 50; i < 80; i++) await t.call('insertBoth', leaf(i));

    expect(await t.call('checkHistoric', oldPath)).toBe(true);

    // The same stale path against the non-historic tree is rejected.
    expect(await t.call('checkPlain', oldPath)).toBe(false);
  }, 120_000);

  it(`holds ${N} leaves and still verifies membership`, async () => {
    const t = await treeWith(N);
    expect(t.ledger().historic.firstFree()).toBe(BigInt(N));
    expect(t.ledger().historic.isFull()).toBe(false);

    const p = t.ledger().historic.findPathForLeaf(leaf(N - 1))!;
    expect(await t.call('checkHistoric', p)).toBe(true);
  }, 300_000);

  it('findPathForLeaf is O(n) and pathForLeaf is not — the warning is real', async () => {
    const t = await treeWith(N);
    const l = leaf(N - 1);

    const t0 = performance.now();
    for (let i = 0; i < 20; i++) t.ledger().historic.findPathForLeaf(l);
    const findMs = (performance.now() - t0) / 20;

    const t1 = performance.now();
    for (let i = 0; i < 20; i++) t.ledger().historic.pathForLeaf(BigInt(N - 1), l);
    const byIndexMs = (performance.now() - t1) / 20;

    console.log(
      `findPathForLeaf ${findMs.toFixed(2)}ms vs pathForLeaf ${byIndexMs.toFixed(2)}ms ` +
      `over ${N} leaves (ratio ${(findMs / byIndexMs).toFixed(1)}x)`,
    );
    expect(findMs).toBeGreaterThan(byIndexMs);
  }, 300_000);

  it('rejects a path for a leaf that was never inserted', async () => {
    const t = await treeWith(20);
    expect(t.ledger().historic.findPathForLeaf(leaf(999))).toBeUndefined();
  }, 120_000);

  it('insert() pairs with merkleTreePathRoot; insertHash() with the NoLeafHash form', async () => {
    const t = await treeWith(20);

    // insert() hashed the leaf for us, so findPathForLeaf takes the raw value
    // and the circuit must re-hash it via merkleTreePathRoot.
    const viaInsert = t.ledger().historic.findPathForLeaf(leaf(5))!;
    expect(viaInsert).toBeDefined();
    expect(await t.call('checkHistoric', viaInsert)).toBe(true);

    // insertHash() stored the value verbatim, so the circuit must NOT re-hash.
    const viaInsertHash = t.ledger().hashed.pathForLeaf(5n, leaf(5));
    expect(await t.call('checkHashed', viaInsertHash)).toBe(true);

    // Crossing the two is silently wrong, not an error — it just fails to verify.
    expect(await t.call('checkHashed', viaInsert)).toBe(false);
  }, 120_000);
});
