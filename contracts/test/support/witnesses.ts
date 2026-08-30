/**
 * Witnesses for the composed account contract.
 *
 * The contract includes every part, so its constructor demands EVERY witness —
 * even in a test that exercises only one part. Adding a part therefore breaks
 * every existing test unless the defaults live in one place. They do, here.
 *
 * All values come from private state, so a test changes behaviour with
 * `sim.as({...})` rather than by rebuilding the contract.
 */
export interface AccountPrivateState {
  /** the holder's secret; derives their identity */
  sk: Uint8Array;
  /** vault: the balance of the position being spent */
  balance: bigint;
  /** vault: that position's commitment randomness */
  nonce: Uint8Array;
  /** income: the issuer's signature over the claim */
  signature: unknown;
  /** income/fold: the caller's own aggregate and its commitment randomness */
  ownAggregate: AggregateValue;
  ownAggregateNonce: Uint8Array;
  /** fold: the source's aggregate, proven against its commitment */
  sourceAggregate: AggregateValue;
  sourceAggregateNonce: Uint8Array;
  /** fold: the principal's aggregate, proven against its commitment */
  principalAggregate: AggregateValue;
  principalAggregateNonce: Uint8Array;
  /** fold: membership proof for the composition carrying the weights */
  compositionPath: unknown;
  compositionNonce: Uint8Array;
  /** fold: floor(total * bps / 10000) and its remainder — Compact has no division */
  attributionQuotient: bigint;
  attributionRemainder: bigint;
  /** disclosure: the aggregate being proven about, and its commitment randomness */
  disclosureAggregate: AggregateValue;
  disclosureAggregateNonce: Uint8Array;
}

export interface AggregateValue {
  total: bigint;
  periodStart: bigint;
  periodEnd: bigint;
  minTier: bigint;
  eventCount: bigint;
}

export const EMPTY_AGGREGATE: AggregateValue = {
  total: 0n,
  periodStart: 0n,
  periodEnd: 0n,
  minTier: 3n,
  eventCount: 0n,
};

/** Split a weighted share the way the circuit verifies it. */
export const weightedShare = (total: bigint, bps: bigint) => ({
  attributionQuotient: (total * bps) / 10000n,
  attributionRemainder: (total * bps) % 10000n,
});

const EMPTY_PATH = { leaf: new Uint8Array(32), path: [] as unknown[] };

const UNSIGNED = { announcement: { x: 0n, y: 0n }, response: 0n };

export const emptyPrivateState = (
  sk: Uint8Array,
  over: Partial<AccountPrivateState> = {},
): AccountPrivateState => ({
  sk,
  balance: 0n,
  nonce: new Uint8Array(32),
  signature: UNSIGNED,
  ownAggregate: EMPTY_AGGREGATE,
  ownAggregateNonce: new Uint8Array(32),
  sourceAggregate: EMPTY_AGGREGATE,
  sourceAggregateNonce: new Uint8Array(32),
  principalAggregate: EMPTY_AGGREGATE,
  principalAggregateNonce: new Uint8Array(32),
  compositionPath: EMPTY_PATH,
  compositionNonce: new Uint8Array(32),
  attributionQuotient: 0n,
  attributionRemainder: 0n,
  disclosureAggregate: EMPTY_AGGREGATE,
  disclosureAggregateNonce: new Uint8Array(32),
  ...over,
});

export const accountWitnesses = {
  secretKey: ({ privateState }: any) => [privateState, privateState.sk],
  positionBalance: ({ privateState }: any) => [privateState, privateState.balance],
  positionNonce: ({ privateState }: any) => [privateState, privateState.nonce],
  claimSignature: ({ privateState }: any) => [privateState, privateState.signature],
  ownAggregate: ({ privateState }: any) => [privateState, privateState.ownAggregate],
  ownAggregateNonce: ({ privateState }: any) => [privateState, privateState.ownAggregateNonce],
  sourceAggregate: ({ privateState }: any) => [privateState, privateState.sourceAggregate],
  sourceAggregateNonce: ({ privateState }: any) => [
    privateState,
    privateState.sourceAggregateNonce,
  ],
  principalAggregate: ({ privateState }: any) => [privateState, privateState.principalAggregate],
  principalAggregateNonce: ({ privateState }: any) => [
    privateState,
    privateState.principalAggregateNonce,
  ],
  compositionPath: ({ privateState }: any) => [privateState, privateState.compositionPath],
  compositionNonce: ({ privateState }: any) => [privateState, privateState.compositionNonce],
  attributionQuotient: ({ privateState }: any) => [privateState, privateState.attributionQuotient],
  attributionRemainder: ({ privateState }: any) => [
    privateState,
    privateState.attributionRemainder,
  ],
  disclosureAggregate: ({ privateState }: any) => [privateState, privateState.disclosureAggregate],
  disclosureAggregateNonce: ({ privateState }: any) => [
    privateState,
    privateState.disclosureAggregateNonce,
  ],
};
