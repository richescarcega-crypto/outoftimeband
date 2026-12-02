# Rich: rehearse with the band's real r968 history (Windows desktop)

**What this does:** makes one read-only copy of Out of Time's r968 records on your PC, checks it, then rehearses the move in local emulators on that PC. Nothing is written to production, and nobody is invited, messaged or alerted.

**Time:** about 20 minutes the first time.

**Only you run this.** Claude never connects to production.

The export holds the band's gigs, setlists, songs, chat, pay, contacts and members' phone numbers and emails. It stays in a private folder in your user profile, **outside** the app's Git folder and outside OneDrive. The tools refuse to write it inside the checkout.

## Before you start (once)
- **Node 20 or newer:** in PowerShell, `node -v` prints `v20…` or higher.
- **Java 11 or newer** (the local emulators need it): `java -version`.
- **Your existing checkout** of `outoftimeband`, the folder you deploy from. Paths with spaces are fine.

## The procedure (PowerShell)

**1. Go to your checkout and get the tested tools.** Use your own path; keep the quotes if it has spaces.

```bash
cd "C:\path\to\outoftimeband"; git fetch origin claude/peaceful-maxwell-hw7kjr; git checkout claude/peaceful-maxwell-hw7kjr; git pull
```

```bash
cd functions; npm ci; cd ..\workspace-proof; npm ci; cd ..
```

**2. Make the private folder** (in your user profile, not Documents or OneDrive):

```bash
New-Item -ItemType Directory -Force "$HOME\oot-private"
```

**3. Make a read-only key** in the Google Cloud console for the production Firebase project:
1. Go to **IAM & Admin → Service Accounts → Create service account**.
2. Name it `oot-r968-reader`.
3. Give it **one role: Cloud Datastore Viewer**, which can read Firestore and can't write. **Done.**
4. Open it → **Keys → Add key → Create new key → JSON**.
5. Move the downloaded file to `C:\Users\<you>\oot-private\oot-r968-reader.json`.

**4. Export** (read-only). Replace `<project-id>` with the production project id:

```bash
$env:OOT_R968_EXPORT = "read-only"; $env:GOOGLE_APPLICATION_CREDENTIALS = "$HOME\oot-private\oot-r968-reader.json"; node workspace-proof\migration\export-production.mjs --project <project-id> --out "$HOME\oot-private\r968-export-2026-12-03.json"
```

- **Success looks like:** `Wrote C:\Users\…\oot-private\r968-export-2026-12-03.json (owner-only). Documents per collection:`, followed by one count per collection, then `Next: delete the service-account key`.
- **Anything else** starts with `Not exporting:` and says what to fix. It reads nothing and writes nothing in that case.

**5. Check it worked** (reads the file only; prints counts and PASS/FAIL, never messages, phone numbers or emails):

```bash
node workspace-proof\migration\verify-export.mjs "$HOME\oot-private\r968-export-2026-12-03.json"
```

- **Success looks like:** every line `PASS`, then **`The export looks complete. Next: the offline rehearsal`**.
- This output is safe to paste to Claude.

**6. Delete the key right away:**
1. In the console: **Service Accounts → oot-r968-reader → Keys → delete**, or delete the service account.
2. Then on your PC:

```bash
Remove-Item "$HOME\oot-private\oot-r968-reader.json"; Remove-Item Env:GOOGLE_APPLICATION_CREDENTIALS; Remove-Item Env:OOT_R968_EXPORT
```

**7. Rehearse the move offline** (local emulators; the window stays open until Ctrl-C):

```bash
cd workspace-proof; npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace "node migration/rehearse-offline.mjs --snapshot `"$HOME\oot-private\r968-export-2026-12-03.json`" --out `"$HOME\oot-private\rehearsal-2026-12-03`" --roster-since 2025-01-01 --serve"
```

- **Success looks like:**
  - a `Checks:` list of `PASS` lines;
  - `Problems: N  ·  Report: C:\Users\…\oot-private\rehearsal-2026-12-03\report.json`;
  - two addresses: **New app (the migrated band)** (sign in with the address and password it prints) and **Original r968 (the same records)** (tap your name).
- `--roster-since`: the date from which today's six have been the band. Earlier payouts show "split not on record" unless you add `--roster-history` (MIGRATION-R968.md §5).

**8. Look at one gig you know** in both addresses:
- its Calendar card;
- its flyer;
- its setlist and a song's links;
- the chat around it;
- Pay → that payout → who got what.

Then either paste Claude the PASS/FAIL lines plus anything that looked wrong, or open this folder in the Claude desktop app and ask Claude to run steps 5–8 with you.

## Confirmed by the real export (2026-12-03)
- **`members` holds six numbered musicians (1–6) and one document named after a musician, whose only field is `bandImagePref`.**
  - That is r968's band-photo choice. `saveBandImagePref` saves it under the musician's own name, beside their numbered record, and r968 never reads it back.
  - The check now counts musicians by number and lists the preference separately:
    - "belongs to musician N" when exactly one musician has exactly that name;
    - otherwise "owner unclear — kept for review".
  - The copy keeps it in the band's archive. It never becomes a seventh musician, and it is never linked by a near or shared name.
  - A `members` document that has no number and isn't a known r968 preference still FAILs.
  - No names are printed.

## What real data must still confirm
The rehearsal so far used representative records only. Your export settles:
- the real counts;
- any messages from people not on r968's roster;
- flyers too large to copy;
- payouts before `--roster-since`;
- names that need linking to accounts.

## Mac or Linux
Use the same steps with `~/oot-private`, forward slashes, and:
- `export OOT_R968_EXPORT=read-only GOOGLE_APPLICATION_CREDENTIALS=~/oot-private/oot-r968-reader.json` before step 4;
- `'…'` quotes instead of PowerShell's `` `"…`" `` in step 7.

## Tested here (2026-12-03) — no real Windows run was available
- **Tested:** the commands run from a checkout path containing spaces, reached through a symlink (EXP-U4–U7):
  - missing arguments, missing confirmation, missing key and a missing key file all stop with a message and a non-zero exit;
  - an `--out` inside the checkout is refused even through a different path to it;
  - a representative export passes the check;
  - a broken export fails it.
- **Fixed:** the scripts used to exit successfully without doing anything when the path was on Windows, had spaces, or went through a symlink.
- **Not tested here:** an actual Windows PowerShell session, and the production read itself.
