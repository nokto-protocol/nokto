import { describe, expect, it } from 'vitest';
import {
  assertLanguagePragmas,
  assertMidnightDepsPinned,
  assertMidnightScopes,
  assertNpmPins,
  assertRootFields,
  isMidnightPackage,
  parsePragma,
  parseToolchain,
} from '../src/toolchain.js';

const manifest = {
  compact: { cli: '0.5.2', compiler: '0.34.0', language: '0.26.0' },
  node: '>=22',
  pnpm: '11.3.0',
  npm: { '@midnight-ntwrk/compact-runtime': '0.19.0' },
};

describe('parseToolchain', () => {
  it('returns the manifest when every field is present and typed', () => {
    const tc = parseToolchain(manifest);
    expect(tc.compact.compiler).toBe('0.34.0');
    expect(tc.npm['@midnight-ntwrk/compact-runtime']).toBe('0.19.0');
  });

  it('throws when a compact pin is missing', () => {
    const bad = { ...manifest, compact: { cli: '0.5.2', compiler: '0.34.0' } };
    expect(() => parseToolchain(bad)).toThrow(/compact\.language/);
  });

  it('throws when an npm pin is not a string', () => {
    const bad = { ...manifest, npm: { '@midnight-ntwrk/compact-runtime': 19 } };
    expect(() => parseToolchain(bad)).toThrow(/@midnight-ntwrk\/compact-runtime/);
  });
});

describe('parsePragma', () => {
  it('reads the declared language version', () => {
    expect(parsePragma('pragma language_version >= 0.26;\n\nimport X;')).toBe('0.26');
  });

  // contracts/parts/*.compact are include fragments: no pragma, and they rely
  // on the includer's imports. They are exempt, not failures.
  it('returns null for a file that declares no pragma', () => {
    expect(parsePragma('export circuit foo(): [] { }')).toBeNull();
  });
});

describe('assertNpmPins', () => {
  const sites = [
    { pkg: 'contracts', field: 'dependencies', name: '@midnight-ntwrk/compact-runtime', version: '0.19.0' },
    { pkg: 'e2e', field: 'dependencies', name: '@midnight-ntwrk/compact-runtime', version: '0.19.0' },
  ];

  it('passes when every occurrence pins the manifest version', () => {
    expect(() => assertNpmPins(parseToolchain(manifest), sites)).not.toThrow();
  });

  it('names the package and field when one occurrence drifts', () => {
    const drifted = [sites[0], { ...sites[1], version: '0.20.0' }];
    expect(() => assertNpmPins(parseToolchain(manifest), drifted)).toThrow(/e2e.*dependencies.*0\.20\.0/s);
  });

  // A pin nothing depends on is a pin nothing protects.
  it('throws when a manifest key is not a direct dependency anywhere', () => {
    expect(() => assertNpmPins(parseToolchain(manifest), [])).toThrow(/not a direct dependency/);
  });
});

describe('isMidnightPackage', () => {
  it('recognises both Midnight scopes', () => {
    expect(isMidnightPackage('@midnight-ntwrk/compact-runtime')).toBe(true);
    expect(isMidnightPackage('@midnightntwrk/ledger-v9')).toBe(true);
  });

  it('rejects other names', () => {
    expect(isMidnightPackage('@midnight/foo')).toBe(false);
    expect(isMidnightPackage('effect')).toBe(false);
  });
});

describe('assertMidnightScopes', () => {
  const allowed = [{ name: '@midnight-ntwrk/compact-runtime', reason: 'generated code imports it' }];
  const site = (pkg: string, name: string) => ({ pkg, field: 'dependencies', name, version: '1.0.0' });

  it('passes an allow-listed old-scope pin', () => {
    const sites = [site('contracts', '@midnight-ntwrk/compact-runtime')];
    expect(() => assertMidnightScopes(sites, allowed)).not.toThrow();
  });

  it('rejects an old-scope pin that is not allow-listed, and names the new scope', () => {
    const sites = [site('e2e', '@midnight-ntwrk/midnight-js-utils')];
    const run = () => assertMidnightScopes(sites, allowed);
    expect(run).toThrow(/@midnight-ntwrk\/midnight-js-utils/);
    expect(run).toThrow(/@midnightntwrk\/midnight-js-utils/);
    expect(run).toThrow(/e2e/);
  });

  it('rejects one package declared under both scopes, even when the old name is allowed', () => {
    const sites = [
      site('contracts', '@midnight-ntwrk/compact-runtime'),
      site('e2e', '@midnightntwrk/compact-runtime'),
    ];
    const run = () => assertMidnightScopes(sites, allowed);
    expect(run).toThrow(/compact-runtime is declared under both scopes/);
    expect(run).toThrow(/contracts.*e2e/s);
  });

  it('passes a mixed workspace of allowed old-scope and new-scope pins', () => {
    const sites = [
      site('contracts', '@midnight-ntwrk/compact-runtime'),
      site('e2e', '@midnight-ntwrk/compact-runtime'),
      site('e2e', '@midnightntwrk/compact-js'),
      site('e2e', '@midnightntwrk/ledger-v9'),
      site('e2e', 'effect'),
    ];
    expect(() => assertMidnightScopes(sites, allowed)).not.toThrow();
  });

  it('finds the offending entry among several', () => {
    const sites = [
      site('contracts', '@midnight-ntwrk/compact-runtime'),
      site('e2e', '@midnightntwrk/compact-js'),
      site('e2e', '@midnight-ntwrk/midnight-js-utils'),
    ];
    expect(() => assertMidnightScopes(sites, allowed)).toThrow(/midnight-js-utils/);
  });

  it('rejects every old-scope pin when nothing is allowed', () => {
    const sites = [site('contracts', '@midnight-ntwrk/compact-runtime')];
    expect(() => assertMidnightScopes(sites, [])).toThrow(/not allowed/);
  });
});

describe('assertMidnightDepsPinned', () => {
  const wallet = {
    pkg: 'e2e',
    field: 'dependencies',
    name: '@midnight-ntwrk/wallet-sdk-facade',
    version: '4.0.1',
  };

  it('passes when every Midnight dependency appears in the manifest', () => {
    const sites = [
      { pkg: 'contracts', field: 'dependencies', name: '@midnight-ntwrk/compact-runtime', version: '0.19.0' },
    ];
    expect(() => assertMidnightDepsPinned(parseToolchain(manifest), sites)).not.toThrow();
  });

  // The failure this exists for: a dependency added to a workspace package and
  // never added to the manifest. assertNpmPins cannot see it — it only walks
  // the manifest — so without this the pin set silently stops describing the
  // stack the record claims to have been verified against.
  it('names the package that the manifest does not pin', () => {
    expect(() => assertMidnightDepsPinned(parseToolchain(manifest), [wallet])).toThrow(
      /e2e.*wallet-sdk-facade@4\.0\.1.*pins no version/s,
    );
  });

  it('accepts an unpinned dependency that is listed as exempt', () => {
    expect(() =>
      assertMidnightDepsPinned(parseToolchain(manifest), [wallet], [
        '@midnight-ntwrk/wallet-sdk-facade',
      ]),
    ).not.toThrow();
  });

  it('flags an unpinned @midnightntwrk dependency', () => {
    const sites = [
      { pkg: 'e2e', field: 'dependencies', name: '@midnightntwrk/ledger-v9', version: '1.0.2' },
    ];
    expect(() => assertMidnightDepsPinned(parseToolchain(manifest), sites)).toThrow(
      /@midnightntwrk\/ledger-v9/,
    );
  });

  // Only the Midnight scope is volatile enough to be worth pinning this way.
  // Everything else is ordinary dependency management and stays out of the
  // manifest, so it must not be dragged into this check.
  it('ignores dependencies outside the Midnight scope', () => {
    const sites = [{ pkg: 'website/shared', field: 'devDependencies', name: 'vitest', version: '3.2.7' }];
    expect(() => assertMidnightDepsPinned(parseToolchain(manifest), sites)).not.toThrow();
  });
});

describe('assertLanguagePragmas', () => {
  it('passes when every pragma matches the manifest major.minor', () => {
    const sites = [{ file: 'contracts/account/account.compact', version: '0.26' }];
    expect(() => assertLanguagePragmas(parseToolchain(manifest), sites)).not.toThrow();
  });

  it('names the file when a pragma disagrees with the manifest', () => {
    const sites = [{ file: 'contracts/lib/identity.compact', version: '0.23' }];
    expect(() => assertLanguagePragmas(parseToolchain(manifest), sites)).toThrow(
      /identity\.compact.*0\.23.*0\.26/s,
    );
  });

  // compact.language has no format check in parseToolchain — any non-empty
  // string passes — so a value with no minor component only fails here, and
  // the error must blame the manifest it actually came from, not a release
  // page that happens to share this code path.
  it('names toolchain.json when compact.language has no minor component', () => {
    const bad = { ...manifest, compact: { ...manifest.compact, language: '26' } };
    const sites = [{ file: 'contracts/account/account.compact', version: '0.26' }];
    expect(() => assertLanguagePragmas(parseToolchain(bad), sites)).toThrow(
      /toolchain\.json.*"26".*major\.minor\.patch/s,
    );
  });

  // A release page's frozen matrix runs through this same function. A
  // malformed value there must blame the page, not toolchain.json, which
  // never saw it — the explicit third argument is how the caller says which.
  it('names the given context instead of the manifest when one is passed', () => {
    const bad = { ...manifest, compact: { ...manifest.compact, language: '26' } };
    const sites = [{ file: 'contracts/account/account.compact', version: '0.26' }];
    expect(() =>
      assertLanguagePragmas(parseToolchain(bad), sites, 'site/releases/v0.1.0 frontmatter'),
    ).toThrow(/^site\/releases\/v0\.1\.0 frontmatter:.*"26"/s);
  });

  // The other error out of this function — the ordinary pragma mismatch — is
  // reached far more often than the malformed-version one, and must name the
  // same source. A page whose frozen language version disagrees with a
  // contract is a fact about that page, not about toolchain.json.
  it('names the given context in the pragma-mismatch error as well', () => {
    const sites = [{ file: 'contracts/lib/identity.compact', version: '0.23' }];
    expect(() =>
      assertLanguagePragmas(parseToolchain(manifest), sites, 'site/releases/v0.1.0 frontmatter'),
    ).toThrow(/identity\.compact.*site\/releases\/v0\.1\.0 frontmatter says the language is 0\.26\.0/s);
  });

});

describe('assertRootFields', () => {
  it('passes when engines and packageManager match', () => {
    expect(() =>
      assertRootFields(parseToolchain(manifest), {
        engines: { node: '>=22' },
        packageManager: 'pnpm@11.3.0',
      }),
    ).not.toThrow();
  });

  it('throws when packageManager names a different pnpm', () => {
    expect(() =>
      assertRootFields(parseToolchain(manifest), {
        engines: { node: '>=22' },
        packageManager: 'pnpm@10.0.0',
      }),
    ).toThrow(/pnpm@11\.3\.0/);
  });

  it('throws when engines.node disagrees', () => {
    expect(() =>
      assertRootFields(parseToolchain(manifest), {
        engines: { node: '>=20' },
        packageManager: 'pnpm@11.3.0',
      }),
    ).toThrow(/engines\.node/);
  });
});
