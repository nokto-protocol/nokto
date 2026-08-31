import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// A verifier is not an integrator. `@nokto-protocol/sdk/verify` must stay
// importable on its own: if checking a proof ever requires the machinery for
// producing one, the trust model has broken and the boundary is in the wrong
// place. That is a structural property, so it is tested structurally — a
// behavioural test would keep passing right up until someone adds an import.

const SRC = new URL('../src', import.meta.url).pathname;
const read = (f: string) => readFileSync(`${SRC}/${f}`, 'utf8');
const stripComments = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const importsOf = (code: string) =>
  [...stripComments(code).matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]!);

describe('the verify boundary', () => {
  it('verify.ts imports nothing at all', () => {
    // Not even @nokto-protocol/schema: a verifier should be able to depend on
    // this module without inheriting our release cadence.
    expect(importsOf(read('verify.ts'))).toEqual([]);
  });

  it('verify.ts does not reach into prepare, prove, or submit', () => {
    const code = stripComments(read('verify.ts'));
    for (const forbidden of ['prepare', 'prove', 'submit', 'midnight-ntwrk']) {
      expect(code).not.toContain(`'./${forbidden}`);
      expect(code).not.toContain(forbidden === 'midnight-ntwrk' ? '@midnight-ntwrk' : `"./${forbidden}`);
    }
  });

  it('is exposed as its own entry point', () => {
    const pkg = JSON.parse(read('../package.json'));
    expect(pkg.exports['./verify']).toBeDefined();
    expect(pkg.exports['./verify'].default).toContain('verify.js');
  });

  it('the SDK depends only on the schema at runtime', () => {
    // Anything else would be inherited by every integrator.
    const pkg = JSON.parse(read('../package.json'));
    expect(Object.keys(pkg.dependencies)).toEqual(['@nokto-protocol/schema']);
  });

  it('no source file uses Node-only globals', () => {
    // The SDK proves client-side, in browsers.
    for (const f of ['types.ts', 'prepare.ts', 'prove.ts', 'submit.ts', 'verify.ts', 'index.ts']) {
      const code = stripComments(read(f));
      for (const banned of ['Buffer', 'process.', 'require(', '__dirname']) {
        expect(code, `${f} references ${banned}`).not.toContain(banned);
      }
    }
  });
});
