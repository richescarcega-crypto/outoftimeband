# LEAVE-DELETE-ERRORS: leave a band, delete a band, delete my account, and app errors reported on their own

Built Dec 24 on the local emulators (beta item "Leave a band, delete my account, catch app errors automatically",
RICH-TODO "Before the beta opens"). Nothing is live. **Two things need Rich's yes:** the rules below (database
permissions) and the Privacy policy wording (legal).

## What already existed, and what was missing

| Already built (Dec 21) | Missing, now built |
|---|---|
| A musician leaves from Home ⋮ → Privacy & data → Leave band (LEAVE-BAND-SELF). | A bandmate whose app was **open** kept seeing a band they were no longer in (every read refused). Their phone now notices and starts again without it, saying why. |
| The person who runs a band hands it to an admin (OWNER-HANDOVER). | The person who runs a band could only hand it over: no way to **delete the band**. |
| Delete account removes your details, leaves every band and deletes the sign-in (ACCOUNT-DELETE). | If you ran a band, Delete account just said "hand it over first". Now it walks you through each band you run: hand it to a bandmate or delete it, your choice. |
| | Firebase's "sign in again" error came **after** your details were already removed, with "sign out, sign in again". Now **Confirm it's you** (your password, or Google) comes before anything is removed, in the app. |
| App errors were kept on the phone and offered in Send feedback (CRASH-CAPTURE). | Nobody heard about an error unless the tester wrote in. Each new error is now **sent on its own**, scrubbed, to a write-only collection. |

## What a band sees

**Leave a band (a musician, admin or sub).** Home ⋮ → Privacy & data → This band → Leave band → "Leave <band>?"
(Stay / Leave band). Their phone starts again without the band: "You left <band>." On every bandmate's phone, Mates
drops them at once, with no reload. Their pay stays on the band's payouts under their name; the band total, each
person's pay and Who's owed don't change. Their messages, votes and setlists stay, marked "(left the band)".

**The person who runs the band.** Privacy & data → This band says plainly: "You run <band>, so you can't just leave
it. Hand it to a bandmate, or delete the band." Two rows: **Hand over** (the existing handover sheet) and **Delete
band** (red).

**Delete band.** A sheet: "Delete <band>?" — everyone loses it at once (gigs, rehearsals, songs, setlists, chat,
photos, pay records); bandmates keep their accounts and other bands; nobody can open or join it again; its records are
deleted within 30 days. The red button stays off until the band's name is typed (case and spaces don't matter). Keep
the band changes nothing. Then, in one step: the band is marked deleted, every member is taken out, unused invitation
links are canceled. The owner's phone: "You deleted <band>. Your bandmates no longer see it." A bandmate with the app
open is taken out at once: "<band> was deleted by the person who ran it. Your account and other bands are as they
were." A bandmate whose app was closed is told the same, once, the next time they open it. An invitation sent earlier
now says "This invitation was canceled."

**Delete my account.** Privacy & data → Your account → Delete account:
1. If you run bands: "First, the band(s) you run". For each: **Hand it to a bandmate** (any active musician or admin;
   a musician is made admin and then owner for you) with a named confirm, or **Delete <band>** (the sheet above).
   Keep my account stops there. Once none are left, it goes on by itself.
2. "Delete your account?" (Keep account / Delete account), as before, now also saying pay records stay.
3. **Confirm it's you**: your password (or "Confirm with Google and delete" for a Google account). A wrong password
   says "That password isn't right. Nothing is deleted." Nothing is removed before this step.
4. Your details leave every band, you leave each band, your own records and sign-in are deleted; the phone shows
   Welcome and "Your account is deleted." If Firebase still asks for a fresher sign-in, the same Confirm it's you
   sheet appears once more and only the last step repeats.

**App errors.** Nothing to see. When the app hits an error on a signed-in phone, a short report goes to
`errorReports` on its own. Rich reads them with `workspace-proof/migration/error-reports.mjs list` (his own key, see
`production/PURGE-AND-ERRORS.md`). There is no in-app page.

## Design choices (and why)

- **Delete band = close now, purge within 30 days.** On the free plan there are no server functions, and a phone
  can't safely delete a band's thousands of records. So deleting marks the band closed (server time) and takes
  everyone out in one batch: from that moment nobody can read, join or change it. Rich's weekly purge
  (`purge-closed.mjs`, his key, dry run first) deletes what's left 7+ days later, which keeps the policy's 30 days and
  gives a week to undo a mistake by hand.
- **Error reports, free and private.** Firestore only, no outside service, no Blaze plan. A report holds: the error
  message and up to six of the app's own stack lines (file name and line only), both scrubbed on the phone (emails,
  phone and long numbers, sign-in tokens and codes, account ids, quoted text, and every name this phone knows:
  bandmates, bands, the account's own name); the tab; the build; the browser family ("Chrome 120 · Android", never
  the full user-agent); a repeat count; the server's time. No account id, name or email. At most 5 per page load
  (phone) and 20 per account per day (rules). Write-only: no app account can read, change, list or delete one.
  The considered alternative, the existing Cloudflare alert relay, would add a second place where data goes and needs
  the relay's own secrets; Firestore keeps it in one place under rules we already test.
- **The daily counter** (`errorGate/{uid}`) is the one place a report touches an account: it holds the day, the count
  and the id of that day's latest report, readable only by its own account, and `error-reports.mjs prune` deletes
  yesterday's. Reports themselves can't be traced back to a person from what they hold.

## Rules change (emulator rules changed; the generated production file too). Needs Rich's yes.

`workspace-proof/firestore.rules`, and `production/firestore.r968-closed.rules` regenerated from it
(`node production/build-rules.mjs`). Nothing is deployed. Without these rules in production: Delete band and error
reports are refused (the app says the band isn't deleted; errors stay on the phone as before); everything else works.

```diff
@@ inviteValid (who may join with an invitation)
         && get(p).data.status == 'active'
-        && get(p).data.expiresAt > request.time.toMillis();
+        && get(p).data.expiresAt > request.time.toMillis()
+        // BAND-CLOSE: a deleted band's links no longer let anyone in.
+        && get(/databases/$(database)/documents/bands/$(bandId)).data.get('closedAt', null) == null;
@@ new, before match /bands/{bandId}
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
@@ match /bands/{bandId}: get
-      allow get: if memberOf(bandId) || betaAdminFor(bandId);
+      allow get: if memberOf(bandId) || betaAdminFor(bandId)
+        // former members of a deleted band read this one record (name, closedAt) so their phones can say what happened
+        || (signedIn() && resource.data.get('closedAt', null) != null && exists(membershipPath(bandId)));
@@ match /bands/{bandId}: update (added to every path)
-        && bandZoneOk();
+        && bandZoneOk()
+        && (!request.resource.data.diff(resource.data).affectedKeys().hasAny(['closedAt'])
+            || (hasRole(bandId, ['owner']) && !('closedAt' in resource.data)
+                && request.resource.data.closedAt == request.time
+                && getAfter(membershipPath(bandId)).data.status == 'removed'));
@@ match /memberships/{uid}: a new update path
+        // the owner leaves only by deleting the band, in the batch that stamps closedAt
+        allow update: if signedIn() && uid == request.auth.uid
+          && resource.data.status == 'active' && resource.data.role == 'owner'
+          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status'])
+          && request.resource.data.status == 'removed'
+          && getAfter(/databases/$(database)/documents/bands/$(bandId)).data.get('closedAt', null) == request.time
+          && (!existsAfter(rosterPathFor(bandId, resource.data.memberId))
+              || getAfter(rosterPathFor(bandId, resource.data.memberId)).data.get('status', 'active') == 'removed');
```

Taking the other members out, canceling invitations and handing a band to a musician use paths the rules already
allow (an owner sets others' status and role; OWNER-HANDOVER). The comments in the real file are longer.

## Privacy policy wording (needs Rich's yes)

PRIVACY-POLICY-DRAFT.md and the in-app page (`js/oot-legal.js`, kept word for word by LEGAL1) now say:
- a new row in "What we keep": *Error reports the app sends on its own when something breaks: the error, where in
  the app's code, the screen, the app version and the browser type. Emails, phone numbers, names and sign-in codes are
  removed first, and a report isn't linked to your account* · To find and fix what broke · Only Rich;
- "How long": *Error reports the app sends on its own: deleted after 90 days.*;
- "Your choices": Leave a band adds *If you run the band, you first hand it to a bandmate or delete it.*; a new line
  *Delete a band you run: Home ⋮ → Privacy & data → Delete band. Everyone in the band loses it at once, and its records
  are deleted within 30 days.*; Delete your account now ends *If you run a band, you first choose, for each one: hand
  it to a bandmate, or delete it.* (it used to say to ask by Send feedback).

The "deleted within 30 days" promise holds by the weekly purge (`purge-closed.mjs list` says OVERDUE at 30 days).
`CONFIG.version` in js/oot-legal.js is unchanged (still 2026-12-24): nobody outside the emulators has agreed to the
earlier text. If staging testers already agreed, bump it so they're asked again.

## What Rich approves

1. **The rules diff above** (database permissions), published with the app.
2. **The Privacy policy wording above.**
3. Creating one more service-account key with **Cloud Datastore User** for the weekly purge
   (`production/PURGE-AND-ERRORS.md`); the backup reader key already reads error reports. No cost.

## Proof

All on the local emulators with fictional bands and new fictional accounts.
- **Unit** `test/leave-delete.unit.test.mjs` LDE-U1..U7 (scrubbing, report shape, daily count, band-name check,
  owned-band list) with `error-log.unit.test.mjs`: 11 pass, 0 fail.
- **Rules** `test/leave-delete.rules.test.mjs` BC-R1..R3, ER-R1, ER-R2; the whole `npm run test:rules` (with these):
  195 pass, 0 fail.
- **Rich's tools** `test/leave-delete.emulator.test.mjs` PURGE1 (dry run lists DUE/wait; purge needs the right
  `--confirm`; running bands and recent deletions stay), ERRS1 (grouped list; prune keeps 90 days).
- **Browser, from nothing to the bandmates' phones** `browser/leave-delete.browser.test.mjs`:
  - LDE1: Eli leaves after a $600 payout; Mates drops Eli on both phones; the totals, Who's owed and the payout read
    the same.
  - LDE2: the owner's choices; Delete band; Sam (app open) and Eli (app closed) are told; an old link says canceled.
  - LDE3: Pat runs two bands; hands one to Jo, deletes the other, wrong password then the right one; the sign-in is gone.
  - LDE4: a report is scrubbed; 5 per page load; nothing sent when signed out.
  - `chat-former` LEAVE1 and DEL1 are updated for the owner's new choices and Confirm it's you.
- Also re-run because an open phone now notices when its membership ends: `inviteonce`, `roster`, `setlists`, all
  of `chat-former` (DMR, LEAVE1, LEAVE2, HO1, DEL1): pass.
- **Pictures** (412 px, dark and light): `samples/leave-delete-errors/`. The sign-in screens have one look in both
  themes (as before), so the bandmate's note looks the same in both.

Shortcuts a customer can't take, named in each test's header: accounts made on the emulator (`?accounts=1`);
invitation links handed between phones by the test; an "app closed" phone is a page sent to a blank page; errors raised
with `page.evaluate`; read-only database probes (`listDocs`); light mode set in localStorage for pictures; the rules and
tool tests seed bands directly.

## APPROVED (Dec 26): Privacy policy wording for the band assistant (ASSIST-P4, proposed Dec 25)

**Status:** Rich approved the FINAL wording below on Dec 26 ("Yes", REQUESTS-LOG.md), with the live launch ("Just load
it to the live app", CHECKLIST ASSIST-LIVE-SOAK). It is now in PRIVACY-POLICY-DRAFT.md and the app's Privacy page
(js/oot-legal.js) word for word (LEGAL1): the paragraph in section 4 after the Cloudflare alerts sentence, and the row at
the end of section 2's table. Both show only in builds that include the Assistant: every staging build, and the live app
when production/assist.json is present (LEGAL5). So the line goes live in the same publish that turns the Assistant on,
and never in a live build without it.

History: kept here first, not in PRIVACY-POLICY-DRAFT.md, because that file and the in-app page must match word for word.

**Add to section 4 ("Who stores it"), after the Cloudflare alerts sentence:**

> If you use the Assistant (Home ⋮ → Assistant), the words you type or say are sent to Cloudflare's AI service so it
> can tell which form to fill in. Before they leave your phone, the app removes phone numbers, emails, birthdays and
> payment usernames. Along with your words it sends your band's saved venue names and today's date. Nothing is saved
> from it: the words are used for that one request, are not added to your band, and are not kept in our logs. Nothing
> goes to your band until you tap the form's own button. You don't have to use the Assistant; every form works without it.

**Add to section 2's table, one row:**

| What | Why | Who can see it |
|---|---|---|
| A daily count of your Assistant uses (no words) | To keep within the free daily limits | Nobody; it is deleted after two days |

**Checked against the code (staging/assist-worker/worker.mjs and js/oot-assist-ui.js, Dec 25):**
- Sent from the phone: the stripped words (`PARSE.redact`: phone numbers, emails, birthdays, Venmo/Zelle/PayPal/Cash App
  names), the band's id, its saved venue names (up to 40), today's date, the chosen form if any, and the person's sign-in
  token (checked, never stored). The worker strips the words again.
- Stored by the worker: only the use counts per person, per band and in all, keyed by account id, band id and day,
  with a two-day expiry (in memory, or Workers KV if set up). The words and the answer are never stored.
- Logged by the worker: one line per use with the role, the form and how many fields were filled (and the names of any
  fields dropped). Never the words. A model error logs Cloudflare's error message (first 160 characters), which is
  Cloudflare's text, not the person's.
- The AI model runs on Cloudflare's own servers (Workers AI, gpt-oss-120b, OpenAI's open-weight model, from Dec 26). The
  words are not sent to OpenAI or any other company. (It was Llama 3.3 70B when this was proposed; the same holds.)

**Cloudflare's terms, checked Dec 25** (Cloudflare's own docs source, github.com/cloudflare/cloudflare-docs, production
branch: src/content/docs/workers-ai/platform/data-usage.mdx and pricing.mdx, read via raw.githubusercontent.com because
developers.cloudflare.com is blocked from this session):
- Zero data retention: for standard inference, inputs and outputs are not kept after the request, apart from limited
  safety and legal exceptions.
- No training: customer content is not used to train models.
- Cloudflare keeps operational metadata only: the model, timestamps, sizes and Neuron counts.
- Free plan: 10,000 Neurons a day, reset at 00:00 UTC; past it, requests fail with an error and nothing is billed on
  Workers Free.

So "not kept" is accurate. The line above is changed to say the exceptions in plain words:

> If you use the Assistant (Home ⋮ → Assistant), the words you type or say are sent to Cloudflare's AI service so it
> can tell which form to fill in. Before they leave your phone, the app removes phone numbers, emails, birthdays and
> payment usernames. Along with your words it sends your band's saved venue names and today's date. Cloudflare doesn't
> keep the words after answering (except in rare cases its safety and legal rules require) and doesn't use them to train
> AI. We don't save them either: they aren't added to your band or kept in our logs. Nothing goes to your band until you
> tap the form's own button. You don't have to use the Assistant; every form works without it.

This replaces the first quoted paragraph. It is the FINAL wording, approved by Rich on Dec 26. The live worker's model
is gpt-oss-120b (production/LIVE-ASSIST-SETUP.md); the line stays true for any Workers AI model, because the same terms
cover every one. If the model changes again, the note above changes to the model chosen.
