import { describe, expect, it } from 'vitest';
import {
  AssuranceTier,
  HolderType,
  PREDICATE,
  PROTOCOL,
  PredicateType,
  type SignedIncomeMessage,
} from '@nokto-protocol/schema';
import { defineIssuerAdapter, defineVerifier } from '@nokto-protocol/plugin-kit';
import type { DisclosureProof } from '@nokto-protocol/sdk/verify';
import { Contract, ledger, pureCircuits } from '../../managed/account/contract/index.js';
import { pureCircuits as identityPure } from '../../managed/identity-harness/contract/index.js';
import { Sim } from '../support/sim.js';
import { EMPTY_AGGREGATE, accountWitnesses, emptyPrivateState, weightedShare } from '../support/witnesses.js';
import { bytesToHex, currencyToU64, hexToBytes, issuer, signClaim } from '../support/issuer.js';

type PS = import('../support/witnesses.js').AccountPrivateState;

const sk = (n: number) => {
  const a = new Uint8Array(32);
  a[31] = n;
  return a;
};
const acct = (n: number) => identityPure.deriveIdentity(sk(n));

const ADMIN = 90, EARNER = 1, PRINCIPAL = 2;
const LENDER_ID = bytesToHex(sk(10));
const CHALLENGE = bytesToHex(sk(33));

const NOW = 1_756_000_000n;
const FOREVER = 4_000_000_000n;
const P_START = 0n;
const P_END = 9_999_999_999n;
const INCOME = 120_000n;
const THRESHOLD = 100_000n;

const HOLDER_TYPE_CODE = {
  [HolderType.Person]: 0n,
  [HolderType.Company]: 1n,
  [HolderType.Agent]: 2n,
} as const;

const RAIL = issuer(0xd00d1234n);
const INCOME_AT_LEAST = BigInt(PREDICATE[PredicateType.IncomeAtLeast].id);

/** A payment processor's own payout record, in its own shape. */
interface Payout {
  to: string;
  cents: bigint;
  at: bigint;
}

// The slice runs through the PUBLIC surfaces a third party would use: an issuer
// adapter built with the plugin kit, and a verifier that checks the result with
// nothing but @nokto-protocol/sdk/verify.
const adapter = defineIssuerAdapter<Payout>({
  name: 'reference-processor',
  tier: AssuranceTier.IssuerAttested,
  toClaim: (p) => ({ recipientId: p.to, amount: p.cents, currency: 'USD', occurredAt: p.at }),
});

const lender = defineVerifier({
  name: 'reference-lender',
  verifierId: LENDER_ID,
  predicate: {
    threshold: THRESHOLD,
    minTier: AssuranceTier.IssuerAttested,
    periodStart: P_START,
    periodEnd: P_END,
    currency: 'USD',
  },
  onAccepted: (claim) => ({ approved: true as const, principalId: claim.principalId }),
});

/**
 * The whole protocol, once.
 *
 * Identical code for every holder type — the earner being an agent changes only
 * the value passed to registerPassport. If an agent ever needs its own branch
 * here, the "agents are not a special case" claim has stopped being true.
 */
async function runSlice(holderType: HolderType) {
  const g = await Sim.deploy<PS>(new Contract(accountWitnesses), ledger, emptyPrivateState(sk(ADMIN)));

  // 1. The rail registers as an issuer at tier 1.
  await g.call('registerIssuer', RAIL.keyX, RAIL.keyY, BigInt(AssuranceTier.IssuerAttested));
  const issuerKeyId = pureCircuits.issuerKeyId(RAIL.keyX, RAIL.keyY);

  // 2. The earner binds a subject. THIS IS THE ONLY LINE THAT VARIES.
  g.as(emptyPrivateState(sk(EARNER)));
  await g.call('registerPassport', HOLDER_TYPE_CODE[holderType], NOW);

  // 3. The rail builds and signs a claim through the plugin kit.
  const message: SignedIncomeMessage = adapter.build(
    { to: bytesToHex(acct(EARNER)), cents: INCOME, at: NOW },
    { claimNonce: bytesToHex(sk(70)), issuerKeyId: bytesToHex(issuerKeyId) },
  );
  const claim = await adapter.sign(message, (m) => signClaim(RAIL, m));

  // 4. RECEIVE — the earner records it. Only the earner can: the circuit
  //    derives the recipient from the caller's secret.
  g.patch({ signature: claim.signature, ownAggregate: EMPTY_AGGREGATE });
  await g.call('recordIncome', BigInt(message.version), message.amount,
    currencyToU64(message.currency), message.occurredAt,
    hexToBytes(message.issuerKeyId), BigInt(message.tier), hexToBytes(message.claimNonce));

  // 5. COMPOSE — the earner attributes its income upward. The SOURCE consents.
  const compNonce = sk(80);
  const ATTRIBUTION = 10000n;
  const ENTITLEMENT = 7000n;
  g.as(emptyPrivateState(sk(EARNER)));
  await g.call('createComposition', acct(PRINCIPAL), ATTRIBUTION, ENTITLEMENT, compNonce);

  // 6. The principal folds the earner's committed aggregate into its own.
  const compLeaf = pureCircuits.commitComposition(
    acct(EARNER), acct(PRINCIPAL), ATTRIBUTION, ENTITLEMENT, compNonce);
  g.as(
    emptyPrivateState(sk(PRINCIPAL), {
      sourceAggregate: {
        total: INCOME, periodStart: NOW, periodEnd: NOW,
        minTier: BigInt(AssuranceTier.IssuerAttested), eventCount: 1n,
      },
      sourceAggregateNonce: sk(70),
      compositionPath: g.ledger().compositions.findPathForLeaf(compLeaf),
      compositionNonce: compNonce,
      ...weightedShare(INCOME, ATTRIBUTION),
    }),
  );
  const foldNonce = sk(99);
  await g.call('foldAggregate', acct(EARNER), ATTRIBUTION, ENTITLEMENT, P_START, P_END, foldNonce);

  // 7. GRANT — the lender publishes what it needs; the holder permits exactly that.
  const ask = lender.grantRequest();
  const paramsHash = pureCircuits.incomeAtLeastParams(
    ask.threshold, BigInt(ask.minTier), ask.periodStart, ask.periodEnd);
  g.as(emptyPrivateState(sk(PRINCIPAL)));
  await g.call('grantDisclosure', hexToBytes(ask.verifierId), INCOME_AT_LEAST, paramsHash, FOREVER);

  // 8. DISCLOSE — gated on that grant.
  const pending = lender.request(CHALLENGE, bytesToHex(acct(PRINCIPAL)));
  const ledgerBefore = JSON.stringify(g.ledger(), (_k, v) =>
    typeof v === 'bigint' ? v.toString() : v);

  g.as(
    emptyPrivateState(sk(PRINCIPAL), {
      disclosureAggregate: {
        total: INCOME, periodStart: P_START, periodEnd: P_END,
        minTier: BigInt(AssuranceTier.IssuerAttested), eventCount: 1n,
      },
      disclosureAggregateNonce: foldNonce,
    }),
  );
  await g.call('discloseIncomeAtLeast', acct(PRINCIPAL), hexToBytes(ask.verifierId),
    ask.threshold, BigInt(ask.minTier), ask.periodStart, ask.periodEnd, hexToBytes(CHALLENGE));

  const ledgerAfter = JSON.stringify(g.ledger(), (_k, v) =>
    typeof v === 'bigint' ? v.toString() : v);

  // What the verifier receives: the public claim and the proof, nothing else.
  const proof: DisclosureProof = {
    circuit: 'discloseIncomeAtLeast',
    claim: {
      principalId: bytesToHex(acct(PRINCIPAL)),
      verifierId: ask.verifierId,
      threshold: ask.threshold,
      minTier: ask.minTier,
      periodStart: ask.periodStart,
      periodEnd: ask.periodEnd,
      challenge: CHALLENGE,
    },
    proof: new Uint8Array([1, 2, 3]),
  };

  return { g, pending, proof, ledgerBefore, ledgerAfter, message, compNonce, foldNonce };
}

describe.each([HolderType.Person, HolderType.Agent])(
  'vertical slice with a %s earner',
  (holderType) => {
    it('issuer -> receive -> compose -> fold -> grant -> disclose -> verify', async () => {
      const { pending, proof } = await runSlice(holderType);

      // The circuit already proved the predicate; the verifier checks the claim
      // answers ITS request. In a devnet run the checker verifies the PLONK
      // proof; here it stands in for that step alone.
      const decision = await lender.evaluate(pending, proof, async () => true);

      expect(decision.approved).toBe(true);
      if (decision.approved) {
        expect(decision.result.principalId).toBe(proof.claim.principalId);
      }
    });

    it('the disclosure writes nothing to the ledger', async () => {
      const { ledgerBefore, ledgerAfter } = await runSlice(holderType);
      expect(ledgerAfter).toBe(ledgerBefore);
    });

    it('leaks nothing beyond the predicate result', async () => {
      const { g, proof } = await runSlice(holderType);
      const wire = JSON.stringify(
        { ledger: g.ledger(), proof },
        (_k, v) => (typeof v === 'bigint' ? v.toString() : v),
      );

      // Not the amount, not the earner, not any aggregate total.
      expect(wire).not.toContain(INCOME.toString());
      expect(wire).not.toContain(bytesToHex(acct(EARNER)));
      expect(wire).not.toMatch(/"total"/);
      // The threshold IS public — the verifier chose it and the holder granted
      // it. What stays private is where the income came from and how much.
      expect(wire).toContain(THRESHOLD.toString());
    });

    it('a verifier the holder did not grant learns nothing', async () => {
      const { pending, proof } = await runSlice(holderType);
      const other = defineVerifier({
        ...{ name: 'uninvited', verifierId: bytesToHex(sk(11)) },
        predicate: lender.grantRequest(),
        onAccepted: () => ({ approved: true as const, principalId: '' }),
      });

      const decision = await other.evaluate(other.request(CHALLENGE), proof, async () => true);
      expect(decision.approved).toBe(false);
      if (!decision.approved) expect(decision.failure).toBe('not-addressed-to-this-verifier');
      expect(pending.challenge).toBe(CHALLENGE);
    });
  },
);

describe('agents are not a special case', () => {
  it('the person and agent runs differ only in the holder type', async () => {
    const person = await runSlice(HolderType.Person);
    const agent = await runSlice(HolderType.Agent);

    // Same claim, same proof shape, same verdict. An agent earning for its
    // owner is one composition, not a separate mechanism.
    expect(agent.proof.claim).toEqual(person.proof.claim);
    expect(agent.message).toEqual(person.message);

    for (const run of [person, agent]) {
      const d = await lender.evaluate(run.pending, run.proof, async () => true);
      expect(d.approved).toBe(true);
    }
  });

  it('the binding records the holder type each run actually used', async () => {
    const person = await runSlice(HolderType.Person);
    const agent = await runSlice(HolderType.Agent);

    expect(person.g.ledger().bindings.lookup(acct(EARNER)).holderType).toBe(0n);
    expect(agent.g.ledger().bindings.lookup(acct(EARNER)).holderType).toBe(2n);
  });
});

describe('the slice fails closed', () => {
  it('without a grant, the disclosure does not happen at all', async () => {
    const { g } = await runSlice(HolderType.Person);
    const ask = lender.grantRequest();
    const paramsHash = pureCircuits.incomeAtLeastParams(
      ask.threshold, BigInt(ask.minTier), ask.periodStart, ask.periodEnd);

    g.as(emptyPrivateState(sk(PRINCIPAL)));
    await g.call('revokeGrant', hexToBytes(ask.verifierId), INCOME_AT_LEAST, paramsHash);

    g.as(
      emptyPrivateState(sk(PRINCIPAL), {
        disclosureAggregate: {
          total: INCOME, periodStart: P_START, periodEnd: P_END,
          minTier: 1n, eventCount: 1n,
        },
        disclosureAggregateNonce: sk(99),
      }),
    );
    await expect(
      g.attempt('discloseIncomeAtLeast', acct(PRINCIPAL), hexToBytes(ask.verifierId),
        ask.threshold, BigInt(ask.minTier), ask.periodStart, ask.periodEnd, hexToBytes(CHALLENGE)),
    ).rejects.toThrow(/grant revoked/);
  });
});
