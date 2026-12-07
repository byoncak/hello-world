# Stage 3: Capture

## Role
Appends the note as a formatted bullet to the client's "Updates" Google Doc.

## Mode
Capture. backend/src/stages/capture.ts, run by the capture-note Trigger.dev task.
A retried run does not append the same bullet twice.

## Inputs
- Layer 4 (working): ../02_route/output/resolved-target.json
- Layer 4 (working): ../01_intake/output/structured-note.json
- Layer 3 (reference): ../../shared/note-schema.md (bullet format)

## Process
- Confirm resolved-target status is "ok".
- Format the bullet:  - [YYYY-MM-DD] (category) note_body  -- captured_by
- Append to the END of the Updates doc (append-only; never edit/reorder).
- Echo confirmation to chat: "Saved to [name]'s Updates."

## Outputs
- Appended bullet in the live Updates doc
- capture-receipt.json (updates_doc_id, bullet_text, appended_at) -> output/

## Review Gate
End of capture. The bullet is now part of the log the next digest will read.
