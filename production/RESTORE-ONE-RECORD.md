# Put back one lost record — for Rich, on the Windows desktop

**When:** after the switch, a setlist, payout, gig or contact was deleted or overwritten by mistake in the new app.
**What it does:** puts back that **one** record exactly as it was in a private backup of the band. Nothing else in the
band changes, including anything the band edited after the backup. Running it twice does nothing the second time.
**What it restores from:** a backup of the **new app's band** (step 1). Records that came across from the old app are in
the first backup, taken right after the copy (`SWITCHOVER.md` step 7b). The old app's export (`r968-export-…json`) is a
different format: it stays your archive of the old app and is not restored from directly.

Tested on the local emulator with a fictional band (`SW4` in `npm run test:switchover`): a deleted payout, an
overwritten setlist and a deleted setlist (its song order, set break and linked gig) came back; a gig edited after the
backup kept its edit; every other record was unchanged; a second run changed nothing; a wrong confirmation or a stale
fingerprint wrote nothing.

**Claude never runs any of this against production.** Step 4 writes to the live band and needs your go-ahead.

## 1. Take a private backup of the band (reads only)
Use the read-only key (`EXPORT-R968.md` step 3: one role, **Cloud Datastore Viewer**).
```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "$HOME\oot-private\oot-r968-reader.json"; node workspace-proof\migration\band-backup.mjs backup --project outoftimeband-27c19 --band <band id> --out "$HOME\oot-private\band-backup-$(Get-Date -Format yyyy-MM-dd).json"
```
**Success:** `Wrote …band-backup-….json (owner-only)` and a count per kind of record. The file holds the band's pay,
contacts and chat: keep it in `oot-private`, never in the repository (the tool refuses a path inside it).

## 2. Find the record
```powershell
node workspace-proof\migration\band-backup.mjs list --from "$HOME\oot-private\band-backup-<date>.json" --collection setlists
```
Each line is `setlists/<id>   <name>` (or the date and venue for `pay`, `events`, `gigdetails`). Copy the `setlists/<id>` part.

## 3. Dry run (writes nothing)
Use the write key (`SWITCHOVER.md` "Before the day" step 6: one role, **Cloud Datastore User**).
```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "$HOME\oot-private\oot-live-copy.json"; node workspace-proof\migration\band-backup.mjs restore --project outoftimeband-27c19 --band <band id> --from "$HOME\oot-private\band-backup-<date>.json" --doc setlists/<id>
```
**It prints:** `Would: bring back (missing in the band now)` or `put back the backup's version` with the fields that
differ, and a `Plan fingerprint`. If it says `nothing to do`, the record is already as it was.

## 4. Put it back (production change: only with your approval)
The same command, plus what the dry run printed:
```powershell
… the same arguments … --apply --plan <fingerprint> --confirm "outoftimeband-27c19/<band id>/setlists/<id>"
```
**Success:** `Restored setlists/<id> (…). Nothing else was changed.` Open the app: the setlist is back. If it says the
record or backup changed since the dry run, someone edited it in the meantime: run step 3 again and look before applying.
Afterwards delete the write key (`Remove-Item "$HOME\oot-private\oot-live-copy.json"`) and the service account.
