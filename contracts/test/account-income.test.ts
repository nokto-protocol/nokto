import { describe, it, expect } from 'vitest';
import { AssuranceTier, PROTOCOL, type SignedIncomeMessage } from '@nokto-network/schema';
import { Contract, ledger, pureCircuits } from '../managed/account/contract/index.js';
import { pureCircuits as identityPure } from '../managed/identity-harness/contract/index.js';
import { Sim } from './support/sim.js';
import { bytesToHex, currencyToU64, hexToBytes, issuer, signClaim } from './support/issuer.js';

type PS = { sk: Uint8Array };

const key = (n: number) => {
  const a = new Uint8Array(32);
  a[31] = n;
  return a;
};
const ADMIN = key(1);
const ALICE = key(2);
const MALLORY = key(3);

const PERSON = 0n;
const NOW = 1_756_000_000n;
const nonce = (n: number) => key(100 + n);

const ISSUER = issuer(0x5eed1234n);

/** The signature witness is swapped per call, as a real prover would supply it. */
let currentSignature: any = null;

const witnesses = {
  secretKey: ({ privateState }: any): [PS, Uint8Array] => [privateState, privateState.sk],
  claimSignature: ({ privateState }: any): [PS, any] => [privateState, currentSignature],
};

/** A registry with one active issuer and Alice bound, ready to receive income. */
async function readyAccount(tier = AssuranceTier.IssuerAttested) {
  const a = await Sim.deploy<PS>(new Contract(witnesses), ledger, { sk: ADMIN });
  await a.call('registerIssuer', ISSUER.keyX, ISSUER.keyY, BigInt(tier));
  a.as({ sk: ALICE });
  await a.call('registerPassport', PERSON, NOW);
  return a;
}

const keyId = () => pureCircuits.issuerKeyId(ISSUER.keyX, ISSUER.keyY);

function claim(
  recipient: Uint8Array,
  over: Partial<SignedIncomeMessage> = {},
): SignedIncomeMessage {
  return {
    version: PROTOCOL.SIGNED_MESSAGE_VERSION,
    recipientId: bytesToHex(identityPure.deriveIdentity(recipient)),
    amount: 125_00n,
    currency: 'USD',
    occurredAt: NOW,
    issuerKeyId: bytesToHex(keyId()),
    tier: AssuranceTier.IssuerAttested,
    claimNonce: bytesToHex(nonce(1)),
    ...over,
  };
}

/** Record a claim, supplying the signature the same way a prover would. */
async function record(a: Sim<PS>, m: SignedIncomeMessage, sig = signClaim(ISSUER, m)) {
  currentSignature = sig;
  return a.call('recordIncome', BigInt(m.version), m.amount, currencyToU64(m.currency),
    m.occurredAt, hexToBytes(m.issuerKeyId), BigInt(m.tier), hexToBytes(m.claimNonce));
}

async function attempt(a: Sim<PS>, m: SignedIncomeMessage, sig = signClaim(ISSUER, m)) {
  currentSignature = sig;
  return a.attempt('recordIncome', BigInt(m.version), m.amount, currencyToU64(m.currency),
    m.occurredAt, hexToBytes(m.issuerKeyId), BigInt(m.tier), hexToBytes(m.claimNonce));
}

describe('recording income', () => {
  it('accepts a claim signed by a registered issuer and bound to the caller', async () => {
    const a = await readyAccount();
    await record(a, claim(ALICE));

    expect(a.ledger().incomeLog.firstFree()).toBe(1n);
    expect(a.ledger().usedClaimNonces.member(nonce(1))).toBe(true);
  });

  it('never writes the amount to the ledger', async () => {
    // The whole privacy claim rests on this. A commitment is published; the
    // amount is not, and two identical payments differ because the nonce does.
    const a = await readyAccount();
    const m = claim(ALICE, { amount: 999_999n });
    await record(a, m);

    const state = JSON.stringify(a.ledger(), (_k, v) =>
      typeof v === 'bigint' ? v.toString() : v);
    expect(state).not.toContain('999999');
  });

  it('produces different commitments for identical payments', async () => {
    const a = await readyAccount();
    const c1 = pureCircuits.incomeCommitment(
      identityPure.deriveIdentity(ALICE), 100n, NOW, 1n, nonce(1));
    const c2 = pureCircuits.incomeCommitment(
      identityPure.deriveIdentity(ALICE), 100n, NOW, 1n, nonce(2));
    expect(c1).not.toEqual(c2);
    expect(a.ledger().incomeLog.firstFree()).toBe(0n);
  });
});

describe('replay and forgery', () => {
  it('REJECTS a valid signature replayed into another account', async () => {
    // The attack the recipient binding exists to stop. Mallory observes a
    // genuine claim for Alice and submits it verbatim as herself.
    const a = await readyAccount();
    const alicesClaim = claim(ALICE);
    const genuineSig = signClaim(ISSUER, alicesClaim);

    a.as({ sk: MALLORY });
    await a.call('registerPassport', PERSON, NOW);

    // The circuit derives recipientId from the CALLER, so Mallory's message is
    // not the one that was signed.
    await expect(attempt(a, alicesClaim, genuineSig)).rejects.toThrow(
      /issuer signature invalid/,
    );
    expect(a.ledger().incomeLog.firstFree()).toBe(0n);
  });

  it('rejects the same claim recorded twice', async () => {
    const a = await readyAccount();
    await record(a, claim(ALICE));
    await expect(attempt(a, claim(ALICE))).rejects.toThrow(/claim already used/);
    expect(a.ledger().incomeLog.firstFree()).toBe(1n);
  });

  it('rejects a tampered amount', async () => {
    const a = await readyAccount();
    const honest = claim(ALICE);
    const sig = signClaim(ISSUER, honest);
    await expect(attempt(a, { ...honest, amount: honest.amount * 100n }, sig)).rejects.toThrow(
      /issuer signature invalid/,
    );
  });

  it('rejects a signature from an unregistered issuer', async () => {
    const a = await readyAccount();
    const rogue = issuer(0xbadbeefn);
    const m = claim(ALICE);
    await expect(attempt(a, m, signClaim(rogue, m))).rejects.toThrow(/issuer signature invalid/);
  });

  it('rejects a claim naming an issuer that was never registered', async () => {
    const a = await readyAccount();
    const m = claim(ALICE, { issuerKeyId: bytesToHex(key(77)) });
    await expect(attempt(a, m)).rejects.toThrow(/unknown issuer/);
  });
});

describe('the registry governs tier, not the issuer', () => {
  it('rejects an issuer signing a stronger tier than it holds', async () => {
    // Self-promotion. The issuer is registered at tier 3 and signs tier 1.
    const a = await readyAccount(AssuranceTier.SelfDeclared);
    const m = claim(ALICE, { tier: AssuranceTier.IssuerAttested });
    await expect(attempt(a, m)).rejects.toThrow(/tier does not match registry/);
  });

  it('accepts the tier the registry actually granted', async () => {
    const a = await readyAccount(AssuranceTier.RailObserved);
    await record(a, claim(ALICE, { tier: AssuranceTier.RailObserved }));
    expect(a.ledger().incomeLog.firstFree()).toBe(1n);
  });

  it('refuses income once the issuer is revoked', async () => {
    const a = await readyAccount();
    a.as({ sk: ADMIN });
    await a.call('revokeIssuer', keyId());

    a.as({ sk: ALICE });
    await expect(attempt(a, claim(ALICE))).rejects.toThrow(/issuer revoked/);
  });
});

describe('income requires a live subject binding', () => {
  it('rejects a recipient that was never bound', async () => {
    const a = await Sim.deploy<PS>(new Contract(witnesses), ledger, { sk: ADMIN });
    await a.call('registerIssuer', ISSUER.keyX, ISSUER.keyY, 1n);
    a.as({ sk: ALICE });
    await expect(attempt(a, claim(ALICE))).rejects.toThrow(/recipient not bound/);
  });

  it('rejects a recipient whose binding was retired', async () => {
    const a = await readyAccount();
    await a.call('revokeOwnPassport');
    await expect(attempt(a, claim(ALICE))).rejects.toThrow(/binding not usable/);
  });
});
