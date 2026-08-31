# Verification of the five load-bearing Midnight assumptions

**Date:** 2026-08-29
**Method:** compile **and execute**. No assumption below is recorded as confirmed
on the strength of documentation or recall.
**Spike source:** `spikes/verify/` — throwaway, not shipped.
**Plan:** `docs/superpowers/plans/2026-08-29-nokto-protocol-phase-1.md`, Task 1.
**Spec under test:** `docs/superpowers/specs/2026-08-29-nokto-protocol-design.md`, §4.

## Toolchain pins

Every version below is a pin for the whole project. Re-run this task after any bump.

| Component | Version |
|---|---|
| `compact` CLI | 0.5.2 |
| Compact compiler | 0.34.0 |
| Compact language version | 0.26.0 |
| `@midnight-ntwrk/compact-runtime` | 0.19.0 |
| `@midnight-ntwrk/midnight-js` | 4.1.1 |
| `@midnight-ntwrk/ledger` | 4.0.0 |
| `@midnight-ntwrk/zswap` | 4.0.0 |
| `@midnight-ntwrk/onchain-runtime` | 0.3.0 |
| pnpm | 11.3.0 |
| Node | 25.9.0 |

## Summary

| # | Assumption | Verdict |
|---|---|---|
| 1 | A contract can custody shielded value and release it only on proof of a secret | **Confirmed** |
| 2 | A contract cannot reliably deliver shielded value to anyone but the caller | **Confirmed, sharpened** |
| 3 | Bounded aggregation is expressible; fan-in has a measurable cost | **Confirmed** — `MAX_FANIN = 16`, plus a language constraint the spec missed |
| 4 | In-circuit Schnorr verification is available | **Confirmed — better than assumed** |
| 5 | `HistoricMerkleTree` accepts paths against earlier roots at depth 20 | **Confirmed** |

Nothing was refuted. Three findings change the plan; they are listed in
"Consequences for the plan" at the end.

---

## Assumption 1 — custody and conditional release

**Claim.** A contract can hold shielded value and release it only to a caller who
proves knowledge of a secret, with authorization never resting on `ownPublicKey()`.

**Evidence.** `spikes/verify/contracts/vault.compact`, `spikes/verify/vault.test.ts`
— 4 tests, all passing.

The vault derives identity as
`persistentHash<Vector<2, Bytes<32>>>([pad(32, "nokto:spike:identity:v1"), sk])`
over a witness-supplied secret, stores it in a `sealed ledger` at construction, and
gates withdrawal on re-deriving it.

Executed:

- A deposit is received and custodied; `held.value` reaches the ledger as coin
  metadata, and the vault reports `hasFunds`.
- The owner withdraws the full amount; `hasFunds` returns to false.
- **A caller presenting a different secret is rejected**, the funds stay in the
  vault, and the rightful owner can still withdraw afterwards. The test drives one
  deployed vault with two different secrets rather than two vaults — an earlier
  version of the test constructed a second vault with the impostor's key, which
  made the impostor the owner and passed for the wrong reason.
- Derived identity was checked against an independently computed
  `persistentHash` from `@midnight-ntwrk/compact-runtime`, and differs for a
  different secret.

**Verdict: confirmed.** The vault model in spec §4 stands.

---

## Assumption 2 — the delivery constraint

**Claim.** `sendShielded` creates no coin ciphertext, so a contract can reliably
deliver only to the transaction caller. This is what forces the pull model.

**Evidence.** `spikes/verify/delivery.test.ts` — 3 tests, all passing. The vault
exposes both `withdrawShielded` (to `ownPublicKey()`) and `withdrawToThirdParty`
(to an arbitrary key), and the test inspects the resulting Zswap local state.

**The constraint is real, but it is not what the spec said.** Delivery to a third
party does not fail. The contract aims the coin at the given public key and the
output records that key faithfully. What is missing is the *discovery channel*:

```
to caller:       { keys: "coinInfo,recipient", recipient: left(user pk) = 0000…0000 }
to third party:  { keys: "coinInfo,recipient", recipient: left(user pk) = 1111…1111 }
```

Both outputs carry exactly `coinInfo` and `recipient` and nothing else — no
ciphertext, no encrypted note, no field a recipient could scan the chain for. The
two deliveries are structurally identical; only the target differs.

So the accurate statement is: **a contract can send value anywhere, but can only
tell the caller about it.** A non-caller would have to learn the coin's nonce out
of band to ever spend it, which is not something a protocol should depend on.

**Verdict: confirmed, with a sharper reason.** The pull model is still forced —
income lands in the vault and holders withdraw it themselves, in a transaction
they sign. Spec §4 should be reworded from "cannot deliver" to "cannot inform".

---

## Assumption 3 — bounded aggregation and the real value of `MAX_FANIN`

**Claim.** Aggregation over a fixed fan-in is expressible in one circuit, and
`MAX_FANIN` should be chosen from measurement rather than taste.

### A language constraint the spec missed

**Compact has no mutable locals.** `const` is the only binding form, and
reassignment is rejected:

```
expected left-hand side of = to have an ADT type, received Uint<64>
```

Only ledger ADT fields can be assigned. An accumulating fold therefore **cannot be
written as a loop over an accumulator**. It has to be an unrolled chain of `const`
bindings, one per contributor:

```compact
const s0: Uint<64> = c0.amount;
const s1 = s0 + c1.amount as Uint<64>;
const t1 = t0 > c1.tier ? t0 : c1.tier;
```

This is why `spikes/verify/gen-fold.py` exists. It has a real consequence: `MAX_FANIN`
is baked into contract source, not read from `@nokto-protocol/schema`. Changing it
means regenerating and redeploying the contract, not editing a constant.

Also found: **`fold` is a reserved keyword.** `export circuit fold()` is a parse
error. The circuit is named `foldChildren`.

### Measurement

Each generated `fold_N.compact` verifies N child aggregates are committed in a
`HistoricMerkleTree<16>`, checks each path against its commitment, sums the
amounts, takes the weakest (numerically highest) tier, and re-commits.

| N | Instructions | Per child | Prover key | Verifier key | `--skip-zk` compile |
|---:|---:|---:|---:|---:|---|
| 2 | 373 | 186 | 10.0 MB | 2,119 B | seconds |
| 4 | 668 | 167 | 19.5 MB | 2,119 B | seconds |
| 8 | 1,260 | 158 | 38.6 MB | 2,119 B | seconds |
| **16** | **2,441** | **153** | **38.9 MB** | **2,119 B** | **seconds** |
| 32 | — | — | — | — | **aborted at 13m42s / 15.9 GB RSS** |

Marginal cost of doubling fan-in:

| Step | Instructions | Prover key |
|---|---:|---:|
| 2 → 4 | ×1.79 | ×1.95 |
| 4 → 8 | ×1.89 | ×1.98 |
| **8 → 16** | **×1.94** | **×1.01** |

Two things fall out of this, and they point the same way.

**The prover key stops growing between 8 and 16.** Instructions nearly double
(×1.94) while the proving key barely moves (×1.01, 38.6 MB → 38.9 MB). That is
PLONK padding: N=8 and N=16 land in the same power-of-two domain, so the proof
system charges the same for both. **Choosing a fan-in of 8 pays for 16 and uses
half of it.**

**N=32 is not merely expensive, it is out of reach.** The `--skip-zk` compile —
the cheap phase, seconds at every smaller N — was still running after **13m42s**
with **15.9 GB resident and climbing** against 31 GB of RAM. It was aborted
before it could exhaust the machine. Proving-key generation was never reached.
There is no measurement to report because the compiler could not produce one.

The verifier key is **2,119 bytes at every N**. On-chain verification cost does
not depend on fan-in at all — only proving does. Nothing is gained on-chain by
keeping fan-in small.

**`MAX_FANIN = 16`.** It is the largest fan-in that fits inside the proving domain
already paid for at 8, and the last one the compiler handles at all.

### The fold was executed, not merely compiled

Compiling a fold proves it is expressible, not that it aggregates correctly.
`spikes/verify/fold.test.ts` — 5 tests, all passing — drives it:

- Two children (300 @ tier 1, 700 @ tier 3) fold to 1000 @ tier 3. The aggregate
  inherits the **weakest** contributor's tier.
- Reversing the order (500 @ tier 3, 500 @ tier 1) still yields tier 3: a stronger
  later contributor cannot upgrade the aggregate.
- The folded aggregate is committed back into the tree, so it can itself be a
  child of a fold one level up. This is what makes the accumulation hierarchical.
- **A child whose commitment is not in the tree is rejected**, so a prover cannot
  invent contributors.
- Sixteen children fold in one bounded step: 13,600 total at tier 3, matching an
  independently computed sum and maximum.

**Verdict: confirmed.** Bounded aggregation is expressible — but as an unrolled chain, not a
loop. `MAX_FANIN = 16`, chosen from the measurement above rather than from taste:
it is free relative to 8, and 32 does not compile on this machine.

---

## Assumption 4 — in-circuit signature verification

**Claim (spec §4).** `jubjubSchnorrVerify` may not be in the standard library; if
absent, port the `schnorr.compact` polyfill from Midnight's ZK Loan tutorial.

**It is present.** The polyfill is not needed and the plan's fallback can be deleted.

Probing the compiler pinned the exact signature — the error messages give it up
directly:

```compact
jubjubSchnorrVerify<size>(
  message: Vector<size, Field>,
  signature: JubjubSchnorrSignature,  // { announcement: JubjubPoint, response: Field }
  verifyingKey: JubjubPoint
): Boolean
```

**`jubjubSchnorrVerifyingKey` is NOT in scope in-circuit** — `unbound identifier`.
Key derivation is off-chain only (`ecMulGenerator(convertNumericToJubjubScalar(sk))`
in the runtime). The issuer's verifying key is derived off-chain and registered
on-chain as a `JubjubPoint`. That is the shape the issuer registry needs.

Note the argument order differs between the two sides:

| Side | Call |
|---|---|
| In-circuit | `jubjubSchnorrVerify<n>(msg, sig, vk)` |
| TypeScript | `jubjubSchnorrVerify(rtType, msg, verifyingKey, sig)` |

**Evidence.** `spikes/verify/contracts/sig_probe.compact`,
`spikes/verify/schnorr.test.ts` — 3 tests, all passing. A signature produced
off-chain by `jubjubSchnorrSign` verifies inside the circuit; a tampered message
is rejected; a signature under a different key is rejected.

**Verdict: confirmed, better than assumed.**

### The consequence the spec has to absorb

The signed message is `Vector<size, Field>` — **not bytes.** The plan's Task 3
specifies `encodeSignedMessage` as a fixed-width big-endian **byte** layout. That
encoding cannot be handed to `jubjubSchnorrVerify` as-is. The canonical signed
message must be a fixed-length vector of field elements, and the append-only
versioning rule now applies to a field-element layout.

---

## Follow-on finding — `degradeToTransient` is unsafe for identities

Not one of the five assumptions. Found while working out how a 32-byte identity
reaches the `Vector<size, Field>` message that `jubjubSchnorrVerify` requires.

`degradeToTransient(b: Bytes<32>): Field` is the obvious conversion, and it is
**lossy in a way that breaks the security requirement in spec §4.5.**

**It silently discards the entire least-significant byte.** Varying each of the
32 byte positions in turn, 31 change the output and byte 31 does not. 256 inputs
differing only in their low byte collapse to **one** field value.

Had the signed message packed `recipientId` this way, two account identities
differing only in their last byte would produce **the same signed message**. An
attacker grinds an account id matching a victim's first 31 bytes — 256 tries —
then replays the issuer's signature into their own account. The recipient
binding that §4.5 calls a security requirement would be defeated by the
encoding, silently, with every signature still verifying.

### The construction that is safe

Carry each `Bytes<32>` as **two** field elements of 16 bytes each. `Bytes<32>` is
indexable and bytes cast to `Field`, so the halves are built by unrolled Horner
evaluation. Each half is exactly 128 bits — comfortably under the 255-bit field
modulus, so neither is reduced:

```compact
export pure circuit bytes32ToFields(b: Bytes<32>): Vector<2, Field> {
  const hi: Field = (b[0] as Field) * 2^120 + … + (b[15] as Field);
  const lo: Field = (b[16] as Field) * 2^120 + … + (b[31] as Field);
  return [hi, lo];
}
```

**Evidence.** `spikes/verify/contracts/encode_probe.compact`,
`spikes/verify/encode.test.ts` — 6 tests, all passing. Every one of the 32 byte
positions changes the output; 256 inputs differing only in the low byte give 256
distinct results; all-ones yields exactly `2^128 - 1` in both halves; and the
circuit agrees with an independent TypeScript reference implementation.

**Consequence.** `degradeToTransient` is banned from any signed or committed
value in this protocol. It is a *transient* helper, and the name is the only
warning the toolchain gives.

---

## Assumption 5 — `HistoricMerkleTree` at depth

**Claim.** `HistoricMerkleTree<20, Bytes<32>>` accepts a membership path built
against an earlier root, so a holder can prove an old receipt while the tree grows.

**Evidence.** `spikes/verify/contracts/merkle.compact`,
`spikes/verify/merkle.test.ts` — 5 tests, all passing.

- A path snapshotted at 50 leaves still verifies after 30 further insertions.
  The **same stale path against a plain `MerkleTree<20>` is rejected** — the two
  types were run side by side in one contract, so this is a controlled comparison.
- 1,000 leaves inserted at depth 20; `firstFree()` is 1000, `isFull()` is false,
  and membership of the last leaf still verifies.
- `findPathForLeaf` measured at 0.55 ms against `pathForLeaf` at 0.14 ms over
  1,000 leaves — **4.1× slower**. The O(n) warning is real but immaterial at this
  size; it will not be at 10⁶. The SDK must track leaf indices and use
  `pathForLeaf`, never scan.
- A path for a leaf never inserted returns `undefined`.

### A footgun worth naming

`insert()` and `insertHash()` are not interchangeable, and mismatching them
**fails silently** — `checkRoot` returns `false` rather than raising:

| Insert | Circuit-side root helper | TypeScript lookup |
|---|---|---|
| `insert(leaf)` | `merkleTreePathRoot<20, Bytes<32>>(path)` | `findPathForLeaf(rawLeaf)` |
| `insertHash(hash)` | `merkleTreePathRootNoLeafHash<20>(path)` | `pathForLeaf(index, hash)` |

Crossing them produces a contract that compiles, runs, and rejects every valid
proof. Every task that touches a Merkle tree must state which pair it uses.

**Verdict: confirmed.**

---

## Consequences for the plan

1. **Task 3 (`encodeSignedMessage`) must be rewritten.** The canonical signed
   message is `Vector<n, Field>`, not a byte string. Fixed-width big-endian byte
   packing does not survive contact with `jubjubSchnorrVerify`. Every `Bytes<32>`
   field occupies **two** message slots via `bytes32ToFields`; `degradeToTransient`
   must not be used, for the reason above.
2. **Task 5 (`issuer-registry`) stores a `JubjubPoint` verifying key**, derived
   off-chain. There is no in-circuit key derivation to fall back on.
3. **Task 6's signature polyfill is deleted.** `jubjubSchnorrVerify` is in the
   standard library.
4. **`PROTOCOL.MAX_FANIN` changes from 8 to 16** in Task 2. The plan's 8 was a
   guess; 16 is measured, and costs the same to prove.
5. **Task 9's fold cannot be written as a loop.** It is an unrolled chain, and
   `MAX_FANIN` lives in generated contract source rather than in
   `@nokto-protocol/schema`. The schema constant becomes documentation of what the
   deployed contract was generated with, and a test must assert the two agree.
   Task 9 also inherits the generator (`spikes/verify/gen-fold.py` is the
   throwaway ancestor of a real build step) and must not name a circuit `fold`.
6. **Spec §4's delivery wording changes** from "cannot deliver to a non-caller" to
   "cannot inform a non-caller". The pull model survives; the reason is different.
7. **Every Merkle-touching task must declare its insert/lookup pairing.** The
   mismatch is silent.
8. **pnpm 11 build approval** uses `allowBuilds: { <pkg>: true }` in
   `pnpm-workspace.yaml`. The older `onlyBuiltDependencies` list is ignored, and
   an unapproved build script makes `pnpm exec` itself fail, not just install.
