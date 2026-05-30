import { z } from "zod";

/**
 * Contract for POST /match (Stage 2: Route) — the optional fuzzy matcher n8n
 * calls when Sheet-only matching is too uncertain.
 * @see stages/02_route/CONTEXT.md, shared/client-registry.md
 *
 * n8n passes the candidate rows it read from the "clients" tab; the backend
 * decides confidently-one-match vs. needs-disambiguation. The backend does NOT
 * read the Sheet itself (n8n owns that I/O).
 */

/** A candidate client row supplied by the caller (subset of the clients tab). */
export const MatchCandidate = z.object({
  client_id: z.string().min(1),
  name: z.string().min(1),
  phone_e164: z.string().nullable().optional(),
  folder_id: z.string().nullable().optional(),
  active: z.boolean().optional(),
});
export type MatchCandidate = z.infer<typeof MatchCandidate>;

export const MatchRequest = z.object({
  /** The client reference from intake (col B target); may be null/empty. */
  client_hint: z.string().nullable().default(null),
  /** Strong secondary signal if the staffer included a phone. */
  phone_e164: z.string().nullable().optional(),
  /** Candidate rows from the clients tab. */
  candidates: z.array(MatchCandidate),
  /** Optional tuning overrides. */
  options: z
    .object({
      accept_threshold: z.number().min(0).max(1).optional(),
      margin: z.number().min(0).max(1).optional(),
      max_candidates: z.number().int().positive().optional(),
    })
    .optional(),
});
export type MatchRequest = z.infer<typeof MatchRequest>;

export const MatchReason = z.enum([
  "exact_phone",
  "name_similarity",
  "low_confidence",
  "ambiguous",
  "no_hint",
]);
export type MatchReason = z.infer<typeof MatchReason>;

export const ScoredCandidate = z.object({
  client_id: z.string(),
  name: z.string(),
  folder_id: z.string().nullable().optional(),
  score: z.number(),
  reason: MatchReason,
});
export type ScoredCandidate = z.infer<typeof ScoredCandidate>;

export const MatchResponse = z.object({
  status: z.enum(["ok", "needs_disambiguation"]),
  /** Present only when status === "ok". */
  match: ScoredCandidate.nullable(),
  /** Ranked shortlist the chatbot can present when disambiguation is needed. */
  candidates: z.array(ScoredCandidate),
});
export type MatchResponse = z.infer<typeof MatchResponse>;
