import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const NIP_STATUSES = ['Draft', 'Review', 'Accepted', 'Final', 'Withdrawn', 'Rejected'] as const;
export type NipStatus = (typeof NIP_STATUSES)[number];

export interface Nip {
  number: number;
  slug: string;
  title: string;
  status: NipStatus;
  path: string;
}

/**
 * Parses a single NIP document's number, title, and status from its heading
 * and status table row. Throws rather than defaulting on anything malformed:
 * a proposal document is what this index derives its authority from, so a
 * missing or unrecognised field fails the build instead of rendering
 * something plausible but wrong.
 */
export function parseNip(markdown: string, filename: string): Nip {
  const heading = markdown.match(/^#\s*NIP-(\d+):\s*(.+)$/m);
  if (!heading) throw new Error(`No "# NIP-NNNN: title" heading in ${filename}`);

  const statusRow = markdown.match(/^\|\s*\*\*Status\*\*\s*\|\s*([^|]+?)\s*\|/m);
  if (!statusRow) throw new Error(`No status row in ${filename}`);

  const status = statusRow[1].trim();
  if (!(NIP_STATUSES as readonly string[]).includes(status)) {
    throw new Error(
      `Unknown status "${status}" in ${filename}. Valid: ${NIP_STATUSES.join(', ')}.`,
    );
  }

  return {
    number: Number(heading[1]),
    slug: filename.replace(/\.md$/, ''),
    title: heading[2].trim(),
    status: status as NipStatus,
    path: filename,
  };
}

/**
 * Withdrawn and rejected proposals are included deliberately. The argument
 * that did not win is the most useful thing in a governance archive: it is
 * what stops the same proposal arriving every six months.
 *
 * template.md is excluded — it is a skeleton, not a proposal.
 */
export function collectNips(dir: string): Nip[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md') && f !== 'template.md')
    .map((f) => parseNip(readFileSync(join(dir, f), 'utf8'), f))
    .sort((a, b) => a.number - b.number);
}
