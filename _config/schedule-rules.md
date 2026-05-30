# Schedule & Cadence Rules

## Opt-in
- Cadence per client = clients tab column E (frequency): weekly | biweekly | paused.
- Only clients with active=TRUE (col G) are included.

## When to run digest
- weekly:   every Monday 9:00 firm-local time.
- biweekly: every other Monday, anchored to the client's first contact.
- paused / active=FALSE: skip.

## What counts as "new"
- Only Updates-doc bullets dated AFTER last_contacted (col H).
- No new client-facing bullets => "no material updates" SMS or skip (firm setting).

## Idempotency
- Re-read last_contacted before sending.
- After a successful send, 05_dispatch writes last_contacted back to the Sheet
  AND appends to the Sent log. Never send twice for one period.
