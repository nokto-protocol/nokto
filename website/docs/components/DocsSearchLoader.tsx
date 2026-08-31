'use client';

import dynamic from 'next/dynamic';

// next/dynamic's ssr:false option is only valid inside a Client Component —
// this file exists to hold that call so page.tsx (a Server Component) can
// render search without pulling DocsSearch, and the search index it
// statically imports, into the page's own bundle. See
// .agents/skills/vercel-react-best-practices/rules/bundle-dynamic-imports.md.
const DocsSearch = dynamic(() => import('./DocsSearch').then((mod) => mod.DocsSearch), {
  ssr: false,
  loading: () => (
    <div
      aria-hidden="true"
      className="h-8 w-full animate-pulse rounded-lg border border-border bg-muted sm:w-56"
    />
  ),
});

export function DocsSearchLoader() {
  return <DocsSearch />;
}
