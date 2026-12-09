# SOP 01 — Google Drive and Client Database Sheet

**Purpose:** Create the Drive folders, the Template doc and the Client Database
Sheet that BriefCase reads and writes.
**Who:** Firm admin, signed in as the firm Google account.
**Time:** ~20 minutes.
**Prerequisites:** The firm Google account BriefCase will act as (see
[README](README.md#before-you-start)).

> The code checks names, headers and placeholders **exactly**. Copy them from
> this SOP rather than retyping them.

---

## 1. Create the folder structure
1. Open [Google Drive](https://drive.google.com) as the firm account.
2. Create the firm root folder, e.g. **`Injury Cases`** (the name can be anything).
3. Inside it, create a folder named **`Admin`**.

Result:
```
/Injury Cases
  /Admin
```
Client folders will be created automatically next to `Admin`, one per client.

**Record:** open `Injury Cases` and copy the ID from the URL —
`https://drive.google.com/drive/folders/<THIS PART>` → `BRIEFCASE_CASES_FOLDER_ID`.

## 2. Create the Template doc
1. In `/Injury Cases/Admin`, create a new Google Doc named **`Template`**.
2. At the top, add the Info section exactly like this (one per line):
   ```
   Name: {{CLIENT_NAME}}
   Email: {{CLIENT_EMAIL}}
   Phone: {{CLIENT_PHONE}}
   ```
   - The placeholders are case-sensitive and need both pairs of braces.
   - Keep the `Name:` label at the start of its line: BriefCase reads it back to
     confirm a note is going to the right client.
3. Below the Info section, add a heading such as `Case Updates`. Leave the rest
   empty — notes are appended to the end of the doc as bullets.
4. Don't put sample bullets (lines starting `- [`) in the template.

**Record:** copy the ID from the URL —
`https://docs.google.com/document/d/<THIS PART>/edit` → `BRIEFCASE_TEMPLATE_DOC_ID`.

## 3. Create the Client Database Sheet
1. In `/Injury Cases/Admin`, create a new Google Sheet named **`Client Database`**.
2. Rename the first tab to **`clients`** (lowercase).
3. In row 1 of `clients`, enter these headers in columns A–H, in this order:
   ```
   client_id  name  email  phone_e164  frequency  folder_id  active  last_contacted
   ```
   Shortcut: open `setup/sheet-templates/clients.csv`, copy its single line, paste
   into A1, then **Data → Split text to columns**.
4. Add a second tab named **`sent`** (lowercase) with headers in columns A–E:
   ```
   client_id  sent_at  period  message  status
   ```
   Shortcut: `setup/sheet-templates/sent.csv`.
5. Select column D of `clients` (`phone_e164`) and set **Format → Number → Plain
   text**, so a phone number typed by hand keeps its leading `+`.
6. Optional: **View → Freeze → 1 row** on both tabs.

**Record:** copy the ID from the URL —
`https://docs.google.com/spreadsheets/d/<THIS PART>/edit` → `BRIEFCASE_SPREADSHEET_ID`.

### Column rules for anyone editing the Sheet by hand
| Column | Allowed values |
|--------|----------------|
| `frequency` | `weekly`, `biweekly` or `paused` (anything else is treated as `paused`) |
| `active` | `TRUE` or `FALSE` |
| `phone_e164` | `+` then country code and number, no spaces: `+13035550001` |
| `client_id`, `folder_id`, `last_contacted` | Written by BriefCase — don't edit |

Never edit or delete rows in the `sent` tab: it is the send history and the
guard against texting a client twice.

## 4. Ownership and sharing
- All of the above must be **owned by, or editable by, the firm account** that
  you'll authorize in SOP 02. BriefCase creates client folders and docs as that
  account.
- Share `Injury Cases` with staff who need to read notes. Keep edit access on
  the `Admin` folder to the people who manage clients.
- Shared drives work too; the firm account just needs Content manager access.

## Verify
- [ ] `Injury Cases` contains `Admin`; `Admin` contains `Template` and `Client Database`.
- [ ] `Template` shows `Name: {{CLIENT_NAME}}`, `Email: {{CLIENT_EMAIL}}`, `Phone: {{CLIENT_PHONE}}`.
- [ ] `Client Database` has tabs `clients` (8 headers) and `sent` (5 headers), spelled exactly as above.
- [ ] Three IDs recorded in the setup record.

## Troubleshooting
| Symptom (in a Trigger.dev run) | Fix |
|--------------------------------|-----|
| `Sheet tab "clients" headers are [...]; expected [...]` | A header is misspelled, out of order, or has a stray space. Fix row 1. |
| `Unable to parse range: clients!A1:H` | The tab isn't named `clients` / `sent` exactly. |
| New Updates doc still shows `{{CLIENT_NAME}}` | Placeholder typed differently in the Template (case, spacing, single braces). |
| `Expected exactly one "Updates" doc in folder …` | Someone renamed, duplicated or trashed a client's `Updates` doc. Each client folder needs exactly one doc named `Updates`. |
| `Updates doc Info says "…" but the Sheet row … is "…"` | The `Name:` line in that client's doc doesn't match the Sheet. Correct whichever is wrong. |
| `File not found` on the template or folder | Wrong ID, or the authorized account can't see the file. |
