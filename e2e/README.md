# Devnet end-to-end

Not published. This exercises what the simulator tests cannot: real proof
generation and real transaction submission against a running node.

> **Not yet run on this stack.** This package targets Midnight.js 6, wallet
> SDK 5 and `ledger-v9`, and type-checks against them in CI. It has not been run
> against a network, so nothing here is yet evidence of behaviour. See
> [`../docs/site/releases/v0.1.0.md`](../docs/site/releases/v0.1.0.md).

The wallet path ran green against a devnet on the earlier ledger 8 stack (node
0.22.5, indexer 4.2.1, proof-server 8.1.0). It has not been repeated on this one.

## Start the network

```bash
compact --version                       # toolchain must be installed
docker compose -f e2e/devnet.yml up -d  # from the repository root
docker ps --format '{{.Names}}\t{{.Status}}' | grep midnight
```

[`devnet.yml`](devnet.yml) runs the ledger 9 stack: `midnight-node` 2.1.101 (the
ledger 9 hard-fork release, `dev` preset), `indexer-standalone` 4.4.101 and
`proof-server` 9.0.2. The versions come from the upstream release notes; the
environment variables, commands, ports and healthchecks were read in the upstream
source at those tags. **This stack has not been run with this package** — not
brought up, not queried. The indexer path `/api/v4/graphql` in `src/wallet.ts` is
source-read at indexer v4.4.101, not exercised. All values in the file are
development placeholders, not secrets.

## Fund a deployer

```bash
pnpm --filter @nokto-protocol/e2e setup
```

Derives a fresh wallet, funds it with 10,000 NIGHT from the dev-preset genesis
wallet, registers the NIGHT for DUST generation, and prints a `DEPLOYER_SEED`.
Everything here is local and disposable — the genesis seed is the dev preset's,
not a secret, and no value on this network is real.

## Deploy (not yet run)

```bash
compact compile contracts/account/account.compact contracts/managed/account-zk
DEPLOYER_SEED=<from setup> pnpm exec node --import tsx src/deploy.ts
```

The `--zk` build takes under a minute on compiler 0.37.0 and produces prover and
verifier keys for all thirteen circuits. The deploy step type-checks against the
pinned client stack and has not been run.

## Note on witnesses

`src/witnesses.ts` duplicates `contracts/test/support/witnesses.ts` rather than
importing it, because that file lives in the contracts package's test tree, which
is not an export. If the two drift, the devnet run stops matching the simulator
run — which is the entire reason for running both.
