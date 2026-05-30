import { describe, it, expect } from "vitest";
import request from "supertest";
import { buildApp } from "../src/app.js";
import { buildCaseSummary } from "../src/digest/build-summary.js";
import { FakeSummarizer } from "../src/digest/fake-summarizer.js";
import { filterBullets } from "../src/digest/filter.js";
import type { SummarizeRequest } from "../src/schema/summarize.js";

/**
 * The hard rule (CLAUDE.md): "internal" notes NEVER reach a client SMS.
 *
 * The FakeSummarizer is deliberately transparent — it echoes every bullet body
 * it receives. So if internal text is ABSENT from the output, the only possible
 * explanation is that the filter dropped it before it reached the summarizer.
 */

const SECRET = "Plan to lowball opposing counsel before mediation";

const baseReq: SummarizeRequest = {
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
};

const deps = {
  summarizer: new FakeSummarizer(),
  defaultFirmContactLine: "Questions? Reply here or call us at (303) 555-0100.",
  defaultOnNoUpdates: "send" as const,
};

describe("internal notes never reach the client", () => {
  it("filter classifies the internal bullet as dropped", () => {
    const { kept, dropped } = filterBullets(baseReq.bullets);
    expect(kept.map((b) => b.category)).toEqual(["filing", "court_event"]);
    expect(dropped).toContainEqual(
      expect.objectContaining({ reason: "category_internal" }),
    );
  });

  it("internal text is absent from the assembled summary (orchestration)", async () => {
    const result = await buildCaseSummary(baseReq, deps);
    expect(result.status).toBe("summarized");
    expect(result.summary_text).not.toContain(SECRET);
    expect(result.summary_text.toLowerCase()).not.toContain("lowball");
    // Client-facing content still made it through.
    expect(result.summary_text).toContain("response to the motion");
    // Audit trail records the withholding.
    expect(result.meta.bullets_kept).toBe(2);
    expect(result.meta.dropped).toHaveLength(1);
    expect(result.meta.dropped[0]?.reason).toBe("category_internal");
  });

  it("internal text is absent from the HTTP response (end-to-end)", async () => {
    const app = buildApp(deps);
    const res = await request(app).post("/summarize").send(baseReq);
    expect(res.status).toBe(200);
    const bodyText = JSON.stringify(res.body);
    // The raw internal line should appear only inside the dropped audit array,
    // never in summary_text.
    expect(res.body.summary_text).not.toContain(SECRET);
    expect(res.body.summary_text).not.toMatch(/internal/i);
    // It is, however, recorded in the audit meta.
    expect(bodyText).toContain(SECRET);
    expect(res.body.meta.dropped[0].reason).toBe("category_internal");
  });

  it("drops a bullet mis-categorized as client-facing but containing privileged language", async () => {
    const sneaky: SummarizeRequest = {
      ...baseReq,
      bullets: [
        "- [2026-05-26] (filing) Our litigation strategy is to delay until discovery closes  -- jdoe",
        "- [2026-05-27] (court_event) Hearing scheduled for July 1  -- jdoe",
      ],
    };
    const result = await buildCaseSummary(sneaky, deps);
    expect(result.summary_text.toLowerCase()).not.toContain("strategy");
    expect(result.summary_text).toContain("Hearing scheduled");
    expect(result.meta.dropped[0]?.reason).toBe("privileged_heuristic");
  });

  it("an all-internal period produces no client-facing content", async () => {
    const allInternal: SummarizeRequest = {
      ...baseReq,
      bullets: [
        `- [2026-05-26] (internal) ${SECRET}  -- jdoe`,
        "- [2026-05-27] (internal) Reminder: draft settlement strategy memo  -- jdoe",
      ],
    };
    const result = await buildCaseSummary(allInternal, deps);
    expect(result.status).toBe("no_updates");
    expect(result.summary_text).not.toContain(SECRET);
    expect(result.summary_text.toLowerCase()).not.toContain("settlement");
    expect(result.meta.bullets_kept).toBe(0);
  });
});
