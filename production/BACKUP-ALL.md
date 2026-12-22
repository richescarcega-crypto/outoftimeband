# Back up every band — for Rich, on the Windows desktop

**What it does:** reads every band in the live app into private files on your PC, one file per band, in a folder named
by date (`oot-private\backups\2026-12-22\<band id>.json`). It only reads: nothing in the app changes.
**When:** once before the first beta testers join, then weekly (or before any big publish).
**Restore:** any of these files works with `RESTORE-ONE-RECORD.md` steps 2–4, exactly like a single-band backup.

Tested on the local emulator with two fictional bands (`SW5` in `npm run test:switchover`): one owner-only file per band
in a dated folder; each file lists and restores; a folder inside the repository is refused.
**Claude never runs this against production.**

## Step 1: a read-only key (once)
In the Google Cloud console for the live project (`outoftimeband-27c19`):
1. **IAM & Admin → Service Accounts → Create service account**, name it `oot-backup-reader`.
2. Give it **one role: Cloud Datastore Viewer** (reads, can't write). Then **Keys → Add key → JSON**, and move the file to
   `C:\Users\<you>\oot-private\oot-backup-reader.json`.

## Step 2: back up (PowerShell, in the repository folder on branch `claude/peaceful-maxwell-hw7kjr`)
```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "$HOME\oot-private\oot-backup-reader.json"; node workspace-proof\migration\band-backup.mjs backup-all --project outoftimeband-27c19 --dir "$HOME\oot-private\backups"
```
**Success:** `Backed up N bands from …`, the folder, one line per band with its record count, and a last line for the records outside the bands.
**Anything else** starts with `Not doing it:` (and says what to fix) or `Failed:`.

Keep the key in `oot-private` for the weekly run, or delete it after each run and make a new one next time (safer).
The files hold the bands' pay, contacts and chat: keep them in `oot-private`, never in the repository or a shared folder.

**Also saved:** `_outside-bands.json` in the same folder, with everything stored outside the bands (each person's
Only-me calendar entries, band-start approvals, beta records). It's a record to read from; restoring one of those is a
separate tool we'd build if it's ever needed.

## Running it again (as done Dec 22)
The tools live in `$HOME\oot-tools` (a copy of the code, made once). In PowerShell:

```powershell
cd $HOME\oot-tools; git pull
```

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "$HOME\oot-private\oot-backup-reader.json"; node workspace-proof\migration\band-backup.mjs backup-all --project outoftimeband-27c19 --dir "$HOME\oot-private\backups"
```

First-time setup only (already done): `cd $HOME; git clone --depth 1 --branch claude/peaceful-maxwell-hw7kjr https://github.com/richescarcega-crypto/outoftimeband.git oot-tools; cd oot-tools\functions; npm.cmd install; cd ..`
(`npm.cmd`, not `npm`: Windows blocks the npm.ps1 helper by default.)
