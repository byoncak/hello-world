# Google Drive Folder Map (real structure)

  /Injury Cases                      <- firm root (name varies per firm)
    /Admin
      Template (Google Doc)          <- copied into each new client folder as "Updates"
      Client Database (Google Sheet) <- the registry; see shared/client-registry.md
    /[Client Name]                   <- one folder per client (folder_id stored in Sheet)
      Updates (Google Doc)           <- bulleted case notes + an Info section
    /[Client Name]
      Updates
    ...

## The "Updates" doc layout
- Top: Info section ->  Name: / Email: / Phone:   (secondary match cross-check)
- Below: bulleted case notes, newest appended at the end.

## Resolution rules (matching a chat note to a client)
- PRIMARY: the Sheet row gives folder_id -> open that folder -> find the "Updates" doc.
- CROSS-CHECK: the Updates doc's Info section (Name/Email/Phone) should agree with
  the Sheet row. If they disagree, flag rather than write.
- The brain stores/uses folder_id (NOT a doc id). The doc is found inside the folder.

## Provisioning a new client (stage 00)
Main path: staff create the client folder by hand; BriefCase adds the Updates
doc and, once its Info section is filled in, a paused Sheet row. See
stages/00_provision/CONTEXT.md. The front-end path does all three itself:
- Create /Injury Cases/[Client Name] folder.
- Copy /Admin/Template doc into it, rename to "Updates", fill the Info section.
- Add a row to the Client Database Sheet (status active=TRUE).
