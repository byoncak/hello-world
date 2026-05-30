import type { KeptBullet } from "./filter.js";

/**
 * Plug-and-play summarization. The live endpoint uses the Claude implementation
 * by default; tests inject a deterministic fake. Swap providers by implementing
 * this interface and wiring it in src/index.ts (or via the SUMMARIZER env var).
 */

export interface SummarizerInput {
  firstName: string;
  /** Case name, or null -> the summarizer should say "your case". */
  caseName: string | null;
  /** Display label for the cadence, e.g. "weekly" or "bi-weekly". */
  cadenceLabel: string;
  /** Only client-facing bullets reach here; internal/privileged already dropped. */
  bullets: KeptBullet[];
  /** Firm contact line to close the SMS, per _config/voice.md. */
  firmContactLine: string;
}

export interface Summarizer {
  /** Identifier recorded in the response meta (e.g. "claude", "fake"). */
  readonly name: string;
  /** Produce the 2-4 sentence client-facing SMS body. */
  summarize(input: SummarizerInput): Promise<string>;
}

/** Map the stored cadence enum to the human label used in the SMS template. */
export function cadenceLabel(cadence: "weekly" | "biweekly"): string {
  return cadence === "biweekly" ? "bi-weekly" : "weekly";
}

/** First token of a display name, used as [First Name] in the template. */
export function firstNameOf(clientName: string): string {
  const first = clientName.trim().split(/\s+/)[0];
  return first && first.length > 0 ? first : clientName.trim();
}
