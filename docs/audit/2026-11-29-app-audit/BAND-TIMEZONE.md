# BAND-TIMEZONE: reminders keep to the band's waking hours (Dec 24)

**Needs Rich's yes:** the production rules change below. Nothing is live.

## What was wrong

Automatic reminders (rehearsal proposals and song suggestions) are kept to waking hours, 9 AM to 9 PM (REMINDER-AWAKE).
The check used the clock of whichever phone or server ran it:
- **The phones:** today the phones send these reminders. Any bandmate's open app sweeps for due reminders
  (`js/oot-rehearsal.js` and `js/oot-suggestions.js` `sweep`). It writes the reminder to `bands/{b}/reminders` and asks the
  push worker to deliver it. A bandmate in New York could send a Los Angeles band's reminder at 6 AM New York time, which is
  3 AM in Los Angeles.
- **The push worker** (`staging/push-worker/worker.mjs`) only delivers reminders a phone has already written. It applies each
  person's own quiet hours (their phone's offset), but it doesn't decide when a reminder is due.
- **The Cloud Function** (`functions/src/bandProposalReminderSweep.js`, through `bandReminderScheduler.js`) is not scheduled
  (`OOT_BAND_REMINDER_SCHEDULE` is not set). If it were switched on, it would run in UTC: 9 AM UTC is 1 AM in California.

## What changed (built and tested locally)

- **The band's zone is stored:** `bands/{b}.timeZone` is an IANA name, for example "America/Los_Angeles".
  - A new band takes its creator's phone zone (`js/oot-band-setup.js createBand`).
  - A band made before this gets one the first time its owner or an admin opens the app (`js/oot-app.js _ootBandZoneSeen`,
    once per band).
- **One rule everywhere:** `OOT_ASKS.awake(ms, tz)` in the app and `awake(ms, tz)` in the backend use the band's zone. The
  app uses the open band's zone (`OOT_ASKS.setBandZone`). The backend reads `bands/{b}.timeZone` once per band per sweep, and
  its "dates passed" check uses the band's date too.
- **No zone stored yet:** the old behaviour carries on, using the device's or server's own clock.
- **Safe publish order:** if the app is published before the rules, production rules refuse the extra field when a band is
  created. `createBand` then starts the band without it, and the owner's next open fills it in (owners may already change
  the band record). Admins can fill it in only after the rules below are live.

## Production rules diff

Production rules are built from `workspace-proof/firestore.rules` by `production/build-rules.mjs` at publish. This is the
BAND-TIMEZONE part only:

```diff
--- a/workspace-proof/firestore.rules
+++ b/workspace-proof/firestore.rules
@@ -601,7 +601,8 @@
       // membership and its band count (js/oot-band-setup.js createBand). Ownership moves only by OWNER-HANDOVER below.
       allow create: if mayStartBand(bandId)
         && bandId.matches('^[a-z0-9][a-z0-9-]{1,39}$')
-        && request.resource.data.keys().hasOnly(['bandId', 'name', 'ownerUid', 'createdAt', 'createdBy'])
+        && request.resource.data.keys().hasOnly(['bandId', 'name', 'ownerUid', 'createdAt', 'createdBy', 'timeZone'])
+        && bandZoneOk()
         && request.resource.data.bandId == bandId
         && request.resource.data.ownerUid == request.auth.uid
         && request.resource.data.createdBy == request.auth.uid
@@ -620,8 +621,21 @@
             && request.resource.data.ownerUid is string && request.resource.data.ownerUid != request.auth.uid
             && handoverBatch(bandId, request.resource.data.ownerUid))
           || (hasRole(bandId, ['admin'])
-            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['setlistEdit'])))
-        && request.resource.data.get('setlistEdit', 'admins') in ['admins', 'everyone'];
+            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['setlistEdit']))
+          // BAND-TIMEZONE (Dec 24; needs Rich's yes before it goes live): a band made before the band's time zone was
+          // stored gets it the first time an owner or admin opens the app. An admin may only fill it in, never change it.
+          || (hasRole(bandId, ['admin'])
+            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['timeZone'])
+            && !('timeZone' in resource.data)))
+        && request.resource.data.get('setlistEdit', 'admins') in ['admins', 'everyone']
+        && bandZoneOk();
+
+      // BAND-TIMEZONE: the band's clock for automatic reminders' waking hours, an IANA name ("America/Los_Angeles").
+      // Optional (bands made before it have none).
+      function bandZoneOk() {
+        return !('timeZone' in request.resource.data)
+          || (request.resource.data.timeZone is string && request.resource.data.timeZone.matches('^[A-Za-z0-9_+/-]{1,64}$'));
+      }
 
       // OWNER-HANDOVER: after this batch, newOwner is the band's owner (active) and the account handing over is an
       // active admin. The new owner must have been an active admin before it.
```

## Proof

- **Unit tests:**
  - ASK-U10 (`suggestions.unit.test.mjs`): waking hours on the band's clock in Los Angeles, New York, UTC, Kolkata (+5:30)
    and Sydney. It covers both US daylight-saving changes (1:30 AM on the night the clocks go forward; both 1:30 AMs on
    the night they go back) and Sydney's change in April. Every hour of 2026–2027 is checked in four zones.
  - RH5b (`rehearsal.unit.test.mjs`): the app and the backend agree hour by hour across the clock changes, and the
    backend's "dates passed" check uses the band's date.
- **Rules test** R14.16 (`band-workspace.rules.test.mjs`):
  - A new band stores its zone, and a malformed zone is refused.
  - A musician can't set the zone. An admin can only fill in a missing zone, and can't change it afterwards.
  - The owner can correct the zone.
  - Against the current production rules, a band still starts, without a zone.
- **Browser test** AUDIT-FIX (`auditfix.browser.test.mjs`):
  - Sam's phone is in Los Angeles, and his new trio stores "America/Los_Angeles".
  - Harbor Street Band's zone is removed by hand. Pat opens the app again, and her phone fills in the zone and uses it.
