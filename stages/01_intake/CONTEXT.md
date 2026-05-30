# Stage 1: Intake

## Role
Transforms a raw chatbot message from firm staff into one structured, validated note.

## Mode
Capture (real-time, per message).

## Inputs
- Layer 4 (working): the raw chat message (passed in by the front end)
- Layer 3 (reference): ../../shared/note-schema.md

## Process
- Read the raw message exactly as typed.
- Extract: which client/case it's about (client_hint, case_hint).
- Clean the substantive content into note_body (fix obvious typos, keep meaning).
- Classify category: filing | client_contact | court_event | internal | other.
- Stamp captured_at (now) and captured_by (chat session identity).
- If the client reference is missing, set client_hint to null (02 will ask).

## Outputs
- structured-note.json -> output/

## Review Gate
Confirm client_hint and note_body are correct before routing. During live use,
the chatbot can echo back "Got it - note for {client} about {category}?" to confirm.
