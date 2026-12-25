# Private band workspace — proof

Private band workspaces, built from r968 (commit `41a64c9`) and tested with
**local Firebase emulators and made-up data only**.

- Project id is `demo-oot-workspace`. Firebase treats `demo-*` projects as
  emulator-only, so nothing here can reach the production project.
- `firestore.rules` in this folder covers only the new `bands/...` paths.
  **Never deploy it to production**: it would deny every collection r968 uses.
- The real Setlists screen in `index.html` now reads and writes through
  `js/oot-setlist-store.js`. With no `window.OOT_DATA_CONFIG` (production today)
  it behaves exactly like r968 on the shared `setlists` collection.

## Files

| File | Purpose |
|---|---|
| `../js/oot-band-access.js` | Band-access module: paths, roles, `can()`, `openBand()` → setlists + private notes |
| `../js/oot-setlist-store.js` | The Setlists screen's data path: `legacy` (r968 format) or `band` (private workspace, fail-closed) |
| `../js/oot-gig-store.js` | Gig data for Setlists (label, picker, banner, create dialog) and, in band mode, the band calendar feed behind Home and Calendar: r968 rules in `legacy`, current band only in `band` |
| `../js/oot-song-store.js` | Song data for the Songs screen and the Setlists song picker: shared r968 rules in `legacy` (incl. the one-time seed); band library, song details and the member's own notes in `band` (never seeds) |
| `../js/oot-chat-store.js` | Private-band chat: roster, band chat, DMs (participants only), reactions, read receipts, deletes; sender = band member |
| `../js/oot-rehearsal.js` | Private-band rehearsal scheduling: multi-date proposals, per-date votes, edits that keep unchanged answers, cancel/confirm, reminders (24 h then 10 h) and the band activity log |
| `../functions/src/bandProposalReminderSweep.js` | Backend sweep for private-band reminders (voters only; push off); tested in R11 and RS9 |
| `../functions/src/bandReminderScheduler.js` | Scheduler entry point (`scheduleTime` = now). `functions/index.js` exports it only when `OOT_BAND_REMINDER_SCHEDULE=1`. Firestore only via the live gates or the local emulator |
| `../js/oot-band-setup.js` | Accounts: create a band (owner), invitations (create/cancel/read), join with an invitation (retry-safe), my bands |
| `../js/oot-availability.js` | Private-band availability: personal entries vs whole-band blackouts, overlaps with rehearsal dates/times, who may edit, ranges |
| `../js/oot-money.js` | Pay arithmetic in whole cents: format, split with leftover cents in roster order, payout totals |
| `firestore.rules` | Enforcement: band membership, roles, private notes, owner protection |
| `test/*.unit.test.mjs` | Module and store tests (no emulator) |
| `test/band-workspace.rules.test.mjs` | Emulator rules tests (R1–R14) |
| `browser/test-app-server.mjs` | Builds a local test copy of `index.html` in memory (Firebase 10.7.1 from `node_modules`, emulator config) and serves it on 127.0.0.1 |
| `browser/app-page.mjs` | Shared Playwright helpers (blocks and records every non-local request) |
| `browser/setlists.browser.test.mjs` | Playwright tests of the real Setlists screen (B1–B5) |
| `browser/gigs.browser.test.mjs` | Setlist-to-gig tests (GL1–GL2 legacy vs. the original r968 page, GB1–GB6 two bands with the same gig id and date) |
| `browser/songs.browser.test.mjs` | New band → add song → edit → setlist (SG1–SG6), two bands with the same song id, private notes, remove vs. delete, legacy vs. r968 (SL1–SL4) |
| `browser/chat.browser.test.mjs` | Chat and in-app sharing (CH1–CH6, CL1): setlist share to band chat, DMs, flyer to chat, band switching, Mates roster, legacy vs. r968 |
| `test/rehearsal.unit.test.mjs` | Rehearsal logic and app/backend timing parity (RH1–RH6) |
| `browser/rehearsals.browser.test.mjs` | Rehearsal scheduling through the real screens (RS1–RS10, RL1): propose → vote → confirm → Home/Calendar, admin edit, owner cancel, refused override, manual and automatic reminders on a simulated clock, switching bands, Calendar cancel, r968 legacy |
| `browser/onboarding.browser.test.mjs` | Sign in and start a band from a blank start (OB1–OB5, OL1): no seeded accounts, bands or memberships |
| `test/availability.unit.test.mjs` | Availability logic (AV1–AV4) |
| `browser/availability.browser.test.mjs` | Availability through the real screens (AB1–AB5, AL1) |
| `browser/pay-contacts.browser.test.mjs` | Pay, Contacts and their exports (PC1–PC8, PL1): 3- and 4-member bands with overlapping ids, cents and penny splits, switching, real `.txt`/`.csv`/`.vcf` files |
| `browser/home-calendar.browser.test.mjs` | Home → gig → Calendar → setlist journeys (HC1–HC7, HL1–HL2), including band switching, edit/delete and legacy vs. r968 |
| `browser/tablets.browser.test.mjs` | iPads and Android tablets (TAB1–TAB4): start and join on tablets, every tab at nine tablet sizes, ⋮ menus and sheets turned while open, iPad (including one whose Safari reports a Mac) treated as iOS for Home Screen and alerts; the app may turn (manifest "any") and phones held sideways fit (TAB4). `browser/tablet-walk.mjs` is the picture walk behind samples/tablets/ |

## Data layout

```
setlists/{id}                                          r968 shared collection (legacy mode)
bands/{bandId}                                         name, ownerUid
bands/{bandId}/memberships/{uid}                       uid, memberId, role, status, displayName (+ inviteToken when joined)
bands/{bandId}/invites/{token}                         invitation: bandName, invitedByName, expiresAt, status
bands/{bandId}/pay/{id}, contacts/{id}                 pay log and contacts (r968 shapes; provisional roles)
bands/{bandId}/proposals/{id}                          rehearsal proposals (options, votes, responses, reminderState)
bands/{bandId}/reminders/{notificationId}              in-app reminder outbox, written once per reminder
bands/{bandId}/notices/cancel-{proposalId}-{memberId}  "rehearsal canceled" notice, one per bandmate, written once
bands/{bandId}/members/{memberId}.role               mirrors the membership role (who can vote); changed together with it
bands/{bandId}/activityLog/{id}, activity/{memberId}   band activity log; per-member usage counters
bands/{bandId}/members/{memberId}                      roster profile: name, inst, color, status
bands/{bandId}/messages/{id}, reactions/{id}           band chat
bands/{bandId}/dms/{a__b}/messages/{id}, reactions/{id}  direct messages (the two members only)
bands/{bandId}/setlists/{setlistId}                    shared with the band
bands/{bandId}/events/{eventId}                        r968 event shape (type 'gig' for shows)
bands/{bandId}/gigdetails/{eventId}                    r968 gig details (venue, city, ...)
bands/{bandId}/agendas/{eventId}                       rehearsal agendas
bands/{bandId}/gigdebriefs/{eventId}                   gig debriefs
bands/{bandId}/library/{songId}                        song library (r968 shape)
bands/{bandId}/songdetails/{songId}                    key, BPM, length, links, band notes
bands/{bandId}/members/{memberId}/songNotes/{songId}   private to that member
```

## Setlist storage modes

| Config | Mode | Behaviour |
|---|---|---|
| none (production today) | `legacy` | r968: `setlists` collection, same reads and writes |
| `{ setlists: { mode: 'band', bandId } }` | `band` | `bands/{bandId}/setlists` via the band-access module. Signed out, not a member, or any denied read/write shows an error. The band store never references the shared collection, so it cannot fall back. |
| anything else | invalid | error, no reads or writes |

Calendar data follows the same mode. In band mode:

- The shared `events` and `gigdetails` listeners are not started. The app's `events`
  and `gigDetails` (read by Home's next-gig card, the Calendar grid, drawer, gig
  detail view and the Setlists screen) are filled only from the gig-data module's
  band feed. Until it loads, Home shows its loading state.
- Agendas and gig debriefs listen to the band's copies.
- Every write to events, gig details, agendas and debriefs (gig sheet, gig edit,
  flyer, blackouts, rehearsal confirm, deletes and their cascade) goes to the band's
  copy. A refused write shows “Not saved — …” and no success message.
- `ootSwitchBand(bandId)` (for a future band picker) stops the previous band's
  listeners, clears its setlists, gigs, agendas and debriefs, closes the drawer and
  gig views, then loads the next band.

Songs follow the same mode. In band mode the Songs screen and the setlist song
picker show only the band's library (starting empty — no built-in songs and no
83-song seed), song details come from the band, and personal notes are read and
written only at `members/{memberId}/songNotes` for the signed-in musician.
“Remove from setlist” asks to REMOVE and keeps the song in the library. “Delete
from library” removes only the library entry; setlists keep their own copy of the
song (title, key and length as added), and the confirmation says so. Success is
shown only after the delete is confirmed.

Chat follows the same mode. In band mode the band membership sets who the sender is
(`ME`/`myName`), the roster (`members`), which conversations load (band chat plus DM
threads that include this member) and which recipients can be chosen. Band chat, DMs,
"Send to Band Chat", "Send to a member…" and the flyer's "Send to Band Chat" all write
to the band workspace; the shared `messages` / `reactions` / `members` collections are
never touched. Push notifications and roster editing are unavailable in band mode for
now (see the audit checklist). The test build counts top-level Firestore collections
each page touches (`window.__fsTop`) so tests can prove zero shared-chat access.

Setlist actions → **Link to Gig** opens the editor's LINKED GIG picker for an
existing setlist (r968 only showed it right after creating a setlist).

Saves resolve only after Firestore confirms the write. On failure the screen shows
“Not saved — …”, restores the last confirmed setlists, and shows no success message.

## Run

Needs Node 20+, Java 11+ (Firestore emulator) and Playwright's Chromium.

```bash
cd workspace-proof
npm install
npm test
```

`npm test` runs the unit tests, the rules tests (Firestore emulator) and the
browser tests (Firestore + Auth emulators). In the browser tests every request
to a host other than 127.0.0.1 is blocked and recorded; the run fails if the page
tries to reach production Firebase or the push worker. Set `OOT_SCREENSHOT_DIR`
to save screenshots.

The browser tests open the test build with:

- no query string → r968 legacy mode
- `?setlists=band&band=<bandId>&as=<email>` → private band mode, signed in to the
  Auth emulator as that made-up user

### Mutation check (optional)

To confirm the rules tests can fail, point them at a weakened copy of the rules:

```bash
OOT_RULES_FILE=/path/to/weakened.rules npx firebase emulators:exec --only firestore --project demo-oot-workspace "node --test test/band-workspace.rules.test.mjs"
```

## Running the backend reminder test (RS9)

RS9 loads `functions/index.js` and calls the scheduled handler against the local emulator. It needs the functions package's declared dependencies, installed once:

```bash
npm --prefix ../functions ci
```
