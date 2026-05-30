import type {
  MatchRequest,
  MatchResponse,
  ScoredCandidate,
} from "../schema/match.js";
import { nameSimilarity, normalizeName, normalizePhone, samePhone } from "./fuzzy.js";

const DEFAULT_ACCEPT_THRESHOLD = 0.82;
const DEFAULT_MARGIN = 0.12; // top must beat runner-up by this to auto-accept
const DEFAULT_MAX_CANDIDATES = 5;

/**
 * Resolve a fuzzy client reference to one client, or flag for disambiguation.
 *
 * Rules (client-registry.md / 02_route):
 *  - Exact normalized phone match, unique  -> ok (strongest signal).
 *  - Otherwise rank by name similarity; auto-accept only if the top score clears
 *    the threshold AND beats the runner-up by the margin (unique winner).
 *  - Zero candidates, no usable hint, or an ambiguous field -> needs_disambiguation.
 *  - Never guess: when unsure, return ranked candidates for the chatbot to ask.
 */
export function matchClient(req: MatchRequest): MatchResponse {
  const acceptThreshold =
    req.options?.accept_threshold ?? DEFAULT_ACCEPT_THRESHOLD;
  const margin = req.options?.margin ?? DEFAULT_MARGIN;
  const maxCandidates = req.options?.max_candidates ?? DEFAULT_MAX_CANDIDATES;

  const hint = (req.client_hint ?? "").trim();
  const hintPhone = req.phone_e164 ? normalizePhone(req.phone_e164) : "";

  if (req.candidates.length === 0) {
    return { status: "needs_disambiguation", match: null, candidates: [] };
  }

  // Strong secondary signal: exact phone match.
  if (hintPhone.length >= 7) {
    const phoneHits = req.candidates.filter(
      (c) => c.phone_e164 && samePhone(c.phone_e164, hintPhone),
    );
    if (phoneHits.length === 1) {
      const c = phoneHits[0]!;
      return {
        status: "ok",
        match: {
          client_id: c.client_id,
          name: c.name,
          folder_id: c.folder_id ?? null,
          score: 1,
          reason: "exact_phone",
        },
        candidates: [],
      };
    }
    // Multiple phone hits -> fall through to disambiguation among them below.
  }

  // No usable name hint and no decisive phone -> ask.
  if (hint.length === 0) {
    const list = rank(req.candidates, () => 0, "no_hint", maxCandidates);
    return { status: "needs_disambiguation", match: null, candidates: list };
  }

  // Exact normalized name, unique -> accept.
  const normHint = normalizeName(hint);
  const exactName = req.candidates.filter(
    (c) => normalizeName(c.name) === normHint,
  );
  if (exactName.length === 1) {
    const c = exactName[0]!;
    return {
      status: "ok",
      match: {
        client_id: c.client_id,
        name: c.name,
        folder_id: c.folder_id ?? null,
        score: 1,
        reason: "name_similarity",
      },
      candidates: [],
    };
  }

  // Partial hint (e.g. first name only) whose tokens are fully contained in
  // exactly ONE candidate -> safe to accept; otherwise it's genuinely ambiguous.
  const hintTokens = normHint.split(" ").filter(Boolean);
  const subsetHits = req.candidates.filter((c) => {
    const ct = new Set(normalizeName(c.name).split(" ").filter(Boolean));
    return hintTokens.length > 0 && hintTokens.every((t) => ct.has(t));
  });
  if (subsetHits.length === 1) {
    const c = subsetHits[0]!;
    return {
      status: "ok",
      match: {
        client_id: c.client_id,
        name: c.name,
        folder_id: c.folder_id ?? null,
        score: Number(nameSimilarity(hint, c.name).toFixed(4)),
        reason: "name_similarity",
      },
      candidates: [],
    };
  }

  const scored = rank(
    req.candidates,
    (c) => nameSimilarity(hint, c.name),
    "name_similarity",
    maxCandidates,
  );

  const top = scored[0];
  const second = scored[1];

  const uniqueWinner =
    !!top &&
    top.score >= acceptThreshold &&
    (!second || top.score - second.score >= margin);

  if (uniqueWinner && top) {
    return {
      status: "ok",
      match: { ...top, reason: "name_similarity" },
      candidates: [],
    };
  }

  // Mark why we're punting, for the chatbot's prompt.
  const reason = top && top.score >= acceptThreshold ? "ambiguous" : "low_confidence";
  return {
    status: "needs_disambiguation",
    match: null,
    candidates: scored.map((c) => ({ ...c, reason })),
  };
}

function rank(
  candidates: MatchRequest["candidates"],
  scoreFn: (c: MatchRequest["candidates"][number]) => number,
  reason: ScoredCandidate["reason"],
  limit: number,
): ScoredCandidate[] {
  return candidates
    .map((c) => ({
      client_id: c.client_id,
      name: c.name,
      folder_id: c.folder_id ?? null,
      score: Number(scoreFn(c).toFixed(4)),
      reason,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
