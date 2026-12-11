# Building from source

The only way to run Nokto today — the `@nokto-protocol/*` packages are not
published to npm, and each carries `"private": true` to stop an accidental
`npm publish`. Every install instruction on this site means clone and build,
never install.

```bash
pnpm install
./contracts/build.sh          # add --zk for proving keys; it is slow
pnpm -r test
```

`./contracts/build.sh` skips ZK proving-key generation by default; pass
`--zk` to generate them.

This requires the [Compact toolchain](https://docs.midnight.network).
The [current release record](../releases/v0.1.0.md) records which toolchain versions
this codebase was measured against, and what was found — recalled knowledge about
Compact and the Midnight SDKs drifts between versions, so that record,
not memory, is the source of truth for what actually compiles and runs here.

## What passes today

Phase 1a is built and tested **at the simulator level**: the protocol
composes, and the privacy properties hold at the state level — 229 tests,
including the forgery each invariant exists to prevent.

It has **not** been run against a devnet. The contract is compiled against
`compact-runtime` 0.22.0, the same version the released Midnight.js 6 client
stack uses, and the end-to-end package type-checks against that stack — but
deploy, proof generation and submission have not been run.

So: the protocol logic is exercised and the privacy properties are asserted,
but proof generation and transaction submission are not yet demonstrated.
Both matter, and only one of them is done today.

## Packages this builds

| Package | For |
|---|---|
| `@nokto-protocol/schema` | Types, constants, and conformance vectors. Zero runtime dependencies. |
| `@nokto-protocol/sdk` | `prepare → prove → submit`, and `@nokto-protocol/sdk/verify` on its own. |
| `@nokto-protocol/plugin-kit` | Build a verifier or an issuer adapter — see [Guides](../guides/write-a-verifier.md). |

Contributions are welcome — the repository's `CONTRIBUTING.md` has the setup
and what a good pull request looks like. Changes to the consensus surface —
the signed message layout, the predicate registry, tier and binding-scheme
semantics, the invariants, the ledger layout, the conformance vectors —
start with an issue before any code is written, described in
[CONTRIBUTING.md](../../../CONTRIBUTING.md).
