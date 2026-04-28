export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function parseQuery(q: string): { prefix: string | null; term: string } {
  const prefixMatch = q.match(/^([cmdt]):(.+)/i);
  if (prefixMatch) {
    return { prefix: prefixMatch[1].toLowerCase(), term: prefixMatch[2].trim() };
  }
  return { prefix: null, term: q };
}

/**
 * Strips characters with special meaning to PostgREST `.or()` / ilike filters.
 * Used before composing safe `%term%` patterns and tokenization.
 */
export function sanitize(s: string): string {
  return s.replace(/[%,()\\*"_]/g, '');
}

export function tokenize(term: string, minLength = 2): string[] {
  return normalize(term)
    .split(/\s+/)
    .filter((t) => t.length >= minLength);
}

export function tokensMatch(haystack: string, tokens: string[]): boolean {
  const n = normalize(haystack);
  return tokens.every((t) => n.includes(t));
}
