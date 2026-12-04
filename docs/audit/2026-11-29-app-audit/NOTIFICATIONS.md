# Who is told what, and where (band mode, 2026-12-04)

Traced from the code on branch `claude/peaceful-maxwell-hw7kjr` (`index.html`, `js/oot-rehearsal.js`, `js/oot-suggestions.js`,
`js/oot-gig-change.js`, `staging/push-worker/worker.mjs`, `functions/`). "In-app" means the app is open on the phone.
"Lock screen" means a phone alert while the app is closed.

**Lock-screen alerts today:** none on production. The band push sender (`_ootBandPushSend`) runs only when the build
sets `OOT_BAND_PUSH.url`. Only the staging build does that, and only when `staging/push.json` exists (it isn't in the
repo). It covers two kinds: gig changes and manual rehearsal nudges. The scheduled reminder sweep
(`bandRehearsalReminderSweepScheduled`) is off unless `OOT_BAND_REMINDER_SCHEDULE=1` is set, and it has no push
sender. r968's own push (`notifyBand`) is switched off in band mode.

| Trigger | Who is told | In-app (app open) | Lock screen | Setting |
|---|---|---|---|---|
| Announcement (admins post) | Everyone, the poster included; each person can dismiss it | Home announcement card, newest first, "+N more" | None | None |
| Band chat message | Everyone except the sender (no banner while you're in that thread) | Banner "Name · band chat"; Chat tab badge and unread count | None | **Band chat (routine):** Alert me / Quietly / Mute. Banner only; the unread count still counts |
| Direct message | The recipient | Banner; unread count | None | **Direct messages:** Alert me / Quietly |
| Song suggestion or vote | Members who haven't voted (the suggester votes when suggesting) | A dot on Songs ⋮; Pending (n) in Suggestions | None | None |
| Rehearsal proposal: new | Everyone except the proposer (guests don't get proposals) | Banner "X proposed a rehearsal"; Calendar **Vote needed**; Home cue | None | None |
| Proposal: everyone answered | The proposer, owners and admins | Calendar **Ready to confirm** | None | None |
| Proposal: automatic reminder | Only people who haven't answered (24 h, then every 10 h) | Banner "Reminder: …" (any open phone in the band runs the sweep) | None (sweep off) | None |
| Proposal: nudge (proposer, owner or admin) | Non-responders, not the sender | Same banner | **Staging only**, when push is set up | None |
| Proposal confirmed | The whole band | It appears on the Calendar (no notice) | None | None |
| Confirmed rehearsal canceled | Everyone except the canceler, guests included | Full-screen "REHEARSAL CANCELED" notice | None | None |
| Gig change: load-in, time, venue, cancel ("Save and tell") | The ticked people. Default: active members (not guests), not the sender | Toast; 🔔 count in the band bar; Home **NEEDS MY ATTENTION**; notice sheet with **Got it**; follow-up toast to whoever hasn't pressed Got it | **Staging only**, when push is set up; each notice records `phone: not-set-up` otherwise | **Schedule changes and cancellations:** Alert / Record only. Breaks through quiet hours and On stage |
| Published setlist (admins) | The ticked people (same defaults) | Same as a gig change | None | **Setlist updates:** Alert / Record only |

**Quiet and mute:**
- **Quiet hours** ("Only schedule changes interrupt between" from/to) and **On stage** (3 hours) silence everything except schedule changes.
- Settings are per musician per band (`bands/{b}/members/{me}/settings/notifications`).
- There is **no** whole-band mute and **no** per-chat mute.
- **Phone alerts on this phone** asks for permission. It says "Not set up in this version yet" unless the build has OneSignal.

**Disabled senders (former members):**
- Chat, rehearsal items and gig changes in the band on screen show "Name (left the band)".
- Announcements, suggestions and notices seen from another band show the name as it was stored, with no suffix.

**Gaps (in CHECKLIST.md, NOTIF-1 to NOTIF-5):**
- No setting covers announcements, suggestions, proposal banners or the cancel notice.
- No lock-screen alert reaches anyone on production.
- Guests see the suggestion dot although they can't vote.
- A confirmed proposal sends no notice.
- An open proposal that is canceled sends no notice.

**Proving in-app and lock-screen separately** (two accounts plus a locked handset):
- **In-app:** browser tests GC1/GC2 (gig change), SP1 (setlist publish and prefs), RF1/IX (proposals), CH (chat banners).
- **Lock screen:** a real phone, after push is configured on staging. Lock the Galaxy, send a load-in change from the second account, and note whether the alert arrives, its words and its sound. Then set Quiet hours and repeat with a band chat message: no alert. Then a nudge.
