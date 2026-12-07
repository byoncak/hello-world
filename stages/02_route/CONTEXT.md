# Stage 2: Route

## Role
Resolves the note's client reference to a specific client_id + Drive folder_id,
then locates the "Updates" doc inside that folder.

## Mode
Capture. When the front end already knows the client_id (client detail page),
backend/src/stages/capture.ts resolves folder_id and the Updates doc directly.
Free-text references go through backend/src/match/ (POST /match).

## Inputs
- Layer 4 (working): ../01_intake/output/structured-note.json
- Layer 3 (reference): ../../shared/client-registry.md (Sheet contract)
- Layer 3 (reference): ../../_config/drive-map.md

## Process
- Match client_hint against the clients tab: name (col B) primary, phone (col D) secondary.
- Exactly one match: read folder_id (col F) and client_id (col A).
- Open that Drive folder, find the "Updates" doc.
- Cross-check the doc's Info section (Name/Email/Phone) against the Sheet row.
  If they disagree, return status "mismatch" instead of writing.
- Zero/multiple matches: return "needs_disambiguation" with candidate names.

## Outputs
- resolved-target.json (client_id, folder_id, updates_doc_id, status) -> output/

## Review Gate
If status is needs_disambiguation or mismatch, the chatbot asks the user to
confirm the client before capture. Never append on a guess.
