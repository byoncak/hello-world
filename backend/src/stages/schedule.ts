import type { ClientRow } from "../integrations/ports.js";

/** @see _config/schedule-rules.md */

const DAY_MS = 86_400_000;
const MIN_GAP_DAYS = { weekly: 6, biweekly: 13 } as const;

/** Calendar date (YYYY-MM-DD) and weekday (0 = Sunday) of `now` in `timeZone`. */
export function localDate(now: Date, timeZone: string): { ymd: string; weekday: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { ymd: `${get("year")}-${get("month")}-${get("day")}`, weekday };
}

/** The digest period a run belongs to: the Monday (firm-local) of its week. */
export function periodFor(now: Date, timeZone: string): string {
  const { ymd, weekday } = localDate(now, timeZone);
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  const monday = new Date(Date.UTC(y, m - 1, d) - ((weekday + 6) % 7) * DAY_MS);
  return monday.toISOString().slice(0, 10);
}

/**
 * Bi-weekly is enforced as "at least 13 days since the last send", which keeps
 * each client on every other Monday from their first contact.
 */
export function isDue(client: ClientRow, now: Date): boolean {
  if (!client.active || client.frequency === "paused") return false;
  if (!client.last_contacted) return true;
  const last = Date.parse(client.last_contacted);
  if (Number.isNaN(last)) return true;
  return (now.getTime() - last) / DAY_MS >= MIN_GAP_DAYS[client.frequency];
}

/** Bullet lines dated strictly after the client's last contact (firm-local date). */
export function newBulletLines(
  docText: string,
  lastContacted: string | null,
  timeZone: string,
): string[] {
  const cutoff = lastContacted ? localDate(new Date(lastContacted), timeZone).ymd : null;
  const out: string[] = [];
  for (const line of docText.split("\n")) {
    const m = /^\s*-\s*\[(\d{4}-\d{2}-\d{2})\]/.exec(line);
    if (!m?.[1]) continue;
    if (cutoff === null || m[1] > cutoff) out.push(line.trim());
  }
  return out;
}
