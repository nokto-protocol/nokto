import { describe, expect, it } from 'vitest';
import { findForbiddenClaims } from '../src/copy-check.js';

describe('findForbiddenClaims', () => {
  it('flags social proof', () => {
    expect(findForbiddenClaims('Trusted by leading lenders')).toHaveLength(1);
  });

  it('flags social proof phrased with a definite article', () => {
    // "trusted by the" cannot be safely excluded: this exact phrasing is a
    // live social-proof claim, and no technical "trusted by the <actor>"
    // usage exists anywhere in this repo's real prose to justify a carve-out.
    expect(findForbiddenClaims("Trusted by the world's leading banks.")).toHaveLength(1);
  });

  it('flags production-readiness claims', () => {
    expect(findForbiddenClaims('production-ready today')).toHaveLength(1);
    expect(findForbiddenClaims('This is production ready.')).toHaveLength(1);
  });

  it('flags audit claims', () => {
    expect(findForbiddenClaims('Security audited by Hacken')).toHaveLength(1);
  });

  it('flags volume figures made as a claim about value handled', () => {
    expect(findForbiddenClaims('Over $32 billion secured')).toHaveLength(1);
    expect(findForbiddenClaims('$4.2M processed')).toHaveLength(1);
  });

  it('flags long digit-string currency figures with no scale word, as a claim', () => {
    expect(findForbiddenClaims('$32,000,000,000 secured')).toHaveLength(1);
  });

  it('flags deployment claims', () => {
    expect(findForbiddenClaims('Now live on Midnight mainnet')).toHaveLength(1);
  });

  // The words the status page, README, and governance docs must be free to use.
  it('does not flag honest negations', () => {
    expect(findForbiddenClaims('Unaudited, and not published to npm.')).toHaveLength(0);
    expect(findForbiddenClaims('No external review has been done.')).toHaveLength(0);
    expect(findForbiddenClaims('It is not ready to be depended on.')).toHaveLength(0);
    expect(
      findForbiddenClaims('This code has not been audited by any external firm.'),
    ).toHaveLength(0);
  });

  it('does not flag the word audit in a governance context', () => {
    expect(findForbiddenClaims('anyone auditing the chain needs them')).toHaveLength(0);
  });

  it('does not flag a bare currency figure with no value-handled claim nearby', () => {
    // The real sentence from website/docs/content/site/concepts/
    // disclosure-and-consent.md: the two figures are the explanation
    // (grant-binding requires the exact argument, not an approximation),
    // not an assertion the protocol has processed money.
    expect(
      findForbiddenClaims(
        'Without binding the exact arguments, permission to prove "income over $1,000" would silently also permit "income over $1,000,000", which is a materially different disclosure the holder never agreed to.',
      ),
    ).toHaveLength(0);
    expect(findForbiddenClaims('the threshold is set at $1 million')).toHaveLength(0);
  });

  it('reports what matched and why', () => {
    const [finding] = findForbiddenClaims('Trusted by everyone');
    expect(finding.match.toLowerCase()).toContain('trusted by');
    expect(finding.why).toMatch(/social proof|alpha/i);
  });
});
