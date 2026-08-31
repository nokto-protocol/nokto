# Nokto websites

Two Next.js apps, both static exports:

- `hub/` — the protocol's public front door (`noktoprotocol.org`): what
  Nokto is, status, governance, security.
- `docs/` — the documentation site (`docs.noktoprotocol.org`), built from
  allowlisted subtrees of `../docs/` at the repository root. There is no
  documentation framework: `website/docs/scripts/collect-content.mjs`
  collects the content and validates it, and the sidebar, previous/next
  pager, and search below are the pieces a framework would otherwise supply.

Both apps read markdown from the repository root at build time — `hub` a
handful of files via the shared content reader, `docs` whole subtrees via
the collector — so neither builds correctly with only its own directory
present. This matters for local development, where it is transparent, and
for deployment, where it is not (see Deploying below).

## Running locally

```bash
pnpm install

# either app in development, from the repository root:
pnpm --filter @nokto-protocol/hub dev
pnpm --filter @nokto-protocol/docs-site dev

# both static builds, in the order they actually depend on each other:
pnpm site:build
```

`site:build` runs four steps in sequence, and the order is load-bearing,
not incidental:

1. `@nokto-protocol/site-shared` builds first. Both apps import its
   compiled `dist/`, and so does `scripts/check-site-copy.mjs` at the
   repository root — a stale or missing `dist/` is a real failure mode, not
   a hypothetical one, so this step is not optional and cannot be skipped
   by a partial build.
2. `hub` builds.
3. `docs-site` builds — `next build` is preceded by
   `collect-content.mjs`, wired into the package's own `build` script, so
   running it through `site:build` always collects fresh content first.
4. `check:site-copy` runs last, over both built `out/` directories.

Building either app directly with `pnpm --filter <name> build` still works,
but only builds shared source once; if you have edited
`website/shared/src/`, run `pnpm --filter @nokto-protocol/site-shared build`
yourself first, or just use `pnpm site:build`, which always does it for you.

**The copy check runs last, and its failure fails the build.** A site that
compiles cleanly but violates the honesty rule below is not a successful
build — that is the entire reason the check exists. See "The honesty rule"
below for what it looks for and how to run it on its own.

## Generated content is never committed

`website/docs/content/` is written by `collect-content.mjs` on every build
and is listed in `website/.gitignore`. It is not source — it is a copy of
allowlisted subtrees of `../docs/`, regenerated from scratch (the script
`rm -rf`s it first) every time `docs-site` builds. A committed copy would
drift from its source the first time either side changed without the
other, which is exactly the kind of gap the allowlist exists to prevent.
If `git status` ever shows changes under `website/docs/content/`, that is
a bug in `.gitignore` or in how the build was invoked, not a file to add.

`shared/` is `@nokto-protocol/site-shared`, consumed by both apps and
published as compiled JavaScript from `dist/` — run
`pnpm --filter @nokto-protocol/site-shared build` after changing its source.

## The allowlist

`docs/` at the repository root holds more than reference material — it also
holds internal design specs, execution plans written for implementers, and
measurement notes that are honest but not meant for a reader following the
docs site. `collect-content.mjs` does not glob `docs/**`; it classifies each
top-level subtree of `docs/` against `website/shared/src/allowlist.ts`
before copying anything:

- `ALLOWED_SUBTREES` — currently `docs/governance` and `docs/site` — are
  copied into `website/docs/content/` and published.
- `EXCLUDED_SUBTREES` — currently `docs/superpowers` and
  `docs/verification` — are skipped outright.
- **Anything else fails the build.** A new top-level directory under
  `docs/` that is not in either list throws `UnknownSubtreeError` and stops
  `collect-content.mjs` before it copies anything. The build refuses to
  guess: publishing an unclassified subtree by default would leak internal
  material, and skipping one by default would silently drop work that was
  meant to ship. Either way is a decision, not a default.

To publish a new subtree deliberately, add its path to `ALLOWED_SUBTREES`
in `website/shared/src/allowlist.ts`; to keep a new subtree internal, add
it to `EXCLUDED_SUBTREES` instead. Either way, rebuild `site-shared` and
run `pnpm site:build` again — the classification is checked at collect
time, so a stale `dist/` can hide the change.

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

## The honesty rule

The protocol is alpha, unaudited, and undeployed. Nothing on either site
may claim otherwise. `website/shared/src/copy-check.ts` defines a short,
deliberately narrow list of forbidden assertions — "production-ready",
"audited by", "battle-tested", "trusted by", "secure by default",
"enterprise-grade", and dollar figures implying value already processed —
and `scripts/check-site-copy.mjs` at the repository root scans every
`.html` file under `website/hub/out/` and `website/docs/out/` for them
after both apps have built. A match anywhere in the visible text of either
built site is a build failure, reported with the offending phrase and why
it is disallowed.

Run it standalone, over whatever is currently built, with:

```bash
pnpm check:site-copy
```

It is also the last step of `pnpm site:build`, and its failure fails that
build — see "Running locally" above. A site that compiles but breaks the
honesty rule is not a successful build; that is the whole reason the check
exists, not an incidental side effect of it.

The rule list is deliberately short. A checker that flags honest,
qualifying language ("unaudited", "not ready", "no external review") gets
disabled within a week, and a disabled check is worse than one that never
existed.

## Deploying

Two Vercel projects, one repository, distinguished by root directory:

| Project | Root directory | Domain | Build | Output |
|---|---|---|---|---|
| `nokto-hub` | `website/hub` | `noktoprotocol.org` | `pnpm build` | `out` |
| `nokto-docs` | `website/docs` | `docs.noktoprotocol.org` | `pnpm build` | `out` |

DNS: `noktoprotocol.org` as the apex and `docs` as a CNAME, configured per
Vercel's instructions for the account.

Each project's `vercel.json` overrides the plain `pnpm build` shown above
with a command that also builds `site-shared` first, for the same reason
`site:build` does locally: Vercel's monorepo install step does not run
workspace packages' own build scripts, so `site-shared/dist/` would
otherwise be missing when either app's build imports it.

**Both projects need "Include files outside the root directory" enabled**
(Project Settings → Build & Development Settings → Root Directory). This
is not a formality — both apps read markdown from the repository root at
build time, `hub` through the shared content reader and `docs` through the
collector, and by default Vercel uploads to the build container only the
files inside a project's configured root directory. Leave the setting off
and every root-level markdown read fails.

**This is the specific thing to check if a deploy fails with a
missing-file error pointing at a path that plainly exists in the
repository.** The build succeeds locally — a local build always has the
whole repository on disk — and fails only in CI, which is what makes it
confusing the first time: the error names a real path, correctly, from a
build environment where that path was simply never uploaded. If either
Vercel project ever reports a missing file under `docs/` or elsewhere
outside its own `website/*` directory, check this setting before anything
else.

Nothing here pushes or deploys. Both are decisions made once, by a human,
after review.
