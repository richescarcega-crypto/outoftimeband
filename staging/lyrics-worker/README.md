# Lyrics-page finder (Cloudflare Worker)

When a song's lyrics page isn't linked in MusicBrainz, the app's **Find details** and **Find missing details** ask this worker. It searches Genius and answers with the song's page on genius.com only when **both the title and the artist match**. Live, demo and remix pages lose to the plain song.

- **The Genius key stays here.** It never reaches a phone. Genius also refuses requests made straight from web pages, which is why the app can't ask Genius itself.
- **Only people signed in to the app** (the projects you list) can use it. Requests from other websites are refused.
- **It returns a link, never lyrics text.** The band opens the page on Genius.
- Tests: `node --test staging/lyrics-worker/worker.test.mjs`.

## One-time setup (Rich: about 10 minutes, free)

1. **Genius key:**
   - Go to genius.com/api-clients and sign in, or sign up.
   - Choose **New API Client**. Use App name `Out of Time` and App website URL `https://oot-staging.web.app`.
   - Save, then tap **Generate Access Token** and copy the **Client Access Token**.
   - Paste it only into step 2's secret box, never into a chat.
2. **Cloudflare Worker** (free):
   - Go to dash.cloudflare.com → Workers & Pages → Create → **Hello World** worker.
   - Name it `oot-lyrics` and tap Deploy, then **Edit code**. Replace the code with `staging/lyrics-worker/worker.mjs`, then Deploy.
   - Under Settings → **Variables and Secrets**, add two plain variables:
     - `FIREBASE_PROJECT_IDS` = `oot-staging` (later, for the live app: `oot-staging,outoftimeband-27c19`)
     - `ALLOWED_ORIGINS` = `https://oot-staging.web.app` (later, add the live address after a comma)
   - Add `GENIUS_TOKEN` as a **Secret** and paste the Client Access Token.
   - Note the worker's address, for example `https://oot-lyrics.<you>.workers.dev`.
3. **GitHub:**
   - Go to the repository → Settings → Environments → **staging** → Environment variables → Add variable.
   - Name it `STAGING_LYRICS_URL` and give it the worker's address as its value. It isn't secret.
   - The next staging deploy turns it on.

Without steps 1–3, nothing changes: lyrics pages still come from MusicBrainz, and Find says when none is linked.
