import express, { type Express, type Request, type Response, type NextFunction } from "express";
import { summarizeRouter } from "./routes/summarize.js";
import { matchRouter } from "./routes/match.js";
import { clientsRouter } from "./routes/clients.js";
import type { BuildSummaryDeps } from "./digest/build-summary.js";

export interface AppDeps extends BuildSummaryDeps {}

/**
 * Build the express app with explicit dependencies. Tests inject a deterministic
 * summarizer; src/index.ts wires the live (Claude) one. No global state.
 */
export function buildApp(deps: AppDeps): Express {
  const app = express();

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS");
    res.header("Access-Control-Allow-Headers", "Content-Type");
    if (_req.method === "OPTIONS") return res.sendStatus(200);
    next();
  });

  app.use(express.json({ limit: "1mb" }));

  app.get("/healthz", (_req, res) => {
    res.status(200).json({ ok: true, summarizer: deps.summarizer.name });
  });

  app.use(summarizeRouter(deps));
  app.use(matchRouter());
  app.use(clientsRouter());

  return app;
}
