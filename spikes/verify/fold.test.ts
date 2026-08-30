import { describe, it, expect } from 'vitest';
import { Contract, ledger, pureCircuits } from './managed/fold_2/contract/index.js';
import {
  Contract as Contract16,
  ledger as ledger16,
  pureCircuits as pureCircuits16,
} from './managed/fold_16/contract/index.js';
import { Sim } from './harness.js';

// Task 1 Step 4 — the fold must not merely compile, it must aggregate correctly.
// This is the core protocol operation: fold N committed child aggregates into
// one, summing amounts and inheriting the WEAKEST tier.

type Child = { amount: bigint; tier: bigint; salt: Uint8Array };

const salt = (b: number) => Uint8Array.from({ length: 32 }, () => b);

async function foldOf(
  contract: any,
  ledgerOf: any,
  commit: (c: Child) => Uint8Array,
  children: Child[],
) {
  const commitments = children.map(commit);

  // The witness answers by position; index order must match insertion order.
  const witnesses = {
    childAt: ({ privateState }: any, i: bigint): [unknown, Child] => [
      privateState,
      children[Number(i)],
    ],
    childPath: ({ ledger: l, privateState }: any, i: bigint): [unknown, unknown] => [
      privateState,
      l.aggregates.pathForLeaf(i, commitments[Number(i)]),
    ],
  };

  const sim = await Sim.create(new contract(witnesses), ledgerOf, {});
  for (const c of commitments) await sim.call('seedChild', c);
  const result = (await sim.call('foldChildren')) as Uint8Array;
  return { sim, result };
}

const child = (amount: bigint, tier: bigint, s: number): Child => ({
  amount,
  tier,
  salt: salt(s),
});

describe('bounded aggregation (fan-in 2)', () => {
  const commit = (c: Child) => pureCircuits.commitChild(c);

  it('sums amounts and inherits the weakest tier', async () => {
    const a = child(300n, 1n, 0x11);
    const b = child(700n, 3n, 0x22);

    const { result } = await foldOf(Contract, ledger, commit, [a, b]);

    // Tier 3 is weaker than tier 1, so the aggregate must be tier 3.
    const expected = commit({ amount: 1000n, tier: 3n, salt: a.salt });
    expect(result).toEqual(expected);
  }, 120_000);

  it('a stronger second contributor does not upgrade the aggregate', async () => {
    const a = child(500n, 3n, 0x11);
    const b = child(500n, 1n, 0x22);

    const { result } = await foldOf(Contract, ledger, commit, [a, b]);

    expect(result).toEqual(commit({ amount: 1000n, tier: 3n, salt: a.salt }));
  }, 120_000);

  it('commits the folded aggregate back into the tree', async () => {
    const { sim, result } = await foldOf(Contract, ledger, commit, [
      child(1n, 1n, 0x11),
      child(2n, 1n, 0x22),
    ]);

    // two seeded children plus the fold's own output
    expect(sim.ledger().aggregates.firstFree()).toBe(3n);
    expect(sim.ledger().aggregates.findPathForLeaf(result)).toBeUndefined();
    expect(await sim.call('foldChildren')).toBeDefined();
  }, 120_000);

  it('rejects a child whose commitment is not in the tree', async () => {
    const a = child(300n, 1n, 0x11);
    const b = child(700n, 3n, 0x22);
    const commitments = [commit(a), commit(b)];

    const witnesses = {
      childAt: ({ privateState }: any, i: bigint) => [privateState, [a, b][Number(i)]],
      childPath: ({ ledger: l, privateState }: any, i: bigint) => [
        privateState,
        l.aggregates.pathForLeaf(i, commitments[Number(i)]),
      ],
    };
    const sim = await Sim.create(new Contract(witnesses), ledger, {});
    await sim.call('seedChild', commitments[0]); // only the first child is committed

    await expect(sim.call('foldChildren')).rejects.toThrow();
  }, 120_000);
});

describe('bounded aggregation at the chosen MAX_FANIN of 16', () => {
  it('folds 16 children in one bounded step', async () => {
    const commit = (c: Child) => pureCircuits16.commitChild(c);
    const children = Array.from({ length: 16 }, (_, i) =>
      child(BigInt(100 * (i + 1)), BigInt((i % 3) + 1), 0x10 + i),
    );

    const { result } = await foldOf(Contract16, ledger16, commit, children);

    const total = children.reduce((s, c) => s + c.amount, 0n);
    const weakest = children.reduce((t, c) => (c.tier > t ? c.tier : t), 0n);
    expect(total).toBe(13600n);
    expect(weakest).toBe(3n);
    expect(result).toEqual(commit({ amount: total, tier: weakest, salt: children[0].salt }));
  }, 300_000);
});
