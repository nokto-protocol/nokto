# Ledger 9 toolchain — design

Closes issue #1: *Pinned toolchain is ledger 8; ledger 9 networks reject its transactions.*

## Intent

Every public Midnight network runs ledger 9. `toolchain.json` pins the ledger 8 stack
(compiler 0.34.0, `compact-runtime` 0.19.0, `ledger-v8`, Midnight.js 4.1.1), so nothing this
repository builds can transact on a current network. This change moves the protocol onto
the **newest published** Midnight stack, so the protocol builds against what networks accept
today.

"Newest published" is a decision: where the support matrix lists something older than the
newest release, this change still takes the newest, and the release record says where the two
differ.

## Goals

- `toolchain.json`, every workspace `package.json`, every contract `pragma`, and the current
  release record name the newest published versions, and `pnpm check`, `pnpm site:build` and
  the contract suite all pass on them.
- The contract tests pass on the new `compact-runtime`.
- `e2e/` compiles against the new client stack. It does not need to deploy (see Non-goals).
- The toolchain check understands the npm scope move, so the bump cannot slip a dependency
  past it.
- The release record, `CLAUDE.md` and `capabilities.md` stop saying the devnet level is
  blocked by a version split. With this change, that statement is no longer true.

## Non-goals

- **Deploying or calling the contract on a network.** Proof generation and submission stay
  unproven here, and the record says so.
- Any change to contract logic or circuit behaviour.
- Cutting a new release. Per `docs/site/releases/index.md`, an upstream bump re-verifies the
  current record. It does not cut a release.
- Publishing `@nokto-protocol/*` to npm.

## When the work contradicts a rule

The project is young, and its rules are not fixed. That covers this doc's anti-goals and
gates, and the repository's own rules (release records, the toolchain check). When the work
contradicts one, the rule is reviewed, not just obeyed or quietly bent. How much review depends
on how serious the contradiction is:

- **Minor.** The rule's intent still holds, and only its wording or a detail gets in the way.
  The builder adjusts the rule, says so in the stage's commit message, and updates this doc.
- **Significant.** Following the rule would cost real work or block a stage, or bending it
  would weaken what the rule protects. The builder stops, writes down the contradiction and
  the options, and the maintainer decides before the stage continues.

Either way, the change to the rule is explicit and recorded. It is never a silent exception.

## Anti-goals

These would make the change a failure even if everything compiled. They are rules in the sense
above.

- Loosening the toolchain check, even temporarily, to get an intermediate state through CI.
- Version ranges (`^`, `~`, `latest`) anywhere in a Midnight pin.
- One package pinned under both scopes, or a package left on the old scope after it has moved.
- The record claiming anything about proofs or transactions that this change did not execute.

## Target versions

Newest on npm as of 2026-12-09. The builder re-checks each with `npm view` at the start of the
stage that pins it, and takes a newer patch if one has appeared, recording it.

| | From | To |
|---|---|---|
| Compact CLI | 0.5.2 | 0.5.3 |
| Compiler | 0.34.0 | 0.37.0 |
| Language | 0.26.0 | whatever 0.37.0 reports |
| `compact-runtime` | `@midnight-ntwrk/` 0.19.0 | `@midnight-ntwrk/` 0.22.0 (scope: see below) |
| `compact-js` | `@midnight-ntwrk/` 2.5.1 | `@midnightntwrk/` 6.1.0 |
| Ledger | `@midnight-ntwrk/ledger-v8` 8.1.1 | `@midnightntwrk/ledger-v9` 1.0.2 |
| `midnight-js-*` (5 packages) | `@midnight-ntwrk/` 4.1.1 | `@midnightntwrk/` 6.0.0 |
| `midnight-js-network-id` | `@midnight-ntwrk/` 4.1.1 | removed: it has no 6.x, and `setNetworkId` is gone |
| `wallet-sdk-abstractions` | 2.1.0 | `@midnightntwrk/` 3.0.0 |
| `wallet-sdk-address-format` | 3.1.2 | `@midnightntwrk/` 4.0.1 |
| `wallet-sdk-dust-wallet` | 4.1.0 | `@midnightntwrk/` 5.1.0 |
| `wallet-sdk-facade` | 4.0.1 | `@midnightntwrk/` 5.0.1 |
| `wallet-sdk-hd` | 3.0.2 | `@midnightntwrk/` 4.0.0 |
| `wallet-sdk-shielded` | 3.0.1 | `@midnightntwrk/` 4.0.1 |
| `wallet-sdk-unshielded-wallet` | 3.1.0 | `@midnightntwrk/` 4.0.1 |

## Constraints

**The npm scope is moving, not moved.** Midnight is republishing its packages from
`@midnight-ntwrk/` to `@midnightntwrk/`, both by the same publisher. `midnight-js-contracts`
and `compact-js` are deprecated on the old scope with "Moved to @midnightntwrk/…". Others
(`compact-runtime`, `ledger-v9`, the wallet SDK) publish the same version under both, without a
notice. Midnight.js stops at 5.0.1 on the old scope, so `npm view` on the old name reports a
version that is not the newest.

**`compact-runtime` has to stay on the old scope.** `@midnightntwrk/compact-js@6.1.0` and
`@midnightntwrk/midnight-js-protocol@6.0.0` both depend on `@midnight-ntwrk/compact-runtime`
0.22.0 (source: `npm view … dependencies`, 2026-12-09). Pinning the new-scope copy would put
two copies of the runtime in one tree.

**Every other package follows its dependents onto the new scope.** Checked the same way: the
Midnight.js 6.0.0 packages, `compact-js` 6.1.0 and the wallet SDK 5.x line depend on
`@midnightntwrk/ledger-v9`, `@midnightntwrk/wallet-sdk-*` and `@midnightntwrk/midnight-js-*`.
None of them depends on an old-scope copy of the ledger or the wallet SDK. So the ledger objects
Midnight.js and the wallet pass to each other come from one package, and the table above is
consistent. The only old-scope packages in the tree are `compact-runtime` and the transitive
`onchain-runtime-v3`.

**If the 0.37.0 compiler's generated code imports `@midnightntwrk/compact-runtime`**, the
contracts and `compact-js` would need different copies of the runtime. *(Builder's call,
settled here.)* Stage 2 checks the generated import as its first step, before changing
anything else. If it is the new scope, the finding is recorded. That contradicts the "one
package under both scopes" anti-goal, and it counts as **significant** under *When the work
contradicts a rule*: the options (two runtimes in the tree, pinning both, or waiting for an
upstream fix) go to the maintainer before stage 2 continues.

**What the checks enforce** (read from the source, not assumed):

- `scripts/check-toolchain.mjs`, in `pnpm check`: every workspace pin equals
  `toolchain.json`, every Midnight dependency is in `toolchain.json`, every contract pragma
  matches `compact.language`. It recognises Midnight packages by the prefix
  `MIDNIGHT_SCOPE = '@midnight-ntwrk/'` (`website/shared/src/toolchain.ts:161`), so today a
  `@midnightntwrk/*` dependency would pass unchecked.
- `website/docs/scripts/collect-content.mjs`, in `pnpm site:build`: the current release page's
  frontmatter `toolchain:` equals `toolchain.json`, and every pinned version string appears in
  its *Verified against* section.
- `contracts/build.sh` refuses to compile when the installed CLI or compiler differs from the
  pins. The `contracts` CI job installs the pinned compiler and runs the contract suite.
- `e2e/` has no type-check and nothing gates it. `e2e/package.json` names a
  `src/vertical-slice.ts` that does not exist.
- `e2e/src/deploy.ts` imports the generated contract from `contracts/managed/account-zk/`, which
  is gitignored and produced only by a `--zk` build. The `check` CI job has no Compact
  toolchain, so it cannot type-check `e2e/`.

So every pin change has to land in `toolchain.json`, every `package.json` that pins it, the
`v0.1.0.md` frontmatter and its *Verified against* table, **in the same commit**, or that
commit fails CI.

## Approaches

Three ways were considered:

- **A. One change, everything at once.** Smallest diff. When the contract suite fails,
  nothing says whether the compiler, the runtime or the client stack caused it, and
  `compact-js` jumps four major versions.
- **B. One branch, in stages, each a passing commit.** Chosen. A failure is located to one
  half of the stack, and every commit is a state that can be returned to.
- **C. Two pull requests, compiler side then client side.** Cleaner history, but a
  half-bumped `toolchain.json` cannot pass the check between the two without loosening it,
  which is an anti-goal.

## Working save points

This is the rule the plan is built on, and it is requested, not incidental: **every stage ends
in exactly one commit, and that commit passes its stage's gate.** No commit leaves a stage half
done. No stage starts until the previous commit is green.

- The branch is pushed and a **draft pull request is opened after stage 1**, so CI's `check` and
  `contracts` jobs run on every save point, not just on the last one. A red CI run on a stage's
  commit means the stage is not done. Fix it in that stage before starting the next.
- Each stage's gate is listed below and is run locally before the commit, and CI confirms it.
- When a stage's gate cannot pass without work that belongs to a later stage, the stage is
  re-cut. A gate is changed only as a rule review (see *When the work contradicts a rule*),
  never to get one commit through.
- The commit message names the stage, for example
  `build(toolchain): stage 2/4 — compiler 0.37.0, compact-runtime 0.22.0`.

## The stages

### Stage 1 — Teach the check the new scope

- `toolchain.ts` recognises both `@midnight-ntwrk/` and `@midnightntwrk/` as Midnight
  packages, for pin matching and for `assertMidnightDepsPinned`.
- A short, explicit list of **packages known to have moved** (for now, `compact-js` and the
  `midnight-js-*` family) is rejected under the old scope, with the reason beside it, in the
  same style as `UNPINNED_MIDNIGHT_DEPS`. `compact-runtime` is deliberately not on it (see
  Constraints). *(Adjusted in stage 3, minor: the list also names `ledger-v9` and the seven
  `wallet-sdk-*` packages. They carry no deprecation notice, but their dependents import the
  new scope, which is the same reason.)* *(Superseded at final review: a list of moved packages
  misses any package not yet written onto it — `midnight-js-utils`, `midnight-js-protocol`,
  `midnight-js-fetch-zk-config-provider` and `midnight-js-network-id` are all deprecated "Moved
  to @midnightntwrk/…" and none was listed. The check is now an allow-list:
  `assertMidnightScopes` rejects every `@midnight-ntwrk/*` dependency except the names in
  `OLD_SCOPE_ALLOWED` in `scripts/check-toolchain.mjs` — today only `compact-runtime`, with its
  reason beside it — and rejects one package name declared under both scopes.)*
- The rejection only fires on stage 3's pins. At stage 1, today's old-scope pins of moved
  packages must still pass, or the stage-1 commit could not be green. The builder decides how:
  for example, the list starts empty and stage 3 fills it, or the rule is written in stage 1
  and switched on in stage 3. Either is fine as long as no commit is red.
- Unit tests in `website/shared/test/toolchain.test.ts` cover: a new-scope dependency missing
  from `toolchain.json` fails; a new-scope pin mismatch fails; a moved package under the old
  scope fails once the list names it.
- **Gate:** `pnpm check`, `pnpm site:build`. No pins move.

### Stage 2 — Compiler side

- Install compiler 0.37.0 and CLI 0.5.3. Record the language version `compact compile
  --version` and the compiler report.
- `toolchain.json`: `compact.*` and `compact-runtime` 0.22.0. Every `package.json` that pins
  `compact-runtime` moves with it, including `e2e/`'s (the check requires all sites agree;
  `e2e/` is not gated until stage 3).
- Every contract pragma updated to the new language version.
- Any Compact source change the new compiler forces, each one a minimal change listed in the
  commit message. A change to circuit behaviour is out of scope; if one is needed, stop and
  raise it.
- `contracts/test/support/sim.ts`: `createCircuitContext` takes one options object in
  0.21.0 and later. Update the call and the comment at line 6 that describes the old
  eleven-argument form.
- `contracts/build.sh`'s comment quoting `compact 0.5.2` / `0.34.0` output is re-run and updated.
- `v0.1.0.md` frontmatter and *Verified against* rows for the pins that moved.
- Confirm which scope the generated contract code imports `compact-runtime` from.
- **Gate:** `./contracts/build.sh`, `pnpm --filter contracts test` (every test passes, none
  skipped that passed before — the record says 141 contract tests and issue #1 says 130, so
  count before and after and write both down), `pnpm check`, `pnpm site:build`.

### Stage 3 — Client side

- `toolchain.json` and `e2e/package.json`: every client package from the table above, under
  `@midnightntwrk/`. `ledger-v8` and `midnight-js-network-id` removed. *(Adjusted in stage 3,
  minor: `@midnightntwrk/midnight-js-types` 6.0.0 is pinned as well. `createLedger9WalletProvider`
  and `createLedger9MidnightProvider`, which the 6.0.0 provider set needs, are exported only
  from it.)*
- `compact-js` 6.1.0 also lands wherever it is pinned.
- `e2e/src`: imports move to the new scope and to `ledger-v9`. `setNetworkId` is replaced
  by whatever Midnight.js 6 uses to carry the network id (provider or wallet config). Any API
  change is made by reading the 6.0.0 package's types, not from memory.
- `e2e/` gets a `tsconfig.json` and a `typecheck` script. *(Builder's call, settled here.)* It
  runs in the **`contracts` CI job, after `./contracts/build.sh`**, because that is the only job
  with the compiler and the generated contract. `deploy.ts` imports
  `managed/account-zk/contract/index.js` by relative path, which a `tsconfig` mapping cannot
  redirect. So before the typecheck, the job compiles `account.compact` into
  `managed/account-zk` with `--skip-zk`, whose generated types are the same as a full build's.
  The proving keys are not needed to type-check. From this commit on, `e2e/` is gated. The dangling `slice` script is removed or pointed at a file
  that exists.
- The moved-packages rejection from stage 1 is switched on.
- `v0.1.0.md` frontmatter and *Verified against* rows for these pins. The `observed:` block is
  re-measured.
- **Gate:** `pnpm check`, `pnpm site:build`, contract suite, `e2e/` typecheck (locally after
  `./contracts/build.sh`, and in the `contracts` CI job).

### Stage 4 — Re-verify the record

The record says "a bump fails the build until the record is redone", and the bump is now done.

- Re-run the five *Assumptions of record* on the new toolchain and update each verdict with
  what was executed. An assumption whose evidence changed says so. *(Maintainer's decision.)*
  This means all of them, including the parts that live only in the deleted `spikes/`
  directory, not just what the contract suite covers:
  - Recover the probes from git history (`v0.1.0.md` names them), port them to compiler 0.37.0
    and `compact-runtime` 0.22.0, and run them, including the `fold_N` fan-in measurements
    (N = 2, 4, 8, 16, with and without `--zk`) behind the `MAX_FANIN` table, the
    `HistoricMerkleTree` 1,000-leaf run, the stale-path comparison against `MerkleTree<20>`,
    and the `sendShielded` ciphertext check.
  - The probes are run **outside the committed tree** and thrown away afterwards. Nothing from
    them is committed. Only the results go into the record.
  - A verdict states the level it was established at. The probes run on the simulator, so a
    verdict that would need a proof or a network to establish says so, and is not marked
    confirmed.
  - If a re-run contradicts the record, for example a different fan-in plateau, the record and
    the constants it backs are reviewed under *When the work contradicts a rule*. A changed
    `MAX_FANIN` is significant: it is exported from `@nokto-protocol/schema`.
- Re-run the full `--zk` build of `account.compact` and update the timing and circuit count.
- *Known blockers*: the version split is resolved. Replace it with what is still not
  demonstrated: proof generation, submission and deploy.
- *What invalidates this record*: drop invalidators that have fired (the Midnight.js 5 stable
  release, the `compact-js` runtime pin), and re-check the `wallet-sdk-facade` `Clock` one
  against 5.0.1. Add the scope move: a newer pin must be looked up under `@midnightntwrk/`.
- A note in *What changed* that the record was re-verified against a new toolchain on
  this date, and why no release was cut.
- `CLAUDE.md` *Current State*: remove "blocked upstream" and the version-split explanation.
  `docs/site/reference/capabilities.md`: the toolchain it was established against, and the
  Midnight.js "v5 exists only as a beta" passage.
- **Gate:** `pnpm check`, `pnpm site:build`, contract suite. The draft pull request is marked
  ready and closes #1.

## Left to the builder

- How the two-scope rule is expressed in `toolchain.ts`, within the constraints above.
- The exact Compact source changes, if 0.37.0 forces any.
- The exact Midnight.js 6 replacements in `e2e/src`.
- Whether to take a newer patch release that appears during the work, provided the stage
  that pins it records the change.
