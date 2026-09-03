# Governance

**Nokto is an open protocol for receiving accounts. Nokto Platform maintains it, and
builds a commercial product on it — on the same terms as anyone else.**

## What that means in practice

Nokto Platform is the steward. It holds commit rights, reviews and merges pull
requests, decides proposals, and is accountable for releases. It also builds a
commercial product on this protocol, and that product resolves `@nokto-protocol/*`
from the public npm registry at pinned versions, exactly as any integrator does —
a commitment while nothing is published, and verifiable by anyone once it is.
[SCOPE.md](docs/governance/SCOPE.md) explains why that constraint is the one that
matters.

This is steward-maintained software. It is not consensus governance: there is no
vote, no council, and no neutral foundation. Saying so plainly is more useful than
implying a structure that does not exist — you can then judge the protocol on
whether its interfaces are honest and its decisions are reasoned, which are things
you can actually check.

## How decisions are made

**Ordinary changes** — bug fixes, documentation, tests, issuer adapters, verifier
plugins, examples, performance, SDK ergonomics that do not change the wire — are
pull requests. Maintainers review and merge them. Most contributions are these.

**Changes to the consensus surface** — the six things an integrator pins against —
start with an issue rather than a pull request, so the design is agreed before
anyone writes code. [CONTRIBUTING.md](CONTRIBUTING.md) lists them.

**Rejections are written down.** A maintainer who declines a pull request or a
proposal states the reason in the thread. A decision without a reason is not a
decision anyone can build on, and it is the fastest way to lose a contributor who
was right.

## Releases

Maintainers cut releases and publish the `@nokto-protocol/*` packages. Nothing
publishes automatically.

The protocol is pre-1.0 and unaudited. Interfaces will change, including the signed
message layout and the predicate registry — the two things designed to be permanent
once real. They are not real yet. The README states this at the top and it is not
softened here.

## Security

Do not report vulnerabilities through issues or pull requests. See
[SECURITY.md](SECURITY.md).

## Conduct

[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) applies to every space this project uses.
