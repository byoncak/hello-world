# Deploying BriefCase on Trigger.dev

These tasks live in `backend/src/trigger/tasks.ts`:

| Task | When it runs | What it does |
|------|--------------|--------------|
| `provision-client` | Front end "Add Client" | Folder + Updates doc + Sheet row |
| `scan-client-folders` | When Drive reports a change in Injury Cases (section 7) | Finds new client folders, adds their Updates doc |
| `nightly-folder-sweep` | 2:00 firm time | The same scan, in case Drive dropped a notification |
| `renew-drive-watch` | Every 12 hours | Keeps Drive's notifications coming (they lapse after a day) |
| `check-client-info` | 5 min after the doc, every 10 min for a day, then hourly | Adds the Sheet row (paused) once Email + Phone are in the doc; reminds staff if it waits too long |
| `capture-note` | Front end "Save Note" | Appends one bullet to the Updates doc |
| `weekly-digest` | Mondays 9:00 firm time | Finds due clients, starts one `dispatch-client` each |
| `dispatch-client` | Started by `weekly-digest` | Summarize, send the SMS, log it |

The firm time zone is `FIRM_TIME_ZONE` in `backend/src/trigger/deps.ts`
(currently `America/Denver`).

## 1. Link the project
Put your project ref (Trigger.dev dashboard → Project settings, starts with `proj_`)
in `backend/trigger.config.ts`.

## 2. Google access
The tasks act as the firm's Google account through OAuth, so the files they
create belong to that account. (A service account can't own files in a regular
Drive, so copying the template would fail.)

1. In Google Cloud Console, create a project and enable the Drive, Docs and Sheets APIs.
2. Create an OAuth client ID of type "Web application". Add
   `https://developers.google.com/oauthplayground` as an authorized redirect URI.
3. Go to the OAuth 2.0 Playground. Under the settings gear, tick "Use your own OAuth
   credentials" and enter the client ID and secret.
4. Authorize these scopes while signed in as the firm account:
   `https://www.googleapis.com/auth/drive` and
   `https://www.googleapis.com/auth/spreadsheets`.
5. Exchange the code for tokens and copy the refresh token.

If the OAuth app stays in "Testing" mode, Google expires the refresh token after
7 days. Publish the app (it can stay unverified for a single internal user) so
the token keeps working.

## 3. Drive and Sheet
- The Template doc's Info section must contain `{{CLIENT_NAME}}`, `{{CLIENT_EMAIL}}`
  and `{{CLIENT_PHONE}}`.
- The Client Database Sheet needs a `clients` tab with headers
  `client_id, name, email, phone_e164, frequency, folder_id, active, last_contacted`
  and a `sent` tab with `client_id, sent_at, period, message, status`, in that order.
  The tasks check the headers and stop if they differ.

## 4. Environment variables
Set these in the Trigger.dev dashboard → Environment Variables, for each
environment you use (Development, Production):

| Variable | Value |
|----------|-------|
| `GOOGLE_CLIENT_ID` | OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | OAuth client secret |
| `GOOGLE_REFRESH_TOKEN` | From step 2 |
| `BRIEFCASE_SPREADSHEET_ID` | From the Sheet URL: `/spreadsheets/d/<this>/edit` |
| `BRIEFCASE_CASES_FOLDER_ID` | From the Injury Cases folder URL: `/folders/<this>` |
| `BRIEFCASE_TEMPLATE_DOC_ID` | From the Template doc URL: `/document/d/<this>/edit` |
| `TWILIO_ACCOUNT_SID` | Twilio console |
| `TWILIO_AUTH_TOKEN` | Twilio console |
| `TWILIO_FROM_NUMBER` | Your Twilio number, E.164 |
| `ANTHROPIC_API_KEY` | For the summaries |
| `FIRM_CONTACT_LINE` | Optional. Last sentence of every SMS |
| `ON_NO_UPDATES` | Optional. `skip` to send nothing in quiet weeks (default: send a "no updates" text) |
| `DRIVE_WEBHOOK_URL` | The Apps Script web app URL with `?k=…` on the end (section 7) |
| `INFO_REMINDER_AFTER_HOURS` | Optional. Hours a new folder may wait for its client info before staff are reminded (default 4) |
| `REMINDER_SLACK_WEBHOOK_URL` | Optional. Slack reminders (section 8) |
| `REMINDER_TEAMS_WEBHOOK_URL` | Optional. Microsoft Teams reminders (section 8) |
| `REMINDER_EMAIL_TO` | Optional. Email reminders to these addresses, comma-separated (section 8) |
| `FOLDER_WATCH_SINCE` | Optional. ISO date; client folders created before it are ignored (default `2026-12-08T00:00:00Z`) |

Every ID is only the part of the URL shown above, with nothing after it (no `?…`).

## 5. Run and deploy
```bash
cd backend
npx trigger.dev login       # once
npm run trigger:dev         # runs tasks locally against the Development environment
npm run trigger:deploy      # deploys to Production; the Monday schedule starts
```
Test `dispatch-client` from the dashboard's Test page with
`{ "client_id": "C001", "period": "2026-12-07" }` before the first Monday run.

## 6. Alerts
In the dashboard, add an alert (email or Slack) for failed runs. A
`dispatch-client` run that returns `needs_review` means a send's outcome is
unknown. Check Twilio's message log before doing anything else, so the client
isn't texted twice.

## 7. Start work the moment a client folder is created
Drive can only report a change by calling a web address. A small Apps Script in
the firm's Google account is that address; it starts `scan-client-folders`.

1. Signed in as the firm account, open https://script.google.com and create a
   new project named "BriefCase Drive relay". Replace the code with the contents
   of `setup/drive-webhook.gs`.
2. Project Settings (gear) → Script Properties → add `TRIGGER_SECRET_KEY` with the
   Production secret key (Trigger.dev dashboard → API keys, starts with `tr_prod_`).
3. Back in the editor, pick `setup` and click Run. Allow the permissions. The log
   shows `?k=…`; copy it.
4. Deploy → New deployment → type "Web app". Execute as: Me. Who has access:
   Anyone. Deploy, and copy the Web app URL (ends in `/exec`).
5. In Trigger.dev → Environment Variables → Production, add `DRIVE_WEBHOOK_URL` =
   the Web app URL followed by the `?k=…` from step 3.
6. Test page → `renew-drive-watch` → Run once. From then on it renews itself.

If you change the script later, use Deploy → Manage deployments → edit the
existing deployment, so the URL stays the same.

## 8. Reminders when a new folder's client info is missing
If a client folder's Updates doc still has no email or phone after
`INFO_REMINDER_AFTER_HOURS` (default 4), BriefCase reminds staff, then once a day
until it is filled in. Set up any of these; with none, nobody is reminded.

**Slack.** At https://api.slack.com/apps create an app → Incoming Webhooks → on →
Add New Webhook to Workspace → pick the channel. Put the URL in
`REMINDER_SLACK_WEBHOOK_URL`.

**Microsoft Teams.** In the channel: ⋯ → Workflows → "Post to a channel when a
webhook request is received" → pick the team and channel → copy the URL into
`REMINDER_TEAMS_WEBHOOK_URL`.

**Email.** Sent from the firm's Google account through Gmail. Redo step 2.4–2.5,
adding the scope `https://www.googleapis.com/auth/gmail.send` to the two there, and
replace `GOOGLE_REFRESH_TOKEN` with the new token. Then set `REMINDER_EMAIL_TO`,
e.g. `intake@firm.com, paralegal@firm.com`.
