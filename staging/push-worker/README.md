# Band phone-alert sender (Cloudflare Worker)

This turns band events into real lock-screen alerts:
- **Save and tell** (a gig change or cancel)
- a rehearsal **Nudge**, a re-proposal and the automatic reminders
- a new rehearsal proposal and a confirmed rehearsal
- a new song suggestion and its vote reminders

**How it works.** The app sends one request per event. The request names only the event (for example `{ kind: 'gig-change', bandId, changeId }`) and is signed with the sender's sign-in. The worker then:
1. **Reads the event from Firestore as the sender.** It uses their own token, so the band's security rules decide what it can see. It checks that the sender may announce this event and that the event is recent (15 minutes).
2. **Decides who gets the alert.** It uses the event's own recipients and re-checks them against the roster. Only active members count: never the sender, a sample mate, a removed member, or someone who already answered. Each person is addressed by their **account uid**.
3. **Writes the words itself, from the document.** Nobody can put their own text on a bandmate's lock screen.
4. **Applies each person's own alert settings.** Their phone stores them privately in one OneSignal tag for all their bands (`oot`, overflowing into `oot2`; the free plan may allow only two tags a person): which kinds they want, quiet hours, and On stage.
5. **Sends each alert once per event per person.** OneSignal's idempotency key comes from the event's id. Each sender is also limited to 60 alerts an hour.

**What it announces** (`kind`): `gig-change` (Save and tell; cancels too), `setlist-published`, `event-added` (a new gig or rehearsal), `rehearsal-confirmed`, `proposal-posted`, `offer-posted` (a gig offer: each bandmate it asks), `reminder` (Nudge and automatic; rehearsal proposals, song suggestions and gig offers), `suggestion-posted`, `announcement-posted`, `chat-posted`, `dm-posted`, `pay-marked`, and `feedback-posted` (a Send feedback report, to the team's account uids in `FEEDBACK_ALERT_UIDS`, a plain variable; their band alert settings don't apply). Only `gig-change` gets through quiet hours and On stage (ALERTS-PLAN.md).

It answers `{ sent, unavailable, muted, skipped }`. The leader sees "📱 alert sent", "in the app only (no phone alerts)" or "in the app only (their alert settings)" for each person.

**Safety switches.** A worker refuses the live Firebase project (`outoftimeband-27c19`) and the live OneSignal app unless the second production switch `ALLOW_LIVE` is set. So a staging worker pointed at production by mistake still sends nothing.

Tests:
- `node --test staging/push-worker/worker.test.mjs`
- The browser tests `phonecal` and `roster` run this same code against the local emulators, through `workspace-proof/browser/push-sender.mjs`.

---

## A. Staging setup (Rich: about 15 minutes, all free)
1. **OneSignal staging app**: onesignal.com → New App → "OOT Staging" → Web → Typical Site.
   - Site URL: your staging address, e.g. `https://<staging-id>.web.app`.
   - Keep the defaults and save.
   - Note the **App ID**, which is public.
   - The **REST API Key** (Settings → Keys & IDs) is secret. It goes only into step 2's secret field.
2. **Cloudflare Worker, automatic (the usual way).** The staging deploy in `.github/workflows/staging-checks.yml` puts this worker on Cloudflare as `oot-staging-push` and writes `staging/push.json`, once these are set in GitHub (repository Settings → Secrets and variables → Actions):
   - secret `CLOUDFLARE_API_TOKEN`: a Cloudflare API token from the "Edit Cloudflare Workers" template;
   - secret `CLOUDFLARE_ACCOUNT_ID`: the Account ID on the Cloudflare Workers & Pages overview;
   - variable `STAGING_ONESIGNAL_APP_ID`: the staging App ID (public);
   - optional variable `STAGING_PUSH_URL` if the worker's address isn't `https://oot-staging-push.rich-escarcega.workers.dev`.
   After the first deploy, Rich types `ONESIGNAL_REST_KEY` into Cloudflare (Workers & Pages → `oot-staging-push` → Settings → Variables and Secrets → Add → type **Secret**). Deploys keep it. It never goes in GitHub or chat.

   **By hand instead:** Deploy it with wrangler from a computer with Node. The worker imports three shared app files (`js/oot-gig-change.js`, `js/oot-rehearsal.js`, `js/oot-suggestions.js`), and wrangler bundles them in; the dashboard's code editor can't.
   1. `cd staging/push-worker && cp wrangler.toml.example wrangler.toml`, then fill in the three plain values.
   2. `npx wrangler login`, then `npx wrangler deploy`.
   3. `npx wrangler secret put ONESIGNAL_REST_KEY`, then type or paste the REST API key at its prompt yourself.

   Or set the values in the dashboard after the first deploy (Workers & Pages → `oot-staging-push`):
   - Settings → **Variables and Secrets**. Add these as plain variables:
     - `FIREBASE_PROJECT_ID` = the staging project id
     - `ONESIGNAL_APP_ID` = the staging App ID
     - `ALLOWED_ORIGIN` = `https://<staging-id>.web.app`
   - `ONESIGNAL_REST_KEY` as a **Secret** (if you didn't use `wrangler secret put`).
   - Optional: create a KV namespace (Workers & Pages → KV, free) and bind it as `RATE`. This makes the hourly limit exact. Without it, the limit is kept per worker instance.
   - Note the worker URL: `https://oot-staging-push.<you>.workers.dev`.
3. **staging/push.json** (not secret):
   ```json
   { "oneSignalAppId": "<staging App ID>", "bandPushUrl": "https://oot-staging-push.<you>.workers.dev" }
   ```
   Then build and deploy staging as usual (`staging/deploy.sh`).
4. **Each phone**: open staging. The app offers **"Get band alerts on this phone?"** once; tap **Turn on alerts**, then **Allow**. If you missed the offer: Home ⋮ → **My notifications** → **Phone alerts on this phone** → **Turn on**.
   - **Galaxy / Android:** Chrome is fine. An installed app (Add to Home screen) also works.
   - **iPhone:** add the app to the Home Screen first and open it from the icon (iOS 16.4 or later). Safari tabs can't get alerts.

## B. Production
**The usual way (Dec 25): [production/LIVE-ALERTS-SETUP.md](../../production/LIVE-ALERTS-SETUP.md).** The publish
workflow's `relay` action deploys this worker as `oot-push-live` with the values below; Rich types the REST key into
Cloudflare; the live-app variable `LIVE_PUSH_URL` is the live switch that the next publish reads
(`production/build-live.mjs` → `window.OOT_BAND_PUSH`). The manual steps below remain as a fallback.
1. **A second worker for production**, `oot-band-push`. Same code, same steps as A2 (`npx wrangler deploy --env production`, then `npx wrangler secret put ONESIGNAL_REST_KEY --env production`), with these values:
   - `FIREBASE_PROJECT_ID` = `outoftimeband-27c19`
   - `ALLOW_LIVE` = `outoftimeband-27c19` (the explicit production switch; without it the worker refuses)
   - `ONESIGNAL_APP_ID` = the live OneSignal app's id (the one already in the app: `e06e94e9-…`)
   - `ALLOWED_ORIGIN` = the live app's address, e.g. `https://richescarcega-crypto.github.io` (scheme and host only, no path)
   - `APP_URL` = the live app's full address, `https://richescarcega-crypto.github.io/outoftimeband/`, so a tapped alert opens inside the app (it must start with `ALLOWED_ORIGIN`; anything else is ignored)
   - `ONESIGNAL_REST_KEY` = the **live** app's REST API key, as a **Secret**. Rich enters it in the Cloudflare dashboard (or with `npx wrangler secret put`), never in chat or in a file.
   - Optional `RATE` KV binding, as in A2.
2. **Point the live app at it.** The production build adds one line after the OneSignal script:
   `<script>window.OOT_BAND_PUSH = { url: 'https://oot-band-push.<you>.workers.dev', appId: 'e06e94e9-…' };</script>`
   Both values are public. No key goes in the app.
3. **Turn off the original app's old worker** if it is still running (CHECKLIST PUSH-2). The new worker replaces it.
4. **Check on one real phone** (section C, items 1–4) before telling the band.

Costs: Cloudflare Workers free tier (100,000 requests a day), Workers KV free tier, and OneSignal's free web push. The Firebase Spark plan is unchanged: the worker reads Firestore with each sender's own sign-in, with no service account.

## C. Real-device checklist (what counts as verified)
Each item needs a real phone, not the emulator. Record the phone, OS version, browser or installed app, and the result.
1. **Turn on:** the one-time offer (or My notifications) → Allow → the status reads **On**.
2. **Gig change:** the leader moves a gig and taps Save and tell. The locked phone shows "<Band>: <Gig> changed" with the change. Tapping it opens **that gig in that band** with **Got it**, even when the phone was on another band.
3. **Leader's view:** the gig's status shows **📱 alert sent** for that person, and "in the app only (no phone alerts)" for someone who never turned alerts on.
4. **Nudge:** a rehearsal Nudge reaches only the people who haven't answered. Tapping it opens that proposal's vote.
5. **New proposal:** "<Band>: <Name> proposed a rehearsal" reaches everyone asked, except the proposer.
6. **Confirmed:** "<Band>: rehearsal confirmed" opens that rehearsal on the Calendar.
7. **Song suggestion:** "<Band>: <Name> suggested a song" opens Song suggestions with it highlighted. Its vote reminders open the same.
8. **Settings respected:**
   - In My notifications, set **Direct messages** to **Quietly** (reminders, nudges, new proposals and suggestions count as direct), then Nudge that person: no alert, and the leader sees "their alert settings".
   - Set quiet hours covering now: a nudge waits silently. A gig change still arrives (schedule changes ignore quiet hours and On stage).
9. **Once only:** tap Nudge twice within a minute, or reload and repeat. The phone gets one alert per reminder.
10. **Removed member:** remove someone, then Save and tell. Their phone gets nothing.
11. **iPhone:** repeat 1 and 2 on an iPhone with the app on the Home Screen.

## D. What can't be guaranteed (tell the band plainly)
- **Alerts turned off on the phone:** if someone blocks notifications for the app, or for the browser in the phone's settings, nothing reaches the lock screen. The app shows it, and the leader sees "in the app only".
- **iPhone not on the Home Screen, or older than iOS 16.4:** Apple allows web alerts only to an app added to the Home Screen and opened from its icon, on iOS 16.4 or later. A Safari tab gets nothing.
- **Phone off, offline, Battery Saver or Focus / Do Not Disturb:** the alert waits, or arrives silently, under the phone's own rules.
- **Browser data cleared or app removed:** the phone's subscription goes with it, so alerts stop until they turn them on again.
- **OneSignal's own limits and delivery:** OneSignal and Apple or Google deliver the alert; "sent" means OneSignal accepted it, not that the person saw it. The free plan's limits and any outage at OneSignal, Apple or Google are outside the app.
- **Reminders while nobody has the app open:** automatic reminders are written when a bandmate's app is open (or by the reminder account, once Rich sets it up; see `staging/reminder-bot/README.md`). Until then they can be late.
- **Every alert is also in the app.** Needs my attention, the 🔔 and the red dots carry every change whether or not a phone was alerted.
