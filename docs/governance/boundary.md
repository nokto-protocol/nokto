# What belongs in this repository

The canonical statement of the open/closed boundary. This is the single copy;
there is no duplicate elsewhere to drift out of step with it.

## The rule

> **Protocol and interfaces are open. Integration products, operations, and the
> regulatory surface are not.**

Something is published here when it executes on-chain, when a counterparty needs
it to verify a claim, or when a third-party integrator or plugin author needs it
to build. Everything else stays out.

## Two rules that bind absolutely

**1. The dependency direction never inverts.** Anything consuming
`@nokto-network/schema`, `@nokto-network/sdk`, or `@nokto-network/plugin-kit`
does so **from the public npm registry at pinned versions**, exactly as an
unaffiliated integrator would — never by relative path, git dependency, or
submodule.

If a consumer needs something these packages do not expose, there are two honest
answers: expose it publicly, or build it on the consumer's side. Never a private
hook. A private hook means the published packages are not the real interface, and
every integrator is then building against a fiction.

Local `pnpm link` and overrides are fine for development, but only in gitignored
files — `.npmrc.local`, `pnpm-workspace.local.yaml`. CI rejects `link:` or
`file:` resolution of `@nokto-network/*` on `main`.

**2. Everything committed here is public, permanently.** Git history is not
erasable in practice: a force-push does not un-publish what was cloned, forked,
or indexed. This applies to commit messages and issue templates as much as to
code.

## Which side is this on?

Work through these in order and stop at the first that answers:

1. A third-party integrator or plugin author needs it to build → **public**
2. It embeds a regulatory obligation, a commercial term, a credential, or
   partner data → **not public**
3. It is a model, heuristic, or policy whose value is that competitors lack it →
   **not public**
4. It is a procedure for admitting someone to a role, rather than the mechanism
   that enforces the role → **not public**
5. Still unsure → **keep it out, and promote it later.** Publishing is
   irreversible; the asymmetry decides.

## Four cases worth working through

These are the ones that actually come up, and each splits in the same place: the
**mechanism** is public, the **judgement** is not.

**Tier definitions vs. the procedures behind them.** What tier 1 *means* is
public — a verifier cannot interpret a proof without it, and a tier it cannot
interpret is worthless. How a would-be issuer is assessed, what evidence it must
produce, and who signs that off are operational and stay out.

**Registry format vs. admission to the registry.** The `IssuerRecord` layout, the
key-id derivation, and the tier bounds are public: they are consensus rules, and
anyone auditing the chain needs them. The decision to admit a particular issuer
at a particular tier is a commercial and compliance act.

**Predicate language vs. the underwriting model.** `discloseIncomeAtLeast` and
the shape of future predicates are public, because a verifier pins them and must
keep working. What a lender concludes from the answer — the model, the cut-offs,
the pricing — belongs to the lender, and any Nokto-built equivalent stays out.

**Entitlement enforcement vs. regulatory mapping.** The conservation rule (a
source cannot promise away more than it earns) is a circuit constraint and is
public. Which jurisdiction's rules a given corporate structure must satisfy, and
how an entitlement weight is derived from a shareholders' agreement, is
regulatory work and stays out.

## The failure this is written against

The tempting mistake is not publishing a secret. It is publishing a *mechanism*
that only makes sense alongside a policy that stays private — so integrators can
read the code, cannot reproduce the behaviour, and conclude the open packages are
decorative. If a published interface cannot be used to build something real
without asking us for the missing half, it is the wrong shape, not the wrong
amount of documentation.
