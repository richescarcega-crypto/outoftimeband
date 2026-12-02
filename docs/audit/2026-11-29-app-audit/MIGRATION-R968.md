# Moving Out of Time from r968 into the private-band app — rehearsal (2026-12-02)

**What this is:** a rehearsal on local emulators. It is not the move itself. Production, its data and its members were not touched. No invitations, chat messages, e-mails or alerts went to anyone.

**Data used:** *representative* r968-format records.
- No authorized offline snapshot of production exists in the repository.
- The records follow r968's shapes field for field: `workspace-proof/migration/representative-r968.mjs`.
- The six musicians are r968's built-in roster, which is hardcoded in r968 together with their photos.
- Everything else is fictional: gigs, venues, songs, links, chat, pay and contacts.
- What Rich would supply for a real rehearsal is listed under "What Rich supplies" below.

**The proof:**
- Browser story **MIG1–MIG7**: `workspace-proof/browser/migration.browser.test.mjs`.
- Mapper unit tests **MAP-U1–U4**: `workspace-proof/test/migration-map.unit.test.mjs`.
- Pictures: `samples/migration/`.
- The tested commit and suite results are in the handoff.

---

## 1. What r968 stores, and where it goes

| r968 (root collection) | Private band | How |
|---|---|---|
| `members/{name}` `{id 1–6, name, inst, av, color, …}` | `bands/{b}/members/{memberId}` | Each r968 number is linked to that musician's account (§3). Their roster entry keeps the name and instrument they chose. The copy adds r968's order and photo. Anyone not joined yet becomes a named stand-in `r968-N`, labelled **From r968 · not joined yet**. |
| `members` ph / em / addr / bday | `bands/{b}/memberContacts/{memberId}` | **Shown on Mates** (2026-12-02). Bandmates and leaders read them; guests, removed members and other bands can't (rules R18). Each musician edits their own; a leader edits a mate without an account. A rerun keeps anything a musician typed themselves. |
| `members` admin / rollout fields | `bands/{b}/r968Archive/members__{name}` | Archived. Nobody can read the archive from the app, not even the owner (R18.4). |
| `events/{id}` (gigs, rehearsals, blackouts) | `bands/{b}/events/{id}` | Same id and shape. Blackouts get `scope: 'member'` and the musician's member id. |
| `gigdetails/{id}` | `bands/{b}/gigdetails/{id}` | Same, minus the `flyer*` fields. |
| `gigdetails.flyerData` + `flyer*` (the saved r968 flyer) | `bands/{b}/flyers/gig-{id}` | The **same image** becomes the gig's saved flyer (version 1), with the text it shows. |
| `setlists/{id}` `{name, gd, songs[], linkedGigId}` | `bands/{b}/setlists/{id}` | Same id, songs in order, same `linkedGigId`. A typed "SET BREAK" line becomes a real set break. The owner is recorded as the maker. |
| `library/{id}`, `songdetails/{id}` (YouTube, lyrics, discography, practice links) | `bands/{b}/library`, `bands/{b}/songdetails` | Same ids and shapes. `addedBy` is mapped. |
| `songpersonal/{song}__{Name}` | `bands/{b}/members/{memberId}/songNotes/{song}` | Re-keyed to the musician. Private to them. |
| `messages` with `to:'band'` | `bands/{b}/messages/{id}` | Same id, text, time and shares (setlist, flyer image). Sender and read receipts are mapped. |
| `messages` with `to: N` (direct) | `bands/{b}/dms/{a__b}/messages/{id}` | Moved to the pair's private thread. |
| `reactions/{msg}` | `…/reactions/{msg}` beside its message | Members mapped. |
| `pay/{id}` `{date, venue, gross, exp}` | `bands/{b}/pay/{id}` + `split` | The **reconciled split is stored** with each payout (§5), so roster changes don't rewrite history. |
| `contacts`, `agendas`, `gigdebriefs` | same names under the band | Same; `lastEditedBy` mapped. |
| `logo.jpg`, `band_image_09.png`, `Jim.png` … (bundled files) | `bands/{b}/media` + `mediaData`, `branding/current` | Encoded with the app's own image code into the band's images. The logo is left unframed, so Home fits r968's round logo edge to edge. Home photo 9 is framed as r968 frames it. Each photo becomes that musician's portrait. The catchphrase becomes the band's tagline. |

### No clean destination (archived in `bands/{b}/r968Archive`, not shown anywhere)

| r968 | Why | Decision for Rich |
|---|---|---|
| `announcements` | No announcements screen in private bands | Re-post any current one in chat, or keep the archive |
| `suggestions` (song votes) | No song-vote screen (r968 Home shows "Song vote pending") | Add the songs, or wait for a song-vote feature |
| `importantDates` | `bands/{b}/importantDates` | **Moved, not archived** (2026-12-02). Shown on the Calendar (the day's marker and card) as in r968. Musicians add them; leaders remove them; guests read only. |
| `proposals` (open rehearsal votes) | Single-date yes/maybe/no shape; the band uses multi-date proposals | **Close open proposals in r968 before the switch**, or re-propose |
| `availability` ranges | r968 also writes each day as a blackout event; those move | none (the days move) |
| `notifprefs`, `notiflog` | Different categories; a log of r968's sends | Each musician sets alerts again in the new app |
| `activity` (usage counters) | Rollout tracking, not band history | none |
| Member admin flag, rollout fields | Not band history | none |

Each archive document holds `{collection, id, data}`, so nothing is lost and any item can be restored later.

## 2. How the copy runs

Tool: `workspace-proof/migration/migrate-r968.mjs`, with commands `snapshot`, `load-source`, `export`, `baseline`, `migrate` and `restore`.

**Emulator-only by construction.** Every database handle comes from `store.openDb`. It refuses anything but a loopback `FIRESTORE_EMULATOR_HOST` and a `demo-` project, and demo projects never reach Google.

**Rerun-safe:**
- Every destination document has a fixed path: the r968 id, plus fixed image ids `r968-logo`, `r968-home-09` and `r968-portrait-N`.
- The tool keeps a **manifest** (path → fingerprint of what it wrote). Entries stay *pending* until their batch commits.

**Interrupted and rerun (MIG2):**
- The copy was killed with SIGKILL just after its second batch. At that point only roster, events, one gig's details, the flyer and part of the archive had landed.
- The rerun finished it. Each gig, setlist, song, song detail, payout, contact, agenda, debrief and message exists **once, with its r968 id**.
- A third run changed nothing (trees identical).

**Restore (MIG6):** `restore --baseline` returns the band to the export taken just after Rich made it, before any copy. It deleted 110 documents and rewrote 3, then compared equal to the baseline.

**No alerts:**
- The copy only writes documents. Chat pushes are sent by the app when a musician taps Send, and the copy never runs that.
- There are no Firestore triggers in `functions/`. The scheduled reminder sweeps read proposals; the copy archives r968's proposals instead of creating band proposals.

## 3. Linking musicians to accounts — **decision for Rich**

A private band keys each musician by their account: `memberships.memberId == uid` is enforced by the rules. r968 numbers them 1–6, with "tap your name".

Ids can't simply be carried over. Every message, read receipt, reaction, blackout, debrief and song note names its musician by that number.

**Option A (recommended, built and tested):**
1. Rich creates the band in the app. Each musician joins with their own invitation and account.
2. Rich confirms the map: r968 number → account (in the test, an `identity.json` file).
3. Anyone not joined yet is copied as a named stand-in, `r968-N`, with their r968 photo:
   - their messages show their name and face;
   - pay still splits six ways;
   - Mates shows **From r968 · not joined yet**, and the leader's menu doesn't offer Remove, because removing a stand-in would delete the name their history shows.
4. When they join, rerunning the copy with them added to the map links them (MIG5):
   - Jim's r968 message became his account's;
   - his private DM with Zach moved to their thread;
   - his stand-in went away;
   - his photo became his portrait, and he stayed first in pay order.
   - Nothing was duplicated.

**Option B (not built): a claim invite.** The invitation carries the r968 number, and joining takes over the stand-in. That needs a rules change (memberId ≠ uid) and app work.

**Option C: copy only after all six have joined.** This is the simplest, but the band waits for the last person.

**Rich decides:**
- **A, B or C.**
- **Who confirms each match.** The map is by person, not by name. Two r968 members could share a name, and a renamed r968 member has a new name-keyed document.
- **Retiring a musician who left before the switch.** Keep them as a stand-in, or archive them. Archiving changes how old payouts divide (§5).

## 4. Changes in r968 between the rehearsal and the switch

Tested in MIG5:
- After the rehearsal copy, **Ed posted in r968** (the original app).
- A fresh read-only `export` was taken and the same `migrate` run again.
- Ed's message arrived once.

What the band had already changed in the new app **was kept and reported, not overwritten.** Rich had moved the familiar gig and revised its flyer, so `events/{gig}`, `gigdetails/{gig}` and `flyers/gig-{gig}` appeared as conflicts.

Read receipts don't count as changes; a rerun keeps them. This was found here: reading the chat had marked every message "changed".

How each kind of change is handled:
- **Added in r968:** copied on the next run.
- **Edited in r968:** updated, unless the band changed it in the new app (conflict, listed).
- **Deleted in r968:** removed from the band, unless the band changed it (listed).

**Recommended cutover:**
1. Announce a time.
2. At that time, r968 becomes read-only for the band (Rich: a notice, or a rules change).
3. Close open r968 proposals.
4. Take the final export, then run the final copy.
5. Review the conflict list (expected: empty if nobody used the new band early).
6. Everyone opens the new app.

The r968 proposal-reminder sweep should be stopped at the same time.

## 5. What changed for musicians (same records, different look)

| What | r968 | New app |
|---|---|---|
| Typed set break | Counted as a song ("8 songs", a numbered "— SET BREAK —") | A real break, "SET 2" ("7 songs") |
| Pay amounts | "$812.5", "$1,412.5" | "$812.50", "$1,412.50" — the same cents |
| "Your share" on Pay | Whole dollars ("$235") | The sum of your cuts to the cent ("$235.42" = $135.42 + $100.00) |
| Pay splits | Not stored; recomputed across **today's** roster, so a departure rewrites old payouts | **Stored at the move, as r968 showed them** (Harbor Days: $812.50 → $135.42 × 4, $135.41 × 2). They are kept when someone leaves or is renamed (MIG5b). A payout with missing amounts, or dated before `--roster-since` without a `--roster-history` period, shows **split not on record**: net only, and the reason on tap. Tap any payout for who got what. |
| Home photo | r968's wider panel | A taller panel. r968's left-to-right framing is kept exactly, with a little more above and below. The strip r968 shows matches pixel for pixel within tolerance (MIG3). |
| The r968 flyer | Saved image plus a template the r968 editor can reopen | The same image, viewed and shared as-is. **Update flyer** starts a new design (photo, venue or type-led) and keeps the r968 image as version 1. |
| Home alerts for song votes and announcements | Shown | Not shown (archived, §1) |
| Who made a setlist | Not recorded | The band owner |
| Chat history | Last 100 messages shown | Last 100 shown (older ones are copied, not shown — same as r968) |
| Identity | Tap a name | Own account; stand-ins until they join |

### Flyers: what the gig said vs. what was printed (2026-12-02, Rich's Galaxy)

A saved flyer now records what the gig and venue said at that save (`source`), separately from what the musician printed (`text`). Update flyer compares `source` with the gig now.

- An address or note typed on the poster no longer reads as a change.
- A real change does. *Use the new details* changes only what changed and keeps the note.
- Older flyers without `source`, including Rich's December 10 one, count only a new date. They record `source` the first time a musician opens them.
- Migrated r968 flyers carry `source` from r968's flyer fields.
- Proof: FS3 (fails on `aeabe08`).

## 6. Side by side: one familiar gig, "Lantern Room Saturday"

`samples/migration/compare-*.png` (r968 on the left, the migrated band on the right, same phone size):

- **compare-familiar-gig.png:** December 18, Set 8:00 PM · Load-in 6:30 · Sound check 7:30, The Lantern Room. The flyer, and the setlist "Lantern Room — two sets" linked. The new card reads **VIEW FLYER**.
- **compare-setlist.png:** the same eight lines in order. The typed break is now a real break.
- **compare-chat.png:** the same messages, senders and times. The new app shows each musician's r968 photo beside their message.
- **compare-pay.png:** the same payouts and Rich's cut.
- **compare-home.png:** the same logo, catchphrase and group photo.

Following that gig through the new app (MIG3, as Rich):
1. Calendar → Dec 18 → the day card shows **VIEW FLYER**.
2. Gig Details shows venue, street, city and show time.
3. **View flyer** opens the exact r968 image, with Share.
4. Setlists → its card names the gig. Opened, it shows song order and the break.
5. Songs → Neon Highway → YouTube and lyrics open the links saved in r968.
6. Move the gig a week → **UPDATE FLYER** → *Use the new details* → *Save revised flyer*. Version 2 is saved; the r968 image is kept as version 1.
7. Mates: portraits for Amy (joined) and Rachel (not joined yet). Chat: Rachel's message carries her portrait.
8. DM with Amy: both messages. Jim and Zach's private DM is not visible to Rich.
9. Pay matches r968 to the cent.

**A second band (MIG4):**
- Its owner's Calendar, Songs, Setlists, Chat, Mates and Pay never show an Out of Time gig, song, message, contact or musician.
- Direct reads of Out of Time's gig, setlist, message, payout, flyer and logo are refused by the rules.

## 7. What Rich supplies for a real rehearsal

**Exact steps: [EXPORT-R968.md](EXPORT-R968.md).** There is a read-only export script (`export-production.mjs`, with guards) and an offline rehearsal script (`rehearse-offline.mjs`, which checks the result and shows it beside the original r968). The bullets below are the original outline.


1. **A read-only export of production's r968 collections** (the list in `R968_COLLECTIONS`).
   - Either a Firestore managed export, converted to the snapshot JSON, or the tool's `export` command pointed at production with read-only credentials.
   - The tool refuses anything but an emulator today. Enabling that read is a deliberate one-line change for Rich to make and run.
2. **The identity map:** each of the six, and which invitation or account is theirs.
3. **Decisions:** §1 (archived features), §3 (linking) and §4 (the cutover time).
4. **The r968 Home photo they actually see:** the default is photo 9. r968 never saves a musician's choice (`bandImagePref` is written but not read back).

## 8. What remains unverified

- **Real data:**
  - counts and sizes (message volume, r968 flyer images near 1 MB, very long setlists);
  - odd records (deleted members, renamed members, duplicates, missing gigs);
  - emoji and edge text;
  - actual DM use.
- **The physical Galaxy** on a migrated band. The rehearsal band lives in local emulators, which a phone can't reach. Staging would need the tool to write to a real project — Rich's call.
- **Production rules and deployment** of the new app with these changes.
- **Time zones:** the copy keeps r968's date strings. Times written by r968 as text ("8:00 PM") are kept as text.

## 9. What blocks moving the original band

1. The production snapshot (§7.1) and a rehearsal on it, with counts and a sample of real gigs checked side by side.
2. Rich's identity decision (§3), and each musician's account.
3. Decisions on the archived r968 features (§1), especially open proposals and song votes.
4. A cutover window with r968 read-only (§4), and stopping r968's reminder sweep.
5. Deploying the new app and rules (Rich).

## 10. What an existing band will feel, record by record (2026-12-02)

All results here used **representative records** (MIG1–8, MAP-U1–6). None used an actual offline export yet; that needs Rich's export (EXPORT-R968.md).

| Record | Before (r968) | After (the band) | Still missing / decision |
|---|---|---|---|
| **Open rehearsal proposals and votes** | One proposed date; each member answers yes/maybe/no; reminders | **Moved as the band's proposal:** that date as its one option, everyone's yes/maybe/no kept, the proposer recorded. Musicians vote, edit, confirm or cancel as usual. Reminders resume 10 hours after the move, not all at once. Closed or canceled ones are archived. | Nothing for the musician. Rich: close stale ones in r968 before the switch (optional). |
| **Announcements** | A leader posts one; everyone sees it on Home until they dismiss it | Archived (kept, not shown). The band has chat, gig change notices and Home reminders, but no "announcement" record. | **Decision:** retire it (post anything still current in chat), or build announcements for private bands. |
| **Song suggestions and votes** | Suggest a song with a YouTube link; members vote; "Song vote pending" on Home | Archived (kept, not shown). | **Decision:** retire it (add the songs the band wants), or build song votes for private bands. |
| **Former members' history** | r968 shows only its six; old messages from someone else lose their name | A former member is moved as **"left the band"**. Their messages keep their name. They aren't in today's roster, votes or pay splits. A sender with no member record shows as "Former member N" and is reported. | Rich gives a name if the report lists any "Former member N". |
| **Older flyers** | One saved flyer per gig (re-saving replaced it) | Each gig's saved flyer, **past gigs too**: VIEW FLYER on its day card opens it, with Share. The first new edit keeps the r968 image as version 1. | r968's template can't be edited (a new design starts instead). |
| **Payouts** | Split live across today's six | The split r968 showed, kept per payout; who got what on tap. "Not on record" when it can't be established. | Rich: `--roster-since` and any earlier rosters. |
| **Members' phone, email, address, birthday** | On Mates for everyone | On Mates for bandmates and leaders (guests and other bands can't). Each musician edits their own. | **Decision:** whether address and birthday should be leaders-only. |
| **Important dates** | Calendar, everyone | Calendar (marker and day card), as in r968. Musicians add them; leaders remove them. | — |

### Tab by tab (r968 → the band)

- **Home:** the same next gig and rehearsal, logo, catchphrase and photo. r968's "Song vote pending" and announcement banner have no counterpart (see above).
- **Calendar:**
  - Month and Agenda with one Filter;
  - a ticket for gigs and a microphone for rehearsals;
  - Rehearsal proposals (+ New proposal inside) and Share band schedule in ⋮;
  - flyers read Make, View or Update correctly.
- **Songs:**
  - the title opens Song details, with key, BPM, lead vocal, length, practice recording and Lyrics;
  - the album art plays YouTube;
  - Add to setlist… and Add to rehearsal… (with a cue);
  - band notes and my notes stay separate.
- **Setlists:**
  - the same songs, order and gig links;
  - a typed break becomes a real break;
  - an unsaved reorder now survives a removed song and a bandmate's edit.
- **Chat:** the same messages, senders, times, reactions and flyer images. Direct messages are private to the two people.
- **Mates:**
  - the roster, with r968 photos as portraits;
  - phone and email for bandmates;
  - "From r968 · not joined yet" until each musician joins.
- **Pay:** the same totals and cuts to the cent, kept when the roster changes; who got what on tap.
