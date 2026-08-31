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
   * elsewhere in the same page is still caught.
   */
  negatable?: boolean;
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
  // Excludes "trusted by the <actor>" — the shape technical trust-boundary
  // prose uses ("trusted by the caller", "trusted by the contract"). Social
  // proof reads "trusted by <plural/quantity>" without a definite article
  // ("trusted by leading lenders", "trusted by everyone"), so the exclusion
  // costs nothing against the real claim it targets.
  { re: /\btrusted by\b(?!\s+the\b)/i, why: 'social proof; there are no users to cite' },
  { re: /\bproduction[- ]ready\b/i, why: 'the protocol is alpha and undeployed' },
  {
    re: /\b(security )?audited by\b/i,
    why: 'no external audit has been done',
    negatable: true,
  },
  { re: /\bbattle[- ]tested\b/i, why: 'it has not run against a network' },
  { re: /\bsecure by default\b/i, why: 'a claim about an unaudited implementation' },
  { re: /\$\s?[\d,.]+\s?(billion|million|bn\b|m\b)/i, why: 'no value has been processed' },
  // Catches a currency figure written as a long digit run with no scale
  // word ("$32,000,000,000") — the previous rule required "billion"/"M"
  // and missed this phrasing entirely.
  {
    re: /\$\s?(?:\d{1,3}(?:,\d{3}){2,}|\d{7,})(?:\.\d+)?/,
    why: 'no value has been processed',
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

export function findForbiddenClaims(text: string): Finding[] {
  const findings: Finding[] = [];
  for (const { re, why, negatable } of RULES) {
    const m = text.match(re);
    if (!m) continue;
    if (negatable && isNegated(text, m.index ?? 0)) continue;
    findings.push({ pattern: re.source, match: m[0], why });
  }
  return findings;
}
