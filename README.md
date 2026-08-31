# Nokto

**Composable, privacy-preserving receiving accounts on [Midnight](https://midnight.network).**

> ## ⚠️ Alpha — do not use this for anything real
>
> This is early, unaudited, in-progress work, published so it can be read and
> discussed. It is **not** ready to be depended on.
>
> - **Not on npm.** The `@nokto-protocol/*` packages are not published. The code
>   samples below show the intended shape of the interfaces, not something you
>   can `npm install` today. Build from source if you want to run it.
> - **Never run against a real network.** Proof generation and transaction
>   submission are unproven — deployment is blocked on an upstream version split
>   ([details](docs/verification/2026-08-30-devnet-blocker.md)). Everything that
>   passes today passes in a simulator.
> - **Not audited.** No external review of the circuits or the cryptography. The
>   invariants are tested, which is not the same as being verified by someone
>   whose job is to break them.
> - **Interfaces will change.** Nothing here is stable, including the signed
>   message layout and the predicate registry, which are the two things designed
>   to be permanent once real. They are not real yet.
>
> **Do not put value, personal data, or production keys anywhere near this.**

Income arrives across accounts that do not compose. A rideshare platform, a marketplace, a
payment processor, a subscription biller, and increasingly an agent earning on someone's
behalf — each knows one fragment, none know the whole, and so none of it counts toward
credit. The person is, on paper, poorer and less creditworthy than they are in fact.

Nokto makes the fragments composable *and* provable without making them public. A lender
learns one number's relation to a threshold, and how far that number can be trusted. It does
not learn how many accounts contributed, which they were, or what any of them paid.

Nokto is an open protocol, Apache-2.0. This repository is the protocol: the contracts, the
circuits, and the packages anyone can build against. Nokto Platform maintains it, and builds
a commercial product on it — on the same terms as anyone else. When these packages publish,
its product will install them from the registry exactly as you would, and will never reach
past them by path or private hook.

## The five operations

| | |
|---|---|
| **Receive** | A registered issuer signs an income claim. Value enters the vault; a commitment is appended to the account's income log at the issuer's assurance tier. |
| **Compose** | A source account attributes its income to a principal, with an attribution weight and an entitlement weight. Cycles are rejected. |
| **Claim** | A principal exercises its entitlement. Value moves within the vault and reaches the holder on withdrawal. |
| **Grant** | A holder permits one verifier one predicate answer, time-bounded and revocable. Nothing else in the protocol creates this permission. |
| **Disclose** | A verifier receives a ZK proof that a predicate holds — and learns nothing else. |

An agent earning for its owner is one composition. A company's agents composing into the
company, and the company into its partners by equity, is the same edge applied twice.
Corporate capital structure is not a subsystem here; it is a weight on an edge.

## Packages

| Package | For |
|---|---|
| [`@nokto-protocol/schema`](packages/schema) | Types, constants, and conformance vectors. Zero runtime dependencies. |
| [`@nokto-protocol/sdk`](packages/sdk) | `prepare → prove → submit`, and `@nokto-protocol/sdk/verify` on its own. |
| [`@nokto-protocol/plugin-kit`](packages/plugin-kit) | Build a verifier or an issuer adapter. |

## Verifying a disclosure

A verifier needs one import. Not the SDK, not a Midnight client, not us.

```ts
import { verifyDisclosure } from '@nokto-protocol/sdk/verify';

const result = await verifyDisclosure(
  proof,
  {
    verifierId: MY_ID,
    challenge,          // issued by you, for this request
    threshold: 100_000n,
    minTier: 1,
    periodStart: 0n,
    periodEnd: 9_999_999_999n,
  },
  checkPlonkProof,
);

if (result.ok) {
  // The predicate holds. You know nothing else, by construction.
}
```

The claim is checked against what *you* asked for before the proof is checked at all — a
cryptographically valid proof of a different statement is the dangerous case, because it
looks like success.

## Writing a verifier

```ts
import { defineVerifier } from '@nokto-protocol/plugin-kit';

const lender = defineVerifier({
  name: 'my-lender',
  verifierId: MY_ID,
  predicate: {
    threshold: 100_000n,
    minTier: 1,
    periodStart: 0n,
    periodEnd: 9_999_999_999n,
    currency: 'USD',
  },
  onAccepted: (claim) => approve(claim.principalId),
});

// Publish exactly what a holder is being asked to permit.
const ask = lender.grantRequest();

// Then, per request:
const pending = lender.request(freshChallenge);
const decision = await lender.evaluate(pending, proof, checkPlonkProof);
```

You issue the challenge. Nothing is written on chain when a disclosure is made, so the
challenge is what makes a proof answer *this* request rather than an earlier one.

## Writing an issuer adapter

```ts
import { defineIssuerAdapter } from '@nokto-protocol/plugin-kit';

const adapter = defineIssuerAdapter<Payout>({
  name: 'my-rail',
  tier: 1,                       // the tier you are REGISTERED at
  toClaim: (p) => ({
    recipientId: p.accountId,
    amount: p.minorUnits,
    currency: 'USD',
    occurredAt: p.settledAt,
  }),
});

const message = adapter.build(payout, { claimNonce, issuerKeyId });
const claim = await adapter.sign(message, mySigner);
```

The kit never takes your signing key — you inject the signer. And the tier is not a claim the
adapter gets to make: the contract compares it against the on-chain registry and rejects a
mismatch, so overstating it only stops your claims working.

## Assurance tiers

| Tier | Meaning |
|---:|---|
| 1 | **Issuer-attested** — a registered issuer signed it, verified in-circuit against its registered key. |
| 2 | **Rail-observed** — observed on a payment rail, unsigned by the payer. |
| 3 | **Self-declared** — asserted by the holder. Provably unverified. |

Lower is stronger. A verifier states a minimum, and the tier is bound into the proven
statement — so a proof at tier 1 will not construct over tier-3 income. Self-declared income
cannot be presented as issuer-attested.

## Building from source

The only way to run this today — the packages are not published.

```bash
pnpm install
./contracts/build.sh          # add --zk for proving keys; it is slow
pnpm -r test
```

Requires the [Compact toolchain](https://docs.midnight.network). `docs/verification/` records
which versions were measured against, and what was found.

## Status

Phase 1a is built and tested **at the simulator level**: the protocol composes, and the
privacy properties hold at the state level — 229 tests, including the forgery each invariant
exists to prevent.

It has **not** been run against a devnet. Deployment is blocked upstream: the released client
stack requires `compact-runtime` 0.16.0, this contract is compiled against 0.19.0, and the
older compiler that emits 0.16.0 has no in-circuit Schnorr — which is the trust anchor of the
design. The [full analysis](docs/verification/2026-08-30-devnet-blocker.md) records what was
tried and the one command that says when to re-check.

So: the protocol logic is exercised and the privacy properties are asserted, but proof
generation and transaction submission are not yet demonstrated. Both matter, and only one of
them is done.

## Contributing

Contributions are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) has the setup and what a good
pull request looks like — most contributions are ordinary pull requests.

Changes to the consensus surface — the signed message layout, the predicate registry, tier
and binding-scheme semantics, the invariants, the ledger layout, the conformance vectors — go
through a written proposal first: [NIP-0000](docs/governance/nip/0000-process.md).

[GOVERNANCE.md](GOVERNANCE.md) says who maintains this and how decisions are made.
[SCOPE.md](docs/governance/SCOPE.md) says what is part of the protocol and what is built
above it. Vulnerabilities go to [SECURITY.md](SECURITY.md), never to an issue.
