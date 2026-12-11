# Live update, Dec 10 evening (published 8:49 PM PST): rules + app

**Published:** `cadd540` (all 10 checks green), by the bandleader on his PC with `node production/publish-live.mjs cadd540 --rules-are-live`.
Pages `af96746..38b6df8`. **Rollback:** `node production/publish-live.mjs --rollback` (back to Pages `af96746`, built from `4ec6762`).

**Database rules first (approved by the bandleader Dec 10: "yes"):** `firebase.cmd deploy --only firestore:rules --config
production\firebase.closed.json --project outoftimeband-27c19` at 8:38 PM PST: "Deploy complete!". Signed in for the deploy only,
signed out right after. These rules add BAND-START-OPEN (any account starts up to 3 bands) and the pay rules (4e517da, dcf2510).

**Rehearsal first:** `--dry-run` passed every check. Its diff was 193 files, 539 insertions, 34,393 deletions. The deletions were
checked before publishing: earlier hand publishes had left the original app's planning notes (105 .md files), Cloud Functions
source and old integrity tests on the public site. The app never loads them; the script publishes only the built app, so they
dropped off (less exposed). `tutorials/start-your-band.*` also dropped: the re-recorded lessons replaced it. `.nojekyll` was
not in this publish (the fix, 3ec11fb, landed just after); every built file was checked to need no Jekyll handling (no `_` or
`.` names, no front matter), and the next publish puts it back.

**What's New:** the 7 notes stamped 2026-12-11 (UTC date of the build), now committed with that date in `js/oot-release-notes.js`.
The gold colours (COLOUR-E) are not in this publish; they wait for the bandleader's approval on staging. If they go out on
Dec 11, date their entry `2026-12-11-2`.

**Not checked from here:** the live address is outside this session's network, so the bandleader checks What's New on his phone.
