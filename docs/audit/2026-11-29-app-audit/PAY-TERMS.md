# PAY-TERMS: payment terms on a gig (requests 425, 427, 428)

Rich, Dec 24: "when you set up a gig and you negotiate a price or payment terms that needs to be captured in the gig
detail and probably over in the pay tab so that the pay tab knows that there's a gig to be paid out." Decided for him
(request 428): terms are leader-only; an optional line shows each player their own pay and nothing else.

## 1. What a leader does

- **Edit gig / New gig → Payment · private** (under Booking, owners and admins only). Collapsed to "+ Add payment
  terms" when empty. Fee: Flat · Each (× players) · Door % (+ optional guarantee) · No fee · TBD. Collects (roster,
  default me). Deposit $, due date, Not yet / ✓ Received (stamps today). Balance: Night of · Net N · Check mailed ·
  Other. How: Cash · Check · Venmo · Zelle · Invoice · Other. Payment notes (500 characters: extras, cancellation
  terms). Its own row: **Show each player their own pay**, with an amount per player (turning it on suggests an even
  split of a flat fee, or the per-musician fee). "Remove payment terms" clears them.
- **Gig details → Payment card** (leaders): a pill worked out from the terms and today's date, never stored: TBD ·
  Agreed · Deposit in · Waiting on venue · Overdue (amber) · Received · Paid out. A summary, **Mark payment received**
  (amount pre-filled with the balance, date, how, "That's everything the venue owes"; part payments allowed) and Edit.
  Everything in sets the gig's booking to **Paid** (one "Paid" for the band).
- **Home → Needs my attention** (leaders): "The Anchor hasn't paid — $700, due Dec 26" the day after the balance was
  due; "Deposit due from <venue> — $200, due <date>" from three days before a deposit's due date until it's in. In the
  app only: the Spark plan has no scheduled phone alerts.
- **Cancel gig** with a deposit in asks: Kept · Refunded · Cancellation fee $ (kept with the terms).
- **Delete gig** with money received warns first and offers **Cancel gig instead**.
- A date move keeps the terms (same gig id). A multi-date New gig copies the terms to every date.

## 2. What a player sees

Nothing new, unless the leader turned on their line: Gig details shows **Your pay · $180 · paid night of**. Never the
fee, the gross, the deposit, or anyone else's figure (PAYTERMS1 watches every frame of two players' phones for them).

## 3. Where it's kept

| What | Where | Who reads |
| --- | --- | --- |
| The terms (fee, deposit, balance, how, collects, notes, payments received, each player's figure, a cancel outcome) | `bands/{b}/gigTerms/{gigId}.terms` (moved out of `gigPrivate` Dec 24, PAY-OPEN-SETTING) | owners, admins; every musician when the band's money is open |
| One player's own line `{gigId, to, cents, when, v}` | `bands/{b}/gigPay/{gigId}_{memberId}` | that player, owners, admins; every musician when the band's money is open |

**PAY-OPEN-SETTING (Dec 24):** the terms now have their own record, `gigTerms/{gigId} {terms}`, so "Who sees the band's money" can open them to musicians while the booking contact in `gigPrivate` stays leaders-only (a rule can't hide one field of a record). A leader's app moves terms saved beside the contact the first time it opens the band (`moveGigTerms`, js/oot-band-access.js); `pay-private.mjs` does the same for a band moved by hand. Details: [PAY-PRIVATE.md](PAY-PRIVATE.md) §7. The paragraph below describes the first build.

Every band-wide gig save goes through `_ootGigDetailsGuard` (js/oot-app.js): `terms` is taken off the `gigdetails`
record and written to `gigPrivate` whole (`mergeFields: ['terms']`), with the contact in the same write; the player
lines are brought in step with it (js/oot-pay-terms.js `syncLines`). Deleting a gig removes both. A leader's calendar
merges `gigPrivate.terms` into its gig details (js/oot-band-access.js), like the booking contact. No existing data
moves: older gigs have no terms.

## 4. The production rules diff (needs Rich's yes)

Production rules are built from `workspace-proof/firestore.rules` by `production/build-rules.mjs` at publish time; the
rules deploy waits for Rich's approval. Nothing is live until he publishes. This is the PAY-TERMS part only
(PAY-PRIVATE has its own hunks in the same file, see PAY-PRIVATE.md):

```diff
--- a/workspace-proof/firestore.rules
+++ b/workspace-proof/firestore.rules
@@ -49,6 +49,16 @@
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
@@ -748,14 +758,33 @@
         allow read: if activeMember(bandId);
         allow create, update: if hasRole(bandId, ['owner', 'admin'])
           && (!('contact' in request.resource.data) || request.resource.data.contact == ''
-              || (resource != null && 'contact' in resource.data && request.resource.data.contact == resource.data.contact));
+              || (resource != null && 'contact' in resource.data && request.resource.data.contact == resource.data.contact))
+          && !('terms' in request.resource.data);   // PAY-TERMS: payment terms only ever in gigPrivate
         allow delete: if hasRole(bandId, ['owner', 'admin']);
       }
+      // PAY-TERMS (Dec 24; needs Rich's yes before it goes live): a gig's payment terms (fee, deposit, balance, how,
+      // who collects, notes, payments received, each player's own figure) sit with the booking contact, owners and
+      // admins only. A shallow check: known keys, a fee type, notes up to 500 characters, bounded lists.
       match /gigPrivate/{eventId} {
         allow read, delete: if hasRole(bandId, ['owner', 'admin']);
         allow create, update: if hasRole(bandId, ['owner', 'admin'])
-          && request.resource.data.keys().hasOnly(['contact'])
-          && request.resource.data.contact is string && request.resource.data.contact.size() <= 500;
+          && request.resource.data.keys().hasOnly(['contact', 'terms'])
+          && (!('contact' in request.resource.data)
+              || (request.resource.data.contact is string && request.resource.data.contact.size() <= 500))
+          && (!('terms' in request.resource.data) || validPayTerms(request.resource.data.terms));
+      }
+      // PAY-TERMS: one player's own pay for one gig (gigPay/{gigId}_{memberId}), shown only when the leader turns on
+      // "Show each player their own pay". Only that player and the band's owners and admins read it; leaders write it.
+      match /gigPay/{lineId} {
+        allow get, list: if hasRole(bandId, ['owner', 'admin'])
+          || (activeMember(bandId) && resource.data.to == myMemberId(bandId));
+        allow create, update: if hasRole(bandId, ['owner', 'admin'])
+          && request.resource.data.keys().hasOnly(['gigId', 'to', 'cents', 'when', 'v'])
+          && request.resource.data.gigId is string && request.resource.data.to is string && request.resource.data.to.size() > 0
+          && lineId == request.resource.data.gigId + '_' + request.resource.data.to
+          && request.resource.data.cents is int && request.resource.data.cents > 0 && request.resource.data.cents <= 100000000
+          && request.resource.data.get('when', '') is string && request.resource.data.get('when', '').size() <= 60;
+        allow delete: if hasRole(bandId, ['owner', 'admin']);
       }
 
       // Rehearsal agendas and gig debriefs, keyed by the band's event id.
```

What it changes: `gigdetails` (every bandmate reads it) refuses a `terms` field; `gigPrivate` accepts `terms` beside
`contact` (each optional) with a shallow shape check; the new `gigPay` collection lets a player read only the lines
made out to them. Tests: workspace-proof/test/rules-hardening.rules.test.mjs H7.1–H7.3, and R14.8 still passes.

## 5. Pay → "To collect" (phase 2, built Dec 24) and what's still to build

- **Built:** a leaders-only card at the top of Pay listing gigs up to today, not canceled, with terms and no payout
  logged for that gig id: Overdue or "Waiting on venue" → [Mark received], or Ready · Received → [Split gig pay ›],
  which opens the existing form with the gig, venue and gross filled in from `OOT_PAY_TERMS.prefill` (received, else
  agreed) and "✓ From the gig's payment terms · $X received". Once the payout is logged the gig leaves the list.
  "To collect" keeps it apart from "Who's owed" (money the band owes its players). Players never see it.
- **Built (Dec 24):** Split gig pay for a gig whose pay is already logged asks "Pay for <venue> is already logged.
  Open it instead?" (Open it / Log another); the To collect card says money received shows in the Pay log once it's
  split; the gig page from Home shows the same Payment card to leaders and "Your pay" to players.
- Phone alerts for overdue payments need a scheduled job (Blaze plan); today it is in-app only.
