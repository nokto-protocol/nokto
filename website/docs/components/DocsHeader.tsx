import { ArrowUpRightIcon } from "lucide-react";

// Mirrors the hub's Nav.tsx register (font-mono, uppercase, tracked-out
// external links with the same arrow glyph) without pulling in its
// active-route highlighting — this is a single static site with two links,
// not a multi-page nav.
const linkClasses =
  "inline-flex items-center gap-1 rounded-sm px-1.5 py-2 font-mono text-xs font-medium tracking-wide uppercase text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/**
 * The docs site had no way back to the rest of the project: no header, no
 * wordmark, no link to noktoprotocol.org. This is the minimal fix — a
 * wordmark and a GitHub link, nothing else — not a redesign of the docs
 * shell.
 */
export function DocsHeader() {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <a
          href="https://noktoprotocol.org"
          className="rounded-sm font-mono text-base font-medium tracking-tight text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          nokto<span className="text-muted-foreground">/docs</span>
        </a>

        <a
          href="https://github.com/nokto-protocol/nokto"
          target="_blank"
          rel="noopener noreferrer"
          className={linkClasses}
        >
          GitHub
          <ArrowUpRightIcon aria-hidden="true" className="size-3" />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </div>
    </header>
  );
}
