import type { Client, SentLogEntry } from "../schema/client.js";

interface NoteEntry {
  bullet: string;
  client_id: string;
  added_at: string;
}

let nextSeq = 5;

const clients: Client[] = [
  {
    client_id: "C001",
    name: "Maria Gonzalez",
    email: "m.gonzalez@email.com",
    phone_e164: "+13035550001",
    frequency: "weekly",
    folder_id: "drive_folder_C001",
    active: true,
    last_contacted: "2026-05-19T09:15:00.000Z",
  },
  {
    client_id: "C002",
    name: "James Washington",
    email: "j.washington@email.com",
    phone_e164: "+13035550002",
    frequency: "biweekly",
    folder_id: "drive_folder_C002",
    active: true,
    last_contacted: "2026-05-12T09:10:00.000Z",
  },
  {
    client_id: "C003",
    name: "Linda Park",
    email: "linda.park@email.com",
    phone_e164: "+13035550003",
    frequency: "weekly",
    folder_id: "drive_folder_C003",
    active: true,
    last_contacted: null,
  },
  {
    client_id: "C004",
    name: "Robert Chen",
    email: "r.chen@email.com",
    phone_e164: "+13035550004",
    frequency: "biweekly",
    folder_id: "drive_folder_C004",
    active: false,
    last_contacted: "2026-04-28T09:00:00.000Z",
  },
];

const sentLog: SentLogEntry[] = [
  {
    client_id: "C001",
    sent_at: "2026-05-19T09:15:00.000Z",
    period: "week of 2026-05-19",
    message:
      "Hi Maria, here's your weekly update on Gonzalez v. Acme Trucking: we filed the response to the motion to dismiss and the court scheduled a conference for June 12. No action needed from you right now. Questions? Reply here or call us at (303) 555-0100.",
    status: "sent",
  },
  {
    client_id: "C001",
    sent_at: "2026-05-12T09:10:00.000Z",
    period: "week of 2026-05-12",
    message:
      "Hi Maria, here's your weekly update on Gonzalez v. Acme Trucking: we received the opposing motion to dismiss and our team is preparing a response. We'll keep you posted. Questions? Reply here or call us at (303) 555-0100.",
    status: "sent",
  },
  {
    client_id: "C002",
    sent_at: "2026-05-12T09:10:00.000Z",
    period: "2026-04-28..2026-05-12",
    message:
      "Hi James, here's your bi-weekly update on Washington v. Metro Transit: depositions are scheduled for June 3rd. Please confirm you have that date free. Questions? Reply here or call us at (303) 555-0100.",
    status: "sent",
  },
];

const notes: NoteEntry[] = [];

export const store = {
  listClients(): Client[] {
    return clients.map((c) => ({ ...c }));
  },

  getClient(id: string): Client | undefined {
    const c = clients.find((c) => c.client_id === id);
    return c ? { ...c } : undefined;
  },

  addClient(
    data: Omit<Client, "client_id" | "folder_id" | "last_contacted">,
  ): Client {
    const client_id = `C${String(nextSeq++).padStart(3, "0")}`;
    const client: Client = {
      ...data,
      client_id,
      folder_id: null,
      last_contacted: null,
    };
    clients.push(client);
    return { ...client };
  },

  updateClient(
    id: string,
    updates: { active?: boolean; frequency?: Client["frequency"] },
  ): Client | undefined {
    const c = clients.find((c) => c.client_id === id);
    if (!c) return undefined;
    if (updates.active !== undefined) c.active = updates.active;
    if (updates.frequency !== undefined) c.frequency = updates.frequency;
    return { ...c };
  },

  getSentLog(clientId: string): SentLogEntry[] {
    return sentLog
      .filter((e) => e.client_id === clientId)
      .map((e) => ({ ...e }))
      .sort((a, b) => b.sent_at.localeCompare(a.sent_at));
  },

  addNote(note: NoteEntry): void {
    notes.push(note);
  },
};
