/**
 * What the docs site is permitted to publish.
 *
 * `docs/` holds more than documentation. It also holds internal design specs
 * and execution plans written for implementers, and measurement notes that are
 * honest but are not reference material. A build that globbed `docs/**` would
 * publish all of it as though a reader were meant to follow it.
 */
export const ALLOWED_SUBTREES = ['docs/governance', 'docs/site'] as const;

export const EXCLUDED_SUBTREES = ['docs/superpowers', 'docs/verification'] as const;

export class UnknownSubtreeError extends Error {
  constructor(rel: string) {
    super(
      `Unclassified docs subtree: ${rel}\n` +
        `Add its top-level directory to ALLOWED_SUBTREES or EXCLUDED_SUBTREES in ` +
        `website/shared/src/allowlist.ts. The build refuses to guess: publishing ` +
        `by default leaks, and skipping by default silently drops work.`,
    );
    this.name = 'UnknownSubtreeError';
  }
}

function normalise(rel: string): string {
  return rel.replace(/\\/g, '/').replace(/^\.\//, '');
}

export function classifySubtree(rel: string): 'allowed' | 'excluded' {
  const path = normalise(rel);
  if (ALLOWED_SUBTREES.some((p) => path === p || path.startsWith(`${p}/`))) return 'allowed';
  if (EXCLUDED_SUBTREES.some((p) => path === p || path.startsWith(`${p}/`))) return 'excluded';
  throw new UnknownSubtreeError(path);
}
