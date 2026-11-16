"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRightIcon } from "lucide-react";

import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
} from "@/components/ui/navigation-menu";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

const PRIMARY_LINKS = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/status", label: "Status" },
  { href: "/governance", label: "Governance" },
  { href: "/security", label: "Security" },
] as const;

// Served by a separate app on this same domain, so a plain <a>: a <Link>
// would try a client-side transition into a route this app does not have.
const DOCS_HREF = "/docs/";

const EXTERNAL_LINKS = [
  { href: "https://github.com/nokto-protocol/nokto", label: "GitHub" },
] as const;

const linkClasses =
  "rounded-sm px-1.5 py-2 font-mono text-xs font-medium tracking-wide uppercase text-muted-foreground hover:bg-transparent hover:text-foreground focus:bg-transparent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background data-active:border-b-2 data-active:border-ring data-active:text-foreground";

export function Nav() {
  const pathname = usePathname();

  return (
    <header className="border-b border-border">
      <div className="mx-auto flex max-w-5xl flex-col items-start gap-2 px-4 py-3 sm:h-16 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 sm:py-0">
        <Link
          href="/"
          aria-current={pathname === "/" ? "page" : undefined}
          className="rounded-sm font-mono text-base font-medium tracking-tight text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          nokto<span className="text-muted-foreground">/</span>
        </Link>

        <NavigationMenu viewport={false} className="w-full max-w-none justify-start sm:w-auto sm:flex-none sm:justify-end">
          <NavigationMenuList className="flex-wrap justify-start gap-x-3 gap-y-1 sm:justify-end sm:gap-x-1">
            {PRIMARY_LINKS.map((item) => {
              const isCurrent = pathname === item.href;
              return (
                <NavigationMenuItem key={item.href}>
                  <NavigationMenuLink asChild active={isCurrent} className={linkClasses}>
                    <Link href={item.href}>{item.label}</Link>
                  </NavigationMenuLink>
                </NavigationMenuItem>
              );
            })}

            <NavigationMenuItem>
              <NavigationMenuLink asChild className={linkClasses}>
                <a href={DOCS_HREF}>Docs</a>
              </NavigationMenuLink>
            </NavigationMenuItem>

            <NavigationMenuItem aria-hidden="true" className="flex items-center px-1">
              <Separator orientation="vertical" className="h-4" />
            </NavigationMenuItem>

            {EXTERNAL_LINKS.map((item) => (
              <NavigationMenuItem key={item.href}>
                <NavigationMenuLink asChild className={cn(linkClasses, "inline-flex items-center gap-1")}>
                  <a href={item.href} target="_blank" rel="noopener noreferrer">
                    {item.label}
                    <ArrowUpRightIcon aria-hidden="true" className="size-3" />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </NavigationMenuLink>
              </NavigationMenuItem>
            ))}
          </NavigationMenuList>
        </NavigationMenu>
      </div>
    </header>
  );
}
