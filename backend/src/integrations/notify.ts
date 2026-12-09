import type { OAuth2Client } from "google-auth-library";
import type { StaffNotifier } from "./ports.js";

type Message = { subject: string; text: string };

async function postJson(url: string, body: unknown, what: string) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${what} refused the message: ${res.status} ${await res.text()}`);
}

/** Slack incoming webhook. */
export class SlackNotifier implements StaffNotifier {
  constructor(private readonly webhookUrl: string) {}
  async notify(m: Message) {
    await postJson(this.webhookUrl, { text: `*${m.subject}*\n${m.text}` }, "Slack");
  }
}

/** Microsoft Teams "Post to a channel when a webhook request is received" workflow. */
export class TeamsNotifier implements StaffNotifier {
  constructor(private readonly webhookUrl: string) {}
  async notify(m: Message) {
    await postJson(
      this.webhookUrl,
      {
        type: "message",
        attachments: [
          {
            contentType: "application/vnd.microsoft.card.adaptive",
            content: {
              $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
              type: "AdaptiveCard",
              version: "1.4",
              body: [
                { type: "TextBlock", text: m.subject, weight: "Bolder", wrap: true },
                { type: "TextBlock", text: m.text, wrap: true },
              ],
            },
          },
        ],
      },
      "Teams",
    );
  }
}

/**
 * Email from the firm's own Google account through the Gmail API. Needs the
 * https://www.googleapis.com/auth/gmail.send scope on GOOGLE_REFRESH_TOKEN.
 */
export class GmailNotifier implements StaffNotifier {
  constructor(
    private readonly auth: OAuth2Client,
    private readonly to: string[],
  ) {}
  async notify(m: Message) {
    const mime = [
      `To: ${this.to.join(", ")}`,
      `Subject: =?UTF-8?B?${Buffer.from(m.subject).toString("base64")}?=`,
      "MIME-Version: 1.0",
      'Content-Type: text/plain; charset="UTF-8"',
      "",
      m.text,
    ].join("\r\n");
    await this.auth.request({
      url: "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
      method: "POST",
      data: { raw: Buffer.from(mime).toString("base64url") },
    });
  }
}

/** Sends to every configured channel; one failing doesn't stop the others. */
export class AllNotifiers implements StaffNotifier {
  constructor(readonly channels: { name: string; notifier: StaffNotifier }[]) {}
  async notify(m: Message) {
    const results = await Promise.allSettled(this.channels.map((c) => c.notifier.notify(m)));
    const failed = results.flatMap((r, i) =>
      r.status === "rejected" ? [`${this.channels[i]!.name}: ${String(r.reason)}`] : [],
    );
    if (failed.length === this.channels.length) throw new Error(`No reminder was delivered. ${failed.join("; ")}`);
    if (failed.length) console.warn(`Some reminders failed: ${failed.join("; ")}`);
  }
}
