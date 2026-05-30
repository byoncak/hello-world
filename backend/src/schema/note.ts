import { z } from "zod";

/**
 * Canonical note schema — the output of Stage 1 (01_intake).
 * Mirrors shared/note-schema.md exactly.
 *
 * This is the firm-wide contract for a captured note. The /summarize endpoint
 * does not receive these objects directly (it receives the doc-format bullet
 * strings that 03_capture writes), but the Category enum and bullet format are
 * shared, so both live here as the single source of truth.
 */

/** Note categories. "internal" is NEVER client-facing. */
export const Category = z.enum([
  "filing",
  "client_contact",
  "court_event",
  "internal",
  "other",
]);
export type Category = z.infer<typeof Category>;

/** The set of categories that are safe to surface to a client. */
export const CLIENT_FACING_CATEGORIES: ReadonlySet<Category> = new Set<Category>([
  "filing",
  "client_contact",
  "court_event",
  "other",
]);

/**
 * StructuredNote — the normalized shape every captured note takes.
 * @see shared/note-schema.md
 */
export const StructuredNote = z.object({
  /** Exactly what the user typed. */
  raw_text: z.string(),
  /** Name/ID the user referred to; may be fuzzy. */
  client_hint: z.string(),
  /** Case name if mentioned, else null. */
  case_hint: z.string().nullable(),
  /** The substantive note, cleaned. */
  note_body: z.string(),
  /** Classification; ambiguous notes default to "internal" upstream. */
  category: Category,
  /** ISO-8601 capture timestamp. */
  captured_at: z.string().datetime(),
  /** Staff identifier from the chat session. */
  captured_by: z.string(),
});
export type StructuredNote = z.infer<typeof StructuredNote>;
