# NIP-NNNN: [Title]

| | |
|---|---|
| **Status** | Draft |
| **Type** | Standards / Process |
| **Author** | [name or handle] |
| **Created** | YYYY-MM-DD |

## Summary

One paragraph. What changes, in terms someone who has not read the rest can hold.

## Motivation

What is wrong or missing today, and what it costs. Concrete: a thing an integrator
cannot build, an attack that is not prevented, a cost that is paid needlessly.

If the answer is "it would be tidier", stop — that is an ordinary pull request, not a
NIP.

## Specification

The change, precisely enough to implement from. Message layouts byte by byte. New
predicates with their exact arguments. Invariant changes stated as the constraint,
not the intent.

## Compatibility

**What does a verifier that pinned the previous behaviour observe after this change?**

Answer that first, then: existing accounts, existing proofs, existing conformance
vectors, and existing issuer adapters. If you are adding a predicate, say explicitly
that no existing predicate is redefined — a NIP may add one, never redefine a `Final`
one.

"No effect" is a legitimate answer, and it needs the same detail as any other.

## Security and privacy considerations

What an adversary gains, and what is newly disclosed. For this protocol those are
separate questions and both need answering.

Specifically: does anything become visible on-chain that was not? Does any proof
become constructible by a party that could not construct it before? Does any value
leave a witness that did not?

## Reference implementation

A link to a branch or pull request, or "none yet". Not required to reach `Review`;
required to reach `Accepted`.

## Rejection or withdrawal

*Filled in only if the proposal does not proceed. State the reason plainly. This
section is why the document is kept.*
