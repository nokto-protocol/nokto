/**
 * Who holds an account. Agents are not a special case — an agent account is an
 * account, and it composes into its owner exactly as a job composes into a
 * person. Nothing downstream branches on this value.
 */
export const HolderType = {
  Person: 'person',
  Company: 'company',
  Agent: 'agent',
} as const;
export type HolderType = (typeof HolderType)[keyof typeof HolderType];

/** Lower is stronger. An aggregate's tier is the MAXIMUM (weakest) of its contributors. */
export const AssuranceTier = {
  IssuerAttested: 1,
  RailObserved: 2,
  SelfDeclared: 3,
} as const;
export type AssuranceTier = (typeof AssuranceTier)[keyof typeof AssuranceTier];

/**
 * Protocol parameters. These are compile-time constants in the Compact
 * circuits; a conformance vector asserts the two agree. Values come from the
 * Task 1 measurements, not from taste — see
 * `docs/site/releases/v0.1.0.md`.
 */
export const PROTOCOL = {
  MAX_DEPTH: 4,
  /**
   * Chosen from a measurement on compiler 0.34.0: there the proving key
   * doubled from fan-in 2 to 4 to 8 and then stopped (x1.01 from 8 to 16)
   * because PLONK pads to a power-of-two domain, so 8 and 16 cost the same to
   * prove. That plateau is not re-established on compiler 0.37.0, where the
   * key is flat from 2 to 4 and doubles at 8 and again at 16. The value is
   * kept unchanged pending the batched fold; see
   * `docs/site/releases/v0.1.0.md`. Fan-in 32 has not compiled to completion
   * on either compiler.
   *
   * The fold is generated, not parameterised (Compact has no mutable locals),
   * so this constant DOCUMENTS what the deployed contract was generated with.
   * Changing it here changes nothing until the contract is regenerated.
   */
  MAX_FANIN: 16,
  INCOME_LOG_DEPTH: 24,
  VAULT_DEPTH: 20,
  COMPOSITION_DEPTH: 16,
  PASSPORT_DEPTH: 20,
  SIGNED_MESSAGE_VERSION: 1,
  /** Field elements in the canonical signed message. */
  SIGNED_MESSAGE_FIELDS: 11,
} as const;

/**
 * Predicate registry. Each entry is a distinct circuit with a distinct verifier
 * key. Entries are append-only: a verifier that pinned IncomeAtLeast v1 must
 * keep working forever, so v1 semantics never change. A new market need adds an
 * entry; it never edits one.
 */
export const PredicateType = {
  IncomeAtLeast: 'income_at_least',
} as const;
export type PredicateType = (typeof PredicateType)[keyof typeof PredicateType];

export const PREDICATE = {
  [PredicateType.IncomeAtLeast]: { id: 1, version: 1, circuit: 'discloseIncomeAtLeast' },
} as const;

/**
 * Domain separators. Every hash and commitment carries a distinct one —
 * commitment and nullifier domains must differ, or the two become linkable.
 */
export const DOMAIN = {
  passport: 'nokto:passport:v1',
  incomeEvent: 'nokto:income:commit:v1',
  incomeNul: 'nokto:income:nul:v1',
  vaultPos: 'nokto:vault:commit:v1',
  composition: 'nokto:composition:commit:v1',
  compNul: 'nokto:composition:nul:v1',
  foldNul: 'nokto:fold:nul:v1',
  aggregate: 'nokto:aggregate:commit:v1',
  identity: 'nokto:identity:v1',
  claimMsg: 'nokto:claim:msg:v1',
  issuerKey: 'nokto:issuer:key:v1',
  grant: 'nokto:grant:v1',
  predIncomeAtLeast: 'nokto:pred:income_at_least:v1',
} as const;

/**
 * Domain separators are padded to 32 bytes in-circuit, so none may exceed it.
 * `pad(32, ...)` is a compile error otherwise — asserted by a test rather than
 * discovered at build time.
 */
export const DOMAIN_MAX_BYTES = 32;
