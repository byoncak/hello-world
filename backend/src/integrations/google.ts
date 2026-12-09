import { drive, type drive_v3 } from "@googleapis/drive";
import { docs, type docs_v1 } from "@googleapis/docs";
import { sheets, type sheets_v4 } from "@googleapis/sheets";
import { randomUUID } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { Frequency } from "../schema/client.js";
import type {
  CaseFiles,
  ClientFolder,
  ClientInfo,
  ClientRegistry,
  ClientRow,
  SentLogRow,
  SentStatus,
} from "./ports.js";

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  spreadsheetId: string;
  casesFolderId: string;
  templateDocId: string;
}

/**
 * OAuth as the firm's Google account (not a service account): files the
 * workflow creates are owned by, and use the storage of, that account.
 */
export function googleClients(cfg: GoogleConfig) {
  const auth = new OAuth2Client(cfg.clientId, cfg.clientSecret);
  auth.setCredentials({ refresh_token: cfg.refreshToken });
  const driveApi = drive({ version: "v3", auth });
  return {
    registry: new SheetsRegistry(sheets({ version: "v4", auth }), cfg.spreadsheetId),
    files: new DriveCaseFiles(driveApi, docs({ version: "v1", auth }), cfg.casesFolderId, cfg.templateDocId),
    folderWatch: new DriveFolderWatch(driveApi, cfg.casesFolderId),
    /** Signed-in OAuth client, for sending staff email through Gmail. */
    auth,
  };
}

/**
 * Asks Drive to POST to a web address whenever something is added to (or
 * removed from) the Injury Cases folder. Drive ends each subscription after at
 * most a day, so it is renewed on a schedule; overlapping ones are harmless.
 */
export class DriveFolderWatch {
  constructor(
    private readonly driveApi: drive_v3.Drive,
    private readonly casesFolderId: string,
  ) {}

  async watch(address: string, ttlMs: number) {
    const res = await this.driveApi.files.watch({
      fileId: this.casesFolderId,
      supportsAllDrives: true,
      requestBody: {
        id: randomUUID(),
        type: "web_hook",
        address,
        expiration: String(Date.now() + ttlMs),
      },
    });
    return {
      channelId: res.data.id ?? null,
      resourceId: res.data.resourceId ?? null,
      expiration: res.data.expiration ? new Date(Number(res.data.expiration)).toISOString() : null,
    };
  }
}

const CLIENT_HEADERS = [
  "client_id",
  "name",
  "email",
  "phone_e164",
  "frequency",
  "folder_id",
  "active",
  "last_contacted",
] as const;
const SENT_HEADERS = ["client_id", "sent_at", "period", "message", "status"] as const;
const SENT_STATUSES: ReadonlySet<string> = new Set<SentStatus>(["sending", "sent", "failed", "skipped"]);

/** @see shared/client-registry.md */
export class SheetsRegistry implements ClientRegistry {
  constructor(
    private readonly api: sheets_v4.Sheets,
    private readonly spreadsheetId: string,
  ) {}

  private async readTab(tab: string, headers: readonly string[]): Promise<string[][]> {
    const lastCol = String.fromCharCode(64 + headers.length);
    const res = await this.api.spreadsheets.values.get({
      spreadsheetId: this.spreadsheetId,
      range: `${tab}!A1:${lastCol}`,
    });
    const [header = [], ...rows] = (res.data.values ?? []) as string[][];
    const got = header.map((h) => String(h).trim());
    if (headers.some((h, i) => got[i] !== h)) {
      throw new Error(
        `Sheet tab "${tab}" headers are [${got.join(", ")}]; expected [${headers.join(", ")}].`,
      );
    }
    return rows.map((r) => headers.map((_, i) => String(r[i] ?? "").trim()));
  }

  private async append(tab: string, width: number, row: string[]) {
    await this.api.spreadsheets.values.append({
      spreadsheetId: this.spreadsheetId,
      range: `${tab}!A:${String.fromCharCode(64 + width)}`,
      // RAW keeps "+1303…" as text instead of turning it into a number.
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [row] },
    });
  }

  async listClients(): Promise<ClientRow[]> {
    const rows = await this.readTab("clients", CLIENT_HEADERS);
    return rows.filter((r) => r[0]).map(toClientRow);
  }

  async getClient(clientId: string) {
    return (await this.listClients()).find((c) => c.client_id === clientId) ?? null;
  }

  async appendClient(c: ClientRow) {
    await this.append("clients", CLIENT_HEADERS.length, [
      c.client_id,
      c.name,
      c.email,
      c.phone_e164,
      c.frequency,
      c.folder_id,
      c.active ? "TRUE" : "FALSE",
      c.last_contacted ?? "",
    ]);
  }

  async setLastContacted(clientId: string, iso: string) {
    const rows = await this.readTab("clients", CLIENT_HEADERS);
    const index = rows.findIndex((r) => r[0] === clientId);
    if (index < 0) throw new Error(`No client row for ${clientId}`);
    await this.api.spreadsheets.values.update({
      spreadsheetId: this.spreadsheetId,
      range: `clients!H${index + 2}`,
      valueInputOption: "RAW",
      requestBody: { values: [[iso]] },
    });
  }

  async listSentLog(clientId: string): Promise<SentLogRow[]> {
    const rows = await this.readTab("sent", SENT_HEADERS);
    return rows
      .filter((r) => r[0] === clientId)
      .map(([client_id = "", sent_at = "", period = "", message = "", status = ""]) => ({
        client_id,
        sent_at,
        period,
        message,
        // An unrecognised status is treated as "sending": unknown outcome, never resend.
        status: (SENT_STATUSES.has(status) ? status : "sending") as SentStatus,
      }));
  }

  async appendSentLog(r: SentLogRow) {
    await this.append("sent", SENT_HEADERS.length, [
      r.client_id,
      r.sent_at,
      r.period,
      r.message,
      r.status,
    ]);
  }
}

function toClientRow(r: string[]): ClientRow {
  const [client_id = "", name = "", email = "", phone_e164 = "", freq = "", folder_id = "", active = "", last = ""] = r;
  const frequency = Frequency.safeParse(freq.toLowerCase());
  return {
    client_id,
    name,
    email,
    phone_e164,
    // An unreadable frequency pauses the client rather than guessing a cadence.
    frequency: frequency.success ? frequency.data : "paused",
    folder_id,
    active: active.toUpperCase() === "TRUE",
    last_contacted: last || null,
  };
}

/** @see _config/drive-map.md */
export class DriveCaseFiles implements CaseFiles {
  constructor(
    private readonly driveApi: drive_v3.Drive,
    private readonly docsApi: docs_v1.Docs,
    private readonly casesFolderId: string,
    private readonly templateDocId: string,
  ) {}

  async createClientFolder(name: string) {
    const res = await this.driveApi.files.create({
      requestBody: {
        name,
        mimeType: "application/vnd.google-apps.folder",
        parents: [this.casesFolderId],
      },
      fields: "id",
      supportsAllDrives: true,
    });
    if (!res.data.id) throw new Error("Drive did not return a folder id");
    return { folderId: res.data.id };
  }

  async createUpdatesDoc(folderId: string, info: ClientInfo) {
    const copy = await this.driveApi.files.copy({
      fileId: this.templateDocId,
      requestBody: { name: "Updates", parents: [folderId] },
      fields: "id",
      supportsAllDrives: true,
    });
    const docId = copy.data.id;
    if (!docId) throw new Error("Drive did not return the copied doc id");

    const replace = (placeholder: string, value: string) => ({
      replaceAllText: { containsText: { text: placeholder, matchCase: true }, replaceText: value },
    });
    await this.docsApi.documents.batchUpdate({
      documentId: docId,
      requestBody: {
        requests: [
          replace("{{CLIENT_NAME}}", info.name),
          replace("{{CLIENT_EMAIL}}", info.email),
          replace("{{CLIENT_PHONE}}", info.phone_e164),
        ],
      },
    });
    return { docId };
  }

  async listClientFolders(): Promise<ClientFolder[]> {
    const out: ClientFolder[] = [];
    let pageToken: string | undefined;
    do {
      const res = await this.driveApi.files.list({
        q:
          `'${this.casesFolderId.replace(/'/g, "\\'")}' in parents and ` +
          "mimeType = 'application/vnd.google-apps.folder' and trashed = false",
        fields: "nextPageToken, files(id, name, createdTime)",
        pageSize: 1000,
        pageToken,
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
      });
      for (const f of res.data.files ?? []) {
        if (!f.id || !f.name || !f.createdTime) continue;
        if (f.name.trim().toLowerCase() === "admin") continue;
        out.push({ folderId: f.id, name: f.name, createdTime: f.createdTime });
      }
      pageToken = res.data.nextPageToken ?? undefined;
    } while (pageToken);
    return out;
  }

  async hasUpdatesDoc(folderId: string) {
    return (await this.findUpdatesDocs(folderId)).length > 0;
  }

  private async findUpdatesDocs(folderId: string): Promise<string[]> {
    const res = await this.driveApi.files.list({
      q:
        `'${folderId.replace(/'/g, "\\'")}' in parents and name = 'Updates' and ` +
        "mimeType = 'application/vnd.google-apps.document' and trashed = false",
      fields: "files(id)",
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    return (res.data.files ?? []).flatMap((f) => (f.id ? [f.id] : []));
  }

  /** The doc is found inside the folder; only folder_id is stored. */
  private async updatesDocId(folderId: string): Promise<string> {
    const found = await this.findUpdatesDocs(folderId);
    if (found.length !== 1 || !found[0]) {
      throw new Error(`Expected exactly one "Updates" doc in folder ${folderId}, found ${found.length}`);
    }
    return found[0];
  }

  async readUpdatesDoc(folderId: string) {
    const docId = await this.updatesDocId(folderId);
    const res = await this.docsApi.documents.get({ documentId: docId });
    let text = "";
    for (const block of res.data.body?.content ?? []) {
      for (const el of block.paragraph?.elements ?? []) text += el.textRun?.content ?? "";
    }
    return { docId, text };
  }

  async appendLine(folderId: string, line: string) {
    const docId = await this.updatesDocId(folderId);
    await this.docsApi.documents.batchUpdate({
      documentId: docId,
      requestBody: {
        requests: [{ insertText: { endOfSegmentLocation: {}, text: `\n${line}` } }],
      },
    });
    return { docId };
  }
}
