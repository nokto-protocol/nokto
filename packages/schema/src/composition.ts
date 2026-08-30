/**
 * A directed edge in the composition graph: income earned by `sourceId` counts
 * toward `principalId`. Agents composing into their owner, jobs composing into
 * a person, and a company composing into its partners by equity are all this
 * one type. Corporate capital structure is not a subsystem; it is a weight.
 *
 * Weights are basis points (10000 = 100%) so circuit arithmetic stays integral.
 */
export interface Composition {
  sourceId: string;
  principalId: string;
  /** how much of the source's income counts toward the principal's total */
  attributionBps: number;
  /** how much of the source's value the principal is entitled to; summed across a source's edges, may never exceed 10000 */
  entitlementBps: number;
  validFrom: bigint;
  validUntil: bigint;
  nonce: string;
}
