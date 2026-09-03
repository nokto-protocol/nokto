# Invariants

Ten invariants govern the protocol. Eight are enforced in-circuit today —
they are not style preferences, and each has a specific attack behind it.
Two are not, in different ways. Bounded fan-in (3) is a bound the code
could check and does not: it names a constant that exists for a circuit
not yet built, and says so rather than passing it off as a current
guarantee. Predicate append-only (10) is not something a circuit can
assert about a version that does not exist yet — it is a discipline about
how predicates are added over time, kept by the proposal process rather
than by anything on-chain.

1. **Acyclicity.** If A composes into B and B into A, each inflates the
   other's attested income without bound and every downstream credit
   decision is poisoned. Enforced by `depth(source) < depth(principal)` — a
   cycle would need an account deeper than itself.
2. **Bounded depth.** `MAX_DEPTH` is fixed at compile time, at **4**.
3. **Bounded fan-in — not yet enforced.** `MAX_FANIN = 16` is measured, not
   chosen: the proving key for a *batched* fold circuit stops growing
   between fan-in 8 and 16, because PLONK pads to a power-of-two domain. But
   that batched circuit is not built. Today `foldAggregate` folds one source
   per call with no count of calls per principal, so fan-in into a principal
   is unbounded in-circuit — only depth (invariant 2) limits the graph. See
   [Composition](../concepts/composition.md) for what is and isn't checked
   today.
4. **Conservation.** Entitlement weights leaving a source never exceed
   100%. A source cannot promise away more than it earns.
5. **No double-counting per edge.** A given (source, principal, period)
   fold cannot be replayed — enforced by nullifier. This does not
   deduplicate a source that reaches a principal along more than one path;
   see [Composition](../concepts/composition.md).
6. **Attribution is not entitlement.** Attribution is what *counts toward*
   the principal; entitlement is what may be *claimed*. Only entitlement is
   conserved. A parent may see all of a subsidiary's revenue while owning
   60% of it.
7. **Tier monotonicity.** An aggregate is only as trustworthy as its
   weakest input, so the result is the numerically **highest** tier of its
   contributors. One tier-3 event in a set of tier-1 events yields a
   tier-3 aggregate.
8. **Derived identity only.** Authorization is never gated on
   `ownPublicKey()` — it is prover-claimed and unbound to the signer, so any
   caller can supply whatever the check expects. Identity is always a
   domain-separated hash of a witness-held secret. `ownPublicKey()` appears
   in this codebase exactly once, as a delivery destination.
9. **No disclosure without consent.** Being *able* to construct a proof is
   not permission to disclose one. A grant names one verifier and one exact
   set of predicate arguments, and its id is derived from everything it
   authorizes, so it cannot be widened after issue. No party other than the
   holder can issue one covering that holder.
10. **Predicates are append-only — a process guarantee, not a circuit
    one.** Each is its own circuit with its own verifier key. New market
    needs add predicates; they never redefine existing ones, because a
    verifier that pinned one must keep working forever. Nothing on-chain
    enforces this: there is no runtime verifier-key registry to check
    against. It holds because the maintainers hold it, and it is stated in
    CONTRIBUTING.md as a promise to verifiers rather than a coding standard.

Invariants 1–3 govern [Composition](../concepts/composition.md); 4 and 6
govern how entitlement and attribution differ on a composition edge; 5 and
7 govern how a [committed aggregate](../concepts/composition.md)
accumulates; 8 governs identity everywhere accounts appear, described in
[Accounts](../concepts/accounts.md); 9 and 10 govern
[disclosure and consent](../concepts/disclosure-and-consent.md) and the
[predicate registry](predicates.md).

Changes to any invariant are changes to the consensus surface and go
through a written proposal — see [Governance](../../governance/SCOPE.md).
