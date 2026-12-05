# Close the original app's database (option C) — for Rich, on the Windows desktop

**What this does:** nobody can read or change the original app's 21 collections any more: not a stranger, not a signed-in
account, not the original app itself. Every record stays where it is. Your read-only export key still reads all of them,
so the backup and the later move to the signed-in app keep working.

**What it doesn't do:** it doesn't delete anything, change the published page, or touch the signed-in app's band
permissions (the same 105 band-permission tests pass against this rules file).

**Claude never runs any of this against production.** Every production change below needs your go-ahead first.

Tested on the local emulator with fictional bands:
- `SW3` (`npm run test:switchover`): all 21 collections refuse a signed-out visitor, a signed-in account in no band and the
  owner of an unrelated band (read, list and change); the export with `--all` and its check still pass; the probes change nothing.
- `test:rules:closed`: the 105 band-permission tests, run against `production/firestore.r968-closed.rules`.
- `CLOSE1` (browser): what the original app shows at the moment of closing (below); every record kept.

## What your musicians will see
- **A phone with the app already open** keeps what is on screen until it is closed or refreshed. Nothing they do saves.
- **Opening the app again:** the logo, band photo and the tab bar look as usual, and anyone can still tap their name
  (the names are built into the page). **Every tab is empty:** the calendar has no gigs, Chat says "No messages yet",
  Pay says "$0 · No gigs logged yet", and Songs, Setlists and Mates show nothing from the band. It looks as if
  everything was deleted. **It wasn't.** That is why the band message below says so.
- Anything they type (a chat message, a pay entry) is not saved.

## Message for the band (send before step 3)
> Heads-up: I'm closing the old Out of Time app's database today to keep our pay, contacts and chat private. After
> that, the app will open but look empty: no gigs, messages or pay. Nothing is deleted; everything is saved and will
> come across to the new app, where you'll sign in with your own account. Until then, I'll text you the gig details and
> setlists directly. Please don't enter anything in the old app; it won't be saved.

Send the next gig's time, address and setlist in the same text if one is coming up.

## Step 1 — a fresh private backup (reads only)
1. **Save today's rules:** console.firebase.google.com → **outoftimeband-27c19** → **Firestore Database** → **Rules** →
   select all → copy → paste into a new file `C:\Users\<you>\oot-private\rules-before-close.txt`. Keep it private.
2. **Make the read-only key again** (you deleted the last one, as planned): follow `EXPORT-R968.md` step 3
   (Service Accounts → `oot-r968-reader`, one role **Cloud Datastore Viewer**, JSON key into `oot-private`).
3. **Get the tested tools:** `EXPORT-R968.md` step 1, on branch `claude/peaceful-maxwell-hw7kjr`.
4. **Export every collection** (note `--all`):
   ```powershell
   $env:OOT_R968_EXPORT = "read-only"; $env:GOOGLE_APPLICATION_CREDENTIALS = "$HOME\oot-private\oot-r968-reader.json"; node workspace-proof\migration\export-production.mjs --project outoftimeband-27c19 --all --out "$HOME\oot-private\r968-export-before-close.json"
   ```
   **Success:** `Wrote …r968-export-before-close.json (owner-only)` and a count for each of the 21 collections.
5. **Check it:**
   ```powershell
   node workspace-proof\migration\verify-export.mjs "$HOME\oot-private\r968-export-before-close.json"
   ```
   **Success:** every line `PASS`. This output holds no messages, phone numbers or emails; it is safe to paste to Claude.
6. **Copy** the export and `rules-before-close.txt` to a second private place (an encrypted USB stick or your private
   cloud folder). Keep the key until step 4 below; then delete it (`EXPORT-R968.md` step 6).

## Step 2 — check the before state (reads nothing private)
```powershell
node production\check-public-access.mjs --project outoftimeband-27c19
```
Expected today: `NOT CLOSED`, with `OPEN` on each line. It asks for a record that can't exist and a search nothing
matches, and tries an update that only applies to an existing record on one that doesn't — no real record is read or
changed.

## Step 3 — close (production change: only with your approval)
```powershell
npx firebase deploy --only firestore:rules --config production\firebase.closed.json --project outoftimeband-27c19
```
**Success:** `Deploy complete!`. The rules apply within about a minute.

## Step 4 — verify, signed out
1. Run step 2's command again. **Success:** every line `read: refused  list: refused  change: refused`, then
   `CLOSED: every read, list and change was refused.`
2. On your Galaxy, in a private tab, open the usual address: the app opens and every tab is empty (as above).
3. Run step 1's export again into `r968-export-after-close.json` and its check: every line `PASS`, with the same counts
   as before. That proves nothing was lost and the backup still works while closed. Then delete the key.
Paste the outputs of 1 and 3 to Claude.

## If something goes wrong — recovery that stays closed
- **The records are never at risk:** they stay in the database, and the export key still reads them.
- **Do not reopen the old rules to "fix" the app.** That exposes pay, contacts and chat again to anyone.
- **A musician needs something from the old app** (a gig, a setlist, a contact): ask Claude; it reads your private export
  file on your PC (`verify-export.mjs` and the rehearsal tools) and you send them the detail directly.
- **A record is lost or wrong in the new app later:** restore it from the private export (the single-record restore tool
  is on the checklist, LIVE-3, and is tested before the switch-over).
- **The rules deploy itself fails** (an error instead of `Deploy complete!`): nothing changed; send Claude the message.
- **Reopening on purpose** is your decision alone: paste `rules-before-close.txt` back in the console (Rules → Publish),
  knowing it makes everything public again.

## After closing: the switch-over
The switch-over (`SWITCHOVER.md`) still works: its export and copy use your keys, which the closed rules don't affect.
Skip its "Lock writes" step (already closed) and its "Reopen r968" rollback step (replaced by the recovery above).
