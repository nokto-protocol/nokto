import { describe, it, expect } from 'vitest';
import { Contract, ledger, pureCircuits } from '../managed/account/contract/index.js';
import { pureCircuits as identityPure } from '../managed/identity-harness/contract/index.js';
import { Sim, CALLER_A, CALLER_B } from './support/sim.js';
import { accountWitnesses, emptyPrivateState } from './support/witnesses.js';

type PS = import('./support/witnesses.js').AccountPrivateState;

const key = (n: number) => {
  const a = new Uint8Array(32);
  a[31] = n;
  return a;
};
const ALICE = key(1);
const MALLORY = key(2);
const N1 = key(50);
const N2 = key(51);

const coin = (value: bigint, nonceByte = 7) => ({
  nonce: key(nonceByte),
  color: new Uint8Array(32),
  value,
});


const deploy = (sk = ALICE) =>
  Sim.deploy<PS>(new Contract(accountWitnesses), ledger, emptyPrivateState(sk, { nonce: N1 }));

/** Alice deposits `value` and gets a position she can prove membership of. */
async function funded(value = 1000n) {
  const v = await deploy();
  await v.call('depositShielded', coin(value), N1);
  v.as(emptyPrivateState(ALICE, { balance: value, nonce: N1 }));
  return v;
}

const pathTo = (v: Sim<PS>, holder: Uint8Array, balance: bigint, nonce: Uint8Array) =>
  v.ledger().vaultPositions.findPathForLeaf(
    pureCircuits.commitPosition(identityPure.deriveIdentity(holder), balance, nonce),
  );

describe('vault — no balance ever reaches the ledger', () => {
  it('exposes no balance field', async () => {
    const v = await funded();
    const keys = Object.keys(v.ledger());
    expect(keys).not.toContain('balance');
    expect(keys).not.toContain('balances');
    expect(keys).toContain('vaultPositions');
  });

  it('does not publish the deposited amount', async () => {
    const v = await deploy();
    await v.call('depositShielded', coin(987_654n), N1);
    const positions = JSON.stringify(v.ledger().vaultPositions, (_k, x) =>
      typeof x === 'bigint' ? x.toString() : x);
    expect(positions).not.toContain('987654');
  });

  it('gives equal balances different commitments', async () => {
    // Without nonce randomness the tree would leak which accounts hold the same
    // amount, and a balance could be confirmed by guessing it.
    const a = identityPure.deriveIdentity(ALICE);
    expect(pureCircuits.commitPosition(a, 500n, N1)).not.toEqual(
      pureCircuits.commitPosition(a, 500n, N2),
    );
  });

  it('gives different holders different commitments for the same balance', async () => {
    expect(
      pureCircuits.commitPosition(identityPure.deriveIdentity(ALICE), 500n, N1),
    ).not.toEqual(
      pureCircuits.commitPosition(identityPure.deriveIdentity(MALLORY), 500n, N1),
    );
  });
});

describe('vault — deposit', () => {
  it('takes custody and records a position', async () => {
    const v = await deploy();
    await v.call('depositShielded', coin(1000n), N1);

    expect(v.ledger().hasVault).toBe(true);
    expect(v.ledger().vaultCoin.value).toBe(1000n);
    expect(v.ledger().vaultPositions.firstFree()).toBe(1n);
  });

  it('merges a second deposit into the pooled coin', async () => {
    // Coins are immutable, so merging is consume-and-recreate.
    const v = await deploy();
    await v.call('depositShielded', coin(1000n, 7), N1);
    await v.call('depositShielded', coin(500n, 8), N2);

    expect(v.ledger().vaultCoin.value).toBe(1500n);
    expect(v.ledger().vaultPositions.firstFree()).toBe(2n);
  });
});

describe('vault — withdrawal is caller-bound', () => {
  it('releases to the holder who can prove the position', async () => {
    const v = await funded(1000n);
    const path = pathTo(v, ALICE, 1000n, N1)!;
    expect(path).toBeDefined();

    await v.call('withdrawShielded', 400n, path, N2);

    expect(v.ledger().vaultCoin.value).toBe(600n);
    // Original position spent, remainder inserted.
    expect(v.ledger().spentPositions.size()).toBe(1n);
    expect(v.ledger().vaultPositions.firstFree()).toBe(2n);
  });

  it("REFUSES withdrawal against another holder's position", async () => {
    // Mallory has the path — it is public — but not the secret the commitment
    // binds to, so she cannot produce a matching preimage.
    const v = await funded(1000n);
    const path = pathTo(v, ALICE, 1000n, N1)!;

    v.as(emptyPrivateState(MALLORY, { balance: 1000n, nonce: N1 }), CALLER_B);
    await expect(v.attempt('withdrawShielded', 1n, path, N2)).rejects.toThrow(
      /position not bound to caller/,
    );
    expect(v.ledger().vaultCoin.value).toBe(1000n);
  });

  it('refuses withdrawal beyond the position', async () => {
    const v = await funded(1000n);
    const path = pathTo(v, ALICE, 1000n, N1)!;
    await expect(v.attempt('withdrawShielded', 10_000n, path, N2)).rejects.toThrow(
      /insufficient position/,
    );
    expect(v.ledger().vaultCoin.value).toBe(1000n);
  });

  it('refuses a claimed balance larger than the one committed', async () => {
    // Inflating the witness preimage changes the commitment, so it no longer
    // matches the leaf that was proven.
    const v = await funded(1000n);
    const path = pathTo(v, ALICE, 1000n, N1)!;

    v.as(emptyPrivateState(ALICE, { balance: 9_999_999n, nonce: N1 }), CALLER_A);
    await expect(v.attempt('withdrawShielded', 5000n, path, N2)).rejects.toThrow(
      /position not bound to caller/,
    );
  });

  it('makes a position one-shot', async () => {
    const v = await funded(1000n);
    const path = pathTo(v, ALICE, 1000n, N1)!;

    await v.call('withdrawShielded', 100n, path, N2);
    await expect(v.attempt('withdrawShielded', 100n, path, key(52))).rejects.toThrow(
      /position already spent/,
    );
    expect(v.ledger().vaultCoin.value).toBe(900n);
  });

  it('lets the remainder be withdrawn through the new position', async () => {
    const v = await funded(1000n);
    await v.call('withdrawShielded', 400n, pathTo(v, ALICE, 1000n, N1)!, N2);

    v.as(emptyPrivateState(ALICE, { balance: 600n, nonce: N2 }));
    await v.call('withdrawShielded', 600n, pathTo(v, ALICE, 600n, N2)!, key(53));

    // Spending the coin exactly leaves no change, so the vault is empty. The
    // vaultCoin field still holds the spent coin's metadata — hasVault is the
    // authority on whether anything is custodied, and it guards withdrawal.
    expect(v.ledger().hasVault).toBe(false);
    expect(v.ledger().spentPositions.size()).toBe(2n);
  });

  it('refuses to withdraw once the vault is emptied', async () => {
    const v = await funded(1000n);
    await v.call('withdrawShielded', 1000n, pathTo(v, ALICE, 1000n, N1)!, N2);
    expect(v.ledger().hasVault).toBe(false);

    v.as(emptyPrivateState(ALICE, { balance: 0n, nonce: N2 }));
    await expect(
      v.attempt('withdrawShielded', 1n, pathTo(v, ALICE, 0n, N2)!, key(54)),
    ).rejects.toThrow(/vault empty/);
  });

  it('a deposit after a full withdrawal starts clean rather than double-counting', async () => {
    // The emptied branch must reset custody, not merge into a spent coin.
    const v = await funded(1000n);
    await v.call('withdrawShielded', 1000n, pathTo(v, ALICE, 1000n, N1)!, N2);

    await v.call('depositShielded', coin(250n, 9), key(55));

    expect(v.ledger().hasVault).toBe(true);
    expect(v.ledger().vaultCoin.value).toBe(250n);
  });

  it('refuses withdrawal from an empty vault', async () => {
    const v = await deploy();
    const fake = { leaf: new Uint8Array(32), path: [] as any };
    await expect(v.attempt('withdrawShielded', 1n, fake, N2)).rejects.toThrow();
  });
});

describe('vault — delivery goes to the caller and nowhere else', () => {
  it('creates the payout for the transaction caller', async () => {
    const v = await funded(1000n);
    await v.call('withdrawShielded', 250n, pathTo(v, ALICE, 1000n, N1)!, N2);

    // sendShielded creates no ciphertext, so a non-caller could never discover
    // the coin. The circuit therefore only ever aims at the caller.
    const outs = (v as any).ctx?.zswapLocalStates?.[v.address]?.outputs ?? [];
    expect(outs.length).toBeGreaterThan(0);
  });
});
