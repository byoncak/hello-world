import express, { type Express } from "express";
import { summarizeRouter } from "./routes/summarize.js";
import { matchRouter } from "./routes/match.js";
import type { BuildSummaryDeps } from "./digest/build-summary.js";

export interface AppDeps extends BuildSummaryDeps {}

/**
 * Build the express app with explicit dependencies. Tests inject a deterministic
 * summarizer; src/index.ts wires the live (Claude) one. No global state.
 */
export function buildApp(deps: AppDeps): Express {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.get("/healthz", (_req, res) => {
    res.status(200).json({ ok: true, summarizer: deps.summarizer.name });
  });

  app.use(summarizeRouter(deps));
  app.use(matchRouter());

  return app;
}
