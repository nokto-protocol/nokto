# Nokto Protocol — Design Specification

|  |  |
|---|---|
| **Repository** | `nokto-protocol/nokto` — public, Apache-2.0 |
| **Date** | 2026-08-29 |
| **Status** | Approved design. Phase 1 specified in implementation detail; Phases 2–5 are named milestones with acceptance criteria only. |

> **Everything in this repository is published permanently.** This document is written to be public. It contains no partner names, no commercial terms, no funding posture, and no operational procedure.

---

## 1. What Nokto is

Nokto is a Banking-as-a-Service kit on Midnight. It lets an application upgrade the *receiving account* it already gives its earners — drivers, couriers, sellers, creators, freelancers, and autonomous agents — into an open finance wallet that is privacy-preserving, composable, and usable as evidence of income.

The problem it addresses is specific. A person's income today arrives across many unconnected accounts: a rideshare platform, a delivery platform, a marketplace, a payment processor, a subscription biller, and increasingly an agent operating on their behalf. Each account knows one fragment. None of them compose. No institution can see the whole, so none of it counts toward credit. The individual is, on paper, poorer and less creditworthy than they are in fact.

Nokto makes the fragments composable *and* provable without making them public. A lender learns one number and how much it can be trusted. It does not learn what the user doesnt allow, like how many accounts contributed, which platforms they were, how long each has run, or what any individual payment was.

### 1.1 Why Midnight

The requirement is a proof about private data that a third party can verify without seeing the data. That is the shape of a ZK statement, and it is what Midnight provides natively: a public ledger for commitments and nullifiers, a circuit layer that proves statements over private witness data, and shielded value that moves without publishing amounts.

Nokto is not a privacy feature bolted onto a ledger. The central claim — *provable aggregate income, unprovable composition* — is not expressible without a ZK substrate.

---

## 2. The model

### 2.1 Vocabulary

This vocabulary is normative. `@nokto-protocol/schema` and every public interface use these terms.

| Term | Meaning |
|---|---|
| **Account** | A Nokto receiving account. Has a holder type, a subject binding, a vault position, and an income log. |
| **Holder** | What owns an account: `person`, `company`, or `agent`. |
| **Principal** | The account on the receiving end of a composition — the party to whom income is attributed. |
| **Source account** | The account on the earning end of a composition. |
| **Composition** | A directed link from a source account to a principal, carrying an attribution weight and an entitlement rule. |
| **Composition graph** | The set of all compositions. Directed and acyclic. |
| **Issuer** | A registered party that signs income claims. |
| **Income claim** | A signed statement that a specific amount was paid to a specific account by a specific issuer at a specific time. |
| **Assurance tier** | How strongly an income claim's origin is guaranteed. Part of every disclosure statement. |
| **Verifier** | Any party consuming a disclosure — a lender, a DeFi protocol, a counterparty. |
| **Disclosure** | A ZK proof that an aggregate predicate holds over a principal's composed income, at a minimum assurance tier. |

Graph-theoretic vocabulary (DAG, reachable set, fan-in, depth) appears only in §4, where circuit constraints are derived and precision matters more than familiarity.

### 2.2 The five operations

The entire protocol is one data structure and five operations.

**Receive.** A registered issuer signs an income claim. Shielded value enters the vault. A commitment to the income event is appended to the account's income log, stamped with the issuer's assurance tier.

**Compose.** A composition is created or revoked between a source account and a principal, carrying an attribution weight and an entitlement rule. Cycles are rejected.

**Claim.** A principal exercises its entitlement under a composition. Shielded value moves within the vault, and on withdrawal reaches the holder.

**Grant.** A holder permits one verifier to receive one predicate answer, bounded in time and revocable at will. Nothing else in the protocol creates this permission, and no other party can create it on the holder's behalf.

**Disclose.** A verifier receives a ZK proof that a predicate holds over the principal's composed income at or above a minimum assurance tier, at least for now. Later we can make different ZK proofs, depending on market needs, but always disclosed by the user with his permission under the ideia of selective disclosure/rational privacy. 

Everything else is an application of these five. Credit underwriting is a verifier. A DeFi protocol is a verifier. An agent earning for its owner is one composition. A company's agents composing into the company, and the company into its partners by equity, is the same composition type applied twice. Corporate capital structure is not a subsystem; it is a weight on an edge.

### 2.3 Agents are not a special case

An agent account is an account whose holder type is `agent`, with a composition to its owner. Nothing else differs. It receives income under the same rules, its income carries the same assurance tiers, and it composes upward under the same entitlement mechanics.

This is a deliberate design constraint, not an incidental one: **the moment agents require their own account type, their own circuits, or their own claim format, the design has gone wrong.** Holder type is polymorphic from the first line of `@nokto-protocol/schema` precisely so that the agent economy costs no additional protocol surface.

### 2.4 Assurance tiers

Origin guarantee is explicit, disclosable, and part of the proven statement.

| Tier | Name | Meaning |
|---|---|---|
| **1** | Issuer-attested | A registered issuer signed the income claim. The signature is verified inside the circuit against the issuer's registered key. |
| **2** | Rail-observed | Settlement was observed on a payment rail and attested by an observer registered for that rail. No cooperation from the paying platform. |
| **3** | Self-declared | Asserted by the holder. Provably unverified. |

A verifier states a minimum tier as part of its predicate. Because the tier is bound into the proven statement, tier-3 income cannot be silently presented as tier-1: a proof at `minTier = 1` simply will not construct over tier-3 events.

Tier *definitions* are public, because a verifier must be able to interpret one. The procedures by which a party earns the right to issue at a tier are operational and live in the platform.

---

## 3. Invariants

These are the properties on which correctness rests. Every one is enforced in-circuit, not merely by convention. §4 derives the circuit constraints from them.

1. **Acyclicity.** The composition graph is a DAG. If account A composes into B and B into A, each inflates the other's attested income without bound, and every downstream credit decision built on either is poisoned. Cycles are rejected at compose time.
2. **Bounded depth.** Composition chains have a maximum depth `MAX_DEPTH`, fixed at compile time.
3. **Bounded fan-in.** A principal folds at most `MAX_FANIN` sources per circuit invocation. Wider graphs are handled by batched accumulation across transactions, never by an unbounded loop.
4. **Conservation.** The sum of entitlement weights on all outgoing compositions from a source account never exceeds 1. A source cannot promise more than it earns.
5. **No double-counting.** An income event contributes to a given principal's aggregate exactly once, regardless of the number of paths between them. Enforced by nullifier.
6. **Attribution is not entitlement.** A composition's attribution weight (what counts toward history) and entitlement weight (what may be claimed) are independent fields. A company may attribute 100% of an agent's income for reporting while being entitled to 70% of it.
7. **Tier monotonicity.** An aggregate's assurance tier is the *minimum* tier across its contributing events. Mixing one tier-3 event into a set of tier-1 events yields a tier-3 aggregate.
8. **Derived identity only.** Authorization is never gated on `ownPublicKey()`. It returns a prover-claimed value with no binding to the transaction signer, so any check against it can be bypassed by any caller. Identity is always a domain-separated hash of a secret held in witness state.
9. **No disclosure without consent.** Every disclosure requires an active grant, scoped to one verifier and one set of predicate arguments, bounded in time and revocable. The capability to construct a proof is not permission to disclose one. A grant's identifier is derived from everything it authorizes, so a grant can never be widened after issue — only a new grant can authorize more — and no party other than the holder can issue one covering that holder.
10. **Predicates are append-only.** Each predicate is a distinct circuit with a distinct verifier key. New market needs add predicates; they never redefine existing ones. A verifier that pinned a predicate must keep working forever, because changing one silently invalidates every integration relying on it.

---

## 4. Midnight constraints that shape the design

Every constraint below was **re-verified by compiling and running code** on 2026-08-29 (Phase 1a Task 1). Nothing was refuted. Where execution disagreed with the documentation this section was written from, the text below is the executed result and the original claim is noted. Full evidence and toolchain pins: `docs/verification/2026-08-29-assumptions.md`.

### 4.1 Compact is a bounded language

Recursion is disallowed. Loop bounds must be resolvable at compile time. A circuit cannot traverse a structure whose depth or width is unknown when the circuit is compiled.

**Compact also has no mutable locals.** `const` is the only binding form; assignment is legal only to ledger ADT fields. An accumulating fold therefore cannot be written as a loop over an accumulator at all — it is an unrolled chain of `const` bindings, one per contributor, emitted by a generator. `fold` is a reserved keyword and cannot name a circuit.

**Consequence — this is the single most design-shaping constraint in the system.** "Aggregate everything reachable from this principal" is *not* expressible as one circuit. The design therefore uses:

**Hierarchical accumulation.** Every account maintains a committed running aggregate of its own income — total, period bounds, and minimum assurance tier. A composition does not walk the subtree beneath it. It folds a source account's *already-committed aggregate* into the principal's, in one bounded step, applying the attribution weight.

Depth becomes repeated bounded folds rather than one unbounded walk. Each fold is `O(1)` in circuit size. `MAX_FANIN` sources fold per invocation; a principal with more sources accumulates across several transactions, tracking progress in ledger state — the batching pattern Midnight's own `changePin` circuit uses for exactly this reason.

**`MAX_FANIN` is 16, chosen from measurement.** Circuit instructions grow linearly with fan-in, but the proving key does not: it doubles from N=2 to 4 to 8 and then stops, growing only ×1.01 from 8 to 16. PLONK pads to a power-of-two domain, so 8 and 16 cost the same to prove — picking 8 pays for 16 and uses half of it. N=32 is out of reach: its compile alone ran 13m42s at 15.9 GB resident without finishing. The verifier key is 2,119 bytes at every fan-in, so on-chain verification cost does not depend on fan-in at all.

Because the fold is generated rather than parameterised, `MAX_FANIN` lives in contract source. The `@nokto-protocol/schema` constant records what the deployed contract was generated with; a test asserts the two agree.

This is not a workaround. It is strictly better: a disclosure proof's cost is independent of how large the graph beneath the principal is, so a person with forty income sources proves as cheaply as one with two.

### 4.2 Shielded value is contract-custodied, and delivery is pull-only

Two findings, both load-bearing:

- **A contract enforces rules on shielded value only while it custodies the coin.** Once value sits in a user's wallet, they spend it with their own key, outside any contract. Entitlement rules are therefore enforceable only on vault-held value.
- **`sendShielded` creates no coin ciphertext.** A contract can send value to any public key — the output records the target faithfully — but it can only *tell* the caller. Verified by execution: a payment to the caller and a payment to an arbitrary third party produce structurally identical outputs carrying `coinInfo` and `recipient` and nothing else. Neither carries an encrypted note a recipient could scan the chain for. A non-caller would have to learn the coin's nonce out of band to ever spend it, which is not something a protocol can depend on.

**Consequence.** An issuer cannot push income into a holder's wallet. Income lands in the **vault**, the holder's position is tracked as commitments, and the holder **pulls** on withdrawal as the transaction caller. Nokto's custody model is therefore a platform consequence, not a preference — and it is exactly what makes entitlement enforceable at all.

Both findings were confirmed by compiling and running code, not by reading documentation. See `docs/verification/2026-08-29-assumptions.md`.

`midnight-ledger`'s `token-vault.compact` integration test is the working reference for the deposit / merge / withdraw lifecycle, including the consume-and-recreate pattern for merging a new deposit into an existing vault coin.

### 4.3 Shielded balances are never public

The chain records commitments and nullifiers, not amounts. There is no shielded equivalent of `unshieldedBalance()`. A contract that needs to know who holds what must track it itself, and must not write balances to the ledger — doing so publishes exactly what shielding protects.

**Consequence.** Per-account vault positions are commitments in a `HistoricMerkleTree`, never ledger integers. The public ledger holds tree roots, nullifier sets, the issuer registry, and composition metadata. It never holds an amount.

### 4.4 Coins are immutable

Shielded value lives in immutable coins. Changing an amount means consuming the coin and creating a new one. Fresh coins (`ShieldedCoinInfo`) are spent with `sendImmediateShielded`; committed coins (`QualifiedShieldedCoinInfo`, carrying `mt_index`) with `sendShielded`.

**Consequence.** Every vault mutation is consume-and-recreate. Nonces derive deterministically via `evolveNonce` from a private seed.

### 4.5 In-circuit issuer signatures are proven practice

Schnorr signatures over Jubjub — Midnight's native embedded curve — verify inside a circuit. **`jubjubSchnorrVerify` is already in the standard library**, so no hand-rolled `schnorr.compact` module is needed:

```compact
jubjubSchnorrVerify<size>(
  message: Vector<size, Field>,
  signature: JubjubSchnorrSignature,   // { announcement: JubjubPoint, response: Field }
  verifyingKey: JubjubPoint
): Boolean
```

**The signed message is a vector of field elements, not bytes.** Any byte-oriented canonical encoding is unusable here; the canonical signed message is a fixed-length `Vector<n, Field>`, and the append-only versioning rule applies to that layout.

**`jubjubSchnorrVerifyingKey` is not in scope in-circuit.** Key derivation is off-chain only, so an issuer's verifying key is derived off-chain and registered on-chain as a `JubjubPoint`. Note also that the argument order differs between the two sides: in-circuit `(msg, sig, vk)`, TypeScript `(rtType, msg, verifyingKey, sig)`.

Midnight's **ZK Loan DApp is structurally the same pattern Nokto needs**: a trusted attestation provider signs data off-chain, the provider's public key is registered on-chain, the circuit verifies the signature over private witness data, and only the outcome reaches the ledger. Nokto generalises it from one provider and one credit record to a tiered registry over a composition graph.

**Consequence, and a security requirement.** The signed message must bind the income claim to the recipient account's identity. Without that binding, any holder who observes a valid signature can replay it into their own account.

### 4.6 Merkle trees

`MerkleTree<n, T>` and `HistoricMerkleTree<n, T>`, depth `1 < n ≤ 32`. `HistoricMerkleTree.checkRoot` accepts historic roots, which matters because income logs are append-heavy and every insert would otherwise invalidate outstanding proofs. Confirmed at depth 20 and 1,000 leaves: a path snapshotted at 50 leaves still verifies after 30 further insertions, while the same stale path against a plain `MerkleTree<20>` is rejected.

**Consequence.** Income logs and vault positions use `HistoricMerkleTree`. `findPathForLeaf` measured 4.1× slower than `pathForLeaf` at 1,000 leaves and degrades from there, so the SDK tracks leaf indices and never scans.

**A silent footgun.** `insert` and `insertHash` are not interchangeable, and mismatching them fails *quietly* — `checkRoot` returns false rather than raising, producing a contract that compiles, runs, and rejects every valid proof:

| Insert | Circuit-side root helper | TypeScript lookup |
|---|---|---|
| `insert(leaf)` | `merkleTreePathRoot<n, T>(path)` | `findPathForLeaf(rawLeaf)` |
| `insertHash(hash)` | `merkleTreePathRootNoLeafHash<n>(path)` | `pathForLeaf(index, hash)` |

Every component touching a Merkle tree states which pairing it uses.

### 4.7 Midnight Passport is not shipped, so subject binding is a seam

Midnight Passport is still in development. Nokto cannot depend on it in Phase 1,
and must not be built in a way that assumes it.

What Nokto can establish today is **self-asserted**: a holder proves control of
the secret behind their subject id and declares their own holder type. That is a
proof of key control and nothing more — it does not establish that the holder is
a person, a company, or the operator of a given agent. Any product claim beyond
that is unsupported until a stronger scheme exists.

The design treats the binding *mechanism* as replaceable rather than assumed:

- **A subject id never comes from the passport.** It is derived from the
  holder's own secret (§3, invariant 8). Accounts, income logs, and compositions
  all reference the subject id, so re-binding a subject under a stronger scheme
  leaves every one of them intact. A binding is metadata *about* a subject, never
  the subject's identity. Deriving a subject id from a passport would turn the
  eventual swap into a migration of the entire ledger.
- **Every binding records the scheme that produced it.** Scheme ids are
  append-only, exactly like predicates. `SelfAsserted` is issuable today;
  `MidnightPassport` is reserved and deliberately not issuable, so a deployment
  cannot mint a binding it is unable to back.
- **Consumers ask for a minimum scheme, never for a specific registry.** The
  predicate exists now, so the day Passport ships no consumer changes in order to
  demand it — and a verifier can refuse self-asserted bindings immediately.

**Consequence.** Binding strength is a second assurance axis alongside income
tiers (§2.4). A verifier states both: how well the income is attested, and how
well the subject earning it is bound. Phase 1 answers the first honestly and the
second weakly, and says so rather than implying otherwise.

---

## 5. Repository architecture

**The `contracts/` subdirectories are Compact modules composed into a single deployed contract, not separately deployed contracts.** This follows directly from the registry model and from §4.2: there is one vault, so there is one custodying contract. Per-account state is held as commitments within it (§6.1), not as a contract instance per account — which is also what keeps per-account cost near zero at gig-economy scale. The directory split is for readability and testing, and the module boundaries are enforced by Compact's static module system.

```
contracts/
├── passport/          INTERIM subject binding; replaceable — see §4.7
├── account/           receiving account — vault position, income log, committed aggregate
├── composition/       composition graph — create/revoke, acyclicity, weights, rules
├── issuer-registry/   registered issuer keys bound to assurance tiers
├── consent/           user-issued disclosure grants — issue, revoke, verify
├── disclosure/        aggregate predicate circuits, each gated on a grant
├── entitlement/       claim circuit — folds and moves value per rule
└── lib/
    ├── schnorr.compact    in-circuit Jubjub Schnorr (until stdlib ships jubjubSchnorrVerify)
    └── identity.compact   domain-separated derived identity
packages/
├── schema/            @nokto-protocol/schema
├── sdk/               @nokto-protocol/sdk
└── plugin-kit/        @nokto-protocol/plugin-kit
examples/
├── reference-verifier/     a minimal lender consuming a disclosure
└── reference-issuer/       a minimal issuer producing signed income claims
docs/
└── governance/SCOPE.md                   what the protocol is, and what sits above it
```

### 5.0 A note on the npm scope

Packages publish under **`@nokto-protocol`**, matching the GitHub organisation
exactly, so an integrator who finds the repository finds the packages and vice
versa.

The bare `@nokto` scope was unavailable — reserved, with zero published
packages. That makes it a candidate for npm's name-dispute process for
inactive names, worth filing in parallel, but not worth blocking on. If it is
ever released, add it as an alias; do not migrate. A published package name is
permanent in practice, because every integrator's lockfile pins it.

### 5.1 `@nokto-protocol/schema`

The wire contract, and the most consequential package in the repository. **Zero runtime dependencies.** Strict semantic versioning: a breaking change here breaks every integrator, every plugin, and the platform simultaneously.

Defines: the account and holder model; the composition record with its attribution and entitlement fields; the income-claim format and its signed-message layout; the assurance-tier enumeration; the disclosure predicate language; the issuer-registry entry format; the **protocol parameters** `MAX_DEPTH` and `MAX_FANIN` (§3, §4.1); the disclosure-grant record and the append-only **predicate registry** (§3, invariants 9 and 10); and the conformance vectors that make all of the above testable by a third party.

`MAX_DEPTH` and `MAX_FANIN` live here rather than in the contracts because a verifier and an integrator both need them to reason about what a proof covers, and because they must be identical across the contracts, the SDK, and every plugin. They are compile-time constants in circuit code and normative constants in the schema; the two must never disagree, and a conformance vector asserts they do not.

**The signed-message layout is the highest-risk element in the package.** It is the exact byte sequence an issuer signs and a circuit verifies. A change to it invalidates every previously issued claim. It is versioned independently of the package and is append-only.

### 5.2 `@nokto-protocol/sdk`

Builds operations, generates proofs, submits transactions, verifies disclosures. Wraps `@midnight-ntwrk/*`.

Its API follows **`prepare → prove → submit`**, adapted from the custody-preserving `quote → sign → execute` grammar common to wallet-service APIs. `prepare` returns an unproven operation plus the inputs a prover needs; `prove` generates the ZK proof locally; `submit` broadcasts. Because proof generation on Midnight is client-side regardless, this grammar keeps private witness data on the caller's machine by construction rather than by policy.

`verifyDisclosure()` is deliberately dependency-light and standalone: a verifier must be able to check a Nokto proof without adopting the rest of the SDK.

### 5.3 `@nokto-protocol/plugin-kit`

Two extension surfaces, both of which third parties must be able to build against without Nokto's involvement — which is precisely what places them in the public repository:

- **Verifier plugins** consume disclosures. A lender, a DeFi protocol, a landlord, a counterparty.
- **Issuer adapters** produce signed income claims. A payment processor adapter, a marketplace adapter, a rail observer.

### 5.4 Scope

Part of the protocol, because verification requires it or an integrator requires it: the schema, the contracts and circuits, the SDK, the plugin kit, the assurance-tier definitions, the issuer-registry format and its verification logic, the disclosure predicate language, the reference implementations.

Built above the protocol, because it is operational, commercial, or regulatory rather than a mechanism the chain enforces: issuer signing keys and the service that issues with them; the diligence by which an issuer is admitted to a tier; KYC/KYB; custody operations and key management; payment rails and reconciliation; the money ledger; underwriting models; operator consoles; jurisdiction and licensing adapters. Anyone may build these; the protocol requires no particular one of them. See [SCOPE.md](../../governance/SCOPE.md).

The test, unchanged from this repository's founding rule: **anyone verifies; only a registered issuer issues.** The day a verifier needs private code to check a Nokto proof, the trust model has broken.

---

## 6. Data model

### 6.1 On-chain (public ledger)

Roots, sets, and registries. Never an amount, never a balance, never a holder identity in the clear.

| Field | Type | Purpose |
|---|---|---|
| `passports` | `HistoricMerkleTree<20, Bytes<32>>` | Subject binding commitments; the commitment covers the scheme, so two schemes never collide (§4.7) |
| `issuers` | `Map<Bytes<32>, IssuerRecord>` | Registered issuer key → tier, status, rail |
| `incomeLog` | `HistoricMerkleTree<24, Bytes<32>>` | Income-event commitments across all accounts |
| `vaultPositions` | `HistoricMerkleTree<20, Bytes<32>>` | Per-account vault position commitments |
| `compositions` | `HistoricMerkleTree<16, Bytes<32>>` | Composition commitments |
| `spentNullifiers` | `Set<Bytes<32>>` | Prevents double-claim and double-count |
| `revokedCompositions` | `Set<Bytes<32>>` | Composition revocation |
| `grants` | `HistoricMerkleTree<18, Bytes<32>>` | Disclosure-grant commitments |
| `grantExpiry` | `Map<Bytes<32>, Uint<64>>` | Grant validity bound |
| `revokedGrants` | `Set<Bytes<32>>` | Grant revocation |
| `shieldedVault` | `QualifiedShieldedCoinInfo` | The custodied coin |
| `hasVault` | `Boolean` | Vault initialised |

### 6.2 Private (witness state)

Income events with amounts, issuer signatures, holder secrets, composition rules in the clear, leaf indices for `pathForLeaf`, and the running aggregate preimages.

### 6.3 The committed aggregate

The structure that makes §4.1 work. Each account commits to:

```
AccountAggregate {
  total:        Uint<128>   // weighted income accumulated
  periodStart:  Uint<64>    // block time
  periodEnd:    Uint<64>
  minTier:      Uint<8>     // minimum assurance tier across contributors
  eventCount:   Uint<64>
  foldNonce:    Bytes<32>   // ordering, replay protection
}
```

Committed with `persistentCommit` under a domain separator. A fold verifies the source's committed aggregate, applies the attribution weight, updates the principal's, and nullifies the fold so the same source aggregate cannot be folded twice into the same principal in the same period.

---

## 7. Phase 1 — implementation detail

### 7.1 Phase 1a — protocol foundation

**Task 0, blocking everything else: re-verify §4 by execution. — Done, 2026-08-29.** All five assumptions confirmed by contracts that compile *and run*; nothing refuted. Four findings changed this document: `MAX_FANIN` is 16 rather than a guess, `jubjubSchnorrVerify` is already in the standard library and takes a field-element message rather than bytes, Compact has no mutable locals so the fold is generated rather than looped, and the delivery constraint is about informing a recipient rather than reaching one. Evidence and toolchain pins: `docs/verification/2026-08-29-assumptions.md`.

Then, in order:

1. **`@nokto-protocol/schema`** — types, the signed-message layout as a fixed-length `Vector<n, Field>` (§4.5), the predicate language, conformance vectors. Nothing depends on Midnight; this package is pure data.
2. **`lib/identity.compact`** — derived identity. In-circuit signature verification needs no module of ours: `jubjubSchnorrVerify` is in the standard library (§4.5). The recipient-binding requirement of §4.5 is enforced in the income-log circuit and tested by a replay-attack test that must fail.
3. **`issuer-registry`** — register, revoke, resolve key → tier.
4. **`passport`** — interim subject binding behind the `lib/subject` seam (§4.7). Self-asserted only; Midnight Passport is reserved, not implemented.
5. **`account`** — vault deposit/withdraw following `token-vault.compact`; income log append with in-circuit signature verification; committed aggregate maintenance.
6. **`composition`** — create with acyclicity and conservation checks, revoke.
7. **`entitlement`** — the bounded fold; claim against an entitlement weight.
8. **`disclosure`** — the aggregate predicate circuit, with `minTier` bound into the statement.
9. **`@nokto-protocol/sdk`** — `prepare → prove → submit`, plus standalone `verifyDisclosure()`.
10. **`@nokto-protocol/plugin-kit`** and both reference implementations.

**Acceptance.** Every contract compiles *and executes*. Conformance vectors pass. Every invariant in §3 has a test that proves the violating case is rejected — an attempted cycle, an over-100% entitlement sum, a double-fold, a replayed issuer signature, a tier-1 proof over tier-3 income, and an authorization attempt via `ownPublicKey()`.

### 7.2 Phase 1b — vertical slice

Joint with the platform. The public repository's contribution:

A registered issuer signs an income claim → `Receive` lands shielded value in the vault and appends the commitment at tier 1 → one `Compose` links the source account to a principal → `Disclose` produces a proof that composed income over a period exceeds a threshold at tier ≥ 1 → the reference verifier checks it with `verifyDisclosure()` alone.

**Acceptance.** The slice runs end-to-end on a local devnet. It runs *identically* with holder type `agent` as the earner — same circuits, same claim format, no agent-specific code path. The verifier learns the predicate result and nothing else; a test asserts that the number of contributing accounts, their identities, and the individual amounts are all absent from the transaction and the proof.

---

## 8. Later phases

| Phase | Scope | Acceptance |
|---|---|---|
| **2** | Multi-level composition; corporate capital rules; entitlement claim in production form | A three-level chain (agent → company → partners) folds correctly with equity-weighted splits; batched accumulation handles fan-in above `MAX_FANIN` |
| **3** | Rail-observed tier 2; observer registry | A tier-2 claim is issued without paying-platform cooperation and is provably distinguishable from tier 1 by a verifier |
| **4** | Verifier and issuer plugin ecosystem | A third party builds and ships both plugin types using only public packages and public docs |
| **5** | DeFi composability | A disclosure is consumed as collateral input by an external protocol without Nokto's involvement |

---

## 9. Risks

**The signed-message layout is effectively permanent.** Claims signed under it must verify forever; issuers will not re-sign history. Treat it as an append-only format from the first commit.

**`MAX_DEPTH` and `MAX_FANIN` are compile-time and therefore hard to change.** They are baked into circuit shape, and raising them later means new circuits, new verifier keys, and a migration for every account. Choose deliberately in Phase 1a, with the three-level corporate case (agent → company → partner) as the floor, and document the reasoning.

**Contract-held shielded funds are less unlinkable than wallet-held ones.** Midnight shields the value and type of contract-held funds, but holding and releasing them is linked to the contract. The vault model is forced by §4.2, so this is a cost to disclose honestly in user-facing documentation, not a defect to hide.

**`jubjubSchnorrVerify` has not shipped in the standard library.** Phase 1 carries a hand-rolled polyfill. Plan the swap, and pin the toolchain version so the polyfill's behaviour cannot drift underneath the issued claims.

**Midnight moves fast and breaks compatibility.** Pin every `@midnight-ntwrk/*` version, verify by execution rather than recall, and re-run the §4 verification suite on every toolchain bump.

**A membership proof hides you only among the other members.** Early on, the anonymity set is small enough that disclosure privacy is weak in practice. State this plainly rather than overclaiming, and do not market unlinkability that the current set size does not support.
