import { cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { classifySubtree, findRepoRoot } from '@nokto-protocol/site-shared';

const root = findRepoRoot();
const dest = join(root, 'website/docs/content');

rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });

for (const entry of readdirSync(join(root, 'docs'), { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const rel = `docs/${entry.name}`;
  // Throws UnknownSubtreeError on anything unclassified — the build stops
  // rather than guessing whether a new directory is publishable.
  if (classifySubtree(rel) !== 'allowed') continue;
  cpSync(join(root, rel), join(dest, entry.name), { recursive: true });
  console.log(`collected ${rel}`);
}
