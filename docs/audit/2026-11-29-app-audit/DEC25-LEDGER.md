# Dec 25 ledger: every request of Dec 24–25, checked against the code (independent audit)

Written overnight under the bandleader's delegation ("you make the decision… don't get us in the deep trouble…").
The auditor built nothing in the areas other agents own; it checked them and sends its findings back.

## Release readiness (verdict)

**Ready to publish the pre-approved list, on three conditions. No product regression was found tonight.**

1. **The live rules Approve.** Since live b3833e6 there is one rules change: the gig offer's sender may delete it
   (GIG-OFFER-DELETE-SENDER, 0cd9903). His pre-approval excludes permission changes, so the publish's live-rules step
   needs his Approve on GitHub. Exact diff below.
2. **CI's sharded full suite green on the frozen sha.** The sha must include the offline fix (64f620c) and the test fix
   (39864a7). Locally, units (487/487 + 2 todo) and every rules suite pass. Every browser failure seen under tonight's
   load passed when run alone; the full browser suite was not run locally, by the coordinator's instruction.
3. **Name the offline fix in his summary.** OFFLINE-LIVE-STAMP, found tonight: the live app's offline copy had no
   scripts, so "play the show with no signal" opened a blank app on the live build. Fixed and proven; it's a fix to
   something already published, not on his list by name.

**Not ready, or not mine to call:**
- **Close / Back everywhere (CLOSE-BACK-ALL, his two Dec 25 reports):** committed (99ed079) as this ledger closed,
  after the audit's test runs. It changes Back on every screen, so it's the one commit CI's full run most needs to
  cover; the audit didn't re-walk it.
- **The Assistant:** its browser tests AI1–AI6 pass at 39864a7. A live build with no LIVE_ASSIST_URL has no Assistant,
  so publishing the app can't switch it on by accident. ASSIST-P4 is still open, and his Dec 25 pre-approval says
  "the assistant is not included".
- **Find anything:** audited green (one search box per screen, results correct in both themes and offline). It goes out
  under the overnight decision.

**Lessons lag the app.** 20 of 32 videos show the old band photo, and the overview still has the old logo, which he
asked about. The invite lessons teach the invite sheet as it was before tonight's change. None of this blocks a
publish. The overview and invite re-films should come first (list in LESSONS-STATUS.md, "Audit Dec 25"). Since the audit,
cancel-invite, propose-rehearsal, bandmate-busy and phone-calendar were re-filmed (389b4a6, fd675e7, 9386b9a); the
audit hasn't re-checked those four.

## How this was checked

- **Code:** HEAD of `claude/peaceful-maxwell-hw7kjr` (from `e248203` to `0f9de2f` (origin, when this ledger was committed) during the night; the suites ran on
  clean checkouts of committed versions, never on the shared working tree, which holds other agents' unfinished edits).
- **His words:** re-read in REQUESTS-LOG.md (entries 416–441 and the Dec 25 bullets after them), then compared with what
  the code does, not with the agent's summary.
- **Tests:** unit, rules (open, closed, switch-over) and the browser suite in 6 groups on private emulator ports
  (8610–8660 / 9610–9660), `nice -n 19`, with memory watched (other agents were running their own suites at the same
  time: 8 Firestore emulators, so timeouts under load are possible and every failure was re-run alone).
- **Look and feel:** the lesson band (Harbor Street, fictional) at 390 × 844, owner (Pat) and musician (Sam), dark and
  light, every tab, Home ⋮, Help, Help's search, Find anything, Stage mode, the gig offer and Invite a musician; then
  the Home stress state. Script: `workspace-proof/browser/audit-dec25-walk.mjs`. Pictures: `samples/dec25-audit/`.
- **Shortcuts a customer can't take** (named, per CLAUDE.md): emulator accounts; the lesson band's admin-written past
  (`seedHistory`); the phones' film clock; two invitations' `createdAt` rewritten to "5 days ago" with admin access;
  light mode switched with the app's own `toggleDarkMode` through `page.evaluate`; boxes and text sizes measured with
  `page.evaluate`. The service-worker check serves a built copy on 127.0.0.1 and clears the HTTP cache with CDP to stand
  in for "the cache has expired".

## The ledger

Status: **done** (built as he asked, tested, in the CHECKLIST) · **partial** (part of what he asked is still open) ·
**in flight** (another agent is on it now) · **missing**.

| # | His request (his words, short) | Status | Evidence at HEAD | Still open |
|---|---|---|---|---|
| 438 | Import a Dropbox folder of lyrics; play along; open the lyrics page | **done** (dev branch, not live) | 76b3c04, dc990c8; browser LYI1–LYI3; unit lyrics-files; CHECKLIST LYR-FOLDER / LYR-PLAYALONG / LYR-OPENPAGE [x] | Goes out with the next publish (pre-approved). |
| 439 | "Publish" | **done** | Live `b3833e6` (main 8718079); rules deployed after his GitHub Approve | `oot-cleaner` key (yes-line 4) within three weeks of the first band deletion. |
| — | "let's get the alerts set up" (live relay, LIVE_PUSH_URL) | **done, switch on at next publish** | 93d32cd, b7445e4, 8d284a9; relay check Ready; live build with push.json carries `window.OOT_BAND_PUSH` (checked here, below) | ALERTS-LOST-NO-STORAGE [ ]; LOGO-ONESIGNAL-DEFAULT [ ] (his dashboard). |
| — | New rehearsal sends no alert; alerts lost on reinstall | **done** | dcd4845; alertsapp AL4, alertkinds unit; CHECKLIST REHEARSAL-ADDED-NO-ALERT / ALERTS-LOST-ON-REINSTALL [x] | ALERTS-LOST-NO-STORAGE [ ]. |
| — | "i pre approve…yes publish when ready" | **recorded** | REQUESTS-LOG; the list it covers matches the commits below | The Assistant and Find anything are **not** in his list (see verdict). |
| — | "the new logo is not on the overview video… replaced throughout" | **partial** | App side done: f59e6c5 (LOGO-SWEEP, LS-U1–U4), 190b646 (HOMEMENU-HEADER-CLIP, HM1). Kit: 928df6d (HARD RULE 13, TS-LOGO). | **The overview video itself still has the old logo** (poster, first frame, closing card; TS-LOGO todo). Also overview, band-look, invite, cancel-invite, second-band, and announcement (not even in LOGO_LESSONS). Lesson re-filming agent. Live OneSignal icon and iPhones' installed icon are his. |
| 440 | Invitations nobody accepted: "resend, cancel, etc." | **done** (dev branch) | a5ebf11; browser IF1–IF2; unit IFU-U1–U4; CHECKLIST INVITE-FOLLOWUP [x] | INVITE-OPENED (rules yes), INVITE-EXTEND [ ]. The lessons that teach this sheet (invite, cancel-invite, sub-gig, second-band) now show the old sheet. |
| 441 | "the gig proposal needs a Delete option"; Decline gave no sign; alerts for offers; then "whoever submitted, should be able to delete" | **done** (dev branch); the sender part **needs his rules Approve** at publish | 93f579b, e3f0e63, 0cd9903 (GIG-OFFER-DELETE-SENDER: rules GO-R5.4, browser GOD4); browser GOD1–GOD3, GO2; unit GO-U8; rules GO-R5.3; push-worker PW21–PW23 | TOAST-NEAR-ACTION [ ] (the green line "Too high on the screen": a visual proposal, waits for his yes). |
| 442 | "Any band member can send a gig proposal or gig offer." | **done** (dev branch); **needs his rules Approve** and the alert-relay and Assistant redeploys at the next publish | GIG-OFFER-ANY-MEMBER: rules GO-R6.1–R6.4, unit GO-U7, push-worker PW21b, browser GOD6 | GIG-OFFER-ASSIST-SUGGEST, GIG-OFFER-SENDER-NUDGE [ ]. Lessons showing a musician's Calendar without Gig offer: bandmate-busy, phone-calendar (LESSONS-STATUS). |
| — | "drop the I play in a band / I run a band section… overview first and prominent… title them appropriately" | **done** (staging) | c9e3b29, ec38fc0, 82880dd, c2833a3, 593566c; HELP1–3, HM4, GD-GIG, help unit | TUTORIALS-REORG-TITLES / -LESSONS / -MORE [ ] (titles switch as lessons are re-filmed; 17 lessons unfilmed). |
| — | "B the overview is way too big. go with C… if not C… B but make the overview smaller" | **done** | 5eff8cf, d9384ae; the card is one short gold row (seen in this audit's pictures: `help-*`) | — |
| — | "where do i find the Stage Mode thing… we need a search function… take me there" | **done** (dev branch); not in his pre-approved list | 6d4c8d6, ddf6452, 71a8b20; browser FIND1–FIND4 | FIND-STAGE-LESSON, FIND-ITEM-MENUS [ ]; FIND-BACK is in CLOSE-BACK-ALL (in flight). |
| — | "you added a second search bar get rid of that second one" | **done** | ddf6452 (Help has one search input; FIND3 checks it). Seen here: Help has one box, Home ⋮ has Find anything at the top: one box per screen. | — |
| — | "nothing should be duplicated unless it's meant to be… make a judgment call" | **done** | 0557a23 (CLAUDE.md rule); ab4f9e6 (DUPLICATES-REVIEW.md: 22 kept, 2 merged, 5 sent on; dupwalk DUP1–DUP4) | The 5 sent on, per DUPLICATES-REVIEW.md. |
| — | Stage mode: no way to close, choppy X, X on the right, boxes apart, tap-line box, count-in 2 more bars | **done** (dev branch) | d4bb324; browser GIG1–GIG4, LYR1–LYR5; stage-lyrics unit; CHECKLIST GIG1–4 [x]. Seen here: one close top right, Previous / Next, `stage-*` pictures. | STAGE-GIG-COUNT-PER-SONG (rules yes), STAGE-GIG-STOP-TOUCH [ ]. |
| — | "create another band… swiping… closed the app… why doesn't this screen have a close button… fix it in every screen" | **done** (dev branch), committed as this ledger closed; not re-tested by the audit | 99ed079 (CLOSE-BACK-ALL [x]; closeback CB1–CB7) | CLOSE-BACK-PAYTERMS [ ]. |
| — | "when i tap an item, and then close that item… taken back to the open help menu" (return-to-menu) | **done** (dev branch), same commit | 99ed079 (CLOSE-BACK-ALL with FIND-BACK) | — |
| 426/430/432 | The Assistant (AI) | **in flight** (ASSIST-P4) | b2b6574, 660b6e9, d3e7bb9 and the blind tests; live build with no LIVE_ASSIST_URL has **no** Assistant (checked here) | ASSIST-P4 [ ]; **not** in his pre-approved publish. |

## Look and feel (390 × 844, owner and musician, dark and light)

Pictures in `samples/dec25-audit/`.

- **Every tab** (`tabs-owner-dark.jpg`, `tabs-owner-light.jpg`, `tabs-musician-dark.jpg`, `tabs-musician-light.jpg`):
  consistent headers, cards and pills, the new logo everywhere. The automatic check found no clipped text and nothing
  wider than the screen. The only text under 12 px is the deliberate small capitals (NEXT GIG, kickers, the "You:"
  tag). A musician sees what a musician should: Pay is "Your pay" with "Only you and your bandleaders see your pay",
  and no ⋮ on other bandmates in Mates. Premium; nothing to redo.
- **Find anything, Help, Stage mode** (`find-help-menu-stage.jpg`): one search box per screen. Find's result cards
  read well in both themes. Stage mode has one close, top right, with Previous and Next at the bottom.
- **Gig offer** (`gig-offer-form-and-sheet.jpg`): the form is clear in both themes, and "Offered fee · leaders only" is
  labelled. After Send, the sheet shows "1 of 5 answered", who still owes an answer, Nudge, the next automatic
  reminder, Book it / Decline, and Delete gig offer last in red.
- **Invite a musician with pending invitations** (`invite-sheet-pending.jpg`): each pending row reads "Sent Dec 5 · not
  accepted yet" and has Send again, Cancel invitation and Stop reminding me. Tidy in both themes.
- **Home, stress state** (`home-stress-before.jpg`, `home-stress-after.jpg`). The test band had an announcement, a gig
  offer (Pat waiting on 4, Sam asked In / Maybe / Out), two invitations 5 days old, a rehearsal vote, two song
  suggestions and the New-here banner, all at once.
  - **Decision: no re-stacking.** Everything fits on the first screen with nothing cut off. The order follows urgency:
    the announcement (dated, dismissable), the gig offer (a decision with money behind it), the next rehearsal and gig,
    the vote, then one NEEDS YOU row that folds the rest. A calmer layout would hide one of these behind a tap.
    Re-stacking Home is also a visual change outside tonight's asked areas, so it would need his yes and pictures.
    It doesn't earn that.
  - **Fixed (a defect, not a restyle):** in light mode the NEEDS YOU count was a **blank red dot**. The heading's gold
    text fill was inherited by the count's figure. Same class of fault: the single "Needs my attention" notice's count
    was dark maroon on red in light mode (a rule for every span in that notice caught it). Both counts now keep their
    white figure (`css/oot-accounts.css`, 3 lines, no other look changes). Proof: the walk records every Home count's
    fill colour, white in both themes after (it was gold, and maroon, before). A stylesheet-only check of both notices
    gives the same answer before and after. Picture: `needs-you-count-light-before-after.jpg`.
  - **Proposal (his call, not built):** on a musician's Home the same rehearsal vote shows twice. The REHEARSAL VOTE row
    says "Your vote needed" and NEEDS YOU says "1 rehearsal response needed". The second (the r838 cue, older than the
    Dec 14 vote row) could step aside while the vote row is on screen. Not done tonight: the filmed "Find a rehearsal
    date" lesson teaches "Home → 1 rehearsal response needed → Vote", so the change and a re-film go together.
  - **For CLOSE-BACK:** the New-here banner's × in dark mode is a faint see-through circle on the band photo, hard to
    find on a busy photo (`new-here-close-dark-vs-light.jpg`); light mode's is a solid white circle.

## Findings sent back (not fixed here: other agents' areas)

- **CLOSE-BACK (committed in 99ed079 after the audit's runs).** On e248203, Escape didn't close Help (`#oot-help`):
  the walk had to tap its ×. A phone has no Escape key (a tablet with a keyboard or pedal does); 99ed079 now listens
  for Escape, not re-checked here.
- **Gig offer (GIG-OFFER-DELETE-SENDER, in flight).** After **Send**, the gig offer sheet stays open over Calendar, so
  Calendar ⋮ can't be tapped until it's closed (the walk had to close it). That is how it was built (the leader sees
  "1 of 5 answered" and Nudge at once) and it reads well (picture `gig-offer-form-and-sheet.jpg`); just make sure the
  sheet's × and the phone's Back both close it. The toast "Gig offer sent to 4 bandmates…" sits over the sheet's
  header (TOAST-NEAR-ACTION, already open, his yes). The sent sheet is long: Book it, Decline, the explainer, Change
  my answer and Delete gig offer in one column; fine for a leader, nothing to change before publish.
- **Find anything.** Judged against his "no duplicates unless it makes sense": Home ⋮ has Find anything at the top, Help
  has one search box, and both find the same features. That's one box per screen, in the two places a lost musician
  looks; not a duplicate. Results read well in dark and light; "Take me there" on Stage mode opened Sam's Stage mode on
  the next gig's setlist (pictures `find-help-menu-stage.jpg`). FIND-TAB-MENUS "no" agreed.
- **Lesson re-filming.** The full per-lesson list is in LESSONS-STATUS.md "Audit Dec 25". The two that matter most for
  the next publish: **overview** (his explicit request: still the old logo) and **cancel-invite / invite** (the publish
  itself changes the step they teach: pending rows get Send again and Stop reminding me). LESSONS-STATUS row 13's
  name ("Ask the band about a gig offer") differs from Help's ("Send a gig offer, then book it"). The book-gig lesson's
  header pill reads "Switch" where the app now says "Bands".
- **Pay, a musician's view (visual proposal, not built).** Sam's Pay shows two cards with the same number: "This year
  $970.00" and "Your cut $970.00 · all gigs". They only differ once pay spans two years, so most musicians see their
  number twice. A judgment call under his duplicates rule: the second card could carry something the first doesn't
  (for example "Owed to you" or "Last gig"). Outside tonight's areas, so a proposal with pictures first
  (`tabs-musician-dark.jpg`, last panel). Not in DUPLICATES-REVIEW.md.
- **Chat avatars (unconfirmed).** In Sam's dark-mode Chat, Jo and Dana show initials; in light mode, minutes later, their
  photos. Probably the pictures still loading when the shot was taken; worth one look by whoever owns Chat.
- **Shared working tree.** `workspace-proof/package.json` held unresolved stash-conflict markers earlier in the night
  (`<<<<<<< Updated upstream … >>>>>>> Stashed changes`); they're gone now, but the uncommitted version drops
  `browser/stagegig.browser.test.mjs` from `test:browser`. Whoever owns that edit should put it back before
  committing, or STAGE-GIG-FIXES' GIG1–GIG4 stop running in the full suite.
- **publish-live.yml.** Its clean-up removes `production/push.json` but not `production/assist.json`
  (PUBLISH-ASSIST-CLEANUP; minor, the runner is thrown away).

## Fixed here

- **Home's red counts in light mode** (see Look and feel): the NEEDS YOU count was a blank red dot, and the "Needs my
  attention" count was maroon on red. Fixed in `css/oot-accounts.css`.
- **OFFLINE-LIVE-STAMP** (64f620c, a fix to a published feature). The live build adds `?v=<sha>` to every script and
  style, and the offline copy refused every address with a query, so **on the live app the offline copy held only the
  page and the icons: a reload with no signal opened a blank app.** Older than tonight (since OFFLINE-SHOW was
  published), not a regression. Now it keeps `?v=<7–40 hex>` addresses exactly, still never answers the update check
  (`?_v=`) or any other query, and drops the previous version's stamped files once the new page is kept. Proof: unit
  OFF6 (fails on the old worker, passes on the new); a built live copy on a local server kept 130 files (126 stamped,
  was 4) and opened the app with the network cut; after a version change the old stamps were gone; browser
  offlineshow and publish pass. **Not in his pre-approved list by name**; it's a fix to something already live, so it
  should go out with the next publish and be named in the summary he gets.
- **Menu consistency test** (39864a7). MC1 failed alone on "Invite a musician: the sheet opens": the sheet draws after
  it reads the band's invitations (two reads since INVITE-FOLLOWUP), and the test waited a fixed 450 ms. It now waits
  for the sheet. Passes alone after the change. Product behaviour unchanged.

## Test results on HEAD

| Suite | Version | Result |
|---|---|---|
| Unit (`test:unit`) | 39864a7 | **489 tests: 487 pass, 0 fail, 2 todo.** The todos are the tutorial kit's known gaps: TS2 (flyer repeats the overview's run; second-band repeats Invite's) and TS-LOGO (overview, band-look, invite, cancel-invite, second-band filmed with an old or no logo pack). |
| Rules (open) | e248203 (rules unchanged to HEAD) | **202 / 202 pass** |
| Rules (closed database) | e248203 | **154 / 154 pass** |
| Switch-over (emulator) | e248203 | **18 / 18 pass** |
| Browser, group 1 of 6 (32 files) | e248203 | 28 pass, 5 failed under load; then the run was stopped at the coordinator's request (the box was at load 18–40 with 8 Firestore emulators from several agents). |
| Browser, group 2 (part) | e248203 | AI1–AI3, HB1–HB3 pass; AI4, AI5, AUDIT-FIX failed under load before the stop. |
| Browser, each failure re-run **alone** (`nice -n 19`, one emulator) | f792429 / 39864a7 | gigstatus (GIGSTAT1) **pass**; hometonight (HT1, HT2) **pass**; lesson-band (LB2) **pass**; menuconsistency (MC1) **failed alone**, cause found (test waited a fixed 450 ms for a sheet that reads the band first), fixed in 39864a7, then **pass**; auditfix **pass**; assist-ai AI1–AI6 **pass** (39864a7). |
| Browser, the files the offline fix touches | f792429 | offlineshow **pass**, publish **pass** |

**Classification:** every browser failure seen tonight was load (each passed alone) except MC1, which was a test-timing
weakness, now fixed. **No product regression found.** Groups 3–6 were not run locally: by the coordinator's
instruction, the full-suite evidence is CI's sharded run on a frozen sha, which must include 64f620c and 39864a7.

## Release safety checks

- **Database rules since live `b3833e6`: one change, GIG-OFFER-DELETE-SENDER (0cd9903), identical in
  `workspace-proof/firestore.rules` and `production/firestore.r968-closed.rules` (the live file). Nothing else: no
  other rules, `firebase.json` or index file differs.** Exactly:
  - `bands/{bandId}/gigOffers/{offerId}` **delete**: was owners and admins; now owners and admins **or** the offer's
    sender while still an active bandmate (`activeMember(bandId) && resource.data.createdBy == myMemberId(bandId)`).
  - `bands/{bandId}/gigOfferPrivate/{offerId}` (the offered fee): `read, delete` for owners and admins was split; read
    is unchanged (owners and admins); **delete** adds the offer's sender while still an active bandmate, checked on the
    offer as it was before the delete (`exists(...gigOffers/offerId)` and `gigOfferAt(...).createdBy == myMemberId`).
  - Reviewed: nothing widens reads; `createdBy` can't be set to someone else at create or changed by an update
    (gigOfferUpdateOk); a guest can't create an offer; someone who left loses the right. Today only owners and admins
    can send an offer, so in practice this only adds "an admin set back to Musician can still delete the offer they
    sent". One small mismatch: the app never shows Delete to a sub (guest), but the rule's `activeMember` includes
    subs, so an admin later set to Sub could still delete their own offer through the database. Harmless; noted for
    the GIG-OFFER owner. Rules suites on 903875b: **open 203 / 203, closed 154 / 154 pass** (GO-R5.4 is the new test).
  - **So the next publish needs the bandleader's Approve of the live rules on GitHub** (his pre-approval excludes
    permission changes). If the app goes out without the rule, only that demoted-sender case shows a Delete that the
    database refuses; nothing else is affected.
- **Live build with LIVE_PUSH_URL** (production/push.json written as the workflow writes it, HEAD, nothing published):
  the page carries `window.OOT_BAND_PUSH = {"url":"https://oot-push-live.….workers.dev","appId":"e06e94e9-…"}`.
  Without the file: no OOT_BAND_PUSH (alerts stay as today).
- **Live build with no LIVE_ASSIST_URL:** no `OOT_ASSIST_LIVE`/`OOT_ASSIST_URL` and no `OOT_STAGING` in the page, and the
  Assistant's `on()` needs one of them, so **no Assistant** on the live app.
- **126 local scripts and styles stamped** `?v=<sha>`; `oot-offline-sw.js` is in the build and carries the fix.
- **Offline copy, live b3833e6 → HEAD.** The service worker was byte-identical from b3833e6 until 64f620c, so without
  the fix there's no stale-copy trap, only the blank-offline bug above. With the fix, phones install the new worker on
  their next visit; it's still network-first, so the first online load after the publish is the new page, and the
  next one fills the copy with the new stamped files and drops the old ones.
