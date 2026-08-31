import type { ReactNode } from "react";

import { extractSection, readRepoFile } from "@nokto-protocol/site-shared";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

export const metadata = {
  title: "Security — Nokto",
  description:
    "How to report a vulnerability, what is in scope, and the protocol's current audit status — read from SECURITY.md.",
};

type Block = { kind: "paragraph"; text: string } | { kind: "list"; items: string[] };

/**
 * Inline markdown -> React nodes: `` `code` `` and `**bold**` spans. Narrow
 * on purpose — this renders exactly what SECURITY.md's prose uses, nothing
 * more general.
 */
function renderInline(text: string): ReactNode[] {
  const normalized = text.replace(/\s*\n\s*/g, " ").trim();
  const pattern = /`([^`]+)`|\*\*([^*]+)\*\*/g;
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(normalized))) {
    if (match.index > lastIndex) nodes.push(normalized.slice(lastIndex, match.index));

    if (match[1] !== undefined) {
      nodes.push(
        <code key={key++} className="rounded-sm bg-secondary px-1.5 py-0.5 font-mono text-sm">
          {match[1]}
        </code>,
      );
    } else if (match[2] !== undefined) {
      nodes.push(
        <strong key={key++} className="font-semibold">
          {match[2]}
        </strong>,
      );
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < normalized.length) nodes.push(normalized.slice(lastIndex));
  return nodes;
}

function toBlocks(section: string): Block[] {
  return section
    .split(/\n\s*\n/)
    .map((raw) => raw.trim())
    .filter(Boolean)
    .map((raw) => {
      const lines = raw.split("\n").map((l) => l.trim());
      if (lines.every((l) => /^-\s+/.test(l))) {
        return { kind: "list" as const, items: lines.map((l) => l.replace(/^-\s+/, "")) };
      }
      return { kind: "paragraph" as const, text: raw };
    });
}

function MarkdownBlocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((block, i) =>
        block.kind === "list" ? (
          <ul
            key={i}
            className="mt-6 flex list-disc flex-col gap-3 pl-5 marker:text-muted-foreground"
          >
            {block.items.map((item, j) => (
              <li key={j} className="leading-relaxed text-foreground">
                {renderInline(item)}
              </li>
            ))}
          </ul>
        ) : (
          <p key={i} className="mt-6 leading-relaxed text-foreground">
            {renderInline(block.text)}
          </p>
        ),
      )}
    </>
  );
}

/**
 * Pull the reporting address out of the already-loaded section text, rather
 * than typing it into the component. Used only to build a `mailto:` link —
 * the address itself always comes from what was extracted.
 */
function findEmail(text: string): string | undefined {
  return /[\w.+-]+@[\w-]+\.[a-z]{2,}/i.exec(text)?.[0];
}

export default function Security() {
  const securityMd = readRepoFile("SECURITY.md");
  const reporting = extractSection(securityMd, "Reporting a vulnerability");
  const scope = extractSection(securityMd, "Scope");
  const status = extractSection(securityMd, "Status");
  const email = findEmail(reporting);

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <h1 className="font-mono text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
        Security
      </h1>

      <h2 className="mt-10 font-mono text-lg font-medium tracking-tight text-foreground">
        Reporting a vulnerability
      </h2>
      <MarkdownBlocks blocks={toBlocks(reporting)} />

      {email ? (
        <Button asChild variant="outline" size="sm" className="mt-6 font-mono">
          <a href={`mailto:${email}`}>{email}</a>
        </Button>
      ) : null}

      <Separator className="my-14" />

      <h2 className="font-mono text-lg font-medium tracking-tight text-foreground">Scope</h2>
      <MarkdownBlocks blocks={toBlocks(scope)} />

      <Separator className="my-14" />

      <h2 className="font-mono text-lg font-medium tracking-tight text-foreground">Status</h2>
      <MarkdownBlocks blocks={toBlocks(status)} />
    </div>
  );
}
