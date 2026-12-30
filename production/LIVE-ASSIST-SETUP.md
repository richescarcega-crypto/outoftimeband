# Put the band assistant in the live app (ASSIST-P4)

**What this does.** Today the live app has **no Assistant**: Home ⋮ → Assistant ("say what's happening; it fills in
the form") exists on staging only. After these steps, the live app shows it, through its own Cloudflare worker
(`oot-assist-live`) that answers only the live page (https://richescarcega-crypto.github.io) and reads only the live
project (outoftimeband-27c19).

**Where the gates stand (Dec 26).** Rich decided on Dec 26: "Just load it to the live app" (REQUESTS-LOG.md), as a
watched soak (CHECKLIST ASSIST-LIVE-SOAK).
1. Staging try-outs (staging/assist-worker/DEPLOY-GUIDE.md, section C): Rich's call.
2. The blind test (docs/audit/2026-11-29-app-audit/ASSIST-BLIND-TEST.md, "Before the live app"): **not met**. gpt-oss-120b
   scored 16/20 on set D with 2 invented values. Rich's decision overrides this gate, so the live build turns the
   confirm card on ("Here's what I understood": the form and every value, before anything is filled;
   `window.OOT_ASSIST_CONFIRM = true`, set by production/build-live.mjs whenever production/assist.json is present).
3. The privacy-policy line: **approved by Rich on Dec 26** ("Yes"). It is in the app's Privacy page (js/oot-legal.js,
   sections 2 and 4) and shows only in builds that include the Assistant, so it goes live in the same publish.
4. These steps.

**Time:** about 10 minutes at a computer. **Cost:** free. The worker uses Cloudflare Workers AI through a *binding*
on your account, so there is no AI key to buy or store. **Nothing secret goes in the repo, chat or the app:** the
Cloudflare token and account ID live only in GitHub's live-app secrets (step 1 of the alerts setup already put them
there, if you did it).

---

## Step 1. Check GitHub has the Cloudflare token for the live app (1 minute)

If you already did production/LIVE-ALERTS-SETUP.md step 2 (the live alert relay), skip this: the same two secrets
work.

Otherwise:
1. Open **https://dash.cloudflare.com/profile/api-tokens** → **Create Token** → **Edit Cloudflare Workers** →
   **Use template**.
2. Account Resources: your account. Zone Resources: **All zones** is fine. TTL: one year.
   Name it `GigLine live workers`. **Continue to summary** → **Create Token** → **Copy**.
3. Open **https://github.com/richescarcega-crypto/outoftimeband/settings/environments** → **live-app** →
   **Add environment secret**. Name `CLOUDFLARE_API_TOKEN`, paste the token, **Add secret**.
4. Same page → **Add environment secret** again. Name `CLOUDFLARE_ACCOUNT_ID`. The value is the **Account ID** on
   **https://dash.cloudflare.com/?to=/:account/workers-and-pages** (right-hand side, "Account ID" → copy).

## Step 2. Tell Claude "put the live assistant up"

Claude asks GitHub to put the worker on Cloudflare as **`oot-assist-live`** (the "assist" action of the publish
workflow, .github/workflows/publish-live.yml). It runs the worker's tests first. This does **not** change the app: no
phone sees anything yet.

What it sets on the worker (all public): the live project, the second switch `ALLOW_LIVE` (without it the worker
refuses the live project), the live page as the only allowed origin, the AI model (gpt-oss-120b, the best blind-test
scorer, asked to reason at low effort; the `LIVE_ASSIST_MODEL` live-app variable overrides it), and the daily limits:
25 uses a person, 60 a band, 250 in all, and 6,000 Neurons (`NEURONS_DAY`, of the free 10,000). At about 100 Neurons a
use on gpt-oss, the Neuron cap usually comes first, at about 60–90 uses a day.

Then it checks, using no AI: a request from the live page must be asked to sign in (401), and one from the staging
page must be refused (403), and both answers must come from the commit it just put up (each answer names its commit in an
`X-Build` header the app never reads). It tries for a minute and the job fails if that isn't so. It prints **Ready** and the address, normally
`https://oot-assist-live.rich-escarcega.workers.dev`.

- **If GitHub says** "The live-app environment can't see CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID": do step 1,
  tell Claude "done", and Claude runs step 2 again.
- **If the token can't deploy Workers AI**: the "Edit Cloudflare Workers" template normally includes it. If the deploy
  says the AI binding isn't allowed, edit the token (My Profile → API Tokens → the token → Edit), add one row
  **Account · Workers AI · Read**, save, and ask again.

## Step 3. Check it in Cloudflare (2 minutes, optional)

Open **https://dash.cloudflare.com/?to=/:account/workers/services/view/oot-assist-live/production/settings**:
- **Bindings:** one, `AI` (Workers AI).
- **Variables:** `FIREBASE_PROJECT_ID` and `ALLOW_LIVE` both `outoftimeband-27c19`, `ALLOWED_ORIGIN`
  `https://richescarcega-crypto.github.io`, `ASSIST_MODE` `ai`. Leave them as they are.
- Nothing to type in: the worker needs no secret.

## Step 4. GitHub: turn the live switch on (1 minute)

1. Open **https://github.com/richescarcega-crypto/outoftimeband/settings/environments** → **live-app**.
2. Under **Environment variables**, tap **Add environment variable**.
3. Name `LIVE_ASSIST_URL`. Value: the address step 2 printed, e.g.
   `https://oot-assist-live.rich-escarcega.workers.dev`. Tap **Add variable**.

The publish refuses any other address (it must be `https://oot-assist-live.<you>.workers.dev`), so the staging worker
can never be pointed at the live app by mistake. Nothing changes for the band yet: the switch is read at the next
publish.

## Step 5. "Publish"

The next publish builds the app with the Assistant (production/assist.json → Home ⋮ → Assistant). Claude tells you
what else that publish brings, as usual, and the Privacy page line goes in the same publish.

## Step 6. Check on your phone (5 minutes, the day of the publish)

1. Open the live app, in your band. Home ⋮ → **Assistant**.
2. Say or type: "Maple Hall wants us the 15th, load in at 6, play 9 to midnight, 900 dollars." Tap **Fill the form**.
3. The Gig offer form opens with the date, venue, times and fee filled and marked in gold. Close it without sending
   (or send it to the band if it's real).
4. Cloudflare → Workers & Pages → `oot-assist-live` → **Logs**: one line per use (role, form, how many fields; never
   the words). **Workers AI → Usage**: the Neurons used today.

## When the free allowance runs out

- The free allowance is **10,000 Neurons a day** (resets at midnight UTC, about 4–5 PM in California), shared by
  every worker and test on the Cloudflare account. The live worker stops itself at **6,000 Neurons a day**
  (`NEURONS_DAY`), counted from each answer's token use at the model's price, before Cloudflare does; staging keeps
  2,000 and the blind tests the rest. That is about 60–90 uses a day on gpt-oss-120b at low reasoning (about 100 on Llama 3.3 70B)
  (measured Dec 25: about 55 and up to 100 Neurons a use).
- On the Workers **Free** plan, Cloudflare refuses further AI requests until the next day. Nothing is billed.
  (Checked Dec 25 in Cloudflare's docs source, workers-ai/platform/pricing.mdx: past the limit requests fail with an
  error; on Workers Free nothing is billed. data-usage.mdx: prompts and answers are not kept after the request, apart
  from limited safety and legal exceptions, and are not used for training.)
- **What a musician sees:** the form still opens, filled from the phone's own quick-fill, with one line: "The
  assistant has used up today's free allowance, so I filled what I could from your words. Check the form before you
  send it." Same for their own limit (25 a day) or their band's (60 a day). Never a broken form. (Proved by the
  browser story AI5 with the worker's quota switch; the real Cloudflare refusal is read the same way.)
- If the beta outgrows it, the choices are the Workers Paid plan (about $5 a month, your yes needed) or the 8B model
  (about 5 times as many uses a day). See docs/audit/2026-11-29-app-audit/ASSIST-REAL-MODEL.md section 5. **Check both
  figures on Cloudflare's Workers AI pricing page before relying on them**; they were read on Dec 24.

## Turning it off

- **Next publish:** delete the `LIVE_ASSIST_URL` variable (step 4) and publish. The Assistant item disappears.
- **At once:** Cloudflare → `oot-assist-live` → Settings → Domains & Routes → turn off **workers.dev**. The app keeps
  the item, fills forms from the phone's quick-fill and says the assistant isn't reachable.
- **Pause the AI only:** Cloudflare → `oot-assist-live` → Settings → Variables → `ASSIST_MODE` = `stub` → Deploy.
