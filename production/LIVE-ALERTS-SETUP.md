# Turn on phone alerts for the live band (alerts step 4)

**What this does.** Today the live app sends **no phone alerts at all**. The original app's alert sender (`oot-push`)
was switched off on Dec 8, and the new alert relay runs only on staging. After these steps, bandmates' locked phones
get alerts for: a gig changed or canceled (Save and tell), a new gig or rehearsal, a rehearsal proposal, its reminders
and Nudge, a confirmed rehearsal, song suggestions and their vote reminders, announcements, band chat, direct
messages, a published setlist, and "you were paid".

**Not yet: gig offers.** The relay has no gig-offer alert yet, so an offer and its 12-hour and next-day reminders still
show only in the app (CHECKLIST GIG-OFFER-PUSH). Claude is adding it; it goes live with a later publish.

**Time:** about 15 minutes at a computer. **Cost:** free (Cloudflare and OneSignal free plans).
**Your keys stay yours:** you type the OneSignal key into Cloudflare yourself. It never goes in chat, GitHub or the repo.

**Which OneSignal app:** the one the live address already uses, **"Out of Time App"** (App ID
`e06e94e9-9159-4218-a2e0-50a9ea8d9138`, public: it is in the page). Reusing it means phones that already allowed
alerts in the original app keep them: the next time they open the app signed in, it moves their sign-up to their
account by itself. A new OneSignal app would make every musician allow alerts again.

---

## Step 1. OneSignal: check the live app, then make a key (5 minutes)

1. Open **https://dashboard.onesignal.com/apps/e06e94e9-9159-4218-a2e0-50a9ea8d9138/settings** and sign in.
   (If the link doesn't open the app: onesignal.com → Log in → pick **Out of Time App**.)
2. **Check, don't change, the site.** Settings → **Push & In-App** → **Web**:
   - Site URL should read `https://richescarcega-crypto.github.io`. Leave it as it is.
   - **Permission Prompt Setup:** no prompt should be set to **Auto-prompt**. The app asks with its own "Turn on
     alerts" button. If one says Auto-prompt, switch it off and tap **Save**.
   - **Welcome Notification:** off. If it's on, switch it off and tap **Save**.
   - Don't change anything else here (the service worker settings keep existing phones signed up).
3. Make the key: Settings → **Keys & IDs** → **Add Key** (or **+ Create API key**).
   - Name: `GigLine live relay`. Tap **Create**.
   - OneSignal shows the key **once**. Tap **Copy**. Keep this tab open until step 3.
   - Don't paste it anywhere except the Cloudflare box in step 3.

## Step 2. Tell Claude "put the live relay up"

Claude asks GitHub to put the relay on Cloudflare as **`oot-push-live`** (the "relay" action of the publish
workflow). This does **not** change the app: no phone sees anything yet.

- **If GitHub says** "The live-app environment can't see CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID": the
  Cloudflare token you made for staging is stored for staging only. Make one more (2 minutes):
  1. Open **https://dash.cloudflare.com/profile/api-tokens** → **Create Token** → **Edit Cloudflare Workers** →
     **Use template**.
  2. Account Resources: your account. Zone Resources: **All zones** is fine (the relay uses none). TTL: one year.
     Name it `GigLine live relay`. **Continue to summary** → **Create Token** → **Copy**.
  3. Open **https://github.com/richescarcega-crypto/outoftimeband/settings/environments** → **live-app** →
     **Add environment secret**. Name `CLOUDFLARE_API_TOKEN`, paste the token, **Add secret**.
  4. Same page → **Add environment secret** again. Name `CLOUDFLARE_ACCOUNT_ID`. The value is the **Account ID** on
     **https://dash.cloudflare.com/?to=/:account/workers-and-pages** (right-hand side, "Account ID" → copy).
  5. Tell Claude "done"; Claude runs step 2 again.

## Step 3. Cloudflare: type the OneSignal key into the relay (3 minutes)

1. Open **https://dash.cloudflare.com/?to=/:account/workers/services/view/oot-push-live/production/settings**
   (or dash.cloudflare.com → **Workers & Pages** → **oot-push-live** → **Settings**).
2. Under **Variables and Secrets**, tap **+ Add**.
3. Type: **Secret**. Variable name: `ONESIGNAL_REST_KEY`. Value: paste the key from step 1.
4. Tap **Deploy** (or **Save**).
5. Leave the other variables as they are. Claude's deploy set them; all are public.
6. Close the OneSignal tab. The key now lives only in OneSignal and in this Cloudflare box.

## Step 4. Tell Claude "check the relay"

Claude runs the relay check. It answers **Ready** when the relay has its settings and the key. It never reads the
key; it only sees whether the relay refuses an unsigned request for the right reason.

## Step 5. GitHub: turn the live switch on (1 minute)

1. Open **https://github.com/richescarcega-crypto/outoftimeband/settings/environments** → **live-app**.
2. Under **Environment variables**, tap **Add environment variable**.
3. Name `LIVE_PUSH_URL`. Value: the address the check printed, normally
   `https://oot-push-live.rich-escarcega.workers.dev`. Tap **Add variable**.
4. Optional, for Send feedback alerts on your phone: add `LIVE_FEEDBACK_ALERT_UIDS` with your live account's id
   (Claude can tell you where to find it). Then Claude runs step 2 once more.

Nothing changes for the band yet: the switch is read at the next publish.

## Step 6. "Publish"

The next publish builds the app with alerts on. Claude tells you what else that publish brings, as usual.

## Step 7. Check on real phones (10 minutes, the day of the publish)

1. **Your phone:** open the app. Android: it offers "Get band alerts on this phone?" once → **Turn on alerts** →
   **Allow**. If you missed it: Home ⋮ → **My notifications** → **Phone alerts on this phone** → **Turn on**.
   **iPhone:** add the app to the Home Screen first and open it from that icon (iOS 16.4 or later).
2. Lock your phone. Ask a bandmate to send a band chat message. The alert should arrive. Tap it: it opens Band chat.
3. From your computer, change a gig's time and tap **Save and tell**. A bandmate with alerts on gets
   "<band>: <gig> changed". Your status list shows "📱 alert sent" for them.
4. Tell the band: each musician taps **Turn on alerts** once on each phone. Phones that allowed alerts in the old app
   usually need nothing.

## If something goes wrong

- **Turn alerts off again:** delete the `LIVE_PUSH_URL` variable (step 5) and publish; or, at once, Cloudflare →
  oot-push-live → Settings → Domains & Routes → turn off **workers.dev**. The app then says the phone alert
  didn't go out; everything still shows in the app.
- **A key was pasted somewhere it shouldn't be:** OneSignal → Keys & IDs → delete that key, make a new one, and do
  step 3 again.
