import { describe, it, expect } from "vitest";
import { MemoryCaseFiles, MemoryRegistry } from "../src/integrations/memory.js";
import type { ClientRow } from "../src/integrations/ports.js";
import { provisionClient } from "../src/stages/provision.js";
import {
  infoReminderText,
  parseClientInfo,
  planNextInfoCheck,
  registerFromFolder,
  toE164,
  watchClientFolders,
} from "../src/stages/folder-intake.js";

const NOW = new Date("2026-12-09T17:00:00Z");
const OPTS = { now: NOW, createdAfter: new Date("2026-12-08T00:00:00Z"), minAgeMs: 2 * 60_000 };
const TEN_MIN_AGO = "2026-12-09T16:50:00Z";

function existingClient(): ClientRow {
  return {
    client_id: "C001",
    name: "Maria Gonzalez",
    email: "maria@example.com",
    phone_e164: "+13035550101",
    frequency: "weekly",
    folder_id: "f1",
    active: true,
    last_contacted: null,
  };
}

function setup() {
  const registry = new MemoryRegistry([existingClient()]);
  const files = new MemoryCaseFiles();
  files.seed("f1", "Maria Gonzalez", "Info\nName: Maria Gonzalez\n", "2026-12-08T10:00:00Z");
  return { registry, files, deps: { registry, files } };
}

async function fillInfo(files: MemoryCaseFiles, folderId: string, email: string, phone: string) {
  const { docId, text } = await files.readUpdatesDoc(folderId);
  files.docs.set(
    docId,
    text.replace(/^Email: .*$/m, `Email: ${email}`).replace(/^Phone: .*$/m, `Phone: ${phone}`),
  );
}

describe("watchClientFolders", () => {
  it("gives a new hand-made folder an Updates doc with its name and blank contact lines", async () => {
    const { files, deps } = setup();
    files.seedEmptyFolder("f2", "Jane Doe ", TEN_MIN_AGO);

    const res = await watchClientFolders(deps, OPTS);

    expect(res).toEqual({ docsCreated: ["f2"], pending: ["f2"], tooYoung: [] });
    const { text } = await files.readUpdatesDoc("f2");
    expect(text).toContain("Name: Jane Doe\nEmail: \nPhone: \n");
  });

  it("does not make a second doc on the next run, but keeps the folder pending", async () => {
    const { files, deps } = setup();
    files.seedEmptyFolder("f2", "Jane Doe", TEN_MIN_AGO);
    await watchClientFolders(deps, OPTS);

    const res = await watchClientFolders(deps, OPTS);
    expect(res).toEqual({ docsCreated: [], pending: ["f2"], tooYoung: [] });
  });

  it("leaves registered, too-new and pre-existing folders alone", async () => {
    const { files, deps } = setup();
    files.seedEmptyFolder("young", "Just Made", "2026-12-09T16:59:30Z");
    files.seedEmptyFolder("old", "Old Client", "2025-06-01T00:00:00Z");

    const res = await watchClientFolders(deps, OPTS);
    expect(res).toEqual({ docsCreated: [], pending: [], tooYoung: ["young"] });
    expect(await files.hasUpdatesDoc("young")).toBe(false);
    expect(await files.hasUpdatesDoc("old")).toBe(false);
  });

  it("ignores a folder made by provision-client, which has its row already", async () => {
    const { registry, files, deps } = setup();
    const p = await provisionClient(
      { name: "Linda Park", email: "lpark@example.com", phone_e164: "+14155550147", frequency: "weekly" },
      { registry, files },
    );
    const res = await watchClientFolders(deps, { ...OPTS, now: new Date(Date.now() + 3_600_000) });
    expect(res.pending).not.toContain(p.client.folder_id);
  });
});

describe("registerFromFolder", () => {
  async function pendingFolder() {
    const s = setup();
    s.files.seedEmptyFolder("f2", "Jane Doe", TEN_MIN_AGO);
    await watchClientFolders(s.deps, OPTS);
    return s;
  }

  it("waits while Email and Phone are blank", async () => {
    const { registry, deps } = await pendingFolder();
    expect(await registerFromFolder("f2", deps)).toEqual({
      status: "incomplete",
      missing: ["email", "phone"],
      folder_name: "Jane Doe",
      doc_id: expect.any(String),
    });
    expect(registry.clients).toHaveLength(1);
  });

  it("waits while only part of the info is there", async () => {
    const { files, deps } = await pendingFolder();
    await fillInfo(files, "f2", "jane@example.com", "");
    expect(await registerFromFolder("f2", deps)).toMatchObject({ status: "incomplete", missing: ["phone"] });
  });

  it("adds a paused, inactive row once the info is complete", async () => {
    const { registry, files, deps } = await pendingFolder();
    await fillInfo(files, "f2", "jane@example.com", "(720) 555-0199");

    const res = await registerFromFolder("f2", deps);

    expect(res).toEqual({
      status: "registered",
      client: {
        client_id: "C002",
        name: "Jane Doe",
        email: "jane@example.com",
        phone_e164: "+17205550199",
        frequency: "paused",
        folder_id: "f2",
        active: false,
        last_contacted: null,
      },
    });
    expect(registry.clients).toHaveLength(2);
    expect((await registerFromFolder("f2", deps)).status).toBe("already_registered");
    expect(registry.clients).toHaveLength(2);
  });

  it("refuses a phone number that is already another client's", async () => {
    const { registry, files, deps } = await pendingFolder();
    await fillInfo(files, "f2", "jane@example.com", "303-555-0101");
    expect(await registerFromFolder("f2", deps)).toEqual({
      status: "duplicate_phone",
      other_client_id: "C001",
      other_client_name: "Maria Gonzalez",
      folder_name: "Jane Doe",
      doc_id: expect.any(String),
    });
    expect(registry.clients).toHaveLength(1);
  });

  it("stops when the folder is gone", async () => {
    const { files, deps } = await pendingFolder();
    files.folders.delete("f2");
    expect(await registerFromFolder("f2", deps)).toEqual({ status: "folder_gone" });
  });
});

describe("parseClientInfo", () => {
  it("reads values on the label line or the line after it", () => {
    const info = parseClientInfo("Client Info\nName: Jane Doe\nEmail:\njane@example.com\nPhone: +1 720 555 0199\n\nCase notes\n");
    expect(info).toEqual({ name: "Jane Doe", email: "jane@example.com", phone_e164: "+17205550199", missing: [] });
  });

  it("treats placeholders, bad emails and short numbers as missing", () => {
    const info = parseClientInfo("Name: {{CLIENT_NAME}}\nEmail: jane at example\nPhone: 555-0199\n");
    expect(info.missing).toEqual(["name", "email", "phone"]);
  });

  it("normalizes US phone formats", () => {
    expect(toE164("(303) 555-0101")).toBe("+13035550101");
    expect(toE164("1-303-555-0101")).toBe("+13035550101");
    expect(toE164("+44 20 7946 0958")).toBe("+442079460958");
    expect(toE164("555-0101")).toBeNull();
  });
});

describe("planNextInfoCheck", () => {
  const start = "2026-12-09T10:00:00Z";
  const at = (h: number) => new Date(Date.parse(start) + h * 3_600_000);
  const opts = { reminderAfterMs: 4 * 3_600_000, canRemind: true };

  it("checks every 10 minutes for the first day, then hourly", () => {
    expect(planNextInfoCheck({ started_at: start }, at(1), opts).delayMinutes).toBe(10);
    expect(planNextInfoCheck({ started_at: start }, at(23.9), opts).delayMinutes).toBe(10);
    expect(planNextInfoCheck({ started_at: start }, at(24), opts).delayMinutes).toBe(60);
  });

  it("reminds after the delay, then once a day", () => {
    expect(planNextInfoCheck({ started_at: start }, at(3.9), opts).remind).toBe(false);
    expect(planNextInfoCheck({ started_at: start }, at(4), opts).remind).toBe(true);
    const reminded = { started_at: start, last_reminder_at: at(4).toISOString() };
    expect(planNextInfoCheck(reminded, at(27.9), opts).remind).toBe(false);
    expect(planNextInfoCheck(reminded, at(28), opts).remind).toBe(true);
  });

  it("never reminds when no channel is set up", () => {
    expect(planNextInfoCheck({ started_at: start }, at(30), { ...opts, canRemind: false }).remind).toBe(false);
  });
});

describe("infoReminderText", () => {
  it("names the folder, what is missing, and links the doc", () => {
    const m = infoReminderText(
      { status: "incomplete", folder_name: "Jane Doe", doc_id: "abc", missing: ["email", "phone"] },
      5 * 3_600_000,
    );
    expect(m.subject).toBe('BriefCase: "Jane Doe" still needs the client\'s email and phone number');
    expect(m.text).toContain("created 5 hours ago");
    expect(m.text).toContain("https://docs.google.com/document/d/abc/edit");
    expect(
      infoReminderText({ status: "incomplete", folder_name: "X", doc_id: "d", missing: ["phone"] }, 72 * 3_600_000).text,
    ).toContain("3 days ago");
  });

  it("says whose number it is when the phone is a duplicate", () => {
    const m = infoReminderText(
      {
        status: "duplicate_phone",
        other_client_id: "C002",
        other_client_name: "Bruce Wayne",
        folder_name: "Test Folder 3",
        doc_id: "d",
      },
      4 * 3_600_000,
    );
    expect(m.subject).toBe('BriefCase: "Test Folder 3" has another client\'s phone number');
    expect(m.text).toContain("Bruce Wayne (C002)");
  });

  it("registers the folder once its duplicate phone is corrected", async () => {
    const s = setup();
    s.files.seedEmptyFolder("f2", "Jane Doe", TEN_MIN_AGO);
    await watchClientFolders(s.deps, OPTS);
    await fillInfo(s.files, "f2", "jane@example.com", "303-555-0101");
    expect((await registerFromFolder("f2", s.deps)).status).toBe("duplicate_phone");
    await fillInfo(s.files, "f2", "jane@example.com", "720-555-0199");
    expect((await registerFromFolder("f2", s.deps)).status).toBe("registered");
  });
});
