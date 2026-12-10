#!/usr/bin/env node
// Asserts toolchain.json against what the repository actually pins. The
// manifest is the one place a bump is edited; this is what stops it from
// becoming a wish. See website/shared/src/toolchain.ts for the rules.

import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  assertLanguagePragmas,
  assertMidnightDepsPinned,
  assertNoMovedPackages,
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

// Empty on purpose. A Midnight dependency left out of the manifest is a hole
// in what the release record can honestly claim, so the list stays empty until
// there is a reason to write one down — and then the reason is written down
// beside the name. See assertMidnightDepsPinned for when that is right.
const UNPINNED_MIDNIGHT_DEPS = [];

// Packages that moved from @midnight-ntwrk/ to @midnightntwrk/ and must no
// longer be declared under the old name. Each entry is { from, to, reason }
// with full package names, and the reason is the evidence it moved. See
// assertNoMovedPackages. compact-runtime is deliberately absent: the new-scope
// Midnight.js and compact-js depend on it under the old name.
const MOVED_MIDNIGHT_PACKAGES = [
  {
    from: '@midnight-ntwrk/compact-js',
    to: '@midnightntwrk/compact-js',
    reason: 'npm deprecation notice on the old name: Moved to @midnightntwrk/compact-js',
  },
  {
    from: '@midnight-ntwrk/midnight-js-contracts',
    to: '@midnightntwrk/midnight-js-contracts',
    reason: 'npm deprecation notice on the old name: Moved to @midnightntwrk/midnight-js-contracts',
  },
  {
    from: '@midnight-ntwrk/midnight-js-http-client-proof-provider',
    to: '@midnightntwrk/midnight-js-http-client-proof-provider',
    reason: 'npm deprecation notice on the old name: Moved to @midnightntwrk/midnight-js-http-client-proof-provider',
  },
  {
    from: '@midnight-ntwrk/midnight-js-indexer-public-data-provider',
    to: '@midnightntwrk/midnight-js-indexer-public-data-provider',
    reason: 'npm deprecation notice on the old name: Moved to @midnightntwrk/midnight-js-indexer-public-data-provider',
  },
  {
    from: '@midnight-ntwrk/midnight-js-level-private-state-provider',
    to: '@midnightntwrk/midnight-js-level-private-state-provider',
    reason: 'npm deprecation notice on the old name: Moved to @midnightntwrk/midnight-js-level-private-state-provider',
  },
  {
    from: '@midnight-ntwrk/midnight-js-node-zk-config-provider',
    to: '@midnightntwrk/midnight-js-node-zk-config-provider',
    reason: 'npm deprecation notice on the old name: Moved to @midnightntwrk/midnight-js-node-zk-config-provider',
  },
  {
    from: '@midnight-ntwrk/midnight-js-types',
    to: '@midnightntwrk/midnight-js-types',
    reason: 'npm deprecation notice on the old name: Moved to @midnightntwrk/midnight-js-types',
  },
  {
    from: '@midnight-ntwrk/ledger-v9',
    to: '@midnightntwrk/ledger-v9',
    reason: 'no deprecation notice; dependents import the new scope: midnight-js-protocol 6.0.0, compact-js 6.1.0 and the wallet SDK depend on @midnightntwrk/ledger-v9',
  },
  {
    from: '@midnight-ntwrk/wallet-sdk-abstractions',
    to: '@midnightntwrk/wallet-sdk-abstractions',
    reason: 'no deprecation notice; dependents import the new scope: wallet-sdk-facade 5.0.1 depends on @midnightntwrk/wallet-sdk-abstractions',
  },
  {
    from: '@midnight-ntwrk/wallet-sdk-address-format',
    to: '@midnightntwrk/wallet-sdk-address-format',
    reason: 'no deprecation notice; dependents import the new scope: wallet-sdk-facade 5.0.1 depends on @midnightntwrk/wallet-sdk-address-format',
  },
  {
    from: '@midnight-ntwrk/wallet-sdk-dust-wallet',
    to: '@midnightntwrk/wallet-sdk-dust-wallet',
    reason: 'no deprecation notice; dependents import the new scope: wallet-sdk-facade 5.0.1 depends on @midnightntwrk/wallet-sdk-dust-wallet',
  },
  {
    from: '@midnight-ntwrk/wallet-sdk-hd',
    to: '@midnightntwrk/wallet-sdk-hd',
    reason: 'no deprecation notice; dependents import the new scope: wallet-sdk-facade 5.0.1 depends on @midnightntwrk/wallet-sdk-hd',
  },
  {
    from: '@midnight-ntwrk/wallet-sdk-shielded',
    to: '@midnightntwrk/wallet-sdk-shielded',
    reason: 'no deprecation notice; dependents import the new scope: wallet-sdk-facade 5.0.1 depends on @midnightntwrk/wallet-sdk-shielded',
  },
  {
    from: '@midnight-ntwrk/wallet-sdk-unshielded-wallet',
    to: '@midnightntwrk/wallet-sdk-unshielded-wallet',
    reason: 'no deprecation notice; dependents import the new scope: wallet-sdk-facade 5.0.1 depends on @midnightntwrk/wallet-sdk-unshielded-wallet',
  },
  {
    from: '@midnight-ntwrk/wallet-sdk-facade',
    to: '@midnightntwrk/wallet-sdk-facade',
    reason: 'no deprecation notice; moves with the rest of the wallet SDK, whose packages all import the new scope',
  },
];

const toolchain = parseToolchain(await readJson('toolchain.json'));
const depSites = await collectDepSites();

assertNpmPins(toolchain, depSites);
assertMidnightDepsPinned(toolchain, depSites, UNPINNED_MIDNIGHT_DEPS);
assertNoMovedPackages(depSites, MOVED_MIDNIGHT_PACKAGES);
assertLanguagePragmas(toolchain, await collectPragmaSites());
assertRootFields(toolchain, await readJson('package.json'));

console.log(
  `toolchain.json matches the repository: ${Object.keys(toolchain.npm).length} npm pins, ` +
    `compiler ${toolchain.compact.compiler}, language ${toolchain.compact.language}.`,
);
