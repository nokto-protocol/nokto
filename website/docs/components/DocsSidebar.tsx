import Link from 'next/link';
import type { NavSection } from '@nokto-protocol/site-shared';
import { NAV_SECTIONS, pageKeyToHref, titleFor } from '@/lib/nav';
import { cn } from '@/lib/utils';

const linkClasses =
  'block rounded-sm px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background aria-[current=page]:bg-secondary aria-[current=page]:font-medium aria-[current=page]:text-foreground';

function SidebarSections({ sections, currentPageKey }: { sections: NavSection[]; currentPageKey: string }) {
  return (
    <ul className="flex flex-col gap-6">
      {sections.map((section) => (
        <li key={section.path}>
          <h2 className="px-2 font-mono text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {section.title}
          </h2>
          <ul className="mt-2 flex flex-col gap-0.5">
            {section.pages.map((page) => {
              const pageKey = `${section.path}/${page}`;
              const isCurrent = pageKey === currentPageKey;
              return (
                <li key={pageKey}>
                  <Link
                    href={pageKeyToHref(pageKey)}
                    aria-current={isCurrent ? 'page' : undefined}
                    className={linkClasses}
                  >
                    {titleFor(pageKey)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ul>
  );
}

/**
 * Renders docs/site/nav.json's sections in a persistent left sidebar on
 * wider screens, and a collapsible <details> disclosure on narrow ones —
 * no JavaScript needed for either, and both stay keyboard reachable.
 */
export function DocsSidebar({ currentPageKey }: { currentPageKey: string }) {
  return (
    <nav aria-label="Documentation sections" className="w-full shrink-0 md:w-56">
      <details className="group rounded-lg border border-border md:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-3 py-2 font-mono text-xs font-medium tracking-wide text-foreground uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
          Contents
          <span aria-hidden="true" className="text-muted-foreground group-open:rotate-180">
            ▾
          </span>
        </summary>
        <div className="border-t border-border px-2 py-3">
          <SidebarSections sections={NAV_SECTIONS} currentPageKey={currentPageKey} />
        </div>
      </details>

      <div className={cn('hidden md:block')}>
        <SidebarSections sections={NAV_SECTIONS} currentPageKey={currentPageKey} />
      </div>
    </nav>
  );
}
