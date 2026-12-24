# Read the app's error reports, and purge deleted bands — for Rich, on the Windows desktop

Two small tools, run from the copy of the code in `$HOME\oot-tools` (as for BACKUP-ALL.md). Both work only on the
project you name, only with your own key, and say which project they read before they do anything.
**Claude never runs these against production.**

They only work once the rules in `docs/audit/2026-11-29-app-audit/LEAVE-DELETE-ERRORS.md` are published (your yes).

## Once: a key that can delete (only for the purge and the prune)
Reading error reports works with the backup reader key you already have (`oot-backup-reader.json`).
Purging deleted bands and old reports needs a key that can delete:
1. Google Cloud console → **IAM & Admin → Service Accounts → Create service account**, name it `oot-cleaner`.
2. One role: **Cloud Datastore User**. Then **Keys → Add key → JSON**, saved as `C:\Users\<you>\oot-private\oot-cleaner.json`.

Get the latest tools first (PowerShell): `cd $HOME\oot-tools; git pull`

## Weekly: what broke on testers' phones (read-only)
```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "$HOME\oot-private\oot-backup-reader.json"; node workspace-proof\migration\error-reports.mjs list --project outoftimeband-27c19 --days 7
```
Each different error once, most frequent first: how many times, on which screens, builds and browsers, and the app's
own lines it went through. No names, emails or accounts are in them (the phone removes them before sending).
Paste the output to Claude to have it fixed.

## Weekly: purge deleted bands, and error reports older than 90 days
```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "$HOME\oot-private\oot-cleaner.json"; node workspace-proof\migration\purge-closed.mjs list --project outoftimeband-27c19
```
This is a dry run: every band its owner deleted, when, and how many records it still holds. Bands deleted 7 or more
days ago say `DUE` (the week lets you undo a mistake by hand). It ends with the exact line to add, for example
`--apply --confirm 2`; run the same command again with `purge` in place of `list` and that line added:
```powershell
node workspace-proof\migration\purge-closed.mjs purge --project outoftimeband-27c19 --apply --confirm 2
```
The Privacy policy promises deletion within 30 days, so run it at least every three weeks; `list` says **OVERDUE** if
a band has waited 30 days.

Then the error reports (a dry run first, then with `--apply`):
```powershell
node workspace-proof\migration\error-reports.mjs prune --project outoftimeband-27c19
node workspace-proof\migration\error-reports.mjs prune --project outoftimeband-27c19 --apply
```

**Anything else** starts with `Not connecting:` / `Not doing it:` (and says what to fix) or `Failed:`.
Tested on the local emulator with fictional bands (`npm run test:switchover`, PURGE1 and ERRS1).
