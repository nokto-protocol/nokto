import type { MDXComponents } from 'mdx/types';

const linkClasses =
  'rounded-sm underline underline-offset-4 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

export function useMDXComponents(components: MDXComponents): MDXComponents {
  return {
    h1: (props) => (
      <h1
        className="font-mono text-2xl font-medium tracking-tight text-foreground sm:text-3xl"
        {...props}
      />
    ),
    h2: (props) => (
      <h2
        className="mt-14 font-mono text-lg font-medium tracking-tight text-foreground"
        {...props}
      />
    ),
    h3: (props) => (
      <h3 className="mt-10 font-mono text-base font-medium text-foreground" {...props} />
    ),
    p: (props) => <p className="mt-6 leading-relaxed text-foreground" {...props} />,
    a: (props) => <a className={linkClasses} {...props} />,
    ul: (props) => (
      <ul className="mt-6 flex list-disc flex-col gap-2 pl-5 text-foreground" {...props} />
    ),
    ol: (props) => (
      <ol
        className="mt-6 flex list-decimal flex-col gap-2 pl-5 marker:font-mono marker:text-sm marker:text-muted-foreground text-foreground"
        {...props}
      />
    ),
    li: (props) => <li className="leading-relaxed" {...props} />,
    code: (props) => (
      <code className="rounded-sm bg-secondary px-1.5 py-0.5 font-mono text-sm" {...props} />
    ),
    pre: (props) => (
      <pre
        className="mt-6 overflow-x-auto rounded-lg border border-border bg-secondary p-4 font-mono text-sm"
        {...props}
      />
    ),
    blockquote: (props) => (
      <blockquote
        className="mt-6 border-l-2 border-border pl-4 text-muted-foreground"
        {...props}
      />
    ),
    // Wrapped in its own scroll container so a wide table scrolls sideways
    // without the page itself scrolling sideways — required at 320px.
    table: (props) => (
      <div className="mt-6 overflow-x-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-sm" {...props} />
      </div>
    ),
    thead: (props) => <thead className="bg-secondary text-left" {...props} />,
    tbody: (props) => <tbody className="divide-y divide-border" {...props} />,
    tr: (props) => <tr className="divide-x divide-border" {...props} />,
    th: (props) => (
      <th
        className="px-4 py-2 font-mono text-xs font-medium tracking-wide whitespace-nowrap text-muted-foreground"
        {...props}
      />
    ),
    td: (props) => (
      <td className="px-4 py-3 align-top leading-relaxed text-foreground" {...props} />
    ),
    ...components,
  };
}
