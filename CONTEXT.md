# BriefCase — Task Router

## Workflow Overview
BriefCase lets law-firm staff add case notes via a chatbot/form front end. Notes
land as bullets in each client's "Updates" Google Doc. On a weekly or bi-weekly
cadence, new bullets are summarized into a plain-language SMS sent via Twilio.
Front end -> backend -> Trigger.dev tasks (backend/src/trigger/tasks.ts).

## Stage Map
| Stage | Folder | Mode | Code | Trigger.dev task | Output |
|-------|--------|------|------|------------------|--------|
| 0 | 00_provision | On-demand | stages/provision.ts | provision-client | Folder + Updates doc + Sheet row |
| 0 | 00_provision | Drive folder | stages/folder-intake.ts | scan-client-folders (started by Drive) -> check-client-info | Updates doc, then Sheet row once Info is filled in |
| 1 | 01_intake | Capture | (not built yet) | — | structured-note.json |
| 2 | 02_route | Capture | stages/capture.ts, match/ | capture-note | client_id, folder_id |
| 3 | 03_capture | Capture | stages/capture.ts | capture-note | Appended bullet in Updates doc |
| 4 | 04_digest | Scheduled | digest/, stages/dispatch.ts | dispatch-client | Summary text |
| 5 | 05_dispatch | Scheduled | stages/dispatch.ts | weekly-digest -> dispatch-client | Sent SMS + Sent-log row |

Code paths are relative to backend/src/.

## Shared Resources
- _config/voice.md          — Tone rules for client SMS
- _config/schedule-rules.md — weekly/biweekly cadence + idempotency
- _config/drive-map.md      — Injury Cases / Admin / per-client folder structure
- shared/note-schema.md     — Canonical captured-note structure
- shared/client-registry.md — Client Database Sheet contract + Sent log

## Running the Pipeline
- Add client: make a folder in /Injury Cases (main path), or front end -> stage 00.
- Add note:   front end -> 01 -> 02 -> 03 (capture path).
- Digest:     scheduler -> 04 -> 05 per due client (scheduled path).
