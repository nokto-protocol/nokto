'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { SearchIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import searchIndex from '../content/search-index.json';

interface SearchEntry {
  path: string;
  href: string;
  title: string;
  headings: string[];
}

const INDEX = searchIndex as SearchEntry[];

/**
 * Substring match against title and headings only — no body prose, no
 * fuzzy scoring, no ranking. See website/README.md: that trade costs no
 * runtime dependency and no external service, which is the point for a
 * project whose whole proposition is that data does not leak.
 */
function matches(entry: SearchEntry, query: string): boolean {
  const q = query.toLowerCase();
  return entry.title.toLowerCase().includes(q) || entry.headings.some((heading) => heading.toLowerCase().includes(q));
}

/**
 * The search dialog itself. Dynamically imported from the page (see the page
 * component) so this module — and the search index it statically imports —
 * never sits in a page's initial JS bundle; see bundle-dynamic-imports.md.
 */
export function DocsSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const isTyping = !!target && ['INPUT', 'TEXTAREA'].includes(target.tagName);
      if (event.key === '/' && !isTyping) {
        event.preventDefault();
        setOpen(true);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const trimmed = query.trim();
  const results = trimmed === '' ? [] : INDEX.filter((entry) => matches(entry, trimmed));

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="w-full justify-start gap-2 text-muted-foreground sm:w-56"
      >
        <SearchIcon aria-hidden="true" className="size-3.5" />
        Search docs
        <kbd className="ml-auto hidden rounded-sm border border-border bg-secondary px-1.5 py-0.5 font-mono text-[0.65rem] text-muted-foreground sm:inline">
          /
        </kbd>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="sm:max-w-lg"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            inputRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Search documentation</DialogTitle>
            <DialogDescription>
              Matches page titles and headings by substring. Not fuzzy, and results are not ranked by
              relevance — plain string matching, built when the site was collected.
            </DialogDescription>
          </DialogHeader>

          <Input
            ref={inputRef}
            type="search"
            placeholder="Search titles and headings"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search documentation"
          />

          <ScrollArea className="max-h-80">
            <ul className="flex flex-col gap-1" aria-label="Search results">
              {results.map((entry) => (
                <li key={entry.path}>
                  <Link
                    href={entry.href}
                    onClick={() => setOpen(false)}
                    className="block rounded-sm px-2 py-1.5 text-sm text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                  >
                    {entry.title}
                  </Link>
                </li>
              ))}
              {trimmed !== '' && results.length === 0 ? (
                <li className="px-2 py-1.5 text-sm text-muted-foreground">No title or heading matches &quot;{query}&quot;.</li>
              ) : null}
            </ul>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </>
  );
}
