/**
 * Deterministic fuzzy matching helpers for Stage 2 (Route).
 * Name is the primary signal; phone is a strong secondary (see client-registry.md).
 */

/** Lowercase, strip punctuation, collapse whitespace. */
export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Reduce a phone to digits only (drops +, spaces, dashes, parens). */
export function normalizePhone(s: string): string {
  return s.replace(/\D+/g, "");
}

/**
 * Phone equality tolerant of country-code prefixes: compares the last 10 digits
 * (NANP) so "+13035550002" and "(303) 555-0002" are treated as equal.
 */
export function samePhone(a: string, b: string): boolean {
  const da = normalizePhone(a);
  const db = normalizePhone(b);
  if (da.length < 7 || db.length < 7) return false;
  const tail = (x: string) => (x.length > 10 ? x.slice(-10) : x);
  return tail(da) === tail(db);
}

/** Levenshtein edit distance. */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  let curr = new Array<number>(b.length + 1);

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        (curr[j - 1] ?? 0) + 1,
        (prev[j] ?? 0) + 1,
        (prev[j - 1] ?? 0) + cost,
      );
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length] ?? 0;
}

/** Normalized edit-distance similarity in [0,1]. */
export function levenshteinRatio(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  if (max === 0) return 1;
  return 1 - levenshtein(a, b) / max;
}

/** Token (word) Jaccard similarity in [0,1]. */
export function tokenJaccard(a: string, b: string): number {
  const sa = new Set(a.split(" ").filter(Boolean));
  const sb = new Set(b.split(" ").filter(Boolean));
  if (sa.size === 0 && sb.size === 0) return 1;
  let inter = 0;
  for (const t of sa) if (sb.has(t)) inter++;
  const union = sa.size + sb.size - inter;
  return union === 0 ? 0 : inter / union;
}

/**
 * Blended name similarity in [0,1]. Token overlap handles word order and
 * partial names ("Maria" vs "Maria Gonzalez"); edit-distance handles typos.
 */
export function nameSimilarity(hint: string, candidate: string): number {
  const a = normalizeName(hint);
  const b = normalizeName(candidate);
  if (a.length === 0 || b.length === 0) return 0;
  if (a === b) return 1;

  const jac = tokenJaccard(a, b);
  const lev = levenshteinRatio(a, b);

  // If the hint's tokens are a subset of the candidate (e.g. first name only),
  // give meaningful credit without requiring a full-string match.
  const aTokens = a.split(" ").filter(Boolean);
  const bTokens = new Set(b.split(" ").filter(Boolean));
  const subsetBonus =
    aTokens.length > 0 && aTokens.every((t) => bTokens.has(t)) ? 0.15 : 0;

  return Math.min(1, Math.max(jac, lev) * 0.85 + jac * 0.15 + subsetBonus);
}
