import Anthropic from "@anthropic-ai/sdk";
import type { Summarizer, SummarizerInput } from "./summarizer.js";

/**
 * Default placeholder summarizer, backed by Claude. Provider-agnostic callers
 * depend only on the Summarizer interface, so this can be swapped for another
 * model without touching the route or the filter.
 *
 * The voice rules (_config/voice.md) and template
 * (stages/04_digest/references/summary-template.md) are encoded in the system
 * prompt below. The model receives ONLY already-filtered, client-facing bullets.
 */

const SYSTEM_PROMPT = `You write a short SMS update for a law-firm client. The reader is the CLIENT, not a lawyer.

Rules:
- Plain language. No legalese, no Latin, no internal jargon.
- Reassuring and factual: state what happened and what's next.
- Never invent progress. Only use the bullets provided.
- No confidential strategy, privileged analysis, or any other client's info.
- Length: 2-4 short, SMS-friendly sentences.
- Always end with the exact firm contact line you are given.

Template to follow:
"Hi [First Name], here's your [weekly|bi-weekly] update on [Case Name]: [1-3 sentences on what happened, from the bullets only]. [1 sentence on what's next or what we need from you, if anything]. [firm contact line]"

Keep it under ~320 characters where possible. Output ONLY the SMS text — no preamble, no quotes, no notes.`;

export interface ClaudeSummarizerOptions {
  apiKey: string;
  model: string;
  client?: Anthropic; // injectable for testing
}

export class ClaudeSummarizer implements Summarizer {
  readonly name = "claude";
  private readonly client: Anthropic;
  private readonly model: string;

  constructor(opts: ClaudeSummarizerOptions) {
    this.model = opts.model;
    this.client = opts.client ?? new Anthropic({ apiKey: opts.apiKey });
  }

  async summarize(input: SummarizerInput): Promise<string> {
    const caseName = input.caseName ?? "your case";
    const bulletLines = input.bullets
      .map((b) => `- (${b.category}) ${b.body}`)
      .join("\n");

    const userMessage = [
      `First name: ${input.firstName}`,
      `Cadence label: ${input.cadenceLabel}`,
      `Case name: ${caseName}`,
      `Firm contact line (use verbatim to close): ${input.firmContactLine}`,
      ``,
      `Client-facing bullets for this period:`,
      bulletLines,
    ].join("\n");

    const res = await this.client.messages.create({
      model: this.model,
      max_tokens: 400,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userMessage }],
    });

    const text = res.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("")
      .trim();

    if (text.length === 0) {
      throw new Error("Claude returned an empty summary");
    }

    // Defensive cleanup: models sometimes wrap the SMS in quotes.
    let out = text.replace(/^["'\u201c\u201d]+|["'\u201c\u201d]+$/g, "").trim();

    // voice.md requires every SMS to close with the firm contact line. If the
    // model dropped it, append it so the contract is never violated.
    if (!out.includes(input.firmContactLine)) {
      out = `${out} ${input.firmContactLine}`.trim();
    }
    return out;
  }
}
