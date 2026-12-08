import { Separator } from "@/components/ui/separator";
import { CompositionDiagram } from "@/components/CompositionDiagram";

export const metadata = {
  title: "How it works — Nokto",
  description:
    "The five operations of the Nokto protocol, and the composition diagram: one edge, two weights — attribution and entitlement are not the same number.",
};

export default function HowItWorks() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <h1 className="font-mono text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
        How it works
      </h1>

      <p className="mt-6 text-lg leading-relaxed text-foreground sm:text-xl">
        An account belongs to a holder and keeps a vault, an income log, and a committed
        aggregate. Everything that happens to an account is one of five operations.
      </p>

      <h2 className="mt-14 font-mono text-lg font-medium tracking-tight text-foreground">
        The five operations
      </h2>

      <ol className="mt-8 flex list-decimal flex-col gap-6 pl-5 marker:font-mono marker:text-sm marker:text-muted-foreground">
        <li className="leading-relaxed text-foreground">
          <strong className="font-semibold">Receive.</strong> Income enters an account by one
          of two routes. In the first, the issuer — the platform that pays the holder — signs
          an income claim, and the circuit checks that signature against the issuer's
          registered key. In the second, the holder proves on their own that they receive from
          a given platform, without the platform signing anything; this route is planned and
          not yet built. Either way, a commitment is appended to the account's income log at
          an assurance tier that records which route the income came by.
        </li>
        <li className="leading-relaxed text-foreground">
          <strong className="font-semibold">Compose.</strong> A source account attributes its
          income to a principal, with an attribution weight and an entitlement weight. Cycles
          are rejected.
        </li>
        <li className="leading-relaxed text-foreground">
          <strong className="font-semibold">Claim.</strong> A principal exercises its
          entitlement. Value moves within the vault and reaches the holder on withdrawal.
          Issuers that implement Nokto natively will be able to set rules a claim must satisfy
          before it settles; this is planned and not yet built.
        </li>
        <li className="leading-relaxed text-foreground">
          <strong className="font-semibold">Grant.</strong> The holder decides who may learn
          what. A grant lets one named verifier ask one exact question — for example, "was
          income between these two dates at least this amount?" — and expires at a time the
          holder sets, or earlier if the holder revokes it. Without a grant, no disclosure can
          be made, and no one but the holder can issue one.
        </li>
        <li className="leading-relaxed text-foreground">
          <strong className="font-semibold">Disclose.</strong> The holder answers a granted
          question with a zero-knowledge proof. The verifier learns that the answer is yes —
          not the total, not any individual amount, and not which accounts contributed to it.
        </li>
      </ol>

      <Separator className="my-14" />

      <h2 className="font-mono text-lg font-medium tracking-tight text-foreground">
        Composition
      </h2>

      <p className="mt-6 leading-relaxed text-foreground">
        A composition is a directed edge from a source account to a principal, carrying two
        separate numbers. Attribution is what counts toward the principal's aggregate.
        Entitlement is what the principal may actually claim. They are not the same quantity,
        and only entitlement is conserved. Below, one composition, drawn as one edge carrying
        both.
      </p>

      <CompositionDiagram />

      <p className="mt-10 leading-relaxed text-foreground">
        Entitlement weights leaving a source can never exceed 100% — a source cannot promise
        away more than it earns. Attribution carries no such limit, because attribution is a
        claim about visibility, not a claim on value.
      </p>
    </div>
  );
}
