import { describe, it, expect } from "vitest";
import { matchClient } from "../src/match/match.js";
import type { MatchRequest } from "../src/schema/match.js";

const clients = [
  { client_id: "C001", name: "Maria Gonzalez", phone_e164: "+13035550001", folder_id: "F1" },
  { client_id: "C002", name: "John Smith", phone_e164: "+13035550002", folder_id: "F2" },
  { client_id: "C003", name: "Jon Smyth", phone_e164: "+13035550003", folder_id: "F3" },
];

function req(partial: Partial<MatchRequest>): MatchRequest {
  return { client_hint: null, candidates: clients, ...partial } as MatchRequest;
}

describe("matchClient", () => {
  it("matches a clean unique name with high confidence", () => {
    const r = matchClient(req({ client_hint: "Maria Gonzalez" }));
    expect(r.status).toBe("ok");
    expect(r.match?.client_id).toBe("C001");
    expect(r.match?.reason).toBe("name_similarity");
  });

  it("matches on a typo", () => {
    const r = matchClient(req({ client_hint: "Maria Gonzales" }));
    expect(r.status).toBe("ok");
    expect(r.match?.client_id).toBe("C001");
  });

  it("uses exact phone as a decisive signal", () => {
    const r = matchClient(req({ client_hint: "totally wrong name", phone_e164: "(303) 555-0002" }));
    expect(r.status).toBe("ok");
    expect(r.match?.client_id).toBe("C002");
    expect(r.match?.reason).toBe("exact_phone");
  });

  it("flags ambiguity between similar names", () => {
    const r = matchClient(req({ client_hint: "Jon Smith" }));
    expect(r.status).toBe("needs_disambiguation");
    // Both John Smith and Jon Smyth should surface as candidates.
    const ids = r.candidates.map((c) => c.client_id);
    expect(ids).toContain("C002");
    expect(ids).toContain("C003");
  });

  it("returns candidates with no hint", () => {
    const r = matchClient(req({ client_hint: null }));
    expect(r.status).toBe("needs_disambiguation");
    expect(r.candidates).toHaveLength(3);
    expect(r.candidates[0]?.reason).toBe("no_hint");
  });

  it("needs_disambiguation when nothing is close", () => {
    const r = matchClient(req({ client_hint: "Zebediah Quoxxle" }));
    expect(r.status).toBe("needs_disambiguation");
    expect(r.candidates[0]?.reason).toBe("low_confidence");
  });

  it("handles an empty candidate list", () => {
    const r = matchClient(req({ client_hint: "Maria", candidates: [] }));
    expect(r.status).toBe("needs_disambiguation");
    expect(r.candidates).toHaveLength(0);
  });

  it("matches a first-name-only hint when unambiguous", () => {
    const r = matchClient(req({ client_hint: "Maria" }));
    expect(r.status).toBe("ok");
    expect(r.match?.client_id).toBe("C001");
  });
});
