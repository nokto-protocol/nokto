#!/usr/bin/env python3
"""Task 1 Step 4 — turn the fold builds into the numbers MAX_FANIN is picked from."""
import json, pathlib, sys

rows = []
for n in [2, 4, 8, 16, 32]:
    d = pathlib.Path(f"spikes/verify/managed/fold_{n}")
    zkir = d / "zkir" / "foldChildren.zkir"
    prover = d / "keys" / "foldChildren.prover"
    verifier = d / "keys" / "foldChildren.verifier"
    if not zkir.exists():
        continue
    prog = json.loads(zkir.read_text())
    instrs = prog["instructions"]
    ops = {}
    for i in instrs:
        ops[i["op"]] = ops.get(i["op"], 0) + 1
    rows.append({
        "n": n,
        "instructions": len(instrs),
        "prover_bytes": prover.stat().st_size if prover.exists() else None,
        "verifier_bytes": verifier.stat().st_size if verifier.exists() else None,
        "top_ops": sorted(ops.items(), key=lambda kv: -kv[1])[:5],
    })

print(f"{'N':>3}  {'instructions':>13}  {'per-child':>10}  {'prover key':>13}  {'verifier':>9}")
base = None
for r in rows:
    per = r["instructions"] / r["n"]
    pk = f"{r['prover_bytes']/1e6:.1f} MB" if r["prover_bytes"] else "—"
    vk = f"{r['verifier_bytes']} B" if r["verifier_bytes"] else "—"
    print(f"{r['n']:>3}  {r['instructions']:>13,}  {per:>10.0f}  {pk:>13}  {vk:>9}")

print("\nMarginal cost of doubling fan-in:")
for a, b in zip(rows, rows[1:]):
    di = b["instructions"] / a["instructions"]
    dp = (b["prover_bytes"] / a["prover_bytes"]) if a["prover_bytes"] and b["prover_bytes"] else float("nan")
    print(f"  N={a['n']:>2} -> {b['n']:>2}: instructions x{di:.2f}, prover key x{dp:.2f}")

if rows:
    print("\nTop opcodes at N={}:".format(rows[-1]["n"]))
    for op, c in rows[-1]["top_ops"]:
        print(f"  {op:<22} {c:>6,}")
