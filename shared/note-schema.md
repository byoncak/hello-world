# Canonical Note Schema (output of 01_intake)

Every captured note normalizes to:

    {
      "raw_text": "string - exactly what the user typed",
      "client_hint": "string - name/ID the user referred to, may be fuzzy",
      "case_hint": "string|null - case name if mentioned",
      "note_body": "string - the substantive note, cleaned",
      "category": "filing|client_contact|court_event|internal|other",
      "captured_at": "ISO-8601 timestamp",
      "captured_by": "string - staff identifier from chat session"
    }

## Bullet format written to the Google Doc (03_capture)
- [YYYY-MM-DD] (category) note_body  -- captured_by
