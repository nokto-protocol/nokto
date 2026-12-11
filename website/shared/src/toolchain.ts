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
 * a record cites — @midnightntwrk/ledger-v8, @midnightntwrk/onchain-runtime-v4
 * — are `observed` in the record and never asserted, so a lockfile refresh
 * cannot fail a build over something we do not choose.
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

/** Midnight's original npm scope, which upstream is moving packages off. */
export const OLD_MIDNIGHT_SCOPE = '@midnight-ntwrk/';

/** The scope Midnight republishes its packages under. */
export const NEW_MIDNIGHT_SCOPE = '@midnightntwrk/';

/**
 * The npm scopes Midnight publishes under. Upstream is moving from
 * `@midnight-ntwrk/` to `@midnightntwrk/`, and the move is partial for a
 * consumer: a package can exist under both while something it must interoperate
 * with still imports the old name. A workspace may therefore mix both, and a
 * check that knew only one scope would stop seeing part of the stack.
 */
export const MIDNIGHT_SCOPES = [OLD_MIDNIGHT_SCOPE, NEW_MIDNIGHT_SCOPE] as const;

/** Whether `name` is published by Midnight, under either scope. */
export function isMidnightPackage(name: string): boolean {
  return MIDNIGHT_SCOPES.some((scope) => name.startsWith(scope));
}

/** A package that may still be declared under the old scope, and why. */
export interface OldScopeAllowance {
  /** Full package name, under `@midnight-ntwrk/`. */
  name: string;
  reason: string;
}

/**
 * Midnight dependencies are declared under `@midnightntwrk/` unless the old
 * name is explicitly allowed. A deprecated old name still resolves on npm, so
 * nothing else fails: the workspace would keep installing a package that gets
 * no further releases and every pin check would stay green. Allowing rather
 * than listing what moved means a package that moves upstream later is caught
 * without anyone having to notice first.
 *
 * The same package name may also not be declared under both scopes: two copies
 * of one Midnight package in a tree is a version split no pin check can see.
 */
export function assertMidnightScopes(
  sites: DepSite[],
  allowedOldScope: readonly OldScopeAllowance[],
): void {
  const allowed = new Set(allowedOldScope.map((a) => a.name));
  for (const site of sites) {
    if (!site.name.startsWith(OLD_MIDNIGHT_SCOPE) || allowed.has(site.name)) continue;
    const successor = NEW_MIDNIGHT_SCOPE + site.name.slice(OLD_MIDNIGHT_SCOPE.length);
    throw new Error(
      `${site.pkg}/package.json ${site.field} declares ${site.name}, which is not allowed ` +
        `under ${OLD_MIDNIGHT_SCOPE}. Use ${NEW_MIDNIGHT_SCOPE} (${successor}), or allow the ` +
        `old name with the reason beside it.`,
    );
  }

  const scopesBySuffix = new Map<string, Map<string, DepSite>>();
  for (const site of sites) {
    const scope = MIDNIGHT_SCOPES.find((s) => site.name.startsWith(s));
    if (!scope) continue;
    const suffix = site.name.slice(scope.length);
    const seen = scopesBySuffix.get(suffix) ?? new Map<string, DepSite>();
    seen.set(scope, site);
    scopesBySuffix.set(suffix, seen);
  }
  for (const [suffix, seen] of scopesBySuffix) {
    const old = seen.get(OLD_MIDNIGHT_SCOPE);
    const neu = seen.get(NEW_MIDNIGHT_SCOPE);
    if (!old || !neu) continue;
    throw new Error(
      `${suffix} is declared under both scopes: ${old.pkg}/package.json ${old.field} declares ` +
        `${old.name}, and ${neu.pkg}/package.json ${neu.field} declares ${neu.name}. ` +
        `Declare it under one scope only.`,
    );
  }
}

/**
 * The other direction from `assertNpmPins`: every direct dependency under a
 * Midnight scope (`@midnight-ntwrk/*` or `@midnightntwrk/*`) the workspace
 * declares must be pinned by the manifest.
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
    if (!isMidnightPackage(site.name)) continue;
    if (pinned.has(site.name) || exempted.has(site.name)) continue;
    throw new Error(
      `${site.pkg}/package.json ${site.field} declares ${site.name}@${site.version}, but ` +
        `toolchain.json pins no version for it. Add the pin and record it in the current ` +
        `release page, or list the package as a deliberate exemption.`,
    );
  }
}

/**
 * `context` names the source of `tc` in both errors below, the same way
 * `parseToolchain`'s own `context` parameter does — it defaults to the
 * manifest, but a release page's frozen matrix reaches this through the same
 * function and must not be blamed on toolchain.json.
 */
export function assertLanguagePragmas(tc: Toolchain, sites: PragmaSite[], context = 'toolchain.json'): void {
  const expected = majorMinor(tc.compact.language, context);
  for (const site of sites) {
    if (site.version !== expected) {
      throw new Error(
        `${site.file} declares pragma language_version >= ${site.version}, but ` +
          `${context} says the language is ${tc.compact.language} (${expected}).`,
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
