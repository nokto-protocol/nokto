import { describe, it, expect } from 'vitest';
import { persistentHash, CompactTypeVector, CompactTypeBytes } from '@midnight-ntwrk/compact-runtime';
import { Contract, ledger, pureCircuits } from './managed/vault/contract/index.js';
import { Sim, CALLER_A, CALLER_B } from './harness.js';

type PS = { sk: Uint8Array };

const sk = (b: number) => Uint8Array.from({ length: 32 }, () => b);
const OWNER_SK = sk(0xa1);
const OTHER_SK = sk(0xb2);

// The witness answers from mutable spike state so a single deployed vault can
// be exercised by two different parties — constructor as the owner, withdrawal
// as someone else. Flipping the secret is exactly the attack being tested.
let activeSk: Uint8Array = OWNER_SK;

const witnesses = {
  localSecretKey: ({ privateState }: any): [PS, Uint8Array] => [privateState, activeSk],
};

const coin = (value: bigint) => ({
  nonce: sk(0x07),
  color: new Uint8Array(32),
  value,
});

const mk = (ps: PS, caller = CALLER_A) =>
  Sim.create<PS>(new Contract(witnesses), ledger, ps, caller);

describe('vault — custody of shielded value', () => {
  it('accepts a deposit and records that it holds funds', async () => {
    activeSk = OWNER_SK;
    const v = await mk({ sk: OWNER_SK });
    expect(v.ledger().hasFunds).toBe(false);

    await v.call('depositShielded', coin(1000n));

    expect(v.ledger().hasFunds).toBe(true);
    expect(v.ledger().held.value).toBe(1000n);
  });

  it('releases to a caller who proves the owner secret', async () => {
    activeSk = OWNER_SK;
    const v = await mk({ sk: OWNER_SK });
    await v.call('depositShielded', coin(1000n));

    const sent: any = await v.call('withdrawShielded');

    expect(sent.value).toBe(1000n);
    expect(v.ledger().hasFunds).toBe(false);
  });

  it('refuses a caller who cannot produce the owner secret', async () => {
    activeSk = OWNER_SK;
    const v = await mk({ sk: OWNER_SK });
    await v.call('depositShielded', coin(1000n));

    // Same vault, same funds — only the withdrawing party's secret changes.
    activeSk = OTHER_SK;
    await expect(v.as(CALLER_B).call('withdrawShielded')).rejects.toThrow();
    expect(v.ledger().hasFunds).toBe(true);

    // And the rightful owner still can.
    activeSk = OWNER_SK;
    const sent: any = await v.call('withdrawShielded');
    expect(sent.value).toBe(1000n);
  });

  it('derived identity is domain-separated and secret-bound', () => {
    const expected = persistentHash(
      new CompactTypeVector(2, new CompactTypeBytes(32)),
      [new TextEncoder().encode('nokto:spike:identity:v1'.padEnd(32, '\0')), OWNER_SK],
    );
    expect(pureCircuits.deriveIdentity(OWNER_SK)).toEqual(expected);
    expect(pureCircuits.deriveIdentity(OTHER_SK)).not.toEqual(expected);
  });
});
