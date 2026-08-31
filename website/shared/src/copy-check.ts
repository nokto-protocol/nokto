export interface Finding {
  pattern: string;
  match: string;
  why: string;
}

/**
 * Claims a pre-audit, unpublished, undeployed protocol cannot make.
 *
 * Deliberately narrow. A checker that flags honest prose gets switched off
 * within a week, and a check that is off is worse than one that never
 * existed — so "unaudited", "no external review", and "not ready" must all
 * pass cleanly. These patterns match assertions, not vocabulary.
 */
const RULES: Array<{ re: RegExp; why: string }> = [
  { re: /\btrusted by\b/i, why: 'social proof; there are no users to cite' },
  { re: /\bproduction[- ]ready\b/i, why: 'the protocol is alpha and undeployed' },
  { re: /\b(security )?audited by\b/i, why: 'no external audit has been done' },
  { re: /\bbattle[- ]tested\b/i, why: 'it has not run against a network' },
  { re: /\bsecure by default\b/i, why: 'a claim about an unaudited implementation' },
  { re: /\$\s?[\d,.]+\s?(billion|million|bn\b|m\b)/i, why: 'no value has been processed' },
  { re: /\benterprise[- ]grade\b/i, why: 'marketing register; says nothing checkable' },
];

export function findForbiddenClaims(text: string): Finding[] {
  const findings: Finding[] = [];
  for (const { re, why } of RULES) {
    const m = text.match(re);
    if (m) findings.push({ pattern: re.source, match: m[0], why });
  }
  return findings;
}
