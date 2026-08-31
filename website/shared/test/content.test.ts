import { describe, expect, it } from 'vitest';
import { extractSection, findRepoRoot, readRepoFile } from '../src/content.js';

describe('findRepoRoot', () => {
  it('finds the directory holding pnpm-workspace.yaml', () => {
    const root = findRepoRoot();
    expect(root.endsWith('/nokto')).toBe(true);
  });
});

describe('readRepoFile', () => {
  it('reads a file relative to the repo root', () => {
    expect(readRepoFile('GOVERNANCE.md')).toContain('Nokto is an open protocol');
  });

  it('throws a useful error for a missing file', () => {
    expect(() => readRepoFile('NOPE.md')).toThrow(/NOPE\.md/);
  });
});

describe('extractSection', () => {
  const md = [
    '# Title',
    'intro',
    '',
    '## First',
    'alpha',
    'beta',
    '',
    '## Second',
    'gamma',
  ].join('\n');

  it('returns the body under a heading, without the heading', () => {
    expect(extractSection(md, 'First')).toBe('alpha\nbeta');
  });

  it('stops at the next heading of the same level', () => {
    expect(extractSection(md, 'First')).not.toContain('gamma');
  });

  it('returns the last section when nothing follows', () => {
    expect(extractSection(md, 'Second')).toBe('gamma');
  });

  // A silent empty string here would render a blank page that looks designed.
  it('throws when the heading is absent', () => {
    expect(() => extractSection(md, 'Missing')).toThrow(/Missing/);
  });
});
