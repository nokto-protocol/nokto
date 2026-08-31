import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findRepoRoot, type NavSection } from '@nokto-protocol/site-shared';

const CONTENT_ROOT = join(findRepoRoot(), 'website/docs/content');

/**
 * content/nav-resolved.json is written by collect-content.mjs, which already
 * ran loadNav() against the collected tree and let any validation error
 * propagate — the build never gets this far with a dangling or orphaned nav
 * entry. This module just reads the already-validated result, once, at
 * module init (see server-hoist-static-io.md): DocsSidebar and DocsPager
 * both import from here rather than re-parsing per page.
 */
interface ResolvedNav {
  sections: NavSection[];
  order: string[];
  titles: Record<string, string>;
}

const resolved: ResolvedNav = JSON.parse(
  readFileSync(join(CONTENT_ROOT, 'nav-resolved.json'), 'utf8'),
);

export const NAV_SECTIONS: NavSection[] = resolved.sections;
export const NAV_ORDER: string[] = resolved.order;
export const NAV_TITLES: Record<string, string> = resolved.titles;

/**
 * pageKey -> route href. A trailing "index" segment (or the sole "index")
 * is dropped, mirroring the pretty-URL slug the [[...slug]] page computes
 * for the same file — see collect-content.mjs's own pageKeyToHref, which
 * this must stay identical to.
 *
 * "site/index" is special-cased to "/" for the same reason "index" is:
 * that file is the docs site's landing page, routed at the docs root by
 * [[...slug]]/page.tsx's DOCS_ROOT_REPO_PATH rather than at "/site/", which
 * is where its position in content/ would otherwise put it.
 */
export function pageKeyToHref(pageKey: string): string {
  if (pageKey === 'index' || pageKey === 'site/index') return '/';
  const withoutIndex = pageKey.replace(/(^|\/)index$/, '');
  return `/${withoutIndex}`.replace(/\/+/g, '/').replace(/\/?$/, '/');
}

export interface PagerEntry {
  pageKey: string;
  href: string;
}

/**
 * The previous/next entries for `pageKey` in nav document order. Either side
 * is undefined at the ends of the list, and both are undefined for a page
 * outside nav order entirely — NIP documents under governance/nip/, which
 * loadNav's exemption keeps out of NAV_ORDER on purpose.
 */
export function pagerFor(pageKey: string): { previous?: PagerEntry; next?: PagerEntry } {
  const index = NAV_ORDER.indexOf(pageKey);
  if (index === -1) return {};
  const at = (i: number): PagerEntry | undefined =>
    NAV_ORDER[i] === undefined ? undefined : { pageKey: NAV_ORDER[i], href: pageKeyToHref(NAV_ORDER[i]) };
  return { previous: at(index - 1), next: at(index + 1) };
}

export function titleFor(pageKey: string): string {
  return NAV_TITLES[pageKey] ?? pageKey;
}
