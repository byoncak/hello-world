import type { NoUpdatesBehavior } from "./schema/summarize.js";
import type { Summarizer } from "./digest/summarizer.js";
import { ClaudeSummarizer } from "./digest/claude-summarizer.js";
import { FakeSummarizer } from "./digest/fake-summarizer.js";

export interface ServerConfig {
  port: number;
  firmContactLine: string;
  onNoUpdates: NoUpdatesBehavior;
  summarizer: Summarizer;
}

/** Build the live config from environment variables. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const port = Number(env.PORT ?? 8080);
  const firmContactLine =
    env.FIRM_CONTACT_LINE ?? "Questions? Reply here or call our office.";
  const onNoUpdates: NoUpdatesBehavior =
    env.ON_NO_UPDATES === "skip" ? "skip" : "send";

  const summarizer = buildSummarizer(env);

  return { port, firmContactLine, onNoUpdates, summarizer };
}

function buildSummarizer(env: NodeJS.ProcessEnv): Summarizer {
  const which = (env.SUMMARIZER ?? "claude").toLowerCase();
  if (which === "fake") return new FakeSummarizer();

  if (which === "claude") {
    const apiKey = env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error(
        "ANTHROPIC_API_KEY is required when SUMMARIZER=claude. " +
          "Set it, or use SUMMARIZER=fake for offline runs.",
      );
    }
    const model = env.CLAUDE_MODEL ?? "claude-sonnet-4-5-20250929";
    return new ClaudeSummarizer({ apiKey, model });
  }

  throw new Error(`Unknown SUMMARIZER "${which}" (expected "claude" or "fake")`);
}
