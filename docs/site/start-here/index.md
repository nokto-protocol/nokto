# Start here

Nokto has two entry points, depending on which side of a disclosure you are
on.

If you consume a disclosure — you are a lender, a DeFi protocol, or any
other counterparty that wants to know whether a predicate holds over
someone's composed income — start with
[verifying a disclosure](verify-a-disclosure.md). It needs one import and
no Midnight client.

If you want to run anything else — the contracts, the simulator tests, an
issuer adapter, a verifier beyond the one-import case — start with
[building from source](build-from-source.md). The `@nokto-protocol/*`
packages are not published, so this is the only way to run Nokto today.

Once you have the repository building, [Concepts](../concepts/accounts.md)
explains the vocabulary the rest of the site assumes, and
[Guides](../guides/write-a-verifier.md) walks through writing a verifier or
an issuer adapter end to end.
