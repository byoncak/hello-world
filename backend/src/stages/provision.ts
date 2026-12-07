import { NewClientBody } from "../schema/client.js";
import type { CaseFiles, ClientRegistry, ClientRow } from "../integrations/ports.js";

export interface ProvisionDeps {
  registry: ClientRegistry;
  files: CaseFiles;
}

export interface ProvisionResult {
  status: "created" | "already_exists";
  client: ClientRow;
}

/** Stage 00. @see stages/00_provision/CONTEXT.md */
export async function provisionClient(
  input: unknown,
  deps: ProvisionDeps,
): Promise<ProvisionResult> {
  const body = NewClientBody.parse(input);
  const name = body.name.trim();

  // A retry after a partial failure must not create a second row.
  const existing = await deps.registry.listClients();
  const dup = existing.find((c) => c.phone_e164 === body.phone_e164);
  if (dup) return { status: "already_exists", client: dup };

  const { folderId } = await deps.files.createClientFolder(name);
  await deps.files.createUpdatesDoc(folderId, {
    name,
    email: body.email,
    phone_e164: body.phone_e164,
  });

  // The Sheet row is written last: it is the commit point that makes the client exist.
  const client: ClientRow = {
    client_id: nextClientId(existing),
    name,
    email: body.email,
    phone_e164: body.phone_e164,
    frequency: body.frequency,
    folder_id: folderId,
    active: true,
    last_contacted: null,
  };
  await deps.registry.appendClient(client);
  return { status: "created", client };
}

export function nextClientId(rows: readonly { client_id: string }[]): string {
  let max = 0;
  for (const r of rows) {
    const m = /^C(\d+)$/.exec(r.client_id.trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `C${String(max + 1).padStart(3, "0")}`;
}
