#!/usr/bin/env node
// Asserts toolchain.json against what the repository actually pins. The
// manifest is the one place a bump is edited; this is what stops it from
// becoming a wish. See website/shared/src/toolchain.ts for the rules.

import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  assertLanguagePragmas,
  assertNpmPins,
  assertRootFields,
  parsePragma,
  parseToolchain,
} from '../website/shared/dist/index.js';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

// Every package.json that may carry a Midnight dependency. Listed rather than
// globbed: a new workspace package should be a deliberate addition here, not
// silently picked up or silently missed.
const WORKSPACE_PACKAGES = [
  '.',
  'packages/schema',
  'packages/sdk',
  'packages/plugin-kit',
  'contracts',
  'e2e',
  'website/shared',
  'website/hub',
  'website/docs',
];

async function readJson(relPath) {
  return JSON.parse(await readFile(join(repoRoot, relPath), 'utf8'));
}

async function collectDepSites() {
  const sites = [];
  for (const pkg of WORKSPACE_PACKAGES) {
    const manifest = await readJson(join(pkg, 'package.json'));
    for (const field of ['dependencies', 'devDependencies']) {
      for (const [name, version] of Object.entries(manifest[field] ?? {})) {
        sites.push({ pkg, field, name, version });
      }
    }
  }
  return sites;
}

async function collectCompactFiles(dir) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'managed') continue;
      found.push(...(await collectCompactFiles(full)));
    } else if (entry.name.endsWith('.compact')) {
      found.push(full);
    }
  }
  return found;
}

async function collectPragmaSites() {
  const sites = [];
  for (const full of await collectCompactFiles(join(repoRoot, 'contracts'))) {
    const version = parsePragma(await readFile(full, 'utf8'));
    if (version === null) continue; // include fragment, exempt by design
    sites.push({ file: relative(repoRoot, full), version });
  }
  if (!sites.length) {
    throw new Error('No .compact file declares a pragma. Refusing to pass a check that scanned nothing.');
  }
  return sites;
}

const toolchain = parseToolchain(await readJson('toolchain.json'));

assertNpmPins(toolchain, await collectDepSites());
assertLanguagePragmas(toolchain, await collectPragmaSites());
assertRootFields(toolchain, await readJson('package.json'));

console.log(
  `toolchain.json matches the repository: ${Object.keys(toolchain.npm).length} npm pins, ` +
    `compiler ${toolchain.compact.compiler}, language ${toolchain.compact.language}.`,
);
