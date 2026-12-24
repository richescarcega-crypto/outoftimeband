# PAY-PRIVATE: each musician sees only their own pay (Dec 24)

**Rich's words:** "Members should only see their own pay."

**Status:** built and tested on local emulators, with fictional bands. **Nothing is live.** The production rules change below and the one-time move of a live band's data both need Rich's yes. Production, its rules and its data were not touched.

## 1. What a musician could see before (the audit)

Every band member ("member" role) could see the whole money picture of every payout:

| Where | What they saw |
|---|---|
| Pay tab header | **Band total** (every payout's net), plus their own cut |
| Pay log rows | each payout's **net** and their cut ("You: $…") |
| A payout's sheet | **gross, expenses** (with labels such as "Bar tab"), the **split basis**, and **every bandmate's and sub's amount**, why, and whether they were paid |
| Share Pay log (text and CSV) | every payout's gross, expenses, net and their cut |
| Calendar → Past gigs | each gig's **net** |
| Gig debrief | **PAYMENT NOTES** (free text such as "$600 cash from Joe"), which every bandmate reads |
| The database itself | `bands/{b}/pay` was readable by every member, so any signed-in member could read all of the above, plus payments to others, directly, even if the screens hid it |

Guests (subs with accounts) could not read `pay`, and their Pay tab is hidden. That has not changed.

Notifications ("Pat logged pay", "marked you paid") name only the person's own amount, and payment notices go to the person paid. These did not leak and are unchanged.

## 2. The new model

- `bands/{b}/pay/{id}`: the full log (payouts with gross, expenses, lineup, costs and edits; payments; paid-back requests). **Owners and admins only.** A musician can read only entries made out to them (`to` == their member id): their payments, reimbursements and paid-back requests.
- `bands/{b}/payShares/{payId}_{personId}`: **one person's part of one payout.** It holds their pay, shares and why, what was paid back to them, and the changes made to their part. It has no gross, expenses, net, lineup or anyone else's name or amount. Only that person and the owners and admins can read it.
  - The parts are worked out by `js/oot-pay-ledger.js shareDocs()`, the same code that computes balances. A musician's own view therefore gives the same numbers as the leader's (unit tests PP1–PP3).
  - Owners' and admins' phones keep the parts in step with the log automatically (`js/oot-pay.js syncShares`). A musician who logs a payout (allowed before, still allowed) writes its parts in the same save, so each bandmate sees their part at once.
  - **Edit payout** and **Remove this payout** rewrite or remove the affected parts in the same transaction as the payout, so a musician's own line changes together with it. If the rules have no parts yet, the save is retried without them. A musician's open payout sheet redraws when their part or their payments change.
  - **Mark paid** writes only payments. A musician reads their own payments directly, so no part changes.
- `bands/{b}/debriefPay/{eventId}`: the debrief's **payment notes, owners and admins only.** Members no longer see the PAYMENT NOTES field. A leader's app moves old notes off the band-wide debrief by itself.
- Write paths are unchanged: owners and admins log, edit, remove, Mark paid and settle up, and a musician can still log a gig payout and ask to be paid back.
- Compatible with PAY-TERMS (`gigPrivate.terms`, `gigPay`): members never see the fee.

**What a musician sees now** (leaders' screens are unchanged):
- **Header:** "This year" is their own pay this year, and "Your cut · all gigs" is all of their pay. "Band total" is gone.
- **Pay log:** each gig with *their* pay ("$231.43 Your pay"), plus Owed or You're paid.
- **A payout:** their own line only, for example "Sam Okafor (you) 1.5 shares, Why: Ran sound, $231.43, Paid · Venmo". The text says "Only the band's owners and admins see the whole payout."
- **Balance, Who's owed (theirs), My pay report, the paid-back request and "Something's wrong with this payout?":** all work as before.
- **Share Pay log:** "my pay log", their own lines only.
- **Past gigs:** "your pay" instead of the gig's net.

## 3. The production rules diff (needs Rich's yes)

Production rules are built from `workspace-proof/firestore.rules` by `production/build-rules.mjs` at publish time, and the rules deploy waits for Rich's approval on GitHub. This is the PAY-PRIVATE part only (PAY-TERMS has its own hunks in the same file):

```diff
--- a/workspace-proof/firestore.rules
+++ b/workspace-proof/firestore.rules
@@ -123,6 +123,19 @@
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
@@ -765,11 +778,22 @@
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
+        allow read, delete: if hasRole(bandId, ['owner', 'admin']);
+        allow create, update: if hasRole(bandId, ['owner', 'admin'])
+          && request.resource.data.keys().hasOnly(['payment', 'lastEditedBy', 'lastEditedAt'])
+          && request.resource.data.payment is string && request.resource.data.payment.size() <= 2000;
+      }
 
       // Song library and song details (r968 shapes, band-scoped). Members add and
       // edit songs; owners and admins delete them.
@@ -798,8 +822,13 @@
       //    (a musician asks to be paid back with a request instead), no saved split, and who played is ids and names
       //    with one share each and no amounts (the app works out the equal split). Owners and admins set shares,
       //    flat amounts and costs. Every new pay entry is dated YYYY-MM-DD.
+      //    PAY-PRIVATE (Rich, Dec 24: "Members should only see their own pay"; needs his yes before it goes live): a
+      //    payout holds the gross, the expenses and everyone's part, so only owners and admins read the pay log. A
+      //    musician (or a sub with an account) reads only the entries made out to them (`to`: their payments,
+      //    reimbursements and paid-back requests) and their own part of each payout in payShares below.
       match /pay/{entryId} {
-        allow read: if hasRole(bandId, ['owner', 'admin', 'member']);
+        allow get, list: if hasRole(bandId, ['owner', 'admin'])
+          || (activeMember(bandId) && resource.data.to == myMemberId(bandId));
         allow create: if hasRole(bandId, ['owner', 'admin', 'member'])
           && request.resource.data.venue is string && request.resource.data.venue.size() > 0
           && request.resource.data.gross is number && request.resource.data.exp is number
@@ -818,6 +847,23 @@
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
+          || (activeMember(bandId) && resource.data.to == myMemberId(bandId));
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
```

**Order matters.** Publish the app first, then the rules.
- **An app without the new rules:** the musician's app asks for its parts, is refused, and falls back to the old full log. Nothing breaks.
- **New rules with an old app:** a musician's Pay would be empty. So the app goes first.

A musician's part written while logging a payout is checked only for shape. A leader's phone rewrites every part from the log, so a wrong figure lasts only until a leader next opens the app.

## 4. Moving a live band (needs Rich's yes)

Once the new rules are live, the first time an owner or admin opens the app it writes every part and moves the old payment notes. Until then, musicians see an empty Pay log. For a band that should see its pay at once, there is `workspace-proof/migration/pay-private.mjs`:

```
FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 node workspace-proof/migration/pay-private.mjs dry-run  --project demo-… --band <id>
FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 node workspace-proof/migration/pay-private.mjs apply    --project demo-… --band <id> --plan <fingerprint> --undo <file.json>
FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 node workspace-proof/migration/pay-private.mjs rollback --project demo-… --band <id> --undo <file.json>
```

- **Local only.** It refuses anything but a local emulator and a `demo-` project, and refuses a service-account key.
- **Dry run:** writes nothing, and prints the plan and a fingerprint.
- **Apply:** needs that fingerprint (refused if the band changed since). It saves an undo file first.
- **Running it again** changes nothing.
- **Rollback** puts back exactly what the apply touched.
- Proved by `workspace-proof/test/pay-private.emulator.test.mjs` (PPM1–PPM3) on the fictional band Harbor Lights Trio (`npm run test:switchover`).

**A live version is NOT built.** It would use `migration/live-db.mjs` as the switch-over tools do. It needs Rich's yes and a reviewed change.

**For the r968 switch-over (fixed Dec 24):** `map-r968.mjs` now writes each debrief's payment notes to `debriefPay/{gigId}` (leaders only) and leaves `payment` blank on the debrief, and writes every musician's own line of every payout to `payShares`, worked out by the app's own `shareDocs` from today's roster in r968's order. A musician who signs in before Rich opens the app sees their own pay and no fee. A payout whose split is "not on record" gets no lines, as the app shows it. The rollback back-port (`recover-r968.mjs`) puts a changed payment note back on r968's debrief and skips the lines. Proved on the emulator only: MAP-U8 (`migration-map.unit.test.mjs`) and SW1 (`switchover.emulator.test.mjs`).

## 5. Decisions for Rich

1. **Payment notes (debrief):** made leaders-only. They often name the fee ("$600 cash, $100 to sound"). Recommendation: keep them leaders-only.
2. **Guests (subs with accounts), SUB-OWN-PAY (built Dec 24 on the branch):** a sub gets the Pay tab once they have a paid gig, showing only their own pay, and can report a problem with a payout they played. It needs one more rules hunk (below), published with this one.
   ```diff
   @@ match /payCorrections/{correctionId}
            allow get, list: if hasRole(bandId, ['owner', 'admin'])
   -          || (hasRole(bandId, ['member']) && resource.data.to == myMemberId(bandId));
   -        allow create: if hasRole(bandId, ['owner', 'admin', 'member'])
   +          || (hasRole(bandId, ['member', 'guest']) && resource.data.to == myMemberId(bandId));
   +        allow create: if (hasRole(bandId, ['owner', 'admin', 'member'])
   +            || (hasRole(bandId, ['guest']) && request.resource.data.payId is string
   +              && exists(/databases/$(database)/documents/bands/$(bandId)/payShares/$(request.resource.data.payId + '_' + myMemberId(bandId)))))
   @@ allow update
   -          && ((hasRole(bandId, ['owner', 'admin', 'member']) && resource.data.to == myMemberId(bandId)
   +          && ((hasRole(bandId, ['owner', 'admin', 'member', 'guest']) && resource.data.to == myMemberId(bandId)
   @@ allow delete
   -          && hasRole(bandId, ['owner', 'admin', 'member']) && resource.data.to == myMemberId(bandId);
   +          && hasRole(bandId, ['owner', 'admin', 'member', 'guest']) && resource.data.to == myMemberId(bandId);
   ```
   A sub still can't log pay, write a line, or read the payout, the log or a bandmate's line (R9.10).
3. **Members' header label "Band total" → "This year":** the only wording change on a musician's Pay header. Same card, same look.

## 6. Proof

- **Rules:** `workspace-proof/test/band-workspace.rules.test.mjs`
  - **R9.8:** a member reading the payout is denied; reading a bandmate's part or payment is denied; reading their own is allowed; a guest reads only their own; leaders read all; parts are written only by leaders or with a new payout.
  - **R9.9:** debrief payment notes.
  - R9.1 and R26.2 are updated.
- **Unit:** `workspace-proof/test/pay-ledger.unit.test.mjs` PP1–PP3.
- **Migration:** `workspace-proof/test/pay-private.emulator.test.mjs` PPM1–PPM3.
- **Whole customer task:** `workspace-proof/browser/payprivate.browser.test.mjs` PP-B1.
  - A new band from sign-up, with no seeded pay. Lee logs Elks Lodge, $600 gross with $60 off the top, Sam on 1.5 shares, and marks Sam paid by Venmo.
  - Sam's phone shows only his $231.43 and Eli's only his $154.28. Neither phone ever shows the gross, the net, the expenses or a bandmate's amount (checked every frame).
  - A direct read of the payout from Sam's phone is refused.
- **Subs (SUB-OWN-PAY):** rules R9.10 and browser SUBPAY1 (`subpay.browser.test.mjs`); shots in `samples/sub-own-pay/`.
- **Updated:** `payshares`, `pay-contacts` and `lesson-band` (the lesson band now has each person's parts, as the migration tool writes them).
- **Tutorials to re-film:** **Pay** (Sam's view, if shown), **Getting paid / pay-me** (Sam's log and payout sheet show only his line; the header reads "This year"), and **Settle up** (Sam's payout sheet shows only his line). Also check **pay-reports** and **reimburse** if they show a musician's Pay.
