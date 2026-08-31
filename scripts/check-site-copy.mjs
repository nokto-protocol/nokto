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

// Throws ENOENT if `dir` itself does not exist — the caller distinguishes
// "not built yet" from "built, and empty" from "built, and scanned".
async function collectHtmlFiles(dir) {
  const files = [];
  const entries = await readdir(dir, { withFileTypes: true });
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

function decodeEntities(str) {
  return str
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

// Strips tags to leave the visible text content (this keeps the inner text
// of elements like <title>...</title>, since only the tags themselves are
// removed). Not a full HTML parser — good enough for scanning statically
// exported pages for forbidden prose.
//
// Every tag is replaced with a space, which is right for block boundaries
// ("</p><p>" must not glue two paragraphs together) but wrong for inline
// formatting inside one phrase: "<strong>production</strong>-ready" strips
// to "production -ready" — a space appears before the hyphen where the
// source had none, which is enough to dodge a pattern like
// /\bproduction[- ]ready\b/ that expects exactly one separator character.
// After collapsing whitespace, undo exactly that: a space next to a hyphen
// is removed only when the hyphen has no space on its OTHER side (i.e. it
// was directly attached to text outside the tag). Genuine prose use of a
// hyphen as a dash ("the plan - not written yet") has a space on both
// sides and is left alone.
function stripTags(html) {
  const text = decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
  return text
    .replace(/(\S)\s+-(?=\S)/g, '$1-')
    .replace(/(?<=\S)-\s+(\S)/g, '-$1');
}

// Text content only covers what renders between tags. A claim can also live
// in an attribute that never appears as body text — a <meta> description
// (published and indexed) or an alt/title attribute. Extract those values
// too so they're scanned alongside the visible text.
function extractAttributeText(html) {
  const values = [];

  const metaTagRe = /<meta\b[^>]*>/gi;
  for (const tag of html.match(metaTagRe) ?? []) {
    const m = tag.match(/\bcontent\s*=\s*("([^"]*)"|'([^']*)')/i);
    if (m) values.push(m[2] ?? m[3] ?? '');
  }

  for (const attr of ['alt', 'title']) {
    const attrRe = new RegExp(`\\b${attr}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'gi');
    let m;
    while ((m = attrRe.exec(html))) {
      values.push(m[2] ?? m[3] ?? '');
    }
  }

  return values.map(decodeEntities).join(' ');
}

async function main() {
  let totalFindings = 0;
  let totalFiles = 0;
  const dirErrors = [];

  for (const dir of SCAN_DIRS) {
    const absDir = join(repoRoot, dir);
    let files;
    try {
      files = await collectHtmlFiles(absDir);
    } catch (err) {
      if (err.code === 'ENOENT') {
        dirErrors.push(`${dir} does not exist`);
        continue;
      }
      throw err;
    }
    if (files.length === 0) {
      dirErrors.push(`${dir} exists but contains no .html files`);
      continue;
    }

    for (const file of files) {
      totalFiles += 1;
      const html = await readFile(file, 'utf8');
      const text = `${stripTags(html)} ${extractAttributeText(html)}`;
      const findings = findForbiddenClaims(text);
      const rel = relative(repoRoot, file);
      for (const finding of findings) {
        console.log(`${rel}: ${finding.match} — ${finding.why}`);
        totalFindings += 1;
      }
    }
  }

  // A directory that is missing, unbuilt, or empty must fail loudly — not
  // report a clean scan of nothing. An unbuilt site, a failed build, a
  // wrong working directory, or a CI step ordered before the build must
  // never look identical to "scanned everything, found nothing."
  if (dirErrors.length > 0) {
    for (const reason of dirErrors) {
      console.error(`error: ${reason} — build the sites first (pnpm site:build).`);
    }
    console.error('\nrefusing to report a clean result without scanning both sites.');
    process.exit(1);
  }

  if (totalFindings > 0) {
    console.error(`\n${totalFindings} forbidden claim(s) found.`);
    process.exit(1);
  }

  console.log(
    `ok: scanned ${totalFiles} page(s) across ${SCAN_DIRS.length} site(s), 0 forbidden claims.`,
  );
}

// Guarded so this module can be imported for tests (see
// check-site-copy.test.mjs) without triggering a scan of the real build
// output or a process.exit call.
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

export { stripTags, extractAttributeText, decodeEntities };
