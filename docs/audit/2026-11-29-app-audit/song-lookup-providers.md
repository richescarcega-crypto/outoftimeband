# Song lookup: providers, keys, costs and limits (LOOK-1)

Prepared 2026-12-06 for Rich's decision. Nothing here is turned on in the live app. The project stays on the free Spark
plan: every provider below is free, is called straight from the musician's phone, and needs no server or Cloud Function.

## Why the published app says "Search isn't set up yet"

The live build is made by `production/build-live.mjs`. It writes a YouTube key into the page only when the gitignored file
`production/youtube.json` exists on the PC that builds it. That file has never been made, so the page has no
`window.OOT_YT_SEARCH_KEY` and Find says search isn't set up. Nothing is broken.

**Works today with no key:** pasting a YouTube link into Find or Suggest a Song. The video's title and channel come from
YouTube's oEmbed, which needs no key, and fill in the song and artist.

**Needs the YouTube key:** typed searches (three versions), the runtime beside each version, the runtime under Duration,
Find missing times in a setlist, and the video runtime in Find missing details.

## What each provider gives, and what it costs

| Provider | Gives | Key | Cost | Limit | Used per action |
|---|---|---|---|---|---|
| YouTube Data API v3 | Up to three versions to choose from; each video's runtime | Yes, a Google Cloud API key, limited to the app's address and to this one API | Free (no billing account needed) | 10,000 units a day for the whole project, reset at midnight Pacific time. A search costs **100**, so about **100 searches a day across all bands**. A runtime lookup costs **1** (up to 50 videos at once). | Find: 1 search + 1 runtime request. Find missing details (bulk): no search; 1 runtime request per song. |
| MusicBrainz | Title, artist, length for setlists (the matching studio recording), and a lyrics page only when MusicBrainz links one to the song | None | Free; the core data is public domain (CC0) | About 1 request a second from each phone (the app waits its turn). Busy periods answer "try again in a minute". | 2–3 requests per song (recording search, its work, the work's links): about 3.5 seconds a song. |
| GetSongBPM | BPM of the recording | Yes, free, by signing up | Free, on condition that the app links back to getsongbpm.com wherever the tempo is used (the lookup panel and Find missing details show "Tempo data from GetSongBPM") | 3,000 requests an hour | 1 per song |
| Deezer (since Dec 8, BPM-DEEZER) | BPM of the recording (0 means unknown) | None | Free public API; credited (linked) wherever the tempo is shown | Deezer allows about 50 requests per 5 seconds; the helper makes 2–4 per song | 1 request from the phone to the lyrics helper, which asks Deezer (Deezer sends no CORS headers, so the phone can't). Replaces GetSongBPM, whose key never arrived; GetSongBPM is used only if a build has its key and no helper. |

**Bulk:** Find missing details checks up to 25 songs per run (about 1½ minutes), starting from the songs' saved links. It
never searches YouTube, so a run of 25 songs costs about 25 of the 10,000 YouTube units, 25 GetSongBPM requests and
about 75 MusicBrainz requests spread over 1½ minutes.

**Genius, through a helper (Dec 8):** its API blocks requests from web pages and its token must stay secret, so the app asks
the band's lyrics helper ([staging/lyrics-worker](../../../staging/lyrics-worker/README.md)), which holds the token, checks the sign-in and
returns a genius.com page only when title and artist match. It's asked only when MusicBrainz links no page.
**Not used:** Spotify's tempo data (closed to new apps since November 2024); AcousticBrainz (shut down).

## What leaves the phone

Only the song's title and artist and the chosen video's id. No names, emails, band data or setlists are sent. Each
provider sees the phone's internet address, as with any website.

## Not yet confirmed (this environment can't reach these hosts)

These come from the providers' published documentation, not from a test against the real services:
- **GetSongBPM from a web page:** whether it accepts requests from a browser (CORS). If it doesn't, BPM shows "BPM lookup
  no connection" and the band types it, as now. Checked first on staging.
- **MusicBrainz from a web page:** it normally answers browsers. It asks apps to identify themselves, which browsers
  can't do; if it ever refuses, the length and lyrics show as not found and the video's runtime is offered instead.
- **Real answers for real songs:** the walkthrough (LOOK1) uses made-up answers in each provider's format. The first
  staging check should be "Walk Like an Egyptian", "Manic Monday" and one of the band's own songs.

## Keys and the risk each one carries

- **YouTube key:** visible in the page, like every browser key. Limited in Google Cloud to the app's address and to the
  YouTube Data API, so a copied key can't be used from another site or for another Google service. The worst case is
  someone using up the day's search allowance.
- **GetSongBPM key:** visible in the page and **can't be limited to the app's address** (CHECKLIST LOOK-2). A copied key
  could use up the hour's 3,000 requests; BPM lookups would then pause until the hour ends. Remedy: a new key and a
  publish.

## Steps for Rich (when you choose to turn it on)

Staging first, then live, each with your approval:
1. **YouTube key** (Google Cloud console, project `out-of-time-k9yi`): APIs & Services → Library → *YouTube Data API v3* →
   Enable. Credentials → Create credentials → API key → Edit: *Application restrictions* = Websites, add the staging
   address and `https://richescarcega-crypto.github.io/*`; *API restrictions* = YouTube Data API v3. Do not add a billing
   account. Save it as `staging\youtube.json` and `production\youtube.json`: `{ "searchKey": "…" }` (gitignored).
2. **GetSongBPM key (optional):** sign up at getsongbpm.com/api with your email, then save it as `staging\bpm.json` and
   `production\bpm.json`: `{ "apiKey": "…" }` (gitignored). Without it, BPM is left for the band to type and everything
   else works.
3. **Suggestions rules (live database change, needs your approval):** suggestions may now carry `dur`, `bpm`, `lyrics`,
   `ytLen` and `src`, each checked (R20.5). Deploy them before or with the app publish. If the app goes first, a
   suggestion is still sent, but without its details (the app retries without them), so reviewers would see only the
   recording.
4. **Publish** the app as usual.

MusicBrainz needs no step.
