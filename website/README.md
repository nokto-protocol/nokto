# Nokto websites

Two Next.js apps, both static exports:

- `hub/` — the protocol's public front door (`nokto.org` / whatever it ends
  up at): what Nokto is, status, governance, security.
- `docs/` — the documentation site (`docs.noktoprotocol.org`), built from
  allowlisted subtrees of `../docs/` at the repository root. There is no
  documentation framework: `website/docs/scripts/collect-content.mjs`
  collects the content and validates it, and the sidebar, previous/next
  pager, and search below are the pieces a framework would otherwise supply.

`shared/` is `@nokto-protocol/site-shared`, consumed by both apps and
published as compiled JavaScript from `dist/` — run
`pnpm --filter @nokto-protocol/site-shared build` after changing its source.

## The docs sidebar and pager

`docs/site/nav.json` is the hand-written table of contents: section titles,
paths, and page order. `collect-content.mjs` validates it against the
collected content tree in both directions before `next build` ever runs:

- a nav entry naming a page that does not exist fails the build (it would
  render a link to a 404 inside our own docs);
- a collected page missing from nav fails the build too — the worse
  direction, because the page exists and nothing links to it.

Two exemptions from the second check, both on the same reasoning: reachable
by another route, therefore not an orphan.

- Pages under `governance/nip/` — the collector copies every NIP document,
  but `nav.json` lists only `SCOPE` and `nips` under Governance; proposals
  are reached through the generated NIP index, not one sidebar entry per
  proposal.
- `site/index`, the docs site's own landing page — it is reached as the
  site's entry point, not through a sidebar section, so it is not a peer of
  `build-from-source` and `nav.json` correctly never lists it under a
  section.

## Search is substring matching, not fuzzy, and it does not rank

`DocsSearch` filters `content/search-index.json` — one entry per page, with
its title and headings — by plain, case-insensitive substring match against
titles and headings only. It does not search body prose, does not tolerate
typos, and does not order results by relevance; it returns whatever matches,
in collection order.

This is a deliberate trade, not an oversight. For a documentation site this
size, substring matching over titles and headings is enough to find the
right page. Doing it this way costs no runtime dependency and no external
search service — no indexing pipeline to run, nothing to send a query to,
nothing that could leak what someone typed. For a project whose whole
proposition is that data does not leak, that property is worth more than a
better-ranked result list.

If this ever stops being enough, the fix is not a smarter client-side
matcher — it's accepting a real dependency, deliberately, with the same
scrutiny anything else touching user input gets here.

The search index itself is loaded on demand (`next/dynamic`, `ssr: false`)
so it never sits in the initial JavaScript bundle of a page someone is just
there to read.
