/**
 * How a subject's binding was established.
 *
 * Midnight Passport is still in development. Nokto therefore ships an interim,
 * self-asserted binding and treats the binding *scheme* as data rather than as
 * an assumption baked into the contracts. When Passport ships, it becomes a new
 * scheme alongside this one — not a rewrite of everything that depends on it.
 *
 * Append-only, exactly like PREDICATE: a verifier that pinned a scheme must
 * keep working forever. New schemes are added; existing ones never change
 * meaning.
 *
 * Lower is weaker here — the opposite of AssuranceTier — because schemes are
 * added over time in increasing order of strength and a verifier asks for a
 * MINIMUM. Use BINDING_SCHEME_ORDER rather than comparing names.
 */
export const BindingScheme = {
  /**
   * Interim. The holder asserts their own holder type and controls the secret
   * behind their subject id. Proves control of a key, and nothing about who
   * holds it. Every Phase 1 binding uses this.
   */
  SelfAsserted: 1,
  /**
   * Reserved for Midnight Passport. Not implemented — the id is allocated now
   * so that when it ships it is an addition rather than a renumbering, and so
   * that verifiers can already express "I will not accept self-asserted".
   */
  MidnightPassport: 2,
} as const;
export type BindingScheme = (typeof BindingScheme)[keyof typeof BindingScheme];

/** Weakest first. A verifier states a minimum; anything at or after it passes. */
export const BINDING_SCHEME_ORDER: readonly BindingScheme[] = [
  BindingScheme.SelfAsserted,
  BindingScheme.MidnightPassport,
];

/** Schemes a deployed contract can actually issue today. */
export const IMPLEMENTED_BINDING_SCHEMES: readonly BindingScheme[] = [
  BindingScheme.SelfAsserted,
];

export function bindingSchemeAtLeast(
  actual: BindingScheme,
  minimum: BindingScheme,
): boolean {
  return (
    BINDING_SCHEME_ORDER.indexOf(actual) >= BINDING_SCHEME_ORDER.indexOf(minimum)
  );
}

/**
 * A subject's binding record.
 *
 * `subjectId` is NOT issued by the binding scheme — it is derived from the
 * holder's own secret (see `deriveIdentity`). That is what makes the scheme
 * replaceable: accounts, compositions, and income logs all reference the
 * subject id, so re-binding a subject under a stronger scheme leaves every one
 * of them intact. The binding is metadata *about* a subject, never the
 * subject's identity.
 */
export interface SubjectBinding {
  /** hex Bytes<32>, derived from the holder's secret — stable across schemes */
  subjectId: string;
  holderType: import('./constants.js').HolderType;
  scheme: BindingScheme;
  boundAt: bigint;
  active: boolean;
}
