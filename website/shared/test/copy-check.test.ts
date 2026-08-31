import { describe, expect, it } from 'vitest';
import { findForbiddenClaims } from '../src/copy-check.js';

describe('findForbiddenClaims', () => {
  it('flags social proof', () => {
    expect(findForbiddenClaims('Trusted by leading lenders')).toHaveLength(1);
  });

  it('flags production-readiness claims', () => {
    expect(findForbiddenClaims('production-ready today')).toHaveLength(1);
    expect(findForbiddenClaims('This is production ready.')).toHaveLength(1);
  });

  it('flags audit claims', () => {
    expect(findForbiddenClaims('Security audited by Hacken')).toHaveLength(1);
  });

  it('flags volume figures', () => {
    expect(findForbiddenClaims('Over $32 billion secured')).toHaveLength(1);
    expect(findForbiddenClaims('$4.2M processed')).toHaveLength(1);
  });

  it('flags long digit-string currency figures with no scale word', () => {
    expect(findForbiddenClaims('$32,000,000,000 secured')).toHaveLength(1);
  });

  it('flags deployment claims', () => {
    expect(findForbiddenClaims('Now live on Midnight mainnet')).toHaveLength(1);
  });

  // The words the status page and README must be free to use.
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

  it('does not flag trust-boundary language about a technical actor', () => {
    expect(findForbiddenClaims('trusted by the caller to hold')).toHaveLength(0);
  });

  it('reports what matched and why', () => {
    const [finding] = findForbiddenClaims('Trusted by everyone');
    expect(finding.match.toLowerCase()).toContain('trusted by');
    expect(finding.why).toMatch(/social proof|alpha/i);
  });
});
