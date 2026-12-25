# What works on staging or in tests but not on the live app (Dec 25, after publishing b3833e6)

Checked against the real code and config: the published page on `main` (8718079), `production/build-live.mjs`,
`.github/workflows/publish-live.yml`, the relay (`staging/push-worker/worker.mjs`) and the app code. Not just the docs.

**Who:** **R** = needs the bandleader (an account, a key, a phone or a yes). **Us** = Claude alone.

| # | Gap | What a band notices (who's stuck) | Who | Effort | Order |
|---|---|---|---|---|---|
| 1 | **No phone alerts at all on live** | Nothing buzzes a locked phone: not gig changes, chat, DMs, new gigs, proposals, reminders, announcements, setlists or pay. Every bandmate who doesn't open the app misses things. | R + Us (prepared) | R: 15 min (production/LIVE-ALERTS-SETUP.md) + "publish" | **1** |
| 2 | **Gig offers have no phone alert, even on staging** (GIG-OFFER-PUSH) | The offer and its 12-hour and next-day reminders show only when a bandmate opens the app. This is what the bandleader just hit. Step 1 alone does not fix it. | Us | about half a day + tests; goes out in the publish | **2** (same publish as 1) |
| 3 | ✅ *Built Dec 25 (AL2)* **A new rehearsal sends no alert** (REHEARSAL-ADDED-NO-ALERT) | Only a new *gig* alerts. A rehearsal put straight on the Calendar reaches no phone. | Us | 1–2 h | **3** (same publish) |
| 4 | ✅ *Built Dec 25 (AL4); a real Galaxy check is still to do* **Phone alerts lost after reinstalling** (ALERTS-LOST-ON-REINSTALL) | A musician who removes and re-adds the app stops getting alerts, and nothing tells them. | Us | 2–3 h | **4** (same publish) |
| 5 | **Never tried on a real iPhone** | Alerts were proven on a Galaxy only (on staging). iPhone owners may be stuck, and only the Home Screen app can get them. | R (an iPhone and a bandmate) | 15 min after the publish | 5 |
| 6 | **Timed reminders need someone's app open** (REMINDER-NEEDS-OPEN-APP) | Automatic rehearsal, song-vote and gig-offer reminders (12 h, 1 day) are written, and alerted, only when some bandmate opens the app. In a quiet week they come late. A relay alone can't fix this: it needs a clock. | R (decision: a Cloudflare timed job with its own database key, or the paid Google plan) | 1–2 days once chosen | 6 (before the beta) |
| 7 | **Error reports pile up unread; deleted bands aren't purged** | Phones send error reports, but nobody can read them without the `oot-cleaner` key. The Privacy policy promises deleted bands go within 30 days. | R (one key, no cost) | 10 min, then weekly | 7 (within 3 weeks of the first band deletion) |
| 8 | **No backup taken yet** (BACKUP-ALL) | If a record is lost there's no copy of the band to restore from. | R (a read-only key) | 10 min, then weekly | 8 (before the beta) |
| 9 | **Band pictures: copy-out and live copy** (RELEASE-NEXT one-time steps 1 and 4) not confirmed | Without step 1 the bandleader has no private copy of the 75 pictures. Without step 4 "Choose from band images" lacks the old pictures and Flyer 05. | R (PC; step 4 needs a yes) | 15 min | 9 |
| 10 | **Real-device offline checks** (OFFLINE-REAL-DEVICES, OFFLINE-BFCACHE) | The no-signal show is proven in desktop Chrome only. On Android, Facebook or Instagram, then Back, may leave the band's data frozen until the app is reopened. | R (phone, airplane mode) + Us if it fails | 10 min; a code fix if it fails | 10 (before the next gig) |
| 11 | **Lyrics helper is one version behind** | The live helper is the Dec 21 copy. It lacks the Dec 22 fair share of lookups per account, so one account could use up the free song lookups for everyone. | R (paste, LYRICS-HELPER-BPM-DEPLOY.md) | 5 min | 11 |
| 12 | **Feedback alerts for the team** (FEEDBACK-ALERT-SETUP) | Send feedback reports reach no phone. The team must open the dashboard. | R (one optional variable in step 1) | 1 min | with 1 |
| 13 | **Find missing details: never run on live since the /song helper** (FIND-REDESIGN, BPM-RECHECK) | Probably fine (the helper with /song is live), but unproven. Step 3 of the redesign (shared song list) still needs a rules yes. | R (one tap on live) | 2 min | 12 |
| 14 | **Beta bands would share Out of Time's free daily limits** (BETA-SHARED-QUOTA) | About 10 new bands could hit the free read limit and stop *everyone's* app until midnight Pacific. | R (plan decision) + Us | design 1 day | before the beta |
| 15 | **Out of Time's band ID not set in the live build** (`OOT_BAND_IDS`) | The live band isn't offered its original logo, catchphrase and poster art in the editors. What's already saved stays. | R (optional secret) | 2 min | optional |

## Checked and fine (no gap)

- **Firestore indexes:** the app needs one, the `memberships.uid` collection-group exemption, deployed at the
  switch-over. Every newer query (gig offers, reminders, pay shares, gig notices, busy) is a single-field filter or
  sort, which needs no index. The index file hasn't changed since.
- **Live rules:** the rules in `b3833e6` are live. No rules change has been committed since, so the next publish needs no
  rules approval unless one is added. GIG-OFFER-PUSH most likely needs none: the relay reads the offer and its
  reminders as the sender, as it already does for rehearsal reminders. The rules tests will confirm that when it's built.
- **Live build inputs:** the page on `main` has the YouTube search key and the lyrics helper address. It has no
  GetSongBPM key, which is fine: tempos come from Deezer through the helper (ver 2 and 3). It has no `OOT_BAND_PUSH`
  (gap 1).
- **The old r968 alert prompt:** off in band mode (PUSH-OLD-PROMPT). The live OneSignal app's own dashboard prompt
  settings are unknown, so LIVE-ALERTS-SETUP step 1 has the bandleader check that nothing is set to Auto-prompt.
- **The old `oot-push` worker:** turned off on Dec 8 (PUSH-2). The app still names it, but in band mode it never calls
  it. It can be deleted in Cloudflare after gap 1 is done.
- **The assistant:** staging only, by choice. The live build never sets its switch or address.
- **The iPhone install guide:** built (AL3). "Show me how" appears once alerts are set up (gap 1). The "Get alerts on
  your phone" walkthrough shows in Help only then.
- **Late venue payments:** in-app only, by design (no scheduler on the free plan; see gap 6).

## Which alert kinds go where

| Alert | Live today | After gap 1 | After gaps 2–3 |
|---|---|---|---|
| Gig changed or canceled (Save and tell) | none | ✅ (gets through quiet hours) | ✅ |
| New gig | none | ✅ | ✅ |
| New rehearsal on the Calendar | none | — | ✅ |
| Rehearsal proposed, confirmed, Nudge, reminders | none | ✅ (reminders only when someone has the app open, gap 6) | ✅ |
| Song suggestion and vote reminders | none | ✅ (same) | ✅ |
| **Gig offer, its reminders, decline** | none | — | ✅ (reminders: gap 6) |
| Band chat, DMs, announcements, published setlist, pay marked | none | ✅ | ✅ |
| Send feedback (team) | none | ✅ with LIVE_FEEDBACK_ALERT_UIDS | ✅ |

The original r968 worker sent chat, DMs, announcements and gig messages by member number. It has been off since Dec 8,
so the live app sends none of these kinds today.

Quiet hours and On stage are applied by the relay from each musician's own phone settings, the same as on staging.
Only a gig change or cancellation gets through. The band's time zone decides when automatic reminders are *written*
(9 AM to 9 PM band time).
