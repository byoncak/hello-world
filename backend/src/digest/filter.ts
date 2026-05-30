import { CLIENT_FACING_CATEGORIES } from "../schema/note.js";
import type { DroppedBullet } from "../schema/summarize.js";
import { parseBullet, type ParsedBullet } from "../bullets/parse.js";

/**
 * The safety core of Stage 4. Decides which bullets may reach a client.
 *
 * Defense-in-depth, in order of decreasing trust:
 *   1. Drop anything that fails to parse (unknown shape -> assume unsafe).
 *   2. Drop category === "internal".
 *   3. Drop anything matching the privileged/internal heuristic, even if it
 *      was categorized as client-facing (guards against mis-categorization).
 *
 * Hard rule (CLAUDE.md): "internal" notes NEVER reach a client SMS.
 */

/**
 * Word/phrase patterns that signal privileged or internal content regardless of
 * the bullet's declared category. Tunable; matched case-insensitively.
 *
 * These are deliberately *specific* legal-privilege markers, not broad single
 * words. Bare "strategy" or "internal" are intentionally NOT matched — they
 * appear in plenty of benign, client-facing notes ("scheduling strategy",
 * "internal medicine referral") and the category filter is the primary guard.
 * This layer catches mis-categorized privilege, so it favors precision.
 */
export const DEFAULT_PRIVILEGE_PATTERNS: readonly RegExp[] = [
  /\bprivileged?\b/i,
  /\battorney[-\s]?client\b/i,
  /\bwork[-\s]?product\b/i,
  /\bmental impressions?\b/i,
  /\bdo not (?:disclose|share|send|forward)\b/i,
  /\boff the record\b/i,
  /\binternal (?:only|note|memo|use)\b/i,
  /\bfor internal use\b/i,
  // Strategy only when explicitly legal/case strategy, not bare "strategy".
  /\b(?:litigation|legal|case|trial|defense|defence|settlement|negotiation|our|firm'?s?)\s+strateg(?:y|ies|ic)\b/i,
  /\bstrategy (?:memo|note|call|session)\b/i,
  /\bsettlement (?:posture|range|authority|number|floor|ceiling)\b/i,
];

export interface KeptBullet extends ParsedBullet {
  raw: string;
}

export interface FilterResult {
  kept: KeptBullet[];
  dropped: DroppedBullet[];
}

export interface FilterOptions {
  privilegePatterns?: readonly RegExp[];
}

function looksPrivileged(text: string, patterns: readonly RegExp[]): boolean {
  return patterns.some((re) => re.test(text));
}

/**
 * Apply the three-layer filter to raw doc-format bullet lines.
 */
export function filterBullets(
  rawBullets: readonly string[],
  options: FilterOptions = {},
): FilterResult {
  const patterns = options.privilegePatterns ?? DEFAULT_PRIVILEGE_PATTERNS;
  const kept: KeptBullet[] = [];
  const dropped: DroppedBullet[] = [];

  for (const raw of rawBullets) {
    const parsed = parseBullet(raw);

    // Layer 1: unknown shape -> never client-facing.
    if (!parsed.ok) {
      dropped.push({ raw, reason: "unparseable" });
      continue;
    }

    const bullet = parsed.value;

    // Layer 2: explicit internal category (or any non-client-facing category).
    if (!CLIENT_FACING_CATEGORIES.has(bullet.category)) {
      dropped.push({ raw, reason: "category_internal" });
      continue;
    }

    // Layer 3: defensive content scan, even on client-facing categories.
    if (looksPrivileged(bullet.body, patterns)) {
      dropped.push({ raw, reason: "privileged_heuristic" });
      continue;
    }

    kept.push({ ...bullet, raw });
  }

  return { kept, dropped };
}
