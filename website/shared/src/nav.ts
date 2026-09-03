export interface NavSection {
  title: string;
  path: string;
  pages: string[];
}

/**
 * The docs site's own landing page, exempted from the orphan check by exact
 * page key rather than by prefix — round-1 fix on Task 8a.
 *
 * docs/site/index.md is reached as the site's entry point (the route a
 * reader lands on, or a "docs home" link would point at), not through a
 * sidebar section — it is not a peer of build-from-source, so listing it
 * under some section would misrepresent the site's structure. It is
 * reachable by another route, therefore not an orphan. An *exact* match
 * rather than a prefix, so it cannot also swallow a genuinely orphaned page
 * sitting in some other subdirectory.
 */
const ORPHAN_EXEMPT_EXACT = 'site/index';

/**
 * Validates the hand-written sidebar against the collected content tree, in
 * both directions.
 *
 * A nav entry with no page renders a link to a 404 inside our own docs. A page
 * with no nav entry is worse: it exists, nothing links to it, and nobody finds
 * out. Neither is allowed to reach a build — except the docs site's own
 * landing page, reachable by another route and deliberately exempted from the
 * second check; see ORPHAN_EXEMPT_EXACT.
 */
export function loadNav(navJson: unknown, existingPages: string[]): NavSection[] {
  const raw = navJson as { sections?: unknown };
  if (!Array.isArray(raw?.sections)) {
    throw new Error('nav.json: "sections" must be an array');
  }
  const sections = raw.sections as NavSection[];

  const declared = sections.flatMap((s) => s.pages.map((pg) => `${s.path}/${pg}`));

  // A repeated page key is not caught by either existence check — both are
  // "is this key present," which a duplicate trivially satisfies — but it
  // silently breaks flatten()'s document-order contract: NAV_ORDER.indexOf()
  // finds only the first occurrence, so pagerFor computes wrong
  // previous/next links for the duplicate and for its true neighbours, with
  // no error anywhere. nav.json is hand-authored, so this is not an attack
  // surface, but this validator's entire job is refusing to guess rather
  // than silently producing a wrong answer.
  const declaredCounts = new Map<string, number>();
  for (const d of declared) declaredCounts.set(d, (declaredCounts.get(d) ?? 0) + 1);
  const duplicates = [...declaredCounts.entries()].filter(([, count]) => count > 1).map(([key]) => key);
  if (duplicates.length) {
    throw new Error(`nav.json lists the same page more than once: ${duplicates.join(', ')}`);
  }

  const missing = declared.filter((d) => !existingPages.includes(d));
  if (missing.length) {
    throw new Error(`nav.json names pages that do not exist: ${missing.join(', ')}`);
  }

  const orphans = existingPages.filter(
    (e) =>
      !declared.includes(e) && e !== ORPHAN_EXEMPT_EXACT,
  );
  if (orphans.length) {
    throw new Error(
      `Collected pages missing from nav.json: ${orphans.join(', ')}. ` +
        `Add them, or they will be unreachable.`,
    );
  }

  return sections;
}

export function flatten(sections: NavSection[]): string[] {
  return sections.flatMap((s) => s.pages.map((pg) => `${s.path}/${pg}`));
}
