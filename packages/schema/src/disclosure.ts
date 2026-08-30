import type { AssuranceTier, PredicateType } from './constants.js';

export interface DisclosurePredicate {
  type: PredicateType;
  principalId: string;
  periodStart: bigint;
  periodEnd: bigint;
  /** the proof will not construct over events weaker than this */
  minTier: AssuranceTier;
  threshold: bigint;
  currency: string;
}

/**
 * The holder's permission for one verifier to receive one predicate answer.
 *
 * Being *able* to construct a proof is not the same as having *permitted* one.
 * Every disclosure circuit checks a grant, so selective disclosure is a
 * permission the holder issues rather than a capability they happen to hold.
 *
 * `grantId` is derived from everything the grant authorizes, so a grant can
 * never be widened after issue — only a new grant can authorize more — and no
 * party other than the holder can issue one covering that holder.
 */
export interface DisclosureGrant {
  grantId: string;
  principalId: string;
  /** exactly one verifier; grants are not bearer tokens */
  verifierId: string;
  predicateType: PredicateType;
  /** binds the grant to specific predicate arguments, not just a predicate kind */
  paramsHash: string;
  validFrom: bigint;
  validUntil: bigint;
  nonce: string;
}
