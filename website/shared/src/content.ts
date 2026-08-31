import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Walks up from `from` until it finds the directory holding pnpm-workspace.yaml.
 * Site pages are rendered at build time from this repository's own markdown, so
 * they need the repo root regardless of which app's build is running.
 */
export function findRepoRoot(from: string = dirname(fileURLToPath(import.meta.url))): string {
  let dir = resolve(from);
  for (;;) {
    if (existsSync(join(dir, 'pnpm-workspace.yaml'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) throw new Error(`No pnpm-workspace.yaml above ${from}`);
    dir = parent;
  }
}

export function readRepoFile(relPath: string): string {
  const full = join(findRepoRoot(), relPath);
  if (!existsSync(full)) throw new Error(`No such file in repository: ${relPath}`);
  return readFileSync(full, 'utf8');
}

/**
 * Body under an exact `## heading`, to the next `## ` or end of file.
 *
 * Throws rather than returning empty when the heading is missing: a renamed
 * heading upstream should fail the build, not quietly render a blank section
 * that looks intentional.
 */
export function extractSection(markdown: string, heading: string): string {
  const lines = markdown.split('\n');
  const start = lines.findIndex((l) => l.trim() === `## ${heading}`);
  if (start === -1) throw new Error(`Heading not found: ## ${heading}`);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => l.startsWith('## '));
  const body = (end === -1 ? rest : rest.slice(0, end)).join('\n');
  return body.trim();
}
