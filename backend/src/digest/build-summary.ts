import type {
  SummarizeRequest,
  SummarizeResponse,
  NoUpdatesBehavior,
} from "../schema/summarize.js";
import { filterBullets, type FilterOptions } from "./filter.js";
import {
  type Summarizer,
  cadenceLabel,
  firstNameOf,
} from "./summarizer.js";

export interface BuildSummaryDeps {
  summarizer: Summarizer;
  defaultFirmContactLine: string;
  defaultOnNoUpdates: NoUpdatesBehavior;
  filterOptions?: FilterOptions;
}

/**
 * Stage 4 core orchestration.
 *
 *   parse + filter (never-leak)  ->  summarize (client-facing only)  ->  assemble
 *
 * Returns the case-summary shape (client_id, period, summary_text) plus an audit
 * meta block recording everything that was withheld.
 */
export async function buildCaseSummary(
  req: SummarizeRequest,
  deps: BuildSummaryDeps,
): Promise<SummarizeResponse> {
  const firmContactLine = req.firm_contact_line ?? deps.defaultFirmContactLine;
  const onNoUpdates = req.on_no_updates ?? deps.defaultOnNoUpdates;

  const { kept, dropped } = filterBullets(req.bullets, deps.filterOptions ?? {});

  const meta = {
    bullets_received: req.bullets.length,
    bullets_kept: kept.length,
    dropped,
    summarizer: deps.summarizer.name,
  };

  // No client-facing material this period.
  if (kept.length === 0) {
    if (onNoUpdates === "skip") {
      return {
        client_id: req.client_id,
        period: req.period,
        status: "skipped",
        summary_text: "",
        meta: { ...meta, summarizer: deps.summarizer.name },
      };
    }
    // Honest "no material updates" message — assembled deterministically (there
    // is nothing to summarize), still closing with the firm contact line.
    const firstName = firstNameOf(req.client_name);
    const label = cadenceLabel(req.cadence);
    const summary_text =
      `Hi ${firstName}, quick ${label} update on your case: ` +
      `there were no material developments this period. ` +
      `We'll reach out as soon as there's news. ${firmContactLine}`;
    return {
      client_id: req.client_id,
      period: req.period,
      status: "no_updates",
      summary_text,
      meta,
    };
  }

  const summary_text = await deps.summarizer.summarize({
    firstName: firstNameOf(req.client_name),
    caseName: req.case_name,
    cadenceLabel: cadenceLabel(req.cadence),
    bullets: kept,
    firmContactLine,
  });

  return {
    client_id: req.client_id,
    period: req.period,
    status: "summarized",
    summary_text,
    meta,
  };
}
