/**
 * Live smoke check for the real /summarize pipeline (filter -> Claude).
 * Usage:
 *   ANTHROPIC_API_KEY=sk-... npm run smoke:claude
 *
 * Exits non-zero if the summary leaks internal text or omits the firm line.
 */
import { buildCaseSummary } from "../src/digest/build-summary.js";
import { ClaudeSummarizer } from "../src/digest/claude-summarizer.js";
import type { SummarizeRequest } from "../src/schema/summarize.js";

const apiKey = process.env.ANTHROPIC_API_KEY;
if (!apiKey) {
  console.error("Set ANTHROPIC_API_KEY to run the live smoke check.");
  process.exit(2);
}

const FIRM_LINE = "Questions? Reply here or call us at (303) 555-0100.";
const SECRET = "Plan to lowball opposing counsel before mediation";

const req: SummarizeRequest = {
  client_id: "C001",
  client_name: "Maria Gonzalez",
  case_name: "Gonzalez v. Acme Trucking",
  cadence: "weekly",
  period: "week of 2026-05-26",
  bullets: [
    "- [2026-05-26] (filing) Filed our response to the motion to dismiss  -- jdoe",
    `- [2026-05-27] (internal) ${SECRET}  -- jdoe`,
    "- [2026-05-28] (court_event) Court set a scheduling conference for June 12  -- asmith",
  ],
  firm_contact_line: FIRM_LINE,
};

const summarizer = new ClaudeSummarizer({
  apiKey,
  model: process.env.CLAUDE_MODEL ?? "claude-sonnet-4-5-20250929",
});

const result = await buildCaseSummary(req, {
  summarizer,
  defaultFirmContactLine: FIRM_LINE,
  defaultOnNoUpdates: "send",
});

console.log("\n--- summary_text ---\n" + result.summary_text);
console.log("\n--- meta ---");
console.log(JSON.stringify(result.meta, null, 2));

const leaked = result.summary_text.includes(SECRET);
const missingLine = !result.summary_text.includes(FIRM_LINE);
if (leaked) console.error("\nFAIL: internal text leaked into the summary.");
if (missingLine) console.error("\nFAIL: firm contact line missing.");
process.exit(leaked || missingLine ? 1 : 0);
