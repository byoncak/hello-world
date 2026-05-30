import { Router, type Request, type Response } from "express";
import { MatchRequest } from "../schema/match.js";
import { matchClient } from "../match/match.js";

/**
 * POST /match — Stage 2 (Route) fuzzy client matcher.
 * Stateless: the caller supplies candidate rows; we score and decide.
 */
export function matchRouter(): Router {
  const router = Router();

  router.post("/match", (req: Request, res: Response) => {
    const parsed = MatchRequest.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: "invalid_request", issues: parsed.error.issues });
    }
    return res.status(200).json(matchClient(parsed.data));
  });

  return router;
}
