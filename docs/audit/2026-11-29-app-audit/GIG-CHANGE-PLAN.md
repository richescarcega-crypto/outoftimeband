# First build: a gig change the whole lineup acknowledges

- **Planning document (2026-11-29).**
- **Built (M2):** a first version is built; see CHECKLIST "Gig changes and acknowledgments (M2)". Differences from this plan:
  - Recipients are chosen per change: there is no lineup yet (GCH-1).
  - Notices are in `gigNotices`, not `notices`.
  - Changes go through a transaction that refuses out-of-date screens.
  - Quiet hours and phone delivery wait for live push (GCH-4).
- **Parent:** [ROADMAP.md](ROADMAP.md) section 7. **Baseline:** the branding and flyer commit on `claude/peaceful-maxwell-hw7kjr`.

## The story

> The leader types in band chat: **"Elks moved load-in from 5:30 to 5:00. Use the side entrance."**

1. An **Update gig** action appears on that message (leaders only).
2. The leader reviews the change once: **Load-in 5:30 PM → 5:00 PM**, plus an optional note "Use the side entrance".
3. The gig details and Home both show **5:00 PM**.
4. The chat message keeps a link to the decision ("Gig updated · Elks, Sat Jan 16").
5. **Only the musicians playing that show** get one notice showing the **old and new time**.
6. Each musician taps **Got it** once.
7. The leader sees who acknowledged, and taps **Remind the 2 who haven't**. Nobody else is pinged.

The same change can start from the gig screen (Edit gig → change Load-in → Save → "Tell the lineup?").

## What exists to build on

| Piece | Where | Reuse |
|---|---|---|
| Gig record + details (`loadin`, `settime`, `venue`, `notes`) | `bands/{b}/events`, `bands/{b}/gigdetails`; gig sheet `saveGigSheet` / `saveGigDetail` | The fields that change |
| Change notices with "Got it", written once per bandmate inside the action | Rehearsal cancellation notices (`js/oot-rehearsal.js`, rules R12.3, browser RS9) | Same shape: `bands/{b}/notices/{noticeId}` per recipient, acknowledgment field |
| Reminders written once, readable by recipient/sender/admins | Reminder outbox (R10, RS remind tests) | "Remind the outstanding" = reminders to the unacknowledged only |
| Band Activity (who did what) | `bands/{b}/activity` (R10.6) | "Load-in changed by Avery: 5:30 → 5:00" |
| Band chat with typed messages | `js/oot-chat-store.js` (`shareType`, `imageKind`) | A `ref: {kind:'gig', id, changeId}` on the message |
| Home cue cards | `renderHomeRehearsalCue`, next-gig card | "Load-in changed — Got it" card |
| Closed-app reminders | Backend sweep (`functions/src/bandProposalReminderSweep.js`), schedule gated by `OOT_BAND_REMINDER_SCHEDULE` | Delivery once live push exists |
| **Gap:** private bands get **no** gig-change notice today | `notifyBand()` returns immediately in band mode | This build replaces that path for gig changes |
| **Gap:** no lineup | no `lineup` field anywhere | Added here (see Data) |

## Data

- **Lineup:** `gigdetails.lineup: [memberId]`.
  - Defaults to all active non-guest members when the gig is created.
  - Editable on the gig sheet: "Who's playing".
  - A sub is a guest member added to one gig's lineup (the full sub packet is later; see ROADMAP 7.2 #8).
- **Change record:** `bands/{b}/gigChanges/{changeId}`, written once, never edited:
  - `{gigId, fields: {loadin: {from:'17:30', to:'17:00'}}, note, by, at, sourceMessageId|null, lineup: [memberId], requestAck: true}`
- **Notices:** `bands/{b}/notices/{changeId}__{memberId}`, one per lineup member, created in the same batch as the change:
  - `{changeId, gigId, to, title, oldText, newText, note, createdBy, createdAt, ackAt: null}`
  - The recipient may set only `ackAt` (once).
- **The gig itself:** the same batch updates `gigdetails.loadin`, and `events` if the date/title changed.
  - The change id is stored on the gig as `lastChangeId`, so Home can say "changed since your last visit".
- **Chat link:** the source message gets nothing rewritten (messages stay immutable, except `seenBy`).
  - A new system-style band message `{shareType:'gig-change', ref:{gigId, changeId}}` is posted by the leader, so the conversation shows the decision.

## Rules (proof file first, then staging)

- Only owners/admins (or the gig's creator, decision DEC-new) can create `gigChanges`. The batch must include:
  - the gig update matching `fields.to` (`getAfter`)
  - exactly the notices for `lineup` (`existsAfter` per recipient, as cancellation notices do)
- Notices:
  - readable by the recipient and owners/admins
  - the recipient may update only `ackAt` (from null to `request.time`)
  - nobody else can update them
- Reminders for outstanding notices reuse the reminder outbox rules. Writing one requires that the notice has `ackAt == null`.

## Screens

1. **From chat:** a message from an owner/admin that mentions a time and matches an upcoming gig (by venue name or "load-in" / "set time" / "call") shows **Update gig** under it.
   - Parsing is a suggestion only. The review sheet shows the gig, each field old → new (editable), and the note.
   - Nothing changes until **Update and notify 4 players**.
2. **From the gig screen:** Save after changing load-in, set time, date or venue asks **Tell the lineup?**, with the same review sheet.
3. **Musician:**
   - Home card **Load-in changed: 5:30 → 5:00 PM · Elks · Sat** with **Got it**.
   - The gig details show the new time with "changed by Avery, 2 h ago".
   - The notice stays in the in-app inbox after Got it.
4. **Leader:**
   - The gig shows **Acknowledged 3 of 5**, with names.
   - **Remind the 2 who haven't** sends reminders to exactly those two.
   - Band Activity records the change and the reminder.

## Edge cases to design and test

| Case | Behaviour |
|---|---|
| **Quiet hours** (musician setting, e.g. 10 PM–8 AM) | The notice is written at once (in-app inbox and Home show it). Phone delivery waits until quiet hours end, unless the gig is within 12 hours (then deliver, marked important). |
| **Muted band chat** | Gig changes are a separate category (**schedule changes**); muting chatter never mutes them. |
| **Musician in two bands** | Title starts with the band name. Opening it switches to that band visibly and opens the gig. Acknowledging clears only that band's notice. The other band learns nothing. |
| **Duplicate prevention** | The change id is created once on the review sheet, so a double tap or retry writes the same ids (as `joinBand` does). A second change to the same field **supersedes** the first: open notices for the older change are marked `superseded`, and the musician sees one card with the latest time ("5:30 → 4:45"). Reminders are written once per notice per day (existing idempotency). |
| **Lineup changes after the notice** | Someone added later gets the current state on Home (no old/new history); someone removed keeps their notice, marked "You're no longer in this show's lineup". |
| **Offline reopen** | After one load, the gig details, the notice and its acknowledged state open with no signal. This needs Firestore offline persistence (COM-4). Got it offline is queued and syncs, and the leader sees it only after sync. Until persistence ships, the app says "You're offline — last updated 7:42 PM". |
| **Leader edits again before anyone acknowledges** | Supersede (above). The leader's view counts acknowledgments of the latest change only. |
| **Guest / sub** | Receives notices only for gigs where they're in the lineup. They can't see other gigs (needs per-gig guest access, ROADMAP 7.2 #8). |
| **Change from a member (not leader)** | **Update gig** isn't offered. Members can still edit gig details today (rules), so decide whether edits that change times should require owner/admin (DEC-new). |

## Proof plan

**Provable locally** (emulators, two or more browser contexts, no seeding):
- create band, invite three musicians, add gig with lineup
- leader types the chat message and uses Update gig
- every musician's Home and gig details show the new time
- notices exist only for the lineup
- Got it once (a second tap is a no-op)
- Remind reaches exactly the outstanding
- the other band sees nothing
- supersede on a second change
- rules tests for every write above
- backend sweep delivery logic with a stubbed push sender (as the reminder sweep tests do today)

**Needs live push or a real phone:**
- the lock-screen alert and its sound/quiet-hours behaviour
- iOS Home Screen push and Focus
- tapping an alert while the app is closed opens the right band and gig
- offline at a venue
- Samsung battery optimisation delaying delivery

Track these as PH rows in `staging/README.md` once staging exists.

**Beta measures**, logged in Band Activity:
- changes entered once vs edited again within 10 minutes
- percentage of the lineup acknowledging before the gig
- reminders sent per change
- a post-gig one-question survey to the leader: "Did you also text the band about this change?"

## Size

About 3 slices:
1. Lineup + change record + notices + rules + gig-screen path.
2. Chat **Update gig** + Home card + acknowledgments view + remind outstanding.
3. Supersede, quiet-hours policy in the backend sweep, and the multi-band labelling from ROADMAP 8.2.

One real-phone session follows, after live push.
