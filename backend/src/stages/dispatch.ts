import { buildCaseSummary, type BuildSummaryDeps } from "../digest/build-summary.js";
import {
  SmsRejectedError,
  type CaseFiles,
  type ClientRegistry,
  type SentLogRow,
  type SmsSender,
} from "../integrations/ports.js";
import { isDue, newBulletLines, periodFor } from "./schedule.js";

export interface DispatchDeps {
  registry: ClientRegistry;
  files: CaseFiles;
  sms: SmsSender;
  summary: BuildSummaryDeps;
  timeZone: string;
  now: () => Date;
}

export type DispatchStatus =
  | "sent"
  | "skipped"
  | "not_due"
  | "inactive"
  | "not_found"
  | "already_sent"
  | "needs_review";

export interface DispatchResult {
  client_id: string;
  period: string;
  status: DispatchStatus;
  message?: string;
  sid?: string;
  withheld?: number;
}

/** The clients due this run, each paired with the period it is due for. */
export async function planDigest(
  deps: Pick<DispatchDeps, "registry" | "timeZone" | "now">,
): Promise<{ client_id: string; period: string }[]> {
  const now = deps.now();
  const period = periodFor(now, deps.timeZone);
  const clients = await deps.registry.listClients();
  return clients.filter((c) => isDue(c, now)).map((c) => ({ client_id: c.client_id, period }));
}

/**
 * Stages 04 + 05 for one client. Safe to retry: the Sent log for the period is
 * checked first, and a send whose outcome is unknown is never repeated.
 * @see stages/05_dispatch/CONTEXT.md
 */
export async function dispatchClient(
  input: { client_id: string; period: string },
  deps: DispatchDeps,
): Promise<DispatchResult> {
  const { client_id, period } = input;
  const done = (status: DispatchStatus, extra: Partial<DispatchResult> = {}): DispatchResult => ({
    client_id,
    period,
    status,
    ...extra,
  });

  // Re-read the row now; the plan may be stale.
  const client = await deps.registry.getClient(client_id);
  if (!client) return done("not_found");
  if (!client.active || client.frequency === "paused") return done("inactive");

  const latest = latestForPeriod(await deps.registry.listSentLog(client_id), period);
  if (latest?.status === "sent") return done("already_sent");
  if (latest?.status === "sending") return done("needs_review");
  if (latest?.status === "skipped") return done("skipped");

  const now = deps.now();
  // A failed attempt this period never updated last_contacted, so it stays due.
  if (latest?.status !== "failed" && !isDue(client, now)) return done("not_due");

  const { text } = await deps.files.readUpdatesDoc(client.folder_id);
  const bullets = newBulletLines(text, client.last_contacted, deps.timeZone);

  const summary = await buildCaseSummary(
    {
      client_id,
      client_name: client.name,
      case_name: null,
      cadence: client.frequency === "biweekly" ? "biweekly" : "weekly",
      period: `week of ${period}`,
      bullets,
    },
    deps.summary,
  );
  const withheld = summary.meta.dropped.length;

  const log = (status: SentLogRow["status"], message: string) =>
    deps.registry.appendSentLog({
      client_id,
      sent_at: deps.now().toISOString(),
      period,
      message,
      status,
    });

  if (summary.status === "skipped") {
    await log("skipped", "");
    return done("skipped", { withheld });
  }

  const message = summary.summary_text;
  await log("sending", message);

  let sid: string;
  try {
    ({ sid } = await deps.sms.send(client.phone_e164, message));
  } catch (err) {
    // Only a definite refusal is logged as failed (and so may be retried). Anything
    // else leaves the "sending" row in place, which blocks a resend.
    if (err instanceof SmsRejectedError) await log("failed", message);
    throw err;
  }

  await log("sent", message);
  await deps.registry.setLastContacted(client_id, now.toISOString());
  return done("sent", { message, sid, withheld });
}

function latestForPeriod(rows: SentLogRow[], period: string): SentLogRow | undefined {
  const forPeriod = rows.filter((r) => r.period === period);
  return forPeriod[forPeriod.length - 1];
}
