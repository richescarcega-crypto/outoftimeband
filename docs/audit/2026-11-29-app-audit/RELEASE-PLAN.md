# Out of Time: switching to the upgraded app at the usual address — release plan (2026-12-03)

**Tested code:** `c5333e9` (full suite passed). **Live today:** the original app, r968, unchanged. **Staging:** still `b32704c`, 15 commits behind.

Nothing below has been deployed. Every production step waits for Rich's go-ahead.

## 1. Verified so far
- [x] Read-only export of the real r968 data (Rich, Windows desktop).
- [x] Export verification passes on the real file, including the `bandImagePref` member document (`835e194`).
- [x] Offline rehearsal on the real export: `Problems: 0` (`c5333e9`).
- [x] The band's real gig history appears under Calendar → Agenda → Past. The latest gig is October 21, 2026, so Upcoming is empty.
- [x] Switching away and back (Snipping Tool) keeps your place on the Windows desktop (`c5333e9`).
- [x] **Upgrade at the same address**, rehearsed on sample records in emulators:
  - returning musicians are greeted, never let in by their old name;
  - invite → "Are you …?" → you confirm;
  - the safety cases: an invitation used twice, the wrong link, similar names, a former member, a late joiner, an outside band;
  - privacy;
  - recovery after new work (UPG1–UPG11).
- [x] **Automated and emulated only** (Rich's phone retest is in §2):
  - Song suggestions with "Search YouTube or paste a link", votes and accept;
  - announcements;
  - Chat search, Shared items, View member;
  - the share preview (Text, Email, files);
  - the band logo on the tab headers;
  - the Mates setup panel;
  - the YouTube icon and its return.

## 2. Still to test or fix before the band can switch
**Build work (Claude, no desktop needed) — done in Step 1, on local copies only (nothing deployed, production not touched):**
1. [x] **Guarded live copy** (`workspace-proof/migration/live-copy.mjs`):
   - dry run by default (writes nothing; prints a plan fingerprint);
   - `--apply` needs that fingerprint **and** the typed `--confirm "<project>/<band>"`; refuses if anything changed since the dry run;
   - names the Firebase project everywhere (`LIVE PROJECT outoftimeband-27c19`); refuses without a key, with an emulator half-set, or for a demo project (`live-db.mjs`);
   - repeat-safe: a rerun shows 0 new / 0 updated / 0 removed and never overwrites a band edit (a conflict);
   - an audit report (JSON + readable .md) for every dry run and every write; the manifest and reports stay outside the repo.
2. [x] **Guarded live recovery report** (`recover-r968.mjs`): reads only; prints the project and a back-port fingerprint; `apply` needs both.
3. [x] **Production rules** (`production/`): open and **locked** files from the tested band rules; locked makes r968's 21 collections read-only, at step 2, **before the final export**.
4. [x] **Publish step** (`production/build-live.mjs`): live config kept, sign-in library, accounts on, every script/style link `?v=<commit>`; refuses uncommitted app changes.
5. [x] **Switch-over checklist** (`production/SWITCHOVER.md`) and its **dry run in emulators** (SW1, PUB1): lock → export → verify → dry run → refused writes → copy → rerun → band edit kept → recovery report → reopen.

**On Rich's phone, once staging is updated (§3):**
- Mates first-bandmate panel.
- Song details YouTube icon → YouTube → Back, from Songs, a setlist and a rehearsal.
- Share Library → Email, and Share all setlists → Text message: the receiving apps (Samsung/Google Messages, Gmail) and long messages.
- Chat search and Shared items.
- Song suggestions: paste a youtu.be link (✅ on `0b11bc6`); the search box's width and typing "Now The Plimsouls" (fixed after `0b11bc6`, SUG-6). Search results need a YouTube key on staging first (SUG-7).
- Announcements on Home.
- **Flyer 05 on November Party (OA1):** Photo → OUT OF TIME POSTER ART → Flyer 05 → Details → Save → reopen → Share → Download → Post to social → open an Instagram or Facebook draft (Rich does any posting).
- **Flyer (2026-12-04, FLY-L1…L8):** pick one of the three December 7 looks; make a flyer for a gig and check the logo is a clean circle (Style → Logo shape) and Club stage is offered; Pay ⋮ reads "Share Pay Log", Mates ⋮ "Share Contacts".

**Before the switch, still on this list:**
- **Next milestone, after Rich approves staging:** the offline rehearsal on the real export, including the band's images (logo, Home photo) and the Home social links (FLY-L7, MT-L1).
- `production/oot-band.json` with the live band's ID before the publish build (SWITCHOVER.md, before the day step 4).
- **Open:** lock-screen notifications (push alerts) on production.

**Still open (CHECKLIST):**
- Tab order and other r968 phone settings (only Light mode is carried over).
- Private notes and reactions written in the new app don't go back on a rollback.
- Push alerts on production are not set up.

## 3. Staging and the phone
- **Address:** https://oot-staging.web.app/. Its orange ribbon shows the build: **STAGING · b32704c** until it's redeployed.
- **On `b32704c` you can test today:**
  - Calendar → Agenda Filter;
  - Songs → a song's title → Song details;
  - Calendar ⋮ proposals and share;
  - setlist reordering.

  It has none of this week's work (upgrade linking, suggestions, Chat search, share preview, the Mates and YouTube fixes).
- **To update staging (desktop):** `powershell -ExecutionPolicy Bypass -File staging\deploy.ps1` from the checkout at `c5333e9` (staging/README.md).
- **Staging never has the band's real history.** It's a separate project with sample bands. The real history is only proven in the offline rehearsal on the desktop.

## 4. Switch-over day
**Data added after the December 2 export:** nothing is lost. The copy runs from a **new export taken that day, after the old app is locked**, not the December 2 one. The order (Rich, 2026-12-03):
1. Tell the band the old app is freezing (about an hour).
2. **Lock writes to the old database.** Deploy the locked rules (built in memory by `production/build-rules.mjs`; the file was removed Dec 22 after the switch): r968's collections become read-only, so nothing can be added from then on.
3. **Take the final export.** It is read-only and still works while locked.
4. **Verify the export** (`verify-export.mjs`).
5. **Dry-run the copy** (`live-copy.mjs`; dry run is the default). It writes nothing and prints a plan fingerprint and an audit report.
6. **Confirm the results:** Rich reads the report (counts, conflicts, problems) and the Firebase project it names.
7. **Run the live copy** (`--apply` with the plan fingerprint and the typed confirmation). It refuses if anything changed since the dry run.
8. **Publish the new app** at the usual address (accounts on).

If the export came before the lock, someone could add data in between and it would be missed. Locking first closes that gap. The December 2 export was for rehearsal only.

**Signing in:**
1. The band "Out of Time" must exist before step 5 of the switch (the copy writes into it). Rich creates it **beforehand, at a private preview** on his desktop (SWITCHOVER.md, "Before the day", step 4), not at the usual address.
2. Mates ⋮ → Musicians from the original app → **Invite** each musician. Each gets their own link by text.
3. A musician opens the link → creates an account (email and password) → "Are you Amy …?" → Yes.
4. Rich confirms each one in the same view.
5. The copy runs again with the confirmed links, and each musician's earlier messages and notes become theirs.

Phones that used r968 show "Welcome back, <name>" and open nothing until the musician signs in.

**Going back:**
- The original page (r968 `index.html`) is kept. Rollback means (SWITCHOVER.md, "Going back"):
  1. republish it at the usual address (revert the Pages commit that published the new app);
  2. make r968's collections writable again (the rules saved before the switch, or the open rules).
- r968's own data is never changed by the switch: the copy only reads it.
- Anything the band did in the new app is listed by the recovery report: what goes back automatically, what conflicts and needs Rich, and what would be lost.
- Decide how long rollback stays possible (suggested: two weeks).

## 5. Remaining steps, in order
| # | Step | Who | Desktop? |
|---|---|---|---|
| 1 | ✅ Build the guarded live copy, live recovery report, production rules, publish step and switch-over dry run; full suite | Claude | No |
| 2 | Deploy the new candidate to staging | Rich | **Yes** |
| 3 | Phone retest on staging (§2 list) | Rich | No (phone) |
| 4 | Rerun the offline rehearsal on the real export with the final candidate (`Problems: 0`). One PowerShell block, tested commit `cda7a37`: REHEARSAL-2026-12-04.md | Rich | **Yes** |
| 5 | Production Firebase: turn on Email/Password sign-in; add `richescarcega-crypto.github.io` to Authorized domains. Optional: a YouTube Data API key; push setup | Rich | Console (desktop easier) |
| 6 | Create the write key for the live copy (and delete it after) | Rich | **Yes** |
| 7 | Switch-over day, in order: announce the freeze → lock r968 → final export → verify → dry-run the copy → confirm → live copy → publish the new app → invite | Rich (with Claude's checklist) | **Yes** |
| 8 | Musicians join and confirm; copy again with links | Band (phones) + Rich | Copy run: **Yes** |
| 9 | Rollback window; retire r968 after it | Rich | Rollback: **Yes** |
