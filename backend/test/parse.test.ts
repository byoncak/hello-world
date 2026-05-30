import { describe, it, expect } from "vitest";
import { parseBullet } from "../src/bullets/parse.js";

describe("parseBullet", () => {
  it("parses a well-formed bullet with author", () => {
    const r = parseBullet(
      "- [2026-05-26] (filing) Filed response to motion  -- jdoe",
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toEqual({
        date: "2026-05-26",
        category: "filing",
        body: "Filed response to motion",
        capturedBy: "jdoe",
      });
    }
  });

  it("parses a bullet without an author", () => {
    const r = parseBullet("- [2026-05-26] (other) Misc update");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.capturedBy).toBeNull();
  });

  it("is case-insensitive on the category token", () => {
    const r = parseBullet("- [2026-05-26] (Internal) secret  -- jdoe");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.category).toBe("internal");
  });

  it("rejects unknown categories", () => {
    expect(parseBullet("- [2026-05-26] (random) hello  -- jdoe").ok).toBe(false);
  });

  it("rejects malformed lines", () => {
    expect(parseBullet("just some free text").ok).toBe(false);
    expect(parseBullet("- (filing) no date here").ok).toBe(false);
    expect(parseBullet("- [2026-05-26] (filing)   -- jdoe").ok).toBe(false); // empty body
  });
});
