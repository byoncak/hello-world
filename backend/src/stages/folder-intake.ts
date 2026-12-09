import { z } from "zod";
import type { CaseFiles, ClientRegistry, ClientRow } from "../integrations/ports.js";
import { nextClientId } from "./provision.js";

/**
 * Stage 00, folder path: staff make a client folder in Drive by hand.
 * @see stages/00_provision/CONTEXT.md
 *
 * 1. watchClientFolders (run when Drive reports a change in Injury Cases,
 *    and nightly as a safety net): a new folder with no Sheet row gets an "Updates" doc
 *    from the template, with the folder name filled in and Email/Phone blank.
 * 2. registerFromFolder: once staff have typed Email and Phone into the doc's
 *    Info section, the client gets a Sheet row. It starts paused and inactive:
 *    nobody is texted until the client opts in and staff set frequency + active.
 */

export interface FolderIntakeDeps {
  registry: ClientRegistry;
  files: CaseFiles;
}

export interface WatchOptions {
  now: Date;
  /** Folders created before this are left alone (they predate the watcher). */
  createdAfter: Date;
  /**
   * Folders younger than this are left for the next run, so this never races
   * provision-client, which makes its folder, doc and row within seconds.
   */
  minAgeMs: number;
}

export interface WatchResult {
  /** Folders that got a new Updates doc in this run. */
  docsCreated: string[];
  /** Folders with an Updates doc but no Sheet row yet: their info is awaited. */
  pending: string[];
  /** New folders skipped for being younger than minAgeMs: scan again shortly. */
  tooYoung: string[];
}

export async function watchClientFolders(
  deps: FolderIntakeDeps,
  opts: WatchOptions,
): Promise<WatchResult> {
  const [folders, clients] = await Promise.all([
    deps.files.listClientFolders(),
    deps.registry.listClients(),
  ]);
  const registered = new Set(clients.map((c) => c.folder_id));
  const result: WatchResult = { docsCreated: [], pending: [], tooYoung: [] };

  for (const f of folders) {
    if (registered.has(f.folderId)) continue;
    const created = Date.parse(f.createdTime);
    if (!(created > opts.createdAfter.getTime())) continue;
    if (opts.now.getTime() - created < opts.minAgeMs) {
      result.tooYoung.push(f.folderId);
      continue;
    }

    if (!(await deps.files.hasUpdatesDoc(f.folderId))) {
      await deps.files.createUpdatesDoc(f.folderId, { name: f.name.trim(), email: "", phone_e164: "" });
      result.docsCreated.push(f.folderId);
    }
    result.pending.push(f.folderId);
  }
  return result;
}

export type InfoField = "name" | "email" | "phone";

export interface ParsedInfo {
  name: string | null;
  email: string | null;
  phone_e164: string | null;
  /** Fields that are blank or unreadable, in the order Name, Email, Phone. */
  missing: InfoField[];
}

const Email = z.string().email();

/** Reads Name / Email / Phone from the Updates doc's Info section. */
export function parseClientInfo(text: string): ParsedInfo {
  const name = infoValue(text, "Name");
  const rawEmail = infoValue(text, "Email");
  const rawPhone = infoValue(text, "Phone");

  const email = rawEmail && Email.safeParse(rawEmail).success ? rawEmail : null;
  const phone_e164 = rawPhone ? toE164(rawPhone) : null;

  const missing: InfoField[] = [];
  if (!name) missing.push("name");
  if (!email) missing.push("email");
  if (!phone_e164) missing.push("phone");
  return { name, email, phone_e164, missing };
}

/**
 * The value after "Label:" on the first line that starts with it. If that line
 * has nothing after the colon, the next line counts, unless it is another label
 * or blank.
 */
function infoValue(text: string, label: string): string | null {
  const lines = text.split(/\r?\n/);
  const re = new RegExp(`^\\s*${label}\\s*:\\s*(.*?)\\s*$`, "i");
  for (let i = 0; i < lines.length; i++) {
    const m = re.exec(lines[i]!);
    if (!m) continue;
    let v = m[1] ?? "";
    if (!v) {
      const next = (lines[i + 1] ?? "").trim();
      if (next && !/^[A-Za-z ]{2,20}:/.test(next)) v = next;
    }
    // A template placeholder left in place is not a value.
    if (/^\{\{.*\}\}$/.test(v)) v = "";
    return v || null;
  }
  return null;
}

/** "(303) 555-0101", "303-555-0101", "+1 303 555 0101" -> "+13035550101". US default. */
export function toE164(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (raw.trim().startsWith("+")) return digits.length >= 10 && digits.length <= 15 ? `+${digits}` : null;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

export type RegisterResult =
  | { status: "registered"; client: ClientRow }
  | { status: "already_registered"; client: ClientRow }
  | { status: "incomplete"; missing: InfoField[]; folder_name: string; doc_id: string }
  /** The phone number is on another client's row: staff must correct one of them. */
  | {
      status: "duplicate_phone";
      other_client_id: string;
      other_client_name: string;
      folder_name: string;
      doc_id: string;
    }
  /** The folder was deleted or moved out of Injury Cases, or its Updates doc is gone. */
  | { status: "folder_gone" };

export async function registerFromFolder(
  folderId: string,
  deps: FolderIntakeDeps,
): Promise<RegisterResult> {
  const clients = await deps.registry.listClients();
  const existing = clients.find((c) => c.folder_id === folderId);
  if (existing) return { status: "already_registered", client: existing };

  const folders = await deps.files.listClientFolders();
  const folder = folders.find((f) => f.folderId === folderId);
  if (!folder) return { status: "folder_gone" };
  if (!(await deps.files.hasUpdatesDoc(folderId))) return { status: "folder_gone" };

  const { docId, text } = await deps.files.readUpdatesDoc(folderId);
  const info = parseClientInfo(text);
  if (info.missing.length > 0 || !info.name || !info.email || !info.phone_e164) {
    return { status: "incomplete", missing: info.missing, folder_name: folder.name.trim(), doc_id: docId };
  }

  const dup = clients.find((c) => c.phone_e164 === info.phone_e164);
  if (dup) {
    return {
      status: "duplicate_phone",
      other_client_id: dup.client_id,
      other_client_name: dup.name,
      folder_name: folder.name.trim(),
      doc_id: docId,
    };
  }

  const client: ClientRow = {
    client_id: nextClientId(clients),
    name: info.name,
    email: info.email,
    phone_e164: info.phone_e164,
    // Waiting on the client's opt-in: staff set weekly/biweekly and active=TRUE.
    frequency: "paused",
    folder_id: folderId,
    active: false,
    last_contacted: null,
  };
  await deps.registry.appendClient(client);
  return { status: "registered", client };
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export interface InfoCheckState {
  /** When the first check was scheduled (the Updates doc appeared). ISO-8601. */
  started_at: string;
  /** When staff were last reminded, if ever. ISO-8601. */
  last_reminder_at?: string | null;
}

export interface NextInfoCheck {
  /** Minutes until the next check: every 10 for the first day, then hourly. */
  delayMinutes: number;
  /** Whether to remind staff now: first after reminderAfterMs, then once a day. */
  remind: boolean;
}

export function planNextInfoCheck(
  state: InfoCheckState,
  now: Date,
  opts: { reminderAfterMs: number; canRemind: boolean },
): NextInfoCheck {
  const elapsed = now.getTime() - Date.parse(state.started_at);
  const delayMinutes = elapsed < 24 * HOUR ? 10 : 60;

  let remind = false;
  if (opts.canRemind && elapsed >= opts.reminderAfterMs) {
    const last = state.last_reminder_at ? Date.parse(state.last_reminder_at) : null;
    remind = last === null || now.getTime() - last >= 24 * HOUR;
  }
  return { delayMinutes, remind };
}

const FIELD_LABEL: Record<InfoField, string> = { name: "name", email: "email", phone: "phone number" };

/** A folder BriefCase can't register yet: its info is missing, or its phone is another client's. */
export type WaitingFolder = Extract<RegisterResult, { status: "incomplete" | "duplicate_phone" }>;

/** The reminder staff get about a folder that is still waiting. */
export function infoReminderText(r: WaitingFolder, waitingMs: number) {
  const hours = Math.floor(waitingMs / HOUR);
  const waited = hours >= 48 ? `${Math.floor(hours / 24)} days` : `${hours} hours`;
  const link = `https://docs.google.com/document/d/${r.doc_id}/edit`;
  if (r.status === "duplicate_phone") {
    return {
      subject: `BriefCase: "${r.folder_name}" has another client's phone number`,
      text:
        `The phone number in the Updates doc for "${r.folder_name}" is already on ` +
        `${r.other_client_name} (${r.other_client_id}) in the Client Database. Correct the ` +
        `number in the doc, or in the Sheet if that one is wrong, so BriefCase can add the ` +
        `client. Waiting ${waited} so far.\n${link}`,
    };
  }
  const missing = r.missing.map((f) => FIELD_LABEL[f]).join(" and ");
  return {
    subject: `BriefCase: "${r.folder_name}" still needs the client's ${missing}`,
    text:
      `The client folder "${r.folder_name}" was created ${waited} ago, but its Updates doc ` +
      `still has no ${missing}. Fill in the Info section so BriefCase can add the client:\n${link}`,
  };
}
