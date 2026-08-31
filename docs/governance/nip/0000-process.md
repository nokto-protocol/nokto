# NIP-0000: The proposal process

| | |
|---|---|
| **Status** | Accepted |
| **Type** | Process |

A Nokto Improvement Proposal is a written argument for a change to the protocol's
consensus surface, kept in this directory so that the reasoning survives the change.

This document is NIP-0000 and defines the process it is the first instance of.

## When a NIP is required

Only for the **consensus surface** — the six things an integrator pins against:

1. The signed income-claim message layout
2. The predicate registry — adding a predicate, or changing an existing one's arguments
3. Assurance tier or binding scheme semantics
4. Any of the ten invariants
5. Contract ledger state layout
6. `@nokto-protocol/schema` conformance vectors

**Everything else is an ordinary pull request.** Bug fixes, documentation, tests,
issuer adapters, verifier plugins, examples, performance work, and SDK ergonomics
that do not change the wire need no proposal. Most contributions need no proposal.

If you cannot tell whether your change touches the surface, open an issue and ask.

## Two rules the process enforces

**A NIP may add a predicate. It may not redefine a `Final` one.** This is the tenth
invariant, and it lives here rather than only in the code because it is a promise to
verifiers rather than a coding standard. A verifier that pinned a predicate must keep
working forever; new market needs add predicates, they never redefine existing ones.

**Nothing is `Final` before 1.0.** This protocol is pre-1.0 and unaudited, and the
README says interfaces will change. A process that granted `Final` today would
contradict it. Until 1.0, `Accepted` is the terminal live state, and a NIP records
intent and reasoning rather than a stability guarantee.

## Lifecycle

```
Draft ──▶ Review ──▶ Accepted ──▶ Final
              │           │
              └──────┬────┘
                     ▼
          Withdrawn / Rejected
```

| Status | Meaning |
|---|---|
| **Draft** | Being written. Lives on a branch. Has no number. |
| **Review** | Open as a pull request, under discussion. A number is assigned here. |
| **Accepted** | Maintainers have accepted the design. Implementation may proceed. |
| **Final** | Implemented, released, and stable. **Not available before 1.0.** |
| **Withdrawn** | The author stopped. Kept, with a line saying why. |
| **Rejected** | Maintainers declined. Kept, with the reason in the document. |

Withdrawn and rejected proposals are not deleted. The argument that did not win is
the most useful thing in a governance archive: it is what stops the same proposal
arriving every six months.

## Numbering

Numbers are four digits and are assigned by a maintainer **on entry to Review**, not
at Draft. Drafts live on branches, so nothing is reserved and nothing can be squatted.
The filename is `NNNN-short-slug.md`.

## Writing one

Copy [template.md](template.md). Every section is required.

The one people skip is **Compatibility**, and it is the one that matters: state what
a verifier that pinned the previous behaviour observes after your change. "None" is
an acceptable answer when it is true, and it is rarely true.

## How it is decided

1. Open a pull request adding your proposal to this directory with status `Draft`.
2. A maintainer assigns a number and moves it to `Review`.
3. Discussion happens in the pull request.
4. Maintainers accept or reject. **A rejection is written down**, in the document and
   in the thread, with the reason.
5. An accepted NIP is merged at `Accepted`. Implementation follows as ordinary pull
   requests that reference it.

Maintainers decide. See [GOVERNANCE.md](../../../GOVERNANCE.md) — this is
steward-maintained software, not consensus governance, and the process does not
pretend otherwise. What it does guarantee is that the reasoning is public and that a
refusal comes with an argument you can answer.
