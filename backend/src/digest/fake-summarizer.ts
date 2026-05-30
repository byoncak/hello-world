import type { Summarizer, SummarizerInput } from "./summarizer.js";

/**
 * Deterministic, no-network summarizer for tests and offline dev.
 *
 * It is intentionally "transparent": it echoes the body of every bullet it
 * receives into the output. That makes it a strong test oracle for the
 * never-leak rule — if an internal/privileged bullet ever appears in this
 * summarizer's output, it can only be because the filter failed to drop it
 * upstream. So a test asserting the internal text is ABSENT proves the filter
 * removed it before summarization.
 */
export class FakeSummarizer implements Summarizer {
  readonly name = "fake";

  async summarize(input: SummarizerInput): Promise<string> {
    const caseName = input.caseName ?? "your case";
    const happenings = input.bullets.map((b) => b.body).join(" ");
    const body = happenings.length > 0 ? happenings : "No specific items to report.";
    return [
      `Hi ${input.firstName}, here's your ${input.cadenceLabel} update on ${caseName}:`,
      body,
      input.firmContactLine,
    ].join(" ");
  }
}
