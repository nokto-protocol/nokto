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
 * Validates the hand-written sidebar against the collected content tree, in
 * both directions.
 *
 * A nav entry with no page renders a link to a 404 inside our own docs. A page
 * with no nav entry is worse: it exists, nothing links to it, and nobody finds
 * out. Neither is allowed to reach a build — except NIP documents, which are
 * deliberately exempted from the second check; see ORPHAN_EXEMPT_PREFIX.
 */
export function loadNav(navJson: unknown, existingPages: string[]): NavSection[] {
  const raw = navJson as { sections?: unknown };
  if (!Array.isArray(raw?.sections)) {
    throw new Error('nav.json: "sections" must be an array');
  }
  const sections = raw.sections as NavSection[];

  const declared = sections.flatMap((s) => s.pages.map((pg) => `${s.path}/${pg}`));

  const missing = declared.filter((d) => !existingPages.includes(d));
  if (missing.length) {
    throw new Error(`nav.json names pages that do not exist: ${missing.join(', ')}`);
  }

  const orphans = existingPages.filter(
    (e) => !declared.includes(e) && !e.startsWith(ORPHAN_EXEMPT_PREFIX),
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
