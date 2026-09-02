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

/**
 * The body of one H2 section — everything after its heading line, up to the
 * next H2 or the end of the page. Null when the page has no such heading.
 */
function sectionBody(body: string, heading: string): string | null {
  const lines = body.split('\n');
  const start = lines.findIndex((line) => line.match(/^##\s+(.+?)\s*$/)?.[1] === heading);
  if (start === -1) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^##\s+/.test(line));
  return (end === -1 ? rest : rest.slice(0, end)).join('\n');
}

/**
 * Every version the frontmatter freezes must also appear in the prose a reader
 * actually reads.
 *
 * `assertToolchainMatches` compares the manifest against the frontmatter, and
 * the frontmatter never renders. The "Verified against" table is retyped by
 * hand, so without this a pin can be bumped in the manifest, the frontmatter,
 * and nowhere else — the build passes while the published page states a
 * version the repository does not use. That is the exact failure this record
 * exists to prevent, on the page that exists to prevent it.
 *
 * This proves presence, not layout: each version string appears somewhere in
 * that section. It deliberately does not parse the table into cells — a check
 * that claimed to verify the pairing of package to version would have to
 * understand markdown tables, and would fail on the first row written
 * differently. Presence catches the forgotten row, which is the failure that
 * actually happens.
 */
export function assertToolchainRendered(pageKey: string, toolchain: Toolchain, body: string): void {
  const heading = 'Verified against';
  const section = sectionBody(body, heading);
  if (section === null) {
    throw new Error(`${pageKey}: no "## ${heading}" section to check the frozen toolchain against`);
  }
  for (const [field, value] of flatten(toolchain)) {
    if (!section.includes(value)) {
      throw new Error(
        `${pageKey}: the frontmatter freezes ${field} = ${value}, but "## ${heading}" never ` +
          `states it. The table a reader sees is written by hand — update it with the pin.`,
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
