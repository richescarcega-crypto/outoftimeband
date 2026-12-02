# Rich: a read-only export of r968 for an offline rehearsal

This takes **about 20 minutes, once**. The result is one file on your computer.

It holds Out of Time's r968 records: gigs, setlists, songs, chat, pay, contacts, and members' phone numbers and emails. The rehearsal runs on that file in local emulators. Nothing is written to production, and nobody is invited, messaged or alerted.

Only you run these steps. Claude doesn't connect to production.

## What gets exported (the minimum)

**Included:** `members`, `events`, `gigdetails`, `setlists`, `library`, `songdetails`, `songpersonal`, `messages`, `reactions`, `pay`, `contacts`, `agendas`, `gigdebriefs`, `importantDates`, `announcements`, `suggestions`, `availability`, `proposals`.

**Left out unless you add `--all`:** `notifprefs`, `notiflog`, `activity`. These are alert settings, a log of past alerts and usage counters, and the copy doesn't need them.

## Where to keep it

- Keep it in a private folder **outside the app's Git folder**:
  - Mac or Linux: `~/oot-private`
  - Windows: `C:\Users\<you>\oot-private`
- Not inside `outoftimeband`, and preferably not in a synced folder (OneDrive, Dropbox, iCloud).
- The export script refuses to write inside the repository or over an existing file. `.gitignore` also blocks `*r968-export*.json` and `oot-private/`.
- Don't e-mail or upload the file. Delete it after the switch.

## Steps

1. **Make the private folder:** `mkdir -m 700 ~/oot-private` (on Windows, create the folder in Explorer).
2. **Create a read-only key** in the Google Cloud console for the production Firebase project:
   1. Go to **IAM & Admin → Service Accounts → Create service account**.
   2. Name it `oot-r968-reader`.
   3. Give it **one role: Cloud Datastore Viewer**, which reads Firestore and can't write. **Done.**
3. **Download the key:** open `oot-r968-reader` → **Keys → Add key → Create new key → JSON**. Move the downloaded file to `~/oot-private/oot-r968-reader.json`.
4. **Get the tools.** You need Node 20+ and Java 11+ (the Firebase emulators need Java). In your `outoftimeband` checkout, on branch `claude/peaceful-maxwell-hw7kjr`:

   ```bash
   cd functions && npm ci && cd ../workspace-proof && npm ci && cd ..
   ```

5. **Export** (read-only; prints the number of documents per collection, not their contents):

   ```bash
   OOT_R968_EXPORT=read-only GOOGLE_APPLICATION_CREDENTIALS=~/oot-private/oot-r968-reader.json node workspace-proof/migration/export-production.mjs --project <your production project id> --out ~/oot-private/r968-export-2026-12-05.json
   ```

   On Windows (PowerShell):

   ```bash
   $env:OOT_R968_EXPORT='read-only'; $env:GOOGLE_APPLICATION_CREDENTIALS="$HOME\oot-private\oot-r968-reader.json"; node workspace-proof/migration/export-production.mjs --project <your production project id> --out "$HOME\oot-private\r968-export-2026-12-05.json"
   ```

5b. **Check that the export worked** (reads the file only; prints counts, date ranges and PASS/FAIL, never messages, phone numbers or emails):

   ```bash
   node workspace-proof/migration/verify-export.mjs ~/oot-private/r968-export-2026-12-05.json
   ```

   It ends with **"The export looks complete"** if every check passes. Its output is safe to paste to Claude.

6. **Delete the key right away:** **Service Accounts → oot-r968-reader → Keys → delete**, or delete the whole service account. Then delete `~/oot-private/oot-r968-reader.json`.
7. **Rehearse offline.** Local emulators only; it starts the band's copy and the original r968 side by side in your browser:

   ```bash
   cd workspace-proof && npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace "node migration/rehearse-offline.mjs --snapshot ~/oot-private/r968-export-2026-12-05.json --out ~/oot-private/rehearsal-2026-12-05 --roster-since 2025-01-01 --serve"
   ```

   - `--roster-since`: the date from which today's six have been the band. Payouts before it show **split not on record** unless you add `--roster-history` (see `MIGRATION-R968.md`, §5).
   - It prints a PASS/FAIL line per check:
     - every gig, setlist, song, song detail, payout, contact, agenda, debrief, important date and message arrives once;
     - setlist links resolve;
     - stored splits add up;
     - flyers fit.
   - Then it prints two local addresses: **New app** (sign in with the address and password it shows) and **Original r968** (tap your name).
8. **Check a familiar gig side by side:** its Calendar card, its setlist, its flyer, the chat around it, and Pay → that payout → who got what.
9. **Send Claude only `~/oot-private/rehearsal-…/report.json`** if you want it reviewed.
   - It holds counts, check results, payout venues and dates, and member names.
   - It holds no messages, phone numbers or emails.
   - Read it first and decide.

Stop the rehearsal with Ctrl-C; the emulators and everything in them go away. The export file stays in `~/oot-private` until you delete it.

## Letting Claude run the rehearsal on your computer (optional)

The cloud session can't reach your computer, and the export never leaves it. To have Claude run step 7 and reconcile a familiar gig with you, there are two options:

- **Open this work on your computer:** in the Claude desktop app, open the `outoftimeband` folder, then ask Claude to run the offline rehearsal on `~/oot-private/r968-export-….json`.
- **Or run step 7 yourself** and paste the printed checks, plus anything that looked wrong for one gig you know well.
