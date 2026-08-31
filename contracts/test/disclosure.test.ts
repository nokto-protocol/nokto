import { describe, it, expect } from 'vitest';
import {
  AssuranceTier,
  PREDICATE,
  PROTOCOL,
  PredicateType,
  type SignedIncomeMessage,
} from '@nokto-protocol/schema';
import { Contract, ledger, pureCircuits } from '../managed/account/contract/index.js';
import { pureCircuits as identityPure } from '../managed/identity-harness/contract/index.js';
import { Sim } from './support/sim.js';
import { EMPTY_AGGREGATE, accountWitnesses, emptyPrivateState } from './support/witnesses.js';
import { bytesToHex, currencyToU64, hexToBytes, issuer, signClaim } from './support/issuer.js';

type PS = import('./support/witnesses.js').AccountPrivateState;

const sk = (n: number) => {
  const a = new Uint8Array(32);
  a[31] = n;
  return a;
};
const acct = (n: number) => identityPure.deriveIdentity(sk(n));

const ADMIN = 90, ALICE = 1, MALLORY = 2;
const LENDER = sk(10);
const OTHER_LENDER = sk(11);
const CHALLENGE = sk(30);

const NOW = 1_756_000_000n;
const FOREVER = 4_000_000_000n;
const P_START = 0n;
const P_END = 9_999_999_999n;
const PERSON = 0n;

const INCOME_AT_LEAST = BigInt(PREDICATE[PredicateType.IncomeAtLeast].id);
const ISSUER = issuer(0x5eed9999n);
const keyId = () => pureCircuits.issuerKeyId(ISSUER.keyX, ISSUER.keyY);

/** An account with `amount` of issuer-attested income and a grant to LENDER. */
async function ready(
  amount = 5000n,
  tier: AssuranceTier = AssuranceTier.IssuerAttested,
  threshold = 1000n,
  minTier: AssuranceTier = AssuranceTier.IssuerAttested,
  verifier = LENDER,
) {
  const g = await Sim.deploy<PS>(new Contract(accountWitnesses), ledger, emptyPrivateState(sk(ADMIN)));
  await g.call('registerIssuer', ISSUER.keyX, ISSUER.keyY, BigInt(tier));

  g.as(emptyPrivateState(sk(ALICE)));
  await g.call('registerPassport', PERSON, NOW);

  const m: SignedIncomeMessage = {
    version: PROTOCOL.SIGNED_MESSAGE_VERSION,
    recipientId: bytesToHex(acct(ALICE)),
    amount,
    currency: 'USD',
    occurredAt: NOW,
    issuerKeyId: bytesToHex(keyId()),
    tier,
    claimNonce: bytesToHex(sk(70)),
  };
  g.patch({ signature: signClaim(ISSUER, m), ownAggregate: EMPTY_AGGREGATE });
  await g.call('recordIncome', BigInt(m.version), m.amount, currencyToU64(m.currency),
    m.occurredAt, hexToBytes(m.issuerKeyId), BigInt(m.tier), hexToBytes(m.claimNonce));

  // The holder grants the lender permission for this exact question.
  const params = pureCircuits.incomeAtLeastParams(threshold, BigInt(minTier), P_START, P_END);
  g.as(emptyPrivateState(sk(ALICE)));
  await g.call('grantDisclosure', verifier, INCOME_AT_LEAST, params, FOREVER);

  // Witness data for the disclosure: the committed aggregate.
  g.patch({
    disclosureAggregate: {
      total: amount, periodStart: NOW, periodEnd: NOW,
      minTier: BigInt(tier), eventCount: 1n,
    },
    disclosureAggregateNonce: sk(70),
  } as Partial<PS>);
  return g;
}

const disclose = (
  g: Sim<PS>,
  threshold = 1000n,
  minTier: AssuranceTier = AssuranceTier.IssuerAttested,
  verifier = LENDER,
  principal = ALICE,
) =>
  g.attempt('discloseIncomeAtLeast', acct(principal), verifier, threshold,
    BigInt(minTier), P_START, P_END, CHALLENGE);

describe('disclosure proves the predicate', () => {
  it('succeeds when income clears the threshold', async () => {
    const g = await ready(5000n);
    await expect(disclose(g, 1000n)).resolves.toBeDefined();
  });

  it('succeeds at exactly the threshold', async () => {
    const g = await ready(5000n, AssuranceTier.IssuerAttested, 5000n);
    await expect(disclose(g, 5000n)).resolves.toBeDefined();
  });

  it('REFUSES when income is below the threshold', async () => {
    const g = await ready(500n, AssuranceTier.IssuerAttested, 1000n);
    await expect(disclose(g, 1000n)).rejects.toThrow(/income below threshold/);
  });
});

describe('disclosure requires consent', () => {
  it('REFUSES without a grant', async () => {
    // The whole point: being able to construct the proof is not permission.
    const g = await ready(5000n, AssuranceTier.IssuerAttested, 1000n);
    g.as(emptyPrivateState(sk(ALICE)));
    await g.call('revokeGrant', LENDER, INCOME_AT_LEAST,
      pureCircuits.incomeAtLeastParams(1000n, 1n, P_START, P_END));

    g.patch({
      disclosureAggregate: {
        total: 5000n, periodStart: NOW, periodEnd: NOW, minTier: 1n, eventCount: 1n,
      },
      disclosureAggregateNonce: sk(70),
    } as Partial<PS>);
    await expect(disclose(g)).rejects.toThrow(/grant revoked/);
  });

  it('REFUSES a verifier the grant does not name', async () => {
    // A proof cannot be redirected. Grants are not bearer tokens.
    const g = await ready();
    await expect(disclose(g, 1000n, AssuranceTier.IssuerAttested, OTHER_LENDER)).rejects.toThrow(
      /no active grant/,
    );
  });

  it('REFUSES a threshold the grant does not cover', async () => {
    // Permission to prove "income over 1000" is not permission to prove
    // "income over 100" — a materially more revealing statement.
    const g = await ready(5000n, AssuranceTier.IssuerAttested, 1000n);
    await expect(disclose(g, 100n)).rejects.toThrow(/no active grant/);
  });

  it('REFUSES a tier the grant does not cover', async () => {
    const g = await ready(5000n, AssuranceTier.IssuerAttested, 1000n, AssuranceTier.IssuerAttested);
    await expect(disclose(g, 1000n, AssuranceTier.SelfDeclared)).rejects.toThrow(
      /no active grant/,
    );
  });
});

describe('disclosure enforces assurance', () => {
  it('REFUSES to present weak income as strong', async () => {
    // Tier-3 income cannot satisfy a tier-1 question. This is what stops
    // self-declared income being passed off as issuer-attested.
    const g = await ready(5000n, AssuranceTier.SelfDeclared, 1000n, AssuranceTier.IssuerAttested);
    await expect(disclose(g, 1000n, AssuranceTier.IssuerAttested)).rejects.toThrow(
      /insufficient assurance tier/,
    );
  });

  it('accepts strong income for a weak question', async () => {
    const g = await ready(5000n, AssuranceTier.IssuerAttested, 1000n, AssuranceTier.SelfDeclared);
    await expect(disclose(g, 1000n, AssuranceTier.SelfDeclared)).resolves.toBeDefined();
  });
});

describe('disclosure cannot be forged', () => {
  it('REFUSES an invented aggregate', async () => {
    const g = await ready(500n, AssuranceTier.IssuerAttested, 1000n);
    g.patch({
      disclosureAggregate: {
        total: 999_999n, periodStart: NOW, periodEnd: NOW, minTier: 1n, eventCount: 1n,
      },
    } as Partial<PS>);
    await expect(disclose(g, 1000n)).rejects.toThrow(/aggregate mismatch/);
  });

  it('REFUSES a principal with no aggregate at all', async () => {
    const g = await ready();
    await expect(disclose(g, 1000n, AssuranceTier.IssuerAttested, LENDER, MALLORY)).rejects.toThrow(
      /no active grant|no aggregate/,
    );
  });
});

describe('the verifier learns nothing but the answer', () => {
  it('writes NOTHING to the ledger', async () => {
    // An earlier design published a hash of (principal, threshold, minTier).
    // Thresholds are low-entropy and a verifier knows its own principals, so
    // that hash is grindable — it would publicly confirm the very fact the
    // proof exists to keep private.
    const g = await ready(5000n);
    const before = JSON.stringify(g.ledger(), (_k, v) =>
      typeof v === 'bigint' ? v.toString() : v);

    await disclose(g, 1000n);

    const after = JSON.stringify(g.ledger(), (_k, v) =>
      typeof v === 'bigint' ? v.toString() : v);
    expect(after).toBe(before);
  });

  it('never publishes the total, the event count, or the period', async () => {
    const g = await ready(424_242n, AssuranceTier.IssuerAttested, 1000n);
    await disclose(g, 1000n);

    const state = JSON.stringify(g.ledger(), (_k, v) =>
      typeof v === 'bigint' ? v.toString() : v);
    expect(state).not.toContain('424242');
  });

  it('has no disclosure ledger field to leak through', async () => {
    const g = await ready();
    expect(Object.keys(g.ledger())).not.toContain('disclosures');
  });
});
