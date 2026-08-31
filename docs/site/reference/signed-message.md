# Signed message

The signed message is what an issuer actually signs when it attests an
income claim, and what `recordIncome` verifies before letting any value
accrue — see **Receive** in [Operations](operations.md).

It is an eleven-slot, append-only layout. New fields are appended and the
version bumped; a slot is never reordered, resized, or reused.

| Slot | Field | Width |
|---:|---|---|
| 0 | `version` | 16 bits |
| 1–2 | `recipientId` (hi, lo) | 128 + 128 bits |
| 3 | `amount` | 128 bits |
| 4 | `currency` | 64 bits (8 ASCII bytes, big-endian, zero-padded) |
| 5 | `occurredAt` | 64 bits |
| 6–7 | `issuerKeyId` (hi, lo) | 128 + 128 bits |
| 8 | `tier` | 8 bits |
| 9–10 | `claimNonce` (hi, lo) | 128 + 128 bits |

Each `Bytes<32>` field — `recipientId`, `issuerKeyId`, `claimNonce` — is
carried as two 128-bit field elements rather than degraded into a single
field element. That is deliberate: a naive byte-degrading conversion
silently discards the least-significant byte, which would make two
identities differing only in their last byte sign the *same* message — an
attacker could grind an account id matching a victim's first 31 bytes in
256 tries and then replay the issuer's signature into their own account,
with the signature still verifying. Splitting into two exact 128-bit halves
avoids that entirely; each half is well under the field modulus, so neither
is reduced.

## Where this is defined, twice, and checked once

The eleven-slot layout is defined in two places that must never disagree:
`buildClaimMessage` in the Compact contract's message module, and
`encodeSignedMessage` in `@nokto-protocol/schema`. A conformance test asserts
the two agree slot for slot. If they ever diverged, an issuer would sign one
message while the circuit verified another — every claim would fail, or,
worse, the wrong claim would succeed.

The Compact source for `buildClaimMessage` is itself generated (from a
Python script, because the field-splitting arithmetic is a 32-term Horner
chain and Compact has no mutable locals to accumulate one in a loop), but
the expanded source is committed to the repository so the layout stays
reviewable without running the generator.

## Signature verification

`recordIncome` verifies a Schnorr signature over this exact message against
the issuer's registered key. The message is built from the same eight
logical fields the message layout describes; tampering with any one of them
changes the message and fails signature verification. See
[Write an issuer adapter](../guides/write-an-issuer-adapter.md) for how a
claim is built and signed on the issuer side.
