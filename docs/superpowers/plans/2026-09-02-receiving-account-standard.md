# Receiving-Account Specification Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn `docs/site/reference/` into a normative specification — requirement identifiers, RFC 2119 language, and a conformance annex recording where this implementation falls short of it.

**Architecture:** Seven pages under `docs/site/reference/`, two of them new. Requirements carry stable, page-prefixed identifiers. A checker enforces that identifiers are unique and that cross-page citations resolve, so the scheme cannot rot silently. `docs/site/concepts/` is untouched except for links.

**Tech Stack:** Markdown under `docs/site/` · TypeScript in `website/shared/` · vitest 3.2.7 · pnpm 11.3.0 · Node ≥22.

**Spec:** `docs/superpowers/specs/2026-09-02-receiving-account-standard-design.md`

## Global Constraints

- **Specify what exists. Do not change behaviour.** Where the specification and the contracts disagree, that is a finding for the annex or a bug to file — never a licence to alter either silently while writing prose.
- **Every MUST is either met by the implementation or recorded in the annex.** There is no third category. This is why the annex is written first.
- **`INV-1` through `INV-10` keep their present numbers**, which are already cited from contract comments and concept pages. Never renumber.
- **Identifiers are append-only.** A withdrawn requirement is marked withdrawn; its number is not reused.
- The protocol is pre-1.0, unaudited, and has one implementation. Normative register must not become confident register — `pnpm site:build` runs the honesty check and it applies to these pages like any other.
- `concepts/` stays prose. If a change makes a concept page read like a specification, it belongs on the specification page instead.
- Every task ends green on `pnpm check` and `pnpm site:build`.

---

## File Structure

| File | Responsibility |
|---|---|
| `docs/site/reference/conformance.md` | **New.** How to read requirements; what conformance means; the annex. |
| `docs/site/reference/model.md` | **New.** The object model and the rules over it. `MODEL-n`. |
| `docs/site/reference/invariants.md` | Rewritten. `INV-1`–`INV-10`, numbers preserved. |
| `docs/site/reference/operations.md` | Rewritten. The five operations as required checks. `OP-n`. |
| `docs/site/reference/predicates.md` | Rewritten. Registry plus the rules a new predicate must satisfy. `PRED-n`. |
| `docs/site/reference/signed-message.md` | Rewritten lightly. `MSG-n`. |
| `docs/site/nav.json` | Section renamed; two pages added. |
| `website/shared/src/requirements.ts` | Parses requirement ids and citations; enforces uniqueness and resolution. |
| `website/shared/test/requirements.test.ts` | Its tests. |
| `website/docs/scripts/collect-content.mjs` | Calls the checker so the build fails on a duplicate or dangling id. |

---

## Task 1: The conformance page

Written first deliberately. Every MUST in later tasks is stated by someone who already knows whether it is met, which is the counterweight to a normative register pulling toward overstatement.

**Files:**
- Create: `docs/site/reference/conformance.md`
- Modify: `docs/site/nav.json`

**Interfaces:**
- Produces: the definition of MUST/SHOULD/MAY that every later page points at, and the annex that later tasks add rows to.

- [ ] **Step 1: Write the page**

Three sections.

**How to read a requirement.** RFC 2119 keywords, stated once: MUST and MUST NOT are obligations; SHOULD and SHOULD NOT are strong recommendations with stated exceptions; MAY is optional. Requirements carry page-prefixed identifiers — `MODEL-n`, `OP-n`, `INV-n`, `PRED-n`, `MSG-n` — which are stable and append-only, because a requirement someone has cited must keep meaning what it meant. A withdrawn requirement is marked withdrawn rather than deleted.

**What conformance means.** An implementation conforms when it satisfies every MUST. Today an implementation demonstrates this by argument and by its test suites; a conformance suite that runs against an implementation rather than being read alongside it does not exist yet, and this page does not pretend otherwise.

**The annex.** Where this implementation does not meet this specification, exactly:

| Requirement | Status |
|---|---|
| `INV-3` bounded fan-in | Not met. `MAX_FANIN = 16` exists for a batched fold circuit that is not built. `foldAggregate` folds one source per call and nothing counts calls per principal, so fan-in is unbounded in-circuit; depth is the only structural limit enforced. |
| `INV-10` predicates append-only | Met by process, not by any runtime check. There is no verifier-key registry on-chain to check a change against. |
| Binding scheme 2 | Reserved, unimplemented. Only self-asserted binding exists, which proves key control and nothing more — not that the holder is a person, a company, or the operator of a given agent. |
| Predicate registry | One entry: `income_at_least`. |
| Enforceable entitlement | Met, via contract custody and pull-only withdrawal. |

State plainly that keeping the annex current is a review obligation on any change to the six consensus-surface items, and that a conformance claim which has quietly stopped being true is worse than no claim.

- [ ] **Step 2: Add to navigation**

In `docs/site/nav.json`, add `conformance` to the Reference section's pages. Leave the section title alone — the rename to Specification happens in Task 8, once the pages justify it.

- [ ] **Step 3: Verify**

Run: `pnpm check && pnpm site:build`
Expected: both exit 0. A page present but missing from `nav.json` fails the orphan check, so a missed Step 2 surfaces here.

- [ ] **Step 4: Commit**

```bash
git add docs/site/reference/conformance.md docs/site/nav.json
git commit -m "docs: state what conformance means, and where we fall short of it

Written before the requirements it governs, so that every MUST is stated
by someone who already knows whether it is met. Fan-in is unbounded, the
predicate append-only rule is held by process rather than by any check,
and the second binding scheme is reserved but unimplemented."
```

---

## Task 2: The requirement-identifier checker

Identifiers become load-bearing the moment anything cites them. A duplicate or a dangling citation is silent otherwise, and this is the same class of check as the nav orphan validation the repository already keeps.

**Files:**
- Create: `website/shared/src/requirements.ts`
- Create: `website/shared/test/requirements.test.ts`
- Modify: `website/shared/src/index.ts` — re-export
- Modify: `website/docs/scripts/collect-content.mjs` — call it

**Interfaces:**
- Consumes: nothing.
- Produces: `collectRequirements(markdownByPath: Map<string, string>): { defined: Set<string>; cited: Set<string> }` and `assertRequirementsResolve(markdownByPath: Map<string, string>): void`, which throws on a duplicate definition or a citation with no definition.

- [ ] **Step 1: Write the failing tests**

`website/shared/test/requirements.test.ts`:

```ts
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
```

- [ ] **Step 2: Run them to confirm they fail**

Run: `pnpm --filter @nokto-protocol/site-shared test`
Expected: FAIL — `Cannot find module '../src/requirements.js'`.

- [ ] **Step 3: Implement**

`website/shared/src/requirements.ts`. A definition is a bold identifier opening a list item; a citation is an identifier in backticks. Both forms are unambiguous in prose, which matters because the alternative — any bare `OP-3` in running text — would make ordinary sentences into citations.

```ts
const PREFIXES = ['MODEL', 'OP', 'INV', 'PRED', 'MSG'] as const;
const ID = `(?:${PREFIXES.join('|')})-\\d+`;

const DEFINITION_RE = new RegExp(`^\\s*[-*]\\s+\\*\\*(${ID})\\*\\*`, 'gm');
const CITATION_RE = new RegExp('`(' + ID + ')`', 'g');

export interface Requirements {
  defined: Set<string>;
  cited: Set<string>;
}

export function collectRequirements(markdownByPath: Map<string, string>): Requirements {
  const defined = new Set<string>();
  const cited = new Set<string>();
  for (const body of markdownByPath.values()) {
    for (const m of body.matchAll(DEFINITION_RE)) defined.add(m[1]);
    for (const m of body.matchAll(CITATION_RE)) cited.add(m[1]);
  }
  return { defined, cited };
}

export function assertRequirementsResolve(markdownByPath: Map<string, string>): void {
  const seen = new Map<string, string>();
  for (const [path, body] of markdownByPath) {
    for (const m of body.matchAll(DEFINITION_RE)) {
      const id = m[1];
      const previous = seen.get(id);
      if (previous !== undefined) {
        throw new Error(
          `Requirement ${id} is defined twice: ${previous} and ${path}. ` +
            `Identifiers are stable and append-only — give the new requirement its own number.`,
        );
      }
      seen.set(id, path);
    }
  }
  for (const [path, body] of markdownByPath) {
    for (const m of body.matchAll(CITATION_RE)) {
      if (!seen.has(m[1])) {
        throw new Error(
          `${path} cites requirement ${m[1]}, which is not defined anywhere. ` +
            `Either define it, or correct the citation.`,
        );
      }
    }
  }
}
```

- [ ] **Step 4: Run the tests**

Run: `pnpm --filter @nokto-protocol/site-shared test`
Expected: PASS.

- [ ] **Step 5: Export and wire into the build**

Add `export * from './requirements.js';` to `website/shared/src/index.ts`, keeping the file's existing alphabetical ordering.

In `website/docs/scripts/collect-content.mjs`, after the nav validation, read every markdown file under the collected `reference/` directory into a `Map` keyed by its path relative to the content root, and call `assertRequirementsResolve` on it. Let the error propagate: a dangling citation should stop the build, the same way a dangling nav entry does.

- [ ] **Step 6: Verify the whole build**

Run: `pnpm check && pnpm site:build`
Expected: both exit 0. `conformance.md` from Task 1 defines no requirements and cites the identifier *prefixes* in prose rather than specific ids, so nothing resolves yet and nothing should fail.

- [ ] **Step 7: Commit**

```bash
git add website/shared/src/requirements.ts website/shared/test/requirements.test.ts \
        website/shared/src/index.ts website/docs/scripts/collect-content.mjs
git commit -m "build: fail the build on a duplicate or dangling requirement id

Identifiers become load-bearing as soon as anything cites them, and a
duplicate definition or a citation pointing nowhere is silent otherwise.
Same class of check as the nav orphan validation: the build refuses to
ship a reference that does not resolve."
```

---

## Task 3: The object model

The page that does not exist today in any form. The model lives only as prose spread across four concept pages, which is why a second implementer has nothing to build from.

**Files:**
- Create: `docs/site/reference/model.md`
- Modify: `docs/site/nav.json`

**Interfaces:**
- Consumes: Task 2's checker; Task 1's definition of MUST.
- Produces: `MODEL-1` … `MODEL-16`, cited by later pages.

- [ ] **Step 1: Write the page**

Define each entity with its fields, then the requirements over it. Draw the wording from `concepts/accounts.md` and `concepts/composition.md`, which are already precise — this is a change of register, not of meaning.

Entities to define: **account** · **holder** · **derived identity** · **subject binding** · **issuer** · **income event** · **committed aggregate** · **vault position** · **composition edge** · **grant** · **disclosure**.

The requirements, verbatim:

- **MODEL-1** An account MUST be identified by a derived identity: a domain-separated hash of a secret held privately by the holder.
- **MODEL-2** An implementation MUST NOT gate authorisation on a prover-asserted value. See `INV-8`.
- **MODEL-3** An account MUST carry a holder type of `person`, `company`, or `agent`.
- **MODEL-4** A protocol rule MUST NOT branch on holder type. An agent account composes exactly as a person's does.
- **MODEL-5** An account MUST carry a subject binding recording the binding scheme used and the holder type asserted under it.
- **MODEL-6** A subject id MUST be derived from the holder's own secret and MUST NOT be issued by the binding scheme, so that a later re-binding does not disturb anything referencing the account.
- **MODEL-7** Binding schemes MUST be ordered with a higher number being stronger. Scheme 1 is self-asserted. Scheme 2 is reserved.
- **MODEL-8** An implementation MUST NOT mint a binding at a scheme it cannot establish.
- **MODEL-9** An income event MUST carry an amount, a currency, an occurrence time, an assurance tier, an issuer key id, and a claim nonce.
- **MODEL-10** An income event MUST be recorded as a commitment in an append-only log. Its amount MUST NOT appear in public state.
- **MODEL-11** A committed aggregate MUST carry a total, period bounds, and the weakest assurance tier among its contributors, and MUST be committed rather than held in public state.
- **MODEL-12** A vault position MUST be a commitment binding the account identity, the balance, and a nonce. A position MUST NOT be recorded as a public balance, which would publish exactly what shielding protects.
- **MODEL-13** A position's nonce MUST be unpredictable to anyone but the holder. Without it, two holders with equal balances produce identical commitments, so the set of positions would leak which accounts hold the same amount and a balance could be confirmed by guessing it.
- **MODEL-14** A composition edge MUST carry a source, a principal, an attribution weight, and an entitlement weight.
- **MODEL-15** An issuer MUST be recorded with a key, an assurance tier, and a revocation state.
- **MODEL-16** A grant MUST bind the principal, the verifier, the predicate, every predicate argument that changes the meaning of the answer, and an expiry.

- [ ] **Step 2: Add to navigation**

Add `model` to the Reference section in `docs/site/nav.json`, before `operations`.

- [ ] **Step 3: Verify**

Run: `pnpm check && pnpm site:build`
Expected: both exit 0. The `INV-8` citation in `MODEL-2` will fail to resolve until Task 4 defines it — if it does, either land Task 4 first or write the reference in prose ("see the invariant on derived identity") until then. Do not weaken the checker.

- [ ] **Step 4: Commit**

```bash
git add docs/site/reference/model.md docs/site/nav.json
git commit -m "docs: state the object model in one place

The entities and the rules over them existed only as prose spread across
four concept pages, which is why a reader could learn how Nokto works and
still have nothing to implement against."
```

---

## Task 4: The invariants, as requirements

**Files:**
- Modify: `docs/site/reference/invariants.md`

**Interfaces:**
- Produces: `INV-1` … `INV-10`, cited from `model.md`, `operations.md`, `predicates.md`, contract comments, and the concept pages.

- [ ] **Step 1: Rewrite in place**

Keep the present wording wherever it is already precise — most of it is, and rewriting good prose for its own sake risks changing meaning. Each invariant becomes a `- **INV-n**` definition, keeping its current number exactly.

Two specific changes beyond the register:

Each invariant states what enforces it. Where nothing does — `INV-3` and `INV-10` — point at `conformance.md` rather than softening the requirement. The current page already does this well in prose; the change is to make it structural.

The closing line currently reads that invariant changes "go through a written proposal — see Governance". That no longer matches how this repository works. Replace it with a pointer to `CONTRIBUTING.md`, which lists the six consensus-surface items and asks for an issue first.

- [ ] **Step 2: Verify**

Run: `pnpm check && pnpm site:build`
Expected: both exit 0, and any `INV-n` cited from Task 3 now resolves.

- [ ] **Step 3: Commit**

```bash
git add docs/site/reference/invariants.md
git commit -m "docs: the invariants as numbered requirements

Numbers are unchanged — INV-8 is invariant 8 — because contract comments
and concept pages already cite them. Each now states what enforces it, and
the two that nothing enforces point at the conformance annex rather than
softening into something that sounds guaranteed."
```

---

## Task 5: The operations

**Files:**
- Modify: `docs/site/reference/operations.md`

**Interfaces:**
- Consumes: `MODEL-n`, `INV-n`.
- Produces: `OP-1` … `OP-20`.

- [ ] **Step 1: Rewrite in place**

Keep the five-operation table and the operation→circuit table — both are specification now rather than orientation. Under each operation, state who may invoke it, what must hold before it, what it changes, and the checks it must make.

The requirements, verbatim:

- **OP-1** Receive MUST verify the issuer's signature over the signed message before any value accrues.
- **OP-2** Receive MUST assert that the tier in the signed message equals the issuer's registered tier. An issuer MUST NOT be able to promote its own claims by signing a stronger tier than it is registered for.
- **OP-3** Receive MUST reject a claim whose claim nonce has already been used.
- **OP-4** Receive MUST reject a claim signed by a revoked issuer.
- **OP-5** Compose MUST assert `depth(source) < depth(principal)`.
- **OP-6** Compose MUST assert that the total entitlement weight leaving a source does not exceed 100%.
- **OP-7** Compose MUST be invocable only by the source account, whose identity is derived rather than asserted.
- **OP-8** Folding a source's aggregate into a principal's MUST reject a replay of the same `(source, principal, period)`.
- **OP-9** The tier of a folded aggregate MUST be the numerically highest — that is, weakest — tier among its contributors.
- **OP-10** Value MUST remain under the protocol's control for as long as entitlement rules apply to it. Once value reaches a holder's wallet it is spent with the holder's own key, and no rule reaches it.
- **OP-11** Withdrawal MUST deliver only to the transaction caller. `sendShielded` emits no coin ciphertext, so a non-caller would have to learn the coin's nonce out of band, which a protocol cannot depend on.
- **OP-12** A vault position MUST be spendable at most once.
- **OP-13** A grant MUST be issuable only by the holder, over the holder's own derived identity. No partner, platform, or administrator can issue a grant covering another holder.
- **OP-14** A grant's id MUST be derived from everything it authorises, so that a grant cannot be widened after issue.
- **OP-15** A grant's expiry MUST be evaluated against block time. It MUST NOT accept a time supplied by the prover.
- **OP-16** Revocation MUST be final for the exact scope revoked. A holder who changes their mind issues a new grant rather than reinstating a withdrawn one.
- **OP-17** Disclose MUST verify an active grant covering the exact arguments before performing any other check.
- **OP-18** Disclose MUST bind a verifier-supplied challenge into the proof, separately from the grant.
- **OP-19** Disclose MUST NOT write to public state.
- **OP-20** Disclose MUST NOT reveal the aggregate total, the number of contributors, their identities, or any individual amount.

`OP-11` is where custody appears as both requirement and mechanism, per the design: `OP-10` is the requirement, `OP-11` is what Midnight forces and why.

- [ ] **Step 2: Verify**

Run: `pnpm check && pnpm site:build`
Expected: both exit 0.

- [ ] **Step 3: Commit**

```bash
git add docs/site/reference/operations.md
git commit -m "docs: the five operations as required checks

Each operation now states who may invoke it, what must hold first, and
what it must check — the checks being the substance. Custody appears as
both the requirement (value under protocol control while rules apply) and
the mechanism Midnight forces (pull-only, because sendShielded emits no
coin ciphertext)."
```

---

## Task 6: Predicates

**Files:**
- Modify: `docs/site/reference/predicates.md`

**Interfaces:**
- Consumes: `INV-10`, `OP-17`, `OP-18`.
- Produces: `PRED-1` … `PRED-6`.

- [ ] **Step 1: Rewrite in place**

Keep the registry table and the `discloseIncomeAtLeast` description, both of which are already precise. Add the rules a *new* predicate must satisfy — currently only implied by the single predicate that exists, which is exactly the gap a second implementer or a first outside contributor would fall into.

- **PRED-1** Each predicate MUST be its own proof statement with its own verifier key.
- **PRED-2** Every predicate argument that changes the meaning of the answer MUST be bound into the grant, so that permission to prove one threshold cannot silently cover another.
- **PRED-3** A predicate MUST NOT write to public state. An earlier design recorded a hash of the disclosed arguments on-chain; because thresholds are low-entropy and a verifier already knows which principals it deals with, that hash was itself a linkable public trail.
- **PRED-4** A registered predicate MUST NOT be redefined. New market needs add predicates.
- **PRED-5** A predicate MUST be registered with an id and a version.
- **PRED-6** The verifier's challenge MUST NOT form part of the grant, so that freshness does not require a new grant per request.

- [ ] **Step 2: Verify**

Run: `pnpm check && pnpm site:build`
Expected: both exit 0.

- [ ] **Step 3: Commit**

```bash
git add docs/site/reference/predicates.md
git commit -m "docs: the rules a new predicate must satisfy

Only implied by the single predicate that exists, which is the gap a first
outside contributor would fall into. PRED-3 is a finding rather than a
preference: an on-chain record of disclosed arguments was itself a
linkable trail, because thresholds are low-entropy."
```

---

## Task 7: The signed message

**Files:**
- Modify: `docs/site/reference/signed-message.md`

**Interfaces:**
- Produces: `MSG-1` … `MSG-4`.

- [ ] **Step 1: Add identifiers to content that is already normative**

The page needs the least work of the five: the layout table, the append-only rule, and the field-splitting requirement are already stated as obligations. Give them identifiers and leave the prose largely alone.

- **MSG-1** An issuer's income claim MUST be signed over the eleven-slot layout in the table above, with the widths given.
- **MSG-2** Slots MUST NOT be reordered, resized, or reused. A new field is appended and the version is incremented.
- **MSG-3** A 32-byte field MUST be carried as two exact 128-bit halves, never degraded into a single field element. A byte-degrading conversion discards the least-significant byte, so two identities differing only in their last byte would sign the same message — an attacker could grind an account id matching a victim's first 31 bytes in 256 tries and replay the issuer's signature into their own account.
- **MSG-4** The layout MUST be defined identically in the contract and in `@nokto-protocol/schema`, and a conformance test MUST assert the two agree slot for slot.

- [ ] **Step 2: Verify**

Run: `pnpm check && pnpm site:build`
Expected: both exit 0.

- [ ] **Step 3: Commit**

```bash
git add docs/site/reference/signed-message.md
git commit -m "docs: identifiers for the signed message layout

The page was already normative in everything but form. MSG-3 keeps the
attack it exists to prevent attached to the requirement, because a rule
whose reason is elsewhere is a rule someone optimises away."
```

---

## Task 8: Rename the section and fix the links

Left until last so the rename lands when the pages justify it.

**Files:**
- Modify: `docs/site/nav.json`
- Modify: `docs/site/concepts/*.md` — links only
- Modify: `docs/site/reference/capabilities.md` — one cross-reference

**Interfaces:**
- Consumes: every page from Tasks 1–7.

- [ ] **Step 1: Rename the nav section**

In `docs/site/nav.json`, change the Reference section's title to `Specification`. The `path` stays `site/reference` — renaming the directory would break every existing link, including from contract comments, for a cosmetic gain.

- [ ] **Step 2: Update concept-page links**

Where a concept page links to a reference page for a *rule* rather than for context, point at the requirement. `concepts/disclosure-and-consent.md` linking to `predicates.md` for what a proof asserts is context and stays; `concepts/accounts.md` describing derived identity should cite `INV-8`.

Do not turn the concept pages into specification. If a change makes one read like a specification, the sentence belongs on the specification page instead.

- [ ] **Step 3: Verify the whole tree**

Run: `pnpm check && pnpm site:build`
Expected: both exit 0, every requirement citation resolves, no orphaned page, and the honesty check finds nothing.

- [ ] **Step 4: Confirm the acceptance criteria mechanically**

Run:
```bash
grep -rhoE '^\s*[-*]\s+\*\*(MODEL|OP|INV|PRED|MSG)-[0-9]+\*\*' docs/site/reference/ \
  | grep -oE '(MODEL|OP|INV|PRED|MSG)-[0-9]+' | sort | uniq -d
```
Expected: no output — no identifier is defined twice. The build check covers this too; this is the hand-runnable form.

Run:
```bash
grep -oE 'INV-[0-9]+' docs/site/reference/invariants.md | sort -uV | tr '\n' ' '
```
Expected: `INV-1 INV-2 INV-3 INV-4 INV-5 INV-6 INV-7 INV-8 INV-9 INV-10` — the ten, with their original numbers.

- [ ] **Step 5: Commit**

```bash
git add docs/site/nav.json docs/site/concepts docs/site/reference/capabilities.md
git commit -m "docs: these pages are a specification, so call them one

One word in the sidebar, and it tells a reader the pages are obligations
rather than notes. The path stays site/reference: renaming the directory
would break every existing link, including from contract comments, for a
cosmetic gain."
```

---

## Self-review

**Spec coverage.** Design §3 page structure → Tasks 1, 3–7, with `capabilities.md` unchanged as specified. §4 identifiers and RFC 2119 → Tasks 1 and 2. §5.1–§5.6 page contents → Tasks 3–7 and 1. §6 other changes → Task 8, plus the `invariants.md` closing-line fix in Task 4. §9 acceptance → Task 8 Step 4, mechanically. The design's identifier-integrity risk (§8) is answered by Task 2, which the design did not itself call for — added because the design names identifier stability as a top risk and nothing else in the plan would catch a violation.

**Placeholders.** None. Every requirement is stated verbatim rather than described. An earlier draft of `MODEL-4` carried a double negative and a note saying so; the requirement is now stated once, correctly, with no note.

**Consistency.** `assertRequirementsResolve` and `collectRequirements` are named identically in Task 2's tests, implementation, export, and Task 2 Step 5's wiring. Identifier prefixes are the same five in the design, the checker's `PREFIXES`, Task 1's prose, and Task 8's verification greps. Task 3 Step 3 anticipates the one ordering hazard in the plan — `MODEL-2` cites `INV-8` before Task 4 defines it — and says what to do rather than leaving it to be discovered.
