# SOP 03 — Trigger.dev Project and Deploy

**Purpose:** Run BriefCase's tasks on Trigger.dev: new-client provisioning, note
capture and the Monday SMS digest, with retries, run history and failure alerts.
**Who:** Whoever deploys the backend (needs this repo and Node.js 20+).
**Time:** ~30 minutes.
**Prerequisites:** SOPs 01 and 02 done; an Anthropic API key.

## What gets deployed
| Task | Runs when | Does |
|------|-----------|------|
| `provision-client` | Staff add a client | Client folder + `Updates` doc + `clients` row |
| `capture-note` | Staff save a note | Appends one bullet to the client's `Updates` doc |
| `weekly-digest` | Mondays 9:00 America/Denver | Finds due clients, starts one `dispatch-client` each |
| `dispatch-client` | Started by `weekly-digest` | Summarizes new notes, texts the client, logs to `sent` |

The time zone is `FIRM_TIME_ZONE` in `backend/src/trigger/deps.ts`. Changing it is
a code change followed by a redeploy (step 6).

---

## 1. Create the account and project
1. Sign up at [cloud.trigger.dev](https://cloud.trigger.dev). Use a firm-owned
   login (shared admin mailbox), not a personal one.
2. Create an organization (firm name) and a project named `BriefCase`.
3. **Project settings** → copy the project ref (starts with `proj_`).

## 2. Link the repo to the project
In `backend/trigger.config.ts`, set:
```ts
project: "proj_…",   // your ref from step 1.3
```
Commit the change. (Currently linked: `proj_phpmgiwsbztcpdpnbbdq` — skip this step
if that is your project.)

## 3. Log in from your machine
```bash
cd backend
```
```bash
npm install
```
```bash
npx trigger.dev login
```
A browser window opens; approve it with the Trigger.dev account from step 1.

## 4. Set environment variables
Dashboard → your project → **Environment Variables**. Each environment
(**Development**, **Production**) has its own values; set them in both.

| Variable | Value | Needed now? |
|----------|-------|-------------|
| `GOOGLE_CLIENT_ID` | SOP 02 | Yes |
| `GOOGLE_CLIENT_SECRET` 🔒 | SOP 02 | Yes |
| `GOOGLE_REFRESH_TOKEN` 🔒 | SOP 02 | Yes |
| `BRIEFCASE_SPREADSHEET_ID` | SOP 01 | Yes |
| `BRIEFCASE_CASES_FOLDER_ID` | SOP 01 | Yes |
| `BRIEFCASE_TEMPLATE_DOC_ID` | SOP 01 | Yes |
| `ANTHROPIC_API_KEY` 🔒 | console.anthropic.com → API keys | For the digest |
| `FIRM_CONTACT_LINE` | Last sentence of every SMS, e.g. `Questions? Call us at (303) 555-0100.` | Optional |
| `ON_NO_UPDATES` | `skip` to send nothing in quiet weeks; default sends a "no updates" text | Optional |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` 🔒, `TWILIO_FROM_NUMBER` | SOP 04 (Twilio) | For the digest |

Tip: Development and Production can point at **different** Drive folders and
Sheets — a test copy for Development keeps test clients out of the real one.

## 5. Test in Development
```bash
npm run trigger:dev
```
Leave it running. In the dashboard, switch to **Development → Test**.

**a) `provision-client`** — payload (use a test phone number you control):
```json
{ "name": "Test Client", "email": "test@example.com", "phone_e164": "+13035550199", "frequency": "weekly" }
```
Expect `status: "created"` and a `client_id` such as `C001`. Check:
- `Injury Cases/Test Client/Updates` exists and its Info section shows the real
  name, email and phone (no `{{…}}` left).
- A new row in the `clients` tab, `active` = `TRUE`.

**b) `capture-note`** — use the `client_id` from (a):
```json
{ "client_id": "C001", "category": "filing", "note_body": "Filed the initial complaint", "captured_by": "setup-test" }
```
Expect `status: "appended"`; the bullet appears at the end of the Updates doc:
`- [YYYY-MM-DD] (filing) Filed the initial complaint  -- setup-test`.

**c) `dispatch-client`** — **wait until Twilio (SOP 04) is set up.** Without the
Twilio variables it stops with `Missing environment variable TWILIO_…` before
sending anything.

Clean up afterwards: delete the test row from `clients` and the `Test Client`
folder, or set the row's `active` to `FALSE`.

Stop the dev server with Ctrl+C.

## 6. Deploy to Production
```bash
npm run trigger:deploy
```
When it finishes, the dashboard's **Production** environment lists the four
tasks, and **Schedules** shows `weekly-digest` with its next Monday run.

Repeat step 5 (a) and (b) in **Production → Test** if Production uses different
Drive/Sheet IDs from Development.

**Until Twilio is set up**, Monday's `weekly-digest` run fails immediately with
`Missing environment variable TWILIO_…`. Nothing is sent, so it's harmless, but
it will trigger a failure alert. To avoid that, disable the schedule in
**Schedules** until SOP 04 is done.

Redeploy (`npm run trigger:deploy`) after any change to `backend/src/`. Changes to
environment variables don't need a redeploy.

## 7. Set up failure alerts
Dashboard → **Alerts → New alert**:
- Environment: **Production**.
- Alert on: **failed runs** (and failed deployments).
- Destination: firm admin email, or a Slack channel.

## Verify
- [ ] `backend/trigger.config.ts` has the right `proj_` ref.
- [ ] Six Google/Drive variables set in Development and Production.
- [ ] `provision-client` and `capture-note` tested successfully.
- [ ] Production shows four tasks and the `weekly-digest` schedule.
- [ ] Failure alert configured for Production.
- [ ] Remaining: Twilio variables + `dispatch-client` test (SOP 04).

## Responding to alerts
| Run result / error | What to do |
|--------------------|------------|
| `dispatch-client` returns `needs_review` | A send's outcome is unknown. **Check Twilio's message log first** to see whether the client got the text. Don't re-run the task until you know — BriefCase deliberately won't resend. |
| `Missing environment variable X` | Add `X` in the dashboard for that environment, then **Replay** the run. |
| `invalid_grant` | Google refresh token expired or revoked: SOP 02, Ongoing care. |
| Sheet header / Updates doc / Info mismatch errors | See SOP 01, Troubleshooting. Fix, then **Replay**. |
| `Unknown client C0xx` | The `client_id` isn't in the `clients` tab. |

Each task is tried up to 3 times automatically before the run fails and alerts. Replaying
`provision-client` or `capture-note` is safe: they detect an existing client (by
phone) or an already-appended bullet and don't duplicate.
