# noktoprotocol.org — design

**Date:** 2026-08-30
**Status:** Approved, not yet implemented
**Scope:** Two static web properties built from this repository. No protocol, contract, or
package changes.

## Why this exists

Nokto has a position and a document set, and nowhere for a person to encounter them. The
repository is legible to someone who already knows what they are looking at; it is not legible
to a prospective issuer, a lender evaluating whether to consume disclosures, or a developer
deciding whether this is worth an afternoon.

The reference point is ERC-3643, which runs two properties: `erc3643.org` as an association
hub (Home, Members, Resources, Contact) and `docs.erc3643.org` as the technical reference. The
split is sound and we adopt it. Two things about their site do not transfer:

- **There is no association, so there is no Members page.** That block is what makes ERC-3643
  read as an ecosystem rather than one company's project, and we cannot reproduce it. Nokto is
  steward-maintained and says so; the site earns credibility through precision instead of
  through a logo wall.
- **Their homepage leads with "$32 billion in tokenized assets" and "audited by Hacken".**
  Nokto has unpublished packages, unaudited circuits, no devnet deployment, and a README that
  says all three at the top. A site written in that register would contradict the document set
  it links to, which is the specific failure the governance rewrite of 2026-08-30 existed to
  remove.

## Decisions

| | Decision |
|---|---|
| **Structure** | Two properties: `noktoprotocol.org` (hub) and `docs.noktoprotocol.org` (reference). |
| **Docs source** | Markdown authored in this repository. The docs build reads it; there is no second copy. |
| **Homepage** | Leads with the problem, stated plainly. Status is honest and has its own page. |
| **Site source** | Inside this repository. |
| **Stack** | Next.js for the hub, Nextra for the docs. |
| **Forum** | GitHub Discussions on this repository. Linked, not hosted. |

## 1. Two properties, two jobs

**`noktoprotocol.org`** answers *what is this and why should I care*, for someone who has never
heard of Nokto. Its reader is not necessarily a developer.

**`docs.noktoprotocol.org`** answers *how do I build against this*, for someone who has already
decided to. Its reader has a terminal open.

Keeping them separate lets the hub be designed and the docs be dense, without either
compromising for the other. Both are static; neither needs a server.

## 2. The hub — six pages

Every page earns its place or is not built. A thin site that is accurate beats a full one that
is padded.

| Page | Job |
|---|---|
| **Home** | The problem, what Nokto does about it, honest status. Specified in §3. |
| **How it works** | The five operations — Receive, Compose, Claim, Grant, Disclose — and the diagram that makes composition legible. The page a skeptical reader either gets or leaves on; it deserves the most design effort of anything here. |
| **Status** | Alpha, unaudited, unpublished, undeployed, plus the upstream devnet blocker. Linked prominently from Home. Treated as a credibility asset, not an apology. |
| **Governance** | Steward model, the NIP process, how to contribute. Summarises `GOVERNANCE.md` and links it rather than restating it. |
| **Security** | Disclosure route, scope, no bounty. Summarises `SECURITY.md` and links it. |
| **Docs** | A link to `docs.noktoprotocol.org`, not a page. |

Deliberately absent: Members (no association), blog (nothing to say yet), newsletter capture,
partner logos, testimonials, metrics.

### The single-source rule

Governance and Security pages **summarise and link**; they never restate. Two copies of a
disclosure address or a decision procedure is one copy that will be wrong within a quarter, and
the wrong one will be the one a reporter reads. Where the site needs the text rather than a
link, it reads the markdown from this repository at build time.

## 3. The homepage

Adapt the README's opening, which is already the right copy:

> Income arrives across accounts that do not compose. A rideshare platform, a marketplace, a
> payment processor, a subscription biller, and increasingly an agent earning on someone's
> behalf — each knows one fragment, none know the whole, and so none of it counts toward
> credit. The person is, on paper, poorer and less creditworthy than they are in fact.

Then what Nokto does about it — *makes the fragments composable and provable without making
them public; a lender learns one number's relation to a threshold, and how far that number can
be trusted* — then the relationship sentence:

> **Nokto is an open protocol for receiving accounts. Nokto Platform maintains it, and builds a
> commercial product on it — on the same terms as anyone else.**

Then a status line linking to §2's Status page. Above the fold, not buried below it.

### The honesty rule, as a build constraint

**No page may claim more than the README's alpha warning permits.** Concretely, and checkably:

- No "trusted by", no volume or TVL figures, no audit badges, no "production-ready",
  no "secure by default" as a claim about this implementation.
- No screenshot or diagram implying a deployed network.
- The word "will" is fine; the present tense about unshipped capability is not.
- Any sentence that would read as false in six months to someone rereading it does not ship.

This is the rule that stops the site from undoing the work the governance documents did. It is
enforced by review, and by a build-time check where a check is possible (see §6).

## 4. Docs

### Source

Content lives in this repository, authored as markdown. The docs site builds from it, so a
predicate change and its documentation land in the same pull request, under the same NIP
process for consensus-surface changes — drift becomes a review failure rather than a discovery
months later.

**The docs site publishes an explicit allowlist of subtrees, never all of `docs/`.** That
directory already holds material that must not be published as documentation:
`docs/superpowers/specs/` and `docs/superpowers/plans/` are internal design and execution
records, written for implementers and not for readers — one of them required a redaction on
2026-08-30 for describing the repository in terms it should not have. A docs build that globs
`docs/**` would publish all of it as though it were reference material.

The allowlist is: `docs/governance/` (scope, NIP index) and a new `docs/site/` for the
conceptual and guide content this design requires. `docs/superpowers/` and
`docs/verification/` are excluded — the latter is measurement notes, useful and honest but not
documentation. The build fails on an unrecognised subtree rather than silently including or
excluding it.

### Structure

| Section | Contents |
|---|---|
| **Start here** | What Nokto is, building from source, verifying a disclosure. |
| **Concepts** | Accounts and holders, composition, attribution vs. entitlement, assurance tiers, binding schemes, disclosure and consent. |
| **Guides** | Write a verifier. Write an issuer adapter. Read a disclosure proof. |
| **Reference** | The five operations, the predicate registry, the signed message layout, conformance vectors, the invariants. |
| **Governance** | Rendered NIP index, plus links to `SCOPE.md`, `GOVERNANCE.md`, `CONTRIBUTING.md`. |

### The NIP index

Generated from `docs/governance/nip/`: number, title, status, date, link. This is the piece
with value beyond convenience — a public, linkable record of every proposal and its status is
what makes the process visibly a process rather than a document claiming one exists.

Statuses render distinctly, and `Rejected` and `Withdrawn` proposals appear rather than being
filtered out. The argument that did not win is the most useful thing in a governance archive.

## 5. Stack, build, deploy

**Next.js** for the hub, static export (`output: 'export'`) — a protocol site needs no server,
and a static bundle removes a class of runtime failure and cost.

**Nextra** for the docs. It is Next.js, so the framework, components, and deploy story are
shared with the hub, but it supplies search, sidebar generation, and versioning rather than
requiring us to hand-roll them. If Nextra proves constraining, the fallback is a hand-built
Next.js docs shell; that trade is documented here so it is a decision rather than a drift.

Both live under `website/` in this repository, as two apps sharing one dependency tree. Each
deploys as its own project from the same repo via root-directory configuration, with per-pull-
request preview URLs — which means a documentation change is reviewable visually before merge.

**The cost of this choice, stated plainly:** the protocol repository now carries Next.js
tooling, design assets, and deploy configuration. Someone cloning to read circuits also clones
a web build. Contained by keeping it under one directory and out of the root workspace where
practical, but not eliminated.

## 6. Constraints that bind

- **The naming rule applies in full.** This repository is public. The entity *Nokto Platform*
  may be named as maintainer, steward, and commercial user. Nothing else about it appears — not
  its products, its partners, its commercial terms, or its internal structure. This binds site
  copy, commit messages, and any content pulled in at build time.
- **Tone.** Serious, minimal, infrastructure-grade. No gamification, no confetti, no exclamation
  marks. The same rule the repository already applies to docs and commit messages.
- **Accessibility.** Real semantics, keyboard navigable, sufficient contrast in both themes.
  A protocol that sells selective disclosure to regulated counterparties cannot ship an
  inaccessible site.
- **No analytics beyond privacy-preserving aggregate counts.** Nokto's entire proposition is
  that data about a person's income does not leak. A tracker on the marketing site is not a
  technical contradiction, but it is an argument we would rather not have to make.

## 7. Out of scope

Forum hosting (GitHub Discussions, linked) · blog · internationalisation · a CMS · authenticated
areas · anything requiring a backend · the visual identity system beyond what these pages need.

## Open items

1. **Domain and DNS.** `noktoprotocol.org` is the confirmed domain; the `docs.` subdomain and
   its hosting configuration are not yet set up.
2. **The "How it works" diagram.** Specified as a requirement, not yet designed. Composition —
   a directed weighted edge from source to principal, with attribution and entitlement as
   separate weights — is the hardest idea on the site and the one a diagram most helps.
3. **Whether the hub reads governance markdown at build time or paraphrases it.** §2's
   single-source rule prefers reading; the implementation plan should confirm it is practical
   before committing to it.
