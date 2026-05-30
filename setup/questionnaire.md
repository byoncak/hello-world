# CaseBrief Setup Questionnaire

## Drive
1. Name + folder ID of the firm root (e.g. "Injury Cases")?
2. Confirm /Admin contains the Template Doc and the Client Database Sheet. (Y/N)
3. Template Doc file ID (copied for each new client's "Updates" doc)?

## Client Database (Google Sheet)
4. spreadsheet_id of the Client Database?
5. Confirm "clients" tab columns A-H per shared/client-registry.md. (Y/N)
6. Confirm a "sent" tab exists: client_id, sent_at, period, message, status. (Y/N)

## Summaries
7. No new notes in a period: send "no updates" SMS, or skip? (send/skip)
8. Firm contact line to include in every SMS?
9. Firm-local timezone?
(Approval gate: OFF — auto-send, logged to the Sent tab.)

## Tooling
10. n8n base URL + webhook auth?
11. Backend /summarize endpoint URL?
12. Twilio account SID, auth token, sending number?

## Front end
13. Authorized staff identities (captured_by) allowed to add notes?
