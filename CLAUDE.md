# CaseBrief Workspace

You are operating in the CaseBrief ICM workspace — the "brain" for a law-firm
case-notes app. Staff add notes via a chatbot/form front end; notes land as
bullets in each client's "Updates" Google Doc; on a weekly/bi-weekly cadence,
new bullets are summarized into a plain-language Twilio SMS to the client.

## Architecture (Option B: n8n spine + one backend endpoint)
- Front end  -> talks to n8n webhooks (add client, add note) and to the backend.
- n8n        -> all plumbing & triggers: Drive/Docs/Sheets I/O, schedule, Twilio.
- Backend    -> the smart parts only: AI summarization (Stage 4) and, if needed,
                fuzzy client matching (Stage 2). Exposes a small API.
- State      -> "Client Database" Google Sheet (clients tab + sent tab).
- Notes      -> per-client "Updates" Google Doc inside the client's Drive folder.

## Drive structure
/Injury Cases /Admin (Template Doc + Client Database Sheet) + one folder per client,
each containing an "Updates" doc. See _config/drive-map.md.

## Modes
- Provision (on-demand, n8n): stage 00 — create folder + Updates doc + Sheet row.
- Capture (real-time):        stages 01->02->03 — note becomes a bullet.
- Digest (scheduled):         stages 04->05 — bullets become an SMS.

## Folder Structure
- stages/00_provision/ — new client: folder + Updates doc + Sheet row (n8n)
- stages/01_intake/    — parse a raw note into a structured note (backend)
- stages/02_route/     — match to client_id + folder_id, find Updates doc (n8n+backend)
- stages/03_capture/   — append the bullet to the Updates doc (n8n)
- stages/04_digest/    — summarize new bullets -> client text (backend /summarize)
- stages/05_dispatch/  — Twilio send + write last_contacted + Sent log (n8n)
- _config/, shared/, setup/ — reference material and one-time config

## Build Guide (for Claude Code)
Each stages/NN/CONTEXT.md is the contract. The "Runs in" column of CONTEXT.md
(root) tells you whether a stage is an n8n workflow or backend code.

### What to build as CODE (backend)
- /summarize endpoint (Stage 4): input = client-facing bullets + client name +
  cadence; output = 2-4 sentence SMS text per _config/voice.md and the template.
  Hard rule: bullets categorized "internal" must already be excluded by the caller,
  but the endpoint must also defensively drop anything that looks internal/privileged.
- (Optional) /match endpoint (Stage 2) if Sheet-only matching proves too fuzzy.
- Shared types from shared/note-schema.md (use zod).

### What to build as n8n WORKFLOWS (plumbing)
- 00_provision: Drive create-folder, copy Template, Docs update Info, Sheets append-row.
- 03_capture: Docs append bullet.
- 05_dispatch: read due clients, call /summarize, Twilio send, Sheets write
  last_contacted + append Sent-log row.
- Scheduler trigger honoring _config/schedule-rules.md.

### Hard rules
- "internal" notes NEVER reach a client SMS.
- 03 is append-only.
- Auto-send is ON (no approval gate) — but EVERY send is logged to the Sent tab.
- 05 is idempotent: re-check last_contacted before sending.

## Navigation
Read CONTEXT.md next for the stage map and the n8n-vs-backend split.
