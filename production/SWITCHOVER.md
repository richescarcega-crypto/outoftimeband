# Switch-over checklist — Out of Time moves to the upgraded app at the usual address

**For Rich, on the Windows desktop.** Claude never runs any of this against production. Every command below that
touches the live project names it (`outoftimeband-27c19`) and either only reads, or asks for a typed confirmation.
The whole sequence is rehearsed in emulators by `npm run test:switchover` (SW1) and `browser/publish.browser.test.mjs` (PUB1).

## What's in this folder
| File | What it is |
|---|---|
| `firestore.r968-closed.rules` | **Live since 2026-12-05.** The band app's rules, with r968's 21 collections **closed** to everyone using the app or the public API. Your export and copy keys still read them. See `CLOSE-OLD-DATABASE.md`. |
| `firestore.r968-open.rules`, `firestore.r968-locked.rules` | Removed Dec 22. They reopened r968's collections to anyone (open: read and write; locked: read). The emulator tests build them in memory; there is no file left to deploy. |
| `check-public-access.mjs` | Asks the public API, signed out, whether each of the 21 collections can be read, listed or changed. Touches no real record. |
| `firebase.closed.json` | The deploy config to use: the closed rules plus `firestore.indexes.json`. (`firebase.open.json` and `firebase.locked.json` were removed Dec 22.) |
| `RESTORE-ONE-RECORD.md` | After the switch: a private backup of the band, and putting back one lost record (LIVE-3). |
| `build-rules.mjs` | Regenerates both rules files from the tested band rules (`node production/build-rules.mjs`). |
| `build-live.mjs` | Builds the page to publish into `production/dist/` (live config kept, sign-in library, accounts on, every script and style link versioned `?v=<commit>`). Builds only; refuses uncommitted app changes. |

## Before the day
The old database is already closed (2026-12-05), and the closed rules already contain the band app's rules. **Do not
deploy any other rules file.**
1. **Rules:** nothing to deploy. Your `rules-before-close.txt` stays private; the rules to keep are the closed ones.
2. Firebase console → Authentication → **Get started** (first time only) → **Email/Password** on; then Settings → **Authorized domains** → add `richescarcega-crypto.github.io`. Both work on the free Spark plan; nothing here needs an upgrade.
3. **Deploy the one index the app needs** (only the index, not the rules):
   ```powershell
   npx firebase deploy --only firestore:indexes --config production\firebase.closed.json --project outoftimeband-27c19
   ```
   **Success:** `Deploy complete!`. If it asks whether to delete indexes that aren't in the file, answer **N**.
   Why: after sign-in the app finds your bands with one search across every band's memberships. The real service
   refuses that search without this index ("requires an index"), so you would sign in and see no band. The local
   emulator doesn't enforce indexes, so the tests cannot catch a missing one: check it in the console instead —
   Firestore Database → **Indexes** → **Single field** → an exemption for `memberships` · `uid` with **Collection group** enabled.
4. **Create the band** "Out of Time" on the new app **at a private preview**, not the usual address: build the page (step 8's command) and open `production\dist\index.html` through any local web server, e.g. `npx http-server production\dist -p 8080`, then `http://localhost:8080`. Sign up, Create my band. Note the band id (Mates ⋮ → Invite → the part of the link after `join=` and before the dot, or at the bottom of the logo editor). Put it in `production\oot-band.json` (copy `production\oot-band.example.json`; gitignored): the published page then offers this band — and only this band — Out of Time's original logo, catchphrase and poster art. Without it the band still works but sees none of them.
5. Optional — YouTube search in Song suggestions: a YouTube Data API key restricted to `https://richescarcega-crypto.github.io/*` and the YouTube Data API v3, saved as `production\youtube.json` (`{ "searchKey": "…" }`, gitignored; same steps as staging/README.md). Without it, pasting a link still works.
6. Create the **write key** for the copy, on the day, just before step 7 (the dry run uses the read-only key): Google Cloud console → IAM → Service accounts → new account with only **Cloud Datastore User** → Keys → JSON → save as `~\oot-private\oot-live-copy.json`. (The read-only export key from EXPORT-R968.md is enough for step 3.)

## The day — in this order
1. **Tell the band** the new app is coming at the usual address within the hour.
2. (The old database is already closed: no lock step.)
3. **The final export is the one you already have.** Nothing can change r968's records while they are closed, so
   `r968-export-after-close.json` (verified after closing) is the final export. Copy it to `r968-export-final.json` in
   `oot-private`, so the commands below read it:
   ```powershell
   Copy-Item "$HOME\oot-private\r968-export-after-close.json" "$HOME\oot-private\r968-export-final.json"
   ```
4. **Verify it again:** `node workspace-proof\migration\verify-export.mjs "$HOME\oot-private\r968-export-final.json"` — every check PASS.
5. **Dry-run the copy** (the default; writes nothing). Use the **read-only** key (Cloud Datastore Viewer): a dry run only
   reads the band (`migrate-r968.mjs` returns the plan before any write), so it never needs write access.
   ```powershell
   $env:GOOGLE_APPLICATION_CREDENTIALS = "$HOME\oot-private\oot-r968-reader.json"
   node workspace-proof\migration\live-copy.mjs --project outoftimeband-27c19 --band <band id> --snapshot "$HOME\oot-private\r968-export-final.json" --manifest "$HOME\oot-private\live-manifest.json" --out "$HOME\oot-private\switchover" --owner 3 --roster-since 2025-01-01
   ```
6. **Confirm the results:** open the `live-copy-dryrun-….md` it names. Check:
   - **Firebase:** says `LIVE PROJECT outoftimeband-27c19`;
   - **Band:** Out of Time, owner Rich;
   - **Export:** `r968-export-final.json`, exported a few minutes ago;
   - new documents by collection look right (events, messages, setlists, library …); conflicts 0 on the first copy; problems none;
   - payouts listed as "not on record" are the ones you expect (the same ones as in your rehearsal: `--roster-since 2025-01-01` must match it).
7. **Run the live copy** with the **write** key (step 6 of "Before the day"; only now): set
   `$env:GOOGLE_APPLICATION_CREDENTIALS = "$HOME\oot-private\oot-live-copy.json"`, then the same command plus the
   fingerprint the dry run printed and the typed project/band:
   ```powershell
   … the same arguments … --apply --plan <fingerprint> --confirm "outoftimeband-27c19/<band id>"
   ```
   It refuses if anything changed since the dry run. Then run the dry run again: it must show **0 new, 0 updated, 0 removed**.
7b. **Take the band's first private backup** (reads only; `RESTORE-ONE-RECORD.md` step 1). This is what a lost record is restored from later.
8. **Publish the new app** at the usual address (Windows; rehearsed on a copy of `main` at `fb266d0`: 33 files — 28 added,
   3 changed, the two old band images removed). The published branch `main` holds `Band.png` and `band.png`, which a
   Windows checkout can't hold side by side, so the publish copy is made **without checking files out**.
   a. Build with the band's original artwork turned on (in the folder of the tested build):
      ```powershell
      Set-Content -Encoding ascii production\oot-band.json '{ "r968BandIds": ["<band id>"] }'; node production\build-live.mjs
      ```
   The build prints a **What's New** line: how many notes it will show and their date. If it says "no new entry" and this release changes anything bandmates use, stop and ask Claude to add the notes first (`js/oot-release-notes.js`). The build refuses notes that read like build steps or mention the beta administrator's tools.
   b. Prepare the publish commit locally (nothing public yet):
      ```powershell
      $dist = "$PWD\production\dist"; $pub = "$HOME\oot-publish"; Remove-Item -Recurse -Force $pub -ErrorAction SilentlyContinue; git clone --depth 1 --single-branch --no-checkout --branch main https://github.com/richescarcega-crypto/outoftimeband.git $pub; Set-Location $pub; git reset -q; Copy-Item -Recurse -Force "$dist\*" .; git add --ignore-removal .; git rm -q --cached --ignore-unmatch -- Band.png band.png; git commit -q -m "Publish the upgraded app"; git log --oneline -2; git diff --stat HEAD~1 HEAD | Select-Object -Last 1
      ```
      The second line of `git log` is the rollback point (today `fb266d0`).
   c. **Make it public:** `git push origin HEAD:main`. Wait ~10 minutes (Pages caching), then open the usual address on a phone.
   d. Tell Claude the publish date: it commits that date on What's New's newest entry (`js/oot-release-notes.js`), so the next release starts a fresh entry. Changes to your own administration tools go to `docs/audit/2026-11-29-app-audit/INTERNAL-ADMIN-LOG.md`, never to What's New.
9. **Confirm the old database is still closed:** `node production\check-public-access.mjs --project outoftimeband-27c19` must print `CLOSED`.
10. Delete the write key: `Remove-Item "$HOME\oot-private\oot-live-copy.json"; Remove-Item Env:GOOGLE_APPLICATION_CREDENTIALS; Remove-Item Env:OOT_R968_EXPORT`, and delete the service account in the console.

## After: musicians join
Mates ⋮ → Musicians from the original app → **Invite** each one → they confirm "Are you …?" → you confirm. Then repeat steps 5–7 with `--identity-from-band` (and a new write key) so their earlier messages and notes become theirs. A rerun writes only what changed and never overwrites anything the band edited in the app (listed as a conflict).

## Going back (rollback)
1. Republish the original app, from the `oot-publish` folder of step 8 (rehearsed: restores the earlier tree exactly, without checking files out):
   ```powershell
   Set-Location "$HOME\oot-publish"; $old = git rev-parse HEAD~1; $c = git commit-tree "$old^{tree}" -p HEAD -m "Roll back to the original app"; git push origin "${c}:main"
   ``` Its page is r968's `index.html` (`41a64c9`) with the files it was published with.
2. **Do not reopen r968's collections.** They stay closed; the band's records stay in place and in your private export. Republishing the original page shows it empty (see `CLOSE-OLD-DATABASE.md`). Reopening is your decision alone and makes pay, contacts and chat public again.
3. Anything the band did in the new app: `node workspace-proof\migration\recover-r968.mjs report --project outoftimeband-27c19 --band <band id> --manifest "$HOME\oot-private\live-manifest.json" --final "$HOME\oot-private\r968-export-final.json" --out "$HOME\oot-private\recovery"` (reads only). To put back what can go back: `apply` with `--plan <fingerprint> --confirm "outoftimeband-27c19/<band id>"`.
