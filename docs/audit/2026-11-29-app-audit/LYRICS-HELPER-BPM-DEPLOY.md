# Turn on song tempos (BPM) from Deezer — Rich's steps

> **Dec 20 (later) — paste it once more (request 337, FIND-REDESIGN step 1).** The worker gains `/song`: one call answers a song's artist, length, tempo and lyrics page (Deezer and Genius together). Until it's pasted, the app sees the old helper and uses the careful (slow) lookup, so nothing breaks. After pasting, check the first line reads "Out of Time — lyrics-page and tempo finder" and that the editor shows `GET /song` in the comments near the top.

> **Dec 20 — paste it once more (request 334).** The worker now matches Deezer's other spellings (Jumpin' Jack Flash,
> I Love Rock 'N Roll, Ex's & Oh's). Same steps.
>
> **Dec 19 — paste it once more (request 331).** The live check left BPM blank for songs Deezer has (Love Shack,
> Johnny B. Goode, Don't Change), which is what the helper's older strict-only search does. The newest worker.mjs also
> tells the app which version it is (`ver: 2`). Until it is pasted, the app treats a "not found" tempo as not looked up,
> so it asks again after the update instead of giving up. Do sections A and B again with the newest worker.mjs.
>
> **Dec 9 — paste it once more.** The worker code changed again (BPM-SEARCH: it now finds tempos for titles copied
> from YouTube videos, like "Since U Been Gone ( 4K | 60 Fps )", and for songs Deezer's strict search misses, like
> "Now" by The Plimsouls). If you already did these steps on Dec 8, do sections A and B again with the newest
> worker.mjs. Nothing else changes: same worker, same address, same variables and secret.

**What this does:** after these steps, Find missing details, Add Song and Suggest a Song fill a blank BPM with the
recording's tempo from Deezer. A tempo your band typed is never replaced.
**Time:** about 5 minutes, on a computer (the Cloudflare code editor is hard to use on a phone).
**Cost:** free. Deezer needs no key and no sign-up.
**What you need:** your Cloudflare sign-in, and the GitHub repository open in another tab.

You are replacing the code of the lyrics helper you already set up (the worker called **oot-lyrics**). Its address,
its variables and its Genius secret stay exactly as they are.

## A. Copy the new code

1. Open the repository on GitHub.
2. Tap the branch menu (it shows the branch name, top left) and choose the branch that has this change (ask Claude
   which one if you aren't sure; once the change is merged, it is the main branch).
3. Open the folder **staging**.
4. Open the folder **lyrics-worker**.
5. Open the file **worker.mjs**.
6. Tap the **Copy raw file** button (two overlapping squares, top right of the code).

## B. Paste it into Cloudflare

7. Go to **dash.cloudflare.com** and sign in.
8. In the left menu, tap **Workers & Pages** (under Compute).
9. Tap the worker named **oot-lyrics**.
10. Tap **Edit code** (top right).
11. Click anywhere inside the code on the left.
12. Select all of it: **Ctrl + A** (Windows) or **⌘ + A** (Mac).
13. Press **Delete**. The editor is now empty.
14. Paste: **Ctrl + V** (Windows) or **⌘ + V** (Mac).
15. Check the first line reads `// Out of Time — lyrics-page and tempo finder (Cloudflare Worker), the app's "lyrics helper".`
16. Tap **Deploy** (top right).
17. Tap **Save and deploy** if Cloudflare asks to confirm.
18. Wait for the green **Deployed** message (a few seconds).

Do **not** change anything under Settings → Variables and Secrets. `FIREBASE_PROJECT_IDS`, `ALLOWED_ORIGINS` and
`GENIUS_TOKEN` stay as they are.

## C. Check it on your phone

19. Open the app on your phone (staging first) and close it fully, then open it again so it has the newest version.
20. Tap **Songs**, then a song with no BPM, for example one you added without a tempo.
21. Tap **🔎 Find missing details**.
22. Look at the **BPM** row. It should show a number and say **Tempo of the recording (Deezer); your band's own tempo wins**.
23. If the BPM row says **Tempo lookup not set up**, the old code is still running: repeat steps 9 to 18.
24. If it says **Not found on Deezer** or **Deezer has no tempo for this recording**, the helper works; Deezer just has
    nothing for that song. Try a well-known song such as American Girl by Tom Petty and the Heartbreakers (about 114).

## If something goes wrong

- **The app stops finding lyrics pages after the change:** in Cloudflare, open **oot-lyrics → Deployments**, find the
  previous version and tap **Rollback**. Then tell Claude what you saw.
- Never paste the Genius token or any other secret into a chat or into the code. It already lives in the worker's
  settings.
