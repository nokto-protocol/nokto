# CLAUDE.md — nokto

Guidance for Claude Code working in this repository.

## What This Is

**`nokto-protocol/nokto` — the Nokto protocol, public and Apache-2.0 licensed.**

Nokto is a Banking-as-a-Service kit on the **Midnight** blockchain (privacy-preserving L1 by
IOG; contracts in **Compact**). It upgrades receiving accounts — a person's own Stripe
account, a rideshare or delivery platform, a marketplace, an agent earning on someone's
behalf — into open finance wallets that are composable, provable, and private.

This repository holds the parts anyone may read, run, verify, or build against: the Compact
contracts and ZK circuits, the `@nokto-protocol/*` packages, examples, and docs.

## Current State

Phase 1a is built and tested at the simulator level. Assume these exist:

| Path | What |
|---|---|
| `packages/schema` | Types, constants, conformance vectors. **Zero runtime dependencies**, enforced by test. |
| `packages/sdk` | `prepare → prove → submit`, and `@nokto-protocol/sdk/verify` as a standalone entry point. |
| `packages/plugin-kit` | `defineVerifier`, `defineIssuerAdapter`. |
| `contracts/lib/*.compact` | Modules: `identity`, `subject`, `message`. |
| `contracts/parts/*.compact` | Include fragments: `issuers`, `passport`, `income`, `aggregate`, `vault`, `composition`, `entitlement`, `consent`, `disclosure`. |
| `contracts/account/account.compact` | The composed contract — the thing that deploys. |
| `contracts/test/e2e/` | The Phase 1b vertical slice. |
| `docs/site/releases/` | The versioned record: what is true at each protocol version, and what it was verified against. Read before trusting anything about Compact. |

```bash
pnpm install
./contracts/build.sh          # --skip-zk by default; --zk for proving keys
pnpm -r test
```

**The `@nokto-protocol/*` packages are NOT published to npm, and each carries
`"private": true` to stop an accidental `npm publish`.** Remove that field only
when publishing is actually intended — the names are unclaimed, and a 0.0.0
alpha squatting them would be worse than nothing. Nothing in this repository
publishes automatically. CI (`.github/workflows/check.yml`, `contracts.yml`)
checks and tests; it does not publish.

**Not yet done:** the devnet level of the vertical slice. The contracts compile with
compiler 0.37.0 against `@midnight-ntwrk/compact-runtime` 0.22.0, the same runtime the
released Midnight.js 6 client stack uses, and `e2e/` type-checks against it in CI — but it
has never run against a network. Proof generation, transaction submission and deploy are
unproven; say which level a result came from whenever reporting one. See
[the current release record](docs/site/releases/v0.1.0.md).

## The Rules That Govern This Repository

> **Nokto is an open protocol for receiving accounts. Nokto Platform maintains it, and
> builds a commercial product on it — on the same terms as anyone else.**

This repository is the protocol: the on-chain mechanism and the interfaces to it.
Compliance orchestration, payment rails, underwriting, and operator consoles are not part
of it — they are built above it, by whoever needs them. The maintainer's own product
resolves `@nokto-protocol/*` from the registry at pinned versions, exactly as any
integrator does — a commitment today, since nothing is published yet, and checkable
by anyone from the first published version. See [SCOPE.md](docs/governance/SCOPE.md).

> **Everything committed here is public, permanently.**

A force-push does not un-publish what was cloned, forked, or indexed. This applies to commit
messages and issue templates as much as to code.

**Never commit** — credentials or production secrets · private keys, including testnet keys ·
executed contracts, DPAs, or term sheets · KYC records · real payment data · real fixtures or
customer data of any kind. Test data is **generated**, never sanitised from something real.

Who maintains this and how decisions are made: [GOVERNANCE.md](GOVERNANCE.md). How to
contribute: [CONTRIBUTING.md](CONTRIBUTING.md), which also lists the six
consensus-surface changes that start with an issue. Vulnerabilities:
[SECURITY.md](SECURITY.md), never an issue.

## Vocabulary

| Term | Meaning |
|---|---|
| **Account** | A receiving account. Has a holder type, a subject binding, a vault position, an income log, and a committed aggregate. |
| **Holder** | Whoever controls an account's secret. A person, a company, or an agent — the protocol does not branch on which. |
| **Composition** | A directed, weighted edge: income earned by a *source* counts toward a *principal*. |
| **Principal** | The account a composition points at; the one accumulating. |
| **Verifier** | Any party consuming a disclosure — a lender, a DeFi protocol, a counterparty. |
| **Assurance tier** | How well an income event is attested. **Lower is stronger**: 1 issuer-attested, 2 rail-observed, 3 self-declared. |
| **Binding scheme** | How a subject was bound. **Higher is stronger**: 1 self-asserted, 2 Midnight Passport (reserved, not implemented). |

The two strength orderings run opposite ways. This is deliberate — tiers were defined before
schemes and a verifier asks for a *minimum* of each — but it is the easiest thing in the
codebase to get backwards. Use `bindingSchemeAtLeast` and the `weakerTier` circuit rather
than comparing by hand.

## The Five Operations

Everything else is an application of these.

1. **Receive** — a registered issuer signs an income claim; value enters the vault and a
   commitment is appended to the account's income log at the issuer's tier.
2. **Compose** — a source account attributes its income to a principal, with an attribution
   weight and an entitlement weight. Cycles are rejected.
3. **Claim** — a principal exercises its entitlement; value moves within the vault and
   reaches the holder on withdrawal.
4. **Grant** — a holder permits one verifier one predicate answer, time-bounded and
   revocable. Nothing else creates this permission.
5. **Disclose** — a verifier receives a ZK proof that a predicate holds, and learns nothing
   else.

An agent earning for its owner is one composition. A company's agents composing into the
company, and the company into its partners by equity, is the same edge type applied twice.
Corporate capital structure is not a subsystem; it is a weight on an edge.

## Invariants — Do Not Relax These

Eight of these are enforced in-circuit, by an `assert` or by construction. **Two are not,
in different ways, and both entries say so.** Number 3 is a bound the code could check and
does not. Number 10 is a discipline about how predicates are added over time — a promise
to verifiers that the maintainers keep, not something a circuit can assert about a
version that does not exist yet.

They are not style preferences, and each has a specific attack behind it. Do not describe
the two unenforced entries as though the circuits guarantee them.

1. **Acyclicity.** If A composes into B and B into A, each inflates the other's attested
   income without bound and every downstream credit decision is poisoned. Enforced by
   `depth(source) < depth(principal)` — a cycle would need an account deeper than itself.
2. **Bounded depth.** `MAX_DEPTH`, fixed at compile time.
3. **Fan-in — measured, NOT enforced.** `MAX_FANIN` is **16**, chosen from a measurement on
   compiler 0.34.0, where the proving key stopped growing between 8 and 16 because PLONK
   pads to a power-of-two domain. That plateau is **not** re-established on 0.37.0, where the
   key doubles from 8 to 16; 16 is kept unchanged pending the batched fold. See the release
   record. **Nothing in the shipped circuits checks it.**
   `foldAggregate` folds one source per call, so fan-in into a principal is currently
   unbounded; depth is the only structural limit enforced. The constant describes the target
   for a batched fold that has not been built — see the header comment in
   `contracts/parts/entitlement.compact`.

   This entry earns its place by being the one that is *not* true yet.
   `PROTOCOL.MAX_FANIN` is exported from `@nokto-protocol/schema`, so an integrator can read
   it and reasonably design against a limit that does not exist. Until the batched fold
   ships, do not describe fan-in as bounded — in docs, in the website, or to a
   counterparty.
4. **Conservation.** Entitlement weights leaving a source never exceed 100%. A source cannot
   promise away more than it earns.
5. **No double-counting per edge.** A given (source, principal, period) fold cannot be
   replayed — enforced by nullifier over that triple. This does not deduplicate a source
   that reaches a principal along more than one path (e.g. a diamond): each path folds
   under a distinct nullifier, and nothing on the ledger deduplicates the source's
   contribution across them.
6. **Attribution is not entitlement.** Attribution is what *counts toward* the principal;
   entitlement is what may be *claimed*. Only entitlement is conserved. A parent may see all
   of a subsidiary's revenue while owning 60% of it.
7. **Tier monotonicity.** An aggregate is only as trustworthy as its weakest input, so the
   result is the numerically **highest** tier of its contributors. One tier-3 event in a set
   of tier-1 events yields a tier-3 aggregate.
8. **Derived identity only.** Authorization is never gated on `ownPublicKey()` — it is
   prover-claimed and unbound to the signer, so any caller can supply whatever the check
   expects. Identity is always a domain-separated hash of a witness-held secret.
   `ownPublicKey()` appears in this codebase exactly once, as a delivery destination.
9. **No disclosure without consent.** Being *able* to construct a proof is not permission to
   disclose one. A grant names one verifier and one exact set of predicate arguments, and its
   id is derived from everything it authorizes, so it cannot be widened after issue. No party
   other than the holder can issue one covering that holder.
10. **Predicates are append-only — a process guarantee, not a circuit one.** Each is its own
    circuit with its own verifier key. New market needs add predicates; they never redefine
    existing ones, because a verifier that pinned one must keep working forever. Nothing
    on-chain enforces this: there is no runtime verifier-key registry to check against. It
    holds because we hold it, which is why CONTRIBUTING.md states it as a promise to
    verifiers rather than a coding standard.

## Working With Midnight

Recalled knowledge about Midnight and Compact is **unreliable** — package names, SDK
signatures, and stdlib functions drift between versions. Verify by compiling **and running**,
never by reading. `docs/site/releases/v0.1.0.md` records what was measured and
what it cost.

Things the compiler will not warn you about:

- **No mutable locals.** `const` is the only binding form; assignment is legal only to ledger
  ADT fields. Nothing accumulates in a loop — it is an unrolled chain, generated if long.
- **No division operator.** `a / b` is a parse error. Witness the quotient and remainder and
  verify by multiplication, bounding the remainder explicitly — the integer type does not
  bound it tightly enough.
- **`degradeToTransient` silently discards a byte.** It is banned from any signed or
  committed value. Carry a `Bytes<32>` as two 128-bit field elements instead.
- **`insert` and `insertHash` are not interchangeable, and mismatching them fails silently** —
  `checkRoot` returns false rather than raising. State which pairing a component uses.
- **A module's exports never become contract circuits.** A module file compiles to an empty
  `PureCircuits`; it needs a harness in `contracts/test/harness/` to be testable. A
  path-imported module's name must equal its filename.
- **`fold` is a reserved keyword.** Domain separators must fit 32 bytes, or `pad()` fails to
  compile.

## Tone

Serious, minimal, infrastructure-grade. Nokto is a protocol, not a consumer app — no
gamification, no confetti. This applies to UI, docs, and commit messages alike.
