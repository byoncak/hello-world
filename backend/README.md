# CaseBrief Backend

All CaseBrief stage logic, plus a small HTTP API.

- `src/stages/` — provision (00), capture (02–03), dispatch (04–05) as plain
  functions over the interfaces in `src/integrations/ports.ts`.
- `src/integrations/` — Google Sheets/Drive/Docs, Twilio, and in-memory fakes.
- `src/trigger/` — the Trigger.dev tasks that run the stages, including the
  Monday digest schedule. Deployment: `../setup/trigger-dev.md`.
- `src/digest/` — the never-leak filter and the Claude summarizer (Stage 4).

## Stack
TypeScript · Node ≥20 · Express · Zod · Vitest · Trigger.dev. Summarization is
provider-agnostic (a `Summarizer` interface); the default implementation is Claude.

## Run
```bash
cp .env.example .env        # set ANTHROPIC_API_KEY (or SUMMARIZER=fake)
npm install
npm run dev                 # tsx watch, http://localhost:8080
# or
npm run build && npm start
```

## Test
```bash
npm test                    # vitest; hermetic, no API key needed
npm run typecheck
```
Tests inject the deterministic `FakeSummarizer`, so the suite never calls the
network. `test/internal-exclusion.test.ts` is the safety-critical fixture proving
internal notes never reach client output.

## `POST /summarize`
Stage 4 contract: `stages/04_digest/CONTEXT.md`.

Request (validated by `src/schema/summarize.ts`):
```jsonc
{
  "client_id": "C001",
  "client_name": "Maria Gonzalez",
  "case_name": "Gonzalez v. Acme Trucking",   // or null
  "cadence": "weekly",                          // "weekly" | "biweekly"
  "period": "week of 2026-05-26",
  "bullets": [                                  // raw lines from the Updates doc
    "- [2026-05-26] (filing) Filed response to the motion  -- jdoe",
    "- [2026-05-27] (internal) Lowball before mediation  -- jdoe"
  ],
  "firm_contact_line": "Questions? Call (303) 555-0100.",  // optional, else env
  "on_no_updates": "send"                       // optional, "send" | "skip", else env
}
```

Response:
```jsonc
{
  "client_id": "C001",
  "period": "week of 2026-05-26",
  "status": "summarized",          // "summarized" | "no_updates" | "skipped"
  "summary_text": "Hi Maria, ...", // "" when skipped
  "meta": {
    "bullets_received": 2,
    "bullets_kept": 1,
    "dropped": [{ "raw": "...", "reason": "category_internal" }],
    "summarizer": "claude"
  }
}
```
`400` on schema-invalid input; `502` if the summarizer call fails (no summary
text is returned).

## The never-leak rule
Per `CLAUDE.md`, `"internal"` notes must never reach a client SMS. The filter
(`src/digest/filter.ts`) is defense-in-depth, applied **before** any text goes to
the model:
1. **Unparseable** lines → dropped (unknown shape is assumed unsafe).
2. **`category === "internal"`** (and any non-client-facing category) → dropped.
3. **Privileged heuristic** — patterns like *privileged, attorney-client, work
   product, strategy, confidential, settlement strategy* → dropped even from a
   client-facing category, guarding against mis-categorization.

Every drop is recorded in `meta.dropped` for the after-the-fact audit trail. Patterns
live in `DEFAULT_PRIVILEGE_PATTERNS` and are overridable.

## Swapping the model
Implement `Summarizer` (`src/digest/summarizer.ts`) and wire it in `src/config.ts`.
`SUMMARIZER=claude` (default) or `SUMMARIZER=fake`. `CLAUDE_MODEL` sets the model.

Live check against the real model (uses your key, makes a billable call):
```bash
ANTHROPIC_API_KEY=sk-... npm run smoke:claude     # prints summary + asserts no leak
ANTHROPIC_API_KEY=sk-... npm test                 # also runs the gated live test
```

## `POST /match`  (Stage 2 — optional fuzzy matcher)
Stateless. The caller passes the candidate rows it read from the clients tab; the backend
ranks them (name primary, phone strong-secondary) and either resolves one or asks
for disambiguation. Never guesses. Contract: `stages/02_route/CONTEXT.md`.

Request:
```jsonc
{
  "client_hint": "Maria Gonzales",            // may be null/partial; typos ok
  "phone_e164": "+13035550001",               // optional, decisive if unique
  "candidates": [
    { "client_id": "C001", "name": "Maria Gonzalez", "phone_e164": "+13035550001", "folder_id": "F1" }
  ]
}
```
Response: `status` is `"ok"` (with a single `match`) or `"needs_disambiguation"`
(with a ranked `candidates` shortlist for the chatbot to present). Matching is
country-code tolerant on phone and accepts a unique partial/first-name hint.

## Layout
```
src/
  app.ts                 express app factory (injectable deps)
  index.ts               server entrypoint
  config.ts              env -> config + summarizer selection
  schema/note.ts         canonical StructuredNote + Category (shared/note-schema.md)
  schema/summarize.ts    /summarize request/response contract
  schema/match.ts        /match request/response contract
  bullets/parse.ts       doc-format bullet parser
  digest/filter.ts       never-leak filter (defense-in-depth)
  digest/summarizer.ts   Summarizer interface
  digest/claude-summarizer.ts   default (Claude) impl
  digest/fake-summarizer.ts     deterministic impl for tests/offline
  digest/build-summary.ts       filter -> summarize orchestration
  match/fuzzy.ts         name/phone similarity scoring
  match/match.ts         match decision logic
  routes/summarize.ts    POST /summarize
  routes/match.ts        POST /match
scripts/smoke-claude.ts  live pipeline smoke check
test/                    vitest suites (claude.integration.test.ts is gated on a key)
```

## Assumptions (flag if wrong)
- The caller (dispatch) has already windowed bullets to "since `last_contacted`", so
  `/summarize` does **not** re-filter by date.
- The firm contact line comes from config (`FIRM_CONTACT_LINE`) with an optional
  per-request override.
- First name = first whitespace-delimited token of `client_name`.
