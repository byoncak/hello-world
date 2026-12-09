import type { Frequency } from "../schema/client.js";

/** One row of the "clients" tab. @see shared/client-registry.md */
export interface ClientRow {
  client_id: string;
  name: string;
  email: string;
  phone_e164: string;
  frequency: Frequency;
  folder_id: string;
  active: boolean;
  /** ISO-8601, or null if the client has never been contacted. */
  last_contacted: string | null;
}

/**
 * "sending" is written BEFORE the SMS goes out. A "sending" row with no later
 * terminal row means the outcome is unknown, so dispatch refuses to resend.
 */
export type SentStatus = "sending" | "sent" | "failed" | "skipped";

/** One row of the "sent" tab. Append-only. */
export interface SentLogRow {
  client_id: string;
  sent_at: string;
  period: string;
  message: string;
  status: SentStatus;
}

/** The Client Database Sheet. */
export interface ClientRegistry {
  listClients(): Promise<ClientRow[]>;
  getClient(clientId: string): Promise<ClientRow | null>;
  appendClient(row: ClientRow): Promise<void>;
  setLastContacted(clientId: string, iso: string): Promise<void>;
  listSentLog(clientId: string): Promise<SentLogRow[]>;
  appendSentLog(row: SentLogRow): Promise<void>;
}

export interface ClientInfo {
  name: string;
  email: string;
  phone_e164: string;
}

/** A client folder directly inside the Injury Cases folder. */
export interface ClientFolder {
  folderId: string;
  name: string;
  /** ISO-8601, from Drive. */
  createdTime: string;
}

/** Drive folders + each client's "Updates" doc. */
export interface CaseFiles {
  createClientFolder(name: string): Promise<{ folderId: string }>;
  /** Folders directly inside the Injury Cases folder, except Admin; trashed ones left out. */
  listClientFolders(): Promise<ClientFolder[]>;
  /** Whether the folder holds an "Updates" doc (and the folder still exists). */
  hasUpdatesDoc(folderId: string): Promise<boolean>;
  /** Copy the Admin template into the folder as "Updates" and fill its Info section. */
  createUpdatesDoc(folderId: string, info: ClientInfo): Promise<{ docId: string }>;
  /** Full plain text of the folder's single "Updates" doc. */
  readUpdatesDoc(folderId: string): Promise<{ docId: string; text: string }>;
  /** Append one line at the end of the Updates doc. Never edits existing text. */
  appendLine(folderId: string, line: string): Promise<{ docId: string }>;
}

export interface SmsSender {
  send(to: string, body: string): Promise<{ sid: string }>;
}

/**
 * The provider answered and refused the message, so it definitely was not sent.
 * Any other error (timeout, network) leaves the outcome unknown.
 */
export class SmsRejectedError extends Error {
  constructor(
    message: string,
    readonly httpStatus: number,
  ) {
    super(message);
    this.name = "SmsRejectedError";
  }
}

/** Sends a short message to staff (Slack, Teams and/or email). */
export interface StaffNotifier {
  notify(message: { subject: string; text: string }): Promise<void>;
}
