import { describe, it, expect } from 'vitest';
import { BindingScheme, HolderType, IMPLEMENTED_BINDING_SCHEMES } from '@nokto-protocol/schema';
import { Contract, ledger, pureCircuits } from '../managed/passport/contract/index.js';
import { pureCircuits as subjectPure } from '../managed/subject-harness/contract/index.js';
import { pureCircuits as identityPure } from '../managed/identity-harness/contract/index.js';
import { Sim } from './support/sim.js';

type PS = { sk: Uint8Array };

const key = (n: number) => {
  const a = new Uint8Array(32);
  a[31] = n;
  return a;
};
const ALICE = key(1);
const BOB = key(2);
const NOW = 1_756_000_000n;

// Holder types as the contract encodes them.
const PERSON = 0n;
const COMPANY = 1n;
const AGENT = 2n;

const witnesses = {
  secretKey: ({ privateState }: any): [PS, Uint8Array] => [privateState, privateState.sk],
};

const deploy = (sk: Uint8Array = ALICE) =>
  Sim.deploy<PS>(new Contract(witnesses), ledger, { sk });

describe('passport registry — registration', () => {
  it('registers a person and records the scheme that produced the binding', async () => {
    const p = await deploy();
    await p.call('registerPassport', PERSON, NOW);

    const b = p.ledger().bindings.lookup(identityPure.deriveIdentity(ALICE));
    expect(b.holderType).toBe(PERSON);
    expect(b.scheme).toBe(BigInt(BindingScheme.SelfAsserted));
    expect(b.active).toBe(true);
    expect(b.boundAt).toBe(NOW);
  });

  it('accepts all three holder types, including agent, with no special path', async () => {
    for (const [i, t] of [PERSON, COMPANY, AGENT].entries()) {
      const p = await deploy(key(10 + i));
      await p.call('registerPassport', t, NOW);
      expect(p.ledger().bindings.lookup(identityPure.deriveIdentity(key(10 + i))).holderType).toBe(t);
    }
  });

  it('rejects an unknown holder type', async () => {
    const p = await deploy();
    for (const bad of [3n, 4n, 255n]) {
      await expect(p.attempt('registerPassport', bad, NOW)).rejects.toThrow(/unknown holder type/);
    }
  });

  it('rejects registering the same identity twice', async () => {
    const p = await deploy();
    await p.call('registerPassport', PERSON, NOW);
    await expect(p.attempt('registerPassport', COMPANY, NOW)).rejects.toThrow(
      /passport already registered/,
    );
  });

  it('binds to the caller, so two holders get two bindings', async () => {
    const p = await deploy(ALICE);
    await p.call('registerPassport', PERSON, NOW);
    p.as({ sk: BOB });
    await p.call('registerPassport', AGENT, NOW);

    expect(p.ledger().bindings.size()).toBe(2n);
    expect(p.ledger().bindings.lookup(identityPure.deriveIdentity(BOB)).holderType).toBe(AGENT);
  });
});

describe('passport registry — revocation', () => {
  it('retires a binding without forgetting it', async () => {
    const p = await deploy();
    await p.call('registerPassport', PERSON, NOW);
    await p.call('revokeOwnPassport');

    const b = p.ledger().bindings.lookup(identityPure.deriveIdentity(ALICE));
    expect(b.active).toBe(false);
    expect(b.holderType).toBe(PERSON);
    expect(b.scheme).toBe(BigInt(BindingScheme.SelfAsserted));
  });

  it('rejects revoking a binding that was never made', async () => {
    const p = await deploy();
    await expect(p.attempt('revokeOwnPassport')).rejects.toThrow(/no passport registered/);
  });
});

describe('the binding scheme is replaceable — Midnight Passport is not shipped', () => {
  it('the contract issues self-asserted and nothing stronger', async () => {
    // If this ever fails, a deployment is minting a binding it cannot back.
    expect(subjectPure.schemeMaxImplemented()).toBe(BigInt(BindingScheme.SelfAsserted));
    expect(subjectPure.isIssuable(BigInt(BindingScheme.SelfAsserted))).toBe(true);
    expect(subjectPure.isIssuable(BigInt(BindingScheme.MidnightPassport))).toBe(false);
  });

  it('reserves the Passport scheme id without accepting it', () => {
    expect(subjectPure.isKnownScheme(BigInt(BindingScheme.MidnightPassport))).toBe(true);
    expect(subjectPure.isKnownScheme(3n)).toBe(false);
  });

  it('circuit scheme ids match the schema exactly', async () => {
    // The contracts and the package third parties pin must agree, or a verifier
    // asking for scheme 2 gets something else entirely.
    expect(subjectPure.schemeSelfAsserted()).toBe(BigInt(BindingScheme.SelfAsserted));
    expect(subjectPure.schemeMidnightPassport()).toBe(BigInt(BindingScheme.MidnightPassport));
    expect(IMPLEMENTED_BINDING_SCHEMES.map(BigInt)).toContain(subjectPure.schemeMaxImplemented());
  });

  it('lets a verifier refuse self-asserted bindings today', async () => {
    const selfAsserted = BigInt(BindingScheme.SelfAsserted);
    const passport = BigInt(BindingScheme.MidnightPassport);

    expect(subjectPure.isUsable(PERSON, selfAsserted, NOW, true, selfAsserted)).toBe(true);
    // The whole point: this predicate already works, so the day Passport ships
    // no consumer has to change to start demanding it.
    expect(subjectPure.isUsable(PERSON, selfAsserted, NOW, true, passport)).toBe(false);
    expect(subjectPure.isUsable(PERSON, passport, NOW, true, passport)).toBe(true);
  });

  it('treats a retired binding as unusable at any scheme', async () => {
    const selfAsserted = BigInt(BindingScheme.SelfAsserted);
    expect(subjectPure.isUsable(PERSON, selfAsserted, NOW, false, selfAsserted)).toBe(false);
  });

  it('a subject id does not come from the passport, so re-binding cannot orphan an account', async () => {
    // This is what makes the swap safe. The subject id is derived from the
    // holder's secret alone; register, revoke, and re-register all yield the
    // same id, so accounts and compositions referencing it survive.
    const p = await deploy();
    const before = identityPure.deriveIdentity(ALICE);
    await p.call('registerPassport', PERSON, NOW);
    await p.call('revokeOwnPassport');
    expect(identityPure.deriveIdentity(ALICE)).toEqual(before);
    expect(p.ledger().bindings.member(before)).toBe(true);
  });

  it('the commitment covers the scheme, so two schemes never collide', async () => {
    const s = identityPure.deriveIdentity(ALICE);
    expect(pureCircuits.bindingCommitment(s, PERSON, BigInt(BindingScheme.SelfAsserted)))
      .not.toEqual(
        pureCircuits.bindingCommitment(s, PERSON, BigInt(BindingScheme.MidnightPassport)),
      );
    expect(pureCircuits.bindingCommitment(s, PERSON, 1n))
      .not.toEqual(pureCircuits.bindingCommitment(s, AGENT, 1n));
  });
});
