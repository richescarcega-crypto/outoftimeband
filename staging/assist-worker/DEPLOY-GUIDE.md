# Band assistant worker: deploy guide (staging only)

This worker reads what a musician typed or said into the Assistant box and returns which form to open and what to fill
in. It never sends anything to the band: the person's own tap on the form's button does that. It is for the **staging
app only** (https://oot-staging.web.app). It refuses the live Firebase project outright.

**Cost: free.** It uses Cloudflare Workers AI through a *binding* on your own Cloudflare account, so there is no AI
provider key to buy or store. The free allowance is 10,000 "Neurons" a day (roughly 100–200 Assistant uses, depending
on message length). When it runs out, Cloudflare refuses further AI calls until the next day (UTC). Nothing is billed
on the Workers Free plan. The app then tells the person "the assistant has used up today's free allowance" and still
fills the form from the phone's own quick-fill.

What reaches Cloudflare: the person's words, **after** the phone has removed phone numbers, emails, birthdays and
payment handles (Venmo/Zelle/PayPal/Cash App names), plus the band's saved venue names and today's date. Nothing else.

---

## A. Deploy the worker (about 10 minutes, once)

You need: your Cloudflare account (the one that already runs `oot-staging-push`), and a computer with Node.js.

1. Open a terminal in this folder: `staging/assist-worker`.
2. Copy the settings file: `cp wrangler.toml.example wrangler.toml` (it is not committed; nothing in it is secret).
3. Sign in to Cloudflare from the terminal: `npx wrangler login` (a browser window opens; approve it).
4. **First try, no AI (optional but recommended):** in `wrangler.toml` set `ASSIST_MODE = "stub"`, then run
   `npx wrangler deploy`. The address it prints looks like `https://oot-staging-assist.<your-subdomain>.workers.dev`
   (for you, probably `https://oot-staging-assist.rich-escarcega.workers.dev`). In stub mode the worker answers from the
   rules only, so you can check the whole path (sign-in, band, role) without using any AI allowance.
5. **Turn the AI on:** set `ASSIST_MODE = "ai"` in `wrangler.toml` and run `npx wrangler deploy` again.
   - `MODEL` is Llama 3.3 70B (fast). To try Llama 4 Scout instead, change `MODEL` to
     `@cf/meta/llama-4-scout-17b-16e-instruct` and deploy again.
   - Optional exact daily limits across Cloudflare's machines: `npx wrangler kv namespace create QUOTA`, then
     uncomment the `[[kv_namespaces]]` block in `wrangler.toml`, paste the id, and deploy again. Without it the limits
     (25 a person, 60 a band, 90 in all, per day) are counted per worker instance, which is close enough for the beta.

**Or from the dashboard instead of a terminal:** Workers & Pages → Create → Worker → name it `oot-staging-assist` →
Deploy → Edit code → paste `worker.mjs` (and the two files it imports, which is why the terminal way is easier) →
Settings → Bindings → Add → Workers AI → name `AI` → Settings → Variables: add each line of `[vars]` from
`wrangler.toml.example`.

## B. Point the staging app at it (2 minutes)

GitHub → the repository → Settings → Secrets and variables → Actions → **Variables** tab → New repository variable:
- Name: `STAGING_ASSIST_URL`
- Value: the address from step A4, e.g. `https://oot-staging-assist.rich-escarcega.workers.dev`

It is not a secret (the app shows it to the phone anyway). The next staging deploy writes it into the staging build.
Until it is set, the staging Assistant still works, filling forms from the phone's own quick-fill only, and says so.

The automatic staging deploy does **not** deploy this worker; only you do, with step A. That keeps AI changes in your
hands.

## C. Check it (5 minutes, on your phone)

1. Open https://oot-staging.web.app, in a practice band where you are the owner.
2. Home ⋮ → **Assistant**. Type or tap the keyboard's mic and say: "Maple Hall wants us the 15th, load in at 6, we play
   9 to midnight, 900 dollars."
3. Tap **Fill the form**. The New gig form opens with the date, venue and times filled and marked in gold. Nothing is
   sent until you tap **Add gig**.
4. In Cloudflare: Workers & Pages → `oot-staging-assist` → Logs shows one line per use (no message text is logged).
   Workers AI → Usage shows the Neurons used today.

## D. A token for the test set (only if you want to run the AI test set yourself)

The test set (`tools/assist-eval`) can call Workers AI directly to score the real model. It needs an API token that can
do **only** Workers AI:

1. Cloudflare dashboard → your profile icon (top right) → **My Profile** → **API Tokens** → **Create Token**.
2. At the bottom: **Create Custom Token** → Get started.
3. Token name: `oot-assist-eval`.
4. Permissions: one row: **Account** · **Workers AI** · **Read**. (Read is enough to run a model. Add nothing else.)
5. Account Resources: **Include** · your account.
6. Optional: TTL (an end date), e.g. one month.
7. Continue to summary → Create Token. Copy it once; Cloudflare won't show it again.
8. Your Account ID is on Workers & Pages → Overview (right side).

Run (from the repository folder, on your own computer; the token stays there):

```
CF_ACCOUNT_ID=<account id> CF_API_TOKEN=<token> node tools/assist-eval/run.mjs --ai --limit 60
```

The whole set (about 200 messages) uses more than one day's free allowance, so run it in parts on
different days: `--limit 60` today, `--skip 60 --limit 60` tomorrow, and so on. `node tools/assist-eval/run.mjs` with no options runs the stub (no
AI, no token) and is what the automatic tests run.

**Never paste the token into chat, GitHub or the app.** It isn't needed for the app or the worker (they use the binding).
Delete it in My Profile → API Tokens when you're done.

## E. Turning it off

- Pause: in `wrangler.toml` set `ASSIST_MODE = "stub"` and deploy (no AI used), or remove the GitHub variable
  `STAGING_ASSIST_URL` (the app goes back to the phone's quick-fill on the next staging deploy).
- Remove: Workers & Pages → `oot-staging-assist` → Settings → Delete.

## Safety built in

- Refuses the live project (`outoftimeband-27c19`) and any page other than `ALLOWED_ORIGIN`.
- Checks the person's sign-in, that they are an active member of the band they name, and their role, reading their
  membership **with their own token** (the band's security rules apply). A musician is never given a leader's form,
  even if the AI picks one; they are offered "Suggest it to the band" instead.
- Removes phone numbers, emails, birthdays and payment handles again, in case a phone didn't.
- 4,000 characters at most per message; daily limits per person, per band and in all.
- Only known fields come back, each checked; anything else the model returns is dropped. Song facts never come from the
  AI (the app looks them up itself), and questions are answered by the app from the band's own data.
