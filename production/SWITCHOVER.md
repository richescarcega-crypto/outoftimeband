# Switch-over checklist — Out of Time moves to the upgraded app at the usual address

**For Rich, on the Windows desktop.** Claude never runs any of this against production. Every command below that
touches the live project names it (`outoftimeband-27c19`) and either only reads, or asks for a typed confirmation.
The whole sequence is rehearsed in emulators by `npm run test:switchover` (SW1) and `browser/publish.browser.test.mjs` (PUB1).

## What's in this folder
| File | What it is |
|---|---|
| `firestore.r968-open.rules` | The band app's rules **plus** r968's 21 collections open, as today. Deployed before the day, so the new band can exist. |
| `firestore.r968-locked.rules` | The same, with r968's collections **read-only**. Still readable by anyone: use it only if the database isn't closed yet. |
| `firestore.r968-closed.rules` | The same, with r968's collections **closed** to everyone using the app or the public API. Your export and copy keys still read them. See `CLOSE-OLD-DATABASE.md`. |
| `check-public-access.mjs` | Asks the public API, signed out, whether each of the 21 collections can be read, listed or changed. Touches no real record. |
| `firebase.open.json`, `firebase.locked.json` | Which rules file each deploy uses (plus `firestore.indexes.json`). |
| `build-rules.mjs` | Regenerates both rules files from the tested band rules (`node production/build-rules.mjs`). |
| `build-live.mjs` | Builds the page to publish into `production/dist/` (live config kept, sign-in library, accounts on, every script and style link versioned `?v=<commit>`). Builds only; refuses uncommitted app changes. |

## Before the day
1. **Save today's live rules** (Firebase console → Firestore → Rules → copy all) into `~\oot-private\rules-before-switch.txt`. That is the exact rollback for the rules, whatever they are today.
2. Firebase console → Authentication: turn on **Email/Password**; add `richescarcega-crypto.github.io` to **Authorized domains**.
3. Deploy the **open** rules (r968 keeps working exactly as now; the band's own collections become available):
   ```powershell
   npx firebase deploy --only firestore --config production\firebase.open.json --project outoftimeband-27c19
   ```
   Check on a phone that r968 still reads and writes (send a chat message).
4. **Create the band** "Out of Time" on the new app **at a private preview**, not the usual address: build the page (step 8's command) and open `production\dist\index.html` through any local web server, e.g. `npx http-server production\dist -p 8080`, then `http://localhost:8080`. Sign up, Create my band. Note the band id (Mates ⋮ → Invite → the part of the link after `join=` and before the dot, or at the bottom of the logo editor). Put it in `production\oot-band.json` (copy `production\oot-band.example.json`; gitignored): the published page then offers this band — and only this band — Out of Time's original logo, catchphrase and poster art. Without it the band still works but sees none of them.
5. Optional — YouTube search in Song suggestions: a YouTube Data API key restricted to `https://richescarcega-crypto.github.io/*` and the YouTube Data API v3, saved as `production\youtube.json` (`{ "searchKey": "…" }`, gitignored; same steps as staging/README.md). Without it, pasting a link still works.
6. Create the **write key** for the copy: Google Cloud console → IAM → Service accounts → new account with only **Cloud Datastore User** → Keys → JSON → save as `~\oot-private\oot-live-copy.json`. (The read-only export key from EXPORT-R968.md is enough for step 3.)

## The day — in this order
1. **Tell the band** the old app is freezing for about an hour.
2. **If the database is already closed** (`CLOSE-OLD-DATABASE.md`), skip this step. Otherwise **lock writes to the old database:**
   ```powershell
   npx firebase deploy --only firestore:rules --config production\firebase.locked.json --project outoftimeband-27c19
   ```
   Check on a phone: r968 still shows everything; sending a chat message fails.
3. **Take the final export** (read-only; works while locked):
   ```powershell
   $env:OOT_R968_EXPORT = "read-only"; $env:GOOGLE_APPLICATION_CREDENTIALS = "$HOME\oot-private\oot-r968-reader.json"
   node workspace-proof\migration\export-production.mjs --project outoftimeband-27c19 --all --out "$HOME\oot-private\r968-export-final.json"
   ```
4. **Verify the export:** `node workspace-proof\migration\verify-export.mjs "$HOME\oot-private\r968-export-final.json"` — every check PASS.
5. **Dry-run the copy** (the default; writes nothing):
   ```powershell
   $env:GOOGLE_APPLICATION_CREDENTIALS = "$HOME\oot-private\oot-live-copy.json"
   node workspace-proof\migration\live-copy.mjs --project outoftimeband-27c19 --band <band id> --snapshot "$HOME\oot-private\r968-export-final.json" --manifest "$HOME\oot-private\live-manifest.json" --out "$HOME\oot-private\switchover" --owner 3
   ```
6. **Confirm the results:** open the `live-copy-dryrun-….md` it names. Check:
   - **Firebase:** says `LIVE PROJECT outoftimeband-27c19`;
   - **Band:** Out of Time, owner Rich;
   - **Export:** `r968-export-final.json`, exported a few minutes ago;
   - new documents by collection look right (events, messages, setlists, library …); conflicts 0 on the first copy; problems none;
   - payouts listed as "not on record" are the ones you expect.
7. **Run the live copy** — the same command plus the fingerprint the dry run printed and the typed project/band:
   ```powershell
   … the same arguments … --apply --plan <fingerprint> --confirm "outoftimeband-27c19/<band id>"
   ```
   It refuses if anything changed since the dry run. Then run the dry run again: it must show **0 new, 0 updated, 0 removed**.
8. **Publish the new app** at the usual address:
   ```powershell
   node production\build-live.mjs
   ```
   First write down the Pages branch's current commit (`git rev-parse HEAD` there) — that is the rollback. Then copy everything in `production\dist\` to the GitHub Pages branch (replacing the files there) and push. Wait ~10 minutes (Pages caching), then open the usual address on a phone: it shows "Welcome back, Rich".
9. **Close the old database for good** if it isn't already: `CLOSE-OLD-DATABASE.md` steps 3–4 (deploy `firebase.closed.json`, then `check-public-access.mjs` must print `CLOSED`). This is the definite end of public reads and writes.
10. Delete the write key: `Remove-Item "$HOME\oot-private\oot-live-copy.json"; Remove-Item Env:GOOGLE_APPLICATION_CREDENTIALS; Remove-Item Env:OOT_R968_EXPORT`, and delete the service account in the console.

## After: musicians join
Mates ⋮ → Musicians from the original app → **Invite** each one → they confirm "Are you …?" → you confirm. Then repeat steps 5–7 with `--identity-from-band` (and a new write key) so their earlier messages and notes become theirs. A rerun writes only what changed and never overwrites anything the band edited in the app (listed as a conflict).

## Going back (rollback)
1. Republish the original app: on the Pages branch, `git revert --no-edit <the commit that published the new app>` (or restore the tree of the commit you wrote down at step 8), push. Its page is r968's `index.html` (`41a64c9`) with the files it was published with.
2. **Do not reopen r968's collections.** They stay closed; the band's records stay in place and in your private export. Republishing the original page shows it empty (see `CLOSE-OLD-DATABASE.md`). Reopening is your decision alone and makes pay, contacts and chat public again.
3. Anything the band did in the new app: `node workspace-proof\migration\recover-r968.mjs report --project outoftimeband-27c19 --band <band id> --manifest "$HOME\oot-private\live-manifest.json" --final "$HOME\oot-private\r968-export-final.json" --out "$HOME\oot-private\recovery"` (reads only). To put back what can go back: `apply` with `--plan <fingerprint> --confirm "outoftimeband-27c19/<band id>"`.
