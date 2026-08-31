export interface Finding {
  pattern: string;
  match: string;
  why: string;
}

interface Rule {
  re: RegExp;
  why: string;
  /**
   * When true, a match preceded by a negation cue ("not", "never", "no",
   * "has not", ...) within NEGATION_WINDOW characters is suppressed. Only
   * set on rules whose honest phrasing is a negated form of the claim
   * itself — e.g. "has not been audited by" — so a real, unnegated claim
   * elsewhere in the same page is still caught. Negation is evaluated per
   * occurrence: every match of the rule on the page is checked
   * independently, so an early negated instance never shadows a later,
   * real, unnegated claim of the same rule.
   */
  negatable?: boolean;
  /**
   * When true, a match only counts if a value-handled claim word
   * ("secured", "processed", "under management", ...) appears within
   * VALUE_CLAIM_WINDOW characters. A bare dollar figure is a number, not
   * a claim — see the currency rules below for why this exists.
   */
  requiresValueClaim?: boolean;
}

/**
 * Claims a pre-audit, unpublished, undeployed protocol cannot make.
 *
 * Deliberately narrow. A checker that flags honest prose gets switched off
 * within a week, and a check that is off is worse than one that never
 * existed — so "unaudited", "no external review", and "not ready" must all
 * pass cleanly. These patterns match assertions, not vocabulary.
 */
const RULES: Rule[] = [
  // No exclusion for "trusted by the <actor>": that shape was tried and
  // reverted. It let "Trusted by the world's leading banks" — exactly the
  // social-proof claim this rule exists to catch — through silently, and a
  // repo-wide search turned up no real "trusted by the <technical actor>"
  // prose anywhere in this codebase to justify a narrow, enumerated
  // carve-out (see copy-check.test.ts for the search and the call). A
  // false positive here costs an author a rewrite; a missed marketing
  // claim ships. Unqualified "trusted by" stays.
  { re: /\btrusted by\b/i, why: 'social proof; there are no users to cite' },
  { re: /\bproduction[- ]ready\b/i, why: 'the protocol is alpha and undeployed' },
  {
    re: /\b(security )?audited by\b/i,
    why: 'no external audit has been done',
    negatable: true,
  },
  { re: /\bbattle[- ]tested\b/i, why: 'it has not run against a network' },
  { re: /\bsecure by default\b/i, why: 'a claim about an unaudited implementation' },
  // A bare dollar figure is a number, not a claim — "the threshold is set
  // at $1 million" and "income over $1,000,000" (an illustrative example
  // in the disclosure-and-consent doc) are both honest prose that happen
  // to contain a large figure. Only a figure paired with a
  // value-handled claim word nearby ("secured", "processed", ...) is an
  // assertion the protocol cannot make.
  {
    re: /\$\s?[\d,.]+\s?(billion|million|bn\b|m\b)/i,
    why: 'no value has been processed',
    requiresValueClaim: true,
  },
  // Catches a currency figure written as a long digit run with no scale
  // word ("$32,000,000,000") — the rule above requires "billion"/"M" and
  // misses this phrasing entirely. Same value-claim requirement applies.
  {
    re: /\$\s?(?:\d{1,3}(?:,\d{3}){2,}|\d{7,})(?:\.\d+)?/,
    why: 'no value has been processed',
    requiresValueClaim: true,
  },
  { re: /\benterprise[- ]grade\b/i, why: 'marketing register; says nothing checkable' },
  // The protocol has never been deployed to a live network. "mainnet"
  // specifically (not testnet/devnet, which legitimate developer
  // instructions reference constantly) is what makes this an overclaim.
  {
    re: /\b(live|deployed|launched)\s+on\s+(the\s+)?(midnight\s+)?mainnet\b/i,
    why: 'the protocol has never been deployed to a live network',
  },
];

const NEGATION_WINDOW = 40;
const NEGATION_RE = /\b(not|never|no|isn't|wasn't|hasn't|doesn't|does not|has not)\b/i;

function isNegated(text: string, index: number): boolean {
  const start = Math.max(0, index - NEGATION_WINDOW);
  return NEGATION_RE.test(text.slice(start, index));
}

const VALUE_CLAIM_WINDOW = 30;
const VALUE_CLAIM_RE =
  /\b(secured|processed|locked|volume|tvl|handled|moved|tokenized|in assets|under management)\b/i;

function hasValueClaimContext(text: string, index: number, matchLength: number): boolean {
  const start = Math.max(0, index - VALUE_CLAIM_WINDOW);
  const end = Math.min(text.length, index + matchLength + VALUE_CLAIM_WINDOW);
  return VALUE_CLAIM_RE.test(text.slice(start, end));
}

export function findForbiddenClaims(text: string): Finding[] {
  const findings: Finding[] = [];
  for (const { re, why, negatable, requiresValueClaim } of RULES) {
    // Every occurrence of the rule on the page is examined independently —
    // not just the first — so an early honest (negated, or non-claim)
    // instance never shadows a later real claim of the same rule. `re` may
    // lack the `g` flag (matchAll requires it), so a fresh global copy is
    // built from its source rather than mutating the rule itself.
    const globalRe = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
    for (const m of text.matchAll(globalRe)) {
      const index = m.index ?? 0;
      if (negatable && isNegated(text, index)) continue;
      if (requiresValueClaim && !hasValueClaimContext(text, index, m[0].length)) continue;
      findings.push({ pattern: re.source, match: m[0], why });
    }
  }
  return findings;
}
