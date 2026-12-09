import { concurrencyLimit, idempotencyKeys, logger, schedules, task } from "@trigger.dev/sdk";
import type { NewClientBody } from "../schema/client.js";
import { provisionClient } from "../stages/provision.js";
import { captureNote, type CaptureInput } from "../stages/capture.js";
import { dispatchClient, planDigest } from "../stages/dispatch.js";
import {
  infoReminderText,
  planNextInfoCheck,
  registerFromFolder,
  watchClientFolders,
  type InfoCheckState,
} from "../stages/folder-intake.js";
import {
  dispatchDeps,
  driveWebhookUrl,
  FIRM_TIME_ZONE,
  firmToday,
  folderWatchSince,
  googleDeps,
  reminderAfterMs,
  staffNotifier,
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

type InfoCheckPayload = { folder_id: string; attempt: number } & Partial<InfoCheckState>;

/**
 * Starts a folder's info checks: the first 5 minutes after its Updates doc
 * appears. The scan calls this for every waiting folder on every run, so the
 * key keeps it to one chain per folder; its long TTL stops a second chain
 * starting after the default 30 days.
 */
async function startInfoChecks(folderId: string) {
  const payload: InfoCheckPayload = { folder_id: folderId, attempt: 1, started_at: new Date().toISOString() };
  await checkClientInfoTask.trigger(payload, {
    delay: "5m",
    idempotencyKey: await idempotencyKeys.create(`client-info-${folderId}-1`, { scope: "global" }),
    idempotencyKeyTTL: "365d",
  });
}

/** The next check in a folder's chain. The key makes this a no-op when a retry repeats it. */
async function continueInfoChecks(state: InfoCheckPayload & InfoCheckState, delayMinutes: number) {
  const next: InfoCheckPayload = { ...state, attempt: state.attempt + 1 };
  await checkClientInfoTask.trigger(next, {
    delay: `${delayMinutes}m`,
    idempotencyKey: await idempotencyKeys.create(`client-info-${state.folder_id}-${next.attempt}`, {
      scope: "global",
    }),
  });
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
  for (const folderId of res.pending) await startInfoChecks(folderId);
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
 * add the Sheet row (paused, inactive). Until then, check again: every 10
 * minutes for the first day, then hourly. If staff reminders are set up, they
 * go out once the folder has waited INFO_REMINDER_AFTER_HOURS, then daily.
 */
export const checkClientInfoTask = task({
  id: "check-client-info",
  concurrency: clientRows,
  retry: { maxAttempts: 3 },
  run: async (payload: InfoCheckPayload) => {
    const now = new Date();
    // Checks started before this version carry no start time; count from now.
    const state = { ...payload, started_at: payload.started_at ?? now.toISOString() };
    const notifier = staffNotifier();
    const plan = planNextInfoCheck(state, now, { reminderAfterMs: reminderAfterMs(), canRemind: notifier !== null });

    let res;
    try {
      res = await registerFromFolder(payload.folder_id, googleDeps());
    } catch (err) {
      // Keep the chain alive even if every retry of this run fails. The key makes
      // this a no-op on retries, and registration is a no-op once the row exists.
      await continueInfoChecks(state, plan.delayMinutes);
      throw err;
    }
    switch (res.status) {
      case "incomplete":
      case "duplicate_phone": {
        if (res.status === "incomplete") {
          logger.info(`Still missing: ${res.missing.join(", ")}; checking again in ${plan.delayMinutes} minutes`);
        } else {
          // Staff must correct one of the two numbers; keep checking until they do.
          logger.warn(
            `This phone number is already on ${res.other_client_id}'s row; checking again in ${plan.delayMinutes} minutes`,
          );
        }
        let next = state;
        if (plan.remind && notifier) {
          try {
            await notifier.notify(infoReminderText(res, now.getTime() - Date.parse(state.started_at)));
            next = { ...state, last_reminder_at: now.toISOString() };
            logger.info("Reminded staff");
          } catch (err) {
            // A failed reminder is tried again at the next check; the checks go on regardless.
            logger.error("Could not send the staff reminder", { error: String(err) });
          }
        }
        await continueInfoChecks(next, plan.delayMinutes);
        break;
      }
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
