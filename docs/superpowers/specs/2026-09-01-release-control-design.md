# Release control and the versioned assumption record

**Date:** 2026-09-01
**Status:** approved, not yet implemented
**Supersedes:** `spikes/verify/`, `docs/verification/`

## 1. The problem

Two things in this repository record what was true at a moment, and neither is built to survive the moment.

`spikes/verify/` is 29 tracked files that answered Phase 1 Task 1 by execution.
Its own README calls it throwaway. It is excluded from the pnpm workspace, has a
separate lockfile, depends on Midnight packages the workspace does not, and
nothing compiles or runs it in the ordinary course of work. It will rot, and its rot will be silent.

`docs/verification/` holds the findings — five load-bearing assumptions, a
toolchain pin table, a fan-in measurement, and an upstream blocker analysis. It is honest and it is load-bearing: nine files across the repository point at it, including `README.md`, `CONTRIBUTING.md`, and a source comment in `packages/schema/src/constants.ts`. But it is excluded from the documentation site by `website/shared/src/allowlist.ts`, it is dated rather than versioned, and nothing connects a claim in it to the toolchain that claim depends on. When Midnight moves — and Midnight moves — nothing fails.

Midnight is the volatile input. The compiler, the language version, the client stack, and the ledger are all in flight; the devnet blocker document exists precisely because two released client stacks disagree about which `compact-runtime` they want. Assumptions verified against one stack are not assumptions about the protocol. They are assumptions about a pair.

**What this spec builds:** one published, versioned record that states what is
true of the protocol at a named version, against a named toolchain, with the
toolchain half machine-checked against the repository so that drift fails a build
instead of aging quietly into a lie.

## 2. Decisions

| Decision | Choice | Why |
|---|---|---|
| Version anchor | Protocol release, with a "verified against" toolchain matrix inside it | An upstream bump does not change the protocol. It opens a re-verification item against the current record. Keying records to upstream versions would produce a pile of records with no protocol-side story. |
| Fate of `spikes/verify/` | Deleted | It is throwaway that outlived its task. The record carries the findings; git history carries the probes. |
| Fate of `docs/verification/` | Deleted, content migrated | Two homes for the same facts is the drift this exists to prevent. |
| Site shape | One `Releases` section; the newest release page is "what is true now" | A separate living page and a frozen archive say the same thing twice and diverge. |
| Version cut | Tag `v0.1.0`, bump packages in lockstep, publish nothing | A release page describing a version that exists nowhere is a document about nothing. |
| Enforcement | Structure and pins, at build time | The site already fails hard on unclassified subtrees, missing nav pages, and dishonest copy. This is the same class of rule. |
| Pin source of truth | `toolchain.json` for current, release frontmatter for frozen | A bump needs one place to edit; an append-only record needs a per-release freeze. These are different jobs and want different files. |
| Changelog | No root `CHANGELOG.md` | The release pages are the changelog. |

## 3. Repository changes

### Deleted

| Path | Note |
|---|---|
| `spikes/` | 29 tracked files. The final commit SHA before deletion is cited by the v0.1.0 record. |
| `docs/verification/2026-08-29-assumptions.md` | Migrated per §6. |
| `docs/verification/2026-08-30-devnet-blocker.md` | Migrated per §6. |
| `docs/verification/fold-measurements.tsv` | Five rows; inlined into the record. A `.tsv` under `docs/site/` would be copied into `website/docs/content/` and served by nothing — Next serves static assets from `public/`, not from the content tree. |

### Added

| Path | What |
|---|---|
| `toolchain.json` | Current pins. One edit per bump. §4. |
| `docs/site/releases/index.md` | Release policy and the release table. §7. |
| `docs/site/releases/v0.1.0.md` | The first record. §5, §6. |
| `website/shared/src/release.ts` | Pure validation logic. §8. |
| `website/shared/test/release.test.ts` | Its vitest coverage. §12. |
| `scripts/check-toolchain.mjs` | Manifest against repository reality. §8. |

### Modified

`docs/site/nav.json`, `docs/site/index.md`, `website/docs/scripts/collect-content.mjs`,
`website/shared/src/index.ts`, `website/shared/src/allowlist.ts`,
`website/shared/test/allowlist.test.ts`, `contracts/build.sh`, `package.json`,
`pnpm-workspace.yaml`, and the reference sites in §10.

### Not modified

`docs/superpowers/`. Those plans and specs are a record of what was done. They
name `spikes/verify/` because that is where the work happened. Rewriting history
to match the present is how a record stops being one. They are excluded from the
site, so no reader is misdirected.

## 4. `toolchain.json`

Repository root. Hand-edited exactly once per toolchain bump.

```json
{
  "compact": {
    "cli": "0.5.2",
    "compiler": "0.34.0",
    "language": "0.26.0"
  },
  "node": ">=22",
  "pnpm": "11.3.0",
  "npm": {
    "@midnight-ntwrk/compact-runtime": "0.19.0",
    "@midnight-ntwrk/compact-js": "2.5.1",
    "@midnight-ntwrk/ledger-v8": "8.1.1",
    "@midnight-ntwrk/midnight-js-contracts": "4.1.1"
  }
}
```

**`npm` holds direct dependency pins only** — every key must appear as a direct
dependency of some workspace package, and its value must equal the version
pinned there. This is the half that can be asserted.

Transitive versions the assumption record cites — `@midnight-ntwrk/ledger` 4.0.0,
`@midnight-ntwrk/zswap` 4.0.0, `@midnight-ntwrk/onchain-runtime` 0.3.0 — are
**observed**, not pinned. They belong in the release page's `observed` frontmatter
block, which is recorded and rendered but never asserted. Asserting a transitive
version would make the check fail on a lockfile refresh that changed nothing this
repository controls.

**`pnpm`** becomes assertable by adding `"packageManager": "pnpm@11.3.0"` to the
root `package.json`. That field does not exist today; adding it is part of this
work and makes the pin real rather than prose.

**`node`** is asserted against the root `package.json` `engines.node` range. The
concrete interpreter version used for a run (25.9.0 for v0.1.0) is `observed`.

## 5. The release page contract

One file per release: `docs/site/releases/<version>.md`, named for the version
with dots intact — `v0.1.0.md`. The docs site is `output: 'export'` with
`trailingSlash: true`, so this exports to `out/site/releases/v0.1.0/index.html`,
a directory whose name contains dots. That is served correctly.

### Frontmatter

```yaml
---
title: v0.1.0
version: 0.1.0
date: 2026-08-31
status: current
toolchain:
  compact: { cli: "0.5.2", compiler: "0.34.0", language: "0.26.0" }
  node: ">=22"
  pnpm: "11.3.0"
  npm:
    "@midnight-ntwrk/compact-runtime": "0.19.0"
    "@midnight-ntwrk/compact-js": "2.5.1"
    "@midnight-ntwrk/ledger-v8": "8.1.1"
    "@midnight-ntwrk/midnight-js-contracts": "4.1.1"
observed:
  node: "25.9.0"
  "@midnight-ntwrk/ledger": "4.0.0"
  "@midnight-ntwrk/zswap": "4.0.0"
  "@midnight-ntwrk/onchain-runtime": "0.3.0"
---
```

`title` is read by the existing collector, which already runs `gray-matter` over
every collected page and already prefers a frontmatter title over the first
heading. The route renderer parses frontmatter with the same library, so none of
this reaches the rendered body.

`status` is `current` on exactly one release page and `superseded` on every other.

### Required body sections

Seven H2 headings, present and in this order. A missing or reordered heading
fails the build.

| Heading | Holds |
|---|---|
| `## Status and scope` | What exists at this version and what does not. Which level a result came from. |
| `## Verified against` | The toolchain matrix, rendered from the same facts as the frontmatter, plus the observed block. |
| `## Assumptions of record` | The load-bearing assumptions: claim, what was executed, verdict. |
| `## Constraints this version depends on` | Properties of Compact and Midnight the design is built on, that a future version must re-check. |
| `## Known blockers` | What cannot be done at this version, and why it is not a defect here. |
| `## What changed` | Diff against the previous release. `First record.` for v0.1.0. |
| `## What invalidates this record` | Named triggers. The re-verification contract. |

## 6. Content migration for v0.1.0

Every fact below currently lives in `docs/verification/` and must survive the
migration. Prose is rewritten from spike diary into protocol-level statement;
nothing is softened, and no verdict is upgraded.

### Status and scope

Phase 1a is built and tested at the simulator level. 229 tests run through
`@midnight-ntwrk/compact-runtime` 0.19.0 directly. A full `--zk` build of
`account.compact` produces prover and verifier keys for all thirteen circuits in
1m54s. PLONK proof generation through the proof server and transaction
submission carrying a contract call are **not demonstrated**. The
`@nokto-protocol/*` packages are not published.

### Assumptions of record

Five, all confirmed, none refuted, verified by compiling **and executing**:

1. **Custody and conditional release.** A contract holds shielded value and
   releases it only to a caller who proves knowledge of a secret, with
   authorization never resting on `ownPublicKey()`. Identity is
   `persistentHash` over a witness-supplied secret, stored in a `sealed ledger`
   at construction. A caller presenting a different secret is rejected and the
   rightful owner can still withdraw afterwards. Confirmed.
2. **The delivery constraint.** `sendShielded` creates no coin ciphertext, so a
   contract can reliably deliver only to the transaction caller. Confirmed and
   **sharpened**: the constraint is that a contract cannot *inform* a non-caller,
   not that it cannot reach one. The pull model survives; the reason changed.
3. **Bounded aggregation.** Expressible, and fan-in has a measurable cost.
   Confirmed, with a language constraint the design had missed — see §6
   constraints. `MAX_FANIN = 16`.
4. **In-circuit Schnorr verification.** Present in the standard library; the
   planned polyfill is unnecessary. Confirmed, better than assumed. Signature:
   `jubjubSchnorrVerify<size>(message: Vector<size, Field>, signature: JubjubSchnorrSignature, verifyingKey: JubjubPoint): Boolean`.
   `jubjubSchnorrVerifyingKey` is **not** in scope in-circuit; key derivation is
   off-chain only, so the issuer registry stores a `JubjubPoint`. Argument order
   differs between the circuit and TypeScript calls.
5. **`HistoricMerkleTree` at depth 20.** Accepts a membership path built against
   an earlier root. A path snapshotted at 50 leaves still verifies after 30
   further insertions; the same stale path against a plain `MerkleTree<20>` is
   rejected, run side by side in one contract. 1,000 leaves inserted at depth 20.
   `findPathForLeaf` is 4.1× slower than `pathForLeaf` at that size. Confirmed.

### Constraints this version depends on

- **Compact has no mutable locals.** `const` is the only binding form; only
  ledger ADT fields can be assigned. An accumulating fold is an unrolled chain,
  not a loop, so `MAX_FANIN` is baked into contract source rather than read from
  `@nokto-protocol/schema`. Changing it means regenerating and redeploying.
- **`fold` is a reserved keyword.** The circuit is named `foldChildren`.
- **`MAX_FANIN = 16`, from measurement.** The fan-in table, inlined:

  | N | Instructions | Per child | Prover key | Verifier key |
  |---:|---:|---:|---:|---:|
  | 2 | 373 | 186 | 10.0 MB | 2,119 B |
  | 4 | 668 | 167 | 19.5 MB | 2,119 B |
  | 8 | 1,260 | 158 | 38.6 MB | 2,119 B |
  | 16 | 2,441 | 153 | 38.9 MB | 2,119 B |
  | 32 | — | — | — | — |

  The prover key barely moves between 8 and 16 (×1.01) while instructions nearly
  double (×1.94): N=8 and N=16 land in the same PLONK power-of-two domain, so a
  fan-in of 8 pays for 16 and uses half of it. N=32 is out of reach — the
  `--skip-zk` compile, seconds at every smaller N, was still running at 13m42s
  with 15.9 GB resident against 31 GB of RAM, and was aborted. The verifier key
  is 2,119 bytes at every N: on-chain verification cost does not depend on
  fan-in.

  **Re-measurement method**, since the harness is deleted: generate
  `fold_N.compact` for N in 2, 4, 8, 16 — each verifying N child aggregates
  committed in a `HistoricMerkleTree<16>`, checking each path against its
  commitment, summing amounts, taking the numerically highest tier, and
  re-committing — then compile each with and without `--skip-zk` and compare
  `zkir` and `keys` directory sizes. The probes that produced the table above
  are cited by the SHA of the last commit before `spikes/` was deleted. That
  SHA is resolved during implementation, once the deletion commit exists; the
  record is not complete until it is a real hash.
- **`degradeToTransient` is banned from any signed or committed value.** It
  silently discards the entire least-significant byte: 256 inputs differing only
  in their low byte collapse to one field value. Had the signed message packed a
  recipient identity this way, an attacker could grind a matching id in 256 tries
  and replay an issuer signature into their own account, with every signature
  still verifying. The safe construction carries each `Bytes<32>` as two
  128-bit field elements via `bytes32ToFields`.
- **The canonical signed message is `Vector<n, Field>`, not bytes.** Fixed-width
  big-endian byte packing does not survive contact with `jubjubSchnorrVerify`.
  Every `Bytes<32>` field occupies two message slots.
- **`insert`/`insertHash` mismatches fail silently.** `checkRoot` returns
  `false` rather than raising. `insert(leaf)` pairs with
  `merkleTreePathRoot<20, Bytes<32>>` and `findPathForLeaf`; `insertHash(hash)`
  pairs with `merkleTreePathRootNoLeafHash<20>` and `pathForLeaf`. Crossing them
  produces a contract that compiles, runs, and rejects every valid proof. Every
  circuit touching a Merkle tree must state which pair it uses.
- **The SDK must track leaf indices and use `pathForLeaf`, never scan.**
  `findPathForLeaf` is O(n); immaterial at 1,000 leaves, not at 10⁶.

### Known blockers

The devnet level cannot be reached with any released client stack. Compiling and
deploying pull in two different `compact-runtime` versions and both cannot be
satisfied: the current toolchain (compiler 0.34.0, language 0.26.0) emits 0.19.0
and has `jubjubSchnorrVerify`; the older toolchain (0.31.1, language 0.23.0)
emits 0.16.0 and does not — `JubjubSchnorrSignature` is an unbound identifier
there, and in-circuit issuer signature verification is the trust anchor of the
design. `midnight-js` 4.1.1 wants 0.16.0 and ledger v8; `midnight-js`
5.0.0-beta.7 wants 0.19.0-rc.0 and ledger v9.

The devnet itself is not the problem: `midnight-node` 0.22.5,
`indexer-standalone` 4.2.1, and `proof-server` 8.1.0 all run healthy, a wallet
derives and funds, and two real transactions were submitted and confirmed. The
beta line was tried and produced four sequential breaks — a changed
`httpClientProofProvider` shape, a v8/v9 ledger split, an undeclared `Clock`
dependency in `wallet-sdk-facade@5.0.0-beta.2`, and a changed `createKeystore`
signature. `e2e/` stays pinned to the stable line, where the wallet path
demonstrably works.

This is an upstream version split, not a defect here, and nothing in this
repository can code around it.

### What invalidates this record

1. Any pin in the `toolchain` matrix moves. The build enforces this half.
2. A `midnight-js` 5.0.0 **stable** release, or a `compact-js` release pinning
   `compact-runtime` 0.19.0 final — the cheap check is
   `npm view @midnight-ntwrk/compact-js dependencies.@midnight-ntwrk/compact-runtime`.
3. A `wallet-sdk-facade` release on ledger-v9 that declares its `Clock` dependency.
4. `MAX_FANIN` is revisited, or a new circuit touches a Merkle tree.

## 7. `docs/site/releases/index.md`

Policy, then table. It must state:

- A release is a version of the **protocol**, not an npm publish. Nothing is
  published; `"private": true` is on every package.
- A snapshot is cut when the protocol changes, not when upstream does. **An
  upstream bump alone does not cut a release** — it opens a re-verification item
  against the current record, and the build fails until `toolchain.json` and the
  current release page agree with the repository again.
- Older records are frozen. They are never edited to reflect later knowledge;
  they are superseded.
- The table: version, date, status, one-line summary.

## 8. Validation

Three assertions, split by what each needs to read.

### `website/shared/src/release.ts` — pure

```ts
export interface Toolchain {
  compact: { cli: string; compiler: string; language: string };
  node: string;
  pnpm: string;
  npm: Record<string, string>;
}

export interface ReleaseRecord {
  version: string;          // semver, no leading v
  date: string;             // YYYY-MM-DD
  status: 'current' | 'superseded';
  toolchain: Toolchain;
  observed: Record<string, string>;
  headings: string[];
}

export const REQUIRED_SECTIONS: readonly string[];

/** Frontmatter shape, section presence, and section order. Throws on failure. */
export function validateReleasePage(pageKey: string, frontmatter: unknown, body: string): ReleaseRecord;

/** Newest by semver. Throws if the set is empty or two records share a version. */
export function newestRelease(records: ReleaseRecord[]): ReleaseRecord;

/** Deep equality with a field-by-field error message. Throws on mismatch. */
export function assertToolchainMatches(manifest: Toolchain, frozen: Toolchain, context: string): void;

/** Exactly one record has status "current", and it is the newest. Throws. */
export function assertCurrentIsNewest(records: ReleaseRecord[]): void;

/** Every release page appears as a row in the index table. Throws. */
export function assertIndexListsAll(indexBody: string, records: ReleaseRecord[]): void;
```

Exported from `website/shared/src/index.ts` alongside `nav`, `allowlist`,
`content`, `nip`, and `copy-check`.

### `website/docs/scripts/collect-content.mjs` — site build

After `loadNav`, collect every `site/releases/*` page except `index`, run
`validateReleasePage` on each, then `assertCurrentIsNewest`,
`assertIndexListsAll`, and `assertToolchainMatches(readToolchainJson(), newest.toolchain, ...)`.
Errors propagate; the build stops. Older releases are validated for **structure**
but their toolchain is never compared — they are frozen by design.

### `scripts/check-toolchain.mjs` — manifest against reality

Thin I/O over pure helpers, mirroring `check-site-copy.mjs` over `copy-check.ts`:

- Every key in `toolchain.npm` appears as a direct dependency of at least one
  workspace `package.json`, and every occurrence pins exactly that version.
- Every `.compact` file **that declares one** has `pragma language_version >= X`
  with X equal to the major.minor of `toolchain.compact.language`. Ten files
  declare a pragma today; the nine `contracts/parts/*.compact` include fragments
  declare none — they have no pragma and rely on the includer's imports — and
  are exempt. A fragment that grows a pragma is checked like any other file.
- Root `package.json` `engines.node` equals `toolchain.node`.
- Root `package.json` `packageManager` equals `pnpm@${toolchain.pnpm}`.

Wired into `site:build` beside `check:site-copy`, and exposed as
`"check:toolchain"`. Note: `scripts/check-site-copy.test.mjs` exists but is
wired to no script today; both get a home under a root `check` script.

### `contracts/build.sh` — the environment pin

Before compiling, assert both installed versions match the manifest and fail
with expected and actual. **Both commands were run to establish their output,
not recalled:**

| Command | Output | Compared against |
|---|---|---|
| `compact --version` | `compact 0.5.2` | `toolchain.compact.cli` |
| `compact compile --version` | `0.34.0` | `toolchain.compact.compiler` |

Both exit 0 and print a single line. The CLI form is prefixed with `compact `;
the compiler form is a bare version. Parse by taking the last whitespace-
separated field of the first line, which is correct for both.

## 9. Site integration

`docs/site/nav.json` gains, between Reference and Governance:

```json
{ "title": "Releases", "path": "site/releases", "pages": ["index", "v0.1.0"] }
```

Page keys are `site/releases/index` and `site/releases/v0.1.0`; hrefs are
`/site/releases/` and `/site/releases/v0.1.0/`. Every release page must be listed
in `nav.json` — the orphan check has exemptions only for `governance/nip/` and
`site/index`, and this subtree gets no new exemption. A release that is not in the
sidebar is a release nobody finds.

`docs/site/index.md` gains a "Where to go" bullet pointing at Releases, described
as what is true at the current version and what it was verified against.

`docs/site/start-here/build-from-source.md` currently points readers at
`docs/verification/` for toolchain versions; it points at the current release
page instead.

## 10. Reference repointing

Fifteen references across eleven files.

| File | Count | Change |
|---|---:|---|
| `CLAUDE.md` | 3 | Table row for `docs/verification/` becomes `docs/site/releases/`; the devnet blocker link and the "records what was measured" line repoint. |
| `README.md` | 3 | Alpha warning details link, the toolchain sentence, and the blocker analysis link. |
| `CONTRIBUTING.md` | 1 | The toolchain-versions sentence. |
| `e2e/README.md` | 1 | Blocker link. |
| `docs/site/start-here/build-from-source.md` | 1 | Relative link to the current release page. |
| `packages/schema/src/constants.ts` | 1 | Source comment citing the assumptions doc. |
| `website/README.md` | 1 | The excluded-subtrees sentence. |
| `website/shared/src/allowlist.ts` | 1 | `docs/verification` removed from `EXCLUDED_SUBTREES`. |
| `website/shared/test/allowlist.test.ts` | 1 | The assertion on that path; replaced with one proving an unclassified subtree still throws. |
| `pnpm-workspace.yaml` | 1 | The `spikes/` exclusion comment. |
| `.claude/compact-check.json` | 2 | Two spike paths in the ignore list. |

Removing `docs/verification` from `EXCLUDED_SUBTREES` is deliberate. If someone
recreates that directory later, `classifySubtree` throws `UnknownSubtreeError`
and the build stops — which is the correct outcome for a new, unclassified home
for documentation.

## 11. Version cut procedure

1. Five workspace `package.json` files plus the root move `0.0.0` → `0.1.0`:
   `packages/schema`, `packages/sdk`, `packages/plugin-kit`, `contracts`, and
   `e2e`. `"private": true` stays on every one. The three `website/*` packages
   carry no `version` field and gain none — the site is not the protocol.
2. Root `package.json` gains `"packageManager": "pnpm@11.3.0"`.
3. `docs/site/releases/v0.1.0.md` is written with `status: current`.
4. `toolchain.json` is written and `pnpm check:toolchain` passes.
5. `pnpm site:build` passes, proving structure, nav, and pin checks all hold.
6. An annotated tag `v0.1.0` lands on the commit that adds the record.

Nothing publishes. No CI is added; there is none to extend.

## 12. Testing

`website/shared/test/release.test.ts`, vitest, alongside the existing
`nav.test.ts` / `allowlist.test.ts` / `nip.test.ts`:

- Valid frontmatter parses; version, date, and status are typed as declared.
- Missing required section throws, naming the section.
- Sections present but reordered throws.
- Unknown `status` value throws.
- `newestRelease` orders by semver, not string (`0.10.0` > `0.9.0`).
- Duplicate versions across two pages throw.
- `assertCurrentIsNewest` throws when `current` is on an older record, and when
  two records claim `current`.
- `assertToolchainMatches` reports the first differing field by name, and
  ignores the `observed` block entirely.
- `assertIndexListsAll` throws when a release page has no row in the index.
- Pure-logic halves of the manifest check: a version mismatch in a workspace
  dependency, and a `pragma` whose minor differs from the manifest language.

Manual verification, since no CI exists: `pnpm site:build` from a clean tree, and
`./contracts/build.sh` against both a matching and a deliberately mismatched
`toolchain.json`.

## 13. Out of scope

Release automation. Generated release pages. Per-package independent versioning.
CI. Publishing to npm. A root `CHANGELOG.md`. Preserving the fan-in measurement
harness as runnable code — the method is recorded in prose and the probes remain
at a cited commit.

## 14. Risks

| Risk | Handling |
|---|---|
| ~~`compact` version command shape unverified~~ | **Resolved before planning.** Both commands run, output recorded in §8. |
| Deleting `spikes/` removes the only fan-in re-measurement harness | The method is specified in the record and the probes are cited by commit. Accepted, deliberately. §6. |
| A dot-containing directory name in the static export | `trailingSlash: true` exports `out/site/releases/v0.1.0/index.html`; verified against the existing export layout. Low. |
| The record and `toolchain.json` drift for a *transitive* version | Transitive versions are `observed` and never asserted, precisely so a lockfile refresh cannot fail an unrelated build. |

## 15. Acceptance criteria

1. `spikes/` and `docs/verification/` no longer exist, and no reference to either
   remains outside `docs/superpowers/`.
2. `docs/site/releases/index.md` and `docs/site/releases/v0.1.0.md` exist, are
   reachable from the sidebar, and carry every fact enumerated in §6.
3. `toolchain.json` exists and `pnpm check:toolchain` passes.
4. Editing any pin in `toolchain.json` without updating the current release page
   fails `pnpm site:build`. Editing a dependency version in a `package.json`
   without updating `toolchain.json` fails `pnpm check:toolchain`.
5. Removing a required H2 from a release page fails the site build.
6. The five workspace packages and the root are at `0.1.0`, all retain
   `"private": true`, and `v0.1.0` is tagged.
7. `pnpm test` and `pnpm site:build` both pass from a clean tree.
