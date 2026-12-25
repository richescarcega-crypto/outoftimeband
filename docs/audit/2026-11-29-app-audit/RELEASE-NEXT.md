# The next live update: what it brings, and what it needs from you (prepared Dec 24, refreshed Dec 25)

**Status:** ready for your yes. Nothing is published, no database permission has changed, and no band data has been
touched. Live today: the version built from `e3f64e4` (published Dec 24, 6:32 AM UTC).

**Candidate (frozen):** `b3833e6`, the first commit with every GitHub check green. It holds:
- the logo you approved (`84efe65`);
- What's New for this update (`b5b6f64`, `3364d2c`);
- fixes found by the full test run on the earlier candidate `3364d2c` (Dec 25), listed under "Fixed since the
  first candidate" below. Most are moments where the no-signal copy showed something old or empty for a second.

Commits made after it are not in this publish. The publish tool takes only a commit whose GitHub checks are all
green. If a check on `b3833e6` is re-run and fails for a test reason, the candidate becomes the first fully green commit after it
that changes only tests or this page.
- The test results are in "Tested" at the end.

**Your yeses, each on its own line:**
1. **Publish** the app at the candidate above. Say "publish".
2. **The database permission changes** (list below; the exact diff is in Appendix A). GitHub asks you to approve
   them at the publish (the "live-rules" step). The app goes out right after.
3. **The Privacy policy wording** for error reports, leaving a band, deleting a band and deleting an account. The
   text is in LEAVE-DELETE-ERRORS.md, "Privacy policy wording". It is already in this build's in-app page, so
   publishing puts it live. Say so if you want it held.
4. **One new key for the weekly clean-up** (`oot-cleaner`, Cloud Datastore User; no cost). It deletes deleted bands'
   records, and error reports older than 90 days. Steps: `production/PURGE-AND-ERRORS.md`. Needed within three weeks
   of the first band deletion, because the Privacy policy promises 30 days.

Then do the one-time steps below.

## What bands will notice

**Pay**
- New setting: **Who sees the band's money** (Pay ⋮ or Mates ⋮), for owners and admins.
  - "Bandmates see the band's money": every musician reads the whole Pay log, every payout, each gig's payment terms
    and the payment notes. Read only.
  - "Each person sees their own pay": each musician sees only their own line on each payout, their pay in the Pay log
    and "your pay" in Past gigs. Their Pay header says "This year" where it said "Band total".
  - New bands start on "each person sees their own pay", and the owner sees the choice when setting up the band.
  - Existing bands start the same way, so turn yours on (one-time steps below). The owner gets a one-time Home card
    about it.
  - A change shows on every phone at once, and the band gets a Home notice for a week.
- Subs who played a paid gig get a Pay tab with only their own pay. They can report a payout that looks wrong.
- Leaders get a "To collect" list at the top of Pay: gigs a venue still owes. "Split gig pay" fills in from the gig's
  payment terms.

**Gigs and Calendar**
- New gig and Edit gig have a "Payment · private" section for leaders: fee, deposit, when the venue pays, how, and
  notes.
- Gig details shows leaders a Payment card (Agreed, Deposit in, Waiting on venue, Overdue, Received, Paid out) with
  "Mark payment received".
- A leader can turn on "Show each player their own pay". Each player then sees only their own figure on Gig details.
- New: Gig offers. Before booking a venue's date, a leader asks the band In, Maybe or Out (Calendar → a day → Gig
  offer). Each bandmate answers on their phone. The leader then taps Book it or Decline.
- Calendar shows a silver mark on days a bandmate is busy, with their part (for example, bass).
- Cancel gig with a deposit in asks whether it was kept or refunded. Delete gig with money received offers
  Cancel gig instead.

**Stage mode and songs (new: lyrics on stage)**
- **Lyrics:** in Song details, whoever edits songs pastes a song's words ("Add lyrics for Stage mode"). Parts come
  from blank lines and labels like [Chorus]. Every bandmate sees the same words, and they stay private to the band.
- **Timing:** tap along once to the song's saved YouTube recording, or live at rehearsal ("Set the timing"). It is
  kept in beats.
- **On stage:** a simpler stage screen.
  - Tap Start, or press the pedal. The click starts, with 1 bar to get ready.
  - Then READY SET and the count-in come on the beat, spoken if you like.
  - The current line lights gold, and the next lines are always on screen.
  - While a song plays, nothing on the screen can end or skip it by accident.
- **Stage settings (⋮):**
  - click (Visual, Audio, Both or Off) and its volume;
  - get-ready bars and text size (or pinch the words);
  - stomp-box or page-turner pedal buttons;
  - whether to show the song's key, BPM and time.
- **ChordPro import** from Songbook, with a preview. Chords are stored but not shown yet.
- **Songs with no tempo:** a quiet line on the setlist ("2 songs have no tempo · … · Fix") with Find tempos and Tap
  tempo. Stage mode also has Tap tempo for tonight.
- **Time signature** per song in the song editor.

**The show with no signal (new)**
- Tonight's gig, setlist, songs, lyrics and notes that a phone last opened stay on that phone.
- With no signal the app still opens and shows them, with a slim "No signal · showing what's saved on this phone"
  line. Changes made with no signal are sent when the signal comes back.
- Stage mode and the show view say what is saved for the next gig.
- Signing out, leaving a band, a deleted band and a deleted account clear that phone's saved copy.
- If the app is open in two browser tabs, only the first keeps the saved copy. The other works normally with signal.
- Proven in desktop Chrome so far. A real iPhone, iPad and Android check in airplane mode is on the checklist
  (OFFLINE-REAL-DEVICES).

**The logo**
- The new GigLine artwork you approved, with its lighter yellow gradient. It is used in:
  - the app icons;
  - the Home ⋮ wordmark, with its shadow;
  - the brand files.
- On light screens it has a tight charcoal shadow.
- **The icon on a phone's Home Screen changes only after the app is added again, or when the phone refreshes the
  icon by itself.** Inside the app, the new logo shows at once.

**Home**
- Leaders see "<venue> hasn't paid" and "Deposit due from <venue>" under Needs my attention.
- Bandmates see "Gig offer — are you in?" with In, Maybe and Out.

**Reminders**
- Automatic reminders follow the band's own time zone and arrive only between 9 AM and 9 PM there.

**Signing up and Privacy**
- The Terms and Privacy policy are in the app (Home ⋮ → Privacy & data, and on the sign-in screen).
- New accounts tick "I'm 18 or older and agree…" to sign up.
- Everyone who already has an account sees one Agree card, once, before their band opens.
- The pages give the privacy contact address you chose.
- **Leave, delete a band, delete my account** (Home ⋮ → Privacy & data):
  - a musician, admin or sub leaves with one confirm, and bandmates' Mates updates at once;
  - the person who runs a band is told plainly to hand it over or delete it;
  - Delete band asks for the band's name to be typed. Everyone loses the band at once, unused invitation links stop
    working, and bandmates' phones say what happened;
  - Delete account first settles each band you run, then asks for your password (or Google) before anything is
    removed.
- When the app hits an error on a signed-in phone, it sends a short report on its own: no names, emails or account.
  The Privacy policy says so.

**Everywhere**
- Menus and sheets open without a flash of the page underneath, and a menu tapped twice quickly opens properly.
- Notes no longer wrap badly, long titles aren't cut off, long setlists drag more easily, and dark-mode vote screens
  are easier to read.
- Your band's pictures are private: only your band's members can see them. The old picture files are gone from the
  public address.
- What's New (Home ⋮) lists these changes for every bandmate.

## Database permission changes (each needs your yes, on GitHub, at the publish)

1. **Pay log:** only owners and admins can read the band's whole pay log, unless the band turns on "Bandmates see the
   band's money". Otherwise a musician can read only their own payments and their own line of each payout (new
   `payShares`).
2. **Payment notes:** the gig debrief's payment notes move to their own place (new `debriefPay`). Leaders can always
   read them, and musicians too when the band's money is open. A musician can't write payment notes on the
   band-wide debrief.
3. **Subs' own pay:** a sub can read their own line and report a problem with a payout they played. They still can't
   read the payout or anyone else's line.
4. **Payment terms:** a gig's payment terms get their own record (new `gigTerms`). Only leaders read it, unless the
   band's money is open. Leaders write it. Terms can't be stored on the gig details every bandmate reads, or beside
   the booking contact, which stays leaders-only either way.
5. **Each player's own pay for a gig:** a new `gigPay` record that only that player and the leaders can read (every
   musician too when the money is open). Only leaders write it.
6. **The band's money setting:** a band record field `payOpen` that only owners and admins can change.
7. **The band's time zone:** a new band stores its time zone. An admin can fill in a missing one but can't change it.
   The owner can correct it.
8. **Gig offers:** leaders send and book offers. Owners, admins and members read them. Each member changes only their
   own answer. Guests don't see offers. The offered fee is in a leaders-only record (new `gigOfferPrivate`).
9. **Gig offer reminders:** the app may send a reminder only to a bandmate who hasn't answered an open offer. A
   manual nudge must come from a leader.
10. **Terms agreement:** each account may read and write only its own record of which Terms version it agreed to
   and when. Nobody can list accounts.
11. **Delete a band:** only the owner can mark their band deleted, once, in the same step that takes them out of it.
   Former members can then read only that band's name and when it closed. Its invitation links stop letting anyone
   in.
12. **Error reports:** a signed-in phone may add a short error report (fixed fields, size-capped, at most 20 a day per
   account). Nobody can read, change or delete them through the app; you read them with your own key.
13. **Lyrics:** a new `lyrics` record per song.
   - Every member reads it, a sub too.
   - Whoever edits songs saves it as themselves, for a song in the band's library, with size limits.
   - A song's timing can be changed only by the person who tapped it; anyone else saving keeps it as it is.
   - Owners and admins delete it.

**Not changing:** the booking contact rule (GCH-2) went live on Dec 21. The band pictures need no rule change: the
live rules already let only active members read a band's pictures. Indexes are unchanged.

The exact combined diff is at the end of this page (Appendix A). It is the difference between the rules that are live
now and the rules this publish deploys.

## Order of steps

The publish tool puts the rules out first, after your approval on GitHub, then the app a few minutes later. That is
safe for every change except one short gap:
- **Pay privacy** works best app first. With the new rules and an old app still open, a musician's Pay shows empty
  until their phone picks up the new version.
- **Your band's money setting:** between the rules going live and your tap (step 2 below), your musicians see only
  their own pay. That's about 10 minutes, or their next app open.
- **During that gap,** a musician on the old app also can't save payment notes on a gig debrief.
- **Payment terms, gig offers, the band's time zone, the Terms agreement, deleting a band, error reports and
  lyrics:** rules first is the right order. The new app needs these permissions to save; the old app doesn't use
  them.
- **Recommendation:** publish at a quiet time, not on a gig night, and keep the usual order. Nothing is lost in the
  gap; screens fill in as phones update.

## One-time steps at your PC and phone

1. **Copy out your band's pictures (PC, once, after the next `git pull`).** From the repo folder:
   `node workspace-proof\migration\band-images.mjs copy-out --from-commit 241957f`
   Success says "Copied 75 of 75 pictures to C:\Users\…\oot-private\band-images". Nothing is uploaded.
2. **Turn your band's money back on (your phone, right after the publish):** Pay ⋮ → Who sees the band's money →
   "Bandmates see the band's money" → confirm.
   - Until you do, your musicians see only their own pay, which is not what you asked for (request 433).
   - Claude can do it instead with the PC tool (`pay-private.mjs --pay-open`, with a dry run and an undo file). The
     tap is simpler.
3. **Open the app once as the owner (your phone, right after the publish).** Wait until What's New shows the new
   changes. This one open does four things:
   - it writes each musician's own pay lines, so their Pay fills in;
   - it moves old payment notes to the leaders-only place;
   - it moves payment terms to their own record;
   - it stores your band's time zone.

   You don't need the separate pay migration tool; it was only built for local testing.

   Until you open the app, musicians in a band that shows only their own pay see an empty Pay log.
4. **Put the pictures and Flyer 05 into your live band, privately (PC, with your own keys; needs your yes).** Steps
   are in PHOTOS-PRIVATE.md §5 step 3:
   - dry run with the read-only key;
   - then the copy with a write key, the fingerprint and the typed confirmation;
   - then delete the write key.

   It only adds pictures; it never changes or deletes anything. Skipping it is safe: the band keeps its own Home
   photo, logo and portraits. It only lacks Flyer 05 and the old pictures in "Choose from band images" until it runs.
5. **Once, then weekly: deleted bands and error reports (PC; needs your yes for the new key).** Follow
   `production/PURGE-AND-ERRORS.md`:
   - one new key that can delete (no cost);
   - each week, list the error reports and paste them to Claude;
   - purge deleted bands at least every three weeks (the Privacy policy promises 30 days).
6. **Check phone alerts still arrive (your phone, the day after the publish).** The offline show adds the app's own
   file keeper next to the alert service. It is built so alerts stay as they are, but alerts can only be proven on
   the live app. Ask a bandmate to send a band chat message with your phone locked, and check the alert arrives.
   Tell Claude if it doesn't.
   - While you're there (Android): tap the band's Facebook button on Home, then Back, then change something small
     (a setlist note) and check a bandmate sees it. The saved copy closes when a page is set aside like that, and
     only a real phone shows whether it comes back working (OFFLINE-BFCACHE).
7. **Optional: the new icon on your Home Screen.** Remove the app's icon and add it again from the browser's Share or
   menu → Add to Home Screen. Your sign-in and band stay as they are.

## What's NOT in this publish

- **The AI assistant.** It runs on staging only. Checked in the live build:
  - the live build tool never sets the staging switch, so Home ⋮ never shows "Assistant";
  - no assistant address is in the live build;
  - Switch account (staging) and the sample songs stay staging-only too.
- **Phone alerts** for gig offers, and for late venue payments. They are in-app only, because the free plan has no
  scheduled jobs.
- **Making the code private, or erasing the old picture files from GitHub history.** Those are your later decisions.
- **Stage lyrics, later phases:** chords on screen, transpose and an AI first draft of the timing.
- **Lessons still being re-filmed.** A lesson goes into Help only after it passes review.

## Rollback

- **The app:** say "roll back", or on the PC run `node production/publish-live.mjs --rollback`. This puts the previous
  version back in one step, and phones get it within about 10 minutes.
- **The rules, if they ever need undoing:**
  1. Print the previous rules on the PC with `git show e3f64e4:production/firestore.r968-closed.rules`.
  2. Paste them into Firebase console → Firestore → Rules, then Publish.
  3. Do this only together with an app rollback. The old app with the new rules leaves musicians' Pay empty.
- **After a rollback:**
  - payment notes already moved to the leaders-only place don't show in the old app until the update goes out again;
  - payment terms and gig offers saved meanwhile stay in the database, unused;
  - lyrics saved meanwhile stay in the database, unused by the old app;
  - phones' offline copy follows the old app at its next open with signal (the app fetches the newest files first);
  - a band deleted meanwhile stays closed (the old rules don't know closedAt, so its members' records stay as they
    are until the purge).
- **The pictures:** `band-images-live.mjs rollback` (PHOTOS-PRIVATE.md §5) removes only what it added. It keeps any
  picture the band uses by then.

## Fixed since the first candidate

The full run on `3364d2c` (GitHub run 51698163040) had 34 browser test failures. Each was traced to an app bug or a
test that no longer matched the app. App fixes, in what a musician would notice:
- A band put in the private beta, or taken out, reaches a phone that already has the app open.
- Mates ⋮ right after Create my band shows Invite a musician; Home ⋮ shows Change logo and Change band photo.
- Coming back from YouTube or a lyrics page after the phone closed the app opens where you were, without a few seconds
  on Home first. The Songs list keeps its scroll position when it refreshes.
- Change band photo opened straight after the app starts shows the current photo once it loads.
- A rehearsal proposal's status shows your vote or edit at once ("2 of 2 responded", the new date).
- Find missing details shows its checking panel the moment you tap it, and fills songs just imported.
- Mark paid, a gig change's "who's seen it", and the Home menu's light-mode GigLine word catch up correctly.
- On the Calendar, a bandmate's busy time shows with their name from the start (not "A bandmate" for a moment), and
  + Event shows the bandleader Gig and Rehearsal even when tapped straight after the app opens.
- A gig's flyer button never says "Make flyer" for a gig that already has one (it says "Flyer" until it knows).
- After a bandleader edits a payout or a payment, the sheet closes when the new figures are in and the payout opens
  with them, rather than popping up again a few seconds later.
- Sample songs on staging arrive in one go.

## Tested

Every check ran on `b3833e6` on GitHub (run 51750008546), with local emulators and fictional bands: unit, functions, rules,
closed rules, switch-over and all eight browser shards, all green. No seeded live data, and nothing touches
production. The fixes were also run locally, file by file, on private emulator ports before they were pushed.

**Already passed on `4cb9822`** (the earlier candidate, before lyrics, the offline show and the logo):
- unit 421 pass, 0 fail, 1 todo; functions 5 of 5;
- rules 195 / 0; closed rules 154 / 0; switch-over 18 / 0;
- 59 of 60 browser files run. homelogo LF4 is now fixed in `b5b6f64`.

## Appendix A: the exact database permission changes

This is everything the rules step deploys: the difference between the rules live now and the rules this publish
builds (`production/firestore.r968-closed.rules`, generated by `node production/build-rules.mjs` from the tested
`workspace-proof/firestore.rules`). Indexes are unchanged. Design notes for each part are in:
- PAY-PRIVATE.md §3, §5 and §7;
- LEAVE-DELETE-ERRORS.md;
- STAGE-LYRICS.md, "The rule that needs Rich's yes";
- PAY-TERMS.md §4;
- BAND-TIMEZONE.md;
- GIG-OFFER.md §4;
- TERMS-AT-SIGNUP.md.

```diff
--- production/firestore.r968-closed.rules, live now (built from e3f64e4)
+++ production/firestore.r968-closed.rules, this publish (b3833e6; the same as 3364d2c)
@@ -50,6 +50,16 @@ service cloud.firestore {
     function myMemberId(bandId) {
       return membership(bandId).memberId;
     }
+    // PAY-TERMS (Dec 24): a gig's payment terms (js/oot-pay-terms.js normalize), checked shallowly.
+    function validPayTerms(t) {
+      return t is map
+        && t.keys().hasOnly(['v', 'fee', 'cents', 'players', 'pct', 'depCents', 'depDue', 'depIn', 'bal', 'net', 'how', 'collects', 'notes', 'showOwn', 'own', 'recv', 'done', 'cancel', 'updatedAt', 'updatedBy'])
+        && t.get('fee', 'flat') in ['flat', 'each', 'door', 'none', 'tbd']
+        && t.get('cents', 0) is int && t.get('depCents', 0) is int
+        && t.get('notes', '') is string && t.get('notes', '').size() <= 500
+        && t.get('own', {}) is map && t.get('own', {}).size() <= 40
+        && t.get('recv', []) is list && t.get('recv', []).size() <= 20;
+    }
 
     // SETLIST-MEMBER-EDIT (Dec 14): "Who can change setlists", a band setting (bands/{b}.setlistEdit). 'everyone' lets
     // musicians make, change and delete (their own) setlists; missing or 'admins' means owners and admins only.
@@ -57,6 +67,15 @@ service cloud.firestore {
       return get(/databases/$(database)/documents/bands/$(bandId)).data.get('setlistEdit', 'admins') == 'everyone';
     }
 
+    // PAY-OPEN-SETTING (request 433, Dec 24; needs Rich's yes before it goes live): "Who sees the band's money", a
+    // band setting (bands/{b}.payOpen). true lets every musician (role 'member', never a guest) read the band's money
+    // as owners and admins do: the pay log, every person's part, gig payment terms (gigTerms), every own-pay line and
+    // the debrief payment notes. Missing or false (every new band): each person reads only their own (PAY-PRIVATE).
+    function payOpenToMe(bandId) {
+      return hasRole(bandId, ['member'])
+        && get(/databases/$(database)/documents/bands/$(bandId)).data.get('payOpen', false) == true;
+    }
+
     function validSetlist() {
       let d = request.resource.data;
       return d.keys().hasOnly(['id', 'name', 'gd', 'songs', 'created', 'linkedGigId', 'createdBy', 'updatedAt', 'updatedBy'])
@@ -124,6 +143,19 @@ service cloud.firestore {
     function payEditNew(bandId, n, e) {
       return validPayEdit(bandId, e) && n.get('editedBy', '') == myMemberId(bandId) && n.get('editedAt', 0) == e.at;
     }
+    // PAY-PRIVATE (Dec 24): one person's part of one payout (payShares/{payId}_{personId}).
+    function validPayShare(shareId) {
+      let d = request.resource.data;
+      return d.keys().hasOnly(['payId', 'to', 'toName', 'sub', 'date', 'venue', 'gigId', 'tracked', 'pay', 'shares', 'note', 'reimb', 'edits', 'createdAt', 'createdBy', 'v'])
+        && d.payId is string && d.to is string && d.to.size() > 0 && shareId == d.payId + '_' + d.to
+        && d.get('toName', '') is string && d.get('toName', '').size() <= 80
+        && d.get('venue', '') is string && d.get('venue', '').size() <= 140
+        && d.get('shares', '') is string && d.get('shares', '').size() <= 40
+        && d.get('note', '') is string && d.get('note', '').size() <= 140
+        && (d.get('pay', null) == null || d.pay is int)
+        && d.get('reimb', []) is list && d.get('reimb', []).size() <= 40
+        && d.get('edits', []) is list && d.get('edits', []).size() <= 20;
+    }
     function correctionNoteOk(t) {
       return t is string && t.size() > 0 && t.size() <= 140;
     }
@@ -310,6 +342,58 @@ service cloud.firestore {
     function proposalAt(bandId, id) {
       return get(/databases/$(database)/documents/bands/$(bandId)/proposals/$(id)).data;
     }
+    // ── GIG-OFFER (request 426, Dec 24; needs Rich's yes before it goes live): a venue's offer the band answers
+    //    In / Maybe / Out before a leader books it (js/oot-gig-offer.js). No money on it: the offered fee is in
+    //    gigOfferPrivate (owners and admins only).
+    function gigOfferAt(bandId, id) {
+      return get(/databases/$(database)/documents/bands/$(bandId)/gigOffers/$(id)).data;
+    }
+    function gigOfferText(d, f, n) {
+      return d[f] is string && d[f].size() <= n;
+    }
+    function validGigOffer(d) {
+      return d.keys().hasOnly(['id', 'title', 'venue', 'street', 'city', 'loadin', 'sc', 'settime', 'notes', 'options', 'dates', 'answerBy',
+               'date', 'answers', 'answeredAt', 'expectedResponderIds', 'status', 'createdBy', 'createdAt', 'reminderState'])
+        && gigOfferText(d, 'title', 120) && gigOfferText(d, 'venue', 120) && gigOfferText(d, 'street', 120) && gigOfferText(d, 'city', 60)
+        && gigOfferText(d, 'loadin', 12) && gigOfferText(d, 'sc', 12) && gigOfferText(d, 'settime', 12) && gigOfferText(d, 'notes', 1000)
+        && d.options is list && d.options.size() >= 1 && d.options.size() <= 3
+        && d.dates is list && d.dates.size() == d.options.size()
+        && d.date is string && d.date.matches('^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
+        && d.answerBy is string && (d.answerBy == '' || d.answerBy.matches('^[0-9]{4}-[0-9]{2}-[0-9]{2}$'))
+        && d.answers is map && d.answeredAt is map && d.reminderState is map
+        && d.expectedResponderIds is list && d.expectedResponderIds.size() <= 50
+        && d.createdAt is int;
+    }
+    function gigOfferUpdateOk(bandId) {
+      let before = resource.data;
+      let after = request.resource.data;
+      let keys = changedKeys();
+      let me = myMemberId(bandId);
+      return before.status == 'open' && (
+        // An answer: only my own entry in answers and answeredAt, In / Maybe / Out for at most three dates.
+        (hasRole(bandId, ['owner', 'admin', 'member'])
+          && keys.hasOnly(['answers', 'answeredAt'])
+          && after.answers.diff(before.answers).affectedKeys().hasOnly([me])
+          && after.answeredAt.diff(before.answeredAt).affectedKeys().hasOnly([me])
+          && after.answers[me] is map && after.answers[me].size() <= 3
+          && after.answers[me].values().hasOnly(['in', 'maybe', 'out'])
+          && after.answeredAt[me] is number)
+        // Reminder bookkeeping (automatic reminders run on any bandmate's phone).
+        || (hasRole(bandId, ['owner', 'admin', 'member']) && keys.hasOnly(['reminderState']) && after.reminderState is map)
+        // Booked: once the leader's New gig form has saved the gig on one of the offer's dates.
+        || (hasRole(bandId, ['owner', 'admin'])
+          && keys.hasOnly(['status', 'bookedBy', 'bookedAt', 'bookedOptionId', 'bookedEventId'])
+          && after.status == 'booked' && after.bookedBy == me && after.bookedEventId is string
+          && exists(/databases/$(database)/documents/bands/$(bandId)/events/$(after.bookedEventId))
+          && get(/databases/$(database)/documents/bands/$(bandId)/events/$(after.bookedEventId)).data.type == 'gig'
+          && get(/databases/$(database)/documents/bands/$(bandId)/events/$(after.bookedEventId)).data.date in before.dates)
+        // Declined: the band's phones say so.
+        || (hasRole(bandId, ['owner', 'admin'])
+          && keys.hasOnly(['status', 'declinedBy', 'declinedAt', 'declineNote'])
+          && after.status == 'declined' && after.declinedBy == me
+          && (!('declineNote' in after) || (after.declineNote is string && after.declineNote.size() <= 200)))
+      );
+    }
     function rehearsalEventPath(bandId, propId) {
       return /databases/$(database)/documents/bands/$(bandId)/events/$('reh-' + propId);
     }
@@ -359,7 +443,9 @@ service cloud.firestore {
       let p = /databases/$(database)/documents/bands/$(bandId)/invites/$(token);
       return token is string && token.size() >= 20 && exists(p)
         && get(p).data.status == 'active'
-        && get(p).data.expiresAt > request.time.toMillis();
+        && get(p).data.expiresAt > request.time.toMillis()
+        // BAND-CLOSE: a deleted band's links no longer let anyone in.
+        && get(/databases/$(database)/documents/bands/$(bandId)).data.get('closedAt', null) == null;
     }
     // Who may accept an invitation: an account with no membership here, or (REJOIN-REMOVED) a removed member, or a
     // sub (Guest) when the invitation is a musician's.
@@ -448,6 +534,18 @@ service cloud.firestore {
         && (!('note' in d) || (d.note is string && d.note.size() <= 300))
         && (!('shareWith' in d) || (d.shareWith is list && d.shareWith.size() <= 20));
     }
+    // TERMS-AT-SIGNUP (Dec 24): the account's own record holds which version of the Terms and Privacy policy it agreed
+    // to and when (server time). Only that account reads, writes or deletes it (account deletion removes it); no one
+    // lists accounts. Nothing else may be stored on it yet.
+    match /users/{uid} {
+      allow get, delete: if signedIn() && request.auth.uid == uid;
+      allow create, update: if signedIn() && request.auth.uid == uid
+        && request.resource.data.keys().hasOnly(['termsV', 'termsAt'])
+        && request.resource.data.termsV is string
+        && request.resource.data.termsV.matches('^[0-9]{4}-[0-9]{2}-[0-9]{2}[a-z0-9-]{0,12}$')
+        && request.resource.data.termsAt == request.time;
+      allow list: if false;
+    }
     match /users/{uid}/personal/{entryId} {
       allow read, delete: if signedIn() && request.auth.uid == uid;
       allow create, update: if signedIn() && request.auth.uid == uid && validPersonal();
@@ -594,15 +692,60 @@ service cloud.firestore {
       }
     }
 
+    // ERROR-REPORTS (Dec 24; needs Rich's yes before it goes live): when the app breaks, the phone sends a short
+    // technical note on its own (js/oot-error-log.js). Signed-in accounts may only create one; nobody reads, changes,
+    // lists or deletes them through the app (Rich reads them with his own key: workspace-proof/migration/error-reports.mjs).
+    // A report holds no account id, name or email: the message (scrubbed on the phone), the app file and line, a short
+    // stack of app file names, the tab, the build, the browser family, a repeat count and the server's time.
+    // Rate limit: each report is created in one batch with the account's errorGate entry, which counts reports per UTC
+    // day (at most 20) and names the one report of that batch, so a batch can't carry more than one.
+    function utcDay() {
+      return string(request.time.year()) + '-' + string(request.time.month()) + '-' + string(request.time.day());
+    }
+    match /errorGate/{uid} {
+      allow get: if signedIn() && request.auth.uid == uid;
+      allow create, update: if signedIn() && request.auth.uid == uid
+        && request.resource.data.keys().hasOnly(['d', 'c', 'last'])
+        && request.resource.data.keys().hasAll(['d', 'c', 'last'])
+        && request.resource.data.d == utcDay()
+        && request.resource.data.c == ((resource != null && resource.data.d == utcDay()) ? resource.data.c + 1 : 1)
+        && request.resource.data.c <= 20
+        && request.resource.data.last is string && request.resource.data.last.matches('^[A-Za-z0-9]{20}$')
+        && !exists(/databases/$(database)/documents/errorReports/$(request.resource.data.last))
+        && existsAfter(/databases/$(database)/documents/errorReports/$(request.resource.data.last));
+      allow list, delete: if false;
+    }
+    match /errorReports/{id} {
+      allow create: if signedIn()
+        && id.matches('^[A-Za-z0-9]{20}$')
+        && request.resource.data.keys().hasOnly(['m', 'f', 'st', 's', 'b', 'br', 'n', 'at'])
+        && request.resource.data.keys().hasAll(['m', 'f', 'st', 's', 'b', 'br', 'n', 'at'])
+        && request.resource.data.m is string && request.resource.data.m.size() > 0 && request.resource.data.m.size() <= 200
+        && request.resource.data.f is string && request.resource.data.f.size() <= 80
+        && request.resource.data.st is string && request.resource.data.st.size() <= 1200
+        && request.resource.data.s is string && request.resource.data.s.size() <= 30
+        && request.resource.data.b is string && request.resource.data.b.size() <= 40
+        && request.resource.data.br is string && request.resource.data.br.size() <= 40
+        && request.resource.data.n is int && request.resource.data.n >= 1 && request.resource.data.n <= 9999
+        && request.resource.data.at == request.time
+        && getAfter(/databases/$(database)/documents/errorGate/$(request.auth.uid)).data.last == id;
+      allow read, update, delete: if false;
+    }
+
     match /bands/{bandId} {
       // The band's name record (name, owner): any member, joined to the beta or not, so their band list and the
       // beta screen can name the band. Everything inside the band is behind activeMember (the beta gate).
-      allow get: if memberOf(bandId) || betaAdminFor(bandId);
+      allow get: if memberOf(bandId) || betaAdminFor(bandId)
+        // BAND-CLOSE (Dec 24; needs Rich's yes before it goes live): after its owner deletes a band, its former members
+        // still read this one record (name, closedAt), so their phones can say what happened. Nothing inside it.
+        || (signedIn() && resource.data.get('closedAt', null) != null && exists(membershipPath(bandId)));
       // Any signed-in account within its band cap (mayStartBand) creates a band together with its own owner
       // membership and its band count (js/oot-band-setup.js createBand). Ownership moves only by OWNER-HANDOVER below.
       allow create: if mayStartBand(bandId)
         && bandId.matches('^[a-z0-9][a-z0-9-]{1,39}$')
-        && request.resource.data.keys().hasOnly(['bandId', 'name', 'ownerUid', 'createdAt', 'createdBy'])
+        && request.resource.data.keys().hasOnly(['bandId', 'name', 'ownerUid', 'createdAt', 'createdBy', 'timeZone', 'payOpen'])
+        && request.resource.data.get('payOpen', false) is bool   // PAY-OPEN-SETTING: chosen at setup (default off)
+        && bandZoneOk()
         && request.resource.data.bandId == bandId
         && request.resource.data.ownerUid == request.auth.uid
         && request.resource.data.createdBy == request.auth.uid
@@ -610,8 +753,9 @@ service cloud.firestore {
         && existsAfter(membershipPath(bandId))
         && getAfter(membershipPath(bandId)).data.role == 'owner';
       allow list, delete: if false;
-      // The owner changes the band record (never its owner or id); an admin changes only "Who can change setlists".
-      // setlistEdit is 'admins' or 'everyone' (missing reads as 'admins').
+      // The owner changes the band record (never its owner or id); an admin changes only "Who can change setlists"
+      // and "Who sees the band's money". setlistEdit is 'admins' or 'everyone' (missing reads as 'admins'); payOpen
+      // is true or false (missing reads as false).
       allow update: if ((hasRole(bandId, ['owner'])
             && !request.resource.data.diff(resource.data).affectedKeys().hasAny(['ownerUid', 'bandId']))
           // OWNER-HANDOVER (Dec 21; needs Rich's yes before it goes live): the owner hands the band to an active admin.
@@ -621,8 +765,30 @@ service cloud.firestore {
             && request.resource.data.ownerUid is string && request.resource.data.ownerUid != request.auth.uid
             && handoverBatch(bandId, request.resource.data.ownerUid))
           || (hasRole(bandId, ['admin'])
-            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['setlistEdit'])))
-        && request.resource.data.get('setlistEdit', 'admins') in ['admins', 'everyone'];
+            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['setlistEdit', 'payOpen']))
+          // BAND-TIMEZONE (Dec 24; needs Rich's yes before it goes live): a band made before the band's time zone was
+          // stored gets it the first time an owner or admin opens the app. An admin may only fill it in, never change it.
+          || (hasRole(bandId, ['admin'])
+            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['timeZone'])
+            && !('timeZone' in resource.data)))
+        && request.resource.data.get('setlistEdit', 'admins') in ['admins', 'everyone']
+        && request.resource.data.get('payOpen', false) is bool
+        && bandZoneOk()
+        // BAND-CLOSE (Dec 24; needs Rich's yes before it goes live): the owner deletes the band. closedAt is set once,
+        // to the server's time, in the batch that takes the owner (and, from the app, everyone else) out of the band.
+        // It is never changed or removed; Rich's purge (workspace-proof/migration/purge-closed.mjs) deletes the band's
+        // records within 30 days.
+        && (!request.resource.data.diff(resource.data).affectedKeys().hasAny(['closedAt'])
+            || (hasRole(bandId, ['owner']) && !('closedAt' in resource.data)
+                && request.resource.data.closedAt == request.time
+                && getAfter(membershipPath(bandId)).data.status == 'removed'));
+
+      // BAND-TIMEZONE: the band's clock for automatic reminders' waking hours, an IANA name ("America/Los_Angeles").
+      // Optional (bands made before it have none).
+      function bandZoneOk() {
+        return !('timeZone' in request.resource.data)
+          || (request.resource.data.timeZone is string && request.resource.data.timeZone.matches('^[A-Za-z0-9_+/-]{1,64}$'));
+      }
 
       // OWNER-HANDOVER: after this batch, newOwner is the band's owner (active) and the account handing over is an
       // active admin. The new owner must have been an active admin before it.
@@ -679,6 +845,15 @@ service cloud.firestore {
           && request.resource.data.status == 'removed'
           && (!existsAfter(rosterPathFor(bandId, resource.data.memberId))
               || getAfter(rosterPathFor(bandId, resource.data.memberId)).data.get('status', 'active') == 'removed');
+        // BAND-CLOSE (Dec 24; needs Rich's yes before it goes live): the owner leaves only by deleting the band, in the
+        // batch that stamps the band's closedAt (above); only status changes, with the roster entry in the same batch.
+        allow update: if signedIn() && uid == request.auth.uid
+          && resource.data.status == 'active' && resource.data.role == 'owner'
+          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status'])
+          && request.resource.data.status == 'removed'
+          && getAfter(/databases/$(database)/documents/bands/$(bandId)).data.get('closedAt', null) == request.time
+          && (!existsAfter(rosterPathFor(bandId, resource.data.memberId))
+              || getAfter(rosterPathFor(bandId, resource.data.memberId)).data.get('status', 'active') == 'removed');
         // OWNER-HANDOVER: the owner makes an active admin the owner (their membership) and themself an admin (their own),
         // in one batch with the band's ownerUid and both roster entries (whose role must match, rosterMatchesMembership).
         allow update: if hasRole(bandId, ['owner'])
@@ -749,14 +924,47 @@ service cloud.firestore {
         allow read: if activeMember(bandId);
         allow create, update: if hasRole(bandId, ['owner', 'admin'])
           && (!('contact' in request.resource.data) || request.resource.data.contact == ''
-              || (resource != null && 'contact' in resource.data && request.resource.data.contact == resource.data.contact));
+              || (resource != null && 'contact' in resource.data && request.resource.data.contact == resource.data.contact))
+          && !('terms' in request.resource.data);   // PAY-TERMS: payment terms only ever in gigPrivate
         allow delete: if hasRole(bandId, ['owner', 'admin']);
       }
+      // GCH-2: the booking contact, owners and admins only, whatever "Who sees the band's money" says.
+      // PAY-OPEN-SETTING (Dec 24): payment terms moved to gigTerms (below), which musicians may read when the band
+      // opens its money; terms saved here before can only be kept as they are or removed (a leader's app moves them).
       match /gigPrivate/{eventId} {
         allow read, delete: if hasRole(bandId, ['owner', 'admin']);
         allow create, update: if hasRole(bandId, ['owner', 'admin'])
-          && request.resource.data.keys().hasOnly(['contact'])
-          && request.resource.data.contact is string && request.resource.data.contact.size() <= 500;
+          && request.resource.data.keys().hasOnly(['contact', 'terms'])
+          && (!('contact' in request.resource.data)
+              || (request.resource.data.contact is string && request.resource.data.contact.size() <= 500))
+          && (!('terms' in request.resource.data)
+              || (resource != null && 'terms' in resource.data && request.resource.data.terms == resource.data.terms));
+      }
+      // PAY-TERMS (Dec 24; needs Rich's yes before it goes live): a gig's payment terms (fee, deposit, balance, how,
+      // who collects, notes, payments received, each player's own figure), gigTerms/{gigId} { terms }. Owners and
+      // admins write them; they and, when the band's money is open (payOpenToMe), its musicians read them. A shallow
+      // check: known keys, a fee type, notes up to 500 characters, bounded lists.
+      match /gigTerms/{eventId} {
+        allow get, list: if hasRole(bandId, ['owner', 'admin']) || payOpenToMe(bandId);
+        allow delete: if hasRole(bandId, ['owner', 'admin']);
+        allow create, update: if hasRole(bandId, ['owner', 'admin'])
+          && request.resource.data.keys().hasOnly(['terms'])
+          && (!('terms' in request.resource.data) || validPayTerms(request.resource.data.terms));
+      }
+      // PAY-TERMS: one player's own pay for one gig (gigPay/{gigId}_{memberId}), shown only when the leader turns on
+      // "Show each player their own pay". Only that player and the band's owners and admins read it (and every
+      // musician when the band's money is open); leaders write it.
+      match /gigPay/{lineId} {
+        allow get, list: if hasRole(bandId, ['owner', 'admin'])
+          || (activeMember(bandId) && resource.data.to == myMemberId(bandId))
+          || payOpenToMe(bandId);
+        allow create, update: if hasRole(bandId, ['owner', 'admin'])
+          && request.resource.data.keys().hasOnly(['gigId', 'to', 'cents', 'when', 'v'])
+          && request.resource.data.gigId is string && request.resource.data.to is string && request.resource.data.to.size() > 0
+          && lineId == request.resource.data.gigId + '_' + request.resource.data.to
+          && request.resource.data.cents is int && request.resource.data.cents > 0 && request.resource.data.cents <= 100000000
+          && request.resource.data.get('when', '') is string && request.resource.data.get('when', '').size() <= 60;
+        allow delete: if hasRole(bandId, ['owner', 'admin']);
       }
 
       // Rehearsal agendas and gig debriefs, keyed by the band's event id.
@@ -766,11 +974,23 @@ service cloud.firestore {
           && textCap('notes', 10000);
         allow delete: if hasRole(bandId, ['owner', 'admin']);
       }
+      // PAY-PRIVATE (Dec 24; needs Rich's yes before it goes live): the debrief's payment notes can name the fee, and
+      // every bandmate reads gigdebriefs, so they live in debriefPay (owners and admins only). Notes saved on the
+      // debrief before may stay as they are until a leader's app moves them; they can only be kept or blanked.
       match /gigdebriefs/{eventId} {
         allow read: if activeMember(bandId);
-        allow create, update: if hasRole(bandId, ['owner', 'admin', 'member']);
+        allow create, update: if hasRole(bandId, ['owner', 'admin', 'member'])
+          && (request.resource.data.get('payment', '') == ''
+              || (resource != null && request.resource.data.get('payment', '') == resource.data.get('payment', '')));
         allow delete: if hasRole(bandId, ['owner', 'admin']);
       }
+      match /debriefPay/{eventId} {
+        allow read: if hasRole(bandId, ['owner', 'admin']) || payOpenToMe(bandId);   // PAY-OPEN-SETTING: read only
+        allow delete: if hasRole(bandId, ['owner', 'admin']);
+        allow create, update: if hasRole(bandId, ['owner', 'admin'])
+          && request.resource.data.keys().hasOnly(['payment', 'lastEditedBy', 'lastEditedAt'])
+          && request.resource.data.payment is string && request.resource.data.payment.size() <= 2000;
+      }
 
       // Song library and song details (r968 shapes, band-scoped). Members add and
       // edit songs; owners and admins delete them.
@@ -787,6 +1007,33 @@ service cloud.firestore {
           && textCap('notes', 10000);
         allow delete: if hasRole(bandId, ['owner', 'admin']);
       }
+      // STAGE-LYRICS (approved Dec 24; this rule needs Rich's yes at publish): the band's own words for a song, their
+      // timing (from the song's start, in beats and seconds), its get-ready bars and count-in (js/oot-lyrics.js
+      // record). Read only when needed, so they're kept apart from songdetails. Every member reads them, a sub too (subs see the
+      // setlist). Whoever edits songs (owners, admins, musicians) saves them, for a song in the band's library, as
+      // themselves, at the server's time. Owners and admins delete them (with the song).
+      match /lyrics/{songId} {
+        allow read: if activeMember(bandId);
+        allow create, update: if hasRole(bandId, ['owner', 'admin', 'member'])
+          && request.resource.data.keys().hasOnly(['songId', 'text', 'parts', 'timing', 'countBars', 'countBy', 'countSec', 'settleBars', 'updatedBy', 'updatedAt'])
+          && request.resource.data.songId == songId
+          && request.resource.data.text is string && request.resource.data.text.size() <= 20000
+          && request.resource.data.parts is list && request.resource.data.parts.size() <= 80
+          && request.resource.data.get('countBars', 1) in [1, 2]
+          && request.resource.data.get('countBy', 'pulse') in ['pulse', 'each']
+          && (request.resource.data.get('countSec', 3) is number && request.resource.data.get('countSec', 3) >= 0 && request.resource.data.get('countSec', 3) <= 15)
+          && (request.resource.data.get('settleBars', 0) is int && request.resource.data.get('settleBars', 0) >= 0 && request.resource.data.get('settleBars', 0) <= 4)
+          && (request.resource.data.get('timing', null) == null
+              || (request.resource.data.timing is map
+                  && request.resource.data.timing.keys().hasOnly(['t', 'b', 'bpm', 'n', 'start', 'src', 'yt', 'by', 'at'])
+                  && request.resource.data.timing.t is list && request.resource.data.timing.t.size() <= 600
+                  && (request.resource.data.timing.by == myMemberId(bandId)
+                      || (resource != null && resource.data.get('timing', null) == request.resource.data.timing))))
+          && request.resource.data.updatedBy == myMemberId(bandId)
+          && request.resource.data.updatedAt == request.time
+          && exists(/databases/$(database)/documents/bands/$(bandId)/library/$(songId));
+        allow delete: if hasRole(bandId, ['owner', 'admin']);
+      }
 
       // ── Pay log and contacts (r968 shapes). PROVISIONAL roles, pending a decision
       //    (see docs/audit/.../CHECKLIST.md): owners, admins and members can see and
@@ -799,8 +1046,15 @@ service cloud.firestore {
       //    (a musician asks to be paid back with a request instead), no saved split, and who played is ids and names
       //    with one share each and no amounts (the app works out the equal split). Owners and admins set shares,
       //    flat amounts and costs. Every new pay entry is dated YYYY-MM-DD.
+      //    PAY-PRIVATE (Rich, Dec 24: "Members should only see their own pay"; needs his yes before it goes live): a
+      //    payout holds the gross, the expenses and everyone's part, so only owners and admins read the pay log. A
+      //    musician (or a sub with an account) reads only the entries made out to them (`to`: their payments,
+      //    reimbursements and paid-back requests) and their own part of each payout in payShares below.
+      //    PAY-OPEN-SETTING (request 433): in a band whose money is open, every musician reads the whole log again.
       match /pay/{entryId} {
-        allow read: if hasRole(bandId, ['owner', 'admin', 'member']);
+        allow get, list: if hasRole(bandId, ['owner', 'admin'])
+          || (activeMember(bandId) && resource.data.to == myMemberId(bandId))
+          || payOpenToMe(bandId);
         allow create: if hasRole(bandId, ['owner', 'admin', 'member'])
           && request.resource.data.venue is string && request.resource.data.venue.size() > 0
           && request.resource.data.gross is number && request.resource.data.exp is number
@@ -819,14 +1073,36 @@ service cloud.firestore {
           && payEditsOk(bandId, resource.data, request.resource.data);
         allow delete: if hasRole(bandId, ['owner', 'admin']);
       }
+      // ── PAY-PRIVATE (Dec 24): one person's part of one payout, payShares/{payId}_{personId} (js/oot-pay-ledger.js
+      //    shareDocs): their pay on it, why, what was paid back to them and the changes made to their part. Only they
+      //    and the band's owners and admins read it. Owners' and admins' phones keep the parts in step with the pay log.
+      //    A musician who logs a payout writes its parts in the same batch (only then, only new ones, only for a payout
+      //    they are adding), so each bandmate sees their part at once; a leader's phone puts right anything else. ──
+      match /payShares/{shareId} {
+        allow get, list: if hasRole(bandId, ['owner', 'admin'])
+          || (activeMember(bandId) && resource.data.to == myMemberId(bandId))
+          || payOpenToMe(bandId);
+        allow create: if validPayShare(shareId)
+          && (hasRole(bandId, ['owner', 'admin'])
+              || (hasRole(bandId, ['member'])
+                  && !exists(/databases/$(database)/documents/bands/$(bandId)/pay/$(request.resource.data.payId))
+                  && existsAfter(/databases/$(database)/documents/bands/$(bandId)/pay/$(request.resource.data.payId))
+                  && getAfter(/databases/$(database)/documents/bands/$(bandId)/pay/$(request.resource.data.payId)).data.get('createdBy', '') == myMemberId(bandId)));
+        allow update: if hasRole(bandId, ['owner', 'admin']) && validPayShare(shareId);
+        allow delete: if hasRole(bandId, ['owner', 'admin']);
+      }
       // ── Report a problem with a payout (PAY-REPORT-PROBLEM, Dec 11). A musician who played tells the leaders
       //    something's wrong (a note of up to 140 characters). Only the band's owners and admins and the musician who
       //    reported it can read it (it is not in pay, which every bandmate reads). The musician edits or withdraws it
       //    while it waits; owners and admins decide once: 'fixed' (the payout was edited) or 'declined' with a reply. ──
+      //    SUB-OWN-PAY (Dec 24; needs Rich's yes, with PAY-PRIVATE): a sub (guest) reports on a payout they have a line
+      //    on (their part in payShares), and reads, edits and withdraws only their own report.
       match /payCorrections/{correctionId} {
         allow get, list: if hasRole(bandId, ['owner', 'admin'])
-          || (hasRole(bandId, ['member']) && resource.data.to == myMemberId(bandId));
-        allow create: if hasRole(bandId, ['owner', 'admin', 'member'])
+          || (hasRole(bandId, ['member', 'guest']) && resource.data.to == myMemberId(bandId));
+        allow create: if (hasRole(bandId, ['owner', 'admin', 'member'])
+            || (hasRole(bandId, ['guest']) && request.resource.data.payId is string
+              && exists(/databases/$(database)/documents/bands/$(bandId)/payShares/$(request.resource.data.payId + '_' + myMemberId(bandId)))))
           && request.resource.data.keys().hasOnly(['id', 'kind', 'payId', 'venue', 'date', 'to', 'toName', 'note', 'status', 'createdBy', 'createdAt', 'updatedAt'])
           && request.resource.data.kind == 'correction' && request.resource.data.status == 'waiting'
           && request.resource.data.id == correctionId
@@ -838,7 +1114,7 @@ service cloud.firestore {
           && request.resource.data.payId is string
           && exists(/databases/$(database)/documents/bands/$(bandId)/pay/$(request.resource.data.payId));
         allow update: if resource.data.status == 'waiting'
-          && ((hasRole(bandId, ['owner', 'admin', 'member']) && resource.data.to == myMemberId(bandId)
+          && ((hasRole(bandId, ['owner', 'admin', 'member', 'guest']) && resource.data.to == myMemberId(bandId)
                 && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['note', 'updatedAt'])
                 && correctionNoteOk(request.resource.data.note))
               || (hasRole(bandId, ['owner', 'admin'])
@@ -849,7 +1125,7 @@ service cloud.firestore {
                 && request.resource.data.get('decidedByName', '') is string && request.resource.data.get('decidedByName', '').size() <= 80
                 && (request.resource.data.status != 'declined' || request.resource.data.get('reply', '').size() > 0)));
         allow delete: if resource.data.status == 'waiting'
-          && hasRole(bandId, ['owner', 'admin', 'member']) && resource.data.to == myMemberId(bandId);
+          && hasRole(bandId, ['owner', 'admin', 'member', 'guest']) && resource.data.to == myMemberId(bandId);
       }
       // ── How to pay me (PAY-HANDLES, Dec 9): Venmo, Cash App, PayPal.me, Zelle and a preferred way. Only the
       //    musician and the band's owners and admins read it; only the musician writes their own. ──
@@ -923,6 +1199,19 @@ service cloud.firestore {
           && !(request.resource.data.to in suggestionAt(bandId, request.resource.data.suggestionId).get('no', []))
           && (request.resource.data.mode == 'auto'
               || (request.resource.data.mode == 'manual' && hasRole(bandId, ['owner', 'admin'])));
+        // GIG-OFFER: the same outbox. The recipient is an active bandmate (not a guest) who hasn't answered an open
+        // offer; a manual one (Nudge) is a leader's.
+        allow create: if hasRole(bandId, ['owner', 'admin', 'member'])
+          && reminderId.matches('gof-.*')
+          && request.resource.data.keys().hasOnly(['to', 'offerId', 'reminderNumber', 'mode', 'title', 'message', 'createdBy', 'createdAt', 'push', 'note'])
+          && (!('note' in request.resource.data) || (request.resource.data.mode == 'manual' && request.resource.data.note is string && request.resource.data.note.size() <= 200))
+          && request.resource.data.createdBy == myMemberId(bandId)
+          && request.resource.data.to != myMemberId(bandId)
+          && rosterVoter(bandId, request.resource.data.to)
+          && gigOfferAt(bandId, request.resource.data.offerId).status == 'open'
+          && !(request.resource.data.to in gigOfferAt(bandId, request.resource.data.offerId).answers)
+          && (request.resource.data.mode == 'auto'
+              || (request.resource.data.mode == 'manual' && hasRole(bandId, ['owner', 'admin'])));
         allow create: if hasRole(bandId, ['owner', 'admin', 'member'])
           && reminderId.matches('reh-.*')
           && request.resource.data.keys().hasOnly(['to', 'proposalId', 'reminderNumber', 'mode', 'title', 'message', 'createdBy', 'createdAt', 'push', 'note'])
@@ -1191,6 +1480,28 @@ service cloud.firestore {
           && request.resource.data.date is string;
         allow delete: if hasRole(bandId, ['owner', 'admin']);
       }
+      // ── GIG-OFFER (request 426): leaders send an offer; owners, admins and members read it and each writes only their
+      //    own answer; a leader books it (after its gig is saved) or declines it. Guests don't see offers.
+      match /gigOffers/{offerId} {
+        allow read: if hasRole(bandId, ['owner', 'admin', 'member']);
+        allow create: if hasRole(bandId, ['owner', 'admin'])
+          && validGigOffer(request.resource.data)
+          && request.resource.data.id == offerId
+          && request.resource.data.status == 'open'
+          && request.resource.data.createdBy == myMemberId(bandId)
+          && request.resource.data.answers.keys().hasOnly([myMemberId(bandId)])
+          && request.resource.data.answeredAt.keys().hasOnly([myMemberId(bandId)])
+          && request.resource.data.reminderState.size() == 0;
+        allow update: if gigOfferUpdateOk(bandId);
+        allow delete: if hasRole(bandId, ['owner', 'admin']);
+      }
+      // The offered fee (js/oot-pay-terms.js shape), owners and admins only, like gigPrivate.terms.
+      match /gigOfferPrivate/{offerId} {
+        allow read, delete: if hasRole(bandId, ['owner', 'admin']);
+        allow create, update: if hasRole(bandId, ['owner', 'admin'])
+          && request.resource.data.keys().hasOnly(['terms'])
+          && validPayTerms(request.resource.data.terms);
+      }
       // ── Song suggestions and votes (js/oot-suggestions.js). The band reads them; musicians suggest and
       //    vote (each moves only their own vote); a leader accepts one into Songs once, or declines it. ──
       match /suggestions/{sid} {
```
