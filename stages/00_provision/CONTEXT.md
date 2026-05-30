# Stage 0: Provision (new client)

## Role
Creates everything a new client needs: their Drive folder, their "Updates" doc
(from the Admin template), and their row in the Client Database Sheet.

## Mode
On-demand (triggered by the secretary's "Add Client" action in the front end).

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

## Outputs
- New client folder + Updates doc in Drive
- New row in the clients Sheet
- provision-receipt.json (client_id, folder_id) -> output/

## Implementation note (Option B)
This is pure plumbing -> implement as an n8n workflow (Drive create-folder,
Drive copy-file, Docs update, Sheets append-row). No backend needed.

## Review Gate
Secretary sees the new client appear in the front-end client list.
