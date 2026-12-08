import { concurrencyLimit, idempotencyKeys, logger, schedules, task } from "@trigger.dev/sdk";
import type { NewClientBody } from "../schema/client.js";
import { provisionClient } from "../stages/provision.js";
import { captureNote, type CaptureInput } from "../stages/capture.js";
import { dispatchClient, planDigest } from "../stages/dispatch.js";
import { registerFromFolder, watchClientFolders } from "../stages/folder-intake.js";
import {
  dispatchDeps,
  driveWebhookUrl,
  FIRM_TIME_ZONE,
  firmToday,
  folderWatchSince,
  googleDeps,
} from "./deps.js";

/**
 * Every task that adds a client row holds this, so two new clients can never
 * get the same client_id.
 */
const clientRows = concurrencyLimit({ name: "client-rows", total: 1 });

/** Stage 00 from the front end: makes the folder, doc and row itself. */
export const provisionClientTask = task({
  id: "provision-client",
  concurrency: clientRows,
  retry: { maxAttempts: 3 },
  run: async (payload: NewClientBody) => provisionClient(payload, googleDeps()),
});

/** First check 5 minutes after the Updates doc appears; then every 10 minutes. */
const FIRST_INFO_CHECK = "5m";
const NEXT_INFO_CHECK = "10m";

async function scheduleInfoCheck(folderId: string, attempt: number) {
  await checkClientInfoTask.trigger(
    { folder_id: folderId, attempt },
    {
      delay: attempt === 1 ? FIRST_INFO_CHECK : NEXT_INFO_CHECK,
      // One check per folder per attempt number, however often this is called.
      idempotencyKey: await idempotencyKeys.create(`client-info-${folderId}-${attempt}`, {
        scope: "global",
      }),
    },
  );
}

/** Only one folder scan at a time, so two can't both add an Updates doc to one folder. */
const folderScans = concurrencyLimit({ name: "folder-scans", total: 1 });

/** A folder this young may still be getting its doc from provision-client. */
const MIN_FOLDER_AGE_MS = 45_000;

async function scanFolders() {
  const res = await watchClientFolders(googleDeps(), {
    now: new Date(),
    createdAfter: folderWatchSince(),
    minAgeMs: MIN_FOLDER_AGE_MS,
  });
  if (res.docsCreated.length) logger.info("Created Updates docs", { folders: res.docsCreated });
  // Attempt 1 is idempotent, so a folder whose check chain already started is a no-op.
  for (const folderId of res.pending) await scheduleInfoCheck(folderId, 1);
  if (res.tooYoung.length) {
    // Come back once they are old enough. One follow-up per minute, however many ask.
    const minute = Math.floor(Date.now() / 60_000);
    await scanClientFoldersTask.trigger(
      { source: "retry" },
      {
        delay: "1m",
        idempotencyKey: await idempotencyKeys.create(`folder-scan-retry-${minute}`, { scope: "global" }),
      },
    );
  }
  return res;
}

/**
 * Stage 00 from Drive, part 1: find client folders staff made by hand, give
 * each an Updates doc, and start its info checks. Started by the Apps Script
 * web app (setup/drive-webhook.gs) as soon as Drive reports a change in
 * Injury Cases.
 */
export const scanClientFoldersTask = task({
  id: "scan-client-folders",
  concurrency: folderScans,
  retry: { maxAttempts: 3 },
  /** source is only for the run history: "drive", "retry" or "manual". */
  run: async (_payload: { source?: string }) => scanFolders(),
});

/** Safety net in case Drive drops a notification: one scan a night. */
export const nightlyFolderSweepTask = schedules.task({
  id: "nightly-folder-sweep",
  cron: { pattern: "0 2 * * *", timezone: FIRM_TIME_ZONE, window: "30m" },
  concurrency: folderScans,
  run: async () => scanFolders(),
});

/**
 * Keeps Drive's subscription on the Injury Cases folder alive. Drive ends each
 * one after a day, so a new one is made every 12 hours; they overlap, and the
 * extra notifications are harmless. Run it by hand once after setting
 * DRIVE_WEBHOOK_URL, to start the first subscription.
 */
export const renewDriveWatchTask = schedules.task({
  id: "renew-drive-watch",
  cron: { pattern: "7 */12 * * *", timezone: FIRM_TIME_ZONE, window: "10m" },
  retry: { maxAttempts: 5 },
  run: async () => {
    const address = driveWebhookUrl();
    if (!address) {
      logger.warn("DRIVE_WEBHOOK_URL is not set: new folders are only picked up by the nightly sweep.");
      return { watching: false };
    }
    const channel = await googleDeps().folderWatch.watch(address, 24 * 3_600_000);
    logger.info("Drive will notify on changes in Injury Cases", channel);
    return { watching: true, ...channel };
  },
});

/**
 * Stage 00 from Drive, part 2: once Email and Phone are in the Updates doc,
 * add the Sheet row (paused, inactive). Until then, check again in 10 minutes.
 */
export const checkClientInfoTask = task({
  id: "check-client-info",
  concurrency: clientRows,
  retry: { maxAttempts: 3 },
  run: async (payload: { folder_id: string; attempt: number }) => {
    let res;
    try {
      res = await registerFromFolder(payload.folder_id, googleDeps());
    } catch (err) {
      // Keep the chain alive even if every retry of this run fails. The key makes
      // this a no-op on retries, and registration is a no-op once the row exists.
      await scheduleInfoCheck(payload.folder_id, payload.attempt + 1);
      throw err;
    }
    switch (res.status) {
      case "incomplete":
        logger.info(`Still missing: ${res.missing.join(", ")}; checking again in ${NEXT_INFO_CHECK}`);
        await scheduleInfoCheck(payload.folder_id, payload.attempt + 1);
        break;
      case "duplicate_phone":
        logger.error(
          `This phone number is already on ${res.other_client_id}'s row. ` +
            "Fix the Updates doc or the Sheet; checks for this folder have stopped.",
          { folder_id: payload.folder_id },
        );
        break;
      case "registered":
        logger.info(`Added ${res.client.client_id}; waiting on the client's opt-in`, { client: res.client });
        break;
    }
    return res;
  },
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
