import { describe, expect, it } from 'vitest';
import { collectNips, parseNip } from '../src/nip.js';
import { findRepoRoot } from '../src/content.js';
import { join } from 'node:path';

const sample = [
  '# NIP-0007: Add a currency-scoped predicate',
  '',
  '| | |',
  '|---|---|',
  '| **Status** | Review |',
  '| **Type** | Standards |',
].join('\n');

describe('parseNip', () => {
  it('reads the number and title from the heading', () => {
    const nip = parseNip(sample, '0007-currency-predicate.md');
    expect(nip.number).toBe(7);
    expect(nip.title).toBe('Add a currency-scoped predicate');
  });

  it('reads the status from the table', () => {
    expect(parseNip(sample, '0007-currency-predicate.md').status).toBe('Review');
  });

  it('rejects a status outside the lifecycle', () => {
    const bad = sample.replace('Review', 'Probably Fine');
    expect(() => parseNip(bad, '0007-x.md')).toThrow(/Probably Fine/);
  });

  it('throws when the status row is missing', () => {
    expect(() => parseNip('# NIP-0007: x', '0007-x.md')).toThrow(/status/i);
  });
});

describe('collectNips', () => {
  it('finds the process document and returns it sorted', () => {
    const nips = collectNips(join(findRepoRoot(), 'docs/governance/nip'));
    expect(nips[0].number).toBe(0);
    expect(nips[0].status).toBe('Accepted');
  });

  it('ignores the template', () => {
    const nips = collectNips(join(findRepoRoot(), 'docs/governance/nip'));
    expect(nips.some((n) => n.path.endsWith('template.md'))).toBe(false);
  });
});
