import { SmsRejectedError, type SmsSender } from "./ports.js";

export interface TwilioConfig {
  accountSid: string;
  authToken: string;
  fromNumber: string;
}

export class TwilioSms implements SmsSender {
  constructor(private readonly cfg: TwilioConfig) {}

  async send(to: string, body: string) {
    const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(this.cfg.accountSid)}/Messages.json`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization:
          "Basic " + Buffer.from(`${this.cfg.accountSid}:${this.cfg.authToken}`).toString("base64"),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ From: this.cfg.fromNumber, To: to, Body: body }),
    });
    const json = (await res.json().catch(() => ({}))) as { sid?: string; message?: string; code?: number };
    if (!res.ok) {
      const detail = `HTTP ${res.status}${json.code ? `, code ${json.code}` : ""}: ${json.message ?? "no detail"}`;
      // A 4xx is a definite refusal. A 5xx might still have queued the message.
      if (res.status < 500) throw new SmsRejectedError(`Twilio refused the message (${detail})`, res.status);
      throw new Error(`Twilio server error, delivery unknown (${detail})`);
    }
    if (!json.sid) throw new Error("Twilio accepted the request but returned no message sid");
    return { sid: json.sid };
  }
}
