import { describe, it, expect } from "vitest";
import { ClaudeSummarizer } from "../src/digest/claude-summarizer.js";
import type { KeptBullet } from "../src/digest/filter.js";

/**
 * LIVE integration test for the real Claude summarizer.
 *
 * Skipped automatically unless ANTHROPIC_API_KEY is set, so the default suite
 * stays hermetic and free. Run it with:
 *   ANTHROPIC_API_KEY=sk-... npm test
 *
 * It feeds ONLY client-facing bullets (the filter has already run in the real
 * pipeline) and asserts the model output honors the voice contract.
 */

const hasKey = Boolean(process.env.ANTHROPIC_API_KEY);
const FIRM_LINE = "Questions? Reply here or call us at (303) 555-0100.";

const bullets: KeptBullet[] = [
  {
    date: "2026-05-26",
    category: "filing",
    body: "Filed our response to the motion to dismiss",
    capturedBy: "jdoe",
    raw: "- [2026-05-26] (filing) Filed our response to the motion to dismiss  -- jdoe",
  },
  {
    date: "2026-05-28",
    category: "court_event",
    body: "Court set a scheduling conference for June 12",
    capturedBy: "asmith",
    raw: "- [2026-05-28] (court_event) Court set a scheduling conference for June 12  -- asmith",
  },
];

describe.skipIf(!hasKey)("ClaudeSummarizer (live)", () => {
  it("produces a client-friendly SMS that closes with the firm line", async () => {
    const summarizer = new ClaudeSummarizer({
      apiKey: process.env.ANTHROPIC_API_KEY!,
      model: process.env.CLAUDE_MODEL ?? "claude-sonnet-4-5-20250929",
    });

    const text = await summarizer.summarize({
      firstName: "Maria",
      caseName: "Gonzalez v. Acme Trucking",
      cadenceLabel: "weekly",
      bullets,
      firmContactLine: FIRM_LINE,
    });

    expect(text.length).toBeGreaterThan(0);
    expect(text).toContain(FIRM_LINE);
    expect(text).toMatch(/Maria/);
    // No legalese / privilege leakage.
    expect(text.toLowerCase()).not.toMatch(/privileged|work product|attorney-client/);
  }, 30_000);
});

if (!hasKey) {
  describe("ClaudeSummarizer (live)", () => {
    it.skip("skipped: set ANTHROPIC_API_KEY to run the live check", () => {});
  });
}
