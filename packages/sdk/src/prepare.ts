import {
  DOMAIN,
  PREDICATE,
  PredicateType,
  type AssuranceTier,
  type DisclosurePredicate,
  type SignedIncomeMessage,
} from '@nokto-protocol/schema';
import type { UnprovenOperation } from './types.js';

const hex32 = (h: string, what: string): string => {
  const s = h.startsWith('0x') ? h.slice(2) : h;
  if (!/^[0-9a-fA-F]{64}$/.test(s)) throw new RangeError(`${what} must be 32-byte hex`);
  return s.toLowerCase();
};

export interface DisclosureRequest extends DisclosurePredicate {
  /** Exactly one verifier. A grant is not a bearer token. */
  verifierId: string;
  /** Chosen by the verifier and bound into the proof, so it cannot be replayed. */
  challenge: string;
}

/**
 * Prepare a disclosure.
 *
 * Returns the operation UNPROVEN. Nothing here touches a secret: the caller's
 * aggregate and its commitment randomness are named in `proverInputs` for the
 * prove step to resolve locally.
 */
export function prepareDisclosure(r: DisclosureRequest): UnprovenOperation {
  const predicate = PREDICATE[PredicateType.IncomeAtLeast];
  if (r.type !== PredicateType.IncomeAtLeast) {
    // Predicates are append-only; an unknown one means a newer SDK is needed,
    // never that this one should guess.
    throw new RangeError(`unsupported predicate: ${r.type}`);
  }
  if (r.periodEnd < r.periodStart) throw new RangeError('period ends before it starts');
  if (r.threshold < 0n) throw new RangeError('threshold must not be negative');

  return {
    kind: 'disclosure',
    circuit: predicate.circuit,
    publicArgs: [
      hex32(r.principalId, 'principalId'),
      hex32(r.verifierId, 'verifierId'),
      r.threshold,
      r.minTier,
      r.periodStart,
      r.periodEnd,
      hex32(r.challenge, 'challenge'),
    ],
    proverInputs: {
      // Resolved locally at prove time from the holder's own state.
      needs: ['disclosureAggregate', 'disclosureAggregateNonce', 'secretKey'],
    },
  };
}

export interface GrantRequest {
  verifierId: string;
  predicate: DisclosurePredicate;
  validUntil: bigint;
  /** Computed by the caller with the same helper the circuit uses. */
  paramsHash: string;
}

/**
 * Prepare a grant.
 *
 * There is deliberately no `principalId` here. The circuit derives it from the
 * caller's secret, so no service can turn a partner's request into a
 * permission — see `contracts/parts/consent.compact`.
 */
export function prepareGrant(r: GrantRequest): UnprovenOperation {
  if (r.predicate.type !== PredicateType.IncomeAtLeast) {
    throw new RangeError(`unsupported predicate: ${r.predicate.type}`);
  }
  return {
    kind: 'grant',
    circuit: 'grantDisclosure',
    publicArgs: [
      hex32(r.verifierId, 'verifierId'),
      BigInt(PREDICATE[PredicateType.IncomeAtLeast].id),
      hex32(r.paramsHash, 'paramsHash'),
      r.validUntil,
    ],
    proverInputs: { needs: ['secretKey'] },
  };
}

export function prepareRecordIncome(m: SignedIncomeMessage): UnprovenOperation {
  return {
    kind: 'income',
    circuit: 'recordIncome',
    publicArgs: [
      BigInt(m.version),
      m.amount,
      m.currency,
      m.occurredAt,
      hex32(m.issuerKeyId, 'issuerKeyId'),
      BigInt(m.tier),
      hex32(m.claimNonce, 'claimNonce'),
    ],
    // recipientId is absent on purpose: the circuit derives it from the
    // caller's secret, which is what stops a signature being replayed into
    // someone else's account.
    proverInputs: {
      needs: ['secretKey', 'claimSignature', 'ownAggregate', 'ownAggregateNonce'],
    },
  };
}

export interface ComposeRequest {
  principalId: string;
  attributionBps: number;
  entitlementBps: number;
  nonce: string;
}

export function prepareCompose(r: ComposeRequest): UnprovenOperation {
  for (const [name, v] of [
    ['attributionBps', r.attributionBps],
    ['entitlementBps', r.entitlementBps],
  ] as const) {
    if (!Number.isInteger(v) || v < 0 || v > 10000) {
      throw new RangeError(`${name} must be an integer in 0..10000`);
    }
  }
  return {
    kind: 'composition',
    circuit: 'createComposition',
    publicArgs: [
      hex32(r.principalId, 'principalId'),
      BigInt(r.attributionBps),
      BigInt(r.entitlementBps),
      hex32(r.nonce, 'nonce'),
    ],
    // sourceId is absent on purpose: the source authorizes, and the circuit
    // derives it from the caller.
    proverInputs: { needs: ['secretKey'] },
  };
}

/** Re-exported so a holder and a verifier agree on what a grant covers. */
export const PREDICATE_DOMAIN = DOMAIN.predIncomeAtLeast;
export type { AssuranceTier };
