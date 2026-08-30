/**
 * The `prepare -> prove -> submit` grammar.
 *
 * The split is a custody boundary, not a convenience. `prepare` runs anywhere;
 * `prove` runs on the machine that holds the secrets and is the ONLY step that
 * touches `proverInputs`; `submit` carries the proof and the public arguments
 * and nothing else. A service can offer prepare and submit without ever being
 * in a position to see a user's witness data — the shape of the types enforces
 * it rather than a policy promising it.
 */

/** Arguments that become public inputs to the circuit. Safe to transmit. */
export type PublicArgs = readonly (bigint | string | number | boolean)[];

export interface UnprovenOperation {
  kind: 'income' | 'composition' | 'grant' | 'disclosure' | 'claim';
  circuit: string;
  publicArgs: PublicArgs;
  /**
   * Everything the prover needs locally: secrets, Merkle paths, aggregate
   * preimages. NEVER serialised into a submission. `submit` refuses an object
   * that still carries this field.
   */
  proverInputs: Readonly<Record<string, unknown>>;
  proof?: never;
}

export interface ProvenOperation {
  kind: UnprovenOperation['kind'];
  circuit: string;
  publicArgs: PublicArgs;
  proof: Uint8Array;
  /** Absent by construction — a proven operation carries no witness data. */
  proverInputs?: never;
}

/** Supplied by the caller. Runs locally; never a remote call. */
export type Prover = (op: UnprovenOperation) => Promise<Uint8Array>;

/** Supplied by the caller. Broadcasts a proven operation. */
export type Submitter = (op: ProvenOperation) => Promise<{ txId: string }>;
