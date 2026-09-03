import { describe, expect, it } from 'vitest';
import { assertRequirementsResolve, collectRequirements } from '../src/requirements.js';

const page = (body: string) => new Map([['reference/x.md', body]]);

describe('collectRequirements', () => {
  it('finds a definition written as a bold identifier at the start of a list item', () => {
    const { defined } = collectRequirements(page('- **MODEL-1** An account MUST be identified by a derived identity.'));
    expect([...defined]).toEqual(['MODEL-1']);
  });

  it('finds a citation written inline in backticks', () => {
    const { cited } = collectRequirements(page('See `INV-8` for why.'));
    expect([...cited]).toEqual(['INV-8']);
  });

  it('does not treat a definition as a citation of itself', () => {
    const { cited } = collectRequirements(page('- **OP-3** MUST reject a reused claim nonce.'));
    expect([...cited]).toEqual([]);
  });
});

describe('assertRequirementsResolve', () => {
  it('accepts a citation that has a definition on another page', () => {
    const pages = new Map([
      ['reference/invariants.md', '- **INV-8** Authorisation MUST NOT rest on a prover-asserted value.'],
      ['reference/model.md', 'Identity is derived — see `INV-8`.'],
    ]);
    expect(() => assertRequirementsResolve(pages)).not.toThrow();
  });

  it('throws when the same identifier is defined twice', () => {
    const pages = new Map([
      ['reference/a.md', '- **OP-1** MUST verify the signature.'],
      ['reference/b.md', '- **OP-1** MUST do something else.'],
    ]);
    expect(() => assertRequirementsResolve(pages)).toThrow(/OP-1/);
  });

  it('throws when a citation has no definition', () => {
    expect(() => assertRequirementsResolve(page('See `PRED-99` for the rule.'))).toThrow(/PRED-99/);
  });

  it('names the file in the error, so the failure is actionable', () => {
    expect(() => assertRequirementsResolve(page('See `PRED-99`.'))).toThrow(/reference\/x\.md/);
  });
});
