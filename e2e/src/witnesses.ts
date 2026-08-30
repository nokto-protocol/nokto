/**
 * Witnesses for the composed account contract, mirroring
 * `contracts/test/support/witnesses.ts`.
 *
 * Duplicated rather than imported because that file lives in the contracts
 * package's test tree, which is not an export. If the two drift, the devnet run
 * stops matching the simulator run — which is the whole point of running both.
 */
export interface AggregateValue {
  total: bigint;
  periodStart: bigint;
  periodEnd: bigint;
  minTier: bigint;
  eventCount: bigint;
}

export interface AccountPrivateState {
  sk: Uint8Array;
  balance: bigint;
  nonce: Uint8Array;
  signature: unknown;
  ownAggregate: AggregateValue;
  ownAggregateNonce: Uint8Array;
  sourceAggregate: AggregateValue;
  sourceAggregateNonce: Uint8Array;
  principalAggregate: AggregateValue;
  principalAggregateNonce: Uint8Array;
  compositionPath: unknown;
  compositionNonce: Uint8Array;
  attributionQuotient: bigint;
  attributionRemainder: bigint;
  disclosureAggregate: AggregateValue;
  disclosureAggregateNonce: Uint8Array;
}

export const EMPTY_AGGREGATE: AggregateValue = {
  total: 0n,
  periodStart: 0n,
  periodEnd: 0n,
  minTier: 3n,
  eventCount: 0n,
};

const UNSIGNED = { announcement: { x: 0n, y: 0n }, response: 0n };
const EMPTY_PATH = { leaf: new Uint8Array(32), path: [] as unknown[] };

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
  sourceAggregateNonce: ({ privateState }: any) => [privateState, privateState.sourceAggregateNonce],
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

export const sk = (n: number): Uint8Array => {
  const a = new Uint8Array(32);
  a[31] = n;
  return a;
};
