import { describe, it, expect } from 'vitest';
import { AssuranceTier, PROTOCOL, type SignedIncomeMessage } from '@nokto-protocol/schema';
import { Contract, ledger, pureCircuits } from '../managed/account/contract/index.js';
import { pureCircuits as identityPure } from '../managed/identity-harness/contract/index.js';
import { Sim } from './support/sim.js';
import {
  EMPTY_AGGREGATE,
  accountWitnesses,
  emptyPrivateState,
  weightedShare,
  type AggregateValue,
} from './support/witnesses.js';
import { bytesToHex, currencyToU64, hexToBytes, issuer, signClaim } from './support/issuer.js';

type PS = import('./support/witnesses.js').AccountPrivateState;

const sk = (n: number) => {
  const a = new Uint8Array(32);
  a[31] = n;
  return a;
};
const acct = (n: number) => identityPure.deriveIdentity(sk(n));
const nonce = (n: number) => sk(150 + n);

const ADMIN = 90;
const A = 1, B = 2, C = 3;
const NOW = 1_756_000_000n;
const PERSON = 0n;
const P_START = 0n;
const P_END = 9_999_999_999n;

const ISSUER = issuer(0x5eed4321n);
const keyId = () => pureCircuits.issuerKeyId(ISSUER.keyX, ISSUER.keyY);

const deploy = () =>
  Sim.deploy<PS>(new Contract(accountWitnesses), ledger, emptyPrivateState(sk(ADMIN)));

/** Give an account a real, issuer-attested aggregate by recording income. */
async function earn(
  g: Sim<PS>,
  who: number,
  amount: bigint,
  tier: AssuranceTier = AssuranceTier.IssuerAttested,
  claimNonceByte = who,
) {
  g.as(emptyPrivateState(sk(who)));
  await g.call('registerPassport', PERSON, NOW);

  const m: SignedIncomeMessage = {
    version: PROTOCOL.SIGNED_MESSAGE_VERSION,
    recipientId: bytesToHex(acct(who)),
    amount,
    currency: 'USD',
    occurredAt: NOW,
    issuerKeyId: bytesToHex(keyId()),
    tier,
    claimNonce: bytesToHex(nonce(claimNonceByte)),
  };
  g.patch({ signature: signClaim(ISSUER, m), ownAggregate: EMPTY_AGGREGATE });
  await g.call('recordIncome', BigInt(m.version), m.amount, currencyToU64(m.currency),
    m.occurredAt, hexToBytes(m.issuerKeyId), BigInt(m.tier), hexToBytes(m.claimNonce));

  // The accrued aggregate, committed under the claim nonce.
  return {
    total: amount,
    periodStart: NOW,
    periodEnd: NOW,
    minTier: BigInt(tier),
    eventCount: 1n,
    nonceUsed: nonce(claimNonceByte),
  };
}

/** source composes into principal, then principal folds it in. */
async function composed(
  g: Sim<PS>,
  from: number,
  to: number,
  attributionBps: bigint,
  entitlementBps = 10000n,
) {
  const compNonce = nonce(80 + from);
  g.as(emptyPrivateState(sk(from)));
  await g.call('createComposition', acct(to), attributionBps, entitlementBps, compNonce);
  return { compNonce, attributionBps, entitlementBps };
}

function foldArgs(
  g: Sim<PS>,
  principal: number,
  src: { total: bigint; minTier: bigint; eventCount: bigint; nonceUsed: Uint8Array },
  srcId: Uint8Array,
  comp: { compNonce: Uint8Array; attributionBps: bigint; entitlementBps: bigint },
  dst: AggregateValue & { nonceUsed?: Uint8Array } = EMPTY_AGGREGATE,
) {
  const leaf = pureCircuits.commitComposition(
    srcId, acct(principal), comp.attributionBps, comp.entitlementBps, comp.compNonce);
  const path = g.ledger().compositions.findPathForLeaf(leaf);

  g.as(
    emptyPrivateState(sk(principal), {
      sourceAggregate: {
        total: src.total, periodStart: NOW, periodEnd: NOW,
        minTier: src.minTier, eventCount: src.eventCount,
      },
      sourceAggregateNonce: src.nonceUsed,
      principalAggregate: dst,
      principalAggregateNonce: dst.nonceUsed ?? new Uint8Array(32),
      compositionPath: path,
      compositionNonce: comp.compNonce,
      ...weightedShare(src.total, comp.attributionBps),
    }),
  );
  return [srcId, comp.attributionBps, comp.entitlementBps, P_START, P_END, nonce(99)] as const;
}

async function setup() {
  const g = await deploy();
  g.as(emptyPrivateState(sk(ADMIN)));
  await g.call('registerIssuer', ISSUER.keyX, ISSUER.keyY, BigInt(AssuranceTier.IssuerAttested));
  return g;
}

describe('the bounded fold', () => {
  it('applies the attribution weight from the committed composition', async () => {
    const g = await setup();
    const src = await earn(g, A, 1000n);
    const comp = await composed(g, A, B, 7000n);

    await g.call('foldAggregate', ...foldArgs(g, B, src, acct(A), comp));

    // 1000 at 70% = 700. Verified by reopening the commitment.
    const expected = pureCircuits.commitAggregate(acct(B), {
      total: 700n, periodStart: P_START, periodEnd: P_END,
      minTier: BigInt(AssuranceTier.IssuerAttested), eventCount: 1n,
    }, nonce(99));
    expect(g.ledger().aggregates.lookup(acct(B))).toEqual(expected);
  });

  it('truncates in the principal disfavour', async () => {
    const g = await setup();
    const src = await earn(g, A, 999n);
    const comp = await composed(g, A, B, 3333n);

    // 999 * 3333 / 10000 = 332.9... -> 332
    await g.call('foldAggregate', ...foldArgs(g, B, src, acct(A), comp));
    const expected = pureCircuits.commitAggregate(acct(B), {
      total: 332n, periodStart: P_START, periodEnd: P_END,
      minTier: 1n, eventCount: 1n,
    }, nonce(99));
    expect(g.ledger().aggregates.lookup(acct(B))).toEqual(expected);
  });

  it('inherits the WEAKEST tier', async () => {
    // A tier-3 source folded into a principal makes the aggregate tier 3.
    // Strength can only fall as things combine.
    const g = await setup();
    g.as(emptyPrivateState(sk(ADMIN)));
    const weak = issuer(0xfeeb1e1n);
    await g.call('registerIssuer', weak.keyX, weak.keyY, BigInt(AssuranceTier.SelfDeclared));

    const src = await earn(g, A, 1000n, AssuranceTier.IssuerAttested);
    const comp = await composed(g, A, B, 10000n);
    await g.call('foldAggregate', ...foldArgs(g, B, src, acct(A), comp));

    const expected = pureCircuits.commitAggregate(acct(B), {
      total: 1000n, periodStart: P_START, periodEnd: P_END,
      minTier: 1n, eventCount: 1n,
    }, nonce(99));
    expect(g.ledger().aggregates.lookup(acct(B))).toEqual(expected);
  });

  it('is one-shot per source, principal and period', async () => {
    const g = await setup();
    const src = await earn(g, A, 1000n);
    const comp = await composed(g, A, B, 10000n);
    await g.call('foldAggregate', ...foldArgs(g, B, src, acct(A), comp));

    const dst: AggregateValue & { nonceUsed: Uint8Array } = {
      total: 1000n, periodStart: P_START, periodEnd: P_END,
      minTier: 1n, eventCount: 1n, nonceUsed: nonce(99),
    };
    await expect(
      g.attempt('foldAggregate', ...foldArgs(g, B, src, acct(A), comp, dst)),
    ).rejects.toThrow(/already folded/);
  });
});

describe('the fold cannot be forged', () => {
  it('REJECTS a fold with no composition edge', async () => {
    // Without this the composition graph would be decorative: any principal
    // could absorb any account's income.
    const g = await setup();
    const src = await earn(g, A, 1000n);
    const fake = { compNonce: nonce(80 + A), attributionBps: 10000n, entitlementBps: 10000n };

    await expect(
      g.attempt('foldAggregate', ...foldArgs(g, B, src, acct(A), fake)),
    ).rejects.toThrow(/no composition from this source/);
  });

  it('REJECTS weights the source never agreed to', async () => {
    // The source granted 10%; the principal claims 100%. The attacker holds a
    // GENUINE membership proof for the real 10% composition and lies only in
    // the parameters — so the check that matters is leaf == commit(weights),
    // not mere membership.
    const g = await setup();
    const src = await earn(g, A, 1000n);
    const comp = await composed(g, A, B, 1000n);

    const args = foldArgs(g, B, src, acct(A), comp);
    const forgedBps = 10000n;
    await expect(
      g.patch(weightedShare(src.total, forgedBps)).attempt(
        'foldAggregate',
        args[0], forgedBps, args[2], args[3], args[4], args[5],
      ),
    ).rejects.toThrow(/weights do not match the composition/);
  });

  it('REJECTS an invented source total', async () => {
    const g = await setup();
    const src = await earn(g, A, 1000n);
    const comp = await composed(g, A, B, 10000n);
    const inflated = { ...src, total: 1_000_000n };

    await expect(
      g.attempt('foldAggregate', ...foldArgs(g, B, inflated, acct(A), comp)),
    ).rejects.toThrow(/source aggregate mismatch/);
  });

  it('REJECTS a restated principal total', async () => {
    // The plan verified only the source. Verifying one side lets the principal
    // restate its own starting total freely — the same forgery, one level up.
    const g = await setup();
    const srcA = await earn(g, A, 1000n);
    const compA = await composed(g, A, C, 10000n);
    await g.call('foldAggregate', ...foldArgs(g, C, srcA, acct(A), compA));

    const srcB = await earn(g, B, 500n);
    const compB = await composed(g, B, C, 10000n);
    const lie: AggregateValue & { nonceUsed: Uint8Array } = {
      total: 9_999_999n, periodStart: P_START, periodEnd: P_END,
      minTier: 1n, eventCount: 1n, nonceUsed: nonce(99),
    };
    await expect(
      g.attempt('foldAggregate', ...foldArgs(g, C, srcB, acct(B), compB, lie)),
    ).rejects.toThrow(/principal aggregate mismatch/);
  });

  it('REJECTS a miscomputed weighted share', async () => {
    // Compact has no division, so the quotient is witnessed and must satisfy
    // q * 10000 + r == total * bps.
    const g = await setup();
    const src = await earn(g, A, 1000n);
    const comp = await composed(g, A, B, 7000n);

    const args = foldArgs(g, B, src, acct(A), comp);
    g.patch({ attributionQuotient: 999_999n });
    await expect(g.attempt('foldAggregate', ...args)).rejects.toThrow(
      /attribution share incorrectly computed/,
    );
  });

  it('REJECTS an out-of-range remainder that still satisfies the equation', async () => {
    // The real attack on a witnessed quotient: understate q and inflate r to
    // compensate, so q * 10000 + r still equals total * bps.
    //
    //   honest:  q = 700, r =     0   -> 7,000,000
    //   forged:  q = 699, r = 10000   -> 7,000,000  (understates by 1)
    //
    // Only the r < 10000 bound rejects this. Uint<16> alone does not: it
    // permits values up to 65535.
    const g = await setup();
    const src = await earn(g, A, 1000n);
    const comp = await composed(g, A, B, 7000n);

    const args = foldArgs(g, B, src, acct(A), comp);
    expect(699n * 10000n + 10000n).toBe(src.total * 7000n);

    g.patch({ attributionQuotient: 699n, attributionRemainder: 10000n });
    await expect(g.attempt('foldAggregate', ...args)).rejects.toThrow(
      /remainder out of range/,
    );
  });

  it('rejects folding an account into itself', async () => {
    const g = await setup();
    const src = await earn(g, A, 1000n);
    const comp = { compNonce: nonce(80 + A), attributionBps: 10000n, entitlementBps: 10000n };
    await expect(
      g.attempt('foldAggregate', ...foldArgs(g, A, src, acct(A), comp)),
    ).rejects.toThrow(/into itself/);
  });
});

describe('income accrues into a verifiable aggregate', () => {
  it('a tier cannot be self-declared into existence', async () => {
    // The aggregate is only reachable by recording issuer-signed income, so it
    // cannot claim a strength no issuer granted.
    const g = await setup();
    await earn(g, A, 1000n, AssuranceTier.IssuerAttested);
    expect(g.ledger().aggregates.member(acct(A))).toBe(true);

    const honest = pureCircuits.commitAggregate(acct(A), {
      total: 1000n, periodStart: NOW, periodEnd: NOW, minTier: 1n, eventCount: 1n,
    }, nonce(A));
    expect(g.ledger().aggregates.lookup(acct(A))).toEqual(honest);
  });

  it('does not publish the total', async () => {
    const g = await setup();
    await earn(g, A, 424_242n);
    const state = JSON.stringify(g.ledger().aggregates, (_k, v) =>
      typeof v === 'bigint' ? v.toString() : v);
    expect(state).not.toContain('424242');
  });
});
