import { describe, it, expect } from 'vitest';
import { Contract, ledger } from './managed/vault/contract/index.js';
import { Sim, CALLER_A, CALLER_B } from './harness.js';

// Task 1 Step 3 — the delivery constraint.
//
// Claim under test: `sendShielded` creates no coin ciphertext, so a contract
// can reliably deliver only to the transaction caller.
//
// Observed: the constraint is real but sharper than "delivery fails". The
// contract CAN aim a coin at any public key — the output records that key
// faithfully. What it cannot do is tell the recipient the coin exists: the
// zswap output carries `coinInfo` and `recipient` and nothing else, with no
// encrypted note for the recipient to scan for. A non-caller recipient would
// have to learn the coin's nonce out of band to ever spend it.
//
// Consequence: Nokto must use a pull model. Income lands in the contract vault
// and holders withdraw it themselves, in a transaction they sign.

const sk = (b: number) => Uint8Array.from({ length: 32 }, () => b);
const witnesses = { localSecretKey: ({ privateState }: any) => [privateState, sk(0xa1)] };
const coin = (value: bigint) => ({ nonce: sk(0x07), color: new Uint8Array(32), value });

const hex = (u: Uint8Array | Record<string, number>) =>
  Buffer.from(Object.values(u) as number[]).toString('hex');

async function fundedVault() {
  const v = await Sim.create(new Contract(witnesses), ledger, { sk: sk(0xa1) }, CALLER_A);
  await v.call('depositShielded', coin(1000n));
  return v;
}

/** The coin created for someone other than this contract. */
const payout = (outputs: any[]) => outputs.filter((o) => o.recipient?.is_left).at(-1);

describe('shielded delivery', () => {
  it('creates no ciphertext when paying the caller', async () => {
    const v = await fundedVault();
    await v.call('withdrawShielded');

    const out = payout(v.zswap().outputs);
    expect(Object.keys(out).sort()).toEqual(['coinInfo', 'recipient']);
    expect(hex(out.recipient.left.bytes)).toBe(CALLER_A);
    expect(out.coinInfo.value).toBe(1000n);
  });

  it('creates no ciphertext when paying a third party either', async () => {
    const v = await fundedVault();
    await v.call('withdrawToThirdParty', Uint8Array.from(Buffer.from(CALLER_B, 'hex')));

    const out = payout(v.zswap().outputs);

    // The coin is aimed at CALLER_B — the contract is not prevented from doing this.
    expect(hex(out.recipient.left.bytes)).toBe(CALLER_B);

    // But the output carries nothing CALLER_B could scan the chain for.
    expect(Object.keys(out).sort()).toEqual(['coinInfo', 'recipient']);
  });

  it('the two deliveries are structurally identical — only the target differs', async () => {
    const a = await fundedVault();
    await a.call('withdrawShielded');
    const b = await fundedVault();
    await b.call('withdrawToThirdParty', Uint8Array.from(Buffer.from(CALLER_B, 'hex')));

    const shape = (o: any) => Object.keys(o).sort().join(',');
    expect(shape(payout(a.zswap().outputs))).toBe(shape(payout(b.zswap().outputs)));

    // No discovery channel in either. This is the whole finding: the protocol
    // gets no help delivering to a non-caller, so it must not try.
    for (const outs of [a.zswap().outputs, b.zswap().outputs]) {
      for (const o of outs) {
        expect(Object.keys(o).some((k) => /cipher|enc|note/i.test(k))).toBe(false);
      }
    }
  });
});
