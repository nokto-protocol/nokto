import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// This package is pinned by third parties and runs in browsers, where the SDK
// generates proofs client-side. A Node-only global would break those consumers
// at import time, which no unit test of behaviour would catch.

const SRC = new URL('../src', import.meta.url).pathname;
const sources = readdirSync(SRC).filter((f) => f.endsWith('.ts'));

// Comments may mention these; code may not use them.
const stripComments = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('platform neutrality', () => {
  it('ships source files', () => {
    expect(sources.length).toBeGreaterThan(0);
  });

  it.each(sources)('%s uses no Node-only globals', (file) => {
    const code = stripComments(readFileSync(join(SRC, file), 'utf8'));
    for (const banned of ['Buffer', 'process.', 'require(', '__dirname', 'globalThis.process']) {
      expect(code, `${file} references ${banned}`).not.toContain(banned);
    }
  });

  it.each(sources)('%s imports nothing outside this package', (file) => {
    const code = stripComments(readFileSync(join(SRC, file), 'utf8'));
    for (const m of code.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
      expect(m[1], `${file} imports ${m[1]}`).toMatch(/^\.\.?\//);
    }
  });
});
