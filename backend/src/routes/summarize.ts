import { Router, type Request, type Response } from "express";
import { SummarizeRequest } from "../schema/summarize.js";
import { buildCaseSummary, type BuildSummaryDeps } from "../digest/build-summary.js";

/**
 * POST /summarize — Stage 4 (Digest), the firm's one "smart" endpoint.
 * Validates the request with zod, then runs the filter + summarize pipeline.
 */
export function summarizeRouter(deps: BuildSummaryDeps): Router {
  const router = Router();

  router.post("/summarize", async (req: Request, res: Response) => {
    const parsed = SummarizeRequest.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "invalid_request",
        issues: parsed.error.issues,
      });
    }

    try {
      const result = await buildCaseSummary(parsed.data, deps);
      return res.status(200).json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "unknown error";
      // The pipeline failed (e.g. the model call). Nothing was sent; n8n can
      // log a skip/failure. Never partially emit summary text on error.
      return res.status(502).json({ error: "summarization_failed", message });
    }
  });

  return router;
}
