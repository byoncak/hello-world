# Client Database — Google Sheet (Layer 3, source of truth)

The registry IS the "Client Database" Google Sheet in /Injury Cases/Admin.
This file is the SCHEMA + ACCESS CONTRACT that the stages follow.

## Sheet location
- spreadsheet_id: <SET_IN_SETUP>
- main tab: "clients"  (one row per client)

## "clients" tab columns (exact headers, in order)
| col | header         | type     | written by   | notes |
|-----|----------------|----------|--------------|-------|
| A   | client_id      | string   | 00_provision | stable key, e.g. C001 |
| B   | name           | string   | 00_provision | used for matching + Info cross-check |
| C   | email          | string   | 00_provision | |
| D   | phone_e164     | string   | 00_provision | +1303... for Twilio |
| E   | frequency      | enum     | secretary    | weekly | biweekly | paused |
| F   | folder_id      | string   | 00_provision | Drive folder holding the Updates doc |
| G   | active         | bool     | secretary    | TRUE = include in digests |
| H   | last_contacted | datetime | 05_dispatch  | ISO-8601; idempotency anchor |

## Per-client "Sent" log
- Each client also has an append-only send history, stored CSV-style for easy
  front-end display. Recommended: one "sent" tab in the same Sheet, with a
  client_id column so the front end can filter to one client.
- Columns: client_id, sent_at, period, message, status
- Written by 05_dispatch after every send (and every "no updates"/skip decision).

## Access pattern
- READ  (02_route):   find row by name/phone match -> folder_id, client_id.
- READ  (04_digest):  read frequency (E), active (G), last_contacted (H) to decide due.
- WRITE (05_dispatch): set last_contacted (H); append a row to the sent log.
- WRITE (00_provision): append a new client row (front end: active=TRUE;
  Drive folder path: frequency=paused, active=FALSE until the client opts in).
- WRITE (secretary, via front end): toggle active (G), change frequency (E).

## Matching rules
- Match against name (B) primarily; phone (D) as a strong secondary.
- Cross-check the Updates doc Info section against the row before writing.
- Zero or multiple matches => needs_disambiguation -> chatbot asks the user.
