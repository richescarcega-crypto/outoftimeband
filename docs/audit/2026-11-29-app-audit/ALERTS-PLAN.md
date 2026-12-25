# Phone alerts when the app is closed — plan (Dec 16)

**The bandleader asked for this (request 281):** "you make the call … don't do something that's going to limit our ability
to grow … right now we want to do things that are free as long as it works well … I do care a little about security."

## The call

**Now: option B, a small free relay (Cloudflare) that sends through OneSignal.** It's free, it keeps Firebase on the
free Spark plan, and it is already mostly built and tested in this repo (`staging/push-worker/`).

**At paid launch: move the sender into Firebase (option A).** We need the paid Blaze plan then anyway, for hosting a
paid app and for band images (ROADMAP §5). The app won't notice the move. The alert events, the words and each
person's alert settings all stay the same; only the piece that does the sending changes.

## The three options side by side

| | **A. Firebase's own server code** | **B. Free relay (Cloudflare) + OneSignal** ✅ now | **C. OneSignal on its own** |
|---|---|---|---|
| Cost today | $0 at our size, but needs the Blaze plan with a card on file | $0 (Cloudflare free: 100,000 requests a day; OneSignal free web push) | $0 |
| Firebase plan | Blaze | Stays on Spark | Stays on Spark |
| Works? | Yes, best: alerts go out even if the sender's phone drops offline right after saving | Yes: the sender's phone asks the relay to send, right after saving | **No, not safely.** Sending needs a secret key, and a key inside the app can be copied by anyone |
| Timed reminders ("you haven't voted", 24 h later) | Yes, on a clock | Not yet: reminders still go out only when a bandmate opens the app, plus the leader's **Nudge** | No |
| Security | Best: everything stays inside Google, no keys handed out | Good: the relay holds no database key and acts as the sender, so the band's own rules decide what it can read. It writes the alert text itself, so nobody can put their own words on a bandmate's lock screen. 60 alerts an hour per sender. A switch stops a test relay from ever reaching the live band | Unsafe |
| Already built | No | **Yes**: relay, unit tests and browser tests | — |
| Growth limits | None | OneSignal's free plan sends to 10,000 phones per send. One band is a handful of phones, so this never limits us | — |

## Why not the others

- **A now:** it's the best long-term home, but it needs a card on file and a plan change. You asked to stay on the free
  Spark plan, and B gives the band the same alerts today for $0. We move to A when paid launch needs Blaze anyway.
- **C:** OneSignal delivers alerts, but something has to tell it to send, using a secret key. That can't be the app
  itself, so C only works together with A or B.

## Every phone needs this

- **Android (Galaxy):** works in Chrome, or as the app installed on the Home screen.
- **iPhone:** works only if the app is **added to the Home Screen** and opened from its icon (iOS 16.4 or later). A
  Safari tab can't get alerts. This is Apple's rule. So the app has to walk iPhone users through Add to Home Screen. That
  guide is part of this work, and the lesson "Get alerts on your phone" returns once alerts are real.

## What gets an alert (my defaults; each person can change them in My notifications)

| Event | Alert | Breaks quiet hours / On stage? |
|---|---|---|
| Gig changed or canceled (Save and tell) | Yes | **Yes**: a schedule change always gets through |
| Rehearsal canceled | Yes | **Yes** |
| New gig (or rehearsal) on the calendar | Yes | No |
| Rehearsal proposed / confirmed | Yes | No |
| Nudge from the leader (you haven't answered) | Yes, only to people who haven't answered | No |
| Direct message | Yes | No |
| Band chat | Yes, can be set to Quietly or Mute | No |
| Announcement | Yes | No |
| Setlist published | Yes | No |
| Song suggestion and its vote reminders | Yes, under Messages and requests to me (can be set to Quietly). A silent lock-screen alert isn't possible with web push | No |
| Pay recorded for you | Yes | No |

Tapping an alert opens **that item in that band**, even if the phone was showing another band. Each gig shows one
alert, always the newest; tapping **Got it** in the app clears it.

## Status

- **Step 1 done in code (Dec 16)**, proven on the local test databases with fictional bands: relay tests PW1–PW18;
  browser tests AL1 (the app's own alert handling), AL2 (each new alert from the app's screens, and where its tap opens)
  and AL3 (iPhone: Show me how opens the Add to Home Screen steps). Not yet on any real phone: that's step 3.
- **Step 2 done (Dec 16).** The staging relay runs on Cloudflare as `oot-staging-push` (https://oot-staging-push.rich-escarcega.workers.dev),
  deployed by the staging workflow after the tests pass. It sends through the OneSignal web app "GigLine staging" (site
  https://oot-staging.web.app; only a Custom link prompt, so OneSignal never asks on its own; no welcome alert; taps open in
  the app tab already open). The OneSignal REST key sits only in the worker's Cloudflare secret. Staging serves
  `OOT_BAND_PUSH` and `OneSignalSDKWorker.js`. The live app, its OneSignal app and its `oot-push` worker are untouched.
- **Step 3 started (Dec 16), Galaxy:** a real Galaxy in Chrome (musician account, staging) got the gig-change alert on
  "Save and tell" from the leader's computer; tapping it opened that gig with Got it. The first attempts said "alerts not
  available"; they went through after the OneSignal REST key was made again (the first key was likely mis-copied).
  On the lock screen it showed as a Chrome alert with sound; the content was only visible after unlocking. Still to do:
  the rest of the Galaxy checklist (new gig, Nudge, chat), an installed Home-screen copy, and an iPhone.
- **Galaxy done (Dec 17):** one alert per gig change (the "📌 Gig updated" chat line no longer adds a second);
  a new gig opens its details; band chat opens Band chat; installed from Chrome (Install) it lands on the Home Screen
  once Samsung's "Add new apps to Home screen" is on, and alerts work from the installed app after "Turn on phone
  alerts" again (removing the app removed the sign-up: ALERTS-LOST-ON-REINSTALL). The app keeps alerts quiet while it
  is open on the screen, by design. A dozing screen plays the sound without lighting up (Samsung behaviour).
- Next: the iPhone (iOS 16.4+, Home Screen), then the fixes found on the Galaxy: ALERTS-LOST-ON-REINSTALL,
  REHEARSAL-ADDED-NO-ALERT, CATCHUP-TOASTS-FAST, ANDROID-INSTALL-HOME, INVITE-LOST-ON-SIGNUP.

## Steps

1. **Close the gaps in the code (me).** These are already on the checklist:
   - alerts open the item inside the app on the live address (PUSH-LINK-PATH);
   - remove the old app's "Turn on notifications?" banner, which promises alerts that never come (PUSH-OLD-PROMPT);
   - one alert per gig, newest only, with no alert while you're looking at it in the app, and Got it clears it (PUSH-DUPES);
   - signing out stops that phone's alerts (PUSH-SIGNOUT);
   - the settings say what they really do (NOTIF-PREFS-MISMATCH);
   - check OneSignal's free tag limit (PUSH-TAG-LIMIT);
   - the event defaults above (NOTIF-RULES);
   - the iPhone Add to Home Screen guide.

   All proven with tests on the local test databases, using fictional bands.
2. **Set up the test copy (staging). You: about 15 minutes, free, no card.**
   - Make a free Cloudflare account and a free OneSignal test app. I'll give click-by-click steps.
   - Type the OneSignal secret key into Cloudflare's secret box yourself. It never goes in chat or the repo.
   - I'll set it up so GitHub deploys the relay. Then you don't need your PC: you paste one Cloudflare deploy token into
     GitHub's secret box, the same way as the other keys.
3. **Real phones on staging.** Your Galaxy plus one iPhone, app closed and phone locked:
   - a gig change, a nudge, a proposal, a direct message;
   - quiet hours respected;
   - tapping an alert opens the right thing.

   I can't hold a phone, so this step is yours. I'll make a short checklist.
4. **Live.** *(Prepared Dec 25: production/LIVE-ALERTS-SETUP.md; the publish workflow's `relay` action deploys
   `oot-push-live` on the live OneSignal app r968 already uses, and the live-app variable `LIVE_PUSH_URL` is the
   switch. Waits on the bandleader's steps and a publish. Gig offers still need GIG-OFFER-PUSH.)* A second relay for the live band, with the live switch turned on. Then the usual publish, only when you say
   "publish". Each musician then taps **Turn on alerts** once.
5. **Later, at paid launch:**
   - move the sender into Firebase (A);
   - add timed reminders (REMINDER-NEEDS-OPEN-APP);
   - keep OneSignal or switch to Google's own sender (FCM). That choice is made then, on price and reliability.

## What I'm not sure of yet

- How each phone brand sounds and shows the alert. That needs your Galaxy and an iPhone.
- OneSignal's free-plan tag limit (step 1 checks it).
- Prices are from the providers' own pages on Dec 16, 2026, not from an account:
  - [Firebase pricing](https://firebase.google.com/pricing)
  - [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits)
  - [OneSignal plans](https://onesignal.com/blog/understanding-onesignals-pricing)
  - [Apple: web push on iPhone](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
