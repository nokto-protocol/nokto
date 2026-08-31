#!/usr/bin/env node
// Enforces the honesty rule at build time: no page under website/*/out may
// claim more than the README's alpha warning permits. See
// website/shared/src/copy-check.ts for the rules and why each is narrow.

import { readdir, readFile } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { findForbiddenClaims } from '../website/shared/dist/index.js';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

const SCAN_DIRS = ['website/hub/out', 'website/docs/out'];

async function collectHtmlFiles(dir) {
  const files = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return files;
    throw err;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectHtmlFiles(full)));
    } else if (entry.isFile() && extname(entry.name) === '.html') {
      files.push(full);
    }
  }
  return files;
}

// Strips tags to leave the visible text content. Not a full HTML parser —
// good enough for scanning statically exported pages for forbidden prose.
function stripTags(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function main() {
  let totalFindings = 0;

  for (const dir of SCAN_DIRS) {
    const absDir = join(repoRoot, dir);
    const files = await collectHtmlFiles(absDir);
    for (const file of files) {
      const html = await readFile(file, 'utf8');
      const text = stripTags(html);
      const findings = findForbiddenClaims(text);
      const rel = relative(repoRoot, file);
      for (const finding of findings) {
        console.log(`${rel}: ${finding.match} — ${finding.why}`);
        totalFindings += 1;
      }
    }
  }

  if (totalFindings > 0) {
    console.error(`\n${totalFindings} forbidden claim(s) found.`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
