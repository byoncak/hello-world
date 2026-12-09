import { afterEach, describe, expect, it, vi } from "vitest";
import { AllNotifiers, SlackNotifier, TeamsNotifier } from "../src/integrations/notify.js";
import type { StaffNotifier } from "../src/integrations/ports.js";
import { staffNotifier } from "../src/trigger/deps.js";

const MSG = { subject: "Subject", text: "Body" };

afterEach(() => vi.unstubAllGlobals());

function stubFetch(status = 200) {
  const calls: { url: string; body: any }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)) });
    return new Response("ok", { status });
  });
  return calls;
}

describe("staff notifiers", () => {
  it("posts plain text to Slack", async () => {
    const calls = stubFetch();
    await new SlackNotifier("https://hooks.slack.test/x").notify(MSG);
    expect(calls).toEqual([{ url: "https://hooks.slack.test/x", body: { text: "*Subject*\nBody" } }]);
  });

  it("posts an Adaptive Card to a Teams workflow", async () => {
    const calls = stubFetch();
    await new TeamsNotifier("https://teams.test/x").notify(MSG);
    const card = calls[0]!.body.attachments[0];
    expect(card.contentType).toBe("application/vnd.microsoft.card.adaptive");
    expect(card.content.body.map((b: any) => b.text)).toEqual(["Subject", "Body"]);
  });

  it("reports a refused message", async () => {
    stubFetch(400);
    await expect(new SlackNotifier("https://hooks.slack.test/x").notify(MSG)).rejects.toThrow("Slack refused");
  });

  it("delivers to the other channels when one fails", async () => {
    const ok: StaffNotifier & { sent: number } = { sent: 0, async notify() { this.sent++; } };
    const bad: StaffNotifier = { async notify() { throw new Error("down"); } };
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await new AllNotifiers([{ name: "Bad", notifier: bad }, { name: "Ok", notifier: ok }]).notify(MSG);
    expect(ok.sent).toBe(1);
    await expect(new AllNotifiers([{ name: "Bad", notifier: bad }]).notify(MSG)).rejects.toThrow("No reminder");
  });

  it("is off unless a channel is configured", () => {
    expect(staffNotifier({})).toBeNull();
    const n = staffNotifier({ REMINDER_SLACK_WEBHOOK_URL: "https://s", REMINDER_TEAMS_WEBHOOK_URL: "https://t" });
    expect((n as AllNotifiers).channels.map((c) => c.name)).toEqual(["Slack", "Teams"]);
  });
});
