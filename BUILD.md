# CaseBrief — Implementation Plan (Option B)

n8n is the spine; the backend is one smart endpoint (plus optional matcher).
Each item maps to a stage contract.

## 0. Foundation
- [ ] n8n instance (self-hosted) with Google (Drive/Docs/Sheets) + Twilio creds.
- [ ] Service account shared on the Injury Cases folder + Client Database Sheet.
- [ ] Backend project (TS/Node, express, zod). One real route: POST /summarize.
- [ ] Confirm Sheet has "clients" (A-H) and "sent" (client_id, sent_at, period,
      message, status) tabs per shared/client-registry.md.

## 1. Provision (n8n) — stage 00
- [ ] Webhook "add client" -> create folder -> copy Template -> rename "Updates"
      -> fill Info section -> append clients row (active=TRUE) -> return client_id.

## 2. Capture (n8n + backend) — stages 01-03
- [ ] 01_intake: parse message (in backend or an n8n function) -> StructuredNote;
      classify category, default ambiguous -> "internal".
- [ ] 02_route: Sheet lookup by name/phone -> folder_id; find Updates doc;
      cross-check Info section; disambiguation branch.
- [ ] 03_capture: append formatted bullet to Updates doc; confirm to chat.

## 3. Digest (backend + n8n) — stages 04-05
- [ ] 04_digest: backend /summarize — read bullets since last_contacted, drop
      "internal", summarize per voice.md + template; "no updates" branch.
- [ ] 05_dispatch (n8n): for each due+active client -> call /summarize ->
      Twilio send -> write last_contacted -> append Sent-log row.
- [ ] Scheduler: weekly/biweekly sweep per schedule-rules.md; idempotency check.

## 4. Front end
- [ ] Add Client form -> n8n provision webhook.
- [ ] Client list (reads clients tab) with active toggle + frequency.
- [ ] Click a client -> note entry (form/chat) -> capture path.
- [ ] Client detail shows the Sent log (filter sent tab by client_id) — CSV-style.

## 5. Hardening
- [ ] Idempotency: re-check last_contacted before send.
- [ ] Audit: Sent tab is the record of every send + every skip.
- [ ] Tests: /summarize must never emit internal-note content (fixture test).
