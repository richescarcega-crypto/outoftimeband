# Offline rehearsal on the real export — 2026-12-04

**For Rich, on the Windows desktop.** Everything runs in local emulators on your PC. The export never leaves `C:\Users\riche\oot-private`, nothing is published, and production is not read or written.

**Tested commit:** `cda7a3723ae6d6a0b3d15b31980cb808275b8244` (`cda7a37`).
- The full suite passed on it here: 180 of 181 tests, none failed. The one skipped test (MIG7) runs only when given a real export.
- The same rehearsal command, run here on the fictional representative export, printed every check `PASS`, `Problems: 0`, and both addresses.
- **Not tested here:** the PowerShell wrapper itself. There is no Windows in this environment.

## 1. The command (paste the whole block into PowerShell)

It checks that the export exists and that your checkout has no uncommitted changes. It then puts the checkout on the tested commit and writes a new report folder. It starts the rehearsal and opens the original app (left) and the migrated app (right) side by side as soon as they're ready. Ctrl-C stops it, and the emulators and everything in them go away.

```powershell
$ErrorActionPreference = 'Stop'
$repo   = "$HOME\Documents\outoftimeband"
$export = "$HOME\oot-private\r968-export-2026-12-02-113527.json"
$commit = 'cda7a3723ae6d6a0b3d15b31980cb808275b8244'
$out    = "$HOME\oot-private\rehearsal-" + (Get-Date -Format 'yyyy-MM-dd-HHmmss')
if (-not (Test-Path -LiteralPath $export)) { throw "No export at $export - check the file name." }
if ("$export$out" -match ' ') { throw "A path has a space in it; move the export to a folder without spaces." }
Set-Location -LiteralPath $repo
if (git status --porcelain --untracked-files=no) { throw "This checkout has uncommitted changes. Nothing was changed; commit or stash them, then paste this again." }
git fetch origin claude/peaceful-maxwell-hw7kjr
git checkout --detach $commit
if ((git rev-parse HEAD) -ne $commit) { throw "The checkout is not on the tested commit." }
New-Item -ItemType Directory -Path $out | Out-Null
Set-Location -LiteralPath "$repo\workspace-proof"
npm install --no-audit --no-fund
$ErrorActionPreference = 'Continue'
$log = Join-Path $out 'console.txt'
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
Add-Type -AssemblyName System.Windows.Forms
$area = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea; $half = [int]($area.Width / 2)
$newApp = ''
npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace "node migration/rehearse-offline.mjs --snapshot $export --out $out --roster-since 2025-01-01 --serve" | ForEach-Object {
  $line = "$_"; $line; Add-Content -LiteralPath $log -Value $line
  if ($line -match 'New app \(the migrated band\): (\S+)') { $newApp = $Matches[1] }
  if ($line -match 'Original r968 \(the same records\): (\S+)') {
    $oldApp = $Matches[1]
    if ($edge) {
      Start-Process $edge "--user-data-dir=$out\browser-original --no-first-run --window-position=0,0 --window-size=$half,$($area.Height) --app=$oldApp"
      Start-Process $edge "--user-data-dir=$out\browser-new --no-first-run --window-position=$half,0 --window-size=$half,$($area.Height) --app=$newApp"
    } else { Start-Process $oldApp; Start-Process $newApp }
  }
}
```

**What success looks like:**
- a `Checks:` list where every line is `PASS`;
- `Problems: 0  ·  Report: C:\Users\riche\oot-private\rehearsal-…\report.json`;
- two windows: the **original app** on the left (tap your name) and the **migrated band** on the right. Sign in on the right with the address and password printed next to "New app". Those are the rehearsal's own demo sign-in, not a real account.

`console.txt` in the same report folder keeps everything the command printed. That file and the PASS/FAIL lines are safe to paste to Claude. **`report.json` is not:** it names real musicians. Keep it on your PC.

**If it stops early:**
- `No export at …`: the file name differs. Check `C:\Users\riche\oot-private`.
- `uncommitted changes`: nothing was changed. `git stash`, then paste the block again (`git stash pop` afterwards brings your changes back).
- `npx` blocked by the execution policy: run `Set-ExecutionPolicy -Scope Process Bypass` in the same window, then paste again.

**Afterwards**, to put the checkout back where it was: `git switch -`.

## 2. What to compare (left: original · right: migrated)

| What | Original app (left) | Migrated band (right) | Same means |
|---|---|---|---|
| **Musicians and portraits** | Mates | Mates, then **⋮ → Musicians from the original app** | All six, the same names, instruments and photos. Nobody has an account yet; each one is waiting for an invitation. |
| **Home image and social links** | Home | Home | The same logo, group photo and catchphrase, and the same Instagram/Facebook/website links (each one opens the right page). |
| **Gigs** | Calendar | Calendar → Month and Agenda | Pick three you know: one past, the next one, one far ahead. Date, venue, address, times and notes match. |
| **Songs** | Songs | Songs, then tap a title | The same count. On two songs, the key, BPM, lead vocal, length and the YouTube/lyrics links match. |
| **Setlists** | Setlists | Setlists | The same sets, in the same song order, linked to the same gig. Each set's total playing time is shown. |
| **Saved flyers** | the gig's flyer | the gig → **View flyer** | Open `flyers.html` in the report folder first (below). Then, in the app, each one says **VIEW FLYER** and shows the original. |
| **Chat history** | Chat (band and DMs) | Chat → band chat; Chat → a musician | The same messages, in order, with the right sender. Scroll to the oldest message in both. |
| **Pay** | Pay | Pay → a payout | Who got what, to the cent. Payouts before 2025-01-01 say "split not on record" (expected; listed in report.json). |

### Saved flyers: the private side-by-side page
The command also prints one line per saved flyer, for example
`2026-01-21  gig 17…: same image · VIEW FLYER · original calendar shows it`,
and writes `flyers.html` in the report folder: your backup's image on the left and the band's copy on the right, for every
saved flyer. Open it by double-clicking it. **It contains your band's artwork. Keep it on your PC, like report.json.**
The printed lines contain dates, gig numbers and the words *same image*, *VIEW*/*UPDATE* and the changed field names only, so they are safe to paste.

- **same image** on every line: the band's copy is your backup's flyer byte for byte.
- **VIEW FLYER:** nothing on the poster differs from the gig. Capital letters alone ("PIER HALL" and "Pier Hall") count as the same.
  **UPDATE FLYER (Venue changed)** means the gig's venue really differs from what the poster says; the app still opens
  the original and lists the change. A new design is made only if you tap **Make a new design…** and confirm; the original
  stays under ⋮ → **Earlier versions**.
- **original calendar does NOT show it:** the gig has no date the original app's calendar can sort on, so the left window
  can't list it, while the new calendar does. That explains a gig missing from the old preview but present in the new app.
  A line `Gig details with no calendar event` means a gig's details exist with no calendar entry in either app.

The left window now runs the original app with its own published scripts (not today's copies), so what it shows is what the band saw.

## 3. What a returning musician sees on first sign-in (after the real switch)
1. They open the usual address. A phone that used the original app shows **"Welcome back, Amy"**. It's a greeting only: nothing of the band shows until they sign in.
2. Rich sends each musician their own link: **Mates ⋮ → Musicians from the original app → Invite Amy**. The link keeps the familiar address.
3. Amy opens it and sees **"Rich Escarcega invited you to Out of Time as Amy Eisenberg Ritz…"**. She creates an account (email and password) and taps Join.
4. **"Are you Amy Eisenberg Ritz?" → Yes.** Her saved Light mode is still on.
5. Rich confirms in the same view (**Yes, that's Amy** / **Not them**).
6. The next copy run moves Amy's earlier direct messages, notes and votes to her account.

You can try steps 2–4 in the rehearsal: in the right window, Mates ⋮ → Musicians from the original app → Invite, then open the copied link in a private Edge window.

## 4. Remaining release blockers (after a clean rehearsal)
1. **Staging is still on `9f4d51c`, which has the join bug (JOIN-1): from Dec 16 to Jan 9 almost every invitation would fail.** Deploy the candidate to staging **before Dec 16** (`powershell -ExecutionPolicy Bypass -File staging\deploy.ps1` from the checkout at the candidate commit) and do the phone retest in RELEASE-PLAN.md §2.
2. **Production Firebase console:** turn on Email/Password sign-in, and add `richescarcega-crypto.github.io` to Authorized domains.
3. **Before the day** (SWITCHOVER.md):
   - save today's live rules;
   - deploy the *open* rules;
   - create the band "Out of Time" at a private preview;
   - put its ID in `production\oot-band.json`;
   - create the write key.
4. **Decision for Rich: lock-screen alerts aren't set up on production.** The in-app notices work. Switching without them is possible, but the band should know.
5. **If the release candidate moves past `cda7a37`** (the readability fixes and the overview are being finished now), rerun this block with the new commit. Expect `Problems: 0` before switch day.

## 5. Switch and rollback (SWITCHOVER.md has the exact commands)
**Switch, in order:**
1. Tell the band (about an hour).
2. Lock writes to the original app.
3. Take the final export.
4. Verify it.
5. Dry-run the copy.
6. Read the dry-run report: the project, band, counts, 0 conflicts, no problems.
7. Run the live copy with the fingerprint and the typed confirmation.
8. Rerun the dry run, which must show 0 new / 0 updated / 0 removed.
9. Publish the new app at the usual address.
10. Invite each musician.

**Rollback:**
1. Republish the original page at the usual address (revert the commit that published the new app).
2. Make the original collections writable again (the rules you saved before the switch).

The copy only reads the original data, so it is untouched. The recovery report lists anything done in the new app since, and what would come back.

**Production publishing waits for your approval at every step marked "Yes" in RELEASE-PLAN.md §5.**
