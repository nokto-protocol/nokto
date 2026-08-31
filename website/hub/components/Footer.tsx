const linkClasses =
  "rounded-sm underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export function Footer() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-6 font-mono text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          Apache-2.0 ·{" "}
          <a
            className={linkClasses}
            href="https://github.com/nokto-protocol/nokto/blob/main/LICENSE"
          >
            LICENSE
          </a>{" "}
          ·{" "}
          <a
            className={linkClasses}
            href="https://github.com/nokto-protocol/nokto/blob/main/SECURITY.md"
          >
            SECURITY.md
          </a>
        </p>
        <p>Maintained by Nokto Platform.</p>
      </div>
    </footer>
  );
}
