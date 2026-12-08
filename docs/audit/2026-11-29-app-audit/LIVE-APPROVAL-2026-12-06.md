# What would go live: request for Rich's approval (2026-12-06)

Status: **published 2026-12-08** (Rich approved for live; he ran each step on his PC). Rules: `production/firestore.r968-closed.rules` deployed (SEC-1 and LOOK-1 changes). App: built from `9934b06` (the app as tested on staging, `6267ca7`, plus the public Credits page); full suite on `9934b06`: browser 213 passed, 0 failed, 1 skipped, all other suites passed. Pages commit `796c72b`; **rollback point `9251c03`**. What's New: 16 notes dated 2026-12-08. The original 2026-12-06 request follows, for the record. Earlier status: **not deployed.** Nothing here has touched the live app or the live database. Rich runs every step on his PC,
one at a time, and approves each one first. The project stays on Spark: none of this costs money.

Candidate commit: **`6c5bafd`** (later commits on the branch change only this document) on `claude/peaceful-maxwell-hw7kjr` (was `e908b12`, `9fa5a84`, `3518e79`, `b9a94d2`; Rich held live approval until the final release). Since `b9a94d2`: the Facebook and Instagram buttons open the page in the same tab (SOCIAL-BACK, your staging check decides), Add to setlist / Add to rehearsal (ADD-DRAWER), the Songs ⋮ suggestion items (SUGG-MENU), Duration "from video" (DUR-VIDEO), Find lyrics (LYR-FIND), the Contacts icon (CONTACT-ICON), Calendar's Next gig (NEXTGIG-PILL), the staging key check (STAGING-KEY) and What's New notes for them; no rules change. Live today: the app published 2026-12-05 (build
`07fc797`, Pages commit `9251c03`) and the closed rules deployed with it.

## 1. Database rules: two changes, one deploy

The only rules file to deploy is `production/firestore.r968-closed.rules` (already regenerated from the tested rules;
unit test SW-U3 checks it is current). Compared with what is live, it changes exactly two things:

| Change | Before (live now) | After |
|---|---|---|
| **Starting a band (SEC-1)** | Any signed-in account can start a new band. | Only an account Rich has approved (a `bandStarters/{uid}` record he adds in the Firebase console) can start one. No app account can add, change or list that record. Joining a band by invitation, and claiming your original-app roster entry, needs no approval and works as before. |
| **Suggestion details (LOOK-1)** | A song suggestion holds the title, artist, note and recording. | It may also hold a length, a BPM (20–400), an https lyrics page, the video's runtime and where each came from. Each is checked; anything malformed is refused. Nobody can change them after sending. |

Everything else is unchanged: the original app's 21 collections stay closed, the Beta Dashboard stays Rich's alone, and
nothing about pay, contacts or chat changes.

### Who can do what with a song suggestion

| Person | Before | After |
|---|---|---|
| Ordinary musician | Sends a suggestion, votes once, can't accept | Same, and the suggestion can carry its details |
| Band leader (owner or admin) | Sends, votes, accepts into Songs | Same; accepting copies the details into the song |
| Guest (substitute) | Can't send or vote | Unchanged |
| Someone outside the band, including another band's leader | Can't see, send or vote | Unchanged: can't see or send, with or without details |

## 2. Test results (latest first)

**Full suite on `6c5bafd` (the candidate): 591 passed, 0 failed, 1 skipped** (unit 150, rules 113 + 113 for production, switch-over 4, browser 211 + MIG7 skipped as always; exit code 0). It is `c1d5765` plus the What's New notes and this document.

**Full suite on `c1d5765`: 591 passed, 0 failed, 1 skipped** (unit 150, rules 113 + 113 for production, switch-over 4, browser 211 + MIG7 skipped as always; exit code 0). The rules are byte-for-byte those tested on `b9a94d2`. Notes on the runs before it: on `b14a2b8` TUT-J failed for a real reason (the lesson looked for the gig's name in the old Next gig tile; fixed in `c1d5765`, NEXTGIG-LESSON). A first run on `c1d5765` stopped when the test machine's disk filled with old screenshot folders; after clearing them, the rerun is the result above. TUT-S timed out once on `cbab4dd` and passed since (FLAKE-TUTS).

### Earlier runs

**Full suite on `ed758a6`: 585 passed, 0 failed** (unit 149, rules 113 + 113 for production, switch-over 4, browser 206; exit
code 0). **Full suite on `b9a94d2` (the candidate): 585 passed, 1 failed, 1 skipped; the one failure, BD1 (Beta Dashboard screen-time count, 3 s counted where 4 was expected, under full-suite load), then passed 3 of 3 times on its own on `b9a94d2` (FLAKE-BD1, recorded).** Earlier, on `3518e79`: 586 passed, 0 failed, 1 skipped (unit 149, rules 113 + 113 for production, switch-over 4, browser 207 + MIG7 skipped as always: it only makes side-by-side sample images when asked; exit code 0). (The earlier `e908b12` run: 573 passed, 0 failed.) The rules are byte-for-byte the
ones tested on `e908b12`: no rules change since. All in local emulators with fictional bands. Shortcuts a customer can't take: the browser tests seed
fictional bands and inject sign-in and the stand-in YouTube key; provider answers (YouTube, MusicBrainz) are stand-ins in
each provider's format.

| Rule | Test | Result |
|---|---|---|
| Unapproved users can't start a band, by the app or directly, and can't approve themselves | R24.1 | ✅ pass |
| A signed-in stranger reads, lists, adds, changes and deletes nothing in an existing band | R24.2 | ✅ pass |
| An invited musician joins once and claims their original-app roster entry once, with no extra band or duplicate | R24.3 | ✅ pass |
| Rich reads the Beta Dashboard; another band's leader and an ordinary member get none of it and change no platform setting | R25.1, R25.2 | ✅ pass |
| A beta band's owner still manages their own musicians | R25.3 | ✅ pass |
| The same Dashboard rule on three phones | DA1 (browser) | ✅ pass |
| Musicians suggest as themselves; guests and other bands can't | R20.1 | ✅ pass |
| Musician and leader send details; guest and another band's leader can't send or read them; nobody edits them later; a leader accepts with details; a musician can't accept | R20.6 | ✅ pass |
| Malformed details are refused | R20.5 | ✅ pass |

## 3. The app publish

Everything since `07fc797` on the work branch, built with `production/build-live.mjs`. The changes musicians would see:
- Song lookup: Add Song, Suggest a Song and Song details offer to fill in a blank length, artist and lyrics page; Songs ⋮
  → Find missing details does up to 25 songs at once. BPM stays typed by hand (GetSongBPM deferred).
- Home social buttons open the band's page, now larger (50 px), further apart and clear of Change photo; a near miss opens nothing. On Android they open the band's page in place of Out of Time, in the same tab, so one Back should return Home (SOCIAL-BACK; the app and the Chrome tab both took three Backs on your Galaxy; your staging check decides); the real-iPhone check is still pending.
- One tap on a portrait shows it large; What's New for private bands; Help lessons; "Link this account to …?".
- "Starting a band is by invitation for now" when an account isn't approved.

Added since `b9a94d2` (no rules change):
- Add to setlist / Add to rehearsal: the drawer shows where the song goes (one choice is shown as plain text; several can be picked); nothing is added until the one Add button; ×, Back and tapping outside cancel; then "Added to Saturday Night · Set 2".
- Songs ⋮: Suggest a song (opens with the search ready) and Song suggestions (N) (opens Pending; History one tap away).
- Find fills a blank Duration with the recording's length, or "4:12 · from video" when only the video is known; your own duration and lyrics link are kept and carried over on accept.
- Song details → Find lyrics fills a blank Lyrics field (Use this link when there are several) instead of only opening a web search.
- Mates → Contacts: a contact-card icon. Calendar: a compact "Next gig · Dec 18" that jumps to the gig, hidden with no gig coming.

Added since `e908b12` (no rules change):
- Help lessons, all with Voice A narration and captions: Find the right recording and lyrics, Propose a song, Build a timed
  setlist, Share your setlist, Book or change a gig, Find a rehearsal date everyone can make, It's gig day, Band chat and
  direct messages, Make and share a gig flyer, Members, invitations and roles, Gig pay and band contacts; Create your band
  (now with the beta approval step) and Got an invite? re-recorded.
- Add New Song / Suggest a song: the version picked also becomes the Practice recording when that is blank (LOOK-4).
- Pay: + Log Gig Pay asks which gig; owners and admins can remove a payout logged wrong.
- Returning musicians: their own link can be texted with Share…; Confirmed says when the history moves; Mates shows
  "Joined · confirm it's them" and "Confirmed · not linked yet" to leaders; the Roles sheet lists accounts only.
- "Musician" is the role's name everywhere; Read by has one OK; the rehearsal vote cue, proposal title and 24-hour times
  are fixed; Pick songs no longer shows the setlist editor through it; the band name survives the approval screen.

**Optional:** the new home-screen icon (ICON-1) ships with this publish if you've approved the Android preview.

## 4. Files on your PC (gitignored, never in chat)

- `production\youtube.json` with `{ "searchKey": "…" }`: **saved by Rich on 2026-12-06 at
  `C:\Users\riche\oot-release-prep\production\youtube.json`**, so build and publish from `C:\Users\riche\oot-release-prep`
  (the build reads the key from `production\youtube.json` in the folder it runs in; it checks the key's format and stops if
  it looks wrong). A **separate live key**, restricted to
  `https://richescarcega-crypto.github.io/*` and the YouTube Data API v3 only, no billing account. Without it the app
  works and search says "isn't set up yet"; pasting a YouTube link still works.
- `production\oot-band.json`: already there from the switch-over.
- No `bpm.json` (GetSongBPM deferred).

## 5. Console records (optional)

- `bandStarters/{uid}` for each future beta leader you approve to start a band. Out of Time already exists and needs
  none. Your own account needs one only if you want to start another band.

## 6. Order and commands (PowerShell, on your PC, after approval)

1. Rules first: the live app keeps working with them (its suggestions carry no details, which the new rules allow):
   ```
   npx firebase deploy --only firestore:rules --config production\firebase.closed.json --project outoftimeband-27c19
   ```
2. Then the publish, as in `production/SWITCHOVER.md` step 8 (build, prepare the publish commit, push). Note the new Pages
   commit for rollback.
3. Galaxy check: Add Song → search a song; Suggest a Song shows its details; Find missing details on one song.

**If the app goes first:** suggestions are still sent, without their details (the app retries without them).

## 7. Rollback

- **Rules:** Firebase console → Firestore → Rules → the previous version → Revert, or deploy
  `production/firestore.r968-closed.rules` from commit `07fc797` with the same command.
- **App:** republish Pages commit `9251c03` (SWITCHOVER.md, rollback section).

## 8. Staging first (Rich, on the PC, before any live step)

Staging is a separate test project with sample bands: nothing there touches the live app or the band's data.

1. In the folder that has `staging\firebase-web-config.json` (where staging was deployed from before):
   ```powershell
   git fetch origin claude/peaceful-maxwell-hw7kjr; git checkout --detach b9a94d2
   powershell -ExecutionPolicy Bypass -File staging\deploy.ps1
   ```
   Gitignored files (`youtube.json`, `oot-band.json`, `firebase-web-config.json`) are not touched by the checkout.
2. Open **https://oot-staging.web.app/** in Chrome on the Galaxy. The orange ribbon must read **STAGING · b9a94d2** (pull to
   refresh if it shows an older build).
3. Sign in with your staging account (Home ⋮ → Sign Out first if another account is open).
4. Lessons: Home ⋮ → Help & tutorials. Direct previews (each plays in the phone's browser):
   https://oot-staging.web.app/tutorials/create-band.mp4 · join-band.mp4 · members-roles.mp4 · share-setlist.mp4 ·
   gig-day.mp4 · find-recording.mp4 · pay-contacts.mp4 (same address, swap the file name).
5. YouTube search on staging needs its own key in `staging\youtube.json`, restricted to `https://oot-staging.web.app/*`.
   The live key won't work there (it is restricted to the live address); without a staging key, search says it isn't set up
   and pasting a link still works.
6. Galaxy check: Home → tap Facebook, then Instagram, with your thumb as usual: each opens its band page and the Band Photo
   editor doesn't open. Then a tap just beside a button: nothing opens. Each page should open in place of Out of Time (same
   tab), and one Back should land on Out of Time's Home (four tries each). Note whether either asks you to sign in or sends you into its
   app. The real-iPhone check stays pending.
