# CaseBrief — Task Router

## Workflow Overview
CaseBrief lets law-firm staff add case notes via a chatbot/form front end. Notes
land as bullets in each client's "Updates" Google Doc. On a weekly or bi-weekly
cadence, new bullets are summarized into a plain-language SMS sent via Twilio.
Front end -> n8n (plumbing/triggers) -> backend (AI summarize + matching).

## Stage Map
| Stage | Folder | Mode | Runs in | Input | Output |
|-------|--------|------|---------|-------|--------|
| 0 | 00_provision | On-demand | n8n | New client details | Folder + Updates doc + Sheet row |
| 1 | 01_intake | Capture | backend | Raw chat/form message | structured-note.json |
| 2 | 02_route | Capture | n8n+backend | structured-note.json | resolved-target.json (client_id, folder_id) |
| 3 | 03_capture | Capture | n8n | resolved-target + note | Appended bullet in Updates doc |
| 4 | 04_digest | Scheduled | backend | New bullets since last_contacted | case-summary.md |
| 5 | 05_dispatch | Scheduled | n8n | case-summary.md | Sent SMS + Sent-log row |

## Shared Resources
- _config/voice.md          — Tone rules for client SMS
- _config/schedule-rules.md — weekly/biweekly cadence + idempotency
- _config/drive-map.md      — Injury Cases / Admin / per-client folder structure
- shared/note-schema.md     — Canonical captured-note structure
- shared/client-registry.md — Client Database Sheet contract + Sent log

## Running the Pipeline
- Add client: front end -> n8n -> stage 00.
- Add note:   front end -> 01 -> 02 -> 03 (capture path).
- Digest:     scheduler -> 04 -> 05 per due client (scheduled path).
