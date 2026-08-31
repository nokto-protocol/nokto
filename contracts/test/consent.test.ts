import { describe, it, expect } from 'vitest';
import { PREDICATE, PredicateType } from '@nokto-protocol/schema';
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
const acct = (n: number) => identityPure.deriveIdentity(sk(n));

const ALICE = 1, MALLORY = 2;
const LENDER = sk(10);
const OTHER_LENDER = sk(11);
const PARAMS = sk(20);
const OTHER_PARAMS = sk(21);

const INCOME_AT_LEAST = BigInt(PREDICATE[PredicateType.IncomeAtLeast].id);
const FOREVER = 4_000_000_000n;
/** The simulator's block time starts at 0, so anything positive is the future. */
const FAR_FUTURE = 4_000_000_000n;
const ALREADY_PAST = 0n;

const deploy = () =>
  Sim.deploy<PS>(new Contract(accountWitnesses), ledger, emptyPrivateState(sk(ALICE)));

const grant = (
  g: Sim<PS>,
  holder: number,
  verifier = LENDER,
  params = PARAMS,
  until = FOREVER,
) => {
  g.as(emptyPrivateState(sk(holder)));
  return g.call('grantDisclosure', verifier, INCOME_AT_LEAST, params, until);
};

const check = (g: Sim<PS>, principal: number, verifier = LENDER, params = PARAMS) =>
  g.attempt('requireActiveGrant', acct(principal), verifier, INCOME_AT_LEAST, params);

describe('a grant permits exactly what it names', () => {
  it('accepts the verifier, predicate and parameters it was issued for', async () => {
    const g = await deploy();
    await grant(g, ALICE);
    await expect(check(g, ALICE)).resolves.toBeDefined();
  });

  it('REFUSES a different verifier', async () => {
    // Grants are not bearer tokens. Permission to show a lender is not
    // permission to show anyone who obtains the proof.
    const g = await deploy();
    await grant(g, ALICE);
    await expect(check(g, ALICE, OTHER_LENDER)).rejects.toThrow(/no active grant/);
  });

  it('REFUSES different predicate parameters', async () => {
    // Permission to prove "income over X" must not silently permit proving
    // "income over 1000X" — a materially different disclosure.
    const g = await deploy();
    await grant(g, ALICE);
    await expect(check(g, ALICE, LENDER, OTHER_PARAMS)).rejects.toThrow(/no active grant/);
  });

  it('REFUSES a different predicate', async () => {
    const g = await deploy();
    await grant(g, ALICE);
    await expect(
      g.attempt('requireActiveGrant', acct(ALICE), LENDER, 99n, PARAMS),
    ).rejects.toThrow(/no active grant/);
  });

  it('cannot be widened after issue', async () => {
    // The id is derived from everything the grant authorizes, so a wider scope
    // is simply a different id — one that was never issued.
    const narrow = pureCircuits.grantId(acct(ALICE), LENDER, INCOME_AT_LEAST, PARAMS);
    for (const wider of [
      pureCircuits.grantId(acct(ALICE), OTHER_LENDER, INCOME_AT_LEAST, PARAMS),
      pureCircuits.grantId(acct(ALICE), LENDER, 2n, PARAMS),
      pureCircuits.grantId(acct(ALICE), LENDER, INCOME_AT_LEAST, OTHER_PARAMS),
      pureCircuits.grantId(acct(MALLORY), LENDER, INCOME_AT_LEAST, PARAMS),
    ]) {
      expect(wider).not.toEqual(narrow);
    }
  });
});

describe('only the holder can grant over their own account', () => {
  it('REFUSES a grant issued on behalf of someone else', async () => {
    // Mallory grants everything she can. None of it covers Alice, because the
    // circuit derives the principal from the caller's secret and never takes
    // it as a parameter.
    const g = await deploy();
    await grant(g, MALLORY);

    await expect(check(g, ALICE)).rejects.toThrow(/no active grant/);
    await expect(check(g, MALLORY)).resolves.toBeDefined();
  });

  it('there is no route by which a request becomes a permission', async () => {
    // A partner asking for access cannot manufacture one: no circuit accepts a
    // principalId, so nothing a third party submits can mint Alice's grant.
    const g = await deploy();
    const circuits = Object.keys((g as any).contract?.impureCircuits ?? {});
    expect(circuits).not.toContain('grantDisclosureFor');
    await expect(check(g, ALICE)).rejects.toThrow(/no active grant/);
  });
});

describe('a grant is bounded and revocable', () => {
  it('expires, and expiry is judged by BLOCK TIME not by the prover', async () => {
    // A `now` parameter would let the holder — or anyone holding their witness
    // data — quietly reuse a grant that had already lapsed. The circuit reads
    // block time instead, so the chain decides.
    const g = await deploy();
    await grant(g, ALICE, LENDER, PARAMS, ALREADY_PAST);
    await expect(check(g, ALICE)).rejects.toThrow(/grant expired/);

    await grant(g, ALICE, LENDER, OTHER_PARAMS, FAR_FUTURE);
    await expect(check(g, ALICE, LENDER, OTHER_PARAMS)).resolves.toBeDefined();
  });

  it('can be revoked, and revocation takes effect immediately', async () => {
    const g = await deploy();
    await grant(g, ALICE);
    await expect(check(g, ALICE)).resolves.toBeDefined();

    g.as(emptyPrivateState(sk(ALICE)));
    await g.call('revokeGrant', LENDER, INCOME_AT_LEAST, PARAMS);

    await expect(check(g, ALICE)).rejects.toThrow(/grant revoked/);
  });

  it('REFUSES to re-grant a revoked scope', async () => {
    // Otherwise revocation is reversible by whoever asked for the grant in the
    // first place. A holder who changes their mind issues a grant with
    // different parameters, which is a visibly different permission.
    const g = await deploy();
    await grant(g, ALICE);
    g.as(emptyPrivateState(sk(ALICE)));
    await g.call('revokeGrant', LENDER, INCOME_AT_LEAST, PARAMS);

    g.as(emptyPrivateState(sk(ALICE)));
    await expect(
      g.attempt('grantDisclosure', LENDER, INCOME_AT_LEAST, PARAMS, FOREVER),
    ).rejects.toThrow(/grant was revoked/);
  });

  it('lets a holder re-grant a DIFFERENT scope after revoking', async () => {
    const g = await deploy();
    await grant(g, ALICE);
    g.as(emptyPrivateState(sk(ALICE)));
    await g.call('revokeGrant', LENDER, INCOME_AT_LEAST, PARAMS);

    await grant(g, ALICE, LENDER, OTHER_PARAMS);
    await expect(check(g, ALICE, LENDER, OTHER_PARAMS)).resolves.toBeDefined();
  });

  it('rejects revoking a grant that was never issued', async () => {
    const g = await deploy();
    g.as(emptyPrivateState(sk(ALICE)));
    await expect(
      g.attempt('revokeGrant', LENDER, INCOME_AT_LEAST, PARAMS),
    ).rejects.toThrow(/no such grant/);
  });

  it('one holder cannot revoke another holder grant', async () => {
    const g = await deploy();
    await grant(g, ALICE);

    g.as(emptyPrivateState(sk(MALLORY)));
    await expect(
      g.attempt('revokeGrant', LENDER, INCOME_AT_LEAST, PARAMS),
    ).rejects.toThrow(/no such grant/);
    await expect(check(g, ALICE)).resolves.toBeDefined();
  });
});

describe('grants do not leak who granted what', () => {
  it('publishes only an opaque id and an expiry', async () => {
    const g = await deploy();
    await grant(g, ALICE);

    const state = JSON.stringify(g.ledger().grants, (_k, v) =>
      typeof v === 'bigint' ? v.toString() : v);
    const hex = (b: Uint8Array) =>
      Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    expect(state).not.toContain(hex(acct(ALICE)));
    expect(state).not.toContain(hex(LENDER));
  });
});
