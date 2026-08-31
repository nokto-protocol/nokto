/**
 * Standalone disclosure verification.
 *
 * A verifier is not an integrator. This module is importable on its own
 * (`@nokto-protocol/sdk/verify`) and pulls in nothing from the rest of the SDK —
 * no prepare, no prove, no submit, no Midnight client. If checking a proof ever
 * requires the machinery for producing one, the trust model has broken and the
 * boundary is in the wrong place.
 */

/** Everything a proof asserts publicly. Nothing here is private to the holder. */
export interface DisclosureClaim {
  principalId: string;
  verifierId: string;
  threshold: bigint;
  minTier: number;
  periodStart: bigint;
  periodEnd: bigint;
  challenge: string;
}

export interface DisclosureProof {
  circuit: string;
  claim: DisclosureClaim;
  proof: Uint8Array;
}

/** What the verifier expected, to compare against what the proof asserts. */
export interface Expectation {
  verifierId: string;
  /** The exact challenge this verifier issued for this request. */
  challenge: string;
  threshold: bigint;
  minTier: number;
  periodStart: bigint;
  periodEnd: bigint;
  principalId?: string;
}

export type VerifyFailure =
  | 'wrong-circuit'
  | 'not-addressed-to-this-verifier'
  | 'challenge-mismatch'
  | 'threshold-mismatch'
  | 'tier-mismatch'
  | 'period-mismatch'
  | 'principal-mismatch'
  | 'invalid-proof';

export type VerifyResult =
  | { ok: true; claim: DisclosureClaim }
  | { ok: false; reason: VerifyFailure };

/** Checks the cryptographic proof itself against the circuit's verifier key. */
export type ProofChecker = (p: DisclosureProof) => boolean | Promise<boolean>;

const eqHex = (a: string, b: string) =>
  a.replace(/^0x/, '').toLowerCase() === b.replace(/^0x/, '').toLowerCase();

/**
 * Verify a disclosure.
 *
 * Checks the claim against what this verifier actually asked for BEFORE
 * checking the proof, because a cryptographically valid proof of a different
 * statement is the more dangerous failure: it looks like success.
 *
 * A `minTier` mismatch is rejected in EITHER direction. A proof at a weaker
 * tier than requested is obviously unacceptable; one at a stronger tier is also
 * refused, because silently accepting it means the verifier's records say it
 * checked something it did not.
 */
export async function verifyDisclosure(
  p: DisclosureProof,
  expected: Expectation,
  checkProof: ProofChecker,
): Promise<VerifyResult> {
  const c = p.claim;

  if (p.circuit !== 'discloseIncomeAtLeast') return { ok: false, reason: 'wrong-circuit' };
  if (!eqHex(c.verifierId, expected.verifierId)) {
    return { ok: false, reason: 'not-addressed-to-this-verifier' };
  }
  if (!eqHex(c.challenge, expected.challenge)) {
    return { ok: false, reason: 'challenge-mismatch' };
  }
  if (c.threshold !== expected.threshold) return { ok: false, reason: 'threshold-mismatch' };
  if (c.minTier !== expected.minTier) return { ok: false, reason: 'tier-mismatch' };
  if (c.periodStart !== expected.periodStart || c.periodEnd !== expected.periodEnd) {
    return { ok: false, reason: 'period-mismatch' };
  }
  if (expected.principalId !== undefined && !eqHex(c.principalId, expected.principalId)) {
    return { ok: false, reason: 'principal-mismatch' };
  }

  if (!(await checkProof(p))) return { ok: false, reason: 'invalid-proof' };
  return { ok: true, claim: c };
}
