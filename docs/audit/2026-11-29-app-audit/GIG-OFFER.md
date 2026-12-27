# GIG-OFFER: ask the band before booking a venue's date (request 426)

A venue calls someone in the band with a date. They send it to the band as a **gig offer**; each bandmate answers
**In**, **Maybe** or **Out** on their own phone; the leader sees who's in and taps **Book it** (it becomes a normal
booked gig, with the usual New gig alert) or **Decline** (the band is told, briefly).

**Who sends one (GIG-OFFER-ANY-MEMBER, Dec 25, request 442: "Any band member can send a gig proposal or gig offer."):**
any active owner, admin or musician; never a guest (a sub), a former or pending member, or someone outside the band.
Until then only owners and admins could. Book it, Decline, Nudge and the offered fee stay with owners and admins.
"Gig proposal" is the bandleader's name for the same thing: the app has no separate gig-proposal feature (a rehearsal
proposal is a different feature, already open to every bandmate).

Code: `js/oot-gig-offer.js` (rules of the offer, answers, reminders; the Firestore store) and `js/oot-gig-offer-ui.js`
(the screens). Reminders use the same schedule machinery as rehearsal proposals (`js/oot-asks.js`, policy
`gigOffer`: first 12 hours after it's sent, then once a day later, at most two, only 9 AM to 9 PM in the band's time
zone, never after the "answer by" day or once the dates have passed).

## 1. What the leader does (sending: any bandmate, section 1b)

- **Calendar → tap a day → Gig offer** ("A venue offered this date: ask the band first"), or **Calendar ⋮ → Gig offers → + New gig offer** (CAL-MENU-ONE-ROW, Dec 26).
- The form (same sheet as a rehearsal proposal): Venue, Street address, City, Date (up to three, "+ Add another date
  option"), Load-in, Sound check, Set time, Answer by (optional), **Offered fee · leaders only**, Notes, **Post to the band** (with the line "Your bandmates see it on Home and answer In, Maybe or Out."; SEND-TO-BAND-LABEL, Dec 26).
- After sending: "Gig offer sent to 4 bandmates. Each answers In, Maybe or Out on their phone." The offer's sheet opens:
  "N of M answered", "Still to answer: …", per date "2 in · 0 maybe · 1 out · 2 no answer" with each name, "Busy that
  day: …" from the band's availability, the next automatic reminder, **Nudge**, **Book it** and **Decline**. Nudge asks
  first, "Send a reminder to 3 bandmates?" with their names and "They each get a phone alert asking them to answer this
  gig offer." (**Send reminder** / **Not now**).
- Calendar ⋮ → Gig offers: each offer is one card with its counts as text and no buttons; a tap anywhere on it opens
  the offer's sheet (GIG-OFFER-LIST-NUDGE-TAP: Nudge used to sit in the middle of the list card, so a tap meant to open
  the offer sent the band phone reminders).
- Home: "Gig offer · 3 of 5 answered ›", "Still to answer: Jo Marsh, Dana Reyes"; a tap anywhere on the card opens
  the offer's sheet (GOF-CARD-TAP, Dec 27, as the rehearsal vote card under it: the "See who's in ›" row is gone).
- **Book it** (pick the date first if there are several) opens the normal New gig form filled in from the offer ("From
  the gig offer", Clear fills), fee included in the gig's leader-only payment terms. Its own Add gig saves the gig,
  sends the usual New gig alert, and closes the offer as Booked.
- **Decline** asks in the sheet: "Decline this gig offer?", "<the offer>. The band is told you passed, and reminders
  stop.", an optional "A note for the band", **Decline offer** / **Keep it**. Then the toast "Gig offer declined · the
  band was told", and the sheet itself redraws as **Declined** (no Book it or Decline) with a green "✓ Gig offer
  declined · the band was told" line where the buttons were (DECLINE-FEEDBACK, Dec 25: the bandleader's toast sat at
  the top while the sheet was open and he missed it). A bandmate with the app open gets the banner "Gig offer passed:
  Elks Lodge". Home drops the offer on every phone at once (DECLINE-SEEN: the old "passed" card with OK read as the
  offer still being there). No phone alert.
- **Delete gig offer** (GIG-OFFER-DELETE, request 441, Dec 25), for owners and admins, and for whoever sent the offer
  while they're still in the band, whatever their role now (GIG-OFFER-DELETE-SENDER, Dec 25: "whoever submitted, should
  be able to delete. the admin always have full access"; a guest never). Since GIG-OFFER-ANY-MEMBER the sender may be a
  musician as well as a leader who was later made a musician. The round red trash can in the sheet's header, left of
  the × (DELETE-CONSISTENCY, Dec 26; it was a pill under Book it / Decline), for open, declined, expired and booked offers:
  "Delete this gig offer?", the offer, "It disappears for everyone in the band, with its answers. This can't be
  undone.", for an open offer "2 bandmates have answered it.", for a booked one "The gig on Fri, Jan 15 stays on the
  Calendar. Only this offer is deleted." **Delete** / **Keep it**. The sheet closes ("Gig offer deleted · it's gone for
  the whole band"); every phone drops it from Home, the Calendar month and an open Calendar day without a reload; a
  bandmate whose offer sheet is open sees it close with "This gig offer was deleted."; Band activity: "Deleted a gig
  offer · deleted the gig offer Elks Lodge · …". No phone alert. The offer's fee record goes with it; reminders already
  sent stay in the outbox (never rewritten) but nothing shows them and no new one can be written.
  The rules (dev branch, not live until Rich approves the live rules step): delete is allowed to an active owner or admin,
  or to an active bandmate whose memberId is the offer's `createdBy`; the fee record follows the offer's `createdBy`. A
  sender can't be forged (create requires `createdBy` to be your own memberId) or changed (no update may touch it), and a
  former member keeps no right.
- **Assistant → Gig offer** opens this form filled in from the message (marked, "From your message · Clear fills");
  nothing is sent before Post to the band.

## 1b. A musician sends one (GIG-OFFER-ANY-MEMBER)

- The same entries as a leader: **Calendar → tap a day → Gig offer** (in "What kind of event?", next to Propose
  rehearsal, Blackout and Personal) and Calendar ⋮ → Gig offers, which has **+ New gig offer** at the top (the separate Calendar ⋮ row went in CAL-MENU-ONE-ROW).
  The Assistant opens the same form for a musician ("Elks Lodge wants us Saturday"); asking it to *book* a gig still
  offers "Suggest it to the band" (CHECKLIST GIG-OFFER-ASSIST-SUGGEST).
- The form is the leader's without **Offered fee · leaders only** (the fee is owners' and admins' only; a musician
  couldn't read it back). Its help line ends "nothing is booked until the bandleader books it."
- After Post to the band: the same toast and the offer's sheet: their own answer (In) with **Change my answer**, and
  the trash can in the header (Delete gig offer); no Book it, Decline or Nudge.
- Home follows their own offer: "Gig offer · 2 of 5 answered", "Still to answer: …", and once everyone has answered
  "Everyone has answered. The bandleader books it or declines." (a leader's card says "book it or decline").
- Bandmates see "From Eli" on Home, in the banner and in the phone alert; the answer sheet and the answer toast say
  "Not booked yet: the bandleader books it once the band has answered." / "It isn't booked until the bandleader books
  it." when the sender isn't an owner or admin (a leader sender is still named: "until Pat books it").

## 2. What a bandmate sees

- Home: **"Gig offer — are you in?"**, the place, date and set time, "From Pat · answer by Sat, Jan 2 · not booked
  yet", and In · Maybe · Out (one date) or "Answer for each date ›" (two or three).
- A banner while the app is open when an offer arrives ("Pat sent a gig offer"), when a reminder arrives
  ("Reminder: Gig offer: are you in?"), and when the leader declines.
- **A phone alert** (GIG-OFFER-PUSH, Dec 25; once the alert relay is live) when an offer is sent: "Harbor Street Band:
  Gig offer: Elks Lodge · Fri, Jan 15 — are you in?" / "Set 8:00 PM · answer by Sat, Jan 2" / "From Pat · not booked
  yet" / "Tap to answer In, Maybe or Out." to each bandmate it asks (never a guest, never the sender). Each automatic
  reminder (12 hours, then a day later, at most two) and each Nudge alerts its one recipient while they still owe an
  answer: "Harbor Street Band: Gig offer: are you in?". Tapping either opens the offer (the answer sheet if they still
  owe one). A Direct alert: My notifications' Direct choice, quiet hours and On stage apply. Decline and Delete send
  none.
- Calendar: a dashed gold "?" on the date ("Gig offer, not booked"), never a gig's marker; tapping the day shows
  "Gig offer · not booked yet" with "Tap to answer In, Maybe or Out".
- **Never any money.** The fee lives in `gigOfferPrivate`, which only owners and admins can read.
- Guests (subs) don't see offers.

## 3. Where it's kept

| Path | Who reads | Who writes |
| --- | --- | --- |
| `bands/{b}/gigOffers/{id}` | owner, admin, member | any active owner, admin or musician creates (own `createdBy` only); leaders book, decline; leaders and the sender delete; each member only their own answer; any bandmate the reminder bookkeeping |
| `bands/{b}/gigOfferPrivate/{id}` | owner, admin | owner, admin (`{terms}`, the PAY-TERMS shape) |
| `bands/{b}/reminders/gof-…` | the recipient (existing rule) | any bandmate, automatic; a leader, Nudge |
| `bands/{b}/activityLog` | existing | `offer.create`, `offer.answer`, `offer.book`, `offer.decline`, `offer.delete`, `offer.remind`, `offer.autoremind` |

Delete needs no rules change: `gigOffers` and `gigOfferPrivate` already allow delete for owners and admins only (tested
in GO-R5.3, with members and guests refused for open, declined and booked offers).

Booking is only accepted once a gig event exists on one of the offer's dates (the rules read the event).

## 4. The production rules diff (needs Rich's yes)

Production rules are built from `workspace-proof/firestore.rules` by `production/build-rules.mjs` at publish time; the
rules deploy waits for Rich's approval. Nothing is live until he publishes. Tested by
`workspace-proof/test/gig-offer.rules.test.mjs` (GO-R1 to GO-R5).

```diff
diff --git a/workspace-proof/firestore.rules b/workspace-proof/firestore.rules
index 4b71e8c..563cf09 100644
--- a/workspace-proof/firestore.rules
+++ b/workspace-proof/firestore.rules
@@ -332,6 +332,58 @@ service cloud.firestore {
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
@@ -1015,6 +1067,19 @@ service cloud.firestore {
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
@@ -1283,6 +1348,28 @@ service cloud.firestore {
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

## 5. Not built yet (follow-ups)

- ~~Phone push~~ Built Dec 25 (GIG-OFFER-PUSH): worker kinds `offer-posted` and offer `reminder`s; goes out with the
  publish that turns the live alert relay on.
- A notice in the Notifications list on send and decline (today: banner and Home card).
