# The devnet level of Phase 1b is blocked upstream

**Date:** 2026-08-30
**Method:** ran a real devnet — three containers, a funded wallet, and real
submitted transactions — until the failure was unambiguous.
**Verdict:** the contract as designed **cannot currently be deployed** with any
released Midnight client stack. This is an upstream version split, not a defect
in this repository, and nothing in it can be coded around here.

## What does work

The devnet itself is fine, and the wallet path is fully exercised:

| | |
|---|---|
| `midnight-node` | 0.22.5 — healthy |
| `indexer-standalone` | 4.2.1 — healthy, serves `/api/v3` and `/api/v4` |
| `proof-server` | 8.1.0 — healthy |

`e2e/src/setup-deployer.ts` runs green: it derives a wallet, receives 10,000
NIGHT from the dev-preset genesis wallet, registers the NIGHT UTXOs for DUST
generation, and observes DUST accrue. **Two real transactions were submitted and
confirmed.** So the network, the wallet SDK, fee handling, and submission all
work. What fails is deploying *our* contract.

## The split

Compiling and deploying pull in **two different `@midnight-ntwrk/compact-runtime`
versions**, and they cannot both be satisfied:

| Path | Compiler | Emits `checkRuntimeVersion` | Has `jubjubSchnorrVerify` |
|---|---|---|---|
| Current toolchain | 0.34.0 (language 0.26.0) | `0.19.0` | **yes** |
| Older toolchain | 0.31.1 (language 0.23.0) | `0.16.0` | **no** |

| Client stack | Wants runtime | Ledger |
|---|---|---|
| `midnight-js` 4.1.1 (**latest**) via `compact-js` 2.5.1 | **0.16.0** | v8 |
| `midnight-js` 5.0.0-beta.7 via `compact-js` 2.5.5-rc.8 | **0.19.0-rc.0** | v9 |

So:

- **Deploy with the latest release** and the contract must be compiled by
  compiler ≤ 0.31.1 — which has no in-circuit Schnorr, and in-circuit issuer
  signature verification is the trust anchor of the entire design. Verified
  directly: `JubjubSchnorrSignature` is an *unbound identifier* at language 0.23.
- **Compile with the current toolchain** and the only client that matches is the
  5.0.0 beta line.

These are mutually exclusive today. The design is not wrong; the releases have
not met yet.

## The beta line was tried, and is not ready

Moving `e2e/` to `midnight-js` 5.0.0-beta.7 got materially further — it built the
deploy transaction and began executing the constructor — then hit three distinct
breaks in sequence:

1. `httpClientProofProvider` changed shape: it now requires a `zkConfigProvider`
   rather than a bare URL. *(worked around)*
2. **Ledger split.** The beta client uses `@midnightntwrk/ledger-v9@1.0.0-rc.3`
   while the released wallet SDK uses `@midnight-ntwrk/ledger-v8`. Passing a v8
   `LedgerParameters` into a v9 function fails with `expected instance of
   LedgerParameters`. The beta *wallet* line (`wallet-sdk-facade@5.0.0-beta.2`)
   is also on ledger-v9, so the full beta stack is self-consistent — but it is a
   different stack, not an upgrade of one package.
3. Moving the whole wallet stack to beta then failed on
   `wallet-sdk-facade@5.0.0-beta.2` importing `Clock` from
   `@midnight-ntwrk/wallet-sdk-utilities`, which it does **not declare as a
   dependency** and which exists only in `1.2.1`, not in the beta `1.0.0-beta.11`.
   Pinning `1.2.1` cleared that and surfaced a fourth break: `createKeystore` has
   a different signature in `wallet-sdk-unshielded-wallet@4.0.0-beta.2`.

Each break is individually surmountable. Together they mean running the devnet
slice today requires rewriting the wallet setup against an undocumented,
in-flight beta — and a green result would attest to that beta, not to anything
we would ship on.

`e2e/` is therefore left pinned to the **stable** line, where the wallet path
demonstrably works.

## What this does and does not invalidate

**Unaffected.** Every simulator-level result stands. The protocol logic, the
privacy properties, and all 229 tests run through
`@midnight-ntwrk/compact-runtime` 0.19.0 directly and do not involve the client
stack at all. The contract compiles to real ZK artefacts: a full `--zk` build of
`account.compact` produces prover and verifier keys for all thirteen circuits in
**1m54s**.

**Not yet demonstrated.** PLONK proof generation through the proof server, and
transaction submission carrying a contract call. Phase 1b remains at the
simulator level, and should be described that way.

## Re-check on any of these

1. A `midnight-js` 5.0.0 **stable** release — then the whole beta stack question
   resolves itself.
2. A `compact-js` release pinning `compact-runtime` **0.19.0** final rather than
   `0.19.0-rc.0`.
3. A `wallet-sdk-facade` release on ledger-v9 that declares its `Clock`
   dependency.

The cheap check is one command:

```bash
npm view @midnight-ntwrk/compact-js dependencies.@midnight-ntwrk/compact-runtime
```

If that prints `0.19.0`, re-run `e2e/` and this document is obsolete.
