import { z } from "zod";
import { NewNoteBody } from "../schema/client.js";
import { parseBullet } from "../bullets/parse.js";
import { normalizeName } from "../match/fuzzy.js";
import type { CaseFiles, ClientRegistry } from "../integrations/ports.js";

export const CaptureInput = NewNoteBody.extend({ client_id: z.string().min(1) });
export type CaptureInput = z.infer<typeof CaptureInput>;

export interface CaptureDeps {
  registry: ClientRegistry;
  files: CaseFiles;
  today: () => string;
}

export interface CaptureResult {
  status: "appended" | "already_appended";
  client_id: string;
  doc_id: string;
  bullet: string;
}

/** Stages 02 (route by client_id) + 03 (append-only write). @see stages/03_capture/CONTEXT.md */
export async function captureNote(input: unknown, deps: CaptureDeps): Promise<CaptureResult> {
  const note = CaptureInput.parse(input);

  const client = await deps.registry.getClient(note.client_id);
  if (!client) throw new Error(`Unknown client ${note.client_id}`);
  if (!client.folder_id) throw new Error(`Client ${note.client_id} has no Drive folder`);

  const bullet = formatBullet({
    date: note.date ?? deps.today(),
    category: note.category,
    body: note.note_body,
    capturedBy: note.captured_by,
  });

  const { docId, text } = await deps.files.readUpdatesDoc(client.folder_id);

  const docName = infoName(text);
  if (docName !== null && normalizeName(docName) !== normalizeName(client.name)) {
    throw new Error(
      `Updates doc Info says "${docName}" but the Sheet row for ${client.client_id} is ` +
        `"${client.name}". Not writing; fix the mismatch first.`,
    );
  }

  // A retried run must not append the same bullet twice.
  if (lastNonEmptyLine(text) === bullet) {
    return { status: "already_appended", client_id: client.client_id, doc_id: docId, bullet };
  }

  await deps.files.appendLine(client.folder_id, bullet);
  return { status: "appended", client_id: client.client_id, doc_id: docId, bullet };
}

/** - [YYYY-MM-DD] (category) note_body  -- captured_by   @see shared/note-schema.md */
export function formatBullet(b: {
  date: string;
  category: string;
  body: string;
  capturedBy: string;
}): string {
  const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
  // "--" separates the author, so it cannot appear inside the body.
  const body = oneLine(b.body).replace(/--+/g, "-");
  const line = `- [${b.date}] (${b.category}) ${body}  -- ${oneLine(b.capturedBy)}`;
  if (!parseBullet(line).ok) throw new Error(`Formatted bullet does not parse: ${line}`);
  return line;
}

function infoName(text: string): string | null {
  const m = /^\s*Name:\s*(.+?)\s*$/m.exec(text);
  return m?.[1] ?? null;
}

function lastNonEmptyLine(text: string): string | null {
  const lines = text.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
  return lines[lines.length - 1] ?? null;
}
