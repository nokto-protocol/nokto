# Verification spike — throwaway

Not shipped. Exists only to answer Task 1 of the Phase 1 plan by execution
rather than by recall, and to leave behind evidence that can be re-run.

Findings: `../../docs/verification/2026-08-29-assumptions.md`

## Run it

```bash
pnpm install
compact compile --skip-zk contracts/vault.compact   managed/vault
compact compile --skip-zk contracts/sig_probe.compact managed/sig_probe
compact compile --skip-zk contracts/merkle.compact  managed/merkle
python3 gen-fold.py 2 4 8 16
for n in 2 16; do compact compile --skip-zk contracts/fold_$n.compact managed/fold_$n; done
pnpm exec vitest run
```

20 tests, all passing as of 2026-08-29.

## What each file answers

| File | Question |
|---|---|
| `contracts/vault.compact`, `vault.test.ts` | Can a contract custody shielded value and release it only on proof of a secret? |
| `delivery.test.ts` | Can a contract deliver to anyone but the caller? |
| `contracts/sig_probe.compact`, `schnorr.test.ts` | Is in-circuit Schnorr verification available, and what is its exact signature? |
| `contracts/merkle.compact`, `merkle.test.ts` | Does `HistoricMerkleTree<20>` accept paths against earlier roots at 1,000 leaves? |
| `gen-fold.py`, `fold.test.ts` | What is the real `MAX_FANIN`, and does the fold aggregate correctly? |
| `contracts/negative/loop_accumulator.compact` | Rejected by the compiler on purpose — evidence that Compact has no mutable locals. |
| `measure-fold.sh`, `analyze-fold.py` | The fan-in cost measurement `MAX_FANIN` was chosen from. |

`harness.ts` wraps `@midnight-ntwrk/compact-runtime` so tests can call impure
circuits without threading contexts by hand. The real thing is `@nokto-network/sdk`
in Task 11 — do not grow this.
