/**
 * The path the docs site is served under. The hub owns the root of the
 * same domain; see the services and rewrites in the repository's vercel.json.
 * Shared by next.config.mjs (basePath) and by the markdown link rewriter,
 * which emits plain <a href> and so does not get Next's automatic prefix.
 */
export const BASE_PATH = '/docs';
