# What would go live: request for Rich's approval (2026-12-06)

Status: **not deployed.** Nothing here has touched the live app or the live database. Rich runs every step on his PC,
one at a time, and approves each one first. The project stays on Spark: none of this costs money.

Candidate commit: **`ed758a6`** on `claude/peaceful-maxwell-hw7kjr` (was `e908b12`; Rich held live approval until the final release, 2026-12-06). Live today: the app published 2026-12-05 (build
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

## 2. Test results on `ed758a6`

**Full suite on `ed758a6`: RESULT_PENDING.** (The earlier `e908b12` run: 573 passed, 0 failed.) The rules are byte-for-byte the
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
- Home social buttons open once, and one Back returns to Home (your Galaxy check on staging and the real-iPhone check are still pending).
- One tap on a portrait shows it large; What's New for private bands; Help lessons; "Link this account to …?".
- "Starting a band is by invitation for now" when an account isn't approved.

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

- `production\youtube.json` with `{ "searchKey": "…" }`: a **separate live key**, restricted to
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
