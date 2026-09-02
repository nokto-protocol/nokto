import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import matter from 'gray-matter';
import {
  assertCurrentIsNewest,
  assertIndexListsAll,
  assertToolchainMatches,
  assertToolchainRendered,
  classifySubtree,
  collectNips,
  findRepoRoot,
  flatten,
  loadNav,
  newestRelease,
  parseToolchain,
  validateReleasePage,
} from '@nokto-protocol/site-shared';

const root = findRepoRoot();
const dest = join(root, 'website/docs/content');

rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });

for (const entry of readdirSync(join(root, 'docs'), { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const rel = `docs/${entry.name}`;
  // Throws UnknownSubtreeError on anything unclassified — the build stops
  // rather than guessing whether a new directory is publishable.
  if (classifySubtree(rel) !== 'allowed') continue;
  cpSync(join(root, rel), join(dest, entry.name), { recursive: true });
  console.log(`collected ${rel}`);
}

/**
 * The generated NIP index: a table of every proposal, linking to its
 * document. Withdrawn and rejected proposals are listed like any other —
 * the argument that did not win is the most useful thing in a governance
 * archive, and filtering it out would make this page a highlight reel
 * rather than a record. An unrecognised status throws inside collectNips
 * itself, so a typo in a proposal's table fails this build rather than
 * silently rendering a status the lifecycle does not have.
 *
 * Written to content/governance/nips.md — build output inside the
 * gitignored content directory, never authored or committed directly.
 */
const nips = collectNips(join(root, 'docs/governance/nip'));

const nipIndexLines = [
  '# NIP index',
  '',
  'Every Nokto Improvement Proposal and its current status. See ' +
    '[NIP-0000](nip/0000-process.md) for what the process is and when it applies.',
  '',
  'Rejected and withdrawn proposals are listed, not filtered: the argument ' +
    'that did not win is what stops the same proposal arriving every six months.',
  '',
  '| Number | Title | Status |',
  '|---|---|---|',
  ...nips.map((nip) => {
    const numberLabel = String(nip.number).padStart(4, '0');
    return `| ${numberLabel} | [${nip.title}](nip/${nip.path}) | ${nip.status} |`;
  }),
  '',
].join('\n');

mkdirSync(join(dest, 'governance'), { recursive: true });
writeFileSync(join(dest, 'governance/nips.md'), nipIndexLines);
console.log(`wrote NIP index with ${nips.length} entries`);

/**
 * Walks the collected tree for markdown files and returns one page key per
 * file, POSIX-joined and relative to `dir`, extension stripped.
 *
 * Unlike the route slug the [[...slug]] page computes for itself, this key
 * keeps a trailing "index" segment rather than collapsing it — it has to,
 * because that is the convention docs/site/nav.json's own "pages" arrays
 * use (see the Task 8a brief's nav.test.ts fixture: "site/start-here/index").
 * Route hrefs are derived from this key separately, in the docs app.
 */
function walkMarkdownFiles(dir, base = []) {
  const found = [];
  for (const dirent of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, dirent.name);
    if (dirent.isDirectory()) {
      found.push(...walkMarkdownFiles(full, [...base, dirent.name]));
      continue;
    }
    if (!/\.mdx?$/.test(dirent.name)) continue;
    const name = dirent.name.replace(/\.mdx?$/, '');
    found.push({ pageKey: posix.join(...base, name), filePath: full });
  }
  return found;
}

const collectedFiles = walkMarkdownFiles(dest);
const existingPages = collectedFiles.map((f) => f.pageKey);

const navJson = JSON.parse(readFileSync(join(root, 'docs/site/nav.json'), 'utf8'));

// Validates nav.json against the collected tree in both directions, and lets
// the error propagate — the build stops rather than shipping a sidebar entry
// that 404s or a page nothing links to. See loadNav's own doc comment for the
// governance/nip/ exemption on the "orphan" half of this check.
const sections = loadNav(navJson, existingPages);
const order = flatten(sections);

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
const releasePages = collectedFiles
  .filter(({ pageKey }) => pageKey.startsWith(RELEASES) && pageKey !== `${RELEASES}index`)
  .map(({ pageKey, filePath }) => {
    const { data, content } = matter(readFileSync(filePath, 'utf8'));
    return { record: validateReleasePage(pageKey, data, content), body: content };
  });
const releaseRecords = releasePages.map(({ record }) => record);

// Every page, frozen ones included: this compares a page's own table against
// its own frontmatter, so it is a statement about that page alone and stays
// true forever once it is true once.
for (const { record, body } of releasePages) {
  assertToolchainRendered(record.pageKey, record.toolchain, body);
}

assertCurrentIsNewest(releaseRecords);

const releaseIndex = matter(readFileSync(join(dest, 'site/releases/index.md'), 'utf8')).content;
assertIndexListsAll(releaseIndex, releaseRecords);

const current = newestRelease(releaseRecords);
const manifest = parseToolchain(JSON.parse(readFileSync(join(root, 'toolchain.json'), 'utf8')));
assertToolchainMatches(manifest, current.toolchain, `docs/site/releases/v${current.version}.md`);
console.log(`validated ${releaseRecords.length} release record(s); current is v${current.version}`);

/**
 * pageKey -> the site route that serves it. Mirrors the slug the
 * [[...slug]] page computes: a trailing "index" segment (or the sole
 * "index") is dropped, because that is the pretty-URL convention the route
 * already uses for the same files.
 *
 * "site/index" is special-cased to "/" for the same reason "index" is:
 * that file is the docs site's landing page, routed at the docs root by
 * [[...slug]]/page.tsx's DOCS_ROOT_REPO_PATH rather than at "/site/", which
 * is where its position in content/ would otherwise put it. Must stay
 * identical to lib/nav.ts's copy of this function.
 */
function pageKeyToHref(pageKey) {
  if (pageKey === 'index' || pageKey === 'site/index') return '/';
  const withoutIndex = pageKey.replace(/(^|\/)index$/, '');
  return `/${withoutIndex}`.replace(/\/+/g, '/').replace(/\/?$/, '/');
}

/** All `#`-prefixed heading lines in a markdown body, text only, in order. */
function collectHeadings(markdown) {
  const headings = [];
  for (const line of markdown.split('\n')) {
    const match = line.match(/^#{1,6}\s+(.+?)\s*$/);
    if (match) headings.push(match[1]);
  }
  return headings;
}

function firstHeading(body) {
  const match = body.match(/^#\s+(.+)$/m);
  return match?.[1]?.trim();
}

// Title and headings, read once per collected page. Titles feed both the
// sidebar/pager (nav-resolved.json — small, on every page) and the search
// index (search-index.json — larger, code-split via next/dynamic so it
// never sits in a page's initial JS bundle; see DocsSearchLoader.tsx).
// A file with neither a frontmatter title nor a "# " heading is a build
// error: an untitled page is one nobody can find, in a sidebar or a search.
const pageMeta = new Map(
  collectedFiles.map(({ pageKey, filePath }) => {
    const raw = readFileSync(filePath, 'utf8');
    const { data, content } = matter(raw);
    const frontmatterTitle = typeof data.title === 'string' ? data.title.trim() : '';
    const title = frontmatterTitle || firstHeading(content);
    if (!title) {
      throw new Error(`content/${pageKey}.md: no frontmatter "title" and no "# " heading`);
    }
    return [pageKey, { title, headings: collectHeadings(content) }];
  }),
);

const titles = Object.fromEntries(existingPages.map((pageKey) => [pageKey, pageMeta.get(pageKey).title]));

writeFileSync(
  join(dest, 'nav-resolved.json'),
  JSON.stringify({ sections, order, titles }, null, 2),
);
console.log(`validated nav.json against ${existingPages.length} collected pages`);

// content/search-index.json: one entry per collected page, with its title
// and headings. DocsSearch filters this client-side by substring — not
// fuzzy, and it does not rank. See website/README.md for why that is the
// deliberate trade for this project rather than a gap.
const searchIndex = existingPages.map((pageKey) => {
  const { title, headings } = pageMeta.get(pageKey);
  return { path: pageKey, href: pageKeyToHref(pageKey), title, headings };
});

writeFileSync(join(dest, 'search-index.json'), JSON.stringify(searchIndex, null, 2));
console.log(`wrote search index with ${searchIndex.length} entries`);
