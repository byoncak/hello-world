# Stage 4: Digest

## Role
On a client's cadence, reads new bullets since last_contacted and writes a
plain-language case summary. This is the AI step -> backend endpoint.

## Mode
Scheduled. backend/src/digest/ (filter + Claude summarizer), called per client by
the dispatch-client Trigger.dev task. Also exposed as POST /summarize.

## Inputs
- Layer 4 (working): the client's Updates doc (read bullets)
- Layer 3 (reference): ../../shared/client-registry.md (frequency, active, last_contacted)
- Layer 3 (reference): ../../_config/schedule-rules.md
- Layer 3 (reference): ../../_config/voice.md
- Layer 3 (reference): references/summary-template.md

## Process
- Confirm client is active (col G) and due per schedule-rules.md (frequency + last_contacted).
- Read the Updates doc; select only bullets dated after last_contacted.
- Drop any bullet categorized "internal" (NEVER client-facing).
- If no new client-facing bullets: produce "no material updates this period"
  (or skip, per firm setting).
- Summarize into 2-4 client-friendly sentences using voice.md + the template.

## Outputs
- case-summary.md (client_id, period, summary_text) -> output/

## Review Gate
None — auto-send is enabled (firm choice). Every summary is logged at dispatch
(Sent log) so there is still an after-the-fact audit trail.
