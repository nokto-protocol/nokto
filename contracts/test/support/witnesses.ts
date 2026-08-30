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
}

const UNSIGNED = { announcement: { x: 0n, y: 0n }, response: 0n };

export const emptyPrivateState = (
  sk: Uint8Array,
  over: Partial<AccountPrivateState> = {},
): AccountPrivateState => ({
  sk,
  balance: 0n,
  nonce: new Uint8Array(32),
  signature: UNSIGNED,
  ...over,
});

export const accountWitnesses = {
  secretKey: ({ privateState }: any) => [privateState, privateState.sk],
  positionBalance: ({ privateState }: any) => [privateState, privateState.balance],
  positionNonce: ({ privateState }: any) => [privateState, privateState.nonce],
  claimSignature: ({ privateState }: any) => [privateState, privateState.signature],
};
