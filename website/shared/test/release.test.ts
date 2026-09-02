import { describe, expect, it } from 'vitest';
import { parseToolchain } from '../src/toolchain.js';
import {
  REQUIRED_SECTIONS,
  assertCurrentIsNewest,
  assertIndexListsAll,
  assertToolchainMatches,
  assertToolchainRendered,
  newestRelease,
  validateReleasePage,
} from '../src/release.js';

const toolchain = {
  compact: { cli: '0.5.2', compiler: '0.34.0', language: '0.26.0' },
  node: '>=22',
  pnpm: '11.3.0',
  npm: { '@midnight-ntwrk/compact-runtime': '0.19.0' },
};

const frontmatter = {
  title: 'v0.1.0',
  version: '0.1.0',
  date: '2026-08-31',
  status: 'current',
  toolchain,
  observed: { node: '25.9.0' },
};

const body = REQUIRED_SECTIONS.map((h) => `## ${h}\n\nprose\n`).join('\n');

function record(over: Record<string, unknown> = {}, pageKey = 'site/releases/v0.1.0') {
  return validateReleasePage(pageKey, { ...frontmatter, ...over }, body);
}

describe('validateReleasePage', () => {
  it('returns a typed record for a well-formed page', () => {
    const r = record();
    expect(r.version).toBe('0.1.0');
    expect(r.status).toBe('current');
    expect(r.toolchain.compact.compiler).toBe('0.34.0');
    expect(r.observed.node).toBe('25.9.0');
  });

  it('names the missing section', () => {
    const short = REQUIRED_SECTIONS.slice(0, 3).map((h) => `## ${h}\n\nprose\n`).join('\n');
    expect(() => validateReleasePage('site/releases/v0.1.0', frontmatter, short)).toThrow(
      new RegExp(REQUIRED_SECTIONS[3]),
    );
  });

  // Order carries meaning: scope, then what it was verified against, then what
  // was assumed. A reader who finds blockers before scope has been misled.
  it('throws when the sections are present but reordered', () => {
    const swapped = [REQUIRED_SECTIONS[1], REQUIRED_SECTIONS[0], ...REQUIRED_SECTIONS.slice(2)]
      .map((h) => `## ${h}\n\nprose\n`)
      .join('\n');
    expect(() => validateReleasePage('site/releases/v0.1.0', frontmatter, swapped)).toThrow(/order/i);
  });

  it('ignores H3 headings entirely', () => {
    const withSubheads = body.replace('## Known blockers', '### A footgun\n\nprose\n\n## Known blockers');
    expect(() => validateReleasePage('site/releases/v0.1.0', frontmatter, withSubheads)).not.toThrow();
  });

  it('throws on an unknown status', () => {
    expect(() => record({ status: 'draft' })).toThrow(/status/);
  });

  it('throws when the version is not major.minor.patch', () => {
    expect(() => record({ version: '0.1' })).toThrow(/0\.1/);
  });

  it('throws when the date is not YYYY-MM-DD', () => {
    expect(() => record({ date: '31-08-2026' })).toThrow(/date/);
  });

  // A page renamed without its frontmatter following is a record that claims
  // to be a version it is not filed under.
  it('throws when the filename does not match the version', () => {
    expect(() => record({}, 'site/releases/v0.2.0')).toThrow(/v0\.1\.0/);
  });
});

describe('newestRelease', () => {
  it('orders by semver, not by string', () => {
    const nine = record({ version: '0.9.0', status: 'superseded' }, 'site/releases/v0.9.0');
    const ten = record({ version: '0.10.0' }, 'site/releases/v0.10.0');
    expect(newestRelease([nine, ten]).version).toBe('0.10.0');
  });

  it('throws when two pages claim the same version', () => {
    expect(() => newestRelease([record(), record()])).toThrow(/0\.1\.0/);
  });

  it('throws on an empty set', () => {
    expect(() => newestRelease([])).toThrow(/no release/i);
  });
});

describe('assertCurrentIsNewest', () => {
  it('passes when the newest record is the current one', () => {
    const old = record({ version: '0.1.0', status: 'superseded' });
    const now = record({ version: '0.2.0' }, 'site/releases/v0.2.0');
    expect(() => assertCurrentIsNewest([old, now])).not.toThrow();
  });

  it('throws when current sits on an older record', () => {
    const old = record({ version: '0.1.0', status: 'current' });
    const now = record({ version: '0.2.0', status: 'superseded' }, 'site/releases/v0.2.0');
    expect(() => assertCurrentIsNewest([old, now])).toThrow(/0\.2\.0/);
  });

  it('throws when two records claim current', () => {
    const a = record({ version: '0.1.0', status: 'current' });
    const b = record({ version: '0.2.0', status: 'current' }, 'site/releases/v0.2.0');
    expect(() => assertCurrentIsNewest([a, b])).toThrow(/more than one/i);
  });
});

describe('assertToolchainMatches', () => {
  it('passes on an identical matrix', () => {
    expect(() =>
      assertToolchainMatches(parseToolchain(toolchain), record().toolchain, 'ctx'),
    ).not.toThrow();
  });

  it('names the first differing field', () => {
    const drifted = parseToolchain({ ...toolchain, compact: { ...toolchain.compact, compiler: '0.35.0' } });
    expect(() => assertToolchainMatches(drifted, record().toolchain, 'ctx')).toThrow(
      /compact\.compiler.*0\.35\.0.*0\.34\.0/s,
    );
  });

  it('names an npm pin present in one side only', () => {
    const extra = parseToolchain({ ...toolchain, npm: { ...toolchain.npm, '@midnight-ntwrk/compact-js': '2.5.1' } });
    expect(() => assertToolchainMatches(extra, record().toolchain, 'ctx')).toThrow(/compact-js/);
  });

  // observed is recorded and rendered, never compared: a transitive version is
  // not something this repository chooses.
  it('ignores the observed block', () => {
    const r = record({ observed: { node: '99.0.0', anything: 'else' } });
    expect(() => assertToolchainMatches(parseToolchain(toolchain), r.toolchain, 'ctx')).not.toThrow();
  });
});

describe('assertToolchainRendered', () => {
  const frozen = parseToolchain(toolchain);

  /** A page body whose "Verified against" section holds `rows`. */
  function page(rows: string): string {
    return [
      '## Status and scope',
      '',
      'prose',
      '',
      '## Verified against',
      '',
      rows,
      '',
      '## Known blockers',
      '',
      // A stale version left in a later section must not satisfy the check:
      // only the table a reader reads for the matrix counts.
      'The older toolchain emits 0.16.0.',
      '',
    ].join('\n');
  }

  const complete = [
    '| `compact` CLI | 0.5.2 |',
    '| Compact compiler | 0.34.0 |',
    '| Compact language version | 0.26.0 |',
    '| `@midnight-ntwrk/compact-runtime` | 0.19.0 |',
    '| pnpm | 11.3.0 |',
    '| Node | >=22 |',
  ].join('\n');

  it('passes when the section states every frozen version', () => {
    expect(() => assertToolchainRendered('site/releases/v0.1.0', frozen, page(complete))).not.toThrow();
  });

  // The failure this exists for: a pin bumped in the manifest and the
  // frontmatter, and forgotten in the table a reader actually reads.
  it('names the field the section never states', () => {
    const stale = complete.replace('| pnpm | 11.3.0 |', '| pnpm | 10.0.0 |');
    expect(() => assertToolchainRendered('site/releases/v0.1.0', frozen, page(stale))).toThrow(
      /pnpm = 11\.3\.0.*Verified against/s,
    );
  });

  it('names the npm pin the section never states', () => {
    const missing = complete.replace('| `@midnight-ntwrk/compact-runtime` | 0.19.0 |\n', '');
    expect(() => assertToolchainRendered('site/releases/v0.1.0', frozen, page(missing))).toThrow(
      /npm\.@midnight-ntwrk\/compact-runtime = 0\.19\.0/,
    );
  });

  // The section ends at the next H2. A version stated further down the page
  // says nothing about the matrix, and must not stand in for a missing row.
  it('does not accept a version stated only in a later section', () => {
    const withoutRuntime = complete.replace('| `@midnight-ntwrk/compact-runtime` | 0.19.0 |\n', '');
    const body = page(withoutRuntime).replace('The older toolchain emits 0.16.0.', 'This contract is compiled against 0.19.0.');
    expect(body).toContain('0.19.0');
    expect(() => assertToolchainRendered('site/releases/v0.1.0', frozen, body)).toThrow(
      /compact-runtime = 0\.19\.0/,
    );
  });

  it('throws when the page has no "Verified against" section at all', () => {
    expect(() => assertToolchainRendered('site/releases/v0.1.0', frozen, '## Status and scope\n\nprose\n')).toThrow(
      /no "## Verified against" section/,
    );
  });
});

describe('assertIndexListsAll', () => {
  it('passes when the index links every release page', () => {
    const index = '| Version | Date |\n|---|---|\n| [v0.1.0](v0.1.0.md) | 2026-08-31 |\n';
    expect(() => assertIndexListsAll(index, [record()])).not.toThrow();
  });

  it('throws when a release page has no row', () => {
    const index = '| Version | Date |\n|---|---|\n';
    expect(() => assertIndexListsAll(index, [record()])).toThrow(/v0\.1\.0\.md/);
  });
});
