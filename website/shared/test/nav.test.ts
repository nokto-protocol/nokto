import { describe, expect, it } from 'vitest';
import { flatten, loadNav } from '../src/nav.js';

const nav = {
  sections: [
    { title: 'Start here', path: 'site/start-here', pages: ['index', 'build-from-source'] },
    { title: 'Concepts', path: 'site/concepts', pages: ['accounts', 'composition'] },
  ],
};
const existing = [
  'site/start-here/index',
  'site/start-here/build-from-source',
  'site/concepts/accounts',
  'site/concepts/composition',
];

describe('loadNav', () => {
  it('returns sections in declared order', () => {
    expect(loadNav(nav, existing).map((s) => s.title)).toEqual(['Start here', 'Concepts']);
  });

  // A sidebar entry pointing at nothing renders a link to a 404 in your own docs.
  it('throws when nav names a page that does not exist', () => {
    expect(() => loadNav(nav, existing.slice(0, 3))).toThrow(/site\/concepts\/composition/);
  });

  // The worse direction: a page exists, nothing links to it, nobody notices.
  it('throws when a collected page is missing from nav', () => {
    expect(() => loadNav(nav, [...existing, 'site/concepts/orphan']))
      .toThrow(/orphan/);
  });

  it('rejects a malformed nav file', () => {
    expect(() => loadNav({ sections: 'nope' }, existing)).toThrow(/sections/);
  });

  // Neither existence check catches a repeated key — both just ask "is this
  // key present," which a duplicate trivially satisfies — but it silently
  // breaks flatten()'s document-order contract (indexOf finds only the
  // first occurrence). Round-2 finding: refuse to guess, same as everything
  // else this validator does.
  it('throws when a section lists the same page twice', () => {
    const navWithDuplicate = {
      sections: [
        { title: 'Start here', path: 'site/start-here', pages: ['index', 'index', 'build-from-source'] },
        { title: 'Concepts', path: 'site/concepts', pages: ['accounts', 'composition'] },
      ],
    };
    expect(() => loadNav(navWithDuplicate, existing)).toThrow(/site\/start-here\/index/);
  });

  // There is no longer a subtree exemption. Governance pages are listed in
  // nav.json like everything else, so a collected one that nobody listed is
  // an orphan — which is the whole point of the check.
  it('throws when a collected governance page is missing from nav', () => {
    expect(() => loadNav(nav, [...existing, 'governance/unlisted'])).toThrow(/unlisted/);
  });

  // Round-1 fix: the docs landing page is reached as the site's entry point,
  // not through a sidebar entry, so it is not a peer of build-from-source
  // and nav.json correctly never lists it. Reachable by another route,
  // therefore not an orphan, and nav.json correctly never lists it — for one
  // exact page rather than a subtree.
  it('does not throw when the collected landing page (site/index) is missing from nav', () => {
    expect(() => loadNav(nav, [...existing, 'site/index'])).not.toThrow();
  });

  it('still throws for an orphan named "index" outside the docs root', () => {
    expect(() =>
      loadNav(nav, [...existing, 'site/concepts/index']),
    ).toThrow(/site\/concepts\/index/);
  });
});

describe('flatten', () => {
  it('gives document order for previous and next', () => {
    expect(flatten(loadNav(nav, existing))).toEqual(existing);
  });
});
