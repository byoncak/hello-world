import { describe, it, expect } from "vitest";
import { filterBullets } from "../src/digest/filter.js";

describe("filterBullets", () => {
  it("keeps client-facing categories", () => {
    const { kept } = filterBullets([
      "- [2026-05-26] (filing) A  -- u",
      "- [2026-05-26] (court_event) B  -- u",
      "- [2026-05-26] (client_contact) C  -- u",
      "- [2026-05-26] (other) D  -- u",
    ]);
    expect(kept).toHaveLength(4);
  });

  it("drops internal as category_internal", () => {
    const { dropped } = filterBullets(["- [2026-05-26] (internal) secret  -- u"]);
    expect(dropped[0]?.reason).toBe("category_internal");
  });

  it("drops unparseable lines defensively", () => {
    const { kept, dropped } = filterBullets(["not a bullet at all"]);
    expect(kept).toHaveLength(0);
    expect(dropped[0]?.reason).toBe("unparseable");
  });

  it("drops privileged language even in a client-facing category", () => {
    const { dropped } = filterBullets([
      "- [2026-05-26] (client_contact) Discussed work product with the team  -- u",
    ]);
    expect(dropped[0]?.reason).toBe("privileged_heuristic");
  });

  it("honors a custom privilege pattern set", () => {
    const { kept, dropped } = filterBullets(
      ["- [2026-05-26] (filing) Filed the secret-sauce brief  -- u"],
      { privilegePatterns: [/secret-sauce/i] },
    );
    expect(kept).toHaveLength(0);
    expect(dropped[0]?.reason).toBe("privileged_heuristic");
  });

  it("does NOT drop benign uses of 'strategy' or 'internal' (tightened heuristic)", () => {
    const { kept } = filterBullets([
      "- [2026-05-26] (client_contact) Discussed scheduling strategy with you  -- u",
      "- [2026-05-26] (court_event) Referred to internal medicine for the IME  -- u",
    ]);
    expect(kept).toHaveLength(2);
  });

  it("still drops explicit legal-privilege markers", () => {
    const samples = [
      "- [2026-05-26] (filing) Our litigation strategy is to delay  -- u",
      "- [2026-05-26] (client_contact) attorney-client call re: liability  -- u",
      "- [2026-05-26] (other) work product memo attached  -- u",
      "- [2026-05-26] (filing) Settlement authority capped at 50k  -- u",
      "- [2026-05-26] (other) internal note: do not send to client  -- u",
    ];
    const { kept, dropped } = filterBullets(samples);
    expect(kept).toHaveLength(0);
    expect(dropped.every((d) => d.reason === "privileged_heuristic")).toBe(true);
  });
});
