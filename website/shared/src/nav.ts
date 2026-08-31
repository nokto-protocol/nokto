export interface NavSection {
  title: string;
  path: string;
  pages: string[];
}

/**
 * Path prefix exempted from the "orphan" half of loadNav's check — override
 * on the brief, documented in the task-8a instructions.
 *
 * The collector copies every NIP document under docs/governance/nip/, but
 * nav.json lists only "SCOPE" and "nips" under Governance: proposals are
 * reached through the generated NIP index (Task 10), not one sidebar entry
 * per proposal. Without this exemption, collecting a new proposal — the
 * governance process this site exists to advertise — would fail the build.
 *
 * This exemption applies ONLY to the orphan direction (a collected page
 * missing from nav). The other direction — nav naming a page that does not
 * exist — is never weakened: a dangling nav.json entry under
 * governance/nip/ still throws, same as anywhere else.
 */
const ORPHAN_EXEMPT_PREFIX = 'governance/nip/';

/**
 * The docs site's own landing page, exempted from the orphan check by exact
 * page key rather than by prefix — round-1 fix on Task 8a.
 *
 * docs/site/index.md is reached as the site's entry point (the route a
 * reader lands on, or a "docs home" link would point at), not through a
 * sidebar section — it is not a peer of build-from-source, so listing it
 * under some section would misrepresent the site's structure. It is
 * reachable by another route, therefore not an orphan, exactly the same
 * reasoning as ORPHAN_EXEMPT_PREFIX above, just for a single page instead
 * of a subtree: an *exact* match, not a prefix, so this cannot also swallow
 * a genuinely orphaned page sitting in some other subdirectory.
 */
const ORPHAN_EXEMPT_EXACT = 'site/index';

/**
 * Validates the hand-written sidebar against the collected content tree, in
 * both directions.
 *
 * A nav entry with no page renders a link to a 404 inside our own docs. A page
 * with no nav entry is worse: it exists, nothing links to it, and nobody finds
 * out. Neither is allowed to reach a build — except NIP documents and the
 * docs site's own landing page, both reachable by another route and
 * deliberately exempted from the second check; see ORPHAN_EXEMPT_PREFIX and
 * ORPHAN_EXEMPT_EXACT.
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
      !declared.includes(e) &&
      !e.startsWith(ORPHAN_EXEMPT_PREFIX) &&
      e !== ORPHAN_EXEMPT_EXACT,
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
