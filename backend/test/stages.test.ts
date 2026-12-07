import { describe, it, expect } from "vitest";
import { FakeSummarizer } from "../src/digest/fake-summarizer.js";
import { MemoryCaseFiles, MemoryRegistry, MemorySms } from "../src/integrations/memory.js";
import { SmsRejectedError, type ClientRow } from "../src/integrations/ports.js";
import { provisionClient, nextClientId } from "../src/stages/provision.js";
import { captureNote, formatBullet } from "../src/stages/capture.js";
import { dispatchClient, planDigest, type DispatchDeps } from "../src/stages/dispatch.js";
import { isDue, newBulletLines, periodFor } from "../src/stages/schedule.js";

const TZ = "America/Denver";
// Monday 2026-12-07 09:00 in Denver.
const RUN = new Date("2026-12-07T16:00:00Z");
const PERIOD = "2026-12-07";
const SECRET = "Partner thinks liability is weak; hold settlement talks";

function maria(overrides: Partial<ClientRow> = {}): ClientRow {
  return {
    client_id: "C001",
    name: "Maria Gonzalez",
    email: "maria@example.com",
    phone_e164: "+13035550101",
    frequency: "weekly",
    folder_id: "f1",
    active: true,
    last_contacted: "2026-11-30T16:00:00Z",
    ...overrides,
  };
}

const MARIA_DOC = [
  "Info",
  "Name: Maria Gonzalez",
  "Email: maria@example.com",
  "Phone: +13035550101",
  "",
  "Case notes",
  "- [2026-11-25] (filing) Filed the complaint  -- jdoe",
  "- [2026-12-02] (court_event) Court set a scheduling conference for Jan 12  -- jdoe",
  `- [2026-12-03] (internal) ${SECRET}  -- jdoe`,
  "",
].join("\n");

function setup(client: ClientRow = maria()) {
  const registry = new MemoryRegistry([client]);
  const files = new MemoryCaseFiles();
  files.seed("f1", client.name, MARIA_DOC);
  const sms = new MemorySms();
  const deps: DispatchDeps = {
    registry,
    files,
    sms,
    summary: {
      summarizer: new FakeSummarizer(),
      defaultFirmContactLine: "Questions? Call (303) 555-0100.",
      defaultOnNoUpdates: "send",
    },
    timeZone: TZ,
    now: () => RUN,
  };
  return { registry, files, sms, deps };
}

describe("provision (stage 00)", () => {
  const body = { name: "Linda Park", email: "lpark@example.com", phone_e164: "+14155550147", frequency: "biweekly" };

  it("creates the folder, fills the Updates doc, then adds the Sheet row", async () => {
    const { registry, files } = setup();
    const res = await provisionClient(body, { registry, files });

    expect(res.status).toBe("created");
    expect(res.client).toMatchObject({ client_id: "C002", active: true, last_contacted: null, frequency: "biweekly" });
    const { text } = await files.readUpdatesDoc(res.client.folder_id);
    expect(text).toContain("Name: Linda Park");
    expect(text).toContain("Phone: +14155550147");
    expect(registry.clients).toHaveLength(2);
  });

  it("does not create a second client when retried", async () => {
    const { registry, files } = setup();
    await provisionClient(body, { registry, files });
    const again = await provisionClient(body, { registry, files });
    expect(again.status).toBe("already_exists");
    expect(registry.clients).toHaveLength(2);
    expect(files.folders.size).toBe(2);
  });

  it("rejects a phone number that is not E.164", async () => {
    const { registry, files } = setup();
    await expect(provisionClient({ ...body, phone_e164: "415-555-0147" }, { registry, files })).rejects.toThrow();
  });

  it("numbers client ids after the highest existing one", () => {
    expect(nextClientId([{ client_id: "C001" }, { client_id: "C009" }, { client_id: "X1" }])).toBe("C010");
    expect(nextClientId([])).toBe("C001");
  });
});

describe("capture (stages 02 + 03)", () => {
  const note = { client_id: "C001", category: "filing", note_body: "Sent the demand\nletter", captured_by: "asmith" };
  const today = () => "2026-12-08";

  it("appends one formatted bullet at the end of the doc", async () => {
    const { registry, files } = setup();
    const res = await captureNote(note, { registry, files, today });
    expect(res.bullet).toBe("- [2026-12-08] (filing) Sent the demand letter  -- asmith");
    const { text } = await files.readUpdatesDoc("f1");
    expect(text.startsWith(MARIA_DOC)).toBe(true);
    expect(text.trimEnd().endsWith(res.bullet)).toBe(true);
  });

  it("does not append the same bullet twice when retried", async () => {
    const { registry, files } = setup();
    await captureNote(note, { registry, files, today });
    const again = await captureNote(note, { registry, files, today });
    expect(again.status).toBe("already_appended");
    const { text } = await files.readUpdatesDoc("f1");
    expect(text.split(again.bullet).length - 1).toBe(1);
  });

  it("refuses to write when the doc's Info name disagrees with the Sheet", async () => {
    const { registry, files } = setup(maria({ name: "Maria Lopez" }));
    await expect(captureNote(note, { registry, files, today })).rejects.toThrow(/Not writing/);
    const { text } = await files.readUpdatesDoc("f1");
    expect(text).toBe(MARIA_DOC);
  });

  it("refuses an unknown client", async () => {
    const { registry, files } = setup();
    await expect(captureNote({ ...note, client_id: "C999" }, { registry, files, today })).rejects.toThrow(/Unknown client/);
  });

  it("keeps the author separator unambiguous", () => {
    expect(formatBullet({ date: "2026-12-08", category: "other", body: "a -- b", capturedBy: "x" })).toBe(
      "- [2026-12-08] (other) a - b  -- x",
    );
  });
});

describe("dispatch (stages 04 + 05)", () => {
  it("sends only new, client-facing notes and logs the send", async () => {
    const { registry, sms, deps } = setup();
    const res = await dispatchClient({ client_id: "C001", period: PERIOD }, deps);

    expect(res.status).toBe("sent");
    expect(sms.outbox).toHaveLength(1);
    const body = sms.outbox[0]!.body;
    expect(body).toContain("scheduling conference");
    expect(body).not.toContain("Filed the complaint"); // before last_contacted
    expect(body).not.toContain(SECRET); // internal
    expect(res.withheld).toBe(1);

    expect(registry.sent.map((s) => s.status)).toEqual(["sending", "sent"]);
    expect(registry.clients[0]!.last_contacted).toBe(RUN.toISOString());
  });

  it("never sends twice for the same period", async () => {
    const { sms, deps } = setup();
    await dispatchClient({ client_id: "C001", period: PERIOD }, deps);
    const again = await dispatchClient({ client_id: "C001", period: PERIOD }, deps);
    expect(again.status).toBe("already_sent");
    expect(sms.outbox).toHaveLength(1);
  });

  it("does not resend when an earlier attempt's outcome is unknown", async () => {
    const { registry, sms, deps } = setup();
    sms.failNext = new Error("socket hang up");
    await expect(dispatchClient({ client_id: "C001", period: PERIOD }, deps)).rejects.toThrow();
    const retry = await dispatchClient({ client_id: "C001", period: PERIOD }, deps);
    expect(retry.status).toBe("needs_review");
    expect(sms.outbox).toHaveLength(0);
    expect(registry.sent.map((s) => s.status)).toEqual(["sending"]);
  });

  it("retries after a definite refusal from the SMS provider", async () => {
    const { registry, sms, deps } = setup();
    sms.failNext = new SmsRejectedError("rate limited", 429);
    await expect(dispatchClient({ client_id: "C001", period: PERIOD }, deps)).rejects.toThrow(SmsRejectedError);
    const retry = await dispatchClient({ client_id: "C001", period: PERIOD }, deps);
    expect(retry.status).toBe("sent");
    expect(sms.outbox).toHaveLength(1);
    expect(registry.sent.map((s) => s.status)).toEqual(["sending", "failed", "sending", "sent"]);
  });

  it("logs a skip when there is nothing to tell the client and the firm skips quiet weeks", async () => {
    const { registry, sms, deps } = setup(maria({ last_contacted: "2026-12-03T23:00:00Z" }));
    deps.now = () => new Date("2026-12-14T16:00:00Z");
    deps.summary.defaultOnNoUpdates = "skip";
    const res = await dispatchClient({ client_id: "C001", period: "2026-12-14" }, deps);
    expect(res.status).toBe("skipped");
    expect(sms.outbox).toHaveLength(0);
    expect(registry.sent).toMatchObject([{ status: "skipped", period: "2026-12-14" }]);
  });

  it("skips paused, inactive and recently contacted clients without logging", async () => {
    for (const c of [
      maria({ frequency: "paused" }),
      maria({ active: false }),
      maria({ last_contacted: "2026-12-05T16:00:00Z" }),
    ]) {
      const { registry, sms, deps } = setup(c);
      const res = await dispatchClient({ client_id: "C001", period: PERIOD }, deps);
      expect(["inactive", "not_due"]).toContain(res.status);
      expect(sms.outbox).toHaveLength(0);
      expect(registry.sent).toHaveLength(0);
    }
  });

  it("plans only due clients", async () => {
    const { registry, deps } = setup();
    registry.clients.push(maria({ client_id: "C002", frequency: "biweekly", last_contacted: "2026-11-30T16:00:00Z" }));
    registry.clients.push(maria({ client_id: "C003", last_contacted: null }));
    expect(await planDigest(deps)).toEqual([
      { client_id: "C001", period: PERIOD },
      { client_id: "C003", period: PERIOD },
    ]);
  });
});

describe("schedule rules", () => {
  it("uses the Monday of the firm-local week as the period", () => {
    expect(periodFor(RUN, TZ)).toBe("2026-12-07");
    expect(periodFor(new Date("2026-12-13T23:00:00Z"), TZ)).toBe("2026-12-07"); // Sun afternoon in Denver
    expect(periodFor(new Date("2026-12-14T06:00:00Z"), TZ)).toBe("2026-12-07"); // still Sun night in Denver
  });

  it("treats bi-weekly as at least 13 days since the last send", () => {
    const c = maria({ frequency: "biweekly", last_contacted: "2026-11-30T16:00:00Z" });
    expect(isDue(c, RUN)).toBe(false);
    expect(isDue(c, new Date("2026-12-14T16:00:00Z"))).toBe(true);
  });

  it("windows bullets by the firm-local date of the last send", () => {
    // 2026-12-02 03:00Z is still Dec 1 in Denver, so Dec 2 bullets are new.
    expect(newBulletLines(MARIA_DOC, "2026-12-02T03:00:00Z", TZ)).toHaveLength(2);
    expect(newBulletLines(MARIA_DOC, null, TZ)).toHaveLength(3);
  });
});
