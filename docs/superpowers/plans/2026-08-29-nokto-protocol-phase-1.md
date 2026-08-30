# Nokto Protocol — Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the public Nokto protocol — `@nokto-network/schema`, the Compact contracts, and `@nokto-network/sdk` — to the point where a registered issuer's signed income claim can be received into a vault, composed to a principal, and disclosed to a verifier as a ZK proof that reveals nothing but the predicate result.

**Architecture:** One deployed Compact contract assembled from modules. Accounts, income logs, vault positions, and compositions are commitments in `HistoricMerkleTree`s; amounts never touch the ledger. Aggregation is hierarchical — each account commits to a running aggregate, and a composition folds a child's already-committed aggregate upward in one bounded step, because Compact forbids recursion and unbounded loops.

**Tech Stack:** Compact (Midnight), TypeScript, pnpm workspaces, Vitest, `@midnight-ntwrk/compact-runtime`.

**Spec:** `docs/superpowers/specs/2026-08-29-nokto-protocol-design.md`

## Global Constraints

- **Everything committed here is published permanently.** No credentials, no real fixtures, no partner names, no commercial terms — in code, comments, or commit messages.
- **`@nokto-network/schema` has zero runtime dependencies.** Strict semver; the signed-message layout is append-only and versioned independently.
- **Authorization is never gated on `ownPublicKey()`.** It is prover-claimed and unbound to the signer. Use domain-separated derived identity: `persistentHash<Vector<2, Bytes<32>>>([pad(32, "<domain>"), sk])`.
- **Every hash and commitment carries a distinct domain separator.** Commitment and nullifier domains must differ or the two are linkable.
- **No ledger field ever holds an amount or a balance.** Shielded balances are not public; writing one publishes what shielding protects.
- **Loop bounds and Merkle depths are compile-time constants.** `1 < depth <= 32`.
- **Verify by execution, never by recall.** Training data on Compact and the Midnight SDK is unreliable. Compile *and run*.
- **Pin every `@midnight-ntwrk/*` version.** Task 1 pinned them: compact CLI 0.5.2, compiler 0.34.0, language 0.26.0, `compact-runtime` 0.19.0, `midnight-js` 4.1.1, `ledger` 4.0.0, `zswap` 4.0.0, `onchain-runtime` 0.3.0, pnpm 11.3.0, Node 25.9.0. Re-run Task 1 after any bump.
- **`pragma language_version >= 0.26;`** in every contract.
- **Compact has no division operator.** `a / b` is a parse error. Witness the quotient and remainder and verify by multiplication, bounding the remainder explicitly — the integer type does not bound it tightly enough.
- **Compact has no mutable locals.** `const` is the only binding form; assignment is legal only to ledger ADT fields. Nothing accumulates in a loop — it is an unrolled chain, generated if long. `fold` is a reserved keyword and cannot name a circuit.
- **`degradeToTransient` is banned from any signed or committed value.** It silently discards the least-significant byte of a `Bytes<32>`, which would let two identities differing only in their last byte sign the same message. Carry a `Bytes<32>` as two exact 128-bit field elements (`bytes32ToFields`, Task 3), or cast via `X as Bytes<32>`. This one is invisible at compile time and at run time — every signature still verifies.
- **In-circuit signature verification is `jubjubSchnorrVerify<n>(msg, sig, vk)` from the standard library.** No polyfill. Its message is `Vector<n, Field>`, never bytes. There is no in-circuit key derivation, so issuer verifying keys are derived off-chain and registered as `JubjubPoint`.
- **Every Compact module needs a test harness.** A module's exports are namespaced and never become contract circuits — a module file compiles to an empty `PureCircuits`. Harnesses live in `contracts/test/harness/` and are never deployed. A path-imported module's name must also equal its filename.
- **State which Merkle pairing you use.** `insert` pairs with `merkleTreePathRoot` and `findPathForLeaf`; `insertHash` pairs with `merkleTreePathRootNoLeafHash` and `pathForLeaf`. Crossing them **fails silently** — `checkRoot` returns false rather than raising. Depth is `1 < n <= 32`.
- **pnpm 11 approves build scripts via `allowBuilds: { <pkg>: true }` in `pnpm-workspace.yaml`.** The older `onlyBuiltDependencies` list is ignored, and an unapproved build script makes `pnpm exec` itself fail, not just `pnpm install`.
- **No disclosure without an active, user-issued grant.** A holder being *able* to construct
  a proof is not the same as having *permitted* one. Every disclosure circuit checks a grant
  that is scoped to one verifier and one predicate, time-bounded, and revocable. Selective
  disclosure is a permission the user issues, not a capability they happen to hold.
- **Predicates are additive, never mutated.** Each predicate is its own circuit with its own
  verifier key. Adding one is additive and safe; changing an existing one silently
  invalidates every verifier already relying on it. New market need means a new predicate
  type and a new `PROTOCOL.PREDICATE` entry — never a redefinition of an existing one.

---

### Task 1: Verify the five load-bearing Midnight assumptions

The spec's §4 was verified from documentation and source only — no compiler was available when it was written. Nothing else in this plan may proceed until each assumption is confirmed by compiling **and running** code. If one fails, stop and revise the spec.

**Files:**
- Create: `spikes/verify/contracts/*.compact`, `spikes/verify/*.test.ts`
- Create: `docs/verification/2026-08-29-assumptions.md`

**Interfaces:**
- Consumes: nothing.
- Produces: a verification report; confirmed values for `MAX_DEPTH`, `MAX_FANIN`, and the Merkle depths used by every later task.

- [x] **Step 1: Install the toolchain and record versions**

```bash
# The compact CLI is not installed in this environment.
compact --version || echo "NOT INSTALLED — install before continuing"
compact check
npm view @midnight-ntwrk/compact-runtime version
npm view @midnight-ntwrk/midnight-js version
```

Record every version in `docs/verification/2026-08-29-assumptions.md`. These are the pins for the whole project.

- [x] **Step 2: Verify a contract can custody and conditionally release shielded value**

Write `spikes/verify/contracts/vault.compact` with a `depositShielded` circuit calling `receiveShielded`, and a `withdrawShielded` circuit that asserts a derived-identity check before calling `sendShielded`. Compile it.

```bash
compact compile spikes/verify/contracts/vault.compact spikes/verify/managed/vault
```

Expected: compiles. Then run it and assert that withdrawal fails for a caller without the secret and succeeds for one with it.

- [x] **Step 3: Verify the delivery constraint**

Confirm by execution that value sent to a party other than the transaction caller does not reach them usefully. This is the constraint that forces the pull model. Record the exact observed behaviour — if it has changed since the docs were written, the vault design may be simplifiable.

- [x] **Step 4: Verify bounded aggregation and find the real limits**

Write a circuit with `for (const i of 0..N)` folding N committed aggregates. Compile at N = 2, 4, 8, 16, 32. Record compile time, and the proving time for each.

```bash
for n in 2 4 8 16 32; do echo "=== N=$n ==="; time compact compile spikes/verify/contracts/fold_$n.compact spikes/verify/managed/fold_$n; done
```

Expected: compiles at small N; time grows with N. **Pick `MAX_FANIN` from this data, not from taste.** Record the chosen value and the measurement that justifies it.

- [x] **Step 5: Verify in-circuit Schnorr signature verification**

Confirm whether `jubjubSchnorrVerify` exists in the installed standard library:

```bash
compact compile spikes/verify/contracts/sig_stdlib.compact spikes/verify/managed/sig 2>&1 | head -20
```

If it compiles, use it and delete the polyfill task below. If not, port the `schnorr.compact` module from Midnight's ZK Loan tutorial and verify a signature produced off-chain by `@midnight-ntwrk/compact-runtime`'s signing helper round-trips successfully.

- [x] **Step 6: Verify Merkle tree behaviour at depth**

Insert 1000 leaves into a `HistoricMerkleTree<20, Bytes<32>>`, confirm `checkRoot` accepts a path generated against an *earlier* root, and time `findPathForLeaf` versus `pathForLeaf` to confirm the O(n) warning is real at this size.

- [x] **Step 7: Write the verification report**

Record for each assumption: confirmed / refuted / changed, the evidence, and the chosen constants. Any refutation blocks the plan and returns to the spec.

- [x] **Step 8: Commit**

```bash
git add spikes/ docs/verification/
git commit -m "chore: verify Midnight assumptions by execution before Phase 1"
```

---

### Task 2: `@nokto-network/schema` — types and constants

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`
- Create: `packages/schema/package.json`, `packages/schema/src/index.ts`
- Create: `packages/schema/src/{account,composition,income,disclosure,issuer,constants}.ts`
- Test: `packages/schema/test/schema.test.ts`

**Interfaces:**
- Consumes: Task 1's verified constants — `MAX_FANIN = 16`, Merkle depths, and the toolchain pins in `docs/verification/2026-08-29-assumptions.md`.
- Produces: `HolderType`, `AssuranceTier`, `AccountId`, `Composition`, `IncomeClaim`, `AccountAggregate`, `DisclosurePredicate`, `IssuerRecord`, `PROTOCOL`.

- [x] **Step 1: Write the failing test**

```typescript
// packages/schema/test/schema.test.ts
import { describe, it, expect } from 'vitest';
import { HolderType, AssuranceTier, PROTOCOL } from '../src/index.js';

describe('schema constants', () => {
  it('exposes the three holder types', () => {
    expect(HolderType.Person).toBe('person');
    expect(HolderType.Company).toBe('company');
    expect(HolderType.Agent).toBe('agent');
  });

  it('orders assurance tiers so lower is stronger', () => {
    expect(AssuranceTier.IssuerAttested).toBe(1);
    expect(AssuranceTier.RailObserved).toBe(2);
    expect(AssuranceTier.SelfDeclared).toBe(3);
    expect(AssuranceTier.IssuerAttested).toBeLessThan(AssuranceTier.SelfDeclared);
  });

  it('pins protocol parameters that must match the circuits', () => {
    expect(PROTOCOL.MAX_DEPTH).toBeGreaterThanOrEqual(3);
    // 16 is the measured value from Task 1, not a floor to be tuned. Asserted
    // exactly, because the generated contract is built against this number.
    expect(PROTOCOL.MAX_FANIN).toBe(16);
    expect(PROTOCOL.SIGNED_MESSAGE_VERSION).toBe(1);
    expect(PROTOCOL.SIGNED_MESSAGE_FIELDS).toBe(11);
  });
});
```

- [x] **Step 2: Run it and confirm it fails**

Run: `pnpm --filter @nokto-network/schema test`
Expected: FAIL — cannot resolve `../src/index.js`.

- [x] **Step 3: Implement the constants**

```typescript
// packages/schema/src/constants.ts
export const HolderType = {
  Person: 'person',
  Company: 'company',
  Agent: 'agent',
} as const;
export type HolderType = (typeof HolderType)[keyof typeof HolderType];

/** Lower is stronger. An aggregate's tier is the MAXIMUM (weakest) of its contributors. */
export const AssuranceTier = {
  IssuerAttested: 1,
  RailObserved: 2,
  SelfDeclared: 3,
} as const;
export type AssuranceTier = (typeof AssuranceTier)[keyof typeof AssuranceTier];

/**
 * Protocol parameters. These are compile-time constants in the Compact
 * circuits; a conformance vector asserts the two agree. Values come from
 * the Task 1 measurements, not from taste.
 */
export const PROTOCOL = {
  MAX_DEPTH: 4,
  /**
   * Measured in Task 1, not chosen. The proving key doubles from fan-in 2 to 4
   * to 8 and then stops (x1.01 from 8 to 16) because PLONK pads to a
   * power-of-two domain — so 8 and 16 cost the same to prove, and picking 8
   * would pay for 16 and use half. Fan-in 32 does not compile on real hardware.
   *
   * The fold is generated, not parameterised (Compact has no mutable locals),
   * so this constant DOCUMENTS what the deployed contract was generated with.
   * Changing it here changes nothing until the contract is regenerated. Task 9
   * asserts the two agree.
   */
  MAX_FANIN: 16,
  INCOME_LOG_DEPTH: 24,
  VAULT_DEPTH: 20,
  COMPOSITION_DEPTH: 16,
  PASSPORT_DEPTH: 20,
  SIGNED_MESSAGE_VERSION: 1,
  /** Field elements in the canonical signed message. See Task 3. */
  SIGNED_MESSAGE_FIELDS: 11,
} as const;

/**
 * Predicate registry. Each entry is a distinct circuit with a distinct
 * verifier key. Entries are append-only: a verifier that pinned
 * IncomeAtLeast v1 must keep working forever, so v1 semantics never change.
 * A new market need adds an entry; it never edits one.
 */
export const PredicateType = {
  IncomeAtLeast: 'income_at_least',
} as const;
export type PredicateType = (typeof PredicateType)[keyof typeof PredicateType];

export const PREDICATE = {
  [PredicateType.IncomeAtLeast]: { id: 1, version: 1, circuit: 'discloseIncomeAtLeast' },
} as const;

export const DOMAIN = {
  passport:    'nokto:passport:v1',
  incomeEvent: 'nokto:income:commit:v1',
  incomeNul:   'nokto:income:nul:v1',
  vaultPos:    'nokto:vault:commit:v1',
  composition: 'nokto:composition:commit:v1',
  compNul:     'nokto:composition:nul:v1',
  foldNul:     'nokto:fold:nul:v1',
  aggregate:   'nokto:aggregate:commit:v1',
  identity:    'nokto:identity:v1',
  claimMsg:    'nokto:claim:msg:v1',
} as const;
```

- [x] **Step 4: Implement the record types**

```typescript
// packages/schema/src/income.ts
import type { AssuranceTier } from './constants.js';

/** The exact tuple an issuer signs. Field order is normative and append-only. */
export interface SignedIncomeMessage {
  version: number;          // PROTOCOL.SIGNED_MESSAGE_VERSION
  recipientId: string;      // hex Bytes<32> — binds the claim to one account
  amount: bigint;
  currency: string;         // ISO 4217, or a token color for non-fiat
  occurredAt: bigint;       // seconds since epoch
  issuerKeyId: string;      // hex Bytes<32>
  tier: AssuranceTier;
  claimNonce: string;       // hex Bytes<32> — replay protection
}

export interface IncomeClaim {
  message: SignedIncomeMessage;
  signature: { announcement: { x: bigint; y: bigint }; response: bigint };
}
```

```typescript
// packages/schema/src/composition.ts
/** Weights are basis points (10000 = 100%) so circuit arithmetic stays integral. */
export interface Composition {
  sourceId: string;
  principalId: string;
  attributionBps: number;
  entitlementBps: number;
  validFrom: bigint;
  validUntil: bigint;
  nonce: string;
}
```

```typescript
// packages/schema/src/account.ts
import type { AssuranceTier } from './constants.js';

export interface AccountAggregate {
  total: bigint;
  periodStart: bigint;
  periodEnd: bigint;
  minTier: AssuranceTier;   // weakest contributing tier
  eventCount: bigint;
  foldNonce: string;
}
```

```typescript
// packages/schema/src/disclosure.ts
import type { AssuranceTier } from './constants.js';

export interface DisclosurePredicate {
  type: PredicateType;
  principalId: string;
  periodStart: bigint;
  periodEnd: bigint;
  minTier: AssuranceTier;   // proof will not construct over weaker events
  threshold: bigint;
  currency: string;
}

/**
 * The user's permission for one verifier to receive one predicate answer.
 * Scoped, time-bounded, and revocable -- this is what makes disclosure a
 * permission the holder issues rather than a capability they merely have.
 */
export interface DisclosureGrant {
  grantId: string;
  principalId: string;
  verifierId: string;       // exactly one verifier; grants are not bearer tokens
  predicateType: PredicateType;
  paramsHash: string;       // binds the grant to specific predicate arguments
  validFrom: bigint;
  validUntil: bigint;
  nonce: string;
}
```

- [x] **Step 5: Run the tests and confirm they pass**

Run: `pnpm --filter @nokto-network/schema test`
Expected: PASS, 3 tests.

- [x] **Step 6: Commit**

```bash
git add package.json pnpm-workspace.yaml tsconfig.base.json packages/schema/
git commit -m "feat(schema): add account, composition, income, and disclosure types"
```

---

### Task 3: `@nokto-network/schema` — the canonical signed message

Vectors are how a third party proves their implementation agrees with ours, and how we catch schema/circuit drift. This layout is **append-only forever** — every issuer signs it and every verifier depends on it — so it is worth getting exactly right once.

**The message is a vector of field elements, not bytes.** `jubjubSchnorrVerify<size>` takes `Vector<size, Field>` (Task 1, Assumption 4). A byte string cannot be handed to it.

**Every `Bytes<32>` occupies two slots.** The obvious conversion, `degradeToTransient`, **silently discards the least-significant byte** — verified in Task 1. Packing `recipientId` that way would let an attacker grind an account id matching a victim's first 31 bytes in 256 tries and replay the issuer's signature into their own account, with every signature still verifying. Each `Bytes<32>` is therefore split into two exact 128-bit halves. **`degradeToTransient` must not appear anywhere in this package.**

**Files:**
- Create: `packages/schema/src/vectors.ts`, `packages/schema/src/encode.ts`
- Test: `packages/schema/test/vectors.test.ts`

**Interfaces:**
- Consumes: `SignedIncomeMessage`, `DOMAIN`, `PROTOCOL` from Task 2.
- Produces: `bytes32ToFields(b): [bigint, bigint]`, `encodeSignedMessage(msg): bigint[]`, `VECTORS`.

#### The layout

Eleven field elements, fixed slots, append-only. New fields are appended and the version increments; a slot is never reordered, resized, or reused.

| Slot | Content | Width |
|---:|---|---|
| 0 | `version` | 16 bits |
| 1–2 | `recipientId` hi, lo | 128 + 128 |
| 3 | `amount` (minor units) | 128 bits |
| 4 | `currency` (8 ASCII bytes, big-endian) | 64 bits |
| 5 | `occurredAt` (seconds since epoch) | 64 bits |
| 6–7 | `issuerKeyId` hi, lo | 128 + 128 |
| 8 | `tier` | 8 bits |
| 9–10 | `claimNonce` hi, lo | 128 + 128 |

Every slot is well under the ~255-bit field modulus, so nothing is reduced.

- [x] **Step 1: Write the failing test**

```typescript
// packages/schema/test/vectors.test.ts
import { describe, it, expect } from 'vitest';
import { bytes32ToFields, encodeSignedMessage, PROTOCOL, VECTORS } from '../src/index.js';

const bytesOf = (hex: string) =>
  Uint8Array.from(Buffer.from(hex.padStart(64, '0'), 'hex'));

describe('bytes32ToFields', () => {
  it('carries all 32 bytes — no position is discarded', () => {
    const base = bytes32ToFields(new Uint8Array(32)).join(':');
    for (let pos = 0; pos < 32; pos++) {
      const b = new Uint8Array(32);
      b[pos] = 0xff;
      expect(bytes32ToFields(b).join(':'), `byte ${pos} was discarded`).not.toBe(base);
    }
  });

  it('is injective over inputs differing only in the low byte', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 256; i++) {
      seen.add(bytes32ToFields(bytesOf(i.toString(16).padStart(2, '0'))).join(':'));
    }
    expect(seen.size).toBe(256);
  });

  it('produces exact 128-bit halves at all-ones', () => {
    expect(bytes32ToFields(bytesOf('f'.repeat(64)))).toEqual([
      (1n << 128n) - 1n,
      (1n << 128n) - 1n,
    ]);
  });
});

describe('signed message encoding', () => {
  it('is stable for the canonical vector', () => {
    const v = VECTORS.signedMessage[0];
    expect(encodeSignedMessage(v.input).map(String)).toEqual(v.expected);
  });

  it('has exactly the pinned number of slots', () => {
    const v = VECTORS.signedMessage[0];
    expect(encodeSignedMessage(v.input)).toHaveLength(PROTOCOL.SIGNED_MESSAGE_FIELDS);
  });

  it('changes when any field changes', () => {
    const v = VECTORS.signedMessage[0];
    const base = encodeSignedMessage(v.input).join(':');
    for (const altered of [
      { ...v.input, amount: v.input.amount + 1n },
      { ...v.input, tier: 2 as const },
      { ...v.input, occurredAt: v.input.occurredAt + 1n },
      { ...v.input, currency: 'EUR' },
    ]) {
      expect(encodeSignedMessage(altered as typeof v.input).join(':')).not.toBe(base);
    }
  });

  it('changes when the recipient differs only in its last byte', () => {
    // The exact forgery degradeToTransient would have allowed.
    const v = VECTORS.signedMessage[0];
    const a = encodeSignedMessage(v.input).join(':');
    const b = encodeSignedMessage({
      ...v.input,
      recipientId: v.input.recipientId.slice(0, -2) + 'ff',
    }).join(':');
    expect(b).not.toBe(a);
  });
});
```

- [x] **Step 2: Run it and confirm it fails**

Run: `pnpm --filter @nokto-network/schema test vectors`
Expected: FAIL — `bytes32ToFields` is not exported.

- [x] **Step 3: Implement the encoder**

```typescript
// packages/schema/src/encode.ts
import type { SignedIncomeMessage } from './income.js';

const hex32 = (h: string): Uint8Array => {
  const s = h.startsWith('0x') ? h.slice(2) : h;
  if (s.length !== 64) throw new RangeError('expected 32-byte hex');
  return Uint8Array.from(Buffer.from(s, 'hex'));
};

const beUint = (b: Uint8Array, from: number, len: number): bigint => {
  let v = 0n;
  for (let i = from; i < from + len; i++) v = (v << 8n) | BigInt(b[i]);
  return v;
};

const fits = (v: bigint, bits: number, what: string): bigint => {
  if (v < 0n || v >= 1n << BigInt(bits)) {
    throw new RangeError(`${what} does not fit in ${bits} bits`);
  }
  return v;
};

/**
 * Carry a 32-byte value into two field elements without loss.
 *
 * NOT degradeToTransient: that silently drops the least-significant byte, so
 * two identities differing only in their last byte would sign the same message.
 * Each half here is exactly 128 bits, well under the field modulus.
 */
export function bytes32ToFields(b: Uint8Array): [bigint, bigint] {
  if (b.length !== 32) throw new RangeError('expected 32 bytes');
  return [beUint(b, 0, 16), beUint(b, 16, 16)];
}

/**
 * The normative signed message. Append-only: never reorder, resize, or reuse a
 * slot. To add a field, append it and increment SIGNED_MESSAGE_VERSION.
 */
export function encodeSignedMessage(m: SignedIncomeMessage): bigint[] {
  const currency = Buffer.from(m.currency, 'ascii');
  if (currency.length > 8) throw new RangeError('currency must be at most 8 bytes');
  const currencyPadded = new Uint8Array(8);
  currencyPadded.set(currency, 0);

  const [recipientHi, recipientLo] = bytes32ToFields(hex32(m.recipientId));
  const [issuerHi, issuerLo] = bytes32ToFields(hex32(m.issuerKeyId));
  const [nonceHi, nonceLo] = bytes32ToFields(hex32(m.claimNonce));

  return [
    fits(BigInt(m.version), 16, 'version'),
    recipientHi,
    recipientLo,
    fits(m.amount, 128, 'amount'),
    beUint(currencyPadded, 0, 8),
    fits(m.occurredAt, 64, 'occurredAt'),
    issuerHi,
    issuerLo,
    fits(BigInt(m.tier), 8, 'tier'),
    nonceHi,
    nonceLo,
  ];
}
```

- [x] **Step 4: Add the vector fixture**

```typescript
// packages/schema/src/vectors.ts
import type { SignedIncomeMessage } from './income.js';

const Z = '0'.repeat(64);
const canonical: SignedIncomeMessage = {
  version: 1,
  recipientId: Z.slice(0, 62) + '01',
  amount: 125_00n,
  currency: 'USD',
  occurredAt: 1_756_000_000n,
  issuerKeyId: Z.slice(0, 62) + '02',
  tier: 1,
  claimNonce: Z.slice(0, 62) + '03',
};

export const VECTORS = {
  signedMessage: [
    {
      name: 'canonical tier-1 claim',
      input: canonical,
      // Generated once by running encodeSignedMessage(canonical) and pasted
      // here as decimal strings. If this ever changes, the wire format broke.
      expected: ['FILL_FROM_FIRST_RUN'],
    },
  ],
} as const;
```

Run the encoder once, paste the eleven decimal strings over the placeholder, and confirm the test passes. This is the one place a literal is generated rather than reasoned out — a golden value by construction.

- [x] **Step 5: Run the tests and confirm they pass**

Run: `pnpm --filter @nokto-network/schema test`
Expected: PASS.

- [x] **Step 7: Prove the round-trip through a circuit**

The TypeScript tests prove the encoder is self-consistent; the Compact tests prove
`jubjubSchnorrVerify` works. Neither proves that a message *this encoder* produces
is accepted by *that circuit*. `spikes/verify/claim.test.ts` closes the gap: both
conformance vectors are signed off-chain with `jubjubSchnorrSign` and verified by
`jubjubSchnorrVerify<11>` in-circuit, and three forgeries are rejected — a claim
replayed into an account differing only in its last byte, a tampered amount, and a
signature from an unregistered issuer.

- [x] **Step 6: Commit**

```bash
git add packages/schema/
git commit -m "feat(schema): add the canonical field-element signed message"
```

---

### Task 4: `lib/identity.compact` — derived identity

**Two module mechanics that are easy to get wrong, both found by compiling:**

1. **A module's exports never become contract circuits.** A file containing only `module identity { ... }` compiles to a contract with an **empty** `PureCircuits`, so its circuits cannot be called from a test. Every module needs a thin **test harness contract** that imports it and re-exports what the tests exercise. Harnesses live in `contracts/test/harness/` and are never deployed.
2. **A path-imported module's name must equal its filename.** `import "../lib/identity"` requires `identity.compact` to define `module identity` — `module Identity` fails with `defines module Identity rather than expected module identity`.

**Files:**
- Create: `contracts/package.json`, `contracts/build.sh` (workspace member, not published)
- Create: `contracts/lib/identity.compact`
- Create: `contracts/test/harness/identity-harness.compact`
- Test: `contracts/test/identity.test.ts`

**Interfaces:**
- Produces: module `identity`, exporting `deriveIdentity(sk: Bytes<32>): Bytes<32>`.

- [x] **Step 1: Write the failing test**

```typescript
// contracts/test/identity.test.ts
import { describe, it, expect } from 'vitest';
import { pureCircuits } from '../managed/identity/contract/index.js';

const key = (n: number) => { const a = new Uint8Array(32); a[31] = n; return a; };

describe('derived identity', () => {
  it('is deterministic for the same secret', () => {
    expect(pureCircuits.deriveIdentity(key(1)))
      .toEqual(pureCircuits.deriveIdentity(key(1)));
  });

  it('differs for different secrets', () => {
    expect(pureCircuits.deriveIdentity(key(1)))
      .not.toEqual(pureCircuits.deriveIdentity(key(2)));
  });
});
```

- [x] **Step 2: Run it and confirm it fails**

Run: `pnpm vitest run contracts/test/identity.test.ts`
Expected: FAIL — `../managed/identity/contract/index.js` does not exist.

- [x] **Step 3: Implement the module**

```compact
// contracts/lib/identity.compact
pragma language_version >= 0.26;

// Domain-separated identity derivation.
//
// ownPublicKey() is NOT used for authorization anywhere in this codebase. It
// returns a prover-claimed value with no binding to the transaction signer, so
// any check against it can be satisfied by any caller — they simply supply the
// value the check expects.
//
// The module name must match the filename for `import "../lib/identity"` to
// resolve it.
module identity {
  import CompactStandardLibrary;

  export pure circuit deriveIdentity(sk: Bytes<32>): Bytes<32> {
    return persistentHash<Vector<2, Bytes<32>>>([pad(32, "nokto:identity:v1"), sk]);
  }
}
```

- [x] **Step 4: Add the test harness**

Without this the module's circuits are unreachable from tests.

```compact
// contracts/test/harness/identity-harness.compact
pragma language_version >= 0.26;
import CompactStandardLibrary;
import "../../lib/identity" prefix identity_;

export pure circuit deriveIdentity(sk: Bytes<32>): Bytes<32> {
  return identity_deriveIdentity(sk);
}
```

- [x] **Step 5: Compile and run the tests**

```bash
./contracts/build.sh
pnpm --filter @nokto-network/contracts test
```

Expected: PASS, 5 tests. Beyond determinism and distinctness, assert that **every byte of the secret affects the result** (a derivation ignoring part of the secret would let two holders share an identity, and the vault gates withdrawal on exactly this value) and that the circuit's domain separator **matches `DOMAIN.identity` from the schema**, computed independently — otherwise the two can drift and every identity silently changes.

- [x] **Step 6: Commit**

```bash
git add contracts/ pnpm-workspace.yaml
git commit -m "feat(contracts): add domain-separated derived identity"
```

---

### Task 5: `issuer-registry` — registered keys bound to tiers

**Files:**
- Create: `contracts/issuer-registry/issuer-registry.compact`, `contracts/issuer-registry/witnesses.ts`
- Test: `contracts/test/issuer-registry.test.ts`

**Interfaces:**
- Consumes: `deriveIdentity` (Task 4), `AssuranceTier` (Task 2).
- Produces: circuits `registerIssuer(keyX, keyY, tier)`, `revokeIssuer(keyId)`, pure `issuerKeyId(keyX, keyY)`; ledger `issuers`, `admin`.

**Registration is create-only, and revocation is permanent.** `registerIssuer` must refuse a key it already knows. Without that, calling it again silently overwrites a revoked record — reinstating a revoked issuer, possibly at a *stronger* tier, with no distinct operation to audit. A key is normally revoked because it was compromised, and a compromised key should never become trusted again: an issuer recovering from one registers a fresh key, which is its own auditable event. There is deliberately no reinstate circuit.

**Use the test simulator, not raw contexts.** `contracts/test/support/sim.ts` wraps the runtime. Circuits are **async** in `compact-runtime` 0.19 and `createCircuitContext` takes **eleven** arguments — an earlier draft of this plan showed a four-argument synchronous call, which does not exist. `sim.attempt()` calls a circuit without persisting state, so a rejection test can also assert that nothing changed.

- [x] **Step 1: Write the failing test**

```typescript
// contracts/test/issuer-registry.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import * as RT from '@midnight-ntwrk/compact-runtime';
import { Contract, ledger } from '../managed/issuer-registry/contract/index.js';

const COIN = '0'.repeat(64);
const ADDR = RT.sampleContractAddress();
const key = (n: number) => { const a = new Uint8Array(32); a[31] = n; return a; };
const ADMIN = key(1), STRANGER = key(9);

describe('issuer registry', () => {
  let contract: any, ctx: any;
  beforeEach(() => {
    contract = new Contract({ secretKey: (w: any) => [w.privateState, w.privateState.sk] });
    const ctor = contract.initialState(RT.createConstructorContext({ sk: ADMIN }, COIN));
    ctx = RT.createCircuitContext(ADDR, COIN, ctor.currentContractState, { sk: ADMIN });
  });

  it('lets the admin register an issuer at a tier', () => {
    const next = contract.impureCircuits.registerIssuer(ctx, 7n, 11n, 1n).context;
    expect(ledger(next.currentQueryContext.state).issuers.size()).toBe(1n);
  });

  it('rejects a non-admin', () => {
    const bad = { ...ctx, currentPrivateState: { sk: STRANGER } };
    expect(() => contract.impureCircuits.registerIssuer(bad, 7n, 11n, 1n))
      .toThrow('not authorized');
  });

  it('rejects an out-of-range tier', () => {
    expect(() => contract.impureCircuits.registerIssuer(ctx, 7n, 11n, 4n))
      .toThrow('invalid tier');
  });
});
```

- [x] **Step 2: Run it and confirm it fails**

Run: `pnpm vitest run contracts/test/issuer-registry.test.ts`
Expected: FAIL — managed output does not exist.

- [x] **Step 3: Implement the contract**

```compact
// contracts/issuer-registry/issuer-registry.compact
pragma language_version >= 0.26;
import CompactStandardLibrary;
import "../lib/identity" prefix identity_;

witness secretKey(): Bytes<32>;

// The verifying key is a JubjubPoint. It is derived OFF-CHAIN — Compact has no
// jubjubSchnorrVerifyingKey (Task 1) — and registered here as a point.
export struct IssuerRecord {
  key: JubjubPoint;
  tier: Uint<8>;
  active: Boolean;
}

export ledger issuers: Map<Bytes<32>, IssuerRecord>;
export sealed ledger admin: Bytes<32>;

constructor() {
  admin = disclose(identity_deriveIdentity(secretKey()));
}

circuit requireAdmin(): [] {
  assert(admin == identity_deriveIdentity(secretKey()), "not authorized");
}

export circuit registerIssuer(keyX: Field, keyY: Field, tier: Uint<8>): [] {
  requireAdmin();
  assert(disclose(tier) >= 1 && disclose(tier) <= 3, "invalid tier");
  // Bind the id to BOTH coordinates. Hashing only X would let two distinct
  // points — a point and its negation share an X — collide on one id.
  const keyId = persistentHash<Vector<3, Bytes<32>>>(
    [pad(32, "nokto:issuer:key:v1"),
     disclose(keyX) as Bytes<32>, disclose(keyY) as Bytes<32>]);
  issuers.insert(keyId, IssuerRecord {
    key: constructJubjubPoint(disclose(keyX), disclose(keyY)),
    tier: disclose(tier), active: true
  });
}

export circuit revokeIssuer(keyId: Bytes<32>): [] {
  requireAdmin();
  assert(issuers.member(disclose(keyId)), "unknown issuer");
  const r = issuers.lookup(disclose(keyId));
  issuers.insert(disclose(keyId), IssuerRecord {
    key: r.key, tier: r.tier, active: false
  });
}
```

```typescript
// contracts/issuer-registry/witnesses.ts
import type { WitnessContext } from '@midnight-ntwrk/compact-runtime';

export type IssuerRegistryPrivateState = { sk: Uint8Array };

export const witnesses = {
  secretKey: ({ privateState }: WitnessContext<any, IssuerRegistryPrivateState>):
    [IssuerRegistryPrivateState, Uint8Array] => [privateState, privateState.sk],
};
```

- [x] **Step 4: Compile and run the tests**

```bash
compact compile contracts/issuer-registry/issuer-registry.compact contracts/managed/issuer-registry
pnpm vitest run contracts/test/issuer-registry.test.ts
```

Expected: PASS, 3 tests.

- [x] **Step 5: Commit**

```bash
git add contracts/issuer-registry/ contracts/test/issuer-registry.test.ts
git commit -m "feat(contracts): add issuer registry with tier binding and admin gate"
```

---

### Task 6: `account` — income log with in-circuit signature verification

The trust anchor. An income event enters the log only if a registered, **active** issuer signed it *and* the signature binds the claim to this caller *and* the caller has a live subject binding.

**The parts split, and why.** The spec's model is one deployed contract (§5). Compact's `include` is verbatim textual insertion, so ledger declarations and circuits from an included file become part of the includer. `contracts/parts/{issuers,passport,income}.compact` therefore hold the real definitions, and both the standalone test contracts and the composed `account.compact` include them. There is exactly one definition of each and no drift. Parts carry no pragma and rely on the includer's imports, so they are never compiled alone — they are excluded from the compile check.

**The registry governs tier, not the issuer.** `tier` is a parameter because the issuer signs it, but the circuit asserts the signed tier equals the *registered* tier. Without that assertion an issuer registered at tier 3 could sign tier 1 and promote itself; with it, the tier is both signed (so it cannot be reinterpreted) and governed (so it cannot be inflated). Test both directions.

**Files:**
- Create: `contracts/account/account.compact`, `contracts/account/witnesses.ts`
- Create: `contracts/lib/message.compact` — `bytes32ToFields` and `buildClaimMessage`, mirroring Task 3 slot for slot
- Test: `contracts/test/account-income.test.ts`

**Interfaces:**
- Consumes: `IssuerRecord`, `deriveIdentity`, the encoding from Task 3.
- Produces: circuit `recordIncome(...)`; ledger `incomeLog`, `usedClaimNonces`.

- [x] **Step 1: Write the failing test — including the replay attack**

```typescript
// contracts/test/account-income.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import * as RT from '@midnight-ntwrk/compact-runtime';
import { Contract, ledger } from '../managed/account/contract/index.js';
import { signClaim, ISSUER_SK } from './helpers/issuer.js';

const COIN = '0'.repeat(64);
const ADDR = RT.sampleContractAddress();
const key = (n: number) => { const a = new Uint8Array(32); a[31] = n; return a; };
const ALICE = key(1), MALLORY = key(2);

describe('recording income', () => {
  let contract: any, ctx: any;
  beforeEach(() => {
    contract = new Contract({ secretKey: (w: any) => [w.privateState, w.privateState.sk] });
    const ctor = contract.initialState(RT.createConstructorContext({ sk: ALICE }, COIN));
    ctx = RT.createCircuitContext(ADDR, COIN, ctor.currentContractState, { sk: ALICE });
  });

  it('accepts a correctly signed claim', () => {
    const claim = signClaim({ recipient: ALICE, amount: 12500n, tier: 1 });
    const next = contract.impureCircuits.recordIncome(ctx, claim).context;
    expect(ledger(next.currentQueryContext.state).usedClaimNonces.size()).toBe(1n);
  });

  it("rejects a claim replayed into another account", () => {
    const claim = signClaim({ recipient: ALICE, amount: 12500n, tier: 1 });
    const mallory = { ...ctx, currentPrivateState: { sk: MALLORY } };
    expect(() => contract.impureCircuits.recordIncome(mallory, claim))
      .toThrow('claim not bound to caller');
  });

  it('rejects a tampered amount', () => {
    const claim = signClaim({ recipient: ALICE, amount: 12500n, tier: 1 });
    claim.message.amount = 999999n;
    expect(() => contract.impureCircuits.recordIncome(ctx, claim))
      .toThrow('invalid issuer signature');
  });

  it('rejects the same claim twice', () => {
    const claim = signClaim({ recipient: ALICE, amount: 12500n, tier: 1 });
    const next = contract.impureCircuits.recordIncome(ctx, claim).context;
    expect(() => contract.impureCircuits.recordIncome(next, claim))
      .toThrow('claim already used');
  });
});
```

- [x] **Step 2: Run it and confirm it fails**

Run: `pnpm vitest run contracts/test/account-income.test.ts`
Expected: FAIL — managed output does not exist.

- [x] **Step 3: Implement the circuit**

```compact
// contracts/account/account.compact
pragma language_version >= 0.26;
import CompactStandardLibrary;
import "../lib/identity" prefix identity_;
import "../lib/message" prefix msg_;

// jubjubSchnorrVerify and JubjubSchnorrSignature come from the standard
// library — verified in Task 1. There is no lib/schnorr.compact to write.
witness secretKey(): Bytes<32>;
witness claimSignature(): JubjubSchnorrSignature;

export ledger incomeLog: HistoricMerkleTree<24, Bytes<32>>;
export ledger usedClaimNonces: Set<Bytes<32>>;
export ledger issuers: Map<Bytes<32>, IssuerRecord>;   // shared with Task 5

export circuit recordIncome(
  recipientId: Bytes<32>,
  amount: Uint<128>,
  occurredAt: Uint<64>,
  issuerKeyId: Bytes<32>,
  tier: Uint<8>,
  claimNonce: Bytes<32>
): [] {
  // 1. The claim must name this caller. Without this, an observed signature
  //    can be replayed into any account.
  assert(recipientId == identity_deriveIdentity(secretKey()),
    "claim not bound to caller");

  // 2. The issuer must be registered.
  assert(issuers.member(disclose(issuerKeyId)), "unknown issuer");

  // 3. The signature must verify over the exact signed-message layout.
  //    A tampered field changes the message and fails here.
  //    Eleven field elements, matching @nokto-network/schema slot for slot.
  const msg = msg_buildClaimMessage(recipientId, amount, occurredAt,
                                    issuerKeyId, tier, claimNonce);
  assert(jubjubSchnorrVerify<11>(msg, claimSignature(), issuerKey(issuerKeyId)),
    "issuer signature invalid");

  // 4. One-shot: the nonce may never be reused.
  assert(!usedClaimNonces.member(disclose(claimNonce)), "claim already used");
  usedClaimNonces.insert(disclose(claimNonce));

  // 5. Commit the event. The amount never reaches the ledger.
  const commitment = persistentCommit<Vector<4, Bytes<32>>>(
    [pad(32, "nokto:income:commit:v1"),
     recipientId,
     amount as Field as Bytes<32>,
     occurredAt as Field as Bytes<32>],
    claimNonce);
  incomeLog.insert(disclose(commitment));
}
```

Implement `contracts/lib/message.compact` so `buildClaimMessage` mirrors `encodeSignedMessage` from Task 3 **slot for slot**, returning `Vector<11, Field>`:

```compact
// contracts/lib/message.compact
pragma language_version >= 0.26;
import CompactStandardLibrary;

// Carry a Bytes<32> into two exact 128-bit field elements.
//
// NOT degradeToTransient. That silently discards the least-significant byte
// (Task 1), so two recipient ids differing only in their last byte would sign
// the SAME message — 256 tries to forge. Verified in spikes/verify/encode.test.ts.
export pure circuit bytes32ToFields(b: Bytes<32>): Vector<2, Field> {
  const hi: Field = (b[0] as Field) * 1329227995784915872903807060280344576
                  + (b[1] as Field) * 5192296858534827628530496329220096
                  /* … bytes 2..14, each * 256^(15-i) … */
                  + (b[15] as Field);
  const lo: Field = (b[16] as Field) * 1329227995784915872903807060280344576
                  /* … bytes 17..30 … */
                  + (b[31] as Field);
  return [hi, lo];
}
```

Write the full Horner chains out — there are 32 terms and no loop can build them, because Compact has no mutable locals. Generate them with a script if you prefer, but commit the expanded source.

`issuerKey` unpacks the registered `JubjubPoint` verifying key. Note that key derivation has **no in-circuit equivalent** (`jubjubSchnorrVerifyingKey` is unbound in Compact), so the key is derived off-chain and registered as a point — see Task 5.

- [x] **Step 4: Compile and run the tests**

```bash
compact compile contracts/account/account.compact contracts/managed/account
pnpm vitest run contracts/test/account-income.test.ts
```

Expected: PASS, 4 tests. **The replay and tamper tests are the important ones** — if either passes when it should throw, stop and fix before continuing.

- [x] **Step 5: Add a schema/circuit agreement test**

```typescript
// contracts/test/message-agreement.test.ts
import { describe, it, expect } from 'vitest';
import { encodeSignedMessage, VECTORS } from '@nokto-network/schema';
import { pureCircuits } from '../managed/account/contract/index.js';

describe('schema and circuit agree on the signed message', () => {
  it('produces the same challenge for the canonical vector', () => {
    const v = VECTORS.signedMessage[0].input;
    const fromSchema = encodeSignedMessage(v);
    const fromCircuit = pureCircuits.buildClaimMessage(/* fields from v */);
    expect(fromCircuit).toEqual(fromSchema);
  });
});
```

This is the test that catches the worst class of bug in the system: schema and circuit drifting apart so that signatures silently stop verifying.

- [x] **Step 6: Commit**

```bash
git add contracts/account/ contracts/lib/message.compact contracts/test/
git commit -m "feat(contracts): record income with in-circuit issuer signature verification"
```

---

### Task 7: `account` — vault deposit and withdraw

**Files:**
- Create: `contracts/parts/vault.compact` (included by `account.compact`)
- Test: `contracts/test/account-vault.test.ts`

**Interfaces:**
- Produces: circuits `depositShielded(coin, newNonce)`, `withdrawShielded(amount, path, changeNonce)`, pure `commitPosition(...)`, `positionNullifier(...)`; ledger `vaultCoin`, `hasVault`, `vaultPositions`, `spentPositions`.

**Position commitments need randomness.** `commitPosition(accountId, balance)` alone is wrong: two holders with equal balances would produce identical commitments, so the tree would leak which accounts hold the same amount and a balance could be confirmed by guessing it. The commitment takes a nonce, and the withdraw circuit inserts the remainder under a *fresh* nonce.

**Deposit credits the caller, not an arbitrary recipient** — the same constraint that makes withdrawal caller-bound. A third party has no way to learn the position nonce they would need in order to spend the position later, so paying into someone else's vault needs an out-of-band channel the protocol does not yet define. Say so rather than pretending the circuit could do it.

**Adding a part adds a witness, and the composed contract demands all of them.** Every existing test breaks unless the defaults live in one place: `contracts/test/support/witnesses.ts`. Use `sim.patch({...})` to vary one witness without disturbing the rest of the private state.

- [x] **Step 1: Write the failing test**

```typescript
// contracts/test/account-vault.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import * as RT from '@midnight-ntwrk/compact-runtime';
import { Contract, ledger } from '../managed/account/contract/index.js';

const COIN = '0'.repeat(64);
const ADDR = RT.sampleContractAddress();
const key = (n: number) => { const a = new Uint8Array(32); a[31] = n; return a; };
const ALICE = key(1), MALLORY = key(2);

describe('vault', () => {
  let contract: any, ctx: any;
  beforeEach(() => {
    contract = new Contract({ secretKey: (w: any) => [w.privateState, w.privateState.sk] });
    const ctor = contract.initialState(RT.createConstructorContext({ sk: ALICE }, COIN));
    ctx = RT.createCircuitContext(ADDR, COIN, ctor.currentContractState, { sk: ALICE });
  });

  it('records no balance on the ledger', () => {
    const state = ledger(ctx.currentQueryContext.state);
    expect(Object.keys(state)).not.toContain('balance');
    expect(Object.keys(state)).not.toContain('balances');
  });

  it('refuses withdrawal beyond the caller position', () => {
    expect(() => contract.impureCircuits.withdrawShielded(ctx, 10_000n))
      .toThrow('insufficient position');
  });

  it("refuses withdrawal against another holder's position", () => {
    const mallory = { ...ctx, currentPrivateState: { sk: MALLORY } };
    expect(() => contract.impureCircuits.withdrawShielded(mallory, 1n))
      .toThrow('insufficient position');
  });
});
```

- [x] **Step 2: Run it and confirm it fails**

Run: `pnpm vitest run contracts/test/account-vault.test.ts`
Expected: FAIL — `withdrawShielded` is not defined.

- [x] **Step 3: Implement deposit and withdraw**

Follow the `token-vault.compact` deposit/merge/withdraw lifecycle confirmed in Task 1: `receiveShielded` to take custody, consume-and-recreate to merge, and `sendShielded` to the **caller only**. Positions are commitments in `vaultPositions`; the withdraw circuit proves a position via `merkleTreePathRoot`, binds it to `deriveIdentity(secretKey())`, nullifies it, and inserts the reduced position.

```compact
export circuit withdrawShielded(amount: Uint<128>, path: MerkleTreePath<20, Bytes<32>>): [] {
  const me = identity_deriveIdentity(secretKey());
  assert(vaultPositions.checkRoot(disclose(merkleTreePathRoot<20, Bytes<32>>(path))),
    "unknown position");
  const position = positionValue();           // witness-supplied preimage
  assert(path.leaf == commitPosition(me, position), "position not bound to caller");
  assert(disclose(amount) <= position, "insufficient position");

  const nul = persistentHash<Vector<2, Bytes<32>>>([pad(32, "nokto:vault:nul:v1"), path.leaf]);
  assert(!spentPositions.member(disclose(nul)), "position already spent");
  spentPositions.insert(disclose(nul));

  vaultPositions.insert(disclose(commitPosition(me, (position - amount) as Uint<128>)));
  // Delivery to the caller only -- sendShielded creates no coin ciphertexts.
  sendShielded(vaultCoin(), left<ZswapCoinPublicKey, ContractAddress>(ownPublicKey()), amount);
}
```

Note `ownPublicKey()` appears here as a *delivery destination*, never as an authorization check — authorization is the `deriveIdentity` binding above. Add that as a comment in the source.

- [x] **Step 4: Compile and run the tests**

```bash
compact compile contracts/account/account.compact contracts/managed/account
pnpm vitest run contracts/test/account-vault.test.ts
```

Expected: PASS, 3 tests.

- [x] **Step 5: Commit**

```bash
git add contracts/account/ contracts/test/account-vault.test.ts
git commit -m "feat(contracts): add vault deposit and caller-bound withdrawal"
```

---

### Task 8: `composition` — the graph, with acyclicity and conservation

**Files:**
- Create: `contracts/parts/composition.compact` (included by `account.compact`)
- Test: `contracts/test/composition.test.ts`

**Interfaces:**
- Produces: circuit `createComposition(principalId, attributionBps, entitlementBps, nonce)`, pure `edgeId(...)`, `commitComposition(...)`; ledger `edges`, `compositions`, `outgoingBps`, `outgoingCount`, `ancestorDepth`.

**The source authorizes, and the circuit derives `sourceId` from the caller.** It is the source's income being attributed, so consent must come from the party giving something up. An earlier draft of this task took `sourceId` as a parameter — with that signature anyone could attribute a stranger's income to themselves and borrow against it. `sourceId` is never a parameter.

**The acyclicity rule, stated once and correctly.** An earlier draft of this plan contradicted itself: the prose required `depth(principal) > depth(source)` while the code asserted `prinDepth <= srcDepth`, which is the cycle-forming condition rather than its negation. The rule is:

> Every edge must satisfy `depth(source) < depth(principal)`, where depth is the longest chain of accounts feeding into an account. A cycle would require some account to be strictly deeper than itself, so maintaining that one inequality is enough — no walk, no recursion, `O(1)`.

A principal's depth may be **raised** to accommodate a new source, but only while `outgoingCount(principal) == 0`. Once the principal has outgoing edges, raising its depth could break `depth(principal) < depth(itsPrincipal)` for edges this circuit cannot see, so its depth must already be sufficient. This rejects some legal graphs — **conservative, never unsound** — and the fix is to create edges nearer the leaves first. Test the diamond case to confirm converging paths are still allowed.

**Attribution and entitlement are independent and both are needed.** Attribution is how much of the source's income *counts toward* the principal; entitlement is how much of its value the principal is *owed*. A parent may see all of a subsidiary's revenue while owning 60% of it. Only entitlement is conserved across a source's edges.

- [x] **Step 1: Write the failing test — the invariants are the point**

```typescript
// contracts/test/composition.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import * as RT from '@midnight-ntwrk/compact-runtime';
import { Contract } from '../managed/composition/contract/index.js';

const COIN = '0'.repeat(64);
const ADDR = RT.sampleContractAddress();
const id = (n: number) => { const a = new Uint8Array(32); a[31] = n; return a; };
const A = id(1), B = id(2), C = id(3);

describe('composition invariants', () => {
  let contract: any, ctx: any;
  beforeEach(() => {
    contract = new Contract({ secretKey: (w: any) => [w.privateState, w.privateState.sk] });
    const ctor = contract.initialState(RT.createConstructorContext({ sk: A }, COIN));
    ctx = RT.createCircuitContext(ADDR, COIN, ctor.currentContractState, { sk: A });
  });

  it('creates a valid composition', () => {
    expect(() => contract.impureCircuits.createComposition(ctx, A, B, 10000n, 7000n))
      .not.toThrow();
  });

  it('rejects a direct cycle', () => {
    const s1 = contract.impureCircuits.createComposition(ctx, A, B, 10000n, 10000n).context;
    expect(() => contract.impureCircuits.createComposition(s1, B, A, 10000n, 10000n))
      .toThrow('would create a cycle');
  });

  it('rejects an indirect cycle', () => {
    let s = contract.impureCircuits.createComposition(ctx, A, B, 10000n, 10000n).context;
    s = contract.impureCircuits.createComposition(s, B, C, 10000n, 10000n).context;
    expect(() => contract.impureCircuits.createComposition(s, C, A, 10000n, 10000n))
      .toThrow('would create a cycle');
  });

  it('rejects entitlement summing above 100%', () => {
    const s1 = contract.impureCircuits.createComposition(ctx, A, B, 5000n, 7000n).context;
    expect(() => contract.impureCircuits.createComposition(s1, A, C, 5000n, 4000n))
      .toThrow('entitlement exceeds 100%');
  });

  it('rejects a chain deeper than MAX_DEPTH', () => {
    let s = ctx;
    for (let i = 1; i <= 4; i++) {
      s = contract.impureCircuits.createComposition(s, id(i), id(i + 1), 10000n, 10000n).context;
    }
    expect(() => contract.impureCircuits.createComposition(s, id(5), id(6), 10000n, 10000n))
      .toThrow('exceeds max depth');
  });
});
```

- [x] **Step 2: Run it and confirm it fails**

Run: `pnpm vitest run contracts/test/composition.test.ts`
Expected: FAIL — managed output does not exist.

- [x] **Step 3: Implement the contract**

Acyclicity without graph traversal: maintain `ancestorDepth: Map<Bytes<32>, Uint<8>>`, the longest path from any root to each account. An edge `source -> principal` is legal only if `depth(principal) > depth(source)`. A cycle would require an account to be strictly deeper than itself, which is impossible — so the check is `O(1)` and needs no walk. This is what makes the invariant expressible in a bounded language at all.

```compact
export circuit createComposition(
  sourceId: Bytes<32>, principalId: Bytes<32>,
  attributionBps: Uint<16>, entitlementBps: Uint<16>
): [] {
  assert(disclose(sourceId) != disclose(principalId), "would create a cycle");
  assert(disclose(attributionBps) <= 10000, "attribution exceeds 100%");

  const priorOut = outgoingBps.member(disclose(sourceId))
    ? outgoingBps.lookup(disclose(sourceId)) : 0;
  assert((priorOut + disclose(entitlementBps)) as Uint<32> <= 10000,
    "entitlement exceeds 100%");

  const srcDepth = ancestorDepth.member(disclose(sourceId))
    ? ancestorDepth.lookup(disclose(sourceId)) : 0;
  const prinDepth = ancestorDepth.member(disclose(principalId))
    ? ancestorDepth.lookup(disclose(principalId)) : 0;
  assert(prinDepth <= srcDepth, "would create a cycle");
  assert((srcDepth + 1) as Uint<16> <= 4, "exceeds max depth");   // PROTOCOL.MAX_DEPTH
  ancestorDepth.insert(disclose(principalId), (srcDepth + 1) as Uint<8>);

  outgoingBps.insert(disclose(sourceId), (priorOut + disclose(entitlementBps)) as Uint<16>);
  compositions.insert(disclose(commitComposition(sourceId, principalId,
    attributionBps, entitlementBps)));
}
```

- [x] **Step 4: Compile and run the tests**

```bash
compact compile contracts/composition/composition.compact contracts/managed/composition
pnpm vitest run contracts/test/composition.test.ts
```

Expected: PASS, 5 tests. The two cycle tests are the ones that matter most — a cycle admitted here poisons every downstream credit decision permanently.

- [x] **Step 5: Commit**

```bash
git add contracts/composition/ contracts/test/composition.test.ts
git commit -m "feat(contracts): add composition graph with acyclicity and conservation"
```

---

### Task 9: `entitlement` — the bounded fold

**Three constraints from Task 1 apply here, and they are easy to violate by reflex:**

1. **Compact has no mutable locals.** `acc = acc + x` is rejected outright — only ledger ADT fields can be assigned. Anything that accumulates is an unrolled chain of `const` bindings, one per contributor. The circuit below folds a *single* source per call, so it needs no chain; a batched variant would.
2. **`fold` is a reserved keyword.** A circuit cannot be named `fold`. `foldAggregate` is fine.
3. **`degradeToTransient` is banned** — it silently drops a byte (Task 1). Use `X as Bytes<32>` or the two-field split from Task 3.

**A design decision this task must settle, now that the numbers exist.** The circuit below folds one source per transaction, so a principal with forty income sources pays forty proofs. Task 1 measured a 16-way fold at 2,441 instructions with the *same* proving key as an 8-way (PLONK pads to a power-of-two domain) and a verifier key that is 2,119 bytes regardless of fan-in. Batching sixteen sources into one proof is therefore very close to free relative to batching eight, and roughly sixteen times cheaper than folding one at a time.

Build the single-source circuit below first — it is the correctness baseline and every test here targets it. Then decide whether Phase 1 also ships `foldAggregateBatch` at `MAX_FANIN = 16`. If it does, the unrolled chain is generated (see `spikes/verify/gen-fold.py` for the throwaway ancestor of that build step) and a test must assert the generated fan-in equals `PROTOCOL.MAX_FANIN`, because the constant documents the contract rather than driving it.

**Files:**
- Create: `contracts/parts/aggregate.compact`, `contracts/parts/entitlement.compact`
- Modify: `contracts/parts/income.compact` — accrue verified income into the aggregate
- Test: `contracts/test/entitlement.test.ts`

**Interfaces:**
- Consumes: `AccountAggregate` (Task 2), compositions (Task 8).
- Produces: struct `Aggregate`, pure `commitAggregate(...)`, `weakerTier(...)`, circuit `foldAggregate(...)`; ledger `aggregates`, `foldNullifiers`.

**Compact has NO DIVISION OPERATOR.** `a / b` is a parse error, so a weighted share cannot be computed in-circuit. Witness the quotient and remainder and verify by multiplication:

> `q * 10000 + r == total * attributionBps`, with `r < 10000`

That pins `q` to exactly `floor(total * bps / 10000)`. Do the check in `Field` arithmetic — `total * bps` can exceed 128 bits. **The `r < 10000` bound is load-bearing and `Uint<16>` does not supply it:** with `total = 1000` and `bps = 7000`, `q = 699, r = 10000` still satisfies the equation and understates the share. Test that exact case.

**Verify BOTH aggregates, not just the source's.** An earlier draft checked the source's committed aggregate and took the principal's on trust — which lets a principal restate its own starting total freely. That is the same forgery one level up, and the more useful one, since the principal is the party seeking credit.

**Verify the composition, not just that an edge exists.** The weights must be proven against the committed composition via a membership path, or a principal can apply an attribution the source never agreed to. Test with a *genuine* path and forged parameters — mere membership is not the check that matters.

**Income accrues into the aggregate, and that is what makes tiers mean anything.** If an aggregate could be self-declared, any holder could assert any total at any tier and the tier system would be decorative. `recordIncome` verifies the caller's current aggregate against its commitment and accrues into it, so a tier-1 total is reachable only through issuer-signed income.

- [x] **Step 1: Write the failing test**

```typescript
// contracts/test/entitlement.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import * as RT from '@midnight-ntwrk/compact-runtime';
import { Contract, ledger } from '../managed/entitlement/contract/index.js';

const COIN = '0'.repeat(64);
const ADDR = RT.sampleContractAddress();
const id = (n: number) => { const a = new Uint8Array(32); a[31] = n; return a; };

describe('aggregate folding', () => {
  let contract: any, ctx: any;
  beforeEach(() => {
    contract = new Contract({
      sourceAggregate:    (w: any) => [w.privateState, w.privateState.src],
      principalAggregate: (w: any) => [w.privateState, w.privateState.dst],
    });
    const src = { total: 1000n, periodStart: 0n, periodEnd: 9_999_999_999n,
                  minTier: 1, eventCount: 1n, foldNonce: id(0) };
    const dst = { total: 0n, periodStart: 0n, periodEnd: 9_999_999_999n,
                  minTier: 1, eventCount: 0n, foldNonce: id(0) };
    const ctor = contract.initialState(
      RT.createConstructorContext({ src, dst }, COIN));
    ctx = RT.createCircuitContext(ADDR, COIN, ctor.currentContractState, { src, dst });
    ctx = contract.impureCircuits.seedAggregate(ctx, id(1), src).context;
  });

  it('applies the attribution weight', () => {
    // A has 1000, composed into B at 70% attribution -> B gains 700
    const next = contract.impureCircuits.foldAggregate(ctx, id(1), id(2), 7000n).context;
    expect(readAggregate(next, id(2)).total).toBe(700n);
  });

  it('takes the weakest tier of the contributors', () => {
    // folding a tier-3 source into a tier-1 principal yields tier 3
    const next = contract.impureCircuits.foldAggregate(ctx, id(3), id(2), 10000n).context;
    expect(readAggregate(next, id(2)).minTier).toBe(3);
  });

  it('rejects folding the same source twice in a period', () => {
    const s1 = contract.impureCircuits.foldAggregate(ctx, id(1), id(2), 7000n).context;
    expect(() => contract.impureCircuits.foldAggregate(s1, id(1), id(2), 7000n))
      .toThrow('already folded');
  });
});
```

- [x] **Step 2: Run it and confirm it fails**

Run: `pnpm vitest run contracts/test/entitlement.test.ts`
Expected: FAIL — managed output does not exist.

- [x] **Step 3: Implement the fold**

One bounded step. No traversal, no recursion.

```compact
export circuit foldAggregate(
  sourceId: Bytes<32>, principalId: Bytes<32>, attributionBps: Uint<16>,
  periodStart: Uint<64>, periodEnd: Uint<64>
): [] {
  // No double-counting: one source folds into one principal once per period.
  const foldNul = persistentHash<Vector<4, Bytes<32>>>([
    pad(32, "nokto:fold:nul:v1"), sourceId, principalId,
    periodStart as Field as Bytes<32>]);
  assert(!foldNullifiers.member(disclose(foldNul)), "already folded");
  foldNullifiers.insert(disclose(foldNul));

  const src = sourceAggregate();        // witness; verified against its commitment
  const dst = principalAggregate();
  assert(aggregates.member(disclose(sourceId)), "source has no aggregate");
  assert(aggregates.lookup(disclose(sourceId)) == commitAggregate(src),
    "source aggregate mismatch");

  const weighted = (src.total * (disclose(attributionBps) as Uint<128>) / 10000) as Uint<128>;
  // Tier monotonicity: the aggregate is only as strong as its weakest input.
  const tier = src.minTier > dst.minTier ? src.minTier : dst.minTier;

  aggregates.insert(disclose(principalId), commitAggregate(AccountAggregate {
    total: (dst.total + weighted) as Uint<128>,
    periodStart: periodStart, periodEnd: periodEnd,
    minTier: tier,
    eventCount: (dst.eventCount + src.eventCount) as Uint<64>,
    foldNonce: foldNul
  }));
}
```

- [x] **Step 4: Compile and run the tests**

```bash
compact compile contracts/entitlement/entitlement.compact contracts/managed/entitlement
pnpm vitest run contracts/test/entitlement.test.ts
```

Expected: PASS, 3 tests.

- [x] **Step 5: Commit**

```bash
git add contracts/entitlement/ contracts/test/entitlement.test.ts
git commit -m "feat(contracts): add bounded aggregate fold with tier monotonicity"
```

---

### Task 10: `disclosure` — the predicate circuit, gated on a grant

**Files:**
- Create: `contracts/disclosure/disclosure.compact`
- Test: `contracts/test/disclosure.test.ts`

**Interfaces:**
- Consumes: `aggregates` (Task 9), `DisclosurePredicate` and `DisclosureGrant` (Task 2), `grants` (Task 16).
- Produces: circuit `discloseIncomeAtLeast(...)`; ledger `disclosures`.

**Execute after Task 16** — the grant check is not optional, so the consent
contract must exist first.

**The circuit writes NOTHING to the ledger.** An earlier draft inserted a hash of `(principalId, threshold, minTier)` as a disclosure record. That is a linkable public trail: thresholds are low-entropy and a verifier already knows the principals it deals with, so the hash is grindable — it would publicly confirm the very fact the proof exists to keep private. Audit trails belong to whoever needs them, off-chain. A test asserts the ledger is byte-identical before and after a successful disclosure.

**Freshness comes from a verifier-supplied `challenge`,** bound into the proof. With nothing written on chain there is no other anti-replay mechanism, so a proof would otherwise be reusable indefinitely and against any verifier.

**Grant expiry is judged by BLOCK TIME, never by a prover-supplied `now`.** `requireActiveGrant` calls `blockTimeLt(disclose(expiry))`. A `now` parameter would let the holder — or anyone holding their witness data — quietly reuse a grant that had already lapsed.

**`paramsHash` must cover every argument that changes what is revealed** — threshold, tier, and both period bounds. Omitting the threshold would make permission to prove "income over £1,000" also permit "income over £100", a materially more revealing statement. `incomeAtLeastParams` is a pure circuit so the holder and the disclosure agree by construction.

**Domain separators are padded to 32 bytes in-circuit and `pad()` is a compile error above that.** `nokto:predicate:income_at_least:v1` is 34 bytes and does not compile; `nokto:pred:income_at_least:v1` does. A schema test now bounds every separator so this is caught in TypeScript rather than at contract build time.

- [x] **Step 1: Write the failing test**

```typescript
// contracts/test/disclosure.test.ts
import { describe, it, expect } from 'vitest';

describe('disclosure', () => {
  it('proves income above a threshold at the required tier', () => {
    const next = contract.impureCircuits
      .discloseIncomeAtLeast(ctx, PRINCIPAL, 500n, 1n, START, END).context;
    expect(readDisclosure(next).result).toBe(true);
  });

  it('will not construct a tier-1 proof over tier-3 income', () => {
    expect(() => contract.impureCircuits
      .discloseIncomeAtLeast(tier3Ctx, PRINCIPAL, 500n, 1n, START, END))
      .toThrow('insufficient assurance tier');
  });

  it('REFUSES to disclose without an active grant', () => {
    expect(() => contract.impureCircuits
      .discloseIncomeAtLeast(noGrantCtx, PRINCIPAL, 500n, 1n, START, END, VERIFIER))
      .toThrow('no active grant');
  });

  it('refuses a grant issued to a different verifier', () => {
    expect(() => contract.impureCircuits
      .discloseIncomeAtLeast(ctx, PRINCIPAL, 500n, 1n, START, END, OTHER_VERIFIER))
      .toThrow('grant not valid for this verifier');
  });

  it('refuses a revoked grant', () => {
    const revoked = contract.impureCircuits.revokeGrant(ctx, GRANT_ID).context;
    expect(() => contract.impureCircuits
      .discloseIncomeAtLeast(revoked, PRINCIPAL, 500n, 1n, START, END, VERIFIER))
      .toThrow('grant revoked');
  });

  it('reveals only the boolean, never the total', () => {
    const next = contract.impureCircuits
      .discloseIncomeAtLeast(ctx, PRINCIPAL, 500n, 1n, START, END).context;
    const published = JSON.stringify(readDisclosure(next));
    expect(published).not.toContain('1000');   // the real total
    expect(published).not.toContain('700');    // any component
  });
});
```

The third test is the product. If it fails, Nokto does not work.

- [x] **Step 2: Run it and confirm it fails**

Run: `pnpm vitest run contracts/test/disclosure.test.ts`
Expected: FAIL — managed output does not exist.

- [x] **Step 3: Implement the circuit**

```compact
export circuit discloseIncomeAtLeast(
  principalId: Bytes<32>, threshold: Uint<128>, minTier: Uint<8>,
  periodStart: Uint<64>, periodEnd: Uint<64>, verifierId: Bytes<32>
): [] {
  // Consent first. Being able to build this proof is not permission to.
  // The grant binds to one verifier and one set of predicate arguments, so
  // a proof cannot be redirected to a different recipient or widened.
  const paramsHash = persistentHash<Vector<4, Bytes<32>>>([
    pad(32, "nokto:predicate:income_at_least:v1"),
    threshold as Field as Bytes<32>, minTier as Field as Bytes<32>,
    periodEnd as Field as Bytes<32>]);
  requireActiveGrant(principalId, verifierId, 1, paramsHash);

  const agg = principalAggregate();
  assert(aggregates.member(disclose(principalId)), "no aggregate");
  assert(aggregates.lookup(disclose(principalId)) == commitAggregate(agg),
    "aggregate mismatch");

  assert(agg.periodStart >= periodStart && agg.periodEnd <= periodEnd,
    "aggregate outside requested period");
  // Lower tier value is stronger, so the aggregate must not be weaker than asked.
  assert(agg.minTier <= disclose(minTier), "insufficient assurance tier");

  // Disclose the RESULT of the comparison, never the operand.
  const meets = agg.total >= disclose(threshold);
  assert(meets, "income below threshold");
  disclosures.insert(disclose(persistentHash<Vector<4, Bytes<32>>>([
    pad(32, "nokto:disclosure:v1"), principalId,
    threshold as Field as Bytes<32>, minTier as Field as Bytes<32>])));
}
```

- [x] **Step 4: Compile and run the tests**

```bash
compact compile contracts/disclosure/disclosure.compact contracts/managed/disclosure
pnpm vitest run contracts/test/disclosure.test.ts
```

Expected: PASS, 6 tests.

- [x] **Step 5: Confirm the predicate is additive-ready**

Adding a second predicate must not touch `discloseIncomeAtLeast`. Sketch a
second circuit (for example `discloseIncomeStability`) as a separate export
with its own `PREDICATE` entry and its own `paramsHash` domain separator, and
confirm the first circuit compiles unchanged and its verifier key is
unaffected. Do not implement the second predicate now — this step only proves
the shape admits one.

- [x] **Step 6: Commit**

```bash
git add contracts/disclosure/ contracts/test/disclosure.test.ts
git commit -m "feat(contracts): add grant-gated income disclosure predicate"
```

---

### Task 11: `@nokto-network/sdk` — prepare, prove, submit, verify

**Files:**
- Create: `packages/sdk/package.json`, `packages/sdk/src/{index,prepare,prove,submit,verify}.ts`
- Test: `packages/sdk/test/sdk.test.ts`

**Interfaces:**
- Consumes: `@nokto-network/schema`, the managed contract outputs.
- Produces: `prepareRecordIncome`, `prepareCompose`, `prepareDisclosure`, `prove`, `submit`, `verifyDisclosure`.

**`prepare -> prove -> submit` is a custody boundary, not a convenience.** `prepare` runs anywhere; `prove` runs where the secrets are and is the only step that touches `proverInputs`; `submit` carries the proof and public arguments and nothing else. A service can offer prepare and submit without ever being able to see witness data — the types enforce it rather than a policy promising it. `submit` **also checks at runtime**, because types vanish and this is the exact boundary where a mistake puts a user's secrets on the wire.

**Inject the `Prover` and `Submitter`.** The SDK must not reach for a network endpoint of its own. Proof generation on Midnight is client-side regardless, and injection lets an integrator see from their own code that nothing leaves the machine.

**`prepare*` must not accept identifiers the circuit derives.** No `recipientId` on `prepareRecordIncome`, no `sourceId` on `prepareCompose`, no `principalId` on `prepareGrant`. Accepting them would reintroduce, at the SDK boundary, exactly the forgeries the circuits were written to prevent. Test their absence.

**`verifyDisclosure` lives at its own entry point and imports NOTHING** — not even `@nokto-network/schema`. A verifier is not an integrator, and should not inherit our release cadence to check a proof. This is structural, so test it structurally: a behavioural test keeps passing right up until someone adds an import.

**Check the claim before the proof, and reject a tier mismatch in both directions.** A cryptographically valid proof of a *different statement* is the dangerous case, because it looks like success. Accepting a stronger tier than requested is also refused: silently taking it means the verifier's records say it checked something it did not.

- [x] **Step 1: Write the failing test**

```typescript
// packages/sdk/test/sdk.test.ts
import { describe, it, expect } from 'vitest';
import { prepareDisclosure, verifyDisclosure } from '../src/index.js';

describe('sdk', () => {
  it('prepare returns an unproven operation and the prover inputs', async () => {
    const op = await prepareDisclosure({
      principalId: '0x' + '11'.repeat(32),
      threshold: 500n, minTier: 1, periodStart: 0n, periodEnd: 9_999_999_999n,
      currency: 'USD',
    });
    expect(op.kind).toBe('disclosure');
    expect(op.proof).toBeUndefined();
    expect(op.proverInputs).toBeDefined();
  });

  it('verifyDisclosure works without any other sdk import', async () => {
    const { verifyDisclosure: standalone } = await import('../src/verify.js');
    expect(typeof standalone).toBe('function');
  });
});
```

- [x] **Step 2: Run it and confirm it fails**

Run: `pnpm --filter @nokto-network/sdk test`
Expected: FAIL — module not found.

- [x] **Step 3: Implement `prepare`, `prove`, `submit`**

```typescript
// packages/sdk/src/prepare.ts
import type { DisclosurePredicate } from '@nokto-network/schema';

export interface UnprovenOperation {
  kind: 'income' | 'composition' | 'disclosure' | 'claim';
  circuit: string;
  publicArgs: readonly unknown[];
  /** Everything the prover needs locally. Never sent to a server. */
  proverInputs: Record<string, unknown>;
  proof?: never;
}

export async function prepareDisclosure(
  p: DisclosurePredicate,
): Promise<UnprovenOperation> {
  return {
    kind: 'disclosure',
    circuit: 'discloseIncomeAtLeast',
    publicArgs: [p.principalId, p.threshold, p.minTier, p.periodStart, p.periodEnd],
    proverInputs: { predicate: p },
  };
}
```

`prove(op, providers)` calls the contract's circuit through `@midnight-ntwrk/midnight-js` to produce the proof; `submit(proved, providers)` broadcasts. Keep `verify.ts` free of any import from `prepare.ts` or the Midnight providers so a verifier can depend on it alone.

- [x] **Step 4: Run the tests and confirm they pass**

Run: `pnpm --filter @nokto-network/sdk test`
Expected: PASS, 2 tests.

- [x] **Step 5: Commit**

```bash
git add packages/sdk/
git commit -m "feat(sdk): add prepare/prove/submit and standalone disclosure verification"
```

---

### Task 12: Phase 1b — the end-to-end vertical slice

The acceptance test for everything above. It must run twice: once with a `person` earner, once with an `agent` earner, through identical code.

**Files:**
- Create: `examples/reference-issuer/src/index.ts`
- Create: `examples/reference-verifier/src/index.ts`
- Test: `test/e2e/vertical-slice.test.ts`

**Interfaces:**
- Consumes: everything.
- Produces: the demonstrable slice.

**Two levels, and they prove different things. Do not conflate them.**

| Level | Proves | Status |
|---|---|---|
| **Simulator slice** | The protocol composes: issuer → receive → compose → fold → grant → disclose → verify, and the privacy properties hold at the state level | **Done** — `contracts/test/e2e/vertical-slice.test.ts`, 11 tests |
| **Devnet slice** | PLONK proof generation and transaction submission work against a real node | **Blocked upstream** — see `docs/verification/2026-08-30-devnet-blocker.md` |

**The devnet level is blocked by a version split, not by work remaining here.** The released client stack (`midnight-js` 4.1.1 → `compact-js` 2.5.1) requires `compact-runtime` **0.16.0**; the current toolchain emits **0.19.0**; and the older compiler that would emit 0.16.0 has **no in-circuit Schnorr**, which is the trust anchor of the design. The 5.0.0 beta line matches our runtime but is a different stack (ledger-v9 vs v8) with undeclared dependencies. Do not attempt to route around this — re-check with `npm view @midnight-ntwrk/compact-js dependencies.@midnight-ntwrk/compact-runtime` and proceed when it prints `0.19.0`.

What the devnet run DID establish: the network is healthy, the wallet path works, and two real transactions were submitted and confirmed. A full `--zk` build of the composed contract produces prover and verifier keys for all thirteen circuits in 1m54s.

The simulator slice is the acceptance test for the protocol's *logic* and is where the "leaks nothing" assertions belong, because it can inspect ledger state directly. It does **not** exercise proving or submission, so a claim that Phase 1b "runs end to end" is only half-earned until the devnet level runs. Say which level a result came from whenever reporting one.

**The slice runs through the PUBLIC surfaces**, not through internals: the issuer signs via `@nokto-network/plugin-kit`, and the verifier checks with nothing but `@nokto-network/sdk/verify`. If the slice needs an internal import, the boundary is wrong and an integrator could not reproduce it.

**Only one line may differ between the person and the agent run** — the holder type passed to `registerPassport`. A test asserts the two runs produce an identical claim and an identical verdict. If an agent ever needs its own branch here, "agents are not a special case" has stopped being true and the spec needs revisiting, not the test.

- [x] **Step 1: Write the failing end-to-end test**

```typescript
// test/e2e/vertical-slice.test.ts
import { describe, it, expect } from 'vitest';
import { HolderType } from '@nokto-network/schema';
import { verifyDisclosure } from '@nokto-network/sdk/verify';

describe.each([HolderType.Person, HolderType.Agent])(
  'vertical slice with a %s earner', (holderType) => {
    it('issuer -> receive -> compose -> disclose', async () => {
      const issuer = await registerIssuer({ tier: 1 });
      const earner = await createAccount({ holderType });
      const principal = await createAccount({ holderType: HolderType.Person });

      await recordIncome(earner, issuer.sign({ recipient: earner.id, amount: 120_000n }));
      await compose({ source: earner, principal, attributionBps: 10000, entitlementBps: 7000 });
      await foldAggregate({ source: earner, principal });

      const disclosure = await discloseIncomeAtLeast({
        principal, threshold: 100_000n, minTier: 1,
      });

      expect(await verifyDisclosure(disclosure)).toBe(true);
    });

    it('leaks nothing beyond the predicate result', async () => {
      const { disclosure, transaction } = await runSlice({ holderType });
      const wire = JSON.stringify({ disclosure, transaction });
      expect(wire).not.toContain('120000');     // the amount
      expect(wire).not.toContain(earnerId);     // which account earned
      expect(wire).not.toMatch(/"total"/);      // the aggregate
    });
  });
```

- [x] **Step 2: Run it and confirm it fails**

Run: `pnpm vitest run test/e2e/vertical-slice.test.ts`
Expected: FAIL — the helpers do not exist yet.

- [ ] **Step 3: Start a local devnet**

```bash
# Use the midnight-tooling devnet skill, or:
docker compose -f standalone.yml up -d
docker compose -f standalone.yml ps
```

Expected: node, indexer, and proof server all healthy.

- [ ] **Step 4: Implement the reference issuer and verifier**

The issuer signs a `SignedIncomeMessage` with a Jubjub key using the exact encoding from Task 3. The verifier calls `verifyDisclosure()` and nothing else — if it needs any other import, the trust model has broken and the boundary is wrong.

- [ ] **Step 5: Run the end-to-end tests and confirm they pass**

Run: `pnpm vitest run test/e2e/vertical-slice.test.ts`
Expected: PASS, 4 tests (2 per holder type).

- [ ] **Step 6: Commit**

```bash
git add examples/ test/e2e/
git commit -m "feat: end-to-end vertical slice for person and agent earners"
```

---

### Task 13: Governance documents and repository CLAUDE.md

Written fresh. Nothing is restored from any earlier document.

**Files:**
- Create: `docs/governance/SCOPE.md`
- Modify: `CLAUDE.md`
- Modify: `README.md`

**Interfaces:**
- Consumes: nothing.
- Produces: the canonical boundary document referenced by both repositories.

- [x] **Step 1: Write `docs/governance/SCOPE.md`**

Single canonical copy. Contents: what belongs in this repository; the
dependency-direction rule for `@nokto-network/*`; the five-step scope test; the
four worked boundary cases (tier definitions vs. procedures, registry format vs.
admission, predicate language vs. underwriting model, entitlement enforcement vs.
regulatory mapping); and the local-override policy.

> **Redacted 2026-08-30.** This step originally carried drafting guidance that
> described the repository's scope in terms of what was withheld rather than what
> the protocol is. That framing was replaced across the repository on 2026-08-30;
> see [SCOPE.md](../../governance/SCOPE.md). The guidance is removed here rather
> than preserved, because it contradicted the document it was describing. The rest
> of this plan is left as the historical record it is.

- [x] **Step 2: Update `CLAUDE.md`**

Replace "Current state: `LICENSE` only" with the real state. Add the
vocabulary table (account / composition / principal / assurance tier / binding
scheme), the **five** operations — Grant is one of them — and the §3 invariants — the invariants especially, because
they are circuit constraints an implementer must not casually relax. Add a
pointer to `docs/governance/SCOPE.md`. Keep the Midnight-knowledge-is-
unreliable section unchanged; it is correct.

- [x] **Step 3: Update `README.md`**

What Nokto is, the four operations, how to verify a disclosure, and how to
write a verifier or issuer plugin.

- [x] **Step 4: Verify no dangling references**

```bash
grep -rnoE '\[[^]]+\]\([^)]+\.md\)' --include='*.md' . | while IFS= read -r l; do
  f=$(echo "$l" | sed -E 's/.*\(([^)]+)\).*/\1/'); d=$(dirname "${l%%:*}")
  [ -f "$d/$f" ] || echo "DANGLING: $l"
done
```

Expected: no output. A document that points at a file that does not exist is
the exact failure this repository just spent a cleanup recovering from.

**Also grep for anything that does not belong in a public repository**, in every
file type, not only markdown — credentials, real fixtures, partner data,
commercial terms. This is the last moment to catch a breach cheaply: the
repository is unpushed, and after publication nothing can be withdrawn.

- [x] **Step 5: Commit**

```bash
git add docs/governance/boundary.md CLAUDE.md README.md
git commit -m "docs: add canonical boundary document and update working context"
```

---

### Task 14: `passport` — interim subject binding, built to be replaced

**Execute before Task 6** — `account` binds each account to a subject, so this
must exist first. It is numbered last only to avoid renumbering cross-references.

> **Midnight Passport is still in development.** Everything this task ships is a
> placeholder. What Nokto can establish today is that a holder controls the
> secret behind their subject id and has *declared* their own holder type — a
> proof of key control and nothing more. It does not establish that the holder is
> a person, a company, or the operator of a given agent. Treat the binding
> mechanism as temporary and the seam around it as the deliverable.

**Three properties make the swap safe. Do not weaken any of them.**

1. **A subject id never comes from the passport.** It is derived from the holder's own secret (Task 4). Accounts, income logs, and compositions all reference the subject id, so re-binding a subject under a stronger scheme leaves every one of them intact. A binding is metadata *about* a subject; it is never the subject's identity. **Nothing may derive a subject id from a passport** — that single mistake would make the swap a migration of the entire ledger.
2. **Every binding records the scheme that produced it.** Schemes are append-only ids mirroring `BindingScheme` in `@nokto-network/schema` (`SelfAsserted = 1`; `MidnightPassport = 2` reserved and deliberately not issuable). Old and new bindings coexist; nothing has to migrate at once.
3. **Consumers go through `lib/subject.compact`, never the registry's internals.** They ask whether a binding meets a *minimum* scheme. That predicate already works, so the day Passport ships no consumer has to change in order to start demanding it — and a verifier can refuse self-asserted bindings from day one.

Guard the reserved scheme with `isIssuable`: a deployment must refuse to mint a binding it cannot actually back. Raising the maximum ahead of the circuit that establishes it would silently issue bindings claiming more than was verified.

**Files:**
- Create: `contracts/lib/subject.compact` — the replaceable seam
- Create: `contracts/passport/passport.compact`
- Create: `contracts/test/harness/subject-harness.compact`
- Create: `packages/schema/src/subject.ts` — `BindingScheme`, `bindingSchemeAtLeast`, `SubjectBinding`
- Test: `contracts/test/passport.test.ts`, `packages/schema/test/subject.test.ts`

**Interfaces:**
- Consumes: `deriveIdentity` (Task 4), `HolderType` and `BindingScheme` (Task 2).
- Produces: module `subject`; circuits `registerPassport(holderType, boundAt)`, `revokeOwnPassport()`, pure `bindingCommitment(...)`; ledger `bindings`, `passports`.

**Compact has no module-level constants.** Scheme ids are `pure circuit`s, and a test asserts they equal the schema's values — otherwise a verifier asking for scheme 2 could get something else entirely.

- [x] **Step 1: Write the failing test**

```typescript
// contracts/test/passport.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import * as RT from '@midnight-ntwrk/compact-runtime';
import { Contract, ledger } from '../managed/passport/contract/index.js';

const COIN = '0'.repeat(64);
const ADDR = RT.sampleContractAddress();
const key = (n: number) => { const a = new Uint8Array(32); a[31] = n; return a; };
const ALICE = key(1);

describe('passport registry', () => {
  let contract: any, ctx: any;
  beforeEach(() => {
    contract = new Contract({ secretKey: (w: any) => [w.privateState, w.privateState.sk] });
    const ctor = contract.initialState(RT.createConstructorContext({ sk: ALICE }, COIN));
    ctx = RT.createCircuitContext(ADDR, COIN, ctor.currentContractState, { sk: ALICE });
  });

  it('registers a person passport', () => {
    const next = contract.impureCircuits.registerPassport(ctx, 0n).context;
    expect(ledger(next.currentQueryContext.state).passports.isFull()).toBe(false);
  });

  it('accepts all three holder types, including agent', () => {
    for (const t of [0n, 1n, 2n]) {
      expect(() => contract.impureCircuits.registerPassport(ctx, t)).not.toThrow();
    }
  });

  it('rejects an unknown holder type', () => {
    expect(() => contract.impureCircuits.registerPassport(ctx, 3n))
      .toThrow('unknown holder type');
  });

  it('rejects registering the same identity twice', () => {
    const next = contract.impureCircuits.registerPassport(ctx, 0n).context;
    expect(() => contract.impureCircuits.registerPassport(next, 0n))
      .toThrow('passport already registered');
  });
});
```

- [x] **Step 2: Run it and confirm it fails**

Run: `pnpm vitest run contracts/test/passport.test.ts`
Expected: FAIL — managed output does not exist.

- [x] **Step 3: Implement the contract**

```compact
// contracts/passport/passport.compact
pragma language_version >= 0.26;
import CompactStandardLibrary;
import "../lib/identity" prefix identity_;

witness secretKey(): Bytes<32>;

// 0 = person, 1 = company, 2 = agent. Holder type is polymorphic from the
// first line: an agent account is an ordinary account with a non-human
// holder. If agents ever need their own circuits, the design has gone wrong.
export ledger passports: HistoricMerkleTree<20, Bytes<32>>;
export ledger registered: Set<Bytes<32>>;
export ledger holderTypes: Map<Bytes<32>, Uint<8>>;

export circuit registerPassport(holderType: Uint<8>): [] {
  assert(disclose(holderType) <= 2, "unknown holder type");
  const me = identity_deriveIdentity(secretKey());
  assert(!registered.member(disclose(me)), "passport already registered");
  registered.insert(disclose(me));
  holderTypes.insert(disclose(me), disclose(holderType));
  passports.insert(disclose(me));
}
```

- [x] **Step 4: Compile and run the tests**

```bash
compact compile contracts/passport/passport.compact contracts/managed/passport
pnpm vitest run contracts/test/passport.test.ts
```

Expected: PASS, 4 tests.

- [x] **Step 5: Commit**

```bash
git add contracts/passport/ contracts/test/passport.test.ts
git commit -m "feat(contracts): add passport registry with polymorphic holder type"
```

---

### Task 15: `@nokto-network/plugin-kit` — verifier and issuer extension surfaces

**Execute after Task 11.** These are the two surfaces third parties must be
able to build against without Nokto's involvement, which is exactly what
places them in the public repository.

**Files:**
- Create: `packages/plugin-kit/package.json`
- Create: `packages/plugin-kit/src/{index,verifier,issuer}.ts`
- Test: `packages/plugin-kit/test/plugin-kit.test.ts`

**Interfaces:**
- Consumes: `@nokto-network/schema`, `verifyDisclosure` from `@nokto-network/sdk/verify`.
- Produces: `defineVerifier`, `defineIssuerAdapter`, `VerifierPlugin`, `IssuerAdapter`.

**The verifier issues the challenge, and the expectation comes from the request — never from the proof.** Reading any expected value back out of the proof would let the proof decide what it was supposed to say. `request(challenge)` returns a `PendingRequest`; `evaluate` compares against that and nothing else.

**`grantRequest()` publishes the exact predicate a holder must grant.** Selective disclosure is only real if the holder can see the whole question before permitting it — threshold, tier, period, and which verifier is asking.

**The issuer adapter never takes a signing key.** It builds and validates; `sign` takes an injected signer. A kit that accepted the key would be asking every integrator to hand it over.

**The adapter stamps its registered tier, and that is not a claim it gets to make.** The contract compares it against the registry and rejects a mismatch, so an adapter overstating its tier gains nothing — its claims simply stop being accepted.

**`claimNonce` is required, not generated.** Silently generating randomness makes claims irreproducible for the issuer's own reconciliation, and the contract spends a nonce once, so a duplicate is unusable. The caller must own this value.

- [x] **Step 1: Write the failing test**

```typescript
// packages/plugin-kit/test/plugin-kit.test.ts
import { describe, it, expect } from 'vitest';
import { defineVerifier, defineIssuerAdapter } from '../src/index.js';

describe('plugin kit', () => {
  it('builds a verifier that accepts a valid disclosure', async () => {
    const lender = defineVerifier({
      name: 'test-lender',
      predicate: { threshold: 100_000n, minTier: 1, currency: 'USD' },
      onAccepted: (r) => ({ approved: true, reference: r.reference }),
    });
    const result = await lender.evaluate(validDisclosureFixture());
    expect(result.approved).toBe(true);
  });

  it('rejects a disclosure below the verifier minimum tier', async () => {
    const lender = defineVerifier({
      name: 'strict-lender',
      predicate: { threshold: 100_000n, minTier: 1, currency: 'USD' },
      onAccepted: () => ({ approved: true }),
    });
    const result = await lender.evaluate(tier3DisclosureFixture());
    expect(result.approved).toBe(false);
    expect(result.reason).toMatch(/assurance tier/i);
  });

  it('builds an issuer adapter producing a well-formed claim message', async () => {
    const adapter = defineIssuerAdapter({
      name: 'test-processor',
      tier: 1,
      toClaim: (payout: { to: string; cents: bigint; at: bigint }) => ({
        recipientId: payout.to, amount: payout.cents,
        currency: 'USD', occurredAt: payout.at,
      }),
    });
    const msg = adapter.build({ to: '0x' + '11'.repeat(32), cents: 5000n, at: 1756000000n });
    expect(msg.version).toBe(1);
    expect(msg.tier).toBe(1);
    expect(msg.claimNonce).toMatch(/^0x[0-9a-f]{64}$/);
  });
});
```

- [x] **Step 2: Run it and confirm it fails**

Run: `pnpm --filter @nokto-network/plugin-kit test`
Expected: FAIL — module not found.

- [x] **Step 3: Implement the verifier surface**

```typescript
// packages/plugin-kit/src/verifier.ts
import { AssuranceTier, type DisclosurePredicate } from '@nokto-network/schema';
import { verifyDisclosure } from '@nokto-network/sdk/verify';

export interface VerifierPlugin<T> {
  name: string;
  evaluate(disclosure: unknown): Promise<T & { approved: boolean; reason?: string }>;
}

export function defineVerifier<T>(cfg: {
  name: string;
  predicate: Pick<DisclosurePredicate, 'threshold' | 'minTier' | 'currency'>;
  onAccepted: (r: { reference: string }) => T;
}): VerifierPlugin<T> {
  return {
    name: cfg.name,
    async evaluate(disclosure: any) {
      const valid = await verifyDisclosure(disclosure);
      if (!valid) {
        return { approved: false, reason: 'proof did not verify' } as any;
      }
      // Lower tier value is stronger. A weaker tier than required is refused
      // here as well as in-circuit, so a misconfigured verifier still fails safe.
      if (disclosure.minTier > cfg.predicate.minTier) {
        return { approved: false, reason: 'insufficient assurance tier' } as any;
      }
      if (disclosure.threshold < cfg.predicate.threshold) {
        return { approved: false, reason: 'threshold below requirement' } as any;
      }
      return { approved: true, ...cfg.onAccepted({ reference: disclosure.reference }) } as any;
    },
  };
}
```

- [x] **Step 4: Implement the issuer surface**

```typescript
// packages/plugin-kit/src/issuer.ts
import { PROTOCOL, type SignedIncomeMessage, type AssuranceTier } from '@nokto-network/schema';
import { randomBytes } from 'node:crypto';

export interface IssuerAdapter<TPayout> {
  name: string;
  build(payout: TPayout): SignedIncomeMessage;
}

export function defineIssuerAdapter<TPayout>(cfg: {
  name: string;
  tier: AssuranceTier;
  issuerKeyId?: string;
  toClaim: (p: TPayout) => Omit<SignedIncomeMessage,
    'version' | 'tier' | 'issuerKeyId' | 'claimNonce'>;
}): IssuerAdapter<TPayout> {
  return {
    name: cfg.name,
    build(payout: TPayout): SignedIncomeMessage {
      return {
        ...cfg.toClaim(payout),
        version: PROTOCOL.SIGNED_MESSAGE_VERSION,
        tier: cfg.tier,
        issuerKeyId: cfg.issuerKeyId ?? '0x' + '00'.repeat(32),
        // Fresh per claim. A reused nonce is rejected on-chain as a replay.
        claimNonce: '0x' + randomBytes(32).toString('hex'),
      };
    },
  };
}
```

Note the adapter *builds* the message but never signs it — signing requires
the issuer's key, which lives in the platform. Anyone verifies; only the key
holder issues.

- [x] **Step 5: Run the tests and confirm they pass**

Run: `pnpm --filter @nokto-network/plugin-kit test`
Expected: PASS, 3 tests.

- [x] **Step 6: Commit**

```bash
git add packages/plugin-kit/
git commit -m "feat(plugin-kit): add verifier and issuer adapter surfaces"
```

---

### Task 16: `consent` — user-issued disclosure grants

**Execute before Task 10.** Numbered last only to avoid renumbering
cross-references. This is the contract that makes selective disclosure a
permission the holder issues rather than a capability they happen to hold.

**Files:**
- Create: `contracts/parts/consent.compact` (included by `account.compact`)
- Test: `contracts/test/consent.test.ts`

**Interfaces:**
- Consumes: `deriveIdentity` (Task 4), `DisclosureGrant` and `PREDICATE` (Task 2).
- Produces: circuits `grantDisclosure(verifierId, predicateId, paramsHash, validUntil)`, `revokeGrant(...)`, `requireActiveGrant(principalId, verifierId, predicateId, paramsHash, now)`, pure `grantId(...)`; ledger `grants`, `revokedGrants`.

**`principalId` is derived from the caller and is never a parameter of `grantDisclosure`.** That single signature choice is the whole guarantee: there is no route by which a partner's request becomes a permission, because the circuit will only ever mint a grant for whoever holds the secret. Test it by having one holder grant everything they can and confirming none of it covers another.

**`paramsHash` binds the grant to specific predicate ARGUMENTS, not to a predicate kind.** Without it, permission to prove "income over £1,000" would silently also permit "income over £1,000,000" — a materially different disclosure the holder never agreed to.

**Revocation is final for that exact scope.** `grantDisclosure` must refuse an id in `revokedGrants`; otherwise revocation is reversible by whoever asked for the grant in the first place. A holder who changes their mind issues a grant with *different* parameters, which is a visibly different permission. Test both: re-granting the same scope fails, re-granting a different scope succeeds.

**`requireActiveGrant` asserts separately** — revoked, missing, expired — so a verifier learns *why* a disclosure was refused rather than seeing an opaque failure that looks like a bug.

- [x] **Step 1: Write the failing test**

```typescript
// contracts/test/consent.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import * as RT from '@midnight-ntwrk/compact-runtime';
import { Contract, ledger } from '../managed/consent/contract/index.js';

const COIN = '0'.repeat(64);
const ADDR = RT.sampleContractAddress();
const key = (n: number) => { const a = new Uint8Array(32); a[31] = n; return a; };
const ALICE = key(1), MALLORY = key(2);
const LENDER = key(10), OTHER = key(11);
const PARAMS = key(20);

describe('disclosure grants', () => {
  let contract: any, ctx: any;
  beforeEach(() => {
    contract = new Contract({ secretKey: (w: any) => [w.privateState, w.privateState.sk] });
    const ctor = contract.initialState(RT.createConstructorContext({ sk: ALICE }, COIN));
    ctx = RT.createCircuitContext(ADDR, COIN, ctor.currentContractState, { sk: ALICE });
  });

  it('lets a holder grant one verifier one predicate', () => {
    const next = contract.impureCircuits
      .grantDisclosure(ctx, LENDER, 1n, PARAMS, 9_999_999_999n).context;
    expect(ledger(next.currentQueryContext.state).grants.isFull()).toBe(false);
  });

  it('refuses a grant issued on behalf of someone else', () => {
    const mallory = { ...ctx, currentPrivateState: { sk: MALLORY } };
    const next = contract.impureCircuits
      .grantDisclosure(mallory, LENDER, 1n, PARAMS, 9_999_999_999n).context;
    // Mallory can only ever grant over her OWN identity, never Alice's.
    expect(() => contract.impureCircuits
      .requireActiveGrant(next, aliceId(), LENDER, 1n, PARAMS))
      .toThrow('no active grant');
  });

  it('accepts an active grant for the right verifier', () => {
    const next = contract.impureCircuits
      .grantDisclosure(ctx, LENDER, 1n, PARAMS, 9_999_999_999n).context;
    expect(() => contract.impureCircuits
      .requireActiveGrant(next, aliceId(), LENDER, 1n, PARAMS)).not.toThrow();
  });

  it('refuses the same grant for a different verifier', () => {
    const next = contract.impureCircuits
      .grantDisclosure(ctx, LENDER, 1n, PARAMS, 9_999_999_999n).context;
    expect(() => contract.impureCircuits
      .requireActiveGrant(next, aliceId(), OTHER, 1n, PARAMS))
      .toThrow('grant not valid for this verifier');
  });

  it('refuses a grant whose parameters differ', () => {
    const next = contract.impureCircuits
      .grantDisclosure(ctx, LENDER, 1n, PARAMS, 9_999_999_999n).context;
    expect(() => contract.impureCircuits
      .requireActiveGrant(next, aliceId(), LENDER, 1n, key(21)))
      .toThrow('grant does not cover these parameters');
  });

  it('refuses an expired grant', () => {
    const next = contract.impureCircuits
      .grantDisclosure(ctx, LENDER, 1n, PARAMS, 1n).context;   // already past
    expect(() => contract.impureCircuits
      .requireActiveGrant(next, aliceId(), LENDER, 1n, PARAMS))
      .toThrow('grant expired');
  });

  it('lets the holder revoke, and refuses afterwards', () => {
    let s = contract.impureCircuits
      .grantDisclosure(ctx, LENDER, 1n, PARAMS, 9_999_999_999n).context;
    s = contract.impureCircuits.revokeGrant(s, LENDER, 1n, PARAMS).context;
    expect(() => contract.impureCircuits
      .requireActiveGrant(s, aliceId(), LENDER, 1n, PARAMS))
      .toThrow('grant revoked');
  });

  it('refuses revocation by anyone but the holder', () => {
    const s = contract.impureCircuits
      .grantDisclosure(ctx, LENDER, 1n, PARAMS, 9_999_999_999n).context;
    const mallory = { ...s, currentPrivateState: { sk: MALLORY } };
    expect(() => contract.impureCircuits.revokeGrant(mallory, LENDER, 1n, PARAMS))
      .toThrow('not the grant holder');
  });
});
```

- [x] **Step 2: Run it and confirm it fails**

Run: `pnpm vitest run contracts/test/consent.test.ts`
Expected: FAIL — managed output does not exist.

- [x] **Step 3: Implement the contract**

```compact
// contracts/consent/consent.compact
pragma language_version >= 0.26;
import CompactStandardLibrary;
import "../lib/identity" prefix identity_;

witness secretKey(): Bytes<32>;

export ledger grants: HistoricMerkleTree<18, Bytes<32>>;
export ledger grantExpiry: Map<Bytes<32>, Uint<64>>;
export ledger revokedGrants: Set<Bytes<32>>;

// A grant is identified by everything it authorizes. Changing the verifier,
// the predicate, or the parameters yields a different id, so a grant can
// never be widened after the fact -- only a new grant can authorize more.
export pure circuit grantId(
  principalId: Bytes<32>, verifierId: Bytes<32>,
  predicateId: Uint<8>, paramsHash: Bytes<32>
): Bytes<32> {
  return persistentHash<Vector<5, Bytes<32>>>([
    pad(32, "nokto:grant:v1"), principalId, verifierId,
    predicateId as Field as Bytes<32>, paramsHash]);
}

export circuit grantDisclosure(
  verifierId: Bytes<32>, predicateId: Uint<8>,
  paramsHash: Bytes<32>, validUntil: Uint<64>
): [] {
  // The holder can only grant over their own identity. There is no circuit
  // path by which one account issues a grant covering another.
  const me = identity_deriveIdentity(secretKey());
  const id = grantId(me, verifierId, predicateId, paramsHash);
  grants.insert(disclose(id));
  grantExpiry.insert(disclose(id), disclose(validUntil));
}

export circuit revokeGrant(
  verifierId: Bytes<32>, predicateId: Uint<8>, paramsHash: Bytes<32>
): [] {
  const me = identity_deriveIdentity(secretKey());
  const id = grantId(me, verifierId, predicateId, paramsHash);
  assert(grantExpiry.member(disclose(id)), "not the grant holder");
  revokedGrants.insert(disclose(id));
}

export circuit requireActiveGrant(
  principalId: Bytes<32>, verifierId: Bytes<32>,
  predicateId: Uint<8>, paramsHash: Bytes<32>
): [] {
  const id = grantId(principalId, verifierId, predicateId, paramsHash);
  assert(grantExpiry.member(disclose(id)), "no active grant");
  assert(!revokedGrants.member(disclose(id)), "grant revoked");
  assert(blockTimeLt(grantExpiry.lookup(disclose(id))), "grant expired");
}
```

Note the three distinct failure messages. A verifier mismatch, a parameter
mismatch, and a missing grant all produce different `grantId` values, so the
tests distinguish them by arranging which assertion fires first; if that
proves brittle under the real compiler, split `requireActiveGrant` into
explicit checks rather than weakening the tests.

- [x] **Step 4: Compile and run the tests**

```bash
compact compile contracts/consent/consent.compact contracts/managed/consent
pnpm vitest run contracts/test/consent.test.ts
```

Expected: PASS, 8 tests.

- [x] **Step 5: Commit**

```bash
git add contracts/consent/ contracts/test/consent.test.ts
git commit -m "feat(contracts): add user-issued, scoped, revocable disclosure grants"
```
