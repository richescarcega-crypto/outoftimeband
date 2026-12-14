# The app is called BandRoom (PRODUCT-NAME, Dec 14)

Rich named the product **BandRoom** (one word, capital B and R). "Out of Time" is the name of his band, the band the app
was first built for (the original app, r968). This page records where the product name changed, and every "Out of Time"
left on purpose, with why. The unit test `workspace-proof/test/product-name.unit.test.mjs` holds the same allow-list
and fails on a new customer-facing "Out of Time" outside it.

## Changed to BandRoom

| Where | Was | Now |
|---|---|---|
| Browser tab, before sign-in (`<title>`) | Out of Time v3 | BandRoom (inside a band the tab is still the band's name) |
| iPhone home-screen title (`apple-mobile-web-app-title`) | Out of Time | BandRoom |
| `manifest.json` name / short_name / description | Out of Time — Band App / Out of Time / "Where Rock & Roll Meets the Dance Floor — band coordination app for Out of Time." | BandRoom / BandRoom / "Schedules, setlists, chat and pay for your band, on every bandmate's phone." |
| Beta: join screen title, terms, "removed" screens, About the beta | Join the Out of Time beta; improve Out of Time; Rich, who runs the Out of Time beta; You're in the Out of Time beta | BandRoom beta in each |
| Draft full beta terms (`BETA-TERMS.md`) | Out of Time private beta | BandRoom private beta (still a draft for Rich and an attorney) |
| Pay: Settle up / Did the payment go through (`js/oot-pay.js`) | Out of Time never moves money / can't see whether it went through | BandRoom … |
| Update banners | UPDATING OUT OF TIME…; a fresh Out of Time update is ready | UPDATING BANDROOM…; a fresh BandRoom update is ready |
| Phone alerts help (iPhone install, blocked alerts) | open Out of Time from that icon; Settings → Notifications → Out of Time | BandRoom |
| Calendar files: note and PRODID (`js/oot-ics.js`) | One-time copy from Out of Time…; -//Out of Time//Band App//EN | BandRoom (events still match by their UID, which didn't change) |
| Shared schedule text (text message / email footer) | Out of Time: <address>; Sent from Out of Time: <address> | BandRoom: …; Sent from BandRoom: … |
| Share fallback text | Shared from Out of Time band app. | Shared from BandRoom. |
| In-app banner fallback title | Out of Time | BandRoom |
| Returning musician from the original app ("Welcome back") | Out of Time has moved to accounts, so… | The Out of Time app is now BandRoom, with accounts, so… |
| What's new (private bands) | — | New first note: "The app has a new name: BandRoom. …" |
| `credits.html` | Credits · Out of Time | Credits · BandRoom |

Fixed with it (the band's name leaking into another band's files):
- A setlist's Word document (.rtf) from a private band was headed **OUT OF TIME**; it now carries the band's own name (the original app still says OUT OF TIME, its band).
- Files sent to band chat (`exportFilename`) and the image viewer's Share / Download / Copy were named `OOT-…`; in a private band they now start with the band's name (`_ootExportPrefix`, as every other export already did). The original app keeps `OOT-…`.

## Kept as "Out of Time", and why

**The band (Out of Time is the band's name):**
- The original app's band name fallbacks: `_ootBandName()` / `_ootExportBandLabel()` in legacy mode, the all-setlists title, the Home menu subtitle, the ICS band name, the band image caption, the "whole band" picture, the old flyer editor's file name.
- The original app's name picker header (OUT OF TIME), its first-run welcome ("Welcome to Out of Time.", "just joined Out of Time"), and its install step ("add Out of Time to your home screen"). These run only without accounts (r968); the published app has accounts on, so no customer of BandRoom sees them.
- `alt="Out of Time"` on `Logo.png` (Out of Time's logo image) in the tab headers and sheets: hidden in every private band (`visibility:hidden` / `display:none`), replaced by the band's own logo with its own alt text.
- Offered only to Out of Time's band, by band ID: "Use Out of Time's original logo", "Out of Time original logo (r968)", "Out of Time poster art", "Out of Time's poster art couldn't be loaded".

**The upgrade from the original app (its musicians knew it as Out of Time):**
- "The Out of Time app is now BandRoom" (Welcome back), "sent this invitation … from the original Out of Time app", "Earlier: the original Out of Time app (N updates)" in What's new.
- Migration and switch-over tools and their tests (`workspace-proof/migration/`, `production/`, `staging/`): band name "Out of Time", r968 data.

**Reading old messages:** `_inferExportShareTypeFromText` still recognises chat messages sent before Dec 10, whose first line is "OUT OF TIME — ALL SETLISTS" or "OUT OF TIME\n━━━".

**History:** the original app's frozen release notes (`WHATS_NEW_LOG` in index.html), and docs about past work (audit notes, samples, release history).

**Infrastructure (unchanged on purpose; renaming would break something):** the address `/outoftimeband/` (manifest start_url and scope; a new address needs Rich's approval), the GitHub repository, Firebase project ids and config, Cloudflare workers and their names, workflow names (`Out of Time staging checks`), storage keys (`oot_*`, `darkMode`), code identifiers (`OOT_*`, `_oot*`, CSS classes and ids), Firestore paths, function names, file names (`oot-*.js`, `oot_flyer_*`), the push / notification tags, and the staging build's own name ("OOT Staging"; a proposal to call it "BandRoom Staging" is in the checklist). No cache name changed: the app has no service-worker cache of its own (OneSignal's worker only), and the builds already version every script and stylesheet link, so the manifest change reaches phones without one.

**Code comments and file headers** ("Out of Time — the sheet system…", `functions/` descriptions, worker headers): read by developers, never shown to a customer.

**Not served:** `app_r913.css` ("OUT OF TIME CALENDAR") is not loaded by any page.

**Tests and sample data** use "Out of Time" as a band name (e.g. onboarding's band "Out of Time", migration's r968 band): that is the band, and those tests also watch that its name never reaches another band's screens.

## What a phone shows after the update

- **Android (installed):** Chrome refreshes the installed app's name from the manifest on its own schedule (it may ask first); until then the icon label keeps the old name.
- **iPhone (Home Screen):** iOS never renames an icon already on the Home Screen; it reads BandRoom once the app is added again. For Out of Time's own musicians the old label is their band's name, so nothing reads wrong.
- **Icon:** the home-screen icon is still Out of Time's round logo for every band (BR-3, open): a BandRoom icon needs a designer. Once there is artwork, `production/app-icon/make-icons.py` makes the icon files.

## Before charging money

The name isn't cleared yet. Before a paid launch: a USPTO trademark search (classes 9 and 42), domain names, the App Store and Google Play names, and an attorney's check.
