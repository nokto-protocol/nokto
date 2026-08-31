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

/**
 * A path containing a ".." segment, in either direction. Classification below
 * is a plain string-prefix match against ALLOWED_SUBTREES / EXCLUDED_SUBTREES,
 * so a ".." segment is never resolved before comparing — even one that would
 * land back inside an allowed subtree once normalised. Treating any ".." as
 * malformed input, rather than trying to resolve it first, is the simpler and
 * more conservative rule: a path is either an unremarkable repo-relative path
 * or it is rejected outright, with nothing in between for a reviewer to
 * reason about path-by-path.
 */
export class MalformedSubtreePathError extends Error {
  constructor(rel: string) {
    super(
      `Malformed docs subtree path: ${rel}\n` +
        `Paths containing ".." segments are rejected rather than resolved, so a ` +
        `path cannot be classified by matching a prefix that only holds once ` +
        `".." is walked out of it.`,
    );
    this.name = 'MalformedSubtreePathError';
  }
}

function normalise(rel: string): string {
  return rel.replace(/\\/g, '/').replace(/^\.\//, '');
}

export function classifySubtree(rel: string): 'allowed' | 'excluded' {
  const path = normalise(rel);
  if (path.split('/').includes('..')) throw new MalformedSubtreePathError(path);
  if (ALLOWED_SUBTREES.some((p) => path === p || path.startsWith(`${p}/`))) return 'allowed';
  if (EXCLUDED_SUBTREES.some((p) => path === p || path.startsWith(`${p}/`))) return 'excluded';
  throw new UnknownSubtreeError(path);
}
