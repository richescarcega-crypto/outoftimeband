# Private band workspace — proof

A working proof that each band's data can be private, built from r968
(commit `41a64c9`). **Local Firebase emulator and made-up data only.**

- Project id is `demo-oot-workspace`. Firebase treats `demo-*` projects as
  emulator-only, so nothing here can reach the production project.
- `firestore.rules` in this folder covers only the new `bands/...` paths.
  **Never deploy it to production**: it would deny every collection r968 uses.
- `index.html` does not load `js/oot-band-access.js` yet, so the app on
  members' phones is unchanged (a unit test checks this).

## Files

| File | Purpose |
|---|---|
| `../js/oot-band-access.js` | Reusable band-access module: paths, roles, `can()`, `openBand()` → setlists + private notes |
| `firestore.rules` | Enforcement: band membership, roles, private notes, owner protection |
| `test/fixtures.mjs` | Two made-up bands: *The Neon Lanterns* and *Velvet Static* |
| `test/band-access.unit.test.mjs` | Module tests (no emulator) |
| `test/band-workspace.rules.test.mjs` | Emulator tests for the four requirements (R1–R4) |

## Data layout

```
bands/{bandId}                                         name, ownerUid
bands/{bandId}/memberships/{uid}                       uid, memberId, role, status, displayName
bands/{bandId}/setlists/{setlistId}                    shared with the band
bands/{bandId}/members/{memberId}/songNotes/{songId}   private to that member
```

Roles: `owner` > `admin` > `member` > `guest`. Memberships and bands are created
only by trusted server code (invite/claim flow, not built yet). Nobody can grant,
take or transfer `owner` from the app.

## Run

Needs Node 20+ and Java 11+ (for the Firestore emulator).

```bash
cd workspace-proof
npm install
npm test
```

`npm test` runs the unit tests, then starts the Firestore emulator, runs the
rules tests against it, and shuts it down.

### Mutation check (optional)

To confirm the tests can fail, point them at a weakened copy of the rules:

```bash
OOT_RULES_FILE=/path/to/weakened.rules npx firebase emulators:exec --only firestore --project demo-oot-workspace "node --test test/band-workspace.rules.test.mjs"
```
