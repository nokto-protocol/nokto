/**
 * The composition diagram.
 *
 * Composition is a single directed edge from a source account to a principal
 * account, carrying two independent numbers: attribution (what counts toward
 * the principal) and entitlement (what may be claimed). Only entitlement is
 * conserved — a source cannot promise away more than it earns, so entitlement
 * leaving it can never exceed 100%. Attribution has no such limit.
 *
 * The two numbers are drawn as two arcs sharing the same start and end point,
 * so the picture reads as one relationship shown unpacked, not two relationships.
 * They are distinguished by line weight, dash pattern, and arrowhead shape —
 * never by hue alone — so the distinction survives grayscale and colour-blind
 * viewing. The SVG is static and holds no props, so it is hoisted as a module
 * constant per the project's JSX-hoisting rule; its marker ids are therefore
 * fixed rather than generated, which is safe because the diagram renders once
 * per page.
 */
const compositionDiagramSvg = (
  <svg
    viewBox="0 0 380 200"
    className="h-auto w-full max-w-xl"
    role="img"
    aria-label="Diagram of one composition edge, from a source account to a principal account. It carries two separate weights. Attribution is 100 percent, drawn as a thin dashed line with an open arrowhead and labelled not conserved: it is what counts toward the principal's total, and has no upper limit. Entitlement is 60 percent, drawn as a thick solid line with a filled arrowhead and labelled conserved: it is what the principal may actually claim, and the entitlement a source sends out can never exceed 100 percent in total, because a source cannot promise away more than it earns."
  >
    <defs>
      <marker
        id="composition-arrow-attribution"
        viewBox="0 0 10 10"
        refX="8"
        refY="5"
        markerWidth="6"
        markerHeight="6"
        orient="auto"
      >
        <path d="M1,1 L8,5 L1,9" fill="none" strokeWidth="1.5" className="stroke-muted-foreground" />
      </marker>
      <marker
        id="composition-arrow-entitlement"
        viewBox="0 0 10 10"
        refX="8"
        refY="5"
        markerWidth="7"
        markerHeight="7"
        orient="auto"
      >
        <path d="M1,1 L9,5 L1,9 Z" className="fill-foreground" />
      </marker>
    </defs>

    {/* source account */}
    <rect x="16" y="72" width="112" height="56" rx="6" strokeWidth="1" className="fill-card stroke-border" />
    <text
      x="72"
      y="92"
      textAnchor="middle"
      fontSize="10"
      className="fill-muted-foreground font-mono font-medium tracking-wide uppercase"
    >
      Source
    </text>
    <text x="72" y="110" textAnchor="middle" fontSize="10" className="fill-foreground">
      e.g., subsidiary
    </text>

    {/* principal account */}
    <rect x="252" y="72" width="112" height="56" rx="6" strokeWidth="1" className="fill-card stroke-border" />
    <text
      x="308"
      y="92"
      textAnchor="middle"
      fontSize="10"
      className="fill-muted-foreground font-mono font-medium tracking-wide uppercase"
    >
      Principal
    </text>
    <text x="308" y="110" textAnchor="middle" fontSize="10" className="fill-foreground">
      e.g., its parent
    </text>

    {/* the one edge shares this start point and this end point */}
    <circle cx="128" cy="100" r="2.5" className="fill-foreground" />
    <circle cx="252" cy="100" r="2.5" className="fill-foreground" />

    {/* attribution: not conserved */}
    <path
      d="M128,100 Q190,52 252,100"
      fill="none"
      strokeWidth="1.5"
      strokeDasharray="5 4"
      className="stroke-muted-foreground"
      markerEnd="url(#composition-arrow-attribution)"
    />
    <text
      x="190"
      y="46"
      textAnchor="middle"
      fontSize="10"
      className="fill-muted-foreground font-mono font-medium tracking-wide uppercase"
    >
      Attribution
    </text>
    <text x="190" y="63" textAnchor="middle" fontSize="15" fontWeight="600" className="fill-foreground font-mono">
      100%
    </text>
    <text x="190" y="89" textAnchor="middle" fontSize="9" fontStyle="italic" className="fill-muted-foreground">
      not conserved
    </text>

    {/* entitlement: conserved */}
    <path
      d="M128,100 Q190,148 252,100"
      fill="none"
      strokeWidth="2.5"
      className="stroke-foreground"
      markerEnd="url(#composition-arrow-entitlement)"
    />
    <text x="190" y="112" textAnchor="middle" fontSize="9" fontStyle="italic" className="fill-muted-foreground">
      conserved
    </text>
    <text x="190" y="138" textAnchor="middle" fontSize="15" fontWeight="600" className="fill-foreground font-mono">
      60%
    </text>
    <text
      x="190"
      y="155"
      textAnchor="middle"
      fontSize="10"
      className="fill-muted-foreground font-mono font-medium tracking-wide uppercase"
    >
      Entitlement
    </text>
  </svg>
);

export function CompositionDiagram() {
  return (
    <figure className="mt-8 flex flex-col items-center gap-5">
      {compositionDiagramSvg}
      <figcaption className="max-w-md text-center text-sm leading-relaxed text-muted-foreground">
        A parent may see all of a subsidiary&rsquo;s revenue while owning 60% of it. Attribution
        is what counts toward the principal; entitlement is what may be claimed.
      </figcaption>
    </figure>
  );
}
