# Release Control and the Versioned Assumption Record — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the throwaway `spikes/` workspace and the dated `docs/verification/` notes with one published, versioned release record whose toolchain half is machine-checked against the repository, so upstream drift fails a build instead of aging quietly into a lie.

**Architecture:** A hand-edited `toolchain.json` at the repository root holds current pins. Each release page under `docs/site/releases/` freezes those pins in its frontmatter and states what was true of the protocol at that version. Two pure modules in `website/shared/src/` hold the validation logic; a thin script and the existing site collector supply the I/O, exactly as `check-site-copy.mjs` sits over `copy-check.ts` today. `contracts/build.sh` asserts the installed compiler before compiling anything.

**Tech Stack:** TypeScript (ESM, `"type": "module"`), vitest 3.2.7, Node ≥22, pnpm 11.3.0, Next.js static export (`output: 'export'`, `trailingSlash: true`), `gray-matter` for frontmatter, bash for the contract build.

**Spec:** `docs/superpowers/specs/2026-09-01-release-control-design.md`

## Global Constraints

- **This repository is public and permanent.** Everything committed here — code, comments, docs, commit messages alike — is published forever and cannot be unpublished. A force-push does not un-publish what was cloned, forked, or indexed. Say only what Nokto is.
- **Never commit** credentials, private keys (testnet included), executed contracts, KYC records, real payment data, or real fixtures. Test data is generated.
- **Nothing publishes.** Every `@nokto-protocol/*` package keeps `"private": true`. No `npm publish`, no registry configuration, no `.npmrc`.
- **The honesty rule is enforced at build time** by `scripts/check-site-copy.mjs` over `website/shared/src/copy-check.ts`. Published copy may not say "production-ready", "battle-tested", "trusted by", "audited by" (unnegated), or "secure by default". Honest negatives — "unaudited", "not ready", "no external review" — pass and are expected.
- **Tone: serious, minimal, infrastructure-grade.** No gamification. This applies to docs and commit messages alike.
- **Compact pins:** `pragma language_version >= 0.26;` on every `.compact` file that declares one. `contracts/parts/*.compact` are include fragments with no pragma and are never compiled alone.
- **Report which level a result came from.** Simulator-level and devnet-level results are not interchangeable; the devnet level is blocked upstream.
- **No CI exists.** Every check in this plan is run by hand or by `pnpm site:build`. Do not add CI.

## Deviations from the spec, and why

Three, all recorded here so the spec and plan do not silently disagree:

1. **The spec's single `release.ts` becomes two modules.** `toolchain.ts` validates the manifest against repository reality; `release.ts` validates release pages. They have different consumers (a standalone script vs. the site collector) and different inputs. Splitting them keeps each file to one responsibility.
2. **The v0.1.0 record cites a recovery *command*, not a commit SHA.** The spec (§6, §14) said the SHA of the last commit before `spikes/` was deleted. A SHA written into a document breaks under the rebase this branch will very likely receive before merge. `git log --diff-filter=D --format=%H -1 -- spikes/` finds the deletion commit from any history, and its parent holds the probes. This is strictly more robust and removes a two-phase edit.
3. **The spec's "nine `.compact` files" was wrong.** Ten files declare a `pragma language_version`; the nine `contracts/parts/*.compact` fragments declare none. The spec has been corrected; the checker exempts files without a pragma.

---

### Task 1: The toolchain manifest and its checker

**Files:**
- Create: `toolchain.json`
- Create: `website/shared/src/toolchain.ts`
- Create: `website/shared/test/toolchain.test.ts`
- Create: `scripts/check-toolchain.mjs`
- Modify: `website/shared/src/index.ts`
- Modify: `package.json` (root — add `packageManager`, `check:toolchain`, wire into `site:build`)

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `Toolchain`, `CompactPins`, `DepSite`, `PragmaSite`, `parseToolchain(raw: unknown, context?: string): Toolchain`, `parsePragma(source: string): string | null`, `assertNpmPins(tc: Toolchain, sites: DepSite[]): void`, `assertLanguagePragmas(tc: Toolchain, sites: PragmaSite[]): void`, `assertRootFields(tc: Toolchain, rootPkg: RootPackageFields): void`. Task 2 imports `Toolchain` and `parseToolchain`; Task 4 imports `parseToolchain`.

- [ ] **Step 1: Write the failing tests**

Create `website/shared/test/toolchain.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  assertLanguagePragmas,
  assertNpmPins,
  assertRootFields,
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm --filter @nokto-protocol/site-shared exec vitest run test/toolchain.test.ts`
Expected: FAIL — `Failed to resolve import "../src/toolchain.js"`.

- [ ] **Step 3: Write the module**

Create `website/shared/src/toolchain.ts`:

```ts
/**
 * The toolchain manifest: what this repository is currently pinned to.
 *
 * `toolchain.json` at the repository root is the one place a version bump is
 * edited. Each release page under docs/site/releases/ freezes a copy of this
 * shape in its frontmatter — the manifest says "now", the record says "at
 * that version". The two are compared for the newest release only; older
 * records are frozen by design and never re-checked.
 *
 * Only pins this repository actually controls live here. Transitive versions
 * a record cites — @midnight-ntwrk/ledger, zswap, onchain-runtime — are
 * `observed` in the record and never asserted, so a lockfile refresh cannot
 * fail a build over something we do not choose.
 */
export interface CompactPins {
  /** `compact --version`, minus the "compact " prefix. */
  cli: string;
  /** `compact compile --version`. */
  compiler: string;
  /** The language version the compiler implements, e.g. "0.26.0". */
  language: string;
}

export interface Toolchain {
  compact: CompactPins;
  /** Must equal the root package.json `engines.node` range verbatim. */
  node: string;
  /** Must equal the root package.json `packageManager` minus the "pnpm@" prefix. */
  pnpm: string;
  /** Direct dependency pins only, package name -> exact version. */
  npm: Record<string, string>;
}

/** One direct-dependency occurrence found in some workspace package.json. */
export interface DepSite {
  /** Directory name of the workspace package, e.g. "contracts". */
  pkg: string;
  /** "dependencies" or "devDependencies". */
  field: string;
  name: string;
  version: string;
}

/** One `pragma language_version >= X;` found in a .compact file. */
export interface PragmaSite {
  /** Repository-relative path, for the error message. */
  file: string;
  /** Major.minor only, e.g. "0.26". */
  version: string;
}

export interface RootPackageFields {
  engines?: { node?: string };
  packageManager?: string;
}

function requireString(obj: Record<string, unknown>, key: string, path: string, ctx: string): string {
  const value = obj[key];
  if (typeof value !== 'string' || !value) {
    throw new Error(`${ctx}: "${path}" must be a non-empty string`);
  }
  return value;
}

function requireObject(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  ctx: string,
): Record<string, unknown> {
  const value = obj[key];
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${ctx}: "${path}" must be an object`);
  }
  return value as Record<string, unknown>;
}

/**
 * `context` names what is being parsed, and appears at the front of every
 * error. It defaults to the manifest because that is the common case, but a
 * release page's frozen matrix has the same shape and is parsed by the same
 * function — an error there must say which page, not blame toolchain.json.
 */
export function parseToolchain(raw: unknown, context = 'toolchain.json'): Toolchain {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`${context}: the toolchain must be an object`);
  }
  const root = raw as Record<string, unknown>;
  const compact = requireObject(root, 'compact', 'compact', context);

  const npmRaw = requireObject(root, 'npm', 'npm', context);
  const npm: Record<string, string> = {};
  for (const [name, version] of Object.entries(npmRaw)) {
    if (typeof version !== 'string' || !version) {
      throw new Error(`${context}: "npm.${name}" must be a non-empty string`);
    }
    npm[name] = version;
  }
  if (!Object.keys(npm).length) {
    throw new Error(`${context}: "npm" declares no pins`);
  }

  return {
    compact: {
      cli: requireString(compact, 'cli', 'compact.cli', context),
      compiler: requireString(compact, 'compiler', 'compact.compiler', context),
      language: requireString(compact, 'language', 'compact.language', context),
    },
    node: requireString(root, 'node', 'node', context),
    pnpm: requireString(root, 'pnpm', 'pnpm', context),
    npm,
  };
}

const PRAGMA = /^\s*pragma\s+language_version\s*>=\s*([0-9]+\.[0-9]+)(?:\.[0-9]+)?\s*;/m;

/**
 * The declared language version of a .compact source, as major.minor, or null
 * when the file declares none. A null is not a failure: contracts/parts/*.compact
 * are include fragments with no pragma, compiled only through their includer.
 */
export function parsePragma(source: string): string | null {
  return source.match(PRAGMA)?.[1] ?? null;
}

/** Major.minor of a full version string: "0.26.0" -> "0.26". */
function majorMinor(version: string): string {
  const parts = version.split('.');
  if (parts.length < 2) throw new Error(`toolchain.json: "${version}" is not a major.minor.patch version`);
  return `${parts[0]}.${parts[1]}`;
}

export function assertNpmPins(tc: Toolchain, sites: DepSite[]): void {
  for (const [name, pinned] of Object.entries(tc.npm)) {
    const found = sites.filter((s) => s.name === name);
    if (!found.length) {
      throw new Error(
        `toolchain.json pins ${name}@${pinned}, but it is not a direct dependency of any ` +
          `workspace package. Remove the pin, or add the dependency.`,
      );
    }
    for (const site of found) {
      if (site.version !== pinned) {
        throw new Error(
          `${site.pkg}/package.json ${site.field} pins ${name}@${site.version}, ` +
            `but toolchain.json says ${pinned}. Bump one to match the other, and record ` +
            `the bump in the current release page.`,
        );
      }
    }
  }
}

export function assertLanguagePragmas(tc: Toolchain, sites: PragmaSite[]): void {
  const expected = majorMinor(tc.compact.language);
  for (const site of sites) {
    if (site.version !== expected) {
      throw new Error(
        `${site.file} declares pragma language_version >= ${site.version}, but ` +
          `toolchain.json says the language is ${tc.compact.language} (${expected}).`,
      );
    }
  }
}

export function assertRootFields(tc: Toolchain, rootPkg: RootPackageFields): void {
  if (rootPkg.engines?.node !== tc.node) {
    throw new Error(
      `Root package.json engines.node is ${rootPkg.engines?.node ?? '(unset)'}, ` +
        `but toolchain.json says ${tc.node}.`,
    );
  }
  const expected = `pnpm@${tc.pnpm}`;
  if (rootPkg.packageManager !== expected) {
    throw new Error(
      `Root package.json packageManager is ${rootPkg.packageManager ?? '(unset)'}, ` +
        `but toolchain.json says ${expected}.`,
    );
  }
}
```

- [ ] **Step 4: Export it and run the tests**

Add to `website/shared/src/index.ts`, keeping the list alphabetical:

```ts
export * from './allowlist.js';
export * from './content.js';
export * from './copy-check.js';
export * from './nav.js';
export * from './nip.js';
export * from './toolchain.js';
```

Run: `pnpm --filter @nokto-protocol/site-shared exec vitest run test/toolchain.test.ts`
Expected: PASS, 12 tests.

- [ ] **Step 5: Write the manifest**

Create `toolchain.json` at the repository root:

```json
{
  "compact": {
    "cli": "0.5.2",
    "compiler": "0.34.0",
    "language": "0.26.0"
  },
  "node": ">=22",
  "pnpm": "11.3.0",
  "npm": {
    "@midnight-ntwrk/compact-runtime": "0.19.0",
    "@midnight-ntwrk/compact-js": "2.5.1",
    "@midnight-ntwrk/ledger-v8": "8.1.1",
    "@midnight-ntwrk/midnight-js-contracts": "4.1.1"
  }
}
```

- [ ] **Step 6: Write the checker script**

Create `scripts/check-toolchain.mjs`:

```js
#!/usr/bin/env node
// Asserts toolchain.json against what the repository actually pins. The
// manifest is the one place a bump is edited; this is what stops it from
// becoming a wish. See website/shared/src/toolchain.ts for the rules.

import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  assertLanguagePragmas,
  assertNpmPins,
  assertRootFields,
  parsePragma,
  parseToolchain,
} from '../website/shared/dist/index.js';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

// Every package.json that may carry a Midnight dependency. Listed rather than
// globbed: a new workspace package should be a deliberate addition here, not
// silently picked up or silently missed.
const WORKSPACE_PACKAGES = [
  '.',
  'packages/schema',
  'packages/sdk',
  'packages/plugin-kit',
  'contracts',
  'e2e',
  'website/shared',
  'website/hub',
  'website/docs',
];

async function readJson(relPath) {
  return JSON.parse(await readFile(join(repoRoot, relPath), 'utf8'));
}

async function collectDepSites() {
  const sites = [];
  for (const pkg of WORKSPACE_PACKAGES) {
    const manifest = await readJson(join(pkg, 'package.json'));
    for (const field of ['dependencies', 'devDependencies']) {
      for (const [name, version] of Object.entries(manifest[field] ?? {})) {
        sites.push({ pkg, field, name, version });
      }
    }
  }
  return sites;
}

async function collectCompactFiles(dir) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'managed') continue;
      found.push(...(await collectCompactFiles(full)));
    } else if (entry.name.endsWith('.compact')) {
      found.push(full);
    }
  }
  return found;
}

async function collectPragmaSites() {
  const sites = [];
  for (const full of await collectCompactFiles(join(repoRoot, 'contracts'))) {
    const version = parsePragma(await readFile(full, 'utf8'));
    if (version === null) continue; // include fragment, exempt by design
    sites.push({ file: relative(repoRoot, full), version });
  }
  if (!sites.length) {
    throw new Error('No .compact file declares a pragma. Refusing to pass a check that scanned nothing.');
  }
  return sites;
}

const toolchain = parseToolchain(await readJson('toolchain.json'));

assertNpmPins(toolchain, await collectDepSites());
assertLanguagePragmas(toolchain, await collectPragmaSites());
assertRootFields(toolchain, await readJson('package.json'));

console.log(
  `toolchain.json matches the repository: ${Object.keys(toolchain.npm).length} npm pins, ` +
    `compiler ${toolchain.compact.compiler}, language ${toolchain.compact.language}.`,
);
```

- [ ] **Step 7: Wire the root scripts**

In the root `package.json`, add `packageManager` after `engines` and two scripts. The result:

```json
  "engines": {
    "node": ">=22"
  },
  "packageManager": "pnpm@11.3.0",
  "scripts": {
    "build": "pnpm -r --filter './packages/*' build",
    "test": "pnpm -r --filter './packages/*' test",
    "typecheck": "pnpm -r --filter './packages/*' typecheck",
    "check:site-copy": "node scripts/check-site-copy.mjs",
    "check:toolchain": "pnpm --filter @nokto-protocol/site-shared build && node scripts/check-toolchain.mjs",
    "site:build": "pnpm check:toolchain && pnpm --filter @nokto-protocol/site-shared build && pnpm --filter @nokto-protocol/hub build && pnpm --filter @nokto-protocol/docs-site build && pnpm check:site-copy"
  },
```

- [ ] **Step 8: Run the checker against the real repository**

Run: `pnpm check:toolchain`
Expected: PASS, printing `toolchain.json matches the repository: 4 npm pins, compiler 0.34.0, language 0.26.0.`

- [ ] **Step 9: Prove it fails on drift**

Run:

```bash
node -e "const f='contracts/package.json';const j=require('./'+f);j.dependencies['@midnight-ntwrk/compact-runtime']='0.20.0';require('fs').writeFileSync(f,JSON.stringify(j,null,2)+'\n')"
pnpm check:toolchain; echo "exit=$?"
git checkout contracts/package.json
```

Expected: non-zero exit, message naming `contracts`, `dependencies`, and `0.20.0`. Then `git checkout` restores the file. Confirm `git status --short` is clean of `contracts/package.json` before continuing.

- [ ] **Step 10: Commit**

```bash
git add toolchain.json scripts/check-toolchain.mjs website/shared/src/toolchain.ts \
        website/shared/src/index.ts website/shared/test/toolchain.test.ts package.json
git commit -m "feat(release): pin the toolchain in one manifest and check it"
```

---

### Task 2: Release page validation

**Files:**
- Create: `website/shared/src/release.ts`
- Create: `website/shared/test/release.test.ts`
- Modify: `website/shared/src/index.ts`

**Interfaces:**
- Consumes: `Toolchain`, `parseToolchain` from Task 1's `toolchain.ts`.
- Produces: `ReleaseRecord`, `REQUIRED_SECTIONS`, `validateReleasePage(pageKey: string, frontmatter: unknown, body: string): ReleaseRecord`, `newestRelease(records: ReleaseRecord[]): ReleaseRecord`, `assertToolchainMatches(manifest: Toolchain, frozen: Toolchain, context: string): void`, `assertCurrentIsNewest(records: ReleaseRecord[]): void`, `assertIndexListsAll(indexBody: string, records: ReleaseRecord[]): void`. Task 4 imports all of them.

- [ ] **Step 1: Write the failing tests**

Create `website/shared/test/release.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { parseToolchain } from '../src/toolchain.js';
import {
  REQUIRED_SECTIONS,
  assertCurrentIsNewest,
  assertIndexListsAll,
  assertToolchainMatches,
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm --filter @nokto-protocol/site-shared exec vitest run test/release.test.ts`
Expected: FAIL — `Failed to resolve import "../src/release.js"`.

- [ ] **Step 3: Write the module**

Create `website/shared/src/release.ts`:

```ts
import { type Toolchain, parseToolchain } from './toolchain.js';

/**
 * A release record: what was true of the protocol at one version, and what it
 * was verified against.
 *
 * The seven sections below are required, in this order, on every release page.
 * Order carries meaning — scope before evidence, evidence before assumption,
 * assumption before blocker — and a reader who meets the blockers before the
 * scope has been told the wrong story. A page that drops or reorders one fails
 * the site build rather than publishing a record with a hole in it.
 */
export const REQUIRED_SECTIONS = [
  'Status and scope',
  'Verified against',
  'Assumptions of record',
  'Constraints this version depends on',
  'Known blockers',
  'What changed',
  'What invalidates this record',
] as const;

export type ReleaseStatus = 'current' | 'superseded';

export interface ReleaseRecord {
  /** Semver, no leading "v". The page filename is "v" + this. */
  version: string;
  /** YYYY-MM-DD. */
  date: string;
  status: ReleaseStatus;
  /** Frozen at this release. Compared with toolchain.json for the newest record only. */
  toolchain: Toolchain;
  /** Recorded and rendered, never asserted. Transitive versions live here. */
  observed: Record<string, string>;
  /** The page key this record came from, for error messages. */
  pageKey: string;
}

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function h2Headings(body: string): string[] {
  const found: string[] = [];
  for (const line of body.split('\n')) {
    const match = line.match(/^##\s+(.+?)\s*$/);
    if (match) found.push(match[1]);
  }
  return found;
}

export function validateReleasePage(pageKey: string, frontmatter: unknown, body: string): ReleaseRecord {
  if (typeof frontmatter !== 'object' || frontmatter === null) {
    throw new Error(`${pageKey}: release pages require frontmatter`);
  }
  const fm = frontmatter as Record<string, unknown>;

  const version = fm.version;
  if (typeof version !== 'string' || !SEMVER.test(version)) {
    throw new Error(`${pageKey}: "version" must be major.minor.patch, got ${JSON.stringify(version)}`);
  }
  const expectedKey = `site/releases/v${version}`;
  if (pageKey !== expectedKey) {
    throw new Error(`${pageKey}: declares version ${version}, so the file must be v${version}.md`);
  }

  const date = fm.date instanceof Date ? fm.date.toISOString().slice(0, 10) : fm.date;
  if (typeof date !== 'string' || !ISO_DATE.test(date)) {
    throw new Error(`${pageKey}: "date" must be YYYY-MM-DD, got ${JSON.stringify(fm.date)}`);
  }

  const status = fm.status;
  if (status !== 'current' && status !== 'superseded') {
    throw new Error(`${pageKey}: "status" must be "current" or "superseded", got ${JSON.stringify(status)}`);
  }

  const toolchain = parseToolchain(fm.toolchain, `${pageKey} frontmatter`);

  const observed: Record<string, string> = {};
  if (fm.observed !== undefined) {
    if (typeof fm.observed !== 'object' || fm.observed === null || Array.isArray(fm.observed)) {
      throw new Error(`${pageKey}: "observed" must be an object`);
    }
    for (const [key, value] of Object.entries(fm.observed as Record<string, unknown>)) {
      observed[key] = String(value);
    }
  }

  const headings = h2Headings(body);
  const required = [...REQUIRED_SECTIONS];
  const missing = required.filter((h) => !headings.includes(h));
  if (missing.length) {
    throw new Error(`${pageKey}: missing required section(s): ${missing.join(', ')}`);
  }
  const inOrder = headings.filter((h) => required.includes(h as (typeof REQUIRED_SECTIONS)[number]));
  if (inOrder.join('|') !== required.join('|')) {
    throw new Error(
      `${pageKey}: required sections are out of order.\n  expected: ${required.join(' → ')}\n  found:    ${inOrder.join(' → ')}`,
    );
  }

  return { version, date, status, toolchain, observed, pageKey };
}

function compareSemver(a: string, b: string): number {
  const [, aMaj, aMin, aPatch] = a.match(SEMVER)!;
  const [, bMaj, bMin, bPatch] = b.match(SEMVER)!;
  return Number(aMaj) - Number(bMaj) || Number(aMin) - Number(bMin) || Number(aPatch) - Number(bPatch);
}

export function newestRelease(records: ReleaseRecord[]): ReleaseRecord {
  if (!records.length) throw new Error('docs/site/releases/ holds no release record');
  const seen = new Set<string>();
  for (const r of records) {
    if (seen.has(r.version)) throw new Error(`Two release pages claim version ${r.version}`);
    seen.add(r.version);
  }
  return [...records].sort((a, b) => compareSemver(b.version, a.version))[0];
}

export function assertCurrentIsNewest(records: ReleaseRecord[]): void {
  const current = records.filter((r) => r.status === 'current');
  if (current.length > 1) {
    throw new Error(
      `More than one release page claims status "current": ${current.map((r) => r.version).join(', ')}`,
    );
  }
  if (!current.length) throw new Error('No release page claims status "current"');
  const newest = newestRelease(records);
  if (current[0].version !== newest.version) {
    throw new Error(
      `Release ${current[0].version} is marked "current", but ${newest.version} is newer. ` +
        `Mark the older one "superseded".`,
    );
  }
}

/** Every leaf of a Toolchain as a flat path -> value map, for field-level diffs. */
function flatten(tc: Toolchain): Map<string, string> {
  const flat = new Map<string, string>([
    ['compact.cli', tc.compact.cli],
    ['compact.compiler', tc.compact.compiler],
    ['compact.language', tc.compact.language],
    ['node', tc.node],
    ['pnpm', tc.pnpm],
  ]);
  for (const [name, version] of Object.entries(tc.npm)) flat.set(`npm.${name}`, version);
  return flat;
}

export function assertToolchainMatches(manifest: Toolchain, frozen: Toolchain, context: string): void {
  const a = flatten(manifest);
  const b = flatten(frozen);
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const left = a.get(key);
    const right = b.get(key);
    if (left !== right) {
      throw new Error(
        `${context}: toolchain.json says ${key} = ${left ?? '(absent)'}, but the record freezes ` +
          `${right ?? '(absent)'}. A toolchain bump is not a release — re-verify against the new ` +
          `stack and update the current record, or revert the bump.`,
      );
    }
  }
}

export function assertIndexListsAll(indexBody: string, records: ReleaseRecord[]): void {
  for (const r of records) {
    const link = `](v${r.version}.md)`;
    if (!indexBody.includes(link)) {
      throw new Error(
        `docs/site/releases/index.md does not link v${r.version}.md. A release the index ` +
          `omits is a release nobody finds.`,
      );
    }
  }
}
```

- [ ] **Step 4: Export it and run the tests**

Add `export * from './release.js';` to `website/shared/src/index.ts`, after `./nip.js` and before `./toolchain.js`.

Run: `pnpm --filter @nokto-protocol/site-shared exec vitest run`
Expected: PASS — the whole shared suite, including the pre-existing nav, allowlist, nip, content, and copy-check tests.

- [ ] **Step 5: Type-check**

Run: `pnpm --filter @nokto-protocol/site-shared typecheck`
Expected: no output, exit 0.

- [ ] **Step 6: Commit**

```bash
git add website/shared/src/release.ts website/shared/test/release.test.ts website/shared/src/index.ts
git commit -m "feat(release): validate release records and their section order"
```

---

### Task 3: The release record and the releases index

**Files:**
- Create: `docs/site/releases/index.md`
- Create: `docs/site/releases/v0.1.0.md`
- Modify: `docs/site/nav.json`
- Modify: `docs/site/index.md`

**Interfaces:**
- Consumes: the section names in `REQUIRED_SECTIONS` from Task 2, verbatim as H2 headings.
- Produces: page keys `site/releases/index` and `site/releases/v0.1.0`, served at `/site/releases/` and `/site/releases/v0.1.0/`. Task 4 validates them; Task 6 repoints references at them.

- [ ] **Step 1: Write the releases index**

Create `docs/site/releases/index.md`:

````markdown
# Releases

A release is a version of the **protocol** — the contracts, the circuits, and
the interfaces to them. It is not an npm publish: the `@nokto-protocol/*`
packages are not on any registry, and every one of them carries
`"private": true`.

Each release has one page. That page states what existed at that version, what
it was verified against, which assumptions were load-bearing, and what could
not be done. The newest release page is the answer to "is this true today".
Older pages are frozen: they are never edited to reflect later knowledge, only
superseded.

## When a snapshot is cut

When the protocol changes. Not when Midnight does.

An upstream bump — a new compiler, a new client stack, a new ledger — does not
cut a release. It opens a re-verification item against the current record, and
the build fails until `toolchain.json` and the current release page agree with
the repository again. That failure is the point: an assumption verified against
one toolchain is not an assumption about the protocol, it is an assumption
about a pair, and Midnight moves.

Cutting a release means: the packages move version in lockstep, a new page is
added here with `status: current`, the previous page becomes `superseded`, and
a tag lands on the commit that adds the record.

## What is enforced

- Every release page carries the same seven sections, in the same order.
- The newest release's `verified against` matrix must equal `toolchain.json`,
  which in turn must equal the versions actually pinned across the workspace
  and the `pragma language_version` on every contract that declares one.
- Every release page appears in the table below.

Older releases are checked for structure and never for pins. They are records
of a moment, and the moment does not move.

## Record

| Version | Date | Status | Summary |
|---|---|---|---|
| [v0.1.0](v0.1.0.md) | 2026-08-31 | Current | First record. Phase 1a at the simulator level; five load-bearing assumptions confirmed by execution; the devnet level blocked upstream. |
````

- [ ] **Step 2: Write the v0.1.0 record**

Create `docs/site/releases/v0.1.0.md`. This is the whole file:

````markdown
---
title: v0.1.0
version: 0.1.0
date: 2026-08-31
status: current
toolchain:
  compact:
    cli: "0.5.2"
    compiler: "0.34.0"
    language: "0.26.0"
  node: ">=22"
  pnpm: "11.3.0"
  npm:
    "@midnight-ntwrk/compact-runtime": "0.19.0"
    "@midnight-ntwrk/compact-js": "2.5.1"
    "@midnight-ntwrk/ledger-v8": "8.1.1"
    "@midnight-ntwrk/midnight-js-contracts": "4.1.1"
observed:
  node: "25.9.0"
  "@midnight-ntwrk/ledger": "4.0.0"
  "@midnight-ntwrk/zswap": "4.0.0"
  "@midnight-ntwrk/onchain-runtime": "0.3.0"
---

# v0.1.0

The first record. What follows was true of the protocol at this version,
against the toolchain named below, and was established by compiling and
executing code rather than by reading documentation.

## Status and scope

Phase 1a is built and tested **at the simulator level**. 229 tests run through
`@midnight-ntwrk/compact-runtime` directly and do not involve the client stack
at all. A full `--zk` build of `account.compact` produces prover and verifier
keys for all thirteen circuits in 1m54s.

**Not demonstrated at this version:** PLONK proof generation through the proof
server, and transaction submission carrying a contract call. The devnet level
is blocked upstream — see *Known blockers*. Any result reported from this
version should say which level it came from.

The `@nokto-protocol/*` packages are not published to any registry and each
carries `"private": true`. Nothing here is audited.

## Verified against

| Component | Version |
|---|---|
| `compact` CLI | 0.5.2 |
| Compact compiler | 0.34.0 |
| Compact language version | 0.26.0 |
| `@midnight-ntwrk/compact-runtime` | 0.19.0 |
| `@midnight-ntwrk/compact-js` | 2.5.1 |
| `@midnight-ntwrk/ledger-v8` | 8.1.1 |
| `@midnight-ntwrk/midnight-js-contracts` | 4.1.1 |
| pnpm | 11.3.0 |
| Node | ≥22 |

These are pinned in `toolchain.json` and checked against the workspace on every
site build. The versions below were observed during verification but are not
pinned by this repository — they are transitive, and a lockfile refresh may
move them without changing anything stated here.

| Observed | Version |
|---|---|
| Node interpreter used | 25.9.0 |
| `@midnight-ntwrk/ledger` | 4.0.0 |
| `@midnight-ntwrk/zswap` | 4.0.0 |
| `@midnight-ntwrk/onchain-runtime` | 0.3.0 |

## Assumptions of record

Five assumptions carry the design at this version. All five were confirmed by
contracts that compile **and run**. Nothing was refuted; two were sharpened,
and the sharpening changed the design.

**1 — Custody and conditional release. Confirmed.**
A contract can hold shielded value and release it only to a caller who proves
knowledge of a secret, with authorization never resting on `ownPublicKey()`.
Identity is derived as a `persistentHash` over a witness-supplied secret and
stored in a `sealed ledger` at construction. Executed: a deposit is custodied;
the owner withdraws in full; a caller presenting a different secret is
rejected, the funds stay put, and the rightful owner can still withdraw
afterwards. Derived identity was checked against an independently computed
`persistentHash` and differs for a different secret.

**2 — The delivery constraint. Confirmed, and sharpened.**
`sendShielded` creates no coin ciphertext. The constraint this imposes is not
that a contract cannot *reach* a non-caller, but that it cannot *inform* one:
value can be sent, and the recipient has no way to learn of it. The practical
consequence is the same and the pull model survives — income lands in the vault
and holders withdraw it themselves, in a transaction they sign — but the reason
is different from the one the design was written against.

**3 — Bounded aggregation. Confirmed, with a language constraint the design had
missed.** Aggregation over a fixed fan-in is expressible in one circuit, and
`MAX_FANIN` was chosen from measurement. See *Constraints* below for both the
measurement and the constraint.

**4 — In-circuit signature verification. Confirmed, better than assumed.**
`jubjubSchnorrVerify` is in the standard library; the planned polyfill is
unnecessary. The signature is

```compact
jubjubSchnorrVerify<size>(
  message: Vector<size, Field>,
  signature: JubjubSchnorrSignature,   // { announcement: JubjubPoint, response: Field }
  verifyingKey: JubjubPoint
): Boolean
```

`jubjubSchnorrVerifyingKey` is **not** in scope in-circuit — it is an unbound
identifier there. Key derivation is off-chain only, so an issuer's verifying
key is derived off-chain and registered on-chain as a `JubjubPoint`. Argument
order differs between the two sides: in-circuit
`jubjubSchnorrVerify<n>(msg, sig, vk)`, in TypeScript
`jubjubSchnorrVerify(rtType, msg, verifyingKey, sig)`. Executed: a signature
produced off-chain verifies inside the circuit; a tampered message is rejected;
a signature under a different key is rejected.

**5 — `HistoricMerkleTree` at depth 20. Confirmed.**
A membership path built against an earlier root still verifies as the tree
grows. A path snapshotted at 50 leaves verified after 30 further insertions,
while the same stale path against a plain `MerkleTree<20>` was rejected — both
types run side by side in one contract, so this is a controlled comparison.
1,000 leaves were inserted at depth 20; `firstFree()` reported 1000, `isFull()`
false, and membership of the last leaf still verified. A path for a leaf never
inserted returns `undefined`.

## Constraints this version depends on

These are properties of Compact and Midnight, not of Nokto. A later version
must re-check every one of them.

**Compact has no mutable locals.** `const` is the only binding form and
reassignment is rejected; only ledger ADT fields can be assigned. An
accumulating fold therefore cannot be written as a loop over an accumulator —
it is an unrolled chain of `const` bindings, one per contributor. The
consequence is real: `MAX_FANIN` is baked into contract source rather than read
from `@nokto-protocol/schema`, so changing it means regenerating and
redeploying the contract, not editing a constant. The schema constant documents
what the deployed contract was generated with, and a test asserts the two agree.

**`fold` is a reserved keyword.** `export circuit fold()` is a parse error. The
circuit is named `foldChildren`.

**`MAX_FANIN = 16`, chosen from measurement.** Each measured `fold_N` verifies N
child aggregates committed in a `HistoricMerkleTree<16>`, checks each path
against its commitment, sums the amounts, takes the weakest (numerically
highest) tier, and re-commits.

| N | Instructions | Per child | Prover key | Verifier key |
|---:|---:|---:|---:|---:|
| 2 | 373 | 186 | 10.0 MB | 2,119 B |
| 4 | 668 | 167 | 19.5 MB | 2,119 B |
| 8 | 1,260 | 158 | 38.6 MB | 2,119 B |
| **16** | **2,441** | **153** | **38.9 MB** | **2,119 B** |
| 32 | — | — | — | — |

Two things fall out, and they point the same way. **The prover key stops growing
between 8 and 16**: instructions nearly double (×1.94) while the proving key
moves ×1.01, from 38.6 MB to 38.9 MB. That is PLONK padding — 8 and 16 land in
the same power-of-two domain, so a fan-in of 8 pays for 16 and uses half of it.
And **32 is out of reach**: the `--skip-zk` compile, seconds at every smaller N,
was still running at 13m42s with 15.9 GB resident against 31 GB of RAM, and was
aborted before it could exhaust the machine. Proving-key generation was never
reached, so there is no measurement to report. The verifier key is 2,119 bytes
at every N: on-chain verification cost does not depend on fan-in at all, only
proving does.

The fold was executed, not merely compiled. Two children (300 at tier 1, 700 at
tier 3) fold to 1000 at tier 3 — the aggregate inherits the **weakest**
contributor's tier, and reversing the order does not let a stronger later
contributor upgrade it. A folded aggregate can itself be a child one level up.
A child whose commitment is not in the tree is rejected, so a prover cannot
invent contributors. Sixteen children fold in one bounded step.

*Re-measuring this table:* generate `fold_N.compact` for N in 2, 4, 8, 16 as
described above, compile each with and without `--skip-zk`, and compare the
`zkir` and `keys` directory sizes. The probes that produced these numbers were
removed along with the verification spike; recover them with
`git log --diff-filter=D --format=%H -1 -- spikes/` and check out that commit's
parent.

**`degradeToTransient` is banned from any signed or committed value.**
`degradeToTransient(b: Bytes<32>): Field` silently discards the entire
least-significant byte. Varying each of the 32 byte positions in turn, 31
change the output and byte 31 does not; 256 inputs differing only in their low
byte collapse to one field value. Had a signed message packed a recipient
identity this way, an attacker could grind an account id matching a victim's
first 31 bytes in 256 tries and replay an issuer's signature into their own
account — with every signature still verifying. It is a *transient* helper, and
the name is the only warning the toolchain gives.

**The canonical signed message is `Vector<n, Field>`, not bytes.** Fixed-width
big-endian byte packing does not survive contact with `jubjubSchnorrVerify`.
Every `Bytes<32>` field occupies **two** message slots, carried as two 128-bit
field elements built by unrolled Horner evaluation — each half comfortably
under the 255-bit field modulus, so neither is reduced.

**`insert` and `insertHash` are not interchangeable, and mismatching them fails
silently.** `checkRoot` returns `false` rather than raising.

| Insert | Circuit-side root helper | TypeScript lookup |
|---|---|---|
| `insert(leaf)` | `merkleTreePathRoot<20, Bytes<32>>(path)` | `findPathForLeaf(rawLeaf)` |
| `insertHash(hash)` | `merkleTreePathRootNoLeafHash<20>(path)` | `pathForLeaf(index, hash)` |

Crossing them produces a contract that compiles, runs, and rejects every valid
proof. Every circuit that touches a Merkle tree must state which pair it uses.

**Leaf lookup must not scan.** `findPathForLeaf` measured 0.55 ms against
`pathForLeaf` at 0.14 ms over 1,000 leaves — 4.1× slower. The O(n) warning is
real but immaterial at this size, and will not be at 10⁶. An SDK must track leaf
indices and use `pathForLeaf`.

## Known blockers

**The devnet level cannot be reached with any released client stack.** This is
an upstream version split, not a defect in this repository, and nothing here
can code around it.

Compiling and deploying pull in two different `compact-runtime` versions, and
both cannot be satisfied:

| Path | Compiler | Emits | Has `jubjubSchnorrVerify` |
|---|---|---|---|
| Current toolchain | 0.34.0 (language 0.26.0) | 0.19.0 | yes |
| Older toolchain | 0.31.1 (language 0.23.0) | 0.16.0 | **no** |

| Client stack | Wants runtime | Ledger |
|---|---|---|
| `midnight-js` 4.1.1 (latest release) | 0.16.0 | v8 |
| `midnight-js` 5.0.0-beta.7 | 0.19.0-rc.0 | v9 |

Deploying with the latest release requires compiling with a compiler that has
no in-circuit Schnorr — and in-circuit issuer signature verification is the
trust anchor of the whole design. `JubjubSchnorrSignature` is an unbound
identifier at language 0.23. Compiling with the current toolchain leaves only
the 5.0.0 beta line as a client.

The devnet itself is not the problem. `midnight-node` 0.22.5,
`indexer-standalone` 4.2.1, and `proof-server` 8.1.0 all run healthy; a wallet
derives, receives NIGHT from the dev-preset genesis wallet, registers UTXOs for
DUST generation, and observes DUST accrue. Two real transactions were submitted
and confirmed. The network, the wallet SDK, fee handling, and submission all
work. What fails is deploying the contract.

The beta line was tried and produced four sequential breaks: a changed
`httpClientProofProvider` shape requiring a `zkConfigProvider` rather than a
bare URL; a ledger split, where a v8 `LedgerParameters` passed into a v9
function fails outright; `wallet-sdk-facade@5.0.0-beta.2` importing `Clock`
from a package it does not declare as a dependency; and a changed
`createKeystore` signature. Each is individually surmountable. Together they
mean a green devnet result would attest to an undocumented, in-flight beta
rather than to anything this protocol would ship on. The end-to-end package
stays pinned to the stable line, where the wallet path demonstrably works.

## What changed

First record.

## What invalidates this record

1. **Any pin in the matrix above moves.** This half is enforced: `toolchain.json`
   is checked against the workspace, and the current release page is checked
   against `toolchain.json`. A bump fails the build until the record is redone.
2. **A `midnight-js` 5.0.0 stable release**, or a `compact-js` release pinning
   `compact-runtime` 0.19.0 final rather than an rc. The cheap check is one
   command:

   ```bash
   npm view @midnight-ntwrk/compact-js dependencies.@midnight-ntwrk/compact-runtime
   ```

   If that prints `0.19.0`, re-run the end-to-end package and the blocker above
   is obsolete.
3. **A `wallet-sdk-facade` release on ledger-v9 that declares its `Clock`
   dependency.**
4. **`MAX_FANIN` is revisited, or a new circuit touches a Merkle tree.** The
   fan-in table and the insert/lookup pairing are the two places where a change
   elsewhere silently invalidates something stated here.
````

- [ ] **Step 3: Add the nav section**

In `docs/site/nav.json`, insert a Releases section between Reference and Governance:

```json
{
  "sections": [
    { "title": "Start here", "path": "site/start-here",
      "pages": ["index", "build-from-source", "verify-a-disclosure"] },
    { "title": "Concepts", "path": "site/concepts",
      "pages": ["accounts", "composition", "assurance-tiers", "disclosure-and-consent"] },
    { "title": "Guides", "path": "site/guides",
      "pages": ["write-a-verifier", "write-an-issuer-adapter"] },
    { "title": "Reference", "path": "site/reference",
      "pages": ["operations", "predicates", "signed-message", "invariants"] },
    { "title": "Releases", "path": "site/releases",
      "pages": ["index", "v0.1.0"] },
    { "title": "Governance", "path": "governance",
      "pages": ["SCOPE", "nips"] }
  ]
}
```

- [ ] **Step 4: Point the docs landing page at it**

In `docs/site/index.md`, add a bullet to "Where to go", immediately before the
Governance bullet:

```markdown
- **[Releases](releases/index.md)** — what is true of the protocol at the
  current version, the toolchain it was verified against, and what is not yet
  demonstrated.
```

- [ ] **Step 5: Build the site and confirm the pages are reachable**

Run: `pnpm site:build`
Expected: PASS. The collector logs `collected docs/site`, `collected docs/governance`, and `validated nav.json against N collected pages`, where N is **exactly two more** than the last build reported. Do not hard-code N — run `pnpm site:build` once before Step 3 to learn the current number if you need the comparison. No orphan error should appear, because both new pages are in `nav.json`.

- [ ] **Step 6: Confirm the export shape**

Run: `ls website/docs/out/site/releases/ && ls website/docs/out/site/releases/v0.1.0/`
Expected: `index.html` and `v0.1.0/`, then `index.html` inside it. This confirms the dot-containing directory name exports correctly under `trailingSlash: true`.

- [ ] **Step 7: Commit**

```bash
git add docs/site/releases/ docs/site/nav.json docs/site/index.md
git commit -m "docs: publish the v0.1.0 record and the release policy"
```

---

### Task 4: Enforce the record at site build

**Files:**
- Modify: `website/docs/scripts/collect-content.mjs`

**Interfaces:**
- Consumes: `validateReleasePage`, `newestRelease`, `assertCurrentIsNewest`, `assertIndexListsAll`, `assertToolchainMatches` from Task 2; `parseToolchain` from Task 1; the pages from Task 3.
- Produces: nothing later tasks import. This is the enforcement seam.

- [ ] **Step 1: Extend the collector's import**

In `website/docs/scripts/collect-content.mjs`, replace the `@nokto-protocol/site-shared` import with:

```js
import {
  assertCurrentIsNewest,
  assertIndexListsAll,
  assertToolchainMatches,
  classifySubtree,
  collectNips,
  findRepoRoot,
  flatten,
  loadNav,
  newestRelease,
  parseToolchain,
  validateReleasePage,
} from '@nokto-protocol/site-shared';
```

- [ ] **Step 2: Add the validation block**

Immediately after the `const order = flatten(sections);` line, insert:

```js
/**
 * Release records are validated here, where the collected tree and the
 * repository root are both in hand.
 *
 * Structure is checked on every release page; the toolchain matrix is checked
 * on the newest one only. Older records are frozen by design — they state what
 * was true at a version, and re-checking them against today's pins would
 * either fail forever or invite someone to edit history until it passed.
 *
 * A failure here stops the build rather than publishing a record that no
 * longer describes the repository it ships with. That is the same rule
 * loadNav applies to the sidebar, for the same reason.
 */
const RELEASES = 'site/releases/';
const releaseRecords = collectedFiles
  .filter(({ pageKey }) => pageKey.startsWith(RELEASES) && pageKey !== `${RELEASES}index`)
  .map(({ pageKey, filePath }) => {
    const { data, content } = matter(readFileSync(filePath, 'utf8'));
    return validateReleasePage(pageKey, data, content);
  });

assertCurrentIsNewest(releaseRecords);

const releaseIndex = matter(readFileSync(join(dest, 'site/releases/index.md'), 'utf8')).content;
assertIndexListsAll(releaseIndex, releaseRecords);

const current = newestRelease(releaseRecords);
const manifest = parseToolchain(JSON.parse(readFileSync(join(root, 'toolchain.json'), 'utf8')));
assertToolchainMatches(manifest, current.toolchain, `docs/site/releases/v${current.version}.md`);
console.log(`validated ${releaseRecords.length} release record(s); current is v${current.version}`);
```

- [ ] **Step 3: Build and confirm the new log line**

Run: `pnpm site:build`
Expected: PASS, with `validated 1 release record(s); current is v0.1.0` in the output.

- [ ] **Step 4: Prove a manifest bump fails the build**

Run:

```bash
node -e "const j=require('./toolchain.json');j.compact.compiler='0.35.0';require('fs').writeFileSync('toolchain.json',JSON.stringify(j,null,2)+'\n')"
pnpm site:build; echo "exit=$?"
git checkout toolchain.json
```

Expected: non-zero exit. The message names `compact.compiler`, both values, and says a toolchain bump is not a release. Then `git checkout` restores the manifest; confirm `git status --short` is clean.

- [ ] **Step 5: Prove a missing section fails the build**

Run:

```bash
sed -i 's/^## What changed$/## Changes/' docs/site/releases/v0.1.0.md
pnpm site:build; echo "exit=$?"
git checkout docs/site/releases/v0.1.0.md
```

Expected: non-zero exit, naming `What changed` as a missing required section. Then restore; confirm `git status --short` is clean.

- [ ] **Step 6: Commit**

```bash
git add website/docs/scripts/collect-content.mjs
git commit -m "feat(site): fail the build when the release record and the repository disagree"
```

---

### Task 5: Assert the toolchain at contract build

**Files:**
- Modify: `contracts/build.sh`

**Interfaces:**
- Consumes: `toolchain.json` from Task 1.
- Produces: nothing later tasks import.

- [ ] **Step 1: Add the assertion**

In `contracts/build.sh`, insert after the `ZK=` lines (currently lines 9–10) and before the `compile()` function:

```bash
# The toolchain is pinned in ../toolchain.json and frozen per release under
# docs/site/releases/. Assert it before compiling, so a silently upgraded
# compiler cannot produce artefacts no record describes.
#
# Both output formats were established by running the commands, not recalled:
#   compact --version          -> "compact 0.5.2"
#   compact compile --version  -> "0.34.0"
# Taking the last whitespace-separated field of the first line is correct for
# both, and survives a future "compact CLI 0.6.0"-style prefix change.
pin() {
  node -p "JSON.parse(require('fs').readFileSync('../toolchain.json','utf8')).compact.$1"
}

check_version() {
  local what="$1" expected="$2" actual="$3"
  if [[ "$actual" != "$expected" ]]; then
    echo "toolchain mismatch: $what is $actual, but ../toolchain.json pins $expected." >&2
    echo "Install the pinned version, or bump toolchain.json and redo the current" >&2
    echo "release record under docs/site/releases/ — a bump is not a release." >&2
    exit 1
  fi
}

check_version "compact CLI"      "$(pin cli)"      "$(compact --version | head -1 | awk '{print $NF}')"
check_version "Compact compiler" "$(pin compiler)" "$(compact compile --version | head -1 | awk '{print $NF}')"
```

- [ ] **Step 2: Run the build and confirm it still compiles everything**

Run: `./contracts/build.sh`
Expected: PASS — `modules:`, `contracts:`, and `test harnesses:` sections each printing `ok`, exactly as before.

- [ ] **Step 3: Prove a mismatch stops the build**

Run:

```bash
node -e "const j=require('./toolchain.json');j.compact.compiler='0.31.1';require('fs').writeFileSync('toolchain.json',JSON.stringify(j,null,2)+'\n')"
./contracts/build.sh; echo "exit=$?"
git checkout toolchain.json
```

Expected: exit 1, with `toolchain mismatch: Compact compiler is 0.34.0, but ../toolchain.json pins 0.31.1.` and nothing compiled. Then restore; confirm `git status --short` is clean.

- [ ] **Step 4: Confirm the contract tests still pass**

Run: `pnpm --filter @nokto-protocol/contracts test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add contracts/build.sh
git commit -m "build(contracts): assert the pinned toolchain before compiling"
```

---

### Task 6: Delete the spike and the verification notes, and repoint every reference

**Files:**
- Delete: `spikes/` (29 tracked files)
- Delete: `docs/verification/2026-08-29-assumptions.md`, `docs/verification/2026-08-30-devnet-blocker.md`, `docs/verification/fold-measurements.tsv`
- Modify: `website/shared/src/allowlist.ts`, `website/shared/test/allowlist.test.ts`, `website/README.md`, `CLAUDE.md`, `README.md`, `CONTRIBUTING.md`, `e2e/README.md`, `docs/site/start-here/build-from-source.md`, `packages/schema/src/constants.ts`, `pnpm-workspace.yaml`, `.claude/compact-check.json`

**Interfaces:**
- Consumes: the published pages from Task 3, which every repointed reference now targets.
- Produces: nothing later tasks import.

- [ ] **Step 1: Delete both trees**

```bash
git rm -r spikes docs/verification
```

Expected: 32 files removed. `docs/verification/` had no other contents.

- [ ] **Step 2: Remove the excluded-subtree entry**

In `website/shared/src/allowlist.ts`, change:

```ts
export const EXCLUDED_SUBTREES = ['docs/superpowers', 'docs/verification'] as const;
```

to:

```ts
export const EXCLUDED_SUBTREES = ['docs/superpowers'] as const;
```

The doc comment above `ALLOWED_SUBTREES` says `docs/` also holds "measurement notes that are honest but are not reference material". Update it to describe what is actually left:

```ts
/**
 * What the docs site is permitted to publish.
 *
 * `docs/` holds more than documentation. It also holds internal design specs
 * and execution plans written for implementers. A build that globbed `docs/**`
 * would publish all of it as though a reader were meant to follow it.
 */
```

Removing `docs/verification` is deliberate rather than tidy-up: if that directory is ever recreated, `classifySubtree` now throws `UnknownSubtreeError` and the build stops, which is the correct response to a new and unclassified home for documentation.

- [ ] **Step 3: Update the allowlist test**

In `website/shared/test/allowlist.test.ts`, replace this whole block:

```ts
  it('excludes verification notes', () => {
    expect(classifySubtree('docs/verification/2026-08-29-assumptions.md')).toBe('excluded');
  });
```

with one that proves the guard still bites — a recreated `docs/verification/` must throw, not be silently skipped:

```ts
  // docs/verification/ was retired in favour of docs/site/releases/. It is in
  // neither list now, so recreating it must stop the build rather than quietly
  // skipping whatever someone put there.
  it('throws on a recreated verification subtree', () => {
    expect(() => classifySubtree('docs/verification/notes.md')).toThrow(UnknownSubtreeError);
  });
```

`UnknownSubtreeError` is already imported at the top of that file. Keep every other test in it unchanged.

- [ ] **Step 4: Run the shared tests**

Run: `pnpm --filter @nokto-protocol/site-shared exec vitest run`
Expected: PASS.

- [ ] **Step 5: Repoint the prose references**

Fifteen references across eleven files. Make each edit, keeping the surrounding sentence's voice:

`CLAUDE.md` line 30 — the "Current State" table row:

```markdown
| `docs/site/releases/` | The versioned record: what is true at each protocol version, and what it was verified against. Read before trusting anything about Compact. |
```

`CLAUDE.md` line 47 — the devnet sentence, replace the link target:

```markdown
[the current release record](docs/site/releases/v0.1.0.md) before spending time on it.
```

`CLAUDE.md` line 173 — replace `docs/verification/2026-08-29-assumptions.md` with `docs/site/releases/v0.1.0.md`, keeping the rest of the sentence.

`README.md` line 15 — `([details](docs/site/releases/v0.1.0.md))`.

`README.md` line 167 — replace `docs/verification/` with `docs/site/releases/`, keeping the sentence's shape.

`README.md` line 179 — `The [current release record](docs/site/releases/v0.1.0.md) records what was …`.

`CONTRIBUTING.md` line 49 — replace `docs/verification/` with `docs/site/releases/`.

`e2e/README.md` line 11 — replace both halves of the link with `../docs/site/releases/v0.1.0.md`.

`docs/site/start-here/build-from-source.md` line 18 — this is a published page, so the link must be relative within the site:

```markdown
[the current release record](../releases/v0.1.0.md) records which toolchain versions this
```

`packages/schema/src/constants.ts` line 25 — the source comment: replace `docs/verification/2026-08-29-assumptions.md` with `docs/site/releases/v0.1.0.md`.

`website/README.md` lines 82–83 — the excluded-subtrees bullet names two subtrees and must now name one. Replace:

```markdown
- `EXCLUDED_SUBTREES` — currently `docs/superpowers` and
  `docs/verification` — are skipped outright.
```

with:

```markdown
- `EXCLUDED_SUBTREES` — currently `docs/superpowers` alone — is skipped
  outright.
```

- [ ] **Step 6: Remove the two stale config references**

`pnpm-workspace.yaml` — delete the first two lines, the `spikes/` exclusion comment, leaving the file starting at `packages:`.

`.claude/compact-check.json` — remove both spike paths:

```json
{
  "exclude": [
    "contracts/parts/"
  ]
}
```

- [ ] **Step 7: Confirm nothing dangles**

Run:

```bash
grep -rn "spikes/\|docs/verification" --include="*.md" --include="*.ts" --include="*.mjs" \
  --include="*.yaml" --include="*.json" --include="*.sh" . 2>/dev/null \
  | grep -v node_modules | grep -v "docs/superpowers/" | grep -v "/.superpowers/"
```

Expected: **exactly two hits, both intentional.**

1. `docs/site/releases/v0.1.0.md` — the record's own recovery command, `git log --diff-filter=D --format=%H -1 -- spikes/`. The record cites the deleted path on purpose; that is how a reader gets the probes back.
2. `website/shared/test/allowlist.test.ts` — the replacement guard test, which names `docs/verification/` as the very string `classifySubtree` must now throw on.

Anything else is a reference this task missed. Do not adjust the grep to hide a hit — repoint the reference.

Note the exclusion is `docs/superpowers/` without a `^./` anchor: whether `grep -r .` prefixes paths with `./` varies, and an anchored pattern silently stops excluding when it does not. `docs/superpowers/` keeps its references deliberately — those plans and specs are a record of what was done, and rewriting history to match the present is how a record stops being one.

- [ ] **Step 8: Full verification**

Run: `pnpm install && pnpm test && pnpm site:build && ./contracts/build.sh && pnpm --filter @nokto-protocol/contracts test`
Expected: all PASS. `pnpm install` is re-run because `pnpm-workspace.yaml` changed.

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "chore: retire the verification spike in favour of the release record"
```

---

### Task 7: Cut v0.1.0

**Files:**
- Modify: `package.json`, `packages/schema/package.json`, `packages/sdk/package.json`, `packages/plugin-kit/package.json`, `contracts/package.json`, `e2e/package.json`

**Interfaces:**
- Consumes: everything above. This is the last task.
- Produces: the `v0.1.0` tag the record is named for.

- [ ] **Step 1: Bump the versions**

Five files carry `"version": "0.0.0"` today — `packages/schema`, `packages/sdk`, `packages/plugin-kit`, `contracts`, and `e2e`. Set each to `"0.1.0"`.

The **root** `package.json` has no `version` field at all. Add one directly after `"name": "nokto",`:

```json
  "name": "nokto",
  "version": "0.1.0",
  "private": true,
```

Do not touch `"private": true` in any of them, and do not add a `version` field to the three `website/*` packages — none of them has one, and the site is not the protocol.

Run: `grep -H '"version"' package.json packages/*/package.json contracts/package.json e2e/package.json`
Expected: six lines, all `"version": "0.1.0"`.

- [ ] **Step 2: Confirm nothing became publishable**

Run: `grep -L '"private": true' packages/*/package.json contracts/package.json e2e/package.json`
Expected: **no output.** Every one of them still carries `"private": true`. If any file is listed, add the field back before continuing — the package names are unclaimed and a 0.1.0 alpha squatting them would be worse than nothing.

- [ ] **Step 3: Full verification from a clean tree**

Run:

```bash
pnpm install
pnpm check:toolchain
pnpm test
pnpm site:build
./contracts/build.sh
pnpm --filter @nokto-protocol/contracts test
```

Expected: all PASS, with `validated 1 release record(s); current is v0.1.0` in the site build output.

- [ ] **Step 4: Commit**

```bash
git add package.json packages/*/package.json contracts/package.json e2e/package.json
git commit -m "chore: cut v0.1.0"
```

- [ ] **Step 5: Tag**

```bash
git tag -a v0.1.0 -m "v0.1.0 — first release record

Phase 1a at the simulator level. Five load-bearing assumptions confirmed by
execution. The devnet level is blocked upstream. Nothing published; every
package remains private."
git tag -n9 v0.1.0
```

Expected: the tag exists and prints its annotation. **Do not push the tag** — pushing is the user's call, and a tag is harder to retract than a branch.

- [ ] **Step 6: Report**

Tell the user what landed: the record's URL path (`/site/releases/v0.1.0/`), the three enforcement seams and what each catches, and that the tag exists locally and unpushed.

---

## Verification summary

What a reviewer should be able to do at the end, and what should happen:

| Action | Expected |
|---|---|
| Change a `@midnight-ntwrk/*` version in any workspace `package.json` | `pnpm check:toolchain` fails, naming the package and field |
| Change any pin in `toolchain.json` | `pnpm site:build` fails, naming the field and both values |
| Rename or drop a required H2 in a release page | `pnpm site:build` fails, naming the section |
| Add a release page without a `nav.json` entry | `pnpm site:build` fails on the orphan check |
| Add a release page without an index row | `pnpm site:build` fails, naming the file |
| Mark two pages `current`, or `current` on the older one | `pnpm site:build` fails |
| Install a different `compact` compiler | `./contracts/build.sh` fails before compiling anything |
| Recreate `docs/verification/` | `pnpm site:build` fails with `UnknownSubtreeError` |
| `grep -rn "spikes/\|docs/verification"` outside `docs/superpowers/` | exactly two hits, both intentional: the record's recovery command and the allowlist guard test |
