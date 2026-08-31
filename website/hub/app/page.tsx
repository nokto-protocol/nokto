import Link from "next/link";

import { Separator } from "@/components/ui/separator";

export default function Home() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <p className="mb-10 rounded-sm border border-border bg-secondary/50 px-4 py-3 font-mono text-sm text-foreground">
        <strong className="font-semibold">Alpha.</strong> Unaudited, not published to npm, and
        not yet deployed to a network.{" "}
        <Link
          href="/status"
          className="rounded-sm underline underline-offset-4 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          What that means →
        </Link>
      </p>

      <h1 className="font-mono text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
        Nokto
      </h1>

      <p className="mt-6 text-lg leading-relaxed text-foreground sm:text-xl">
        Income arrives across accounts that do not compose. A rideshare platform, a
        marketplace, a payment processor, a subscription biller, and increasingly an agent
        earning on someone's behalf — each knows one fragment, none know the whole, and so
        none of it counts toward credit. The person is, on paper, poorer and less
        creditworthy than they are in fact.
      </p>

      <p className="mt-6 text-base leading-relaxed text-muted-foreground sm:text-lg">
        Nokto makes the fragments composable <em>and</em> provable without making them
        public. A lender learns one number's relation to a threshold, and how far that number
        can be trusted. It does not learn how many accounts contributed, which they were, or
        what any of them paid.
      </p>

      <Separator className="my-10" />

      <p className="font-medium text-foreground">
        <strong className="font-semibold">
          Nokto is an open protocol for receiving accounts. Nokto Platform maintains it, and
          builds a commercial product on it — on the same terms as anyone else.
        </strong>
      </p>
    </div>
  );
}
