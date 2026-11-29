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
| `../js/oot-gig-store.js` | Gig data for the Setlists screen (linked-gig label, LINKED GIG picker, upcoming-gig banner, create dialog): r968 rules in `legacy`, current band only in `band` |
| `firestore.rules` | Enforcement: band membership, roles, private notes, owner protection |
| `test/*.unit.test.mjs` | Module and store tests (no emulator) |
| `test/band-workspace.rules.test.mjs` | Emulator rules tests (R1–R5) |
| `browser/test-app-server.mjs` | Builds a local test copy of `index.html` in memory (Firebase 10.7.1 from `node_modules`, emulator config) and serves it on 127.0.0.1 |
| `browser/app-page.mjs` | Shared Playwright helpers (blocks and records every non-local request) |
| `browser/setlists.browser.test.mjs` | Playwright tests of the real Setlists screen (B1–B5) |
| `browser/gigs.browser.test.mjs` | Setlist-to-gig tests (GL1–GL2 legacy vs. the original r968 page, GB1–GB6 two bands with the same gig id and date) |

## Data layout

```
setlists/{id}                                          r968 shared collection (legacy mode)
bands/{bandId}                                         name, ownerUid
bands/{bandId}/memberships/{uid}                       uid, memberId, role, status, displayName
bands/{bandId}/setlists/{setlistId}                    shared with the band
bands/{bandId}/events/{eventId}                        r968 event shape (type 'gig' for shows)
bands/{bandId}/gigdetails/{eventId}                    r968 gig details (venue, city, ...)
bands/{bandId}/members/{memberId}/songNotes/{songId}   private to that member
```

## Setlist storage modes

| Config | Mode | Behaviour |
|---|---|---|
| none (production today) | `legacy` | r968: `setlists` collection, same reads and writes |
| `{ setlists: { mode: 'band', bandId } }` | `band` | `bands/{bandId}/setlists` via the band-access module. Signed out, not a member, or any denied read/write shows an error. The band store never references the shared collection, so it cannot fall back. |
| anything else | invalid | error, no reads or writes |

Gigs follow the same mode. In band mode the gig store is never given the shared
`events` / `gigDetails` lists; until the band's gigs load it shows “Loading linked
gig…”, and a gig id the band doesn't have shows “Linked gig not found”.
`ootSwitchBand(bandId)` (for a future band picker) stops the previous band's
listeners and clears its setlists and gigs from the screen before loading the next
band. Calendar still uses the shared gig list, so in band mode it does not match
gigs to band setlists.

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
