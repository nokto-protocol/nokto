import { readFileSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import matter from 'gray-matter';
import { MDXRemote } from 'next-mdx-remote/rsc';
import remarkGfm from 'remark-gfm';
import { findRepoRoot } from '@nokto-protocol/site-shared';

import { useMDXComponents } from '@/mdx-components';
import { DocsPager } from '@/components/DocsPager';
import { DocsSearchLoader } from '@/components/DocsSearchLoader';
import { DocsSidebar } from '@/components/DocsSidebar';
import { BASE_PATH } from '@/base-path.mjs';

interface DocPage {
  slug: string[];
  title: string;
  body: string;
  /** The file's path relative to the repository root, e.g. "docs/governance/SCOPE.md". */
  repoRelPath: string;
  /**
   * The nav/search page key: repoRelPath with the "docs/" prefix and
   * extension stripped, and a trailing "index" kept rather than collapsed —
   * the same convention docs/site/nav.json's "pages" arrays and
   * content/nav-resolved.json use. Distinct from `slug`, which is the
   * route's own pretty-URL form.
   */
  pageKey: string;
}

const CONTENT_ROOT = join(findRepoRoot(), 'website/docs/content');
const REPO_BLOB = 'https://github.com/nokto-protocol/nokto/blob/main';
const REPO_RAW = 'https://raw.githubusercontent.com/nokto-protocol/nokto/main';

/**
 * The docs site's own landing page (pageKey "site/index") is the one page
 * routed at the docs root ("/") rather than at the URL its file position
 * would otherwise produce ("/site/"). Without this, a static export has no
 * index.html at all — every link from the hub into the docs, and the bare
 * docs entry point (/docs/), lands on the 404 page. Every other page
 * under site/ and governance/ keeps the URL its position implies; only this
 * one file is special-cased. pageKeyToHref in lib/nav.ts and
 * scripts/collect-content.mjs carry the matching special case, since they
 * compute the same page's href for the sidebar, pager, and search index.
 */
const DOCS_ROOT_REPO_PATH = 'docs/site/index.md';

function walkMarkdownFiles(dir: string, base: string[] = []): { slug: string[]; filePath: string }[] {
  const found: { slug: string[]; filePath: string }[] = [];
  for (const dirent of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, dirent.name);
    if (dirent.isDirectory()) {
      found.push(...walkMarkdownFiles(full, [...base, dirent.name]));
      continue;
    }
    if (!/\.mdx?$/.test(dirent.name)) continue;
    const name = dirent.name.replace(/\.mdx?$/, '');
    const slug = name === 'index' ? base : [...base, name];
    found.push({ slug, filePath: full });
  }
  return found;
}

function firstHeading(body: string): string | undefined {
  const match = body.match(/^#\s+(.+)$/m);
  return match?.[1]?.trim();
}

/**
 * The content tree is walked, read, and parsed exactly once, at module init —
 * not once per page. See server-hoist-static-io.md: generateStaticParams,
 * generateMetadata, and the page component below all read from this same map.
 */
function loadPages(): Map<string, DocPage> {
  const pages = new Map<string, DocPage>();

  for (const { slug, filePath } of walkMarkdownFiles(CONTENT_ROOT)) {
    const raw = readFileSync(filePath, 'utf8');
    const { data, content } = matter(raw);

    const frontmatterTitle = typeof data.title === 'string' ? data.title.trim() : '';
    const title = frontmatterTitle || firstHeading(content);

    const relFromContent = filePath.slice(CONTENT_ROOT.length + 1);

    // A file with neither a frontmatter title nor a `# ` heading is a build
    // error, not an untitled page — an untitled page in a documentation site
    // is a page nobody can find.
    if (!title) {
      throw new Error(
        `content/${relFromContent}: no frontmatter "title" and no "# " heading — refusing ` +
          'to publish an untitled page.',
      );
    }

    // content/ mirrors docs/ one-for-one (the collector copies each allowed
    // docs/<subtree> straight into content/<subtree>), so the original
    // repository path is always "docs/" plus the path within content/. This
    // is what lets relative markdown links be resolved against the real
    // repository layout instead of the generated one.
    const repoRelPath = `docs/${relFromContent}`;
    const pageKey = relFromContent.replace(/\.mdx?$/, '');
    const routeSlug = repoRelPath === DOCS_ROOT_REPO_PATH ? [] : slug;

    pages.set(routeSlug.join('/'), { slug: routeSlug, title, body: content, repoRelPath, pageKey });
  }

  return pages;
}

const PAGES = loadPages();

const PAGES_BY_REPO_PATH = new Map(
  Array.from(PAGES.values(), (page) => [page.repoRelPath, page.slug] as const),
);

/** True for anything that already resolves on its own: absolute URLs, protocol-relative URLs, and in-page anchors. */
function isAlreadyResolved(target: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('//') || target.startsWith('#');
}

/**
 * Resolves `pathPart` (a relative path found inside `fromRepoRelPath`) against
 * the file's real repository location, and reports whether the result is
 * itself a collected page.
 */
function resolveRepoTarget(pathPart: string, fromRepoRelPath: string) {
  const resolved = posix.normalize(posix.join(posix.dirname(fromRepoRelPath), pathPart));
  return { resolved, slug: PAGES_BY_REPO_PATH.get(resolved) };
}

/**
 * Rewrites a relative markdown link found in `fromRepoRelPath` to something
 * that resolves on the published site.
 *
 * A link like `../../CONTRIBUTING.md` is correct in the repository, where
 * that file exists next to `docs/`. It is not correct here: the docs site
 * only ever publishes the collected subtrees, so a relative `.md` link
 * pointing outside them resolves to nothing — a 404 inside our own
 * documentation, worse than a missing page because the reader assumes they
 * misread something.
 *
 * Two cases, both resolved against the file's real repository location:
 * - the target is itself a collected page (e.g. a sibling doc) → rewritten
 *   to that page's site route.
 * - anything else (repository-root files like CONTRIBUTING.md, GOVERNANCE.md,
 *   LICENSE — none of which are collected) → rewritten to its canonical
 *   location on GitHub.
 *
 * Absolute URLs, in-page anchors, and mailto/tel links are left untouched.
 */
function resolveHref(href: string, fromRepoRelPath: string): string {
  if (isAlreadyResolved(href)) return href;

  const [pathPart, hash] = href.split('#');
  if (!pathPart) return href;

  const { resolved, slug } = resolveRepoTarget(pathPart, fromRepoRelPath);
  // `slug` is an array when the target is a collected page — including the
  // empty array for the docs root — so this must check for that with
  // `undefined`, not truthiness: `[]` is itself truthy, and
  // `` `/${[].join('/')}/ ` `` would render as "//" instead of "/".
  // Site routes carry the base path themselves: these become plain <a href>
  // through mdx-components, which Next does not prefix the way it does <Link>.
  const target =
    slug === undefined
      ? `${REPO_BLOB}/${resolved}`
      : slug.length === 0
        ? `${BASE_PATH}/`
        : `${BASE_PATH}/${slug.join('/')}/`;

  return hash ? `${target}#${hash}` : target;
}

/**
 * Rewrites a relative `<img src>` the same way `resolveHref` rewrites a
 * relative `<a href>`, with one difference forced by what an `<img>` actually
 * needs: bytes, not a page.
 *
 * `content/` is read as page source, not served as static assets — nothing in
 * this build copies it into `public/` or wires it through an asset pipeline.
 * That makes every relative image unreachable from a site route today,
 * "collected" or not, so every one resolves out to GitHub. A GitHub *blob*
 * URL — right for `<a href>`, since it lands the reader on GitHub's rendered
 * file view — renders as an HTML page, not an image, so it would break an
 * `<img src>`. Raw content URLs return the actual bytes, which is what this
 * element needs. If a future task adds an asset pipeline that serves
 * collected images from this site, this rule should route in-tree images to
 * their own local path instead — it does not exist yet, so there is nothing
 * to route to.
 */
function resolveImageSrc(src: string, fromRepoRelPath: string): string {
  if (isAlreadyResolved(src)) return src;

  const { resolved } = resolveRepoTarget(src, fromRepoRelPath);
  return `${REPO_RAW}/${resolved}`;
}

/** Minimal hast walk — rewriting `<a href>` and `<img src>` is the only transform needed. */
function rewriteLinks(node: unknown, fromRepoRelPath: string): void {
  if (!node || typeof node !== 'object') return;
  const el = node as { type?: string; tagName?: string; properties?: Record<string, unknown>; children?: unknown[] };

  if (el.type === 'element' && el.tagName === 'a' && typeof el.properties?.href === 'string') {
    el.properties.href = resolveHref(el.properties.href, fromRepoRelPath);
  }

  if (el.type === 'element' && el.tagName === 'img' && typeof el.properties?.src === 'string') {
    el.properties.src = resolveImageSrc(el.properties.src, fromRepoRelPath);
  }

  if (Array.isArray(el.children)) {
    for (const child of el.children) rewriteLinks(child, fromRepoRelPath);
  }
}

function rehypeResolveDocLinks(fromRepoRelPath: string) {
  return (tree: unknown) => rewriteLinks(tree, fromRepoRelPath);
}

// Only pages produced by the collector are ever routable — output: 'export'
// has no server to fall back to for anything else.
export const dynamicParams = false;

export function generateStaticParams(): { slug: string[] }[] {
  return Array.from(PAGES.keys(), (key) => ({ slug: key === '' ? [] : key.split('/') }));
}

function getPage(slug: string[] | undefined): DocPage {
  const page = PAGES.get((slug ?? []).join('/'));
  if (!page) notFound();
  return page;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = getPage(slug);
  // The docs root (this site's own landing page) is exempt from the layout's
  // " — Nokto docs" title suffix — see the comment on metadata.title in
  // app/layout.tsx. `title.absolute` bypasses the template; every other
  // page returns a plain string so the template applies.
  if (page.slug.length === 0) return { title: { absolute: page.title } };
  return { title: page.title };
}

export default async function DocPage({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug } = await params;
  const page = getPage(slug);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-16 md:flex-row md:gap-12">
      <div className="flex flex-col gap-4 md:sticky md:top-8 md:h-fit md:shrink-0">
        <DocsSearchLoader />
        <DocsSidebar currentPageKey={page.pageKey} />
      </div>

      <article className="min-w-0 max-w-3xl flex-1">
        <MDXRemote
          source={page.body}
          components={useMDXComponents({})}
          options={{
            mdxOptions: {
              remarkPlugins: [remarkGfm],
              rehypePlugins: [[rehypeResolveDocLinks, page.repoRelPath]],
            },
          }}
        />
        <DocsPager currentPageKey={page.pageKey} />
      </article>
    </div>
  );
}
