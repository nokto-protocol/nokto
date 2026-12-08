# Security

## Reporting a vulnerability

Email **security@noktoprotocol.org**. Do not open a public issue, a pull request, or a
discussion thread, so the issue can be fixed before it is public.

Useful to include: what you found, how to reproduce it, which component and version,
and what you think an attacker could gain. An early, rough report is welcome — it does
not need to be polished.

We aim to acknowledge a report within three working days and to share an assessment
within ten. If you have not heard back by then, please send it again — the message
may not have reached us.

There is no bug bounty programme at this stage, and we would rather say so up front.

## Scope

This repository: the Compact contracts and circuits, the `@nokto-protocol/*`
packages, and the conformance vectors. Cryptographic breaks, invariant bypasses,
disclosure leaks, and anything that lets a party prove a statement it should not be
able to prove are the findings that matter most.

Vulnerabilities in Midnight itself, in the Compact toolchain, or in a third party's
integration belong to those projects; we will help route a report if you are unsure
where it goes.

## Status

This protocol is **unaudited and pre-1.0**. No external review of the circuits or the
cryptography has been done. The invariants are tested, which is not the same as
having been attacked by someone whose job is to break them.

The protocol is not yet deployed or published to npm, and it is not intended for use
with real value or real personal data at this stage. Findings are still very welcome:
reporting now means issues can be fixed before that changes.
