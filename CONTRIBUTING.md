# Contributing

Contributions are welcome — bug reports, fixes, tests, documentation, issuer
adapters, verifier plugins, and examples.

Read [SCOPE.md](docs/governance/SCOPE.md) first if you are unsure whether something
belongs in this repository, and [GOVERNANCE.md](GOVERNANCE.md) if you want to know
who decides.

## Before you start: this is alpha

Unaudited, pre-1.0, and blocked from devnet deployment by an upstream version split.
Interfaces will change. The README says this at length and it is not marketing
caution — if you are planning work that depends on the signed message layout or the
predicate registry staying still, talk to us in an issue first, because they will
not.

## Two tracks

**Most contributions are not NIPs.** Bug fixes, documentation, tests, issuer
adapters, verifier plugins, examples, performance work, and SDK ergonomics that do
not change the wire are ordinary pull requests. Open one.

A written proposal is required only for the **consensus surface** — the six things
an integrator pins against:

1. The signed income-claim message layout
2. The predicate registry — adding a predicate, or changing an existing one's arguments
3. Assurance tier or binding scheme semantics
4. Any of the ten invariants
5. Contract ledger state layout
6. `@nokto-protocol/schema` conformance vectors

If your change touches one of those, start at
[docs/governance/nip/0000-process.md](docs/governance/nip/0000-process.md). If you
are not sure whether it does, open an issue and ask — guessing wrong costs you a
rewrite, and asking costs a day.

## Setting up

Requires the [Compact toolchain](https://docs.midnight.network) and pnpm.

```bash
pnpm install
./contracts/build.sh          # add --zk for proving keys; it is slow
pnpm -r test
pnpm check                    # toolchain pins, package tests, site and script checks
```

`pnpm check` and `pnpm site:build` run in CI on every pull request, and you can
run both yourself with the commands above. `pnpm check` asserts `toolchain.json`
against what the workspace actually pins, then runs the package suites, the site
validation logic, and the honesty-rule test. `pnpm site:build` builds both sites
and scans the result — it is what catches a page missing from `nav.json`, an
unclassified docs subtree, and any claim the alpha warning does not permit.

The contract suite is separate and still runs by hand: it needs the Compact
toolchain and a `./contracts/build.sh` before it can run at all. Run it before
opening a pull request that touches `contracts/`.

`docs/site/releases/` records which toolchain versions were measured against and what
was found. Read it before trusting anything you recall about Compact — the
ecosystem moves faster than any of our memories of it.

## What a good pull request looks like

- **One change.** A fix and a refactor in one branch is two reviews wearing a
  trenchcoat.
- **A test that fails without it.** For an invariant, the test is the forgery the
  invariant exists to prevent — see `contracts/test/` for the pattern. A test that
  only proves the happy path proves very little here.
- **Says which level it was verified at.** Simulator, compiled, or executed against
  a devnet are three different claims. Deployment is currently blocked upstream, so
  most results are simulator-level; say so rather than leaving a reader to assume
  more.
- **No real data.** Test data is generated, never sanitised from something real.
  Nothing committed here can be un-published.
- **Commit messages that explain why.** The diff already says what.

## Licensing

Apache-2.0. By opening a pull request you agree your contribution is licensed under
it. There is no separate CLA.

## Security

Do not open an issue or a pull request for a vulnerability. See
[SECURITY.md](SECURITY.md).

## Conduct

[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) applies everywhere this project operates.
