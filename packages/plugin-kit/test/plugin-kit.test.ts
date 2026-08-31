import { describe, expect, it, vi } from 'vitest';
import { AssuranceTier, PROTOCOL } from '@nokto-protocol/schema';
import type { DisclosureProof } from '@nokto-protocol/sdk/verify';
import { defineIssuerAdapter, defineVerifier } from '../src/index.js';

const hex = (b: number) => b.toString(16).padStart(2, '0').repeat(32);
const LENDER = hex(0x22);
const PRINCIPAL = hex(0x11);
const CHALLENGE = hex(0x33);

const accept = async () => true;

const lender = (minTier: AssuranceTier = AssuranceTier.IssuerAttested) =>
  defineVerifier({
    name: 'test-lender',
    verifierId: LENDER,
    predicate: {
      threshold: 100_000n,
      minTier,
      periodStart: 0n,
      periodEnd: 9_999_999_999n,
      currency: 'USD',
    },
    onAccepted: (claim) => ({ approved: true, principal: claim.principalId }),
  });

const proofFor = (over: Partial<DisclosureProof['claim']> = {}): DisclosureProof => ({
  circuit: 'discloseIncomeAtLeast',
  claim: {
    principalId: PRINCIPAL,
    verifierId: LENDER,
    threshold: 100_000n,
    minTier: AssuranceTier.IssuerAttested,
    periodStart: 0n,
    periodEnd: 9_999_999_999n,
    challenge: CHALLENGE,
    ...over,
  },
  proof: new Uint8Array([1]),
});

describe('verifier plugin', () => {
  it('accepts a disclosure that answers its request', async () => {
    const v = lender();
    const pending = v.request(CHALLENGE);
    const d = await v.evaluate(pending, proofFor(), accept);

    expect(d.approved).toBe(true);
    if (d.approved) expect(d.result.principal).toBe(PRINCIPAL);
  });

  it('publishes the exact predicate a holder must grant', () => {
    // "Selective disclosure" is only real if the holder can see the whole
    // question before permitting it.
    const g = lender().grantRequest();
    expect(g).toEqual({
      verifierId: LENDER,
      threshold: 100_000n,
      minTier: AssuranceTier.IssuerAttested,
      periodStart: 0n,
      periodEnd: 9_999_999_999n,
      currency: 'USD',
    });
  });

  it('REJECTS a disclosure at a weaker tier than it requires', async () => {
    const v = lender(AssuranceTier.IssuerAttested);
    const d = await v.evaluate(
      v.request(CHALLENGE),
      proofFor({ minTier: AssuranceTier.SelfDeclared }),
      accept,
    );
    expect(d.approved).toBe(false);
    if (!d.approved) expect(d.reason).toMatch(/assurance tier/i);
  });

  it('REJECTS a proof answering a different request', async () => {
    // The challenge is what makes a proof fresh; nothing on chain expires it.
    const v = lender();
    const d = await v.evaluate(v.request(CHALLENGE), proofFor({ challenge: hex(0x44) }), accept);
    expect(d.approved).toBe(false);
    if (!d.approved) expect(d.failure).toBe('challenge-mismatch');
  });

  it('REJECTS a proof issued for another verifier', async () => {
    const v = lender();
    const d = await v.evaluate(v.request(CHALLENGE), proofFor({ verifierId: hex(0x99) }), accept);
    expect(d.approved).toBe(false);
    if (!d.approved) expect(d.failure).toBe('not-addressed-to-this-verifier');
  });

  it('takes its expectation from the request, never from the proof', async () => {
    // Reading any of it back from the proof would let the proof decide what it
    // was supposed to say.
    const v = lender();
    const d = await v.evaluate(v.request(CHALLENGE), proofFor({ threshold: 1n }), accept);
    expect(d.approved).toBe(false);
    if (!d.approved) expect(d.failure).toBe('threshold-mismatch');
  });

  it('does not run the policy callback on rejection', async () => {
    const onAccepted = vi.fn(() => ({ approved: true, principal: '' }));
    const v = defineVerifier({
      name: 'x',
      verifierId: LENDER,
      predicate: {
        threshold: 1n, minTier: AssuranceTier.IssuerAttested,
        periodStart: 0n, periodEnd: 1n, currency: 'USD',
      },
      onAccepted,
    });
    await v.evaluate(v.request(CHALLENGE), proofFor(), accept);
    expect(onAccepted).not.toHaveBeenCalled();
  });

  it('can pin the principal it expects', async () => {
    const v = lender();
    const d = await v.evaluate(
      v.request(CHALLENGE, PRINCIPAL),
      proofFor({ principalId: hex(0xaa) }),
      accept,
    );
    expect(d.approved).toBe(false);
    if (!d.approved) expect(d.failure).toBe('principal-mismatch');
  });

  it('refuses to be defined without an identity or with an inverted period', () => {
    const base = {
      name: 'x',
      predicate: {
        threshold: 1n, minTier: AssuranceTier.IssuerAttested,
        periodStart: 0n, periodEnd: 1n, currency: 'USD',
      },
      onAccepted: () => null,
    };
    expect(() => defineVerifier({ ...base, verifierId: '' })).toThrow(/identity/);
    expect(() =>
      defineVerifier({
        ...base,
        verifierId: LENDER,
        predicate: { ...base.predicate, periodStart: 5n, periodEnd: 1n },
      }),
    ).toThrow(/period ends before it starts/);
  });
});

interface Payout {
  to: string;
  cents: bigint;
  at: bigint;
}

const processor = (tier: AssuranceTier = AssuranceTier.IssuerAttested) =>
  defineIssuerAdapter<Payout>({
    name: 'test-processor',
    tier,
    toClaim: (p) => ({
      recipientId: p.to,
      amount: p.cents,
      currency: 'USD',
      occurredAt: p.at,
    }),
  });

const payout: Payout = { to: PRINCIPAL, cents: 5000n, at: 1_756_000_000n };
const opts = { claimNonce: hex(0x55), issuerKeyId: hex(0x44) };

describe('issuer adapter', () => {
  it('builds a well-formed claim message', () => {
    const m = processor().build(payout, opts);
    expect(m.version).toBe(PROTOCOL.SIGNED_MESSAGE_VERSION);
    expect(m.amount).toBe(5000n);
    expect(m.recipientId).toBe(PRINCIPAL);
    expect(m.tier).toBe(AssuranceTier.IssuerAttested);
  });

  it('stamps the tier from the adapter, not from the payout', () => {
    // And the contract compares it against the registry, so an adapter that
    // overstates its tier does not gain anything — its claims stop working.
    expect(processor(AssuranceTier.SelfDeclared).build(payout, opts).tier).toBe(
      AssuranceTier.SelfDeclared,
    );
  });

  it('REQUIRES a claim nonce rather than generating one', () => {
    // Generating randomness silently would make claims irreproducible for the
    // issuer's own reconciliation, and a duplicate is spent-once at the
    // contract, so the caller must own this value.
    expect(() => processor().build(payout, { ...opts, claimNonce: 'short' })).toThrow(
      /claimNonce must be 32-byte hex/,
    );
  });

  it('rejects values that cannot fit the wire format', () => {
    const a = processor();
    expect(() => a.build({ ...payout, cents: -1n }, opts)).toThrow(/negative/);
    expect(() => a.build({ ...payout, cents: 1n << 128n }, opts)).toThrow(/128 bits/);
    expect(() => a.build({ ...payout, at: 1n << 64n }, opts)).toThrow(/64 bits/);
    expect(() => a.build({ ...payout, to: '0xdead' }, opts)).toThrow(/recipientId/);
  });

  it('rejects a currency that will not survive the 8-byte slot', () => {
    const a = defineIssuerAdapter<Payout>({
      name: 'x',
      tier: AssuranceTier.IssuerAttested,
      toClaim: (p) => ({ recipientId: p.to, amount: p.cents, currency: 'TOOLONGXX', occurredAt: p.at }),
    });
    expect(() => a.build(payout, opts)).toThrow(/1\.\.8 bytes/);
  });

  it('NEVER takes the signing key — the signer is injected', async () => {
    // A kit that took the key would be asking every integrator to hand it over.
    const signer = vi.fn(async () => ({ announcement: { x: 1n, y: 2n }, response: 3n }));
    const a = processor();
    const m = a.build(payout, opts);
    const claim = await a.sign(m, signer);

    expect(signer).toHaveBeenCalledWith(m);
    expect(claim.message).toBe(m);
    expect(JSON.stringify(a)).not.toMatch(/sk|secret|privateKey/i);
  });
});
