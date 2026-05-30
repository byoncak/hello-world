export type Frequency = 'weekly' | 'biweekly' | 'paused';

export interface Client {
  client_id: string;
  name: string;
  email: string;
  phone_e164: string;
  frequency: Frequency;
  folder_id: string | null;
  active: boolean;
  last_contacted: string | null;
}

export interface SentLogEntry {
  client_id: string;
  sent_at: string;
  period: string;
  message: string;
  status: 'sent' | 'skipped' | 'no_updates';
}

export interface NewClientBody {
  name: string;
  email: string;
  phone_e164: string;
  frequency: 'weekly' | 'biweekly';
}

export interface UpdateClientBody {
  active?: boolean;
  frequency?: Frequency;
}

export interface NewNoteBody {
  category: 'filing' | 'client_contact' | 'court_event' | 'internal' | 'other';
  note_body: string;
  captured_by: string;
  date?: string;
}
