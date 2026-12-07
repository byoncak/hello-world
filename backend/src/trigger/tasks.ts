import { idempotencyKeys, logger, schedules, task } from "@trigger.dev/sdk";
import type { NewClientBody } from "../schema/client.js";
import { provisionClient } from "../stages/provision.js";
import { captureNote, type CaptureInput } from "../stages/capture.js";
import { dispatchClient, planDigest } from "../stages/dispatch.js";
import { dispatchDeps, FIRM_TIME_ZONE, firmToday, googleDeps } from "./deps.js";

/** Stage 00. One at a time, so two new clients can't get the same client_id. */
export const provisionClientTask = task({
  id: "provision-client",
  concurrency: { total: 1 },
  retry: { maxAttempts: 3 },
  run: async (payload: NewClientBody) => provisionClient(payload, googleDeps()),
});

/** Stages 02 + 03. */
export const captureNoteTask = task({
  id: "capture-note",
  retry: { maxAttempts: 3 },
  run: async (payload: CaptureInput) =>
    captureNote(payload, { ...googleDeps(), today: firmToday }),
});

/** Stages 04 + 05 for one client. */
export const dispatchClientTask = task({
  id: "dispatch-client",
  retry: { maxAttempts: 3 },
  run: async (payload: { client_id: string; period: string }) => {
    const result = await dispatchClient(payload, dispatchDeps());
    if (result.status === "needs_review") {
      logger.error("A send for this period has an unknown outcome; not resending", { ...result });
    }
    return result;
  },
});

/** Mondays 9:00 firm time. @see _config/schedule-rules.md */
export const weeklyDigestTask = schedules.task({
  id: "weekly-digest",
  cron: { pattern: "0 9 * * 1", timezone: FIRM_TIME_ZONE },
  run: async () => {
    const plan = await planDigest(dispatchDeps());
    logger.info(`${plan.length} client(s) due`, { plan });
    if (plan.length === 0) return { due: 0 };

    const items = await Promise.all(
      plan.map(async (p) => ({
        payload: p,
        options: {
          idempotencyKey: await idempotencyKeys.create(`dispatch-${p.client_id}-${p.period}`, {
            scope: "global",
          }),
        },
      })),
    );
    await dispatchClientTask.batchTrigger(items);
    return { due: plan.length };
  },
});
