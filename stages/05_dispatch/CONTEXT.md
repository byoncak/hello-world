# Stage 5: Dispatch

## Role
Sends the case summary to the client via Twilio SMS, records last_contacted, and
appends to the per-client Sent log.

## Mode
Scheduled. backend/src/stages/dispatch.ts. The weekly-digest Trigger.dev task runs
Mondays 9:00 firm time and starts one dispatch-client task per due client.

## Send safety
A "sending" row is logged before the SMS goes out and a "sent" row after. If a
period's latest row is "sending" (outcome unknown), dispatch does not resend and
the run is flagged for review. Only a definite refusal from Twilio (4xx) is
logged as "failed" and retried.

## Inputs
- Layer 4 (working): ../04_digest/output/case-summary.md
- Layer 3 (reference): ../../shared/client-registry.md (phone_e164, Sent log)
- Layer 3 (reference): ../../_config/voice.md (final length/format check)

## Process
- Re-read last_contacted; skip if already sent for this period (idempotency).
- Look up phone_e164 (col D); send the SMS via Twilio.
- On success: write last_contacted (col H) for the client's row.
- Append a row to the Sent log: client_id, sent_at, period, message, status.
  (CSV-style "sent" tab so the front end can filter to one client and display history.)

## Outputs
- Sent SMS to client
- New row in the Sent log (also dispatch-log.json -> output/ for local runs)

## Review Gate
End of digest mode. The Sent log is the audit trail and the double-send guard.
