# SOP 02 — Google OAuth Access

**Purpose:** Let BriefCase act as the firm Google account, so it can create client
folders and docs and update the Sheet.
**Who:** Firm admin with the firm Google account's password.
**Time:** ~20 minutes.
**Prerequisites:** SOP 01 done.

> **Why OAuth, not a service account:** files BriefCase creates must be owned by
> the firm account. A service account can't own files in a regular Drive, so
> copying the Template would fail.

---

## 1. Create a Google Cloud project
1. Go to [console.cloud.google.com](https://console.cloud.google.com), signed in
   as the firm account.
2. Project picker → **New project** → name it `BriefCase` → **Create**. Make sure
   it is selected in the top bar.

## 2. Enable the APIs
**APIs & Services → Library**, search for and **Enable** each:
- Google Drive API
- Google Docs API
- Google Sheets API

## 3. Configure the consent screen
**APIs & Services → OAuth consent screen** (newer consoles call this
**Google Auth Platform → Branding / Audience**).

1. App name `BriefCase`, support email = the firm account.
2. **Audience / User type:**
   - Firm uses **Google Workspace** (custom domain) → choose **Internal**. No
     verification needed and tokens don't expire on a schedule.
   - Firm uses a plain **@gmail.com** account → choose **External**, then add the
     firm account under **Test users**. You'll publish the app in step 6.
3. Developer contact email = the firm account. Save.

## 4. Create the OAuth client
1. **APIs & Services → Credentials → Create credentials → OAuth client ID**
   (or **Google Auth Platform → Clients → Create client**).
2. Application type: **Web application**. Name: `BriefCase backend`.
3. Under **Authorized redirect URIs**, add exactly:
   ```
   https://developers.google.com/oauthplayground
   ```
4. **Create.**

**Record:** Client ID → `GOOGLE_CLIENT_ID`; Client secret 🔒 → `GOOGLE_CLIENT_SECRET`.

## 5. Get the refresh token
1. Open the [OAuth 2.0 Playground](https://developers.google.com/oauthplayground)
   in the same browser window (still signed in as the firm account).
2. Click the ⚙️ gear (top right) → tick **Use your own OAuth credentials** → paste
   the client ID and secret. Leave the other settings at their defaults
   (Access type: Offline).
3. In the left panel, ignore the list and type these two scopes into the
   **Input your own scopes** box, separated by a space:
   ```
   https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/spreadsheets
   ```
4. **Authorize APIs.** Pick the **firm account**. If you see "Google hasn't
   verified this app", click **Advanced → Go to BriefCase (unsafe)** — that's your
   own app. Allow all requested access.
5. Back in the Playground, **Step 2 → Exchange authorization code for tokens.**

**Record:** Refresh token 🔒 → `GOOGLE_REFRESH_TOKEN`. (Ignore the access token; it
expires in an hour.)

6. Click the gear again and untick **Use your own OAuth credentials**, so the
   Playground stops holding your secret.

## 6. Publish the app (External / @gmail.com only)
While an External app is in **Testing**, Google expires its refresh tokens after
**7 days**, and BriefCase would stop working a week after setup.

1. **OAuth consent screen / Audience → Publish app → Confirm.** Status becomes
   **In production**.
2. Google will say the app needs verification. You can ignore that: an
   unverified app works for the firm's own account (up to 100 users), it just
   shows the warning screen you clicked through in step 5.
3. **If you got the refresh token before publishing, repeat step 5** — tokens
   issued in Testing mode keep their 7-day expiry.

Internal (Workspace) apps skip this step.

## Verify
- [ ] Drive, Docs and Sheets APIs show as enabled.
- [ ] Consent screen is Internal, or External **In production**.
- [ ] Client ID, client secret and refresh token recorded, secrets stored securely.
- [ ] The refresh token was issued **after** publishing (External only).

The real end-to-end check is the `provision-client` test run in SOP 03.

## Ongoing care
The refresh token stops working — and every run fails with `invalid_grant` — if:
- the firm account's **password is changed** (for @gmail.com accounts),
- someone removes BriefCase at **myaccount.google.com → Security → Third-party
  access**,
- the token goes unused for 6 months, or
- the app was still in Testing (7-day expiry).

**To replace it:** repeat step 5, then update `GOOGLE_REFRESH_TOKEN` in the
Trigger.dev dashboard for each environment (SOP 03, step 4). No redeploy needed;
the next run picks it up.

**If the client secret leaks:** in Credentials, open the client → **Reset secret**
(or add a new secret and delete the old), redo step 5, update both values in
Trigger.dev.

## Troubleshooting
| Symptom | Fix |
|---------|-----|
| `redirect_uri_mismatch` in the Playground | The redirect URI in step 4.3 is missing or has a trailing slash. |
| `access_denied` / "app is in testing" | External app: add the firm account as a Test user, or publish (step 6). |
| `invalid_grant` in Trigger.dev runs | Token revoked or expired — see Ongoing care. |
| `insufficient permissions` / `403` on Drive or Sheets | A scope was missed in step 5.3, or an API isn't enabled in step 2. Redo step 5 with both scopes. |
| Files created under someone else's Drive | The wrong account was picked in step 5.4. Redo step 5 as the firm account. |
