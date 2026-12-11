# Ledger 9 Toolchain Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move `nokto-protocol` from the pinned ledger 8 stack to the newest published Midnight
stack, closing issue #1.

**Architecture:** Four stages on branch `toolchain/ledger-9`, one task each. **Each task ends in
exactly one commit, and that commit passes the task's gate.** The toolchain check learns the new
npm scope first, then the compiler side moves, then the client side, then the release record is
re-verified by execution.

**Tech Stack:** pnpm 11.3.0 workspace, TypeScript, vitest, Compact CLI and compiler, Midnight.js,
Midnight wallet SDK, GitHub Actions (`check`, `contracts` jobs).

**Spec:** `docs/superpowers/specs/2026-12-09-ledger-9-toolchain-design.md`. Read it before any
task, especially *Constraints*, *When the work contradicts a rule*, and *Anti-goals*.

## Global Constraints

- Exact pins only. No `^`, `~` or `latest` in any Midnight pin.
- `@midnight-ntwrk/compact-runtime` stays on the **old** scope at `0.22.0`. Every other Midnight
  package moves to `@midnightntwrk/`.
- Target versions (re-check each with `npm view <name> version` at the start of the task that
  pins it; a newer patch may be taken and must be recorded):
  - CLI `0.5.3`, compiler `0.37.0`, language whatever the compiler reports
  - `@midnight-ntwrk/compact-runtime` `0.22.0`
  - `@midnightntwrk/compact-js` `6.1.0`
  - `@midnightntwrk/ledger-v9` `1.0.2`, replacing `@midnight-ntwrk/ledger-v8`
  - `@midnightntwrk/midnight-js-{contracts,http-client-proof-provider,indexer-public-data-provider,level-private-state-provider,node-zk-config-provider}` `6.0.0`
  - `@midnight-ntwrk/midnight-js-network-id` removed
  - `@midnightntwrk/wallet-sdk-abstractions` `3.0.0`, `-address-format` `4.0.1`, `-dust-wallet` `5.1.0`, `-facade` `5.0.1`, `-hd` `4.0.0`, `-shielded` `4.0.1`, `-unshielded-wallet` `4.0.1`
- A pin change lands in `toolchain.json`, every `package.json` that pins it, and the
  `docs/site/releases/v0.1.0.md` frontmatter `toolchain:` **and** its *Verified against*
  section, all in the same commit.
- No change to contract logic or circuit behaviour. Nothing deploys, nothing proves.
- Midnight APIs are read from the installed package's types or by running code, never recalled.
- A contradiction with a rule (in the spec or the repo) is reviewed per the spec's *When the
  work contradicts a rule*. Significant ones stop the task and go to the maintainer.
- Public repository: commit messages name what changed, nothing else. Commit messages end with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- After each commit, push and wait for CI (`check` and `contracts`) to pass on it before
  starting the next task. A red run means the task is not done.

## Review Focus

1. **A new-scope Midnight dependency added without a pin.** Expect `pnpm check` to fail and name
   it. Test in Task 1 (`flags an unpinned @midnightntwrk dependency`).
2. **Two copies of `compact-runtime` in the installed tree.** Expect exactly one
   (`@midnight-ntwrk/compact-runtime@0.22.0`) and no `@midnightntwrk/compact-runtime`. Check in
   Task 3, step 6.
3. **Contract tests that silently stop running after the bump** (skipped or not collected).
   Expect the same test count before and after, or a written reason. Check in Task 2, steps 1
   and 8.
4. **A moved package coming back under its old scope** (for example, through a copied import).
   Expect `pnpm check` to fail and name the new scope. Test in Task 1
   (`rejects a moved package under its old scope`); the list is filled in Task 3.
5. **CI's `contracts` job installs the newest CLI** (`releases/latest`), so a later CLI release
   turns `build.sh` red. Expect CI to install the pinned CLI version. Fix in Task 2, step 7.

---

### Task 1: Teach the toolchain check the new npm scope

**Files:**
- Modify: `website/shared/src/toolchain.ts:160-200`
- Modify: `website/shared/src/index.ts` (export the new names, if it re-exports explicitly)
- Modify: `scripts/check-toolchain.mjs`
- Test: `website/shared/test/toolchain.test.ts`

**Interfaces:**
- Produces:
  - `export const MIDNIGHT_SCOPES: readonly ['@midnight-ntwrk/', '@midnightntwrk/']`, which replaces `MIDNIGHT_SCOPE` (its only use is `assertMidnightDepsPinned`)
  - `export function isMidnightPackage(name: string): boolean`
  - `export interface MovedPackage { from: string; to: string; reason: string }`, full package names
  - `export function assertNoMovedPackages(sites: DepSite[], moved: readonly MovedPackage[]): void`. It throws on the first site whose `name` equals some `moved[i].from`, and the message names `site.pkg`, `site.field`, `from` and `to`.
  - `scripts/check-toolchain.mjs`: `const MOVED_MIDNIGHT_PACKAGES = [];`, called after `assertMidnightDepsPinned`. It is empty in this task and filled in Task 3.

- [ ] **Step 1: Write the failing tests** in `toolchain.test.ts`
  - `isMidnightPackage`: `true` for `@midnight-ntwrk/compact-runtime` and `@midnightntwrk/ledger-v9`, `false` for `@midnight/foo` and `effect`.
  - `assertMidnightDepsPinned` › `flags an unpinned @midnightntwrk dependency`: a site `{pkg:'e2e', field:'dependencies', name:'@midnightntwrk/ledger-v9', version:'1.0.2'}` with the existing test manifest throws `/@midnightntwrk\/ledger-v9/`.
  - `assertNoMovedPackages` › `rejects a moved package under its old scope`: moved `[{from:'@midnight-ntwrk/compact-js', to:'@midnightntwrk/compact-js', reason:'deprecated on npm'}]` and a site named `@midnight-ntwrk/compact-js` throw a message matching `/@midnightntwrk\/compact-js/` and `/e2e/`.
  - `assertNoMovedPackages` › `passes when no site uses a moved name`, and `passes with an empty list`.
  - Keep the existing test `ignores dependencies outside the Midnight scope` passing.

- [ ] **Step 2: Run them and confirm they fail**
  Run: `pnpm --filter @nokto-protocol/site-shared test`
  Expected: FAIL. The new names are not exported.

- [ ] **Step 3: Implement** in `toolchain.ts`. Rewrite the doc comments that say
  "the npm scope every package published by Midnight lives under" so they describe the two
  scopes and why: the scope move is partial upstream, and `compact-runtime` stays on the old
  scope. Add the `MOVED_MIDNIGHT_PACKAGES` list and its call in `check-toolchain.mjs`, with a
  comment in the style of `UNPINNED_MIDNIGHT_DEPS` saying it is filled when a package moves.

- [ ] **Step 4: Run the gate**
  Run: `pnpm --filter @nokto-protocol/site-shared test && pnpm check && pnpm site:build`
  Expected: all pass. `check:toolchain` prints the same pin count as before the change (16 npm pins).

- [ ] **Step 5: Commit**
  `build(toolchain): stage 1/4 — recognise the @midnightntwrk scope`

- [ ] **Step 6: Push and open the draft pull request**
  `git push -u origin toolchain/ledger-9`, then
  `gh pr create --draft --base main --title "Move the toolchain to ledger 9" --body "Closes #1. Staged per docs/superpowers/specs/2026-12-09-ledger-9-toolchain-design.md; one commit per stage."`
  (append the PR attribution line). If `gh` is not authenticated, ask the user to run
  `! gh auth login`. Wait for `check` and `contracts` to pass.

---

### Task 2: Compiler side: compiler 0.37.0, compact-runtime 0.22.0

**Files:**
- Modify: `toolchain.json` (`compact.*`, `@midnight-ntwrk/compact-runtime`)
- Modify: `contracts/package.json:13`, `e2e/package.json:12`
- Modify: the 10 `.compact` files with a `pragma language_version` (the list is in `pnpm check`'s scan)
- Modify: `contracts/test/support/sim.ts` (header comment and lines 42-48)
- Modify: `contracts/build.sh` (header comment quoting tool output)
- Modify: `.github/workflows/contracts.yml:40-52` (install the pinned CLI)
- Modify: `docs/site/releases/v0.1.0.md` (frontmatter `compact:` and runtime pin, *Verified against*)
- Modify: `pnpm-lock.yaml`

**Interfaces:**
- Consumes: Task 1's check (unchanged behaviour for old-scope pins).
- Produces: a compiled `contracts/managed/*` against 0.37.0, and the language version string
  that every later task uses.

- [ ] **Step 1: Record the baseline** on the current toolchain: run `./contracts/build.sh &&
  pnpm --filter contracts test` and write down the passed/skipped/total counts. The record says
  141, and issue #1 says 130.

- [ ] **Step 2: Check the generated runtime import first.** Install compiler 0.37.0 (see
  `compact --help`; do not recall flags), compile `account/account.compact` to a scratch
  directory outside the repo, and grep its `contract/index.js` for `compact-runtime`.
  Expected: `@midnight-ntwrk/compact-runtime`. If it imports `@midnightntwrk/compact-runtime`,
  **stop**: this is a significant contradiction (spec, *Constraints*). Record it as an
  upstream finding (an issue upstream) and take the options to the maintainer.

- [ ] **Step 3: Install CLI 0.5.3 and record** `compact --version` and `compact compile
  --version`, plus the language version the toolchain reports.

- [ ] **Step 4: Bump the pins**: `toolchain.json`, both `package.json` files, `pnpm install`,
  every pragma set to the new language major.minor, and `v0.1.0.md` frontmatter plus the
  *Verified against* rows for CLI, compiler, language and `compact-runtime`.

- [ ] **Step 5: Compile.** `./contracts/build.sh`. If the compiler forces Compact source
  changes, make the minimal one per error and list each in the commit message. A change that
  alters circuit behaviour is significant: stop.

- [ ] **Step 6: Fix `sim.ts`** to the `createCircuitContext` signature that compact-runtime
  0.22.0's `.d.ts` declares (one options object). Update the header comment's description of the
  call. Update `build.sh`'s comment to the new `--version` outputs from step 3.

- [ ] **Step 7: Pin the CLI in CI.** In `contracts.yml`, install the CLI version from
  `toolchain.json` (`compact.cli`) rather than `releases/latest`. Find the right mechanism by
  reading the installer's help or release URLs, not from memory. If the installer offers no way
  to pin, record that and leave the step as it is.

- [ ] **Step 8: Run the gate**
  Run: `./contracts/build.sh && pnpm --filter contracts test && pnpm check && pnpm site:build`
  Expected: all pass. The contract test count equals the step 1 baseline, or the difference is
  explained in the commit message.

- [ ] **Step 9: Commit and push**
  `build(toolchain): stage 2/4 — compiler 0.37.0, compact-runtime 0.22.0`. Wait for CI to pass.

---

### Task 3: Client side: Midnight.js 6, wallet SDK 5, ledger v9, new scope

**Files:**
- Modify: `toolchain.json` (`npm` block)
- Modify: `e2e/package.json` (dependencies; `slice` script points at a missing file: remove it)
- Modify: `e2e/src/{deploy,providers,setup-deployer,wallet}.ts`
- Create: `e2e/tsconfig.json` (extends `../tsconfig.base.json`, `noEmit`)
- Modify: `e2e/package.json` scripts: `"typecheck": "tsc -p tsconfig.json"`
- Modify: `.github/workflows/contracts.yml` (after the contract tests: compile `account/account.compact` into `managed/account-zk` with `--skip-zk`, then `pnpm --filter e2e typecheck`)
- Modify: `scripts/check-toolchain.mjs` (`MOVED_MIDNIGHT_PACKAGES`)
- Modify: `docs/site/releases/v0.1.0.md` (frontmatter `npm:` and `observed:`, *Verified against*)
- Modify: `pnpm-lock.yaml`

**Interfaces:**
- Consumes: `MovedPackage` and `MOVED_MIDNIGHT_PACKAGES` from Task 1; the compiled contract from Task 2.
- Produces: `pnpm --filter e2e typecheck`.

- [ ] **Step 1: Add the e2e typecheck on the current pins first**: create `tsconfig.json`, add
  the script, compile `account-zk` with `--skip-zk`, and run it. It may already fail, because Task 2
  moved the runtime under the old client stack. Note the errors as the baseline step 3 must clear.

- [ ] **Step 2: Bump the pins.** Edit the `toolchain.json` `npm` block to the Global
  Constraints set and `e2e/package.json` to match. Remove `ledger-v8` and
  `midnight-js-network-id`. Run `pnpm install`.

- [ ] **Step 3: Port `e2e/src`.** Move imports to `@midnightntwrk/*` and `ledger-v9`. Replace
  `setNetworkId` (`providers.ts:6,16`) with the mechanism Midnight.js 6.0.0's types expose for
  the network id. Read `node_modules/@midnightntwrk/midnight-js-*/dist/*.d.ts`.

- [ ] **Step 4: Fill `MOVED_MIDNIGHT_PACKAGES`** with one entry per moved package that the old
  pins used: `compact-js`, the five `midnight-js-*` packages, `ledger-v9`, and the seven
  `wallet-sdk-*` packages, each with `reason` naming the evidence (npm deprecation notice, or
  "dependents import the new scope"). **Not** `compact-runtime`. This goes beyond the spec's
  "for now, `compact-js` and the `midnight-js-*` family": ledger and wallet are added because
  their dependents import the new scope, which is the same reason. That is a minor deviation:
  record it in the commit message and the spec.

- [ ] **Step 5: Update the record.** In `v0.1.0.md`, update the frontmatter `npm:` block and the
  *Verified against* rows. Re-measure `observed:`: node version and the transitive
  ledger, zswap and onchain-runtime versions now resolved, read from `pnpm why`. Remove any that
  no longer resolve.

- [ ] **Step 6: Check for duplicate runtimes**
  Run: `pnpm why @midnight-ntwrk/compact-runtime -r; pnpm why @midnightntwrk/compact-runtime -r`
  Expected: one version, `0.22.0`, under the old scope, and nothing under the new one.
  Anything else is significant: stop.

- [ ] **Step 7: Run the gate**
  Run: `./contracts/build.sh && compact compile --skip-zk contracts/account/account.compact contracts/managed/account-zk && pnpm --filter e2e typecheck && pnpm --filter contracts test && pnpm check && pnpm site:build`
  Expected: all pass.

- [ ] **Step 8: Commit and push**
  `build(toolchain): stage 3/4 — Midnight.js 6, wallet SDK 5, ledger v9`. Wait for CI. The
  `contracts` job now runs the e2e typecheck.

---

### Task 4: Re-verify the release record

**Files:**
- Modify: `docs/site/releases/v0.1.0.md` (*Status and scope*, *Assumptions of record*,
  *Constraints this version depends on*, *Known blockers*, *What changed*, *What invalidates
  this record*)
- Modify: `CLAUDE.md` (*Current State*: the "blocked upstream" paragraph; also the stale "there is no CI")
- Modify: `docs/site/reference/capabilities.md:29,230-234`
- Scratch (never committed): a directory outside the repository

**Interfaces:**
- Consumes: the toolchain from Tasks 2 and 3.

- [ ] **Step 1: Recover the probes outside the tree**
  Run: `mkdir -p "$SCRATCH" && git archive f3ddd10^ spikes/verify | tar -x -C "$SCRATCH"`
  with `SCRATCH` outside the repository. Expected: `spikes/verify/` with the 12 contracts and 7
  test files.

- [ ] **Step 2: Port and run them** on compiler 0.37.0 and `@midnight-ntwrk/compact-runtime`
  0.22.0. Port the same way Task 2 ported `sim.ts`. For each of the five assumptions, record
  pass or fail, what was executed, and the level (all simulator unless stated otherwise).
  Include `measure-fold.sh` for N = 2, 4, 8, 16 (32 if it still compiles), with and without
  `--zk`, and the `HistoricMerkleTree` 1,000-leaf and stale-path runs.

- [ ] **Step 3: Full `--zk` build** of `account.compact`. Record wall time and circuit count.

- [ ] **Step 4: Compare with the record.** Any result that differs, especially the `MAX_FANIN`
  plateau (16), is reviewed under the spec's rule. A changed `MAX_FANIN` is significant: stop.

- [ ] **Step 5: Rewrite the record sections.** Update each assumption's verdict and evidence;
  the fan-in table; test counts; `--zk` timing. Replace *Known blockers* with what is still not
  demonstrated: proof generation, submission, deploy. Rewrite *What invalidates this record*:
  drop invalidators 2 and 3 if they have fired (check `wallet-sdk-facade` 5.0.1's `Clock`
  dependency in its `package.json`), and add that newer pins must be looked up under
  `@midnightntwrk/`. Add the re-verification to *What changed*, dated 2026-12-10, saying why
  no release was cut.

- [ ] **Step 6: Update `CLAUDE.md` and `capabilities.md`** to match. Remove the version-split
  "blocked upstream" text and the Midnight.js "v5 exists only as a beta" passage, and state the
  toolchain the capabilities were established against.

- [ ] **Step 7: Delete the scratch directory.** Confirm `git status` shows no probe files.

- [ ] **Step 8: Run the gate**
  Run: `./contracts/build.sh && pnpm --filter contracts test && pnpm check && pnpm site:build`
  Expected: all pass.

- [ ] **Step 9: Commit, push, mark ready**
  `docs(release): stage 4/4 — re-verify v0.1.0 on the ledger 9 toolchain`. Wait for CI to pass,
  then `gh pr ready`.
