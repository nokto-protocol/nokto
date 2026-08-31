import Link from 'next/link';
import { ArrowLeftIcon, ArrowRightIcon } from 'lucide-react';
import { pagerFor, titleFor } from '@/lib/nav';
import { cn } from '@/lib/utils';

const linkClasses =
  'group flex flex-1 flex-col gap-1 rounded-lg border border-border px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background hover:bg-muted';

/**
 * Previous/next at the foot of a page, in docs/site/nav.json's document
 * order. A page outside that order — a NIP document under governance/nip/,
 * which loadNav's exemption deliberately keeps unranked — gets no pager:
 * pagerFor returns neither side, and this renders nothing rather than a
 * broken link.
 */
export function DocsPager({ currentPageKey }: { currentPageKey: string }) {
  const { previous, next } = pagerFor(currentPageKey);
  if (!previous && !next) return null;

  return (
    <nav aria-label="Documentation pages" className="mt-16 flex flex-col gap-3 border-t border-border pt-8 sm:flex-row">
      {previous ? (
        <Link href={previous.href} className={linkClasses}>
          <span className="flex items-center gap-1 font-mono text-xs tracking-wide text-muted-foreground uppercase">
            <ArrowLeftIcon aria-hidden="true" className="size-3" />
            Previous
          </span>
          <span className="text-sm font-medium text-foreground">{titleFor(previous.pageKey)}</span>
        </Link>
      ) : (
        <div className={cn(linkClasses, 'invisible hidden sm:block')} aria-hidden="true" />
      )}
      {next ? (
        <Link href={next.href} className={cn(linkClasses, 'items-end text-right')}>
          <span className="flex items-center gap-1 font-mono text-xs tracking-wide text-muted-foreground uppercase">
            Next
            <ArrowRightIcon aria-hidden="true" className="size-3" />
          </span>
          <span className="text-sm font-medium text-foreground">{titleFor(next.pageKey)}</span>
        </Link>
      ) : null}
    </nav>
  );
}
