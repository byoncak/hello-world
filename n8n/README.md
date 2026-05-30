# CaseBrief — n8n Workflow Contracts

n8n is the spine: all Drive/Docs/Sheets/Twilio I/O, scheduling, and idempotency
live here. The backend is called exactly once (Stage 4 `/summarize`) and
optionally for `/match`.

The three `*.workflow.json` files are **import-ready skeletons**: the node graph,
connections, and data flow are wired per the stage contracts, but you must attach
your own credentials and set the environment variables below. Node `typeVersion`s
target recent n8n; adjust if your instance differs.

## Import
n8n → Workflows → Import from File → pick a `*.workflow.json`. Then open each
Google/Twilio node and select your credential; set the env vars; activate.

## Required environment / variables
| Var | Used by | Meaning |
|-----|---------|---------|
| `INJURY_CASES_FOLDER_ID` | 00 | Drive folder ID of the firm root |
| `TEMPLATE_DOC_ID` | 00 | Admin Template doc copied per client |
| `CLIENT_DB_SHEET_ID` | 00, 05 | Client Database spreadsheet ID |
| `BACKEND_URL` | 05 | Base URL of this backend (e.g. `https://…`) |
| `TWILIO_FROM` | 05 | Twilio sending number (E.164) |

Credentials to attach: Google Drive, Google Docs, Google Sheets (one service
account shared on the Injury Cases folder + Sheet), and Twilio.

---

## 00_provision  (`POST /provision`)
Maps to `stages/00_provision/CONTEXT.md`.

Request body:
```json
{ "name": "Maria Gonzalez", "email": "m@example.com", "phone_e164": "+13035550001", "frequency": "weekly" }
```
Flow: read clients → compute next `client_id` (C00N) → Drive create folder →
copy Template into it as **Updates** → Docs fill Info (Name/Email/Phone) →
Sheets append clients row (`active=TRUE`) → respond.

Response: `{ "client_id": "C001", "folder_id": "…" }`.

## 03_capture  (`POST /capture`)
Maps to `stages/03_capture/CONTEXT.md`. **Append-only.**

Request body (from Stage 1 intake + Stage 2 route):
```json
{ "updates_doc_id": "…", "status": "ok", "date": "2026-05-26",
  "category": "filing", "note_body": "Filed response", "captured_by": "jdoe",
  "client_name": "Maria Gonzalez" }
```
Flow: `IF status == "ok"` → format bullet `- [date] (category) note_body  -- author`
→ Docs insert at END of the doc → respond `Saved to …'s Updates.` If status is
`needs_disambiguation`/`mismatch`, it responds `409` and **does not write** (never
append on a guess).

## 05_dispatch  (scheduled)
Maps to `stages/05_dispatch/CONTEXT.md` + `_config/schedule-rules.md`.

Flow: Schedule (Mon 09:00) → read clients → Code filters `active=TRUE` and
cadence-due vs `last_contacted` (weekly ≥1wk, biweekly ≥2wk) → loop per client →
Drive find the Updates doc inside `folder_id` → Docs read → Code selects bullets
dated **after** `last_contacted` and builds the `period` → **HTTP POST
`{BACKEND_URL}/summarize`** → `IF status != "skipped"` → Twilio send →
Sheets write `last_contacted` (col H) → Sheets append Sent-log row (`status=sent`).
The skip branch logs a Sent-log row too. Every send **and** every skip is recorded.

### Idempotency
The due-filter compares against `last_contacted`, and `writeLast` updates it after
each send, so a client is never contacted twice in a period. For extra safety you
can re-read `last_contacted` inside the `IF: send needed` node before Twilio.

---

## What's intentionally not here
- The front end (Add Client form, client list, Sent-log view) — see `BUILD.md` §4.
- Stage 1 intake parsing — can run as an n8n Code/Function node or move to the
  backend later; the bullet/category contract is in `shared/note-schema.md`.
- Stage 2 lookup is a plain Sheets read in n8n; call the backend `/match` endpoint
  only when name matching is too fuzzy (it returns `ok` or `needs_disambiguation`).
