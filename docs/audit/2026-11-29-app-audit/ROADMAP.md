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

Goal: any band can discover, try, set up, personalise and run the app at rehearsals and gigs, and manage its own subscription, without help from the developer.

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
| 8 | Import songs | Songs ⋮ → Quick Paste and Import File exist (r968), and the song store writes to the band. | Never tested in private-band mode (UNT-5). Song tests add songs one at a time through the editor. | **Untested** |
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
| **Knowing something broke** | No error reporting (`window.onerror` is unused) and no uptime check. Push-log diagnostics use Out of Time's shared `notiflog`. | Error capture to `bands/{b}/diagnostics` or a hosted tool; alert on spikes | Inject an error in the test build → it appears in the log within a minute |
| **Several bands per person** | Data supports it (Dana is tested in two bands), but there is no picker. Notices and reminders are per band and only seen when that band is open. | Band switcher with unread badges per band | Dana gets a notice in ALPHA while in BRAVO → badge on ALPHA |
| **Time zones** | Dates are local strings (`YYYY-MM-DD`, `HH:MM`). A band spanning time zones (touring, remote members) sees the same wall-clock times. | Band time zone on `bands/{b}`; show it on events | Unit: reminder due times use the band time zone |
| **Out of Time's own migration** | Out of Time lives in the shared r968 collections. Moving it into `bands/out-of-time` needs a copy script, a cut-over date and a rollback. | One-time migration function + dry-run report | Run against an emulator copy of production; counts match; r968 tests pass on migrated data |
| **Account deletion & minors** | No account deletion. Store rules require in-app deletion for apps sold through the App Store. School/youth bands raise age questions. | Delete-account flow; age statement in terms | Delete account → membership removed, personal notes deleted |
| **Image storage limits** | Flyers are JPEG data URLs inside `gigdetails` (≈0.6–0.9 MB, close to Firestore's 1 MiB document limit) and are re-read on every load. | Cloud Storage for images (section 3) | Unit: no Firestore document > 200 KB; flyer upload → Storage URL |

---

## 3. Band images and Help as product features

### 3.1 Artwork inventory (today)

| Where | Asset | Source | Changeable by a band? |
|---|---|---|---|
| Home hero | 20 bundled `band_image_XX.png` photos, each with hand-tuned width/x/y presets (`oot_home_band_image.js`) | Out of Time, in the repo | Choose one of the 20 (Home ⋮ → Band Image); the choice is saved on the r968 member record. **Blocked in private bands** (ISO-14). |
| Every tab hero | `Logo.png` (alt "Out of Time") | repo | No |
| App icon / install | `icon.png`, `manifest.json` ("Out of Time", `/outoftimeband/`) | repo | No (BR-3) |
| Mates / chat avatars | `Jim.png`, `Amy.png`, … for Out of Time; coloured initials otherwise | repo | No |
| Flyers | 30 template PNGs (`oot_flyer_square_*`, `oot_flyer_story_*`) with Out of Time art and tagline baked in | repo | Pick a template; text fields only. The result is saved as a JPEG data URL in `gigdetails.flyerData` (BR-2) |
| Chat images | Flyers only (as data URLs in the message) | generated | No photo upload |
| Image viewer | Share / Copy / Download, always `OOT-Image.jpg` (EXP-12) | — | — |
| Exports | Text/CSV/ICS/VCF; no images | — | — |
| Song artwork | `itunes.apple.com` lookup per title (NET-1) | Apple | No |
| Social links | Out of Time's Facebook/Instagram on Home (BR-1) | hardcoded | No |

### 3.2 Design: the band's own images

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

Rich's idea, saved here so it isn't lost; **not built yet.** Onboarding came first.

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
3. Production rules: r968 collections are recorded as open (re-verify in the console), the API key is public in `index.html` (normal for Firebase, so rules are the only protection), and the band rules exist only in the proof.
4. Hosting: GitHub Pages' terms exclude commercial SaaS; the paid app needs Firebase Hosting (or similar) and a Blaze billing account.
5. Out of Time branding everywhere (BR-1–4, EXP-11, manifest scope).
6. No offline/Gig mode, no error capture, no backups drill.
7. No roster/role/ownership UI (ISO-14, transfer).
8. No push for private bands (ISO-13 / PH-16).
9. Images in Firestore documents; no uploads.
10. No Help, no support channel.
11. No billing, cancellation or terms.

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
