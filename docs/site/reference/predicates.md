# Predicates

A predicate is a statement a Disclose proof can assert. Each predicate is
its own circuit with its own verifier key, and the registry of predicates
is **append-only by process, not by circuit**: a new market need adds a
predicate, and an existing one is never redefined, because a verifier
that pinned one must keep working forever. Nothing on-chain enforces
this — there is no runtime verifier-key registry to check a proposal
against. It holds because the proposal process holds it. See invariant 10
in [Invariants](invariants.md).

The registry currently holds one entry:

| Predicate | Id | Version | Circuit |
|---|---:|---:|---|
| `income_at_least` | 1 | 1 | `discloseIncomeAtLeast` |

## `discloseIncomeAtLeast`

Proves that a principal's composed income over a period is at least a
threshold, at an assurance tier no weaker than a stated minimum — and
nothing more. Not the total, not how many accounts contributed, not who
they are, not any individual amount.

Its arguments are:

- `principalId` — the account whose aggregate is being proven over.
- `verifierId` — who the proof is addressed to.
- `threshold` — the minimum total being proven.
- `minTier` — the weakest [assurance tier](../concepts/assurance-tiers.md)
  the proof will accept; lower is stronger, so `minTier: 1` accepts only
  aggregates built entirely from issuer-attested income.
- `periodStart`, `periodEnd` — the window the aggregate must sit inside.
- `challenge` — chosen by the verifier and bound into the proof, so it
  cannot be replayed against a later request or redirected to a different
  verifier.

`threshold`, `minTier`, `periodStart`, and `periodEnd` — not just the
predicate's name — are hashed together into `incomeAtLeastParams`, and that
hash, together with `principalId`, `verifierId`, and the predicate itself,
is what the active [grant](../concepts/disclosure-and-consent.md) the
circuit checks must cover. That is what stops permission to prove "income
over 1,000" from silently covering "income over 1,000,000": a different
threshold produces a different params hash, which is a different grant.
`challenge` is not part of the grant at all — it is checked separately, for
freshness, so it can be fresh on every request without needing a new grant
each time.

The circuit checks, in order: an active grant covering these exact
arguments; that the disclosed aggregate matches its on-chain commitment
(so a prover cannot simply assert a total that clears the threshold); that
the aggregate's period sits inside the requested window; that the
aggregate's tier is no weaker than `minTier`; that the total meets
`threshold`; and finally binds the challenge into the proof. Only the
result of that chain — not the aggregate itself — leaves the circuit.

This circuit writes nothing to the ledger. An earlier design recorded a
hash of the disclosed arguments on-chain as an audit trail; that turned out
to be a linkable public record on its own, since thresholds are low-entropy
and a verifier already knows which principals it deals with. See
[Disclosure and consent](../concepts/disclosure-and-consent.md) for why
that matters and where freshness comes from instead.

See [Verifying a disclosure](../start-here/verify-a-disclosure.md) for what
a verifier checks against this proof's public claim, and
[Write a verifier](../guides/write-a-verifier.md) for building one.
