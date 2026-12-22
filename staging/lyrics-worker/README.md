# Lyrics helper: lyrics pages and tempos (Cloudflare Worker)

When a song's lyrics page isn't linked in MusicBrainz, the app's **Find details**, **Find missing details** and **Find lyrics** ask this worker. It searches Genius and answers with the song's page on genius.com only when **both the title and the artist match**. Live, demo and remix pages lose to the plain song.

It also answers **tempos (BPM)** from Deezer at `/bpm?title=…&artist=…` (BPM-DEEZER). Deezer's public API is free and needs no key, but it sends no CORS headers, so a phone's browser can't ask it directly. The worker takes the best matching studio track (title and artist must match; live, remix and remaster versions come last), skips tracks whose tempo Deezer lists as 0 (unknown), and leaves the tempo blank when two equally good matches disagree. Titles copied from a video ("Since U Been Gone ( 4K | 60 Fps )") are searched without the video's words, and when Deezer's strict search finds nothing its plain search is tried (BPM-SEARCH); up to 5 matching tracks are checked. The app fills only a blank BPM: a tempo the band typed is never replaced.

- **The Genius key stays here.** It never reaches a phone. Genius also refuses requests made straight from web pages, which is why the app can't ask Genius itself.
- **Only people signed in to the app** (the projects you list) can use it. Requests from other websites are refused.
- **It returns a link, never lyrics text.** The band opens the page on Genius.
- Same sign-in and website checks for `/bpm`. It needs no Genius token.
- Tests: `node --test staging/lyrics-worker/worker.test.mjs` (Genius and Deezer are answered by the tests in their own formats).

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

## Updating the worker (adds tempos from Deezer)

A worker set up before December 8, 2026 answers lyrics only. To add tempos, paste the new `worker.mjs` over the old code in the Cloudflare dashboard: the step list for Rich is `docs/audit/2026-11-29-app-audit/LYRICS-HELPER-BPM-DEPLOY.md`. Nothing else changes: the same address, variables and secret. Until it is updated, the app says "Tempo lookup not set up" in the BPM row and fills nothing.

## Per-account limit (Dec 22; optional KV, free)

Each signed-in account gets up to 400 lookups an hour; past that the helper answers "busy" and the app says to try again
later. To make the count hold across Cloudflare's copies of the worker, give it a KV store (free):
Workers & Pages → KV → **Create namespace** named `oot-lyrics-rate`; then the `oot-lyrics` worker → Settings →
Bindings → Add → **KV namespace**, variable name `RATE`, pick `oot-lyrics-rate`, Deploy. Without it the limit still
applies, per copy of the worker.
