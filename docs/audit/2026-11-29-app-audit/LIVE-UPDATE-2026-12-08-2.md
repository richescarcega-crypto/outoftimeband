# Live update 2 of 2026-12-08: the staging work Rich tested, for the band

Status: **published 2026-12-08** by Rich: Pages commit **`b9ddd15`** (from build `7529a9f`, What's New dated `2026-12-08-2`), on top of `796c72b`. Cloudflare lyrics helper now accepts the band's app. Phone check: Rich installed the band app fresh from Chrome (Install; the logo icon replaced an old shortcut) and What's New shows "December 8, 2026 (update 2)" with the 8 notes. Previously: ready for Rich to publish (he asked on 2026-12-08: "make the changes to the original app … the plan is for the
band to begin using it"). Rich runs each step on his PC. Nothing here has touched the live app or the live database yet.
Free: the project stays on Spark, Cloudflare and GitHub stay on their free plans.

Candidate: the branch `claude/peaceful-maxwell-hw7kjr` at **7529a9f** (later commits change only this document).
Live today: build `9934b06`, Pages commit `796c72b` (published this morning). **Rollback point: `796c72b`.**

## What bandmates get (What's New, "December 8, 2026 (update 2)")

- Song lengths for well-known songs: the original studio version, checked against the official audio on YouTube; most fill
  in by themselves, otherwise version buttons with length and year.
- Setlist → Find missing times looks up songs with no recording, saves what it finds and offers versions.
- Find lyrics also finds Genius pages (needs steps 1 and 2 below; without them lyrics work as this morning).
- Setlists: next gig first, then later gigs and drafts; past setlists behind one tap.
- Agenda dates as cards; Chat and Mates headings; Home spacing and the Dec 8 review fixes.
- A bandmate who confirmed their original account shows once, with their old photo and messages together.
- "A fresh update is ready" now appears for every publish, so phones move to this version.
- Flyer catchphrase saved before "saved" shows.

**No database rules change.** The rules deployed this morning are unchanged since `9934b06`: nothing to deploy to Firestore.

**YouTube allowance:** the live key's free 10,000 units a day are shared by the band. A search for a song's official audio
costs 100 (only when MusicBrainz has no single answer), so about 100 such songs a day; at the limit the app says so and
the version buttons still work.

## Tests

Full suite on the candidate: see the result line below (filled in when it finishes). Shortcuts the tests take that a
musician can't: fictional bands seeded in local emulators, sign-in and the YouTube key injected, YouTube / MusicBrainz /
Genius answered by the tests in each service's own format. Real-service check: Rich's phone on staging (lyrics, 11 songs
found; lengths after this update's fixes still to be checked on staging before publishing).

RESULT: **GitHub full suite on `7529a9f`: all five parts passed** (quick checks; browser groups 1–4), then deployed to staging (`https://oot-staging.web.app` serves `7529a9f`). Local full suite on `4dbad2b` (same app; `7529a9f` changes only one test's timing, FLAKE-IX1): **615 tests, 614 passed, 0 failed, 1 skipped** (unit 168, rules 113 + 113, guards 4, browser 216 + 1 skipped).

## Steps for Rich (PowerShell on the PC, one at a time)

### 1. Let the lyrics helper accept the band's app (Cloudflare, 2 minutes)

1. Open https://dash.cloudflare.com → **Workers & Pages** → **oot-lyrics** → **Settings** → **Variables and Secrets**.
2. Click the pencil next to **FIREBASE_PROJECT_IDS** and change it to exactly:
   `oot-staging,outoftimeband-27c19`
3. Pencil next to **ALLOWED_ORIGINS**, change it to exactly:
   `https://oot-staging.web.app,https://richescarcega-crypto.github.io`
4. Leave **GENIUS_TOKEN** alone. Click **Deploy** (or Save and deploy).

Staging keeps working: both old values are still in each list.

### 2. Tell the build where the lyrics helper is (once)

In `C:\Users\riche\oot-release-prep` (the folder you published from this morning), make `production\lyrics.json` with
the same address as the GitHub variable `STAGING_LYRICS_URL` (GitHub → the repo → Settings → Environments → staging):

```powershell
Set-Content -Encoding ascii production\lyrics.json '{ "helperUrl": "PASTE-THE-WORKERS.DEV-ADDRESS-HERE" }'
```

The file is never committed (production/.gitignore). The build stops with a clear message if the address looks wrong.

### 3. Get the candidate

```powershell
git fetch origin claude/peaceful-maxwell-hw7kjr; git checkout --detach 7529a9f
```

### 4. Build

```powershell
node production\build-live.mjs
```

Check the What's New line says **8 notes** dated **2026-12-08-2** (or the next day's date if it's past midnight UTC).

### 5. Prepare the publish commit, then make it public

Exactly SWITCHOVER.md step 8 b and c (same commands as this morning, with a new message):

```powershell
$dist = "$PWD\production\dist"; $pub = "$HOME\oot-publish"; Remove-Item -Recurse -Force $pub -ErrorAction SilentlyContinue; git clone --depth 1 --single-branch --no-checkout --branch main https://github.com/richescarcega-crypto/outoftimeband.git $pub; Set-Location $pub; git reset -q; Copy-Item -Recurse -Force "$dist\*" .; git add --ignore-removal .; git rm -q --cached --ignore-unmatch -- Band.png band.png; git commit -q -m "Publish update 2 of Dec 8"; git log --oneline -2; git diff --stat HEAD~1 HEAD | Select-Object -Last 1
```

The second `git log` line should be `796c72b` (the rollback point). Then:

```powershell
git push origin HEAD:main
```

Wait about 10 minutes, then open the usual address on your phone.

### 6. Phone check

1. "A fresh update is ready" appears (or pull to refresh): tap it.
2. Home ⋮ → What's New shows "December 8, 2026 (update 2)".
3. Setlists → a setlist with songs missing times → Find missing times.
4. Songs → a song without a lyrics link → Find details: a genius.com page is offered.
5. Tell Claude the publish happened and send the new Pages commit (first `git log` line of step 5).

## Rollback

From `$HOME\oot-publish` (SWITCHOVER.md "Going back", which restores the commit before):

```powershell
Set-Location "$HOME\oot-publish"; $old = git rev-parse HEAD~1; $c = git commit-tree "$old^{tree}" -p HEAD -m "Roll back to this morning's app"; git push origin "${c}:main"
```

That republishes `796c72b` (this morning's app). The Cloudflare change can stay: it only lets band members' signed-in
phones ask for lyrics.
