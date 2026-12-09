# BriefCase Setup SOPs

Standard operating procedures for standing up BriefCase for a firm. Do them in
order: each one produces IDs or credentials the next one needs.

| # | SOP | Produces | Status |
|---|-----|----------|--------|
| 01 | [Google Drive and Client Database Sheet](01-google-drive-and-sheet.md) | Cases folder ID, Template doc ID, Spreadsheet ID | Ready |
| 02 | [Google OAuth access](02-google-oauth.md) | Client ID, client secret, refresh token | Ready |
| 03 | [Trigger.dev project and deploy](03-trigger-dev.md) | Running tasks, Monday schedule, failure alerts | Ready |
| 04 | Twilio SMS | Account SID, auth token, sending number | Not written yet |

## Before you start
- Use **one Google account for everything** — the firm account that will own
  the client files. Sign in as that account in a private/incognito window so
  you don't end up authorizing a personal account by mistake.
- Keep a setup record (a password manager entry or a secure note — not this
  repo, not email) with the values each SOP tells you to record. The full list
  is in [Setup record](#setup-record) below.
- Never commit secrets (client secret, refresh token, API keys) to this repo.
  They go in the Trigger.dev dashboard only.

## Setup record
Fill this in as you go. Values marked 🔒 are secrets.

| Value | From SOP | Goes into |
|-------|----------|-----------|
| Firm Google account (email) | 01 | — |
| `BRIEFCASE_CASES_FOLDER_ID` | 01 | Trigger.dev env vars |
| `BRIEFCASE_TEMPLATE_DOC_ID` | 01 | Trigger.dev env vars |
| `BRIEFCASE_SPREADSHEET_ID` | 01 | Trigger.dev env vars |
| Google Cloud project name | 02 | — |
| `GOOGLE_CLIENT_ID` | 02 | Trigger.dev env vars |
| 🔒 `GOOGLE_CLIENT_SECRET` | 02 | Trigger.dev env vars |
| 🔒 `GOOGLE_REFRESH_TOKEN` | 02 | Trigger.dev env vars |
| Trigger.dev project ref (`proj_…`) | 03 | `backend/trigger.config.ts` |
| 🔒 `ANTHROPIC_API_KEY` | 03 | Trigger.dev env vars |
| 🔒 Twilio SID / token / number | 04 | Trigger.dev env vars |

## Related reference
- `setup/trigger-dev.md` — condensed deployment notes for developers.
- `setup/questionnaire.md` — the firm decisions to collect before setup.
- `_config/drive-map.md`, `shared/client-registry.md` — the Drive and Sheet contracts.
