#!/usr/bin/env bash
# Task 1 Step 4 — measure fan-in cost. MAX_FANIN comes from this data.
set -u
out=docs/verification/fold-measurements.tsv
mkdir -p docs/verification
printf 'n\tskip_zk_s\tfull_zk_s\tzkir_bytes\tkeys_bytes\n' > "$out"
# N=32 is deliberately absent: its --skip-zk compile ran 13m42s and 15.9 GB RSS
# without finishing, and was aborted. See docs/verification/2026-08-29-assumptions.md.
for n in 2 4 8 16; do
  src=spikes/verify/contracts/fold_$n.compact
  rm -rf spikes/verify/managed/fold_$n

  s=$(date +%s%N)
  compact compile --skip-zk "$src" spikes/verify/managed/fold_$n >/dev/null 2>&1 || { echo "N=$n SKIP-ZK FAILED"; continue; }
  e=$(date +%s%N); skip=$(( (e - s) / 100000000 ))

  rm -rf spikes/verify/managed/fold_$n
  s=$(date +%s%N)
  compact compile "$src" spikes/verify/managed/fold_$n >/dev/null 2>&1 || { echo "N=$n FULL-ZK FAILED"; continue; }
  e=$(date +%s%N); full=$(( (e - s) / 100000000 ))

  zk=$(du -sb spikes/verify/managed/fold_$n/zkir 2>/dev/null | cut -f1)
  keys=$(du -sb spikes/verify/managed/fold_$n/keys 2>/dev/null | cut -f1)
  # tenths of a second, integer math — bc is not installed on this machine
  printf '%s\t%s.%s\t%s.%s\t%s\t%s\n' "$n" $((skip/10)) $((skip%10)) $((full/10)) $((full%10)) "${zk:-0}" "${keys:-0}" | tee -a "$out"
done
