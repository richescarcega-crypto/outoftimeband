# Commercial product roadmap — Out of Time as a subscription band app

- **Baseline:** development commit `e189ad7` on `claude/peaceful-maxwell-hw7kjr`. Production (`main`) is still r968 (`41a64c9`).
- **Evidence:**
  - this audit: [README.md](README.md), [CHECKLIST.md](CHECKLIST.md), [PERMISSIONS.md](PERMISSIONS.md)
  - the private-band work since `2fcec4b`
  - a fresh code trace for this document
  - official pricing pages (section 5)
- **Clean test baseline at `e189ad7`, treated as final for availability:**

  | Suite | Result |
  |---|---|
  | Unit | 43 / 43 |
  | Rules | 59 / 59 |
  | Browser | 71 / 71 |
  | Backend | 57 cases, all passed |
  | Repo checks | 9 / 10 (the r956 version pin still fails) |

- **Scope:** planning only. No production, billing or live-data changes were made.

**FEATURE FREEZE (the bandleader, Dec 29, request 517):** the all-bands calendar and the approved lessons are the last updates to the live app. After that, only a fix for something broken or unsafe goes live, with a yes. Work for selling carries on away from the live app: [SUBSCRIPTIONS-NEXT.md](SUBSCRIPTIONS-NEXT.md). New ideas are written down, not built.

**Main goal (the bandleader, Dec 12):** build a premium, polished band management app that is so good that bands and bandleaders will be willing to pay a subscription to use it. The test for every decision: **does this make the app better?** Nothing is built or added for its own sake; a change that doesn't make the app better for the band doesn't ship.

What that requires: any band can discover, try, set up, personalise and run the app at rehearsals and gigs, and manage its own subscription, without help from the developer.

---

## 1. Starting from a band that doesn't exist yet

A fictional bandleader, "Riley of the Night Owls", hears about the app and opens it on her phone.

| # | Customer step | What the app does today (`e189ad7`) | How our tests got past it | Status |
|---|---|---|---|---|
| 1 | Find and try the app | The only address is GitHub Pages `/outoftimeband/`. The manifest, title, logo and start URL say "Out of Time". There is no landing page, pricing, demo band or sign-up. | Tests open a private test build on 127.0.0.1. | **Missing** |
| 2 | Create an account / sign in | **No sign-in exists.** The first screen is a name picker listing Out of Time's six members. Identity is "tap a name", stored in `localStorage`. | `createUser()` makes accounts through the Auth-emulator REST API. The test build signs in with `?as=email` and a fixed password injected into the page. | **⛔ First stuck point** |
| 3 | Create a band, become its owner | No screen. The rules forbid any client from creating `bands/{b}`. Memberships are "created by server code (invite / claim flow)", **and no such server code exists**. | `seed()` writes `bands/{b}`, `memberships/{uid}` (with the role) and `members/{memberId}` (with role and uid) directly, with rules disabled. | **Missing** |
| 4 | Open her band in the app | Private-band mode switches on only when `window.OOT_DATA_CONFIG` is set. Production never sets it. `ootSwitchBand()` exists, but nothing in the UI calls it. There is no band picker. | The test build injects `OOT_DATA_CONFIG` from `?setlists=band&band=<id>`. Tests call `ootSwitchBand()` with `page.evaluate`. | **Missing** |
| 5 | Name the band, add a logo/photo | No band settings. The band name is read from `bands/{b}.name`, which only the seed sets. The Home image is one of 20 bundled Out of Time photos. Choosing one writes to the member record, which is blocked in private bands (ISO-14). | Seeded `name`. | **Missing** |
| 6 | Invite musicians | Mates → "Send Invite" shows "coming soon" in a success colour (UI-4). There are no invite links, codes or emails, and no accept flow. | Each musician is a seeded Auth user + membership + roster profile. | **Missing** |
| 7 | Set roles (admin, guest/sub), remove someone | `session.setMemberRole()` exists (role kept in step with the roster) but has **no screen**. Roster editing says "isn't available for private bands yet". | Tests call `setMemberRole` with `page.evaluate`. Roles are otherwise seeded. | **Missing UI** |
| 8 | Import songs | Songs ⋮ → Quick Paste and Import File exist (r968), and the song store writes to the band. | Never tested in private-band mode (UNT-5). Song tests add songs one at a time through the editor. | **Untested** → Works (Dec 13): Quick paste is tested in a band (galaxyreview GR1), and a CSV file now goes through Quick paste → Choose a file (.csv) (csvfile CF1, CSV-FILE). Songs ⋮ no longer has Import File. |
| 9 | Add the first gig | Calendar → day → Gig works in the band (tested HC1–HC6). | Real screens (after seeded sign-in). | Works |
| 10 | Build a setlist and link it to the gig | Works in the band (tested SL/GS). | Real screens. | Works |
| 11 | Get it onto a bandmate's phone | A bandmate would need the URL, an account, a membership and "Add to Home Screen". There is **no push** for private bands (ISO-13), and the manifest scope is Out of Time's. "Send to member" in chat works only between existing members. | Second Playwright context with a seeded user. | **Missing** |
| 12 | First rehearsal | Propose → vote → confirm → Calendar → reminders and notices all work (RS1–RS10, AB1–AB4). Backend reminders are not scheduled. | `confirm()` called directly for setup (RS6, RS9). The scheduler is run with `.run()` and env flags. Proposals are seeded. | Works once inside |

> **Update (Release A, first usable version, on the development branch):** with accounts turned on (`OOT_ACCOUNTS`, a deploy setting), steps 2, 3, 4 and 6 now work through the screens:
> - welcome
> - create account / sign in
> - Create my band (you become the owner)
> - Mates → ⋮ → Invite a musician (copy or share the link; cancel links)
> - the invitation shows who invited you, then you sign in and join
> - one band opens directly; two or more get a chooser and Home ⋮ → Switch band
>
> Browser tests OB1–OB4 and rules R14 cover it, with no seeded accounts, bands or memberships. See "Release A status" in section 6.3.
>
> **New first stuck points (still open):**
> - roles beyond owner and member (step 7: no screen to make someone an admin or remove them)
> - the Home photo and logo (step 5: placeholders only)
> - getting the app onto a phone's Home Screen without guidance
> - several features are switched off for new bands because they still read Out of Time's shared data (ONB-2)
>
> Production (r968) is unchanged.

**Where Riley gets stuck: step 2.** *(before Release A)*
- She can't create an account; the app asks her to pick one of six strangers' names.
- Even an account wouldn't help: steps 3, 4 and 6 have no screen or server code anywhere in the repo.
- Everything from step 9 on is real and tested, but only for people we placed inside a band by hand.

### Every test shortcut a customer can't take

| Shortcut in the tests | Where | Customer equivalent needed |
|---|---|---|
| Accounts made through the Auth-emulator REST API (`createUser`) | `browser/emulator-helpers.mjs` | Sign-up / sign-in screen (email link, Google, Apple) |
| Sign-in injected by the test build (`?as=`, shared test password) | `browser/test-app-server.mjs` | Real sign-in, session persistence, sign-out |
| `OOT_DATA_CONFIG` injected from the query string | test build | Band picker; remember the last band; Out of Time → its own band |
| `bands/{b}` documents written with rules disabled | every browser fixture | "Create a band" (callable function) |
| Memberships with roles written with rules disabled | every fixture | Invite → accept flow; owner created with the band |
| Roster profiles (name, order, role, uid) written with rules disabled | every fixture | Roster editor (ISO-14); profile set on joining |
| `ootSwitchBand()` called by `page.evaluate` | CH4, PC4, RS5, AB4, RS6 | Band switcher in the UI |
| `session.setMemberRole()` called by `page.evaluate` | RS8, AB3 | Mates → member → Role / Remove |
| Proposals, votes, pay, contacts, blackouts, events seeded | RS2–RS10, PC*, AB* | (Fine for setup, but no test starts from an empty band) |
| `_ootRehStore().confirm()` / `.remind()` / `.cancel()` called directly | RS1, RS3, RS6, R10 | Already on screen; used only to set up or race |
| `_r535OpenHomeRehearsal()`, `openNewEventModal()`, `editEv()`, `showMemberActivityModal()` via `page.evaluate` | RS1, RS6, AB*, RS* | The visible taps exist; tests bypass month navigation and the ⋮ menu |
| Backend scheduler run by `require('functions/index.js').…run()` with `OOT_BAND_REMINDER_SCHEDULE=1` | RS9, RS8 | A deployed, scheduled function (deploy decision) |
| Playwright `clock`, `navigator.share` stub, download capture | RS4, PC5–PC7 | Real time / real share sheet (real-phone checks) |
| "TEST ONLY" open rules for r968 collections | `composeBrowserRules()` | Production rules (see finding 2) |
| Rules loaded into the emulator; `firestore.rules` marked "never deploy" | `workspace-proof/` | A production rules file and a deploy and migration plan |

> **Release A tests (OB1–OB4)** remove the first four rows of this table: accounts, sign-in, bands and memberships are created by the app's own screens.
> - **Remaining named shortcuts:**
>   - `?accounts=1` stands in for the deploy setting
>   - the test build points at the emulators
>   - a moved page clock for the expired-invitation case
>   - clipboard permission
> - **Still seeded** in older tests (RS/AB/PC/CH): their scenarios begin inside an existing band. New tests should start from OB-style setup where practical.

> **Rule from here on:** every new end-to-end test should name its seed shortcuts. The pilot acceptance test (section 6) must use none beyond starting the emulators.

---

## 2. After setup: the life of a band

| Scenario | Who gets stuck / what happens today | Fix | How we prove it |
|---|---|---|---|
| **Rehearsal moved** | Open proposals can be edited (answers kept for unchanged dates). A **confirmed** rehearsal can only be canceled and re-proposed; nobody can "move" it, and push is off. | "Move rehearsal" = edit the confirmed event + notices to everyone + re-vote optional | Browser: confirm → move → each member gets one notice; the Calendar and Home show the new time |
| **Gig with poor reception** | The setlist, gig details and contacts load from the network on every open. There is **no offline persistence** (`enablePersistence` is never called) and **no app-shell service worker** (only OneSignal's worker). In a basement the app can open blank. | Firestore persistence + cached app shell + a "Gig mode" that pins tonight's setlist, gig details, contacts and the flyer | Playwright: load, go offline (`context.setOffline`), reload → setlist and gig visible; edits queue and sync when back online |
| **Two musicians edit at once** | Setlists, gig details, songs and pay are saved as whole documents (`set`), so the last save wins silently. Proposals and reminders are safe (transactions). | Field-level updates or transactions for setlists/gig details; "changed by X just now" banner | Two browser contexts edit the same setlist; both changes survive or the second sees a conflict |
| **Substitute sits in** | The `guest` role exists in the rules (reads setlists, Calendar, chat) but **can't be invited**. Guests can't vote or enter availability. DEC-6/8/15 are open. | Invite as guest with an expiry date; a "sub view" (setlists, gig details, directions) | Invite a guest → they see tonight's setlist and gig, can't see pay/contacts, and lose access after expiry |
| **Lost phone** | In r968 anyone holding the phone is that member forever (no sign-in). With accounts, there is no "sign out everywhere". | Account sessions; owner can remove a membership | Remove member → their next read is refused (rules already enforce removed status) |
| **Member leaves** | The data rule exists (`status: removed`), but there is **no screen**. Their DMs, notes and authored setlists stay; nobody has decided what happens to them. | Remove-member flow; decide retention; hand over the setlists they created | Browser: owner removes B; B's app shows "You're no longer in this band"; B's setlists still exist |
| **New bandleader** | Ownership transfer is forbidden to clients (`ownerUid` immutable; nobody can grant 'owner'), and no server function exists. **If the owner leaves, the band is orphaned.** | Callable `transferOwnership` (owner → admin), with confirmation from both | Emulator test: transfer, old owner becomes admin, new owner can manage billing |
| **Payment fails / plan lapses** | No billing exists. No grace period, read-only mode, reminders or recovery have been designed. | Stripe Billing webhook → `bands/{b}.plan`; grace period; read-only (rules check plan) | Stripe test-mode webhook (local CLI) → band goes read-only after grace; pay → restored |
| **Band cancels** | Nothing is defined: what happens to the data, how long it is kept, whether it can be exported or deleted. | Export-all + scheduled deletion + reactivation window | Test: cancel → export archive downloads → after window, data deleted by function |
| **Get our data out** | Per-screen exports exist (pay txt/csv, contacts vcf, events ics/txt, library/setlist csv/txt/rtf). There is **no whole-band archive**, ICS has open bugs (EXP-1/2/3) and RTF garbles text (EXP-7). | "Export everything" (zip: JSON + CSVs + images) | Unit: archive contains every collection; browser: download and open it |
| **Privacy** | **Production identity is "tap a name" and r968 collections run on open rules** (recorded in `composeBrowserRules` as the stand-in for production). Song titles go to `itunes.apple.com` (NET-1). There is no privacy policy, terms or data-processing list. DMs and personal notes are private in private bands. | Sign-in + production rules; privacy policy; artwork lookup opt-in or proxy | Rules tests R1–R13 against the deployed file; outside-band read refused |
| **Accessibility** | About 9 close buttons, the chat reactions and the member-card buttons have no labels (UI-10). There is no `<html lang>`. Colour carries meaning on vote chips (text is present). Nothing is tested automatically. | axe checks in CI; labels; focus order in sheets | `@axe-core/playwright` on each screen: zero serious/critical issues |
| **Backups and restore** | Production Firestore backup settings aren't visible from the repo; no restore has ever been rehearsed. | Scheduled managed backups (or PITR) + a written, rehearsed restore | Quarterly drill: restore to a scratch project, run smoke tests |
| **Release rollback** | Production is GitHub Pages from `main`: a single 42k-line `index.html` plus versioned `r9xx` files. Rollback = revert + push, with no staged rollout. Private-band mode is a separate data path we can't turn on per band. | Per-band feature flag (`bands/{b}.features`); preview deploy; one-click revert procedure | Revert drill on a preview site; flag on for one band only |
| **Support** | No in-app contact, diagnostics or help (UI-11 mentions a "Manage" action that doesn't exist). | Help centre (section 3) + "Send diagnostics" (version, band id, last errors) | Help article test (each screen links ≥1 article) |
| **Knowing something broke** | No error reporting (`window.onerror` is unused) and no uptime check. Push-log diagnostics use Out of Time's shared `notiflog`. | Error capture to `bands/{b}/diagnostics` or a hosted tool; alert on spikes. **Dec 24 (LEAVE-DELETE-ERRORS.md):** built on the emulators as one write-only `errorReports` collection (scrubbed, no account, 20 a day per account), read by Rich with `error-reports.mjs`; not per band, no hosted tool, no in-app page. Live after Rich's yes on the rules. Spike alerts still open. | Inject an error in the test build → it appears in the log within a minute (LDE4) |
| **Several bands per person** | Data supports it (Dana is tested in two bands), but there is no picker. Notices and reminders are per band and only seen when that band is open. | Band switcher with unread badges per band | Dana gets a notice in ALPHA while in BRAVO → badge on ALPHA |
| **Time zones** | Dates are local strings (`YYYY-MM-DD`, `HH:MM`). A band spanning time zones (touring, remote members) sees the same wall-clock times. | Band time zone on `bands/{b}`; show it on events | Unit: reminder due times use the band time zone |
| **Out of Time's own migration** | **Rehearsed 2026-12-02 on representative records (MIGRATION-R968.md):** copy tool (emulator-only, rerun-safe, conflict report, restore), identity linking with stand-ins, images. Needs a real snapshot, Rich's identity and archive decisions, and a cutover window. | Rerun on Rich's read-only export; final copy at cutover | MIG1–7 on the export; the familiar gig side by side |
| **Account deletion & minors** | No account deletion. Store rules require in-app deletion for apps sold through the App Store. School/youth bands raise age questions. | Delete-account flow; age statement in terms | Delete account → membership removed, personal notes deleted |
| **Image storage limits** | Flyers are JPEG data URLs inside `gigdetails` (≈0.6–0.9 MB, close to Firestore's 1 MiB document limit) and are re-read on every load. | Cloud Storage for images (section 3) | Unit: no Firestore document > 200 KB; flyer upload → Storage URL |

---

## 3. Band images and Help as product features

### 3.1 Artwork inventory (today)

| Where | Asset | Source | Changeable by a band? |
|---|---|---|---|
| Home hero | 20 bundled `band_image_XX.png` photos, each with hand-tuned width/x/y presets (`oot_home_band_image.js`) | Out of Time, in the repo | Choose one of the 20 (Home ⋮ → Band Image); the choice is saved on the r968 member record. **Blocked in private bands** (ISO-14). |
| Every tab hero | `Logo.png` (alt "Out of Time") | repo | No |
| App icon / install | `icon-192.png`/`icon-512.png` (the GigLine logo since Dec 15), `manifest.json` (the product name from `js/oot-brand.js`, "GigLine", chosen Dec 14) | repo | Yes (BR-3, Dec 15: the GigLine logo, singer and kneeling guitarist side by side, black figures on gold (option 4; white is the runner-up); samples/app-icon) |
| Mates / chat avatars | `Jim.png`, `Amy.png`, … for Out of Time; coloured initials otherwise | repo | No |
| Flyers | 30 template PNGs (`oot_flyer_square_*`, `oot_flyer_story_*`) with Out of Time art and tagline baked in | repo | Pick a template; text fields only. The result is saved as a JPEG data URL in `gigdetails.flyerData` (BR-2) |
| Chat images | Flyers only (as data URLs in the message) | generated | No photo upload |
| Image viewer | Share / Copy / Download, always `OOT-Image.jpg` (EXP-12) | — | — |
| Exports | Text/CSV/ICS/VCF; no images | — | — |
| Song artwork | `itunes.apple.com` lookup per title (NET-1) | Apple | No |
| Social links | Out of Time's Facebook/Instagram on Home (BR-1) | hardcoded | No |

### 3.2 Design: the band's own images

> **Status (2026-11-29, branding and flyer slice): first working version built and tested locally.**
> - **Built:**
>   - Home **Add band photo**: owners and admins can add one; members see a note instead.
>   - A separate **band logo** and each member's **portrait**. The portrait shows on Mates and in Chat.
>   - One upload path for photos and for externally made AI art: JPEG, PNG (transparency kept) and WebP. HEIC and other formats get "how to proceed" help.
>   - A crop preview with zoom and drag. A "we have the right to use this" confirmation and an optional credit.
>   - Originals are kept (≤ 2400 px, re-encoded, which strips location data), with display versions sized per slot (Home 1200×900, portrait 480×480, logo ≤ 800).
>   - Code: `js/oot-media.js`; rules: `workspace-proof/firestore.rules` (`media`, `mediaData`, `branding`). Tests: unit BM1–BM3, rules R15, browser BF1–BF3.
> - **Differs from this design, for now:**
>   - Images are stored in **Firestore** (originals split into ≤ 700 KB parts), because Cloud Storage needs the paid Blaze plan. That fits ~1 MB records and dozens of images per band. Move to Cloud Storage before launch (section 5).
>   - There is no image picker for Home or Logo yet (each upload is new); a flyer can reuse any band image.
>   - There are no "suggested" photos from members, no deleting and no `usedBy` count yet (images can't be deleted at all, so saved flyers never break).
> - **Out of Time (r968)** is unchanged: it keeps its 20 Home photos, member photos and 30 flyer templates (browser test BL1).

**Media library per band**
- **Files:** Cloud Storage `bands/{b}/media/{assetId}/{original|1600|800|200}.{webp|png}`.
- **Metadata:** Firestore `bands/{b}/media/{assetId}`:
  - `kind`: photo | logo | graphic | avatar
  - `source`: upload | builtin | ai-external
  - `uploadedBy`, `width`/`height`, `hasAlpha`, `alt` (required), `credit`
  - `crops`: one per slot, as normalised rectangles
  - `usedBy`: a list of references
- **Slots** (each reads a media id + crop):
  - Home cover (portrait 9:16 and the hero band)
  - Band logo (transparent preferred)
  - Member avatar (1:1)
  - Flyer background (square 1:1, story 9:16)
  - Chat/band header (wide)
- **Tappable placeholders:** an empty slot shows a dashed tile, "Add your band photo", with a camera icon.
  - Owners/admins: the tile opens the uploader.
  - Members: "Ask an admin to add one".
  - Out of Time keeps its images, so it never sees placeholders.

**Upload from a phone**
1. **Pick:** camera or library (`<input type="file" accept="image/*">`). HEIC is converted on the device where the browser supports it; otherwise ask for JPEG/PNG.
2. **Prepare on the device:** downscale to ≤ 2560 px on the long edge. **Strip EXIF**, including GPS location. Keep the alpha channel for PNG/WebP.
3. **Crop:** a crop screen per slot, with a live preview of the real Home layout. Text-safe zones are outlined (countdown, header). "Fit / Fill" toggle; pinch to zoom.
4. **Check transparent graphics:** preview on both the dark and light themes, plus a warning if a logo has no transparency on a busy photo.
5. **Externally created AI art:** treated as a normal upload, with source set to "Made with an AI tool". A required checkbox, "We have the right to use this image", and an optional credit. **No in-app generation** in this roadmap.
6. **Upload:** with progress. If the upload fails, the old image stays (no half-states). Success is shown only after the write, as elsewhere.

**Reuse:** every slot opens a picker on the library ("Use an existing image" | "Upload new"). The same photo can feed Home and a flyer with different crops.

**Permissions** (Storage + Firestore rules, mirrored in the UI):

| Who | Can do |
|---|---|
| Owners / admins | Add and replace band-wide images (cover, logo, flyer backgrounds); delete unused assets |
| Members | Upload their own avatar; suggest a photo (lands as "suggested") |
| Guests | View only |

- **Limits:** 15 MB per original, 200 assets per band (plan-dependent).
- **Content types:** checked in the rules.

**Replacing the cover photo when flyers already exist**
- **Flyers are snapshots.** A posted or saved flyer keeps the image it was made with; we never change something already shared.
- **What the user sees:**
  - The flyer editor shows "Made with the previous cover photo — Re-make with new photo?".
  - Re-making creates a new flyer version, and the old one stays in the gig's history.
- **Deleting an image in use:**
  - Blocked while `usedBy` is non-empty ("Used on Home and 2 flyers").
  - Choices offered: replace everywhere, or keep.
  - Assets are deleted only when unused (a function cleans orphans after 30 days).

**How Out of Time keeps its artwork**
- **Images:** migration creates `bands/out-of-time/media` entries with `source: builtin` pointing at the existing repo files. Each of the 20 Home images keeps its hand-tuned presets as its Home crop.
- **Flyers:** the 30 flyer templates become an **Out of Time template pack**, visible only to that band. Other bands get neutral templates that use their own background image.
- **Links and text:** social links, tagline and What's New become band settings (BR-1/2/4), with Out of Time's current values preserved.

**Help for this feature:** see the sample guide "Change your Home photo" (3.4).

### 3.2a Design: venue-aware flyers (Gigs → Make flyer) — for the branding release

Rich's idea, now **built as a first working version** (2026-11-29); see the status note below. Text that follows is the original design.

> **Status (2026-11-29): built and tested locally with fictional bands, a fictional venue and a controlled search result.**
> - **Make flyer** (gig details and the Calendar gig card) opens the band's own flyer editor, filled from the gig: band name, date, show time, venue and public address. Every text line is editable, plus an optional message.
> - Three starting points: **Band photo**, **Venue artwork** and **Custom design** (any band image or new artwork).
>   - With no photo, the first draft uses a monogram of the band's initials plus the band's colours, rather than an empty box.
> - **Phone sharing** (1080×1920 JPEG) and **Print** (US Letter, 2550×3300 PNG at 300 dpi), each with its own crop.
>   - Text shrinks, then wraps, then (rarely) is shortened with a visible warning. It is never clipped.
> - **Save flyer** stores the design (text, crops, image ids) and the approved phone export in `bands/{b}/flyers/gig-{id}`. Changing the Home photo later doesn't change a saved flyer.
> - **Open flyer** shows the actual export. **Download** saves the phone or print file. **Send to band chat** posts the saved export to that band only.
> - **Venue memory** (`bands/{b}/venues`) holds public details plus the source and approved artwork. The next gig at the same venue name fills them in.
>   - The gig's contact field is relabelled **Booking contact (private)**. It is shown in the editor with a lock and is never printed or stored on the venue.
> - **Find venue details** shows each candidate, its source and the suggested fields. The bandleader reviews and corrects them before anything is saved.
>   - With no search service connected, search unavailable, or no results, the editor says so and **Enter the details yourself** completes the job.
> - **Not built:** PDF export, A4, square feed format, QR code, contrast check, flyer version history (one saved design per gig), and an "outdated flyer" flag when the gig time changes.
> - Samples for review: [samples/flyers/](samples/flyers/).

**Where it lives**
- **Gig details → Make flyer**, and the same action on the Calendar gig card.
- It opens with what the gig already has:
  - gig name
  - date and set time
  - venue
  - public address (street + city)
  - the gig's optional special message

**Finding the right venue (e.g. the Culver City Elks Lodge)**
1. **Find venue:** search by name and city. Candidates come from a places lookup (provider not chosen; cost and terms unverified).
2. **Review the source:** each candidate shows where the details came from (provider and link) and when they were checked. The bandleader picks one.
3. **Confirm:**
   - the public address
   - a **public event contact** (box office phone or website)
   - whether a "last checked" date shows on the flyer screen
4. **Save the venue to the band:** `bands/{b}/venues/{venueId}` = name, public address, public contact, source {provider, url, checkedAt}, approved artwork (media ids). The next gig at the Elks Lodge fills these in automatically.

**Private vs public**
- The gig's **booking contact** (the person who booked the band, their phone and the deal) stays private. It is a separate field, marked "Private — never printed", and is never offered to a flyer.
- Flyers draw only on the venue's public fields and the gig's public message.

**Three starting points**

| Start | Uses | Notes |
|---|---|---|
| **Venue-branded** | The venue's logo/photo (approved artwork) + band name | Requires "The venue approved this artwork" (or "We have the right to use it") before first use; then reusable for that venue |
| **Band-branded** | The band's logo and cover photo from the media library (3.2) | Neutral templates for every band; Out of Time keeps its own template pack |
| **Custom artwork** | Uploaded photo or an AI-made background (made elsewhere) | Same rights checkbox and credit as 3.2 |

**What stays editable:** in every design, the **date, time, location and optional message** stay editable text (never baked into the image). Text auto-fits; safe zones keep it off faces and logos.

**Preview and export**
- A toggle between **Print** and **Phone sharing**:
  - **Print:** Letter/A4 portrait, high-resolution PNG/PDF, margin check, optional QR code to tickets/info.
  - **Phone:** square 1:1 (feed) and story 9:16.
- Warnings appear for text below a minimum size or low contrast.
- Saved flyers are versions (3.2): changing the band photo or venue artwork never alters a flyer already shared.

**Acceptance test (for that release)**
1. Create the venue "Culver City Elks Lodge" from a stubbed lookup result, confirm address and public contact, and mark the booking contact private.
2. Make a venue-branded flyer for a gig, edit the message, preview print and story, and export.
3. A second gig at the same venue pre-fills the venue and its approved artwork.
4. The flyer's text model never contains the booking contact.

**Open decisions:**
- places provider (cost, terms, attribution)
- whether venue artwork needs a stored permission record
- print format (PDF vs PNG)

### 3.2b Live venue search: what it would take (not connected)

The app calls a provider through one interface, `window.OOT_VENUE_PROVIDER = { name, search(query) → [{name, street, city, phone, website, url}] }`. Tests use a controlled fictional provider. A live one needs:

| | Google Places API (New), Text Search | Foursquare Places API |
|---|---|---|
| Account | Google Cloud project **with a billing account (card)**. This is outside this slice's "no billing" limit. | Foursquare developer account; pay-as-you-go |
| Free allowance (as published; recheck) | Per SKU per month: **Pro 5,000** requests, **Enterprise 1,000** (phone/website need Enterprise fields) | **$200 usage credit each month**; some listings also cite 10,000 free Pro calls |
| Price after that | Text Search Pro **$32 per 1,000**; Enterprise **$35 per 1,000** (lower at volume) | Pro endpoints about **$15 per 1,000** at 10k–100k (sources disagree; recheck) |
| Our likely volume | A band searches a venue once and then reuses it: 1,000 bands × 2 new venues/month ≈ 2,000 searches → **within the free allowance** on either | same |
| Where it runs | A Cloud Function proxy, so the key stays off phones and requests can be rate-limited per band. **Needs Blaze** (functions), or a small separate server. | same |
| Terms to check before launch (unverified) | Attribution; limits on storing Places content (place IDs are storable; other fields may need refreshing); whether showing results without a Google map is allowed | Attribution and storage terms |

- **Recommendation:** keep manual entry as the main path (it already works end to end) and add search with the functions/Blaze move (section 5), behind a per-band daily limit.
- **Prices** are from Google's and Foursquare's published pages as found on 2026-11-29. They were not confirmed against a live account.

### 3.3 Design: one searchable Help guide

- **Format:** short articles (Markdown + front matter), shipped with the app and versioned with each release, so they work offline.
  - **Front matter fields:** `id`, `title`, `screens`, `roles`, `keywords`, `appVersion`.
  - **Article sections:** *Who can do this* · *Steps* · *What others see* · *Undo / if something goes wrong*.
- **Entry points:**
  - A **?** button on every screen header opens Help filtered to that screen.
  - The Home ⋮ menu has "Help & guides".
  - Empty states link to the right article ("No songs yet — how to import your song list").
  - Error toasts can link to a specific article ("Not saved — you don't have permission").
- **Search:** on the device, over titles, keywords and steps; typo-tolerant prefix match; no network needed.
- **Deep links:** steps can carry an action ("Open Calendar"). Articles never perform changes themselves.
- **Quality gate (CI):**
  - Every screen has at least one article.
  - Every article's `screens` exist.
  - Every role-restricted action in `PERMISSIONS.md` has an article that states who can do it.
- **Operations that need guidance:**

| Screen | Operations |
|---|---|
| Start / account | Create an account, sign in on a new phone, install to the Home Screen (iPhone / Android), switch bands, sign out, delete account |
| Band settings | Name, logo, cover photo, time zone, social links, plan & billing, export everything, transfer ownership, close the band |
| Mates | **Invite a musician**, invite a sub (guest), change a role, remove a member, export contacts (.vcf) |
| Home | **Change your Home photo**, what the countdown shows, notices and reminders |
| Calendar | Add a gig, add a rehearsal, mark unavailable (dates, ranges, evenings), correct a bandmate's entry (admins), propose dates, vote, confirm, remind, **cancel a confirmed rehearsal**, move a rehearsal, export the calendar (.ics) |
| Songs | **Import songs** (Quick Paste, CSV file), song details, personal notes (private), delete songs |
| Setlists | Build, reorder, link to a gig, share to a bandmate, export (.txt/.csv/.rtf), use at the gig (offline) |
| Chat | Band chat vs direct messages (who can read what), send a flyer, hide a message |
| Pay | Log a gig payout, how splits and leftover cents work, export (.txt/.csv) |
| Flyers | Make a flyer, use your own background, re-make after a photo change, share |
| Notifications | Turn on phone notifications (iPhone needs Home Screen install), what you'll be notified about |
| Troubleshooting | Nothing loads at the venue (offline mode), "you don't have permission", send diagnostics to support |

### 3.4 Two sample guides

**Change your Home photo** *(screens: Home, Band settings · roles: owner, admin · describes the planned upload feature; today a band can only pick one of Out of Time's 20 built-in images, and private bands can't change it at all)*

> **Who can do this:** band owners and admins. Members can suggest a photo for an admin to approve.
>
> **Steps**
> 1. On **Home**, tap the photo (or the dashed **Add your band photo** tile if you haven't set one).
> 2. Choose **Upload new** to take a photo or pick one from your library, or **Use an existing image** to reuse one from your band's images.
> 3. Drag and pinch to frame it. The outlined areas show where the countdown and band name sit — keep faces out of them.
> 4. Using a logo or a graphic with a transparent background? Check the preview in both light and dark mode.
> 5. Made the image with an AI tool or a designer? Tick **We have the right to use this image** and add a credit if you like.
> 6. Tap **Save**. Everyone in the band sees the new photo the next time Home loads.
>
> **What others see:** the new photo on Home. Flyers you already made **keep the old photo**. When you open one, you can tap **Re-make with new photo**.
>
> **Undo:** tap the photo → **Use an existing image** → pick the previous one. Old photos stay in your band's images until you delete them.
>
> **If it fails:** you'll see "Not saved" and the old photo stays. Very large photos are shrunk on your phone first; on a weak signal, try again on Wi-Fi.

**Cancel a confirmed rehearsal** *(screens: Calendar, Home · roles: owner, admin · matches the current development build)*

> **Who can do this:** band owners and admins. Members don't see the option. If you proposed the rehearsal but aren't an admin, ask an admin.
>
> **Steps**
> 1. Open **Calendar** and tap the rehearsal's day (or tap the rehearsal on **Home**).
> 2. On the rehearsal, tap **✕ Cancel rehearsal**.
> 3. Check the title, date, time and place in the confirmation, then tap **CANCEL REHEARSAL** (or **KEEP IT** to go back).
>
> **What others see:** the rehearsal disappears from Home and the Calendar. Every bandmate gets a **Rehearsal canceled** notice in the app, even if their phone was off; they see it the next time they open the app. The proposal stays in **Rehearsal Proposals** marked **Canceled**, with its dates and everyone's answers. **Band Activity** records who canceled it.
>
> **If two of you cancel at once:** one cancellation counts. The other phone says "Already canceled", and nobody gets two notices.
>
> **Undo:** a canceled rehearsal can't be restored. Propose the date again from **Rehearsal Proposals → + PROPOSE**.
>
> **Good to know:** phone notifications aren't on for bands yet, so bandmates see the notice when they open the app. Tell them in chat if it's last-minute.

---

## 4. Using the evidence we already have

### 4.1 Reconciled: older findings that later commits changed

| Item | Was | Now (commit) |
|---|---|---|
| ISO-1/2/3 chat isolation | open | fixed (`3f284aa`) |
| ISO-4 identity/roster | partly fixed | Pay per-member and proposals now use the band roster (`cb42cc1`, `86f5c8b`). **Still open:** no sign-in; the name picker is shown first. |
| ISO-5/6, EXP-4/5/6/9 | open | fixed (`cb42cc1`) |
| ISO-7 proposals | open | fixed (`86f5c8b`) |
| ISO-9 availability part | open | fixed (`e189ad7`); announcements and Important Dates still shared |
| ISO-10 activity part | open | fixed via ISO-16 (`86f5c8b`); `notifprefs`/`notiflog` still shared |
| ISO-12 reminder backend | open | private bands covered by `bandProposalReminderSweep` + scheduler entry (`c08ab3b`); the r968 sweep stays as legacy |
| ISO-16, PAY-3/4/5, REH-2/3/4/8/9/10 | open | fixed (see the checklist ticks) |
| UNT-3 admin screens | open | private bands: Band Activity replaces Member Activity (tested); legacy still untested |
| README coverage table | — | **superseded:** reflects `2fcec4b`. Use this roadmap and the checklist for current status |

These are now marked in [CHECKLIST.md](CHECKLIST.md) so they stop reappearing as open work.

### 4.2 Carried forward (still open)

- **Real-phone checks:** PH-1 to PH-17. They come together in one device session per platform, after Release A (section 6), because the sign-in and install flow changes what we'd test.
- **Tablets (Dec 25, CHECKLIST TABLETS):** the app works on iPads and Android tablets as a centred phone column (measured at nine sizes, both ways). Open: the device session adds an iPad (iPadOS 16.4+) and an Android tablet (TABLET-REAL-DEVICE); the two-pane tablet design is drawn and combined from three (Dec 29, TABLET-DESIGN) and has Rich's yes to build, piece by piece (request 539); live needs a yes per piece. Dec 30: all seven tabs are built on a local branch with phones unchanged pixel for pixel, and the 12 approved screens beyond them (Agenda, a bandmate, song and gig windows, Help, sign-in, a musician's Home, a new band's Pay) follow; next the smaller sheets, then a real iPad and Android tablet (TABLET-APP-DEVICE). Done Dec 25 with his yes: the installed app may turn sideways (TABLET-ROTATE), with phones held sideways fixed and checked (TAB4). *Dec 29:* the approved tablet design is being built (CHECKLIST TABLET-APP): the size rule, the frame, Every tab is built on a local branch; the full suite and a look on a real iPad and Android tablet are next, then a real iPad and Android tablet before publishing.
- **Availability limits:**
  - AV-1: a range is edited one day at a time.
  - AV-2: no overnight entries.
  - AV-3: guest availability (with DEC-15).
  - Visibility of personal notes (DEC-15).
- **Export bugs:** EXP-1, 2, 3, 7, 8 (setlist/library CSV), 10, 11, 12, 13, 14, 15.
- **Wording and accessibility:** UI-1 to UI-11; NET-1/2.
- **Branding:** BR-1 to BR-4.
- **Pay:** PAY-1, PAY-2.
- **Data model:** ISO-8, 9 (rest), 10 (rest), 11, 13, 14, 15; REH-1, 5, 6, 7, 11; AV-4.

### 4.3 Decisions DEC-1 … DEC-15 by milestone

**Needed for Release A (accounts, bands, invites)**

| Decision | Recommended default | Consequence |
|---|---|---|
| DEC-12 Global admin check | Switch every admin check to the **band role** when the last shared area (announcements, suggestions, notifprefs) moves into the band, in the same release | Until then, private-band admin screens stay hidden; after it, band owners never touch Out of Time data |
| DEC-6 Guests and chat | Guests **can read and post in band chat**, can't see DMs they're not in | Subs can coordinate on the night; pay and contacts stay hidden (DEC-1/4) |
| DEC-8 Guests and rehearsals | Guests **don't vote and aren't counted**; they see confirmed rehearsals | Keeps counts honest; leaders invite a sub to a specific gig instead |
| DEC-4 Contact details | A member's phone/email is visible to the band **only if they opt in**; exports include opted-in fields only | Needs a profile field + consent toggle at invite acceptance |
| DEC-15 Availability | Guests **can** mark unavailability for gigs they're invited to; notes visible to the band (as r968) but **not** in conflict lists (current); owner/admin corrections allowed and logged (current) | Small rules change for guests; matches what leaders asked for |

**Needed for the pilot (rehearsal / gig quality)**

| Decision | Recommended default | Consequence |
|---|---|---|
| DEC-11 Proposer cancels confirmed rehearsal | Yes, the proposer **may** cancel their own confirmed rehearsal | Small rules exception (event delete by the proposer only for `reh-{id}`); fewer "ask an admin" moments |
| DEC-13 Notice recipients | Everyone in the band (current) | Simple and predictable; no per-vote filtering |
| DEC-9 Confirm with conflicts | Allow, with conflicts shown first (current) | Leaders stay in control; r968's "any No deletes" is not carried forward |
| DEC-7 Reminder schedule | Keep 24 h then 10 h; **max 3 automatic reminders**; quiet hours 22:00–08:00 band time; stop 2 h before the earliest date | Needs a band time zone; fewer nags |
| DEC-10 Manual reminders | Proposer + owners/admins (current) | No change |
| DEC-14 Wording / canceled on Calendar | Remove from Calendar (current); notice wording as in the sample guide | No change |

**Pay (any time before pay is promoted to customers)**

| Decision | Recommended default | Consequence |
|---|---|---|
| DEC-1 Who sees pay | Owners/admins/members, not guests (current) | — |
| DEC-2 Who edits pay | Add owner/admin edit/delete UI (PAY-1); members add | Closes PAY-1 |
| DEC-3 Pay in chat | Not in band chat (current) | — |
| DEC-5 Leftover cents | Roster order (current), stated in exports | — |

---

## 5. Build tools and business costs

### 5.1 Current workflow

| Tool | What it does well | Gap |
|---|---|---|
| Claude Code (cloud sessions) on this repo | Long slices with tests, audits and docs; each slice ends in a pushed, tested commit | Cannot touch a real phone; sessions are ephemeral (dependencies reinstalled; no environment setup script saved) |
| GitHub (branch + manual pushes) | History, review | **No CI**: the full suite (≈15 min) runs only when an agent runs it. Production deploys are a push to `main` on Pages. |
| Firebase emulators + rules-unit-testing | Real rules, transactions and multi-user races, offline-safe | The production rules file isn't the tested one; Storage and Functions emulators are unused |
| Playwright (Chromium, phone viewport) | Real screens, multi-device, clock, offline, downloads | Chromium only: **no WebKit/iOS Safari**. No accessibility or visual-regression checks. Screenshots are reviewed by eye only. |

### 5.2 Gaps, and the tool that closes each

| Gap (evidence) | Existing alternative | Recommendation | Cost |
|---|---|---|---|
| Unlabelled buttons, contrast, focus (UI-10) | Manual review | **@axe-core/playwright** in the existing browser tests | Free (open source; licence in 5.3) |
| Layout regressions (the r829 CSS squashing "Edit proposal" was caught only by a screenshot) | Screenshots by eye | Playwright's built-in `toHaveScreenshot` on ~15 key screens | Free; no new tool |
| Suite runs only when someone remembers | Agent runs `npm test` | **GitHub Actions** workflow: unit + rules + browser on every push to dev branches | Within free minutes or small overage (see 5.3) |
| iOS Safari differences (`:has()`, date/time pickers, share sheet, PWA install, push) | Playwright WebKit (approximation, free) | Add the Playwright **WebKit** project now. A **real device session** per release: a band member's iPhone + Android with a written checklist (PH-*). Rent a device cloud only if the manual matrix proves too slow. | WebKit free; device cloud is a monthly subscription (5.3) |
| Nobody knows when production breaks | — | Minimal: `window.onerror` + `unhandledrejection` → `bands/{b}/diagnostics` (rules: write own, owners read), daily summary. A hosted error tool only if this proves insufficient. | Firestore writes only |
| No offline test | — | Playwright `context.setOffline(true)` (free) | Free |

### 5.3 Costs — verified prices

**How these were checked:**
- "Fetched": read from the live official page on 2026-11-29.
- "Search excerpt": this session's network blocked the page, so the figure comes from the search engine's excerpt of the official page. **Re-check before budgeting.**
- All prices are USD before tax; Firestore rates are for us-central1.

| Item | Price / term | Source | Check |
|---|---|---|---|
| Firestore free quota | 50,000 reads, 20,000 writes, 20,000 deletes per day; 1 GiB stored; 10 GiB/month egress (one database per project) | cloud.google.com/firestore/pricing | Fetched |
| Firestore paid | $0.03 / 100k reads · $0.09 / 100k writes · $0.01 / 100k deletes · ≈$0.15 per GiB-month | same | Fetched |
| Firestore backups / PITR | Need billing. Backup ≈$0.03 per GiB-month; restore $0.20/GiB; PITR ≈$0.15 per GiB-month (7 days) | same | Fetched (PITR window: search excerpt) |
| Auth (email/social) | Free up to 50,000 MAU, then $0.0055/MAU. SMS sign-in is billed per message and needs billing. | cloud.google.com/identity-platform/pricing | Fetched |
| Cloud Functions 2nd gen | Free per billing account per month: 2M requests, 180k vCPU-s, 360k GiB-s. Then $0.40/M requests, etc. **Functions require Blaze.** | cloud.google.com/run/pricing | Fetched (Firebase's FAQ gives different free amounts: check) |
| Cloud Scheduler | 3 jobs free per billing account; $0.10/job/month after | cloud.google.com/scheduler/pricing | Fetched |
| **Cloud Storage for Firebase** | **Requires the Blaze plan** (since Oct 2024 for new buckets; Spark `appspot.com` buckets lost access 2026-02-03). New-bucket free tier: 5 GB-months, 100 GB/month download (US regions). Paid: ≈$0.02/GiB-month, $0.12/GiB egress | firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024; cloud.google.com/storage/pricing | Blaze rule: search excerpt · paid rates: Fetched |
| Firebase Hosting | Spark 10 GB stored, 360 MB/day transfer; Blaze $0.026/GB stored, $0.15/GB transfer (sources disagree on the Blaze free transfer) | firebase.google.com/pricing | Search excerpt |
| **GitHub Pages** | Terms: "not intended for or allowed to be used as … providing commercial software as a service (SaaS)". 1 GB site, 100 GB/month soft bandwidth | GitHub additional-products terms; Pages limits doc | Search excerpt |
| GitHub Actions | Free plan (private repo): $12/month included (~2,000 Linux 2-core minutes); Linux 2-core $0.006/min | docs.github.com billing | Search excerpt |
| GitHub Team | $4/user/month | github.com/pricing | Search excerpt |
| Apple Developer Program | $99/year; App Store 30% (15% Small Business Program / subscriptions after year 1) | developer.apple.com | Fetched |
| Google Play | $25 once; subscriptions now 10% service + 5% Play Billing in US/UK/EEA (from 2026-06-30) | support.google.com / Android Developers blog | Search excerpt |
| Stripe | 2.9% + 30¢ per US card charge; Billing 0.7% of billing volume | stripe.com/pricing, /billing/pricing | Search excerpt |
| Push | FCM no cost. OneSignal Free: web push without a subscriber cap per org (≤10k per send); Growth $19/month + usage | firebase.google.com; onesignal.com/pricing | Search excerpt |
| iOS web push | Only for web apps added to the Home Screen, iOS 16.4+, permission from a tap; no Apple membership needed | developer.apple.com (web push) | Fetched |
| Real devices | BrowserStack Live ≈$39/month (excerpts inconsistent); Sauce Labs Live $39–49, Real Device Cloud $199–249/month | vendor pricing pages | Search excerpt |
| Playwright / axe | Free: Apache-2.0 / MPL-2.0 | GitHub licences, npm | Fetched |
| Claude (Claude Code included in paid plans) | Pro $20/month ($17 annual); Max $100/month; Ultra $200/month; Team $25/seat/month ($20 annual) | claude.com/pricing | Fetched |
| Domain name | Not researched; registrar-dependent | — | Unverified |

**Consequential terms**
1. **GitHub Pages can't host the paid product.** Its terms exclude commercial SaaS. Out of Time's free use today is a different case, but subscription bands need **Firebase Hosting** (or similar) before payments, ideally from Release A, so the pilot runs where customers will.
2. **Blaze is required** for Cloud Functions (invites, band creation, reminders), Cloud Storage (band images) and backups. The free amounts still apply on Blaze, so small bands cost cents. But a billing account, budget alerts and a spending cap plan are needed from Release A.
3. **App stores are optional.** As a PWA we avoid the 15–30% store commission and the $99/year fee. iOS push still works for Home-Screen installs.

**Cost to build (monthly, while developing)**

| Item | Estimate | Notes |
|---|---|---|
| Claude plan | $20–$200 | Pro is enough for one slice at a time; Max/Ultra if slices run daily. Fetched prices. |
| GitHub | $0 (Free) or $4/user (Team) | CI: a full suite is ≈15 min ≈ $0.09 on a 2-core runner. 100 runs ≈ $9, inside the $12 allowance (search-excerpt prices). |
| Firebase dev/staging project | ≈$0 | Emulators are free; a staging project on Blaze stays inside the free tiers. |
| Real-device testing | $0–$39+ | Start with band members' own phones and a checklist; rent only if needed. |
| Apple/Google store fees | $0 | Only if a store app is built later ($99/year, $25 once). |
| Domain | unverified | Typically a small annual fee; not researched. |

**Cost to serve paying bands (per band per month)**

Assumptions (stated so they can be replaced with measurements):
- 6 members; each opens the app 5 times a day.
- A cold open runs today's listeners: about 600 document reads (library + song details ≈ 300, events ≈ 60, chat 100, setlists, proposals, roster, pay, contacts …).
- 200 writes a day per band.
- 200 MB of images per band, each member downloading 1.5 MB of images per open without caching.
- The app shell is ≈3 MB per cold open (`index.html` alone is 2.5 MB).

| Item | Without caching (today's code) | With Firestore persistence + service worker (Release C) |
|---|---|---|
| Firestore reads | 6 × 5 × 600 × 30 = 540k → **$0.16** | ≈150k → $0.05 |
| Firestore writes / storage | 6k writes → $0.01; ≈20 MB stored → <$0.01 | same |
| Image storage | 0.2 GB → $0.004 | same |
| Image downloads | 1.35 GB → **$0.16** | ≈0.2 GB → $0.02 |
| Hosting transfer (app shell) | 2.7 GB → **$0.40** | ≈0.2 GB → $0.03 |
| Functions + Scheduler | Reminder sweep every 15 min (2,880 runs/month total, shared by all bands) → free tier | same |
| Auth, push (FCM) | $0 | $0 |
| **Infrastructure total** | **≈$0.75 per band** | **≈$0.15 per band** |
| Stripe on an $8/month plan | 2.9% + 30¢ + 0.7% ≈ **$0.59** | same; on an $80 annual plan ≈ $3.18/year (≈$0.27/month) |

- **Free tiers:** the Firestore free tier (50k reads/day per project) covers the first ~2 bands at today's read rate; after that, costs scale roughly linearly as above.
- **The dominant costs:**
  - **payment fees** (monthly plans; annual billing halves them)
  - **app-shell and image transfer without caching**
- **What it means:** Release C's offline work also cuts serving cost roughly 5×.
- **Not included:** support time, taxes, chargebacks and refunds, backup storage (≈$0.03 per GiB-month, a few cents per band), and a domain.


---

## 6. Release sequence

### 6.1 What each audience needs

| Tier | Must have |
|---|---|
| **Out of Time, everyday use** (today's users) | Keep r968 stable. Fix ICS dates (EXP-1/2), CSV hygiene (EXP-8), labels (UI-1/10). Real-phone pass on rehearsal/availability once private bands reach Out of Time. Move Out of Time into `bands/out-of-time` **only after** Release A's sign-in, with a migration dry run. |
| **Independent band, hands-on pilot** | Sign-up, create band, invite link, band picker, roster/roles UI, production rules for bands, neutral branding + own photo/logo, import songs verified, Help (core articles), offline Gig mode, push or a clear "open the app" fallback, error capture, backups, whole-band export, and a support contact. |
| **Before taking payment** | Billing (plans, trial, failed-payment grace, read-only lapse), cancellation + deletion, terms/privacy policy, account deletion, ownership transfer, a restore drill done, CI + accessibility gates, a support process with response targets, pricing page. |

### 6.2 Ranked blockers

1. No accounts or sign-in (production identity is "tap a name").
2. No band creation, ownership, invites or band picker. Everything is seeded (section 1).
3. Production rules: r968 collections are recorded as open (re-verify in the console), the API key is public in `index.html` (normal for Firebase, so rules are the only protection). **2026-12-03:** the band rules plus r968's collections are now generated for production, open and locked (`production/`, SW-U3/SW1), with a switch-over checklist (`production/SWITCHOVER.md`); not deployed — Rich deploys them on the day (RELEASE-PLAN.md §4).
4. Hosting: GitHub Pages' terms exclude commercial SaaS; the paid app needs Firebase Hosting (or similar) and a Blaze billing account.
5. Out of Time branding everywhere (BR-1–4, EXP-11, manifest scope).
6. No offline/Gig mode, no error capture, no backups drill.
7. No roster/role/ownership UI (ISO-14, transfer).
8. No push for private bands (ISO-13 / PH-16).
9. Images in Firestore documents. Band uploads now work (Release B, first version), but they still live in Firestore records, not Cloud Storage.
10. No Help, no support channel.
11. No billing, cancellation or terms.
12. **One big `index.html` (MUST circle back before taking payment; the owner asked, Dec 10).** About 51,900 lines / 2.5 MB that every phone downloads before anything shows. Growth is capped at 54,800 lines by CI and new code goes in `js/` modules, but that only stops it getting worse. Before paid launch: (a) bundle and compress the published app (target under 1 MB on the wire); (b) load each tab's code when the tab is opened; (c) move Calendar, Songs and Setlists out into their own modules and lower the CI cap each time. About 1–2 weeks. Tracked as ARCH-INDEX-SPLIT in CHECKLIST.md. *Steps 1–2 done Dec 21:* styles moved to css/, the main script to js/oot-app.js (53,695 → about 2,050 lines, cap 2,200). *Step 3 (Dec 21):* measured cold open on Fast 3G at 40.5 s / 7 MB; five oversized icons were 5.5 MB of it. Resized (no visible change): 17.1 s / 1.8 MB. Next: minify js/oot-app.js at publish (626 KB gzipped), skip the hidden Out of Time logo for private bands, then per-tab loading. *Proof:* cold open on a throttled phone profile (Fast 3G) measured before and after; the cap lowered in `.github/workflows/staging-checks.yml`; the full suite green.

### 6.3 The next three releases

**Release A — "Sign in and start a band"**
- **Musician-visible result:** a bandleader creates an account and a band in the app, shares an invite link, and a musician joins on their own phone and lands in that band's Home.
- **Modules that change together:**
  - **Auth UI:** email link + Google (Apple in Release C if needed).
  - **Callable Cloud Functions:** `createBand`, `createInvite`, `acceptInvite`, `setRole` (server-side, so memberships remain server-created).
  - **Rules:** production-ready `bands/**` rules, deployed to a **new or staging project first**.
  - **Band picker:** wires `ootSwitchBand()` and remembers the last band.
  - **First-run:** neutral first screen and manifest (name and scope from the deploy config).
  - **Mates:** Invite and Roles screens.
  - **Help:** skeleton with 6 articles.
  - **Out of Time:** keeps r968 until migration.
- **Dependencies:**
  - Blaze billing on the project (Functions; see 5.3).
  - **Firebase Hosting** for the customer-facing app: GitHub Pages' terms exclude commercial SaaS.
  - DEC-12, DEC-6, DEC-8 and DEC-4 defaults.
- **Effort:** about 4–5 agent slices of the size we've been running (1–2 weeks of elapsed time with review), plus 1 real-phone session.
- **Acceptance test (no seeding):**
  1. Start emulators (Auth, Firestore, Functions).
  2. Context A signs up through the UI, creates "Night Owls", copies the invite link.
  3. Context B opens the link, signs up, accepts.
  4. Both see each other in Mates; A makes B an admin.
  5. B adds a gig; A sees it.
  6. A third, uninvited account is refused every read.
  7. The test fails if any fixture writes to Firestore directly.

**Release A status (development branch, first usable version)**
- **Built:**
  - accounts turned on by a deploy setting (`OOT_ACCOUNTS`; production unchanged)
  - email + password sign-up and sign-in, and password reset
  - Create my band (owner)
  - invitation links (7 days, cancelable)
  - join with an invitation
  - one band → straight in; several → chooser and Switch band
  - sign out
  - short in-context help for creating, joining and expired/canceled links
  - neutral imagery for private bands
  - Out of Time-only features switched off for private bands
- **Approach change:** creating bands, invitations and joins are client writes **checked by the database rules** (R14), not Cloud Functions. Release A therefore needs **no Blaze plan and no server code**. Revisit if email invitations or server-side checks become necessary.
- **Staging kit (built, not deployed):** `staging/` contains:
  - a build with accounts on and the staging config
  - no push
  - a distinct name, icon and STAGING ribbon
  - the sign-in library added (ONB-9)
  - a guarded deploy script

  The start-up "back to Home" bounce is fixed (ONB-5). Waiting on the staging Firebase project (ONB-10) and the two-phone test (`staging/README.md`).
- **Still to do for Release A:**
  - deploy to a **staging Firebase project** + Firebase Hosting, with the production rules file and the `memberships.uid` collection-group index (`workspace-proof/firestore.indexes.json`)
  - Google/Apple sign-in (optional)
  - roles screen (make admin / remove)
  - real-phone pass (password managers, invite links opened from Messages/WhatsApp/email, add to Home Screen)
  - Out of Time migration plan

**Release B — "Make it ours, and know how"**
- **Musician-visible result:** the band has its own name, logo, Home photo and flyer backgrounds; members manage their profiles; every screen has a ? with searchable help; the song list imports from a paste or CSV.
- **Modules that change together:**
  - Media library (Storage + rules + uploader/cropper).
  - Band settings.
  - Neutral flyer templates and the Out of Time template pack.
  - Remaining shared areas moved into the band (announcements, suggestions, important dates, notifprefs), then the DEC-12 switch.
  - Help centre (full article set + CI gate).
  - Import verified (UNT-5).
  - Export-everything archive.
- **Dependencies:** Release A; Cloud Storage (requires Blaze, see 5.3); image-rights wording in the terms.
- **Effort:** about 5–6 slices, plus 1 real-phone session (camera/library picker, HEIC, crop).
- **Acceptance test:**
  1. In a fresh band, the owner taps the Home placeholder and uploads a PNG with transparency and a photo with GPS EXIF.
  2. Crop, then save.
  3. A member sees the new Home photo.
  4. The stored file has no GPS data.
  5. An existing flyer still shows the old photo and offers "Re-make".
  6. Help search "photo" finds "Change your Home photo" from the Home ? button.

**Release B status (development branch, 2026-11-29): band images and gig flyers built** (3.2, 3.2a)
- **Done locally**, with no account, photos, billing or purchase from Rich:
  - Home photo, logo and portraits
  - the upload/crop path for photos and AI art
  - private per-band media
  - the band flyer editor with phone and print layouts
  - venue memory and assisted lookup through a provider interface
  - saved flyers that don't change
  - open, download and send to band chat
  - the in-context guides **Change band photo**, **Make a gig flyer**, and **This flyer vs. the band photo**
- **Acceptance steps above, as of now:**
  - Steps 1–3: done (browser tests BF1, BF2).
  - Step 4: originals are re-encoded on the phone, which drops EXIF. Not yet proven with a GPS-tagged real photo (CHECKLIST BRD-4).
  - Step 5: done differently. A saved flyer keeps its photo and says so; "Re-make" isn't built.
  - Step 6: the Help centre isn't built.
- **Still to do for Release B:**
  - image picker for Home and logo, plus delete/usedBy (3.2)
  - Cloud Storage move (Blaze)
  - live venue search (3.2b)
  - band settings (colours, links)
  - remaining shared areas moved into bands
  - Help centre
  - import
  - full export
  - a real-phone pass (camera/library picker, HEIC, Samsung share sheet, print from a phone)

**Release C — "Rehearsal and gig night, reliably"**
- **Musician-visible result:**
  - The setlist, gig details and contacts open in a basement with no signal.
  - Phone notifications arrive for confirmed/canceled rehearsals and reminders (iPhone: after Home Screen install).
  - Leaders can move a confirmed rehearsal and transfer leadership.
  - The band can export everything.
- **Modules that change together:**
  - Firestore persistence + service-worker app shell + Gig mode.
  - Band-scoped push (topic per band/member; consent).
  - Backend reminder schedule enabled with DEC-7 limits.
  - Error capture + daily summary.
  - Managed backups + restore runbook.
  - CI (GitHub Actions) with axe + screenshots + WebKit.
  - Transfer ownership; remove member; "move rehearsal".
- **Dependencies:** Releases A and B; push provider choice; Cloud Scheduler (5.3).
- **Effort:** about 6 slices, plus 2 real-phone sessions (offline at a venue, push on iOS and Android).
- **Acceptance test:**
  1. Load the band, go offline, reload.
  2. Tonight's setlist and gig details render.
  3. Edit a setlist offline, go online, and the edit syncs.
  4. Then in the emulator: cancel a confirmed rehearsal, and the push handler receives exactly one message per member (stubbed sender).
  5. A restore drill on a scratch project passes the smoke suite.

**Before payments (Release D, after the pilot):**
- Stripe Billing: web checkout for the PWA, avoiding app-store commission while there is no store app.
- Plans and trial; failed-payment grace → read-only enforced in the rules.
- Cancellation → export → scheduled deletion.
- Terms and privacy policy; account deletion.
- Support process.

### 6.4 Pilot milestone (after Release B, before C is complete)

**"Riley test".**
- **Who:** a bandleader outside Out of Time (a friend's band, fictional data at first, then real) using only the app and its Help. The developer observes and does not help.
- **Steps:**
  1. Opens the public link on her phone and creates an account.
  2. Creates her band.
  3. Adds a logo and Home photo.
  4. Pastes in 20 songs.
  5. Adds a gig.
  6. Builds and links a setlist.
  7. Invites one musician by text message.
- **The musician:**
  1. Joins from the link.
  2. Installs to the Home Screen, following Help.
  3. Marks one evening unavailable.
  4. Votes on Riley's rehearsal proposal.
- **Riley then:** confirms a date, and both see it on Home; then opens tonight's setlist at the rehearsal.
- **Pass criteria:**
  - No developer help.
  - Every stuck moment logged with the screen and Help article she looked for.
  - Zero data from Out of Time visible.
  - The automated version of this script (Release A + B acceptance tests chained) is green on the same commit.

---

## 7. Reasons a working band would switch

**The bet (Rich, 2026-11-29):** make the app the place a musician checks before walking out the door. Open it and you know:
- where to go and what time to arrive
- what changed and which setlist is current
- whether anyone needs an answer from you

The leader stops chasing people one by one. The beta questions that matter:
1. Did the leader enter the change **once**?
2. Did every affected musician find the current information?
3. Did the leader still feel they had to send a parallel group text?

### 7.1 One real cycle, step by step

The evidence column is from this branch's code and tests, not plans.

| Step | What the leader repeats today | What each musician needs to know | Reuse | One measurable improvement |
|---|---|---|---|---|
| **1. Book the gig** | Types venue, address and times into Calendar; re-types them in the group text; keeps the booking contact in their own phone | Date, venue, call/load-in time | Calendar gig sheet (`gd-loadin`, `gd-settime`, `gd-contact` now "Booking contact (private)"), venue memory (`bands/{b}/venues`, BF1) | Second gig at a remembered venue: address typed **0 times** (proven in BF1 for flyers; extend to the gig sheet) |
| **2. Poll the band** | Asks in the group text, tallies replies, chases non-responders | "Do I owe an answer?" | Rehearsal proposals: vote, **Still to respond**, Remind (RS1–RS10); availability conflicts (AB1–AB5) | Gigs get the same "Can you play?" poll; leader sends **0 individual follow-ups** for people who already answered |
| **3. Rehearse** | Re-explains decisions ("end after the second chorus") at the next rehearsal | The decision, on the right song | Agendas (`agendas`), shared song details (`songdetails`), personal notes (`personalNotes`, private by rules R3) | A decision made Tuesday is visible on that song in Saturday's setlist; count of decisions re-asked = 0 |
| **4. Promote** | Re-makes the flyer for each gig; finds the venue logo again | Nothing (leader task), but bandmates share it | **Band flyer editor** (this release): from the gig, venue artwork remembered, phone + print, send to band chat | Second flyer at the same venue: **no re-entry of venue details or artwork** (BF1); flag an outdated flyer when the gig changes (BRD-5) |
| **5. Change the call time** | Texts everyone; answers "wait, what time?" individually; can't tell who saw it | Old time → new time, and that it's confirmed | Gig sheet, band chat, Band Activity, reminder outbox (written once, R10), cancellation notices with "Got it" (RS9) | **One entry** updates gig + Home; acknowledgments visible; follow-up only to those outstanding (first build, 7.3) |
| **6. Bring in a sub** | Forwards address, setlist and charts by text; must remember not to share pay | One show: call time, parking, dress, setlist, charts, contact | Guest role (read-only; can't see proposals/pay, rules R4/R9), invitation links (7-day, revocable) | A sub gets **one show packet** that expires after the show; nothing else is visible (new: per-show access) |
| **7. Perform with weak signal** | "What's next, and in what key?" shouted across the stage | Current setlist, keys, cues, offline | Setlists, song keys, personal notes | Setlist and gig details open with **no connection** after one prior load. Today: **not possible** (no Firestore persistence; `enablePersistence` absent; COM-4) |
| **8. Pay the lineup** | Calculates splits by hand when a sub played or the split isn't equal | "What do I get, and has it been paid?" | Pay log with cent-exact splits (`js/oot-money`, PC tests), CSV export | Payout tied to **who played** (lineup), fixed fees and unequal shares; each player sees their own line, marked paid |
| **9. Book the venue again** | Looks up the old texts for load-in notes and contact | "Load through the alley" | Venue memory (public details + approved artwork); gig notes (`notes`) | "Remember for next time at this venue" notes come back automatically; **0 searches through old messages** |

### 7.2 Opportunities, ranked

**Scores** (1–5):
- **Value:** how strongly a band would switch for it.
- **Frequency:** how often a band uses it.
- **Effort:** 5 = easiest.

| Rank | Opportunity | Value | Freq | Effort | Evidence from the app today |
|---|---|---|---|---|---|
| 1 | **Gig change + acknowledgment** (start: load-in time) | 5 | 4 | 3 | `saveGigSheet` writes the gig and calls `notifyBand`, which **returns immediately for private bands** (no notice of any kind). Rehearsal cancellation notices + "Got it" already prove the acknowledgment pattern (RS9, R12.3). |
| 2 | **Home: My next show / What needs my answer?** | 5 | 5 | 3 | Home already has the next-gig card and rehearsal cue (`renderHomeRehearsalCue`), but no call time, no "changed since your last visit", no list of owed answers across features. |
| 3 | **Offline show view** (setlist, keys, gig details) | 5 | 3 | 3 | No Firestore offline persistence; the service worker caches the shell only. COM-4. |
| 4 | **Notification categories, digest/mute, quiet hours, On stage** | 4 | 5 | 2 | Private bands send **no push** (PH-16). r968's `notifprefs` are keyed by **name** in a shared collection, so they can't be reused as-is. |
| 5 | **Conversations attached to a gig/rehearsal/song; pin a decision** | 4 | 4 | 3 | Messages already carry `shareType`/`imageKind` (setlists, flyers), so a `ref: {kind, id}` field fits the same shape. There is no pin or search. |
| 6 | **Rehearsal decisions that follow the song** | 4 | 3 | 3 | Agendas hold songs + notes; song details have shared notes; personal notes are private (R3). Not linked: an agenda note doesn't appear on the song. |
| 7 | **Gig notes in three places** (this show / venue memory / leader-only) | 4 | 3 | 4 | Gig has one `notes` field visible to every member, including guests. Venue memory exists (this release). |
| 8 | **Substitute show packet** | 4 | 2 | 2 | Guest role exists but is band-wide; invitations are band-wide. Needs per-show access in the rules. |
| 9 | **Published setlists with change highlights** | 3 | 3 | 3 | Setlists save live, with no versions; Setlist sharing to chat exists (CH tests). |
| 10 | **Payout exceptions** (sub, fixed fee, unequal) | 4 | 2 | 3 | Pay splits are equal across the roster (`_ootPayRoster`); no lineup per gig. |
| 11 | **Song spreadsheet import with duplicate preview and undo** | 3 | 1 | 3 | An import exists (UNT-5, unverified for bands); no preview/undo. |
| 12 | **Outdated flyer flag; caption** | 3 | 2 | 4 | Saved flyer stores its text, so a comparison with the gig is cheap (BRD-5). |
| 13 | **Ownership handoff + band export** | 3 | 1 | 3 | No transfer (ONB-4); exports are per-area (CSV/ICS/VCF). |

**Found in the app while walking the cycle (beyond the list above):**
- **No notice at all for gig edits in private bands.** `notifyBand` exits early in band mode, so today a changed load-in reaches nobody unless the leader texts. This is the strongest argument for rank 1.
- **Gig notes are readable by guests**, so a sub would see the band's private notes (rules: `gigdetails` read = activeMember). Rank 7 and 8 must fix this together.
- **A chat draft is not cleared when switching bands.** `ootSwitchBand` clears messages and threads but not the composer (`#cin`), so a half-typed message could be sent to the other band (section 8).
- **There is no "lineup" anywhere** (0 matches). Pay, notices and the sub packet all need "who is playing this show".

### 7.3 First build: the gig change and acknowledgment workflow

The detailed plan is in [GIG-CHANGE-PLAN.md](GIG-CHANGE-PLAN.md):
- **Story:** a leader changes load-in time from chat or the gig screen.
- Gig and Home show the same new time.
- Only the affected lineup is notified, and each musician acknowledges once.
- The leader follows up only with those still outstanding.
- Also covered: quiet hours, muted chat, a musician in two bands, duplicate prevention, offline reopen, and the local-vs-phone proof split.

**Order after it:**
1. Rehearsal decisions that follow the song.
2. The offline show packet.

### 7.4 Notification sounds: what we promise

- **Three experiences:**
  - an optional sound for important changes (schedule, cancellation)
  - a quieter treatment for mentions and DMs
  - silent routine activity
- **Supporting tools:**
  - **Test my alerts**
  - **On stage** (silence routine alerts for the set)
  - an in-app inbox that keeps a record even when the phone is muted
- **Custom tones are a device-test item, not a promise.**
  - The Web Push / Notifications API has no dependable cross-platform custom-sound option.
  - iOS supports push only for Home Screen web apps (16.4+) and applies Focus.
  - Android Chrome uses the site's notification channel settings.
- **Verify on Rich's Galaxy and Sara's iPhone** before advertising distinct sounds. Live push for private bands is still pending (PH-16).

## 8. Musicians in multiple bands

**Principle:** one musician, one login, and a clearly labelled space for each band. A musician who likes the app brings it to their next band.

### 8.1 What works today

Verified on this branch (OB4, CH4, R14):

| Step | Status | Proof / shortcut |
|---|---|---|
| Accept a second band's invitation with an existing account | **Works.** Signed-in Rich opens Mary's link → Join → lands in Mary's band | OB4, through the screens |
| Different roles per band | **Works.** Chooser shows "Mary and the Mavericks · Member" and "Out of Time · Owner" | OB4; rules per membership (R14) |
| Chooser on opening; **Home ⋮ → Switch band**; **Home ⋮ → Create another band** | **Works** (Switch only with 2+ bands) | OB4 (Switch). "Create another band" is in the menu, **untested** in the browser |
| Switching clears the previous band's chat, roster, identity and recipients | **Works** | CH4, but **CH4 calls `ootSwitchBand` with `page.evaluate`** and seeds both memberships (shortcut) |
| Switching with a band editor open | **Fixed in this release** for the photo/flyer/venue sheets (they now close on switch) | Code only; **no test yet** (MB-2) |
| A chat draft typed before switching | **Gap:** the composer (`#cin`) isn't cleared, so the draft follows Dana to the other band | Code trace; no test (MB-1) |
| Which band am I acting in, at Send time? | **Gap:** Home shows the band name; the other tabs don't name the band; the composer says "Message..."; share sheets say "Send to Band Chat" without the band | Code trace (MB-3) |
| Notifications opening the right band/item | **Not possible yet**: no push for private bands (PH-16), no deep links to a band | — |
| Reuse my profile (name, portrait) in a new band | Name: typed again on Join (prefilled from the account). Portrait: uploaded per band | OB1 (name prefill) |
| A personal agenda across bands; private conflict warning | **Not built.** Availability conflicts work **within** one band (AB tests) | — |
| Developer help needed? | None for join/switch/create. Staging deploy and phones remain (ONB-10, ONB-1) | — |

### 8.2 Improvement 1: the active band is unmistakable

- **Switcher on every main screen:**
  - band name + logo (from this release's branding) at the top of Home, Calendar, Songs, Setlists, Chat, Mates and Pay
  - tap to switch; rows like "Out of Time · Member" and "Mary's Band · Admin"
  - **Join a band** and **Start another band** inside the switcher
- **Accent colour:**
  - an optional band colour (band settings)
  - the written name is always shown; colour is never the only cue
- **Destinations that name the band:**
  - composer placeholder **Message Mary's Band** / **Message Avery (Mary's Band)**
  - share sheets: **Send flyer to Mary's Band**
  - **No extra confirmation** on each message.
- **Drafts stay with their band:**
  - the composer and open editors are saved per `bandId` (local only) and restored when Dana returns
  - Switching with an editor open (setlist, flyer, availability, proposal) asks "Keep editing in Out of Time / Switch and keep a draft".
  - Never write to the other band.
- **Notifications:**
  - The title starts with the band: **Mary's Band · Friday load-in moved to 5:00**.
  - The payload carries `{bandId, kind, id}`. Tapping switches to that band (shown on screen, not silent) and opens the item.
  - Reading clears that band's unread count only.
  - Mute is per band and per category.
- **Edge cases:**
  - **Old notification after leaving a band:** "You're no longer in Mary's Band" (the membership check fails); nothing is shown.
  - **Notification for an item since deleted:** opens the band with "This gig was removed".
  - **Two devices:** drafts are per device, by design.

### 8.3 Improvement 2: My week and the private conflict warning

- **My week (personal agenda):**
  - Built on the client from each band Dana belongs to (her memberships; each read is checked by that band's rules), not a shared collection.
  - Every item carries its band label.
  - Tapping an item switches to that band and opens the item.
  - Bandmates never see Dana's other bands.
- **Private conflict warning:**
  - While Dana votes **Yes** on Out of Time's Friday rehearsal, the app checks her other bands' confirmed events and shows **only her**: "You already have a commitment 7–10 PM (Mary's Band)".
  - She chooses one:
    - answer Yes anyway
    - answer No with an optional note
    - mark herself unavailable (without the reason)
  - Out of Time receives only her answer or availability. It never receives the other band's name, venue, time or fee.
- **Profile reuse:**
  - On Join or Start another band, offer "Use my name and portrait from Out of Time".
  - Copying makes a new image in the new band's private media (no cross-band reads).
- **Helping another leader start:**
  - Dana can Start another band for Mary; Dana is the owner.
  - **Transfer ownership** (needs ONB-4) makes Mary the owner and Dana an admin or member.
  - The switcher shows who owns each band.

### 8.4 Acceptance story

- **Setup:** Dana is a **member** of Out of Time and an **admin** of Mary's Band. Both bands have an event on Friday.
- **Pass:** every step below through the screens on two accounts' phones (emulators), with no `page.evaluate` switching.
  1. Dana opens **My week**: Friday shows both, each labelled.
  2. Out of Time's leader proposes Friday 7–10 PM. Dana taps **Yes** and sees the private conflict warning. She answers **Can't make it**; Out of Time's leader sees "Dana: can't" and nothing about Mary's Band.
  3. Dana replies in Out of Time's chat; the composer says **Message Out of Time**.
  4. A notification from Mary's Band ("load-in moved") opens Mary's Band and that gig. Out of Time's unread count is unchanged.
  5. Dana shares a flyer: the sheet says **Send flyer to Mary's Band**, and it lands only there (as CH3 proves for one band).
  6. A draft typed in Out of Time before switching is still in Out of Time afterwards and never appears in Mary's Band.
  7. **Neither band can read the other's events, drafts, recipients or artwork** (rules R15.3 and R13 patterns, plus `__fsTop` checks).

### 8.5 What's proven, the gaps, and the smallest release

- **Proven today:**
  - joining a second band with one account
  - per-band roles
  - chooser and Switch band
  - per-band data isolation (OB4, CH4, R14, R15)
  - band artwork private per band (BF1, R15.3)
- **Gaps:**
  - MB-1 drafts leak across a switch
  - MB-2 no test of switching with an editor open
  - MB-3 no band label at Send / share time
  - MB-4 no push or deep links
  - MB-5 no My week
  - MB-6 no cross-band conflict check
  - MB-7 no profile reuse
  - MB-8 no ownership transfer
  - **CH4 uses `page.evaluate` to switch.**
- **Smallest release that delivers the story:**
  1. Switcher with name + logo on every tab.
  2. Band-named composer and share destinations.
  3. Drafts per band (MB-1).
  4. Switch-with-editor handling (MB-2).
  5. My week (client-side, read-only) with the private conflict warning on rehearsal votes.
  6. **Defer:** push deep links (they need live push, PH-16); acceptance step 4 runs with the in-app inbox until then.
  7. **Defer:** ownership transfer, unless a pilot band needs it.

## 9. Release status: from a changed gig plan to a prepared musician (2026-11-30)

Built on `claude/peaceful-maxwell-hw7kjr`. Local emulators, fictional people. Details are in CHECKLIST.

| Milestone | Commit | What works |
|---|---|---|
| M1 band identity and drafts | `12b3351` | Band bar on every screen; drafts per account, band and conversation; destinations named; Roles |
| M2 gig changes | `89cffb8` | Change once; chosen recipients; Read vs Got it per change; follow-up only to those waiting; cross-band notices; cancel once; flyer review |
| M3 notes and Tonight | `c287856` | Venue notes for next time; Tonight with two shows to choose from; show view with arrival, entrance, setlist, band notes and my cues; honest offline line |
| M4 setlists | `648ae41` | Published versions with musician-language changes and their own Got it; set breaks and the encore; stage exports with their version on every page |
| M5–M6 social and notifications | this commit | Share to social with truthful statuses and replacement posts; My notifications with mute, quiet hours and On stage |

**Next build recommended: the lineup and the leader-only booking contact (GCH-1, GCH-2).**
- **Lineup:** "who's playing this show" is the missing record behind notices, pay and the sub packet.
- **Booking contact:** needs a leaders-only home before any pilot band enters a real phone number.
- **After that:** offline persistence (SHOW-1) and live push (PH-16), both with phone sessions.


## 10. Home reminders and Back (2026-11-30)

- **Home reminders:** match r968 in all four event states, with the private band's fixes (REM-1…5). r968's No Gig card is fixed text since r778. **Rich decides** whether rotation comes back.
- **Back:** a return trail and a one-level phone Back for private bands (BACK-1, BACK-2). Link returns now survive a full song and keep the band, search and row (BACK-3…6). Bands have their own Home Facebook / Instagram links (BACK-7).
- **Open:**
  - the r968 (no-band) Back behaviour, Rich's call
  - offline persistence (SHOW-1), still next after the lineup and booking contact

## 11. Booking to show night (2026-11-30)
- **Built:**
  - ✎ Edit gig from every door
  - **Save changes** review: what changed, who's told, and what needs attention (flyer, setlist)
  - setlist names follow a date move
  - flyer "Update flyer" line on the Calendar card
  - show view with Sound check and Time TBD
  - rehearsal moves offer a band chat line
- **Decisions for Rich:**
  - the save design (Alternative 2 is built and recommended; see `docs/design/edit-save/`)
  - retire ⋮ → Send a gig change (GF-6)
  - **Share to Out of Time** for photos (IMG-6) versus a Dropbox button (IMG-7)
- **Needs live services:** phone push and email for gig changes. Staging proves only the in-app notice and band chat.

## 12. Right date, and knowing when it changes (2026-11-30)
- **Built:**
  - correct calendar files
  - one-time copies labelled, and tracked per phone ("My phone calendar is out of date")
  - phone-alert requests on Save and tell, signed by the leader (off until a staging sender exists)
  - Home twin pills
  - the Agenda prototype
  - Personal · Only me with busy-only sharing
- **Next, recommended:** a subscribed band calendar (`docs/design/external-calendars/`). It needs a small server endpoint, which is Rich's choice of Cloudflare or Functions.
- **Decisions for Rich:**
  - the staging OneSignal app and sender (PUSH-P1)
  - approve the Agenda as Calendar's default (AG-1)
  - the logo panel at large text (TWIN-1)

## 13. Calendar finished, and what's next (2026-12-01)
- **Done:**
  - Month | Agenda as one calendar
  - Personal entries in Month (owner only)
  - All Events retired into Agenda
  - Agenda scrolls to its last event
  - the shared time mask on the personal form
- **Rich's order for what's next:**
  1. one real locked-phone notification test (PUSH-P1)
  2. the subscribed band calendar
- **Home twin pills:** at large text they stack and the page scrolls (TWIN-1 resolved by Rich's call).

## 14. Rehearsal coordination (2026-12-01)
- **Done** (RF1 end to end):
  - Calendar ⋮ holds Rehearsal proposals, Propose and Share.
  - An open-proposals circle replaces the permanent pill.
  - One status screen leads with "N of M responded" and the outstanding names.
  - Nudge with a note, history, a recheck when sending, and one send per tap.
  - Edit and Cancel are in the proposal's own ⋮.
  - Share rehearsal from its details.
  - A text message that reads cleanly, and Email unchanged.
  - Download calendar file (.ics), with Android's share refusal handled.
- **Still on Rich's Galaxy:**
  - CAL-ICS-P1: Chrome's real share and download behavior, and the Google Calendar import
  - PUSH-P1: a nudge reaching a locked phone. Private-band push is still off, so nudges are in-app only.

## 15. Interaction pass (2026-12-01)
- **Done:**
  - One rule for ⋮ menus app-wide: the same dots, outside or Back closes; an item runs once.
  - The Proposal Status ↔ Edit round trip.
  - One Share rehearsal path.
  - Add to my calendar downloads one file and claims only "last downloaded".
- **Still on Rich's Galaxy:** the Google Calendar import of that file (CAL-ICS-P1).
- **Next small item:** the editor's own answer after an edit (RF-G1).

## 16. Cleanup done; automatic calendar updates as their own milestone (2026-12-01)
- **Done:** one rule across Calendar, Details, the editors, Contacts, Songs, Setlists, Mates, Home and Chat.
  - Cards say what's happening; tapping one shows the details; ⋮ holds the actions.
  - Editors have one labeled Save changes, and Delete sits in their ⋮.
  - Save, × and Back return to where you came from.
  - Duplicates are removed (table in CHECKLIST CLEAN-*).
- **Next milestone, separate (CAL-SUB):** automatic Google and Outlook updates.
  - A per-member subscribed calendar feed (an unguessable URL) that the phone's calendar refreshes on its own schedule.
  - It needs a server endpoint and revocation.
  - See `docs/design/external-calendars/README.md`. Until then, "Download calendar file" is a one-time copy and says so.
- **Small follow-ups:**
  - CLEAN-G1: "Discard changes?" in the event editor
  - CLEAN-G2: member-card editing in private bands
  - RF-G1: the editor's own answer after a proposal edit

## 17. Manage the band and reach the right musicians (2026-12-01)
- **Done (emulated, RM1 / PB1 / MW1):**
  - Roster: invitations pending / accepted, roles, edit, remove.
  - Save and tell to the right musicians: sent, acknowledged and phone alerts unavailable, told apart.
  - The alert opens the right gig in the right band.
  - Nudges use the same path.
  - A populated practice band to test with.
  - Menus checked by role.
- **Needs Rich:**
  - the one-time staging push setup (OneSignal staging app + Cloudflare Worker);
  - a second staging login;
  - a real locked-phone alert (NOTIFY-P1).
- **DEFERRED: Google / Apple / Outlook calendar subscriptions.** A subscribed feed would update automatically. Until then, "Download calendar file" is a one-time copy and says so.

## 18. Band images and the gig flyer, end to end (2026-12-01)
- **Done (emulated, FS1):**
  - Fill practice band adds the missing artwork with one action. It runs safely again and keeps whatever Rich replaced or reframed.
  - Each image entry point says what saving changes.
  - JPEG, transparent PNG and WebP go through the picker; HEIC gets the iPhone guidance.
  - A flyer goes from the gig through phone preview, save, reopen and band chat, and the bandmate opens it.
  - When the gig moves, the leader is told and the flyer is revised to version 2. In chat, "Current" and "replaced" are told apart.
  - Silent tutorial footage: `samples/flyerstory/flyer-tutorial.mp4`.
- **Needs Rich:**
  - the Galaxy exercise (CHECKLIST, ART/FLY);
  - real receiving apps (FLY-P2).
- **Next candidates:**
  - a sticky Save/Send bar on the flyer sheet (FLY-P1);
  - a "hide band-name line" option for wordmark logos (FLY-P3).
- **Still DEFERRED:** Google / Apple calendar sync (§17).

## 19. One app across seven tabs (2026-12-01)
- **Done (emulated; CS0, SF1, SR1, CC1):**
  - shared primary, secondary, danger and close controls in code, with every private-band editor and sheet on them;
  - one ⋮ everywhere, and one icon per action;
  - Back closes every sheet;
  - the setlist workflow: rename and reorder apart, a finger-safe drag, Save order and Discard, set breaks as dividers, shared in the same order;
  - YouTube returns to the same song;
  - Chat read status without sample mates; DM seen; Back from shared items;
  - contacts with venue and preferred method.
- **Needs Rich:**
  - the Galaxy walkthrough (CHECKLIST, UI/SET/RET);
  - the Gmail CSV check (RET-3);
  - the billing decision for Chat attachments (CHAT-P1).
- **Next candidates:**
  - SET-P1 / SET-P2 (protecting an unsaved reorder from Remove and from remote edits);
  - Chat photo and PDF attachments (CHAT-P1, about 2–3 days once Storage is on).
- **Still DEFERRED:** Google / Apple calendar sync.

## 20. Band images and a flyer in under a minute (2026-12-02)
- **Done (emulated, FK1):**
  - portraits from your own Mates card, with initials until you add one, on Mates and in Chat; the band's logo for the band conversation; permissions in the rules;
  - Make flyer opens a finished poster in layout A: three designs as thumbnails, hide the band line, a catchphrase, public details;
  - Share flyer: Band chat, Other apps, Download, Copy caption, with Story, Feed and Print;
  - a wide photo kept whole per format;
  - Use last flyer for this venue, with old promotional lines held back;
  - Update flyer with old and new dates, then Save revised flyer.
- **Needs Rich:** the Galaxy exercise (CHECKLIST, IMG/FLY2), Gallery selection, and receiving the image in other apps.
- **Next candidates:** FLY2-P1 (panel height over the poster); the Chat photo and PDF attachments (CHAT-P1, needs Storage).


## 21. Moving Out of Time from r968: rehearsal (2026-12-02)
- **Done (emulated, MIG1–7, FS2):**
  - flyer button Make / View / Update on the day card and Gig Details, never Make before it knows;
  - an inventory of r968's records and where each goes ([MIGRATION-R968.md](MIGRATION-R968.md));
  - a copy tool that survives being killed and rerun, without duplicates;
  - a conflict report for what the band changed in the new app;
  - restore to the baseline;
  - linking musicians who join later;
  - the familiar gig, setlist, links, flyer, images, chat and pay checked against the original r968 app;
  - a second band sees nothing.
- **Needs Rich:**
  - a read-only production export;
  - the identity option (A/B/C) and who confirms each match;
  - archived features (open proposals, song votes, announcements, important dates);
  - the cutover time;
  - deploying.
- **Next candidates:** MIG-8 (Songs search remembered across reload); a claim invite (option B) if Rich prefers it; song votes and announcements as private-band features, if wanted before the switch.

## 22. An outside band's first day; Out of Time's history ready for a real-data rehearsal (2026-12-02)
- **Done (emulated):**
  - **BETA1:** create a band, invite, join, book a gig, the first flyer to chat; the musician sees it.
  - The one-minute tutorial.
  - **FS3:** a flyer reads Update only when the gig changed.
  - **MIG5b / PAY:** payouts keep their reconciled split, with who got what.
  - **R18 / MIG5:** contacts on Mates, important dates on the Calendar.
  - **EXP-U / MIG8:** a read-only export and an offline rehearsal with checks.
- **Ready to try:** an outside band via **https://oot-staging.web.app/** after deploying the tested commit ([BETA-OUTSIDE-BAND.md](BETA-OUTSIDE-BAND.md)).
- **Needs Rich:**
  - the export ([EXPORT-R968.md](EXPORT-R968.md));
  - `--roster-since` and any earlier rosters;
  - the identity option and confirmations;
  - who sees addresses and birthdays;
  - archived features;
  - the cutover window;
  - deploying.
- **2026-12-02 (later): Agenda** has one Filter button and a bottom panel, Share band schedule only in Calendar ⋮, and a ticket and microphone everywhere (CHECKLIST AGF-*, proof AG1). **Needs Rich:** the Galaxy acceptance check, at normal and larger text.

## 23. The original band's upgrade first; Songs, Calendar and setlists alongside (2026-12-02)
- **Primary:** Rich's read-only export → the offline rehearsal on his real history (EXPORT-R968.md).
- **Done on representative records:**
  - open votes, former members and older flyers move;
  - payouts keep their splits;
  - contacts and important dates are reachable;
  - the record-by-record comparison (MIGRATION §10).
- **Done alongside:**
  - the Songs workflow (Song details, Add to setlist/rehearsal, the cue);
  - Calendar ⋮ (one Proposals entry, one Share; Month share uses the month on screen);
  - the Agenda Filter;
  - the setlist reorder fixes;
  - BAND1 in both roles.
- **Needs Rich:**
  - the export;
  - `--roster-since`;
  - the identity option;
  - announcements and song votes (retire or rebuild);
  - address and birthday visibility;
  - the cutover window;
  - deploying the staging candidate.

## 24. Upgrade at the familiar address, rehearsed (2026-12-03)
- **Done (emulators, representative records):**
  - Same-origin r968 → upgrade at `/outoftimeband/`.
  - Returning musicians are greeted, never granted access.
  - Invite → "Are you …?" → owner confirms; the copy reruns with confirmed links.
  - The owner's linking view.
  - Song suggestions & votes; announcements on Home.
  - Recovery report and back-port.
  - One end-to-end story (UPGRADE-R968.md).
- **Needs Rich, in order:**
  1. The real export and offline rehearsal (EXPORT-R968.md).
  2. Firebase: Email/Password sign-in, and github.io as an authorized domain.
  3. Merged rules and when r968's root collections go read-only.
  4. Publish with accounts on, ideally with version query strings.
  5. Create the band, copy, send links, confirm, copy again.
  6. The recovery window.
- **Next build work:**
  - Version query strings at publish.
  - Optional relink in the app without the copy tool.
  - Back-port of private notes.

## 25. Flyers ready for launch (2026-12-04)
- **Done (staging candidate, emulators):** logo traced and drawn as a clean circle or its own shape (Clean circle | Original shape); Venue marquee rebuilt around the venue image; new Club stage; three December 7 looks side by side (`samples/flyer-looks/`); Out of Time's Facebook and Instagram carried into empty Band links by the copy.
- **Waiting on Rich:** pick the looks; the desktop diff for the setlist menu order and compact flyer controls (FLY-L8); licensed images for famous venues, if wanted (FLY-L4).
- **Done 2026-12-04:** the desktop's controls merged (`2ccd829`); Flyer 05 in Out of Time's Photo panel (FLY-L3, OA1); the production build can designate the band (`production/oot-band.json`).
- **After the pick:** more of OOT's poster collection; starter artwork and the four-step flow for other bands (FLY-L5); caption editing, Text/WhatsApp/Email, Galaxy posting steps, "Share opened" vs "Marked as posted" (FLY-L6); Home buttons for links (FLY-L7).
- **Then:** the final rehearsal on Rich's real export and the switch at the usual address (RELEASE-PLAN, SWITCHOVER.md). Publishing stays a separate step for Rich's approval.

## 26. Rich's Galaxy review of 7a11a48 (2026-12-04)
- **Built:**
  - Calendar: Agenda rows, one action button, ⋮ New proposal and History, Month-only Next gig shortcut, a compact gig card.
  - Setlists: needs-setlist row, count + time, + Length.
  - Songs: Add Song → Find, the Suggestions views, the Quick Paste preview.
  - Flyers: three starting points, image import with fitting and a print check, an unsaved-changes prompt, spotlight composition, one Format control, the saved confirmation by the header.
  - Sharing: editable caption, Text/WhatsApp/Email, Print, "Share opened" vs "Marked as posted".
  - Home links tested.
  - The notification table ([NOTIFICATIONS.md](NOTIFICATIONS.md)).
- **Still open:**
  - SET-R3a: total in the editor header.
  - FLY-R4a: faces low in a photo.
  - NOTIF-1 to NOTIF-5. NOTIF-2, lock-screen alerts, waits on push.
- **Next:** the offline rehearsal on the real export, then switch/rollback steps for Rich's approval. Nothing is published until he approves.

## 27. Video tutorials (2026-12-04)
- **The quality bar comes from one pilot.** No other video is produced until Rich approves it. Every video:
  - shows the real phone screen with the page title and the bottom tabs;
  - outlines the control before it is tapped and shows a ring where the tap lands;
  - uses fictional bands and demo accounts, with the invitation link blurred;
  - has captions in a band under the phone (they never cover the app) and as a .vtt file;
  - passes this test: someone can repeat the task after watching once.
- **Narration (Rich's choice, 2026-12-04):** Voice A (Kokoro af_heart, made on this machine). Every video follows these rules:
  - conversational lines;
  - every button named exactly as it appears, which the recorder checks against the screen;
  - captions always on;
  - after each tap, a pause of about 1.5 s once the new screen is showing and the line has finished;
  - speech normalised to −16 LUFS, with peaks under −1.5 dB.
- **Collection order (Rich, 2026-12-04).** Help shows **Watch the overview** first, with the short lessons underneath:
  1. Overview, about 90 s: "See what your band can do with Out of Time". One upcoming show from booking to performance. It covers Songs, Calendar, Setlists, Flyers and Chat, ends on "Start your band and invite your first musician", and leads into the approved tutorial. It is recorded on the design-review screens.
  2. Start your band and invite your first musician (approved).
  3. Book a gig and tell the band.
  4. Find the right recording and add a song.
  5. Build and share a timed setlist.
  6. Find a rehearsal date everyone can make.
  7. Make and share a gig flyer.
  8. Chat and direct messages.
  9. Pay and contacts.
  10. The remaining topics below.
- The recorders are browser stories, so each video is also a test.

| # | Video | Footage | Narration | Approved |
|---|---|---|---|---|
| 0 | Start your band and invite your first musician (pilot) | **v3** (96 s), TUT1: starts on Bands, ends on Pat's Mates with Sam, with a pause after each tap. Shots refreshed 2026-12-04 on the design-review screens (same script, narration and timing) | **Voice A**, conversational, exact button names, captions burned in + .vtt (`samples/tutorials/start-your-band/start-your-band.mp4`) | **Approved by Rich (2026-12-04)**: its voice, pacing, captions, visible taps and account switches are the standard for every video |
| 1 | **Overview:** Watch the overview | **Re-take** (Dec 14, recut-e), TUT0 filmed live in template 2 from today's app: Home, Calendar and flyer, Songs, Setlists (gold handles), Chat, Mates, Pay (Settle up), then Sam's Home; red marks point to Notifications and reminders; Up next: Add your profile photo (`tutorials/overview.mp4`) | Voice two, 30 lines, captions in the strip + .vtt | Waits for the bandleader |
| 2 | Add a song and find its YouTube recording | — | — | — |
| 3 | Book a gig | — | — | — |
| 4 | Band chat and DMs | — | — | — |
| 5 | Rehearsal proposals | — | — | — |
| 6 | Your personal calendar | — | — | — |
| 7 | Build and share a setlist | — | — | — |
| 8 | Create and share a flyer | Silent footage of an older build (`samples/flyerstory/flyer-tutorial.mp4`); redo to the pilot's standard | — | — |
| 9 | Album art and YouTube | — | — | — |
| 10 | Lyrics links | — | — | — |
| 11 | Member portraits → **Adding photos and images** (TUT-PHOTOS: logo, band photo, profile photo, flyer photos) | **Recorded** (94 s), TUT-P: Harbor Street Band on Pat's phone (`samples/tutorials/photos-images/`). The script now says My profile photo, but the video still says My portrait: re-record (CHECKLIST PROFILE-PHOTO-RERECORD) | Voice A, captions | awaiting Rich |
| 12 | Private busy-time sharing (advanced, last) | — | — | — |

- **Superseded:** the first pilot (`samples/beta/start-your-band-tutorial.mp4`, 54 s, captions over the app, no narration). Rich found three problems:
  - it jumped between screens, so the taps were hard to follow;
  - it opened with sign-up rather than the Bands screen;
  - it had no voice option.

### 27a. Tutorial library rebuild (Dec 9)

Three evaluators (a musician, a bandleader and an instructional designer) reviewed all 17 lessons. The rebuild replaces the collection order above.
- **Menu:**
  - the overview, then **Start here**, **Gigs & rehearsals**, **Songs & setlists**, **Chat, flyers & sharing** and **Running the band**: 25 lessons;
  - ~~**Bring your band over from the original app** is listed only for a band with musicians from the original app.~~ Removed Dec 12: Help has no lesson or topic about the original app, for any band.
  - Dec 12: **Gig pay and band contacts** became two lessons, **Gig pay: split it and settle up** (Bandleader) and **Band contacts: call, text, email from the app** (Everyone), both under Running the band.
  - The list is `OOT_TUTORIALS` in `js/oot-help.js`.
  - The lesson-by-lesson scripts are in the tutorial-review notes (SCRIPTS.md).
- **Player (done Dec 9):**
  - Captions show in a strip under the video, with a CC button.
  - The end of a lesson offers Next, Replay and All tutorials.
  - Every row shows who the lesson is for and its length.
  - Every lesson has a cache rev and a poster.
  - Start here is open the first time someone opens Help.
- **Template 2 for every re-recording** (`tutorial-kit.mjs`, `lesson(slug, { v2: true })`):
  - 824×1780 at 30 fps; the phone screen only, under a whose-phone badge;
  - no burned-in captions; no cards (tips are said over the live screen);
  - a gold ring with a 30 % dim, and auto-zoom on targets under 32 px;
  - the clock fixed at Thursday 6:20 PM;
  - the five-person Harbor Street Band;
  - at most 15 words a line, with banned words checked.
  - It supersedes the pilot's "captions in a band under the phone" rule above.
  - The chat lesson is the first recorder moved to it.
- **Order:**
  - Wave 1: the overview and lessons 1–3, 6, 7 and 8, once the Cancel gig, songs and Pay tracks have merged.
  - Wave 2: the rest.
  - After each recording: `node tools/tutorials/posters.mjs`, copy its `len`/`rev` into `js/oot-help.js`, and set `burned: false`.
- **Dec 12, the bandleader's pacing rules for new lessons** (`tutorial-paced.mjs`): every band on camera has its logo and band photo; each screen is up before its line is said; one short narrated line per tap; a ring of at least 1.8 s before each tap and a 2 s hold after (one of each: Dec 12 night fixed `tutorial-paced.mjs` doubling the kit's); no closing card. Re-recorded Dec 12 night with the other on-camera lessons after RED-BOLD, SAVE-WHEN-CHANGED, CAL-FILE-NOTICE and MATES-INSTRUMENT (CHECKLIST COLOUR-E-RERECORD). Recorded to them: Import your song list, Post an announcement, Make it your band, Bring in a sub for a gig (with paying the sub), Mark people paid or report a pay mistake. Uneven pay and How to pay me go into the main Pay lesson instead of a lesson of their own. Waiting: Switch between your bands (art for a second fictional band), Get alerts on your phone (phone alerts aren't in this version). App gaps found: CHECKLIST BAND-IMG-SIZE, GUEST-PAY-TAB, INVITE-AS-GUEST.

## 28. Rich's Galaxy test of 33e88ad (2026-12-04)

- **Agenda:** a compact Upcoming ▾ selector and a round funnel with a dot. Ready to confirm now sits on the proposal itself, flagged by a dot on Calendar ⋮.
- **Add Song:**
  - More results;
  - the search kept across Change recording and a trip to YouTube;
  - the chosen recording at the top;
  - one header Save.
- **Song timing:**
  - Picking or pasting a recording fills its minutes and seconds (kept if typed by hand; Save waits; Retry on failure).
  - One Find missing times per setlist.
  - **BPM:** stays manual. No dependable source; see TM-3 in the CHECKLIST for the conditions under which a suggestion could be added. (Update, Dec 8: a blank BPM is now suggested from Deezer through the lyrics helper; the band's own tempo always wins. See BPM-DEEZER.)
- **Flyer Style panel:** round logos cropped past their edges no longer show white corners. Done moved to the panel header.
- **Video and release:** unchanged. Pilot v3 (Voice A) awaits Rich's verdict; publishing waits for staging approval.

## 29. Design review (2026-12-04)

- **Why:** Rich found some pills in the approved tutorial hard to read, and asked for a measured review of Home, Calendar, Songs, Setlists, Chat, Mates and Pay in dark and light mode.
- **How it is measured:** DA1 (in the suite) walks every tab, its menus and selected states as a leader and as a musician, in both modes, on a 412 × 915 phone. Each label is measured against the pixels actually behind it. 214 labels were under WCAG AA before; 10 after, each reviewed and kept (DR-K in the CHECKLIST). DA1 fails if a new one appears.
- **Changed:**
  - Mates names on coloured cards.
  - Role pills and Bands/Switch.
  - Month | Agenda, the month band and Next gig.
  - Chat times and links.
  - Light mode text that stayed white on white: song titles, Chat and Pay headings, the member menu.
- **Kept:**
  - Gold buttons with navy text for the main action on each screen.
  - Coloured member names in the Chat list, where they sit on dark rows.
- **Tutorial:** Start your band was re-recorded on the refined screens, with the same script, Voice A narration and timing (cues within 0.1 s).
- **Overview:** recorded on these screens. Recording found two bugs, both fixed: Lead Vocal listed another band's members (OV-1), and a practice band's first chat said "Setlist not found" (OV-2). Recut to 94 s for a demo band with its own identity (OV-3, OV-5).
- **Follow-up (Rich):** Share / Save and Clear saved link fixed, plus the last near-misses. DA1 now has no exceptions; any future one is scoped to its theme, screen, control and wording.
- **Found:** a band can't be renamed (OV-4, open).

## 30. Beta Dashboard (2026-12-04)

- **Why:** Rich wants to see who uses the beta, where they go, how often and for how long, and who stopped. He also wants a reason to follow up with each person.
- **Built:**
  - an opt-in study on each tester's phone, with screen and action names and time only;
  - the Beta Dashboard on the administrator account, with Bands, People and Features views, three periods, paths, funnels (people vs tries) and inactivity filters;
  - private rules (R21).
- Guide: BETA-DASHBOARD.md. Proof: BD1 with two fictional bands.
- **Found while testing:** joining a band fails on about half of all dates (JOIN-1, fixed). The next bad window is **Dec 16 – Jan 9**.
  - Staging (still 9f4d51c) has the bug.
  - Deploying the candidate to staging before Dec 16 is now part of the release plan.
- **Before testers see it:**
  - Rich creates `betaAdmins/{his uid}` in the console;
  - the candidate's rules are deployed (Rich's approval);
  - each band's code is added from the dashboard.
- **Open:** BD-2 (seconds before a killed app), BD-3 (remove a band from the beta).

## 31. Send feedback (2026-12-04)

- **Why:** usage shows that people left; comments say why. Rich wants one place to send feedback from anywhere in the app, ready **before the first outside-band invitations**.
- **Built:**
  - ⋮ → Send feedback at the foot of every menu, including inside Add Song and Make flyer, with drafts kept underneath;
  - three choices and one box, with an optional screenshot;
  - the context shown to the tester;
  - one report per Send, however many retries;
  - My feedback with statuses and fix notes;
  - the Feedback inbox in the Beta Dashboard;
  - rules R22.
- Guide: FEEDBACK.md. Proof: FB1 with two fictional bands.
- **Found while testing:** "Sent" shown while offline (FB-3, fixed); Add a band losing the typed code (BD-4, fixed; this caused BD1's full-suite failure).
- **Before invitations (Rich's approval):**
  - deploy the candidate and its rules to staging (also needed before Dec 16 for JOIN-1);
  - bump `OOT_APP_BUILD` at every deploy (FB-2).
- **Open:** FB-2 (automatic build stamp), FB-4 (⋮ inside a chat thread), FB-5 (entries on other sheets).

## 32. Protection plan and the private-beta gate (2026-12-04)
- **Why:** before inviting outside bands, Rich wants one affordable protection plan: protect the work in progress, protect every band's private information, and keep the original app at the address musicians already use.
- **Built:**
  - Usage reporting is now a condition of the beta. Each musician chooses Join beta or Decline for themselves; earlier testers re-accept first.
  - Leave the beta; revoke a tester; remove a band.
  - All of it enforced in the rules (R23) and proven end to end (GATE1).
  - The builds no longer ship files the page doesn't load.
- **Drafted:** BETA-TERMS.md, plus a private plan for Rich covering what is public, making development private at $0 while keeping the same address, live and staging data checks, console checks, costs, ownership and fees.
- **Waiting on Rich (each needs approval):**
  - the live data protection step from the private plan (most urgent);
  - removing the unused r9NN files from the public site;
  - the private development repository;
  - deploying this build to staging, then the Galaxy test;
  - approving the terms.
- **Order of work changes:** the outside-band invitations wait for the items above (CHECKLIST BETA-G3 and BETA-G4).

## 33. Close the original app's database first (2026-12-05)
- **Order changed:** closing public access to the original app's 21 collections (option C) now comes **before** the switch-over and before any outside beta. The switch-over's "locked" state still left pay, contacts and chat readable, so it is no longer the end point; `firestore.r968-closed.rules` is (LIVE-1, `production/CLOSE-OLD-DATABASE.md`).
- The switch-over itself is unchanged except: skip "Lock writes" if already closed; close for good at the end; the rollback never reopens the old collections.
- **After containment:** the single-record restore (LIVE-3), then the push-sender fixes (PUSH-1 before lock-screen alerts, PUSH-2 tracked until the live worker's status is confirmed).
- The saved conversation pages are off the published branch (LIVE-2); history cleanup waits for Rich's approval.

## 34. Saved flyers from the original app (2026-12-05)
- Original posters are shown, shared, printed and downloaded exactly as made; capitalization alone is no longer a change; replacing one is an explicit choice that keeps it (FLY-R1).
- **Before the live switch:** Rich's rehearsal must show *same image · VIEW FLYER* for all five saved flyers (FLY-R2), and explain the gig missing from the old preview (FLY-R3).

## 35. Out of Time's own switch, tracked apart from the outside beta (2026-12-05)
Containment is done (LIVE-1), the flyers check passed (FLY-R2), and the single-record restore exists (LIVE-3).

**Blocks Out of Time's switch (in this order; Rich's approval at each production step):**
1. Read-only console check: sign-in methods and authorized domain, the `memberships.uid` index (SWITCH-2), deployed Functions (SWITCH-3).
2. Turn on Email/Password and authorize the usual address.
3. Deploy the index only (SWITCH-2).
4. Create the band at a private preview (the first write to the live project's band data).
5. Dry-run copy → review → apply → rerun shows 0 changes → first band backup.
6. Publish to the usual address (note the Pages commit for rollback), then a Galaxy check, then invitations.

**Progress 2026-12-05:** steps 1–5 done; Rich published the upgraded app (`main` `9251c03`, build `07fc797`, rollback point `fb266d0`). Next: the Galaxy check and invitations. The new home-screen icon (ICON-1) is a separate, small publish on top, waiting for Rich's approval of the Android preview.

**Checked in parallel, may add blockers:** an existing musician opening the updated app from the old icon or a cached copy (separate session), and the notification review (PUSH-1, PUSH-2, SWITCH-3; separate session).

**Outside beta only (don't hold Out of Time's switch):** staging deploy and Galaxy gate test (BETA-G3, BETA-G5), closing open sign-ups on staging (BETA-G4), the two-band feedback loop test, lock-screen alerts for beta bands (PUSH-1), and the saved-conversation history cleanup (LIVE-2: a privacy item that waits for Rich's approval, independent of either switch).

## 36. Security pass for the private rollout (2026-12-05)
*Changed Dec 10 (BAND-START-OPEN):* the approval gate is replaced by a 3-band cap per account; any signed-in account starts a band. Work branch only; the rules change waits for Rich's approval.
Only approved accounts start a band (SEC-1): built, tested and on the work branch; the live rules change waits for Rich's approval and his PC. Invitations, joining and "Are you …?" are unchanged. History holds no private keys (SEC-2). Still open: confirming the migration service accounts are gone (SEC-3), optional restriction of the web key (SEC-4), and the history cleanup (LIVE-2, BETA-G2; Rich's approval). Staging gets the same rule on its next deploy (BETA-G4). Notification security (PUSH-1/2) is another session's.


## 37. What's New, portraits and social links (2026-12-05)
Work branch only; each waits for the next publish Rich approves.
- **What's New (WN-1):** Home ⋮ → What's New for private bands, dated notes newest first, the original app's history kept underneath. Writing the release's note is now a publish step (the build stops without one); Rich's admin changes go to INTERNAL-ADMIN-LOG.md. The musician's lesson ends with it.
- **Portraits (PV-1):** one tap on a portrait on Mates or in Chat shows it large; picture controls only where that person may change it.
- **Social links (SOC-1):** Home's Facebook and Instagram buttons open once; on Android straight to the app so Back comes home. Needs a real Galaxy and iPhone check on staging before it counts as fixed.
- **Small label fixes found in lesson footage (R968-UI-1/2):** done on the work branch with Rich's wording; lesson footage re-recorded.

## 38. One song lookup (2026-12-06)
Work branch only. Add New Song, Suggest a Song and Songs → Find missing details share one lookup: up to three YouTube versions, then title, artist, length for setlists, BPM and a verified lyrics page, each with its source; the video's runtime is kept apart; the band's own values are kept. Going live needs Rich's choices: a YouTube key (`production/youtube.json`), optionally a GetSongBPM key (`production/bpm.json`), and the suggestions rules change. See song-lookup-providers.md for costs and limits. Project stays on Spark: all three providers are free and called from the phone, with no server.
- **Tempo source changed (Dec 8, BPM-DEEZER):** the GetSongBPM key never arrived, so BPM now comes from Deezer's free public API (no key) through the band's lyrics helper (the Cloudflare worker that already finds Genius pages), because Deezer can't be asked from a web page. Rich pastes the new worker code once (LYRICS-HELPER-BPM-DEPLOY.md); no new keys, no cost, still on Spark. `production/bpm.json` is no longer needed.
- **Tempo search and a readable report (Dec 9, BPM-SEARCH, FOUND-REPORT-READ):** the helper now cleans video titles and falls back to Deezer's plain search, so Rich pastes the worker code a second time (same steps); the Found online report is a card per field with status chips. Still open: the many-songs Find missing details sheet uses the older rows (FOUND-REPORT-BULK).

## 39. Band subscriptions and musicians in multiple bands (planning; decisions recorded 2026-12-06)
Planning item only: no billing is built, the live app is unchanged, the project stays on Spark and the private beta stays free. Rich approves any spending, live billing and customer-facing terms separately.
- **Approved Dec 29 (request 540):** $9 for the first band owned, $3 for each extra one; one subscription covers all of an account's phones and tablets, Android and Apple, with no device limit; computers later. Billing rules, device tests DEV-1 to 6, sales wording and customer questions: [SUBSCRIPTIONS-NEXT.md](SUBSCRIPTIONS-NEXT.md). Replaces the older price lines below.
- **Model:** one sign-in per musician; one subscription per band, covering everyone invited (musicians, admins, substitutes). A musician in several bands pays no individual fee. Each band keeps its own roster, songs, chat and finances. Ed's example: he joins Out of Time on its subscription, later starts his own band with the same account, pays for that band and switches between the two.
- **Decisions:**
  - **First pilot:** a manual paid pilot with a few willing leaders (Stripe invoice or payment link, band activated by hand); automated billing and Blaze decided later.
  - **Price and beta:** $9 a month or $90 a year per band, the same price for every pilot band. Beta leaders get 30 days' notice and opt in. Out of Time is complimentary.
  - **Who pays:** the owner by default, or a member the owner designates. Admin rights never make anyone the payer, and the payer gets no dashboard access.
  - **Cancellation:** full access through the paid period, then 90 days read-only with owner export, kept 12 months in total, with advance notice before deletion. Other bands are unaffected.
- **Before money or a public promise:** Rich designates the Stripe account and confirms sales tax; reviews the terms wording ([band-subscriptions-terms-draft.md](band-subscriptions-terms-draft.md)); and approves the cancellation policy after a storage-cost check.
- **Measure in the pilot:** how many leaders personally pay for a second band, before deciding on any multi-band discount.
- **Future Help lesson:** "One account, several bands: who pays?" (Ed's example), recorded once billing exists.
- Full plan: [band-subscriptions-plan.md](band-subscriptions-plan.md).
- **Working order from Dec 29:** [SUBSCRIPTIONS-NEXT.md](SUBSCRIPTIONS-NEXT.md).

### 39a. Before selling: the assistant's daily AI allowance is shared by every band (2026-12-30)

**Who gets stuck:** a paying band that did nothing unusual. Once other bands have used the day's allowance, its "Auto-fill form" falls back to the phone's own rules until 00:00 UTC. The form still fills, but messier messages fill less well, and the band can't do anything about it.

**Today's limits, for ALL bands together, form filling included** (`.github/workflows/publish-live.yml`; whatever wasn't deployed that way uses the lower defaults in `staging/assist-worker/worker.mjs`):

| | Live deploy setting | Worker's default |
|---|---|---|
| Neurons a day | 6,000 | 4,000 |
| Requests a day, all bands | 250 | 90 |
| Requests a day, one band / one person | 60 / 25 | 60 / 25 |

The Cloudflare account's whole free allowance is 10,000 Neurons a day; staging and tests use the rest.

**Form filling** (cost and accuracy measured in our own tests, Dec 24-27; fills a day calculated):

| Model | Neurons a fill | Fills a day at 6,000 / 4,000 | Fair and tuning sets |
|---|---|---|---|
| gpt-oss-120b (live default) | about 75-100 | 60-80 / 40-53 | B 17/20, C 19/20, D 16/20 |
| Llama 3.3 70B (cheaper) | about 33 | about 180 / 120 | B 8/20, C 15/20 (run 3) |

So the live model uses the whole day in about 60 to 80 fills (40 if the lower cap applies). The cheaper one costs less than half but got far more wrong. The scores are from different days' rules, so they compare the models only roughly.

**Questions about the band: parked (Dec 30), off in live, on in staging builds.** The phone answers only when it accounts for every word; otherwise it says so and offers questions it can answer. No question is sent to the AI. First-run scores on four blind sets of 60, each run once before anything was changed because of it, and marked by reading by the code's own author:

| Set | Right | Wrong or misleading |
|---|---|---|
| 1 | 48 of 60 | 4 |
| 2 (looser wording) | 36 of 60 | 5 |
| 3 | everyday 34 of 40, hard 8 of 20 | 1 |
| 4 (a new made-up band) | everyday 34 of 40, hard 9 of 20 | 1 |

The bar is 0 wrong and 36 of 40 everyday, so it isn't met. Every wrong answer found was fixed, but fixing what one set finds doesn't lift the next one's score: people word things in more ways than rules can cover. Two choices for the bandleader:
1. **Phone only.** About 34 of 40 everyday questions answered, tappable questions for the rest, no cost, nothing sent. A wrong answer is still possible now and then.
2. **The AI picks, our code answers.** The AI turns the words into one of a fixed set of choices, names swapped out; the app looks up and writes every fact. Needs a paid allowance and a yes to sending questions. On paper only. Cost, calculated, not measured: about 25 Neurons a question on Llama 3.3 and 15 to 20 on two smaller models, guessing 500 tokens in and 60 out. That is about 240 questions a day for all bands at 6,000 with no form filling at all; twenty bands of five people asking two questions each is 200.

**Before charging anyone:** decide whether to pay for allowance (check the price that day) or give each paying band its own share, so one band's busy day can't use up another's. **Proof:** with two bands on emulators, band A uses its share up, then band B's next fill still comes from the AI.

## 40. Calendar look: Gold Leaf (2026-12-09)
Work branch only (`calendar-gold-leaf`); waits for the next publish Rich approves. Rich picked **1 · Gold Leaf** from [calendar-looks-2/](calendar-looks-2/README.md): today's Month view with the month in raised gold on a deep-blue band, clearer day numbers (past dimmed, weekends cooler, gigs gold, rehearsals blue, unavailable red), a coloured bar under gig and rehearsal days, and today as a gold disc in a gold ring. It also closes CAL-LIGHT-MARKS (light tiles in light mode). The look lives in one module, `js/oot-cal-month.js`, which replaced about 270 stacked rules in `index.html` (54,643 → about 53,380 lines), so later Calendar changes start from one block. Still open: a Galaxy/iPhone check on staging (CAL-GOLD-GALAXY), and re-recording the lessons that show the old calendar (CAL-GOLD-RERECORD). Decided: only the current month's past days are dimmed; earlier months show normally (CAL-PAST-MONTHS). The pop-up sheet restyle (SHEET-CONSISTENCY) is separate and doesn't touch the Month view.

## 41. Colour scheme choice for each musician (planned, 2026-12-09)
Rich (Dec 9) wants people to pick a colour scheme they like, in the band app as well as the Tiles prototype. Plan: once the Stage Blue sheets and Gold Leaf calendar are live, every colour comes from one set of tokens (sheets, calendar, tabs). A theme is then just another token set; Settings → Appearance offers a few schemes beside Light/Dark, saved per device. Each scheme must pass the readability audits DA1/PA1 and the sheet/calendar contrast checks in dark and light before it is offered. *Dec 11:* Rich picked **Option E, gold titles on Stage Blue, cards lifted** as the new default after the design review; it is on staging for his approval (COLOUR-E). The tabs now take their colours from the same `--sh-*` tokens as the sheets (`css/oot-colour-e.css`), so a second scheme is a second token set. Tracked as THEME-CHOICE in CHECKLIST. *Dec 11, later:* Rich did not want the pages repainted; the tab pages are back to the live look and Option E stays on menus and sheets only (PAGES-BACK-TO-LIVE). A page scheme comes back only as his opt-in choice. Every menu, form and full-screen page on the six tabs now uses the same sheet tokens too (MENU-CONSISTENCY, [inventory](MENU-CONSISTENCY.md)); what remains is moving forms onto one sheet container (MENU-CONSISTENCY-REST).

## 42. One look for every pop-up: Stage Blue (2026-12-09)
Rich picked **A, Stage Blue** from the [sheet mockups](submenu-looks/README.md) (SHEET-CONSISTENCY, SHEET-LIGHT-CONTRAST). Work branch only; it ships with the next publish Rich approves.
- **Phase 1 (built):** the shared sheet system in `css/oot-sheets.css`, and the six sheets bandmates use most: Gig Details, Rehearsal Details, the song editor, the gig page from Home, Edit gig and Add event. One title colour, one label colour, one value style, *Not set* for empty details, one gold primary button, and AA contrast in dark and light (SH1/SH2).
- **Phase 2 (built):** the module sheets (Suggest a song, Add to rehearsal, a member's contact card, the share and picker sheets) and every ⋮ menu, with sentence-case menu titles.
- **Phase 3 (built):** the original app's one-off pop-ups (every `.ov`), the confirm and prompt dialogs, the share chooser, the song resources card and the rehearsal song picker. Light mode: 0 texts under AA on every converted sheet (SHEET-LIGHT-CONTRAST done).
- **Correction (Dec 11):** "every ⋮ menu" in Phase 2 missed the small navy pop-ups. They are now the standard ⋮ sheet too: the Calendar day card's event ⋮ (CAL-EV-MENU-NAVY), and a bandmate's or contact's ⋮, the gig page's ⋮, the song editor's ⋮, the flyer's ⋮, the Add setlist chooser and a rehearsal proposal's ⋮ (POP-MENUS-NAVY, the bandleader's yes). Every ⋮ menu in the app is now the one sheet.
- **Correction (Dec 12, RED-BUTTONS):** red is only for delete, remove, cancel and danger. Go-ahead confirms (Send flyer, Confirm rehearsal, Confirm it's Ed, Fill practice band …), the needs-setlist Add setlist and the Open setlist / Open gig / Update gig pills in chat were red and are now the gold primary or gold pill; RB1 guards it. Six lessons show the old red buttons and join the SHEET-RERECORD list (gig-flyer, propose-rehearsal, members-roles, chat, overview, build-setlist).
- **Next:** the full-screen pages (invite, What's New, Help, feedback, chat thread, media, venue) and the calendar day drawer, after the calendar month-grid rebuild lands; two choices for Rich (red Delete confirm; sentence-case module titles); re-record the lessons (SHEET-RERECORD). The lesson videos show the old look and are re-recorded afterwards (SHEET-RERECORD).

## 43. Pay corrections: edit, history, Report a problem (2026-12-11)
- **Built on staging:** Edit payout with a kept change history, payment edits, and a musician's "Something's wrong with this payout?" (CHECKLIST PAY-EDIT-HISTORY, PAY-REPORT-PROBLEM, PAY-PILLS).
- **Decided Dec 11 (the bandleader):** + New pay entry is money green with its banknote (PAY-PILLS), and the gold line-word-line divider stays on Chat and Mates (MENU-CONSISTENCY, REV8-DIVIDER). Both ship with the Option E preview.
- **Changes the next production rules deploy:** it now also carries the pay update checks (R9.6) and the new private `payCorrections` reports (R9.7). Until then editing works on today's rules and Report a problem stays hidden (PAY-RULES-EDIT-PROD). The deploy still waits for the owner's approval.
- **Next in Pay (backlog, in CHECKLIST):** guarantee vs door deal, a 7-day unpaid nudge, owed across all my bands, expense templates, a year-end PDF ("for your records, not tax advice"), leaders confirming musician-logged payouts.

## After the live catch-up and beta start: promote the app (bandleader, Dec 11)
"I need to be able to promote this app, get it out there and get people the ability to see it." Plan to draft once the
beta is running: which platforms reach working musicians and bandleaders (short video, musician groups and forums,
local scenes), a business presence on each, a simple landing page with the beta sign-up, short clips cut from the
tutorial videos (re-recorded in the new colours), and a way to see which posts bring sign-ups. No spending or account
creation without the bandleader's approval.

## Direct Excel and Word song import (approved for the plan, 2026-12-14)

Today Import your song list takes a .csv file only, so a bandleader with an Excel sheet or a Word list has to save it as CSV first. The bandleader approved adding direct import:
- **Excel (.xlsx):** read the first sheet in the browser, then use the same column matching and preview as CSV.
- **Word (.docx):** read a table if there is one; otherwise one song per line ("Title – Artist").
- **Proof:** a bandleader with no CSV imports a real-looking .xlsx and .docx list on a phone, sees the preview, and every bandmate sees the songs. Done with no seeding and no page.evaluate.
- Free libraries only, loaded only when the picker is used, so the app stays fast.

## Dec 15: Home asks for the rehearsal vote; release order

- **Built:** an open rehearsal vote shows on every member's Home (the rehearsal pill, or a strip under the pills when a rehearsal is already booked): "Your vote needed", who the band is waiting on, then "pick the date" for the leader. One tap opens the vote. Announcements can end on a date or after an event.
- **Release order:** the live database rules for announcement end dates (approved by the bandleader, request 245) go live first, then the app. Live publishing still waits for the bandleader's say.
- **Still planned:** drop the older "rehearsal response needed" line once the pill carries the need (VOTE-CUE-TWICE, proposal for the bandleader); direct Excel and Word import (above).

## Competitor-informed plan (approved by the bandleader, 2026-12-21)

Built from screenshots of four rival apps (names kept privately). None of them could be opened or tried from here, so the comparison covers what they offer, not how well it works. Checklist items are under "Sign-up and competitor gaps" in CHECKLIST.md.

**1. Before beta testers** (small, free, no approval needed)
- Confirm your email (EMAIL-VERIFY).
- Sign in with Google (GOOGLE-SIGNIN).
- Change email or password (CHANGE-LOGIN).
- Agree to terms at sign-up (TERMS-AT-SIGNUP). Built Dec 24; going live needs the privacy email and a yes for its rules block.
- Gig status: hold, confirmed, paid (GIG-STATUS).

**2. During beta**
- Public website with features, FAQ and the video lessons as guides (moved earlier, Dec 21: people Google the app after hearing about it). Needs a domain (bandleader's yes).
- Refer-a-band: our own invite-a-band reward, free to build; paid affiliate tools (about $49/month and up) wait until there's revenue.
- Gig sheet: print, PDF and a no-sign-in venue link (GIG-SHEET).
- Stage mode (STAGE-MODE).
- ~~Gig templates, with the venue remembering its usual times (GIG-TEMPLATE).~~ Done Dec 22: "Played here before?" on a new gig.
- ~~Add many gigs at once (MULTI-DATE-GIGS).~~ Done Dec 22.
- Agent line on the pay split.

**3. Before paid launch**
- Plans:
  - a useful free plan;
  - one price per band, paid by one person;
  - a leader plan for about 5 bands;
  - a 14-day trial with no card;
  - a lifetime deal for the first bands.
- The prices themselves are the bandleader's decision.
- Email reminders and a welcome email.
- Public gig calendar for band websites (PUBLIC-GIG-CALENDAR).
- Robot check at sign-up.
- Year-end totals per musician.

**Maybe** (ask the beta bands first)
- Practice audio uploads (needs the paid plan). Free middle step done Dec 21: a song's practice recording link takes Google Drive or Dropbox links, with a hint in the form.

**4. After launch, in the order bands ask**
- Chord charts with transpose.
- Works with no signal.
- Clients and venues address book.
- Tasks and checklists.
- Client quotes, contracts and invoices.

**5. Needs the bandleader's yes**
- **Paid Google plan.** The answer is "not now" (Dec 21). It would provide:
  - file storage (practice audio, bigger photos);
  - server jobs (emails, scheduled reminders);
  - automatic database backups.
- **Sign in with Apple and an App Store app:** maybe; stay a web app for now (Dec 21).
- **Emails from our own address:** needs a domain.
- **Prices.**

**6. Not adding now**
- MIDI and pedals.
- Merch store.
- Sheet-music PDFs.
- Passing gigs to other bands.

**Note:** email reminders, the welcome email and accept-by-email need a way to send email. On the free plan that means a design that sends email without server jobs, or waiting for the paid plan. This is to be designed before stage 3.

## Payment terms on a gig (requests 425, 427, 428; Dec 24)
- **Phase 1, built on the branch (not live):** Payment · private in Edit / New gig, the leaders' Payment card with
  Mark payment received, each player's own optional pay line, Needs my attention for overdue and deposit due, and
  cancel / delete / date-move handling. Stored leader-only in `gigPrivate.terms`, player lines in `gigPay`.
  Details and the rules diff: [PAY-TERMS.md](PAY-TERMS.md); checklist item PAY-TERMS.
- **Phase 2, built on the branch (Dec 24, after PAY-PRIVATE landed):** Pay → "To collect" (leaders): gigs up to today
  with terms and no payout, Mark received, and Split gig pay pre-filled by gig id.
- **GIG-OFFER (request 426), built on the branch Dec 24:** a venue's date the band answers In / Maybe / Out, reminders
  on the shared ask schedule, Book it (the New gig form filled in, fee included) or Decline; the fee leader-only in
  `gigOfferPrivate`. Rules diff for Rich's yes: [GIG-OFFER.md](GIG-OFFER.md). Next: phone push for offers (GIG-OFFER-PUSH).
- **PAY-OPEN-SETTING (request 433), built on the branch Dec 24:** "Who sees the band's money", a band setting: each
  person sees their own pay (new bands) or bandmates see it all (Out of Time, turned on at the switch-over). Owners
  are told at setup, by a one-time Home card, beside the Payment section and on Pay, and in Help. Terms moved to
  `gigTerms`. Details: [PAY-PRIVATE.md](PAY-PRIVATE.md) §7. Next: gig-offer fees for open bands, a push for the notice.
- **Needs Rich's yes:** the rules change, with the next publish.
- **REH-VOTE-BY (Dec 26, "Yes prepare"), built on the branch:** a rehearsal proposal's optional "Answer by" day (the
  gig offer's field), shown as "vote by …" on Home and in the proposal status. Its one-key rules change (`answerBy` on
  proposal create) ships with the next publish once Rich approves it on GitHub; the field must not go live before it.

## AI helper ("describe it, we fill the form"): building on staging, the beta waits for it (requests 424, 432)
Design team (product, AI engineering, business) agreed independently. Not approved to build; Rich decides.
- **First:** "Gig from a message". A leader pastes or dictates a venue's text, and the normal gig sheet opens pre-filled,
  with AI-filled fields tinted. The app's own code runs the conflict check (including bandmates' busy time). Nothing is
  saved or sent until the leader taps Save and notify or Save only. Members can only suggest.
- **Then:** paste/photo-anything setup import into the existing Quick Paste preview (songs and roster slots; no contacts).
- **Never:** an autonomous agent that books or notifies by itself.
- **Rules to decide now for the privacy draft:**
  - no bandmates' phone numbers, emails or birthdays are sent to the AI (masked on the device);
  - nothing goes to the band without a person's tap.
- **Build:** a route on the existing Cloudflare helper. It checks the sign-in token and quota, and the key stays there.
  The AI returns JSON only and never writes. Saves use existing paths and rules. Song facts come only from our lookup.
- **Cost (published rates, recheck):**

  | Item | Small model | Mid model |
  |---|---|---|
  | Per gig fill | ~$0.001 | ~$0.02 |
  | Per band per month at weekly use | ~$0.03 | ~$0.34 |
  | Setup, one-time | under $0.01 | ~$0.07–0.20 |

  Real scale probably needs the $5/month Workers plan, because of KV write limits.
- **Effort:** about 12–16 working days for both parts. It comes after billing, terms/privacy and the hosting move.
- **Approvals needed:**
  - an AI provider account and spending cap;
  - the privacy policy change;
  - the helper deploy.
- **Open:** nothing public was found on the competitor's assistant. Ask for the video link.

### Update (request 429, Dec 24): the assistant across the whole app
The three reviewers agreed independently.
- **What it does.** It fills forms everywhere; our code owns facts, checks and saves; nothing is sent without a tap.
  - **Top uses:**
    - gig / gig offer / payment terms from a venue's text;
    - propose rehearsal (free slots come from oot-find-times);
    - busy time;
    - add or suggest songs (facts from our lookup);
    - change gig;
    - setlist from a description (our library only; our code adds the times);
    - pay split and after-gig wrap-up;
    - flyer wording (the catchphrase, offered as choices; date, venue and address come only from the gig record;
      picture and layout stay with the person).
  - **Gimmicks to avoid:** a chat persona, AI artwork, auto-send.
- **Entry points.** One "Assistant" box (Home ⋮) plus "Fill from a message" in the heavy forms (gig, offer,
  rehearsal, songs). Members only see actions their role allows, and the server enforces that.
- **Free route.** Cloudflare Workers AI's free allowance is 10,000 Neurons/day. Per Cloudflare's docs it doesn't train
  on content and doesn't keep inputs. It runs on our own Cloudflare account through a binding, so there's no provider
  key to protect.
  - Covers about 40–50 active bands on a 70B model, more on smaller ones.
  - When the allowance runs out, requests fail instead of billing.
  - Google's free tier is rejected: the provider may use the data.
  - On-device models are rejected: no phone support.
- **Paid later.** About $8/month for 100 bands, about $65/month for 1,000 (Workers Paid $5 + usage). Rates to recheck.
- **Order.**
  - **P0, now, no spend:** a prefill registry and `open(prefill)` on every form, the "filled" tint, Clear fills,
    emulator tests. GIG-OFFER needs this anyway.
  - **P1, now, no spend, optional:** a rules quick-fill for rehearsal, busy time, songs and simple gigs.
  - **P2–P4, after beta, need Rich's yes on privacy wording and the helper deploy:** the AI itself.
  - About 22–29 days in total, of which P0–P1 is about 8–10.
- **Request 430: every assistant action finishes the whole job.** The confirm button is the feature's own send step,
  and one tap sends to the band and starts the responses and reminders:
  - gig offer: In/Out
  - rehearsal proposal: votes and "Ready to confirm"
  - gig booked or changed: notice plus acknowledgement
  - setlist published: Got it
  - song suggestion: votes
  - announcement: posted
  - pay split: each member's own pay notice

  The assistant never sends before that tap.

### Update (request 432, Dec 24): approved for staging; built, waiting on Rich's deploy
Rich: "build the AI integration to staging… the beta is going to be delayed and that's fine until we get the AI".
- **Built (staging only, behind the staging build's flag):** the rules quick-fill (ASSIST-P1), the assistant worker and the
  Assistant box with "Fill from a message" (ASSIST-P2), the test set (tools/assist-eval, 197 messages) and five browser
  stories on the emulators. Nothing is deployed to Cloudflare and nothing is in the live app.
- **Rich's steps (staging/assist-worker/DEPLOY-GUIDE.md):** deploy the worker with `wrangler deploy` (free Workers AI
  allowance, no provider key), set the GitHub variable `STAGING_ASSIST_URL`.
- **Real-model score (P3, Dec 24, ASSIST-REAL-MODEL.md):** chosen model Llama 3.3 70B (fast), about 33 Neurons a use:
  free up to roughly 150 bands using it on the same day, then about 2 cents a band a month. No wrong date, time or
  amount reached a form after the fixes (the worker now keeps only values the words hold, and the rules decide a named
  action). Left before the live app: the full 197-message run on 70B over two days, a fresh blind test set, and the
  browser stories on the deployed staging worker.
- **Still blocking the beta's assistant:** Rich's staging deploy (above). GIG-OFFER is built on the branch (Dec 24): the
  assistant's "Gig offer" opens its form, filled in, and ends on Send to band (its rules wait for Rich's yes). Before the live app: privacy wording, a live worker, spend (ASSIST-P4).
- **Dec 25 (ASSIST-P4):** a fresh blind test shows the rules alone handle about 1 in 3 messages written in new words
  (set B 7/20; roles and privacy perfect). Go-live now depends on the real model's blind score (needs the Cloudflare
  account ID to run), Rich's try-out on staging, his yes on the privacy line, and the live worker (prepared:
  production/LIVE-ASSIST-SETUP.md, about 10 minutes of his time).
- **Dec 26 (request 446, ASSIST-LIVE-SOAK):** Rich decided "Just load it to the live app", overriding the blind-test
  gate (gpt-oss-120b 16/20 on set D, 2 invented values), and approved the privacy line. The live worker runs
  gpt-oss-120b at low reasoning; the live build shows the confirm card before any form is filled; the privacy line
  shows only in builds with the Assistant. The soak watches invented values and the daily limits (25 a person, 60 a
  band, 250 in all, 6,000 Neurons). Next: a blind set at the gate, then Rich decides whether the confirm card stays.

- **Dec 29 (request 522, not approved for building): a conversational Assistant.** Today each request stands alone and seven kinds of question are answered. Proposed order,
  each needing its own yes: (1) name clearance, wording and icon ideas; (2) follow-up questions, read-only: the phone's rules read them, the model picks the lookup only when they can't, and our code gives the answer (built Dec 30, staging builds only; RIFFLEY-TALK in the checklist);
  (3) changing a draft by talking, starting with setlists; (4) several steps in a row. After hosting, billing, backups, music licensing, subs' access and the paid pilot;
  before merchandise and website extras. It needs a paid AI allowance, because today's free one covers about 60 requests a day for every band together.
  Logo chosen Dec 29 (request 523); dark, light and scalable versions are made. Before it goes in: name clearance and one switch-over
  everywhere at once (menu, Assistant screen, Help, search, privacy page, its lesson).
- **Dec 30 (request 546): building Riffley's next steps, no money spent.** "i want to build or improve upon riffley's capabiltiies per the plan agreed to, i don't want to
  spend money right now." So steps 2, 3 and 4 are built in order and tested on the free daily AI allowance; each goes live only with the bandleader's yes. Rules for all of them: the
  phone answers without the AI whenever it can; as little as possible is sent; when the free allowance is used up, Riffley falls back to today's form filling and says so
  plainly; nothing is ever charged, because the account stays on the free plan. A paid allowance is a decision for the paid launch.
- **Dec 31: when the database library dies.** The app's recovery (DB-CRASH) goes out before subscriptions are sold. Moving to a newer database library (DB-LIBRARY-UPGRADE) is its own later step, with its own yes: it removes the cause, but it changes each phone's offline copy one way, so it needs the full suite and a try on real phones first.
