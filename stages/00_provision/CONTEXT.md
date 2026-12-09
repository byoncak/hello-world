# Stage 0: Provision (new client)

## Role
Creates everything a new client needs: their Drive folder, their "Updates" doc
(from the Admin template), and their row in the Client Database Sheet.

## Mode
Two ways in:
- **Drive folder (main path):** staff create a folder for the client inside
  /Injury Cases in Google Drive.
- **Front end:** the secretary's "Add Client" action.

## Inputs
- Layer 4 (working): new client details (name, email, phone_e164, frequency)
- Layer 3 (reference): ../../_config/drive-map.md
- Layer 3 (reference): ../../shared/client-registry.md (Sheet contract)

## Process
- Create folder /Injury Cases/[name] in Drive.
- Copy /Admin/Template Google Doc into that folder, rename to "Updates".
- Fill the Updates doc Info section: Name / Email / Phone.
- Append a row to the "clients" tab: new client_id, name, email, phone_e164,
  frequency, folder_id (the folder just created), active=TRUE.

## Drive folder path
1. When a folder is added to /Injury Cases, Drive notifies the Apps Script relay
   (setup/drive-webhook.gs), which starts `scan-client-folders`. It looks for
   folders with no Sheet row. Folders made before the watcher was switched on
   (FOLDER_WATCH_SINCE, default 2026-12-08) are skipped; folders under 45
   seconds old are scanned again a minute later. `nightly-folder-sweep` runs the
   same scan at 2:00 in case a notification was lost.
2. A new folder gets an "Updates" doc from the template, with Name filled in
   from the folder name and Email / Phone left blank.
3. Staff type the client's email and phone into the doc's Info section. Any
   common US phone format works; other countries need a leading +.
4. `check-client-info` reads the Info section 5 minutes after the doc appears,
   then every 10 minutes for the first day and hourly after that, until Email
   and Phone are both there. If staff reminders are set up (Slack, Teams and/or
   email; setup/trigger-dev.md section 8), staff are reminded once the folder has
   waited INFO_REMINDER_AFTER_HOURS (default 4), then once a day.
5. It then adds the Sheet row with frequency=paused and active=FALSE. Nobody is
   texted until the client opts in and staff set frequency (weekly/biweekly)
   and active=TRUE.
6. If the phone number is already on another client's row, BriefCase keeps
   checking (and reminding, if set up) until staff correct one of the two
   numbers. If the folder is deleted, checks stop.

Code: backend/src/stages/folder-intake.ts. Both paths share a one-at-a-time
limit when writing rows, so two new clients can't get the same client_id.

## Outputs
- New client folder + Updates doc in Drive
- New row in the clients Sheet
- provision-receipt.json (client_id, folder_id) -> output/

## Implementation
backend/src/stages/provision.ts, run by the provision-client Trigger.dev task
(one at a time, so two new clients can't get the same client_id). The Sheet row
is written last. A retry with the same phone number returns the existing client.

The Template doc must contain the placeholders {{CLIENT_NAME}}, {{CLIENT_EMAIL}}
and {{CLIENT_PHONE}} in its Info section.

## Review Gate
Secretary sees the new client appear in the front-end client list.
