import { Separator } from "@/components/ui/separator";

export const metadata = {
  title: "Status — Nokto",
  description:
    "Alpha, unaudited, unpublished, undeployed, and blocked upstream — stated as facts with the reasons attached.",
};

export default function Status() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <h1 className="font-mono text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
        Status
      </h1>

      <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
        Treated as a credibility asset, not an apology. A protocol that states its own limits
        precisely is easier to trust than one that omits them.
      </p>

      <ol className="mt-10 flex list-decimal flex-col gap-8 pl-5 marker:font-mono marker:text-sm marker:text-muted-foreground">
        <li className="leading-relaxed text-foreground">
          <strong className="font-semibold">Alpha, and unaudited.</strong> No external review
          of the circuits or the cryptography has been done. The invariants are tested, which
          is not the same as having been attacked by someone whose job is to break them.
        </li>
        <li className="leading-relaxed text-foreground">
          <strong className="font-semibold">Not published.</strong> The{" "}
          <code className="rounded-sm bg-secondary px-1.5 py-0.5 font-mono text-sm">
            @nokto-protocol/*
          </code>{" "}
          packages are not on npm. Building from source is the only way to run it today.
        </li>
        <li className="leading-relaxed text-foreground">
          <strong className="font-semibold">Not deployed.</strong> Phase 1a is built and
          tested at the simulator level — the protocol composes and the privacy properties
          hold at the state level. It has not run against a devnet.
        </li>
        <li className="leading-relaxed text-foreground">
          <strong className="font-semibold">Blocked upstream.</strong> The released client
          stack requires{" "}
          <code className="rounded-sm bg-secondary px-1.5 py-0.5 font-mono text-sm">
            compact-runtime
          </code>{" "}
          0.16.0; the contracts are compiled against 0.19.0, and the older compiler that emits
          0.16.0 has no in-circuit Schnorr — which is the trust anchor of the design.
        </li>
      </ol>

      <Separator className="my-10" />

      <p className="border-l-2 border-border pl-4 text-foreground leading-relaxed sm:text-lg">
        The protocol logic is exercised and the privacy properties are asserted. Proof
        generation and transaction submission are not yet demonstrated. Both matter, and only
        one of them is done.
      </p>
    </div>
  );
}
