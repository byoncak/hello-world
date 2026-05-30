import type { Client, NewClientBody, UpdateClientBody, SentLogEntry, NewNoteBody } from './types'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  clients: {
    list(): Promise<Client[]> {
      return request<Client[]>('/api/clients');
    },

    create(body: NewClientBody): Promise<Client> {
      return request<Client>('/api/clients', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },

    update(id: string, body: UpdateClientBody): Promise<Client> {
      return request<Client>(`/api/clients/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
    },

    sentLog(id: string): Promise<SentLogEntry[]> {
      return request<SentLogEntry[]>(`/api/clients/${id}/sent-log`);
    },

    addNote(id: string, body: NewNoteBody): Promise<{ ok: boolean; bullet: string }> {
      return request<{ ok: boolean; bullet: string }>(`/api/clients/${id}/notes`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },
  },
};
