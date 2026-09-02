import { describe, expect, it } from 'vitest';
import { classifySubtree, MalformedSubtreePathError, UnknownSubtreeError } from '../src/allowlist.js';

describe('classifySubtree', () => {
  it('allows governance content', () => {
    expect(classifySubtree('docs/governance/SCOPE.md')).toBe('allowed');
    expect(classifySubtree('docs/governance/nip/0000-process.md')).toBe('allowed');
  });

  it('allows site content', () => {
    expect(classifySubtree('docs/site/concepts/composition.md')).toBe('allowed');
  });

  it('excludes internal design and execution records', () => {
    expect(classifySubtree('docs/superpowers/specs/anything.md')).toBe('excluded');
    expect(classifySubtree('docs/superpowers/plans/anything.md')).toBe('excluded');
  });

  // docs/verification/ was retired in favour of docs/site/releases/. It is in
  // neither list now, so recreating it must stop the build rather than quietly
  // skipping whatever someone put there.
  it('throws on a recreated verification subtree', () => {
    expect(() => classifySubtree('docs/verification/notes.md')).toThrow(UnknownSubtreeError);
  });

  // The point of the whole module: a subtree nobody has classified must stop
  // the build. Defaulting to "publish" leaks; defaulting to "skip" silently
  // drops documentation someone wrote and expected to see.
  it('throws on a subtree in neither list', () => {
    expect(() => classifySubtree('docs/internal/pricing.md')).toThrow(UnknownSubtreeError);
  });

  it('names the offending path in the error', () => {
    expect(() => classifySubtree('docs/internal/pricing.md'))
      .toThrow(/docs\/internal/);
  });

  it('normalises a leading ./ and backslashes', () => {
    expect(classifySubtree('./docs/site/index.md')).toBe('allowed');
    expect(classifySubtree('docs\\site\\index.md')).toBe('allowed');
  });

  // A ".." segment is never resolved before the prefix match, even one that
  // would land back inside an allowed subtree once normalised. A path that
  // climbs out is malformed input, not an unclassified subtree — it is
  // rejected outright rather than resolved and then classified.
  describe('rejects paths that walk out of their apparent subtree', () => {
    it('throws rather than returning "allowed" for a path that climbs into an excluded subtree', () => {
      expect(() => classifySubtree('docs/site/../verification/x.md')).toThrow(
        MalformedSubtreePathError,
      );
    });

    it('throws even when the ".." would resolve back to an allowed subtree', () => {
      expect(() => classifySubtree('docs/../docs/site/x.md')).toThrow(MalformedSubtreePathError);
    });

    it('throws for a path that climbs above the repo-relative root', () => {
      expect(() => classifySubtree('../outside.md')).toThrow(MalformedSubtreePathError);
    });
  });
});
