const PREFIXES = ['MODEL', 'OP', 'INV', 'PRED', 'MSG'] as const;
const ID = `(?:${PREFIXES.join('|')})-\\d+`;

const DEFINITION_RE = new RegExp(`^\\s*[-*]\\s+\\*\\*(${ID})\\*\\*`, 'gm');
const CITATION_RE = new RegExp('`(' + ID + ')`', 'g');

export interface Requirements {
  defined: Set<string>;
  cited: Set<string>;
}

export function collectRequirements(markdownByPath: Map<string, string>): Requirements {
  const defined = new Set<string>();
  const cited = new Set<string>();
  for (const body of markdownByPath.values()) {
    for (const m of body.matchAll(DEFINITION_RE)) defined.add(m[1]);
    for (const m of body.matchAll(CITATION_RE)) cited.add(m[1]);
  }
  return { defined, cited };
}

export function assertRequirementsResolve(markdownByPath: Map<string, string>): void {
  const seen = new Map<string, string>();
  for (const [path, body] of markdownByPath) {
    for (const m of body.matchAll(DEFINITION_RE)) {
      const id = m[1];
      const previous = seen.get(id);
      if (previous !== undefined) {
        throw new Error(
          `Requirement ${id} is defined twice: ${previous} and ${path}. ` +
            `Identifiers are stable and append-only — give the new requirement its own number.`,
        );
      }
      seen.set(id, path);
    }
  }
  for (const [path, body] of markdownByPath) {
    for (const m of body.matchAll(CITATION_RE)) {
      if (!seen.has(m[1])) {
        throw new Error(
          `${path} cites requirement ${m[1]}, which is not defined anywhere. ` +
            `Either define it, or correct the citation.`,
        );
      }
    }
  }
}
