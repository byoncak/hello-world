import {
  type CaseFiles,
  type ClientFolder,
  type ClientInfo,
  type ClientRegistry,
  type ClientRow,
  type SentLogRow,
  type SmsSender,
} from "./ports.js";

/** In-memory Sheet, Drive and SMS for tests and offline runs. */

export class MemoryRegistry implements ClientRegistry {
  clients: ClientRow[];
  sent: SentLogRow[];

  constructor(clients: ClientRow[] = [], sent: SentLogRow[] = []) {
    this.clients = clients.map((c) => ({ ...c }));
    this.sent = sent.map((s) => ({ ...s }));
  }

  async listClients() {
    return this.clients.map((c) => ({ ...c }));
  }
  async getClient(clientId: string) {
    const c = this.clients.find((x) => x.client_id === clientId);
    return c ? { ...c } : null;
  }
  async appendClient(row: ClientRow) {
    this.clients.push({ ...row });
  }
  async setLastContacted(clientId: string, iso: string) {
    const c = this.clients.find((x) => x.client_id === clientId);
    if (!c) throw new Error(`No client row for ${clientId}`);
    c.last_contacted = iso;
  }
  async listSentLog(clientId: string) {
    return this.sent.filter((s) => s.client_id === clientId).map((s) => ({ ...s }));
  }
  async appendSentLog(row: SentLogRow) {
    this.sent.push({ ...row });
  }
}

export const TEMPLATE_TEXT =
  "Info\nName: {{CLIENT_NAME}}\nEmail: {{CLIENT_EMAIL}}\nPhone: {{CLIENT_PHONE}}\n\nCase notes\n";

export class MemoryCaseFiles implements CaseFiles {
  folders = new Map<string, { name: string; docId: string | null; createdTime: string }>();
  docs = new Map<string, string>();
  private seq = 0;

  /** Seed a folder that already has an Updates doc. */
  seed(folderId: string, name: string, text: string, createdTime = "2026-01-01T00:00:00Z") {
    const docId = `doc_${folderId}`;
    this.folders.set(folderId, { name, docId, createdTime });
    this.docs.set(docId, text);
  }

  /** Seed a folder with no Updates doc, as staff would make it by hand in Drive. */
  seedEmptyFolder(folderId: string, name: string, createdTime: string) {
    this.folders.set(folderId, { name, docId: null, createdTime });
  }

  async createClientFolder(name: string) {
    const folderId = `folder_${++this.seq}`;
    this.folders.set(folderId, { name, docId: null, createdTime: new Date().toISOString() });
    return { folderId };
  }

  async listClientFolders(): Promise<ClientFolder[]> {
    return [...this.folders].map(([folderId, f]) => ({ folderId, name: f.name, createdTime: f.createdTime }));
  }

  async hasUpdatesDoc(folderId: string) {
    return Boolean(this.folders.get(folderId)?.docId);
  }

  async createUpdatesDoc(folderId: string, info: ClientInfo) {
    const folder = this.folders.get(folderId);
    if (!folder) throw new Error(`No folder ${folderId}`);
    const docId = `doc_${++this.seq}`;
    this.docs.set(
      docId,
      TEMPLATE_TEXT.replace("{{CLIENT_NAME}}", info.name)
        .replace("{{CLIENT_EMAIL}}", info.email)
        .replace("{{CLIENT_PHONE}}", info.phone_e164),
    );
    folder.docId = docId;
    return { docId };
  }

  async readUpdatesDoc(folderId: string) {
    const docId = this.folders.get(folderId)?.docId;
    const text = docId ? this.docs.get(docId) : undefined;
    if (!docId || text === undefined) throw new Error(`No Updates doc in folder ${folderId}`);
    return { docId, text };
  }

  async appendLine(folderId: string, line: string) {
    const { docId, text } = await this.readUpdatesDoc(folderId);
    this.docs.set(docId, `${text.endsWith("\n") ? text : `${text}\n`}${line}\n`);
    return { docId };
  }
}

export class MemorySms implements SmsSender {
  outbox: { to: string; body: string; sid: string }[] = [];
  /** Set to make the next send throw this error once. */
  failNext: Error | null = null;

  async send(to: string, body: string) {
    if (this.failNext) {
      const err = this.failNext;
      this.failNext = null;
      throw err;
    }
    const sid = `SM${this.outbox.length + 1}`;
    this.outbox.push({ to, body, sid });
    return { sid };
  }
}
