import { describe, expect, it } from 'vitest';
// Imported from the standalone entry point ON PURPOSE. A verifier must be able
// to check a proof without pulling in prepare, prove, submit, or any Midnight
// client — if checking a proof needs the machinery for producing one, the trust
// model has broken.
import { verifyDisclosure, type DisclosureProof, type Expectation } from '../src/verify.js';

const hex = (b: number) => b.toString(16).padStart(2, '0').repeat(32);
const PRINCIPAL = hex(0x11);
const VERIFIER = hex(0x22);
const OTHER_VERIFIER = hex(0x99);
const CHALLENGE = hex(0x33);

const accept = async () => true;
const reject = async () => false;

const claim = () => ({
  principalId: PRINCIPAL,
  verifierId: VERIFIER,
  threshold: 500n,
  minTier: 1,
  periodStart: 0n,
  periodEnd: 9_999_999_999n,
  challenge: CHALLENGE,
});

const proofOf = (over: Partial<ReturnType<typeof claim>> = {}): DisclosureProof => ({
  circuit: 'discloseIncomeAtLeast',
  claim: { ...claim(), ...over },
  proof: new Uint8Array([1, 2, 3]),
});

const expectation = (over: Partial<Expectation> = {}): Expectation => ({
  verifierId: VERIFIER,
  challenge: CHALLENGE,
  threshold: 500n,
  minTier: 1,
  periodStart: 0n,
  periodEnd: 9_999_999_999n,
  ...over,
});

describe('verifyDisclosure', () => {
  it('accepts a proof of exactly what was asked', async () => {
    const r = await verifyDisclosure(proofOf(), expectation(), accept);
    expect(r.ok).toBe(true);
  });

  it('REFUSES a proof addressed to another verifier', async () => {
    // A proof handed on by its intended recipient is not thereby valid here.
    const r = await verifyDisclosure(proofOf(), expectation({ verifierId: OTHER_VERIFIER }), accept);
    expect(r).toEqual({ ok: false, reason: 'not-addressed-to-this-verifier' });
  });

  it('REFUSES a replayed proof', async () => {
    // The challenge is what makes a proof answer THIS request rather than an
    // earlier one — nothing is written on chain to make it stale.
    const r = await verifyDisclosure(proofOf(), expectation({ challenge: hex(0x44) }), accept);
    expect(r).toEqual({ ok: false, reason: 'challenge-mismatch' });
  });

  it('REFUSES a proof of a different threshold', async () => {
    const r = await verifyDisclosure(proofOf({ threshold: 1n }), expectation(), accept);
    expect(r).toEqual({ ok: false, reason: 'threshold-mismatch' });
  });

  it('REFUSES a stronger tier than requested, not only a weaker one', async () => {
    // Silently accepting a stronger proof means the verifier's records say it
    // checked something it did not check.
    const weaker = await verifyDisclosure(proofOf({ minTier: 3 }), expectation({ minTier: 1 }), accept);
    expect(weaker).toEqual({ ok: false, reason: 'tier-mismatch' });

    const stronger = await verifyDisclosure(proofOf({ minTier: 1 }), expectation({ minTier: 3 }), accept);
    expect(stronger).toEqual({ ok: false, reason: 'tier-mismatch' });
  });

  it('REFUSES a different period', async () => {
    const r = await verifyDisclosure(proofOf({ periodEnd: 5n }), expectation(), accept);
    expect(r).toEqual({ ok: false, reason: 'period-mismatch' });
  });

  it('REFUSES a proof about a different principal when one was named', async () => {
    const r = await verifyDisclosure(
      proofOf({ principalId: hex(0xaa) }),
      expectation({ principalId: PRINCIPAL }),
      accept,
    );
    expect(r).toEqual({ ok: false, reason: 'principal-mismatch' });
  });

  it('REFUSES a proof for a different circuit', async () => {
    const r = await verifyDisclosure(
      { ...proofOf(), circuit: 'somethingElse' },
      expectation(),
      accept,
    );
    expect(r).toEqual({ ok: false, reason: 'wrong-circuit' });
  });

  it('REFUSES a cryptographically invalid proof', async () => {
    const r = await verifyDisclosure(proofOf(), expectation(), reject);
    expect(r).toEqual({ ok: false, reason: 'invalid-proof' });
  });

  it('checks the claim BEFORE the proof', async () => {
    // A valid proof of a different statement is the dangerous case: it looks
    // like success. The claim check must not depend on the proof checker
    // having been run, or a permissive checker would mask it.
    let called = false;
    const r = await verifyDisclosure(proofOf(), expectation({ challenge: hex(0x44) }), async () => {
      called = true;
      return true;
    });
    expect(r.ok).toBe(false);
    expect(called).toBe(false);
  });

  it('tolerates 0x prefixes and case on either side', async () => {
    const r = await verifyDisclosure(
      proofOf({ verifierId: '0x' + VERIFIER.toUpperCase() }),
      expectation(),
      accept,
    );
    expect(r.ok).toBe(true);
  });
});
