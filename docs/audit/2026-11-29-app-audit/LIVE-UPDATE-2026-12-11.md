# Live update 2 of Dec 10 (published 11:2x AM PST, Dec 10): app only, no database rules

**Candidate:** `4ec6762` on `claude/peaceful-maxwell-hw7kjr`. All 10 staging checks passed on `4ec6762`
(Dec 10). It is live on staging as `STAGING · 4ec6762`.

**Database rules: no step.** No rules file changed since the last publish (`8df8123`). `git diff --stat 8df8123..4ec6762 --
production/ workspace-proof/firestore.rules` prints nothing. So this is an app-only publish, and rolling back is one step.

**Rollback point:** Pages `c49db6a` ("Publish the Dec 10 update").

## What goes out (What's New, 9 notes)

- Invite sheet: Text it next to Copy link.
- Schedules, the song library and pay logs shared to chat read cleanly on a phone.
- The last ALL-CAPS buttons now use normal capitals.
- Pay: one **+ New pay entry ▾** opens Split gig pay or Request reimbursement. Pay report, How to pay me, Past gigs and
  My reimbursement requests are in Pay ⋮. An empty Pay log says "No activity to report yet."
- Split gig pay keeps its title row and ✕ at the top while the form scrolls.
- Contacts: one Show picker instead of a row of role buttons.
- Chat ⋮ in every band, with Search chats and Shared items.
- Show night: the setlist comes first.
- Another band's gig today: its Home line goes to that band's Home, and its ✕ hides it for the day.

## Steps (owner, on the PC, PowerShell in the repo folder)

### 1. Lyrics address

`production\lyrics.json` is still on the PC from Dec 8 (it is never committed). Leave it as it is.

### 2. Get the candidate

```powershell
git fetch origin claude/peaceful-maxwell-hw7kjr; git checkout --detach 4ec6762
```

### 3. Build

```powershell
node production\build-live.mjs
```

Check that the What's New line says **9 notes**, dated with the publish date. A second publish on the same day reads `…-2`.

### 4. Prepare the publish commit, then make it public

```powershell
$dist = "$PWD\production\dist"; $pub = "$HOME\oot-publish"; Remove-Item -Recurse -Force $pub -ErrorAction SilentlyContinue; git clone --depth 1 --single-branch --no-checkout --branch main https://github.com/richescarcega-crypto/outoftimeband.git $pub; Set-Location $pub; git reset -q; Copy-Item -Recurse -Force "$dist\*" .; git add --ignore-removal .; git rm -q --cached --ignore-unmatch -- Band.png band.png; git commit -q -m "Publish the next update"; git log --oneline -2; git diff --stat HEAD~1 HEAD | Select-Object -Last 1
```

The second `git log` line should be `c49db6a`, the rollback point. Then:

```powershell
git push origin HEAD:main
```

Wait about 10 minutes, then open the usual address on your phone.

### 5. Phone check

1. "A fresh update is ready" appears, or pull to refresh. Tap it.
2. Home ⋮ → What's New shows the new date with the 9 notes.
3. Pay → **+ New pay entry ▾** → Split gig pay. Scroll down the form: the title and ✕ stay at the top. Tap ✕.
4. Tell Claude the publish happened, and send the first `git log` line from step 4 (the new Pages commit).

## Rollback

```powershell
Set-Location "$HOME\oot-publish"; $old = git rev-parse HEAD~1; $c = git commit-tree "$old^{tree}" -p HEAD -m "Roll back to the Dec 10 app"; git push origin "${c}:main"
```

That republishes `c49db6a`. No rules to revert.

## After publishing (Claude)

- In `js/oot-release-notes.js`, commit the release under the date the build stamped.
- Record the Pages commit and the phone check here.

## Published (Dec 10, about 11:25 AM PST)

- The owner did steps 1–4 from `C:\Users\riche\oot-release-prep`. At first he ran step 1 in `oot-publish` by mistake. That
  was harmless: step 3 deletes and re-clones that folder, and nothing was pushed from it.
- Build: 60 links `?v=4ec6762`, What's New 9 notes dated `2026-12-10-2`.
- Pages: `c49db6a..af96746` on `main` ("Publish update 2 of Dec 10"). The rollback point is `c49db6a`.
- `js/oot-release-notes.js`: release committed as `2026-12-10-2`.
- Phone check: done Dec 10 (PST). What’s New on the bandleader’s phone shows “December 10, 2026 (update 2)”.
