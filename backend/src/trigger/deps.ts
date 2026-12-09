import { loadConfig } from "../config.js";
import { googleClients } from "../integrations/google.js";
import { TwilioSms } from "../integrations/twilio.js";
import { AllNotifiers, GmailNotifier, SlackNotifier, TeamsNotifier } from "../integrations/notify.js";
import type { StaffNotifier } from "../integrations/ports.js";
import type { DispatchDeps } from "../stages/dispatch.js";
import { localDate } from "../stages/schedule.js";

/** The firm's local time zone: when digests run and how note dates are read. */
export const FIRM_TIME_ZONE = "America/Denver";

function required(env: NodeJS.ProcessEnv, name: string): string {
  const v = env[name];
  if (!v) throw new Error(`Missing environment variable ${name}. Set it in the Trigger.dev dashboard.`);
  return v;
}

export function googleDeps(env: NodeJS.ProcessEnv = process.env) {
  return googleClients({
    clientId: required(env, "GOOGLE_CLIENT_ID"),
    clientSecret: required(env, "GOOGLE_CLIENT_SECRET"),
    refreshToken: required(env, "GOOGLE_REFRESH_TOKEN"),
    spreadsheetId: required(env, "BRIEFCASE_SPREADSHEET_ID"),
    casesFolderId: required(env, "BRIEFCASE_CASES_FOLDER_ID"),
    templateDocId: required(env, "BRIEFCASE_TEMPLATE_DOC_ID"),
  });
}

/**
 * The folder watcher only looks at client folders created after this, so
 * folders that existed before it was switched on are left alone.
 * Override with FOLDER_WATCH_SINCE (ISO-8601).
 */
const DEFAULT_FOLDER_WATCH_SINCE = "2026-12-08T00:00:00Z";

export function folderWatchSince(env: NodeJS.ProcessEnv = process.env): Date {
  const raw = env.FOLDER_WATCH_SINCE?.trim() || DEFAULT_FOLDER_WATCH_SINCE;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) throw new Error(`FOLDER_WATCH_SINCE is not a date: ${raw}`);
  return d;
}

/**
 * The Apps Script web app address Drive notifies (setup/drive-webhook.gs),
 * including its ?k= secret. Unset: no Drive subscription, nightly sweep only.
 */
export function driveWebhookUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  return env.DRIVE_WEBHOOK_URL?.trim() || null;
}

/**
 * Who is reminded when a new client folder's Info section stays empty. Each
 * channel is optional; with none set, nobody is reminded.
 */
export function staffNotifier(env: NodeJS.ProcessEnv = process.env): StaffNotifier | null {
  const channels: { name: string; notifier: StaffNotifier }[] = [];
  const slack = env.REMINDER_SLACK_WEBHOOK_URL?.trim();
  if (slack) channels.push({ name: "Slack", notifier: new SlackNotifier(slack) });
  const teams = env.REMINDER_TEAMS_WEBHOOK_URL?.trim();
  if (teams) channels.push({ name: "Teams", notifier: new TeamsNotifier(teams) });
  const to = (env.REMINDER_EMAIL_TO ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (to.length) channels.push({ name: "Email", notifier: new GmailNotifier(googleDeps(env).auth, to) });
  return channels.length ? new AllNotifiers(channels) : null;
}

/** How long a new folder may wait for its client info before staff are reminded. */
export function reminderAfterMs(env: NodeJS.ProcessEnv = process.env): number {
  const hours = Number(env.INFO_REMINDER_AFTER_HOURS ?? 4);
  if (!Number.isFinite(hours) || hours <= 0) throw new Error(`INFO_REMINDER_AFTER_HOURS must be a positive number`);
  return hours * 3_600_000;
}

export function firmToday(): string {
  return localDate(new Date(), FIRM_TIME_ZONE).ymd;
}

export function dispatchDeps(env: NodeJS.ProcessEnv = process.env): DispatchDeps {
  const config = loadConfig(env);
  return {
    ...googleDeps(env),
    sms: new TwilioSms({
      accountSid: required(env, "TWILIO_ACCOUNT_SID"),
      authToken: required(env, "TWILIO_AUTH_TOKEN"),
      fromNumber: required(env, "TWILIO_FROM_NUMBER"),
    }),
    summary: {
      summarizer: config.summarizer,
      defaultFirmContactLine: config.firmContactLine,
      defaultOnNoUpdates: config.onNoUpdates,
    },
    timeZone: FIRM_TIME_ZONE,
    now: () => new Date(),
  };
}
