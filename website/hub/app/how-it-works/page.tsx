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
        An account holds a vault, an income log, and a committed aggregate. Everything that
        happens to an account is one of five operations.
      </p>

      <h2 className="mt-14 font-mono text-lg font-medium tracking-tight text-foreground">
        The five operations
      </h2>

      <ol className="mt-8 flex list-decimal flex-col gap-6 pl-5 marker:font-mono marker:text-sm marker:text-muted-foreground">
        <li className="leading-relaxed text-foreground">
          <strong className="font-semibold">Receive.</strong> A registered issuer signs an
          income claim. Value enters the vault; a commitment is appended to the account's
          income log at the issuer's assurance tier.
        </li>
        <li className="leading-relaxed text-foreground">
          <strong className="font-semibold">Compose.</strong> A source account attributes its
          income to a principal, with an attribution weight and an entitlement weight. Cycles
          are rejected.
        </li>
        <li className="leading-relaxed text-foreground">
          <strong className="font-semibold">Claim.</strong> A principal exercises its
          entitlement. Value moves within the vault and reaches the holder on withdrawal.
        </li>
        <li className="leading-relaxed text-foreground">
          <strong className="font-semibold">Grant.</strong> A holder permits one verifier one
          predicate answer, time-bounded and revocable. Nothing else in the protocol creates
          this permission.
        </li>
        <li className="leading-relaxed text-foreground">
          <strong className="font-semibold">Disclose.</strong> A verifier receives a ZK proof
          that a predicate holds — and learns nothing else.
        </li>
      </ol>

      <Separator className="my-14" />

      <h2 className="font-mono text-lg font-medium tracking-tight text-foreground">
        Composition
      </h2>

      <p className="mt-6 leading-relaxed text-foreground">
        Composition is the operation most readers get backwards. A source account does not
        hand its income to a principal — it attributes some of it, entitles a possibly
        different amount, and only one of those two numbers is a promise. Attribution is what
        counts toward the principal's aggregate. Entitlement is what the principal may
        actually claim. Below, one composition, drawn as one edge carrying both.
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
