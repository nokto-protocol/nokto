import { describe, it, expect } from 'vitest';
import { PROTOCOL } from '@nokto-protocol/schema';
import { Contract, ledger, pureCircuits } from '../managed/account/contract/index.js';
import { pureCircuits as identityPure } from '../managed/identity-harness/contract/index.js';
import { Sim } from './support/sim.js';
import { accountWitnesses, emptyPrivateState } from './support/witnesses.js';

type PS = import('./support/witnesses.js').AccountPrivateState;

const sk = (n: number) => {
  const a = new Uint8Array(32);
  a[31] = n;
  return a;
};
/** Account ids are derived, never chosen — the same property that makes them unforgeable. */
const acct = (n: number) => identityPure.deriveIdentity(sk(n));
const nonce = (n: number) => sk(200 + n);

const A = 1, B = 2, C = 3, D = 4, E = 5, F = 6;

const deploy = () =>
  Sim.deploy<PS>(new Contract(accountWitnesses), ledger, emptyPrivateState(sk(A)));

/** `from` composes its income into `to`. The SOURCE authorizes. */
const compose = (
  g: Sim<PS>,
  from: number,
  to: number,
  attribution = 10000n,
  entitlement = 10000n,
) => {
  g.as(emptyPrivateState(sk(from)));
  return g.call('createComposition', acct(to), attribution, entitlement, nonce(from * 10 + to));
};

const tryCompose = (
  g: Sim<PS>,
  from: number,
  to: number,
  attribution = 10000n,
  entitlement = 10000n,
) => {
  g.as(emptyPrivateState(sk(from)));
  return g.attempt('createComposition', acct(to), attribution, entitlement, nonce(from * 10 + to));
};

describe('composition — the graph forms', () => {
  it('creates an edge and records it', async () => {
    const g = await deploy();
    await compose(g, A, B, 10000n, 7000n);

    expect(g.ledger().edges.member(pureCircuits.edgeId(acct(A), acct(B)))).toBe(true);
    expect(g.ledger().compositions.firstFree()).toBe(1n);
  });

  it('lets one principal receive from several sources', async () => {
    const g = await deploy();
    await compose(g, A, C);
    await compose(g, B, C);
    expect(g.ledger().edges.size()).toBe(2n);
  });

  it('rejects a duplicate edge', async () => {
    const g = await deploy();
    await compose(g, A, B, 10000n, 5000n);
    await expect(tryCompose(g, A, B, 10000n, 1000n)).rejects.toThrow(
      /composition already exists/,
    );
  });

  it('rejects composing an account into itself', async () => {
    const g = await deploy();
    await expect(tryCompose(g, A, A)).rejects.toThrow(/into itself/);
  });
});

describe('composition — only the source may give its income away', () => {
  it('binds the source to the caller, so a principal cannot claim a stranger', async () => {
    // The attack: if a principal could create the edge, anyone could attribute
    // a stranger's income to themselves and borrow against it. The circuit
    // derives sourceId from the CALLER, so B acting alone can only ever create
    // edges FROM B.
    const g = await deploy();
    g.as(emptyPrivateState(sk(B)));
    await g.call('createComposition', acct(C), 10000n, 10000n, nonce(1));

    // The edge that exists is B -> C, not A -> C.
    expect(g.ledger().edges.member(pureCircuits.edgeId(acct(B), acct(C)))).toBe(true);
    expect(g.ledger().edges.member(pureCircuits.edgeId(acct(A), acct(C)))).toBe(false);
  });
});

describe('composition — acyclicity', () => {
  it('REJECTS a direct cycle', async () => {
    const g = await deploy();
    await compose(g, A, B);
    await expect(tryCompose(g, B, A)).rejects.toThrow(/would create a cycle/);
  });

  it('REJECTS an indirect cycle', async () => {
    // A cycle admitted here would poison every downstream credit decision
    // permanently: income would be counted round the loop without limit.
    const g = await deploy();
    await compose(g, A, B);
    await compose(g, B, C);
    await expect(tryCompose(g, C, A)).rejects.toThrow(/would create a cycle/);
  });

  it('rejects a longer indirect cycle', async () => {
    const g = await deploy();
    await compose(g, A, B);
    await compose(g, B, C);
    await compose(g, C, D);
    await expect(tryCompose(g, D, A)).rejects.toThrow(/would create a cycle/);
  });

  it('maintains depth strictly increasing along every edge', async () => {
    // This single inequality is what makes acyclicity checkable without
    // traversal: a cycle would need an account strictly deeper than itself.
    const g = await deploy();
    await compose(g, A, B);
    await compose(g, B, C);

    const depth = (n: number) => g.ledger().ancestorDepth.lookup(acct(n));
    expect(depth(B)).toBe(1n);
    expect(depth(C)).toBe(2n);
  });

  it('allows a diamond — two paths converging is not a cycle', async () => {
    const g = await deploy();
    await compose(g, A, B, 10000n, 5000n);
    await compose(g, A, C, 10000n, 5000n);
    await compose(g, B, D);
    await compose(g, C, D);
    expect(g.ledger().edges.size()).toBe(4n);
  });
});

describe('composition — depth is bounded', () => {
  it(`rejects a chain deeper than MAX_DEPTH (${PROTOCOL.MAX_DEPTH})`, async () => {
    const g = await deploy();
    await compose(g, A, B);
    await compose(g, B, C);
    await compose(g, C, D);
    await compose(g, D, E);
    // E is now at depth 4; another level would exceed the bound.
    await expect(tryCompose(g, E, F)).rejects.toThrow(/exceeds max depth/);
  });

  it('the schema constant matches the circuit bound', () => {
    expect(PROTOCOL.MAX_DEPTH).toBe(4);
  });
});

describe('composition — entitlement is conserved', () => {
  it('rejects a single edge above 100%', async () => {
    const g = await deploy();
    await expect(tryCompose(g, A, B, 10000n, 10001n)).rejects.toThrow(
      /entitlement exceeds 100%/,
    );
  });

  it('REJECTS edges that together exceed 100%', async () => {
    // A source cannot promise away more than it has. Without this, one account
    // could back several claims on the same income.
    const g = await deploy();
    await compose(g, A, B, 5000n, 7000n);
    await expect(tryCompose(g, A, C, 5000n, 4000n)).rejects.toThrow(
      /entitlement exceeds 100%/,
    );
  });

  it('allows edges that sum to exactly 100%', async () => {
    const g = await deploy();
    await compose(g, A, B, 10000n, 6000n);
    await compose(g, A, C, 10000n, 4000n);
    expect(g.ledger().outgoingBps.lookup(acct(A))).toBe(10000n);
  });

  it('rejects attribution above 100%', async () => {
    const g = await deploy();
    await expect(tryCompose(g, A, B, 10001n, 1000n)).rejects.toThrow(
      /attribution exceeds 100%/,
    );
  });

  it('attribution and entitlement are independent', async () => {
    // Attribution is how much of the source's income COUNTS toward the
    // principal; entitlement is how much of its value the principal is owed.
    // A parent may see all of a subsidiary's revenue while owning 60% of it.
    const g = await deploy();
    await compose(g, A, B, 10000n, 6000n);
    expect(g.ledger().outgoingBps.lookup(acct(A))).toBe(6000n);
  });
});

describe('composition — commitments do not leak the weights', () => {
  it('commits differently for different weights', () => {
    const base = pureCircuits.commitComposition(acct(A), acct(B), 10000n, 5000n, nonce(1));
    expect(base).not.toEqual(
      pureCircuits.commitComposition(acct(A), acct(B), 10000n, 5001n, nonce(1)),
    );
    expect(base).not.toEqual(
      pureCircuits.commitComposition(acct(A), acct(B), 9999n, 5000n, nonce(1)),
    );
  });

  it('commits differently under a different nonce', () => {
    expect(
      pureCircuits.commitComposition(acct(A), acct(B), 10000n, 5000n, nonce(1)),
    ).not.toEqual(
      pureCircuits.commitComposition(acct(A), acct(B), 10000n, 5000n, nonce(2)),
    );
  });

  it('does not publish the weights', async () => {
    const g = await deploy();
    await compose(g, A, B, 7777n, 3333n);
    const tree = JSON.stringify(g.ledger().compositions, (_k, v) =>
      typeof v === 'bigint' ? v.toString() : v);
    expect(tree).not.toContain('7777');
    expect(tree).not.toContain('3333');
  });
});
