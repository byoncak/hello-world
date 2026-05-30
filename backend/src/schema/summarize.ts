import { z } from "zod";

/**
 * Request/response contract for POST /summarize (Stage 4: Digest).
 * @see stages/04_digest/CONTEXT.md
 *
 * Input is the doc-format bullet strings n8n read out of the client's Updates
 * doc. Per CLAUDE.md the caller is expected to have already excluded "internal"
 * bullets and windowed to "since last_contacted"; this endpoint still applies
 * its own defensive drop so internal/privileged text can never leak.
 */

/** Cadence the digest runs on (paused clients are never summarized). */
export const Cadence = z.enum(["weekly", "biweekly"]);
export type Cadence = z.infer<typeof Cadence>;

/** What to do when no client-facing bullets remain this period. */
export const NoUpdatesBehavior = z.enum(["send", "skip"]);
export type NoUpdatesBehavior = z.infer<typeof NoUpdatesBehavior>;

export const SummarizeRequest = z.object({
  /** Stable client key, e.g. "C001" (clients tab col A). */
  client_id: z.string().min(1),
  /** Client display name; the first token is used as [First Name]. */
  client_name: z.string().min(1),
  /** Case name for the template, or null -> "your case". */
  case_name: z.string().min(1).nullable().default(null),
  /** Client cadence (clients tab col E), drives the weekly|bi-weekly label. */
  cadence: Cadence,
  /** Human-readable period label for the summary/audit, e.g. "week of May 26". */
  period: z.string().min(1),
  /**
   * Raw bullet lines from the Updates doc, in the 03_capture format:
   *   - [YYYY-MM-DD] (category) note_body  -- captured_by
   * Already windowed to "since last_contacted" by the caller.
   */
  bullets: z.array(z.string()),
  /** Optional per-call override of the firm contact line (else server config). */
  firm_contact_line: z.string().min(1).optional(),
  /** Optional per-call override of the no-updates behavior (else server config). */
  on_no_updates: NoUpdatesBehavior.optional(),
});
export type SummarizeRequest = z.infer<typeof SummarizeRequest>;

/** Outcome of a digest run, mirrors the case-summary.md fields plus audit meta. */
export const SummarizeStatus = z.enum(["summarized", "no_updates", "skipped"]);
export type SummarizeStatus = z.infer<typeof SummarizeStatus>;

/** One audit record explaining why a bullet was withheld from the client. */
export const DroppedBullet = z.object({
  raw: z.string(),
  reason: z.enum(["category_internal", "privileged_heuristic", "unparseable"]),
});
export type DroppedBullet = z.infer<typeof DroppedBullet>;

export const SummarizeResponse = z.object({
  client_id: z.string(),
  period: z.string(),
  status: SummarizeStatus,
  /** The SMS body. Empty string when status === "skipped". */
  summary_text: z.string(),
  meta: z.object({
    bullets_received: z.number().int().nonnegative(),
    bullets_kept: z.number().int().nonnegative(),
    /** Audit trail of everything withheld (the never-leak record). */
    dropped: z.array(DroppedBullet),
    /** Which summarizer produced the text (e.g. "claude", "fake"). */
    summarizer: z.string(),
  }),
});
export type SummarizeResponse = z.infer<typeof SummarizeResponse>;
