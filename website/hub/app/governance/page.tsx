import type { ReactNode } from "react";

import { extractSection, readRepoFile } from "@nokto-protocol/site-shared";

import { Separator } from "@/components/ui/separator";

export const metadata = {
  title: "Governance — Nokto",
  description:
    "How Nokto is maintained and how proposals to its consensus surface are decided, read from the repository's own governance documents.",
};

const REPO_BLOB = "https://github.com/nokto-network/nokto/blob/main";

const linkClasses =
  "rounded-sm underline underline-offset-4 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

type Block = { kind: "paragraph"; text: string } | { kind: "list"; items: string[] };

/**
 * Inline markdown -> React nodes: `[text](path)` links (relative paths resolve
 * against the repo's blob URL), `` `code` `` spans, and `**bold**` spans.
 * Deliberately narrow — this renders exactly the markdown these two source
 * files use, not markdown in general.
 */
function renderInline(text: string): ReactNode[] {
  const normalized = text.replace(/\s*\n\s*/g, " ").trim();
  const pattern = /\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*/g;
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(normalized))) {
    if (match.index > lastIndex) nodes.push(normalized.slice(lastIndex, match.index));

    if (match[1] !== undefined) {
      const target = match[2];
      const href = /^https?:\/\//.test(target) ? target : `${REPO_BLOB}/${target}`;
      nodes.push(
        <a key={key++} href={href} className={linkClasses}>
          {match[1]}
        </a>,
      );
    } else if (match[3] !== undefined) {
      nodes.push(
        <code key={key++} className="rounded-sm bg-secondary px-1.5 py-0.5 font-mono text-sm">
          {match[3]}
        </code>,
      );
    } else if (match[4] !== undefined) {
      nodes.push(
        <strong key={key++} className="font-semibold">
          {match[4]}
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
      if (lines.every((l) => /^\d+\.\s+/.test(l))) {
        return { kind: "list" as const, items: lines.map((l) => l.replace(/^\d+\.\s+/, "")) };
      }
      return { kind: "paragraph" as const, text: raw };
    });
}

/** Everything up to and including the first numbered list in `section`. */
function untilList(section: string): Block[] {
  const blocks = toBlocks(section);
  const listIndex = blocks.findIndex((b) => b.kind === "list");
  return listIndex === -1 ? blocks : blocks.slice(0, listIndex + 1);
}

function MarkdownBlocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((block, i) =>
        block.kind === "list" ? (
          <ol
            key={i}
            className="mt-6 flex list-decimal flex-col gap-3 pl-5 marker:font-mono marker:text-sm marker:text-muted-foreground"
          >
            {block.items.map((item, j) => (
              <li key={j} className="leading-relaxed text-foreground">
                {renderInline(item)}
              </li>
            ))}
          </ol>
        ) : (
          <p key={i} className="mt-6 leading-relaxed text-foreground">
            {renderInline(block.text)}
          </p>
        ),
      )}
    </>
  );
}

/** The text between the file's `# ` title and its first `## ` heading. */
function extractIntro(markdown: string): string {
  const lines = markdown.split("\n");
  const titleIndex = lines.findIndex((l) => l.trim().startsWith("# "));
  const headingIndex = lines.findIndex((l, i) => i > titleIndex && l.trim().startsWith("## "));
  const body = lines
    .slice(titleIndex + 1, headingIndex === -1 ? undefined : headingIndex)
    .join("\n")
    .trim();
  return body.replace(/^\*\*/, "").replace(/\*\*$/, "");
}

export default function Governance() {
  const governanceMd = readRepoFile("GOVERNANCE.md");
  const relationship = extractIntro(governanceMd);
  const practice = extractSection(governanceMd, "What that means in practice");

  const nipMd = readRepoFile("docs/governance/nip/0000-process.md");
  const consensusSurface = untilList(extractSection(nipMd, "When a NIP is required"));

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <h1 className="font-mono text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
        Governance
      </h1>

      <p className="mt-6 text-lg leading-relaxed text-foreground sm:text-xl">
        <strong className="font-semibold">{renderInline(relationship)}</strong>
      </p>

      <Separator className="my-10" />

      <h2 className="font-mono text-lg font-medium tracking-tight text-foreground">
        What that means in practice
      </h2>
      <MarkdownBlocks blocks={toBlocks(practice)} />

      <Separator className="my-14" />

      <h2 className="font-mono text-lg font-medium tracking-tight text-foreground">
        The consensus surface
      </h2>
      <MarkdownBlocks blocks={consensusSurface} />

      <Separator className="my-14" />

      <h2 className="font-mono text-lg font-medium tracking-tight text-foreground">Read more</h2>
      <ul className="mt-6 flex flex-col gap-2 font-mono text-sm text-foreground">
        <li>
          <a className={linkClasses} href={`${REPO_BLOB}/GOVERNANCE.md`}>
            GOVERNANCE.md
          </a>
        </li>
        <li>
          <a className={linkClasses} href={`${REPO_BLOB}/CONTRIBUTING.md`}>
            CONTRIBUTING.md
          </a>
        </li>
        <li>
          <a className={linkClasses} href={`${REPO_BLOB}/docs/governance/SCOPE.md`}>
            docs/governance/SCOPE.md
          </a>
        </li>
        <li>
          <a
            className={linkClasses}
            href="https://github.com/nokto-network/nokto/discussions"
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub Discussions
          </a>
        </li>
      </ul>
    </div>
  );
}
