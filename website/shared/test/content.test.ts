import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { extractIntro, extractSection, findRepoRoot, readRepoFile } from '../src/content.js';

describe('findRepoRoot', () => {
  it('finds the directory holding pnpm-workspace.yaml', () => {
    const root = findRepoRoot();
    expect(existsSync(join(root, 'pnpm-workspace.yaml'))).toBe(true);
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

describe('extractIntro', () => {
  const md = [
    '# Title',
    '',
    '**intro line one**',
    'intro line two',
    '',
    '## First',
    'alpha',
  ].join('\n');

  it('returns the text between the title and the first heading', () => {
    expect(extractIntro(md)).toBe('**intro line one**\nintro line two');
  });

  it('throws when no `# ` title line is found', () => {
    const noTitle = ['intro only, no title', '', '## First', 'alpha'].join('\n');
    expect(() => extractIntro(noTitle)).toThrow(/title/i);
  });

  // A silent empty string here would render a blank section that looks
  // intentional — the same failure mode extractSection guards against.
  it('throws when the span between the title and the first heading is empty', () => {
    const empty = ['# Title', '', '## First', 'alpha'].join('\n');
    expect(() => extractIntro(empty)).toThrow(/empty/i);
  });

  it('returns the intro when the document has no heading at all', () => {
    const noHeading = ['# Title', '', 'just an intro', 'that runs on'].join('\n');
    expect(extractIntro(noHeading)).toBe('just an intro\nthat runs on');
  });
});
