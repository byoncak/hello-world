# CaseBrief — Implementation Plan

All stage logic is TypeScript in backend/src/stages/, run as Trigger.dev tasks
(backend/src/trigger/tasks.ts). Each item maps to a stage contract.
Deployment steps: setup/trigger-dev.md.

## 0. Foundation
- [x] Backend project (TS/Node, express, zod). POST /summarize, POST /match.
- [x] Trigger.dev config + tasks.
- [ ] Trigger.dev project ref in backend/trigger.config.ts; env vars set in the dashboard.
- [ ] Google OAuth client + refresh token for the firm's account.
- [ ] Confirm Sheet has "clients" (A-H) and "sent" (client_id, sent_at, period,
      message, status) tabs per shared/client-registry.md.

## 1. Provision — stage 00
- [x] provision-client: create folder -> copy Template as "Updates" -> fill Info
      -> append clients row (active=TRUE) -> return client_id.

## 2. Capture — stages 01-03
- [ ] 01_intake: parse a free-text chat message -> StructuredNote;
      classify category, default ambiguous -> "internal".
- [x] 02_route: client_id -> folder_id -> Updates doc; Info cross-check.
- [ ] 02_route from free text: use /match; disambiguation branch.
- [x] 03_capture: append formatted bullet to Updates doc (append-only).

## 3. Digest — stages 04-05
- [x] 04_digest: read bullets since last_contacted, drop "internal",
      summarize per voice.md + template; "no updates" branch.
- [x] 05_dispatch: Sent-log guard -> Twilio send -> append Sent-log row
      -> write last_contacted.
- [x] weekly-digest schedule: Mondays 9:00 firm time per schedule-rules.md.

## 4. Front end
- [ ] Add Client form -> provision-client.
- [ ] Client list (reads clients tab) with active toggle + frequency.
- [ ] Click a client -> note entry (form/chat) -> capture-note.
- [ ] Client detail shows the Sent log (filter sent tab by client_id).

## 5. Hardening
- [x] Idempotency: Sent-log check per period; never resend an unknown outcome.
- [x] Audit: Sent tab records every send, failure and skip.
- [x] Tests: internal-note content never reaches an SMS (fixture tests).
- [ ] Trigger.dev failure alerts (email/Slack) configured in the dashboard.
