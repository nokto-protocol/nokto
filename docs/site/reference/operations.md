# Operations

Everything in Nokto is an application of five operations.

| Operation | What happens |
|---|---|
| **Receive** | A registered issuer signs an income claim. Value enters the vault; a commitment is appended to the account's income log at the issuer's assurance tier. |
| **Compose** | A source account attributes its income to a principal, with an attribution weight and an entitlement weight. Cycles are rejected. |
| **Claim** | A principal exercises its entitlement. Value moves within the vault and reaches the holder on withdrawal. |
| **Grant** | A holder permits one verifier one predicate answer, time-bounded and revocable. Nothing else in the protocol creates this permission. |
| **Disclose** | A verifier receives a ZK proof that a predicate holds — and learns nothing else. |

An agent earning for its owner is one composition. A company's agents
composing into the company, and the company into its partners by equity, is
the same edge applied twice. Corporate capital structure is not a subsystem
here; it is a weight on an edge — see [Composition](../concepts/composition.md).

## Where each operation lives in the contract

The account contract is these operations composed into circuits, included
from separate part files and deployed as one contract:

| Operation | Circuit(s) |
|---|---|
| Receive | `recordIncome` |
| Compose | `createComposition` (create the edge), `foldAggregate` (fold a source's committed aggregate into a principal's) |
| Claim | `depositShielded`, `withdrawShielded` |
| Grant | `grantDisclosure`, `revokeGrant` |
| Disclose | `discloseIncomeAtLeast` — see [Predicates](predicates.md) |

`recordIncome` verifies an issuer's signature over the
[signed message](signed-message.md) before it lets any value accrue, and
checks the signed tier against the issuer's registered tier — a signature
alone is not enough to promote an issuer's own claim to a stronger tier
than it is registered for.

`createComposition` and `foldAggregate` are separate circuits because
creating an edge (a one-time act of consent from the source) and folding an
aggregate along it (a repeatable, bounded step, one source per call) are
different operations with different callers and different frequency — see
[Composition](../concepts/composition.md) for why aggregation is
hierarchical rather than a walk of the graph.

`depositShielded` and `withdrawShielded` operate on a contract-custodied
pooled coin. A contract enforces entitlement rules on shielded value only
while it custodies the coin — once value reaches a wallet, the holder
spends it with their own key, outside any contract, and entitlement rules
no longer apply.

`grantDisclosure` and `revokeGrant`, and the check every disclosure circuit
calls before doing anything else, are described in
[Disclosure and consent](../concepts/disclosure-and-consent.md).
