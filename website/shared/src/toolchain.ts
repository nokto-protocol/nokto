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

  const result: Toolchain = {
    compact: {
      cli: requireString(compact, 'cli', 'compact.cli', context),
      compiler: requireString(compact, 'compiler', 'compact.compiler', context),
      language: requireString(compact, 'language', 'compact.language', context),
    },
    node: requireString(root, 'node', 'node', context),
    pnpm: requireString(root, 'pnpm', 'pnpm', context),
    npm,
  };
  return result;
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

/**
 * Major.minor of a full version string: "0.26.0" -> "0.26". `context` names
 * the source of `version` in the error — the manifest by default, but a
 * release page's frozen matrix reaches this through the same code path and
 * must not be blamed on toolchain.json.
 */
function majorMinor(version: string, context: string): string {
  const parts = version.split('.');
  if (parts.length < 2) throw new Error(`${context}: "${version}" is not a major.minor.patch version`);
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

/** The npm scope every package published by Midnight lives under. */
export const MIDNIGHT_SCOPE = '@midnight-ntwrk/';

/**
 * The other direction from `assertNpmPins`: every direct `@midnight-ntwrk/*`
 * dependency the workspace declares must be pinned by the manifest.
 *
 * Without this, a new Midnight dependency can be added at any version and
 * every check stays green — the manifest would describe a shrinking fraction
 * of the stack while the release record kept claiming the whole of it.
 * Midnight is the volatile input; a pin that nobody added protects nothing.
 *
 * `exempt` is empty by default and exists so a deliberately unpinned package
 * is recorded as a decision rather than an oversight. An exemption is right
 * only when a dependency's version cannot invalidate anything a release
 * record states — a tool used to build, never to verify, or a package
 * deliberately tracked at a floating range because nothing was measured
 * against it. Anything a stated result was produced with belongs in the
 * manifest, not here.
 */
export function assertMidnightDepsPinned(
  tc: Toolchain,
  sites: DepSite[],
  exempt: readonly string[] = [],
): void {
  const pinned = new Set(Object.keys(tc.npm));
  const exempted = new Set(exempt);
  for (const site of sites) {
    if (!site.name.startsWith(MIDNIGHT_SCOPE)) continue;
    if (pinned.has(site.name) || exempted.has(site.name)) continue;
    throw new Error(
      `${site.pkg}/package.json ${site.field} declares ${site.name}@${site.version}, but ` +
        `toolchain.json pins no version for it. Add the pin and record it in the current ` +
        `release page, or list the package as a deliberate exemption.`,
    );
  }
}

/**
 * `context` names the source of `tc` in the malformed-version error below,
 * the same way `parseToolchain`'s own `context` parameter does — it defaults
 * to the manifest, but a release page's frozen matrix reaches this through
 * the same function and must not be blamed on toolchain.json.
 */
export function assertLanguagePragmas(tc: Toolchain, sites: PragmaSite[], context = 'toolchain.json'): void {
  const expected = majorMinor(tc.compact.language, context);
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
