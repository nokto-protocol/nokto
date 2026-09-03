# The Receiving-Account Standard — Design Specification

|  |  |
|---|---|
| **Repository** | `nokto-protocol/nokto` — public |
| **Date** | 2026-09-02 |
| **Status** | Approved design. Implementation plan to follow. |
| **Supersedes** | Nothing. Extends `2026-08-29-nokto-protocol-design.md`, which remains the authority on why the protocol is shaped as it is. |

---

## 1. What this builds

A **specification** of the receiving-account pattern: precise enough that someone could write
a second implementation, audit the existing one, or build a verifier without reading the
contracts.

The material largely exists. `docs/site/concepts/` and `docs/site/reference/` describe the
model, and describe it well. What they are not is *normative*: there are no requirement
identifiers, no MUST/SHOULD/MAY, and no statement of what conformance means. A reader can
learn how Nokto works and still not know which parts they are obliged to reproduce, or which
guarantees are enforced against which are intended.

This work turns `reference/` into that specification. `concepts/` stays exactly as it is —
the approachable on-ramp — and links into it.

### 1.1 What "standard" means here, and does not

It means a specification of *this* protocol, on Midnight, stated as obligations rather than
description.

It does **not** mean a chain-independent abstraction. Midnight's own roadmap covers
integration with other chains; reach beyond Midnight is that integration's job, not a matter
of this document abstracting away from the substrate it runs on. Writing it chain-independent
would mean renaming every Midnight primitive into a neutral vocabulary — "proof statement"
for circuit, "private input" for witness — which makes the document harder to check against
the implementation and buys portability nobody needs.

A consequence worth stating plainly: **there is no separate binding document.** Splitting a
neutral "standard" from a "Midnight binding" only has content if the standard is chain-neutral
in the first place. It is not, so Midnight-specific material stays in the specification where
it belongs.

It also does not mean a Midnight Improvement Proposal. A MIP is a destination — after a solid
0.1.0, a solid product alpha, and iteration with the Midnight team. This document is a
precondition for one, not an attempt at one.

## 2. Decisions taken

| Decision | Rationale |
|---|---|
| **`reference/` is rewritten in place** rather than a new standalone document | One description of each fact. A separate standard would restate what `reference/` already says, and the two would drift — the failure `signed-message.md` already warns about for the message layout, applied to the whole specification. |
| **`concepts/` is unchanged** | It is the on-ramp. A specification that a first-time reader must start from is a specification nobody starts. |
| **Requirements are stated as intended, with a conformance annex** recording where the implementation falls short | A specification trimmed to today's guarantees encodes today's gaps, and closing them becomes a breaking change. Stating the requirement and recording the gap keeps the document a target worth implementing against and keeps the honesty the docs already have. |
| **Custody is stated as requirement *and* mechanism** | The requirement is that entitlement is enforceable only over value the protocol controls. The mechanism is contract custody with pull-only withdrawal, because `sendShielded` emits no coin ciphertext. A specification giving only the mechanism cannot be reasoned about; one giving only the requirement is vaguer than it needs to be. |
| **Nav section renamed Reference → Specification** | One word, and it tells a reader the pages are obligations rather than notes. |

## 3. Structure

| Page | Status | Contents |
|---|---|---|
| `reference/model.md` | **New** | The object model: account, holder, subject binding, derived identity, issuer, income event, committed aggregate, composition edge, grant, disclosure. |
| `reference/operations.md` | Rewritten | The five operations as preconditions, effects, and required checks. Keeps its operation→circuit table. |
| `reference/invariants.md` | Rewritten | The ten, as numbered requirements. |
| `reference/predicates.md` | Rewritten | The registry, and the rules a new predicate must satisfy. |
| `reference/signed-message.md` | Lightly rewritten | Already the most normative page. Gains identifiers. |
| `reference/conformance.md` | **New** | What conformance means, and the annex. |
| `reference/capabilities.md` | Unchanged | What Midnight provides against what the pattern needs. Permanent, not awaiting extraction. |

`model.md` is the page that does not exist today in any form, and it is the reason a second
implementer currently has nothing to build from: the object model lives only as prose spread
across four concept pages.

## 4. Normative language and identifiers

RFC 2119 keywords — MUST, MUST NOT, SHOULD, SHOULD NOT, MAY — with a short "how to read this"
note on each specification page pointing at one definition in `conformance.md`.

Requirements carry stable identifiers, prefixed by page:

| Prefix | Page |
|---|---|
| `MODEL-n` | `model.md` |
| `OP-n` | `operations.md` |
| `INV-n` | `invariants.md` |
| `PRED-n` | `predicates.md` |
| `MSG-n` | `signed-message.md` |

**The invariants keep their existing numbers.** `INV-8` is invariant 8, unchanged. Contract
comments, concept pages, and the design specs already cite these numbers; renumbering would
silently invalidate every one of those references for no benefit.

Identifiers are append-only, on the same reasoning as the predicate registry: a requirement
that someone has cited must keep meaning what it meant. A withdrawn requirement is marked
withdrawn rather than deleted, and its number is not reused.

## 5. Page content

### 5.1 `model.md`

Defines each entity, its fields, and the rules that hold over it. Drawn from
`concepts/accounts.md`, `concepts/composition.md`, and the contract sources, which currently
disagree with nothing but state the model nowhere in one place.

Entities: **account** (holder type, subject binding, vault position, income log, committed
aggregate) · **holder** · **derived identity** · **subject binding** (scheme, commitment,
holder type) · **issuer** (registered key, tier, active or revoked) · **income event**
(amount, currency, occurrence time, tier, issuer, claim nonce) · **committed aggregate**
(total, period bounds, weakest tier) · **composition edge** (source, principal, attribution
weight, entitlement weight) · **grant** (principal, verifier, predicate, bound arguments,
expiry) · **disclosure**.

Requirements it carries include: identity MUST be derived from a privately-held secret and
MUST NOT rest on any prover-asserted value; an aggregate MUST be committed rather than held
in public state; a vault position MUST be a commitment rather than a public balance, because
a public balance publishes exactly what shielding protects; holder type MUST NOT alter any
rule — an agent account composes exactly as a person's does.

### 5.2 `operations.md`

Each of Receive, Compose, Claim, Grant, Disclose stated as: who may invoke it, what MUST hold
before it, what it changes, and what it MUST check. The checks are the substance — for
example, that Receive MUST verify the issuer signature over the signed message *before* value
accrues and MUST assert the signed tier equals the issuer's registered tier; that Grant's
expiry MUST be checked against block time and MUST NOT accept a prover-supplied time; that
Disclose MUST verify an active grant before anything else and MUST NOT write to public state.

Retains the operation→circuit table, which is now specification rather than an aside.

### 5.3 `invariants.md`

The ten, rewritten as requirements while keeping their present wording where it is already
precise — most of it is. Each gains an identifier, a statement of what enforces it, and, where
nothing does, a pointer to the conformance annex rather than a softened claim.

The closing line currently says invariant changes "go through a written proposal", which no
longer matches how this repository works. It is corrected as part of this work.

### 5.4 `predicates.md`

The registry, plus the rules a new predicate MUST satisfy — currently only implied by the one
that exists. At minimum: each predicate MUST be its own proof statement with its own verifier
key; every argument that changes the meaning of the answer MUST be bound into the grant, so
permission to prove one threshold cannot cover another; a predicate MUST NOT write to public
state; and a registered predicate MUST NOT be redefined.

That third rule is a finding, not a preference: an earlier design recorded a hash of the
disclosed arguments on-chain, which was itself a linkable public trail, because thresholds are
low-entropy and a verifier already knows which principals it deals with.

### 5.5 `signed-message.md`

Gains `MSG-n` identifiers over content that is already close to normative: the eleven-slot
layout with widths, the append-only rule for slots, and the requirement that 32-byte fields be
carried as two exact 128-bit halves rather than degraded to a single field element — with the
attack that rule exists to prevent stated as part of the requirement.

### 5.6 `conformance.md`

Two parts.

**What conformance means.** An implementation conforms when it satisfies every MUST. The
document states how an implementation demonstrates that — today by argument and by the
existing test suites, and in future by a conformance suite, which is out of scope here and
referenced rather than assumed.

**The annex**, recording where the reference implementation does not meet its own
specification. As of this writing:

| Requirement | Status |
|---|---|
| `INV-3` bounded fan-in | **Not met.** Depth bounds the graph; fan-in into a principal is unbounded in-circuit. The batched fold circuit the bound exists for is not built. |
| `INV-10` predicates append-only | **Met by process**, not by any runtime check. There is no verifier-key registry to check against. |
| Binding scheme 2 (Midnight Passport) | **Reserved, unimplemented.** Only self-asserted binding exists, which proves key control and nothing more. |
| Predicate registry | One entry: `income_at_least`. |
| Enforceable entitlement | **Met**, via contract custody and pull-only withdrawal. |

The annex is the part most likely to rot, and the part whose rotting is most damaging — a
conformance claim that has quietly stopped being true is worse than no claim. Keeping it
current is a review obligation on any change to the six consensus-surface items.

## 6. What else changes

- `docs/site/nav.json` — section renamed, `model` and `conformance` added.
- `concepts/*.md` — links updated to point at specification pages where they currently point
  at descriptive ones. No content change; the concept pages remain prose.
- `invariants.md` closing line — the stale "written proposal" reference, corrected.

## 7. Non-goals

- **Chain independence.** See §1.1.
- **A MIP submission.** A destination, not this work.
- **The conformance suite.** This document defines what conformance means; it does not build
  the machinery that checks it.
- **Changing any protocol behaviour.** This work specifies what exists. Where the
  specification and the implementation disagree, that is a finding for the annex or a bug to
  file — not a licence to alter either silently while writing prose.

## 8. Risks

**The specification drifts from the implementation.** The whole reason for rewriting in place
rather than adding a document. It reduces the risk without removing it: `reference/` can still
fall behind `contracts/`. The mitigation available today is that both are reviewed together
for consensus-surface changes; the mitigation that would actually settle it is a conformance suite that runs against an
implementation rather than being read alongside it.

**Writing normatively invites overstating.** A specification's register pulls toward
confidence, and this protocol is pre-1.0, unaudited, and has one implementation. The
conformance annex is the counterweight and must be written first, not last, so that every MUST
is stated in the knowledge of whether it is met.

**Requirement identifiers become load-bearing quickly.** Once cited from contract comments and
the conformance suite, they cannot be renumbered. Getting the scheme right matters more than
getting the first draft's wording right, which is why the invariants keep their existing
numbers.

## 9. Acceptance

- Every MUST in `reference/` is either met by the implementation or recorded in the annex, with
  no third category.
- A reader can determine, for any statement in `reference/`, whether it is an obligation, a
  recommendation, or an explanation.
- `MODEL-n`, `OP-n`, `INV-n`, `PRED-n`, `MSG-n` are assigned, unique, and cited consistently.
- `INV-1` through `INV-10` correspond exactly to the invariants of the same numbers today.
- `pnpm check` and `pnpm site:build` pass; no page is orphaned; the honesty check finds nothing.
- `concepts/` still reads as an introduction, not as a specification.
