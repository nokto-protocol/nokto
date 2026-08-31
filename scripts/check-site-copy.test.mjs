import { describe, expect, it } from 'vitest';
import { stripTags } from './check-site-copy.mjs';

describe('stripTags', () => {
  it('does not let inline formatting split a hyphenated claim in two', () => {
    // Naive tag stripping (replace every tag with a space) turns this into
    // "production -ready", which dodges /\bproduction[- ]ready\b/ because
    // there is now a space AND a hyphen between the words instead of one
    // separator character.
    expect(stripTags('<p>This is <strong>production</strong>-ready today.</p>')).toContain(
      'production-ready',
    );
    expect(stripTags('<p>Fully <em>battle</em>-tested in production.</p>')).toContain(
      'battle-tested',
    );
  });

  it('still separates block-level content with a space', () => {
    expect(stripTags('<p>Hello</p><p>World</p>')).toBe('Hello World');
  });

  it('leaves a real dash used as a sentence separator alone', () => {
    // Space on both sides of the hyphen — not a tag-split compound word —
    // must not be collapsed into a run-on word.
    expect(stripTags('<p>The plan - not written yet.</p>')).toContain('plan - not');
  });
});
