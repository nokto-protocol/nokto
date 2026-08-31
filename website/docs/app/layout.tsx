import { Geist, Geist_Mono } from "next/font/google";
import { cn } from "@/lib/utils";
import { DocsHeader } from "@/components/DocsHeader";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata = {
  title: {
    // The root page (docs/site/index.md, routed at "/" — see
    // DOCS_ROOT_REPO_PATH in [[...slug]]/page.tsx) sets its own title from
    // its content and is exempt from the suffix: "Nokto" reads fine bare,
    // where "Nokto — Nokto docs" would not. Every interior page's
    // generateMetadata supplies only the page title as `title`, and this
    // template appends " — Nokto docs" so a browser tab or bookmark reads
    // "Accounts — Nokto docs" rather than a bare "Accounts".
    template: "%s — Nokto docs",
    default: "Nokto docs",
  },
  description: "An open protocol for receiving accounts.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={cn("font-sans", geist.variable, geistMono.variable)}>
      <body className="antialiased">
        <a
          href="#main-content"
          className="sr-only rounded-sm bg-background px-3 py-2 font-mono text-sm text-foreground focus-visible:not-sr-only focus-visible:fixed focus-visible:top-2 focus-visible:left-2 focus-visible:z-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Skip to content
        </a>
        <DocsHeader />
        <main id="main-content">{children}</main>
      </body>
    </html>
  );
}
