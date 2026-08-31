import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import matter from 'gray-matter';
import { MDXRemote } from 'next-mdx-remote/rsc';
import { findRepoRoot } from '@nokto-protocol/site-shared';

import { useMDXComponents } from '@/mdx-components';

interface DocPage {
  slug: string[];
  title: string;
  body: string;
}

const CONTENT_ROOT = join(findRepoRoot(), 'website/docs/content');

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

    // A file with neither a frontmatter title nor a `# ` heading is a build
    // error, not an untitled page — an untitled page in a documentation site
    // is a page nobody can find.
    if (!title) {
      const rel = filePath.slice(CONTENT_ROOT.length + 1);
      throw new Error(
        `content/${rel}: no frontmatter "title" and no "# " heading — refusing to ` +
          'publish an untitled page.',
      );
    }

    pages.set(slug.join('/'), { slug, title, body: content });
  }

  return pages;
}

const PAGES = loadPages();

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
  return { title: page.title };
}

export default async function DocPage({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug } = await params;
  const page = getPage(slug);

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <MDXRemote source={page.body} components={useMDXComponents({})} />
    </div>
  );
}
