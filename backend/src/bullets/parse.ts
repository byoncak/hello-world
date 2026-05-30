import { Category } from "../schema/note.js";

/**
 * Parses the bullet format that 03_capture writes to the Updates doc:
 *
 *   - [YYYY-MM-DD] (category) note_body  -- captured_by
 *
 * @see shared/note-schema.md
 */

export interface ParsedBullet {
  date: string; // YYYY-MM-DD
  category: Category;
  body: string;
  capturedBy: string | null;
}

export type ParseResult =
  | { ok: true; value: ParsedBullet }
  | { ok: false };

// - [2026-05-26] (filing) Filed response to motion  -- jdoe
const BULLET_RE =
  /^\s*-\s*\[(\d{4}-\d{2}-\d{2})\]\s*\(([a-z_]+)\)\s*(.*?)\s*(?:--\s*(.*?))?\s*$/i;

const KNOWN_CATEGORIES = new Set<string>(Category.options);

/**
 * Parse a single bullet line. Returns { ok: false } if the line does not match
 * the contract or carries an unknown category — callers MUST treat an
 * unparseable bullet as non-client-facing (drop + log), per the never-leak rule.
 */
export function parseBullet(line: string): ParseResult {
  const m = BULLET_RE.exec(line);
  if (!m) return { ok: false };

  const [, date, rawCategory, rawBody, rawAuthor] = m;
  const category = (rawCategory ?? "").toLowerCase();
  if (!KNOWN_CATEGORIES.has(category)) return { ok: false };

  const body = (rawBody ?? "").trim();
  if (body.length === 0) return { ok: false };

  return {
    ok: true,
    value: {
      date: date ?? "",
      category: category as Category,
      body,
      capturedBy: rawAuthor?.trim() ? rawAuthor.trim() : null,
    },
  };
}
