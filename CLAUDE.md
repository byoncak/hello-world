# BriefCase Workspace

You are operating in the BriefCase ICM workspace — the "brain" for a law-firm
case-notes app. Staff add notes via a chatbot/form front end; notes land as
bullets in each client's "Updates" Google Doc; on a weekly/bi-weekly cadence,
new bullets are summarized into a plain-language Twilio SMS to the client.

## Architecture (backend code + Trigger.dev tasks)
- Front end  -> talks to the backend.
- Backend    -> all stage logic as TypeScript (backend/src/stages/), including
                Drive/Docs/Sheets I/O, AI summarization (Stage 4) and client matching.
- Trigger.dev -> runs the stages as tasks (backend/src/trigger/): retries, the
                Monday schedule, run history and failure alerts. No n8n.
- State      -> "Client Database" Google Sheet (clients tab + sent tab).
- Notes      -> per-client "Updates" Google Doc inside the client's Drive folder.

## Drive structure
/Injury Cases /Admin (Template Doc + Client Database Sheet) + one folder per client,
each containing an "Updates" doc. See _config/drive-map.md.

## Modes
- Provision (on-demand): stage 00 — create folder + Updates doc + Sheet row.
- Capture (real-time):   stages 01->02->03 — note becomes a bullet.
- Digest (scheduled):    stages 04->05 — bullets become an SMS.

## Folder Structure
- stages/00_provision/ — new client: folder + Updates doc + Sheet row
- stages/01_intake/    — parse a raw note into a structured note
- stages/02_route/     — match to client_id + folder_id, find Updates doc
- stages/03_capture/   — append the bullet to the Updates doc
- stages/04_digest/    — summarize new bullets -> client text
- stages/05_dispatch/  — Twilio send + write last_contacted + Sent log
- _config/, shared/, setup/ — reference material and one-time config
- backend/             — all code; setup/trigger-dev.md for deployment
- sops/                — step-by-step setup SOPs for firm admins

## Build Guide (for Claude Code)
Each stages/NN/CONTEXT.md is the contract. Stage logic lives in
backend/src/stages/ as plain functions over the interfaces in
backend/src/integrations/ports.ts, so tests run against in-memory fakes.
backend/src/trigger/tasks.ts wraps them as Trigger.dev tasks.

### Hard rules (enforced in code, not prompts)
- "internal" notes NEVER reach a client SMS (digest/filter.ts).
- 03 is append-only.
- Auto-send is ON (no approval gate) — but EVERY send is logged to the Sent tab.
- 05 is idempotent: re-check the Sent log and last_contacted before sending, and
  never resend when an earlier attempt's outcome is unknown.

## Navigation
Read CONTEXT.md next for the stage map.
