import type { AssuranceTier, HolderType } from './constants.js';

/**
 * An account's committed running total. Aggregation is hierarchical: a
 * composition folds a source's already-committed aggregate into the
 * principal's in one bounded step, rather than walking the subtree. That is
 * what keeps a disclosure proof's cost independent of graph size — someone
 * with forty income sources proves as cheaply as someone with two.
 */
export interface AccountAggregate {
  total: bigint;
  periodStart: bigint;
  periodEnd: bigint;
  /** the WEAKEST contributing tier; an aggregate is only as trustworthy as its worst input */
  minTier: AssuranceTier;
  eventCount: bigint;
  foldNonce: string;
}

export interface AccountRecord {
  /** hex Bytes<32>, a domain-separated hash of the holder's secret */
  accountId: string;
  holderType: HolderType;
  /** hex Bytes<32> — the passport this account is bound to */
  passportId: string;
}
