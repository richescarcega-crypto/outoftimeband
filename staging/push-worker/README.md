# Staging phone-alert sender (Cloudflare Worker)

This is the piece that turns **Save and tell** (and a rehearsal **Nudge**) into a real lock-screen alert on the staging app.

The app sends one request, signed with the sender's sign-in. The worker then:
- checks that sign-in against Firestore and the band's own rules (owner or admin for a gig change; the proposer, an owner or an admin for a nudge);
- re-checks that every recipient is still an active member, and for a nudge that they haven't already answered;
- asks OneSignal to alert those people only;
- answers with who got an alert (**sent**) and who has phone alerts off (**unavailable**). The leader sees both in the gig's status.

It never runs against the live project or the live OneSignal app; it refuses both. Tests: `node --test staging/push-worker/worker.test.mjs`.

## One-time setup (Rich: about 15 minutes, all free)
1. **OneSignal staging app** (onesignal.com → New App → "OOT Staging" → Web → Typical Site):
   - Site URL: your staging address, e.g. `https://<staging-id>.web.app`
   - Keep the defaults and save.
   - Note the **App ID** (public). The **REST API Key** (Settings → Keys & IDs) is secret: it goes only into step 2's secret prompt.
2. **Cloudflare Worker** (dash.cloudflare.com → Workers & Pages → Create → "Hello World" worker → name `oot-staging-push` → Deploy → **Edit code**):
   - Replace the code with `staging/push-worker/worker.mjs` from this repository, then Deploy.
   - Settings → **Variables and Secrets**. Add the first three as plain variables:
     - `FIREBASE_PROJECT_ID` = the staging project id
     - `ONESIGNAL_APP_ID` = the staging OneSignal App ID
     - `ALLOWED_ORIGIN` = `https://<staging-id>.web.app`
   - Add `ONESIGNAL_REST_KEY` as a **Secret**, and paste the REST API key there.
   - Note the worker URL (`https://oot-staging-push.<you>.workers.dev`).
   - *Or, from a computer with Node:* `cd staging/push-worker && cp wrangler.toml.example wrangler.toml` (fill it in), then `npx wrangler deploy` and `npx wrangler secret put ONESIGNAL_REST_KEY`.
3. **staging/push.json** (not secret):
   ```json
   { "oneSignalAppId": "<staging App ID>", "bandPushUrl": "https://oot-staging-push.<you>.workers.dev" }
   ```
   Then build and deploy staging as usual (`staging/deploy.sh`).
4. **Each phone:**
   - Open staging → Home ⋮ → **My notifications** → **Phone alerts on this phone** → **Turn on** → **Allow**.
   - **Galaxy:** Chrome is fine. An installed app (Add to Home screen) also works.
   - **iPhone:** add it to the Home Screen first and open it from the icon (iOS 16.4 or later).

## What counts as verified
An alert **arrives on a real locked phone** and, when tapped, **opens the right gig in the right band** with its **Got it**. Until then, alerts are traced and simulated only.
