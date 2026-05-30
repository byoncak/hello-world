import { z } from "zod";

export const Frequency = z.enum(["weekly", "biweekly", "paused"]);
export type Frequency = z.infer<typeof Frequency>;

export const Client = z.object({
  client_id: z.string(),
  name: z.string(),
  email: z.string(),
  phone_e164: z.string(),
  frequency: Frequency,
  folder_id: z.string().nullable(),
  active: z.boolean(),
  last_contacted: z.string().nullable(),
});
export type Client = z.infer<typeof Client>;

export const SentLogEntry = z.object({
  client_id: z.string(),
  sent_at: z.string(),
  period: z.string(),
  message: z.string(),
  status: z.enum(["sent", "skipped", "no_updates"]),
});
export type SentLogEntry = z.infer<typeof SentLogEntry>;

export const NewClientBody = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Invalid email address"),
  phone_e164: z
    .string()
    .regex(/^\+\d{10,15}$/, "Must be E.164 format, e.g. +13035550001"),
  frequency: z.enum(["weekly", "biweekly"]),
});
export type NewClientBody = z.infer<typeof NewClientBody>;

export const UpdateClientBody = z.object({
  active: z.boolean().optional(),
  frequency: Frequency.optional(),
});
export type UpdateClientBody = z.infer<typeof UpdateClientBody>;

export const NewNoteBody = z.object({
  category: z.enum(["filing", "client_contact", "court_event", "internal", "other"]),
  note_body: z.string().min(1, "Note text is required"),
  captured_by: z.string().min(1, "Your name is required"),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});
export type NewNoteBody = z.infer<typeof NewNoteBody>;
