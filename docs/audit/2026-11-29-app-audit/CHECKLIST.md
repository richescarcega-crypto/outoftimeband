# Open findings checklist

- **Source:** the 2026-11-29 app audit ([README.md](README.md)). Line numbers refer to `index.html` at `2fcec4b` unless noted.
- **Evidence labels:** **B** = verified in the browser against local emulators; **C** = read in the code; **P** = needs a real phone.
- **Updating:** tick an item and note the commit when it is fixed and tested.
- **Roadmap:** [ROADMAP.md](ROADMAP.md) covers the commercial plan, the new-customer trace, life-of-a-band scenarios, images and Help design, costs, and the release sequence. Its section 4.1 reconciles older findings with later commits.

## Private-band data isolation

- [x] **ISO-1** *(B)* "Send to Band Chat" from a setlist writes to the shared `messages` collection; another band's chat shows it.
  - **Fixed (chat & sharing change):** in private-band mode band chat is `bands/{b}/messages`. Browser test CH1: an ALPHA bandmate receives the share; BRAVO cannot see it, and a direct read is refused.
- [x] **ISO-2** *(C)* "Send to a member…" DMs and the flyer's "Send to chat" use the same shared path (`saveMsg`).
  - **Fixed:** DMs are `bands/{b}/dms/{pair}/messages`, readable only by the two members (CH2, rules R8.2). The flyer posts to band chat (CH3).
- [x] **ISO-3** *(B)* Chat band thread and DMs read the shared `messages` and `reactions`.
  - **Fixed in private-band mode:** the shared listeners never start, and reactions live with their messages. Every chat test checks zero access to shared `messages`, `reactions` and `members`.
- [ ] **ISO-4** *(B)* Roster and identity came from the hardcoded six Out of Time members and the name picker.
  - **Fixed in private bands:** chat, DMs, Mates, Pay per-member and proposals use the band membership and roster (`3f284aa`, `cb42cc1`, `86f5c8b`).
  - **Still open (Release A):** there is no sign-in at all; the name picker is the first screen.
- [ ] **ISO-13** *(B)* Private-band mode: push notifications are switched off (no chat, gig or proposal pushes). Push targets and the notification log are Out of Time's shared setup. A band-scoped push design is needed (CH6 shows private-band pages make no push calls).
- [ ] **ISO-14** *(C)* Private-band mode: roster editing (Add Member, rename, remove, member field edits, band-image choice saved on the member) shows "Editing the band roster isn't available for private bands yet." Roster profiles are managed in `bands/{b}/members` (owners/admins by rules); an in-app editor is needed.
- [ ] **ISO-15** *(C)* Private-band mode: reaction documents can be written by any band member (band chat) or either DM participant. Reactions are not validated per reacting member.
- [x] **ISO-16** *(C)* Private-band mode: activity tracking (`activity`) is still shared; the chat send path still calls `_trackActivity`.
  - **Fixed:** usage counters go to `bands/{b}/activity/{memberId}`; each member writes their own, and owners/admins read all.
  - Proposal actions go to `bands/{b}/activityLog`, shown as **Band Activity** in the Home ⋮ menu for owners, admins and members (RS1–RS6, rules R10.6).
  - Private-band pages make zero reads or writes to the shared `proposals`, `activity` and `notiflog` (every RS test).
- [x] **ISO-5** *(B)* Mates contacts read the shared `contacts`.
  - **Fixed:** private bands use `bands/{b}/contacts` (PC3, PC4, rules R9).
- [x] **ISO-6** *(B)* Pay screen and gig history read the shared `pay`.
  - **Fixed:** private bands use `bands/{b}/pay`; splits use the band roster (PC1, PC2, PC4, rules R9).
- [x] **ISO-7** *(B)* Rehearsal proposals (Calendar and the Home banner) read the shared `proposals`.
  - **Fixed:** private bands use `bands/{b}/proposals`, with several dates per proposal and per-date answers (browser tests RS1–RS6, rules R10).
  - The Home "on deck" fallback and the Calendar badge use the band's proposals.
  - The r810 Home fallback listener no longer reads the shared collection in a private band.
- [x] **ISO-8** *(B)* Song suggestions and votes (Home card, Songs) read the shared `suggestions`.
  - **Closed for private bands (checked Dec 21):** suggestions are band-scoped (`bands/{b}/suggestions`, in `BAND_SCOPED_COLLECTIONS`). The shared listeners (`listenSuggestions`, the Home fallback) return early in band mode. The shared copy stays for Out of Time until migration.
- [x] **ISO-9** *(C)* Announcements, Important Dates and availability are shared.
  - **Closed for private bands (checked Dec 21):** announcements and Important Dates are band-scoped too (`_ootIDates`, `BAND_SCOPED_COLLECTIONS`).
  - **Availability fixed for private bands:** entries are the band's own Calendar blackouts. The r968 shared `availability` list is never read or written there (AB1–AB4 check zero access).
  - **Still shared:** announcements and Important Dates.
- [x] **ISO-10** *(C)* *(activity part fixed via ISO-16, `86f5c8b`; `notifprefs`/`notiflog` still shared)* Notification settings (`notifprefs`), notification log (`notiflog`) and activity (`activity`) are shared. Push targets are Out of Time member ids, and the push link is the Out of Time URL.
  - **Closed for private bands (checked Dec 21):** `saveNotifPrefs`, `listenNotifPrefs`, `_writeNotifLog` and `notifyBand` return in band mode; band alerts use per-band settings (My notifications). The Notification log menu shows only outside a band.
- [x] **ISO-11** *(C)* The "joined Out of Time" push goes to member id 3; `_bootstrapAdmin` names a specific person.
  - **Closed for private bands (checked Dec 21):** both live only in the legacy Out of Time name picker; `_bootstrapAdmin` returns in band mode, and the name picker never shows there.
- [x] **ISO-12** *(C)* Proposal reminders backend (`functions/`) reads the shared `proposals`.
  - **Closed for private bands:** they use `bandProposalReminderSweep` + `bandReminderScheduler` (`c08ab3b`; not scheduled). The r968 sweep stays as legacy for Out of Time until migration.
  - **Partly done:** `functions/src/bandProposalReminderSweep.js` sends private-band reminders. It reuses the 24 h / 10 h policy, the deterministic ids and the live gates.
  - Tested against the emulator with a simulated clock (R11). It is **not exported or scheduled**, and push stays off.
  - The existing r968 sweep is unchanged.

## Exports and sharing

- [ ] **EXP-1** *(B)* ICS end date equals the start date in US time zones. `new Date('YYYY-MM-DD')` is parsed as UTC, then `getDate()` runs in local time (≈36921). Browser results for a 2026-12-12 event:
  - America/Los_Angeles and America/New_York: DTEND `20261212` (zero-length).
  - UTC and Europe/Berlin: DTEND `20261213` (correct).
- [ ] **EXP-2** *(B)* ICS descriptions contain a literal `\n`. The code builds `'\\n'`, then `_icsEscape` doubles the backslash. See `samples/private-band-ALPHA__OOT-Events.ics`.
- [ ] **EXP-3** *(C)* ICS has no event times (all-day only), no line folding, and crashes if any event lacks a date (sort).
- [x] **EXP-4** *(B)* Pay export in a private band contains the shared pay entries.
  - **Fixed:** PC5.
- [x] **EXP-5** *(B)* Pay "Per member" and "YOUR TOTAL" divide by the Out of Time roster (6), not the band.
  - **Fixed:** each member's share is listed by name, and leftover cents go to the first members in roster order. Tested with 3- and 4-member bands (PC1, PC2, PC5).
- [x] **EXP-6** *(B)* Pay net is written as raw floating-point text.
  - **Fixed:** all pay math is in whole cents. $100.10 − $90.05 shows and exports as $10.05 (unit test M1; browser tests PC1, PC5, PL1). Example: gross **$100.10** − expenses **$90.05** exports Net as **`10.049999999999997`** in both the CSV and the text export. Expected **`10.05`**. (`_genCSVPay` `String(net)`; `_buildPayTextExport` `'$' + net`.)
- [ ] **EXP-7** *(B)* RTF writes "·" (and any non-ASCII text) as raw UTF-8 under `\ansi`, so it shows garbled. See `samples/private-band-ALPHA__OOT-ALPHA_Setlist.rtf`.
- [ ] **EXP-8** *(C)* *(partly fixed: the pay CSV now has a BOM, a formula guard and CRLF; the setlist and library CSVs are still open)* CSV has no UTF-8 BOM (Excel may show garbled characters), no formula-injection guard (`=`, `+`, `-`, `@`), and values containing `\r` are not quoted.
- [x] **EXP-9** *(B)* Contacts `.vcf` in a private band contains the six Out of Time members (`ORG:Out of Time`) plus the shared contacts. See the redacted sample.
  - **Fixed:** the file holds the band roster with `ORG:<band name>`, plus the band contacts. Named `<band>-contacts.vcf`, with CRLF line endings and `\r` escaped (PC6, PC4). Sample: `samples/after-pay-contacts/`.
- [x] **EXP-10** *(C)* Crash risks: setlist share with no name (`toUpperCase`), library CSV with a missing title (sort). **Closed Dec 20 (beta plan):** the setlist header no longer upper-cases the name (setlist files are headed `<Band> — setlist`). The three song sorts (library CSV, Word and text exports) and the member, chat-channel and pay-name sorts now treat a missing name as blank instead of stopping. *Proof:* unit suite 290/290. Not in a browser test: a song with no title can only come from old imported records, so the test would have to seed one.
- [x] **EXP-11** *(C)* "OUT OF TIME" headings, the `OOT-` filename prefix, `out-of-time-contacts.vcf`, the ICS `PRODID`/`@outoftime` UID, and "Shared from Out of Time band app." are hardcoded for every band. **Closed Dec 20 (beta plan), found already done:** headings, file names, the contacts file and "Shared from" use the band's or the app's name (RN1, chatshare, pay-contacts check). The ICS `PRODID` uses the app's name. The calendar event ID keeps `@outoftime.app` on purpose: no one reads it, and changing it would make every calendar that imported a gig show it twice.
- [ ] **EXP-12** *(C)* The image viewer always saves `OOT-Image.jpg`, even for PNG images.
- [ ] **EXP-13** *(P)* Android may refuse to share `.ics`, `.rtf` and `.vcf` as files (`canShare`), so the raw text would be shared instead.
- [ ] **EXP-14** *(P)* Importing the `.ics` into Apple and Google Calendar; opening the `.rtf` in Pages and Word; opening the `.csv` in Excel and Numbers.
- [ ] **EXP-15** *(B)* "Share All Setlists" offers "Android / phone share sheet" on every device, including iPhone.

## Pay and Contacts — open items

- [ ] **PAY-1** *(C)* Pay entries can't be edited or deleted in the app (r968 has no UI). Rules allow owners/admins to.
- [ ] **PAY-2** *(C)* Gig History still matches pay to gigs by date plus venue name, not by gig id.
- [x] **PAY-3** *(C)* The "Band Activity" card on the Pay tab reads the shared `activity` (see ISO-16).
  - **Correction:** r968 has no Band Activity card on Pay. r42b moved it to a modal, and r104 retired that modal. Only a code comment still says "Pay tab".
  - The counters it used are band-scoped now (ISO-16).
- [x] **PAY-4** *(B)* Pay dates used the UTC day.
  - **Fixed:** the local calendar date (PC1).
- [x] **PAY-5** *(C)* Venue names were inserted into the page unescaped.
  - **Fixed:** escaped on the Pay list.

## Rehearsal scheduling (private bands)

Built in this change. Tests:

| Group | Tests | What they cover |
|---|---|---|
| Unit | RH1–RH6 | Proposal logic and timing |
| Rules | R10.1–R10.6, R11.1 | Database rules and the backend sweep |
| Browser | RS1–RS7, RL1 | The real screens |

### What a musician can do

- Propose one or more dates.
- Answer each date Yes, Maybe or Can't, or choose "I can't make any of these dates". Either counts as a response.
- Change their vote.
- See each person's answer per date, who still has to respond, and an accurate "N of M responded" count.

### What a manager can do

A manager is the person who proposed it, an owner or an admin.

- **Edit proposal:**
  - Changing a date or time keeps everyone's answers for the unchanged dates.
  - The changed date is marked CHANGED.
  - The card lists who needs to respond again and records who edited it.
- **Cancel proposal:**
  - The card shows **Canceled**.
  - Votes are refused by the database.
  - Reminders stop.
- **Confirm rehearsal:** puts one date on the Calendar as a single event (`reh-{proposalId}`). A repeat or simultaneous confirm reports "already confirmed" and writes nothing.
- **Remind nonresponders:**
  - Shows the names and the count first.
  - Re-checks each person at send time, so someone who just answered is skipped.
  - A double tap or retry sends once.

### Automatic reminders

- **Timing:** 24 h after the proposal (or after an edit that needs new answers), then every 10 h.
- **Where they run:** on any band member's open app (every 30 minutes and on return to the app). The backend module is ready but not scheduled.
- **When they stop:** when the member answers, the proposal is canceled or confirmed, or every date has passed.
- **Delivery:** in the app only, as a banner plus "Reminder received" on the card. Push is off for private bands.

### Open items

- [ ] **REH-1** *(C)* The reminder schedule exists (r109/r114: 24 h, then every 10 h), but parts were never defined:
  - a maximum number of reminders
  - quiet hours or the band's time zone
  - whether to stop a set time before the first date

  See DEC-7.
- [x] **REH-2** *(B)* Automatic reminders were sent only from a band member's open app.
  - **Fixed for the backend:** `functions/src/bandReminderScheduler.js` is the scheduler entry point.
  - `index.js` exports `bandRehearsalReminderSweepScheduled` only when `OOT_BAND_REMINDER_SCHEDULE=1` is set at deploy (it is not).
  - Firestore access needs liveConfig's gates or the local emulator (demo project).
  - RS9 runs it with every browser closed: the reminder is waiting when the musician opens the app, retries create nothing, and canceled/confirmed proposals get nothing.
  - **Still to do:** production scheduling (a deploy decision) and phone push.
- [x] **REH-3** *(B)* Canceling a confirmed rehearsal.
  - **Fixed:** owners/admins get **Cancel rehearsal** in the Calendar drawer, the event options and the rehearsal editor. It replaces "Delete event" for rehearsals that came from a proposal.
  - The dialog shows title, date, time and location before confirming.
  - One transaction:
    - removes the event and agenda
    - keeps the proposal as Canceled, with its dates, votes, confirmed date and what was canceled
    - writes one in-app notice per bandmate
    - records Band Activity
  - Online members see the notice at once; an offline member sees it when they next open the app. It is shown until acknowledged ("seen" is stored, so other devices don't repeat it).
  - Two devices canceling together: one cancels, the other reports "Already canceled"; one notice each (RS6, R12.3).
  - Members no longer see Delete on these rehearsals.
  - **Still open:** whether the proposer may cancel (DEC-11), and phone push for the notice.
- [x] **REH-4** *(B)* "Still to respond" listed guests.
  - **Fixed:** one rule decides who can vote: active roster profiles whose role (mirroring the membership) isn't guest.
  - It drives the count, the names, the per-date chips, the Calendar badge, the reminder preview, manual and automatic reminders (app and backend), and the database rules for votes and reminders.
  - Guests, removed members and people who answered "can't" are never nudged; someone promoted or added while a proposal is open is.
  - **Roles:** a role change writes the membership and roster profile together (`session.setMemberRole`); the rules refuse either one alone (R12.1).
  - **Tests:** RS8 runs a promotion and a removal while a proposal is open.
- [x] **REH-9** *(B)* Conflicts before confirming.
  - Each date in the confirm sheet lists who has a conflict and why:
    - Can't make this date / any of the dates
    - Maybe
    - No answer yet
    - Marked unavailable (a band blackout on that day)
  - The confirm dialog repeats them and the leader can still confirm (RS10).
  - Votes, including changing to "can't make any", never cancel a private-band proposal (RS10, RH2). r968 still deletes a proposal on any No, unchanged.
- [x] **REH-10** *(B)* Only band blackout events counted as "marked unavailable".
  - **Fixed:** that is now the whole availability workflow (see "Availability" below).
  - The confirm step shows each person's unavailability (times only) and their vote as separate facts (AB1, RS10).
- [ ] **REH-11** *(C)* A member whose role changes keeps their old in-app permissions until they reopen the app. The database applies the new role at once.
- [ ] **REH-5** *(C)* Push notifications for private bands (new proposal, reminder, confirmed, canceled) wait on a band-scoped push design (ISO-13). Every reminder document has `push: 'disabled'`.
- [ ] **REH-6** *(B)* Emulator note: when two phones confirm at the same moment, the database refuses the slower one (the proposal is no longer open). The app then re-reads it and reports "already confirmed".
- [ ] **REH-7** *(B)* Firestore 10.7.1 "INTERNAL ASSERTION FAILED: Unexpected state" appeared once, on one page, in one full-suite run. That page stopped receiving updates.
  - **Likely cause:** a one-time `get()` of the member's own usage-counter document racing the live listener on the same document (a pattern this change introduced).
  - **Fix:** counters are now read and written in a queued transaction, and the store's re-read uses a transaction too.
  - **Status:** not reproduced in 7 standalone runs or the following full runs. Watch for it on real phones; upgrading the Firebase SDK is the longer-term fix.
- [x] **REH-8** *(B)* Two earlier tests (CH2, HC6) read the database right after the screen showed a change. Under load, the screen shows the local write before the server has it.
  - **Fixed:** both tests now wait for the committed value.

## Availability (private bands)

Built in this change. Tests:

| Group | Tests | What they cover |
|---|---|---|
| Unit | AV1–AV4, RH8 | Overlaps, permissions, ranges; conflict lines |
| Rules | R13.1–R13.3 | Who may write which entry |
| Browser | AB1–AB5, AL1 | The real screens; r968 legacy |

### Trace (where availability is entered and used)

| Where | r968 | Private band now |
|---|---|---|
| Enter / edit / remove | Calendar → day → BLACKOUT sheet: member, start date, optional end date (one entry per day), note. Saved as `events` with `type:'blackout'`. | Calendar → day → **UNAVAILABLE**: same dates and note, plus optional From/Until times (blank = all day). Saved in `bands/{b}/events`. |
| View | Calendar grid markers and the day drawer. | Same, from the band's events; timed entries show the window in the title. |
| Gig/rehearsal save warning | "Blackout conflict" on the same day. | Same, band entries only. |
| Rehearsal proposals | — | Per-date "Unavailable: …" line on the card, and conflict lines in the confirm sheet and dialog. |
| Home | Not used. `rBlackout()` targets `#hbo`, which no longer exists. | Not used. |
| Shared `availability` list | Read at start-up (its screen `#avail-list` is gone). `submitAvail`/`delAvail` have no buttons. | Never read or written; those paths are guarded. |

### What a musician can do

- Mark themselves unavailable for a date, a date range or part of a day.
- Edit or remove their own entries.
- Keep different availability in each band (AB1, AB4).

### What an owner or admin can do

- Correct or remove a bandmate's entry, with an explicit "Correcting on behalf of …" label.
  - The entry records `updatedBy`, `onBehalf` and its history.
  - Band Activity shows "Corrected availability".
- Add a **whole-band blackout**, kept separate from personal entries.

### Rules

The database enforces the same permissions (R13):
- Members can write or remove only their own entries.
- On-behalf writes must be marked as such.
- Whole-band blackouts are owner/admin only.

### Role changes

The editor follows the live role (the roster mirrors the membership). If an admin is demoted while editing, the controls redraw, Save is disabled, a stale save is refused, and the database refuses it too (AB3, R13.3).

### Conflicts

- **Overlap:** same date and overlapping times. Touching ends don't count: "until 7 PM" does not clash with a 7 PM start.
- **Rehearsals without an end time** are treated as running to the end of the day.
- **What the leader sees:** only the time window. The note stays on the Calendar.

### Open items

- [ ] **AV-1** *(C)* Ranges are saved one entry per day (as r968), so editing a range changes one day at a time; there is no "edit the whole range". Max 60 days.
- [ ] **AV-2** *(C)* Times apply to every day of a range; no overnight entries (e.g. 10 PM–2 AM) — enter two days.
- [ ] **AV-3** *(C)* Guests can't enter availability (rules: owner/admin/member). See DEC-15.
- [ ] **AV-4** *(C)* Old private-band blackouts made before this change (no `updatedBy`/`scope`) can be edited only by owners/admins until re-saved; none exist outside tests.

## Decisions needed (provisional choices are in place)

Grouped by milestone, with recommended defaults: [ROADMAP.md §4.3](ROADMAP.md#43-decisions-dec-1--dec-15-by-milestone).


- [ ] **DEC-1** Who can see pay?
  - **Provisional:** owners, admins and members can; guests can't (rules R9.2).
- [ ] **DEC-2** Who can add, edit or delete pay?
  - **Provisional:** any member adds; only owners/admins can edit or delete.
- [ ] **DEC-3** Can pay be posted to band chat? Guests can currently read band chat.
  - **Provisional:** private bands can't post pay to chat (the pay export sheet hides the chat options). Legacy keeps r968's options.
- [ ] **DEC-4** Who can see contacts and export personal contact details?
  - **Provisional:** owners, admins and members can see, add and edit contacts and export the `.vcf`; guests can't. Only owners/admins delete contacts.
  - **Open:** band roster profiles have no phone/email fields, so members' personal numbers are not exported in private bands. Decide whether members share phone/email, with whom, and whether exports may include them.
- [ ] **DEC-5** Leftover-cent rule for pay splits.
  - **Provisional:** the first members in roster order get one extra cent; the text export says so. The alternative is rotating the extra cents between gigs.
- [ ] **DEC-6** Guests can read band chat under the current rules. The earlier role plan said guests get no chat. Decide.
- [ ] **DEC-7** Reminder schedule details (REH-1).
  - **Provisional:** r968's 24 h then every 10 h, with no cap and no quiet hours.
  - Reminders stop after the last proposed date.
  - The backend sweep is not scheduled.
- [ ] **DEC-8** Guests and rehearsals.
  - **Provisional:** guests can't see or vote on proposals and are never counted or reminded.
  - Guests do get the cancellation notice, because they can see the Calendar.
  - **To decide:** whether guests should vote.
- [ ] **DEC-9** Confirming with conflicts.
  - **Provisional:** a manager can confirm any date. The dialog lists who can't make it, who said maybe and who hasn't answered.
  - **How r968 differs:**
    - it allowed confirmation only when everyone said Yes
    - a single No deleted the proposal
  - **To decide:** whether to keep the provisional rule or require all-Yes.
- [ ] **DEC-10** Manual reminders.
  - **Provisional:** the person who proposed it, plus owners and admins.
  - The request named owners and admins; r968 also let the proposer.
- [ ] **DEC-11** Who may cancel a confirmed rehearsal.
  - **Provisional (kept):** owners and admins only, through **Cancel rehearsal**.
  - **To decide:** whether the member who proposed it may also cancel it. Not offered today; the rules would need an exception to the owner/admin-only event delete.
- [ ] **DEC-13** Who gets the cancellation notice.
  - **Provisional:** every active bandmate, guests included, except the person who canceled it.
  - The alternative is only those who said Yes or Maybe.
- [ ] **DEC-15** Availability.
  - **To decide:**
    - whether guests (subs) should enter availability
    - whether bandmates should see each other's notes on the Calendar (today they do, as in r968; the confirm step shows only times)
    - whether owners/admins should be able to correct entries at all, or only ask
- [ ] **DEC-14** Notice and reminder wording, and whether a canceled rehearsal should stay visible on the Calendar (struck through) instead of being removed.
- [ ] **DEC-12** Global admin check in private bands. See [PERMISSIONS.md](PERMISSIONS.md).
  - **Today:** the r968 admin flag is never set for private bands. Only rehearsals use the band role.
  - **To decide:** when to switch the other admin-only screens to the band role. Wait until those areas stop reading Out of Time's shared data.

## Branding (a second band sees Out of Time)

- [ ] **BR-1** *(B)* Home Facebook and Instagram buttons point to Out of Time's accounts.
- [x] **BR-2** *(C)* Flyer backgrounds have Out of Time art baked in, plus a hardcoded tagline; member images and band photos are Out of Time's.
  - **Fixed for private bands (2026-11-29):** private bands get their own Home photo, logo, portraits and flyer editor (see "Band images and gig flyers" below). Out of Time keeps its templates (BL1).
- [ ] **BR-3** *(C)* App name, page title, manifest and start URL are "Out of Time"; the logo alt text is "Out of Time".
  - **Name done (Dec 14, PRODUCT-NAME):** the app name, page title, iPhone home-screen title and manifest come from the product-name constant (placeholder BandRoom, PRODUCT-NAME). **Icon done (Dec 15, request 260):** the home-screen icons (iPhone, Android, browser tab) are the GigLine logo the bandleader chose: the singer and the kneeling guitarist side by side, black figures on gold (before/after: samples/app-icon; SW-U5). A phone that already installed the app keeps its old icon until it refreshes or is re-added. **Still open:** the start URL `/outoftimeband/` stays until Rich approves a new address. The logo alt text stays "Out of Time": it is Out of Time's own logo image, hidden in every private band.
- [ ] **BR-4** *(C)* What's New entries are Out of Time's internal release notes.

## Wording, menus and icons

- [ ] **UI-1** *(C)* Confirm buttons labelled DELETE for non-delete actions:
  - "Read by" (an information dialog, ≈37224)
  - Sign out (20081)
  - Restore hidden messages (20129)
  - Hide message (26571)
  - Hide announcement (39031)
  - Chat multi-select when it only hides (26733)
  - Remove member (38460)
  - Remove unavailability (33673)
- [ ] **UI-2** *(C)* "Rename / Reorder" only reorders. Nothing calls `renSL()` or `toggleSLEdit()`, so there is no way to rename a setlist.
- [ ] **UI-3** *(C)* All Events list: the button says "Remove", the dialog title "Remove event?", the message and button "Delete".
- [ ] **UI-4** *(C)* "Send Invite" is a "coming soon" stub shown with a success-coloured toast.
  - **Private bands:** replaced by **Invite a musician** (owners/admins; OB1).
  - **Out of Time (r968):** the stub remains.
- [ ] **UI-5** *(C)* Band Image text mentions an "Auto" rotation that no longer exists.
- [ ] **UI-6** *(C)* Display Mode shows "CURRENT" next to the opposite mode.
- [ ] **UI-7** *(C)* Build Version says "Tap Update to Latest Version", but the button reads UPDATE NOW.
- [ ] **UI-8** *(C)* Mates naming: the tab is "Mates", the button aria-label "Roster options", the sheet "BAND OPTIONS".
- [ ] **UI-9** *(C)* Share uses ⇧, ↗ and an SVG; Delete has four looks; Hide uses a trash icon on announcements; the same bell stands for three Home-menu items; ⌘ is used for Paste.
- [ ] **UI-10** *(C)* About 9 close buttons, the chat reactions, and the member card edit/trash/⋮ buttons have no accessible label.
- [ ] **UI-11** *(C)* "Manage" is mentioned in help text, but no Manage action exists.

## Privacy and network

- [ ] **NET-1** *(B)* Song titles and artists for every band are sent to `itunes.apple.com` for artwork. Misses are looked up again on every render.
- [x] **NET-2** *(C)* Saved YouTube and practice links open without a URL-scheme check. **Fixed Dec 20 (beta plan):** every link the app opens goes through `_openExternalUrl`, which now opens only http(s). A typed `youtube.com/…` gets https://. Anything else (javascript:, data:, file:, app schemes) is refused with "That link isn't a web address, so it wasn't opened. Edit the song to fix it." Home social links get the same check. *Proof:* SR3 saves a `javascript:` practice link through Song details (refused, nothing opens), then `youtube.com/watch?v=…` (opens as https). *Gap:* a Spotify app link (`spotify:track:…`) is refused too; Spotify's share links are https, so it should be rare.

## Not tested yet

- [ ] **UNT-1** Flyer creation, Save to Gig, Download PNG, Share, Send to Band Chat.
- [ ] **UNT-2** Image viewer Share / Copy / Download; chat photos.
- [ ] **UNT-3** Admin-only screens: Member Activity, Notification Log.
  - **Private bands:** Member Activity is replaced by Band Activity (tested). The Notification Log never appears, because the r968 admin flag is false (see PERMISSIONS.md).
  - **Legacy:** still untested.
- [ ] **UNT-4** Push delivery (no emulator; the push service was blocked).
- [ ] **UNT-5** Quick Paste and CSV import, multi-delete and the YouTube-link clear, in private-band mode.
  - **Dec 21:** Quick Paste and CSV import are covered in a band by CF1. Multi-delete is now CF2 (two songs leave `bands/{b}/library`, the bandmate's phone drops them, and a musician has no Delete songs). CF1 was flaky because it read the database before the writes landed; it now waits. **Still open:** the YouTube-link clear.
- [ ] **UNT-6** Announcements, Important Dates and availability screens in private-band mode (the code reads shared data).
  - **Dec 21:** the code no longer reads shared data there (see ISO-8..11); the screens still need their own band walkthrough test.

## Real-phone checks

- [ ] **PH-1** Share sheet with files (`.txt`, `.csv`, `.ics`, `.rtf`, `.vcf`) on Android and iOS.
- [ ] **PH-2** Facebook and Instagram buttons open their apps.
- [ ] **PH-3** Artwork loading on cellular.
- [ ] **PH-4** Song editor BAND/MINE tab taps (Android focus) and the keyboard layout (`:has()` needs Chrome 105+ / Safari 15.4+).
- [ ] **PH-5** Confirm dialogs above action sheets on small screens.
- [ ] **PH-6** Setlist drag-reorder by touch; Home next-gig tap; Calendar day taps; the drawer on small screens.
- [ ] **PH-7** Success messages after slow or failed writes on weak signal.
- [ ] **PH-8** Push notifications.
- [ ] **PH-9** Open `ALPHA-Crew-PayLog.csv` in Excel (Windows/Mac), Numbers and Google Sheets. Check accented names, the 2-decimal numbers, and how the `'`-guarded formula cell shows (Excel may display the apostrophe).
- [ ] **PH-10** Import `alpha-crew-contacts.vcf` into iPhone and Android Contacts. Check the name split (`N:` is a best guess, e.g. "ALPHA Pat Promoter" files under "Pat Promoter"), the organisation, phone, email and note, and UTF-8 names.
- [ ] **PH-11** "Send … (.csv/.txt/.vcf)" on iOS and Android: does the phone offer apps for each type? On a device that can't send files, only the Download choices should appear (tested in the browser, PC7).
- [ ] **PH-12** Rehearsal proposal form on iPhone and Android: date and time pickers, adding/removing dates, keyboard over the sheet.
- [ ] **PH-13** Reminder delivery on a real phone:
  - The in-app banner appears when the app is opened or resumed.
  - The 30-minute check runs after the app returns from the background (iOS home-screen app).
  - Push is off, so a closed app gets nothing.
- [ ] **PH-15** Cancellation notice on a real phone: shown on opening or resuming the home-screen app after being offline. "Got it" sticks across the person's devices.
- [ ] **PH-16** Phone notifications (push) for reminders and cancellations: needs a band-scoped push design and enabling live push. Nothing reaches a phone while the app is closed today.
- [ ] **PH-14** Vote, Confirm, Remind and Cancel sheets on small screens: long names and 5+ dates; the confirm dialog's line breaks.
- [ ] **PH-17** Availability editor on phones: the date and time pickers (From/Until), a range across a month end, and the "Correcting on behalf of" label on small screens.

## Commercial readiness (from the roadmap)

- [x] **COM-1** No sign-up / sign-in, band creation, ownership, invites or band picker. Every private-band test seeds them (ROADMAP §1).
  - **Built (accounts mode, dev branch):** OB1–OB4 and R14 create everything through the screens.
  - Staging deploy and real-phone checks remain (ONB-*).
- [ ] **COM-2** Production rules: r968 collections are recorded as running on open rules (the stand-in in `composeBrowserRules`; re-verify in the Firebase console), and the band rules exist only in `workspace-proof/` (marked never-deploy).
- [ ] **COM-3** Hosting: GitHub Pages terms exclude commercial SaaS; Blaze is needed for Functions, Storage and backups (ROADMAP §5.3).
- [ ] **COM-4** No offline / Gig mode, error capture, backup/restore drill, CI, or accessibility checks.
  - **Offline / Gig mode built (Dec 24, dev branch, not live):** see SHOW-1. The app and the band's data stay on the device, a reload with no signal opens tonight's gig, setlist and Stage mode, and edits wait to be sent. Backup/restore, CI and accessibility remain.
- [ ] **COM-5** No ownership transfer, member-removal UI, whole-band export, billing, cancellation, terms/privacy or account deletion.
- [ ] **COM-6** Images are bundled Out of Time files or ~1 MB data URLs inside Firestore documents. There is no upload path, and the Home photo presets are tuned per bundled image.
  - **Partly done:** private bands now upload their own images (BRD below). They are still stored in Firestore records (BRD-2); Cloud Storage needs Blaze.
- [ ] **COM-7** No Help or support channel.

## Sign in and start a band (Release A, first usable version)

### Built

**Tests:**

| Group | Tests |
|---|---|
| Browser | OB1–OB5, OL1 |
| Rules | R14.1–R14.3 |
| Unit | U7 (updated) |

**What the tests prove** (no seeded accounts, bands or memberships):
- Rich and Mary each create a band from a blank phone and become its owners.
- Rich invites his drummer: the drummer sees who invited him, creates an account and joins.
- Rich shares a setlist to band chat, and the drummer receives it.
- Mary sees only her own band.
- An uninvited account with a copied band URL sees "You're not in this band"; direct reads are refused.
- Canceled and expired invitations explain what to do next.
- A valid invitation reopened after sign-in leads to Join.
- An interrupted join, retried, makes exactly one membership.
- With two bands: a chooser, then Home ⋮ → Switch band; Sign out returns to the welcome screen.
- r968 still shows the name picker.

### Open items

- [ ] **ONB-1** *(P)* Real phones:
  - sign-up with password managers and autofill
  - an invitation link opened from Messages, WhatsApp and email (in-app browsers vs Safari/Chrome, then Add to Home Screen keeping the session)
  - the password-reset email arriving and working
- [ ] **ONB-2** *(B)* Features switched off for private bands because they still read Out of Time's shared data or show its artwork:
  - song suggestions/votes
  - announcements (and the Home bell)
  - Important Dates (Calendar "Custom")
  - notification settings
  - What's New
  - Band Image
  - flyers

  Each shows "isn't available for your band yet" if reached.
  - **Band Image and flyers are back as band features (2026-11-29):** Home **Add band photo** and **Gigs → Make flyer** open the band's own editors. CH3 again proves a flyer sent from a private band reaches only that band's chat. The others remain off.
- [ ] **ONB-3** *(C)* No screen to make someone an admin or remove a member (`setMemberRole` exists; ISO-14).
  - **Partly done (M1):** Mates ⋮ → **Roles** (owners/admins) sets Admin / Member / Guest (MB2). Removing a member is still missing.
- [ ] **ONB-4** *(C)* No profile edit (name set at sign-up/join), no "leave band", no account deletion, no ownership transfer.
- [x] **ONB-5** *(B)* During its first ~2 seconds the app returns to Home (r968 start-up behaviour), so a tab tapped immediately after opening is undone. Seen while testing; worth fixing for new users.
  - **Fixed:** a real tap on a tab now cancels the start-up and resume "back to Home" timers. Opening and reopening still land on Home, and leaving still resets to Home.
  - **Tests:** SB2 taps Mates immediately after creating a band, and Setlists immediately after reopening; both stay. The onboarding tests no longer wait 2.5 s.
- [ ] **ONB-6** *(C)* Invitation links use the current page address. In production they must use the public domain (Firebase Hosting, COM-3). Anyone holding a link can join until it expires or is canceled (7 days).
- [ ] **ONB-7** *(C)* Production needs the `memberships.uid` collection-group index (`workspace-proof/firestore.indexes.json`) and the band rules deployed to a staging project first. The rules file is still marked proof-only.
- [x] **ONB-8** *(C)* Empty Home photo panel: the "Your band photo will go here" text is not visible on all layouts; a real placeholder comes with uploads (Release B).
  - **Fixed:** owners/admins see an **Add band photo** button; members see "Your band photo will appear here once the bandleader adds one" (BF1, BF2).
- [ ] **ONB-9** *(B)* The live `index.html` never loads Firebase's sign-in library (`firebase-auth-compat.js`). Only the test build added it, so every emulator test passed.
  - **Staging:** the build adds it.
  - **Production:** any accounts release must add it too (or load it in `index.html`).
- [ ] **ONB-10** *(C)* Staging project not created yet. This session has no Firebase login, and the repo's root `.firebaserc` targets the live project, so deploy only with `staging/deploy.sh`.
  - **Setup and phone walkthrough:** `staging/README.md`.
  - **Phone results P1–P13:** pending.
- [ ] **ONB-11** *(P)* iPhone: a Home Screen web app keeps its own sign-in separate from Safari, so after joining in Safari the installed app may ask to sign in once. Confirm on Sara's iPhone (P9). If it happens, add a one-line hint to the join screen.

## Band images and gig flyers (Release B, first working version)

### Built (2026-11-29)

| Group | Tests |
|---|---|
| Browser | BF1–BF3, BL1, CH3 (restored) |
| Rules | R15.1–R15.5 |
| Unit | BM1–BM3, BF-U1–BF-U4 |

**What the tests prove** (accounts, bands, memberships, gigs, images, venues and flyers all made through the screens):
- Two fictional bands each add their own artwork from a blank start:
  - ALPHA Crew: a JPEG photo, a transparent PNG logo and a portrait
  - BRAVO Unit: WebP AI artwork marked "Made with an AI tool"
- An iPhone HEIC file is refused with steps to proceed.
- A bandmate who joins by invitation sees the Home photo, the portrait on Mates and in Chat, and the flyer in band chat on their own phone.
- Both bands make flyers for gigs at the same fictional venue. Each flyer uses its own band's artwork, name, date and time.
  - ALPHA's venue details (from a controlled search result, corrected by the bandleader) and approved venue artwork fill in at ALPHA's next gig there.
  - BRAVO, with no search connected, enters the details by hand. ALPHA's venue memory stays private to ALPHA.
- ALPHA changes its Home photo. The saved flyer reopens with the approved image and message, and its export is byte-identical.
- The booking contact shows only in the editor, marked private. It is never on the flyer, the venue record or the export.
- Long venue name, missing image, venue search unavailable, member vs owner permissions: BF2, BF3.
- Exports are 1080×1920 JPEG (phone) and 2550×3300 PNG (print, Letter at 300 dpi).
  - Every text line is measured inside the page.
  - Samples were inspected by eye: [samples/flyers/](samples/flyers/).

**Shortcuts in these tests:**
- `?accounts=1` and the emulator build.
- Files handed to the picker with `setInputFiles`.
- A fictional search provider injected as `window.OOT_VENUE_PROVIDER`.
- BF3 deletes one stored image part (rules disabled) to stand in for a lost image.
- BL1 seeds r968's shared gig and calls `openFlyerForGig` via `page.evaluate`.
- Layout checks read `_ootFly` via `page.evaluate`.
- Calendar months are changed with a mouse drag (a swipe on phones).

**Samples:**
- Test browsers block Google Fonts, so samples use the Arial fallback. On phones the app draws with Russo One / Exo 2, and the editor now waits for those fonts before drawing.
- The "…PHOTO" fragment at the top of ALPHA's phone sample is a label inside the fictional test photo, kept by the 1.15× crop.

### Open items

- [ ] **BRD-1** *(P)* Real phones (Samsung Chrome, iPhone Safari):
  - choosing from Photos and the camera
  - what iPhone does with HEIC when a page accepts only JPEG/PNG/WebP (Safari often converts on pick; if it doesn't, the HEIC help shows)
  - crop drag and zoom by touch
  - **Download** on iPhone (goes to Files, or opens the image)
  - printing the Letter PNG from a phone
  - flyer images in chat on cellular

  **Proof:** staging walkthrough rows added to `staging/README.md` when the staging project exists.
- [ ] **BRD-2** *(C)* Images live in Firestore records (originals in ≤ 700 KB parts; Home 1200×900 ≈ 100–300 KB). Every Home open reads the rendition.
  - **Who gets stuck:** a band with many large uploads, or members on slow data.
  - **Fix:** move files to Cloud Storage (needs Blaze) with CDN caching; keep the same `media` metadata.
  - **Proof:** the same BF tests against the Storage emulator.
- [ ] **BRD-3** *(B)* Home photo and logo can't be picked from the band's existing images, re-cropped, or deleted. `OOT_MEDIA.recrop` exists but has no screen.
  - **Who gets stuck:** a bandleader who wants to reframe the Home photo must upload it again.
  - **Proof:** a browser test re-crops from the kept original and the Home rendition changes while the original doesn't.
- [x] **BRD-4** *(C)* Location data removal relies on re-encoding through a canvas. It is not proven with a GPS-tagged photo, because the fictional fixtures have no EXIF. **Proven Dec 20 (beta plan):** HP-GPS picks `fixtures/media/gps-tagged-photo.jpg` (a fictional photo with GPS and a camera name in its EXIF) as the band photo. Every stored image (the kept original and the Home version) is read back, and none has an EXIF block or the camera name. Portraits, logos and flyer pictures go through the same `prepareOriginal` and `renderSlot` (js/oot-media.js), but only the band photo is tested.
  - **Proof:** a fixture with GPS EXIF; assert the stored original has no APP1/Exif segment.
- [ ] **BRD-5** *(B)* A saved flyer isn't flagged when the gig's date, time or venue changes afterwards.
  - **Who gets stuck:** a bandleader re-sends an outdated flyer.
  - **Fix:** compare the saved text with `gigText()` and show "The gig changed since this flyer was approved".
  - **Proof:** edit the set time, reopen the flyer, see the notice.
- [ ] **BRD-6** *(C)* Venue memory matches by venue name. A misspelling creates a second venue, and there is no screen to list, edit, merge or delete venues (owners/admins may delete in the rules).
- [ ] **BRD-7** *(C)* Any member (not guests) can save a flyer, which records them as the approver.
  - **Decision needed:** should only owners/admins approve, with members saving drafts?
- [ ] **BRD-8** *(C)* Live venue search is not connected. Requirements and published prices are in ROADMAP 3.2b: Google Places needs a billing account; both need a server-side proxy. Manual entry works end to end.
- [ ] **BRD-9** *(C)* Tapping a member's portrait on Mates doesn't enlarge it in private bands (the r968 viewer only knows Out of Time's images).
- [ ] **BRD-10** *(C)* Not built: PDF and A4 export, a square feed format, a QR code, a contrast check, flyer version history (one saved design per gig), a band accent colour, and a copyable caption.


## Musicians in multiple bands (ROADMAP section 8)

- [x] **MB-1** *(B)* A half-typed chat message isn't cleared when switching bands (`ootSwitchBand` clears messages, not the composer `#cin`).
  - **Who gets stuck:** Dana starts a note to Out of Time, switches to Mary's Band, taps Send — it goes to Mary's Band.
  - **Fix:** drafts saved per band.
  - **Proof:** type, switch, check the composer is empty, switch back, and the draft returns.
  - **Reproduced on `59047a7` through the screens:** after Switch band, BRAVO's band chat showed ALPHA's draft with Send lit and a generic "Band Chat" header ([screenshot](samples/multiband/before-draft-carryover-59047a7.png)).
  - **Fixed (M1):** `js/oot-drafts.js` keeps one draft per account, band and conversation (band chat and each DM) on this phone. Switching keeps it with its own conversation; returning restores it. Send checks the composer is still bound to the band and conversation on screen; share sheets and the flyer's Send are stamped with the band they were opened in, and refuse if it changed. Sign-out removes that account's drafts; losing a band removes its drafts. Tests: MB1, DR1–DR4.
- [ ] **MB-2** *(C)* Switching bands now closes the band photo, flyer and venue sheets (this release), but no test switches with an editor open, and other editors (setlist, availability) aren't covered.
  - **Proof:** open each editor, switch through Home ⋮ → Switch band, check nothing is written to either band.
- [x] **MB-3** *(B)* The active band isn't named at the moment of acting:
  - only Home shows the band name
  - the composer says "Message..."
  - share sheets say "Send to Band Chat"

  **Fix:** a switcher on every tab and band-named destinations.
  - **Fixed (M1):** a band bar above every main screen (logo or initials, the written name, your role in that band, Switch / Bands). Composer: "Message ALPHA Crew", "Message Avery (ALPHA Crew)"; thread header "ALPHA Crew chat · Everyone in ALPHA Crew"; share sheet "Send to ALPHA Crew chat"; flyer "Send flyer to ALPHA Crew". Tests: MB2 (admin in one band, member in another, logo vs initials, a 58-character name), CH1, OB1, SB2.
- [ ] **MB-4** *(C)* No push, so no notification can open a specific band and item (PH-16).
- [ ] **MB-5** *(C)* No personal "My week" across bands.
- [ ] **MB-6** *(C)* No private cross-band conflict warning; conflicts are checked within one band only (AB tests).
- [ ] **MB-7** *(C)* Name and portrait aren't offered for reuse when joining or starting another band (the name is prefilled from the account; the portrait is per band).
- [ ] **MB-8** *(C)* Test shortcut: CH4 switches bands with `page.evaluate(ootSwitchBand)` and seeds both memberships.
  - OB4 proves Switch band through the menu.
  - "Create another band" from the Home menu has no browser test.
- [x] **MB-9** *(B)* After joining a second band in the same session, Home ⋮ had no **Switch band** until the app was reopened (the account's band list wasn't refreshed). Found while reproducing MB-1.
  - **Fixed:** entering a band refreshes the list (MB1, MB2 switch without reopening).
- [ ] **MB-10** *(C)* A toast can stay on screen indefinitely in the test browsers (seen with "You joined BRAVO Unit." still showing minutes later in another band). Likely cause: with several test phones open, headless Chrome stops producing frames for pages not in front, so CSS transitions don't finish. The same effect left a calendar grid painted over Home in one test. Not seen on a phone yet; confirm on the Galaxy and iPhone.
  - **Mitigation:** switching bands now hides any toast, so a message about one band can't linger in another.
  - **Proof of a fix:** a toast shown, wait 5 s, gone.

## Gig changes and acknowledgments (M2)

### Built

| Group | Tests |
|---|---|
| Browser | GC1, GC2 |
| Rules | R16.1–R16.3 |
| Unit | GC1–GC6 (`test/gig-change.unit.test.mjs`) |

**What the tests prove** (everything made through the screens):
- **Two bands, two Friday gigs.** Dana is in ALPHA and BRAVO.
- **Chat action:** Avery types "Harbor moved load-in from 5:30 to 5:00. Use the side entrance." in ALPHA chat and taps **Update gig**. The sheet is prefilled with 5:00 PM and the note, and shows the old → new value.
- **Recipients:** ALPHA has no set lineup, so Avery chooses who gets the notice. Blake isn't playing this gig and gets nothing.
- **Preview:** shows exactly what the recipients will see.
- **One change:** saving updates the gig, the gig details screen and Home's summary ("Load-in 5:00 PM · Show 8:00 PM"). The show time stays separate. A 📌 link to the gig lands in the chat.
- **Dana, in BRAVO:**
  - The band bar's bell and Home's **Needs my attention** show ALPHA's change, labelled ALPHA. Looking at them doesn't mark it read.
  - Opening it switches to ALPHA visibly and lands on that gig (Read). **Got it** acknowledges once.
  - Back in ALPHA chat her unfinished message is still there.
- **Avery's view:**
  - Acknowledged (Dana), Opened without Got it, Not opened (Casey).
  - **Follow up with 1 still waiting** re-checks when confirmed. Casey tapped Got it while the confirmation was open, so she wasn't reminded.
- **Second change** (5:00 → 4:45):
  - Replaces the first. Dana's earlier Got it doesn't count, and she gets a new notice.
  - Avery's first attempt failed with no signal. The retry made exactly one change and one notice per person.
  - Casey, offline during the change, sees only the latest on reconnecting.
- **Flyer review:**
  - A private load-in change doesn't touch the flyer.
  - Show time 8:00 → 8:30 flags it: "Show time changed from 8:00 PM to 8:30 PM". **Make a revised copy** saves version 2 and keeps version 1 with its approved export.
- **Cancel gig:**
  - Two of Avery's screens confirmed at the same moment and produced one cancellation.
  - The gig stays on the Calendar marked CANCELED and leaves Home. Recipients get a "Canceled" notice.
- **BRAVO** has no gig changes or notices, and its leader never saw ALPHA's details.

**Shortcuts:**
- `?accounts=1` and the emulator build.
- Calendar months change by mouse drag.
- Offline is `context.setOffline`.
- Two screenshots hide the arrival toast before capture.

**Screenshots:**
- [Dana's notice](samples/multiband/gc1-dana-notification.png)
- [Leader's acknowledgment list](samples/multiband/gc1-leader-ack-list.png)
- [Change sheet with recipients and preview](samples/multiband/gc1-leader-change-sheet.png)
- [Canceled on the Calendar](samples/multiband/gc2-canceled-on-calendar.png)

**Decisions made (consequential assumptions):**
- **No lineup yet:** the leader picks recipients every time, prefilled from the previous change on that gig. Default: active members and admins except the sender; guests unticked.
- **Who can change a gig this way:** owners and admins only (rules). Members can still edit gig details directly (existing behaviour), but that path sends no notice.
- **Read:** opening the notice from the list, or opening the gig while a notice is waiting. Showing it on Home or in the list doesn't count.
- **A notice belongs to one change.** A newer change marks older notices replaced, and acknowledgments are counted per change.
- **Out-of-date screens:** a change made from a screen opened before someone else's change is refused ("X changed this gig a moment ago").
- **The chat link** reuses the message field `exportFilename` to carry the gig id, so the message shape and rules are unchanged.

### Open items

- [ ] **GCH-1** *(B)* No real lineup ("who's playing this show").
  - **Who gets stuck:** a leader re-picks recipients for each gig.
  - **Fix:** a lineup on the gig, used by notices, pay and sub packets.
- [x] **GCH-2** *(B)* The booking contact is hidden from members **on screen only**. `gigdetails` is readable by every member, guests included.
  - **Built Dec 21 (Rich: yes; live only after he approves the rules change at publish).** New `bands/{b}/gigPrivate/{gigId}` `{contact}`, read and written by owners and admins only; every band-mode gig save goes through `_ootGigDetailsGuard`, which blanks `contact` on `gigdetails` and writes a leader's copy to gigPrivate; the rules refuse a new contact on `gigdetails`; a leader's app moves older ones on open (`moveBookingContacts`). Musicians and subs never ask for gigPrivate. *Proof:* rules R14.8 (musician and sub refused, leader saves, moves and sees it, each phone's Calendar data); GF1 checks the stored records directly (a database read, not something a customer does). Not checked: Out of Time's r968 records (no band mode there, unchanged).
  - **Fix:** move it to a leaders-only record (`gigPrivate/{gigId}`) and migrate existing values.
  - **Proof:** rules test that a member/guest read is refused, plus r968 records unchanged.
- [ ] **GCH-3** *(B)* Editing load-in or show time through **Edit gig** (not "Change time, place or contact") saves silently, with no offer to notify.
  - **Fix:** after an edit that changes a watched field, offer "Tell the lineup?" with the same sheet.
- [ ] **GCH-4** *(C)* Phone notifications: nothing reaches a closed app (live push off). Notices appear when the app is opened. Sounds, vibration and badges need the Galaxy and iPhone (PH-16).
- [ ] **GCH-5** *(C)* "Send one update" for several edits in a row is not built. Each saved change sends its own notice; the latest replaces the earlier ones on musicians' screens.
- [ ] **GCH-6** *(C)* A cancellation graphic and "which public posts may need attention" are not built (planned with the social sharing milestone).

## Notes that come back, and Tonight's show (M3)

### What was already there (traced before building)

| Note | Where it's stored | Who sees it |
|---|---|---|
| Song **BAND** note | `songdetails/{song}.notes` | the band |
| Song **MINE** note | `members/{me}/songNotes/{song}` | only the author (rules R3, test SG3b) |
| Gig **Notes** | `gigdetails/{gig}.notes` | the band |
| Rehearsal agendas | `agendas/{event}`: songs + notes for that rehearsal | the band |
| Gig debriefs | `gigdebriefs` | the band |

A setlist links to a gig with `linkedGigId`. These all worked; none of them came back on gig night in one place.

### Built

- **Note for next time here** (gig details; members and leaders):
  - Saves to the venue record (`venues/{v}.instructions`).
  - The sheet names the destination and audience: "Saved to Harbor Lights Supper Club for every future gig there. Visible to ALPHA Crew…".
  - It points one-night notes to the gig's Notes.
  - Never printed or posted.
- **Open tonight's show:**
  - A Home card lists today's shows from every band I'm in, in order of arrival, with band name and times. With two, I choose; picking the other band's show switches to it visibly.
  - **Show view:** band, title, date and TONIGHT; on or CANCELED; load-in and show time; where + Directions + the venue's saved notes; day-of contact; the latest change with Got it; this show's notes; the linked setlist with keys, the band's song notes and my own cues marked **Only you**.
  - Also reachable from any gig's details (**Open show view**).
- **Sync status:**
  - "Up to date · last checked 11:45 PM".
  - Offline: "Offline — showing what this phone last loaded at 11:45 PM. Changes since then aren't shown yet."
  - A Got it made offline shows "1 change from you waiting to sync" and is sent on reconnecting.
- **Test SD1:**
  - Avery records "End after the second chorus" (BAND); Dana adds "Watch Avery for the cutoff" (MINE).
  - The gig has "Call the organizer on arrival tonight"; the venue gets "Load through the alley entrance"; load-in moves 5:30 → 5:00; a setlist is linked.
  - Dana, in BRAVO with a BRAVO show later, chooses ALPHA's and sees all of it; acknowledges offline; it syncs.
  - Avery's view has the band note but not Dana's cue. BRAVO's leader saw nothing of ALPHA's.
- **Screenshots:**
  - [Two shows](samples/multiband/sd1-dana-two-shows.png)
  - [Show view](samples/multiband/sd1-dana-show-view.png)
  - [Offline](samples/multiband/sd1-dana-offline.png)

### Open items

- [x] **SHOW-1** *(B)* After a reload with no signal, nothing loads. Firestore offline persistence isn't on (COM-4); the "last loaded" view only covers a phone that already had the app open.
  - **Proof of a fix:** load, go offline, reload, and the show view still opens with its last-sync time.
  - **Built (Dec 24, phase 0 of the on-stage lyrics plan; dev branch, NOT live, no rules change):**
    - The band's data stays on the device: Firestore's own copy, kept by one tab since Dec 25 (see the follow-ups below) (`js/oot-offline.js`, started in index.html before any read). Whatever the app has loaded opens with no signal, and edits made with no signal wait on the device, even across a reload, and go out when the signal is back.
    - The app itself opens with no signal: the app's one service worker (`OneSignalSDKWorker.js`, a page can have only one, so the push worker now imports `oot-offline-sw.js` first) keeps the page, its scripts and styles and the Firebase library. **Network first:** with a signal everything comes from the server exactly as before, so an update is never held back; the copy is used only when the network fails or the page takes over 6 s. A page opened from the copy takes the rest of its files from the copy (no old page with new scripts). The update banner still unregisters the worker and clears the copy. Staging ships the worker with the offline part only (no push).
    - Ready for the gig: within 48 hours of a gig with a setlist, the app also loads what's only read on demand (the sent setlist versions, the venue's saved notes) while there's a signal, then says so: the show view and Stage mode read **"Saved for tonight · no signal needed"** (tomorrow / the weekday further out).
    - No signal: a slim line above the tab bar says **"No signal · showing what's saved on this phone"** (tablet on a tablet); the show view keeps its "Offline — showing what this phone last loaded at 8:39 PM" (the time now survives a reload); Stage mode says "No signal · showing what's saved on this phone (last updated 8:39 PM)".
    - Clearing: sign-out, leaving or deleting a band, being removed, a band deleted while open, and deleting the account all clear the device's copy as the app starts again (sign-out leaves a flag; the others reuse the notes those reloads already leave). A browser that can't keep a copy (private browsing) works as before and claims nothing.
  - **Proof:** `workspace-proof/browser/offlineshow.browser.test.mjs` OS1 (a leader makes tonight's gig and setlist through the screens; the member's phone reloads with no signal and still sees the band, the gig, the setlist, the show view with its time and Stage mode; a chat message written offline survives a reload and is sent once when the signal returns; the leader's new song arrives; after sign-out nothing of the band is in the browser's storage). Unit: `test/offline.unit.test.mjs`. Shortcuts named in the test: emulator accounts, `setOffline` for "no signal", the service worker without OneSignal's CDN part, read-only page.evaluate checks.
  - **Pictures:** [samples/offline-show/](samples/offline-show/) (412 px, dark and light: online saved, offline Home, show view, Stage mode).
  - **History:** the offline-show code first landed in commit `40381bd` (titled as a gig-day lesson fix: it picked up these staged files by accident), with one line misplaced; `2aac234` fixed that line, and `e841e13` added the app-folder worker check.
  - **Follow-ups (Dec 25, after the full suite on the release candidate):**
    - **One tab keeps the copy** (`synchronizeTabs: false`). With shared tabs, a reopened app waited 3 to 5 seconds for
      the closed tab's turn before the server answered. A return from YouTube after Android closed the app sat on Home,
      then jumped (songreturn SR1/SR2). A second open tab of the app now runs from the network only, as private
      browsing does (onboarding OB4 opens one).
    - **Back/forward cache (open, OFFLINE-BFCACHE below):** Firestore closes its copy on `pagehide`.
    - **Listeners that wait for the server:** the phone's copy answers first, and a server answer that matches arrives
      only as a metadata change. The beta watch now asks for those (GATE1).
    - **Many saves at once** come back one by one: the sample songs are now one batch (backnav HB4). The Songs list
      also keeps its scroll position when it is drawn again.
    - **Not done:** a note telling a second tab it has no no-signal copy (the console says so).
- [ ] **OFFLINE-BFCACHE** (Dec 25) Firestore closes its on-device copy when the page gets `pagehide`. A page the
  browser later brings back from its back/forward cache (pageshow with persisted) may then have no working database
  until it is reopened.
  - **Who gets stuck:** an Android musician who opens the band's Facebook or Instagram in the same tab and taps Back
    (SOC1). It may also hit anyone whose phone fires pagehide when switching apps.
  - **Tried:** reloading on that return. It sent every return from YouTube through a reload, landing on Home first
    (songreturn, backnav HB4/HB5), so it was taken out.
  - **Proof of a fix:** on a real Android phone and iPhone, open a Facebook link in the same tab, tap Back, then
    change a setlist and see a bandmate get it. Then the same in airplane mode (OFFLINE-REAL-DEVICES).
- [ ] **OFFLINE-OTHER-BANDS** A musician in two bands with a gig in each tonight: only the band open last has all its data on the device; the other band's show opens offline only if it was opened with a signal. Who gets stuck: a sub or multi-band musician switching bands at a venue with no signal. Proof of a fix: OS1 with a second band whose gig was never opened, offline switch still shows its setlist.
- [ ] **OFFLINE-FIRST-OPEN** A phone that has never opened the app with a signal (or a brand-new install at the venue) can't open it with none: nothing is on it yet. Who gets stuck: a sub invited the same evening. Proof of a fix: none possible without a signal; the invite message could say "open it once before the gig".
- [ ] **OFFLINE-SAVE-SPINNERS** Edits are kept with no signal, but some screens wait for the server's answer before closing (e.g. a Save that shows a spinner until it's confirmed). Not checked screen by screen. Who gets stuck: a leader fixing a setlist with no signal. Proof of a fix: a browser walk through each save with setOffline on, every sheet closes and says "saved on this phone, sends when you're back online".
- [ ] **OFFLINE-REAL-DEVICES** Proven in desktop Chromium only. Needs a check on a real iPhone (Home Screen app), an iPad and an Android tablet with airplane mode on: open, reload, Stage mode. iPhone Safari tabs (not Home Screen apps) may clear stored data after 7 days without a visit. Also check on the live app at publish that push alerts still arrive: the push worker (`OneSignalSDKWorker.js`) now loads the offline part first, and a phone whose OneSignal worker sits at the site root gets a second worker for the app's folder.
- [ ] **SV-NOTE-LIGHT** (seen in the offline pictures) In light mode the show view's band note under a song ("Theo starts the intro alone") is very faint (pale blue on white). Who gets stuck: a musician reading tonight's show in daylight. Proof of a fix: a contrast check (4.5:1) in the showday test, light mode. Visual change outside this task: proposal, pictures first.
- [ ] **SHOW-2** *(C)* Rehearsal decisions aren't carried from a rehearsal **agenda** to the song automatically. Today a decision lives on the song if it's written in the song editor.
  - **Fix:** "Save to song" from an agenda note.
- [ ] **SHOW-3** *(C)* Venue notes can be added but not edited or removed (owners/admins can delete the whole venue in the rules; no screen).
- [ ] **SHOW-4** *(C)* The show view uses the setlist as saved, so a later edit shows at once. A **published** setlist with change summaries is M4.

## Published setlists and stage exports (M4)

### Audit of the existing export choices

**Share Setlist** already offered Text, Spreadsheet (.csv) and Word (.rtf). All three are kept.

**Bug found:** in private bands the text export was headed **"OUT OF TIME"** and every file started `OOT-`.
- **Fixed:** private bands use their own band name and file prefix. r968 is unchanged.

### Built

- **Working draft vs published:**
  - Edits to a setlist stay a working draft. **Publish for the gig** (owners/admins; Setlist ⋮) writes a write-once version (`setlistPubs/{setlist}__r{n}`).
  - It shows what changed in musician language, e.g. "Last Call moved to the opener", "Valerie changed from G to A", "Encore removed", "Added … (number 5)".
  - The publish sheet lets the leader choose who's told. That version gets its own Got it (gig notice of kind `setlist`); a newer version replaces the older notice.
  - Keys come from the song's current key, so a key change in the song editor is part of the next version.
- **Set breaks and the encore:** Setlist ⋮ → **Add set break** / **Add encore**, then Reorder.
- **Stage setlist** (Setlist ⋮; anyone in the band):
  - Preview of the actual pages. Choose the published version or the working draft, Print (Letter, 2550×3300) or Phone (1080×1920).
  - Keys, tempos, timings and band song notes are each optional.
  - Every page carries the band, gig, date and version ("Published rev 2 · Mon, Nov 30, 12:17 AM · Avery Alpha" or "WORKING DRAFT — not published") and "Page n of N". A set that runs over a page break is labelled "(continued)".
  - Text and spreadsheet versions carry the same header rows; spreadsheet formulas are neutralised.
  - Private cues are off by default. Turning them on marks the copy as yours ("…-MY-COPY-…" file name, "don't share it with the band").
- **Show view** plays from the published version and tells leaders when the draft has unpublished changes.

**Tests:**
- unit SP-U1–SP-U4
- rules R17.1
- browser SP1: 24 songs, Set 2 and Encore; rev 1 then rev 2 with "Last Call moved to the opener; Valerie changed from G to A"; Dana's separate Got it; Dana's print, text, spreadsheet and her own phone copy downloaded and opened

**Samples:** [samples/setlists/](samples/setlists/)

### Open items

- [ ] **SET-1** *(B)* Chat and the gig screen don't yet show "current version" beside the setlist link (the show view and exports do).
- [ ] **SET-2** *(C)* The setlist editor shows set-break and encore rows like songs (with no key). They work, but deserve their own style and a remove action that names them.
- [ ] **SET-3** *(C)* Word (.rtf) and the older Text/CSV share choices don't carry the version. The new Stage setlist does; consider retiring or updating the older ones.
- [ ] **SET-4** *(C)* No PDF output; Print is a Letter-size PNG per page.

## Share to social (M5) and notification choices (M6)

### Platform check (2026-11-30)

**Posting directly from the app** (Meta's Content Publishing API) needs:
- an Instagram Professional account, plus Meta app permissions (`instagram_business_content_publish`) and review
- a linked Facebook Page on the Facebook Login path
- a two-step container → publish flow, limited to 50 posts per 24 hours

None of that is possible or wanted in this build. No real accounts were touched.

**Opening the phone's share sheet** with an image works only where the browser supports file sharing (`navigator.canShare({files})`). Whether Instagram or Facebook accept it from there needs the real phones.

**Sources:**
- [Content Publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing/)
- [Media Publish](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media_publish)
- [Web Share files](https://web.dev/articles/files/share-files)

### Built

- **Flyer → Share to social:**
  - Feed post (4:5, 1080×1350) and Story (9:16) images, with a caption built from the flyer (band, venue, date and time, address, message).
  - **Copy caption**, **Download image**, **Share…** (only where the phone can share files; otherwise the steps to post from the app), and **Mark as posted** (Instagram / Facebook / Other), recorded on the flyer with version, who and when.
  - Status words are only what the app knows: "Caption copied", "Downloaded …", "Share opened — the app can't see whether it was posted", "Marked as posted by Avery Alpha on Instagram (version 1)". Never "Published".
- **Corrections:**
  - A public change shows "Version 1 was marked as posted on Instagram. A shared image won't update itself — post a replacement."
  - The new version's caption starts "UPDATED: Show time changed from 8:00 PM to 8:30 PM."
  - A cancellation gives a **CANCELED** graphic and "CANCELED: … — Venue closed for repairs. Sorry, and thank you!"
  - Every approved version is kept.
- **Home ⋮ → My notifications** (per musician, per band; private in the rules):
  - Schedule changes and cancellations, setlist updates, direct messages, and band chat each have their own choice.
  - Quiet hours; **On stage** for 3 hours; **Test my alerts** says exactly what this phone does now ("in-app alerts only — phone notifications aren't connected, so a closed app gets nothing and no sound plays").
  - Muted chat or On stage never hides a gig change; it's always kept in Needs my attention.
- **Tests:**
  - SS1: feed and story, copy, download, mark posted, show-time correction, cancellation; three versions kept.
  - NP1: muted and on stage: no chat banner, gig change still recorded; off stage, banners return. Settings private.
  - R17.2.
- **Samples:**
  - [Updated story](samples/social/social-story-v2-updated.jpg)
  - [Canceled feed post](samples/social/social-feed-v3-canceled.jpg)
  - [Share sheet](samples/social/ss1-share-sheet.png)
  - [Settings](samples/social/np1-settings.png)

### Open items

- [ ] **SOC-1** *(P)* On the Galaxy and iPhone: does **Share…** appear, and do Instagram (feed / story) and Facebook accept the image from it? Record the steps for each.
- [ ] **SOC-2** *(C)* Direct publishing needs a business account, Meta app review and a server; not planned before pilot.
- [ ] **NOT-1** *(P)* Sounds, vibration, badges, quiet hours and Focus on real phones need live push (PH-16). Nothing is labelled "delivered to phone".
- [ ] **NOT-2** *(B)* **Send one update** for several edits in a row isn't built. Each saved change sends its own notice; the newest replaces older ones (GCH-5).
- [ ] **NOT-3** *(B)* Unread counts per band and per-message read lists for every bandmate are not built.
  - Band chat already records `seenBy` and shows the sender an eye icon.
  - Gig notices show Read and Acknowledged per recipient.
  - Cross-band unread counts for chat would need listeners in every band.
- [ ] **NOT-4** *(C)* Quiet hours and On stage use the settings of the band on screen for notices arriving from other bands.

## Home band photo on Rich's Galaxy S26 Ultra (staging `65fcc8b`, 2026-11-30)

Rich uploaded Out of Time's six-person artwork to a staging band and found three problems through normal use.

| # | Rich saw | Cause (traced) | Fixed |
|---|---|---|---|
| HP-1 | Tapping **Change photo** opened the new chooser, but tapping the **photo itself** opened the old **Band Image** page: 20 blank boxes, Dismiss / Select | r968's Home handler (r297) opens the 20-image gallery on any tap in the photo area that isn't a button. The staging build doesn't ship Out of Time's 20 images, so the boxes were blank. | In private bands every old Band Image entry (photo tap, chat header, menu) opens the band's own chooser. Members get a larger view and "Only the bandleader can change the band photo". r968 keeps its gallery. Any gallery image that fails to load is now removed and can't be selected. |
| HP-2 | The photo stopped short of the right edge; the pill sat in the blank strip | The pill was laid out **beside** the photo instead of over it. After the page settled at the phone's width, the photo was pushed ~30 px left and the pill hung off the edge, wrapping to two lines. Reproduced at 360/384/412/448 px. | Photo and pill are pinned. The photo fills the panel; the pill floats over the lower-right corner on one line, white on a dark translucent pill (readable on light and dark artwork, either theme). |
| HP-2b | (same test) A wide group photo lost the people at both ends | Home's panel is ~1.1:1 on these phones, but photos were framed at 4:3, then trimmed again to fit. | The crop preview now has the panel's real shape. **Fill the frame** or **Show the whole photo** (the whole image, with a soft blurred copy filling the rest edge to edge). Both ends stay visible (checked from screenshot pixels). |
| HP-3 | Choosing an image went straight to **Search Google Photos**; no Browse/Dropbox | The picker accepted images only, so Android offered its photo picker. | Two actions: **Photo library** (as before) and **Choose a file** (no type limit, so Android can offer its file browser), plus a help line on saving a copy from Dropbox to Downloads. Unsupported files are refused with help. |

**Also built:**
- An existing Home photo offers **Reframe this photo** (from the kept original, no new upload, no rights question) and **Choose from band images** (only this band's).
- The chooser says where the change will appear.
- It is tied to the band it was opened in: a switch closes it and nothing lands in the other band.

**Automated results** (Playwright emulating a 412×915 phone, scale 3.5, touch; also 384 and 360 wide):
- **HP1:**
  - add from "Choose a file"
  - whole photo, edge to edge, pill over the corner at three widths
  - both ends visible
  - light theme pill colours
  - photo tap and pill tap each open the chooser; cancel keeps the photo
  - reframe (fill, zoom 1.6) and restore the whole photo with no new upload
  - reopen: photo and framing persist
- **HP2:**
  - a new band starts with Add band photo and sees only its own images
  - a pending selection is dropped on a band switch, with nothing saved to either band
- **HL1:** r968's gallery still shows its 20 images, all loaded.

**Shortcuts:**
- files handed to the picker
- band switch with the chooser open via `page.evaluate` (the chooser covers the band bar on a phone)
- light theme set with `page.evaluate`

**Screenshots:**
- [Galaxy width, whole photo](samples/homephoto/galaxy-412-whole-photo.png)
- [Light theme](samples/homephoto/galaxy-412-light-theme.png)

### Physical phone (pending — Rich's Galaxy S26 Ultra on `oot-staging`)

- [ ] **HP-P1** Tap the photo → the band's chooser (not 20 boxes). Cancel → same photo.
- [ ] **HP-P2** Tap **Change photo** → same chooser. Cancel → same photo.
- [ ] **HP-P3** Photo edge to edge, pill over the lower-right corner on one line.
- [ ] **HP-P4** **Show the whole photo**: all six people visible. **Fill the frame** with zoom; then Reframe back to the whole photo.
- [ ] **HP-P5** **Choose a file** opens Android's file browser. Pick an image from Downloads, save. Does Dropbox appear in that browser's menu? (Only claim direct Dropbox selection if it does.)
- [ ] **HP-P6** Close the app fully, reopen: same photo and framing.

## First-time bandleader (Rich's Galaxy walkthrough as a new owner, 2026-11-30)

### Milestone A — logo, invite, empty screens (built)

| Rich got stuck | Traced | Now |
|---|---|---|
| Saw the band's initials, no way to add a logo | The logo editor was only under Mates ⋮ → Band logo | The initials in the band bar are the **Add band logo** button (small + badge) for owners/admins. Home shows **+ Add band logo** above the band name; after upload, the logo with **Change band logo**. Kept separate from the Home photo. |
| New owner, one-person roster: where's Invite? | Only under Mates ⋮ | Mates shows "It's just you so far. Bandmates join with their own account…" and an **Invite a musician** button, with the difference from **Add Contact** spelled out. Members see "Ask the bandleader…". Menu shortcut kept. |
| Blank Songs, Setlists, Contacts | Songs had "No songs yet. Use ⋮ → Add New Song…" in small italic. Setlists said "No setlists yet." Contacts said "No contacts yet." inside a collapsed panel. | Each empty screen says what it's for and has its first action: **+ Add New Song**, **+ Add Setlist**, and (in Contacts) what a contact is plus **+ Add Contact**. |

**Found and fixed while testing:**
- **Light theme, private bands:** the top Home panel turned near-white, so "You: Rich Rocker" and the band name (white) and "NO GIG SCHEDULED" (white) were unreadable. The Home panel now keeps its band colours in either theme; the no-gig title is dark in light theme. (r968's light theme unchanged; still worth an iPhone/Galaxy look.)
- **Add Contact form:** tapping × left the form open. Pressing × took focus from the text field; the form re-laid itself out for the keyboard, and the release landed on the Email field. Close buttons in the app's forms no longer take focus when pressed.
- **Songs header:** showed Out of Time's tagline "DANCEABLE CLASSIC ROCK" in other bands. Now "YOUR BAND'S SONGS".
- **Contacts panel icon:** a blank white box in private bands. Now ☎.
- **Welcome and invite wording:** the welcome message no longer sends people through ⋮. "Only the band owner can invite" → "Only the bandleader (owner or admin)…" (admins can invite).

**Test FS1** (412×915 phone, dark and light themes via Home ⋮ → Display Mode, only visible actions):
- empty Home, Mates, Songs and Setlists show their first actions, readable (contrast ≥ 4.5)
- logo from the initials (cancel, then add) and from Home; band bar and Home update
- invite from the visible button: create, copy, reopen shows it active
- Contacts: open, cancel, save
- song: cancel, save, the empty state goes
- setlist: cancel, create
- reopen: everything persists
- a musician who joins sees "Ask the bandleader…" and the logo, but no logo or invite controls
- a second band shows initials and Add band logo; switching back shows the logo

**Screenshots:** [samples/firstsession/](samples/firstsession/)

### Milestone B — menu audit and the whole first session (next)

- Every ⋮ menu (Home, Calendar, Songs, Setlists, Chat, Mates, Contacts, Pay, and in editors/records): who sees each item, what it does, whether that matches its label, and dismissal, confirmations and readability.
- Already seen: the ⋮ buttons in the screen headers are low-contrast (dark circle on a dark header).
- Calendar booking and Pay actions after a musician joins and after switching bands.

### Physical phone (pending — Rich's Galaxy on `oot-staging`)

- [ ] **FS-P1** Tap the initials (top left) → logo chooser; add a logo; it shows in the band bar and on Home; close and reopen the app.
- [ ] **FS-P2** Mates → **Invite a musician** (the first-bandmate panel during setup; afterwards Mates ⋮) → create → Copy or Share.
- [ ] **FS-P3** Songs, Setlists, Contacts empty screens: is each first action obvious? Add one of each.
- [ ] **FS-P4** Add Contact → tap × with the keyboard up: does it close?
- [ ] **FS-P5** Home ⋮ → Display Mode → Light: is everything on Home, Mates, Songs and Setlists readable?

## Band logo framing (Rich's Galaxy, 2026-11-30)

**What Rich saw:** the logo uploaded, but his round artwork looked too small inside a visible white square. The logo editor offered no way to resize or reposition it.

**Traced:**
- The white square is the logo file's own background. A JPEG keeps its white square, and the app showed the whole image with its margins.
- A transparent PNG stayed transparent; the app adds no background behind a logo.
- The logo editor had no zoom, position or reframe.

**Built:**
- **Change band logo** (the initials/logo in the band bar, or the button on Home) → **Reframe logo** works from the saved original, with no new upload.
- **Original shape** or **Circle**:
  - Circle saves a PNG with everything outside the circle transparent, so a round logo on a white square loses its white corners while white lettering and details inside stay.
  - Original shape keeps a wordmark's shape and a PNG's transparency.
- Zoom and drag for both.
- **How it looks in the app** shows the logo at its real sizes: the band bar (28 px on the dark bar) and Home (64 px on the blue panel).
- Cancel keeps the saved framing; reopening the editor starts from it.

**Tests:**
- **LG1** (412 px phone):
  - a round logo on a white JPEG reproduces the white corners
  - Reframe → Circle → zoom 1.6 → cancel changes nothing → save: one image (no upload), PNG, transparent corners, white centre detail kept, red disc reaching the circle's edge
  - band bar and Home in dark and light
  - after reopening, the circle logo and the editor's saved shape and zoom
- **LG2:** a transparent PNG wordmark stays transparent and wide through upload and reframing.
- **Shortcut:** stored pixels are read by decoding the saved image in the page.

**Screenshots:** [samples/logo/](samples/logo/), before vs after, dark and light, the reframe sheet, and the wordmark.

### Physical phone (pending — Rich's Galaxy on `oot-staging`, with the logo he already uploaded)

- [ ] **LOGO-P1** Tap the logo in the band bar → **Reframe logo**. Choose **Circle**, zoom until the artwork fills the circle, drag to centre it, and check the **How it looks in the app** preview.
- [ ] **LOGO-P2** Save: no white corners around the circle in the band bar or on Home, in both Display Modes.
- [ ] **LOGO-P3** Reframe again and tap ×: nothing changes. Close and reopen the app: the circle logo stays.

## Home layout matched to the original (Rich's Galaxy screenshots, 2026-11-30)

**Measured like with like** (412 CSS px wide; installed app 860 tall; Chrome with its toolbar 770 tall), r968 vs a private band with the same kind of artwork and no gig:

| Panel | r968, app | Before, app | After, app | r968, browser | Before, browser | After, browser |
|---|---|---|---|---|---|---|
| Logo panel | 318 (logo 316) | 318 (logo 64) | 277 (logo fills) | 318 | 318 (logo 64) | 277 |
| Gig card | 144 | 144 | 144 | 144 | 144 | 144 |
| Group photo | 351 | **310** | **351** | 261 | **220** | **261** |
| Band bar | — | 41 | 41 | — | 41 | 41 |

**Two causes:**
- The band bar's 41 px came straight out of the group photo.
- The logo used 64 of the panel's 318 px, on a white square, with a large Change band logo button.

The browser toolbar costs the original the same space, so it isn't the band bar's doing.

**Fixed:**
- **Space:** the logo panel gives back the band bar's measured height (it adapts to the bar, not to screenshot numbers), so the group photo is exactly as tall as the original's in both modes.
- **Logo:** fills its panel, with a discreet **✎ Logo** pill; tapping the logo also opens the editor.
- **No duplicate band name:** the name under the logo is dropped when a logo exists (the band bar names the band). The Home ⋮ menu stays on top.
- **Separate framings:** the Home logo and the **band bar icon** can each be framed (shape, zoom, position) with both previewed. The icon follows the Home framing until it's framed on its own.
- **Unchanged:** band switcher, role, notifications, tap-the-photo, the Change photo pill and the saved photo framing.

**Test HL1:**
- r968 vs the private band in both modes: photo height equal, gig card and tabs identical, logo ≥ 80% of its panel, no second band name, logo editing and the ⋮ menu visible
- a band without artwork keeps the same panel sizes
- a scheduled gig keeps the photo's room
- the icon's own zoom is kept separately

**Screenshots:** [samples/homelayout/](samples/homelayout/)
- original-app vs staging-after-app
- original-browser vs staging-after-browser
- staging-before-app and staging-before-browser
- staging-no-artwork-app and staging-with-gig-app

### Physical phone (pending)

- [ ] **LAYOUT-P1** On the Galaxy, as an installed app and in Chrome: logo fills its panel, the gig card is in the same place, and the group photo is as large as on r968 without scrolling.
- [ ] **LAYOUT-P2** ✎ Logo → frame the Home logo, then **Band bar icon** separately; check both at their real sizes.


## Home reminders in every event state (REM-*, 2026-11-30)

**Traced in r968** (the reference):
- **No gig:** one fixed card, "NO GIG · NO GIG SCHEDULED · THE STAGE AWAITS · + BOOK A GIG". **It does not rotate.** r778 replaced the earlier random headlines (the unused `NO_GIGS_HEADLINES` lists are still in the file) with fixed words so the card height never jumps. HR1 proves it under a controlled clock: an hour of app time, same words. If Rich remembers rotating messages, they predate r778 and aren't in this repository's history. **Decision for Rich:** bring rotation back (it must fit the 144 px card) or keep r968's fixed card. It stays fixed until he says.
- **Book a Gig** opens the Calendar, where a day → GIG books it.
- **Gig:** the Next Gig countdown card shows the nearest upcoming, not-canceled gig. A gig today shows TONIGHT.
- **Rehearsal:** the "Rehearsal on Deck" pill over the foot of the logo panel: the next rehearsal not yet over, then a later one that day, then an open rehearsal proposal.
- **Both:** r968 shows the gig as the countdown card and the rehearsal as one pill; a song-vote pill can sit beside it (song votes are off for private bands). So "two pills" means the countdown card plus the rehearsal pill, each opening its own event.

**Found in the private band:**
- **REM-1 (fixed):** with a rehearsal showing, the logo panel stopped giving back the band bar, so the group photo lost 47 px (r968 loses 6). It now gives the bar back in this state too.
- **REM-2 (fixed; r968 has it too):** the pill covered the top 14 px of the gig card ("NEXT GIG" / "NO GIG"). In the band it now stops above the card. r968 is unchanged.
- **REM-3 (fixed):** in light theme the pill's title and location went dark on its dark face.
- **REM-4 (fixed):** in light theme the "Needs my attention" kicker and subline were pale pink on pink.
- **REM-5 (fixed):** "Load-in · Show" sat under the countdown tiles; it now sits between the title and the tiles.
- **REM-6 (by design):** a cancellation waits on Home as a notice until it's acknowledged, which costs the photo some height. Got it gives it back.

**Tests:**
- **HR1, r968:** all four states, screenshots, the controlled clock. Uses seeded events (r968 has no account sign-up to book through).
- **HR2, through the screens:** Dana keeps Home open on her phone while Rich books a gig, adds a rehearsal on the same day, books a second gig with a long name, cancels the nearest, then the other. Dana's Home updates each time, without a reload.
  - In every state: card heights and the photo match r968.
  - No pill covers the card, and nothing spills sideways.
  - Each reminder opens its own event, though they share a day.
  - The nearest gig shows; a long name is shortened.
  - Also checked: light theme, and a band switch with nothing booked and back.
- **Screenshots:** [samples/homereminders/](samples/homereminders/)

**Not covered:** a rehearsal today whose end time has passed (it drops to the next one; depends on the clock at run time) and a gig tonight.

- [ ] **REM-P1 (Galaxy)** Home open on one phone; on the other, add a rehearsal on the gig's day. The pill appears above NEXT GIG without covering it; tap each, and each opens its own event.

## Back returns to the point of departure (BACK-*, 2026-11-30)

**Traced:**
- **Phone Back did nothing.** r968 pushes three history entries and re-pushes on every Back, so Back never leaves the app and never closes anything.
- **Gig details had no visible close.** The Event Details drawer lost its × in r174; tapping the date header closes it, but nothing says so.
- **Gig details opened from Home left you on Calendar.** That happened from the gig card and from the rehearsal pill.
- **Leaving the app returns to Home** (`_handleLifecycleLeaving` → `_forceHomeDefaultView`). The exception is a link the app itself opened (album art, social, lyrics), which returns to its source screen.
- **Three problems with that link return:**
  1. **BACK-3:** the saved return point expired after 3 minutes, shorter than most songs.
  2. **BACK-4:** Songs saved the scroll of `#sc-songs`, but the list scrolls in `#library-list`, so the row was lost.
  3. **BACK-5:** the return didn't record the band or the search.

**Fixed (private bands):**
- **BACK-1, a return trail.**
  - Opening a gig or rehearsal from Home, or a gig's setlist from the gig, remembers where you came from.
  - The drawer shows **‹ Home** (or **×** when opened on Calendar), and the setlist shows **‹ Back to Harbor Night** above the tabs.
  - A tab tap starts afresh.
- **BACK-2, phone Back.** Each press dismisses one layer:
  1. menu, dialog or sheet
  2. the gig sheet
  3. the day's details
  4. back along the trail
  5. Calendar or any other tab → Home
  6. On Home, Back stays in the app, as before.
- **BACK-3:** a link return is kept for 30 minutes. A fresh launch with no pending link still opens on Home, and so does closing and reopening the app afterwards.
- **BACK-4:** the list's own scroll is saved and restored.
- **BACK-5:** the search is saved, and a return from another band's link is ignored.
- **BACK-6:** switching band or signing out clears the trail and any pending link return.
- **BACK-7, Home Facebook / Instagram links for bands.** A private band's Home hid r968's buttons because they're Out of Time's pages, so bands had no links at all. Leaders now set them from Home ⋮ → **Band links (Facebook, Instagram)**; addresses are checked, and `@name` works for Instagram. They show on the band photo and open the way r968's do.
- **No custom edge-swipe handler.** Android's back gesture is the same Back.

**Which return takes one action:**

| From | Return | Actions |
|---|---|---|
| Gig/rehearsal details opened from Home | ‹ Home, phone Back, or tap the date | 1 |
| Gig sheet opened from a Calendar day | ×, or phone Back → same day's details, same month | 1 per level |
| Setlist opened from a gig | ‹ Back to the gig, or phone Back | 1 per level |
| Album art → **YouTube app** | Android Back (or swipe) in YouTube | 1, then the app restores Songs |
| Album art → **YouTube in a browser** (no app installed) | Back in the Chrome tab, or close the Custom Tab | depends on Chrome: a tab opened from the app closes and returns; a long browsing chain needs more Backs |
| Home Facebook / Instagram → **the app** | Back in Facebook/Instagram | 1 if the app returns to the caller; Instagram sometimes needs a second Back (outside our control) |

**Tests** (named shortcuts in the file header):
- **HB1 Home → details:** ‹ Home, phone Back and the date header. Also the rehearsal pill.
- **HB2 Calendar day:** × and phone Back keep the month and the selected day, one level per press. The gig sheet's × returns to the day.
- **HB3 nested:** Home → gig → setlist → Back → gig → Back → Home, with phone Back and with the visible controls. A tab tap clears it.
- **HB4 Songs:** a filtered, scrolled list → album art → YouTube → away 4 minutes → same band, search, row and scroll. A normal close and reopen → Home. The phone dropping the app → Songs and search. A fresh launch → Home.
- **HB5 Home links:** set, validated, shown, opened, come back to Home. Phone Back closes the sheet.
- **HB6 band switch:** a pending return and a trail don't follow into the other band.
- **Shortcuts:**
  - The phone's Back is `page.goBack()`.
  - Leaving and returning to the app are dispatched in the page (headless Chromium never hides a page).
  - YouTube, Facebook and Instagram are blocked.
  - The 4 minutes are a controlled clock.
- **Screenshots:** [samples/backnav/](samples/backnav/)

**Out of Time's own mode (r968, no band) is unchanged:** phone Back still does nothing there. Whether to bring the trail to r968 is Rich's call.

- [ ] **BACK-P1 (Galaxy)** Home → Next Gig → phone Back: Home in one press. Then the rehearsal pill. Then Calendar → a day → the gig → Back, Back: same month and day, then the grid.
- [ ] **BACK-P2 (Galaxy)** Songs → search, scroll down → album art → watch for 4+ minutes → Back out of YouTube: same row. Then Home → Instagram → Back.
- [ ] **BACK-P3** Repeat P2 with the YouTube app disabled (browser): note how many Backs Chrome needs.

## Home logo like the original (LOGO-HOME-*, 2026-11-30)

**Compared the artwork itself** (412 × 860 Galaxy viewport, no gig, the same Out of Time round logo):
- **r968:** draws its logo 398 px across in a 318 px panel, moved up 28 px, so the circle overflows top and bottom. Behind it is a blurred copy of the logo (`.hero-l::before`), so there is no empty blue.
- **The band:** always shrank the logo to fit inside the panel. A round logo was at most as tall as the panel (≈265 px), with blue on both sides. Before 208579b it was capped at 64 px, which is the "small image" on Rich's phone.
- **White corners, traced:**
  1. The upload kept the logo as an opaque JPEG on its white square.
  2. Circle (9561eec) only applied if chosen.
  3. Nothing on Home hid the square.

**Fixed:**
- **LOGO-HOME-1, Home placement** (size and position, stored as `branding.logo.place`):
  - The default for a round or square logo is r968's: about 398 px across, a little above centre, over a soft blurred copy of itself; the panel crops what overflows.
  - A wide wordmark runs across the panel, whole, on the plain panel (no blur behind transparent text).
  - Set with **Size on Home** and by dragging the logo in a preview drawn at this phone's real panel proportions.
- **LOGO-HOME-2:** tapping the logo, ✎ Logo or the band-bar mark opens the saved logo ready to reframe: no upload, no extra step, **Use this framing** always on screen. **Use a different image** brings back the upload choices.
- **LOGO-HOME-3:** a square image with opaque white corners starts with **Circle** on, and says so; Original shape is one tap away for a rectangular wordmark.
  - Circle clips only outside the circle, so white inside the design stays, and saves as PNG with transparent corners.
  - A transparent PNG keeps its transparency.
  - Until it's reframed, a logo saved earlier on a white square shows round on Home.
- **LOGO-HOME-4:** the logo file is kept at 1200 px (was 800) so it's sharp at 400 px on a 2.6× screen. A file too large for one stored part steps down in size and keeps its transparency.
- **Unchanged:** the Home logo and the band-bar icon keep separate framings. ✎ Logo stays as a small pill (raised above the rehearsal pill when one shows).

**Tests:**
- **LF1:** r968 vs a fictional band with the same artwork saved the way Rich's was (named shortcut: the saved record's `place` is removed to match the earlier build).
  - The retest flow: tap → Circle on → Use this framing.
  - The saved file: PNG, transparent corner, solid inside, ≥ 1000 px.
  - The drawn artwork: 396 vs r968's 398 px wide, covering 97% vs 98% of the panel.
  - The logo panel, gig card, photo and tabs don't move.
  - A bigger Home size and a separately zoomed icon are both kept.
- **LF2:** a fictional "Night Shift" band with a wide transparent wordmark. It shows whole across the panel, stays transparent, and leaves the panels unchanged.
- **LG1 and LG2** updated: a new round logo on white now starts in Circle; opening a saved logo goes straight to reframe.
- **Screenshots:** [samples/homelogo/](samples/homelogo/), 1-original-r968 next to 4-staging-after-reframe; 2 is before the reframe, 3 the sheet, 5 bigger, 6 the wide wordmark.

- [ ] **LOGO-HOME-P1 (Galaxy, under a minute)** Tap the existing logo → Use this framing → Home: logo as big as the original's, no white corners, nothing below moved.

## Rotating No Gig encouragement (ROT-*, 2026-11-30)

**Rich confirmed rotation is the intended behaviour** (REM above recorded r968's fixed card as his decision to make).

**For private bands:**
- **Steady:** NO GIG SCHEDULED and + BOOK A GIG.
- **Rotating:** only the short line under them, every **10 seconds** (`OOT_NO_GIG_ROTATE_MS`), through 8 lines in a fixed order, then over again:
  - THE STAGE AWAITS
  - THE CALENDAR IS WIDE OPEN
  - TIME TO HIT THE PHONES
  - THE AMPS ARE ON STANDBY
  - ONE CALL AWAY FROM A SHOW
  - THE DRUM KIT IS GETTING BORED
  - YOUR SETLIST IS READY TO PLAY
  - BOOK IT AND THEY WILL DANCE
- **Picked from the clock** (time ÷ 10 s), so phones agree and a test can move the clock.
- **One line high:** the line is fixed at one line's height and never wraps, so nothing moves.
- **Out of Time's own (r968) mode keeps its fixed line.** Changing production is a separate instruction.

**HR3 (controlled clock), with Dana's Home open throughout:**
- **A full turn:** eight different lines, each fits; the title, the line's box, Book a Gig, the card and the photo don't move by a pixel.
- **Rehearsal only:** still rotating, the pill above the card, nothing moving.
- **Rich books a gig:** the countdown takes exactly the No Gig card's place, and the photo stays.
- **Rich cancels the last gig:** No Gig returns, rotating.
- **Book a Gig** still opens the Calendar.
- **HR2** now compares only the steady words with r968.

- [ ] **ROT-P1 (Galaxy)** With no gig, keep Home open for 30 s: the line under NO GIG SCHEDULED changes; nothing else moves.

## Band images chooser and social links (IMG-*, LINK-*, 2026-11-30)

**IMG-1, found on Rich's phone:** with one Home photo, **Choose from band images** seemed to do nothing. The list was text only, appended below the fold, with no loading state.

**Now:**
- **On tap:** the button says "Loading band images…" and the list area opens under it, scrolled into view.
- **Each image is a thumbnail;** the photo on Home now is marked **Current**.
- **With one image:** "This is the band's only image so far. Tap it to reframe, or add another with Photo library or Choose a file", and the upload choices are outlined briefly.
- **With nothing to choose:** says so and points to the same choices. Not reachable through the screens today: the chooser only shows when there is a Home photo, and that photo is itself eligible.
- **LF3** proves the one-photo case.

**LINK-1:** a band with no social links had nothing to discover.
- **Now:** the leader sees a **+ Social links** pill on the Home photo, and Home ⋮ reads **Add social links**; it becomes **Band links (Facebook, Instagram)** once one exists.
- **After a valid link is saved:** the pill gives way to the Facebook and/or Instagram icon, named "<band> on Facebook/Instagram", and each opens its own address.
- **Placement:** leaders, who also have the Change photo pill bottom-right, get the icons bottom-left; members get them bottom-right as on r968.
- **HB5** covers it.

## Practice data for the Back checks (PRAC-*, 2026-11-30)

**PRAC-1:** Rich's staging band has no songs, and he doesn't have its social addresses to hand.
- **On the staging build only:** a band leader whose band has no songs gets **Add 20 sample songs (staging practice band)** in the empty Songs list. It asks first, and suggests a practice band.
- **The songs:** well-known covers, each with a YouTube link; the phone finds their album art the usual way.
- **To keep his staging band as it is,** create a separate practice band first: Home ⋮ → Create another band. Its links can be any facebook.com / instagram.com address.

**HB4 now uses a separate fictional band, "Practice Room", with the sample songs:**
- filtered by "e"
- scrolled to **Valerie**, which has album art
- its art opens its YouTube link
- after 4 minutes away: same band, search, row and scroll
- normal close and reopen → Home; the phone dropping the app → Songs and the search; a fresh launch → Home
- Rich's test band is no longer used for songs.
- **Named shortcuts:** `?samples=1` stands for the staging flag, and the iTunes artwork lookup is answered with a fixture image.

**Physical handoffs stay pending:** opening the YouTube app, Facebook and Instagram, and Back from each, are only proven on a phone (BACK-P2, BACK-P3, P21).

## Home logo reopened: Rich's Galaxy still showed 65% with checkerboard corners (LOGO-HOME-5…9, 2026-11-30)

**What Rich's phone showed:** a square about 455 of 700 device px wide (≈65%), with blue on both sides, a white and grey checkerboard in the top corners and white at the bottom.

**Which build staging serves:**
- This session can't reach `oot-staging.web.app` (the network proxy refuses it).
- From the screenshot: the logo is drawn as a square sized to the panel's height, which is the code before `a92e2dd`. The gig card's Load-in line sits correctly, which `46a8ea4` introduced. So staging serves `46a8ea4`–`3d5bf16`, not `a92e2dd`.
- **LOGO-HOME-5:** the staging build now prints its commit on the ribbon (**STAGING · abc1234**, + if built from changed files) and in `<meta name="oot-build">`. SB1 checks both.

**Traced, Rich's upload through to Home** (fixture `rich-logo-checker.png`: Out of Time's round logo with a checkerboard baked into the top corners and white at the bottom, as on his screen):
1. **Original:** 1254 × 1254. The artwork circle fills about 98% of the square, and the corners are part of the file. It's a "transparent" PNG that isn't: the checkerboard is pixels, not transparency.
2. **Saved crop on 3d5bf16:** Original shape, zoom 1, the whole square. The rendition is that square (800 px). No Home placement.
3. **Displayed on 3d5bf16:** sized to the panel's height (277 px) → about 63% of the width (LF4 measures 0.63; Rich's photo ≈ 0.65). The checkerboard and white corners showed because they're in the image. It was not the band-bar icon.
4. **Why `a92e2dd` wouldn't have fixed it:**
   - Its white-corner test passed only on pure white, so a checkerboard corner never turned Circle on.
   - Its "97%" in LF1 measured the image box, not the artwork.

**Fixed:**
- **LOGO-HOME-6:** `OOT_MEDIA.findArtwork` finds the artwork inside a plain background.
  - It reads the background type from the border: transparent (then white in the picture is artwork, e.g. white lettering), or light and opaque (white, grey, checkerboard).
  - It gives the artwork's box and whether it's a round logo (a disc: corners empty, its rim solid).
  - Unit tests MD1–MD5.
- **LOGO-HOME-7, an existing upload, untouched:** if it's a round logo on such a background, Home sizes the artwork itself (not the square) to run edge to edge like r968's, a little high, and clips to its circle.
  - No corners can show; the original upload is unchanged.
- **LOGO-HOME-8:** tap the logo → Circle on and fitted to the artwork (the note says a background was found) → Use this framing. The saved circle has transparent corners, and white inside the lettering stays.
- **LOGO-HOME-9, r968's Home renderer:** it set every link and button in the photo row to `position: relative`, whenever it ran.
  - That pulled the band's + Social links pill and its Facebook / Instagram icons off their corners. It's the root cause of HP1 failing only in full runs.
  - It now leaves the band's own photo panel alone; r968's page has no such panel, so r968 is unchanged.

**Measured on the visible artwork itself:** coloured pixels mapped to the screen, cut by the panel and any clip. Corners = light neutral opaque pixels showing outside the artwork's circle.

| Galaxy 412 × 860, no gig | Artwork width / panel | Corners showing |
|---|---|---|
| r968 original | 0.973 | 0 |
| 3d5bf16, as Rich saw it | 0.63 | 22% of the logo's pixels |
| Same upload on this build, untouched | 0.973 | 0 |
| After tap → Use this framing → reopen | 0.983 | 0 |

**Also confirmed:** the gig card, photo and tabs stay put and match r968, and the original upload is unchanged.

**LF4 regression test** (named shortcut: the test server serves the 3d5bf16 page and `js/oot-media.js` for the upload, then this build, on the same address so the owner stays signed in):
- **Upload through the old screens, as Rich did:** reproduces 0.63 with corners.
- **Same owner, this build, untouched:** 0.973, clean.
- **Reframe → save → reopen:** 0.983, clean; transparent corners in the saved file; original kept; panels unchanged.
- **Screenshots:** `samples/homelogo/compare-galaxy.png`.

- [ ] **LOGO-HOME-P1 (Galaxy)** After updating staging, the ribbon reads **STAGING · <commit>**. Open Home without touching anything: the logo runs edge to edge with the top and bottom cropped, and no checkerboard or white corners. Then tap it → **Use this framing** → reopen Home: the same.

## Out of Time's original artwork and tagline (LOGO-OOT-*, 2026-11-30)

**Rich accepts `b863a29`'s framing as a fallback.** He prefers r968's artwork, especially its thin blue rim and the gold line "Where Rock & Roll Meets the Dance Floor" under TIME.

**Traced in r968:**
- **The image is `logo.jpg`:** 1080 × 1080, Out of Time's circle with a thin **blue rim** on a near-black square. It's drawn 398 px across in the 318 px panel, 28 px high, over a blurred copy of itself (`.hero-l::before`).
- **The phrase is not in the image.** It's HTML: `<div class="hero-tagline">Where Rock &amp; Roll Meets the Dance Floor</div>`. Russo One, 10 px, italic, gold `#f5c518`, letter-spacing 1.5 px, 38 px above the panel's bottom.
- **Rich's upload is a different file**, `Logo.png`-style, with a white rim on white.

**Built:**
- **LOGO-OOT-1, tagline field (any band):** the logo editor has **Tagline under the logo** (optional, 48 characters, saved as `branding.tagline`).
  - Home draws it once, one line, in r968's style, under the lettering and above everything else in the panel.
  - It's hidden while a rehearsal pill covers the panel's foot.
  - Other bands start with it empty.
- **LOGO-OOT-2, Out of Time's own band only** (name contains "Out of Time" or "OOT"):
  - The tagline starts as r968's line.
  - The editor offers **Use Out of Time's original logo**. It saves r968's `logo.jpg` as a new band logo, with its own square and blue rim, no Circle.
  - The staging build now ships `logo.jpg`, its only Out of Time image.
- **LOGO-OOT-3, switching:** **Choose from band logos** lists the band's logos, the one on Home marked Current. Each keeps its own Home framing (`branding.logo.places`), so Rich can switch between the original and his upload and back, as he left each.
  - While the chosen logo loads, **Use this framing** waits ("Loading logo…"), so a quick tap can't save the previous one.
- **Fixed on the way:**
  - A new image no longer inherits Circle from the logo open before it.
  - LF4's "original upload unchanged" check had compared nothing (the emulator helper doesn't return the callback's value); it now really compares.

**LF5** (Galaxy 412 × 860, **November Party** tomorrow on the gig card in both apps):
- r968 draws the phrase once, as text.
- **Out of Time's band:** Rich's current upload (Circle) first.
  - Tap the logo: the tagline field holds r968's line.
  - **Use Out of Time's original logo** → Original shape → Save. It's saved as a new logo on Home, with the tagline.
- **On Home after reopening:**
  - the phrase **once**, **one line**, nothing on top of it, r968's font and gold, beneath TIME, inside the panel
  - the clock and the OUT lettering on screen
  - the circle edge to edge (0.993; r968 0.973), so the side arcs show
- **Rich's upload keeps its framing:** **Choose from band logos** → his upload → **Use this framing** brings it back with that framing, and the phrase stays once.
- **LF2:** another band starts with no tagline and isn't offered Out of Time's logo; its own tagline shows when set.
- **Screenshots:** `samples/homelogo/compare-tagline.png` (r968 | original logo + tagline | Rich's upload + tagline).

- [ ] **LOGO-OOT-P1 (Galaxy)** Tap the logo → **Use Out of Time's original logo** → tick the rights box → Save. The blue rim and "Where Rock & Roll Meets the Dance Floor" show under TIME, once. Then **Choose from band logos** → your upload → **Use this framing**: it's back as before.

## Designated band, and the phrase with both reminders (LOGO-OOT-4…5, 2026-11-30)

**LOGO-OOT-4, designated by band ID, not by name.**
- The original logo and the prefilled phrase are offered only to a band whose ID is in `OOT_R968_BAND_IDS`.
- The staging build sets that list from `staging/oot-band.json` (`{"r968BandIds": ["…"]}`; example in `oot-band.example.json`).
- **Finding the ID:** the logo editor shows the band's ID to its leader ("This band's ID: …").
- Other bands still upload their own logo and type their own tagline. LF2 checks they're offered neither.
- **Test shortcut:** LF5 and LF6 set the list in the page the way the build does.

**LOGO-OOT-5, the phrase with a rehearsal reminder** (LF6, Galaxy 412 × 860, November Party; samples/homelogo/compare-reminders.png):
- **Gig only:** the phrase sits once, one line, under TIME (TIME ends at y 258; the phrase at 277–288). Photo 351 px.
- **Gig and rehearsal:** TIME ends at y 238 and the reminder starts at 249, an **11 px gap**, the phrase's own height.
  - **Recommended and built:** the phrase steps aside while the reminder shows, and comes back when it goes. The artwork stays edge to edge (0.993), the clock and lettering stay clear of the reminder, and the photo is 345 px (−6, as on r968).
  - **Option shown for comparison:** the phrase squeezed in, with the logo 10 px higher (more of OUT cropped). It's left with 6 px above and 4 px below, tight against the lettering's shadow and near ✎ Logo. Readable, but cramped.

- [ ] **LOGO-OOT-P2 (Galaxy)** With November Party: the phrase under TIME. Add a rehearsal: the reminder shows and the phrase steps aside; the clock, OUT and TIME are still clear.

## Calendar Option A: edit and move events; leaders edit (CAL-EDIT-*, 2026-11-30)

**Rich chose Option A.** Musicians propose; owners and admins book, edit, move and delete.

**Built (private bands; Out of Time's r968 mode unchanged):**
- **CAL-EDIT-1, the day's details:**
  - Header: EVENT DETAILS · date, then **+ Add event** (it adds to that day), then ✕ / ‹ Home. The bottom "+ ADD ANOTHER EVENT" is gone.
  - Each gig or rehearsal card: its type (GIG / REHEARSAL) above the title; **✎ Edit gig** / **✎ Edit rehearsal** beside it (owners and admins); and its own **⋮**.
  - Times have their own full-width line, in a musician's order: **Load-in · Sound check · Show**.
  - Gigs keep **Make flyer** and **Add setlist**, which becomes **View setlist · <name>** once linked.
- **CAL-EDIT-2, the event's ⋮:**
  - Leaders: Share details, Send a gig change, Cancel gig, **Delete gig… / Delete rehearsal…**.
  - Delete asks by name and date ("Delete November Party? Sun, January 3 · Fictional Ballroom… Its setlist and flyer stay… To tell the band it's off, use Cancel gig instead.", **KEEP IT / DELETE**).
  - A rehearsal confirmed from a proposal shows **Cancel rehearsal** (it tells the band), never Delete.
  - Musicians: Share details only.
  - The menu floats over the drawer, so it's never clipped, and closes with a tap outside or one phone Back.
- **CAL-EDIT-3, editing:** the edit opens with everything filled in, date included; rehearsals can now change date too.
  - **Save keeps everything else the event carries.** The whole record used to be rewritten: a confirmed rehearsal lost its `proposalId`, and gig details kept only the flyer fields.
  - **After saving,** the Calendar follows the event to its date, in a new month too, with its details open; the old date no longer shows it, and Home updates.
  - **Cancel (✕ or Back)** changes nothing.
  - **Edited from Home** (Next Gig): ‹ Home and phone Back still go back to Home.
- **CAL-EDIT-4, musicians propose:** on an empty day a musician's "What kind of event?" offers **PROPOSE REHEARSAL** (starting on that date) and **UNAVAILABLE**, not GIG or REHEARSAL. They see **View setlist** but not Make flyer or Add setlist.
- **CAL-EDIT-5, rules (`firestore.rules`, workspace-proof and staging):**
  - Gig and rehearsal events, and gig details, are created and changed by owners and admins only (delete already was).
  - A member keeps their own blackouts.
  - A member creates a rehearsal event only by confirming their own proposal: the event `reh-{proposalId}`, in the same transaction that marks it confirmed.
  - Rehearsal agendas stay editable by members.
  - R5.3 rewritten; R10.4 adds "the event alone, without confirming, is refused". Rules 72/72.

**Member workflows the permission change affects (flagged):**
1. **Booking:** a musician could book a gig or a rehearsal straight from the Calendar. Now they propose a rehearsal (from the day or the Rehearsal Proposals list), or ask a leader to add a gig.
2. **Gig details:** a musician could edit gig details (load-in, set time, venue, contact, notes). Now they can't; gig changes come from leaders through Send a gig change.
3. **Unchanged:**
   - musicians confirming their own proposal (still books it)
   - voting
   - marking themselves unavailable
   - Got it on gig changes
   - rehearsal agendas
   - setlists (separate rules)

**Tests:**
- **CE1, the gig:**
  - the day as a leader; Edit gig filled in; Cancel → untouched
  - **from Home:** Next Gig → Edit gig → moved across a month boundary → the Calendar follows. The same record id, gig details and linked setlist are kept; the old date is empty and the new date shows it once.
  - one Back → Home, which counts down to the new date, as does Dana's open Home
  - ⋮ items; Delete asks by name and date; KEEP IT leaves it
  - Dana's view: no Edit or Delete, View setlist only, ⋮ = Share
- **CE2, the rehearsals:**
  - a directly booked rehearsal edited (filled in) and moved: the same record, agenda kept, gone from the old date, Home's reminder shows the new date
  - Dana's chooser offers Propose / Unavailable only
  - Dana proposes from the day, starting on that date, and confirms her own proposal
  - Rich moves that confirmed rehearsal: the same `reh-…` record, still tied to its proposal; ⋮ = Share + Cancel rehearsal
  - Dana closes the proposals list with phone Back and still marks herself unavailable
- **RS6:** opens the ⋮ for Cancel rehearsal.
- **Back:** one phone Back now also closes the Rehearsal Proposals list and an event's ⋮.
- **Screenshots:** [samples/calendaredit/](samples/calendaredit/).

- [ ] **CAL-EDIT-P1 (Galaxy)**
  1. Home → Next Gig → **Edit gig** → change the date to next month → Save. The Calendar shows it on the new date.
  2. Back → Home shows the new date.
  3. Then a rehearsal: Edit rehearsal → new date.
  4. On a musician's phone: no Edit; ⋮ only shares.

**Follow-up after the full suite on `2dc834b`** (7 of 116 browser tests failed, all in home-calendar):
- **HC1–HC6b encoded the old policy:**
  - a member edits and deletes gigs, and adds setlists to gigs
  - the old drawer: "Set" first, a trash button on the card
- **Updated:**
  - the band drawer reads "Show …"
  - HC4's and HC6's actor is an admin, editing through ✎ Edit gig and deleting through ⋮ with the named confirmation
  - HC6b now proves a musician gets no Edit or Delete on the card, its ⋮, or the gig's details view, and nothing changes
- **Real fixes:**
  - The gig details view's own ⋮ (Edit / Delete) is no longer shown to musicians; its Delete, and the edit form's trash button, use the named confirmation.
  - The rules' proposal-confirmation check no longer looks up an empty proposal path for events without one. HC7 caught that as an "evaluation error".

## Home on show day (TONIGHT-*, 2026-11-30): reproduced, design review open

- **Reproduced on `eece12d`:** everything Rich saw on b863a29.
  - **TONIGHT-1:** November Party appears twice (Next Gig card plus TONIGHT card).
  - **TONIGHT-2:** the countdown tiles are empty.
  - **TONIGHT-3:** "TONIGHT! 🎸" is clipped by the card.
  - **TONIGHT-4:** the photo shrinks to 134 px and loses faces.
- **Also reproduced:**
  - **TONIGHT-5:** the countdown targets 8 PM regardless of show time (30 min long for a 7:30 PM gig).
  - **TONIGHT-6:** across midnight with Home open, nothing switches to Tonight.
- **Mockups and the recommendation (A):** `docs/design/home-tonight/`.
- Not changed until Rich chooses A or B.

**Home Tonight Option A, built** (TONIGHT-1…6 fixed, private bands; r968 mode unchanged):
- **On a gig day, the Next Gig card becomes Tonight in the same 144 px spot.**
  - It shows TONIGHT, **Open show ›**, the name and venue, then tiles **Load-in → Sound check (only if set) → Show**, or **TBD** without a show time.
  - Tapping the card or Open show opens the show view.
  - The separate TONIGHT card is gone, so the gig appears once and the photo keeps its height and framing. Show the whole photo is kept, with all six people end to end.
- **The countdown aims at the gig's saved show time.** A gig without one shows DAYS, then **SHOW TIME · TBD**.
- **Home re-checks the date every 30 s and when the app comes back,** so midnight turns the card into Tonight with Home open, and a return after midnight shows the right day.
- **Rescheduling updates Home without a reload** (the events snapshot re-renders the card).
- **Two gigs today:** the active one leads; **TODAY · 1 OF 2 ›** shows the other. A canceled one is labelled **CANCELED** beside its name, with the times struck through. Each opens its own show.
- **The rehearsal reminder stays separate,** and opens the rehearsal.
- **Another band's gig today:** one line on the photo, "Also today · **<band>**: <gig> · Load-in …".
  - It opens that band's show; closing it (× or phone Back) returns to Home in the band you came from.
  - Rebuilt on a band switch, so it never shows the band on screen.
- **Tests:**
  - **HT1 (Dana's phone on a controlled clock):**
    - the night before, the countdown is exactly to 7:30 PM
    - midnight with Home open turns it into Tonight: once, the right tiles, nothing cut off, the same card and photo boxes
    - Open show, then Back
    - Rich moves the gig away and back with Dana's Home open, and it follows
    - leave the app, come back after the next midnight: no stale Tonight
    - a gig without a show time shows TBD
  - **HT2:**
    - two gigs (the brunch canceled through ⋮ → Cancel gig): November Party leads, and the brunch is one tap away, labelled CANCELED, opening its own show
    - the rehearsal reminder opens the rehearsal
    - the other band's line names Second Set and opens its Late Show; Back returns to OOT Staging Band's Home
    - Show the whole photo keeps both end musicians
  - **SD1** now uses the in-place card and the "Also today" line.
  - The reproduction script (`tonight-repro`) stays by hand.
- **Screenshots:** [samples/hometonight/](samples/hometonight/).

- [ ] **TONIGHT-P1 (Galaxy, Chrome):** on a gig day, Home shows one Tonight card with Load-in · Sound check · Show and Open show. All six people are in the photo, and nothing is cut off.

## Booking to show night (GF-*, 2026-11-30)

Walked as Rich (owner) and Dana (member), at Galaxy width, through:
- **Book:** Harbor Night next Saturday, Load-in 5:30 · Sound check 6:45 · Show 7:30.
- **Attach:** a setlist, then a flyer.
- **The venue moves it:** to Sunday, with load-in 5:00.
- **Show day:** Sunday, on both phones.

**Found on `d48930c` and fixed:**
- **GF-1:** ✎ Edit gig changed the date *silently*. No notice reached any musician, and the change pipeline had no Date field.
  - **Who got stuck:** every musician. They kept planning for Saturday.
  - **Fix:** Save opens **Save changes to <gig>**, which lists:
    - the changes, before → after
    - **Tell the band**, with each bandmate ticked
    - a note
    - **Also needs attention**
  - **Save and tell N bandmates** sends a Got it notice and posts a band chat line. **Save without telling anyone** stays available.
  - Date and Sound check are now change fields.
- **GF-2:** the flyer's "needs review" only showed inside the gig details.
  - Now the Calendar card itself says **⚠ Flyer still shows the old date — Update flyer** until the flyer is revised, and the review sheet names it before saving.
  - The wording was briefly a garbled lowercase reason ("old date changed from saturday, …"); it now names only what's stale.
- **GF-3:** the linked setlist kept the old date in its name ("Harbor Night · Sat, Dec 5"), while the show view said Sun, Dec 6 TONIGHT. Two dates on one screen.
  - Now a setlist named for the gig's date follows the gig to its new date, and the review sheet says so.
  - A custom setlist name isn't touched.
- **GF-4:** **✎ Edit gig** was missing from the gig details, the rehearsal details and the show view.
  - Owners and admins now have it beside the title in every view: Home Next Gig → drawer, Calendar header pill → drawer, the drawer card, gig details, rehearsal details, and Tonight → Open show.
  - **Cancel** keeps the originals and returns to where they started: the details, the show, or the drawer.
  - **Phone Back** from the editor opened over the show returns to the show; the next Back returns to Home.
- **GF-5:**
  - The show view lacked Sound check. It now shows Load-in · Sound check · Show, in playing order.
  - The show view and the countdown line show **Time TBD** when no show time is set.
- **Rehearsals:** moving a rehearsal (date or time) offers **Post in band chat** ("📌 Rehearsal moved — …").

**What reaches a musician in staging:**
- the Home **Needs my attention** notice, the bell count, and the change box with **Got it**
- the show view's **Latest change**
- the band chat line
- the Home countdown and Tonight card with the new times

Phone push and email need the live notification services, which are not configured in staging. They are not proven here.

**Tests:**
- **GF1:** the whole story above. The leader sees Dana's acknowledgment. Every Edit door is checked, as are Cancel, Back, and Sunday's Tonight and Open show for Dana.
- **GF2:**
  - two gigs on one day, one with a long name, in dark and light themes
  - canceling one from its own ⋮ leaves the other active
  - Dana is told which one was canceled, and Home's next gig is the one still on
- **Shortcuts:** `?accounts=1`; Playwright's clock for Sunday; `page.goBack()` for the phone's Back; Firestore read (never written) to check what was stored.
- **Screenshots:** [samples/gigflow/](samples/gigflow/).
- **Controls inventory:** [CONTROLS-INVENTORY.md](CONTROLS-INVENTORY.md).
- **Design call:** [docs/design/edit-save/](../../design/edit-save/README.md).

**Still open:**
- [ ] **GF-6:** ⋮ → **⇄ Send a gig change…** now overlaps ✎ Edit gig plus the review sheet. Two routes do the same thing.
  - **Who gets stuck:** a leader who doesn't know which one to use.
  - **Proposed fix:** keep **Cancel gig…** in ⋮ and retire Send a gig change once Rich picks the save design.
  - **Proven by:** a drawer-menu test that lists only Share, Cancel and Delete.
- [ ] **GF-7:** an old flyer already posted to social media can't update itself.
  - The app says so on the flyer screen ("post this one as a replacement"), but not on the review sheet.
  - **Proven by:** a posted-flyer case in GF1.
- [ ] **GF-P1 (Galaxy, staging):** Rich moves a fictional gig Saturday → Sunday; a second phone shows the notice, Got it, and Sunday's times.

## Photo screen simplified (IMG-5, 2026-11-30, from Rich's Galaxy)

**Rich's report:**
- the AI and permission checkboxes were confusing
- **Photo library** opened Google Photos, with no Gallery option
- **Choose a file** offered only Camera, Camcorder and Files

**Changed:**
- **No checkboxes.**
  - The "Made with AI" tick only added an "· AI" tag, so it is gone.
  - The permission tick is replaced by one plain line: "Use pictures the band is allowed to share…". Saving stores `rights: true`, as the rules require.
  - The photo credit is tucked under **Add a photo credit (optional)**.
- **Two clear choices:**
  - **🖼 Pictures on this phone** ("Gallery, camera photos, screenshots, downloads") uses `accept="image/*"`, so Android opens its own photo picker. Its **Albums** tab holds the same folders as Gallery.
  - **☁ Dropbox, Drive or another app** opens Files, with an explanation: tap ☰ at the top left to see Gallery, Dropbox, Google Drive and your other apps.
  - The second button stays unfiltered on purpose. The old image-filtered button is the one that went to Google Photos, and an unfiltered picker is what offers **Files**.

**Can't be changed from a web page:** Android, not the app, decides which picker appears. A website can't put a "Samsung Gallery" or "Dropbox" button straight into the phone's chooser.

**Options for Rich to decide:**
- [ ] **IMG-6 Share to Out of Time:** in Gallery, Dropbox or Google Photos, tap Share → Out of Time, and the picture opens in this editor.
  - Needs the app installed to the home screen, plus a service worker.
  - This is the most natural fit for "use any app", and is recommended.
  - **Proven by:** a Galaxy test sharing from Gallery and from Dropbox.
- [ ] **IMG-7 Dropbox button:** Dropbox's own chooser inside the app.
  - Needs a Dropbox app key registered to the band's domain, which is an external account decision.
- [ ] **IMG-P1 (Galaxy, staging):** **Pictures on this phone** shows Albums including Camera and Screenshots; the second button's ☰ lists Gallery and Dropbox (when installed).

## A musician gets the right date and knows when it changes (CAL-*, PUSH-*, 2026-11-30)

**Reproduced (EXP-1):** a Saturday gig exported on a phone in Los Angeles came out as `DTSTART;VALUE=DATE:20261205` with `DTEND;VALUE=DATE:20261205`. That's an empty all-day event, which phone calendars may drop or place on the day before.
- **Where it shifted:** `new Date('2026-12-05')` is UTC midnight, which is 4 PM Friday in Los Angeles. The end date was built from that.
- **Also wrong:**
  - no times at all, with load-in, sound check and show buried in the notes
  - canceled events exported as if they were still on
  - a literal `\n` in the notes (EXP-2)

**Fixed:** `js/oot-ics.js`.
- Events use the leader's wall-clock times, unchanged on every phone: a gig runs from its load-in to two hours after the show, and the notes say the end is an estimate.
- A late Los Angeles show stays on Saturday night, ending after midnight.
- Daylight-saving nights are tested in both directions.
- No time set → a proper one-day entry (with "Show time TBD" in the notes).
- Each event keeps one ID per band and event, plus a version number that rises with each change.
- Canceled → `STATUS:CANCELLED`.
- **Proven by:** unit tests ICS1–4, run in four time zones, and PC1 on a Los Angeles phone.

**One-time copies are labelled, and the app tracks them:**
- **📅 Add to my calendar** is on the gig details, rehearsal details and the show view: "A one-time copy for your phone's calendar. It won't change by itself."
- The all-events export reads "Calendar copy (.ics) — a one-time copy… It won't update itself."
- This phone remembers what it copied. After a change, Home shows **📅 MY PHONE CALENDAR IS OUT OF DATE · N**. The fix list gives, for each copy:
  - what the calendar says and what's true now
  - **Update my calendar** (the same entry, a newer version)
  - for removed or canceled events, **Mark canceled in my calendar** or **I deleted it**
- **What still needs a tap:**
  - A one-time copy never updates itself.
  - Whether a re-shared file *replaces* the old entry depends on the calendar app. iPhone Calendar honours the ID and version; Google and Samsung Calendar may add a second entry. That's why the app says "If your calendar then shows both, delete the Saturday entry."
  - **Not verified on physical phones (CAL-P1).**

**Found and fixed along the way:**
- **CAL-1:** deleting a directly booked rehearsal told no one. It now offers "🚫 Rehearsal canceled — … · Post in band chat".
- **CAL-2:** opening the app and tapping a Home notice within about a second sent you back to Home, because a start-up timer forced Home. Now any real tap cancels it.
- **CAL-3:** the phone's share sheet (Add to my calendar, Share, Invite) triggered "leaving the app → Home". You now return to the same gig.
- **CAL-4:** moving a gig twice with ✎ Edit gig left two open notices, Sat→Sun and then Sun→Sat. The newer change now replaces the older one, as the ⋮ path already did.

**Phone alerts (PUSH-*):**
- **Traced:** Save and tell writes the change plus one notice per musician in a single transaction. Musicians see it in the app (Needs my attention, the 🔔, Got it, the show view's Latest change, and a band chat line).
- **Built:**
  - With a sender configured (`window.OOT_BAND_PUSH`, set by `staging/push.json`; off by default and never the live app's OneSignal app or worker), Save and tell and Cancel gig send one alert request. It names only the chosen musicians and carries the leader's Firebase sign-in token, so the sender can check it really came from a leader of that band.
  - The leader's confirmation now says what actually happened: "told · phone alert sent", "told in the app (phone alerts aren't set up in this version)", or "the phone alert didn't go out".
  - Musicians get **Phone alerts on this phone** in My notifications: not set up / iPhone needs Add to Home Screen (iOS 16.4+) / blocked (how to allow) / off (Turn on) / on.
- **Simulated, not delivered:** PC2 captures the alert request with a stand-in sender. No phone was alerted.
- **For a real lock-screen alert:**
  1. a **staging** OneSignal app (Rich's account)
  2. a sender that checks the sign-in token (a Cloudflare Worker or a Function)
  3. `staging/push.json`, then a staging deploy
  4. on **Android**: allow notifications for Chrome or the installed app
  5. on **iPhone**: add the app to the Home Screen, open it from the icon, and allow
- [ ] **PUSH-P1:** Rich's Galaxy and an iPhone receive "Fictional Fridays: Harbor Night changed" with the app closed.
- [ ] **CAL-P1:** open a copied file in Samsung Calendar, Google Calendar and iPhone Calendar, then update it. Record whether each replaced the entry or added a second.

**Tests:**
- **PC1:** two gigs on one Saturday plus a rehearsal; Dana in Los Angeles; one gig moved and the rehearsal deleted while her app is closed; she sees which show moved, old and new, when to arrive, and that her calendar is stale; she fixes it; the other gig is untouched.
- **PC2:** traces the alert request.
- **Shortcuts:**
  - a stand-in share sheet captures the file
  - a stand-in sender captures the alert
  - the sender setting is injected
  - "app closed" means her page was closed

## Home twin pills (TWIN-*, approved Option A, 2026-11-30)

- **One row** under the logo and catchphrase, above the photo: **blue rehearsal** on the left, **gold gig** on the right, in fixed positions. Ten bookings still take two pills.
- **One event opens directly:** a gig opens the show view, a rehearsal opens its details.
- **Two or more on that date:** "2 gigs today" with "Next load-in · 4:30 PM". It opens that day's list under one date circle, giving name, venue and arrival time per entry and **CANCELED** beside a canceled gig. Back returns to the list, then to Home.
- **One active plus a canceled gig:** the active gig stays prominent, with "1 canceled · see the day".
- **Times:** gig day shows load-in, or the labelled show time. A rehearsal moves on after its end time; one without an end stays all day.
- **No gig:** the rotating encouragement and **+ Book a gig**.
- **Countdown:** the live countdown is now in the show view of a future gig ("Load-in in 1 day 0 hrs 59 min").
- **Larger text** (Chrome page zoom 130%): two readable rows. The photo then starts below the fold (TWIN-1, open).
- **Fixed on the way:** the old rehearsal reminder kept its box under the pills and covered the catchphrase. It no longer renders in private bands.
- **Test HW1:** three rehearsals and four gigs over a busy week.
  - Covers two gigs plus a rehearsal on one day, overlapping times, a cancellation, and a move into and back out of the day.
  - Checked the evening before, that morning, between the events, after them, and the next morning.
  - Every tap opens the right event.
- [ ] **TWIN-1:** at 130% text the photo is one scroll away. Decide whether the logo panel should shrink at large text.
- [ ] **TWIN-P1 (Galaxy):** Rich's real phone, with the real logo and photo.

## Calendar Agenda (prototype) and Personal · Only me (AG-*, PRIV-*, 2026-11-30)

- **Agenda, behind `&agenda=1` until approved:**
  - **Month | Agenda** above the grid; Month is unchanged
  - one date circle per day (gold for gigs, blue for rehearsals, red for unavailable, violet for personal)
  - rows in time order, a visible **+ Event**, and filter chips for Gigs, Rehearsals, Blackouts, Custom and Only me
  - Upcoming | Past
  - rehearsal proposals stay below
- **Personal · Only me:**
  - Stored at `users/{uid}/personal/{id}`. The rules allow only that account (R-PERS.1); no bandmate, owner, admin, other band or signed-out visitor.
  - **Show me as unavailable for** is off by default. For each chosen band it writes `bands/{b}/busy/{uid}__{id}` with only memberId, date, start and end (R-PERS.2 denies a title or note).
- **PV1, one fictional Thursday:**
  - Rich's Agenda shows his 2 PM appointment and the 7 PM rehearsal. Dana's shows only the rehearsal.
  - On Dana's phone, the drawer, Home, the events data and the calendar export show no trace, and a direct database read is refused.
  - When Rich shares busy time with Fictional Fridays only: Dana sees "Rich · Busy, 2:00 PM–3:00 PM"; Second Set sees nothing, and Sam gets no conflict.
  - When Rich adds Second Set: Sam's conflict names Rich and the time, never the appointment.
- [ ] **AG-1:** Rich approves the Agenda layout before it replaces the default.
- [x] **PRIV-1:** the busy interval is drawn on the Month grid: BUSY-MARK below, on for everyone since Dec 24 (marker A).

## Bandmate busy on everyone's calendar (BUSY-MARK, 2026-12-24, on for everyone)

The bandleader (Dec 24): when a member has a personal event, the others' calendars shouldn't be blank. They should see
who (and their part, so whoever books that day knows to line up a sub) and the time if it was shared, never the details.
Then: "whatever makes this app premium… use what you and your team feel is best": marker A, sharing on by default.

- **Who's helped:** the owner or admin booking a gig, and a musician proposing a rehearsal, on a day a bandmate already
  said they're busy; until now only Agenda and the booking conflict said so, and the Month grid was blank (PRIV-1).
- **Built, in `js/oot-busy-mark.js` (no preview switch since Dec 24; options b and c and their code removed):**
  - Month: one silver person in a soft round badge in the day's marker row (17 px alone, 14 px beside other markers,
    the size of the gig ticket and the Personal lock), labelled "Sam (bass) busy"; 2+ bandmates: one badge and a small
    "2" beside it. Dark: a near-white figure on a faint silver disc with a silver rim; light: a slate figure on a pale
    disc with a slate rim. Not violet, red, gold, blue or teal.
  - Day view (the day's details and + Event): "Sam Okafor (bass) · busy 2:00–5:00 PM" (or "· busy all day"), with
    "Only the time is shared. Line up a sub if you book this day." No title, note or place.
  - Agenda: "Sam Okafor (bass)" with a silver Busy chip (was a red Blackout chip, "Rich · Busy"); the name is no longer
    followed by "· Busy" as well, which cut it to "Sam Okafor (bass) ·…" at 412 px.
  - Booking or moving a gig, or proposing a rehearsal, that day: "Sam is busy that day" / "Sam (bass) is busy 2–5 PM that
    day. Book anyway, or line up a sub." (proposals: "Propose anyway, or choose another day."). Proposals had no check before.
  - The member's sheet: the heading over the band ticks reads "Let bandmates see you're busy" (was "Show me as
    unavailable for (optional)"); under them, "Bandmates see only that you're busy and when, never what it is."
    **Default ON (the bandleader, Dec 24: "make it default"):** a new entry starts shared as busy with every band the
    member is in; they can untick any. Saved entries keep what they were saved with. One constant (`SHARE_BY_DEFAULT`).
  - The part is the member's instrument in that band's roster (Mates → Edit name & instrument).
- **Proof:** `browser/busymark.browser.test.mjs` (BM1: two fictional bands, three musicians; pictures dark and light at
  412 px, scale 2) and `test/busy-mark.unit.test.mjs` (BUSY-U1–4). No database rules changed (the busy documents were
  already allowed).
- [x] **BUSY-MARK-1:** the bandleader chose marker A (Dec 24); the switch and options b and c are gone; PRIV-1 closed.
- [x] **BUSY-MARK-2:** the bandleader decided (Dec 24): sharing busy time starts ticked for every band. Live with BUSY-MARK-1.
- [x] **BUSY-MARK-4 (tests and lessons):** `privacy`, `calendarviews`, `eventtypes`, `sharesched` and `roster` updated
  for the new default (a private entry is now made by unticking the band, as a person would) and the silver Busy row;
  `agendafilter` lists Busy. The lessons that film the Personal sheet (`tutorial-phonecalendar`, "not shared yet", and
  the overview tour) move with the lesson-band change; what they now show was handed to it.
- [x] **BUSY-MARK-3:** Agenda's filter lists "Busy" after Personal (the silver person); unticking it hides bandmates'
  busy rows. Month keeps its badge (Month doesn't filter any type).
- [x] **BUSY-MARK-5:** the booking-conflict dialog (blackout and busy alike) showed a red trash can though nothing is
  deleted ("red means delete or danger"). It now shows a calendar with a warning mark in the app's warning amber
  (#ff9f43); deletes keep the red bin, confirms the blue check.
- [ ] **BUSY-MARK-6 (found on the way):** the calendar key (Calendar ⋮ → key) doesn't list the silver Busy badge yet.
  Whoever meets the badge first can't look it up. Adding it changes the overview lesson's key shot, so it waits for the
  lesson-band move; proof: the key lists "Bandmate busy" with the same badge, dark and light.
- [ ] **BUSY-MARK-7 (found on the way):** the white count bubble on gig and rehearsal markers (2+ events on a day) is cut
  off at its top by the marker row (`.pips` hides overflow). The busy badge puts its count beside it instead; the
  others need the same or room above the row. Proof: a day with two gigs shows a whole "2", dark and light.
- [ ] **BUSY-MARK-P1 (Galaxy):** the marker on Rich's real phone, dark and light.

## Calendar: Month | Agenda as one calendar (CV-*, 2026-12-01, approved on Rich's Galaxy)

**Reproduced from Rich's report:**
- **CV-1:** an Only me appointment for Dec 2 showed in Agenda but not when tapping Dec 2 in Month. Month never read personal entries.
- **CV-2:** in Upcoming, the last event sat behind the All Events bar and swiping didn't bring it up. The Calendar screen is locked against scrolling, and All Events and Rehearsal Proposals are pinned above the tabs.
- **CV-3:** typing `12` in the personal form's From field stayed "12". It didn't use the time mask the gig and rehearsal forms use.

**Fixed:**
- **Month and Agenda are two views of one calendar.** Month shows on the first visit, this phone remembers the last view, and the selected date carries across: Agenda marks its circle and scrolls to it, and Month reopens on that date.
- **Personal entries in Month, for the owner only:**
  - a lavender **calendar-with-person** marker in the date cell, beside the gig and rehearsal markers
  - in the day's details in time order with the same icon and **🔒 Only me**
  - the same icon in Agenda and in the calendar key ("Personal")
  - opened and edited from either view; both update after a move or delete
  - nobody else's phone ever loads these entries; their Month, Agenda and counts show nothing
- **Agenda's list scrolls on its own** and ends above Rehearsal Proposals and the tabs. The final row is fully visible and tappable, ending with "That's everything coming up." Back from an event returns to the same scroll position.
- **All Events is retired in private bands:**
  - Agenda has the event types and filters, Upcoming and Past, and a **⋮** with Share All Events and Filter Events.
  - The Month grid gets the bar's room back.
- **Personal From and To** use the shared time mask: `12` gives 12:00 PM, `2` gives 2:00 PM, `12 AM` stays midnight, `7:30 AM` keeps its morning. Values are stored as shown.

**Test CV1** follows Rich's Galaxy walkthrough:
- Galaxy width with Chrome's bar, plus larger text (page zoom 130%).
- Upcoming and Past.
- Owner and bandmate views.
- **Shortcuts:** a swipe in the list is Playwright's mouse wheel; Back is `page.goBack()`.

- [ ] **CV-P1 (Galaxy):** Rich's December 2 appointment shows in Month on his phone; on a bandmate's phone December 2 shows nothing of it.

- [x] **CAL-SWIPE-SELECT** *(B)* (Dec 26, from CI). A month swipe made with a mouse or trackpad (a desktop browser, an iPad with a trackpad) selected the dates and weekday labels it crossed. The selection painted over the grid, and the next swipe that began on it dragged the selected text instead of turning the month, so the calendar stuck on one month. *Who got stuck:* anyone swiping months with a mouse; on Dec 26 it stopped HB1–HB6 on January and CGL1 read the selection colour behind the weekday labels (1.14:1). Finger swipes on phones were not affected. *Fix:* the month grid is not text-selectable (`.cgrid-wrap`, css/oot-app.css). *Proof:* every test that turns months through `toMonth` (journeys.mjs) now also checks that no text is selected afterwards; HB1–HB6 and CGL1 pass. *Shortcut:* the check reads the page selection with page.evaluate.

## Calendar controls and sharing the schedule (SH-*, 2026-12-01)

**Controls:**
- **Proposals sits beside Month | Agenda** (design call A; see `docs/design/calendar-controls/`).
  - It reads **Vote needed · N** when you owe votes. One due: the list opens on that proposal, outlined, with its Vote button. Several: the list opens.
  - After voting it reads **Proposals**, still one tap away.
  - The pinned Rehearsal Proposals bar is retired.
- **⋮ → Filter events is removed.** Its type toggles duplicated Agenda's chips, and its Upcoming / All-events scope only drove the retired All Events list; Agenda's Upcoming | Past replaces it.
- **Share was the only action left,** so it's now a direct **⇧ Share band schedule** button.
- **Filter chips sit on one row** that scrolls sideways. At larger text the list then has about half the screen.
- **The last Agenda event** is fully visible and tappable (SH1, CV1).

**Share band schedule:**
- A preview comes first: the band, **What's showing** (Agenda's filters, Upcoming or Past) or **Full band schedule**, the date range and count, and the exact events (canceled ones marked).
- It says: "Not included: Only me appointments, anyone's busy time, and unavailable dates."
- Those are never in any band-schedule export, including with a private appointment shared as busy on the same day as a gig (SH1).
- **Backing out** of the preview or of the phone's share sheet returns to the same Agenda position with the same filters.

**What each option sends, and what the recipient sees:**

| Option | What's sent | Recipient check | Real or simulated |
|---|---|---|---|
| Band chat | the schedule as text | Dana's band chat on her phone: day headings, one event per block, times in playing order, venue and address, CANCELED marked, **tappable map links** (links in chat were plain text before; now http/https links open in a new tab) | **real** (Dana's app, `sh1-f`) |
| A bandmate | the same text, as a direct message | Dana's conversation with Rich | **real** (`sh1-g`) |
| Text or email | the same text through the phone's share sheet | the text as Messages or Gmail would show it: line breaks kept, links underlined | **simulated**: the shared text rendered at phone size (`sh1-h`, `sh1-shared-text.txt`) |
| Calendar file (.ics) | a one-time copy of the selected events | read by the independent `icalendar` library (7.3.2): 4 events with the intended local times on the right days, the address as the location, Late Set CANCELLED | **simulated import** (`sh1-k`, `sh1-shared-schedule.ics`) |
| PDF or image | not offered for the schedule (only setlists have them) | — | — |

**Needs Rich's Galaxy (SH-P1):** delivery through Samsung Messages, Gmail and Samsung or Google Calendar; see the send-to-myself exercise below.

### Send-to-myself exercise (Galaxy, about 5 minutes; fictional schedule)
1. Calendar → Agenda → **⇧ Share band schedule** → **Full band schedule** → **Text or email** → **Messages** → send to your own number.
   - *Look for:* one event per block, day headings, nothing cut off, the canceled gig says CANCELED. Tap a **Map** link: Maps opens on the venue.
2. Again → **Text or email** → **Gmail** → to yourself.
   - *Look for:* the same, with line breaks kept (not one long paragraph). Note whether Gmail made the links tappable.
3. Again → **Calendar file (.ics)** → open it with **Samsung Calendar** (or Google Calendar).
   - *Look for:* each event on the right day at its load-in time, the venue as location, the canceled one marked or absent. Note whether it asks before importing.
4. Filter Agenda to **Rehearsals** → Share → check the preview lists only rehearsals → close with ×.
   - *Look for:* you're back where you were, filters unchanged.
5. Make sure your Only me appointment appears in none of the above.

## Rehearsal coordination, proposing through sharing (RF-*, 2026-12-01)
Story test **RF1** (`rehearsalflow.browser.test.mjs`). Five fictional musicians on five emulated Galaxy phones: Rich proposes; Dana votes yes; Sam can't make any date; Lee doesn't answer; Kim votes while Rich's nudge preview is open.

**Finding open proposals:**
- The permanent Proposals pill is gone.
- Calendar's **⋮** (Month and Agenda) holds:
  - **Rehearsal proposals**: the list, with closed proposals as history
  - **Propose a rehearsal**
  - **Share band schedule**
- While any proposal is open, a calendar-circle in the header shows how many are open. It stays after you vote, and turns yellow when one needs your vote.
  - With one open proposal, tapping it opens that proposal's status.
  - With several, it opens the list, with **NEEDS YOUR VOTE** on the right cards.
  - When the last one closes (confirmed or canceled), the circle disappears for every bandmate (RF1 checks Dana's phone too).

**Status (the same card for everyone):**
- It leads with **"3 of 5 responded"** and **Still to respond: Lee, Kim**.
- For each date, it lists names under **Yes / Maybe / Can't / No answer**.
- **"Can't make any date: Sam"**, and that counts as responded.
- Guests and removed members are left out of the count and the names (RS8 and rules R12.2; RF1 has neither).

**Who can do what:**
- Every member can see it.
- The proposer, an owner or an admin gets **Nudge** and the proposal's **⋮ (Edit proposal, Cancel proposal)**.
- The rules enforce the same split:
  - R10.5: only managers can write a manual nudge
  - R10.2–R10.4: the earlier edit, cancel and override tests

**Nudge:**
- **Nudge 2 members** sits beside the outstanding names.
- It opens a preview with the recipients and an optional note (up to 200 characters).
- When Kim voted while the preview was open, it said "Kim just responded — they'll be skipped." The send rechecks each person in a transaction: *"Nudge sent to Lee · Skipped Kim (already responded)."*
- A double tap sent once.
- **Lee** sees the note in the in-app banner and on the status: *"Reminder received … — 'Need your answer by Thursday…' (Rich)"*.
- Everyone sees the history line: *"Rich nudged Lee · <when> — '<note>'"*.
- The rules allow a note only on manual nudges, at most 200 characters (R10.5).

**Edit:**
- Changing the second date kept every answer on the first date.
- The changed date is flagged **CHANGED**, and the status lists who needs to answer again.
- Dana sees "You need to answer the changed or new date(s)" and the circle asks for her vote again.

**Cancel:**
- The proposal's ⋮ → **Cancel proposal** asks *"'Backup Session' will show as Canceled. Voting closes and reminders stop."*
- Then: toast *Canceled "Backup Session" · voting closed, reminders stopped*, the circle clears on both phones, and the card reads "Reminders stopped — proposal canceled."
- No new nudge was written, and the rules refuse one (R10.5).

**Automatic reminders** are verified separately from nudges:
- RS4: simulated clock
- RS9: scheduler with every browser closed
- `functions` tests: 57 cases, none for canceled or confirmed proposals

**Phone delivery:**
- Nudges and reminders arrive **in the app** (banner and status).
- Phone push stays off for private bands, so nothing reaches a **locked phone**. That hasn't been tested and isn't claimed (PUSH-P1).

**Share rehearsal:**
- **Rehearsal Details → ⇧ Share rehearsal** opens the same preview as the band schedule, for that one rehearsal. The destinations are band chat, a bandmate, **Text message**, **Email**, **Share calendar file** and **Download calendar file (.ics)**.

**Text message (from the Galaxy feedback):**
- No more "Rehearsal: Rehearsal". The kind is named only when the title doesn't already say it.
- Gig times sit on one short line: *Load-in 5:30 · Check 6:45 · Show 7:30 PM*. Rehearsal times read *7:00–9:00 PM*.
- 📍 venue, then *street, city · maps.google.com/?q=…*: one short map link instead of several wrapped lines.
- **Email** keeps the full format that worked, with the duplicate removed when the title already says the kind (SH1).

**Edit rehearsal button contrast:**
- The lettering is dark navy on yellow in both themes.
- RF1 measures it at **≥ 4.5:1** in dark and in light (`rf1-p`, `rf1-q`).

**Calendar file on Android (CAL-ICS-A1):**
- **Cause:** Chrome on Android accepts the .ics file in `canShare` but `share()` rejects it (NotAllowedError, since .ics isn't on Chrome's list of shareable types). The old code turned every rejection into "Phone share was cancelled or unavailable".
- **Now:**
  - A real cancel (AbortError) returns quietly to the preview.
  - Any other failure opens **Download calendar file (.ics)** at once.
  - The preview also offers **Download calendar file (.ics)** directly.
  - A calendar file is never sent as pasted text.
- **Verified** by parsing the downloads (SH1 and RF1): dates, times (19:00–21:00 local), location and CANCELLED. No personal, busy or unavailable entries.
- **Still needs Rich's Galaxy (CAL-ICS-P1):** Chrome's real behavior. See the walkthrough below.

### Galaxy walkthrough: rehearsal share and calendar file (about 5 minutes; fictional rehearsal)
1. Calendar → open a fictional rehearsal → **⇧ Share rehearsal** → **Text message** → Messages → send to yourself.
   - *Look for:* about 5 short lines, no "Rehearsal: Rehearsal", the times on one line, and one short map link that opens Maps.
2. Again → **Email** → Gmail → to yourself.
   - *Look for:* the full format as before.
3. Again → **Share calendar file (.ics)**.
   - *Look for:* either the share menu opens, or a **Download calendar file (.ics)** sheet appears immediately. You should no longer see "Phone share was cancelled or unavailable".
4. Again → **Download calendar file (.ics)** → open it from the download notification → **Google Calendar**.
   - *Look for:* the rehearsal on the right day at 7:00–9:00 PM with the Garage as location.
   - Note whether Google Calendar asks which account to add it to.
5. Open the share menu and press Back.
   - *Look for:* you're back on the preview with no error.

**Gaps found in RF1, recorded rather than fixed in this slice:**
- **RF-G1. The person who edits a date must answer it again too.**
  - When Rich moved his own second date, he was listed with Dana, Sam and Kim under "Needs a new response from", and his circle asked for his vote.
  - **Who gets stuck:** a proposer who edits. It's one extra tap, not a block.
  - **Fix:** record the editor's own Yes on the date they changed or added. That needs the rules to allow the editor's own vote in an edit write.
  - **Proven when:** after an edit, RF1 lists only Dana, Sam and Kim.
- **RF-G2. Phone push for nudges.**
  - Nudges are in-app only, because private-band push is off (PUSH-P1).
  - **Who gets stuck:** Lee, if he doesn't open the app.
  - **Proven when:** a nudge reaches Rich's locked Galaxy.

## Interaction pass: ⋮ menus, the proposal edit round trip, one Share path, calendar files (IX-*, 2026-12-01, from Rich's Galaxy)
Test **IX1–IX3** (`interaction.browser.test.mjs`). Touch taps at Galaxy width with two fictional members. The menu results table is `samples/interaction/ix1-menus.json`.

**⋮ menus (IX-MENU):**
- **The rule now:** the first tap opens. Any of these close it and leave the screen where it was:
  - the same dots again
  - a tap outside (which isn't passed on)
  - phone Back
  Choosing an item closes the menu and runs that item once.
- **Found in the code audit before the fix:**
  - **Calendar ⋮ reopened on a second tap.** Its own outside-tap listener closed it, then the button reopened it.
  - **Pop-up menus passed an outside tap through.** Calendar ⋮, the drawer card ⋮, the proposal ⋮ and Home ⋮ closed, but the screen underneath also acted on the tap (a date opened its drawer, a tab switched).
  - **Phone Back skipped bottom-sheet menus.** It didn't close the Setlists, Songs, Band roster, Pay or details ⋮ sheets; it went past them, usually to Home.
  - **The roster member ⋮ reopened its trash button on a second tap.**
- **The fix:**
  - The pop-up menus share one rule (`OOT_POPMENUS`).
  - Back closes the top bottom sheet the way a tap on its backdrop does.
  - The roster ⋮ ignores its own dots when dismissing.
- **Tested in IX1 (11 rows, all pass):**
  - Pop-ups: Calendar ⋮, drawer card ⋮, Proposal Status ⋮, proposal card ⋮ in the list, Home ⋮.
    - The outside tap lands on a control that would act if passed on: Edit, Confirm or the Calendar tab.
  - Bottom sheets: Setlists, Songs, Band roster, Pay and Rehearsal Details ⋮.
    - The outside tap lands on the dimmed backdrop.
  - **The circle and its neighbouring ⋮:** their touch areas don't overlap (each 48 px; IX1 records the gap). Each tap reaches its own control.
- **Not exercised one by one:** the expanded-setlist ⋮, the member photo ⋮ and the band-image share ⋮. They use the same backdrop sheet (`.oot-action-backdrop`), so the Back fix covers them.
- **IX-MENU-G1 (fixed in this pass):** the circle and Calendar ⋮ were 42 px; both are now 48 px, Android's touch-target size. IX1 asserts it.

**Proposal edit round trip (IX-EDIT):**
- From **Proposal Status → ⋮ → Edit proposal**, Save, × and phone Back each return to **the same proposal's status**. So do Vote and Nudge opened from there.
- After Save, the new date, the CHANGED flag and the count show at once.
- Unchanged behaviors are kept:
  - "Save changes?" before saving
  - "No changes to save" when nothing changed
- **Tested with two open proposals:** each return is checked against Bravo's own id.
- In the list, each open proposal's title (›) opens its status. That's how you reach one of several.
- Back from the status returns to the list it came from.
- **The status label** is now plain text, "● Open" / "● Confirmed" / "● Canceled": no border, no fill, not tappable.

**Share rehearsal: one path (IX-SHARE):**
- The **Calendar drawer's rehearsal card** has a visible **⇧ Share rehearsal**. The duplicate "Share rehearsal details" is gone from its ⋮.
- A member who can't cancel or delete sees no ⋮ on a rehearsal card at all.
- **Rehearsal Details** keeps ⇧ Share rehearsal. Both open the same rehearsal preview:
  - the name, date and time (for example *Sat, Dec 5 · 7:00–9:00 PM*) and the place
  - then the destinations
- Android's share menu opens only after you pick Text message, Email or Share calendar file (IX3 checks nothing was shared before).
- Back or × returns to the exact drawer or details screen.
- The text and email formats Rich approved are unchanged.

**Sending vs adding to a calendar (IX-CALFILE):**
- **Add to my calendar** (Rehearsal Details, Gig Details, show view) downloads one calendar file.
  - It no longer goes through the share menu, which Android refuses for .ics.
  - A double tap still makes one file.
  - The message: *"Calendar file downloaded. Open it to add this rehearsal."*
- The line underneath no longer claims "✓ In my phone calendar". It says what the app knows: *"📅 Calendar file last downloaded Dec 1 · Sat, Dec 5 · 7:00 PM … Download again"*.
- **Changed events:**
  - On the event: *"⚠ Changed since your calendar file: it said … Now: …"* with **Download updated file**.
  - On Home: *"📅 CHANGED SINCE YOUR CALENDAR FILE"*.
  - The fix sheet is titled *Calendar files*.
- **Canceled events:** **Download cancellation file**, or **I deleted it from my calendar**.
- The share preview still offers the file for sending to someone else. Every calendar file comes from one builder (`_ootCalFile`).

**Real device vs automated:**
- **Confirmed on Rich's Galaxy (before this pass):**
  - text and email delivery
  - the .ics download
- **Still to check on the Galaxy (CAL-ICS-P1):**
  - opening the downloaded file in **Google Calendar**, and the event's date, time and location there
  - the new menu and round-trip behavior on the real phone
- Everything else above is automated (IX1–IX3, RF1, SH1, PC1).

### Galaxy retest: what changed (about 5 minutes)
1. Calendar ⋮: tap it, then tap it again.
   - *Look for:* it opens, then closes.
   - Open it, tap a date: it only closes, and no day opens.
   - Open it, press Back: it closes and you stay on Calendar.
2. A day with a gig: the card's ⋮, then tap it again, then press Back.
   - *Look for:* the drawer stays put each time.
3. With two proposals open: circle → the list → tap a title (›) → ⋮ → **Edit proposal**.
   - Change a date → **Save**. *Look for:* back on that same proposal with the new date.
   - Repeat with **×**, then with **Back**.
4. A rehearsal's day: **⇧ Share rehearsal** on the card.
   - *Look for:* the name, date and time first, and no Android chooser yet.
   - Press Back: you're on the same day's list.
5. Open the rehearsal → **📅 Add to my calendar**.
   - *Look for:* "Calendar file downloaded. Open it to add this rehearsal."
   - Open the file from the download notification → **Google Calendar**.
   - *Check:* the event is on the right day, 7:00–9:00 PM, with the location. Note which account it went to.
   - Back in the app, the line says "Calendar file last downloaded …".

## App-wide cleanup: repeated controls, labels and menus (CLEAN-*, 2026-12-01)
**Reference:** a Thursday rehearsal like Rich's December 3.
- The day card tells you what's happening.
- Tapping its body shows the details.
- ⋮ holds the actions.
- Edit gives one **Save changes** and a way back to wherever it was opened.

Test **CL1** (`cleanup.browser.test.mjs`) asserts every decision below as an owner (Rich) and a member (Dana), at Galaxy width, in both themes and at larger text. It also covers ⋮ dismissal (same dots, Back) and return navigation.

**Screenshots** are in `samples/cleanup/`:
- **before-\*:** taken on `f040475` through the same screens (the one-off capture script was removed after the run).
- **after-\*:** written by CL1.

| Screen | Controls found (before) | Decision |
|---|---|---|
| **Calendar day card, rehearsal** (leader) | "REHEARSAL" tag above the title "Rehearsal"; ✎ Edit rehearsal pill; ⇧ Share rehearsal pill; ⋮ with Delete only | Fixed. "Rehearsal" appears once; a custom title keeps a compact REHEARSAL tag. Time and place shown. Body tap → Details. ⋮: Edit rehearsal, Share rehearsal, Delete rehearsal… (named, dated confirmation) or ✕ Cancel rehearsal for one confirmed from a proposal. No pills. |
| Calendar day card, rehearsal (member) | Share pill; no ⋮ | ⋮ with Share rehearsal only. |
| **Calendar day card, gig** | ✎ Edit gig pill + ⋮ (Share gig details, Send a gig change, Cancel gig, Delete) | Same shape as the rehearsal card: ⋮ holds Edit gig, Share gig and Send a gig change. Cancel gig… ("Stays on the calendar as canceled; tells the band") and Delete gig… ("Removes the record (no notice)") stay **distinct and explained**. Make flyer and Add setlist stay on the card (primary). |
| **Rehearsal Details** | "REHEARSAL" kicker + "Rehearsal" title; ✎ Edit rehearsal pill; ⇧ Share rehearsal pill; ⋮ (leaders only) | Fixed. The title appears once. No Edit or Share pills. ⋮ for everyone: Share rehearsal; leaders also get Edit rehearsal and Delete or Cancel. Works the same when Details is opened from Home or a notification. |
| Gig Details | ✎ Edit gig pill in the hero + ⋮ (Edit, Delete) | Pill removed. ⋮: Edit gig, Share gig, Send a gig change…, Cancel gig…, Delete gig…. A musician's ⋮ shows Share gig only. |
| **Rehearsal editor** | Title "Edit Rehearsal"; ⋮ offering **Edit** (itself) and Delete; icon-only ✓ Save beside a **red trash** | Fixed. One green **Save changes**. The editor's ⋮ holds only Delete rehearsal… (or Cancel rehearsal). Save, × and phone Back return to the screen that opened it: **Details → Details** (showing the change), **day card → day**. |
| Gig editor | Icon-only Save beside a red trash; header ⋮ none | One **Save changes**, and the editor's ⋮ holds Delete gig…. Save from the show view returns to the show view; from the card, to the day; from Details, to Details. The change-review step is unchanged. |
| New gig / new rehearsal | Icon-only Save | **Add gig** / **Add rehearsal**, labeled. |
| **Contacts** (Mates → Contacts) | Expanded row: ✎ pencil and 🗑 trash side by side; editor Save labeled "Save Contact" | One ⋮: Edit contact, Delete contact… The confirmation names the contact ("Delete Pat Promoter (fictional)?"). The editor's button reads **Save changes** (and **Add contact** when adding). |
| **Songs**: song editor | Read-only Key, BPM, vocal and duration rows **repeating** the fields below; red trash **beside** the icon-only Save | Fixed. No repeated rows. One **Save changes** (**Add song** for a new song). Single-song **Delete song…** is in the editor's ⋮ (top right, beside ×). Bulk **Delete Songs** stays in the Songs ⋮: a different job, both kept. |
| **Setlists**: expanded setlist ⋮ | "Link to Gig" and "Rename / Reorder" both open the editor | Kept from the list: they enter the editor in different modes (linked-gig picker vs reorder). |
| Setlists: editor's "Setlist actions" | The same menu offered **Add Song** (beside + ADD SONGS), **Link to Gig** (its picker is on that screen) and **Rename / Reorder** (reopens itself) | Fixed. Opened from inside the editor, those three are left out. |
| Setlists: reorder | Icon-only ✓ in the corner; help said "tap the green save icon" | **✓ Save order** labeled; the help text matches. |
| **Mates** | **Invite a musician** on the screen **and** in ⋮. Add Member in ⋮, plus the member card's pencil, ✓ and trash, all answered "isn't available for private bands yet". | Fixed. Invite appears once (on Mates; members see "Ask the bandleader…"). The non-working Add Member and member-card controls are hidden in private bands. Roles and portraits stay in ⋮. |
| **Home** ⋮ | "Band Activity" (private bands) and "Member Activity" (admins) open the same screen | Fixed: private bands show Band Activity only. |
| **Chat**: band thread header | "Fictional Fridays chat" / "Everyone in Fictional Fridays" | Subtitle: "Everyone in the band · 2 members". |
| Chat: messages | Emoji, Delete (own), Hide, Select | No duplicates; unchanged. |
| **Pay** | ⋮ with Export Pay Log; rows without actions | No duplicates; unchanged. |
| Show view (Open show) | ✎ Edit gig (leaders) | Kept: it's the show view's only edit control, and Open show stays the primary action. |
| **Calendar-file wording** | "Add to my calendar"; "Calendar file last downloaded … Open it from Downloads if you haven't added it yet"; "Share/Download calendar file (.ics)" with two different explanations; export chooser "Calendar copy (.ics)" | **Download calendar file** everywhere it downloads an .ics. One explanation: *"One-time copy. Future changes won't update automatically."* The share preview has **Share calendar file** ("Send the file to someone") and **Download calendar file** ("Save it on this phone") with that one line under them. **Share band schedule** and **Share rehearsal** keep their names. The approved text and email formats are unchanged (SH1, RF1, IX3). |

**Not done here (recorded):**
- **CLEAN-G1. The event editor has no "Discard changes?" prompt.** Closing it discards edits silently, as it did before; this pass kept that behavior.
  - **Who:** a leader who taps × by mistake.
  - **Proven when:** × or Back with changes asks first, and without changes it doesn't.
- **CLEAN-G2. Mates member-card editing for private bands.** It's hidden rather than built.
  - **Who:** a leader updating a bandmate's phone number.
  - **Proven when:** a leader edits a member's contact fields and the member sees them.
- **Automatic Google/Outlook updates:** a separate milestone (ROADMAP §16). The download is a one-time copy, and nothing here claims otherwise.

### Galaxy walkthrough: what changed (about 5 minutes)
1. **Calendar → Dec 3.**
   - *Look for:* the "Rehearsal" card says Rehearsal once, with time and place, and no pills.
   - Tap its ⋮: Edit rehearsal · Share rehearsal · Delete rehearsal…. Tap ⋮ again: it closes.
2. **Tap the card itself** → Rehearsal Details.
   - *Look for:* no Edit or Share pills, and "📅 Download calendar file — One-time copy. Future changes won't update automatically."
3. **Details ⋮ → Edit rehearsal.**
   - *Look for:* one green **Save changes**, and no red trash beside it.
   - The editor's ⋮ shows only Delete rehearsal….
   - Change the end time → **Save changes**: you're back on Details with the new time.
   - Edit again → ×: back on Details. Edit again → phone Back: back on Details. Back once more: the day.
4. **Mates → Contacts →** tap a contact → its ⋮: Edit contact / Delete contact….
5. **Songs →** a song → Edit Song Links: one **Save changes**; the ⋮ (top right) has Delete song….

## Manage the band and reach the right musicians (ROSTER-*, NOTIFY-*, PRACTICE-*, 2026-12-01)
**Release test:** "Can I add someone to my band, get a changed load-in time to them, see their acknowledgment, and stop future notices when they leave?"
- Story **RM1** (`roster.browser.test.mjs`) passes it end to end on emulated phones.
- **Real lock-screen alerts are not verified** (NOTIFY-P1 below).

**Roster (Mates):**
- **Invitations:**
  - **Invite a musician** asks "Who is it for?".
  - Each invitation shows **Pending · for Dana (drums) · works until …**, then **Accepted by Dana · Dec 1**, or **Canceled** / **Expired**.
  - **Cancel invitation** names who it was for.
- **Role badges:** Owner / Admin / Musician / Guest. Sample mates read "Sample · no account".
- **A member's ⋮:**
  - **Leaders:** Edit name & instrument (this band only), Change role…, Remove from band….
  - **A musician:** only edits her own name and instrument.
- **Remove from band… names the person and band**, and says exactly what happens:
  - they lose access and stop getting the band's notices, rehearsal nudges and phone alerts;
  - their account, personal calendar and other bands are untouched;
  - their past messages, votes and setlists stay, marked "(left the band)".
- **Database checks:**
  - a musician can't rename someone else (RM1);
  - a removed musician can't read the band (RM1);
  - no gig notice can be written to a removed member (R16.4);
  - who an invitation is for is limited to 60 characters (R16.5).

**Schedule-change alerts:**
- **Save and tell:** the review lists the recipients (preselected) and takes a note.
- **One alert request per change goes to the staging sender**, signed by the leader. The sender (`staging/push-worker`) re-checks:
  - the leader's role;
  - that every recipient is still in the band;
  - for a nudge, that each recipient hasn't already voted.

  It then answers who got an alert (**sent**) and who has **phone alerts unavailable**.
- **Where the leader sees what happened:**
  - the toast, e.g. "Saved — 2 bandmates told in the app · phone alert sent to 2"
  - the gig's status: each name under **Acknowledged / Opened / Not opened**, with **📱 alert sent / 📵 phone alerts unavailable / in app only**
- **The alert's link** opens that gig in that band with **Got it**. That holds from another band or from the band chooser, and the link is cleared after use.
- **Rehearsal nudges** use the same path to people who haven't voted, and open the proposal's status.
- **Tested:**
  - the sender itself: PW1–PW6 (stand-ins for Google's keys, Firestore and OneSignal);
  - the app side: RM1 with a stand-in sender answering in the same format.

**Practice band (staging only):**
- Home ⋮ → **Fill practice band** works only in a band whose name includes "Practice", so a real band or "OOT Staging Band" can't be filled.
- **It adds:**
  - about 28 well-known songs, with album art via the usual lookup, YouTube and lyrics links, and durations
  - **Practice Set A** (12 songs) and **Practice Set B · Acoustic** (8)
  - three sample mates (no account: never voters, never notified)
  - three band-chat messages, one a shared setlist with **Open setlist**
- It's safe to run again; it only adds what's missing.

**PB1 (one connected workflow):**
- fill, then invite Dana and she joins;
- Songs: 28 to search and scroll; album art; a filtered list → a song's **lyrics link** → back to the **same band, search, list and row**;
- Setlists: build **Story Set**, reorder, save, reload and reopen (same order); share to band chat and directly to Dana;
- Dana: **Open setlist** from chat → the same order, and each song's YouTube and lyrics links.

**MW1 (menus on four tabs, leader and musician; throwaway records):**

| Screen | Leader sees | Musician sees | Decision / fix |
|---|---|---|---|
| Songs ⋮ | Add New Song, Quick Paste, Suggest a Song, Vote on Suggestions, **Delete Songs**, Share Library | the same **without Delete Songs** | Fixed: Delete Songs was offered to musicians, but the rules refuse it (a dead action) |
| Song editor | **Add song** / **Save changes**; ⋮ → Delete song… | Save changes; **no ⋮** | Fixed: Delete song… was shown to musicians. An older header style kept it visible after it was "hidden"; MW1 caught that |
| Setlists ⋮ | Add Setlist, Share All Setlists | same | — |
| A setlist's ⋮ | everything, incl. Delete Setlist and Publish for the gig | **someone else's:** no Delete Setlist or Publish; **her own:** Delete Setlist | Fixed: Delete Setlist was offered on others' setlists (rules: a musician deletes only her own) |
| Setlist editor's actions | no Add Song / Link to Gig / Rename-Reorder (they're on that screen) | — | Fixed: "Remove Song from Setlist" was offered on an empty setlist |
| Mates ⋮ | Export Contacts, My portrait, Roles, Band photo, Band logo | Export Contacts, My portrait | Invite stays on the screen (once); members see "Ask the bandleader…" |
| Member ⋮ | Edit name & instrument, Change role…, Remove from band… | own card only: Edit name & instrument | — |
| Contact ⋮ | Edit contact, Delete contact… | **Edit contact** only | Fixed: Delete contact… was shown to musicians (rules: owners/admins delete) |
| Chat message | own: Delete for everyone, Select | someone else's: Hide, Select | — |

What changed, what the other account saw, and where × lands were checked in MW1:
- the deleted song is gone for Dana;
- Dana's edit is visible to Rich;
- × lands back on Songs or Setlists.

**Agreed UI items (same build):**
- **Share rehearsal** is in the day card's ⋮ only. A musician's Rehearsal Details has no ⋮ at all (CL1, IX3, RF1).
- **Edit** stays in the Details ⋮ for people arriving from Home.
- **Event editors (gig and rehearsal):**
  - an unchanged form closes at once;
  - with unsaved edits, × or Back asks **Discard changes?** with **Keep editing** or **Discard changes** (CL1).
- **Changing a proposed date:** the organizer answers it in the same edit (**Yes / Maybe / Can't / Answer later**; "Answer later" by default). Votes on unchanged dates are kept, and they're no longer asked to respond again (**RF-G1 fixed**, RF1).

**Physical-phone checks still open:**
- [ ] **NOTIFY-P1:** one lock-screen alert on Rich's locked Galaxy for "Fictional Fridays Practice: … changed". Tapping it opens that gig with Got it.
  - Needs the one-time OneSignal + Cloudflare setup in `staging/push-worker/README.md`.
- [ ] **PRACTICE-P1:** on the Galaxy:
  - real album art in the filled practice band;
  - the YouTube app opening from album art;
  - a lyrics link in Chrome, then Back to the same row.
- [ ] **PRACTICE-P2:** a second staging login (Dana) on another phone or browser receives the shared setlist and opens it.

## Band images, gig flyer, share and revise (ART-*, FLY-*, 2026-12-01)
**Release test:** "Rich opens his practice band, fills in its missing artwork with one action, makes a flyer he'd actually send, and sees exactly what a bandmate receives."
- Story **FS1** (`flyerstory.browser.test.mjs`) passes it end to end on two emulated Galaxy-sized phones (412×770).
- Samples, exported flyers and the tutorial footage are in `samples/flyerstory/`.

**ART: Fill practice band, now with artwork (staging only):**
- **ART-1 Artwork drawn in code** (`js/oot-practice-art.js`): no photos, fonts or artwork from anyone else, so it is cleared for the beta videos. Fill adds:
  - a transparent PNG logo (badge and the band name);
  - a wide 2.4:1 group photo (five players on a lit stage);
  - a venue photo, attached as approved artwork to a fictional venue, **The Lantern Room at Harbor & Vine**, 418 Marigold Street, Fairview;
  - two flyer backgrounds, **Neon night** and **Sunset**;
  - a portrait for each sample mate.
- **ART-2 Fill runs safely on a band that was already filled.** FS1 fills the band once on a build without the art, then runs Fill again on this build:
  - it adds only the 8 images and 3 portraits;
  - a third run adds nothing;
  - each image is recognised by its credit ("Practice sample · Group photo"), so the image pickers never show a duplicate thumbnail.
- **ART-3 Fill never overwrites Rich's changes:**
  - It sets the Home photo or logo only when the band has none.
  - Nothing existing is re-cropped: FS1 reframes the group photo, and Fill keeps that framing.
  - FS1 replaces the band photo with a WebP image, and Fill keeps it.
  - A sample mate who already has a portrait, or a venue that already has artwork, is left alone.

**ART: what each image entry point says saving will change:**

| Entry point | Who | Line at the top of the sheet | Proven in FS1 |
|---|---|---|---|
| Home → **Change photo** (Change band photo) | leaders | "Shows on everyone's Home in Fictional Fridays Practice. Saved flyers keep their own picture." | reframed (Fill photo, zoom 1.3); replaced with a **WebP** image. Home changes; both saved flyers don't |
| Mates ⋮ → **My portrait** | everyone | "Shows next to your name on Mates and in Chat in Fictional Fridays Practice." | Dana sets a **JPEG** once; Rich sees it on Mates and in the Chat list |
| Flyer → **Change image (this flyer)** | leaders | "Changes only this flyer (venue). Home and flyers you already saved keep their pictures." | picks Sunset; uploads a **transparent PNG** (kept as PNG with transparency); Home and the first flyer are unchanged |
| …→ Upload new artwork | leaders | "Saved with Fictional Fridays Practice's images for flyers." | an iPhone **HEIC** shows "This photo is in HEIC format, which the app can't read yet." with the iPhone steps; Save stays off |

- **ART-4 Fixed: the flyer's image picker was a list of grey text buttons** ("Artwork 1600×1200"). It now shows:
  - real thumbnails with names;
  - **This flyer** on the current image and **Home** on the band photo;
  - this flyer's image first, then the Home photo;
  - no portraits.

**FLY: a flyer from the gig to a bandmate's phone, then revised:**
- **FLY-1 Make it:**
  - Calendar → the gig → **Make flyer** opens with the band photo (the group photo).
  - The text is filled in: band, long date, "Show 8:00 PM", venue and address. The address comes from the saved venue.
  - Switching to **Venue artwork** uses the venue's approved photo with no warnings.
  - The phone preview, **Save flyer**, close and reopen all work. The reopened flyer reads "Saved flyer · approved by Rich", and **Open flyer** shows the exact saved export.
- **FLY-2 Send, then receive:**
  - Rich taps **Send flyer to Fictional Fridays Practice**.
  - On Home, Dana's phone shows the chat banner. She taps it: band chat opens on the flyer, captioned "📢 venue — Tuesday, January 12 · Show 8:00 PM" with a green **Current flyer · Tue, Jan 12** line. She taps the image and gets the same picture full screen (the same data as the saved export).
  - Fixed: a flyer message no longer shows the text-only **Share / Save** button, which shared the caption and not the picture. The full-screen view has the picture's own Share and Download.
- **FLY-3 The gig moves (12th → 19th):**
  - Save shows the review: "Flyer still shows the old **date**. After saving, update it from the gig's card: Update flyer."
  - The saved flyer is untouched (still the 12th).
  - The gig's card reads "⚠ Flyer still shows the old date — **Update flyer**".
  - Dana's chat copy turns amber: "The gig moved to Tue, Jan 19 — this flyer shows the old date."
  - Fixed: moving only the date also flagged the **address** as changed. The check compared the flyer with the gig's own (empty) address instead of the saved venue's, in the review, the card and the details. All three now use the venue the flyer was made from.
- **FLY-4 Version 2:**
  - Update flyer → **Needs review** → **Make a revised copy** ("Updated from the gig: date.") → **Save changes**.
  - The toast reads "New flyer version saved — version 1 is kept", and version 1 is archived.
  - **Send** posts "📢 Updated flyer (version 2) · venue — Tuesday, January 19 · Show 8:00 PM / This replaces the earlier flyer."
- **FLY-5 What happens to the earlier attachment.** Chat messages can't be edited, so the version-1 image stays in the thread exactly as it was sent (FS1 checks the bytes).
  - It is labelled grey: "Older flyer — replaced by version 2 (Tue, Jan 19) below".
  - The new one is labelled "Current flyer · Tue, Jan 19 · version 2".
  - Both have **Open gig**.
  - A copy someone already saved or forwarded outside the app keeps the old date.
  - Rich can remove his own earlier message with the chat's **Delete for everyone**. FS1 doesn't exercise that.
- **FLY-6 Design checks** (the phone export is 1080×1920):
  - **Text fits:** the long band and venue names fit on one line each (no overflow, photo or venue art).
  - **Readable sizes:** date 99 px (9% of the width, gold); show time 64 px; venue 57 px.
  - **Wide photo:** the wide group photo is cropped to the frame; drag and zoom choose what shows.
  - **Transparent logo:** shows with no box behind it on the dark and the sunset designs.
  - **Button order:** Save, then Open/Download, then Send, then Share to social.
  - **Fixed:** Save was 42 px tall; the flyer's buttons are now at least 46 px.
- **FLY-7 Fixed: Rich got a "New gig" banner for a gig he had just added himself.** The phone that adds an event now skips its own banner. Bandmates still get theirs.

**Open (who gets stuck, and how a fix would be proven):**
- **FLY-P1 Flyer × is 32 px, and Save sits below the text fields.** A leader on a small phone scrolls past six text fields to reach Save. Phone Back also closes the flyer.
  - *Proof:* a sticky Save/Send bar at the foot of the sheet; FS1 checks it stays visible at 412×770.
- **FLY-P2 Receiving apps tested: only this app's band chat** (emulated Chromium: banner → chat → full screen).
  - Not tested on a real phone: the Android share sheet from the full-screen view (Messages, WhatsApp, Instagram), **Download** into Gallery, and the PNG print file in a print app.
  - *Proof:* the Galaxy exercise below, then one real share each to Messages and Instagram Stories.
- **FLY-P3 The venue artwork design repeats the band name** (logo wordmark plus the text line). That is intentional for logos without words, but redundant with this wordmark logo.
  - *Proof:* a design option to hide the band-name line when the logo has text, judged on Rich's flyer.

### Galaxy exercise: flyer from gig to bandmate (about 5 minutes; staging, practice band)
1. Open **Fictional Fridays Practice** (or your practice band) → Home ⋮ → **Fill practice band**. Expect "… 8 images, 3 portraits" the first time, then all zeros.
2. Check that Home now shows the logo and the stage illustration, and that Mates shows a portrait on each sample mate.
3. Calendar → New gig at **The Lantern Room at Harbor & Vine**, next month, show 8 → open it → **Make flyer**. Tap **Venue artwork**, then **Save flyer** → **Open flyer**.
4. **Send flyer to …**. On the second staging login, tap the chat banner, then the flyer → Share → Messages (note what arrives).
5. Edit the gig to a week later → **Save and tell**. On the card, tap **Update flyer** → **Make a revised copy** → **Save changes** → **Send**.
6. On the second phone, check that the older flyer reads "replaced by version 2" and the new one "Current flyer".

## One app across seven tabs: shared controls, the setlist workflow, returns, Chat and Contacts (UI-*, SET-*, RET-*, CHAT-*, CT-*, 2026-12-01)
**Release test:** "A musician who learns how to edit a rehearsal already knows how to edit a song, a setlist, or a contact."
- Proven in the practice band by:
  - **CS0** (`consistency.browser.test.mjs`): a visual inventory, before and after, both roles, both themes, larger text;
  - **SF1** (`setlistflow.browser.test.mjs`): the setlist workflow with a finger;
  - **SR1** (`songreturn.browser.test.mjs`): returning from song links;
  - **CC1** (`chatcontacts.browser.test.mjs`): Chat, Contacts and an invitation.
- Before/after sheets are in `samples/consistency/compare-*.png`.

**UI: the shared controls** (code: `_ootBtn('primary'|'secondary'|'danger', …)`, `_ootCloseBtn()` and `OOT_ICON`, with CSS scoped to `body.oot-band-mode`, so r968 and the tab bar are unchanged)

| Action | Convention now | Was (on the d248000 Galaxy build) |
|---|---|---|
| Add / edit / save | One green primary: 48 px, system type, label wraps at larger text. **Add gig**, **Add rehearsal**, **Add contact**, **Create setlist**, **Save changes**, **Save order**; the main action of every sheet | Song editor 48 px; Add gig **34 px with 9 px text**; Save order a **38 px circle in the corner** with its label spilling out; Edit mate 48 px; Add contact a gold 34 px; New setlist "CREATE" in 9 px |
| ⋮ | One style: same glyph and colours, both themes. A **screen's ⋮** (in its header) is 48 px and opens a sheet. A **card's ⋮** is a 40 px circle whose touch area still reaches 48 px, and opens a pop-up beside it. A second tap, an outside tap or Back closes it; an open ⋮ turns gold. Items depend on role | 28, 30, 32, 34, 40 and 48 px, in five colours |
| Icons | ✎ Edit · ⇧ Share · 🗑 Delete · + Add · ≡ Reorder · × Close · ← Back, always with a word in menus | Delete setlist drawn as an SVG; Calendar ⋮ with no icons; ↕ for reorder |
| Close / Back / Delete | × closes the layer, and Back does the same for every sheet (Edit mate and New setlist stayed open). An unsaved reorder asks "Discard the new order?". Delete is red, ends in "…", and names the item | — |

- **UI-1 Fixed: the four reference editors now look the same.** Edit Song Links, Reorder setlist, Add gig and Edit mate each end in the same full-width green button.
  - The song editor's YouTube moved above Save changes (it's a link, not a second Save).
  - Reorder's Save order sits at the foot of the screen, above the tabs.
  - New setlist has one **Create setlist**: no second Cancel (× does that), and no Out of Time logo in a private band.
- **UI-2 Fixed: Song links ran each name into its explanation** ("LyricsOpen saved lyrics link").
- **UI-3 Exceptions, and why:**
  - **Home ⋮ is top left; each screen's ⋮ is top right.** Home's ⋮ is the whole-app menu (band, display, sign out), and moving it would rearrange the Home logo panel.
  - **Calendar's ⋮ opens a pop-up, not a sheet.** It has three items and opens beside the Month/Agenda switch; the item style and icons now match.
  - **Screen-level calls to action stay gold** (Invite a musician, Create my band, + Book a gig). They start something new. Green is reserved for committing or confirming inside an editor or sheet.
  - **Onboarding keeps the brand gold** (first-run screens before there is a band).
  - **r968 (Out of Time's own app) is unchanged**, by instruction.

**SET: the setlist workflow** (SF1 with a finger, via Chrome's touch input)
- **SET-1 Separate actions:** **Rename setlist** asks for the name. **Reorder songs** drags, then **Save order**. "Rename / Reorder" opened Reorder only.
- **SET-2 Fixed: the floating row.**
  - A tap on ≡, or a touch the phone cancels, now leaves no floating row and the list where it was.
  - The old touch drag had no `touchcancel`, so Android's cancelled touch left the row floating and the page locked.
  - Private bands now drag on pointer events. The row lifts only after a 6 px move, and the half of the row under the finger decides before or after.
- **SET-3 Fixed: the scroll jump.**
  - Picking up a song near the bottom of the list auto-scrolled it, even with the finger moving up.
  - The list now auto-scrolls only toward where the finger is heading.
- **SET-4 Unsaved order is protected:**
  - Dropping a song no longer saves on its own.
  - **Save order** saves it (toast "Setlist order saved"), and the order survives a reload.
  - × or Back asks "Discard the new order?".
- **SET-5 Set breaks:**
  - **Add set break** asks which song it follows and inserts a gold divider.
  - The divider has no number, album art or YouTube, and isn't counted ("12 songs").
  - It can be dragged later; breaks are named Set 2, Set 3 … in order.
  - The same order and breaks appear in the list, editor, chat text, .txt, .csv, .rtf, the stage export and Tonight.
- **SET-6 Shared to band chat:**
  - Dana opens it with **Open setlist** and sees the same songs and breaks in the same order (SF1 compares the two screens).
  - Back returns her to the chat thread (CC1).

**RET: song links and the CSV that failed in Gmail**
- **RET-1 Reproduced and fixed: YouTube from album art in Songs landed on Home.**
  - Android's YouTube return chain shows the app, hides it again a few seconds later (the in-between browser step), then shows it.
  - The app protected the restored screen for only about 1.8–5 s for Songs, against 12 s for Setlists, so a slow second swipe counted as "closing the app", which goes Home.
  - SR1's chain case fails on d248000 and passes now.
  - Resume and a cold start (Android closed the app) also come back to the same band, tab, search and song.
- **RET-2 Lyrics (Genius) is unchanged.** It came back to the song's menu in two swipes on the Galaxy. Its short window is deliberate, so that genuinely closing the app still goes Home.
- **RET-3 The CSV, traced up to Gmail:**
  - **Generate:** `_genCSVSetlist`, now in the Pay spreadsheet's format: UTF-8 mark, CRLF line ends, a final line break.
  - **Hand to the phone:** `navigator.share({ files: [File(…, 'text/csv;charset=utf-8')] })`, named `Fictional-Fridays-Practice-Practice_Set_A_Friday.csv`.
  - **Contents:** SF1 checks the bytes — 12 numbered songs, a `— SET 2 —` row, and the header row.
  - The sample is `samples/setlistflow/*.csv`.
  - **Not testable here:** Android's share sheet → Gmail compose → send → the recipient's Gmail downloading the attachment.
    - *Likely cause:* Gmail reads the shared file when the email is sent. If the app was closed or reloaded before then, the browser's temporary file is gone, and Gmail reports "download failed".
    - *Proof on the Galaxy:* (1) Share → **Files / Drive** (does the file arrive intact?); (2) Share → Gmail, and keep OOT open until Gmail says Sent; (3) open the email on another device.
- **RET-4 A band invitation is a link and a sentence, never a file** (CC1): "Rich invited you to join Fictional Fridays Practice." plus the link. It can't be confused with the CSV email.

**CHAT and CT**
- **CHAT-1 Fixed: sample mates were listed as "Not yet"** under who has read a band message. They're now listed separately: "Sample mates have no account and don't read chat".
- **CHAT-2 Fixed: a DM in a private band could never show as seen.** The recipient's id was read as a number.
- **CHAT-3 Reactions** from either person show on both phones (CC1).
- **CHAT-4 Fixed: Back from a setlist or gig opened from chat** returns to that chat thread.
- **CT-1 Contacts:**
  - New optional **Venue or company** and **Preferred contact method** (call / text / email) fields.
  - No migration: older contacts open and save as they are.
  - Shown on the card and in the .vcf (ORG, PREF).
  - Leaders: Add, Edit, Delete (named). Musicians: Add and Edit, no Delete.
  - Fixed: contact names and roles were inserted into the page unescaped.

**Open (who gets stuck; how a fix would be proven):**
- **SET-P1 In Reorder, the 🗑 on a row removes the song at once and redraws, which drops any unsaved moves.** A leader who reorders and then removes a song loses the reorder.
  - *Proof:* Remove keeps the drawn order; SF1 adds remove-after-drag.
- **SET-P2 A band snapshot arriving during an unsaved reorder (a bandmate edits the setlist) redraws the list.**
  - *Proof:* a two-phone test that edits during a reorder.
- **CHAT-P1 Photo and PDF attachments in Chat: a design and scope only (not built).**
  - **Today:** chat images are data URLs inside the message (a flyer works because it is small). Files need Cloud Storage, which needs the Blaze plan (billing), plus Storage rules that mirror band membership.
  - **Design:**
    - 📎 in the composer → Photo or File (PDF up to 10 MB);
    - upload to `bands/{b}/chat/{msgId}/{name}`, with Storage rules allowing only active members;
    - the message carries `{ path, name, size, mime }`; a thumbnail for images, a file chip for a PDF;
    - tapping opens the image full screen, or the PDF in the phone's viewer;
    - Delete for everyone removes the file;
    - a former member loses access with their membership.
  - **Scope:** about 2–3 days to build and test.
    - ~0.5 d: Blaze and Storage setup with Rich (billing decision: his);
    - 1 d: upload, rules and emulator tests;
    - 0.5 d: viewing and delete;
    - 0.5 d: two-phone tests and the Galaxy check.
  - **Needs Rich:** turning on billing, and a storage budget alert.

### Galaxy walkthrough (about 5 minutes; Fictional Fridays Practice)
1. Songs → search "e" → scroll to **Valerie** → tap its album art (YouTube) → swipe back however many times it takes. **Expect:** Songs, search "e", Valerie on screen.
2. Tap Valerie → **Lyrics** → back. **Expect:** Valerie's menu (as before).
3. Setlists → **Practice Set A** → ⋮ → **Rename setlist** → "Practice Set A · Friday" → Save.
4. ⋮ → **Reorder songs** → tap ≡ on Brown Eyed Girl and lift your finger. **Expect:** nothing moves or floats.
5. Hold ≡ on Brown Eyed Girl and drag it to second place → × → **Keep editing** → **Save order**.
6. ⋮ → **Add set break** → **After Mustang Sally**. **Expect:** a gold SET 2 line with no art.
7. ⋮ → Share Setlist → **Send to Fictional Fridays Practice chat**. On the second login: Chat → **Open setlist**, then compare the order and the SET 2 line, then phone Back. **Expect:** the chat thread.
8. Put any two editors side by side (Add gig and Edit mate). **Expect:** the same green button.
9. **Needs a physical phone:** steps 1 and 4 (a real finger and the YouTube app), and the Gmail CSV check in RET-3.

## Band images and a flyer in under a minute (IMG-*, FLY2-*, 2026-12-02)
**Acceptance test:** "Rich can make and send a good-looking flyer in under a minute without typing, recognize who received it, and send a corrected version without rebuilding the design."
- Story **FK1** (`flyerkit.browser.test.mjs`) proves it with two signed-in accounts in the practice band:
  - Calendar → gig → **Make flyer** → Photo → **Save flyer** → **Share flyer** → **Band chat**, typing nothing, in well under 60 s on the emulator (the test fails over 60 s);
  - Dana opens the exact saved image.
- Samples are in `samples/flyerkit/`:
  - `compare-layout-a-b.png`;
  - `compare-mates-chat.png`;
  - `compare-export-formats.png`;
  - `flyer-tutorial.mp4` (silent, ~28 s, Galaxy width).

**IMG: which image am I changing?**

| Image | Where | Save does | Proven |
|---|---|---|---|
| Band logo | Home logo editor (Mates ⋮ → Band logo) | Band branding and new flyers; transparency kept | LG1/LG2, FS1 (transparent PNG) |
| Band group photo | Home → **Change photo** | Everyone's Home and future flyers; saved posters keep theirs | HP1, FS1 (WebP), FK1 (Home unchanged by a flyer photo) |
| **My portrait** | **My card on Mates**: tap my photo, or ⋮ → ☺ **Change my portrait** | My face on my Mates card, the Chat list, beside my band-chat messages and in direct conversations | FK1: Dana's first upload and her replacement, both seen on Rich's phone |
| Photo on this flyer | Flyer → **Photo** | This poster only | FK1/FS1: Home, portraits and other flyers unchanged |

- **IMG-1 The portrait editor shows the real sizes:**
  - "Current portrait", or "No portrait yet: your initials show until you add one";
  - live previews at the **32 px Chat circle** and the **38 px Mates square**.
- **IMG-2 Initials until there is a photo** (Mates and Chat), on the musician's colour. Before, Mates showed a blank square.
- **IMG-3 The band conversation shows the band's logo** in the Chat list, not a generic drawing.
- **IMG-4 Permission (rules R15.6):**
  - a musician changes only their own portrait;
  - a leader can't change another musician's;
  - a leader may set a sample mate's (no account);
  - the menu offers exactly that.

**FLY2: poster first**
- **FLY2-1 Make flyer opens a finished poster** from the gig (band, long date, "Show 8:00 PM", venue, saved public address). **Save flyer** is on screen without scrolling (FK1: its bottom is at 761 of 770 px).
  - **Starting design:** Band spotlight if the band has a group photo, else Venue marquee if the venue has approved art, else Type-led.
- **FLY2-2 Layout decision: A.**
  - Layout A has visible **Style · Photo · Details**; layout B has one **Customize**. Both were captured on the same gig and artwork: first open, changing the photo, larger text and with the keyboard open (`compare-layout-a-b.png`).
  - B's poster is bigger (243×431 against A's 199×354 at 412×770). But A shows a first-time user what's editable and reaches each tool in one tap. Save is in reach in both, at larger text too, and Done stays reachable with the keyboard up (461 of 470).
  - B stays available behind `?flyerLayout=b` for Rich to try on the Galaxy.
- **FLY2-3 Three designs, shown as thumbnails of this gig:**
  - **Band spotlight:** group photo and band identity;
  - **Venue marquee:** "LIVE AT" and the venue's name in lights over its approved art, with editable band lettering;
  - **Type-led:** strong with no photo.
- **FLY2-4 Band lettering:**
  - **Hide the band-name line** when the logo already spells it;
  - an optional **catchphrase**, "Use it on future flyers" (saved as the band's tagline). Out of Time's default is "Where Rock & Roll Meets the Dance Floor".
- **FLY2-5 Details:**
  - every line is editable;
  - optional public **Doors**, **Cover**, **Tickets** and **Message**;
  - "Load-in, sound check, the booking contact and private notes never go on the flyer or its caption" (unit test BF-U6).
- **FLY2-6 Share flyer** (after Save, from the saved poster):
  - **Band chat**, **Other apps** (the phone's share sheet, with the caption), **Download**, **Copy caption**, and Post to social (marks a version as posted);
  - **Story 1080×1920, Feed 1080×1350, Print 2550×3300**, each previewed at its size.
- **FLY2-7 A wide six-person photo:**
  - Story (9:16) shows only part of the width when filled, so the end musicians are cut;
  - **Show the whole photo** keeps everyone in for that format, and Feed keeps its own framing (FK1).
- **FLY2-8 Preview against export:**
  - the editor preview matches the saved Story export (compared after an averaging downscale; side by side in `compare-export-formats.png`);
  - at chat size (the bubble is ~280 px wide), band name, date and venue stay above 11 px.
- **FLY2-9 Repeat booking: Use last flyer for this venue** (with a thumbnail):
  - style, photo, framing, hidden band line and catchphrase are kept;
  - date and show time come from the new gig;
  - last time's **Message "New Year's Eve", Doors, Cover "Free admission"** are listed **unticked** for review and are off the poster until ticked.
- **FLY2-10 Changed date:**
  - the gig's button reads **UPDATE FLYER**;
  - the editor shows "Date: Tuesday, January 12 → Tuesday, January 19"; **Use the new details** → **Save revised flyer** (the design is kept) → Share → Band chat;
  - Dana's chat marks the old copy "replaced by version 3 below" and the new one "Current flyer · Tue, Jan 19 · version 3";
  - an image someone downloaded or forwarded outside the app stays a static copy (said on the Share sheet).

**Verified in the app (emulated) vs. needs Rich's Galaxy:**
- **Verified:** everything above, with two signed-in accounts on emulated Galaxy-sized phones.
- **Needs the physical phone:**
  - choosing a portrait or photo from **Gallery** (the picker is fed files in tests);
  - **Other apps**: what WhatsApp, Messages and Instagram actually receive (image and caption);
  - receiving the exported image through another app;
  - real text scaling;
  - the keyboard (emulated as a 412×470 viewport).

**Open:**
- **FLY2-P1 The Style and Photo panels cover the lower part of the poster.** The poster's top stays visible and redraws live as you pick, but the date block is hidden until Done.
  - *Proof:* on the Galaxy, judge whether the shorter panel is enough or the poster should shrink above it.

### Galaxy exercise (about 5 minutes; Fictional Fridays Practice)
1. **Dana's login:** Mates → tap your photo → choose a picture from Gallery → Save. **On Rich's phone:** her face on Mates and beside her chat message.
2. **Rich:** Calendar → a gig → **Make flyer** → **Photo** → pick an image → **Done** → **Save flyer** → **Share flyer** → **Band chat**. Time it: under a minute, no typing.
3. **Share flyer → Other apps → Messages or WhatsApp.** Note what arrives: the image, and whether the caption came too.
4. Move the gig's date → open it → **UPDATE FLYER** → **Use the new details** → **Save revised flyer** → Share → Band chat. **On Dana's phone:** "Current flyer".
5. Book the same venue on another date → **Make flyer** → **Use last flyer for this venue** → tick what still applies → Save.

## Moving an established band from r968 (MIG-*, FLYST-*, 2026-12-02)

The full rehearsal is in [MIGRATION-R968.md](MIGRATION-R968.md). The proof is browser story MIG1–MIG7 and units MAP-U1–U4.
- **Data:** representative r968-format records, not production.
- **Shortcuts:** the records are written straight into a stand-in r968 emulator; r968's tap-a-name is set in storage; the identity map is read from memberships; the copy is an operator tool.

**Fixed in this slice:**
- **FLYST-1 The flyer button said MAKE FLYER after a flyer was saved** (Rich's Galaxy).
  - *Fix:* the label now comes from the saved flyer (Make / View / Update) on the Calendar day card and in Gig Details. It refreshes after Save and Close.
  - *Proof:* FS2, after Save, after leaving and returning, and after a reload. An unsaved draft stays Make.
- **FLYST-2 Right after the app opened, a gig with a saved flyer could read MAKE FLYER.** The lookup ran before the band was open, and a failed lookup fell back to Make.
  - *Fix:* the button shows a neutral **FLYER** until it knows, and retries.
  - *Proof:* MIG3 after a reload; FS2.
- **MIG-1 Read receipts made every copied message look edited in the new app,** so a rerun skipped linking them.
  - *Fix:* receipts don't count as edits and are merged on rerun.
  - *Proof:* MIG5 (Jim's message becomes his after Rich had read the chat).
- **MIG-2 r968's usage counters overwrote the owner's activity record in the new band.**
  - *Fix:* they are archived instead.
- **MIG-3 Musicians who haven't joined yet would show as "Sample · no account".**
  - *Fix:* they show **From r968 · not joined yet**.
  - *Proof:* MIG3 (Mates).
- **MIG-4 A leader could Remove a not-yet-joined r968 musician,** deleting the name their history shows. The rules allow a no-account entry only to be deleted.
  - *Fix:* the menu shows "Not joined yet" instead of Remove.
  - *Open:* how to retire a musician who left before the switch (decision for Rich, MIGRATION §3).

**Open (decisions or real data):**
- **MIG-5 Linking each r968 musician to their account.** Who gets stuck: every musician whose history should be theirs. Options A, B and C are in MIGRATION §3; A is built.
  - *Proof:* MIG5 on the real roster.
- **MIG-6 r968 features with no screen:** announcements, song votes, important dates, open proposals and member contact details are archived, not shown. Who gets stuck: anyone looking for an open rehearsal vote or a song suggestion after the switch.
  - *Proof:* Rich's decision per feature; close open proposals before the cutover.
- **MIG-7 A real snapshot.** Counts, sizes and odd records in production are unknown.
  - *Proof:* a rehearsal on Rich's read-only export with MIG2's checks, plus the familiar gig side by side.
- **MIG-8 The Search box on Songs is remembered across a reload.** After a reload, an empty band said "No songs match your search" instead of the empty-band help (seen in MIG6). Who gets stuck: a musician who searched once and reopens the app.
  - *Proof:* reload with a search typed → the search is cleared, or the empty help shows.
- **MIG-9 Pay "Your share" in r968 is whole dollars;** the new app shows cents. It is the same money; tell the band.

### Galaxy walkthrough (about 5 minutes)
The migrated rehearsal band lives in local emulators, so the phone checks are the flyer fix on staging and the r968 side of the familiar gig.
1. **Staging, practice band:** Calendar → a gig → **MAKE FLYER** → **Save flyer** → ×. The gig now reads **VIEW FLYER** in Gig Details. Back out to the day card: also **VIEW FLYER**.
2. Leave the app (Home on the phone), reopen it, and open the same day: it may say **FLYER** for a moment, then **VIEW FLYER** — never MAKE FLYER. **View flyer** opens the poster, with **Share flyer**.
3. Move that gig's date → its button reads **UPDATE FLYER**. Open a different gig, tap Make flyer, then × without saving: it still reads **MAKE FLYER**.
4. **Production r968 (read-only look):** open a familiar gig you've played. Note its Calendar card, its setlist (count any typed break lines) and Pay → its payout and your cut. Compare with `samples/migration/compare-*.png` to see where those will appear after the switch.
5. Mates in the practice band: a sample mate still reads "Sample · no account" (r968 stand-ins only appear in a migrated band).

## Outside-band beta and Out of Time's history (BETA-*, FLYST-3, PAY-*, MIG-10+, 2026-12-02)

**Fixed in this slice:**
- **FLYST-3 A brand-new flyer read Update flyer** (Rich's Galaxy, `aeabe08`, "Second test gig"). The app compared the address printed on the poster with the gig's.
  - *Fix:* flyers record what the gig and venue said at save (`source`), apart from what was printed. Older flyers count only a new date, then record their source on first open.
  - *Proof:* FS3 — typed address and note → View after Save, after reopening and after reload, on both screens; a real address change → Update → revise keeps the note → View; an old-format flyer → View, then a later change → Update. FS3 fails on `aeabe08`.
- **PAY-1 Old payouts changed when the roster did.** r968 divides every payout across today's roster.
  - *Fix:* the move stores each payout's split as r968 showed it.
  - *Proof:* MIG5b — Amy removed and Jim renamed: Harbor Days still shows $135.42 for Rich, and Amy's cut appears as a former member's. A new payout splits across today's five.
- **PAY-2 A split that can't be established is shown honestly:** net only, "⚠ split not on record", and the reason on tap. The causes are missing amounts, or a date before the roster Rich confirms.
  - *Proof:* MIG3 (Spring Fling, Benefit Night), MAP-U5, MONEY-U5.
- **PAY-3 Who got what.** Tap a payout to see each cut and its basis (kept from r968, today's roster, or not on record), with former members listed.
- **MIG-10 Musicians' phone and email were archived where nobody could see them.**
  - *Fix:* they are now on Mates. Bandmates and leaders read them; guests, removed members and other bands can't. Each musician edits their own via ⋮ → **My phone & email**.
  - *Proof:* R18.1–2, MIG5 (Jim sees Rachel's).
- **MIG-11 Important dates were archived.**
  - *Fix:* they are now the band's, on the Calendar as in r968. Musicians add them (+ → **Important date**); leaders remove them.
  - *Proof:* R18.3, MIG5 (the photo shoot on its day).
- **MIG-12 The r968 archive's access is verified:** no app user can read or write it, not even the owner.
  - *Proof:* R18.4.
- **BETA-1 A musician had no way to open the band's flyer from the gig.**
  - *Fix:* a **VIEW FLYER** pill appears once a flyer is saved. It opens the poster with Share, never Make, Update or Edit. If the gig has changed, a line says a bandleader can update it.
  - *Proof:* BETA1.
- **BETA-2 Right after joining, Home showed the band's internal id** ("harbor-street-band-8kjn") until its name loaded.
  - *Fix:* the name from the invitation or band list is shown instead.
  - *Proof:* BETA1 footage.
- **BETA-3 Tapping Invite right after creating a band could say "Only the bandleader can invite"** while the role was still loading.
  - *Fix:* it waits for the role.
  - *Proof:* BETA1 under video recording.
- **RET-5 Closing a song's links (×) didn't cancel the pending return-from-YouTube reopen,** so the sheet could come back.
  - *Proof:* MIG5b (after a reload).

**Open:**
- **MIG-13 Who sees a musician's address and birthday.** They follow phone and email today: bandmates yes, guests no. Rich may want the address leaders-only.
  - *Proof:* a rules change plus R18.
- **BETA-4 An outside band's real phones.** Gallery photos, Share to other apps, the iPhone Home-screen sign-in.
  - *Proof:* their feedback (BETA-OUTSIDE-BAND.md, "What to ask them").
- **MIG-14 The export from production** is Rich's to run (EXPORT-R968.md). The offline rehearsal (`rehearse-offline.mjs`) checks it and serves the band beside the original r968.
- **BETA-5 For a moment after creating a band, Home told the new owner "Your band photo will appear here once the bandleader adds one"** (their role hadn't loaded). This surfaced in the full suite once Home started showing the band's name sooner.
  - *Fix:* while the role is unknown, the photo panel stays neutral. The app marks the page when the role is known, and the test helpers wait for that, as a person would see Home settle.
  - *Proof:* HP1, BF1–2, CE1, HB6, PC1 in the full suite.

## Agenda: one Filter button, Share in Calendar ⋮, one set of icons (AGF-*, 2026-12-02)

**Done (approved layout and colors kept):**
- **AGF-1 One Filter button.** It replaces the row of type pills and sits right above the list, beside Upcoming / Past and + Event.
  - Its label reads **Filter** (all types), one type's name (**Rehearsals**), **Gigs + Rehearsals** when two names fit, otherwise **2 event types**, or **N event types** (categories, not events).
  - The funnel stays in place and the outline turns gold while filtering.
  - At larger text the button runs full width on its own line directly above the list, so the label still fits.
- **AGF-2 The bottom panel.**
  - A checkbox for each of Gigs, Rehearsals, Unavailable, Important dates and Personal.
  - **Show events** applies the selection. It is disabled, with a hint, when nothing is ticked.
  - **Show all types** resets. **×** or Back leaves the selection as it was.
- **AGF-3 Share band schedule** lives only in Calendar ⋮; the standalone button is gone. A filtered share previews just the selected band events and never includes personal appointments.
- **AGF-4 Icons.** A ticket for gigs and a microphone for rehearsals in Month, Agenda, day details, the key and the new-event sheet; the personal icon stays lavender. The key now reads Unavailable and Important date. r968 keeps its guitar and drum.
- **Proof:** AG1 — Gigs + Rehearsals together (both kinds, one button, the last event reachable); open an event, then Back keeps the selection and the scroll; × and Back dismiss; the filtered share; icons in all four places; larger text. SH1, CV, HW1 and PC1 were updated to use the panel and ⋮.
- **Shortcuts:** the 20-event schedule is written directly; larger text is emulated as a narrower viewport.

**Galaxy acceptance check (about 3 minutes, practice band):**
1. Calendar → **Agenda** → **Filter** → tick only **Gigs** and **Rehearsals** → **Show events**. Both kinds appear and the button reads **Gigs + Rehearsals** with a gold outline. Scroll to the end: the last event is fully visible.
2. Scroll part-way, open an event, press **Back**. The same selection and the same place in the list.
3. Phone Settings → Display → **Font size** a few steps larger → back to Agenda. The label still reads in full, on its own line right above the list if needed.
4. **⋮ → Share band schedule.** The preview lists only the selected gigs and rehearsals, no personal appointments.

## Original-band upgrade first; Songs, Calendar and setlists alongside (MIG-15+, SONG-*, CALM-*, 2026-12-02)

**Rich's next action:** the read-only export (EXPORT-R968.md, steps 1–7, about 20 minutes).
- `verify-export.mjs` checks it worked without showing its contents (EXP-U3).
- Every result below used **representative records**. None used an actual offline export yet.

**Fixed or built:**
- **MIG-15 Open r968 rehearsal votes** now move as the band's proposals, with each member's yes/maybe/no, the proposer and the notes (focus, songs). Reminders resume 10 hours after the move. Closed ones are archived.
  - *Proof:* MAP-U6; MIG3 (Rich sees "Extra rehearsal", open; the canceled one isn't listed).
- **MIG-16 Former members** (not on r968's built-in six) move as "left the band": their messages keep their name, and they're not in pay splits or votes. A sender with no member record shows as "Former member N" and is reported for Rich to name.
  - *Proof:* MAP-U6; MIG3 (Lee's message under Lee's name).
- **MIG-17 Older flyers:** a past gig's r968 flyer reads VIEW FLYER on its day card.
  - *Proof:* MIG3.
- **SONG-1 The approved Songs workflow** (private bands):
  - the title opens Song details; the album art plays YouTube;
  - Song details leads with the band's key, BPM, lead vocal and length; ▶ the exact practice recording (or "No practice recording yet"); ♪ Lyrics;
  - band notes and my notes stay separate;
  - ＋ Add to setlist…: the next gig's setlist first; songs already in a setlist are marked;
  - ＋ Add to rehearsal…: upcoming rehearsals, with an optional cue for that rehearsal;
  - Setlists (expanded and editor) and a rehearsal's Songs open the same Song details. Back closes it and leaves that place exactly as it was.
  - *Proof:* BAND1; SR1 (Lyrics from Song details, back to the same search and row).
- **SONG-2 The rehearsal cue:** a rehearsal's Songs show each song (tap for Song details) and its cue, e.g. "Cue: Work on the ending", to every musician.
  - *Proof:* BAND1 (Dana).
- **CALM-1 Calendar ⋮** has one Rehearsal proposals entry (**+ New proposal** inside, for those who can propose) and one Share band schedule.
  - *Proof:* RF1, RM1, IX1.
- **CALM-2 Share band schedule follows where you are.**
  - From Month, it starts with the month on screen (its band dates, earlier days included).
  - From Agenda, it follows the Filter.
  - Never personal appointments.
  - *Proof:* AG1.
- **SET-P1 / SET-P2 (closed):** an unsaved reorder survives removing a song (🗑, now labelled for screen readers) and a bandmate's edit arriving. Their new song goes at the end; Save order saves what you see.
  - *Proof:* BAND1 (two phones).
- **SONG-3 The rehearsal's song names** are 16 px tap targets.

**Decisions for Rich** (MIGRATION §10):
- announcements and song votes: retire, or rebuild for private bands;
- whether members' addresses and birthdays should be leaders-only.

### Galaxy walkthrough (about 5 minutes, practice band on staging)
1. **Songs** → tap a song's **title**: Song details shows key, BPM, lead vocal and length, plus Practice recording and Lyrics. Tap its **album art** in the list: YouTube.
2. Song details → **＋ Add to rehearsal…** → type a cue → pick a rehearsal. Then **＋ Add to setlist…** → pick the gig's setlist. Press Back: the Songs list is where you left it.
3. **Calendar** → the rehearsal → Rehearsal Details: the song with its **Cue**. Tap the song: Song details. Back: still on the rehearsal.
4. **Calendar ⋮**: **Rehearsal proposals** (with **+ New proposal** inside) and **Share band schedule**. From Month, the share starts with this month.
5. **Setlists** → the gig's setlist ⋮ → **Reorder songs** → drag one, then 🗑 another. Your order stays. **Save order**.

## Upgrade at the familiar address (2026-12-03) — UPGRADE-R968.md

**Proof:** `upgrade.browser.test.mjs` UPG1–UPG11, rules R19–R20, unit LINK-U1 and MAP-U7.

- **UPG-1 Returning musician, first open after the upgrade.** "Welcome back, <first name>" comes from the name they tapped in r968, and it grants nothing.
  - No band records are shown, no Out of Time collection is read, and the old number is not used as an identity.
  - *Proof:* UPG2.
- **UPG-2 No second Out of Time.** A returning musician who signs in before opening their link sees "Now open your invitation link". Only "I'm the bandleader — create our band" starts a band.
  - *Proof:* UPG2 (Rich).
- **UPG-3 Invite → "Are you …?" → owner confirms.**
  - One claim per r968 musician. Former members can't be claimed.
  - The owner's view flags an invitation used twice, names that differ, and one account claiming two musicians.
  - *Proof:* UPG3, UPG5, R19, LINK-U1.
- **UPG-4 A mistaken or unconfirmed claim exposes nothing.**
  - DMs and notes stay under `r968-<n>` until the owner confirms and the copy reruns with `--identity-from-band`.
  - Only confirmed links of active members are used.
  - *Proof:* R19.4, UPG3, UPG4.
- **UPG-5 Saved preferences.** Light mode carries over (UPG3). Tab order and other local settings are not checked.
  - **Open:** who gets stuck — anyone who rearranged tabs in r968. Proof would be a UPG step that arranges tabs in r968 and checks them after.
- **UPG-6 Stale page after publishing.** Not reproduced in Chromium (0 reloads), but GitHub Pages caches for 10 minutes.
  - **Open:** version query strings on script and style tags at publish time.
  - Who gets stuck: a phone that opens the address within 10 minutes of the publish could run a new page with an old script.
  - Proof: serve old scripts with max-age and check the new page loads its own.
- **SUG-1 Song suggestions & votes** (private bands): suggest with a recording, vote yes/no (two at once), the leader accepts once (two devices at once → one song), then Add to rehearsal with a cue. r968 suggestions keep their author and votes.
  - *Proof:* UPG8, R20.1–R20.3, MAP-U7.
  - **Open:** a vote cast in the new app before a musician is linked stays under their stand-in id if the band changed that suggestion (the copy leaves changed documents alone).
- **ANN-1 Announcements on Home** (the original place), with the author. × hides it for you; Home ⋮ → Announcements finds it again. Leaders post and take down.
  - r968's recent one comes across with its dismissals; older ones are never shown as new.
  - *Proof:* UPG9, R20.4, MAP-U7.
  - The chat-pinned alternative stays a page setting for comparison only.
- **REC-1 Recovery after new work.**
  - `recover-r968.mjs report|apply` lists what goes back, the conflicts Rich must decide, what is lost, late r968 edits, and payouts.
  - It writes only to demo-* copies. Reopened r968 shows the band's work.
  - *Proof:* UPG10.
  - **Open:** private song notes and reactions written in the new app don't go back automatically (listed in the report).
- **STORY-1 One upgraded-band story:** the familiar gig → its saved flyer (View) → setlist → Song details → rehearsal cue → Zach sees it → the Harbor Days split.
  - *Proof:* UPG11.
  - Also covered: the Dec 10 flyer regression (FS3), Month vs Agenda share (AG1), personal-event privacy (PRIV/AV tests), and Back (BACK, BAND1).

## Rich's Galaxy findings on staging b32704c (2026-12-03)

- **MATES-1 The invite panel is a first-time setup aid.**
  - "Invite your first bandmate" (with **Dismiss**) shows only while no other musician is in the band.
  - Once a real bandmate joins, or the band came from r968 with its roster, or the leader dismisses it, Mates opens on the roster.
  - **Mates ⋮ → Invite a musician** is always there for owners and admins; musicians see neither.
  - **Mates ⋮ → Musicians from the original app** is there for a migrated band.
  - Dismissal is remembered per band on that phone (local storage). Another phone shows the panel again until a bandmate joins.
  - Help text that pointed to the old panel now says Mates ⋮.
  - *Proof:*
    - FS1: first session (panel), then the musician (no panel, no Invite in ⋮);
    - OB: Dex;
    - CL: one Invite in ⋮;
    - UPG6: a new band gets the panel, with no r968 entry;
    - UPG3: migrated band, reached via Mates ⋮.
- **SONG-YT-1 Song details' YouTube is a compact red play icon beside the title** (48 × 48 tap area, nothing covering it). It replaces the bottom pill.
  - It passes the same return as Practice recording and Lyrics.
  - The album-art shortcut is unchanged.
  - *Proof:* SR2, with each case run after a resume and after Android closed the app (a reload):
    - Songs search → title → YouTube → back on the same song's details → Back → the same search and row;
    - the same from a setlist (Back → the same expanded setlist);
    - the same from a rehearsal (Back → the same rehearsal's details).
  - **Fixed while proving it:**
    1. After a reload, an early page-show restored Setlists before the band was open. That broke the band's listeners, so no songs loaded and Song details never returned. The return now waits for the band.
    2. One failing Setlists redraw no longer stops Song details from returning.
    3. A rehearsal's details are reopened before the song's.
  - **Emulated results (Chromium, Galaxy-width viewport):** all six cases pass.
  - **Physical Galaxy retest:** not done (needs Rich's phone).
- **SUG-3 Suggest a song starts from the recording.** The first field is "Search YouTube or paste a link".
  - **Paste:** a pasted link is read without a key (YouTube's public oEmbed): title, channel, thumbnail. This covers watch links, youtu.be share links with `?si=`, mobile links and shorts.
  - **Search:** in-app search uses the official YouTube Data API. It only needs a key (`window.OOT_YT_SEARCH_KEY`), set at deploy.
  - **One preview for both paths, then editable fields:**
    - Song;
    - Artist — offered only when the title names them or it's the artist's Topic channel; otherwise "Who recorded it? (uploaded by …)";
    - Version (Live, Acoustic, Radio Edit…, kept with the recording);
    - Why this song?
  - **What the musician typed is never overwritten,** and a bandmate's vote redrawing the list keeps the form.
  - **Same video already suggested** → "Already suggested by Dana · View suggestion and vote". No second copy.
  - **Accepted** → the song's Practice recording is that exact video.
  - **Fallbacks:** without a key, out of quota, or when a video's details can't be read, the form says so and manual entry still suggests.
  - *Proof:*
    - SUG2 (a live cover pasted as a Galaxy youtu.be link; an official release found by search; the same video; quota; an unreadable link; accept → Practice recording);
    - SUG-U3–U5;
    - R20 (new fields).
  - **Needs Rich:** a YouTube Data API key restricted to the app's address. The free quota is 10,000 units a day; a search costs 100, so about 100 searches a day. Paste works without it.

## Chat, sharing and band branding (2026-12-03)

**Proof:** `chatshare.browser.test.mjs` CS1, unit CS-U1–U3.

- **CHAT-S1 Search chats** (Chat list → 🔍 Search chats, or a conversation's ⋮).
  - **What it searches:** every message in the band chat and the musician's own direct threads — only what the rules let them read. It is not limited to the 100 a conversation loads.
  - **Matching:** every word, in any order; accents and curly quotes don't matter.
  - **Results:** newest first, each with sender, conversation and date, and the match highlighted.
  - **Opening a result:** it opens in its conversation, scrolled to and highlighted. An older message opens with the messages around it and "Back to the conversation".
  - *Proof:* CS1: Dana finds the shared setlist; Sam can't find Rich and Dana's direct message; an older message after 110 newer ones opens in context.
  - **Fixed while proving it:** search reused messages loaded up to a minute earlier. It now reloads each time it's opened.
- **CHAT-S2 Shared items:** setlists, flyers, links and other shares from the band chat and your direct messages, each with Open setlist / Open gig / Open link. Back returns to the conversation.
  - *Proof:* CS1.
- **CHAT-S3 View member:** a direct conversation's ⋮ (or a tap on the name or photo) opens Mates with that musician's card open.
  - Their ⋮ offers only what the viewer may do: a musician sees no leader tools on Rich's card; Rich gets Change role and Remove on Dana's.
  - Back returns to the conversation.
  - *Proof:* CS1.
- **BRAND-1 The active band's small logo on the six tab headers** (Calendar, Songs, Setlists, Chat, Mates, Pay), or its initials while it has none.
  - It follows a band switch and is never Out of Time's logo in another band.
  - *Proof:* CS1 (practice band logo → "Night Owls" initials → back).
  - **Fixed while proving it:** the logo was forced visible, so another tab's logo showed through a conversation and covered its back button.
- **SHARE-1 One share preview for Share Library, Share All Setlists and a setlist's Share Setlist.**
  - **The scope comes first:**
    - "SHARE ALL 3 SETLISTS" lists them by name;
    - "SHARE ONE SETLIST · Only this setlist: … Not the others.";
    - "Share just one setlist instead…".
  - **The message text itself is shown** and is what gets sent. It uses the band's name; it used to say "OUT OF TIME" in other bands.
  - **Send as a message:**
    - Text message (`sms:` with the text);
    - Email (`mailto:` with subject and body);
    - Other apps… (the phone's share menu with text, not a file);
    - Copy text.
  - **In the band app:** Send to the band chat, or to a member.
  - **A file, for a spreadsheet, document or printout:** CSV (and RTF for one setlist) or a text file.
  - *Proof:* CS1 (Rich's two paths: Share Library → Email and Share All Setlists → Text message); SF1, PRAC, CH, MW, OB updated to the preview.
- **Receiving apps that need Rich's Galaxy** (a test browser has no Messages, Gmail or other installed apps):
  - Samsung Messages and Google Messages: a long setlist or library in one SMS body. Android may split it or turn it into an MMS.
  - Gmail and Samsung Email: a long `mailto:` body. Some mail apps cut very long ones.
  - WhatsApp, Signal and Facebook Messenger through "Other apps…" (text share).
  - Opening a `.csv` in Google Sheets and an `.rtf` in Word or Docs from Gmail.
  - "Copy text": clipboard permission on Samsung Internet if the app is opened in it rather than Chrome.

## Real export: r968's band-photo preference in `members` (2026-12-03)
- **MIG-PREF-1 The legacy `bandImagePref` document is not a musician.**
  - **The real export:** six numbered `members` records, plus one document named after a musician whose only field is `bandImagePref`.
  - **Where it comes from:** r968's `saveBandImagePref` → `saveMember(myName, …)`. r968's members listener never reads it back.
  - **Who got stuck:** Rich's verification. Its only FAIL was "members: each has its r968 number", because the document was counted as a seventh musician.
  - **Fix:** `migration/members-r968.mjs` sorts the documents into musicians (numbered), preferences (only known r968 preference fields) and malformed (anything else). It is used by:
    - **the verifier:** the preference gets its own PASS line with its owner's number, or "owner unclear — kept for review";
    - **the copy:** the preference goes to `r968Archive/memberPrefs__…` with `ownerR968Id` (only when exactly one musician has exactly that name), never a musician. This avoided a collision with the musician's own `members__<name>` archive document;
    - **the rehearsal:** its roster is musicians only.
  - Malformed documents still FAIL, and are archived and reported.
  - *Proof:* EXP-U9 (verifier: owned, unclear, malformed and empty documents; no names printed); EXP-U10 (copy: no seventh musician, archive with owner or for review, duplicate names not linked, no two writes to one path); REH-P1 (the offline rehearsal on a fictional export of the same shape: every check passes).
  - **Verified on Rich's real export (`835e194` / `c5333e9`):** the verification passed, the offline rehearsal reported `Problems: 0`, and his old gigs show under Calendar → Agenda → Past (the latest gig in the export is October 21, 2026, so Upcoming is empty). ✅

## Switching away and back keeps your place (2026-12-03)
- **KEEP-1 Coming back picks up exactly where you left off.**
  - **Rich's report:** in Windows desktop Chrome, at Calendar → Agenda → Past, the Snipping Tool (or Print Screen, then coming back) sent the app to Home.
  - **Cause:** a lifecycle rule inherited from the original app treated every blur or hide as leaving the app and forced Home. Calendar also closed an open gig on hide and redrew itself on every return.
  - **Now, in the band app:** a screenshot tool, Alt+Tab, another browser tab or another phone app leaves the screen as it was:
    - the same tab;
    - Agenda with Past still selected;
    - the same gig in view;
    - an open gig still open.
  - Home is redrawn on return only when Home is the screen showing, so a countdown or "Tonight" is current after midnight. Calendar still redraws on a new day.
  - **Unchanged:**
    - a fresh launch (address, bookmark, home-screen icon) opens on Home;
    - external links (YouTube, lyrics, practice recording) and sharing still come back to where they were opened, including after Android closes the app;
    - the original app (r968) keeps its own Home-on-return rule.
  - *Proof:* KP1 (desktop 1280 × 800: focus lost, a few seconds away, another tab, a minute away, an open gig; a fresh launch → Home); HB4 updated (switching away and back keeps Songs); SR1, SR2, HB, PRAC, CS1 and the midnight check in HT still pass.
  - **Not touched:** the Home photo's "Show whole image" layout (the stretched area below the photo, as in the original desktop view), per Rich.
  - **Verified by Rich on his Windows desktop (`c5333e9`, offline rehearsal on his real export):** Snipping Tool kept his place. ✅

## Switch-over tools, Step 1 (2026-12-03) — production/SWITCHOVER.md, RELEASE-PLAN.md
Built and rehearsed on local emulators only; nothing deployed, production not read. The order is Rich's: announce the freeze → **lock r968** → final export → verify → dry-run the copy → confirm → live copy → publish.
- **SWO-1 Lock before the final export.** ✅ `production/firestore.r968-locked.rules` makes r968's 21 collections read-only (band rules unchanged). *Proof:* SW1 — after the lock an r968 phone (no sign-in) can read but can't add or change a message, event, setlist, payout or member; nothing reached r968; the export taken afterwards holds every message up to the freeze. SW-U3 — both rules files are the tested band rules word for word plus r968's collections, and are up to date.
- **SWO-2 Live copy: dry run by default, confirmation before writing, project named, repeat-safe, audited.** ✅ `live-copy.mjs` + `live-db.mjs`. *Proof:* SW1 — the dry run writes nothing and reports `LOCAL EMULATOR (test) demo-oot-workspace`, the band, its owner and a fingerprint; `--apply` without the typed project/band is refused (exit 2); a stale fingerprint is refused and writes nothing; with both it writes; the rerun shows 0 new / 0 updated / 0 removed and changes nothing; a gig moved in the app is a conflict and stays moved; the copy never changes r968. SW-U1/SW-U2/SW2 — refusals without a key, with an emulator half-set, for a demo project, for a manifest or report inside the repo, or for a file that isn't an r968 export.
- **SWO-3 Live recovery report.** ✅ `recover-r968.mjs` live path. *Proof:* SW1 — the report names the project and a back-port fingerprint, writes nothing to r968, refuses a report folder inside the repo; `apply` needs `--confirm` and the current fingerprint; with both, the moved gig goes back to r968; the open rules let r968 phones write again.
- **SWO-4 Publish step.** ✅ `production/build-live.mjs`. *Proof:* SW-U4 — the live config, OneSignal and the push worker are kept; the sign-in library and `OOT_ACCOUNTS = true` are added; all 33 local script/style links carry `?v=<commit>`; removing exactly those changes gives back `index.html`. PUB1 — the built page (emulator build), r968 locked: every local file loads with this build's version; an r968 phone sees "Welcome back, Zach" and none of r968's chat; a new bandleader signs up and creates a band.
- **Shortcuts a customer can't take (named in each test):** `OOT_LIVE_TOOL_TEST=1` lets the live tools use the local emulator with no key; r968's data and the band "Out of Time" are SEEDED; the band edit is written with the Admin SDK; the publish test uses an `--emulators` build, answers the Firebase SDK from disk, and SEEDS the r968 phone's saved name.
- **Open — who gets stuck, and how a fix would be proven:**
  - **SWO-5 Today's live rules aren't in the repo.** The generated "open" rules may differ from what production runs. *Stuck:* Rich on rollback, if something relied on a rule we don't know about. *Mitigation in SWITCHOVER.md:* save the console rules before deploying anything; rollback pastes them back. *Proof:* Rich compares the saved rules with `firestore.r968-open.rules` before step 3 of "Before the day".
  - **SWO-6 A message typed on r968 during the freeze is rejected.** r968 is unchanged, so it may show the message briefly before it fails (offline cache). *Stuck:* a musician who missed the announcement. *Mitigation:* step 1 (tell the band). *Proof:* Rich, on a phone after step 2: send a chat message; it must not appear on a second phone.
  - **SWO-7 Publishing is a manual copy of `production/dist/` to the Pages branch.** A stale extra file can't break the page (every local link is versioned), but the copy must replace `index.html`. *Proof:* after step 8, the page's `<meta name="oot-build">` (View source) equals the commit `build-live.mjs` printed.
  - **SWO-8 Firestore indexes.** `firebase.open.json` deploys `firestore.indexes.json` (the band app's queries). If production already has other indexes, the CLI asks before deleting any; answer No. *Proof:* the deploy output lists no deletions.
  - **SWO-9 Not rehearsed with real data.** SW1 runs on the fictional r968 band. *Proof:* Rich's offline rehearsal on the real export with this commit shows `Problems: 0` (RELEASE-PLAN §5 step 4).

## Rich's Galaxy: Suggest a song search box too narrow (staging `0b11bc6`, 2026-12-03)
- **SUG-6 The search box was squeezed to a sliver; Find took the row.** ✅
  - **Rich's report:** Songs → Song suggestions, Android Chrome portrait. Find filled almost the whole row; the box to its left was a tiny square, so a typed search couldn't be seen. Song and Artist filled in + Find → "Type a song to search for, or paste a YouTube link." A pasted youtu.be link worked (preview, song and artist filled in).
  - **Cause:** Find used the shared button style, which is `width:100%`; in the row that made it claim the full width and the box shrank to 26 px (reproduced at 360 px: box 26, Find 294).
  - **Now:**
    - the box has a visible label, "SEARCH YOUTUBE OR PASTE A LINK", and an example ("e.g. Now The Plimsouls");
    - it keeps most of the row; on the narrowest phones Find wraps below it at full width;
    - with the box empty, Find searches for Song + Artist and shows that search in the box;
    - the empty message names all three ways.
  - *Proof:* SUG3 at 360, 384 and 320 px (touch, real typing): the box is labelled and has most of the row, the whole query is visible; typing "Now The Plimsouls" + Find sends that search; Song "Now" + Artist "The Plimsouls" + Find sends the same search and keeps what was typed after a result is picked; a youtu.be link (`?si=`) fills Song and Artist. SUG3 fails on the old layout (box 26 px). SUG4: with no key, typing a song says search isn't set up and sends nothing; a link still works.
  - **Shortcut:** YouTube's answers are fixtures; the search key is injected as a deploy with a key would set it.
- **SUG-7 Staging returns no YouTube search results.** No build has ever set a search key (`window.OOT_YT_SEARCH_KEY`), so on staging typing a song can only say "Search isn't set up yet". *Who gets stuck:* anyone suggesting a song by title on staging or, later, production. *Now:* an optional, gitignored `staging/youtube.json` / `production/youtube.json` puts a key in the build (steps in staging/README.md: YouTube Data API v3, a key restricted to the site and that API; about 100 searches a day free). *Proof:* Rich adds a key, redeploys staging, and on the Galaxy typing "Now The Plimsouls" + Find shows results.
- **SUG-8 Staging `0b11bc6` also serves the `production/` helper files** (rules, build scripts, indexes; no keys or band data): the staging build copied every top-level folder it didn't know. Fixed: the staging build skips `production/`; the next staging deploy removes them. *Proof:* `staging/dist` has no `production` folder (checked after the build).

## Flyers ready for launch: logo handling and three looks for December 7 (2026-12-04)
Samples: `samples/flyer-looks/` (contact sheets `sheet-story-three-looks.jpg`, `sheet-feed-three-looks.jpg`, `sheet-letter-three-looks.jpg`, `sheet-logos.jpg`, `sheet-before-after.jpg`), made by `workspace-proof/samples-tools/flyer-looks.mjs`. Same gig facts on every sample: Out of Time, Monday, December 7, Show 8:00 PM, The Test Venue, a fictional address, Doors 7 PM · $10 cover · 21+, "The November Party".
- **FLY-L1 The round logo drew as a small square with white (or checkered) corners.** ✅
  - **Cause:** the flyer drew the stored logo file as a square. Home's artwork trace (`OOT_MEDIA.findArtwork`) was never used by the flyer, and it didn't handle dark checkered corners either. Venue marquee also gave the logo a 540×154 box (about 97 px tall for a round logo) under a large marquee.
  - **Now:** `OOT_BAND_FLYER.logoArtwork` traces the artwork on any plain border (transparent, white/light checker, dark or grey checker, a solid colour). A round emblem is drawn as a clean circle with a thin gold ring at a readable size (Story 324–367 px, Feed 200–259 px, Letter 516–612 px across). A wide wordmark is trimmed and keeps its shape. Transparent artwork stays transparent. **Logo shape: Clean circle | Original shape** under Style (saved with the flyer; reuse carries it).
  - The text is never part of the art: the date, time, venue, address, details and message stay editable lines.
  - *Proof:* BF-U7 (white corners, a dark checkerboard with the disc touching the edges, transparent, wide wordmark, a square badge, empty, a busy photo). BF-U8 (four designs × Story/Feed/Letter × round/wide/no logo: no warnings, every line fits, a round logo ≥ 18% of the width, a wide logo keeps its shape, Club stage details below the floor, Venue marquee image ≥ 30% of the height and the logo under the marquee). FK1 (editor, real taps): Club stage in Style, its preview draws the logo, Original shape switches the drawn logo from a circle to its own shape and back. `sheet-logos.jpg` and `sheet-before-after.jpg` (visual).
- **FLY-L2 Three looks, side by side, before the template library grows.** ✅ samples; **waiting on Rich's pick.**
  - **Band spotlight:** OOT's own poster art (`oot_flyer_story_05_r464.png` / `oot_flyer_square_05_r473.png`: the band, the logo and the tagline painted in). The details sit in the art's empty panel; on Story the date and time stay above its gold divider and the venue lines below (BF-U8). Feed and Letter put the square art on top and a navy/gold panel under it.
  - **Venue marquee:** the venue's approved image across the top (once saved for a venue it's offered for every gig there); without one, an unbranded club front ("LIVE MUSIC", a blank canopy). The marquee strip names the venue; the logo, band and catchphrase sit under it; public details only.
  - **Club stage:** new. A Southern California stage at night (truss lights, beams, haze, palms, a crowd) drawn by the app, unbranded. With the booked venue's approved image it uses that picture, darkened into night and neon. Never another venue's image.
  - *Who gets stuck:* nobody yet; the editor offers all four styles (Band spotlight, Venue marquee, Club stage, Type-led).
- **FLY-L3 OOT's poster art in the flyer editor.** ✅ (2026-12-04) Flyer 05 is the first piece of Out of Time's collection.
  - **Now:** a flyer's **Photo** panel shows **OUT OF TIME POSTER ART** (Flyer 05) above the band photos, for Out of Time's band only. Choosing it switches to Band spotlight on the art: the gig details go in the art's panel (Story: date and time above its gold divider, the venue lines below; Feed and Letter: the square art over a navy/gold panel). Photo framing is hidden for the art. The choice is saved with the flyer (`posterArt`), carried by "Use last flyer for this venue", and Share/Download/Post to social render it in every format.
  - **Scope:** by band ID only (`window.OOT_R968_BAND_IDS`, from `staging/oot-band.json` or, new, `production/oot-band.json` in `build-live.mjs`), as the original logo already is. Another band on the same build is never offered it. The files (`oot-art/flyer-05-*.jpg`, 0.5 MB and 0.4 MB) are public site files, like r968's flyer art at the usual address today.
  - **The saved flyer stays until Save:** closing the editor discards the edits; the saved poster is unchanged.
  - *Proof:* OA1 (412 px, real taps): no art before the band is designated; Flyer 05 chosen for November Party; message and doors edited; Story, Feed and Letter previews with no warnings and every line in the panel (Story off the divider); closed without saving → the saved poster unchanged; saved → reload → reopened as saved; Share shows 1080×1920, 1080×1350 and 2550×3300; the Feed image downloads; Post to social has Download image and Copy caption; a second band (Night Owls) on the same build is offered nothing. SW-U4: the production build designates the band only from `production/oot-band.json`.
  - **Shortcuts:** the band ID is designated with `addInitScript` (as the builds do); `page.evaluate` reads the editor's last layout.
  - **Open — FLY-L3a:** closing the editor after edits discards them without asking. *Stuck:* a leader who taps × by mistake. *Fix:* "Close without saving? The saved flyer stays as it is." when there are edits. *Proof:* a browser test: edit → × → the question → Keep editing keeps the edits.
- **FLY-L4 Identifiable venue images (Whisky, Palladium, Hollywood Bowl).** Not drawn or downloaded. They appear only when the leader adds that venue's approved image for a gig booked there (Photo → Add venue artwork, which the app reuses for that venue). *Who gets stuck:* a band wanting a famous room's look without a licensed image. *Proof:* a gig at a venue with approved artwork shows it in Venue marquee and Club stage; a gig at The Test Venue shows the unbranded scenes (FK1, samples).
- **FLY-L5 Other bands (item 4 of Rich's list).** Today: Use band photo, Use venue artwork, Upload my own (Photo tab), and "Use last flyer for this venue" with a review of last time's promotional lines. *Open:* a "starter artwork" set for bands with no images (the unbranded club and stage scenes are the first two), and a short flow open gig → choose look → review → share. *Proof:* BETA1-style test with a new band and no images reaches Share in four steps.
- **FLY-L6 Promotion workflow (item 6).** Today: Story 1080×1920, Feed 1080×1350, Letter 2550×3300; caption with Copy caption; Download; Other apps (share sheet); Band chat; "Marked as posted" per platform. *Open:* caption editing in place, Text/WhatsApp/Email buttons, a QR code once a public URL exists, the Galaxy steps for Instagram and Facebook drafts, and a "Share opened" status distinct from "Marked as posted". Letter margins: every text line sits at least the page margin from each edge: 165 px of 2550 (6.5%, about 0.55 in on a Letter page) (BF-U8); a printed check by Rich is still open. *Proof:* a browser test per channel and Rich's printed Letter.
- **FLY-L7 Social links for the real band.** ✅ in the copy tools. `migrate-r968.mjs` carries Out of Time's Facebook and Instagram links into Band links only where the field is empty (or already that link); a link the owner entered stays. *Proof:* MT-L1 (`pickLinks`). *Open:* the Home buttons for a band with links and a band without ("Open our Facebook" vs "Prepare a flyer to post" as separate actions) — not yet tested on this build. *Proof to add:* a browser test with both bands.
- **FLY-L8 The desktop's uncommitted changes (`6aaf235+`).** ✅ Reconciled 2026-12-04: Rich's patch against `1031188` (compact ⇧ Share and Edit flyer under ⋮ on the saved flyer, the setlist action order, compact Stage setlist and chat buttons, the four tests that follow them) applied with `git apply --check` / `git apply` as `2ccd829`; the full suite runs on the combined commit. Earlier note: Rich's tested build had changes on the Windows desktop that aren't in the repo. Reconciled here from what's known: "Share Pay Log" and "Share Contacts" (the committed code said "Export …"; changed, and pay-contacts test updated). The tab-header logo is in (`9a16885`). **Not reconciled:** the setlist menu order and the compact flyer controls, which only exist on the desktop. *Stuck:* the staging candidate may differ from the tested desktop build. *Proof:* Rich's `git diff` from the desktop applied (or committed and pushed), then the full suite on the merged commit.
- **Shortcuts a customer can't take:** the samples are rendered by calling `OOT_BAND_FLYER.render` in a local page (no sign-in, no band); the "Night Owls" wordmark is generated; the gig facts are typed into the script. FK1 SEEDS the practice band, signs in on the emulator and reads editor state with `page.evaluate` (named in its header).

## Rich's Galaxy review of 7a11a48 (2026-12-04)
Proofs: GR1 (`galaxyreview`), FI1 (`flyerimport`), HK1 (`homelinks`), BF-U8, and the calendar tests updated to the new rows (CV1, PV1, HW1, SH1, RF1, IX, HC/HL). Screens: a 412 px Galaxy-sized phone (FI1 at 360 px). Every test starts from the sign-up screen with fictional bands.
- **CAL-R1 Agenda rows** ✅
  - Grouped by date under a divider.
  - Each row: time / name / type.
  - Personal busy time shows "Only me" or "Shown busy". A bandmate's shared busy time shows "Unavailable".
- **CAL-R2 One action button** ✅
  - Shows only when there's something to do: **Vote needed** / **N votes needed** for a voter, **Ready to confirm** for the proposer, owner or admin once everyone has answered.
  - At least 44 px tall.
  - Your own answered proposal says "Not confirmed yet · …".
- **CAL-R3 Calendar ⋮**: **New rehearsal proposal**, Rehearsal proposals (open, then **History · confirmed and canceled**, the 5 newest plus "Show N older"), Share. ✅
- **CAL-R4 Next gig shortcut**: Month view only. It shows the show's name and "Next gig" (legacy r968 keeps venue and time). ✅
- **CAL-R5 Compact gig card**
  - Two labelled tiles, Flyer (Make/View/Update) and Setlist (name or Add setlist).
  - Under ⋮: Share gig, Open show view, Note for next time here, Download calendar file, Send a gig change, Cancel gig.
  - ✅
- **SET-R1 Needs a setlist**
  - One row per gig: "Dec 7 · November Party · Needs setlist" with **Add setlist**, plus "N more gigs need a setlist".
  - Add setlist links a free setlist or makes a new one for that gig.
  - ✅
- **SET-R2 Count and time on each card**: "8 songs · 34 min", "26 min known · 2 untimed", or "lengths needed". ✅
- **SET-R3 + Length** on an untimed row saves m:ss to the song. ✅
  - *Open — SET-R3a:* the setlist editor header doesn't show the total yet. *Stuck:* a leader timing a set while editing. *Proof:* the editor header reads the same text as the card.
- **SONG-R1 Add Song → Find**
  - YouTube search or a pasted link, kept exact.
  - The artist is filled only when the video is the artist's own; otherwise "Who recorded it? (uploaded by X)".
  - The length comes from YouTube.
  - Warns about a song already in Songs, with "Open it".
  - ✅
- **SONG-R2 Suggestions**
  - Opens on Pending (n), with History (n) beside it.
  - A compact **＋ New suggestion** opens a form view.
  - After saving, it returns to the new suggestion.
  - A one-member band is told it's accepted automatically.
  - ✅
- **SONG-R3 Quick Paste preview**
  - Correct or skip each row.
  - "Already in Songs" and "Pasted twice" are left out.
  - **Add N songs**.
  - Optional recording lookup when a YouTube key exists.
  - A CSV file stays under Songs ⋮ → Import File.
  - ✅
- **FLY-R1 Three starting points**: **Use a design** (the four looks; Out of Time also has Flyer 05), **Use a photo**, **Use a finished poster** (kept exactly as it is: no logo stamp or lettering over it). ✅
- **FLY-R2 Image import** ✅
  - Lists the real file types; HEIC and PDF are refused with what to do instead.
  - Shows the orientation and size.
  - Fit whole by default, or **Fill & reposition** (zoom and drag).
  - Print warning: "Soft in print … about 109 dpi" vs "Sharp enough for print".
  - **Use this image** or **Discard** (the flyer is unchanged). The same import replaces a poster.
- **FLY-R3 Unsaved edits ask first** ✅ (closes FLY-L3a)
  - "Close without saving?" / "Discard your changes? The saved flyer (version N) stays exactly as it is." with Keep editing.
  - The editor says "Not saved yet" / "Editing · saved version N stays until you save" / "Unsaved changes …".
- **FLY-R4 Band spotlight over a photo**
  - The logo and name sit with the details at the foot, so the top of the photo (faces) stays clear (BF-U8).
  - A fitted whole photo, or no photo, keeps the logo on top.
  - Clean circle / Original shape is unchanged.
  - ✅
  - *Open — FLY-R4a:* no face detection; a photo with faces at the foot still gets the text there. *Proof:* a fixture with faces low in the frame and a "Move text up" choice.
- **FLY-R5 One Format control**
  - **Social post** (4:5), **Full-screen story** (9:16), **Print · US Letter**, each showing its shape, with a one-line note.
  - Same names in Share and in the social draft. Export sizes unchanged (1080×1350, 1080×1920, 2550×3300).
  - ✅
- **FLY-R6 Saved confirmation** by the header ("✓ Saved · version N · by Rich"), never over the art. The note about the band photo goes under the art. ✅
- **FLY-R7 Dec 7 November Party**: FI1 saves a finished poster for "November Party" and exports all three formats. ✅
  - The OOT Flyer 05 version in all three is OA1 and `samples/flyer-looks/`.
  - *Open:* Rich's printed Letter check (FLY-L6).
- **SHARE-R1 Flyer sharing** ✅
  - Caption edited in place, then copied or shared.
  - **Text / WhatsApp / Email** save the image first and open the message with the caption.
  - **Print (US Letter)** opens the print dialog, or saves the file if printing isn't offered.
  - Band chat, Other apps (falls back to Download), Instagram or Facebook draft.
  - The log says "Share opened … the app can't see whether it was posted". **Marked as posted** stays a separate step.
  - *Open:* a QR code once a public link exists.
- **SHARE-R2 Home links** (closes FLY-L7's open part) ✅
  - HK1: carried in only where empty, and the owner's Instagram is kept; a rerun writes nothing.
  - Both buttons are labelled for the band, at least 32 px, and open the right profiles on the leader's and a member's phone.
  - Another band shows only its own link.
- **NOTIF-0 Notification table**: [NOTIFICATIONS.md](NOTIFICATIONS.md) (who / trigger / where / setting, quiet hours, mute, in-app vs lock screen, disabled senders).
  - **NOTIF-1** No setting covers announcements, suggestions, proposal banners or the cancel notice. *Stuck:* a musician who wants proposals quiet at work. *Proof:* a prefs row per kind and a test that Quietly stops the banner.
  - **NOTIF-2** No lock-screen alert on production. *Stuck:* everyone with the app closed. *Proof:* push configured on staging, then the locked-Galaxy steps in NOTIFICATIONS.md.
  - **NOTIF-3** Guests see the suggestion dot but can't vote. *Proof:* a guest's Songs ⋮ has no dot.
  - **NOTIF-4** A confirmed proposal, or a canceled open proposal, sends no notice. *Stuck:* a member who voted and waits. *Proof:* a notice to voters on confirm or cancel.
  - **NOTIF-5** No whole-band mute and no per-chat mute. *Proof:* a mute toggle, and a test that a muted band raises no banner.
- **Shortcuts a customer can't take:**
  - All: `?accounts=1` and the emulator build; emulated phones.
  - Files are handed to the picker with setInputFiles.
  - GR1 injects a YouTube key and answers YouTube with stand-ins.
  - FI1 answers wa.me with a local stand-in and reads the clipboard back.
  - HK1 runs the copy tool's link step (pickLinks plus a rules-disabled write) instead of a full r968 copy.
  - Checks read Firestore with rules disabled.
  - home-calendar reads `_ootIsBandMode()` with page.evaluate (already named there).

## Video tutorials (2026-12-04)
- [x] **VID-0 Onboarding pilot v2** (`samples/tutorials/start-your-band/`).
  - **Gets stuck without it:** a new bandleader who watched the old pilot. It jumped between screens and started with sign-up.
  - **Proof:** TUT1 (in the suite) checks every screen on the way:
    - Bands reads "Bands" with one band;
    - the chooser says "You're in 1 band.";
    - the invitation shows as Pending for Sam (bass), then Sam is on Pat's Mates;
    - the tabs are visible at the end;
    - no page errors.
  - **Recording:** `OOT_RECORD_TUTORIAL=1` (with `OOT_TUTORIAL_NARRATION` set) records the Voice A cut. Each control is outlined before it is tapped, and the link is blurred.
  - **v3 (Rich chose Voice A):**
    - one conversational line per tap;
    - every quoted label checked against the screen. A leading icon or "+" is ignored; the words must match exactly. The check caught "Create my band", "Create account" and "Join band";
    - a pause of about 1.5 s after each tap's result;
    - captions burned in, plus a .vtt file.
  - The v2 comparison cuts were removed.
  - **Still owed:** Rich's verdict, and a person who hasn't used the app repeating the task after one viewing.
- [x] **VID-1 No Help entry in the app.**
  - **Gets stuck:** a musician who wants the tutorials. Nothing in the app pointed to them.
  - **Fix:** Home ⋮ → **Help & tutorials**:
    - **Watch the overview** comes first, as a gold card;
    - the lessons follow in Rich's order, and ones not recorded yet say Coming soon;
    - videos play inside the app with English captions on, from the site's `tutorials/` folder (published with the app).
  - **Proof:** HELP1 checks the order, that every lesson that opens has its .mp4 and .vtt in the build, and that the approved lesson plays with its captions track showing; it also checks ‹ Tutorials and ✕.
- [ ] **VID-2 Footage shortcuts**, named in every recorder:
  - the emulator build;
  - the link handed from one phone to the other by the test;
  - demo accounts prepared through the app's own sign-up off camera;
  - footage-only outlines, rings and blur;
  - a stand-in Share function, so the Share button a Galaxy shows also appears.
  - **Fix:** a final take on the staging build on a real Galaxy (screen recording), before publishing any video.
- [x] **Fixed on the way:**
  - The chooser read "You're in 1 bands."
  - The invite help said to tap "Cancel link". The button reads "Cancel invitation".
- [x] **ROLE-1 (found by CH3 in the full suite on f79249f): the owner seen as a member.**
  - **Cause:** a roster record with no role (made by hand, or copied from r968) defaulted to "member", and the app trusted it over the person's own membership.
  - **Effect:** on that band the owner lost leader controls. Gig details hid Make flyer.
  - **Fix:**
    - A roster record without a role now defers to the membership. A role set in Mates still wins, because a role change writes both records.
    - Separately, an open gig is redrawn when the role arrives, so a gig opened in the first moment after the app loads is not left drawn as a member sees it.
  - **Gets stuck without it:** a bandleader whose roster came from r968 or was typed in by hand.
  - **Proof:** CH3 (plus RS1 and the other roster stories for role changes).
- [x] **Found in the pilot footage:** on the invitation sheet, "Copy link" sat lower than "Share…". Now aligned.
- [ ] **VID-4 Seven lessons say Coming soon** (Rich, 2026-12-05). Home ⋮ → Help & tutorials has the overview and one lesson (Start your band); the other seven are listed but can't be played.
  - *Who gets stuck:* a musician or bandleader who opens Tutorials to learn a task and finds only "Coming soon".
  - *To build, on the work branch, in the existing lesson's format* (412×770 phone recorded at 2×, a gold outline on each control as the narration names it, a tap ring, a caption band under the phone with burned-in captions plus a .vtt file, Voice A narration, every quoted button label checked against the screen), with a fictional demo band and the current app's menus:
    - [x] VID-4a **Book a gig and tell the band** (2026-12-06; Help → Gigs, rehearsals & calendars → "Book or change a gig", 1:12, two phones, Voice A, captions). Pat adds a gig; Sam's Home shows it with its load-in; Pat sends a load-in change with its preview; Sam opens it from Needs my attention and taps Got it; Pat sees Everyone acknowledged. *Proof:* TUT-G (`browser/tutorial-bookgig.browser.test.mjs`) in the suite, every quoted label checked, the saved gig (load-in 5:30 PM) and its one change read back; HELP1 lists the topic and lesson. *Shortcuts:* the invitation link handed between phones off camera; footage waits for the band-start welcome toast to finish. **Waiting on Rich:** the phone preview.
    - [x] VID-4b **Find the right recording and add a song** (2026-12-06; Help → Songs & setlists → "Find the right recording and lyrics", 1:43, Voice A, captions). Pat (Harbor Street Band, fictional) finds three versions of a made-up song with their running times, picks the official video, and the blanks fill with their sources: the length for setlists from the studio recording, the video's runtime kept apart, a lyrics page. Pat types the band's tempo (BPM lookup deferred) and saves, then uses Find missing details on two older songs (Check 2 songs → Fill 3 ticked details, the band's own 4:05 kept) and opens Lyrics. *Proof:* TUT-F (`browser/tutorial-findrecording.browser.test.mjs`) in the suite, every quoted label checked against the screen and the saved songs read back; HELP1 now opens Songs & setlists (the only recorded lesson listed) and plays it with captions. *Shortcuts:* YouTube and MusicBrainz answered by the test with made-up recordings; the search key injected; the two older songs added off camera through Add New Song; Lyrics not followed to the lyrics site; tap rings and outlines in the footage only. **Waiting on Rich:** the preview on his phone before it's published.
    - [x] VID-4c **Build and share a timed setlist**. *Build* recorded 2026-12-06 (Help → Songs & setlists → "Build a timed setlist", 1:13): from the gig that needs a setlist, five songs in playing order, Find missing times, the total on the card, a set break. *Proof:* TUT-S (`browser/tutorial-buildsetlist.browser.test.mjs`) in the suite, every quoted label checked, the saved setlist read back (linked gig, order, break, every length). *Shortcuts:* songs (Quick Paste with recordings) and the gig added off camera through the app; YouTube answered by the test. *Share* is its own lesson, recorded 2026-12-06 (VID-4h). **Waiting on Rich:** the phone preview.
    - [x] VID-4d **Find a rehearsal date everyone can make** (2026-12-06; Help → Gigs, rehearsals & calendars, 1:06, two phones, Voice A, captions; replaces the separate "Propose a rehearsal" and "Answer with your availability" entries). Pat: Calendar ⋮ → New rehearsal proposal → name, place, Thursday and Saturday → Post proposal. Sam: Home → 1 rehearsal response needed → Vote → Can't / Yes → Save vote. Pat: ⋮ → Rehearsal proposals (1 ready to confirm) → Confirm rehearsal → Saturday → confirm. Sam's Home: NEXT REHEARSAL, Saturday · 7:00 PM. Recording it found REH-CUE, REH-TITLE and REH-TIME (below), all fixed. *Proof:* TUT-R (`browser/tutorial-proposerehearsal.browser.test.mjs`) in the suite, every quoted label checked, the one rehearsal event and the confirmed proposal read back; HELP1 lists both Gigs lessons. *Shortcuts:* the invitation link handed between phones off camera; dates and times filled directly (a phone opens its own pickers); whether a tap on the Home cue reaches it is read with elementFromPoint (page.evaluate). **Waiting on Rich:** the phone preview.
    - [x] **Propose a song** (VID-5 Songs & setlists; 2026-12-06; 1:04, two phones, Voice A, captions). Sam suggests a made-up song found with the lookup (length and lyrics page filled), Pat sees it with its details, votes and accepts it into Songs. *Proof:* TUT-P (`browser/tutorial-proposesong.browser.test.mjs`) in the suite, every quoted label checked, the accepted song read back with Sam's recording, length and lyrics page; HELP1 lists it under Songs & setlists. *Shortcuts:* as TUT-F, plus the invitation link handed between phones off camera. **Waiting on Rich:** the phone preview.
    - [x] VID-4e **Make and share a gig flyer** (2026-12-06; Help → Chat, flyers & sharing, 1:00, two phones, Voice A, captions). A new band with no photos: Pat → Calendar → the gig's date → Make flyer → filled from the gig, the three starting points shown → Style → Venue marquee → Done → Save flyer → Share → Band chat → Send. Sam → Chat → band chat → Current flyer → full size with Share and Download. Closing card: social post and print sizes, other apps, caption, the updated copy when the gig changes. Recording it found FLY-DIMS and CONFIRM-ICON (below), fixed. *Proof:* TUT-Y (`browser/tutorial-gigflyer.browser.test.mjs`) in the suite, every quoted label checked, the saved flyer (version 1, Venue marquee, the gig's date and venue) read back; HELP1 lists the topic and lesson. *Shortcuts:* the invitation link handed between phones off camera; the gig added off camera through Calendar. **Waiting on Rich:** the phone preview.
    - [x] VID-4f **Chat and direct messages** (2026-12-06; Help → Chat, flyers & sharing → "Band chat and direct messages", 0:54, two phones, Voice A, captions). Pat posts in band chat; Sam reacts 👍; Pat's eye turns green and Read by shows Sam; Sam sends Pat a direct message from Chat; Pat's Chat shows it unread with its first words; Pat replies. Closing card: Search chats and Shared items in the chat menu. Recording it found READ-BY (below), fixed. *Proof:* TUT-H (`browser/tutorial-chat.browser.test.mjs`) in the suite; HELP1 lists both lessons under the topic. *Shortcuts:* the invitation link handed between phones off camera; the test waits 1.2 s after Sam opens the thread before reacting (the thread redraws once as the read receipt saves; on camera this is a moment's pause). **Waiting on Rich:** the phone preview.
    - [x] VID-4g **Pay and contacts** (2026-12-06; Help → Members, contacts & pay → "Gig pay and band contacts", 1:05, two phones, Voice A, captions). Pat → Pay → + Log Gig Pay: the form has picked last week's gig and filled its venue → $600 gross, $100 expenses → Add → band total $500, Pat's cut $250 → tap the payout → each musician's share; Sam sees the same total, his own $250 and Gig History's gig marked $500 net; Pat → Mates → Contacts → + Add Contact (a fictional sound engineer, venue, phone, prefers a text) → Add contact; Sam opens it on his phone. Closing card: an owner or admin removes a payout logged wrong and logs it again; anyone in the band adds or updates a contact. Recording it found PAY-GIG, PAY-FIX and CONTACT-SELF (below), fixed. *Proof:* TUT-P (`browser/tutorial-paycontacts.browser.test.mjs`) in the suite; HELP1 lists the lesson under the topic (the planned "Save a venue contact" and "Pay out a gig" are now this one lesson). *Shortcuts:* the invitation link handed between phones off camera; the past gig added off camera through Calendar. **Waiting on Rich:** the phone preview.
    - [x] VID-4h **Share your setlist** (2026-12-06; Help → Songs & setlists → "Share your setlist", 0:59, two phones, Voice A, captions). Pat → the setlist ⋮ → Publish for the gig → rev 1 to Sam; Sam → Needs my attention → Open the gig → Got it; Pat reorders (Last Call to the opener) → Publish rev 2, which says what changed; Sam sees exactly what moved, Got it, and opens Stage setlist marked rev 2 on every page. Closing card: Share Setlist sends it to band chat or outside the app as text or a file. The first cut (1:28) held a still screen for about 20 seconds (the test waited out a click on a control that wasn't there); fixed and re-recorded. *Proof:* TUT-L (`browser/tutorial-sharesetlist.browser.test.mjs`) in the suite; HELP1 lists it. *Shortcuts:* the invitation link handed between phones; songs and the gig added off camera through the app; the drag is the test's pointer moves. **Waiting on Rich:** the phone preview.
    - [x] VID-4i **It's gig day — what do I open?** (2026-12-06; Help → Gigs, rehearsals & calendars, 0:42, Sam's phone, Voice A, captions). Home says Tonight → the show screen: load-in and show times, where it is with Directions, the latest change with Got it, the bandleader's note for tonight and the published setlist with keys. Closing card: no signal at the venue, the screen keeps what the phone last loaded and says when. *Proof:* TUT-D (`browser/tutorial-gigday.browser.test.mjs`) in the suite; HELP1 lists it. *Shortcuts:* Pat's band, the gig (on today's date), its change and the published setlist made off camera through the app. **Waiting on Rich:** the phone preview.
    - [x] VID-4j **Members, invitations and roles** (2026-12-06; Help → Members, contacts & pay, 2:13, two phones, Voice A, captions; rewritten as Rich asked: the handoff a real leader and musician need). Pat → Mates ⋮ → Musicians from the original app → Invite Ed → Share… (texted); Ed opens the link → Create an account and join → Join band → "Are you Ed Brooks?" → Yes, I'm Ed; Pat's Mates says "Joined · confirm it's them" → the list → Yes, that's Ed → the account and roster entry side by side → Confirm it's Ed; what Confirmed means (Pat has said this account is Ed; the earlier direct messages and private notes move only when the band's copy from the original app runs again, then the row says Linked); Pat makes Ed an Admin and Ed's phone says Admin. Closing card: Cancel invitation; Guests; only owners and admins invite, change roles or remove. Recording it found CONFIRMED-WORDS, R968-SHARE, R968-MATES, ROLES-SAMPLE, JOIN-TOAST and ROLE-WORDS2 (below), fixed; LEADER-CLAIM-CUE stays open. *Proof:* TUT-M (`browser/tutorial-membersroles.browser.test.mjs`) in the suite; HELP1 lists it. *Shortcuts:* SEEDED Ed's roster entry (as the copy from the original app writes it); the texted link handed between phones by the test, with a stand-in share sheet and the link blurred. **Waiting on Rich:** the phone preview.
    - [x] **Create your band & invite your musicians, re-recorded with the beta approval step** (2026-12-06, 1:46; Rich: "show or explain the beta approval step"). Jo signs up, names the band, taps Create my band → "Starting a band is by invitation for now" (nothing created; ask the person who invited you to the app to approve the email you signed up with) → approved → Back to Create my band (the name is still there: CREATE-KEEP) → Create my band → Mates → the first invitation. *Proof:* TUT-C asserts no band exists before approval. *Shortcuts:* CONSOLE STAND-IN: the approval is written by the test, as the person running the beta does in the Firebase console. Join-band (TUT-J) re-recorded with the corrected history wording.
  - *Proof:* each lesson's recorder runs in the suite as a plain story test (every step and quoted label checked); HELP1 extended so that, from the release build, the overview and all eight lessons open from Home ⋮ → Help & tutorials, play the right video (its file and length), and show a captions track, at phone size; a phone-size screenshot of each lesson's captions checked for contrast. Rich approves the preview on his phone before publishing. Shortcuts as in VID-2 (emulator build, demo accounts prepared through the app off camera, links handed between phones by the test, footage-only outlines).
- [ ] **VID-5 Help & tutorials by topic, and the expanded lesson plan** (Rich, 2026-12-05; replaces VID-4's list). Overview first; "Joined by invitation? Start here"; five topics (Start here; Songs & setlists; Gigs, rehearsals & calendars; Chat, flyers & sharing; Members, contacts & pay) as full-width rows that open in place, one at a time, closed at first; place kept after a video; a "Next" link to a related lesson; only playable lessons listed. Inventory and open questions: `TUTORIALS-INVENTORY.md`.
  - *Who gets stuck now:* a new member looking for one answer in a long list of mostly "Coming soon".
  - *Proof:* two phone previews (first open; Songs & setlists open) in light and dark before building the library; HELP1 reworked for topics (closed at first, one open at a time, place kept, `aria-expanded` announced, only playable lessons listed); each lesson's recorder in the suite; release build plays each one with captions. Screen-reader announcement checked by attribute only (no VoiceOver/TalkBack here).
- [ ] **VID-3 Welcome hints overlap the photo box.** On a new band's Home, and on a new member's Home, the green welcome bubble sits over the "Add band photo" / "Your band photo will appear here…" text, so both are half-hidden.
  - **Gets stuck:** nobody, but it is the first screen in every tutorial.
  - **Fix:** place the bubble in clear space, or hide that text while the bubble is up.
  - **Proof:** a screenshot check that the two boxes don't intersect.

## Rich's Galaxy test of 33e88ad: Agenda, Add Song, song timing, flyer Style (2026-12-04)

Shortcuts in the proofs (named, per CLAUDE.md): emulator accounts; YouTube search, oEmbed and video lengths answered by the tests (page.route), sometimes slowly or failing on purpose; the search key injected (addInitScript) as a deploy configures it; ST1 replaces the trip to YouTube with a page reload (`_openExternalUrl` stubbed through `page.evaluate`), the way Android drops a backgrounded tab.

- [x] **AG-T1 Agenda toolbar.** Upcoming/Past was two pills, and the Filter button carried a label that wrapped on a Galaxy.
  - **Fix:**
    - One compact **Upcoming ▾** selector.
    - A 44 px round funnel with its own name ("Filter event types: showing all" / "(on): showing Rehearsals") and a gold dot while narrowing.
    - A "Showing Rehearsals only · Show all" line under the toolbar while a filter is on.
  - **Proof:** AG1, CV1, KP1, SS1.
- [x] **AG-T2 Ready to confirm sat in the toolbar, away from the proposal.**
  - **Fix:**
    - The bar keeps only "Vote needed". Calendar ⋮ gets a green dot, says "N ready to confirm" in its name and on Rehearsal proposals, and opens at the first ready proposal.
    - That proposal shows "✓ Ready to confirm · Everyone has answered…" beside its dates and answers, with Confirm rehearsal drawn solid.
    - New rehearsal proposal and history are unchanged.
  - **Gets stuck without it:** a bandleader who saw "Ready to confirm" but had to find which proposal.
  - **Proof:** GR1 step 7, IX1 b), RF1.
- [x] **AS-1 Add Song search.**
  - **The gap:**
    - six results with no way to see more;
    - the query and results lost after Listen on YouTube;
    - the chosen recording far down the form;
    - a large Save at the bottom, hidden by the keyboard.
  - **Fix:**
    - eight results with their lengths, plus **More results** (next page, no duplicates) and a tip to refine the words;
    - Paste a YouTube link kept;
    - the chosen recording at the top with **Change recording** (back to the same query and results) and ▶ Listen;
    - the draft (query, results, place in the list, fields) kept for 30 minutes in the tab's session storage, and Add Song reopened as it was when the phone reloads the app on the way back;
    - one compact **Save** in the editor header ("Save new song" / "Save changes to this song" to screen readers).
  - **Proof:** ST1 steps 2 and 7, GR1 step 2, MW1, CL1.
- [x] **AS-2 (found by ST1 while building this): the new header Save sat under the editor's ✕.** Every button in that header was pinned to the top-right corner, so a tap on Save closed the song instead. Save now sits beside ✕ (and left of ⋮ when that shows). **Proof:** ST1 taps the centre of each button and checks that it reaches that button; MW1 saves through it.
- Before/after sheets at 412 px and the ST1 screens: `samples/galaxy-33e88ad/`.
- [x] **TM-1 Song length when picking a recording.**
  - **The gap:** the length request already existed, but a failure left Duration blank with no word.
  - **Fix:**
    - On select or paste, Duration fills in minutes:seconds and the line under it says "Recording length · 4:12 · edit it if your arrangement differs".
    - A length typed first is kept ("your 5:00 is kept · Use 3:30").
    - Save pressed before the length arrives waits for it, up to 5 s ("Saving…").
    - A failure says "Couldn't get the recording length. Retry or type it."
    - The same line appears when a link is pasted into an existing song's YouTube field.
  - **Proof:** ST1 steps 2–5: selection → 4:12 → saved → reopened → setlist total changes from "1 song · lengths needed" to "2 songs · 4 min known · 1 untimed".
- [x] **TM-2 One "Find missing times" instead of "+ Length" on every row.**
  - **Fix:**
    - Untimed rows say "no time".
    - The open setlist has one bar: "N songs without a time · ⏱ Find missing times".
    - It looks up every linked recording in one request and saves what it finds to the songs.
    - It reports "Found X of N … M still need a time", with the found times and, for each song left, the reason (no recording linked, not in Songs, couldn't reach YouTube) plus Open song / Type time.
    - The total keeps counting the missing ones as untimed.
  - **Proof:** ST1 step 6 (found 1 of 2, total 4 → 9 min known), GR1 step 4 (Type time).
- [ ] **TM-3 BPM: no dependable source; left blank and editable.**
  - **What was checked:**
    - YouTube's API has no tempo or ISRC, and its terms forbid analysing the audio.
    - Spotify's audio-features endpoint has been closed to new apps since 27 Nov 2024.
    - Deezer's track record has a `bpm`, but it is often 0 or wrong, the API sends no CORS headers (a server would be needed) and its terms for this use are unclear.
    - GetSongBPM needs a key and a backlink, and matches on title and artist only.
    - AcousticBrainz is shut down.
  - **Decision:** BPM stays blank unless the musician types it.
  - **If revisited:** suggest a value only when artist and title match a single candidate whose duration is within ±2 s of the linked recording and whose bpm is 50–220. Label it "suggested", offer ×2 / ÷2, and never overwrite a typed value.
  - **Gets stuck:** nobody; a drummer types it once.
- [x] **FL-S1 White corners around the round logo in some flyer styles.**
  - **Cause:** the band's saved logo (Out of Time's round emblem) was cropped slightly into its circle, as earlier builds' reframing could leave it.
    - With the circle running off every edge, the check for a plain background around the emblem failed, so the flyer drew the whole square.
    - The white corners showed on the dark styles (Club stage, Venue marquee) and blended into light ones, so only some previews looked wrong. The large preview and the export used the same drawing, so they matched the thumbnails.
  - **Fix:** a round emblem whose circle runs off the edges is recognised by its corners (all plain white or clear) and drawn as a clean circle. Wordmarks keep their shape. "Original shape" still draws the file as is.
  - **Proof:**
    - BF-U7 (tight crop on white, on clear; a full square stays square);
    - Logo.png cropped 1–5 %, re-saved as JPEG, shrunk and offset all read as round; the wide wordmark and the transparent wordmark keep their shape;
    - FL-S1 screenshots of every thumbnail, the large preview and the export, for a new flyer and a saved one.
- [x] **FL-S2 Style panel's big green Done.** Now a compact **Done** in the panel header that returns to the flyer editor. **Save flyer** stays the one action that saves a version.
  - **Proof:** FK1 (Done reachable with the keyboard up), and the journeys' flyer steps.
- [x] **SP1 drag flake (full suite on e6e276c).** The reorder drag in SP1 timed out once under full-suite load. It passed 3 of 3 alone, and this pass doesn't touch reordering. `dragSong` now retries once with a slow, step-by-step drag, and still fails unless the order changes.

## Design review: readability across the tabs (2026-12-04)
Before/after pairs: `samples/design-review-2026-12-04/` (1–2 are frames from the tutorial video itself).
- [x] **DR-1 Mates names in the member's colour on a differently coloured card** (blue on magenta, lilac on green). Hard to read in the app and worse in the video.
  - **Gets stuck:** anyone scanning the roster; first seen in the tutorial's last shot.
  - **Fix:** near-white names on the card, with the card tint and initials badge carrying the colour. In light mode any member colour is darkened until it reads on white (`_ootInkOnLight`).
  - **Proof:** DA1; pair 1.
- [x] **DR-2 Band bar Owner/Member and Bands/Switch:** 10.5–11.5px in hairline outlines. Their contrast passed, but they were too small and thin to read as buttons.
  - **Fix:** 12–13px, heavier, tinted fill, solid gold edge on Bands/Switch.
  - **Trade-off:** long band names truncate slightly sooner.
  - **Proof:** pair 2; TUT1 still taps "Bands".
- [x] **DR-3 Role pills on Mates cards:** they read differently on each card colour. Fixed with a dark backing, 11.5px.
- [x] **DR-4 Calendar:**
  - Unselected Month/Agenda measured 2.9:1. It now has a dark fill, shared with the flyer's matching control.
  - The month name measured 2.9:1; the band is now a deeper blue.
  - Next gig text was 7–8px; it is now 10.5/9px. Its day number is dark on the gold badge.
- [x] **DR-5 Chat:**
  - Message times were 30% white (2.4:1).
  - List previews and times measured 3.3:1.
  - Links in your own bubble measured 3.5:1.
  - The new-proposal badge on Calendar is a deeper red.
- [x] **DR-6 Light mode: text that never changed with its surface.**
  - Song titles were white on white (1.0:1), artists gold on white (1.6:1).
  - Chat and Pay headings were invisible.
  - Calendar day numbers were dark on dark cells.
  - Sheet titles, setlist numbers, Open in Maps, the selected tab, the chat thread name and the Song details fact labels were also affected.
  - **The member menu:** its light rule had a typo (`body.light body …`) and never applied.
  - **Gets stuck:** anyone who chose Light in Display Mode.
  - **Proof:** DA1 (light pass); pairs 4–5.
- [x] **DR-7 Pay "No gigs logged yet."** was grey on bright blue (2.5:1).
- [x] **DR-K Reviewed and kept, then fixed (Rich, 2026-12-04: "a border helps you find a button, but you still need to read what it does").**
  - **Fixed:**
    - **Share / Save** in chat: an opaque navy pill with bright gold text, 11.5 px. It went from 3.4:1 to 12:1 on every bubble colour.
    - **✕ Clear saved link:** bolder and 12 px; 9.7:1 in dark mode and 7.2:1 in light (was 3.3:1).
    - The near-misses are fixed too: NO GIG LINKED · OPEN TO LINK, the light NEXT GIG label, the Remove-from-band sub-line, Make flyer's "Flyer" and the light weekday row.
  - **Exceptions:** none remain. KNOWN in DA1 is empty. Any future exception must name its theme, person, screen, control and wording, so the same words elsewhere are still checked.
  - **Proof:** DA1 requires both controls to be measured in both themes and to read at AA. It also skips labels half-cut by a scrolling sheet's edge, which it had been measuring against the page behind the sheet. Before/after crops: `samples/design-review-2026-12-04/7-band-chat-dark.png` and `8-song-details-light.png`, at 412 px wide (Galaxy size).
- **Kept on purpose:**
  - **Gold primary buttons with navy text** (Create my band, Invite a musician): about 11:1, and the one thing on each screen that should draw the eye.
  - **Coloured member names in the Chat list:** on dark rows they read at 7:1 or better and help tell people apart.
- [x] **Tutorial refreshed:** Start your band re-recorded on these screens; script, Voice A narration and cue times unchanged (within 0.1 s). The approved cut's frames and the new ones are compared in pairs 1–2.
- **Shortcuts in DA1:**
  - accounts in the emulator;
  - light mode set through the app's saved preference instead of tapping Light;
  - the measuring itself runs in the page.
- [x] **TM-4 An accepted song suggestion arrived in Songs without a length,** so a setlist it joined showed it untimed. Found while storyboarding the overview video.
  - **Gets stuck:** a leader who accepts a bandmate's recording and adds it to a set; the total playing time is short.
  - **Fix:** Accept into Songs now fetches the recording's length, as Add Song does. A length that is already set or typed is kept.
  - **Proof:** TUT0 (in the suite) accepts Sam's suggestion, adds it to Friday's set, and checks the set reads "8 songs · N min" with every song timed.

## Overview video: found while recording (2026-12-04)
- [x] **OV-1 Song details listed the original band's six members under Lead Vocal, in every band.** The choices were written into the page, so a new band (including a practice band) saw real people's names.
  - **Gets stuck:** any band other than the original. Its leader sees strangers' names and can't pick their own singer. It also showed another band's members, which the privacy rules forbid.
  - **Fix:** Lead Vocal is filled from the band's own Mates each time Song details opens, plus All. A name saved earlier that is no longer on Mates stays selectable, so editing another field doesn't erase it.
  - **Proof:** TUT0's watcher fails if any original-band name appears on screen at any frame. It caught this while Pat opened Song details.
- [x] **OV-2 Fill practice band posted "Setlist not found" in band chat.** The sample setlist share was written before the new setlist reached the phone's list.
  - **Gets stuck:** a leader trying the app with a practice band. Their first chat shows an error card.
  - **Fix:** the share text is built from the new setlist itself.
  - **Proof:** TUT0 checks band chat shows PRACTICE SET A and never "Setlist not found".
- [x] **OV-3 The overview ran 123 s against a target of about 90 s.** Recut to **94 s**, keeping both rehearsal and flyer (Rich, 2026-12-04).
  - **How:**
    - each scene shows its result, and menu navigation happens between scenes;
    - Sam starts from search results;
    - the reorder is a quick drag and Save;
    - the flyer poster stays on screen before Share;
    - "Pat · bandleader" and "Sam · bass" labels replace three full-screen cards.
  - **Kept:** the 8:30 change on Sam's phone through to the right setlist, the closing card, and Voice A at its natural pace (59 s of speech).
- [x] **OV-4 A band can't be renamed.** No screen changes a band's name after Create my band. **Fixed Dec 20 (beta plan):** Mates ⋮ → **Band name** (owner only, as the rules already allowed). It trims extra spaces and allows up to 60 characters. Every bandmate's open app follows the name live (the band record is now listened to, not read once). *Proof:* BV-NAME: Pat fixes "Harbour Stret Band", Sam's band bar and page title change without a reload, Sam (a musician) has no Band name item, and a reload keeps the name. *Still open:* Fill practice band still needs "Practice" in the name. The rules don't check the name's length on update (the client does); tightening that is a database-permission change for Rich to approve.
  - **Gets stuck:** a leader who mistyped the name or whose band changes its name. Also, Fill practice band only works on a band whose name includes "Practice", so a practice band can't later become a showcase band.
  - **Fix:** a Rename band item for the owner (Home ⋮ or the band bar), saved to the band and shown to every member.
  - **Proof:** a story where the owner renames and a member's band bar, chat header and next flyer show the new name.
- [x] **OV-5 The demo band has its own identity:** **Harbor Street Band**, with a round lighthouse-and-guitar badge logo and a band-on-stage picture, both supplied and approved by the bandleader on Dec 11 (fictional band and players; they replace the earlier shape-drawn art from `tools/tutorials/art/`, which is kept but no longer used).
  - Files: `samples/tutorials/overview/art/harbor-street-logo.png` (1024×1024, cropped to the badge's circle, transparent outside it, so no navy, white or checker corners) and `art/harbor-street-stage.jpg` (the square 1080×1080 version, JPEG 90).
  - Both are uploaded off camera through the app's own logo picker (Circle, Size on Home 0.7: the whole badge fills the logo panel's height) and Home photo picker. The photos tutorial (TUT-P) sets the same size on camera.
  - The square picture is used because Home's 4:3 fill keeps all five players (the 16:9 version cut the two outer guitarists in half); "Show the whole photo" shows it with side bars.
  - The flyer uses the same picture.
  - **Open:** at the band-bar coin and tab-header size (about 28–40 px) the badge's lettering can't be read; the lighthouse and gold ring still identify it. The app's separate app-icon/coin framing (Logo editor → icon target) could zoom the coin on the lighthouse; not done, since it adds a step to the recordings. Proof would be the band bar and tab headers in dark and light showing a recognisable mark.
- **Footage shortcuts (TUT0):**
  - the demo accounts, the band, its logo and Home photo, the songs (Quick Paste with recordings), Find missing times, the gig, the setlist, the proposal and Sam's answers, all made through the app's own screens off camera; the image files are handed to the picker by the test;
  - YouTube search, video lengths and thumbnails answered by a stand-in in the test;
  - the invitation link passed between phones by the test;
  - name labels and tap outlines added for the footage only;
  - the video's position read through `page.evaluate` in HELP1.

## Beta Dashboard and beta study (2026-12-04)
- [x] **BD-1 Rich had no way to see who uses the beta, where they go, for how long, and who stopped.**
  - *Built:*
    - a beta study each tester opts into on their own phone, with a plain notice, Not now, Stop, and Stop and delete;
    - a Beta Dashboard on the administrator account only, with Bands / People / Features views, 7 days / 30 days / full beta ranges, a band → tester drill-down, a path per session, time on screen apart from active time, workflow funnels counting people apart from tries, and inactivity filters.
  - Guide: BETA-DASHBOARD.md.
  - *Proof:* BS1–BS6 (time rules, statuses, funnels); R21.1–R21.5 (privacy rules); BD1 (two fictional bands, end to end, with the practical example).
- [x] **JOIN-1 Joining a band failed on about half of all dates.**
  - *The bug:* the new musician's colour was picked with `now >> 3`, which treats the time as a 32-bit signed number. It is negative for ~25 days out of every ~50, so the colour was `undefined` and Firestore refused the join ("Unsupported field value: undefined (found in field color)").
  - *Windows:* joins failed Oct 28 – Nov 21 2026, and would again **Dec 16 2026 – Jan 9 2027**: 7 joins in 8 fail, every musician, every band.
  - *Who gets stuck:* every musician opening an invitation link in those weeks; the outside-band beta on staging (still on 9f4d51c, which has the bug); and the original band's musicians if the switch lands then.
  - *Found:* BD1, where Sam's phone clock was set 20 days back.
  - *Fix:* a colour that never goes negative.
  - *Proof:* JOIN-1 checks every 6 h over two years at non-round times. The old formula fails 1,304 of those moments.
  - **Staging needs the fix before Dec 16.**
- [ ] **BD-2 Seconds just before the app is killed are lost if the phone never opens the app again.**
  - When the app goes to the background first (the normal case), the stretch is saved, and it stays on the phone until the server confirms it.
  - *Who it affects:* Rich, reading a slightly short time for a tester whose phone killed the app mid-screen.
  - *Proof of a fix:* a Service Worker or `sendBeacon`-style flush, tested by closing a page without a background event.
- [x] **BD-3 A band joins the beta when Rich adds its code; there is no "leave the beta" for a band.** *Fixed 2026-12-04:* Dashboard → band → **Remove this band from the beta…** (and Restore). Its musicians are shut out of the band at once, by the rules (R23.5) and on their open phones (GATE1). Original note: The administrator can delete `betaBands/{id}` (the rules allow it), but there is no button for it.
  - *Who gets stuck:* a band that wants out of the study as a whole. Each musician can already stop on their own.
  - *Proof:* a Remove band button, and a story where the band's musicians are no longer asked.
- **Shortcuts in BD1:**
  - the administrator document is created directly (Rich's console step);
  - Sam's and Quinn's phone clocks are set back (time passing);
  - one background event is simulated with `page.evaluate`;
  - band codes are copied by the test;
  - the privacy check reads the stored activity with rules off.

## Send feedback (2026-12-04)
- [x] **FB-1 Testers had no way to tell Rich what broke or what they wanted, from where they were.**
  - *Built:*
    - ⋮ → Send feedback as the last item of every tab's menu and of the song and flyer menus (Chat gained a ⋮ for it);
    - three choices and one text box, with an optional screenshot the tester picks and previews;
    - the context shown before sending (where, build, time, who);
    - reports wait on the phone and send once (id made on the phone);
    - My feedback with statuses and fix notes;
    - the Feedback inbox in the Beta Dashboard: filters, grouping with original words, status, fix build and note, links to the tester's activity.
  - Guide: FEEDBACK.md.
  - *Proof:* FB-U1–FB-U6; R22.1–R22.5 (beta bands only, one copy, own reports only, admin-only status); FB1 (two fictional bands, end to end).
- [x] **FB-3 Found while testing: a report showed "Sent" while the phone was offline.** The tester's own list counted the phone's unconfirmed copy as sent. Now only what the server has counts. FB1 goes offline before Send.
- [x] **BD-4 Found while testing: Add a band could fail with "That doesn't look like a band code".** After the first band was added, the list refreshed and wiped the second code Rich was typing. This was also the cause of BD1's failure in the full suite on d8ad493. The typed code now survives the refresh.
- [x] **FB-6 OB1's "only band data" check now allows the beta lookups.** Each one is the account's own (band in the beta, its study answer, administrator check, own feedback and activity), and private by the rules (R21, R22). The full suite on fecedf2 failed OB1 on these reads, which are new by design; no r968 collection is allowed.
- [x] **FB-2 The band app has no automatic build stamp.** **Fixed Dec 20 (beta plan):** `OOT_APP_BUILD` now reads the `oot-build` commit that both builds (live and staging) already put in the page, so it reads `band-<commit>`, the same commit ⋮ → App version shows; a page run straight from the repo reads `band-dev`. *Proof:* PUB1 checks the published page's build against its commit; FB1 unchanged.
  - *What happens:* reports carry `OOT_APP_BUILD`, a line in `index.html` that must be bumped at each deploy. The original app's Build Version string hasn't changed since July and can't tell band-app builds apart.
  - *Who gets stuck:* Rich, if a deploy forgets the bump: "Fixed in build …" would name a build testers already have.
  - *Proof of a fix:* the deploy script stamps the build (commit and date), and ⋮ → Build Version shows the same value.
- [ ] **FB-4 From inside a chat conversation, Send feedback is one step away.** The Chat ⋮ sits on the chat list; a thread's header has no ⋮.
  - *Who gets stuck:* a tester reporting a chat problem from a thread taps ‹ first, and the report says *Chat*, not the conversation.
  - *Proof of a fix:* a ⋮ in the thread header with Send feedback, and FB1 checking where it says it came from.
- [ ] **FB-5 Other sheets (Gig details, rehearsal, invitations, suggestions) have no ⋮ entry of their own.** A tester closes the sheet, or uses the tab's ⋮ underneath, which reports the tab rather than the sheet.
  - *Proof of a fix:* entries on those sheets' ⋮ and a where-check per sheet.
- **Shortcuts in FB1:**
  - the administrator document is created directly;
  - band codes are copied by the test;
  - the offline switch is Playwright's;
  - the screenshot is handed to the file picker;
  - the one-report and no-song-text checks read stored reports with rules off.

## Private-beta gate and protection plan (2026-12-04)
Rich's protection plan before inviting outside bands. The security findings, the plan to make development private, the console checks, costs and the ownership checklist are in a **private** document given to Rich. They are not repeated here, because this repository is public. Guide: BETA-DASHBOARD.md; terms: BETA-TERMS.md.
- [x] **BETA-G1 Usage reporting was opt-in, so a band could be in the beta with no reporting, and a bandleader's band was used by people who never saw the terms.**
  - *Built:* each musician sees the beta screen (Join beta / Decline) before a beta band opens. Decline returns to the band list. Leave the beta (and Leave and delete my usage history) is in Home ⋮ → About the beta. Notice version 2, so earlier "yes" answers see "The beta terms have changed" before anything new is collected. Revoke one tester and remove a band are in the dashboard.
  - *Enforced by the server:* `betaClear` in `workspace-proof/firestore.rules`. Every read and write inside a beta band needs the musician's own current acceptance, not revoked, and the band not removed. Only that account can write its answer.
  - *Proof:* R23.1–R23.6 (rules); GATE1 (two fictional bands, an ordinary member, a revoked tester, a removed band, the administrator; a direct read and write from the revoked tester's signed-in phone is refused); BD1 and FB1 updated; BS-G (unit).
  - *Shortcuts in GATE1:* the administrator document and Pat's earlier notice-1 answer are written directly; band codes are copied by the test; activity is read with rules off; `page.evaluate` makes direct database calls standing in for a tampered phone.
- [x] **BETA-G2 The builds published files the page never loads (old r9NN files that are not app code), the internal planning folders and `tools/`.**
  - *Fix:* `staging/build-staging.mjs` and `production/build-live.mjs` ship a `*_rNNN.js` file only if the page loads it, and skip the planning folders and `tools/`.
  - *Proof:* SB1 and PUB1 list the shipped `*_rNNN.js` files (exactly the two the page loads). PUB1 first caught that the published page versions file names (`?v=`).
  - The files are still on the public `main` branch and in its history. **Removing them needs Rich's approval.**
- [ ] **BETA-G3 Staging still runs the build from before the gate.**
  - *Who gets stuck:* outside testers, who would see the old opt-in card and no Join beta / Decline.
  - *Proof of a fix:* Rich deploys with `staging/deploy.sh` and runs the Galaxy test in the private plan (Decline → band list → Join beta → revoke from the PC → "Your beta access has ended" on the Galaxy within seconds).
- [ ] **BETA-G4 Anyone with a staging account can create a band that isn't in the beta and use the app untracked.** **Same fix as SEC-1** (the staging build copies these rules); applies on the next `staging/deploy.sh`, after which an outside bandleader needs a `bandStarters` entry before starting their band.
  - *Who it affects:* Rich, if the staging link spreads beyond invited bands. Nothing is collected from such bands, so it is an access question, not a privacy one.
  - *Proof of a fix:* Rich's decision first (an allow-list of beta accounts, or create-band only by invitation on staging), then a rules test that an unlisted account can't create a band on staging.
- [ ] **BETA-G5 Open listeners after revocation are proven on the emulator only.** The emulator stopped an open listener with permission-denied (R23.6). The app closes the band itself regardless. The real service is checked by the Galaxy test.
- [x] **LIVE-1 Close the original app's database (option C).** Done by Rich on 2026-12-05: fresh private backup, closed rules deployed, `check-public-access.mjs` reported every signed-out read, list and change refused on all 21 collections, the after-close backup verified, and the temporary key deleted (reported by Rich; Claude did not see the live outputs). Tested beforehand: SW3, `test:rules:closed`, CLOSE1. The band's records stay in place; the original app opens empty.
- [x] **LIVE-3 Restore one lost record from a private backup** (built 2026-12-05). `workspace-proof/migration/band-backup.mjs`: `backup` (reads the whole band into an owner-only file outside the repository), `list` (offline), `restore` (dry run with the fields that differ and a fingerprint; `--apply --plan --confirm "<project>/<band>/<record>"` writes only that record). Procedure: `production/RESTORE-ONE-RECORD.md`. *Proof:* SW4 (a deleted payout, an overwritten setlist and a deleted setlist with its song order, break and linked gig come back; a gig edited after the backup keeps its edit; every other record unchanged; a second run changes nothing; a wrong confirmation or a stale fingerprint writes nothing). *Shortcuts in SW4:* the band and its records are written directly; the tool runs against the emulator with the test switch instead of a key. Still open: the first real backup right after the copy (SWITCHOVER step 7b). It restores from the new app's backups, not from the old app's export.
- [ ] **PUSH-1 Staging push sender targets band member IDs, while the new app registers phones by account ID.** `staging/push-worker/worker.mjs` sends to `external_id` = the roster member ID; `index.html` logs phones into OneSignal with the account uid. Joined musicians' member IDs equal their uid (rules R19.4), so they match today, but a musician without an account gets a request no phone answers, and the guarantee rests on that equality. Fix before lock-screen alerts go live: send to the roster record's `uid` only, skip members without one, and add a worker test with two bands that each have a musician with the same r968 number, proving the alert reaches only the intended musician. Also open: no limit on repeated sends beyond the per-change idempotency key.
- [x] **PUSH-2 The original app's push sender (live Cloudflare worker) takes requests with no sign-in.** The original page posts member numbers to it with no credential, so the worker cannot tell the app from anyone else (an Origin header is easy to fake outside a browser). Its source isn't in the repository and its live status is unverified. Who gets stuck: any musician who could receive a fake alert. Fix: confirm what the live worker checks (Cloudflare dashboard → Workers → its code), then disable it when the database closes (the original app can no longer use it meaningfully) or require a signed-in sender. *Closed 2026-12-08 (Rich, Cloudflare dashboard):* the worker `oot-push` had no requests in the previous 24 hours; both its workers.dev addresses (production and preview) are now turned off. The code and settings are kept, and it can be turned back on with the same switches. It stored an `FCM_SERVICE_ACCOUNT` secret, most likely the `firebase-adminsdk` key deleted under SEC-3, which also stopped its Google side.
- [x] **LIVE-2 Saved conversation pages removed from the published branch** (2026-12-05). None was loaded by the app; the old and new pages were compared in a browser, with no missing files or errors. Still open: verifying the live site from a signed-out browser (this session's network can't reach it), and the copies in history and the 11 old branches (cleanup plan pending Rich's approval).
- [x] **FLY-R1 Saved flyers from the original app (found by Rich, 2026-12-05).** Changing only the capital letters of a venue name sent the gig to Update flyer, which opened the editor, and Print drew a generic design instead of the original poster.
  - *Fix:* capital letters and spacing alone are the same venue, date or address (`js/oot-gig-change.js`). An original poster always opens as the original: View, Share, Print, Download and the feed image use its exact file. A real change is listed under the poster ("The original artwork stays until you choose to replace it"); **Make a new design…** asks first, and the original is kept as version 1 under ⋮ → Earlier versions.
  - *Proof:* FO1 (owner and a bandmate who joined by invitation: VIEW FLYER after a case-only change, the original on screen, a byte-identical download and a print of the original size; a real venue change, Keep the original, Make a new design, Earlier versions), MIG3 updated, gig-change unit tests, FR1–FR5.
  - *Shortcuts in FO1:* the migrated flyer and fictional artwork are written directly (as the copy tool would); the bandmate's invitation link is read by the test.
- [x] **FLY-R2 Compare Rich's five saved flyers with his backup before the live switch.** `rehearse-offline.mjs` now prints one line per flyer (same image or not; VIEW or UPDATE and why; on the original calendar or not) and writes a private `flyers.html` with both images. Who gets stuck: a bandleader whose poster differs or shows UPDATE after the move. Proof: Rich's rehearsal prints *same image · VIEW FLYER* for all five. **Done 2026-12-05 on `9125a5a` (reported by Rich):** all five byte for byte, artwork recognized side by side, the gig he first reported shows View flyer, `Problems: 0`.
- [x] **FLY-R3 A gig with a saved flyer was missing from the old local preview.** The preview served today's copies of two scripts; it now serves the original app's own (only icons differed, so they are unlikely to be the cause). The likely cause is a gig the original calendar can't list (no text date), which the rehearsal now reports by gig number. Proof: Rich's rehearsal output for that gig. **Resolved 2026-12-05:** every original calendar gig appeared on the new calendar in Rich's rehearsal with the original app's own scripts.
- [x] **BD-R1 Beta Dashboard: a band code typed while the list refreshed could vanish** (found by the full suite on 2026-12-05, FB1). After a band was added, the refresh rebuilt the code box, so text typed at that instant went into the old box and Add reported "That doesn't look like a band code." Who got stuck: Rich adding several bands quickly. *Fix:* the box itself is kept across refreshes (text, cursor and focus), and cleared only after its band is added. *Proof:* FB1, BD1 and GATE1, three runs each.

## Security pass for the private rollout (2026-12-05)
- [ ] **SEC-1 Only approved accounts start a band; invitations work as before.** Until now any signed-in account could create a band (SWITCH-6, BETA-G4).
  - *Superseded on the work branch (Dec 10) by BAND-START-OPEN:* no approval step; any signed-in account starts up to 3 bands, and a `bandStarters` entry now lifts that cap instead of granting the start.
  - *Built:* a band is created only by an account with a `bandStarters/<its uid>` document. Rich adds that document in the Firebase console; no app account can create, change or list one (an account can read only its own). Joining by invitation and "Are you Ed?" need nothing new. An account that isn't approved and taps **Create my band** sees *Starting a band is by invitation for now* (no band made; open your bandleader's link; ask to be approved), with **Back to Create my band** for after approval.
  - *Who it affects:* a stranger who signs up at the usual address (or the staging link) gets an account but no band, and sees nothing of Out of Time. Ed and the other musicians sign up, open their link, join their existing roster entry, and nothing else changes. Rich only needs a `bandStarters` entry if he wants to start another band (a practice band); Out of Time already exists.
  - *Proof:* rules R24.1 (a new account can't start a band by the app, by a hand-made batch or by the band record alone; can't approve itself; members and owners can't approve anyone; once approved the same request works), R24.2 (a signed-in account with no invitation can't read, list, add, change or delete anything in any of the band's 37 kinds of record, can't list bands or memberships, and can't make itself a member), R24.3 (an invited musician who isn't approved joins once, a second open adds nothing, claims the original-app roster entry once, can't start a second Out of Time; no extra band). R14 now approves its two band leaders first. R24.1 and R24.3 fail against the old rule (mutation check). UPG runs the whole upgrade with the real rule: Rich (approved) creates the band; Amy, Rachel, Zach and Ed join by invitation and claim their entries; Nova (not approved) is refused with the new screen and no band, then approved and starts her own band (UPG6). PUB1 approves Rich before he creates the band.
  - *Shortcuts in these tests:* the `bandStarters` entries are written by the test (standing in for Rich's console step); uids are looked up from the sign-in emulator; every other browser test runs with a test-only rule letting any account start a band (`composeBrowserRules`, named there).
  - *Live:* `production/firestore.r968-closed.rules` regenerated; compared with the file Rich deployed (`3463d2c`), only these lines change. Deploying it needs Rich's approval and his PC (Firebase CLI).
- [x] **SEC-2 No private keys or tokens in the repository's history.** All 14 remote branches and 1,492 commits were searched for private keys, service-account files, client secrets and GitHub, Slack and AWS tokens: none. The only key in history is the Firebase web key in `index.html`, which every visitor's browser receives by design; the database rules are what protect the data. *Still open (SEC-4):* the old files and saved conversation pages removed from `main` are still in history (LIVE-2, BETA-G2); removing them rewrites history and needs Rich's approval.
- [x] **SEC-3 The temporary migration keys: confirm none is left.** The tools read a key only from outside the repository (`~/oot-private`, gitignored with `*service-account*.json`), and the procedure deletes the key file and the service account after each run (SWITCHOVER step 10). Rich reported deleting the read-only key (LIVE-1) and the write key *file* (SWITCH-8). Not yet confirmed: that the service accounts themselves are gone. *To prove:* Google Cloud console → IAM & Admin → Service accounts for the live project shows no account made for the export or the copy (only Google's default ones), or each one listed has no keys. Works in a phone browser. *Closed 2026-12-08 (Rich, console screenshots):* `oot-live-copy` and `oot-r968-export` deleted; the `oot-r968-reader` key deleted (the account is kept; the backup steps make a fresh key when one is needed); a full-access `firebase-adminsdk` key created 2026-04-24, used by nothing in the project, deleted. The two remaining accounts show **No keys**. No private key appears anywhere in the public repository's history (searched all branches).
- [ ] **SEC-4 Restrict the Firebase web key to the app's address (optional hardening).** It's public by design, but an unrestricted key can be used from other websites to call Firebase sign-up. *Fix:* Google Cloud console → APIs & Services → Credentials → the browser key → Website restrictions: the usual address (and the staging address in the staging project). *Proof:* the app still signs in at the usual address after the change. Needs Rich's approval (a live change).
- [ ] **SEC-5 The Beta Dashboard and platform administration are Rich's alone (Rich, Dec 5).** *Who gets stuck if wrong:* any beta band owner or musician could see other bands' rosters, usage and feedback, or approve themselves. *Finding:* the dashboard's data is already limited by the database rules to an account with a `betaAdmins/{uid}` record, which only the Firebase console can create; band owners and musicians are refused every read the dashboard makes (all beta bands, other musicians' beta answers and usage, all feedback, other bands' rosters and invitations) and every platform switch (making an administrator, approving band starters, adding or removing a beta band, revoking a musician, marking feedback). Monitoring includes the owner's own musicians: a band owner can't read their own band's usage or feedback either. The menu item is only a convenience; hiding it isn't the protection. *Proof:* rules test R25 (Rich / another beta band's owner / an ordinary member; R25.3 the owner still invites, revokes and changes roles in their own band), which fails when the admin check is weakened (mutation run, Dec 5); browser story DA1 (three phones: Rich's Home ⋮ lists Beta Dashboard and it shows the other band; the owner's and member's menus don't, and opening it from developer tools or asking the database directly is refused). *Where Rich opens it:* Home ⋮ → Beta Dashboard, signed in with the account that has the `betaAdmins` record **in the same Firebase project as the app he's using** (today that record exists on staging only; for the live app it is created in the live project's console: Firestore → betaAdmins → document id = Rich's account id). *Kept out of:* beta-user tutorials, Help previews and release notes.
- [ ] **WN-1 What's New for private bands (Rich, Dec 5).** *Finding:* the original app has Home ⋮ → What's New (a hand-edited list in index.html, `WHATS_NEW_LOG`; newest entry July 17, 2026; written as build notes such as "Upload index_r910.html"), but private bands' Home ⋮ doesn't show it at all. *Who gets stuck:* every musician after the switch, who can't find out what changed. *Fix:* What's New in the private bands' Home ⋮: plain-language notes grouped by release date, newest first; what shipped since that person last looked shown first; older entries browsable; the original app's history kept under "Earlier (the original app)"; updating it is a step of publishing every user-facing release; Rich's private administration changes go to a separate internal log, never to What's New. *Proof:* a browser story that a returning musician sees only what's new since last time, then browses older entries; a check that fails a release whose notes are missing.
- [ ] **PV-1 One tap on a portrait shows it large (Rich, Dec 5).** *Finding:* on Mates, tapping your own photo opened My Portrait with the photo about the size of the thumbnail; tapping a bandmate's photo in a private band opened the original app's image viewer, which only knows Out of Time's own pictures (wrong photo, or nothing); in Chat a portrait did nothing. *Who gets stuck:* every musician who wants to see who a bandmate is, and a leader setting a not-yet-joined musician's photo. *Fix (on the work branch):* the photo first, centred, about half the phone's width, all of it showing (the portrait as the musician framed it, the sharpest version kept); your own (or, for a leader, a musician from the original app who hasn't joined yet) has the picture choices, credit and Save underneath; anyone else's opens large with who can change it; the same tap on a message's portrait and a conversation's header in Chat; edit permissions unchanged. *Proof:* PV1 (own, another member's, a migrated member's; Mates and Chat; leader and member) with 390×844 screenshots in samples/portrait-view/. *Still open:* the Chat conversation list's portraits open the conversation (one tap there means "open"); real-phone check pending with READ-6.
- [x] **R968-UI-1 "Is Ed Brooks really Ed Brooks?" looks like a delete.** *Fixed on the work branch (Rich's wording, Dec 5):* "Link this account to Ed Brooks?" showing the account and the roster entry, Link account and Cancel, no trash icon or red; lesson footage re-recorded. Found in the create-band lesson footage: confirming a musician from the original app shows a trash icon and a red Confirm button, the app's look for deleting. *Who gets stuck:* a bandleader who hesitates or taps Not yet, so the musician's history doesn't move over. *Fix:* the confirm look (no trash icon, the usual primary button). *Proof:* the TUT-C frame and a check of the dialog's icon and button class.
- [x] **R968-UI-2 "From r968 · not joined yet" on Mates.** *Fixed on the work branch:* "Not joined yet" (Rich's wording), and the invite details say the musician's band history is connected when the leader confirms their account. "r968" is the original app's build number, meaningless to musicians. *Fix:* "From the original app · not joined yet". *Proof:* the Mates badge text in TUT-C/PV1.
- [ ] **SOC-1 Home's Facebook and Instagram: Back didn't come home (Rich's Galaxy, Dec 5).** *Finding:* each tap opens the link once (no double open in the code), but as a new browser tab; Android then hands that tab to the Facebook or Instagram app and the tab stays behind, so Back goes app → leftover tab → Out of Time (Facebook: two Backs). Instagram's link was a copied share link (`?igsh=…`), and Back into its leftover tab sent it to Instagram again, so Back never came home. The live app has both (its two links are typed into the page). *Who gets stuck:* every musician who taps a band's social button on Android. *Fix (work branch):* one opener for the original app's and private bands' buttons. Android: an intent: link straight to the app (the page in place if the app isn't installed), so no tab is left. iPhone: the plain link, once (iOS shows ◀ Out of Time at the top left). A quick second tap is ignored, and tracking extras are dropped from the original app's links and from links a leader saves. *Proof:* SOC1 (Galaxy and iPhone settings in Chromium: one launch per tap, no leftover tab, clean links, Home kept); HK1 and Back-navigation stories still pass. *Not verified on a real phone:* what Android and iOS do after the hand-off. Needs Rich's Galaxy and an iPhone on staging: tap each button, then one Back (Android) or ◀ Out of Time (iPhone) should land on Home. Facebook's app must accept the profile.php?id= link; if it opens the browser instead, Back still returns in one step.

## Moving Out of Time to the updated app at the usual address (2026-12-05)
- [x] **SWITCH-1 The switch-over steps would have reopened the old database.** `SWITCHOVER.md` still said to deploy the *open* rules before the day (and the locked ones on the day), written before the database was closed. Either would make pay, contacts and chat public again. *Fix:* the steps now deploy no rules file at all (the closed rules already contain the band app's rules), only the index; the after-close export is the final export; rollback never reopens (SW1 now ends with the closed rules refusing an old phone's read and write).
- [ ] **SWITCH-2 The index the app needs to find a musician's bands is not on the live project.** Rich deployed rules only (`--only firestore:rules`); `firestore.indexes.json` holds a collection-group exemption on `memberships.uid`, which the sign-in band list (`OOT_BAND_SETUP.myBands`) needs on the real service. Who gets stuck: every musician, including Rich: after sign-in the app shows "Couldn't load your bands" (with Try again; it does not offer to create a duplicate band). The emulator doesn't enforce indexes, so no local test can prove it. **Confirmed missing by Rich 2026-12-05** (Firestore → Indexes → exemptions list empty). *Proof of a fix:* `firebase deploy --only firestore:indexes --config production/firebase.closed.json` (with Rich's approval), the exemption visible in the console, and Rich's band appearing after sign-in at the private preview.
- [x] **SWITCH-3 A scheduled Cloud Function may still read the old collections and send alerts.** `functions/index.js` defines `proposalReminderSweepScheduled`, which reads r968's `proposals`, `members` and `notifprefs` with admin access (closed rules don't apply to it) and sends reminders. Whether it is deployed on the live project is unknown. Who gets stuck: musicians reminded about old proposals after the switch. *Check:* Firebase console → Functions (read-only). **Checked by Rich 2026-12-05:** the project is on the free Spark plan, which can't run Functions; the page offers "Upgrade project" and lists none. Nothing to disable. Rich keeps the free plan, so this code stays undeployed.
- [x] **SWITCH-4 Seven gig details with no calendar event: no action needed.** They are leftovers of gigs deleted in the original app (one of its two Delete paths removed only the event). Neither app shows them; the new app loads them but never lists them, and nothing points to them (setlist links check: PASS; payouts are separate records). They are copied as they are and stay in the private export. The rehearsal now also reports whether any of them has a debrief, agenda, flyer or setlist attached; if Rich's next run lists one, look at that gig before the switch.
- [ ] **SWITCH-5 No lock-screen alerts after the switch.** The published build turns off the original app's alerts in band mode, and no sender for the new app is set up on the live project. The original app's alerts already stopped when its database closed, so the switch takes nothing away; in-app notices still work. Lock-screen alerts come after the notification review (PUSH-1).
- [ ] **SWITCH-0 Sign-in isn't set up on the live project.** Authentication shows "Get started" (checked by Rich 2026-12-05). Who gets stuck: everyone; nobody can make an account at the usual address. *Fix:* Authentication → Get started → Email/Password on; then the usual address under Authorized domains. Both work on the free plan. *Proof:* Rich signs up at the private preview. **Progress 2026-12-05:** Email/Password enabled by Rich; the usual address not yet authorized (only the three default domains).
- [ ] **SWITCH-6 Once sign-in is on, anyone can make an account and an empty band in the live project.** **Built and tested 2026-12-05 (SEC-1); waiting for Rich's approval to deploy.** The rules let any signed-in account create a band with itself as owner (needed for the first-run flow). Such an account can't see or join Out of Time: every band record needs a membership, which only an invitation or the owner grants. It only uses free-plan quota. Not a switch blocker. *Fix later (a rules change, Rich's approval):* create-band only for listed accounts on the live project, as BETA-G4 proposes for staging; proven by a rules test that an unlisted account can't create a band.
- [x] **SWITCH-7 The preview build refused on Windows: `Band.png` and `band.png`** (found by Rich, 2026-12-05). Git tracked two different images whose names differ only in capitals; Windows keeps one file for both, so every fresh checkout showed `M Band.png` and the build's clean-copy check (kept) refused. Neither file is used by the new app or the original one. *Fix:* both removed from the branch (Rich: old images, superseded in the original app, not wanted; still in Git history). `build-live.mjs` names any such pair instead of failing on a modified file. *Proof:* `switchover-tools` unit test (no pair in the repository; a throwaway repository with the pair is caught). *Still open for publishing:* the published branch (`main`) still has both names, so a Windows checkout of it has the same problem; the publish step must remove `band.png` there (tracked with the publish procedure).
- [x] **SWITCH-8 The live copy into Out of Time (`out-of-time-k9yi`)** (Rich, 2026-12-05). Read-only dry run: 824 new, 1 updated (members), 0 removed, 0 conflicts, 0 problems, fingerprint `a37d473e295a9b19`; no payout records (the rehearsal confirmed the original app had none). Applied with that fingerprint; the follow-up dry run showed 825 unchanged and nothing to do (reported by Rich). First band backup taken and the write key file deleted (Rich). **Published by Rich 2026-12-05:** `main` is now `9251c03` ("Publish the upgraded app", build `07fc797`); the rollback point is `fb266d0`.
- [ ] **SWITCH-9 A dry run with nothing to write still prints "To write exactly this plan, add --apply …".** Harmless (applying would write nothing) but confusing at the moment Rich is checking the copy. *Fix:* print "Nothing to write" instead when the plan is empty; proven by SW1's rerun asserting the wording.
- [x] **ICON-1 The phone home-screen icon was the band photo, cropped by Android** (Rich, 2026-12-05). The published app's `manifest.json` used `icon.png` (the band photo) for every size and as Android's cropped ("maskable") icon, and `index.html` used it for the iPhone icon and browser tab. Rich wants the round Out of Time logo without its white corners. *Fix:* `production/app-icon/make-icons.py` cuts the original artwork (`Logo.png`, read only) out on its circle and writes `icon-192.png` and `icon-512.png` (see-through corners), `icon-maskable-512.png` (Android: Chrome shows only the middle 87.3% of this image, per its `WebappsIconUtils`, so the logo's circle is drawn at 87.8% and the blue reaches the edge of a round icon with no ring; on a rounded-square icon shape the corners carry on the logo's edge blue; revised 2026-12-05 after Rich's Galaxy reference: the first version showed a dark ring) and `apple-touch-icon.png` (180, solid and full-bleed the same way; iPhones turn see-through corners black); the manifest and the two `<link>` tags point at them; the staging build still swaps in its own icon and doesn't ship these. In-app artwork (`Logo.png`, `logo.jpg`) unchanged; `icon.png` stays in the repository for old copies. *Proof:* `switchover-tools` unit test SW-U5 (sizes, see-through corners, maskable solid, links, Logo.png/logo.jpg untouched); staging build test SB1; Android preview approved by Rich before publishing. *Publishing it:* a rehearsed publish onto `main` at `9251c03` changes 7 files: the 4 icons added, `index.html` (the two icon links and the build stamp), `manifest.json` and `BUILD.txt`; rollback point `9251c03`. *Who still sees the old icon:* a phone that already installed the app keeps its icon until Chrome refreshes the installed app (it checks the manifest from time to time while the app is opened, up to about a day) or the musician removes and re-adds it; an iPhone only by removing and re-adding it to the Home Screen.
- [x] **LOGO-T1 A white edge round the band logo on Calendar, Setlists, Chat, Mates and Pay; Songs looked right** (Rich, 2026-12-05). The band-logo rule for the tab headers gave the logo a white background inside its 3px round frame; only Songs had its own navy rule, which won. Home's big logo had a second, separate white edge when the logo was saved as a Circle: a round emblem slightly taller than wide (Out of Time's) keeps thin slivers of its white or checkerboard square at the rim. *Fix:* every tab header uses the Songs styling (navy behind, 3px inside the frame, the whole logo), in both themes; Home clips a round logo just inside the last light pixels at its rim (saved logos too, no re-upload). Songs unchanged. *Proof:* `browser/tablogo.browser.test.mjs` TL1: a bandleader adds a round checkerboard logo (Circle), then Out of Time's original logo, and each of the seven tabs is photographed at Galaxy size in dark and light; the ring just inside the logo's edge has no near-white pixels on any tab (before the fix: 75% on five tabs, and the arc on Home). Shortcuts named in the test (band designated through `addInitScript`; files via `setInputFiles`).
- [x] **READ-1 Hints in empty fields were the browser's own grey** (found by the phone audit PA1, 2026-12-05, after Rich: "One of our iPhone users switched to light mode because he had trouble seeing parts of the app"). The sign-up form (name, password) and the chat box set no hint colour: Chrome's #757575 measured 3.9–4.2:1 on the dark fields, and Safari's default hint grey is fainter still, so on an iPhone in dark mode they are close to invisible. Who gets stuck: a musician joining from an invite (what goes in each field) and anyone writing in chat. *Fix:* one hint colour for dark fields and one for light fields; the sign-up screens stay dark in both themes. *Proof:* PA1 measures every empty field's hint against the pixels behind it on three phone sizes in both themes (before: 3.93 and 4.19; after: none under 4.5).
- [x] **READ-2 White numbers on the light red badges** (unread count in Chat, Calendar's proposal badge, the announcements bell, Cancelled tags, red confirm buttons): white on #ff4757 is 3.3:1 at 9–10 px. *Fix:* the red behind white text is #d92638 (4.9:1). *Proof:* PA1 (the Chat badge measured 3.34 before; passes after).
- [x] **READ-3 "Add setlist" on a gig without one, light mode** measured 4.49:1 (another rule's gold won over the light-mode colour). *Fix:* the light-mode rule wins. *Proof:* PA1.
- [x] **READ-4 Frosted-glass sheets and menus without Safari's prefix.** 13 sheets (Gig details, Song details, the setlist and Mates ⋮ windows, Display Mode, the share chooser and others) set `backdrop-filter` without `-webkit-backdrop-filter`, which iPhones before iOS 18 need: there the busy screen behind a sheet shows through unblurred. Found by reading the styles (Chromium can't show it). *Fix:* the prefix added beside each. *Proof:* a scan of index.html finds no rule left without it; to be confirmed on a real iPhone (see READ-6).
- [x] **READ-5 Typed text in fields: checked, nothing to fix.** Safari draws a field's text black when the app sets no colour, unreadable on a dark field. A scan of every field in the app (including closed sheets) in both themes found every field sets its own colour. PA1 also measures typed text (sign-up form, chat box).
- [x] **READ-7 Banner initials always black.** The pop-up notification banner drew a member's initials in black on their own colour, so a bandmate with a dark colour (navy, purple) got unreadable initials. *Fix:* black or white, whichever reads better on that colour. *Proof:* PA1's contrast scan; the audit also now ignores labels that move or vanish between its two screenshots (the banner closes itself on a timer), and leaves the banner's ✕ out of the same-actions comparison.
- [ ] **READ-6 Not tested on a real iPhone or Android phone.** PA1 runs Chromium at iPhone (390×844, 375×667) and Galaxy (412×915) sizes with an iPhone's Safari user agent; Safari's own drawing (WebKit) isn't covered. *To prove:* the bandmate who switched to light mode opens the app in dark mode on his iPhone after the next publish and says whether the screen he remembers now reads well; ask him which screen it was.

## One song lookup: Add New Song, Suggest a Song, Find missing details (2026-12-06)
- [ ] **LOOK-1 "Search isn't set up yet" in the published app, and a song's details typed by hand** (Rich, Dec 5). *Why:* the live build is made without `production/youtube.json`, so it has no YouTube key; Find says so. Pasting a YouTube link works without a key (its title comes from YouTube's oEmbed, which needs none), but search, the runtimes beside results and Find missing times need the key. BPM, the setlist length and lyrics were always typed by hand, and the video's runtime was written into Duration as if it were the song's length. *Who gets stuck:* every musician adding or suggesting a song; reviewers of a suggestion had only the video; an accepted suggestion arrived in Songs with no length or BPM. *Fix (work branch):* one lookup (`js/oot-song-lookup.js`) in three places. Add New Song shows up to three versions, each with its runtime and ▶ to preview. The chosen one fills blanks with title, artist and the length for setlists from MusicBrainz's matching studio recording, BPM from GetSongBPM, and a lyrics page only when MusicBrainz links one to the song, each naming its source. The video's runtime is shown apart and saved as `ytLen`. Suggest a Song uses the same lookup, so reviewers see the recording and its details, and Accept carries them, including the suggester's corrections, into Songs. Find missing details works for one song (Song details) and for many (Songs ⋮), starting from saved recordings with no YouTube search: clear blanks come ticked and are filled together, a different value stays the band's unless ticked, and two studio versions or a value not found are flagged. Rules accept the suggestion details with checks (R20.5). *Proof:* LOOK-U1–U7 (unit), R20.5 (rules), LOOK1 (Rich and Sam on 390 px phones; screenshots in `samples/song-lookup/`; every provider answer is a demo stand-in). ST1 and GR1 now expect the note "Video runs 4:12 · used as the length for setlists…". *Waiting on Rich:* provider keys and the live rules change (song-lookup-providers.md). *Not verified:* the real providers' answers. The format and limits are from their documentation and haven't been tried from this environment, which blocks those hosts.
- [ ] **LOOK-2 GetSongBPM's key can't be limited to our address.** Unlike the YouTube key (limited to the app's address in Google Cloud), a GetSongBPM key in the page can be copied and used elsewhere against our 3,000-requests-an-hour allowance. *Who gets stuck:* nobody until someone abuses it; then BPM lookups stop until the hour resets. *Fix if it happens:* a new key in `production/bpm.json` and a publish. *Proof:* none needed now; noted so it's a known trade-off.
- [ ] **LOOK-3 Search results first page is three, then More results.** YouTube's search costs 100 of the 10,000 free daily units whatever the page size, so about 100 searches a day across all bands. *Who gets stuck:* if more than about 100 searches happen in a day, search stops until midnight Pacific time (the message says so; pasting a link still works). *To prove before more bands:* count searches in the Beta Dashboard for a week.
- [x] **ROLE-WORDS one role, two names** (found 2026-12-06 while writing the roles lesson). A bandmate's role read "Musician" on Mates and in "Change role… Now: Musician", but "Member" on the band bar, in the band chooser and on the Roles sheet's buttons, and the invitation sheet said "join … as a member". A bandleader choosing between Admin, Member and Guest couldn't tell that Member is what Mates calls Musician. *Fix:* "Musician" wherever the role is shown (band bar, band chooser, Roles sheet, its help, the invitation sheet); the stored role is still `member`, so no data or rules change. *Proof:* TUT-M asserts the band bar and the Roles buttons (Admin · Musician · Guest); MB2 and the onboarding chooser expectation updated.
- [x] **PAY-GIG gig pay dated the day it was typed** (found 2026-12-06 while recording the pay lesson). + Log Gig Pay asked only for a venue and amounts and dated the entry today, so a bandleader logging Saturday's pay on Monday never saw Saturday's gig marked paid in Gig History (it matched by date), and the pay row showed "2026-12-02". Add also did nothing, silently, without a venue or amount. *Fix:* the form asks "Which gig?" (recent past gigs, newest first, already-paid ones marked "(pay logged)", or "Not on the calendar (dated today)"), opens on the latest unpaid gig with its venue filled in, and saves the gig's date and id; Gig History matches by that id (older entries still by date and venue); rows and the breakdown read "Wed, Dec 2" (the year only when it isn't this year); a missing venue or amount says "Add the venue" / "Add the gross pay". No rules change (pay entries already allowed extra fields). *Proof:* TUT-P; PC1 and MIG3 updated (PC1 picks "Not on the calendar" for a payout that isn't a calendar gig; MIG3 compares r968's dates read as dates).
- [x] **PAY-FIX no way to correct a payout** (found 2026-12-06). The rules let owners and admins change or delete pay, but nothing on screen did, so a payout typed wrong stayed in the band total and everyone's cut. *Fix:* an owner's or admin's payout breakdown has "Remove this payout…" (asks first, names the venue, date and net); musicians don't see it. Correcting is remove and log again; editing in place is not built. *Proof:* TUT-P (Sam has no Remove; Pat's Cancel keeps it; Remove takes it off Sam's total).
- [x] **CONTACT-SELF banner for your own contact** (found 2026-12-06). Adding a contact showed "New contact added" on the adder's own phone, as REH-SELF did for rehearsals. *Fix:* the phone that added it doesn't announce it; bandmates still get the banner. *Proof:* TUT-P asserts no banner on Pat's phone; the footage shows it on Sam's.
- [x] **READ-BY "Read by" offered to DELETE** (found 2026-12-06 while recording the chat lesson). Tapping a message's eye opened a dialog with a bin, CANCEL and a red DELETE button: something to read, presented as a decision to delete. Five other dialogs also fell back to a red DELETE button for actions that delete nothing: Sign out (older sign-in), Restore all hidden messages, Hide this message, Hide this announcement, Remove member. *Fix:* Read by has one OK button and no icon (a new information-only dialog); the others say SIGN OUT, RESTORE ALL, HIDE, HIDE and REMOVE (Sign out and Restore no longer red). "Confirm action?" when deleting selected messages keeps DELETE. *Proof:* TUT-H asserts Read by shows OK only, no Cancel, no icon; the chat, roster, multiband, onboarding and cleanup stories still pass.
- [x] **CONFIRM-ICON Every confirmation showed a bin** (found 2026-12-06 while recording the flyer and rehearsal lessons). "Send flyer to Harbor Street Band?" and "Confirm rehearsal?" had the delete icon, coloured blue. *Who got stuck:* anyone sending or confirming, reading the bin as "this deletes something". *Fix:* the bin stays for destructive confirmations; others show a check. *Proof:* TUT-Y and TUT-R read the dialog icon's shape before tapping Send / Confirm rehearsal; TUT-C still asserts no icon where it's turned off.
- [x] **FLY-DIMS The flyer share sheet gave the size twice**: "Full-screen story · 9:16 (1080×1920) · 1080×1920". Now "Full-screen story · 9:16 · 1080×1920" (the last size is the exported image's own). *Proof:* TUT-Y and FK1 assert the line for each format.
- [x] **REH-SELF Confirming a rehearsal announced it to the person confirming** ("New rehearsal" banner on Pat's own phone, seen in the footage). *Fix:* the confirming phone marks the new rehearsal as its own, as adding an event already did. *Proof:* TUT-R asserts no New rehearsal banner on Pat's phone after confirming.
- [x] **REH-CUE Home's "1 rehearsal response needed" couldn't be tapped** (found 2026-12-06 while recording "Find a rehearsal date"). The line was 11px tall, 10px text, and Home's header row (z-index 58) sat over it, so a tap did nothing; in a band it also sent the musician to the Calendar's old proposals card, which isn't on the Calendar any more. The count also read "2 rehearsal response needed". *Who got stuck:* every bandmate asked to vote, from Home. *Fix:* a 40px target above the header row, 12px text; in a band the tap opens the proposal waiting for the vote (or the list if several), as Calendar's "Vote needed" does; "responses" for more than one. *Proof:* TUT-R asserts the cue is at least 36px tall, that a tap at its centre reaches it, and that it opens the proposal with NEEDS YOUR VOTE.
- [x] **REH-TITLE A new proposal's title was prefilled with "Rehearsal"** (same recording). Typing a name put it in front of the word: "Run-through for Pier StreetRehearsal" went to the band. *Fix:* the field starts empty with Rehearsal as its placeholder; an empty title still saves as Rehearsal. *Proof:* TUT-R asserts the empty field and placeholder, and the saved event's title.
- [x] **REH-TIME A confirmed rehearsal showed 24-hour times on Home** (same recording): "Sat, Dec 12 · 19:00" while the proposal said 7:00 PM. Confirming copies the proposal's "19:00" into the rehearsal, and Home, the Agenda, the day card, share text and the cancel notice printed it as stored; it also sorted after every other event that day and never counted as over. *Fix:* one `_ootClock` that reads "19:00" as 7:00 PM, used by those displays and by the time sorting and end-time checks. *Proof:* TUT-R asserts Home's NEXT REHEARSAL reads "· 7:00 PM".
- [x] **PICK-1 Pick songs showed the setlist editor through its song rows** (found 2026-12-06 while recording "Build a timed setlist"). The picker's background was a gradient only 18% opaque at the top in dark mode, and 38% in light mode, so the editor behind it (the set's name, LINKED GIG, + ADD SONGS) showed through the rows a bandleader taps. In light mode the artist names and the PICK SONGS heading were yellow on a near-white background. *Who got stuck:* a bandleader building a setlist, reading song names over another screen's text; in light mode, artist names were close to unreadable. *Fix:* an opaque background under the same gradient (dark) and a solid light background (light); readable light-mode colours for the titles, artists, "(in set)" and the heading; "(in set)" lighter in dark mode. *Proof:* PICK1 (`browser/songpicker.browser.test.mjs`): in both modes the picker's background is opaque, and every song title, artist and the heading is measured against the pixels behind it at 4.5:1 or better (3:1 large); before the fix PICK1 failed ("the picker's background is opaque (rgba(0, 0, 0, 0))"). Screenshots: `samples/song-picker/`. *Shortcut:* light mode chosen by the saved Display Mode setting; colours and contrast read in the page.
- [x] **LOOK-4 A recording picked in Add New Song isn't the song's Practice recording; one accepted from a suggestion is** (found 2026-12-06 while recording the Find lesson). Add New Song → Find saves the chosen video as the song's YouTube link (the red icon by the title), so Song details still says "▶ No practice recording yet". Accept into Songs saves the suggested video as both. *Who gets stuck:* a musician opening a song the leader added with Find sees "No practice recording yet" right under the video the leader picked, and may think none was chosen. *Choice for Rich:* (a) Add New Song also fills a blank Practice recording with the chosen version, like Accept; or (b) keep Practice for the band's own reference and stop Accept from filling it. Recommendation: (a), never replacing a practice recording already saved. *Proof:* a TUT-F/LOOK1 check that Song details shows "▶ Practice recording" after Add New Song → Find → Save, and that an existing practice recording is kept. **Decided (Rich, 2026-12-06): (a).** *Fix:* in Add New Song and Suggest a song, the version picked with Find also fills the Practice recording when it is blank; it stays editable, and a reference already there (typed, saved, or an uploaded rehearsal recording) is never replaced; Accept into Songs carries the suggestion's version forward as before. *Proof:* TUT-F asserts Song details shows "▶ Practice recording" with the picked version, and that a practice link typed before Find is kept.
- [x] **CONFIRMED-WORDS "Confirmed" read as done** (found 2026-12-06 while writing the invitation lesson). After a bandleader confirmed a returning musician, the list said "Confirmed" and nothing said the musician's earlier direct messages and private notes had not moved yet: they move only when the band's copy from the original app runs again (then the row says Linked). *Fix:* the confirm dialog shows the account and the roster entry side by side and says when the history moves; its button reads "Confirm it's Ed"; the toast, the row ("Confirmed as Ed Brooks — their messages and notes move at the next copy"), the invite row and the claim screen say the same. *Proof:* TUT-M asserts the dialog, toast and row; TUT-J the claim screen.
- [x] **R968-SHARE a returning musician's link could only be copied** (found 2026-12-06). Invite a musician offers Share… (the phone's share sheet, to send by text); the link made in Musicians from the original app could only be copied and pasted. *Fix:* the same Share… button on that row where the phone has a share sheet, with "Pat Rivera invited you to join Harbor Street Band, as Ed Brooks." *Proof:* TUT-M asserts what the share sheet receives is the link shown (the share sheet is a stand-in in the test browser).
- [x] **R968-MATES Mates said "Not joined yet" for a musician who had joined** (found 2026-12-06 while recording the invitation lesson). After Ed joined with his link and Pat confirmed him, Mates listed "Ed Brooks · Not joined yet" (his roster entry from the original app) right above "Ed Brooks · Musician" (his account). *Fix:* on a leader's Mates the roster entry reads "Joined · confirm it's them" once the musician says it's them, and "Confirmed · not linked yet" once confirmed (read from the claims, which only owners and admins can read). Musicians still see "Not joined yet" until the copy reruns and the two become one. *Proof:* TUT-M.
- [x] **ROLES-SAMPLE two "Ed Brooks" rows on the Roles sheet** (found 2026-12-06). The Roles sheet listed roster entries that have no account (sample mates, musicians from the original app who haven't been linked), so after Ed joined it showed two identical "Ed Brooks" rows with role buttons, one of which could not take a role. *Fix:* roles list accounts only, as the member ⋮ already did. *Proof:* TUT-M asserts Ed appears once.
- [x] **CREATE-KEEP the band name was lost at the approval screen** (found 2026-12-06 while recording the setup lesson). A new leader typed the band's name, was told starting a band needs approval, and after approval came back to an empty form. *Fix:* the name typed is still there; it clears once the band is created. *Proof:* TUT-C asserts it.
- [x] **JOIN-TOAST "after that"** (found 2026-12-06). A returning musician who said "Yes, I'm Ed" was told their earlier messages and notes come to their account after the bandleader confirms; they come at the band's next copy from the original app. *Fix:* the toast says so. *Proof:* footage of TUT-J and TUT-M.
- [x] **ROLE-WORDS2 Band options still said "member"** (found 2026-12-06). Mates ⋮ → Roles read "Make a bandmate an admin, member or guest". *Fix:* "admin, musician or guest". *Proof:* footage of TUT-M.
- [x] **SOCIAL-TAP the Home Facebook and Instagram buttons were easy to miss** (Rich, Galaxy, staging, 2026-12-06: "I tapped the photo by accident because the social icons are too small … the Band Photo editor opened"). The buttons were meant to be 38 px but an older rule for r968's row forced 33–34 px, and a tap just beside them landed on the leader's photo, which opens its editor. *Fix:* 50 px buttons, 18 px apart, on a dark pad whose rim catches a near miss (nothing opens), kept 16 px or more clear of Change photo; the older rules and the rehearsal-reminder shrink no longer apply to them. *Proof:* HK2 at 412 and 360 px: both buttons 48 px or more, 16 px apart, clear of Change photo; three near misses open neither the editor nor a profile; each button opens its page; Change photo still opens the editor. Before/after: `samples/homephoto/social-buttons-before-after.png`. *Shortcuts:* the photo handed to the picker with setInputFiles; profiles answered by local stand-ins; Playwright clicks at measured spots, not a thumb. **Waiting on Rich:** the Galaxy retap.
- [ ] **SOCIAL-BACK Back from Facebook and Instagram doesn't come straight back** (Rich, Galaxy, staging, 2026-12-06). Both open the right band page. *Who gets stuck:* every musician on Android who checks the band's page. *Tried on Rich's Galaxy:* (1) the Facebook or Instagram app (SOC1, intent: link to the app): Facebook three Backs on all four tries, Instagram's Back alternated with its camera and never returned; (2) Rich's choice A, the page in a Chrome tab (intent: link naming Chrome, `b9a94d2`): both three Backs in repeated tests, one Facebook try ending on the phone's home screen. *Now (Rich, Dec 6: "try the same-tab approach"):* on Android the button opens the band's page in place of Out of Time, in the same tab (no new tab, no app link); Out of Time keeps where you were, so one Back returns to Home. iPhone and computers unchanged; larger buttons kept. *Proof here:* SOC1 (Galaxy settings: each button loads its clean page once in the same tab, no new tab; one Back shows Home in the same band), HB1–HB6, HK1, HK2. *Shortcuts:* Back is Playwright's history Back; profiles answered by stand-ins. *Not proven until Rich's Galaxy on staging:* Chrome may still hand facebook.com or instagram.com to the installed app on a tap, and Facebook's or Instagram's pages may add their own history steps (sign-in prompts, redirects); only the phone shows it. If it still takes more than one Back, the remaining choice is the in-app note (option B) or a choice sheet (option C).
- [ ] **FLAKE-BD1 the Beta Dashboard story can miss its timing check under load** (full suite on `b9a94d2`, 2026-12-06). BD1 expects Sam's 4 seconds reading the suggestions list to be counted as 4–14 s; once it was counted as 3 s while the machine ran the whole suite. The same story passed in the `3518e79` full run and three times in a row on `b9a94d2` alone; nothing near the dashboard changed. *Who it affects:* nobody using the app (the count is for Rich's dashboard and is approximate); it can turn a release run red. *Fix to prove:* find whether the screen-time count rounds down or starts late, then either fix the count or make the test wait on what the count records; prove with BD1 passing in five full-suite runs.
- [x] **ADD-DRAWER Add to setlist / Add to rehearsal: when was the song added?** (Rich, Galaxy, 2026-12-06: "the only setlist is already selected, and the song appears to be added when I tap X"). *Found:* tapping a setlist (or rehearsal) row in the drawer wrote the song at once and closed the drawer; there was no Add step, so it wasn't clear when it saved. *Fix:* both drawers show the destination (one: its name as plain text; several: tap one, it's outlined), a cue field for rehearsals, and one button at the bottom, **Add to setlist** / **Add to rehearsal**; nothing is written before it. ×, Back and tapping outside cancel. After Add the drawer closes and says where it went ("Added to Harbor Night set", "· Set 2" when the setlist has set breaks; rehearsals with their date and cue); a second quick tap adds nothing; a setlist that already has the song says so and Add is off. *Proof:* ADD1 (× / Back / outside write nothing, read from the emulator; one double-tapped Add writes once; the musician sees the song and cue on the rehearsal and the setlist's new song count on her phone); BAND1, ST1, SR1–2, GR1, UPG1–11 updated to press Add. *Shortcuts:* sample songs from "Fill practice band"; invitation link handed between phones; Back is page.goBack().
- [x] **SUGG-MENU Suggesting a song took two taps and a search for the button** (Rich, Dec 6). *Fix:* Songs ⋮ has two items. **Suggest a song** opens the new-suggestion form at once with the search field focused (Cancel goes back to Songs; a guest isn't offered it). **Song suggestions** opens Pending with History one tap away, and shows what waits for you: "Song suggestions (3)", "3 to review" for a leader (every open suggestion), "waiting for your vote" for a musician. *Proof:* SUG5 (two phones: focus on the search field, Cancel back to Songs, a suggestion sent lands in Pending, the leader's menu says (1), Pending first, History one tap); SUG2–4, LOOK1, GR1, TUT-P, TUT0 still pass. *Shortcuts:* YouTube answered by stand-ins; invitation link handed between phones.
- [x] **DUR-VIDEO a length known only from the video wasn't filled in Suggest a song or Find missing details** (Rich, Dec 6: "search by title and artist, choose the right recording, and see Duration fill in before saving … If only the YouTube runtime is available, label it clearly, e.g. 4:12 · from video"). Add New Song already filled it; Suggest a song and Find missing details only offered it behind a tap. *Fix:* the matched studio recording's length fills a blank first; if there's none, the video's runtime fills a blank, marked **· from video** beside the field and in the lookup ("edit it for an intro, an outro or your own arrangement"); a length the band entered is kept; typing clears the mark. Add New Song's note now reads "4:12 · from video · the length for setlists". The saved Duration is what the setlist total counts (ST1), and an accepted suggestion carries it (LOOK1). *Proof:* LOOK-U6 (video-only length → fill, fromVideo; the band's 3:20 kept), ST1, GR1, SUG2–5, TUT-F, TUT-P. *Not proven here:* the same on staging with real YouTube and MusicBrainz (Rich's staging check, after a staging YouTube key).
- [x] **LYR-FIND Find lyrics opened a page but never filled Lyrics** (Rich, Dec 6). *Found (in code):* on a song with a blank Lyrics link, Find lyrics opened a Google search; a page opened in the browser can't hand its address back to the app, so nothing could fill. The lookup also took only the first lyrics link MusicBrainz had. *Fix:* the lookup collects every lyrics page linked to this exact song: MusicBrainz's work links, and Genius through the work's Wikidata item (its Genius song ID); duplicates merged, https only. One page fills a blank Lyrics field (Add New Song, Suggest a song, Find missing details, and Find lyrics in Song details); several are listed with **Use this link** beside each; a link already entered is kept; an accepted suggestion carries its link into Songs (LOOK1). In Song details, Find lyrics on a blank link now looks first; with nothing linked it says so and offers Search the web plus how to paste the address. Nothing is saved until Save. *Proof:* LOOK-U9 (Wikidata-only Genius fills; the same page from both sources is one; two pages → choose; the band's link kept; Wikidata offline still uses MusicBrainz; a malformed Wikidata value and an http link ignored); LYR1 (one page fills and Save keeps it, reopened it's there; two pages → Use this link on Genius; none → web search and paste help; Sam opens the saved page on his phone). *Shortcuts:* MusicBrainz, Wikidata and the lyrics sites are local stand-ins in their formats. *Not proven here:* how many real songs MusicBrainz and Wikidata link lyrics for (this container can't reach them); Rich's staging check on Walk Like an Egyptian and an older song shows it. The Use this link list inside the Add Song / Suggest lookup panel is covered by LOOK-U9's choose rule, not yet by a browser story.
- [x] **CONTACT-ICON Mates → Contacts showed a yellow telephone** (Rich, Dec 6). *Fix:* a contact card (a person and two detail lines in a rounded rectangle), drawn with the controls' 2 px stroke and gold (darker gold in Light mode); the word CONTACTS stays. *Proof:* NG1 (no ☎, the drawn card, the right gold in dark and light); `samples/nextgig/ng1-contacts-{dark,light}.png`.
- [x] **NEXTGIG-PILL Calendar's Next gig: keep it only if it takes you there** (Rich, Dec 6). *Checked:* a tap already jumped the calendar to the gig's month and opened it; it looked like a big date tile with the gig's name. *Fix:* a compact header action, "→ Next gig · Jan 12" with the real date, in the Calendar header (Month view; Agenda lists upcoming events already), hidden when there's no upcoming gig. *Proof:* NG1 (hidden with no gig; the real date; 40–48 px tall; four months ahead, one tap → the gig's month with the gig open; dark and light), GR1, HC1–7, GF1–2. Screens: `samples/nextgig/ng1-calendar-header-{dark,light}.png`, `ng1-after-tap-{dark,light}.png`. *Shortcuts:* months changed by a mouse swipe; page.evaluate reads the month shown and the icon's style. *Waiting on Rich:* the Galaxy look on staging.
- [x] **STAGING-KEY The staging build dropped a malformed YouTube key without a word** (found Dec 6 while writing Rich's steps). Who got stuck: Rich, pasting the key in Notepad. A key with a space, or a file saved with Notepad's BOM, gave "Search isn't set up yet" on the phone (the BOM case crashed the build). *Fix:* the build prints `YouTube search: on (key ending …XXXX)` or `off:` with the reason, never the whole key, and accepts a BOM. *Proof:* five cases built locally (no file, good key, short key, not JSON, BOM); STG1–3 pass. *Waiting on Rich:* the line printed by `deploy.ps1`.
- [ ] **FLAKE-TUTS TUT-S timed out once waiting for the new setlist card** (full run on cbab4dd, `tutorial-buildsetlist.browser.test.mjs:107`). It passed when run alone. Watch it in the next full runs; if it repeats, trace whether closing the editor with × leaves Setlists unrendered.
- [x] **NEXTGIG-LESSON The "Join your band" lesson looked for the gig's name in the old Next gig tile** (full run on b14a2b8, TUT-J). Who'd get stuck: a musician who just joined, opening Calendar. The month grid shows dots, and since NEXTGIG-PILL the gig's name isn't in the header. *Fix:* the lesson now taps **Next gig · <date>**, which opens the gig. Narration line `cal` now reads "Calendar shows the gigs and rehearsals coming up. Tap Next gig to jump straight to the next show." *Proof:* TUT-J passes. *Closed Dec 6:* Rich's tutorial patch re-recorded the lesson in Voice A, with its own Next gig line.
- [x] **RICH-PATCH-1207 Rich's staging patch** (Dec 6). Applied as sent, on top of `b46727b`:
  - Calendar header: two small shortcut buttons, "Next gig" and "Next rehearsal" with their dates, on the right of the title, each with a touch area of at least 44 px. The rehearsal one jumps to the rehearsal and opens it.
  - Contacts icon: a person with a speech bubble, replacing the gold card.
  - Songs and expanded setlist rows show each song's length.

  *One change of mine:* song lengths show only in private bands, because HL1 requires the original Out of Time (r968) screens to stay unchanged. *Proof:* NG1 (320/360/412 px, dark and light, both shortcuts tappable), GR1, HC1–7 and HL1, TUT-J, ST, SF, TUT-S and Songs; then the full suite. *Waiting on Rich:* the Galaxy look on staging.
- [x] **TUT-PATCH-1206 Rich's tutorial update** (`tutorials.patch` from out-of-time-tutorial-update.zip, the one its README names for a branch without the earlier package; `timing-only.patch` doesn't apply here).
  - *What it changes:* Got an invite? Join your band is re-recorded. Share a rehearsal or save it to your calendar is new in Help under Gigs, rehearsals & calendars. In the lesson recorders, a tap now comes after the spoken line instead of near its end.
  - *Checked in the videos themselves:*
    - Voice: `af_heart` (Voice A) in join-band.json and in the Share renderer.
    - Highlight: each named button is outlined while it's named (frames from the videos).
    - Join band: the screen changes 0.06–0.32 s after the speech for every named button (Create an account and join, Create account, Join band, Yes, I'm Ed, Setlists, Calendar, Next gig, Home, What's New).
    - Share a rehearsal: the tap ring appears 0.25–0.37 s after the speech (the date, ⋮, Share rehearsal, A bandmate), and the next screen about 0.3 s later.
  - *Tests:* HELP1 plays the new lesson with captions; TUT-J, TUT0 and TUT1 pass; the recorder (`record-share-rehearsal.mjs`) is skipped unless asked. The staging build carries both videos.
  - *Not checkable here:* hearing the voice. The Kokoro model isn't on this machine, so "Voice A" is confirmed from the files' settings, not by ear.
- [ ] **LEADER-CLAIM-CUE no Home cue when a returning musician is waiting** (found 2026-12-06 while writing the invitation lesson; partly fixed by R968-MATES). When Ed joins with his link and says "Yes, I'm Ed", Pat's Mates now says "Joined · confirm it's them", but only when Pat opens Mates; Home and Needs my attention say nothing. *Who gets stuck:* a bandleader who sent several links and doesn't look at Mates; the musicians' history stays unlinked. *Fix to propose:* a Home attention line for owners and admins ("Ed Brooks joined — confirm it's them"). *Proof:* a TUT-M step where Pat's Home shows the line after Ed says yes. The lesson shows Pat opening Mates until then.


## Migration browser tests after the Home "to review" notice (2026-12-08)

- [x] **MIG-HOME-NOTICE MIG3, MIG5 and MIG5b failed in CI after 65385f5** (runs on b0802da and 2e6e5af: 210 passed, 3 failed).
  - *Who'd get stuck:* nobody in the app. The migrated band's Home photo is framed correctly. The test was wrong, and its failure blocked the staging deploy.
  - *Root cause:* 65385f5 added the "to review" notice to Home, which makes the migrated band's photo panel shorter than r968's (255 vs 263 px at the test's width). MIG3 compared the whole r968 photo strip with the new panel, assuming the same shape. b0802da waited for the shapes to match, which never happens, so it timed out. 2e6e5af mapped the cover-fit image correctly, then required the whole r968 strip to fit inside the shorter panel, which can't hold either.
  - *Cascade:* MIG5 and MIG5b build on MIG3's changes (the gig moved, the flyer revised, Jim's number saved in MIG5). With MIG3 failing, MIG5's conflict list lacked `events/G1` and `flyers/gig-G1`, and MIG5b read the old number. Neither found an app defect.
  - *Fix (test only, no app change):* MIG3 checks that r968's full width shows, and that any height trimmed by the shorter panel is trimmed evenly, top and bottom. It then compares only the part that's visible, with the same 14-point limit. MIG5, MIG5b and MIG8 now fail at once with "MIG3 did not finish… this failure follows from it" instead of a misleading assertion. They still fail, never skip. ChatGPT's 2199d0e (Home reminders clock) was kept.
  - *Proof:* the 3 failures reproduced locally at 2e6e5af. After the fix: MIG1–3, then +MIG5, then +MIG5b passed, and the whole file passed three times in a row. A negative control showed the visible part scores 12.2, while a 10 % shift scores 29.5–32.1. With MIG3 forced to fail, MIG5, MIG5b and MIG8 each named MIG3. Then the full suite in CI.
  - *Prevention:* `npm run test:browser:some` runs one file, a group (`--group home`) or a named test in a minute or two. CI now lists each failed browser test, with its error and line, at the top of the run page. See [TESTING.md](TESTING.md).

## Phones aren't told about band-app releases (2026-12-08)

- [x] **UPD-1 The green "A fresh update is ready" banner did not appear for the Dec 8 release, and will not appear for later ones.**
  - **Cause:** the banner fires only when the published `WHATS_NEW_VERSION` differs from the one the phone is running. Band-app releases deliberately leave it unchanged (`index.html`, comment above `OOT_APP_BUILD`), and the release step doesn't bump `OOT_APP_BUILD` either (still `band-2026-12-04.1`). Home ⋮ → Build Version shows the same marker, so it also reports "running the currently deployed build" on a phone that's behind.
  - **Who gets stuck:** a bandmate whose app stays open in memory keeps the previous build, with no prompt, until the app is fully closed and reopened. Opening an invitation link isn't affected, because it loads a fresh page.
  - **Workaround today:** Home ⋮ → Build Version → Update to Latest Version always forces a full refresh.
  - **Fix:** compare a band-build marker in the update check and in Build Version. Bump it at every staging and live publish (in the release prepare step), with a CI guard that fails when app files change but the marker doesn't. Bump `WHATS_NEW_VERSION` once as well, so phones still running the old update check get the banner.
  - **Proof:**
    - A browser test runs build A, publishes build B to the local test server, and shows the banner appears and that tapping it loads B.
    - The original-app What's New modal does not pop for band-mode users after the bump.
    - Staging check on Rich's phone.
  - Live publish needs Rich's approval.
  - **Fixed (staging):** both builds stamp the commit on the marker (`-b<commit>`), so every publish differs and phones still running the old update check notice too. Proof: SW-U4 (unit) and SB2b (browser: build served, marker changed on disk as the next build would, return to the app → "A fresh update is ready" → UPDATE NOW loads it). Shortcuts named in SB2b: the publish is simulated on disk and the return to the app is a `visibilitychange` sent with `page.evaluate`.

## Rich's Dec 8 phone review (2026-12-08)

Fixed on the branch. Proof: before and after pictures from `workspace-proof/browser/review-dec8-shots.mjs` (Galaxy width, dark and light), plus UPG3. Shortcuts a customer can't take: emulator accounts, the staging "Fill practice band" (samples=1), light mode set through the saved preference, and measurements and scrolling done with page.evaluate.

- [x] **REV8-HOME** The Home pills sat off-centre and "Change photo" was cut off. Now there are even 8 px gaps above and below the pills, and the photo ends 8 px above the tab bar.
- [x] **REV8-ADMIN** In a real band, the Admin section held only Build Version. It now shows as "App version & updates" above Sign Out. The other owner tools stay in the tabs' ⋮ menus. Bands with more admin items keep the Admin section.
- [x] **REV8-HELP** Help & tutorials was all white text. It now uses a navy and gold card, a gold overview card, blue lesson cards and topic count pills, in light and dark mode.
- [x] **REV8-CARET** The Agenda "Upcoming" arrow was too small. It's now a bold 18 px gold chevron.
- [x] **REV8-UNTIMED** In an open setlist, the yellow "songs without a time" text and button were hard to read. It's now a blue info bar with a solid gold "Find missing times" button.
- [x] **REV8-DIVIDER** The Chat and Mates "Direct messages" and "Contact directory" labels are replaced by the original gold line, the same on both tabs. Screen readers still hear the heading. Options B and C were sent to Rich to choose from. *(Dec 8: Rich picked divider B, the gold line, word, line: "Members" on Chat, "Contacts" on Mates, commit 2add07a. Dec 11: MENU-CONSISTENCY had turned both into plain section titles; Rich kept the divider on both tabs, restored in section 8 of `css/oot-menu-consistency.css` and asserted by MC1; see MENU-CONSISTENCY.)*
- [x] **LOOK-POPULAR** (Rich's phone, Dec 8) Lengths for well-known songs came back "No studio recording found" (Celebration, Johnny B. Goode) or "MusicBrainz busy". MusicBrainz's first 25 results for a famous song are compilations, live versions and DJ mixes. Fixes:
  - Ask for official studio albums, singles and EPs, together with the plain search (100 results).
  - Keep "feat." credits: the match-score floor is now 60, still requiring the exact title and the artist.
  - Leave out remixes, edits and medleys named in the title.
  - When MusicBrainz says "busy", ask again twice.
  - Checked against real MusicBrainz, read-only, for Celebration, Johnny B. Goode, Billie Jean, Get Lucky, I Wanna Dance with Somebody and Don't Stop Believin': each offers real versions with the original release first. Hold On, I'm Comin' leads with a 1987 compilation.
  - Proof: LOOK-U11.
- [x] **FT-ONLINE** (Rich's phone, Dec 8) A setlist's Find missing times only read linked recordings, so songs with none found nothing ("Found 0 of 3"). It now looks each remaining song up online like Find details: one clear match is saved; several versions are offered as buttons, earliest and most common first, and the tapped one is saved; nothing found stays under "Still need a time". Moved out of index.html into `js/oot-find-times.js`. Proof: ST2 (typed songs, "busy" once, one found, one chosen, one left; total 7:26 and the songs' saved lengths). ST1, GR1 and TUT-S still pass.
- [x] **CAPS-APOS** (after live update 2 is published; Rich asked that it not hold the publish) Song titles and artists are auto-capitalized as you type (`_ootTitleCaseText` in index.html), but the rule treats an apostrophe or quote as the start of a new word, so "Don't Stop Believin'" is saved as "Don'T Stop Believin'" (seen on staging 7529a9f, setlist November Party). Fix: capitalize only after a space, hyphen, slash or opening bracket, or after a quote that opens a word, never after an apostrophe inside a word. Then review every text field for consistency: titles and artists in Add Song, Suggest a Song, song edit and the lookup's saved names use title case; names, venues and event titles get first-letter-of-each-word; notes, "why" and messages get first letter of the sentence only; links, emails and codes are never changed. Keep the voice-dictation safety (no rewriting while the field is focused). *Who gets stuck:* any musician typing a title with an apostrophe (Don't, I'm, Rock 'n' Roll) sees a wrong capital in setlists, flyers and on bandmates' phones. *Proof:* a unit test over a table of titles (Don't Stop Believin', I'm Yours, Rock 'n' Roll, "Heroes", AC/DC, Sweet Child O' Mine, Livin' on a Prayer keeps what the musician typed for small words), and a browser test typing those into Add Song and checking what a bandmate sees. **Fixed (Dec 8):** see "Rich's Dec 8 live-app check" below.
- [x] **FLAKE-IX1** On GitHub (4dbad2b, browser group 4), IX1 failed once: the calendar drawer card's ⋮ "didn't open", and the drawer had closed. The test read the ⋮ button's position while the drawer was still sliding up, then tapped there; on the slower machine that spot was the drawer's backdrop. The app was fine (it passed in the local full run on a7cb9d8). The menu check now waits until the ⋮ has stopped moving before taking its position, and fails clearly if it never settles. *Proof:* IX1 in the next GitHub run and the local full suite.
- [x] **LOOK-ORIGINAL** Lengths from MusicBrainz often needed a choice, because famous songs have several studio-labelled versions. When MusicBrainz has no single answer (several versions, nothing found, or busy), the lookup now searches YouTube once for "<artist> <title> official audio". It takes the artist's auto-generated "- Topic" track or an "Official Audio" upload whose title and artist match; live, remix, karaoke and other artists' tracks are left out. If one MusicBrainz version is within 3 s of it, that version is saved, credited to MusicBrainz. Otherwise the official audio's own length is saved, labelled "from the official audio on YouTube (channel)". MusicBrainz-certain songs spend no search. Each search costs 100 of the key's 10,000 daily units, so about 100 unsettled songs a day; at the limit the musician is told, and the choice buttons stay. Same in Find details, Add Song and Setlist → Find missing times. *Who got stuck:* a leader with many famous covers tapping a version per song. *Proof:* LOOK-U12 (Topic track settles two versions; label upload gives a length; live track, cover channel and karaoke left out; no search when MusicBrainz is sure; daily limit told; no key, no request), LOOK-U6 (MusicBrainz offline → official audio; none → the video's runtime), ST3 (a 4-song setlist: one from MusicBrainz, one settled by the Topic track, one from the label's upload, a live-only song still needs a time; one search per unsettled song; the total 12:59). Shortcuts: YouTube and MusicBrainz answered by the tests, the key injected. Not yet checked against the real YouTube: that needs Rich's phone on staging (the key lives only in the staging build).
- [x] **FLY-CATCH-SAVE** When a leader saved a flyer with "Use it on future flyers" ticked, "saved" showed before the catchphrase finished saving, and a failed catchphrase save was silent. The confirmation now waits for it. If only the catchphrase fails, the leader is told to tick it and save again. Proof: FK1 (the catchphrase is in the band's branding when "saved" shows) passed 3 of 3 runs, where it had failed 2 of 4.
- [x] **REV8-OLDNEWS** On the accounts version (staging), the original app's "What's New" pop-up could open about 1.5 s after start, over a new band's screens. Its entries are about the original app, and it blocked taps (the leader couldn't tap Invite). It now shows only in the original app; bands keep their own What's New in the Home menu. Proof: SB2 on the staging build (create a band, tap Mates at once, invite) passes again. TUT-M now expects Ed once on Mates after confirming (REV8-MERGE).
- [x] **REV8-MERGE** A musician who confirmed their original-app account showed twice: the stand-in (with photo) and the new account. The account now records `mergedR968` on its own member doc, never the stand-in's, so the copy script's "changed in the app" guard still holds. Mates and Chat show one person with the old photo, and old and new direct messages appear in one thread. Proof: UPG3 (Amy and Zach once on Rich's and Ed's phones, count matches cards, old DM visible), and UPG4 (re-copy still clean).
- [x] **HOME-GAPS** (Rich, Dec 8) On Home the page's blue showed as 8 px bands (about 21 px on his Galaxy) above and below the Next rehearsal / Next gig pills, against a 2 px strip at the screen edges. *Who got stuck:* Rich and every bandmate looking at Home: less logo and photo than the screen has room for. Now (private bands, `js/oot-home-fit.js`):
  - the gaps above and below the pills are 2 px, like the side margins; the pills keep their look and centring;
  - the logo panel grows 6 px; the logo keeps its width (r968's ~97.5%) and its saved framing, and the extra height is split evenly above and below it (the catchphrase moves with it);
  - the photo panel takes the rest, but never more than the photo's own height at the panel's width, so a photo framed on another phone (or before this change) shows whole at its true shape with nothing cut off its left and right edges. The logo panel takes up to 48 px of what's left over; beyond that (a strip framed on a much shorter screen) the photo shows whole over its blurred copy, as "Show the whole photo" does. On a shorter screen than the photo needs, it keeps its full width and is trimmed evenly top and bottom;
  - the photo editor frames a new photo to the room the panel can have.
  - Measured at Galaxy width (412 × 892): gaps 8 / 8 px before, 2 / 2 px after; logo panel 277 → 283 px, photo panel 409 → 415 px; logo 406 px wide before and after, centred. Pictures: `workspace-proof/browser/home-gaps-shots.mjs` (dark and light).
  - *Proof:* HG1 (Galaxy dark: a new band with nothing booked, then Out of Time's logo and a photo, a gig, a rehearsal; Dana on an iPhone in light mode), HG2 (a photo framed on an iPhone in Safari seen on a Galaxy; a member's empty photo panel; Show the whole photo), HG3 (the original app, Galaxy dark and iPhone light), and SB2 on the staging build. Each checks gaps ≤ side margin + 2 px, the logo's and photo's drawn shape against their own (±1%), the logo centred, nothing cut off the photo's sides. Shortcuts: emulator accounts, fictional bands, Out of Time's band ID injected, light mode set through the saved preference, files given with setInputFiles, measurements with page.evaluate.
- [x] **HOME-PILLS-FILL** (Rich, Dec 8, after the HOME-GAPS pictures) "Fill the blue space and leave only a sliver on the right, left, top and bottom … make the two pills a bit thinner top to bottom, giving more space to the logo and the image", so more shows when an announcement is posted. *Who got stuck:* every bandmate on Home, most of all with an announcement on top, which pushed the photo down and trimmed it. Now (private bands; `#oot-twin` rules in index.html, `js/oot-home-fit.js`):
  - the Next rehearsal / Next gig pills line up with the logo and photo panels (2 px from the screen edge, was 12 px) and sit 4 px apart (was 8 px); 2 px above and below as before;
  - they are slimmer: 64 px (was 86 px), booked or empty, so booking a gig moves nothing (HR3). 7 px padding (was 9 px), tighter line heights; the text keeps its sizes (label 10 px, title 15 px, date 12 px) and long titles still end in "…"; in an empty pill the two-line no-gig encouragement is 12 px (was 13 px) with 4 px padding;
  - the "1 rehearsal response needed" cue over the logo got a soft dark backing: the logo artwork now shows further down the taller panel and put a bright part of the round logo behind it (DA1 measured 3.75:1);
  - the height they free (86 px less the row now) goes to the logo panel when the photo already shows whole (more of the round logo, its width and centring unchanged), and to the photo when something above squeezes Home (an announcement). With no photo framed to fill the panel (none yet, or "Show the whole photo") the logo panel takes it, so the empty panel keeps the shape the photo editor frames to (HP1). The photo editor frames to the same room as after HOME-GAPS, so photos framed before keep behaving the same.
  - Measured at Galaxy width (412 × 892), Out of Time's logo, a photo, a gig and a rehearsal: pills 190 × 86 px at 12 px from the edges, 8 px apart → 202 × 64 px at 2 px, 4 px apart; logo panel 283 → 304.9 px (logo 406 px wide, centred, before and after); photo panel 415 px, whole at its own shape, before and after. With an announcement posted: the announcement (top 42 px), the logo panel and the pills (top 408.8 px) stay put, and the photo panel starts at 474.8 px instead of 496.8 px, 355.2 px tall instead of 333.2 px (59.9 px trimmed instead of 81.9 px). Pictures: `workspace-proof/browser/home-gaps-shots.mjs` (dark, light, and dark with an announcement).
  - *Proof:* HG1–HG3 now check the pills' outer margins ≤ side margin + 2 px, the gap between them ≤ 6 px, height 44–66 px (empty pills too), every line ≥ 10 px, inside its pill, whole or ellipsized; the logo panel takes the freed height; HG1 step 5 (Rich posts an announcement from the Home menu; his Galaxy and Dana's iPhone show it, then the logo, pills and photo) compares with the HOME-GAPS numbers. Shortcuts: emulator accounts, fictional bands, Out of Time's band ID injected, light mode set through the saved preference, files given with setInputFiles, measurements with page.evaluate; the "before" numbers come from the shots script on 170b361.
  - Open: a photo framed on a much shorter screen still shows whole over its blurred copy (HOME-GAPS) rather than leaving the stack shorter; the original app (r968) Home has no twin pills and is unchanged.
- [ ] **HOME-R968-PHOTO** In the original app (r968) mode the Home photo is drawn wider than its panel and off centre (446 px wide in a 408 px panel at Galaxy width, 13 px cut on the left and 25 px on the right), and ends about 17 px above the tab bar. The gaps there were already 2 px, and this was left as it is (it is the live app's look). *Who'd get stuck:* a musician on the original app whose bandmates stand at the photo's edges. *Proof:* HG3 extended with the photo's drawn box against its panel.
- [ ] **REV8-AGENDA** Rich finds the Agenda hard to read. Three designs (big date blocks, colour-band cards, timeline) were sent to Rich; build the one he picks. *Proof:* after shots plus the existing Agenda tests.
- [ ] **REV8-SETLISTS** Old setlists sit front and centre. Proposed layout: Next up, Upcoming, Drafts, then Past setlists folded with search. Waiting on Rich. *Who'd get stuck:* a bandleader with 40+ old setlists scrolling to find Friday's set. *Proof:* a browser test with a past, a next and a draft setlist, checking their order and the fold.
- [ ] **REV8-CHATGAP** On Chat there's about 90 px of empty space between Search chats / Shared items and Band Chat (it was there before this batch too). Find the cause and close the gap. *Proof:* a measurement in the review shots.
- [ ] **REV8-LYRICS** Built (waiting on Rich's setup): when MusicBrainz links no lyrics page, Find asks Genius through a helper ([staging/lyrics-worker](../../../staging/lyrics-worker/README.md)). The helper holds the Genius token, accepts only signed-in app users from the app's own address, and returns a genius.com page only when title and artist match, with live, demo and remix pages ranked last. *Proof:*
  - LW1–LW4 (worker: the match, the sign-in and origin checks, busy/down/not set up);
  - LOOK-U10 (app: asked only when MusicBrainz has nothing, sends the sign-in, ignores non-Genius pages).

  Shortcuts: Genius and Google's keys are stand-ins in both. *Still to prove:* a real Find on staging once Rich has set up the Genius key, the worker and `STAGING_LYRICS_URL`.
- [x] **REV8-BPM** (Superseded Dec 8 by BPM-DEEZER below: tempos now come from Deezer through the lyrics helper, no key needed.) BPM lookup is built (GetSongBPM). It waits only on Rich's free key in the GitHub `staging` environment secret `STAGING_BPM_KEY` ([staging/README.md](../../../staging/README.md)). *Proof:* a real Find on staging fills BPM with a GetSongBPM credit.
- [ ] **REV8-SONGS** Many songs have no lyrics or time after Find missing details. Lyrics only link to Genius pages confirmed via MusicBrainz/Wikidata, and times only come from MusicBrainz studio matches. Planned:
  - use the saved video length as the time when there's no studio match (labelled "from video");
  - a results list saying why each song wasn't found;
  - a Genius search fallback, which needs a free Genius API key that Rich creates and stores as a GitHub secret.

  *Who'd get stuck:* a bandleader whose covers library has blanks. *Proof:* unit tests on the fallback, and a browser test with a stubbed lookup (named shortcut).

## Rich's Dec 8 live-app check (2026-12-08)

- [x] **CHAT-OPEN-BANNER** Every time Rich opened the live app on his Galaxy, an old direct message from a bandmate slid down from the top for about 5 s, on every launch and even after reinstalling. *Who got stuck:* any musician with direct messages, on every open: the pop-up looked like news, covered the top of Home and trained people to ignore real ones. *Cause:* chat counted as loaded once the roster and band chat arrived, but each direct-message thread only starts loading after the roster, so its first load arrived afterwards and every old DM in it (to you) looked new; the last one stayed on screen. *Fix:* chat waits until every DM thread known at that moment has loaded once (at most 6 s, so one stuck thread can't hold chat back); a thread that loads later (a new bandmate, a slow thread) loads silently, with unread counts still right; and as a second guard only a message sent after the app started listening (5 s clock allowance; a message still being stamped counts as new) can pop up. Mute, quiet hours, On stage and the original app's chat are unchanged. *Proof:* `workspace-proof/browser/chatbanner.browser.test.mjs` CB1 (Dana sends Rich 3 DMs through Chat; Rich reopens: no banner over 8 s, Chat still shows 3 unread; a new DM pops once with its text; a band-chat message pops once), CB2 (the same with Rich's DM reads held back 3 s on the network), CB3 (REV8-MERGE: an old DM from Dana's original-app stand-in shows in her thread and never pops). All three failed on the old app (CB3 recorded the merged old DM and "Old DM three" popping as the app opened) and pass now; unit tests C6-C8 in `chat-store.unit.test.mjs`. Shortcuts a customer can't take: `?accounts=1`, the emulator test build (auth and Firestore emulators, injected emulator config), Playwright phones, CB2's delayed network requests (page.route) and CB3's admin-seeded stand-in, merge mark and old message.

Song details and setlists (Rich tried them on the live app on his Galaxy). Fixed on the work branch. Shortcuts a customer can't take, in every proof below: a fictional band (Sandline Revue) started through the app with emulator accounts; the YouTube key and the lyrics helper's address injected as a build sets them; MusicBrainz, YouTube, Genius and Deezer answered by the tests in their real formats (the app's calls to the helper are answered in the worker's format; the worker's own calls to Genius and Deezer are answered in theirs in `staging/lyrics-worker/worker.test.mjs`); what was saved is also read from the emulator; screenshots hide toasts with `page.evaluate`.

- [x] **LYR-GENIUS-BTN** Song details → ♪ Find lyrics asked MusicBrainz only and said "No lyrics page is linked to this song (No studio recording of this song found in MusicBrainz.)", while 🔎 Find missing details on the same song found the genius.com page through the lyrics helper. Find lyrics now runs the same lookup (`suggest()` with `lyricsOnly`: MusicBrainz's linked pages, then Genius through the helper; no official-audio search and no tempo asked). *Who got stuck:* a musician looking for the words of a song MusicBrainz can't place. *Proof:* LOOK-U15 (no MusicBrainz recording → the helper's Genius page, no YouTube search), LOOK3 (Don't Stop Believin': "Lyrics page genius.com ↗ from Genius · Save this lyrics link", saved, bandmate's phone), LYR1.
- [x] **LOOK-APOS** "Aint Talkin Bout Love" by Van Halen (real title "Ain't Talkin' 'Bout Love") found nothing. Titles are now compared with apostrophes ignored (app and helper), and when MusicBrainz finds nothing for a title that reads like it lost its apostrophes, it is asked once more with the common contractions restored (ain't, don't, can't, I'm, you're, 'bout, 'n', o', dropped-g words like talkin', livin'…; "begin" and "rain" left alone). Where the record's spelling has apostrophes the band's title lacks, Find missing details offers it as "Replace with Ain't Talkin' 'Bout Love" (not ticked). *Who got stuck:* anyone typing a title quickly on a phone keyboard. *Proof:* LOOK-U13 (MusicBrainz-format answers: the typed search finds nothing, the restored one finds the 1978 studio recording, 3 requests; no retry when nothing needs restoring), LW4/LW5 (helper matches without apostrophes), LOOK3.
- [x] **LOOK-ONESAVE** The yellow "Fill 1 ticked detail" in Song details only copied finds into the form, and Rich had to notice Save at the top ("it's clunky… feels like I don't know if this is going to work"). It now reads **Save N ticked details** and saves them at once: only those fields, merged onto the saved song in one transaction; a blank a bandmate filled meanwhile stays theirs (and the panel says so); only owners, admins and members (a guest sees the finds without a button). The panel then says "✓ Saved: length added, BPM added, lyrics page added", a toast repeats it, and Song details' facts and ♪ Lyrics update at once. Edits typed by hand aren't saved by the panel; it says "Your other edits aren't saved yet: tap Save at the top to keep them", and Save at the top still saves everything. Find lyrics: one page → **Save this lyrics link**; several → **Use and save** on each. Add Song (nothing to save yet) still fills the form, with the header "FOUND ONLINE · filled in below · nothing is saved until you tap Save". If the save fails (no connection), the finds stay in the form for Save at the top. *Who got stuck:* every bandleader filling details one song at a time. *Proof:* LOOK1 part 4 (choose a version → "Save 1 ticked detail" → saved, Song details show 3:44, Sam's phone shows it), LOOK3 (Save 4 ticked details; the unsaved key pointed out, then kept by Save), LYR1 (Save this lyrics link / Use and save, no header Save).
- [x] **LOOK-ONEPANEL** The Lyrics panel and the details panel could be open together with overlapping finds. Opening one closes the other. *Proof:* LOOK3.
- [x] **LOOK-WORDS** Plainer panel: header "FOUND ONLINE · tick what to add"; each row a short "from MusicBrainz" (linked) line; BPM "Tempo of the recording (Deezer); your band's own tempo wins"; the video line "▶ Video runs 3:53 on YouTube · not used as the setlist length (videos can add intros)"; the credit line names every source used, linked ("Found with MusicBrainz, Deezer and Genius."). *Proof:* LOOK1, LOOK3, TUT-F (tutorial-findrecording) assertions.
- [x] **TIMES-SRC** Setlist → Find missing times: times taken from the song's own YouTube link showed no source. Every found row now says where its time came from: "from the song's YouTube link", "from MusicBrainz · Studio recording on …", "from the official audio on YouTube (…)", "from MusicBrainz · you chose …". *Proof:* ST1 in songtiming ("Midnight Ferry from the song's YouTube link 4:44"), ST2 and ST3 (online rows "from MusicBrainz · …", "from the official audio on YouTube (…)").
- [x] **BPM-DEEZER** The GetSongBPM key never arrived, so BPM was always "BPM lookup not set up". Tempos now come from Deezer's free public API (no key) through the band's lyrics helper, because Deezer sends no CORS headers: `GET /bpm?title=&artist=` with the same Firebase sign-in and website checks as the lyrics route (no Genius token needed). It takes the best matching studio track (title and artist match; live, remix and remaster versions last), skips tempo 0 (unknown) to the next match, and leaves it blank when two equally good matches disagree by more than 3 BPM; the tempo is rounded and credited with its deezer.com/track link. The app fills only a blank BPM (a band-entered tempo shows "Yours: 118 (kept) · Deezer has 119" and is replaced only if ticked); no source configured → no BPM row and no "not set up" note; an older helper → "Tempo lookup not set up". GetSongBPM stays only for a build with its key and no helper. The Credits page names Deezer. *Who got stuck:* every band filling tempos by hand. *Proof:* LW5–LW7 (Deezer-format answers: Ain't Talkin' 'Bout Love 139.7 → 140 typed without apostrophes; Any Way You Want It remaster 0 → next match; no match, all 0, disagreeing matches; Deezer's quota error → busy; sign-in and origin refused before Deezer is asked), LOOK-U14, LOOK3. **Rich's step:** paste the new worker code in Cloudflare (`LYRICS-HELPER-BPM-DEPLOY.md`). Not yet checked against the real Deezer from the worker (it needs that deploy).
- [x] **CAPS-APOS** (item above) Title case moved to `js/oot-text-case.js`: a capital only at the start, after a space, hyphen, slash or opening bracket, or after an opening quote that starts a word ('Bout, "Heroes"); never after an apostrophe inside or at the end of a word. Small words (a, an, the, and, of, on, in, to, 'n'…) inside a title keep what was typed, so "livin' on a prayer" → "Livin' on a Prayer" and "Walk Like an Egyptian" is no longer saved as "Walk Like An Egyptian"; capitals typed are never lowered (AC/DC). Text fields reviewed, conservatively:
  - Song editor title and artist: no longer rewritten on every keystroke (voice-dictation safe, like Suggest a Song): title case when the field is left; `autocapitalize="words"`.
  - Song editor links (recording, lyrics, discography, practice): `autocapitalize="off"`, no autocorrect or spellcheck, URL keyboard. Song notes: `autocapitalize="sentences"`.
  - Unchanged on purpose: Suggest a Song (already voice-safe), names, venues and event titles (the phone's own keyboard capitalisation only; no rewriting added), chat messages, emails and invitation codes.
  *Proof:* CAPS-U1 (a table: Don't Stop Believin', I'm Yours, Rock 'n' Roll, "Heroes", AC/DC, Sweet Child O' Mine, Livin' on a Prayer, Ain't Talkin' 'Bout Love, typographic apostrophes), LOOK3 (typed on the keyboard into Add Song: unchanged while typing, "Don't Stop Believin'" on leaving the field; Sam's Songs list shows it, never "Don'T").
- [x] **BPM-SEARCH** (Rich, Dec 8, test app) BPM said "Not found on Deezer" for songs Deezer has. "Now" by The Plimsouls: the helper's strict search (`artist:"The Plimsouls" track:"Now"`) returns nothing, while the plain search ("The Plimsouls Now") lists the track, whose first copy has tempo 0 and the next 140.6. "Since U Been Gone ( 4K | 60 Fps )" by Kelly Clarkson: the title came from a YouTube video's title, so nothing matched. *Fix (lyrics helper, `staging/lyrics-worker/worker.mjs`):*
  - `cleanTitle` drops a video's extra words before searching: a bracket or " - …" / " | …" tail goes only when every word in it is video or reissue talk (Official Video, Lyric Video, Lyrics, Audio, HD, 4K, 60 fps, 1080p, Visualizer, Remastered 2011…), plus "ft./feat." tails and a leading "Artist - ". "(I Can't Get No) Satisfaction", "(Live at …)", "(Acoustic)" and "Radio (2011)" stay.
  - Strict search first; with no tempo, the plain search ("artist title"); a bracket still left (e.g. "(Live at …)") is dropped as a last try. Up to 5 matching tracks are tried past tempo-0 copies (was 3). "Several" still only when two equally good matches have real tempos more than 3 BPM apart. Matching compares cleaned titles. The answer's shape is unchanged.
  - The app (`js/oot-song-lookup.js`) cleans the title the same way before asking MusicBrainz, the helper and YouTube, and when the saved title has a video's words it offers the clean one in the Title card ("≠ Different · Fix it: Since U Been Gone"), from MusicBrainz or, when MusicBrainz can't place the song, from Deezer's answer. Never ticked, never changed by itself.
  *Who got stuck:* any bandleader whose song came from a video title, or whose song Deezer's strict search misses: BPM stayed blank and he typed it by hand. *Rich:* paste the new worker code once more (LYRICS-HELPER-BPM-DEPLOY.md, same steps). *Proof:* LW8 (strict miss → plain hit, first match tempo 0 skipped, at most 5 tried, disagreeing tempos still "several"), LW9 (the junk title is sent clean; "(Live at …)" kept, then dropped as a last try), LW10 (cleanTitle table) in `staging/lyrics-worker/worker.test.mjs`; LOOK-U16 (the app searches clean, offers the clean title, not ticked, from MusicBrainz or Deezer); FR1 c (Sam's phone shows "Since U Been Gone", BPM 131, after Rich ticks Fix it). Shortcuts: Deezer and Google's keys answered by a fetch stub with the ids and tempos Deezer listed on Dec 9.
- [x] **FOUND-REPORT-READ** (Rich, Dec 8: "way too hard to read. my eyes should be drawn to Length (or play time), BPM, Lyrics and whatever else is being searched for regardless if it was found or not… doesn't look like a polished report") The FOUND ONLINE panel was a list of grey rows of one weight, field names competing with source chatter, a separate video line on top and an olive "Nothing ticked" block. *Fix (`js/oot-song-panel.js`, one renderer for Song details → Find missing details, Add New Song and Suggest a Song):*
  - A card per field, Length, BPM and Lyrics first, then Title and Artist. Every searched field gets a card, found or not (a lyrics page already linked: "= Already set"; a title MusicBrainz can't place: "– Not found").
  - The field name and the value big and bold; a status chip with an icon and a word as well as a colour: **+ Found** (tick "Add it"), **✓ Added / Saved / Filled in**, **= Already set**, **≠ Different** (YOURS and FOUND side by side; tick "Replace with …"), **? Pick one**, **? Check it**, **– Not found** (with the reason). A coloured bar on each card repeats the status.
  - The source small under the value ("from Deezer · the record's tempo; your band's own wins"); the video's runtime is a small line inside the Length card.
  - The button says what it does: "Save 2 details to the song" (Add Song has no button: Save at the top); nothing ticked: a quiet dashed "Nothing to add", not the olive block.
  - Behaviour unchanged: ticks, typed values win, one-tap Save, finds carried into Add Song and Suggest a Song.
  *Who got stuck:* every bandleader reading the report on a phone, hunting for the length and BPM among the sources. *Proof:* FR1 in `workspace-proof/browser/foundreport.browser.test.mjs` (412 px phone): Rich's "Now" (Length ≠ Different 3:00 vs 2:57 with the video's 3:15, BPM + Found 141, Lyrics = Already set), BPM not found (Chain Gang), everything new plus the title fix (Since U Been Gone), Add New Song (American Girl, every card ✓ Added); card order, chips, sizes and weights, the button's words; every label in the report measured at WCAG AA in dark and light (contrast.mjs, as DA1/PA1); saved values read from the emulator and on Sam's phone. LOOK1, LOOK3, LOOK2 and the find-recording lesson test updated to the cards. Shortcuts: providers answered by page.route; YouTube key and helper address injected; light mode switched with the app's toggleDarkMode through page.evaluate; styles read through page.evaluate.
- [ ] **FOUND-REPORT-BULK** Songs ⋮ → Find missing details (many songs at once, `#oot-bulk` in index.html) still lists its finds as the older plain rows ("Yours: 3:59 (kept) MusicBrainz has 3:58…", "Fill 2 ticked details" / "Nothing ticked"). *Who'd notice:* a bandleader filling a whole library, who reads a different layout from the one-song report. *Fix:* render each song's finds with `_ootFrCard` (compact: only cards that need a decision, Not found folded into one line), and the button as "Fill N details" / "Nothing to add". *Proof:* LOOK1 part 3 and the find-recording lesson test checking cards and chips, plus a contrast pass on the bulk sheet in dark and light.
- [x] **EVT-TYPES-NAMES** (Rich, Dec 9) The same event type had different names in different places. Important date was also "Date" (Agenda) and "Band date" (shared text). Personal was also "Personal · Only me" (+ Event) and "Only me" / "Shown busy" (Agenda, day cards). *Who got stuck:* a bandleader scanning Agenda against the calendar key and the filter, and anyone reading a shared schedule. *Fix:* one name per type from one table (`js/oot-event-types.js`): Gig, Rehearsal, Unavailable, Important date, Personal. It's used in the key, + Event, Agenda chips, the filter, Month marker titles, day cards and share text. Plurals appear only in sentences. Inventory and reasons: [EVENT-TYPES.md](EVENT-TYPES.md). *Proof:* ET1 compares the visible name per type across the key, the picker, Agenda and the filter (dark and light). AG1, CV1, PV1 and SS1 were updated to the new words.
- [x] **EVT-TYPES-ICONS** (Rich, Dec 9) Only gigs and rehearsals had icons in Agenda. Important date had three icons (★, ⭐, none) and two colours. Personal was a 🔒 in + Event and a calendar-with-person drawing elsewhere. Gig, rehearsal and unavailable were emoji, which look different on each phone. *Fix:* one SVG set, drawn once as a sprite and used everywhere by symbol id:
  - Gig: a tipped ticket with a music note.
  - Rehearsal: a stage mic.
  - Unavailable: a no-entry circle.
  - Important date: a star with a spark.
  - Personal: a padlock whose keyhole is a person, meaning only you.

  Each has a darker light-mode colour and is hidden from screen readers beside its name. Agenda rows now end in a type chip (icon + name), and date strips lead with the icon. *Proof:* ET1 checks the same `#oot-evt-<type>` symbol and name in the key, the picker, Agenda chips and filter rows, plus Month markers, day cards and the Personal sheet. AG1 does the same for Agenda, the key, Month and day details. TB-GIG checks the picker's ticket. Pictures (Galaxy 412 px, 2x, dark and light): Agenda, filter, key, picker.
- [x] **EVT-FILTER-ALL** (Rich, Dec 9) The Agenda filter now lists all five types (Gig, Rehearsal, Unavailable, Important date, Personal), each with the same icon and name as the key, and each one filters on its own. *Who'd get stuck:* a musician who wants only the band's important dates or only their own personal events. *Proof:* ET1 filters by each type in turn and shows only that type, then Show all types brings back all five.
- [x] **EVT-PERSONAL-PRIVATE** (Rich, Dec 9) Personal events are private. **No leak found.** The details stay under the account (`users/{uid}/personal`, readable by that account only, rules R-PERS.1). Bands get only a busy interval, and only when the musician chooses (R-PERS.2). Nothing personal is in share, text, email or calendar files. Hardening: a different account signing in on the same phone no longer briefly sees the previous account's personal list. *Proof:* ET1, from the bandmate's phone after the leader books a personal event with a note and shares busy:
  - Agenda shows "Rich · Busy" as Unavailable.
  - The Personal filter is empty.
  - There's no Month marker.
  - Home, the in-memory events and the calendar-file export hold no title or note.
  - The band's busy doc holds only the interval.

  PV1 and SS1 (existing) cover database refusals, conflicts and sharing. Shortcuts: `?accounts=1`, emulator build, Playwright phones, light mode set via saved preference, and ET1's privacy sweep reading memory and export through page.evaluate.
- [x] **CAL-KEY-CLICK** (found while proving EVT-TYPES-ICONS) The calendar key button opened and immediately closed with a mouse click (desktop browsers, or any click after a pointer-up): `pointerup` opened it and the following `click` closed it. *Who'd get stuck:* anyone on a laptop or tablet with a mouse. *Fix:* the click respects the same 350 ms guard as touch. *Proof:* ET1 opens the key with a click, in dark and light.
- [x] **HOME-EDIT-MENU** (Rich approved, Dec 9) Home's "✎ Logo" pill on the logo and "Change photo" pill on the band photo covered the band's own artwork. Both are gone; the Home ⋮ menu has **Change logo** and **Change band photo** (the same editors, `_ootOpenMediaEditor('logo' | 'home')`), grouped with the social links after a divider, for owners and admins only (`_ootIsBandAdmin()`, the check the pills used). A new band's empty panels say **+ Add your logo** and **Add a band photo** to the leader (a tap opens the picker) and disappear once the image exists; a musician sees the plain empty panel and the "once the bandleader adds one" note. The r968 Home had no such pills (its ⋮ → Band Image is unchanged). Facebook / Instagram stay on the photo. Tapping the logo or photo itself still opens its editor for the leader, as before. *Who got stuck:* a leader whose logo or photo had a button drawn over it. *Proof:* HM1–HM4 in homemenu.browser.test.mjs (Rich signs up and starts the band, Sam joins with his own account: Rich's hints open the right pickers, his ⋮ order, Change logo / Change band photo each open their editor and saving updates Home with nothing drawn over it; Sam sees no hints and neither item, and Rich's logo, photo and links on his own phone); updated HP1, HK2, LF, HL, FS, FST, BF1, HG1, HG tests that tapped the pills. Shortcuts: `?accounts=1`, emulator accounts, a fictional band, setInputFiles, the invitation link handed over by the test, the light theme and the Help video started with page.evaluate.
- [x] **TUT-PHOTOS** (Rich, Dec 8: "make sure there's a tutorial addressing adding photos and images… a number of tabs have the function") New narrated lesson **Adding photos and images** (Help & tutorials → Start here, 1:34, Voice A, captions): Home ⋮ → Change logo (Pictures on this phone / Dropbox, Drive or another app, Circle, Save); Home ⋮ → Change band photo (Show the whole photo, Save; Reframe this photo and Choose from band images to undo); Mates ⋮ → My portrait; Calendar → the gig → Make flyer → Use a photo → Use this image; a closing card on who can do each (leader and admins: logo, photo, flyers; every musician: their own portrait) and on the two places nobody uploads (song art comes from the song's recording; Chat shows the flyers a band shares — there's no photo upload in Chat). Recorded by `tutorial-photos.browser.test.mjs` (TUT-P) with the lesson kit; every quoted label is checked against the screen. *Proof:* TUT-P (plain run), HM4 (listed, plays with captions, the places it names exist for leader and musician), HELP1 (Start here now listed with one video). Shortcuts: emulator build, setInputFiles for each picture (fictional Harbor Street art and fixtures), the gig added off camera.
- [ ] **TUT-PILLS-FOOTAGE** The overview and create-band videos were recorded while Home still had the ✎ Logo / Change photo pills; their narration never names them, so they're still right, but a leader's Home in that footage shows a pill that's gone. *Who'd notice:* a bandleader comparing the video with their Home. *Fix:* re-record with tutorial-overview / tutorial-createband when those lessons are next touched. *Proof:* a frame of each new video shows Home with no pill over the logo or photo.
- [ ] **CHAT-PHOTO** Musicians can't post a photo from their phone in Chat (only flyers reach Chat, from the flyer's Share). The photos lesson says so. *Who gets stuck:* a musician wanting to share a rehearsal snapshot with the band. *Fix (if Rich wants it):* a picture button in the composer using the band image pipeline. *Proof:* a browser test sending a photo from one phone and seeing it on a bandmate's.
- [x] **PROFILE-PHOTO** (Rich, Dec 8: "there's a round little bubble next to the band member name… going forward I'd like to make sure you can pull in photos just like any website or app when you log in and it says oh you want to change your profile picture") The picture beside each name on Mates and in Chat is now called a **profile photo** everywhere a musician reads it: Mates ⋮ → **My profile photo**; the member card's ⋮ → **☺ Change my profile photo** (a leader, for a mate with no account: **Change profile photo**); the editor **MY PROFILE PHOTO** with "Current profile photo…" / "No profile photo yet…"; the preview **PROFILE PHOTO**; "View <name>'s profile photo" for screen readers; the toast "Profile photo saved"; the practice-band fill counts "profile photos". Stored ids are unchanged (slot `portrait`, `portraitAssetId`), so saved photos and the r968 copy (each r968 member picture becomes that musician's photo, also when they join later) keep working. Three new behaviours:
  - **The prompt.** A musician in a band with no profile photo of their own sees a small card at the top of Mates: "Add a profile photo so the band knows it's you", **Add photo** (opens MY PROFILE PHOTO) and **Not now**. It never appears on Home, over the join, welcome or beta screens, or while a leader's "Invite your first bandmate" card is up. Not now hides it for that musician in that band on that phone (the member doc only accepts name, instrument, colour and photo, and the rules were not changed). A musician with a photo, or whose r968 photo reached them through the copy or a confirmed link, never sees it. Logic in `js/oot-profile-photo.js`.
  - **Your own picture.** Tapping your own picture on Mates shows it large with **Change my profile photo** (**Add my profile photo** when there is none), like other apps. Before, it went straight to the editor. A leader tapping a no-account mate's picture gets **Change profile photo**. Anyone else's picture, on Mates or in Chat, only enlarges. In Chat your own messages carry no picture (as in most messaging apps), so the Change offer is on Mates.
  - **Picking a picture.** The picker already took any picture on the phone (`accept="image/*"`, no `capture`, so Android and iPhone offer gallery, camera and files). It now says so in the editor's help.

  *Who got stuck:* every musician who didn't know where "portrait" was, and new bandmates who never added a picture, so the band saw initials. *Proof:* PP1 in `workspace-proof/browser/profilephoto.browser.test.mjs`. Rich signs up and starts Maple Street Trio (no card while his invite card is up), and Sam joins with his own account. Sam sees the card on Mates (not on Home), sees Add my profile photo on his own initials, taps Not now, and the card stays away after a reload. Rich then gets the card, uses Add photo (input `image/*`, no capture), saves, and the card is gone, also after a reload. His own picture offers Change my profile photo, which opens the editor with his current photo. On Sam's phone, Rich's photo is beside Rich's band-chat message and on Rich's Mates card, and tapping either only enlarges it. Sam's own message has no picture to tap. Also PP-U1–U4 in `profile-photo.unit.test.mjs` (has a photo, r968 stand-in photo, sample mates, Not now per musician per band, blocked storage). PV1, FK1, FS1, BF1/BF2, HM, MW, PR and TUT-P were updated to the new words and the own-photo preview. Shortcuts: emulator accounts made through the app's own sign-up, emulators cleared first, setInputFiles for the picture, reloads standing in for reopening the app, and read-only page.evaluate probes (the file input's attributes, the Mates order, the theme). Screenshots (412 px, 2x, dark and light): the prompt, Rich's own-photo preview with Change, Sam's Chat and Mates.
- [x] **PROFILE-PHOTO-RERECORD** The recorded lesson **Adding photos and images** (`tutorials/photos-images.mp4`, `.vtt`) says and shows "Mates ⋮ → My portrait" and "Every musician sets their own portrait". The lesson script (`samples/tutorials/photos-images/script.json`) now says My profile photo, and TUT-P checks that label against the screen, but the video and captions were not re-recorded. *Who'd notice:* a musician following the video, who finds **My profile photo** in the menu instead. *Fix:* re-record with `tutorial-photos.browser.test.mjs` (RECORD=1) and narrate. *Proof:* the new captions say My profile photo, and a frame shows that menu item. **Closed Dec 14 (refilm-people):** the lesson is retired from Help (its id opens Make it your band; Add your profile photo and the flyer lesson teach the rest); the video, poster and recorder are removed. *Proof:* HELP-U3 (the old ids open the replacements), HELP1 (no burned lesson listed).
- [ ] **PROFILE-PHOTO-BANNER** The in-app message banner (a band-chat or direct message arriving while the app is open) shows the sender's initials, not their profile photo (seen in PP1's Chat screenshot: "RE" for Rich with his photo saved). *Who'd notice:* every musician, on every message pop-up. *Fix:* draw the banner avatar from `_chatPortraitSrc`. *Proof:* a browser test where a bandmate with a photo sends a message and the banner's image matches their Mates picture.
- [ ] **PROFILE-PHOTO-NOTNOW-SYNC** Not now is kept on the phone (localStorage), so a musician who uses two phones, or clears site data, is asked again once. Keeping it on the member doc would need a rules change (`members/{id}` accepts only name, inst, av, color, portraitAssetId from the musician). *Who'd notice:* a musician on a second device. *Fix (if wanted):* allow one `photoPromptDismissed` timestamp on your own member doc. *Proof:* a rules test, plus PP1 with a second browser context for Sam.
- [x] **PROFILE-PHOTO-R968-PENDING** A musician from the original app who joined before the leader reran the copy would have seen the prompt, and a photo they added then would have kept their original-app picture from arriving (the copy never replaces a photo someone set). *Who'd notice:* Jim, Rachel and the other r968 members, losing the pictures Rich made for them. *Fixed (2026-12-09):* the prompt stays hidden while the band still has any original-app musician waiting to be linked (a stand-in with an r968 number that isn't removed). Once everyone is linked, the prompt shows only to someone still without a photo. *Proof:* unit test PPU5; PP1 and the MIG browser tests still pass (9 pass, 1 skipped). Not yet tested in a browser: the case where a stand-in is waiting while a new member opens Mates.
- [ ] **PROFILE-PHOTO-OTHER-BANDS** A musician in several bands sets a profile photo per band (ROADMAP: "Reuse my profile… Portrait: uploaded per band"), and the card asks in each band. *Fix (if wanted):* the card offers "Use my photo from <other band>". *Proof:* a multiband browser test.
- [x] **CAL-LIGHT-MARKS** *(B)* Light theme, Calendar → Month: the day tiles stay dark navy, but the event marks are drawn in the light-mode palette (`js/oot-event-types.js` `light` colours), which is meant for light backgrounds. Measured at 412 px: the rehearsal mark is 2.73:1 (icons need 3:1), and the unavailable day's red date is 4.01:1 (text needs 4.5:1). The gig mark (3.49) and personal mark (3.40) only just pass. *Who gets stuck:* a musician using light mode in daylight, who can barely see which days have rehearsals. *Fix:* either light tiles in light mode (all four concepts in [calendar-looks/](calendar-looks/README.md) do this), or keep the dark-palette mark colours on the dark tiles. *Proof:* `calendar-looks/contrast-cal.mjs` reading every mark and date in light mode at 3:1 / 4.5:1 or better, run from `calendar-looks/shots.mjs` (found Dec 9 while making the calendar-looks mockups).
  **Done (Dec 9, calendar-gold-leaf):** Rich picked **1 · Gold Leaf** ([calendar-looks-2/](calendar-looks-2/README.md)), now built into the Month view (`js/oot-cal-month.js`, one block that replaced about 270 stacked heading and grid rules in `index.html`; `rCal()` writes has-gig, has-rehearsal, past and wkend on each date). Light mode has light tiles with the app's light event colours. Measured in the app at 390 px, lowest per group, light: rehearsal mark 7.00 (was 2.73), unavailable date 8.14 (was 4.01), gig mark 5.08, personal mark 5.67, day numbers 7.20 (past days are #46516a, dark enough to stay 4.5:1 under a ⋮ menu's dimming, which PA1 measures), month name 3.98 (large text, needs 3); dark: day numbers 6.32, month name 4.25, rehearsal mark 6.63. *Proof:* CGL1 in `workspace-proof/browser/calgoldleaf.browser.test.mjs` (a bandleader books a gig, a rehearsal and an unavailable day through the app's screens; checks the day classes, today's gold disc and ring, AA for every label and mark in dark and light, "SEPTEMBER" at full size at 360 px, 44 px days, the 42-slot month; a bandmate who joins sees the same days) and CGL-U in `workspace-proof/test/cal-month.unit.test.mjs`.
- [ ] **CAL-GOLD-RERECORD** The Calendar's Month view changed look (Gold Leaf, Dec 9). Lessons whose footage shows the old month heading and day tiles: **Watch the overview** (`tutorials/overview.mp4`), **Book or change a gig** (`book-gig.mp4`), **Make and share a gig flyer** (`gig-flyer.mp4`), **Find a rehearsal date everyone can make** (`propose-rehearsal.mp4`) and `share-rehearsal-options.mp4`; check the frames of **Create your band** (`create-band.mp4`), **Join your band** (`join-band.mp4`) and **Adding photos and images** (`photos-images.mp4`), whose recordings open the Calendar tab. Nothing in the narration changes (no labels or steps moved). *Who'd notice:* a new musician comparing the lesson with their phone. *Fix:* re-record with the tutorial tests (`workspace-proof/browser/tutorial-*.browser.test.mjs`) once Rich has seen Gold Leaf on his Galaxy. *Proof:* the new frames show the gold month band and today's gold disc.
- [ ] **CAL-GOLD-GALAXY** Gold Leaf is checked in an emulated phone only (390 × 844 and 360 × 780, Chromium). The raised month name uses `background-clip:text` with `filter: drop-shadow`, which renders differently on some Android WebViews and on iOS Safari. *Who'd notice:* anyone whose phone draws the month name blurred or boxed. *Proof:* Rich's Galaxy and an iPhone on staging, dark and light, a short month and September.
- [x] **CAL-PAST-MONTHS** *(decided Dec 9)* The first build dimmed every date before today, so a whole earlier month read as gone. **Decision:** dim past days only in the current month, as the mockup did; earlier months display normally, because bandmates look back at past gigs there. Today's gig or rehearsal bar and the blue ring on the open day stay as built. *Done:* `dayClasses()` in `js/oot-cal-month.js` marks `past` only for earlier days of the current month. *Proof:* CGL-U1 (an earlier month, a past gig last month and last year are not dimmed) and CGL1 (the days before today are past; last month has no past days).
- [x] **MATES-MENU-INK-F6** *(fixed Dec 9: `_ootInkOnLight()` now measures against #f6f6f6 (luminance 0.922), so the darkened colour is ≥ 4.6:1 there and higher on white; proof: DA1 light/pat/mates-member-menu)* *(found Dec 9, intermittent DA1)* `_ootInkOnLight()` darkens a member colour until it reaches 4.6:1 on white. The light Mates member menu sits on #f6f6f6, so some colours land just under AA there. DA1 once failed with `light/pat/mates-member-menu "Sam Okafor" 4.4:1 (#ad5d3e on #f6f6f6)`, then passed on a rerun, because the fictional member's colour is random. *Who'd notice:* a bandmate in light mode whose colour is orange-ish, reading names in the Mates member menu. *Fix:* target the darkest real surface (≥4.5:1 on #f6f6f6, so about 4.9:1 on white). *Proof:* a unit test of `_ootInkOnLight` over every `COLORS` entry in `js/oot-band-setup.js` against #f6f6f6, plus DA1.
- [ ] **THEME-CHOICE** *(C)* (Rich, Dec 9: offer colour scheme options so people can select what they like) Every musician picks a colour scheme in Settings → Appearance, saved per device. *Who gets stuck:* a bandmate who finds the default blue and gold hard on the eyes or just dislikes it has no choice today. *Fix:* after SHEET-CONSISTENCY and the Gold Leaf calendar, move the remaining tab colours onto the same tokens, then add two or three token sets. *Proof:* a browser test that switches each scheme and runs DA1/PA1 and the sheet and calendar contrast checks with 0 failures, and that the choice survives a reload.
- [ ] **SHEET-CONSISTENCY** *(mostly done, Dec 9: phases 1–3; the full-screen pages are left)* *(B)* (Rich, Dec 9: "a lot of inconsistency in presentation, use of color… my eyes don't know where to be drawn") The pop-up sheets have no shared look. There are 75 of them in four families (18 legacy modals, 30 module sheets, 13 ⋮ menus, 14 full-screen pages). Measured over ten sheets at 390 px:
  - field labels in 6 colours (12 in light mode)
  - values in 6 colours and three weights
  - 2 title colours
  - 4 primary-button and 7 secondary-button styles
  - 23 ✨ badges
  - empty fields shown as a bare "—"

  *Who gets stuck:* every bandmate reading a gig or rehearsal, who can't tell where to look. *Fix:* one token-driven sheet system, mocked up in three directions in [submenu-looks/](submenu-looks/README.md). The recommendation is A, Stage Blue: a lighter blue sheet, gold only for the title and the one primary button, one label colour, one value style, empty fields shown as *Not set*, and three button tiers. Rich picks a direction first; the effort is about 3–5 days. *Proof:* `submenu-looks/contrast-sheet.mjs`, run from `submenu-looks/shots.mjs`, passes WCAG AA for every text in dark and light, plus a browser test that opens each sheet family and checks that every field label has one computed colour.
  - **Built (Dec 9), phase 1: Rich picked A, Stage Blue.** The system is real code in `css/oot-sheets.css` (tokens for dark and light, one rule per role), linked after index.html's styles and versioned by the staging and live builds like `js/`. Converted: Gig Details, Rehearsal Details, the song editor, the gig page from Home, Edit gig and Add event. Empty values render **Not set** (class `oot-empty`) in `_r366FieldHtml`, the notes cards, the show view and the song's facts; the song's four facts sit two by two so LEAD VOCAL fits; the song editor's form labels got a class (`si-flabel`); the gig ⋮ menu title is written "Gig options". 71 old per-sheet rules for these sheets were deleted from index.html (their ✨ badges and paint-only rules), checked as no-ops by comparing every element's computed style before and after. *Proof:* SH1/SH2 in `workspace-proof/browser/sheets.browser.test.mjs`.
  - **Built (Dec 9), phase 2: the module sheets and ⋮ menus.** Every `.oot-sheet-card` (Suggest a song, Add to rehearsal, a member's contact card, the share and picker sheets) and every `.oot-action-sheet` ⋮ menu (Songs, Setlists, Members, a gig's menu) takes the same surface, gold title, ice-blue labels, value-white row names with a muted line under them, and the three button tiers. The ⋮ menu titles are written in sentence case ("Song options", "Setlist actions"), and the × sits top-right clear of the title. 15 old rules were deleted (the menus' ✨ badges and their paint-only rules). SH1 now also opens the gig ⋮ menu, the Songs and Setlists ⋮ menus, Add to rehearsal, Suggest a song, a member's contact card and the band menu, and Home ⋮ → My notifications (whose Alert me / Quietly choices are now outlined, the chosen one filled in the label colour, not gold).
  - **Built (Dec 9), phase 3: the original app's one-off pop-ups.** The system now covers every `.ov` pop-up (Agenda, Votes, Announce, Contact, Add mate, Important date, Proposal, Flyer, Arrange Tabs, Display Mode, Notifications, Privacy, Member activity, Band activity, the import / delete / CSV songs pop-ups, Version, Band image), the confirm and prompt dialogs, the share chooser, the song resources card and the rehearsal song picker. Their headers were laid out round the old badge (absolute 98 px boxes with the title 64 px down); they are a plain row again. 14 more ✨ badge rules and 4 ✨ elements (song picker, remove song, setlist edit, the What's New card) were removed. Inline-styled copy inside them is mapped by colour: gold captions become labels, the faint blue help lines muted. Confirm: Cancel is secondary, OK the gold primary; a destructive OK (Delete) stays red, darkened to #c8202f so its white word reads at 5.6:1 (Rich to confirm, below). SH1 also opens Display Mode, Arrange Tabs and the Delete gig… confirmation.
  - **Left:** the full-screen pages (`#oot-invite`, `#oot-whatsnew`, `#oot-help`, `#oot-fb`, the chat thread, `#oot-media`, `#oot-venue`) and the calendar's day drawer keep their own looks; the member photo lightbox is a photo viewer and was left dark on purpose; the calendar proposals list still draws one ✨ badge (`#sc-cal … #proposals-list::before`, left alone while the calendar month grid is being rebuilt); module-sheet titles the app writes in capitals (NOTIFICATIONS · BAND, NEW SUGGESTION) still read in capitals; copy that JS renders with inline colours inside a few bodies (Privacy, Member activity) follows the sheet only where the colour mapping catches it. *Who gets stuck:* nobody is blocked; a bandmate moving from a sheet to one of these pages sees two looks. *Fix:* give each page the sheet tokens (`--sh-*`) in its own pass. *Proof:* add each page to SH1.
  - **For Rich to decide:** (1) should a destructive confirm (Delete gig, Delete selected songs) keep a red button, or use the gold primary like every other OK; (2) ⋮ menu titles are now sentence case ("Song options"), the module sheets' own titles are still the app's capitals: make those sentence case too?
- [x] **SHEET-LIGHT-CONTRAST** *(done Dec 9 for the converted sheets, with SHEET-CONSISTENCY)* *(B)* Light theme, today's sheets: 32 texts across ten sheets are under WCAG AA. Measured at 390 px by `submenu-looks/contrast-sheet.mjs`:
- [x] **SHEET-EDITGIG-CLIP** *(fixed Dec 9: the field now has its own full-width row; proof: SH1 edit-gig check, dark and light)* *(C)* Edit Gig (Stage Blue, 390 px wide): the half-width "Booking contact (private)" label ends in "…" and its placeholder "Never printed on flyers" is cut off. *Who gets stuck:* a leader filling in the booking contact cannot read what the field is for. *Fix:* give the booking contact field the full row (as Notes has). *Proof:* the sheets browser test checks that label and placeholder are not clipped (scrollWidth ≤ clientWidth) at 360 and 390 px.
  - Edit Gig field labels: 1.20–1.45:1 (dark-blue labels on dark-blue field cards)
  - the rehearsal's "Download again" link: 1.24:1
  - the song editor's BAND/MINE toggle: 1.37:1
  - the song editor's labels: 2.32:1
  - "GIG OPTIONS": 2.75:1
  - Add to rehearsal muted text: 2.43:1
  - placeholders: 3.37:1

  In dark, the song editor's "Visible to everyone in the band" hint is 3.51:1. *Who gets stuck:* a musician using light mode who is editing a gig, and who can't read which box is which. *Fix:* SHEET-CONSISTENCY fixes these with it. If that waits, give the edit-gig field cards and the listed texts the light palette. *Proof:* `submenu-looks/shots.mjs` with `MODES=light` reports 0 texts under AA for today's look (found Dec 9 while making the submenu-looks mockups).
  - **Done (Dec 9):** SH1 measures every text of every converted sheet against the pixels behind it, at the top and scrolled, in dark and in light: 0 under AA (was 32 in light, 1 in dark, over the ten sheets measured on Dec 9). Field labels went from 6 colours (12 in light) to one.
- [ ] **SHEET-RERECORD** The recorded lessons in `tutorials/` were filmed before the Stage Blue sheets, so their pop-ups show the old look (navy cards, ✨ badges, gold labels). The steps and wording are unchanged, so nothing a musician follows is wrong. Sheets converted in phase 1 appear in **Book a gig** (`book-gig.mp4`: Add event, Edit gig, Gig Details), **Gig day** (`gig-day.mp4`: the gig page, the song editor), **Propose a song** and **Find a recording** (`propose-song.mp4`, `find-recording.mp4`: the song editor), **Share a setlist** (`share-setlist.mp4`), **Propose a rehearsal** and **Share rehearsal options** (`propose-rehearsal.mp4`, `share-rehearsal-options.mp4`: Rehearsal Details) and the **Overview** (`overview.mp4`). Phases 2 and 3 also change the ⋮ menus, Suggest a song, Add to rehearsal, a mate's contact card and the confirm dialogs, seen in `build-setlist.mp4`, `gig-flyer.mp4`, `pay-contacts.mp4`, `members-roles.mp4`, `create-band.mp4`, `join-band.mp4`, `photos-images.mp4` and `chat.mp4`. *Who'd notice:* a musician comparing the video with the screen. *Fix:* re-record with each `tutorial-*.browser.test.mjs` (RECORD=1) once all three phases have landed, and narrate. *Proof:* a frame of each video shows the lighter blue sheet with gold title and ice-blue labels.
- [x] **TUT-FIT** *(fixed Dec 9)* (Rich, Dec 9: "the overview screen doesn't fit on one page, I need to scroll down… fix that for every screen on every tutorial") The playing lesson ran past the screen: the help card can be 88% of the screen and the video alone up to 70%, plus the header, title and Next row. *Who got stuck:* anyone watching a lesson on a phone had to scroll to reach the bottom. *Fix:* while a lesson plays, the card fills the screen and the video takes the space left (`.hlp-playing`). *Proof:* HELP1 checks the playing overview fits with nothing to scroll at 360×780, 390×844 and 375×667, and that the video gets at least half the screen.
- [x] **CONTACT-SHEET** *(fixed Dec 9)* (Rich, Dec 9: the "Add Contact" title touched the left edge and the top of Name was cut off.) Cause: about 90 stacked `#contact-modal` rules in index.html (r694–r866, keyboard tweaks r739–r844) fought the sheet system's header padding. *Who got stuck:* anyone adding a contact, who also couldn't tell which box was which once filled (placeholders only). *Fix:* Add / Edit contact is a Stage Blue `.oot-sheet-card` built by `js/oot-contacts.js`; the old rules and the keyboard detector are deleted (index.html −630 lines); every field has a visible label, Notes is a textarea, Save without a name says "Add a name first.", and the sheet says "Bandmates can see this — keep fees in the gig's Booking contact." *Proof:* `browser/contacts.browser.test.mjs` CT1/CT2 (title ≥ 12 px inside the card, Name whole on screen, each label found by name, dark and light).
- [x] **CONTACT-ROLES** *(fixed Dec 9)* Role is chips (Venue / talent buyer, Booker / agent, Promoter, Sound engineer, Lighting, Stage manager, Photo / video) plus Other; the chips fill the Role box, so a role typed before them ("Lighting, rigging") still shows, marks Other, and survives an edit. The list filters by role (All · each role present, with counts). "Venue or company" suggests the band's saved venues and its gigs' venues; one optional "Website / social" field (`web`; the contacts rule already allows any fields with a name). *Who got stuck:* a leader with a dozen contacts looking for the sound tech. *Proof:* CT1 (chip, venue suggestion tapped, website, old free-text role kept, filter to Lighting); `test/contacts.unit.test.mjs` (role groups, links, website, suggestions).
- [x] **CONTACT-TAP** *(fixed Dec 9)* Contact rows have call, text and email buttons (tel:, sms:, mailto:), the contact's preferred way first and filled; the number, address and website still show as text (and are links) when the row opens. *Who got stuck:* a musician on gig day who had to copy a number out of the app. *Proof:* CT1 on the bandmate's own phone: `sms:5550100` (preferred), `tel:5550100`, `mailto:pat@example.test`, website `https://instagram.com/patpromotes`.
- [x] **CONTACT-PICK** *(fixed Dec 9)* Edit gig's Booking contact (and the Day-of contact in Change the gig) has "Pick from Contacts", which writes "Name · phone · email" into the field. *Proof:* CT1 picks the promoter, saves, and the gig's details show it under Booking contact (leaders only).
- [ ] **CONTACT-VENUE-LINK** A contact's "Venue or company" is text, so a venue's people don't show on that venue's gigs, and a booking contact picked into a gig is a copy that doesn't follow later edits to the contact. *Who gets stuck:* a leader who changes a promoter's number and finds the old one on next month's gig. *Fix:* store the venue id and the contact id alongside the text (keeping the text for older records) and show the venue's contacts on Gig Details. *Proof:* a browser test that edits a contact's phone and sees the gig's booking contact follow.
- [ ] **CONTACT-RERECORD** The "Gig pay and band contacts" lesson (VID-4g) shows the old Add Contact form (no labels, no role chips, no call/text buttons). The steps still work. *Who gets stuck:* nobody is misled about a step, but the screens differ. *Fix:* re-record with SHEET-RERECORD. *Proof:* the lesson's frames show the labelled sheet.
- [x] **CLOSE-ONE** *(fixed Dec 9)* (Rich, Dec 9: "every X the same size… when you scroll… the close button should stay visible so I don't have to scroll back up") Closes were four characters at four sizes (×, ✕, &times;, &#10005;); the Calendar day panel's was a 44×36 gold chip with a 12 px glyph, Add contact's sat against the sheet's corner; the gig page from Home and every module sheet (.oot-sheet-card: Cancel gig, Find missing details, Needs my attention…) scrolled their × away. *Who got stuck:* anyone at the bottom of a long sheet on a phone, hunting for a smaller or missing ×. *Fix:* one close (js/oot-close.js): a 16 px SVG X, 2 px stroke, in a 40 px quiet circle with a 44 px tap area, top right; `_ootCloseBtn()` draws it and every legacy text × is swapped for it as it reaches the page; sticky headers on #oot-show, .oot-sheet-card, the original modals and Help. *Proof:* `browser/closebuttons.browser.test.mjs` CX1: 17 leader sheets and 4 on the bandmate's phone, dark and light, 390×844 and 360×780: one size and one X everywhere, one colour per theme, top right, a tap 1 px outside the circle still lands, and after wheel-scrolling to the bottom the × is in the same place and uncovered.
- [x] **MENU-DANGER** *(fixed Dec 9)* (review 6.1) In the restyled ⋮ menus Cancel gig… and Delete gig… both had the trash icon and looked like every other row; Delete Songs and Delete setlist… were plain. *Who got stuck:* a leader skimming Gig options for Edit, one row from Delete. *Fix:* `_ootDangerRow()`: red label and icon, Cancel with ⊘, Delete with a trash can and a divider above it (Gig/Rehearsal options, Songs ⋮ — Delete Songs moved last — and the setlist ⋮). *Proof:* CX2: Cancel gig, Delete gig and Delete Songs red with their icons and the divider, no other row red, the bandmate's Gig options has no danger rows; dark and light.
- [x] **SHEET-CASE** *(fixed Dec 9)* (review 6.4) Sheet titles came in three cases ("CANCEL GIG", "Gig Details", "Gig options"). *Who got stuck:* nobody blocked; the app read as three apps stitched together. *Fix:* sentence case for every sheet title in index.html and js/oot-find-times.js (Gig details, Edit gig, Rehearsal details, Cancel gig, Find missing details, Invite a musician, Flyer, Add contact, Display mode…); names are no longer upper-cased in titles ("Edit Sam Fiction", "Roles in Velvet Static"). Left as is: the Calendar day panel's "EVENT DETAILS" kicker (Gold Leaf calendar) and the welcome screen's "YOUR BAND, IN ONE PLACE". *Proof:* CX2 checks the titles of Gig details, Rehearsal details, Edit gig, Gig options, Cancel gig, Find missing details, Song options and Add contact, and that no other sheet title is in capitals.
- [x] **MENU-ICONS** *(fixed Dec 9)* (review 6.7) Songs ⋮ drew + for both Add New Song and Suggest a song; Gig options drew ✎ for both Edit gig and Note for next time here. *Fix:* Suggest a song ➤, Note for next time 📝. *Proof:* CX2: no two rows of Gig options, Songs ⋮ or the bandmate's Gig options share an icon.
- [x] **STILL-MISSING** *(fixed Dec 9, track C)* (Rich, Dec 9: "I need a list that tells me what needs to be filled so I can do it manually one at a time… will the Find missing details button go away?") After Fill the results sheet closed to a toast, so the "Not found" lines he wanted were gone; the Songs-tab button showed whenever the library had songs and re-checked the same songs every time. *Who got stuck:* a leader filling in BPMs and lyrics pages by hand had no list to work from. *Fix (js/oot-song-fixes.js):* after Fill a "Still missing" sheet (headline count, one row per song naming its blanks, Fill in opens the song at the first blank and comes back after Save, the row dropping off), also Songs ⋮ → Still missing (N); what lookups couldn't find is kept on `songdetails.lookup` and stops applying when the title, artist or recording changes; the Songs-tab button reads "Find missing details (N)" only while a blank hasn't been looked up, else "N songs need details you add yourself · Review", else nothing; the song editor's Find button only when that song has a blank; Tap tempo beside BPM. *Proof:* STILL1 (browser/stillmissing.browser.test.mjs, dark and light, leader and bandmate phones), STILL-U1/U2 unit tests.
- [x] **CAPS-FIX** *(fixed Dec 9, track C)* Titles saved before CAPS-APOS still read "Don'T Stop Believin'" (the title-case helper never lowers a capital, so re-saving didn't fix them). *Who got stuck:* every musician reading Songs, setlists and rehearsal agendas. *Fix:* owners and admins get Songs ⋮ → Fix capitals (N) when there is something to fix: a before → after preview with where each lives, applied only on Fix, to the library's title and artist, setlist copies and rehearsal agenda lines. Only contraction endings after an apostrophe inside a word are lowered (T, S, M, D, LL, RE, VE); O'Brien, D'Angelo and all-capitals titles are left alone. Published setlist versions are write-once and suggestions can't be renamed (rules), so the app shows those through the same rule (`_ootLoadPubs`, `_ootListenSuggestions`), and Accept saves a suggestion fixed. *Proof:* CAPSFIX-U1/U2 unit tests (including the name exceptions); STILL1 steps 5–7 (Sam's setlist and Songs read "Don't"). *Not done:* staging/production data is repaired only when a leader taps Fix in each band; Quick Paste still keeps "Don'T" if a pasted list has it (the entry then offers the fix).
- [x] **SONG-EDITOR-ONE** *(fixed Dec 9, track C; review 6.3)* The song editor showed key, BPM, lead vocal and length twice (a read-only summary over the same fields), "No practice recording yet" looked like a button, and "Add to setlist…" / "Add to rehearsal…" were cut off at 390 px. *Who got stuck:* anyone editing a song on a phone. *Fix:* the summary is dropped (values show once, in the fields), the recording status is plain text, the buttons read "+ Setlist" and "+ Rehearsal" (full names kept for screen readers). *Proof:* STILL1 step 4 measures the buttons for clipping at 390 px; bandtask, songtiming, songlookup and foundreport read the fields instead of the summary.
- [x] **CAPS-PASTE** *(fixed Dec 17, request 310)* Quick Paste and the migration kept a "Don'T" capital that comes in with pasted or carried-over text (the title-case helper never lowers capitals). *Who gets stuck:* a leader who pastes a list from the old app gets the old capitals back. *Fix:* run the CAPS-FIX rule (`OOT_SONG_FIXES.fixCaps`) inside `titleCase` on save, if Rich agrees a capital after an apostrophe is never wanted. *Proof:* a CAPS-U row "Don'T Stop" → "Don't Stop" and a Quick Paste browser check.
- [x] **CANCEL-FROM-GIG-PAGE** *(fixed Dec 9, review 5a, 6.5)* *Who got stuck:* a bandleader whose venue called to cancel opened Home's next-gig pill (the gig page) and found no way to cancel, only a full-width gold Edit gig. *Fix:* a leader-only ⋮ beside the × (Edit gig, Send a gig change, Cancel gig, Share gig); the gold Edit is gone; "On / Canceled" is a chip by the date; the sync box shows only offline, with changes waiting, or after 15 min without a check (js/oot-event-cancel.js). *Proof:* `eventcancel.browser.test.mjs` CX1 (two phones: menu items, cancel from the pill, musician has no ⋮); `showday` SD1 (offline box comes and goes).
- [x] **CANCEL-HOME-STATE** *(fixed Dec 9, review 5b)* *Who got stuck:* the leader (and bandmates) saw the joke "No gig yet · The amps are on standby" the moment a gig was canceled. *Fix:* the pill reads "Canceled · <name> · <date>" in muted red until that date passes, or shows the next live one with "N canceled before it"; same for rehearsals; a tap opens the canceled event. *Proof:* CX1 (leader's and bandmate's pills), `homereminders` HR2/HR3, unit EC-U2.
- [x] **CANCEL-MONTH-AGENDA** *(fixed Dec 9, review 5c)* *Who got stuck:* a bandmate looking at Month saw a canceled gig's gold ticket and gold day exactly like a live gig, and could turn up. *Fix:* a day whose only gig/rehearsal is canceled loses the gold/blue day look and its marker is muted and struck ("Gig (canceled)"); Agenda mutes a canceled row's type chip and an all-canceled day header. *Proof:* CX1 (Sam's Month and Agenda, dark and light shots), unit EC-U3.
- [x] **CANCEL-NOTICE-WORDS** *(fixed Dec 9, review 5d)* *Who got stuck:* a bandmate read "Velvet Static Practice: Canceled: Harbor Lights Night / Harbor Lights Night · Fri, Dec 11" and never saw the reason. *Fix:* "<Name> is canceled" over "<date> · <reason>" on Home, in Needs my attention and in the push title; the band's name only for another band. *Proof:* CX1, `gigchange` GC2, `phonecal` PC1, unit EC-U4 and GC2.
- [x] **CANCEL-SHEET-DANGER** *(fixed Dec 9, review 5e)* *Who got stuck:* a leader canceling a gig saw a gold "go ahead" button and "Your band has no set lineup for this gig yet". *Fix:* the confirm is the Stage Blue danger red; the line reads "Choose who to tell." *Proof:* CX1 checks the computed red and the wording.
- [x] **CANCEL-REHEARSAL-ONE** *(fixed Dec 9, review 5f)* *Who got stuck:* bandmates of a rehearsal canceled from a proposal saw it vanish with a full-screen notice and no push; a hand-added rehearsal could only be deleted (silently, or with a chat post). *Fix:* one "Cancel rehearsal…" for every rehearsal, owners/admins only, through the gig-change records (gigNotices + push): the event stays marked canceled, an optional reason, choose who to tell; a proposal-confirmed one also marks its proposal Canceled (rules now allow that while the event is kept marked canceled). Delete stays for hand-added events (mistakes). *Proof:* CX1 (hand-added), `rehearsals` RS6 (from a proposal, two devices at once, offline bandmate, one notice each), rules R10.4b. *Open:* a leader sees who acknowledged a rehearsal cancel only in the data, not on Rehearsal Details (gigs show the list); add it there if leaders ask.
- [x] **CAL-BADGES-GOLDLEAF** *(fixed Dec 9, review 6.2)* *Who got stuck:* the Calendar's Next gig badge used the rehearsal microphone, pastel mint/lavender chips clashed with Gold Leaf, and a lone key drawing sat under them. *Fix:* deep-blue badges with a gold (gig) or blue (rehearsal) edge and the shared icons from js/oot-event-types.js (ticket, microphone); the calendar key is a labelled "Key" chip. Sizes and touch areas unchanged. *Proof:* CX1 header checks and shots; `nextgig` NG1 (84 × 24, touch areas).
- [x] **REH-DETAILS-EMPTY** *(fixed Dec 9, review 6.6)* *Who got stuck:* anyone opening a new rehearsal saw three "Not set" cards and the date three times. *Fix:* the date once (header line), and "No focus, songs or notes yet · Add" in one line (Add for leaders only). *Proof:* CX1 (leader and musician).

## Pay: shares, reimbursements, paid-back requests, settle up (Rich, Dec 9, track E)
- [x] **PAY-SHARES** *(fixed Dec 9)* (Rich: "record/pay/calculate/report equal and unequal pay… the drummer brings the PA… gets another full or fraction of a share") *Who gets stuck:* a bandleader whose drummer ran sound, or who paid a sub a flat fee, could only log an equal split across everyone on the roster, and kept the real split on paper. *Fix:* + Log gig pay keeps the one-tap equal split ("Split equally · 3 players · $246.67 each") with Change: who played (untick who missed it; unticked if they marked themselves unavailable), shares per person (½ steps, any ¼ typed, a reason such as "PA + sound"), a flat amount off the top instead (a sub by name), a line-by-line sum. Whole cents; leftover cents one each to the share-holders in roster order; always adds to the exact net (js/oot-money.js `shareSplit`). *Proof:* unit PS1–PS4; browser PAYS1.
- [x] **PAY-FROZEN** *(fixed Dec 9, reviewer)* *Who gets stuck:* everyone, when a member joins or leaves: an old gig's equal split was worked out across today's roster, so old amounts changed silently. *Fix:* a payout logged with who played stores each person and their exact cents; a roster change never moves it ("Saved as logged" on its sheet). Older payouts (no stored split) show exactly what they did, as MIG5b requires. *Proof:* PS4, PS5; MIG5b unchanged (its new-payout check now reads the stored split); PAYS1 reads the stored lineup.
- [x] **PAY-LABELS** *(fixed Dec 9, reviewer)* The pay form's amounts showed only "600" and "100". *Fix:* visible labels Venue, Gross pay ($), Expenses taken off the top ($). *Proof:* PAYS1.
- [x] **PAY-REIMB** *(fixed Dec 9)* *Who gets stuck:* the drummer who paid $40 gas for the PA run (or bought a cable for the band) had it mixed into pay or forgotten. *Fix:* "Paid out of pocket" on the form (who, what, amount: off the top, paid back to them); "Add a reimbursement" (owners/admins) for anything not from a gig. Shown as "+ $40.00 paid back" on their line; kept apart from pay in balances, reports and the .csv. *Proof:* PS6, PS9; PAYS1.
- [x] **PAY-PAID / PAY-SETTLE** *(fixed Dec 9)* *Who gets stuck:* a bandleader paying 4–8 people over a few days with no record of who's been paid. *Fix:* owners/admins mark each line paid (cash, Venmo, Zelle, Cash App, PayPal, check, other; date; any amount) or Mark everyone paid; "Who's owed" on Pay; a person's sheet with every item and payment, Settle up (zeroes the balance, oldest owed first), Undo a payment. A musician sees "Band owes you $75.71" / "You're all square" and Owed / You're paid on each gig. Balances start with payouts logged this way (older ones were paid before tracking; they still count in reports). *Proof:* PS6–PS8; PAYS1.
- [x] **PAY-REPORT** *(fixed Dec 9)* *Who gets stuck:* a musician or treasurer at year end needing per-person totals, pay apart from reimbursements, for their own records (no tax advice in the app). *Fix:* Pay report: a year, by month (one person) or by person (everyone), Download .csv (one row per money movement, then per-person totals and balance) and Share as text; each payout's Share as text. Musicians see only their own; owners/admins anyone's or everyone's. *Proof:* PS9, PS10; PAYS1 (Sam's .csv and Pat's everyone report to the cent).
- [x] **PAY-REQUEST** *(fixed Dec 9)* *Who gets stuck:* a musician who bought something for the band and has to remember to ask. *Fix:* "+ Ask to be paid back" (what for, amount, date, note, receipt photo compressed to ≤ 200 KB in the document) → Waiting for approval under My requests; owners/admins see "Paid-back requests (N)" and it in Needs my attention: Approve and pay now · Approve, add to the next gig pay ("+ $X paid back" on that line, cleared when paid) · Decline with a reason. The musician gets each outcome in Needs my attention. Always a reimbursement. **Rules change** (workspace-proof/staging; production needs Rich's approval): members create only gig payouts or their own waiting request; payments, reimbursements and decisions are owners'/admins'. *Proof:* rules R9.3; unit PS11; browser PAYS2.
- [x] **PAY-HANDLES / PAY-LINK** *(fixed Dec 9)* *Who gets stuck:* a bandleader looking up each player's Venmo before paying. *Fix:* "How to pay me" (Pay, and Mates ⋮): Venmo, Cash App, PayPal.me, Zelle, preferred way, seen only by the musician and owners/admins (new `payHandles`, **rules change**). Mark paid / Settle up offers "Pay $X with Venmo" (Cash App, PayPal) with the note filled in, Zelle with Copy, then asks "Did the payment go through?" — the app never moves money. *Proof:* rules R9.4; unit PS12; PAYS1 (the Venmo address asked for, then Yes, mark paid (Venmo)).
- [ ] **PAY-RULES-PROD** The pay rules change above is in workspace-proof/firestore.rules (and so staging). *Who gets stuck:* nobody yet; production keeps the older rule, under which a member could also write a payment record. *Fix:* Rich approves the diff, then it is deployed. *Proof:* R9.3/R9.4 pass on the approved rules.
- [x] **PAY-EDIT** *(fixed Dec 11, see PAY-EDIT-HISTORY)* Correcting a payout was remove-and-log-again (PAY-FIX); payments recorded for a removed payout stayed as payments and counted toward the person's balance. *Who got stuck:* a bandleader who typed the gross wrong after paying people. *Fix:* owners/admins have Edit payout on the payout's sheet (the Split gig pay form, every field filled in, "What changed?" required); payments are never rewritten or deleted, so anyone already paid shows "Paid $X · still owed $Y" or "Paid $X · overpaid $Z". Remove this payout… now offers "Also undo the N payments" (off by default). *Proof:* `payedit.browser.test.mjs` PE1.
- [ ] **PAY-LESSON** The Help lesson "Gig pay and band contacts" shows the older form (no labels, no Change, no requests). Its steps still work (equal split is the default). *Fix:* re-record with the shares and paid-back request steps. *Proof:* TUT-P re-recorded.
- [ ] **PAY-SUB-NAMES** A sub is identified by name ("sub-dee-lane"), so the same sub typed two ways is two people in reports. *Who gets stuck:* a treasurer totalling a sub's year. *Fix:* the name list offered when adding a sub (done) plus a merge in the report. *Proof:* unit test of a merge.
- [x] **PAY-FIX-MUSICIAN** (Dec 10, review) A musician could make the band owe them any amount: a gig payout with an out-of-pocket cost paid by them, or saved per-person cents that added up but tilted the split. *Fixed:* a musician's payout is who played (ids and names, one share each, at most 20), with no costs, amounts or saved split (rules); out-of-pocket claims from a musician go through Ask to be paid back. The app works every split out from the shares, never from saved cents, and pays back only costs that fit the payout's expenses. *Proof:* R9.5, PS13, PAYS2 (Sam logs a gig; Pat sees $100 each).
- [ ] **PAY-MUSICIAN-LINEUP** A musician logging a gig still chooses who played and can add a sub, so they could leave a bandmate off (that bandmate's share goes to the rest). It is visible to everyone on the payout, and the leaders can remove and re-log it. *Who gets stuck:* a bandmate left off a payout by mistake. *Fix:* tell the people left off, or let leaders confirm musician-logged payouts. *Proof:* browser test where Ana is told she was left off. *Update Dec 11:* a leader now corrects a lineup with Edit payout (no remove-and-log-again), and a bandmate taken off a payout by a leader's edit is told in Needs my attention ("your cut $A → $0.00"); musicians on the payout can tap "Something's wrong with this payout?" (PAY-REPORT-PROBLEM). Still open: a musician-logged payout that leaves someone off tells that person nothing, and the person left off can't report it (the link is for those on the payout).
- [x] **PAY-SEEN-HOME** (Dec 10) A musician's paid-back outcomes (approved, declined) could drop out of Needs my attention before they saw them. The Pay tab marked outcomes seen 1.5 s after it rendered, but it checked that Pay was on screen when it set the timer, not when the timer fired. *Fixed:* it now checks when the timer fires, and marks only the outcomes that were on screen. *Proof:* PAYS2's "NEEDS MY ATTENTION · 2" step, which failed in CI on 18b6121 and in all 4 local runs before the fix.
- [x] **PAY-NOTICE-DIRECT** (Dec 10, bandleader on a Galaxy) A bandmate's paid-back request on Home took three steps to decide: the notice opened the Needs my attention list (a row "<band> · Pay", the request, and an "Open it on Pay" button), the button switched to Pay and only then opened the request; and in Approve and pay the How buttons (Cash, Venmo, Zelle…) didn't say they only record how the leader paid. *Who got stuck:* the bandleader approving a $18.50 strings request. *Fixed:* the Home notice opens Pay with that request's sheet up (Approve and pay now, add to next gig pay, Decline); in the 🔔 list a tap anywhere on the row does the same ("Review and approve"). With no pay link, the pay sheet says "No money moves here. Pick how you paid so the band's records match." and, when the bandmate saved nothing, "Sam hasn't added Venmo or other payment details yet."; with a saved handle, Pay with a tap is unchanged. Musicians' outcome notices still open the list. *Proof:* PAYS3 (Home notice → request sheet, no list; no-handle lines; Venmo link with amount=18.50; Sam sees "Approved · paid back"), PAYS2 (the 🔔 row).

## Tutorial library rebuild: groundwork (2026-12-09)
Plan: the three evaluators' reviews, combined (ROADMAP §27a). This is the player and kit work only; the re-recordings wait for the screens other tracks are still changing.
- [x] **HELP-CC** *(fixed Dec 9)* Captions showed twice: once burned into the video, and again from the `<track default>` the browser drew. *Fix:* the track is never `default` and is loaded "hidden"; the lesson's .vtt shows in a strip under the video (17 px, at most two lines, smaller type before a third line), on by default, with a CC button. Lessons whose captions are still in the picture (`burned: true`, every lesson but the overview until it is re-recorded) have no strip, and their CC shows off. *Proof:* HELP1 at 360×780, 390×844 and 375×667.
- [x] **HELP-END** *(fixed Dec 9)* The Next card under the video could never be seen at the end, because the end of a video jumped back to the list. *Fix:* an end panel offers ▶ Next (in the list's order), ↺ Replay and ‹ All tutorials. *Proof:* HELP1 plays It's gig day to its end, replays it, takes Next to Book or change a gig, and returns with All tutorials.
- [x] **HELP-ROWS** *(fixed Dec 9)* Rows didn't say who a lesson is for or how long it is; "Start here" listed one video, about photos. *Fix:* each row shows Bandleader or Everyone and its length (m:ss). The menu follows the plan's six topics, and Start here is open the first time someone opens Help. *Proof:* HELP1 and HELP-U1–U3; the lengths are read from the shipped files with ffprobe.
- [x] **HELP-REV** *(fixed Dec 9)* Only the overview was cache-busted. *Fix:* every lesson's `rev` is its video's hash, so a phone fetches a re-recorded lesson instead of its cached copy. Each lesson also has a poster frame (`tutorials/posters/`, at most 60 KB). *Proof:* HELP-U2 recomputes each rev and checks each poster; `node tools/tutorials/posters.mjs --check`.
- [x] **HELP-OVERVIEW-TITLE** *(fixed Dec 9)* The overview played under its subtitle. It now plays under its title, and the subtitle is a benefit line: "One app for the whole band: plan it once, everyone knows what's next."
- [x] **TUT-ORPHAN** *(fixed Dec 9)* `tutorials/start-your-band.*` shipped but was never listed. The files and their recorder (TUT1) are gone; the pilot's footage stays in `samples/tutorials/start-your-band/`.
- [ ] **TUT-REV-LABEL** The publish button reads "Publish rev 1" / "Publish rev 2", and "rev" is jargon. Lessons now say "version", so the narration and the button differ. *Who gets stuck:* a musician who hears "version" and looks for that word. *Fix:* label the button "Publish version 1". *Proof:* SP1 and the setlist lesson's label check read "Publish version 1".
- [ ] **HELP-WATCH-LINKS** The plan's "▶ Watch how" links in the empty states of Setlists, Pay and Songs, and the first-run "New here? 90-second tour" card on Home, aren't built. *Who gets stuck:* a new bandleader who never opens Home ⋮ never finds Help. *Fix:* add them once Wave 1 is recorded, because each link needs a lesson to play. *Proof:* a browser test taps each link from an empty band and a lesson plays.
- [ ] **HELP-FULLSCREEN-CC** In the phone's own full-screen player, the caption strip isn't visible, because it is part of the page and not the video. *Who gets stuck:* a viewer who goes full screen on a re-recorded lesson, which will have no captions in the picture. *Fix:* turn the track to "showing" only while the video is full screen (`fullscreenchange` / `webkitbeginfullscreen`). *Proof:* a check on a real iPhone and Galaxy.
- [ ] **TUT-RECORD-WAVE1** Re-record the overview and lessons 1–3, 6, 7 and 8 in template 2, after the Cancel gig, songs and Pay tracks merge (scripts in the tutorial-review SCRIPTS.md). Each recorder moves to `lesson(slug, { v2: true })`, `harborStreet()` and `cut2()`, as `tutorial-chat` already has. *Proof:* each lesson passes the kit's checks (format, +faststart, caption lines, banned words, labels on screen) and plays in Help at 390×844 with no scroll, readable captions and Next at the end.
- [ ] **TUT-NARRATION-HERE** Kokoro (Voice A) isn't installed in the build container, so the Dec 9 template-2 sample is silent, paced at reading speed. *Fix:* make the narration with `tools/tutorials/narrate.py` where Kokoro runs, then cut with `OOT_TUTORIAL_NARRATION_ROOT`. *Proof:* the cut's audio is −16 LUFS.
- [ ] **TUT-IPHONE-CAPTURE** "Get alerts on your phone" needs Safari's Share → Add to Home Screen, which an emulated phone can't show. *Fix:* capture those steps on a real iPhone (or from screenshots) and cut them in with the app steps. *Proof:* the lesson shows each iOS step and the alert arriving.
### Contacts and photo choosers (bandleader's Galaxy review, Dec 10, track H)

- [x] **CONTACT-PHONE-FORMAT** *(fixed Dec 10)* *Who gets stuck:* a bandleader typing 5555550142 into a contact; it stayed unformatted. *Fix:* js/oot-contact-format.js formats US numbers as typed, "(555) 555-0142" (1-prefixed 11 digits too; + numbers and other lengths left alone); tel:/sms: use digits. Same helper on Contacts, My phone & email, Mates member details, Pick from Contacts and a number typed into a gig's Booking / Day-of contact. *Proof:* unit CF-U1..3, CF-U6; browser CT3/CT4.
- [x] **CONTACT-EMAIL-DICTATION** *(fixed Dec 10)* *Who gets stuck:* a bandleader dictating an email; it became "Marcus Dot sample@example.test" and the Email button disappeared. *Fix:* email keyboard with no auto-capitals/corrections; spoken dot/at/underscore/dash cleaned on blur and Save; red note "That doesn't look like an email address"; Save blocked only when it is clearly not one (no @, two @s, nothing on one side). Old records are shown cleaned and stored cleaned on their next save. *Proof:* unit CF-U4/5; browser CT3/CT4.
- [x] **CONTACT-ALL-WAYS** *(fixed Dec 10)* Every way with data gets a button (call, text, email), the preferred one first with a gold outline and "Preferred". *Proof:* CT3 on the leader's and the bandmate's phones.
- [ ] **CONTACT-GIG-EMAIL** A gig's Booking contact / Day-of contact is one free-text line ("Name · phone · email"), so a dictated email typed there is not cleaned and the line has no call/text/email buttons. *Who gets stuck:* a musician on gig day tapping the day-of contact. *Fix:* separate name/phone/email fields for gig contacts (data change) or linkify the line on display. *Proof:* a browser story calling the day-of contact from Show day.
- [ ] **CONTACT-PHONE-INTL** International numbers are kept exactly as typed (no grouping) and a 7-digit local number is shown 555-0100 with no area code. *Who gets stuck:* a band touring abroad, or a contact saved without an area code (tap to call may dial the wrong area). *Fix:* a country-aware formatter (libphonenumber is large; weigh it) or ask for the area code. *Proof:* unit table for +44 / +49 numbers.
- [ ] **CONTACT-GALAXY-CHECK** Format-as-you-type was checked in Chrome with Playwright key events, not on Samsung Keyboard. *Who gets stuck:* possibly a Galaxy user if the keyboard composes digits differently. *Fix:* check on the Galaxy (staging): type 5555550142, backspace over the "-", dictate an email. *Proof:* the bandleader's phone.
- [x] **PHOTO-CHOOSER** *(fixed Dec 10)* A web page can't open Samsung Gallery or Dropbox directly. Every image sheet (band photo, band logo, profile photo, flyer photo / finished poster) now offers, in order: "🖼️ Choose a photo" (accept image/*,application/pdf → Android's Camera/Files sheet; Files → ☰ lists Gallery and Dropbox; a PDF is turned away with "Please pick a photo (JPG, PNG or WebP)."), "📷 Take a new photo" (capture; front camera for a profile photo), "⚡ Recent photos" (image/* → Google's Photo Picker). Tapping Choose a photo shows "Files → ☰ → Gallery / To leave without picking: ☰ → Recent, then swipe back." for 5 s. Returning without a file (the input's cancel event, or back in the app with no change within 1 s) clears the hint and any error. js/oot-photo-choices.js. *Proof:* HP1, PP1, GF2, tutorial-photos.
- [ ] **PHOTO-CHOOSER-GALAXY** The new rows, the 5 s hint and the return-without-a-file reset need a check on the Galaxy; Files reopens in the last folder used (e.g. deep in Dropbox) and each back swipe goes up one folder: the page can't change that. *Who gets stuck:* the bandleader backing out of Files. *Fix:* none in the app beyond the hint; confirm the wording helps. *Proof:* the bandleader's phone.
- [x] **PHOTO-TUTORIAL-RERECORD** The Help lesson "Photos and images" (tutorials/photos-images.mp4/.vtt) still shows and says "Pictures on this phone / Dropbox, Drive or another app"; its script line now says "Choose a photo". *Who gets stuck:* a musician following the lesson. *Fix:* re-record the lesson. *Proof:* tutorial-photos with RECORD on, new vtt. **Closed Dec 14 (refilm-people):** the lesson is retired from Help (its id opens Make it your band; Add your profile photo and the flyer lesson teach the rest); the video, poster and recorder are removed. *Proof:* HELP-U3 (the old ids open the replacements), HELP1 (no burned lesson listed).
- [ ] **PHOTO-HEIC** The chooser can't read HEIC (the existing message explains how to export). *Who gets stuck:* iPhone users picking a camera photo from Files. *Fix:* decode HEIC in the browser or on upload. *Proof:* brand-flyer HEIC case turns into an accepted photo.
- [ ] **PHOTO-SHEET-LIGHT-CONTRAST** (seen Dec 10, already in dcf2510) In light mode the image sheet's "Shows on everyone's Home in …" box and the "Add a photo credit (optional)" summary are pale blue on pale blue, nearly unreadable. *Who gets stuck:* a bandleader in light mode reading where the photo will show. *Fix:* light-mode colours for `.med-where` and `.med-credit-wrap summary` (with track F's sheet header work). *Proof:* contrast check on the band photo sheet in light mode at 390×844.
- [x] **BANDVIEW** *(fixed Dec 10, the bandleader's phone check)* He set his profile photo and saw it on Mates, but had no way to check Chat: his own messages don't carry his photo and nobody else in his band had written yet. *Fix:* after Save, Mates shows "How your bandmates see you": his Mates row and a sample band-chat message from him, drawn by the same functions Mates and Chat use (`_ootMatesCardShell`, `_ootChatMsgAvatar`, `_ootChatSenderLabel`, `_ootChatBubbleCss`, all via `_chatPortraitSrc`), so it can't drift; Done hides it. The portrait editor offers the same view any time ("See how bandmates see you", with Change my profile photo). *Decision:* his own bubbles stay without a photo (the convention in WhatsApp, iMessage and Messenger; the preview answers "what do they see?"), and his photo shows wherever Chat lists people on a bandmate's phone. *Proof:* BV1 (two phones, both signed up through the screens, the bandmate joins by invite link) and BV-U1–U3.
- [x] **CHAT-ART-PRIVATE** *(fixed Dec 10)* In a private band, tapping a bandmate's picture in the Chat list did nothing, and tapping the band's own picture opened Out of Time's band image titled "Out of Time · THE WHOLE BAND". *Fix:* a bandmate's picture opens their profile photo large (nothing to change); the band's opens the band chat. *Proof:* BV1.
- [x] **CHAT-BANNER-PHOTO** *(fixed Dec 10)* The new-message banner showed the sender's initials even when they had a profile photo. *Fix:* in private bands it shows the photo (initials until there is one), loading it if Chat and Mates haven't yet. *Proof:* BV1 (Lee, on Home, gets Jo's banner with Jo's photo).
- [x] **READBY-FACES** *(fixed Dec 10)* Read by listed names only, unescaped in an HTML dialog. *Fix:* in private bands each name has a small face (photo or initials), and names are escaped. *Proof:* BV1 (Jo's photo beside "Seen by: Jo Example", 22 px), BV-U1.
- [ ] **CHAT-MEMBERS-LIST** The band chat's header says "Everyone in the band · 2 members" but there is no list of who's in the conversation, so on his own phone a musician never sees himself listed in Chat (the direct-message list rightly leaves him out). *Who gets stuck:* a bandleader checking who can read band chat, or that his photo shows. *Fix:* tap the band chat header → a sheet of members with faces and roles (after the fixed-header work on Chat lands). *Proof:* a browser test taps the header on both phones and finds each member's photo.
- [ ] **BANDVIEW-STANDIN** A leader who sets the photo of a musician with no account (a sample mate) gets no "how the band sees them" preview. *Who gets stuck:* a leader setting up the roster before anyone joins. *Fix:* pass the member to `OOT_BANDVIEW.build` and word it "How the band sees <name>". *Proof:* a BV test saves a sample mate's photo and finds the preview with that photo.
- [ ] **CHAT-LIST-EMPTY-GAP** On a new band's Chat list (no band photo) there is about 330 px of empty space between Search chats / Shared items and the Band Chat row, in both themes (BV1 screenshots `bv1-e-lee-chat-list-*`). *Who gets stuck:* a new bandmate who thinks the list is empty and doesn't scroll. *Fix:* collapse the hero image slot when there is no picture. *Proof:* a phone screenshot test asserts the Band Chat row starts within 24 px of the search row.
## Who needs to know and Add to rehearsals / setlists (Rich's phone review, Dec 10, track G)
- [x] **WHO-EMPTY** *(fixed Dec 10)* (Rich, Galaxy, "OOT Staging Band" where he is owner) Cancel gig, Change the gig and Cancel rehearsal showed "Who needs to know · Choose who to tell." with nothing to tick and "Cancel gig (no one notified)", and no way to add anyone. *Root cause, reproduced from sign-up in the emulator:* the roster filter is right (it leaves out you, former members and sample mates, who have no account), so a band with only its owner has nobody to list, and the sheet said nothing useful; the list was also drawn once, from `members`, which the band chat store fills only when the whole chat is ready (band chat and every direct-message thread, or a 6-second wait), so a sheet opened before then stayed empty. With two bandmates who joined by link it listed both, Mates visited or not. *Who got stuck:* a new bandleader canceling a gig before inviting anyone, or anyone opening the sheet right after the app starts. *Fix (js/oot-pickers.js, one helper for all three sheets):* reads the chat store's roster as soon as it loads and redraws while the sheet is open (someone who joins from the invite link appears, ticked); each bandmate ticked by default (guests too), Select all / Select none, a count; with nobody to tell, "No bandmates to tell yet" and **Invite bandmates** (the Invite a musician sheet opens over it; closing it returns), and the button reads plainly "Cancel gig" / "Save change" / "Cancel rehearsal". Sample mates are named in a line saying they aren't told. The sheets' gig-name line was white on the light sheet; now the value colour. *Proof:* `browser/pickers.browser.test.mjs` PK1 (owner alone, Mates never opened: the empty state in all three sheets, dark and light; Invite from Cancel gig; two bandmates join while it is open, both ticked, Select none/all, both get the cancel notices); unit PK-U1/U2; CX1 and RS6 updated. *Not confirmed:* whether Sara had joined "OOT Staging Band" (staging data wasn't read); if she had and the list was still empty, the late roster was the cause there.
- [x] **ADD-MULTI** *(fixed Dec 10)* (Rich: "Add <song> to a rehearsal… tapping a row does nothing visible") The sheet system's outline rule (css/oot-sheets.css, four IDs and !important) painted over the selected row's gold border, so a tap changed nothing you could see; and only one rehearsal or setlist could be chosen. *Who got stuck:* a leader adding a song to the next two rehearsals or to both sets for a weekend. *Fix (js/oot-pickers.js):* every rehearsal / setlist is a tick box (role=checkbox, aria-checked), gold with ✓ when ticked, none ticked at first; the button reads "Choose a rehearsal" (disabled) until one is ticked, then "Add to 1 rehearsal" / "Add to 2 rehearsals"; the cue goes on every ticked rehearsal; the toast names them ("Added to Thu, Jan 7 and Sat, Jan 30 — “Watch the bridge”"). A rehearsal or setlist that already has the song says "Already in" and can't be ticked; on rehearsals, typing a cue makes those tickable to change only the cue ("Save cue on 1 rehearsal"; this sheet is still the only place a cue is edited). Canceled rehearsals are no longer offered. *Proof:* PK2 (one song to two rehearsals and two setlists, Already in, cue-only update, the bandmate sees both rehearsals with cues and both setlists); ADD1, sheets, stillmissing updated; unit PK-U3.
- [ ] **WHO-OTHER-LISTS** Two more "who to tell" lists don't use the shared helper yet: Edit rehearsal → Tell the band (index.html `er-r`, "No bandmates yet." with no Invite) and Publish setlist → Who needs to know (`gc-r`, no Select all / none, no empty state). *Who gets stuck:* a new bandleader editing a rehearsal or publishing a setlist before inviting anyone sees an empty list again. *Fix:* draw both with `OOT_PICKERS.who`. *Proof:* PK1-style checks on both sheets (empty state, then two bandmates ticked).
- [ ] **ROSTER-LATE** `members` (Mates, pay splits, proposals' "still to respond") is filled only when the chat store is fully ready, and stays empty if band chat or a DM thread fails to load. *Who gets stuck:* anyone on a slow phone in the first seconds, or a band whose chat read fails: those screens show no bandmates. *Fix:* fill `members` from the roster snapshot as soon as it arrives (as `OOT_PICKERS.rosterNow` does). *Proof:* a browser story with chat slowed or blocked: Mates lists the band at once.
- [ ] **REH-CUE-EDIT** A song's rehearsal cue can be changed only from Song details → + Rehearsal (type a cue, tick an "Already in" rehearsal). *Who gets stuck:* a leader on Rehearsal details who wants to change "Work on the ending" there. *Fix:* edit or clear a cue on Rehearsal details' song line. *Proof:* a browser check that the cue changes on the bandmate's phone.

## Fixed headers and sentence case (Rich's phone review, Dec 10, track F)
- [x] **FIXED-HEADS** *(fixed Dec 10)* (Rich: "on Mates → Contacts the header scrolls out of sight; on Songs it stays put — make every tab and every pop-up like Songs") *Who got stuck:* a bandleader on Mates with Contacts open lost the ⋮ and the title; Pay did the same once it was longer than the phone. *Fix:* Mates and Pay are columns like Songs/Setlists/Chat (header fixed, `#band-body` / `#pay-body` scroll); the ⋮ menus pin their title row with its ×; js/oot-fixed-heads.js holds the shared rules (.oot-tab-body, .oot-sheet-head). Module sheets, modals, the gig page, Help and Feedback were already pinned (js/oot-close.js). *Proof:* FH1 (every tab and sub-view, leader and bandmate, dark and light: header top unchanged after scrolling, the tab itself never scrolls), FH2 (Change the gig, Add contact, My notifications, Band photo, Gig options on a short screen).
- [x] **KEYBOARD-HEAD** *(fixed Dec 10, Android)* *Who got stuck:* typing in the last field of a long sheet slid the whole page up under the keyboard and the sheet's title bar off the top. *Fix:* viewport `interactive-widget=resizes-content` (Chrome makes room instead of sliding), the focused field brought into view below the pinned bar (scroll-padding), the tab bar steps aside while the keyboard is up. *Proof:* FH3 (the keyboard stood in for by a shorter window).
- [ ] **KEYBOARD-IOS** iOS Safari ignores `interactive-widget`; with the keyboard up it still pans the page, so a long sheet's title bar can slide above the screen while typing near its bottom. *Who gets stuck:* iPhone bandmates filling Add contact or Change the gig. *Fix:* size open sheets to `visualViewport.height` / offset while a field has focus. *Proof:* a WebKit (Playwright webkit) or iPhone check of FH3.
- [x] **SENTENCE-CASE** *(fixed Dec 10)* Labels and sheet titles in ALL CAPS ("BAND PHOTO", "VENUE · PUBLIC", "WHO NEEDS TO KNOW", "ADD TWIST AND SHOUT TO A REHEARSAL", gig page "LOAD-IN"…). *Fix:* the shared label classes no longer draw capitals; strings written in capitals rewritten (≈90 labels). *Proof:* FH4 (listed labels read in sentence case; no shared label class computes `uppercase`).
- [x] **CAPS-LEFT** *(fixed Dec 10)* Button and label copy still written in capitals after SENTENCE-CASE. *Kept in capitals on purpose (tags):* the STAGING tag, CANCELED and the other status pills (REHEARSAL CANCELED, GIG CANCELED kickers), the Home pills (NEXT GIG, TONIGHT, NO GIG), calendar tags (GIG, REHEARSAL), the Calendar month, the tab headers' taglines (GIG PAYOUTS, GIGS • REHEARSALS • EVENTS, ROSTER & CONTACTS), the NEW badge, and the admin-only notification-policy tables. *Rewritten at the source in sentence case:* every confirm dialog's buttons (69 okLabel / cancelLabel labels: Delete / Keep it, Remove, Discard changes / Keep editing, Post in band chat / Not now, Cancel invitation, Sign out…, and appConfirm/appPrompt's defaults Delete / Confirm / Cancel / Save); the gig page's Open in Maps (both buttons; the CSS that lowercased `.r366-gig-action-btn` is gone); Mates' pill "Contact list" (was CONTACTS drawn over by a CSS `::after`); Setlists' "No gig linked · open to link"; New setlist (Setlist name, Linked gig, Cancel / Create), Ready to build this setlist, + Add songs, Setlist actions; the + event chooser (What kind of event?, Gig, Rehearsal, Unavailable, Important date, Propose rehearsal, Personal · only me; js/oot-event-types.js no longer uppercases `.evt-pick-l`); Blackout date range / Start / End; the important-date sheet's Title / Date / Start time / End time / Notes; the countdown's Days / Hrs / Min and Show time; the rehearsal sheets' titles (Propose rehearsal, Edit proposal, Confirm rehearsal, Proposal status, Vote — …, Nudge 2 members) and Remove this entry / Remove <name>'s entry, Change response / Hide change; the update banner (A fresh update is ready, Update now, Later, Almost there, Try again, Dismiss); notifications/install steps; chat select bar (0 selected, All, Mine, Delete, Hide, Select) and Search chats; Delete event / Delete blackout / Restore; the export sheet's Send a file / Save to this device; the flyer sheet's field labels and Fit for / Framing for <format> (were `.toUpperCase()`), the venue sheet's labels; Find times' Found / Choose the version you play / Still need a time; the lyrics panel's Lyrics. *Who got stuck:* nobody blocked; the shouting buttons read differently from the rest of the app. *Proof:* FH4 (fixedheaders) now also reads the gig page's "Open in Maps" with no CSS case change, Mates' "Contact list" pill, and the + event choices (Gig, Unavailable… `text-transform: none`); songs SG4/SG5/SL3, calendaredit, cleanup, flyerimport, rehearsalflow, staging-build, home-calendar, pay-contacts, songlookup and nextgig assert the new labels.
- [x] **INVITE-TEXT-IT** *(added Dec 10)* Invite a musician → Create invitation link offered Copy link and (where the phone has a share sheet) Share…, so a bandleader texting a drummer copied, switched apps and pasted. *Fix:* a **Text it** button beside Copy link opens the phone's Messages with "<your name> invited you to join <band>. Tap to join: <link>" (`sms:?&body=` + `encodeURIComponent`, which Android and iOS both open). The link stays on screen in its field. *Who it helps:* the bandleader inviting from a phone. *Proof:* onboarding OB1 (Rich starts a band from a blank phone, creates the link through the sheet): Text it is visible on the same row as Copy link and on screen, its href is exactly `sms:?&body=` + the encoded message ending in the whole link, the body has no raw space, &, ? or #, and the link field still shows the link. The href is read, not followed (headless Chromium has no Messages app); opening it on a Galaxy and an iPhone is not yet checked.
- [x] **CONTACTS-NESTED-SCROLL** *(fixed Dec 10)* (the bandleader's Galaxy, Chrome, 412 px: Mates → Contacts → Contact list open, he tapped a contact; its details opened below the fold and swiping on the card didn't scroll, only a swipe on the "Contact list" pill did) *Cause:* `#contacts-list` was its own scroller inside `#band-body` (CSS `max-height:min(64vh,620px); overflow-y:auto; overscroll-behavior:contain`, and r440's `_layoutBandContactsDrawer` set a measured inline max-height). A swipe on a card scrolled that box, and once the box was at its end `contain` stopped the swipe from reaching the tab; opening a contact scrolled only the box. The pill's `position:sticky` was also overridden by a later `position:relative !important`, so the pill scrolled away. *Who got stuck:* a leader with more contacts than fit on the phone. *Fix (index.html):* the list has no height or overflow of its own and flows in `#band-body` (the tab's one scroller); the Contact list pill stays at the top of the body while the list scrolls under it; opening a contact scrolls `#band-body` just enough to show the whole card between the pill and + Add contact (a card taller than that lines up under the pill; collapsing doesn't scroll). "+ Add Contact" now reads "+ Add contact". *Proof:* `browser/contacts.browser.test.mjs` CT5: the leader adds 12 contacts through + Add contact on a 412 × 915 phone, a bandmate who joined by link uses a 360 × 780 phone; on both, no box between a card and `#band-body` has its own scroll range, touch swipes that start on a card (and on an open card's details) scroll `#band-body`, the pill stays at the top, and after tapping the last contact its ⋮ and note are whole on screen with no further scrolling; call/text/email links and ⋮ → Edit contact still work. CT5 fails on the previous build at the nested-scroller check. FH1 (fixedheaders) still passes.

## Switch account on staging (the bandleader's request, Dec 10)
- [x] **STAGING-SWITCH** *(added Dec 10, staging build only)* The bandleader tests on one Galaxy as himself and as a test musician, and had to sign out, tap "I already have an account" and type both fields each time. *Fix:* Home ⋮ → **Switch account (staging)** (js/oot-switch-account.js) opens a sheet: "Signed in as <name> · <role>" and the email; the accounts used on this phone (email and name only, newest first, at most 6, × forgets one; localStorage `oot_staging_accounts`, written only on the staging build); **Sign out and switch**. Tapping an account signs out through the app's own sign-out (drafts, trail and last band cleared, page reloads) and opens Sign in with that email filled in and the password field focused, so Chrome's password manager fills the password. No password is stored anywhere. Gate: `window.OOT_STAGING === true`, which only staging/build-staging.mjs writes (not `?samples=1`, which anyone can type on the live site). The sign-in email field is now `autocomplete="username"` (password stays `current-password`). *Proof:* browser/switchaccount.browser.test.mjs SW1 (no flag: no item, nothing remembered, `samples=1` doesn't turn it on) and SW2 (leader → bandmate who joined from an invitation link → leader → bandmate, same band, Owner / Musician, email prefilled, no password in localStorage).
- [ ] **STAGING-SWITCH-GALAXY** Not yet checked on the Galaxy: that Chrome offers the saved password on the prefilled sign-in form (it needs the password saved once per account on oot-staging). *Who gets stuck:* the bandleader, if Chrome doesn't offer it, types the password as before. *Proof:* on oot-staging, switch to the test musician and back; Chrome's key icon / suggestion fills the password.
- [ ] **SHEET-HEAD-IN-CARD** The shared `.oot-sheet-head` rule (js/oot-fixed-heads.js, `top: var(--oot-head-top, 0)`) used on the first row of an `.oot-sheet-card` pushes that bar down by the card's padding over the first line, because js/oot-close.js already pins that row with `top: minus the padding` and a negative margin. The switch sheet relies on oot-close.js's pin instead. *Who gets stuck:* whoever adds the class to a module sheet next (first line half hidden). *Fix:* `.oot-sheet-card > .oot-sheet-head` keeps oot-close.js's top. *Proof:* SW2's head-clear check, run with the class added.

## Gig setlist button and setlist names (decided Dec 10, the bandleader delegated the call)
- [x] **SETLIST-PILL-NAME** *(fixed Dec 10)* The gig card's setlist button read differently by role — a leader saw only the setlist's name, a musician "VIEW SETLIST · Harbor Night · Thu, Jan 14" — and a setlist made for a gig was named "<gig title> · <date>", so its header said the title twice ("Harbor Night · Thu, …" over "Harbor Night · Pier Room · …"). *Who got stuck:* a musician scanning a cramped card, and everyone reading a setlist header cut off at the date. *Fix:* the button reads "♫ View setlist" (or "♫ Add setlist" for those allowed to add one) for leaders and members, on the Calendar card, the saved-flyer card and the gig page, with the setlist's name as its accessible name and tooltip ("View setlist: <name>"); the flyer button beside it reads Make / View / Update flyer in sentence case everywhere. A setlist made for a gig is named after the gig's title alone (venue, then "Gig setlist" as before). The header's gig line drops the title when the setlist is named after the gig (also "<title> · <date>" names from before): "Gig · venue · city · date", read from the live gig, so a renamed gig shows its new title. Long names stay on one line with an ellipsis. *Proof:* SN1 (browser/setlistname.browser.test.mjs, from sign-up: leader and musician cards, default name, header, renamed gig, long title at 390 wide), G5 (gig-store unit), HC4/HL1/BAND1/CE1/GF1 updated.
- [x] **SETLIST-ONE-PER-GIG** *(fixed Dec 10)* A leader could link a second setlist to a gig from the setlist's LINKED GIG picker; the gig then showed only one of them and the other was silently orphaned on the card. *Fix:* the editor's LINKED GIG picker and the New setlist sheet's list mark gigs that already have a setlist ("· has a setlist") and choosing one asks "Replace “<other>” as this gig’s setlist?"; Replace unlinks the other setlist (kept, as a draft) and links this one; Keep it restores the previous choice (on the New setlist sheet, Keep it leaves the sheet open and creates nothing). Add setlist from a gig's card already offers only setlists not linked elsewhere. *Proof:* SN1 steps 7–9 (both answers, the saved records, the musician's card opening the new setlist, and the New setlist sheet).

## Setlists shared into band chat (bandleader's Galaxy review, Dec 10)
- [x] **CHAT-SHARE-TEXT** *(fixed Dec 10)* (Bandleader, Galaxy, 412px: a setlist sent to band chat posted the band name in ALL CAPS, a "━━━━" rule that wrapped onto two lines, the setlist name in ALL CAPS and deep indents; "what is the OOT … ALL SETLISTS line?") *Who got stuck:* every bandmate reading a shared setlist on a phone. *Fix:* in band chat and direct messages a setlist reads like the share preview: "<Setlist> · 12 songs · 47:49 · for <gig>, <date>" then "1. Title — Artist (Key · length)", no band title line (everyone there is in the band; the bubble names the sender), no ━, no ALL CAPS, breaks as "— Set 2 —" (`_ootBreakText`: the break's own name, never forced to capitals; also in the share preview and the .txt). All setlists in chat: "Setlist 1: <name> · N songs · m:ss" + numbered songs, without the "<Band> — all setlists" line. Texts, emails and .txt files keep one title line naming the band ("<Band> — setlist" / "<Band> — all setlists") for a sub or sound person outside the app; the one-setlist .txt (also the legacy app's Text option) lost its ━ lines and capitals. Older chat messages keep rendering and opening: detection follows the stored `shareType` (Open setlist, Share / Save, Shared items), and the old ━ header is still recognised. Fill practice band's sample share uses the chat text. *Proof:* chat CH1 (stored text starts with the setlist name, no title/━/caps, shareType `setlist:set-1`), chatshare CS1 (Dana's phone at 412px: the one-setlist and all-setlists messages, no title line, no ━, no caps, picture `cs1-c2-band-chat-setlist-shares`), setlistflow SF1 (the break "— Set 2 —" between songs 7 and 8), designaudit DA1, practice PB1.
- [x] **CHAT-SHARE-OTHER-TEXT** *(fixed Dec 10)* The events, song-library (.txt) and pay text exports still open with "OUT OF TIME - ALL EVENTS" / "<BAND> - SONG LIBRARY" and ━ rule lines, and Songs ⋮ → Share Library → Send to <band> chat posts the library text in that form (as do the legacy app's events/pay shares). *Who got stuck:* a bandmate reading a shared schedule or library in chat on a phone (the same wrap). *Fix:* the same treatment as setlists: chat text without the title, files with "<Band> — schedule" etc.; keep `_inferExportShareTypeFromText` recognising the old headers. *Done:* in band chat and direct messages the schedule, song library and pay log open with a short count line ("Schedule · 4 events", "Song library · 12 songs", "Pay log · 3 gigs") and no band title; the library lists songs as the share preview does ("1. September — Earth, Wind & Fire (Key E · 3:35)"). The .txt files, Text and Share options (also the legacy app's) open with "<Band> — schedule" / "<Band> — song library" / "<Band> — pay log" ("Out of Time — …" in the legacy app), in sentence case: event types "Gig:"/"Rehearsal:", "Total net", "Each member's total", "Your total", no ━ lines. `_inferExportShareTypeFromText` recognises the old "OUT OF TIME - ALL EVENTS", "<BAND> - SONG LIBRARY", "<BAND> - PAY LOG" headers and the new title lines. Not changed: Share / Save on a chat message still saves the message's own text (for messages sent from now on, that file has no band title line, as with setlists). *Proof:* menuwalk MW1 (Rich: Songs ⋮ → Share Library → Send to <band> chat, toast "Sent to Band Chat"; on Dana's phone the bubble reads "Song library · N songs" then "1. …", no ━, no "SONG LIBRARY"/band name in capitals, no title line, Share / Save still offered; bubble text read with $$eval, read-only); pay-contacts PC5/PL1 (the pay .txt opens "ALPHA Crew — pay log" / "Out of Time — pay log", "Total net", "Your total", no ━); `test/share-text.unit.test.mjs` (song-library and schedule file/chat text, old and new headers recognised; functions lifted out of index.html and called directly with fictional data, a shortcut a customer doesn't take).
- [x] **EMAIL-HANDOFF-BACK** *(Copy added Dec 10; the Gmail ← itself can't be changed)* (the bandleader's Galaxy, Dec 10: Mates → Contacts → a contact's email opened Gmail's compose screen; he closed the keyboard and tapped Gmail's top-left arrow, which went to his Gmail inbox, and a swipe back from there closed Gmail with the band app nowhere on screen. A swipe back from the compose screen itself returned to the app.) *Cause:* the email link hands off to the phone's mail app; Gmail's own ← goes up to its inbox, not back to the app that opened it. The band app is still open, behind it in Recent apps. Outside the app's control. *Who gets stuck:* anyone who emails a contact or bandmate from the app and backs out with the mail app's ←. *Options:* (a) a one-line hint under email links the first time ("To come back, swipe back or open Recent apps"); (b) a Copy address action beside the email so no hand-off is needed; (c) leave it. *Done:* (b). An open contact's email line has a Copy button; tapping it puts the address on the clipboard with "Email address copied". *Proof:* `browser/contacts.browser.test.mjs` CT3/CT4 tap Copy and read the clipboard back (the read uses page.evaluate, a check a customer doesn't make). The hand-off itself needs Rich's phone.
- [ ] **PAY-RULES-GAPS** (go-live review, Dec 10) What the production rules for Pay still don't stop: a payout lineup can list the same musician twice (the ledger then gives them two shares); gross and expenses have no bounds (a negative expense raises the net; true before this release too); `createdBy` on a pay request isn't checked; `plainPlayer` was trimmed to fit the 1,000-expression limit and no longer checks id/name/sub shape. All are visible to owners and admins on the payout and removable there. *Who gets stuck:* a band whose payout is entered wrongly, or a member who edits records outside the app. *Fix:* dedupe lineup ids in OOT_MONEY.lineupCents and the log sheet; bound gross/exp ≥ 0 in rules if the expression budget allows; check createdBy == request.auth.uid. *Proof:* rules tests for each (emulator), and a unit test for the duplicate lineup. *Update Dec 11 (workspace-proof/staging rules; production needs the owner's approval):* an update to a pay record now keeps `createdBy` and `createdAt`, must have a venue, number gross and expenses and a YYYY-MM-DD date, and its `edits` history only grows by one entry written by the editor (at most 20, oldest rolls off); musicians still can't update pay. Still open: the duplicate lineup id, gross/expenses ≥ 0, and `createdBy` on create.
- [ ] **ARCH-INDEX-SPLIT** *(before paid launch; the owner asked that this is not forgotten, Dec 10)* The app is one `index.html` of ~51,900 lines / 2.5 MB. *Who gets stuck:* a musician opening the app for the first time on a weak signal at a venue (every tab's code downloads before anything shows); later, any second developer and any security review. *Today:* CI caps the file at 54,800 lines and new features go in `js/` modules (48 so far). *Fix:* bundle + compress the published build (under 1 MB on the wire), lazy-load each tab's code, move Calendar/Songs/Setlists into modules and lower the CI cap as each moves. See ROADMAP §6.2 item 12. *Proof:* cold-open time on a throttled phone profile before/after, bytes on the wire before/after, lowered cap, full suite green.
  - **Step 1 done (Dec 21):** the two style blocks (17,480 lines) moved unchanged into `css/oot-app.css` and `css/oot-accounts.css`; image paths now count from `css/`. index.html 53,695 → 36,214 lines; CI cap lowered 54,800 → 37,500. *Proof:* all 2,739 elements on the opening screen have identical computed styles before and after, in dark and light, and the screenshots match byte for byte (scratchpad comparison, served locally with outside hosts blocked: a shortcut a customer can't take). New unit test CSS-URLS checks every style image path exists. The style files are cached by the phone separately, so an app update that only changes code no longer re-downloads 0.9 MB of styles.
  - **Step 2 done (Dec 21):** the main inline script (34,170 lines) moved unchanged into `js/oot-app.js`. Kept in index.html, because the publish build and the update check edit or read them there: the Firebase setup (`firebaseConfig`, `var db`) and `WHATS_NEW_VERSION`. A flag (`__ootSetupDone`) keeps the old one-script behaviour: if the setup stops part-way, the app code doesn't start. index.html 36,214 → about 2,050 lines; CI cap 2,200. Tests that read app code from index.html now read `js/oot-app.js` (U7, share-text, TT-U3, PN2, SW-U4, songs BUILTIN). *Proof:* unit 294/0; the opening screen's visible elements have identical styles and screenshots in dark and light (served locally with outside hosts blocked: a shortcut); the full suite on the committed version.
  - **Step 3 done (Dec 21): measured, then fixed the biggest cost.** Cold open on throttled Fast 3G (562 ms, 180 KB/s, 4× CPU, gzip like the host; Firebase blocked, so this is download time only): **40.5 s, 7 MB**. 5.5 MB of that was five small icons stored as 1254 px pictures (save icon 1.6 MB; Out of Time's hero logo 1.4 MB, fetched twice under two ?v= names; contact, calendar key and today icons 320–360 KB). Each is now about 4× its largest on-screen size (icons 192 px, a new Logo-display.png 384 px; Logo.png itself is the band's artwork and stays untouched, as SW-U checks). Over dark and light backgrounds at display size the difference is under 1/255 on average. Now **17.1 s, 1.8 MB**. CU3 keeps every image the page or its styles load under 250 KB; CU1–CU3 now run in the suite (they had been left out of test:unit). Proof: unit, tablogo, chatshare, contacts, calendarviews, staging-build. Gaps left: the hero logo still downloads for private bands that hide it (182 KB); js/oot-app.js is 626 KB gzipped (minify at publish next); 108 separate files.
  - **Next:** split `js/oot-app.js` by tab (Calendar, Songs, Setlists) and load each tab's code when first opened; then bundle and compress the published build.
- [ ] **BUSY-SCREENS** *(design review, Dec 10, after the owner flagged Pay and Contacts)* The Pay problem (main action small, secondary pills loud) repeats across the app. Ranked: (1) Home: art takes most of the screen; a musician's "rehearsal response needed" is a small pill and the tile below says "No rehearsal · + Plan one in Calendar" (a leader's job). (2) Songs, Setlists, Mates, Calendar Month have no visible add button (only in ⋮); Mates' biggest button is Add photo. (3) Every tab header is ~280px of an 844px phone (logo again, caps tagline, star rule). (4) Top bar crowded (role pill truncates the band name); Home ⋮ has 15 rows. (5) Setlist ⋮ has 11 rows; Share / Stage setlist / Publish for the gig sound alike. (6) Song details opens as a form with Save already gold. (7) Gig details repeats venue and date three times; Open in Maps biggest even with no address. (8) Download calendar file outranks the setlist and Directions on Show view. (9) In What kind of event?, Gig is the faintest choice. (10) Chat: MEMBERS banner and a gap above the list (the two pills moved to Chat ⋮ on Dec 10). (11) Mates: a ⋮ on every row; one opened over the wrong person; duplicates with Home ⋮ and Pay. (12) Calendar header badges cramped; the selected Month/Agenda side looks like the main button. *Who gets stuck:* musicians miss what they must answer; leaders hunt for Add. *Proof of a fix:* per screen, a 390px owner and musician screenshot where the one main action is the largest control, with a browser test asserting it (as PAYS1 does for + Log gig pay).

## Menus, Pay and the duplicate bandmate (bandleader's notes, Dec 10)

- [x] **MENU-SHEETS: Chat ⋮, a conversation's ⋮, Calendar ⋮ and Home ⋮ are the same bottom sheet as Songs, Setlists, Mates and Pay.** Who got stuck: everyone saw three different menu styles. Home ⋮ is grouped (Help, Band, Make it yours, Me, Bands, About; Admin folded; Sign Out last), with Help & tutorials first and marked with a dot until the overview is watched. Proven by homemenu HM1–HM5, feedback FB1, chatshare CS1, agendafilter AG1, interaction IX1, rehearsalflow RF1.
- [x] **NEW-HERE: "New here? Watch the 2-minute overview" on Home** for someone whose first band membership began after Dec 10 and less than 14 days ago; Not now hides it for good; it goes once the overview is played. Who got stuck: new members never found the tutorials in ⋮. Proven by homemenu HM5 (a new bandmate and a new leader, both from sign-up; no seeding).
- [ ] **NEW-HERE-MIGRATED** A band moved from r968 gets fresh memberships (joinedAt = the day of the move), so Rich and every longtime bandmate see "New here? Watch the 2-minute overview" across the top of the Home photo for 14 days after the move. *Who gets stuck:* a longtime member is told they are new and the photo is partly covered until they tap ✕ Not now. *Fix:* the move marks its members as existing (e.g. a migratedFrom/joinedAt carried over from r968) and the line skips them. *Proof:* migration MIG3 reaches Home after the copy with no "New here?" line, without the test tapping Not now (today it taps ✕ as Rich would).
- [x] **NEW-HERE-COVERS** "New here?" sat across the top of the Home photo panel and took the tap meant for a new leader's "+ Social links" pill and, on a short iPhone panel, "Add a band photo". *Who got stuck:* a brand-new bandleader setting up Home (backnav HB5, homegaps HG2 timed out on the covered control). *Fix:* js/oot-newhere.js places the line in the first spot on the panel that covers no control (top, below the corner pill, bottom, above the bottom links). *Proven by* HB5 and HG2 tapping those controls from sign-up with the line showing (no seeding).
- [x] **AGENDA-CONTRAST** Agenda labels below WCAG AA once the Calendar ⋮ became a bottom sheet and the audit measured the Agenda unobstructed: "+ Event" (2.4:1 dark, 1.7:1 light), "That’s everything coming up." (3.4 / 3.9), light "Load-in" (4.0) and the light Gig chip (4.4); and the What’s New count in Home ⋮ in light mode (3.6). *Who got stuck:* anyone reading Agenda on a bright screen. *Fix:* solid backgrounds and darker light-mode inks (index.html). *Proven by* designaudit DA1 and phoneaudit PA1, both themes.
- [x] **PAY-OWED-FOLD: Who's owed is one closed line ("Who's owed · 3 people · $390.00 ›"), tap to open.** Proven by payshares PAYS1.
- [x] **PAY-PIN-TOTALS: Band total and Your cut stay at the top while Pay scrolls; the Split gig pay title row pins just under them.** Proven by payshares PAYS1 (positions and what is on top read in the page).
- [x] **PAY-WHY: an uneven share or a flat amount asks why** (Ran sound, Brought the PA / gear, Sound and gear, Hauled gear / drove, Booked the gig, Bandleader, Played part of the night, Agreed flat rate, Other…). Required for a bandmate, optional for a sub. Shown as "Why: …" in the payout sheet and each person's history (the report and Share as text already carried the note). Payouts logged before this have no reason; the leader re-logs one to add it. Proven by payshares PAYS1.
- [x] **PAY-DUP-MEMBER: Pay counted a confirmed original-app musician twice** (their old roster entry and their account; Mates and Chat already showed one person since Dec 8), so a gig split one share too many ways. Pay now uses the same roster as Mates. The old entry is NOT to be removed from Mates: it holds that musician's history until the copy moves it. A payout logged while the duplicate showed must be removed and logged again by the leader (live data: the bandleader does it in the app). *Done Dec 10, 9:10 PM PST:* the bandleader removed the one affected payout and logged it again in the app: 6 players, 6.5 shares, one row per musician, with a reason on the larger share. Proof to add: a payshares case with a confirmed original-app musician (upgrade test fixture) showing one row in Split gig pay.
- [x] **PAY-CONSISTENCY: the Pay tab reads as one app** (the bandleader's review of the live Pay tab, Dec 10–11: every other menu "uses the new formatted menu with the coloring … except this one. This one opens up differently"; then the whole tab "looks haphazard"). *Who got stuck:* a bandleader or admin splitting gig pay and settling up: Split gig pay opened as a panel on the page with a ✦ button and a small spaced-out gold heading, Who's owed dropped a dark list open in the middle of Pay, "Who's owed" sat inside its card while "Pay log" sat above its card, and the sections were crowded together.
  - *What changed.* (1) **One sheet for everything on Pay.** The Pay sheet builder (js/oot-pay.js `sheet`) now draws the app's standard sheet, `.oot-action-backdrop > .oot-action-sheet` (the ⋮ menus' container), keeping its Stage Blue card classes: Request reimbursement, a payout's details, a person, Mark paid, Record reimbursement, the report, How to pay me, Past gigs, Who's owed and Split gig pay all have the gold title top left, the round × top right, the title row pinned while the body scrolls, and close with ×, a backdrop tap or the phone's Back. (2) **Split gig pay** opens in that sheet: the form (#pf: gig picker, venue, gross, expenses, Split equally / Change with shares and Why, Paid out of pocket, Add, validation, unchanged) moves into the sheet while open and back to its hidden place on Pay when it closes; Add closes the sheet and the payout shows in the Pay log. The ✦ button, the spaced-out heading and their old inline-card CSS (r708, r742, r893 in index.html) are gone. (3) **Labels:** every Pay sheet's field labels are the gold label token in sentence case (`.onb-label`: "Which gig?", "Gross pay ($)", "What it was for", "Amount ($)", "Date you paid", "How", "Date"…): gold #f5c518 on Stage Blue #13305f and deep gold #7a5800 on the light sheet, both above AA. (4) **Who's owed** is a row on Pay ("3 people · $390.00 ›") that opens the Who's owed sheet: total, one row per person with amount and ›; a person opens their sheet and closing it returns to Who's owed, redrawn. (5) **Layout:** one heading pattern, the gold section title above its card (Who's owed, Pay log, Paid-back requests, My requests, Your balance), 24 px between the gold + New pay entry and each section; Who's owed's card and the Pay log's rows are one card (the lifted card colour, its edge, 13 px corners, as Songs and Setlists rows), payout amounts in the value colour and the date and "You:" line muted (the gold amount and light-blue line on the light theme's white cards were 1.6:1 and 3:1). + New pay entry ▾ stays the one gold button with its two choices. All colours are the COLOUR-E tokens (`css/oot-sheets.css`, `css/oot-colour-e.css`); none added.
  - *Proof:* payshares PAYS1 (from sign-up, every write a tap): Split gig pay is inside `.oot-action-backdrop > .oot-action-sheet` with its title, a round × top right, no ✦, gold sentence-case labels; its body scrolls inside the sheet while the × stays on top; Add closes the sheet and the payout is in the Pay log; Pay shows "Who's owed" and "Pay log" headings above their cards, 20–28 px apart, Who's owed's card the same surface, corners and edge as a Pay log row; Request reimbursement is the same sheet with gold sentence-case labels; Who's owed opens inside `.oot-action-sheet` with the $390.00 total and three rows, closes with × and with a backdrop tap, Sam's row opens Settle up and closing him returns to Who's owed with $314.29 and two rows. PAYS2/PAYS3, pay-contacts, tutorial-paycontacts (validation keeps the sheet open, × closes it), migration MIG3, overview-tour, phoneaudit PA1, designaudit DA1 and sheets SH1/SH2 run locally; the whole suite runs in CI on the pushed commit. Screenshots, Galaxy 412 × 915, dark and light, before (branch tip f24680c) and after: [samples/pay-consistency/](samples/pay-consistency/) (Pay collapsed, New pay entry open, Split gig pay, Request reimbursement, Who's owed, payout details).
  - *Shortcuts in these tests:* the invitation link is handed between phones by the test; gigs are added through Calendar a few days back; colours, positions and what lies under the × are read (not changed) in the page with `locator.evaluate` / `page.evaluate`; screenshots switch light mode with `page.evaluate` and resize the phone to 412 × 915. No seeding, no injected sign-in or config.
  - *Open:* the 16 lesson videos still show the old Pay (folded into COLOUR-E-RERECORD; `pay-contacts` shows Split gig pay).


## Starting a band without approval (the bandleader, Dec 10)
- [x] **BAND-START-OPEN** *(LIVE Dec 10, 8:38 PM PST: rules deployed with the bandleader's approval, app `cadd540` published 8:49 PM; see LIVE-UPDATE-2026-12-10-evening.md)* (Rich: "Starting a new band should be relatively simple… don't make it so hard people get frustrated"; his own account hit "Starting a band is by invitation for now".) *Who got stuck:* every new bandleader, Rich included, without a `bandStarters` record made in the Firebase console: Create my band led to an approval screen and no band.
  - *Built:* any signed-in account starts a band with no approval. A quiet cap of 3 bands per account replaces the gate: `bandStarts/<uid>` `{n, last, at}` moves up by exactly one in the same batch that creates the band it names (`js/oot-band-setup.js` createBand), and the rules (`mayStartBand`, `match /bandStarts/{uid}`) refuse a band without that step, a step past 3, a count written alone, lowered, reset, deleted, listed, written for another account or pointed at a band that already existed. `bandStarters/<uid>` is kept as a console-only override that lifts the cap. The app checks the count first, and a fourth band gets a plain screen (*You've started 3 bands* / *Each account can start up to 3 bands for now. Need another? Send feedback from the ⋮ menu.*) with Back (and the Send feedback hint only where that menu item exists); nothing is written. The "by invitation for now / private rollout / ask to approve your account" screen is gone; any other refusal shows the usual error. Accounts that already own bands start counting from 0. A new What's New note (unreleased) says anyone can start a band.
  - *Proof:* rules R24.1 (a brand-new account starts three bands with no approval; the fourth is refused by the app with `band-cap` and by hand-made batches), R24.1b (the count can't be skipped, written alone, raised on an existing band, lowered, reset, deleted, written for another account, listed, read by another account, or spent on two bands in one batch), R24.1c (a `bandStarters` entry lifts the cap; no app account can make one), R24.2 and R24.3 unchanged in substance (strangers read and change nothing; an invited musician joins once); R14 runs without approvals; R25 adds the counts to what band owners and members can't list or reset. Browser UPG6: Nova signs up and creates The Night Owls on her first tap, makes two more from Home ⋮ → Create another band, and the fourth tap shows the cap screen with no fourth band. TUT-C: Jo creates Lantern Road straight from Create my band. PUB1 creates Rich's band with no stand-in.
  - *Shortcuts in these tests:* the `bandStarters` entry in R24.1c is written by the test (standing in for Rich's console step); uids come from the sign-in emulator; the test-only rule that let any account start a band in other browser tests (`composeBrowserRules` `bandStartGate`) is removed: every browser test now runs the real band-start rule.
  - *Live:* `production/firestore.r968-*.rules` regenerated (`node production/build-rules.mjs`); nothing deployed. Deploying needs Rich's approval and his PC (Firebase CLI). Until then the live app still shows the old approval screen to accounts without a `bandStarters` record, because the live rules refuse them.
  - *Feedback route:* "Need another? Send feedback from the ⋮ menu." shows only when Send feedback exists for the account (beta bands, `_ootFbOn`); otherwise the screen says just the cap, so nobody is pointed at a menu item they don't have. *Open:* a capped account outside the beta has no in-app way to ask for more (BAND-CAP-ASK below).
- [ ] **BAND-CAP-ASK** A bandleader outside the beta who has started 3 bands has no in-app way to ask for a fourth. *Who gets stuck:* a leader running several groups. *Fix:* a feedback or contact route for every account, then name it on the cap screen. *Proof:* a browser test where a non-beta account at the cap reaches that route from the cap screen.
- [x] **TUT-C-RERECORD** *(done: re-recorded in 5a2b9fa, live with cadd540 on Dec 10 evening; no lesson caption mentions approval)* The lesson video *Create your band & invite your musicians* (recorded Dec 6) still shows and narrates the approval step ("During the beta, starting a band needs approval…"). *Who gets stuck:* a new bandleader who watches it and waits for an approval that no longer exists. *Fix:* re-record TUT-C (`OOT_RECORD_TUTORIAL=1`, narration from the updated `samples/tutorials/create-band/script.json`, which no longer has the `closed` and `again` lines) and update its length in `js/oot-help.js`. *Proof:* the new clip and .vtt contain no approval wording; HELP1 plays it. Ship it with BAND-START-OPEN.

## New colours: Option E, gold titles on Stage Blue (the bandleader's pick after the design review, Dec 11)
- [ ] **COLOUR-E** *(B, staging preview; waits for the bandleader's approval on staging)* *(Dec 11: pages not approved; only the sheets keep it, see PAGES-BACK-TO-LIVE.)* "Option E: gold titles on Stage Blue, cards lifted", applied app-wide in dark and light. *Who it's for:* every musician; Rich asked to preview it on staging before it ships.
  - **What changed.** Dark: the page is Stage Blue `#13305f` (was `#060e1c` behind a bright blue glow); every card and field is a solid `#244a85` (was translucent white or navy gradients with gold gloss lines); section titles gold `#f5c518`, bold 700, 12.5 px capitals, .04em; values `#ffffff`; help lines `#c3d3ec`; list numbers `#8fb6e6`; the band name `#e6edf8` (white, no longer gold); gold stays the fill of the primary button and badges with navy ink `#0b1a36`. Light: page `#f1f4f9`, white cards with a 1 px `#c3d4ec` edge, section titles deep gold `#7a5800` (gold text on white is 1.6:1), values `#0b1830`, muted `#4a5d7e`, band name `#0b1830`; gold only as a fill. Measured (dark): gold title on a card 5.38:1, value 8.77:1, muted 5.79:1, card against page 1.48, band name on the page 11:1.
  - **Where.** Tokens in `css/oot-sheets.css` (`--sh-*`, plus new `--sh-card`, `--sh-card-edge`, `--sh-num`, `--sh-icon`, `--sh-band`) and `index.html`'s old ones (`--bg`, `--card-bg`, `--n4`); one six-ID layer in the new `css/oot-colour-e.css` carries them to Home, Calendar (Month, Agenda, day drawer), Songs, Setlists, Chat, Mates and Pay; Pay's own styles (`js/oot-pay.js`) use the tokens. Section titles take the title token everywhere: Gig Details and Rehearsal Details fields, the gig page from Home (Load-in, Sound check, Show, Setlist, Where, For this show), Song details' facts, the Flyer / Setlist tiles, Pay's titles and Pay log, and the ⋮ sheets' group headings (Help, Band, Make it yours, Me). Gold body text turned muted or white (the song artist on Songs and Setlists, the Mates invite card's tappable words). Icons and two-way switches that used the label colour now use `--sh-icon` blue, so gold keeps its meaning.
  - **Kept on purpose.** The band bar and tab bar stay the dark frame. Each member's colour (photo ring, name in Chat), the setlist's own colour, event-type colours, today's gold ring and the gig / rehearsal bars on the calendar. The Home logo panel stays a Stage Blue card in light too (band logos are drawn for a dark ground). Form field labels in edit sheets keep sentence case (Dec 10); only read-only section titles are capitals.
  - **Decision to confirm with Rich:** on Dec 10 he asked for no ALL-CAPS labels; Option E's section titles are capitals by its spec. Form labels stayed sentence case. If he wants the titles in sentence case, it is one line (`text-transform` in `css/oot-colour-e.css` section 6).
  - **Not converted yet (COLOUR-E-REST):** *(Dec 11: invite, What's New, Help, the band-chat thread, the flyer editor, onboarding and the Bands chooser are now on the tokens, see MENU-CONSISTENCY; feedback takes the module-sheet rules but was not walked)* full-screen pages not in the walk keep their own navy where they paint it themselves; inline `#8aa8d6`-family blues are mapped to the muted token only in dark mode, inside the app, sheets and ⋮ menus, by attribute (class rules that paint those blues, and light mode, keep their own colours); about 1,100 `body.light` rules in `index.html` are untouched and still win where they set their own colours outside the token layer. *Who'd notice:* a musician moving from a tab into one of those pages sees the older navy. *Fix:* move each page onto the tokens as it is next touched. *Proof:* DA1/PA1 extended to those pages with 0 under AA.
  - **Proof.** DA1 design audit (every tab, menus, leader and musician, dark and light): 0 labels under AA. PA1 phone audit (iPhone, small iPhone, Galaxy, dark and light): 0. GR1 Galaxy review, HM1–HM4 Home menu, SH1/SH2 sheets (one title colour, one section-title colour, AA everywhere), CGL1 Gold Leaf calendar, FS1 first session, FH1–FH4 fixed headers (FH4 now treats the read-only section titles as Option E capitals), ADD1, GF1/GF2, HT1/HT2, SD1, TUT-D, TL1 tab logos (the Calendar key keeps its transparent button, so no lit disc over the logo), PICK1, LF1–LF6 and SN1 pass against local emulators (PA1 now waits for a passing toast to leave before measuring: on CI a navy toast crossed a Home ⋮ row and was read as its background); the whole suite runs in CI on the pushed commit. Tests whose show-view text checks read the labels in sentence case now match them ignoring case. Screenshots: [samples/colour-e/](samples/colour-e/) (Gig Details, Home, Home ⋮, Calendar Month and Agenda, Songs, Setlists, Chat, Mates, Pay; dark and light; Galaxy 412 × 915, and the first five at iPhone 390 × 844), made by `workspace-proof/samples-tools/colour-e-shots.mjs`.
  - *Shortcuts in these checks:* accounts are made in the sign-in emulator; Home ⋮ → Fill practice band is reached with the staging `samples=1` flag (then tapped like a person would); light mode is chosen through the app's saved preference (`localStorage darkMode=0`) before load instead of tapping Display Mode; contrast and computed styles are measured in the page (`page.evaluate`), and the screenshot script hides the toast with `page.evaluate`. Nothing is seeded into Firestore.
- [ ] **MENU-CONSISTENCY** *(B, staging preview; ships with COLOUR-E)* Every menu, sheet, form and page on Home, Calendar, Songs, Setlists, Chat and Mates looks the same. *Who got stuck:* the bandleader, reviewing the app on his phone: the screens looked built by different people (navy pages with light-blue captions, a calendar key that dropped down under the button, an About the beta box with no ✕, labels in red, grey or gold capitals, two gold buttons in one form), and he had to point out each one himself.
  - **What changed.** The full inventory (63 items, dark and light, Galaxy 412 × 915) is in [MENU-CONSISTENCY.md](MENU-CONSISTENCY.md): 33 were off the standard, 31 fixed, 2 kept on purpose. Help & tutorials, What's New, About the beta (now with a ✕ and backdrop tap), the invite sheet, onboarding and the Bands chooser, the flyer editor, New setlist, Rehearsal proposals and New rehearsal proposal, the Calendar day drawer, Quick Paste, Delete Songs, App version and Export contacts now have the Stage Blue sheet surface, a gold title top left and a round ✕ top right on a fixed title row. The Calendar key opens as the standard ⋮ sheet ("Calendar key", `js/oot-menu-consistency.js`). Form labels in the gig, rehearsal, unavailable, availability, proposal, setlist, invite and onboarding forms are gold in sentence case. One gold primary per screen (the rehearsal agenda's Add, Cancel, Open in Maps, Pick from Contacts and + New proposal are outlined). Tab headers lose the ✦ rule and the 2.8 px spaced sub-titles; Chat "Members" and Mates "Contacts" become gold section titles above their cards; the Chat list starts under the header (it sat 150 px down). AA fixes: "You:" and your name on Home, Mates "Not set", Privacy "Restore all", your Chat bubbles (4.4 → 6:1), and light-mode text in the photo, schedule-share, shared-items, agenda-filter, share-preview and delete-songs sheets. Styles are in `css/oot-menu-consistency.css` (one 11-ID layer over `oot-colour-e.css`); `index.html` only gained two links and label classes, no lines.
  - **Decided (the bandleader, Dec 11): the divider stays.** The Chat and Mates line-word-line dividers he chose on Dec 8 ("divider B") had become plain gold section titles; he kept the divider ("like the yellow divider in the original… make sure we use the yellow line on that tab as well"). Section 8 of `css/oot-menu-consistency.css` now draws the Dec 8 divider on both tabs: gold lines either side, the word in the section-title token (`#f5c518` dark, `#7a5800` light), Russo One capitals as approved on Dec 8 (the `.oot-gold-word` card from COLOUR-E is gone too). The app has no other line-word-line divider (searched for `.oot-gold-word` and the `<i></i><b>…</b><i></i>` pattern); the wordless gold line under Band Chat in the original app's layout (`.chat-band-divider`) is unchanged. *Proof:* MC1 opens Chat and Mates in dark and light and asserts two gold lines level with the word, one each side, the word's colour and AA contrast (8.0:1 dark, 5.9:1 light), Russo One capitals, no card behind it, and that it is still a heading; chatcontacts finds the Members and Contacts headings. Pictures: `samples/menu-consistency/chat-divider-*.png`, `mates-divider-*.png`.
  - **What's left (MENU-CONSISTENCY-REST).** The day drawer and Rehearsal proposals keep their inline panels (with the sheet look) instead of moving into `.oot-action-sheet`, and forms stay in their `.ov > .mo` / `.oot-sheet-card` containers: many layout rules and tests read them in place. ⋮ sheets open centred and module sheets from the bottom, as in the Pay reference. Send feedback (beta bands only) was not opened by tapping; it is a module sheet and takes the same rules. *Who'd notice:* nobody by look; a developer adding a form must pick one of the three containers. *Fix:* move forms onto one container as each is next touched. *Proof:* MC1 with `{ action: true }` on every item.
  - **Proof.** MC1 (`menuconsistency.browser.test.mjs`) signs up, fills the practice band, adds a gig, then opens 25 menus and forms on the six tabs by tapping, dark and light, and asserts each: Stage Blue surface, gold title ≥ 17 px top left, round ✕ top right, gold sentence-case labels, at most one gold button, no spaced capitals, no ✦ / ✨; ✕ closes it, and a backdrop tap closes the Calendar key. DA1, PA1, SH1/SH2, HM, CX (eventcancel), ET (eventtypes), FH, agenda filter, rehearsal flow, rehearsals, setlist names, beta gate and dashboard, feedback, onboarding, roster, chat, close buttons, consistency, calendar edit and What's New pass on local emulators; the whole suite runs in CI on the pushed commit. Before/after pictures: [samples/menu-consistency/](samples/menu-consistency/).
  - *Shortcuts in these checks:* accounts are made in the sign-in emulator; Fill practice band is reached with the staging `samples=1` flag (then tapped); light mode is chosen through the saved preference (`localStorage darkMode=0`) and a reload instead of tapping Display Mode; colours, sizes and positions are measured in the page (`page.evaluate`). Nothing is seeded into Firestore.
- [ ] **COLOUR-E-RERECORD** 16 tutorials to re-record after approval: `overview`, `create-band`, `join-band`, `book-gig`, `gig-day`, `gig-flyer`, `build-setlist`, `share-setlist`, `propose-song`, `find-recording`, `propose-rehearsal`, `share-rehearsal-options`, `chat`, `pay-contacts`, `members-roles` and `photos-images` (`tutorials/*.mp4` and `.vtt`) all show the old colours. Steps and wording are unchanged. *Who'd notice:* a musician comparing a lesson with the screen. *Fix:* re-record with each `tutorial-*.browser.test.mjs` (RECORD=1) only after Rich approves Option E on staging; fold in SHEET-RERECORD and CAL-GOLD-RERECORD. *Proof:* a frame of each video shows the Stage Blue page, `#244a85` cards and gold section titles.
  - *Also (Dec 11, POP-MENUS-NAVY):* `members-roles` at 1:36–1:45 ("tap Ed's menu on Mates, then Change role") shows the old navy bandmate ⋮; re-recorded, it shows the Mate options sheet. No other lesson shows a converted menu on camera (the Add setlist chooser and the gig page ⋮ appear only in off-camera set-up).
  - *Re-recorded Dec 11 (late), on ec677df:* all 16 lessons again, same method and narration (Kokoro af_heart), so they show the bandleader's Harbor Street Band badge and band photo (e54c7da) and every ⋮ menu as the royal-blue sheet (986bfbc, 88f020f). The art appears where the band has uploaded it on camera: the overview (Home, every tab header coin, flyer) and Adding photos and images; the other lessons start from a new band, so Home shows "+ Add your logo" and the HS monogram, as a real new band would. Contact sheet and a 2-second frame scan of every lesson were checked: no navy pop-up menu anywhere (Calendar event ⋮ = Rehearsal options sheet in Share a rehearsal; Mate options, Band options, Song options, Setlist actions, Gig options, Pay options, Home Menu all royal blue). Share a rehearsal re-rendered byte-identical (its screens didn't change). New lengths: create-band 1:13, join-band 1:13, book-gig 1:08, build-setlist 1:15, share-setlist 1:19, chat 0:58, gig-flyer 1:02, photos-images 1:36, members-roles 2:12; revs in `js/oot-help.js`, HELP1 updated, `posters.mjs --check` passes.
  - *Re-recorded Dec 12, rebased onto 18c9498 (the bandleader's notes on the Dec 11 cut):* every lesson again, now with one short narrated line per tap (the recorder fails a recording if any line has two taps: `TAPS` in its log), each tap target ringed at least 1.7 s before the tap and the new screen held at least 1.9 s after it (`TIMING`), and every band on camera showing the Harbor Street Band badge and band photo (set off camera through the app's own pickers, `bandArt` in `tutorial-kit.mjs`; create-band adds them on camera). No end cards: each lesson ends on the app's own screen for its topic. Captions now leave when their voice ends, so no caption sits over the screen the next tap opens. No lesson mentions the original app. Chat is rewritten in texting language and ends with Search chats and Announcements; propose-song points at ▶ Listen; gig-flyer opens "Got a gig? Make a flyer." **Gig pay and band contacts** is now two lessons: **Gig pay: split it and settle up** (`tutorial-pay`, who played, 1.5 shares and why, Flat amount, Edit payout, How to pay me, Who's owed → Settle up → Mark paid by Venmo) and **Band contacts** (`tutorial-contacts`). Lengths, revs and posters in `js/oot-help.js`; HELP1/HELP-U updated. Chat, gig-flyer, propose-rehearsal, members-roles, build-setlist and the overview were recorded again on 18c9498 so they show the gold go-ahead buttons (RED-BUTTONS); the other lessons show none of those buttons. Lengths: overview 2:25, create-band 1:44, join-band 1:18, gig-day 0:38, book-gig 1:39, propose-rehearsal 1:55, share-a-rehearsal 1:06, propose-song 1:37, find-recording 2:02, build-setlist 2:01, share-setlist 3:01, chat 2:24, gig-flyer 1:34, photos 2:45, members-roles 2:22, pay 2:27, contacts 1:00. Every lesson: 0 narration/screen mismatches, every tap narrated, shortest hold before a tap 1808 ms.
  - *Re-recorded Dec 12 (night), after RED-BOLD, SAVE-WHEN-CHANGED, CAL-FILE-NOTICE and MATES-INSTRUMENT (on 98efc65 merged):* each of the 17 live lessons was checked for the four changes on camera (a 2-frames-a-second scan for the old pink #ffbcc0, then the frames after every ⋮, editor, details and Mates line). **Re-recorded (11):** `book-gig` (Gig options: Cancel gig / Delete gig were pink), `find-recording` (Song options: Delete songs pink; the song reopened at the end showed a gold Save), `propose-song` (Pat's Song options: Delete songs pink), `pay` (How to pay me opened with a gold Save), `share-rehearsal-options` (Rehearsal options: Cancel / Delete rehearsal pink; re-captured with `record-share-rehearsal.mjs` and re-rendered), `members-roles` (Mate options: Remove from band pink; Mates cards said Musician), `overview` (Song details with a gold Save; Mates without instruments), `contacts`, `photos-images` and `create-band` (Mates cards: instruments, no Musician label; a new leader's own card shows + Add your instrument). **Not re-recorded (6), none of the four changes on camera:** `join-band`, `gig-day`, `propose-rehearsal`, `build-setlist` and `share-setlist` (Setlist actions has no danger row above the fold; Gig details from the notice has no calendar card), `chat`, `gig-flyer` (a new flyer, not an existing editor). The cast's instruments are set off camera through Mates ⋮ → Edit name & instrument (`setInstruments`, tutorial-kit.mjs): Pat guitar & vocals, Sam bass, Ed drums, Jo keys, Dana saxophone; Ed and Rosa join on camera and show + Add instrument, as a real new member does. Lengths: overview 2:25, create-band 1:45, book-gig 1:40, share-a-rehearsal 1:06, propose-song 1:36, find-recording 2:02, members-roles 2:21, pay 2:27, contacts 0:59, photos 2:45. Every recording: every tap narrated (`TAPS`), shortest ring before a tap 1808 ms, shortest hold after 2047 ms (`TIMING`); captions end with their voice. Contact sheets (session scratchpad `lessons-dec12b/`): `contact-sheet-live.jpg`, `contact-sheet-new.jpg`, `<slug>-frames.jpg` (a frame every 2 s with its caption), `overview-frames.jpg`, `share-rehearsal-frames.jpg`, `posters.jpg`. *Shortcuts a musician can't take:* emulator accounts and the test app server; the fictional Harbor Street Band made through the app off camera, its logo and band photo handed to the pickers (setInputFiles); instruments typed off camera; invitation links handed between phones; YouTube and song lookups answered by the test (page.route, `tutorial-songfakes.mjs`) with the search key injected; the clock set by an init script; rings, dim, toast-hiding and the share stand-in drawn with `page.evaluate`; the overview's screens captured as stills; no `samples=1` flag.
- [x] **TUT-QUICKPASTE** *(found Dec 12 in the tutorial review)* No lesson shows Songs ⋮ → Quick paste / import (bringing a whole song list in at once); the lessons only use it off camera to set up a library. "Find missing details" is covered by Find the right recording and lyrics, and "Find missing times" by Build a timed setlist. *Who gets stuck:* a bandleader with 60 songs in a note or spreadsheet, who adds them one by one. *Fix:* a short "Import your song list" lesson (not built here: the coordinator asked only for the report). *Proof:* a `tutorial-importsongs` recording with one narrated line per tap.
  - *Fixed Dec 12:* the "Import your song list" lesson (`tutorial-importsongs`, 2:10, 9 taps, each with its own line) shows Songs ⋮ → Quick paste / import on camera; listed in Help → Songs and setlists. *Shortcut:* the song list is typed into the paste box by the test, not pasted from the musician's own note.
- [ ] **PAY-SETTLE-METHOD** *(found Dec 12 recording Gig pay)* A payment made through Who's owed → Settle up isn't tied to a payout, so the payout's line for that person says "Paid" with no method, while Mark paid on the payout's own line says "Paid · Venmo". Sam's own sheet shows "Paid · Venmo" either way. *Who gets stuck:* a bandleader checking a payout later, who can't see how a settled-up person was paid without opening their sheet. *Fix (proposal):* when a settle-up covers exactly the open payouts, record `forPay` on the payment (or show the latest payment's method on a fully paid line). *Proof:* tutorial-pay's off-camera check asserts "Paid · Venmo" on Sam's payout line.
- [ ] **R968-CARD-NAVY** *(found Dec 11 in the members-roles re-record)* **Musicians from the original app** (Mates ⋮ → Musicians from the original app, `#oot-r968-links .r968-card`, `index.html`) is still the old navy card (`.onb-card` gradient `rgba(14,26,58)` → `rgba(6,14,28)`), while the Band options sheet that opens it and the "Is this Ed Brooks?" confirm on top of it are royal blue. It is missing from the `#oot-invite .inv-card` selector lists in `css/oot-menu-consistency.css` sections 1–3, and from SHEETS-ROYAL-BLUE's "Not covered" list. *Who gets stuck:* a bandleader moving a band from the original app, who sees one dark panel in the middle of royal-blue sheets. Since Dec 12 no lesson shows it: the bandleader asked that the tutorials not talk about the original app, and members-roles no longer opens it. *Fix (proposal, needs the bandleader's yes since it changes a look):* add `#oot-r968-links .r968-card` beside `#oot-invite .inv-card` in those selector lists, no re-record needed. *Proof:* MC1/SH1-style check that the card has the sheet surface and AA text in dark and light; before/after at 412 px.

- [x] **AUTO-PUBLISH** *(set up Dec 10, 9:50 PM PST, approved by the bandleader: "if you think it's safe and the right way to do it, i approve")* Publishing no longer needs the bandleader's PC. `.github/workflows/publish-live.yml` runs `production/publish-live.mjs` when `production/publish-request.json` changes on the development branch (`dry-run`, `publish`, `rollback`, `rules-test`). Changed database rules wait for the bandleader's **Approve** on GitHub (environment `live-rules`, required reviewer) and deploy with a keyless Google sign-in limited to rules (provider `outoftimeband-live-rules`, service account `github-live-rules`, roles: rules admin, index admin, service usage consumer; no data access, no key file). Private build inputs are `live-app` environment secrets (song search key, lyrics helper address), limited to the development branch. *Proof:* dry run of ed07cb7 passed every stage with nothing pushed (run 1); rules-test: the bandleader approved on GitHub, the run signed in to the live project and read index settings, nothing deployed (run 2). *Setup steps:* `production/AUTO-PUBLISH-SETUP.md`. *Backup:* the PC route in `production/PUBLISH.md` still works.

## Edit payout, change history and Report a problem (bandleader's request, Dec 11)
- [x] **PAY-EDIT-HISTORY** *(built Dec 11; staging)* *Who got stuck:* a bandleader who typed $600 for a $660 gig after paying Sam, and every bandmate who then couldn't tell why their cut moved. *Fix:* owners/admins: outlined **Edit payout** under Share as text on a payout's sheet opens the Split gig pay sheet titled "Edit payout", everything filled in (gig and date, venue, gross, expenses, who played, shares or flat amounts and their reasons, out-of-pocket costs; costs from an approved paid-back request stay locked). **What changed?** (required, ≤140 characters, bandmates see it); Save is refused when gross is less than the expenses. A **Changes** box previews one line per person affected ("Ana $180.00 → $200.00", "Sam is paid $180.00 · now owed $200.00 · $20.00 still owed"). Saved on the same record with `editedAt/editedBy/editedByName` and an append-only `edits` list (at most 20: when, who, reason, gross/expenses/venue/date changes, each person's old and new cents); payments are never rewritten. The sheet then reads "Edited Dec 11 by Pat · <reason> · See changes (N)" (newest first), and each line shows "Paid $X · still owed $Y" (Mark paid for the rest) or "Paid $X · overpaid $Z" (on the person's sheet as owing the band). A person's payments each have **Edit** next to Undo (amount, how, date, note; kept in that payment's own `edits`). Bandmates whose cut changed get "<Venue> payout changed: your cut $A → $B · <reason>" in Needs my attention (venue/date-only edits tell nobody). Two leaders at once: the second save is refused with "<name> changed this a moment ago — reload." A payout logged before splits were saved is saved with its split as logged, and the form says so. Code: `js/oot-pay-edit.js`, hooks in `js/oot-pay.js`. *Proof:* `payedit.browser.test.mjs` PE1 (Pat, Sam, Ana on three phones from sign-up), rules R9.6. *Not browser-tested:* the two-leaders conflict message (transaction check only); out-of-pocket-only changes are listed in the Changes box but not stored per person in `edits`.
- [x] **PAY-REPORT-PROBLEM** *(built Dec 11; needs the new rules in production)* *Who got stuck:* a musician who sees a wrong amount and has to text the leader. *Fix:* a musician on the payout sees **Something's wrong with this payout?** → a sheet with a note (≤140) → the leaders see "<Name> says the <Venue> payout is wrong" in Needs my attention with **Edit payout** (the note shown at the top of the form; saving marks the report fixed) or **Not a mistake** (a short reply the musician sees). The musician can change or withdraw a waiting report; once decided it's locked. Only the leaders and the reporter can read the note: reports live in `bands/{b}/payCorrections` (kind `correction`), not in `pay`, which every member reads. With today's production rules the link stays hidden (the reports can't be read). *Proof:* PE1 (Ana reports, edits, Back closes the sheet; Pat edits from it; second report declined), rules R9.7.
- [x] **PAY-PILLS** *(built Dec 11, the bandleader's request)* Pay had a loud Who's owed card and the full log under a heading. *Fix:* three pills: the split-pay button (gold, with a banknote drawn in SVG), "Who's owed · N people · $X ›" (opens Who's owed) and "Pay log · N entries · last Dec 10 ›" (opens the log as a standard sheet; Back closes it; payouts open from there as before). A musician's balance pill reads "Your balance · …". Colour: gold kept after a three-person review (see the build report); a money-green mock is in `samples/pay-edit/variant-b-green-banknote-*`. *Proof:* PAYS1 (pill text, 8–24 px gaps, same card look), PE1 shots.
  - **Dec 11, the bandleader's decision: + New pay entry is money green (variant B), now real CSS** (`js/oot-pay.js` styles, not a test style tag). Green `#2e7d32` with white words and banknote in both themes: 5.13:1 (AA for its 16 px bold text); on the light page 4.65:1, and in dark a pale green 1.5 px edge lifts it off Stage Blue. The testers' worry (green reads as "paid", and colour-blind safety): it is a leaf green (hue 123°), not the teal of the paid status (`--sh-ok` `#6fe3b8` dark / `#0a6e4c` light, hue 158°); paid is a small dot and a word, this is a full-width filled button; and the banknote plus "+ New pay entry ▾" say what it is without colour. The mock used `#1f9d63` (white on it 3.46:1, fails AA) in dark, so the shipped green is darker. *Proof:* PAYEDIT asserts `rgb(46, 125, 50)` with white words in dark and light (light through the saved preference and a reload, named as a shortcut) and that it is not `--sh-ok`; PAYS1 unchanged (layout, order, size). Pictures: `samples/pay-edit/after-pay-tab-green-{dark,light}.png` (`after-pay-tab-pills-*` and `after-pay-tab-empty-*` re-shot green).
- [ ] **PAY-RULES-EDIT-PROD** The Dec 11 pay rules (R9.6 edit checks, R9.7 `payCorrections`) are in workspace-proof/firestore.rules and the generated production files, not deployed. *Who gets stuck:* until deployed, musicians don't see Report a problem; editing works on today's production rules (owners/admins may update pay) but without the shape and history checks. *Fix:* the owner approves the diff, then it is deployed. *Proof:* R9.6/R9.7 pass on the approved rules.
- [ ] **PAY-GUARANTEE-DOOR** *(backlog)* A gig paid as a guarantee vs. a door deal (or "greater of") can only be logged as the final gross. *Who gets stuck:* a leader who wants the deal on record before the night. *Fix:* deal type on the payout, gross filled in after. *Proof:* a browser story logging a door deal and settling it.
- [ ] **PAY-UNPAID-NUDGE** *(backlog)* Nobody is reminded when someone is still owed 7 days after a gig. *Who gets stuck:* the sideman waiting on $200. *Fix:* a leader notice "Sam still owed $200 for <Venue> (7 days)". *Proof:* a browser test with the clock moved, named as a shortcut.
- [ ] **PAY-OWED-ALL-BANDS** *(backlog)* A musician in several bands can't see what they're owed across all of them. *Who gets stuck:* a sub playing in three bands. *Fix:* "Owed to me" across bands on Home or Pay. *Proof:* multiband browser test.
- [ ] **PAY-EXPENSE-TEMPLATES** *(backlog)* Regular expenses (sound tech, PA rental) are typed every time. *Fix:* saved expense lines to pick from. *Proof:* browser test logging two gigs with one template.
- [ ] **PAY-YEAR-PDF** *(backlog)* A year-end PDF per musician, "for your records, not tax advice". *Who gets stuck:* a musician doing their taxes with only the .csv. *Fix:* PDF from the Pay report. *Proof:* browser test downloading it and reading the totals.
- [ ] **PAY-LEADER-CONFIRMS** *(backlog)* Payouts logged by a musician go straight onto everyone's balance. *Who gets stuck:* a bandmate left off (PAY-MUSICIAN-LINEUP). *Fix:* leaders confirm musician-logged payouts before they count. *Proof:* browser test: Sam logs, Pat confirms, Ana sees it only then.

- [x] **TAB-ICONS** *(Dec 11, the bandleader's pick)* The Songs tab icon (🎤) is the app's rehearsal symbol (🎸 is a gig). *Who got stuck:* a musician scanning the bottom bar, where the microphone says "rehearsal". *Fix:* Songs is the gold record 📀. *Proof:* the 10 CI checks on the pushed commit (the tab keeps its id and label, which every tab test taps). *Shortcuts:* none.
- [x] **TAB-ICON-MATES** *(Dec 11, the bandleader's pick)* The Mates icon (👥) was a flat grey silhouette beside full-colour emoji. *Fix:* the bandleader's own band picture (four players, made on another AI platform and supplied by him) cut out of its white background and sized to the tab (`css/tab-mates.png`, 96 px tall, `css/oot-tab-icons.css`). An SVG drawing was tried first and turned down. *Who got stuck:* a musician scanning the bar, where Mates looked switched off. *Proof:* the 10 CI checks on the pushed commit; mock-ups at the real tab size in dark and light sent to the bandleader. *Shortcuts:* none.

- [x] **TAB-PAGES-REVERT** *(Dec 11, the bandleader)* The menu-consistency pass was asked to make menus and sub-menus consistent, but it also restyled each tab's opening page. *Who got stuck:* the bandleader, who lost the ✦ star line under each tab header and the Calendar month name's wide spacing without asking for it. *Fix (his calls, from before/after screenshots of all six tabs):* the ✦ rule is back on every tab header, and DECEMBER 2026 has its original wide spacing (both rules removed from section 8 of `css/oot-menu-consistency.css`). Kept on his word: the new sub-title style, Mates' "Contact list" style, the gold line-word-line divider on Chat and Mates, Chat's list starting under the header, the green + New pay entry, and the new Songs and Mates tab icons. *Lesson:* a pass scoped to menus touches menus only; anything else it would change is shown first. *Proof:* the 10 CI checks on the pushed commit; before/after sheets in the session scratchpad. *Shortcuts:* the screenshots used emulator accounts, a fictional band, the `samples=1` flag, and light mode via localStorage.
- [ ] **PAGES-BACK-TO-LIVE** *(Dec 11, the bandleader; local branch `revert-pages`, waits for his OK on the screenshots before staging)* "I want everything back to the live app. You don't have to change the menus and the sub-menus back." *Who got stuck:* the bandleader, opening the Songs tab on staging: each song's gold border was gone, and every tab page (Home, Calendar, Songs, Setlists, Chat, Mates, Pay) had been repainted Stage Blue with flat lifted cards by COLOUR-E and the menu pass, which he had asked to preview for menus and never approved for the pages. *Who else would have:* every bandmate, the day it shipped, on their own phones.
  - **Reverted to the live app (cadd540).** The page colour (`#060e1c` dark / `#f0f4ff` light, `index.html` `html,body`, `.sc` and the `--bg`, `--card-bg`, `--n4`, `--card-border`, `--text`, `--aaa` tokens); every page rule in `css/oot-colour-e.css` sections 1–5 and 7 (tab header cards, song and setlist rows with their gold borders and gloss, the search box, the calendar grid, day heads, past and blackout days, Month/Agenda switch, Agenda rows, Chat rows, Mates cards and invite card, Pay's Band total / Your cut cards, the band name colour, the muted artist lines, the light-mode white cards and hairlines, the light Home logo panel, the light month name); the Pay page's `.sh` headings in section 6; the Pay log row rules (the log is a sheet now); Pay's pinned strip, pills and + New pay entry list colours (`js/oot-pay.js`: `#101e34` as live); the Mates contact filter colour (`js/oot-contacts.js`); and in `css/oot-menu-consistency.css` the page rules of section 8 (Mates' expanded bandmate details, + Add contact), section 9's Home "You:" colours and all of section 10 (the band-chat thread page); the own-message bubble is live's `#2f6dff` again.
  - **Kept (his picks).** Menus, sub-menus, forms and sheets: the standard sheet (`css/oot-sheets.css` tokens unchanged, `css/oot-menu-consistency.css` sections 1–7 and the sheet parts of 9, `js/oot-menu-consistency.js`, the label classes), and from COLOUR-E only the sheet parts: gold section titles inside sheets, light field-card edges, the faint inline blues inside sheets read as muted. Pay: the Who's owed / Your balance / Pay log pills (their shape; live card colours), Split gig pay and Who's owed as sheets, the green + New pay entry with its banknote, Edit payout and history, "Something's wrong with this payout?". The gold line-word-line divider on Chat and Mates (with one change, see question 5), Chat's list starting under the header, the ✦ rule, the month name's wide spacing, the new header sub-title type (colour back to live's), the "Contact list" title, and the Songs record and Mates band tab icons.
  - **Questions for the bandleader (reverted for now, each was a readability fix that changes the look):** (1) the band-chat thread page in the sheet look, including the Open setlist / Update gig button under a message (pink on the blue bubble is 3.6:1); (2) the own-message bubble a shade deeper (`#2459d6`) so white text reads better; (3) Mates' expanded bandmate details with gold labels and a readable "Not set" (it reads 1.6:1 in light); (4) the Calendar month name in plain deep gold in light mode. (5) *Changed for readability, please confirm:* the Members / Contacts divider word sits in the live app's navy pill (cream in light) again. Staging drew the bare gold word on Stage Blue; on the live page's bright blue the bare word read 1.8–2.9:1 (DA1 and PA1 failed), in the pill it reads as it does on the live app. The gold lines, type and placement are the staging divider. Also seen, unchanged from live: in light mode Chat's and Pay's header sub-titles are deep gold on a white header, while the other tabs' are gold on a dark header.
  - **Proof.** Three-way screenshots (LIVE | PROPOSED | NOW) of all seven tabs' opening pages at 412×915 in dark and light, a song tapped and a setlist open, and six menus and sheets in PROPOSED (session scratchpad `revert-pages/`). Computed styles of 25 page elements on every tab in both themes: PROPOSED equals LIVE everywhere except the header sub-title's type (kept). Browser checks run one file at a time on the committed version: see the commit message.
  - **Shortcuts a musician can't take:** emulator accounts and the test app server; a fictional band filled with the `samples=1` flag; light mode set through the saved preference before a reload; scrolling to the top, closing Song details (`clM`) and reading computed styles through `page.evaluate`.

- **SHEETS-ROYAL-BLUE (Dec 11, the bandleader's pick: mock-up C).** *Who got stuck:* the bandleader found the menus and sheets too dark in dark mode (Home ⋮, Songs ⋮, Gig options ⋮, New gig, Split gig pay, Who's owed), with near-black fields, and white text that didn't stand out. *Fix:* only the dark sheet tokens in `css/oot-sheets.css` changed: sheet `#17439a`, rows and cards `#1f51ab`, fields `#2658b6`, lighter edges and hairlines, muted `#d8e4f8`, icons `#b3d0f7`, red `#ffbcc0`. Home ⋮'s gold "Help & tutorials" row gets a solid row colour in dark (the see-through gold read olive). Light mode and the tab pages are unchanged. *Contrast (WCAG):* gold title on sheet 5.59, gold field label on card 4.56, white on row 7.44, muted on card 5.80, typed text in a field 6.66, placeholder 5.19, red on row 4.68. *Not covered (built differently, still dark):* full-screen song picker, flyer editor ⋮, chat emoji strip, "who are you" name picker. *Proof:* mock-ups `scratchpad sheet-blues/{menus,forms,others,light}.png`, rendered with the variant tokens injected as a style tag through `page.evaluate` (a shortcut), on the emulator with the fictional band from `samples=1`; sheets, menuconsistency, designaudit, phoneaudit and homemenu run on the committed change.
- [x] **CAL-EV-MENU-NAVY** *(found Dec 11 during the tutorial re-record; fixed Dec 11, see the Fixed line at the end of this entry)* The Calendar day card's event ⋮ menu (Edit / Share / Cancel / Delete rehearsal or gig, `.cal-ev-menu` in `index.html`) is still a small navy popover (`#0a1628`), while every other ⋮ menu is the royal-blue bottom sheet (SHEETS-ROYAL-BLUE) and What's new says "Every ⋮ menu is now the same sheet from the bottom of the screen". It also isn't in that entry's "Not covered" list. *Who gets stuck:* a bandleader or musician opening a rehearsal's ⋮ in Calendar, who sees a different, darker menu from the one on Home, Songs or a gig; it shows in the Share a rehearsal lesson (first two steps). *Proof of a fix:* the bandleader's yes on a side-by-side (dark and light) of the event ⋮ as a royal-blue sheet; menuconsistency and rehearsalflow browser checks pass; re-render share-rehearsal-options.
  - **Fixed (Dec 11).** The day card's ⋮ now opens the standard ⋮ sheet (`.oot-action-backdrop#cal-ev-backdrop > .oot-action-sheet#cal-ev-sheet`, built in `_ootDecorateEventCard` like Calendar ⋮ and a gig's details ⋮): gold title "Rehearsal options" / "Gig options" top left with the event and date under it, round × top right, a backdrop tap or Back closes it. Same items, same actions, same order and the same who-sees-what (Edit, Share, Send a gig change, Cancel, Delete); Cancel… and Delete… are red through `_ootDangerRow` (`--oot-danger`, Delete with its divider), so Cancel gig… is now red like everywhere else and light mode's Delete is red (it was dark text). The sheet keeps the `.cal-ev-menu` class and `data-for`, so the one pop-up rule, Back and every test that finds the menu by class still work; the navy rules in `index.html` now apply only to `.cal-ev-menu:not(.oot-action-sheet)` (the pop-ups below). Nothing else changed. *Proof:* before/after at 412 px, scale 2, dark and light (session scratchpad `cal-ev-menu/{before,after}-{dark,light}.png`); MC1 opens it in dark and light and asserts the standard sheet (Stage Blue surface, gold title top left, round ×, × closes it) with only Cancel gig… and Delete gig… in `--oot-danger`; SH1/SH2 measure it at WCAG AA in both themes; CE1–CE2, CL1, CX1, IX1–IX3, RS1–RS10, RF1, HC1–HC7, PC1–PC2, GF1–GF2 updated where they read the old pop-up (labels without the icon; the sheet's × instead of a second tap on the dots, which the backdrop now covers). The Share a rehearsal lesson was re-captured (`record-share-rehearsal.mjs`) and re-rendered with Kokoro af_heart (`render-share-rehearsal.py`, the same narration): still 0:57 (57.4 s), the first two steps now show the sheet; rev `099c8588` in `js/oot-help.js`, the poster (at 40 s, the share sheet) is unchanged and `posters.mjs --check` passes. *Shortcuts a musician can't take:* emulator accounts and a fictional band (Harbor Five, Harbor Street Practice) made through the app; the practice band filled with the `samples=1` flag; light mode set through the saved preference before a reload; colours read with `page.evaluate`; toasts hidden with `page.evaluate` in the screenshots and the lesson.
- [x] **POP-MENUS-NAVY** *(found Dec 11 while fixing CAL-EV-MENU-NAVY; fixed Dec 11, see the Fixed line at the end of this entry)* The other menus built by `_ootPopMenu` are still the small navy pop-up (`.cal-ev-menu:not(.oot-action-sheet)`, `#0a1628`): a bandmate's ⋮ on Mates, a contact's ⋮, the gig page's ⋮ (from Home's next-gig pill), the song editor's ⋮, the flyer's ⋮ and the Add setlist chooser. In light mode their red rows also don't all read red. *Who gets stuck:* a bandleader or musician on Mates or a gig page, who sees the older navy menu next to the royal-blue sheets; What's new says every ⋮ is the same sheet. *Fix:* make `_ootPopMenu` build the same `.oot-action-sheet` (as done for the event ⋮), keeping `.cal-ev-menu` and the item classes for the tests. *Proof:* the bandleader's yes on a side-by-side, dark and light; MC1 with `{ action: true }` on each; roster, contacts, menuwalk, eventcancel, flyerkit and feedback pass.
  - **Fixed (Dec 11, the bandleader's yes: every ⋮ menu and sub-menu is the royal-blue sheet).** `_ootPopMenu` now builds the standard ⋮ sheet, the same way as the Calendar event ⋮ (CAL-EV-MENU-NAVY): `.oot-action-backdrop > .oot-action-sheet` with the `--sh-*` tokens, a gold title top left with a subtitle (Mate options · name · instrument; Contact options · name · role; Gig options · gig · date; Song options · song; Flyer options · gig · date; Add setlist · For date · gig), a round × top right, and ×, a backdrop tap or Back close it. A row's leading symbol becomes its icon; Remove from band…, Delete contact…, Delete song… and Cancel gig… are red through `_ootDangerRow` (`--oot-danger`), which also makes them red in light mode. Same items, actions, order and who-sees-what; the sheet keeps `.cal-ev-menu`, `data-for` and every item class, so the one pop-up rule, Back and the tests still find them. Converted: a bandmate's ⋮ and a contact's ⋮ on Mates, the gig page's ⋮ (from Home), the song editor's ⋮, the flyer's ⋮ (saved flyer and editor), the Add setlist chooser, and, found by the grep for other small dark pop-ups, a rehearsal proposal's ⋮ (Edit proposal / Cancel proposal on the proposal card and its status sheet, `#10203a` with a purple edge; it keeps `.reh-more-menu` and `data-reh-action`). The flyer's View full screen and Earlier versions rows got icons (⤢, ↺) so no row has an empty icon box. The navy `.cal-ev-menu:not(.oot-action-sheet)` and `.reh-more-menu` pop-up rules are removed (nothing draws them now). Not converted: Pay's + New pay entry drop-down (an inline list under its button that Rich picked on Dec 10, not a ⋮ or a pop-up). Nothing else changed. *Proof:* before/after at 412 px, scale 2, dark and light, for all seven (session scratchpad `pop-menus/<menu>-{dark,light}-side-by-side.png`, contact sheets `pop-menus/all-dark.png` and `all-light.png`); MC1 opens each in dark and light and asserts the standard sheet, with only the red rows above in `--oot-danger`; SH1/SH2 measure each at WCAG AA in both themes; roster, menuwalk, chatcontacts, eventcancel, gigflow, cleanup, rehearsals, rehearsalflow and interaction read labels without the icon and close the sheet with × or its backdrop (its backdrop covers the dots, so a second tap on ⋮ no longer applies). *Lesson affected:* Members and roles (`tutorials/members-roles.mp4`, 1:36–1:45, "tap Ed's menu on Mates, then Change role") shows the old navy member ⋮; recorded under COLOUR-E-RERECORD for the next re-record, not re-recorded here. No other lesson shows a converted menu on camera. *Shortcuts a musician can't take:* emulator accounts and a fictional band (Harbor Street Practice) made through the app; the practice band filled with the `samples=1` flag; light mode set through the saved preference before a reload; colours read and toasts hidden with `page.evaluate`.
- [x] **TAB-ICON-MATES-BRIGHT** *(Dec 11, the bandleader's pick: option E, "a little brighter")* The Mates band picture was too dark to read on the dark tab bar. *Who got stuck:* every musician in dark mode looking for Mates. *Fix:* dark mode only, the picture itself is brightened (`filter: brightness(1.9) contrast(1.15)`, `css/oot-tab-icons.css`), with no circle or box, so it stays like the other bare tab icons; light mode is unchanged. Mock-ups of white circle, light-blue circle, glow and brighter were shown first; the circles read as a button. *Proof:* tab-bar screenshots before and after in dark and light, from a new leader's account made through Create an account (light mode set by adding `body.light` through `page.evaluate`, for the screenshot only).
- [x] **PORTRAIT-FULL / PORTRAIT-REFRAME** *(Dec 11, the bandleader)* "When you tap on them they open a little bit bigger… open it so it's big… is cropping and zooming and recentering built in and I just didn't see it because I didn't import a new photo?" *Who got stuck:* a musician whose profile photo is badly framed in the small circle: zoom and drag existed only after picking a new picture, so the photo they already had couldn't be adjusted (the band logo and band photo have had Reframe since PHOTO-REFRAME). The tap preview was half the phone's width. *Fix:* the tap opens the photo nearly full screen (`#oot-portrait-view`, up to 92% of the width or 62% of the height). Where that person may change the photo (their own; a bandleader for a musician with no account), the viewer shows **Reframe my photo** beside **Change my profile photo**, and the photo editor has **Reframe this photo**: it loads the kept original with its saved framing and the same Zoom slider and drag, with no new upload. The framing (zoom and centre) is now saved with every portrait so Reframe starts where you left off; older portraits work it out from their crop. A photo uploaded by another account (the original app's copy of a musician who has since joined) can't be re-cropped in place by the musician under the rules, so their reframed photo is saved as their own copy of the same original (no rules change). *Proof:* PV1 (`portraitview.browser.test.mjs`): Sam's photo opens at ≥85% of a 390-wide phone; Reframe my photo → Zoom 2 → Save → Mates shows the new framing; reopening Reframe brings zoom 2 back; Pat (bandleader) reframes Ed's original-app photo; no Reframe or Change on someone else's photo. *Not yet covered by a test:* a joined musician reframing the original app's photo (the own-copy path).
- [x] **ACCOUNT-DELETE** *(built Dec 21 on emulators after Rich's yes; goes live with the next publish once Rich approves the rules on GitHub. Privacy & data → Delete account (red). Removes the person's phone, email, address, birthday, payment handles, private notes, photo, busy times, alert settings, Only-me entries and beta log, leaves every band, then deletes the sign-in. Someone who started a band is told to hand it over first via Send feedback (no self-serve hand-over yet: see OWNER-HANDOVER). **Dec 24:** someone who runs bands now chooses for each, inside Delete account: hand it to any musician or admin, or delete the band (BAND-CLOSE). Confirm it's you (password, or Google) comes before anything is removed, so Firebase's "sign in again" no longer strands a half-deleted account. Proof: browser LDE3 (Google path not browser-tested: GOOGLE-REAUTH-CHECK). Proof: rules test R14.9, browser DEL1 (the old email and password no longer sign in; Pat sees Jo as "(left the band)").)* *(found Dec 11 while preparing the privacy-policy answers)* There is no way for a musician to delete their account and personal data from the app. *Who gets stuck:* any musician who wants to leave the app entirely, and the bandleader, whose privacy policy must otherwise promise manual deletion by email; app stores also require an in-app delete. *Fix would be proven by:* a browser story where a musician signs in, chooses Delete my account, confirms (red: it is destructive), and afterwards cannot sign in; their profile, phone, payment handles, portrait and private notes are gone; band records they were part of (gigs, pay entries) keep a neutral "former member" name; the bandleader sees them listed as former; rules tests prove no one else can delete another person's account.

## Red is only for delete, remove, cancel and danger (the bandleader, Dec 12)

- [x] **RED-BUTTONS** *(B; found Dec 12 from the bandleader's report of a red Send on the flyer; fixed Dec 12)* Go-ahead buttons were drawn in the danger red. *Who got stuck:* a bandleader or musician about to send, confirm or add something, shown the colour that means "this deletes": the flyer's **Send** ("Send flyer to … band chat?"), **Confirm rehearsal** (proposals), **Confirm it's Ed** (Mates ⋮ → Musicians from the original app → Yes, that's Ed), **Fill practice band**, **Add another** (accepting a suggestion already in Songs), **Sign out** and every other non-destructive confirm (Post in band chat, Save changes, Replace, Follow up, Reload, the Read by **OK**), the setlist-needed **Add setlist** (red edge, dark), and **Open setlist** / **Open gig** / **Update gig** under a chat message (pink, dark and light).
  - **Cause (confirm):** the shared confirm's OK button (`#app-confirm-ok`) starts with a red glow in its markup. `appConfirm` restyled the background for a go-ahead but kept that glow, and the sheet rule that paints a destructive OK red (`css/oot-sheets.css`, `[style*="255, 71, 87"]`) matched the glow, so every go-ahead OK was red. Two calls also defaulted to destructive (Add another; Make a new design on an original flyer).
  - **Fix (only these buttons):** `appConfirm` drops the glow for a go-ahead, so the OK takes the sheet's gold primary (`--sh-primary-bg`); Add another and Make a new design pass `destructive: false` (gold, with the check icon instead of the bin); the needs-setlist Add setlist keeps the prompt's own gold edge (the card's red edge, which says a setlist is missing, is unchanged); `.gc-chat-update` takes Share / Save's gold pill beside it. Delete, Remove, Cancel gig/rehearsal, Decline, Discard and Withdraw stay red.
  - **Proof:** RB1 (`workspace-proof/browser/redbuttons.browser.test.mjs`) walks 42 screens, sheets, shares, sends and confirms in dark and light, plus 10 set-up screens on three phones (the joining musicians' invitation, Join band and Are you Ed among them; 94 looks) at Galaxy size and reads every visible button's background, border and text colour: no red (hue 340°–20°, saturation over 40%) unless the label deletes, removes, cancels, declines or is danger; Remove this payout? keeps its red Remove. Before/after screenshots, dark and light, 412 px at DSF 2 (session scratchpad `red-buttons/`, contact sheet `all.png`).
  - **Shortcuts a musician can't take:** emulator accounts and the test app server; a fictional band filled with the `samples=1` flag; Ed's roster entry from the original app is SEEDED; invitation links handed between phones by the test; light mode set through the saved preference; colours read through `page.evaluate`.
  - **Tutorials that show an old red button (need re-recording before they go out):** `gig-flyer` (red Send; Open gig pink in Sam's chat), `propose-rehearsal` (red Confirm rehearsal), `members-roles` (red Confirm it's Ed), `chat` (red OK on Read by), `overview` (red-edged Add setlist, red Confirm rehearsal, pink Update gig and Open gig), `build-setlist` (red-edged Add setlist, dark).
  - **Sign out stays red (the bandleader, Dec 12):** the Sign out confirm's OK keeps the danger red (`appConfirm({ danger: true })` keeps the red glow; no bin icon). Every other go-ahead stays gold. *Proof:* RB1's Sign out step asserts the OK is red.
- [ ] **RED-ALERT-CARDS** *(question for the bandleader, Dec 12)* Two cards (not buttons) keep the alert red, as live: Home's **Needs my attention** card and the Setlists **Needs setlist** card's edge. They say something needs the leader; what they open has its own gold and red buttons. RB1 lists the Home card as an alert, not judged by its label. *Fix if he wants:* gold edges instead. *Proof:* side-by-side with live, dark and light, and RB1 with the card off the alert list.
- [ ] **RED-SKIP-CSV** *(C, question for the bandleader)* Songs → CSV import → duplicate row: **Skip** is pink-red (`_csvResolveDup`), **Update** green. Skip turns the row down, so it is left red; not walked by RB1 (no CSV file a person picks in a test). *Proof if changed:* a browser test importing a CSV with a duplicate.
- [ ] **RED-VOTE-LEGACY** *(C)* In the original app's Songs ⋮ (not band mode), **Vote on Suggestions** has a red edge and a red PENDING pill while votes wait. Original-app only, so not changed here. *Proof if changed:* r968 regression tests and a side-by-side with live.

## Unread badges come back on reopening (the bandleader's live-app report, Android, Dec 12)

- [x] **CHAT-READ-PERSIST** On the Chat tab, the red unread badges on direct-message rows ("4", "3", "9+") cleared once Rich read each conversation, but every time he closed and reopened the app they all came back (Band Chat stayed clear), and so did the dot on the Chat tab. *Who got stuck:* every musician with direct messages, on every open: the badges stopped meaning anything. *Cause:* the phone saved "read up to" per thread (`lastRead_…` in localStorage), but restored the marks only once at start-up (`loadLastRead`), for Band Chat plus the bandmates already in `members`. The roster loads after that, so `members` was empty, only Band Chat's mark came back, and every DM thread counted its whole history as unread again. Two smaller causes on top: the mark was the phone's clock (`Date.now()`), so on a phone running behind the server a just-read message still counted; and a message arriving while the conversation was open was counted unread once you left it. *Fix (index.html, chat read marks):* the mark is looked up per thread whenever counts are worked out (`_ootReadMark`, max of this session's and the saved one), so it no longer matters when the roster arrives; opening a conversation marks every thread it is made of (the bandmate's and their merged original-app stand-ins', `_ootConversationThreadIds`) read, and the stand-ins' old messages get their "seen" receipt too; the mark is max(now, newest message in the thread, previous mark); a message arriving in the conversation on screen (app in front) is read; and a message whose `seenBy` already holds you (read on another of your phones) never counts, so a read on one phone also clears the badge on your others as soon as that receipt reaches the server. The Chat tab dot uses the same counts. There is no app-icon count in the app's code (the Android icon dot comes from push notifications, unchanged). *Proof:* `workspace-proof/browser/chatread.browser.test.mjs` CR1 (Rich, Dana and Sam on three phones through sign-up and invitations; Dana sends Rich 4 DMs, Sam 3; Rich sees 4 and 3, reads both, they clear; he reopens: no badges, no Chat dot; Dana sends one more: Dana shows 1, Sam clear), CR2 (reopen with Rich's roster reads held back 3 s), CR3 (an old DM from Dana's merged stand-in counts on her row, opening clears it, reopening keeps it clear), CR4 (phone clock 2 min behind and every write dropped while reading, so only the phone's own mark can hold: still clear after reopening). All four failed on the old app (CR1: the Chat dot back after reopening; CR3/CR4: Dana's row back to 5 and 6) and pass now. Shortcuts a customer can't take: `?accounts=1`, the emulator test build (auth and Firestore emulators, injected emulator config), Playwright phones, CR2's delayed network reads and CR4's dropped writes (page.route), CR3's admin-seeded stand-in, merge mark and old message, CR4's clock set back with an init script. *After the update:* nothing to do; a DM thread read before the update clears for good the next time its conversation is opened (or straight away where its "seen" receipts already reached the server).
- [ ] **CHAT-READ-SYNC-OLD** Messages written before read receipts existed (or whose receipt write failed) rely on the per-phone mark only, so on a second phone they can show unread until opened there once. *Who gets stuck:* a musician using the app on two devices with old history. *Proof of a fix:* a two-context test where Rich reads on phone 1 with receipts blocked, then opens phone 2 and sees no badge (needs a per-member read mark stored in Firestore, e.g. `bands/{b}/members/{me}/reads/{thread}`, plus rules).

## Dec 12 evening (the bandleader, on staging 808caeb)

- [x] **RED-BOLD** *(B)* Delete / Remove / Cancel rows in the ⋮ menus were a pale pink (#ffbcc0) that "looks anemic, almost like a mistake". *Fix (he chose B of five side-by-side options):* bold red words (#ff4757 dark, #c8102e light) and a solid red icon tile with a white icon, divider above Delete (js/oot-close.js); Take down for everyone (announcements) and the chat gig card's red button take the same bold red. Status text (owed amounts, Canceled, Unavailable) is not an action and keeps its own colour. *Known trade-off, told to him:* bold red on the royal-blue rows reads at about 2.2:1 (below the 4.5:1 reading guide); the red icon and the bold weight carry it. *Proof:* CX2 (closebuttons) and MC1 (menuconsistency) read the red label and icon; RB1 still passes. *Lessons:* re-recorded Dec 12 (night) where a danger row is on camera (book-gig, find-recording, propose-song, members-roles, share-a-rehearsal, and the new import-songs, announcement): bold red words and the solid red tile; see COLOUR-E-RERECORD.
- [x] **SAVE-WHEN-CHANGED** *(B; fixed Dec 12)* Song details opened with a bright gold Save before anything was edited, so it read as if something needed saving. *Who got stuck:* a musician who only opened a song (or a gig, a contact, their pay handles) to look. *Fix (the agreed design):* every editor of something that already exists keeps its Save in the same place, dimmed (the quiet fill the ✕ uses, at 45% opacity, not gold) with `disabled` and `aria-disabled`, until the form differs from what it opened with; it turns the gold primary on a change and dims again when the change is undone; closing with changes (✕, phone Back, a tap outside) asks **Discard changes?** (Discard changes / Keep editing); with no changes it just closes; after a save, reopening shows the saved values with Save dimmed. One shared helper, `_ootSaveWatch` in js/oot-close.js (snapshots the fields on open, listens for input/change/taps, and checks every 0.4 s for values the app fills itself); the gig and rehearsal editor's existing discard prompt now goes through the same `_ootDiscardPrompt`, and `clM` asks for any watched modal. A recording length the app looks up as a song opens is not counted as the musician's change. Nothing else changed colour, layout or wording.
  - *Audit (Save shown enabled before any change → now; discard prompt before → now):*

    | Screen | How a person gets there | Save before a change | Discard changes? |
    |---|---|---|---|
    | Song details | Songs → tap a song | gold → **dimmed** | none → **yes** |
    | Edit gig | Calendar day → card ⋮ → Edit, or Details ⋮ → Edit gig | gold → **dimmed** | yes (kept, shared prompt) |
    | Edit rehearsal | the same, on a rehearsal | gold → **dimmed** | yes (kept, shared prompt) |
    | Edit unavailability | Calendar → an unavailable entry → edit | red-outlined Save changes → **dimmed** | none → **yes** |
    | Edit proposal | Calendar ⋮ → Rehearsal proposals → a proposal → Edit | enabled ("No changes to save" on tap) → **dimmed** | none → **yes** |
    | Edit contact | Mates → Contacts → a card ⋮ → Edit | gold → **dimmed** | none → **yes** |
    | Edit name & instrument | Mates → a member ⋮ | gold → **dimmed** | none → **yes** |
    | My phone & email | Mates → your own ⋮ | gold → **dimmed** | none → **yes** |
    | How to pay me | Pay ⋮ → How to pay me | gold → **dimmed** | none → **yes** |
    | Band links | Home ⋮ → Add social links / Band links | gold → **dimmed** | none → **yes** |
    | My notifications | Home ⋮ → My notifications | gold → **dimmed** | none → **yes** |
    | A personal event (edit) | Calendar → your personal event | gold → **dimmed** | none → **yes** |
    | Edit payment | Pay → a person → a payment → Edit | gold ("Nothing changed yet" on tap) → **dimmed** | none → **yes** |
    | Your report (edit) | Pay → a payout → Your report | gold → **dimmed** | none → **yes** |
    | A saved flyer, editing | a gig → Flyer → edit | gold → **dimmed until a change** (does not re-dim on undo: the flyer keeps its own "changed" flag) | yes, its own "Discard your changes?" (kept as worded) |
    | Change logo / band photo / profile photo | Home ⋮, Mates | already disabled until a picture is chosen | — (unchanged) |
    | Add new song · New gig · New rehearsal · Add contact · Propose rehearsal · Mark unavailable · new personal event · new flyer · new pay entry | create-new forms | enabled on an empty form; a tap says what's missing ("Song title is required.", "Add a name first." …) | — (left as they are; see SAVE-CREATE-FORMS) |
    | Setlist reorder | a setlist → ⋮ → Reorder | Save order enabled from the start (it is also the way out of reorder mode) | — (left; see SAVE-ORDER) |
    | Rename setlist | a setlist ⋮ → Rename | the shared name prompt, prefilled, Save changes enabled | — (left; see SAVE-RENAME) |
    | Edit payout | Pay → a payout → Edit payout | Save changes enabled (the Split gig pay form, shared with a new payout) | — (left; see SAVE-PAYOUT-EDIT) |
  - *Proof:* workspace-proof/browser/savewhenchanged.browser.test.mjs (SWC1, in the browser suite): Pat signs up and starts a band through the app, adds a song, a gig, a rehearsal and a contact by tapping, then for Song details, Edit gig, Edit rehearsal, Edit contact, Edit name & instrument, My phone & email, How to pay me, Band links and My notifications: opened → Save disabled, aria-disabled, not gold, 40–50% opacity; a change → enabled and gold; changed back → dimmed; changed again and ✕ → Discard changes?; Keep editing keeps the change; Save; after a reload each reopens with the saved value, Save dimmed, and ✕ closes without asking. Song details also asks on the phone's Back and on a tap outside, and the Keyboards switch and the private notes count. Screenshots (Galaxy, dark and light: before a change, after, the prompt) went to the bandleader. *Shortcuts named in the test:* emulator accounts and `?accounts=1`; the Save button's colour and opacity are read with page.evaluate; Back is the browser's Back; light mode is the saved preference set before a reload (screenshots only). Nothing seeded, no app function called. Edit unavailability, Edit proposal, a personal event, Edit payment, Your report and the saved flyer are covered by their own suites still passing (availability, rehearsalflow, payedit, flyerstate), not yet by a dimmed/gold check of their own.
- [ ] **SAVE-CREATE-FORMS** *(C, needs the bandleader's yes)* Create-new forms (Add new song, New gig, New rehearsal, Add contact, Propose rehearsal) show a gold Save on an empty form; a tap explains what's missing ("Add a name first." was a deliberate choice in CT1). *Recommendation:* keep them as they are — a dimmed button can't say why it's dimmed; if he'd rather they dim, dim until the required field is filled and keep the explanation as a line under the field. *Who gets stuck:* nobody is blocked; it's the same "reads as if something needs saving" on an empty form. *Proof:* per form, empty → the chosen behaviour; required field filled → gold.
- [ ] **SAVE-ORDER** *(C)* Setlist → Reorder shows Save order before anything has moved; it is also the only way out of reorder mode besides ✕. *Proposal:* dim it until a song moves and make ✕ leave reorder mode without asking when nothing moved. *Proof:* setlist test: Reorder → Save order dimmed; drag a song → gold; drag it back → dimmed.
- [ ] **SAVE-RENAME** *(C)* Rename setlist (the shared name prompt) opens prefilled with Save changes enabled. *Proposal:* the shared prompt's OK dims while the text equals the starting value (one change in appPrompt covers every rename). *Proof:* rename → OK dimmed; type → enabled; type it back → dimmed.
- [ ] **SAVE-PAYOUT-EDIT** *(C)* Pay → a payout → Edit payout reuses the Split gig pay form, whose Save changes is enabled before any change (a tap with nothing changed asks for a reason). *Proposal:* apply `_ootSaveWatch` to the form in edit mode only (js/oot-pay-edit.js buildEditUi), and ask Discard changes? on its ✕. *Proof:* payedit test: Edit payout → Save dimmed; change an amount → gold.
- [ ] **SAVE-FLYER-UNDO** *(C)* A saved flyer's Save changes dims until a change, but changing a field back does not dim it again (the flyer tracks "touched", not a comparison of its design, photo, framing and text). *Proposal:* compare a snapshot of the flyer's saved choices instead of the touched flag. *Proof:* flyer test: edit → dimmed; change the headline → gold; change it back → dimmed.
- [x] **CAL-FILE-NOTICE** *(the bandleader's yes, Dec 12)* Rehearsal/Gig details kept a permanent "Calendar file last downloaded …" card after a one-time calendar download (and a rehearsal always showed a Download calendar file button on the card); the bandleader didn't know what it was for or whether it goes away. *Fix:* the details ⋮ (gig and rehearsal) has **Download calendar file**, and after a download **Download calendar file again** with "Last downloaded Dec 12." under it; the details card shows a calendar line only when the downloaded copy is out of date (changed or canceled), with its own Download updated file / cancellation button. Home's "Changed since your calendar file" line is unchanged. *Proof:* PC1 (phonecal): no card before or after a download, ⋮ shows Last downloaded, the changed-gig card still appears and goes away after the update; IX3 (interaction): rehearsal ⋮ download, a double tap is one file, Download again is a second file. *Shortcuts a musician can't take:* emulator accounts and fictional bands made through the app; downloads read from Playwright's download event.
- [x] **MATES-INSTRUMENT** *(the bandleader's yes, Dec 12: "go with all recommendations… let all see admin")* Mates cards said Owner / Musician / Not joined yet under each name; "Musician" (the default) told nobody anything, and the instrument (stored on every member as `inst`, editable from ⋮ → Edit name & instrument) wasn't shown (taken off the cards in the original app's May tidy-up, r645). *Fix:* the instrument sits under the name (`.mbr-col > .mbr-inst`); a regular member has no label; Not joined yet, Owner, Admin and Guest keep theirs, seen by everyone; with no instrument set, leaders see **+ Add instrument** and a musician sees **+ Add your instrument** on their own card (opens Edit name & instrument). Band bar's role pill is unchanged. *Proof:* RM1 (roster) reads each card: no "Musician", the label only on Owner, the add link; chatshare, designaudit and sheets pass; pictures in dark and light at 412 px (session scratchpad `mates/mates-after.png`). *Shortcuts a musician can't take:* emulator accounts and a fictional band made through the app; toasts hidden with `page.evaluate` for the pictures; light mode set through the saved preference.
- [x] **HELP-BY-TAB** *(Dec 12, the bandleader picked C: "let's go with C..incorporate the change(s) you offered")* Help & tutorials grouped lessons by plan topic ("Gigs & rehearsals", …); the bandleader couldn't find Calendar, and the topic rows and lessons were one undivided blue. **Who gets stuck:** anyone looking for help with the tab in front of them. **Fix:** js/oot-help.js `GROUPS` lists the lessons by the app's tabs, without moving the lesson data: the gold overview card (with its poster), a pink Getting started (open the first time), then BY TAB rows set in from the left, in tab-bar order (Home amber, Calendar blue, never red, Songs teal, Setlists purple, Chat cyan, Mates orange with the tab's band picture, Pay green), each with its count. One tab open at a time; the opened tab slides to the top under the header; its videos are thin, lighter cards with a thin gold edge and a poster, beside a line in the tab's colour. Next follows the same order; a lesson not mapped to a tab would show under More (a unit test keeps that list empty). Help's list rows were taken out of the Dec 11 menu card rule (css/oot-menu-consistency.css); Help's card, header, × and section title keep it. **Proof:** HELP-U3/U5 (order, groups, Calendar blue, nothing under More), HELP1 (Getting started then the 8 tabs, every row's who and how long, one open at a time, the opened tab at the top, Next across tabs, Back and ✕), HM4 (Mates → Adding photos and images plays); dark and light pictures sent to the bandleader.
- [x] **HELP-ROW-GOLD** *(Dec 12, the bandleader: "go with dark proposal and matching white")* Home ⋮ → Help & tutorials was a filled gold card only in light mode, only outlined in dark, and plain once the overview was watched. **Who gets stuck:** a new member in dark mode skimming the menu ("Help doesn't stand out"). **Fix:** one filled gold card in dark and light, always, navy words and a navy ▶ like the overview card in Help; the dot still shows only until the overview is watched (index.html, Home ⋮ sheet CSS). Menu only. **Proof:** HM1 checks the gold fill and navy words in dark and light.
- [x] **TUTORIAL-TRACK** *(Dec 12, the bandleader: "track who's watching and which they're watching of the tutorials")* The beta study recorded only "Opened Help". **Who gets stuck:** the bandleader, who can't tell which members watched which lessons or whether they finished. **Fix:** Help tells the beta study when a lesson starts and when it is watched to the end (`tutorial.started.<lesson>`, `tutorial.finished.<lesson>`: names only, like every other action; fits the existing event rule, so no rules change). The Beta dashboard shows, per person, each lesson with plays, first played and watched to the end, and on Features, per lesson, who started and who finished it. Only for testers who joined the beta, read by the beta administrator only. **Proof:** BS-T (names, refusals, per-lesson summary), BD1 (Quinn watches It's gig day to the end and starts the overview; Rich's dashboard shows both, on Quinn's page and on Features). **Still needed on live (the bandleader's console steps, ROADMAP §30):** `betaAdmins/{his uid}`, the band added from the dashboard, each member taps Join beta.


## New lessons and the gaps found making them (Dec 12)
Lessons added (template 2, paced: each screen up before its line, one narrated line per tap, a ring of at least 1.8 s before each tap and a 2 s hold after it, no closing card): Bring in a sub for a gig (`sub-gig`, invite → Guest → the sub's Calendar → her flat fee in Split gig pay), Mark people paid or report a pay mistake (`settle-up`), Make it your band: logo and band photo (`band-look`), Import your song list (`import-songs`), Post an announcement (`announcement`). Recorders: `workspace-proof/browser/tutorial-{subgig,settleup,bandlook,importsongs,announcement}.browser.test.mjs`, pacing in `tutorial-paced.mjs`, the song lookups' stand-ins in `tutorial-songfakes.mjs`.
- *Re-recorded Dec 12 (night) on the current app (after RED-BOLD, SAVE-WHEN-CHANGED, CAL-FILE-NOTICE, MATES-INSTRUMENT):* all five, so they show the bold red Delete songs / Take down for everyone / Remove rows, Save dimmed on Song details, and instruments on Mates. `tutorial-paced.mjs` had stacked its own 1.5 s ring and 2 s hold on top of the kit's (which since the Dec 12 re-record rings ≥1.8 s and holds 2 s), so every tap held 4 s and the lessons ran 20–30 s long; a tap now gets one ring and one hold. Lengths: import-songs 2:10, announcement 1:18, band-look 1:43, sub-gig 2:06, settle-up 1:21 (TAPS = narrated lines in each; shortest hold before a tap 1809 ms, after 2047 ms). Listed in Help in today's order: sub-gig after Members, invitations and roles; settle-up after Gig pay.
- [ ] **BAND-IMG-SIZE** *(B, found making `band-look`)* The logo and band-photo pickers accept JPEG, PNG and WebP up to 25 MB and turn HEIC away with how to convert it, but never say how big a picture should be, and a small one (say a 200 px logo saved from a website) is taken without a word and blown up on every phone. *Who gets stuck:* a bandleader with only a small or blurry logo, who finds out when bandmates' Homes look soft. The lesson says "about 1200 pixels across" itself, which the app doesn't. *Fix:* under Choose a photo, one line ("Best: a PNG logo with a see-through background, at least 1000 pixels across"), and a warning when the picked image is under about 600 px on its short side ("This picture is small, so it may look blurry"). *Proof:* a browser test picking a 200 px fixture sees the warning and a 1200 px one doesn't; the line is on both pickers in dark and light.
- [ ] **GUEST-PAY-TAB** *(B, found making `sub-gig`)* A guest sub's Pay tab reads "Band total $0.00 · Your cut $0.00 · 6 members", offers + New pay entry and says "Pay log · nothing logged yet", even after the leader logged her $150 flat fee (guests can't read `pay` by the rules). *Who gets stuck:* the sub, who opens Pay to check her fee and is told nothing is logged, and may tap New pay entry and fail. *Fix:* for guests, Pay shows only their own payouts ("You're owed $150.00 for Lighthouse Pavilion") from a guest-readable copy, or says plainly "Pay is for band members; ask Pat about your fee", and hides New pay entry. *Proof:* the sub-gig story continues on Rosa's phone after the payout and asserts the new text, with no $0.00 and no New pay entry.
- [ ] **INVITE-AS-GUEST** *(B, found making `sub-gig`)* An invitation always joins people as Musician ("join … as a musician"); a sub has to be changed to Guest afterwards in Mates. Until then the sub sees proposals, votes and the band's pay. *Who gets stuck:* a bandleader bringing in a one-night sub, who forgets the second step. *Fix:* a "Joining as: Musician / Guest (a sub)" choice on Invite a musician, carried in the invitation. *Proof:* a browser story inviting as Guest: the sub's first Home says Guest and Pay/proposals are hidden, with no role change.
- Skipped, and why: *Get alerts on your phone* (phone alerts aren't set up in this version, so a lesson would teach a feature that isn't there); *Add to your Home screen* (needs a real phone's browser menu, which an emulated browser doesn't show); *Switch between your bands* (needs a second band with its own logo and band photo; there is no art for a second fictional band, so it waits for the bandleader's art); *Display mode* and *Cancel a gig* (Cancel is planned inside the Book a gig re-record); *Pay a sub or split pay unevenly* (built, then dropped: the main Pay lesson is being rebuilt with uneven pay and How to pay me, and paying a sub moved into `sub-gig`).
- Note for `import-songs`: Find missing details doesn't search YouTube (it starts from each song's saved recording); recordings for a pasted list come from Quick paste's "Also find a YouTube recording for each", shown only when the YouTube search key is set up. The lesson shows both, in that order.
- [ ] **BETA-DASH-FIND** *(Dec 12, found during setup)* After the bandleader made himself beta administrator, he couldn't find Beta dashboard: it sits in the folded **Admin** section at the bottom of Home ⋮, and the setup steps (BETA-DASHBOARD.md) say only "Home ⋮ → Beta Dashboard". **Who gets stuck:** the beta administrator on first use. **Fix to propose (menu change, needs a picture and a yes):** either name the fold in the steps ("Home ⋮ → Admin → Beta dashboard", done now in the doc) or show Beta dashboard unfolded for the administrator. **Proof:** BD1 opens it from a fresh Home ⋮ the way the steps describe.
- [x] **FIND-STAYS** *(Dec 12, the bandleader on the live app: 88 songs, 76 untimed, no Find missing details button: "I thought the pill would be there as long as items are missing, then go away once everything was filled")* **Who got stuck:** any leader who ran Find missing details once and closed it without Fill: every blank was remembered as looked up, so the button turned into the quiet "N songs need details you add yourself" line and the lengths it had found were never saved. **Fix:** (1) only a blank the lookup found nothing for counts as looked up; a value found but not filled is offered again; (2) the Songs tab keeps "Find missing details (N)" while any song has a blank (N = those songs) and drops it only when every song is complete; when everything has been looked up it checks every blank again; the quiet line stays under it for the songs only the band can fill. Songs tab only. **Proof:** STILL1 closes the first check without Fill, sees the button stay at (3) with "2 songs need details you add yourself", and the next tap checks only the 1 song whose found detail wasn't filled; later steps see the button stay at (3) and (2). Existing remembered lookups on live: the button shows and re-checks every blank.
- [x] **SET-LIB-MATCH** *(Dec 12, the bandleader: "by filling it in setlist will that fix the song in Songs?")* A setlist song is matched to Songs by its link, else by title (a setlist from the old app, or a song deleted and added again), and its length shows from Songs that way, but Find missing times and Type time used the link only: such a song read "not in Songs — type its time" and a typed time was saved on that setlist only, leaving Songs blank. **Who got stuck:** a leader with setlists from the old app, or who deleted and re-added a song. **Fix:** one match (`_ootSetSongLib`) for showing, finding and typing times, so a time found or typed in a setlist is saved in Songs. **Proof:** ST2 deletes Unknown Tune from Songs (the setlist keeps its copy), adds it again, opens Find missing times: not "not in Songs"; Type time 3:33 is saved on the new Songs entry and the total reads 3 songs · 10:59 (every song timed).
- [x] **BETA-ADD-OWN** *(Dec 12, the bandleader on the live app: "once I paste and tap Add the screen resets and takes me to the homepage")* The beta administrator adding the band he has open: the moment its betaBands record appeared on his phone (before the server had it), the beta gate restarted the page to show him the beta terms, so the add was lost and he landed on Home with no band in the beta. **Who got stuck:** any administrator who is also in the band he adds (Rich, the first real use). **Fix:** the gate ignores a record still waiting for the server, and while the dashboard is open it holds the restart until the dashboard closes; the message reads "Out of Time is in the beta. Close the dashboard to join it yourself." **Proof:** BD2 (the leader made administrator, adds his own open band: the dashboard stays open with that message and lists the band; closing it shows his beta terms; Join beta opens the band). BD2 fails on the old code the same way ("Add own band: undefined", the dashboard gone). Shortcut, as BD1: betaAdmins created in the emulator.
- [x] **HELP-TOP** *(Dec 12, the bandleader: "every time I come back … it should come to the top")* Help reopened where it was last scrolled. **Fix:** Help opens at the top every time; Back from a video still returns to the lesson he played. **Proof:** HELP1 scrolls down with Mates open, closes, reopens: scrollTop 0.
- [x] **HELP-JOBS** *(Dec 12, the bandleader: rethink Help's groups, names, order and collapse; approved the pictures)* Help was grouped by tab, so a new musician had to know which tab a job lives on. **Fix:** overview, then Start here, Set up your band, Songs & setlists, Rehearsals, Gigs, Talk to the band, Getting paid; each video keeps a chip naming its tab; all closed except Start here the first time; several open at once; one Open all / Close all. The old by-tab list stays behind `env.layout = 'tabs'`. Gigs is purple, not a second blue, so it doesn't merge with Rehearsals. **Proof:** HELP1 (groups and order, tab chips, several open, Open all / Close all, Next follows the new order, closed on return, opens at the top); HELP-U3/U5; pictures from `workspace-proof/browser/help-jobs-preview.mjs`.
- [x] **BDAY-MMDD** *(Dec 12, found by the Home stress test)* Mates → My phone & email saves a birthday as "MM-DD", but the birthday helpers only read "YYYY-MM-DD", so no band member's birthday ever showed (no HAPPY BIRTHDAY on Home, nothing on the Calendar, no "birthday in N days"). **Fix:** one reader (`_ootBdayParts`, js/calendar-date-helpers.js) takes MM-DD, YYYY-MM-DD or M/D for Home, Calendar and the countdown line. **Proof:** BDAY-U1; Pat sets today's birthday through Mates and Home shows HAPPY BIRTHDAY, also after reload.
- [x] **HOME-CROWDED** *(Dec 12, the bandleader: "deploy all notices… see if it's overwhelmed")* With every Home item on at once (`workspace-proof/browser/home-everything.mjs`, fictional band, leader and musician, 3 phone sizes, dark and light) nothing is cut off on Galaxy/iPhone, but: (1) on a small iPhone (375×667) the musician's Home has to scroll 126 px, the band photo sits under the tab bar and the announcement disappears; the leader's announcement is squashed under the logo panel; (2) the logo panel stays the same height (≈293 px) however crowded Home gets, so everything else is squeezed instead; (3) "New here?" covers the Facebook button and touches Instagram; with "Also today" too, the band photo is almost hidden; (4) "1 rehearsal response needed" sits on top of the logo artwork, and the band's tagline is drawn over the logo art where it can't be read; (5) on iPhone the announcement's second line is cut in half. **Who gets stuck:** a musician on a small phone on gig day, the busiest day. **Proposal (pictures first):** shrink the logo panel when Home is busy; fold the small notices (calendar file, needs my attention, song vote, rehearsal response) into one "Needs you · N" row; keep New here and Also today off the social buttons. **Proof:** home-everything.mjs with no overlaps, no scroll, photo ≥ 1/5 of the screen at 375×667. **Done, live Dec 12 (5a39c9f):** two or more notices fold into one NEEDS YOU row with a sheet listing each; the logo panel gives up height so the photo keeps ≥ 22% of the screen (never taller than the whole photo); cards keep their height; New here moves clear of the social buttons and hides them only when no spot is free. home-everything.mjs: no overlaps or scroll on Galaxy/iPhone; small iPhone scrolls 1–16 px. Phone-calendar test PC1 updated to open the NEEDS YOU row. Shortcuts in home-everything.mjs: seeded fictional band data and injected emulator sign-in. **Still open (proposal, pictures first):** tagline drawn over the logo art; the small-iPhone overlay case.
  - **Built (Dec 12, the bandleader: "go ahead and follow your advice"):** two or more small notices fold into one "NEEDS YOU · N" row (js/oot-home-needs.js) whose list opens each notice's own screen; the logo panel gives up height (down to 130 px, logo shrinks with it) so the photo keeps ≥ 22% of the screen, 196 px with New here / Also today on it; Home's cards no longer get squashed (the announcement shows whole); on a small phone with no free spot New here sits at the top and the social buttons step aside until it is dismissed; the birthday card has a light-mode look. **Still open:** on a 375×667 phone with every item on, the photo is mostly covered by New here and Also today, and Home runs 16 px past the screen; the band's tagline still sits on the logo art (both noted for the bandleader).
- [ ] **BETA-ADD-MSG** The dashboard's add message lives only while the dashboard is open; when something goes wrong a leader can't screenshot it after reopening. Proposal: keep the last add result on the Bands view until the next add. Proof: BD1 reopens the dashboard and still reads the result.

- [x] **TUT-WELCOME** *(Dec 12, the bandleader: "a one-time banner or splash screen on the homepage… a message and link to the tutorials… when they dismiss it… just go to the Help menu… it's just the first time")* Every musician, new or existing, gets one card the first time Home settles in band mode on a phone (after sign-up, profile and the beta terms; never over another screen): ▶ Watch the tutorials opens Help & tutorials; Not now shows "Tap ⋮ at the top of Home, then Help & tutorials" → Got it. Done for good either way; the smaller "New here?" line goes too. The beta administrator can reopen it any time from Home ⋮ → Admin → Preview tutorials welcome (saves nothing). `js/oot-welcome-tutorials.js`. **Limit:** remembered on the phone, not the account (saving to the account needs a database-rules change, which Rich approves), so a second phone shows it once more. **Proof:** TW1 (`tutwelcome.browser.test.mjs`): leader after starting a band, bandmate after Join beta, reloads show nothing. Shortcuts: the harness marks it seen for every other test (TW1 clears that), the band is put in the beta by a direct emulator write, light pictures toggle body.light.
- [ ] **TUT-SHOWME** *(Dec 12, the bandleader: "I want you guys to better design these"; "I want narration… I don't want to be the one narrating"; no paid tools)* Recorded videos go stale and drew most of the review notes (silent taps, black end screens, words not matching the screen). Proposal: "Show me" walkthroughs on the member's own screen (`js/oot-guide.js`): everything dims except the one control to use (gold ring), a one-line card, the same line spoken in voice two (Kokoro af_bella, Rich's pick; made locally by `tools/tutorials/narrate-guides.py`), 🔊 mute, ✕ Exit; it moves on when the screen shows the step is done and ends on the result. Help shows **Show me** beside the video. **Built:** Suggest a song (GD1, `guide.browser.test.mjs`; shortcuts: emulator sign-up, YouTube/MusicBrainz stand-ins, voice clips counted from requests). **Waiting:** Rich's verdict on the pictures and on the voice sample (four free voices), then the other lessons one by one, then raise the welcome card's VERSION so every member is told the tutorials were redone (TUT-RENOTIFY, built).
- [ ] **TUT-RECUT** *(Dec 12, the bandleader: "I already identified problems with the videos… there's parts that need to be broken out, there's duplication… at the end of every video it should lead to the next video")* Who gets stuck: a musician watching in order sees the same steps three times (inviting is in Create your band, Members and roles and Bring in a sub; Ed joining is in Join and Members and roles; logo and band photo are in Create your band, Make it your band and Adding photos; Find missing details is in Find the recording and Import; Settle up is in Gig pay and Settle up; announcements end Chat and have their own lesson), long videos mix two jobs (Share your setlist, 3:01 and 35 taps; Gig pay mixes the leader's split with the musician's How to pay me; Book a gig mixes booking with changing and cancelling), and only the overview and Create your band say what to watch next. Recut, one job per video, each ending on its result and then one spoken line "Next: <the next lesson in Help>": Create your band (stops after the band opens, next: Invite your musicians) · Invite your musicians (one place; Pending/Accepted) · Join (unchanged) · Make it your band (logo and photo, the only place) · Your profile photo · A photo on your flyer · Roles: admin, guest, remove · Bring in a sub (starts from Rosa joined) · Book a gig · Change or cancel a gig · Add one song · Import your song list · Fill in missing details · Build a timed setlist · Publish your setlist · Change the order and republish · Stage view and sharing · Chat (ends before announcements) · Split gig pay (leader) · How to pay me (musicians) · Settle up. Proof: each recorder test asserts its last caption is "Next: …" naming the lesson Help plays next, and a script check fails if two lessons narrate the same tap sequence.

## "Show me" walkthroughs: profile photo, second band, feedback, alerts, quick start (Dec 12)
Walkthroughs added (js/guides/*.js, each proven by workspace-proof/browser/guide-<id>.browser.test.mjs on fictional bands): `profile-photo`, `second-band` (replaces `switch-bands`), `feedback`, `alerts`, `quick-start` (leaders).
- [x] **GUIDE-NEXT-TAB** A walkthrough step with a `tab` that came after a Next tap stayed on the old tab (the tab switch ran once per walkthrough, not per step), so a tour's later cards would ring nothing. **Fix:** js/oot-guide.js switches tabs again after every step. **Proof:** GD-QS checks Songs, Calendar, Mates, Home in turn after Next.
- [x] **GUIDE-FEEDBACK-BETA** *(B)* Help lists "Send feedback" for everyone, but Send feedback is only in the menus of bands in the beta. **Who gets stuck:** a musician in a band outside the beta taps the lesson; step 2 waits for a Send feedback that never appears (no ring, "…"). **Proposal:** list the lesson only where feedback is on (Help's lessonShown asks the app), or let a walkthrough declare when it applies. **Proof:** a Help test with a non-beta band shows no Send feedback row; GD-FB still passes in a beta band. **Fixed (Dec 12):** the walkthrough has `when` (Send feedback in this band's menu); Help lists it only then (HELP1: a band outside the beta has no row; GD-FB: a beta band has it).
- [x] **GUIDE-ALERTS-NOT-SET-UP** *(B)* "Get alerts on your phone" can only show the settings: no build sets up the phone-alert service (`OOT_BAND_PUSH.appId` / OneSignal), so Phone alerts on this phone says "Not set up in this version yet" and there is no Turn on phone alerts button. The walkthrough names that button and the phone's Allow, but nobody can do it yet. **Who gets stuck:** every musician who expects lock-screen alerts after the lesson. **Proof once set up:** a staging run where the row offers Turn on phone alerts and, after Allow on a real phone, reads "On for this phone" (an emulated browser can't grant it). **Fixed for now (Dec 12):** Help lists the lesson only once a build sets up phone alerts (`OOT_BAND_PUSH.appId`); GD-ALERTS proves the walkthrough, started through page.evaluate, and that Help has no row.
- [x] **GUIDE-TOAST-ON-TOP** *(C)* App messages ("Welcome to Harbor Street Band! Invite your first bandmate from Mates.", "You joined Harbor Street Band.") draw over the walkthrough's dimming and can sit on the ringed control (seen on alerts step 4, over Test my alerts) while they last. Taps still go through (the message ignores taps). **Proposal:** while a walkthrough runs, keep messages clear of the ring (or below the dimming). **Proof:** guide tests assert no message overlaps the ring. **Fixed (Dec 12):** app messages are hidden while a walkthrough runs; every guide test checks no message shows at any step.
- [x] **GUIDE-SECOND-BAND-ROW** Help has no row for `second-band` yet (it is to sit where "Switch between your bands" is); GD-2BAND starts it with `OOT_GUIDE.start` (named shortcut) until the row is wired. **Fixed (Dec 12):** "Start or join a second band, and switch between them" replaces "Switch between your bands" in Help (Set up your band); GD-2BAND opens it from there.
- Show me walkthroughs added (Dec 12, js/guides/): `unavailable` (Mark a date you can't make), `phone-calendar` (Gig in your phone's calendar), `book-gig` (Book a gig; leaders only: a musician's date chooser has no Gig), `propose-rehearsal` (Vote on rehearsal dates: the musician's part, since every musician votes on every proposal while the leader proposes once; the video covers proposing). Proof: browser/guide-<id>.browser.test.mjs (GD-UNAV, GD-CAL, GD-GIG, GD-VOTE), each built through the app's own sign-up, ending on what the bandmate's phone shows. Gaps found making them:
- [x] **VOTE-PICK-HIDDEN** *(B, found making the `propose-rehearsal` walkthrough)* In Vote — <rehearsal>, tapping Yes, Maybe or Can't shows nothing: the sheet-button rule in css/oot-menu-consistency.css (`#reh-sheet .reh-sheet-box button:not(.sb)…`, !important) paints every answer button the same outlined style, so the chosen answer's fill (index.html `_ootRehOpenVote`, `.reh-answer` paint) never shows. *Who gets stuck:* every musician voting, who can't see which dates they've answered before Save vote (the walkthrough's ring moving on is the only sign). *Fix to propose (needs pictures and a yes, it is a look):* leave `.reh-answer` out of that rule and give the chosen answer a filled look in the standard sheet colours (gold or green for Yes, not red for Can't). *Proof:* GD-VOTE: after a tap, that answer's computed background differs from the other two. **Fixed (Dec 12):** the answer buttons are left out of that sheet rule, so the app's own paint shows the picked answer filled (Yes green, Maybe gold, Can't red outline/fill as before the consistency pass). GD-VOTE checks only the picked answer is filled. Pictures to the bandleader.
- [x] **UNAV-SAVE-RED** *(B, found making the `unavailable` walkthrough)* The Unavailable sheet's go-ahead, **Mark unavailable**, is a filled red button (rgb 200,32,47); red is kept for delete and danger. *Who gets stuck:* a musician marking a date, who hesitates at a red button that looks like Remove. *Fix to propose (a look; pictures first):* the standard gold primary, as Post proposal and Add gig. *Proof:* GD-UNAV asserts Mark unavailable is not red (today it logs the finding). **Fixed (Dec 12):** Mark unavailable is the app's gold `.sb` go-ahead (the red inline style is gone, as RED-BUTTONS did for the others); GD-UNAV asserts it is not red.
- [x] **GUIDE-ROLE** *(C, found making the `book-gig` walkthrough)* Help showed Show me beside Book or change a gig to musicians too, but a musician's date chooser has no Gig, so the walkthrough would wait on step 2. *Fix:* the guide is marked `role: 'leader'`; Help (js/oot-help.js `guided`) offers Show me for it to owners and admins only (the video stays for everyone). *Proof:* a musician's Help → Gigs has no Show me beside Book or change a gig; Pat's has.
- [ ] **GD-SEND-PINK** *(Dec 12, found building the Text the band walkthrough)* Chat's send button is a pink-to-crimson circle (#ff4d8a → #c2185b), the one go-ahead control in the five new walkthroughs that isn't gold or green. **Who gets stuck:** every musician sending a text sees a danger-coloured go button. Not restyled (outside the slice). **Proof of a fix:** GD-CHAT's `goControls('#send-btn')` reports it gold or green, side by side with live in dark and light.
- [ ] **GD-STALL** *(Dec 12, walkthroughs gig-day and fill-details)* A walkthrough waits ("…") on a step whose control isn't on screen: gig day needs a gig with a venue (Directions) and a linked setlist; Fill in missing details ends Still missing with Done only when nothing is left missing (otherwise only the X at the top right). **Who gets stuck:** a musician whose gig has no setlist yet, or a leader with a song nothing was found for. **Proof of a fix:** a guide step can be skipped when its control is absent; GD-GIGDAY and GD-FILL run once with no setlist and one unfound song.
- [ ] **GD-AUD** *(Dec 12)* Help marks "Build a timed setlist" and "Fill in missing details" as Bandleader, but musicians (member role) can do both (firestore rules allow it, Songs ⋮ shows Find missing details). **Proof:** Help says Everyone, or the rules and menu are narrowed; HELP1 checks.

### LEN-FROM-VIDEO-LABEL (fixed Dec 12)
- **Who got stuck:** a bandleader opening a song whose setlist length came from the studio recording saw "4:11 · from video" whenever the video happened to run the same length (seen in the Suggest a song and Fill in missing details recuts).
- **Fix:** Song details says "from video" only when the length was filled from the video (or the field is empty); a saved length that merely matches reads "Video runs 4:11, the same as the length for setlists".
- **Proof:** songtiming and galaxyreview (the "from video" cases) still pass; the matching-length case is visible in the next fill-details recut. A browser assertion for it is still to add.

### FOUND-FLASH (Dec 12, the bandleader: found should flash green with a smile; not found in red with a frown and what to do instead)
- **Who got stuck:** a musician adding or suggesting a song saw "Found online" in white whether or not anything matched, and a search with no results just said so, with no next step.
- **Fix:** the details panel heads "Found it 🙂" in green, flashing once (no flash with reduced motion); when nothing is known about the chosen recording it says "Didn't find this song 🙁" in red and tells them to try other words or type the details in. A search with no results says "Didn't find this song 🙁" in red with **Search again** (back to the search box) and **Type it in yourself** (to the title field). Suggest a song shows the same red line.
- **Colour note:** red is otherwise kept for delete and danger; the bandleader asked for red here. Amber is the fallback if he prefers to keep red for delete.
- **Proof:** songlookup FOUND-FLASH (dark and light: green and red colours, both buttons, where focus lands); foundreport and songlookup expect "Found it 🙂".

### ATTN-RED (Dec 12, the bandleader: "that red number no matter where it appears… should be red… apply app-wide")
- **Who got stuck:** a bandleader saw a red dot on Songs ⋮ but then plain "Song suggestions (1)" inside, and Calendar ⋮ used a green dot, the Vote needed chip a yellow dot, Pay "Paid-back requests (2)", Home "NEEDS MY ATTENTION · 2". Nothing said "this is why the dot was there".
- **Fix:** one red count pill (`.oot-count`, the same red #d92638 as Chat's unread and the bell badge) for every number that means "waiting for you": Songs ⋮ Song suggestions, Calendar ⋮ Rehearsal proposals (votes owed + ready to confirm), Pay's Paid-back requests heading, Home's Needs my attention, the Home song-suggestion notice and the rehearsal response cue. The Calendar ⋮ dot and the Vote needed dot are red.
- **Kept plain on purpose:** tallies that aren't someone waiting on you (Still missing (N), Fix capitals (N), Find missing details (N), Show past setlists (N), Earlier versions (N)). Red there would make red mean "a to-do list" rather than "someone's waiting on you".
- **Proof:** sugsearch SUG5 (red count in Songs ⋮), galaxyreview (red ⋮ dot and red count in Calendar ⋮), payshares/eventcancel/gigchange/gigflow/phonecal (Home count).

### SUGG-ART (Dec 12, the bandleader: "maybe it should even be the album art… tapped to go listen… with a red button on top")
- **Fix:** each suggestion shows its album art (the same art Songs uses; the YouTube frame until it arrives) as a 72 px button with a red play badge; it opens the recording on YouTube and Back returns to the list. The separate "▶ Listen" pill is gone.
- **Proof:** sugsearch SUG5 checks the button, its label "Listen to <title> on YouTube", the red badge and its size.

### GIG-TIME-HINT (Dec 12, found reviewing the Book a gig recut; fixed Dec 13 on recut-c)
- [x] The empty Load-in / Sound check / Set time boxes show the hint "530 → 5:30 PM · 530a → 5:30 AM", which is cut off in the half-width boxes ("530 → 5:30 PM · 530"). **Who gets stuck:** a leader booking a gig reads a garbled hint. **Proposal:** "e.g. 530 or 5:30 PM" (fits), with the 530a tip in a line under the times. **Proof:** a picture of the form at 390 px, then bookgig's form step.
- **Fixed (Dec 13, private bands only; the original r968 screens keep their hints, HL1):** the time boxes read a plain example, "e.g. 5:30 PM" / "e.g. 6:30 PM" / "e.g. 8:00 PM" (rehearsals "e.g. 7:00 PM" / "e.g. 9:30 PM"), and one quiet line under them says "Tip: type 530 for 5:30 PM, 530a for AM." (`_ootTimeHint`, `_ootTimeTipHtml` in index.html; `.oot-time-tip` #dbe6ff dark, #4a5872 light). Covers the New gig sheet, Edit gig (gig details ⋮) and the New rehearsal sheet.
- **Proof (Dec 13):** gigtimehint GTH1 (390 px, dark and light: every time hint's drawn width fits its box, the tip reads as written and is 4.5:1 or better, against the pixels behind it), before/after screenshots gth-before-* / gth-after-*; tutorial-bookgig checks the New gig sheet's hints all fit before it types.

### LOOKUP-CENTER (Dec 12, the bandleader: the searching panel sits too low, "made my eyes drop down")
- **Fix:** Find missing details (#oot-bulk) and Find missing times (#oot-findtimes), the two panels that look songs up online with a progress line, open in the middle of the screen. Menus, pickers and share sheets stay at the bottom; any other move is asked first.
- **Proof:** stillmissing checks the panel's middle is within 40 px of the screen's middle while it checks.

### SETLIST-KICKER (fixed Dec 12)
- **Who got stuck:** a band member opening a newly published setlist from Home saw "GIG CHANGED · FROM PAT RIVERA" on the gig card. Nothing about the gig had changed, so it read as a false alarm.
- **Fix:** setlist notices now read "SETLIST UPDATED · FROM …"; gig changes and cancellations are unchanged.
- **Proof:** setlist-publish test checks the label on the member's phone.

### SHARE-ONE-MATE (fixed Dec 13, Rich said yes)
- **Who got stuck:** a bandleader who wants to send the gig flyer to one bandmate inside the app. The setlist share sheet has "Send to a member…", but the flyer share sheet only had Band chat (everyone), or Text, WhatsApp and Email outside the app.
- **Fix:** Share flyer has **👤 Send to a member…** right under Band chat (the same secondary button). It opens the same member picker as the setlist share sheet (`_showShareMemberPicker`, now with an optional callback), asks "Send flyer to Sam Ortiz?", and posts the flyer image into your 1:1 chat with that bandmate (with the same notice a setlist sent to one member gets). Nothing goes to band chat.
- **Proof:** flyerstory FS2: Pat (a band started from a blank sign-up, Sam and Jo joining by invitation link) books a gig, saves its flyer and sends it to Sam; Sam's chat with Pat shows it as the current flyer and opens the exact saved image; Jo's band chat and her chat with Pat have no flyer; Firestore has no band-chat flyer message. Dark and light screenshots of the button and the picker.

### STAGE-PRINT (fixed Dec 13, Rich said yes)
- **Who got stuck:** a musician who wants to print the stage setlist. "Print pages (PNG)" saved pictures; it didn't open the phone's print screen. (The flyer sheet already had a Print option.)
- **Fix:** Stage setlist → Print or download has **🖨 Print** beside **Save as pictures** (renamed from "Print pages (PNG)"; the phone layout's "Phone image (PNG)" is unchanged). Print opens the phone's print screen (`window.print`) with a print stylesheet: US Letter pages in large black-on-white type, every song numbered, set breaks (SET 2, ENCORE), the band · gig · date and the version line on each page, "Page n of N" at the foot, and none of the app. It follows the version and Include choices on screen. As with the flyer's Print, a phone that offers no printing gets the pages saved instead.
- **Proof:** setlist-publish SP1: Dana (a bandmate who joined by invitation) opens the published rev 2 of a 24-song setlist; Print calls the print screen once (`window.print` stubbed to record the call, a named shortcut); with `page.emulateMedia({ media: 'print' })` all 24 songs in rev 2 order, both breaks, the header and "Published rev 2 · …" on both pages are visible, nothing else on the page is, text is black on white at 28 px, and her private cue isn't there. On screen the print copy never shows. Print-media screenshot and dark/light screenshots of the buttons.

### CSV-FILE (fixed Dec 13, Rich said yes)
- **Who got stuck:** a bandleader with a song list in a spreadsheet. Songs → Quick paste said "Have a CSV file? Songs ⋮ → Import File", but Songs ⋮ has no Import File item any more (the old CSV import window, `openCsvImportModal`, is no longer reachable from anywhere), so the sentence pointed nowhere.
- **Fix:** the sentence is gone; under the paste box sits a secondary button, **Choose a file (.csv)**, which opens the phone's file picker (.csv, text/csv, text/plain). The file is read with the app's CSV reader (`_csvParse`, `_csvDetectColumns`, `_csvNormalizeDuration`: quoted commas, a header row with Title/Artist/Key/BPM/Length, or plain Title, Artist rows) and its songs go into the same preview a pasted list gets: each row can be corrected or skipped, a song already in Songs or listed twice is flagged and left out, and the button says "Add N songs". The summary names the file ("tidewater-songs.csv · 4 songs · 3 to add · 1 already in Songs"). Key, BPM and length from the file are saved with the song and in Song details.
- **Proof:** csvfile CF1: Pat (from a blank sign-up) has one song; picks a fictional 4-song CSV with one duplicate (handed to the file picker with Playwright's setInputFiles, the named shortcut for a person choosing a file); the preview lists all four with the duplicate unticked, "Add 3 songs" adds three, Pat's Songs has four, and Sam's phone shows all four with the key from the file. galaxyreview GR1 checks the new help text and button. Dark and light screenshots of the button and the preview.

### PASTE-LIGHT (fixed Dec 13, before the import-songs tutorial films it)
- **Who got stuck:** a bandleader in light mode checking a pasted list or a CSV file: the preview was the dark panel tinted grey, and its status lines read at 1.7–2.1:1 ("Ready" light blue, "Pasted twice · left out" pink, "No artist" yellow), the YouTube line at 2.7:1. The summary line ("5 lines · 4 to add …") read at 2.5:1 in light and 3.3:1 in dark; the empty Artist hint at 3.5:1.
- **Fix:** in light mode the preview is a white surface with the sheet's fine border (#c8d4e8); Ready is the light success green #0b6b33 (as Found it), left out #b3261e, No artist #805b00, the YouTube line #14213d, the Artist hint #5a6a85; the summary is #1a56c4 in light and #a8d4ff in dark (the only dark change). Dark statuses already passed and are unchanged.
- **Proof:** galaxyreview GR1 measures every status, the summary and the typed rows against the pixels behind them, dark and light (WCAG AA, contrast.mjs), and checks the white panel and the #0b6b33 Ready. Screenshots paste-preview-{dark,light}-{before,after}.png in the three-features folder.
- [ ] **Found alongside, not changed (outside the slice):** every light-mode sheet's input hint is #7a89a8 (`body.light .ov input::placeholder`, !important), 3.5:1 on white. **Who gets stuck:** anyone reading an empty field's hint in light mode. **Proof of a fix:** DA1/PA1-style measurement of each sheet's hints in light at 4.5:1.

### SETLIST-DRAFT-VISIBLE (Fixed Dec 13, asked Rich Dec 12)
- **Who gets stuck:** a bandleader reorders a setlist but hasn't sent it yet. A member opening Setlists already sees the half-finished order, and Stage view offers "Working draft". The bandleader expects the band to see only what was sent. The gig page is fine: it shows the published version.
- **Fix idea:** members' Setlists list and Stage view show the last sent version, plus a quiet "Pat is editing" note when a draft exists. Before the first send, members see "Not sent yet" instead of the songs. Leaders and admins keep the draft.
- **Proof:** a two-phone test. Pat reorders without sending, and Sam's Setlists, Stage view and gig page all show the old order. After Pat sends, all three show the new order and Sam gets the notice.
- **Fixed (Dec 13):** owners and admins (the people who publish, the same check the show page uses) keep the working draft. Everyone else sees the latest sent version on Setlists (the row's song count and playing time, and the opened setlist), on Stage setlist (no Working draft button) and on the show page. When the draft differs from what was sent, one quiet line under the setlist name says "Pat is editing — you'll see changes when they're sent." ("A bandleader is editing…" when the name isn't known). A setlist linked to a gig but never sent still shows its songs, labelled "Draft · not sent yet — may change" (a setlist with no gig keeps its "Draft · no gig yet" strip), and Stage setlist then uses the draft, labelled as before. Sent versions load live: until they arrive the row says "Loading…" (the draft is never drawn first). If they can't load (offline with nothing cached, 10 s), the draft shows with the "not sent yet" label. No rules change.
  - **Decision to confirm with Rich:** today musicians (role member) can also edit setlists (rules `setlist.update` and the Setlists ⋮ menu: Reorder songs, Rename, Add/Remove song, set break, encore). That stays. A musician whose own edit is the latest sees the draft, since they're the one working on it; the rest of the band sees the sent version and "<their name> is editing". Whether musicians should keep editing setlists at all is Rich's call (SETLIST-MEMBER-EDIT below). *Dec 14: decided — a band setting, Owners and admins by default; this applies to bands set to Everyone in the band.*
  - **Proof:** SDV1 in workspace-proof/browser/setlist-publish.browser.test.mjs, two phones (Pat leads, Sam joins by invite). Never sent: Sam sees the songs and the Draft label; Stage says WORKING DRAFT. Pat publishes rev 1, then reorders and adds a song without publishing. Sam's Setlists, opened setlist, Stage setlist (no Working draft button) and show page all show rev 1, with "Pat is editing…"; a fresh load never draws the 5-song draft. Pat still sees his draft. Pat publishes rev 2: Sam sees the new order, no line, and the "Setlist updated … (rev 2)" notice. Dark and light screenshots. Shortcuts named in the file: page.evaluate only reads light mode and hides the toast for screenshots; an init script records drawn song counts (observation only).
- **Found on the way, fixed (SHOW-UNDER-DETAILS):** Gig details ⋮ → Open show view opened the show view underneath Gig details (a rule meant for editing from the show view raised Gig details above it), so the musician still saw Gig details and the show's × couldn't be tapped. Open show view now closes Gig details first. Proof: SDV1 opens the show view from Gig details, reads its setlist and closes it with ×.

### SETLIST-SHARE-DRAFT (Fixed Dec 13, found with SETLIST-DRAFT-VISIBLE)
- **Who gets stuck:** a musician who taps Setlist ⋮ → Share setlist sends the leader's unsent working draft (text, file or chat) while their own screens show the sent version.
- **Fix idea:** for musicians, Share setlist uses the latest sent version (as Stage setlist now does), and says "Draft · not sent yet" when there is none.
- **Proof:** extend SDV1: after Pat's unsent reorder, Sam's shared text lists the rev 1 order.
- **Fixed (Dec 13):** for anyone who doesn't see the draft (as SETLIST-DRAFT-VISIBLE), Share setlist and Share all setlists use the latest sent version: the message text (Text message, Email, Other apps, Copy), Send to band chat, Send to a member, the chat summary's song count, and the .csv, .rtf and .txt files. The sent versions are loaded before the preview opens. Before the first send (or if they can't load), the draft is shared with a "Draft · not sent yet — may change" line (a setlist with no gig: no line). Owners and admins share the working draft, as before. Stage setlist was already covered.
  - **Proof:** SDV1 extended. Never sent: Sam's share text has "Draft · not sent yet — may change" above "1. Valerie". After Pat's unsent reorder: Sam's share text lists the rev 1 order with no label, the scope says 4 songs, and the message Sam sends to band chat (read back from the emulator) lists the rev 1 order.

### SETLIST-REVISION-WORDS (Fixed Dec 13, Rich's review of Video 11, REQUESTS-LOG #49)
- **Who gets stuck:** a musician reading "rev 2" (jargon), or "the version Pat sent" once a setlist has been sent more than once.
- **Fixed (Dec 13):** every published version is named "revision N" on screen: the Publish sheet ("Publish setlist · revision 2", "replaces revision 1", "Publish revision 2"), the toasts ("Published revision 2 — sent to 4", "Nothing changed since revision 1 — …"), notice titles ("Setlist updated: Pier Street Set (revision 2)") and the change line (revision 1 → revision 2), Stage setlist's version button and the version line on every stage page, .txt and .csv ("Published revision 2 · …"), the show page, and the stage file names ("…-revision-2-print-p1.png"). A musician's editing line names what they have: "Pat is editing — you're seeing revision 1 until the changes are sent." Data fields (`rev`, `__r2` ids) are unchanged.
- **Not changed:** notices already sent keep the title they were saved with ("(rev 1)"); new ones say revision.
- **Proof:** SP1, SDV1, TUT-L (tutorial-sharesetlist), tutorial-gigday and guide-gig-day assert the new words; SDV1 also checks a leader's Stage setlist offers "Published revision 1" and "Working draft".
- **Waiting on the narration:** TUT-L (tutorial-sharesetlist) checks each line quotes its button. The share-setlist script (samples/tutorials/share-setlist/script.json, lines rev1 and rev2) still says "Tap Publish rev 1." and "Tap Publish rev 2.", so TUT-L fails until the rewritten narration lands (REQUESTS-LOG #49). Tutorial files are left to the tutorial work.

### PUBLISH-WHO (Fixed Dec 13, Rich: "can you send a revised setlist to only some bandmates?")
- **Who gets stuck:** a bandleader sending revision 2 to only the players it affects. Publish's "Who needs to know" was an old plain checkbox list, with no count and no Select all or none.
- **Fixed (Dec 13):** Publish uses the same list as Change the gig and Cancel gig (js/oot-pickers.js `who`): the count ("All 2 bandmates", "1 of 2"), Select all and Select none, and an Invite button when there's no one to tell. Every active bandmate except guests is ticked to start, as before. With nobody ticked the button reads "Publish revision 2 without telling anyone". The toast still says "— sent to N". Everyone still sees the new revision on Setlists, Stage setlist and the show page; only the ticked get the notice.
- **Proof:** SP2 in setlist-publish.browser.test.mjs, three phones. Pat publishes revision 1 to both ("All 2 bandmates"). Pat reorders, then on Publish taps Select none ("0 of 2", "Publish revision 2 without telling anyone"), ticks only Lee ("1 of 2") and publishes ("Published revision 2 — sent to 1"). Only Lee has a revision 2 notice (emulator records and Lee's Home); Sam has no Home notice or toast for it, but Sam's Setlists shows revision 2's order. Dark and light screenshots of the sheet.

### SETLIST-MEMBER-EDIT (Fixed Dec 14, branch setlist-perms; Rich: "Limit creation of setlist, deletion, reorder and all that stuff to the admin… some kind of toggle that toggles between admin and all")
- **Who got stuck:** the bandleader expects only leaders to change a setlist, but musicians could reorder, rename, add and remove songs and breaks, link a gig and make setlists (rules allowed owner, admin and member). With SETLIST-DRAFT-VISIBLE, their edits went into the leader's working draft.
- **Fixed (Dec 14):** a band setting, **Who can change setlists**: **Owners and admins** ("Musicians and guests can't change setlists") or **Everyone in the band** ("Musicians make and change setlists too (not guests)"), with one line under it: "Everyone can always open setlists, share them and use Stage setlist." Owners and admins find it in **Setlists ⋮ → Who can change setlists** (after Add setlist and Share all setlists; its sub-line says what it's set to now) and **Mates ⋮ → Who can change setlists** (right after Roles). Tapping a choice saves it ("Saved — only owners and admins can change setlists."). Stored as `bands/{bandId}.setlistEdit` (`admins` | `everyone`); **missing means Owners and admins**, so every new band and every existing band (Out of Time included) starts there.
  - **Owners and admins:** a musician's Setlist actions offer only Share setlist and Stage setlist, with "Only owners and admins can change setlists in <band>." at the foot; Setlists ⋮ has no Add setlist (same line); no Needs-setlist Add, no Find missing lengths, no ＋ Setlist on Song details, and the card says "No gig linked" (not "· open to link"). Every edit path (rename, reorder/editor, add songs, remove song, set break, encore, link, new setlist, delete, Add to setlist from Song details, and the save itself) stops with that one line. Guests: never, whatever the setting.
  - **Everyone in the band:** today's behaviour; a musician deletes only setlists they made. Publish stays owners and admins.
  - **Live:** every phone listens to the band record. When the setting changes, a musician's menus follow without a reload, a note says so ("You can now make and change setlists in <band>." / the line above), and a setlist ⋮, song picker or new-setlist form opened under the old setting closes; a musician in the editor goes back to the open setlist.
  - **Rules:** `setlists` create/update allow owner, admin, or member when `setlistsOpenToAll(bandId)` (the band's `setlistEdit == 'everyone'`); delete allows owner/admin, or a member deleting their own when open to all. The band record: the owner as before (and `setlistEdit` must be `admins` or `everyone`); an admin may change only `setlistEdit`. Production rules files regenerated (`node production/build-rules.mjs`); nothing deployed.
- **Proof:** rules R27.1–R27.6 (test/band-workspace.rules.test.mjs): with no setting, owners and admins make every kind of change (rename, reorder, add/remove song, link gig, set break, encore, create, delete) and musicians and guests none, not even delete their own; reading, listing and sent versions stay open; with Everyone, musicians make every change and delete only their own, guests none; back to Owners and admins takes effect at once; only owners/admins set it, only to the two values, an admin changes nothing else on the band; one band's setting never opens another's. R3.1, R3.2, R3.8, R23 and R26.1 now set Everyone first. Unit: U3-SL, U3-SL2 (band-access), S5/S5b (setlist store). Browser: SLP1 (browser/setlistperms.browser.test.mjs), two phones from nothing: Pat starts the band, makes a setlist; Sam joins by invite and sees only Share and Stage (Stage opens), the note, no ＋ Setlist; Pat sets Everyone from Setlists ⋮; Sam's phone follows live, adds an encore Pat sees, makes a setlist and may delete only that; while Sam reorders, Pat sets Owners and admins from Mates ⋮: Sam's editor closes with the line and the controls are gone. GUEST-UI (a musician has no Add setlist by default) and BAND1 (Rich sets Everyone before Dana adds a song) updated. Shortcuts named in SLP1: `?accounts=1`, the invitation link handed between phones, light mode for screenshots through page.evaluate. Screenshots, dark and light: samples/setlist-perms/.
- **Not changed:** the setlist lessons (all for leaders) and their videos; no lesson says musicians change setlists. The Roles sheet's "What can each role do?" now mentions setlists and where the setting is.

### LENGTH-WORD (open, to ask Rich)
- **Who gets stuck:** Rich doesn't want "length" or "no time" for a song's duration ("sounds like lime"). The videos now say "playing time", but the app's screens still say "Length" (Found it report, song details) and "without a time" (setlist bar), so the narration and the screen don't match.
- **Fix idea:** one word everywhere: "Playing time" on labels; the setlist bar reads "N songs missing their playing time".
- **Proof:** grep the user-facing strings, then foundreport, songlookup and setlist tests read the new labels, dark and light.

### TOAST-READ-TIME (fixed Dec 13 on toast-time; found Dec 12 from Rich's Video 12 note)
- **Who gets stuck:** any musician reading a longer confirmation note. The app-wide default is 2.5 s (index.html ~18678, `opts.duration || 2500`), which is too short for notes longer than a few words; only a few call sites (the calendar-file note, 6 s) set their own.
- **Fix:** scale each note's time with its length (about 3 s minimum plus reading time, capped near 8 s), and keep it up while a finger or pointer rests on it.
- **Proof:** a unit test of the duration rule, plus a browser check that the calendar-file note and one long success note stay up long enough to read, in light and dark.
- **Fixed (Dec 13):** every note goes through one rule, js/oot-toast-time.js, called by `toast()` (the pay-edit `toast_` wrapper and every module call `toast()`): reading time = 1.5 s + 60 ms a character, at least 5 s (raised from 4 s on Dec 13: short notes like "Saved" went before people, and tutorial lines, were done with them), at most 8 s. A caller's longer duration is kept (the calendar-file note keeps 6 s); a shorter one is raised, except the one deliberately brief note, "One moment — opening your band…" (1.5 s, `exact: true`). A press or mouse hover on the note holds it; lifting or moving off gives it 1.5 s more. The note still lets taps through to the screen under it (pointer-events stays none; the hold is read from the pointer's position at the document), so a longer note never blocks a button. Wording, styling and colours unchanged, except (bandleader's request) four toasts that meant the band app's calendar now say "the band's Calendar": "Rehearsal confirmed — added to the band's Calendar", "Already confirmed — it's on the band's Calendar", "That gig is no longer on the band's Calendar.", "The linked gig isn't on the band's Calendar."
- **Proof (Dec 13):** test/toast-time.unit.test.mjs (TT-U1–U3: the rule's numbers, a caller's duration, `exact`, and that `toast()` uses the rule) and browser/toasttime.browser.test.mjs (TT1: Pat logs a gig's pay by taps; "Pier Street Hall logged. Tap it to mark people paid." is up at 4.8 s (the 5 s floor) and gone by 9 s; TT2: a pointer resting on the next note holds it past its time, and it goes about 1.5 s after the pointer moves off). Not yet proven: light mode screenshots (the rule has no colour change), and a real finger press on a phone (the test uses a mouse hover; touch uses the same pointerdown/pointerup path).

### LENGTH-WORD (fixed Dec 13, branch length-word)
- **Rich's decision (REQUESTS-LOG 45):** one song's time is **Length**; a setlist's or set's total is **Playing time**. One wording everywhere in private bands.
- **Song details and lookups:** the field "Duration" → "Length" (private bands only; HL1 keeps the original r968 app's "Duration" on its screens and files); Suggest a song's "Length for setlists" → "Length"; the suggestion card's "3:10 for setlists" → "Length 3:10"; the lookup's "Length for setlists" → "Length"; the note under Length drops "the length for setlists"; the Found-it Length card drops "· for setlists" and says "not used as the length"; Find missing details' intro reads "(artist, length, BPM or lyrics page)"; the song row tooltip "Song duration" → "Song length"; private bands' CSV exports, import template and help say "Length".
- **Totals:** "3 songs · 3:45 known · 2 untimed" → "3 songs · 3:45 playing time · 2 need a length" ("1 needs a length"); all known: "3 songs · 11:26" → "3 songs · 11:26 playing time"; none known: "N songs · lengths needed" ("1 song · length needed"). Songs' count line uses the same words. The printed setlist (private bands) says "Playing time:" instead of "Total:".
- **Setlists:** the bar "N songs without a time" → "4 songs need a length" / "1 song needs a length"; the row pill "no time" → "no length"; the button "⏱ Find missing times" → "⏱ Find missing lengths"; its sheet: "Type time" → "Type length", "Still need a time" → "Still need a length", "N still need(s) a time." → "… a length.", "not in Songs — type its time" → "… type its length", the note "A song without a time still counts in the setlist total as untimed." → "Songs without a length aren't in the playing time yet.", the toast "Every song in this setlist has a time." → "… has a length."
- **Note under Length, light mode:** was pale green on white; now #0b6b33 (its failed/no-key state #4a5872, its Use button #1557b0), 4.5:1 or better.
- **Tutorials:** build-setlist's script now taps "Find missing lengths" ("Songs without a length say no length. Tap Find missing lengths."); the recorded videos still show and say the old words until they're re-filmed. find-recording's narration still says "the length for setlists".
- **TUT-P:** the tutorial label check reads an artwork control's accessible name when it has no words on it (Suggest a song's Listen: "Listen to … on YouTube").
- **Kept:** "its recording has no length", "artist, length, BPM and lyrics page". Release notes stay as written. The setlist detail header's "· ⏱ 48:10" and the shared setlist text "· 48:10" have no word to change.
- **Proof:** songtiming, setlistflow, galaxyreview, tutorial-buildsetlist, tutorial-proposesong, foundreport, songlookup, guide-fill-details, guide-build-setlist, setlist-publish, stillmissing, tutorial-importsongs, tutorial-findrecording, tutorial-overview, tutorial-createband and tutorial-join read the new wording (lookups answered by stand-ins; song lists typed into Quick paste by the test). Screenshots in dark and light, light switched with Home ⋮ → Display mode.

### NATIVE-CALENDAR (fixed Dec 13, branch length-word)
- **Who got stuck:** "your calendar" in the calendar-file notices could be read as the band app's Calendar tab. Rich: call it "your phone's native calendar", and name the apps where the app first tells someone to open the file.
- **Changed (private bands; the original r968 screens are untouched):** the Calendar files sheet: "A calendar can't update an imported file by itself." → "Your phone's native calendar (the iPhone's Calendar app or Google Calendar) can't update…"; the changed-gig notice: "Open it to update your calendar. If your calendar then shows both…" → "Open it to update your phone's native calendar (the iPhone's Calendar app or Google Calendar). If it then shows both…"; the download sheet: "…add it to Google Calendar or your phone's calendar." → "…add it to your phone's native calendar (the iPhone's Calendar app or Google Calendar)."; "I deleted it from my calendar" → "…my native calendar" (×2); "…entry if your calendar shows both." → "…your native calendar…"; the cancel toast "…still in your calendar afterwards…" → "…your native calendar…"; the gig ⋮ line "One-time copy for your phone's calendar." → "…your phone's native calendar."; the file's own note "Your calendar won't change by itself" → "Your native calendar won't…"; Help: "Put a gig in your phone's calendar" → "Put a gig or rehearsal in your phone's native calendar", "Share a rehearsal or save it to your calendar" → "…your native calendar"; its Show me: title "Gig in your native calendar" and last step names the apps (voice clip 5 re-made with the same Kokoro voice).
- **Kept:** "calendar file", "Changed since your calendar file", "CHANGED SINCE YOUR CALENDAR FILE" and Home's "Your calendar file" (they name the file, not the app); "the band's calendar"; past release notes ("your phone calendar", Apr 2026).
- **Still open:** the recorded share-rehearsal video's own title card and narration say the old words until it's re-filmed.
- **Proof:** phonecal, guide-phone-calendar, help and interaction read the new words; screenshots of the gig ⋮ line, the changed-gig notice and the Calendar files sheet in dark and light (light switched with Home ⋮ → Display mode).

### HOME-PHOTO-FLASH (fixed Dec 13 on recut-a; found filming "Got an invite?")
- **Who got stuck:** a musician opening Home for the first time in a band that has a photo and logo: for a few seconds Home said "Your band photo will appear here once the bandleader adds one." under a bare, logo-less hero, which was false (the photo was loading). The branding listener drew Home before its first snapshot.
- **Fixed:** `_ootBrand.ready` (index.html, `_ootListenBranding`) is false until the first branding snapshot and its images are in; until then the photo slot and the Home logo slot stay in a quiet `loading` state (no note, no "+ Add your logo", and the hero's bare band name is hidden by `.oot-logo-loading`).
- **Proof:** browser/homephotoflash.browser.test.mjs HPF-1 (a MutationObserver watches Home from the first frame; fails on the old app with states loading → empty → photo, passes now) and HPF-2 (a band with no photo still shows the note once loaded); homephoto and homelogo pass.

### HOME-GIG-FLASH (fixed Dec 13 on recut-a; found filming "Got an invite?")
- **Who got stuck:** a new member's first sight of Home said "NO GIG YET · One call away from a show · + Book a gig" (and "NO REHEARSAL · Nothing booked") for about a second when the band had both: the twin pills were drawn from an empty `events` list before the first events snapshot (renderHomeRehearsalCue and the agendas listener call `_ootRenderTwin` before `_eventsHasInit`).
- **Fixed:** `_ootRenderTwin`'s pills show a quiet, disabled placeholder (`data-state="loading"`, no words) until `_eventsHasInit`; then the real gig or rehearsal, Tonight, or the real empty state. Other Home slots checked: the countdown card already waits (r508 `reserveGigSlotPending`); the rehearsal cue is hidden in private bands (the twin replaces it); Tonight, the needs-a-setlist banner, the pending-proposal cue and the birthday banner only appear when there is something to show, so they can't claim "none" early; the photo and logo are HOME-PHOTO-FLASH.
- **Proof:** homephotoflash HPF-1 now also has a gig and a rehearsal and asserts "NO GIG YET" and "NO REHEARSAL" never appear while Home loads, then NEXT GIG Pier Street Social; HPF-2 asserts a band with neither still shows both empty pills once loaded. Run without the fix (fails) and with it; homephoto, homelogo, home-calendar and inline-scripts pass.

### INVITE-SUB (built Dec 13 on recut-a; Rich, request 75)
- **Who got stuck:** a bandleader booking a sub for one night had to invite them as a full Musician (proposals, pay) and then remember to change their role to Guest.
- **Built:** the invite sheet's "Musician | Sub" choice (Musician by default) above Create invitation link; Sub shows "Subs join as Guests: they see gigs, setlists and chat, not proposals or pay." The invitation stores role 'member' or 'guest'; joining writes only that role; Invitations rows say "Sub"; the sub's welcome toast says "as a sub (Guest)". Rules: a membership made with an invitation must carry exactly the invitation's role, and only member or guest (an invitation made before this has no role and counts as member). Not deployed: the rules change needs Rich's approval.
- **Was open, now closed:** (1) the intro said "as a musician" with Sub picked, and (2) light mode's faint "Text it" were fixed in c2a1e88. (3) An accepted link kept working for anyone until it expired or was canceled: closed by INVITE-ONCE below.
- **Proof:** rules R14.4 (guest token can't join as member/admin/owner, member token can't join as guest/admin/owner, legacy invite joins as member only, a guest can't self-promote); browser/invitesub.browser.test.mjs INVITE-SUB (Pat → Sub → Rosa joins as Guest; Musician → Sam joins as member; screenshots in dark and light with OOT_INVITE_SUB_SHOTS); onboarding, tutorial-invite, tutorial-roles, tutorial-join, tutorial-membersroles pass.

### INVITE-ONCE (built Dec 13 on recut-a; Rich, approved Dec 13)
- **Who got stuck:** a bandleader who texted a link to the wrong person (the roles lesson's Lee Chen) could only hope they cancelled it in time: an invitation link kept working for anyone until it expired or was canceled, even after the right person had joined with it, so a forwarded or mistyped text let a stranger into the band.
- **Built:** joining marks the invitation used in the same write (status 'accepted', acceptedBy, acceptedAt). A second person opening the link, or tapping Join band on a phone that had it open, gets "This invitation has already been used" with "It was for <band>, and someone has joined with it. Ask your bandleader for a new link." (app error `invite-used`, same words). The invite sheet says "It works once, for one person, so send it only to the bandmate it's for."; Why did this happen? and the disclosure say a link stops working once someone joins with it. Rules: a membership made with an invitation must mark that invitation used by the joiner in the same batch; the joiner may change only status (to 'accepted'), acceptedBy (their own uid) and acceptedAt, only while it is active and unexpired, and only with their own new membership on that token; an owner or admin can cancel only an active invitation. The joiner reopening their own link still works (nothing new written). Not deployed: the rules change needs Rich's approval (production/firestore.r968-*.rules regenerated with build-rules).
- **Proof:** rules R14.5 (a membership without marking the link refused; marking without joining refused; first joiner marks it theirs; the link reads as used; second joiner refused by the app with the used-link message and by the rules, with or without re-marking it; the joiner can't set someone else's uid or any other field; a used link can't be reopened or canceled); browser/inviteonce.browser.test.mjs INVITE-ONCE (Pat makes one link; Lee Park and Lee Chen both reach Join band on their own phones; Lee Park joins; Lee Chen's tap gets the used-link screen, no membership; a third phone sees it before making an account; Pat's row says Accepted by Lee Park with no Cancel invitation). Shortcuts named in the test: the link is handed between phones by the test, stored records read back with rules off, account ids read with page.evaluate. Onboarding, tutorial-invite, tutorial-join, invitesub, tutorial-roles and the switchover tests pass.

### REJOIN-REMOVED (found Dec 13 in the INVITE-ONCE review; built Dec 13 on recut-a)
- **Who got stuck:** (a) a musician the bandleader removed who comes back (left the band, returns next season), and (c) any former member: a new invitation link said "You were removed from this band. Ask the bandleader to add you back." But there is no "add back" anywhere in the app (Mates lists only active members), so neither side could finish. (b) A sub (Guest) sent a musician's link went into the band still as a Guest, with no word that the link did nothing.
- **Not caused by INVITE-ONCE:** removal keeps the membership (status 'removed'); the membership create rule never applied to an existing document and nobody could edit their own, before and after INVITE-ONCE.
- **Built:** the invitation's one-time accept now also brings a removed member back (status active, the invitation's role, its token; the roster entry keeps color, order and instrument) or raises a Guest to Musician with a musician's link, in the same batch that marks the link used, under INVITE-ONCE's checks (link active, unexpired, accepted by this account). Welcome toasts: "Welcome back to <band>." and "You're now a musician in <band>." A sub opening a sub's link, or anyone else already active, is simply in, and the link stays unused. Invitations rows keep the joiner's name after a rejoin moved their membership to a newer link. Rules (not deployed; Rich's approval): a self-update of your membership only from removed (or active Guest → Musician), only status/role/inviteToken/displayName/joinedAt, only with a valid link of exactly that role accepted by you in the batch; your own roster entry likewise; the invite accept allows no membership, a removed one, or a Guest taking a musician's link. Not built: an "Add back" on Mates for former members (a UI change: pictures first).
- **Proof:** rules R14.6 (no comeback without a link: own status flip, old used link, link not marked used, admin role, extra fields all refused; a fresh link brings Jo back once, then that link is used for her and anyone else; a sub's own link leaves a sub as she is; a musician's link raises her to Musician only, never admin or owner; an active musician or the owner can't use it; nobody can change someone else's); browser inviteonce REJOIN-REMOVED (Pat removes Jo through Mates; Jo's new link → Join band → "Welcome back to Fictional Low Tide Revue.", Musician; Rosa joins as a sub, then a musician's link → Join band → "You're now a musician in …", Musician on the roster; Pat's Invitations name Jo on both her links). Onboarding, invitesub, tutorial-join, tutorial-invite, band-access, switchover pass.

### ACK-READAT (fixed on recut-c 07b3c37, Dec 12; proof run pending; goes out with the next publish)
- **Who gets stuck:** a musician who opens a gig notice (on Tonight, in the gig's change box, or on the notice sheet) and taps Got it straight away. Opening the notice writes readAt, but the phone didn't remember it, so Got it sent readAt again. The rules allow readAt once (firestore.rules ~912), so the whole acknowledgment was refused: "Not saved — You don't have permission to change this acknowledgment." The bandleader never learns they saw it. The same code is on main (live), so the live app is likely affected when Got it is tapped within a second or so of opening.
- **Fix:** the phone records readAt as it writes it (3 one-line changes in index.html).
- **Proof:** a plain gig-day run with both acks landing and Sam's "Acknowledged" toast appearing, without the old retry loop; inline-scripts unit test rerun. To add: a gigchange test that taps Got it immediately after opening.
- **Also on claude/peaceful-maxwell-hw7kjr (Dec 13):** the same three lines, word for word, so the merge is clean. With SETLIST-DRAFT-VISIBLE the show view no longer redraws a second time when it loads, so tutorial-gigday failed every time ("Sam has both": the change notice's Got it was refused) until this fix.

### PROPOSAL-REMINDERS-REACH (open, found Dec 13 from Rich's Video 49 note)
- **Who gets stuck:** a bandmate who hasn't voted on a rehearsal proposal and isn't opening the app. Reminders for private bands are in-app only (stored with push off; js/oot-rehearsal.js:427). Phone alerts are off in production, and there's no email or text. They're also sent by whichever band phone has the app open (a sweep every 30 min, index.html:29070–29083), so if nobody opens the app, no reminder goes out. A leader can wait days without knowing whether anyone was reminded.
- **Fix idea (Rich's call):** phone alerts for private bands, i.e. turn on the push path that staging already has (OOT_BAND_PUSH), checked against the free Spark plan. Until then, the leader's Nudge works the same way, in-app.
- **Proof:** a non-voter whose app is closed gets a phone alert at 24 h and at the Nudge; a staging test with two phones, one in the background.

### PROPOSAL-NEVER-CLOSES (fixed on recut-c c2a5491, Dec 13; Delete from history pending)
- **Who gets stuck:** the band, when a proposal's dates all pass without a confirmation. It stays "open" forever (js/oot-rehearsal.js:330, 365). Reminders and the ready dot stop, but it sits in the open list.
- **Fix idea:** once every date has passed, show it as "Expired: no date confirmed" and move it to history; tell the leader on the proposals list.
- **Proof:** a proposal with past dates lists under history as Expired; a unit test of the status rule.

### PROPOSAL-ROW-DOT (not a gap: the row already shows a red count, index.html:38698; corrected Dec 13)
- **Who gets stuck:** a leader who sees the red dot on Calendar ⋮ and opens the menu. The Rehearsal proposals row has no matching dot (data-due is set at index.html:38683 but nothing styles it).
- **Fix:** style data-due with the same red dot as the ⋮ (red counts app-wide, request 110).
- **Proof:** with a proposal ready to confirm, both the ⋮ and the row show the dot, in dark and light.

### PROPOSAL-CARD-LIGHT (fixing, found Dec 13)
- **Who gets stuck:** anyone in light mode reading a rehearsal proposal. The cards stay dark (inline styles beat the light rule at index.html:9184), but the "N of M responded" line and each date label turn dark, so they're unreadable.
- **Fix:** light ink for those texts in light mode, at least 4.5:1, with the card look unchanged. B is doing it in the request 134/135 app batch.
- **Proof:** before/after in light and dark; a contrast check on both texts in the rehearsals browser test.

### SUGGESTION-ACCEPT-LIGHT (2026-12-13)
- **Who gets stuck:** a leader in light mode deciding a song suggestion. The "Accept into Songs" button (.sg-acts) has low contrast and is hard to see.
- **Fix:** recut-c, using the app's light-mode primary-action styling. Before/after pictures go to Rich before it ships.
- **Proof:** a light/dark screenshot pair, plus a contrast check of at least 4.5:1.

### TAB-DOTS-CONSISTENT (2026-12-13)
- **Who gets stuck:** a bandmate who doesn't see that something new is waiting for them. The bottom tabs show a red dot only for Songs and Chat. Pay is being added under request 167.
- **To check:** Calendar (a new or changed gig, a proposal to answer), Setlists (a new or revised published setlist) and Mates. Each should either get a dot under the same "new for you" rule or be recorded as not needing one.
- **Proof:** a browser test per tab. Bandmate A changes something, B's tab shows the dot, and it clears once B views it.

- [ ] **AGENDA-ARROW-TAP**: the rehearsal agenda's ▲▼ reorder buttons are 24×24, below the 44×44 tap target used elsewhere, for example the setlist reorder grip. Who gets stuck: a leader reordering an agenda on a phone, who mis-taps or hits the wrong arrow. Proof: a browser test measures each arrow's hit box at 44×44 or larger, in dark and light, and a tap on each one moves the right item.

- [ ] **ROSTER-NAMES-IN-CODE**: the old band roster (OOT_ROSTER in index.html) and the migration sample carry real members' full names. Anyone who can read the repo can see them. Who's affected: the real bandmates, whose names are public. A fix needs the bandleader's decision first: move the roster out of the shipped code, or keep it. It would be proven by a search of the shipped files and the repo that finds no real full names, while the migration still passes on its own data.

### ROSTER-ORDER-CLOCK (open, found Dec 13 recording publish-setlist on recut-b)
- **Who gets stuck:** any bandmate whose phone clock is wrong when they join. Joining stamps their roster `order` with the joining phone's own `Date.now()` (js/oot-band-setup.js ~185, `order: now`). A phone set minutes, days or a year off lands out of join order in every list that follows the roster: "Who needs to know" on Publish, change and cancel sheets, Mates, chat pickers. Pay splits also give leftover cents in this order. The bandleader sees a list that doesn't match who joined when, with no way to see why.
- **Seen:** in the tutorial recorders the test clock starts when each phone's page loads, so the four joiners' stamps came out in a random order on every run. The recorders now rewrite the stamps in join order with an admin write (joinOrder in tutorial-setlistband.mjs, a named shortcut); a real band with a wrong-clock phone has no such fix.
- **Likely fix:** take `order` from a server timestamp at join (`FieldValue.serverTimestamp()`, or a number the rules check against `request.time`), keeping every existing member's value. The roster sort (order, then name) stays as it is.
- **Proof:** a browser test where the joining phone's clock is set far ahead (or behind), then the leader's Who list and Mates show the bandmates in join order. Rules tests cover a client that sends a made-up `order`.

### BLACKOUT-VIEW (fixed Dec 13 on recut-b, found filming the Calendar tour)
- **Who got stuck:** any musician who tapped a bandmate's blackout (or a whole-band blackout) to see why they're out. It opened the leader's edit form, titled "Edit blackout", with a "Who is unavailable" dropdown, date and time inputs, a red "This is Pat Rivera's entry…" box and a grey "Can't save" button. That's a form they can't use, just to read one line. A gig's or rehearsal's ⋮ from the last details screen also stayed in its header.
- **Fix (index.html, `_ootAvOpenReadOnly`):** someone who can't change the entry gets a read-only "Blackout" view, laid out like a rehearsal's details: "Pat Rivera can't play" with the date and time, then Who, Date, Time and the Note, and the X. No inputs, no Save, no dropdown, no ⋮. The person's own entries, and owners and admins, keep the edit form as before. Opening any blackout now clears a leftover ⋮.
- **Proof:** availability.browser.test.mjs. AB3: a member opening Dana's entry sees the view (title Blackout, Who Dana Both, Time 6:00 PM–11:00 PM, no inputs, no Save, no ⋮, an X), and Dana still gets the edit form with Save changes and Remove. AB2: a member opening a whole-band blackout sees "Whole band unavailable". The database refusals are unchanged. The Calendar tour (tutorial-phonecalendar) films the view on Sam's phone.

### TONIGHT-SYNC-JUMP (found Dec 13 filming "It's gig day: what do I open?"; fixed Dec 13 on recut-c)
- [x] On Tonight, tapping Got it flashed "Up to date · last checked 2:30 PM / 1 change from you waiting to sync." for about 0.2 s while the write was on its way, at the top of the card, pushing the whole screen down about 50 px and back. **Who gets stuck:** every bandmate who taps Got it on gig day sees the screen jump (seen at 32.0–32.1 s in the gig-day take).
- **Fixed (private bands only; Tonight exists only there):** online, a change from this phone is mentioned only once it has waited 1.5 s (`PENDING_MS`, js/oot-event-cancel.js `pendingShown`/`syncShown`); Got it re-renders at 1.5 s in case it's still waiting. Offline it shows at once, as before; once the note is up it stays until the change lands (so back online it doesn't vanish and come back while the Got it is still on its way: showday SD1 caught that in the first cut). The note now sits at the foot of the card, sticky at the bottom of the screen and opaque, so its coming and going moves nothing above it.
- **Proof:** event-cancel unit (the 1.5 s rule, offline at once); gigchange GC4 (Sam taps Got it online: no note in any frame, nothing above the change moves by 1 px; offline: the note shows at once, last in the card, in view, nothing above it moved; screenshots gc4-tonight-offline-dark/-light), failing before the fix; showday SD1 (offline Got it still says "1 change from you waiting to sync").
- **ACK-LIVE (checked Dec 13, no change needed):** a leader's open gig already listens to its notices (onSnapshot on gigNotices, unsubscribed when the gig closes); GC4 and the change-gig lesson show Pat's "Acknowledged (1) Sam" arrive without reopening the gig.

### TONIGHT-CHANGE-INK (found Dec 13 in the GC4 light screenshot; fixed Dec 13 on recut-c)
- [x] In light mode, Tonight's "Latest change" box drew its change lines ("Load-in: 5:30 PM → 5:00 PM") and the leader's note in the dark look's near-white ink on the pale teal (after Got it) or pale pink (before) box: practically unreadable. **Who gets stuck:** a bandmate using the app in light mode on gig day can't read what changed, the one thing the box is for.
- **Fixed:** css/oot-sheets.css, light only: the lines take the value ink (--sh-value), the note the muted ink (--sh-muted). Dark is unchanged.
- **Proof:** gigchange GC4-INK measures every line in the box (kicker, change line, note, "You acknowledged this") against the box's composited background, in light and dark, before and after Got it, and asserts ≥ 4.5:1; it fails without the fix (light). Shots gc4-change-waiting/acknowledged-light/-dark. Shortcut: the mode is switched by calling the app's own toggleDarkMode() through page.evaluate (the ☀ Light button's handler), and the ratios are read with page.evaluate.
- [x] Checked Dec 13: the same box on a bandmate's Gig details (#oot-gc-box, "GIG CHANGED · FROM …") already reads in light (an existing light rule for sheets covers it): change line 15.2:1 light, 7.01:1 dark; kicker 5.6 / 4.93; "You acknowledged this" 5.39 / 5.11. No change needed; GC4-INK now measures it too (Sam opens the gig from Calendar after Tonight), so a regression fails the test.

### GUEST-UI (found Dec 13 by the guest probe for "Bring in a sub for a gig"; fixed Dec 13 on recut-c)
- [x] A sub made a Guest was shown controls the rules refuse. **Who got stuck:** the sub, on their own phone.
  - The Pay tab said "Band total $0.00 · Your cut $0.00 / 6 members", which is misleading: the rules don't let a guest read pay. Its + New pay entry would fail.
  - Songs offered + Add new song and Quick paste; Setlists offered + Add setlist. Both are refused for a guest.
  - Calendar ⋮ offered New rehearsal proposal and Rehearsal proposals, both refused.
  - Mates showed the Contacts list, which a guest can't read, and Mates ⋮ offered Share contacts.
  - A bandmate made a Guest while their app was open kept New rehearsal proposal, because the proposal store read the role it opened with.
- **Fixed:**
  - js/oot-band-access.js PERMISSIONS gains five entries that say what the rules say: pay.read, library.create, proposal.read, proposal.create, contacts.read. Each is owner, admin and member.
  - index.html `_ootCan(action)` asks that table with the live roster role. `_ootApplyCan` writes `body[data-cant]`, which hides the Pay tab and Mates contacts in CSS, and leaves Pay for Home if a bandmate is made a Guest while on it. `go('pay')` lands on Home for a guest.
  - These are gated on the table:
    - the Songs ⋮ add items and empty state ("No songs yet. The band's songs show here once a bandmate adds them.")
    - the Setlists ⋮ Add setlist and empty state, through `_ootCanAddSetlist`
    - the Calendar ⋮ proposal items (its subtitle becomes "Sharing the schedule")
    - Mates ⋮ Share contacts
  - A guest keeps How to pay me (Mates ⋮) and stays payable: Pat's Split gig pay lists "Rosa Diaz (guest)".
  - No rules change.
- **Proof:**
  - test/band-access.unit.test.mjs U-GUEST reads each action's allow line in firestore.rules and asserts the table matches. It fails if, for example, pay.read gains guest.
  - test/band-workspace.rules.test.mjs R26.1 checks that adding a song or a setlist, logging a payout and proposing a rehearsal are refused for a guest and allowed for a musician. R26.2 checks that a guest can't list pay, proposals, contacts or memberContacts, and a musician can.
  - browser/guestui.browser.test.mjs:
    - Rosa joins by invite, and Pat makes her a Guest from Mates while her app is open.
    - Her Pay tab goes without a reload. She sees six tabs and none of the controls above, but still has How to pay me.
    - Sam (a musician) sees all of them.
    - Pat's split lists Rosa (guest).
  - Shortcuts: harborStreet and addGig set up the band and gig off camera; Rosa joins by invite link off camera; init-script clocks.
  - guestui.browser.test.mjs is in workspace-proof/package.json's test:browser list (integration, Dec 14).

### HELP-PAY-TITLE (found and fixed Dec 14 on recut-c, while matching Help to the re-cut videos)
- **Who got stuck:** a bandleader opening Help saw "Gig pay: split it and settle up", but that video now teaches only the split. Settling up is its own lesson ("Mark people paid, or report a pay mistake"). They watch to the end waiting for a settle-up step that never comes.
- **Fixed (approved Dec 14):** the Help row is renamed to the video's own title, "Split the gig pay", in js/oot-help.js. HELP-U1's expected Running the band titles match.
- **Proof:** HELP-U1 lists the new title, and the Help list on a phone shows it next to the 2:01 pay video.

### HELP-REV-DRIFT (found and fixed Dec 14 on recut-c)
- **Who got stuck:** every musician on a phone that cached an earlier lesson. On recut-c, book-gig, chat, sub-gig, settle-up, announcement and pay had re-cut .mp4s with no matching Help `len`/`rev`. Phones kept playing the cached old cut, and the row showed the wrong length.
- **Fixed:** Help `len`/`rev`/`burned` follow each shipped .mp4 (template 2 lessons: captions in the strip).
- **Proof:** `node tools/tutorials/posters.mjs --check` is clean, and test/help.unit.test.mjs HELP-U2 passes.
- **At integration (Dec 14):** the announcement re-take Rich approved (22f0b4e, 1:21, 7d2efe13) ships, with the new Notifications and reminders lesson (1:52, d9445e2b); the earlier re-film 23223ce, which came back as a re-take, never shipped.

### R968-NOT-THEM-ONCE (found and fixed Dec 14 at integration, with INVITE-ONCE kept for original-app links)
- **Who got stuck:** a bandleader linking musicians from the original app. When the wrong person joined with Zach's link and Rich tapped **Not them**, Zach's row said "Not invited yet". In fact his one-use link was spent, and Zach opening it saw "This invitation has already been used".
- **Fixed:** in `r968LinkReport` (js/oot-band-setup.js), a row whose links were all used now reads "Their link was used by Ed Escarcega · send a new one". It still offers **Invite Zach**, which makes a fresh link. It never offers Copy for a used link.
- **Proof:**
  - LINK-U1 in test/band-access.unit.test.mjs.
  - UPG3 in browser/upgrade.browser.test.mjs, entirely through the app's screens: Rachel and Zach are each refused on a used link. Rich taps Not them, sees the new wording, invites Zach again, and Zach joins and claims. Rich confirms.

## Notifications audit and beta-readiness review (2026-12-14, read-only)

Code review only, with no browser runs. The details and file:line evidence are in the plan sent to the bandleader on Dec 14.

- [ ] **PUSH-LIVE-OFF** No lock-screen alerts reach anyone while the app is closed, on live or staging. The live build never sets `OOT_BAND_PUSH`, and staging has no `push.json` or worker config. The PUSH-1 notes above are out of date: the worker now sends by account ID. *Who gets stuck:* every musician who doesn't have the app open. *Proof:* push-worker README §C on the Galaxy and an iPhone.
- [x] **PUSH-LINK-PATH** *(Dec 16, alerts step 1: APP_URL on the relay; worker test PW11.)* The worker builds the tap-through link from the site address alone, so on live (`/outoftimeband/`) a tap would land on the site's front page. *Proof:* a worker unit test with an `/outoftimeband/` origin asserts every link opens inside the app.
- [x] **PUSH-OLD-PROMPT** *(Dec 16, alerts step 1: off in band mode; AL1 runs without the preset and sees no old banner.)* The original app's "Turn on notifications? Gigs, announcements, chat" banner still runs in band mode. It identifies the phone by member ID and promises alerts that never come. The browser tests preset `oot_push_prompted`, so no test sees it. *Proof:* a test without that preset sees no old banner in band mode.
- [x] **NOTICE-REPLACE-WRONG** Publishing a setlist records itself as the gig's latest change, so the next Save and tell replaces the setlist notice instead of the earlier gig change. *Scenario:* load-in change, then setlist publish, then time change: the stale load-in notice stays and the setlist notice is gone. *Proof:* an emulator test of that sequence. **Fixed Dec 20 (beta plan):** a gig change now replaces every open gig-change notice for that gig (setlist notices only by a new setlist). *Proof:* SP3 (setlist-publish.browser.test.mjs): load-in change, publish, set-time change → the load-in notice is replaced, the setlist notice stays, Dana's list shows the setlist and the new time.
- [x] **PUSH-DUPES** *(Dec 16, alerts step 1, in code: alerts for the band you have open aren't also shown on the phone; each gig's alert replaces the older one (web_push_topic); Got it clears it. Tests PW12 and AL1. The real-phone check is alerts step 3.)* Three causes:
  - Nothing suppresses a phone alert while the app is open.
  - Alerts carry no collapse tag, so older alerts stay in the tray.
  - Got it doesn't clear the phone alert.

  *Proof:* on a real phone, one alert per gig, always the newest.
- [x] **PUSH-SIGNOUT** *(Dec 16, alerts step 1: Sign out logs this phone out of OneSignal first; AL1.)* Sign out and Switch account never tell the alert service, so on a shared phone the next person keeps getting the previous account's alerts. *Proof:* sign out, then a gig change produces no alert on that phone.
- [x] **NOTIF-PREFS-MISMATCH** *(Dec 16, alerts step 1: in-app proposal and reminder banners follow quiet hours and On stage; the row is now "Messages and requests to me" and lists what it covers; setlist publishing sends a real alert (AL2, PW16).)* Three mismatches:
  - In-app proposal and reminder banners ignore quiet hours and On stage, but the lock screen applies them.
  - "Direct messages" silently covers nudges, proposals, suggestions and pay.
  - "Setlist updates: Alert me" promises an alert that is never sent.
- [ ] **REMINDER-NEEDS-OPEN-APP** Automatic proposal reminders only run while some bandmate has the app open. The timed sender (request 149) doesn't exist yet.
- [x] **PUSH-TAG-LIMIT** *(Dec 16, alerts step 1: every band's choices now fit in one tag, spilling into a second (js/oot-alert-tag.js), so the free plan's limit can't hide them; the older tags are removed. PW13, AL1.)* Each phone carries 2 old tags plus 1 per band. Check OneSignal's free-plan tag limit, or quiet hours and mute could fail silently on the lock screen.
- [x] **NOTIF-RULES** *(Dec 16, alerts step 1, the bandleader: "you make the call". The defaults in ALERTS-PLAN.md: only a gig or rehearsal change or cancellation breaks quiet hours and On stage; new gig, announcement, band chat, direct message and published setlist now alert (PW14–PW18, AL2).)* Rules waiting on the bandleader: chat alerts, edits, new gig, announcements, setlist and Follow up alerts, quiet hours, snooze, sender, guests. The recommendations are in the Dec 14 plan, §3.
- [ ] **STALE-TESTS** Five browser test files outside GitHub's checks fail on today's app and already failed before alerts step 1 (checked Dec 16 on a678dee): tutorial-flyer, tutorial-notifications, tutorial-profilephoto, tutorial-roles (lessons no longer in Help) and tonight-repro (an old debugging script). Nobody is stuck: they cover nothing a customer sees. *Fix:* delete them or bring them up to date, so the local full suite reads clean. *Proof:* the local full suite with no failures.
- [x] **INVITE-LOST-ON-SIGNUP** (seen on a real Galaxy, staging, Dec 16) A musician opened an invitation link while the phone was still signed in as someone else, signed out, tapped the link again and chose Create an account. After creating the account they landed on "Create your band" instead of joining the band; only tapping the link a third time joined them. Who gets stuck: a new musician sharing a phone or browser with a bandmate, who may create a stray band of their own. *Fix:* keep the invitation through sign-out and account creation, and offer it right after sign-up. *Proof:* a browser test that opens an invite while signed in as A, signs out, creates account B, and lands in the band with no second tap. **Fixed Dec 20 (beta plan):** "Not you? Sign out" reloaded the page and dropped the link from the address. The phone now remembers the invitation for 24 hours and forgets it once the person is in the band (or taps Continue on a dead link). *Proof:* INVITE-KEEP (inviteonce.browser.test.mjs): Jo's phone opens Pat's link, signs out, Dana creates an account without reopening the link, one tap joins; reload opens the band; nothing left on the phone. Shortcut named: the final sign-out runs through page.evaluate.
- [x] **PUSH-GIG-CHAT-DUPE** (seen on a real Galaxy, staging, Dec 16) One Save and tell sent two phone alerts: the gig change (opens Got it) and a band chat alert for the automatic "📌 Gig updated" line. Who gets stuck: every musician, who gets two buzzes for one change and may tap the chat one and miss Got it. *Fixed:* that chat line sends no chat alert (in the app and in the relay, so older copies of the app are covered too). *Proof:* relay test PW19; on the Galaxy (staging d11d2d3, Dec 17) one Save and tell gave one alert, which opened the gig with Got it.
- [ ] **CATCHUP-TOASTS-FAST** (seen on a real Galaxy, staging, Dec 16) Opening staging after being away flashed 3–4 banners of different kinds across the top, each too quick to read, and nothing stayed on Home. Who gets stuck: a musician coming back to the app, who can't tell what changed. *Fix:* show catch-up news once, as one readable summary (or keep it on Home until seen), not a burst of short toasts. *Proof:* a browser test that comes back with several changes waiting and finds one summary that stays until dismissed, plus a Galaxy look.
- [x] **REHEARSAL-ADDED-NO-ALERT** A new rehearsal added on the Calendar sends no "new event" phone alert; only a new gig does (ALERTS-PLAN said "new gig or rehearsal"). Who gets stuck: musicians who don't open the app and miss a new rehearsal. *Fix:* send event-added from the rehearsal save too. *Proof:* a relay test and a browser test that adds a rehearsal and sees one alert request. **Fixed Dec 25:** a new rehearsal saved from the Calendar sends `event-added` ("<band>: new rehearsal · <title>", opens it on the Calendar), as a new gig does; a proposal's confirmed date keeps its own alert. Proof: AL2 step 1b (relay code on localhost, OneSignal stood in, shortcuts named there).
- [x] **CHAT-ZERO-MEMBERS** (seen on a real Galaxy, staging, Dec 17) Band chat opened from a phone alert said "Everyone in the band · 0 members": the header was drawn before the roster arrived and never redrawn. Who gets stuck: any musician who opens chat from an alert, who sees a band that looks empty. *Fixed:* the count is filled in when the roster arrives (and never shows 0). *Proof:* AL2 taps a band chat alert and finds "Everyone in the band · 2 members"; re-check on the Galaxy.
- [x] **ANDROID-INSTALL-HOME** (seen on a real Galaxy, staging, Dec 17) Chrome's Install put the app only in the Samsung app list, not on a Home Screen page, because the phone's "Add new apps to Home screen" setting was off. A web app can't change that. Who gets stuck: a Samsung musician who installs the app and then can't find it. *Fix:* the Android install help says where the app lands and how to move it (Apps → long-press → drag to Home Screen, or pinch the Home Screen → Settings → Add new apps to Home screen). *Proof:* the help text test, and a Galaxy install that follows it. **Fixed Dec 20 (beta plan), needs a real Galaxy:** the app had no Android install help at all. The bandleader ruled out an install popup on Android (request 256), so the help comes right after Chrome installs the app: a card "GigLine is installed" that says to look on the Home screen, then in the apps list (swipe up, touch and hold, drag), and on Samsung the "Add new apps to Home screen" switch. It waits for any message on screen to go first. *Proof:* IOSI1 (Galaxy-sized Chromium; Chrome's install event is dispatched, since a real install can't run headless), screenshots `samples/ios-install/iosi-android-installed-{dark,light}.png`. *Still to prove:* a real Galaxy install shows the card.
- [x] **ALERTS-LOST-ON-REINSTALL** (seen on a real Galaxy, staging, Dec 17) After removing the installed app and installing it again, the phone got no alerts (relay: "sent 0 unavailable 2"). Removing the app removed this phone's alert sign-up, and nothing in the app said so. Who gets stuck: a musician who reinstalls or clears the app and silently stops getting gig changes. *Fix:* when a phone that had alerts on opens the app with them off, show the "Get band alerts on this phone?" offer again (and the leader's "phone alerts unavailable for X" note says how to fix it). *Proof:* a browser test that turns alerts on, clears the subscription, reloads, and sees the offer again; then a Galaxy reinstall. **Fixed Dec 25 (on this browser):** the phone remembers that this account had alerts on; when they're gone it shows "Phone alerts stopped on this phone" with Turn alerts back on, even if it was offered before (it waits for OneSignal to finish starting first). Not now stops it until alerts are on again. Proof: AL4 (simulated by a reload with the OneSignal stand-in). **Still open:** a real Galaxy reinstall; and if removing the app also clears the browser's data, the phone can't know, so the leader's "phone alerts unavailable for X" is the only sign (ALERTS-LOST-NO-STORAGE).
- [ ] **ALERTS-LOST-NO-STORAGE** (Dec 25) When a reinstall also clears the browser's storage, the phone can't tell that alerts were on before. Who gets stuck: that musician, who silently stops getting alerts. Fix idea: keep "alerts were on" with the account (a field in their own notification settings, which needs a rules yes), or tell the leader how to help when the status reads "phone alerts unavailable". Proof: a browser test that clears storage and the sign-up, signs in, and sees the offer.
- [ ] **CHAT-ALERT-CLEAR** Reading a chat in the app doesn't clear its alert from the phone's list (only Got it on a gig does). Each conversation shows one alert, the newest, so it can't pile up. *Who gets stuck:* a musician who read the band chat in the app still sees its last alert in the tray. *Proof:* opening the conversation clears its alert (the same check as AL1's Got it).
- [ ] **SUGGESTION-QUIET-ALERT** ALERTS-PLAN's table had song suggestions as quiet (no lock-screen sound). Web push can't send a silent alert through OneSignal, so they alert under "Messages and requests to me", which a musician can set to Quietly. *Proof:* a real-phone check in step 3 that Quietly keeps them off the lock screen.
- [ ] **BETA-SHARED-QUOTA** Beta bands would share Out of Time's live project and Spark daily limits: about 18k of the 50k reads a day today, plus an estimated 3–6k per new 5-person band with no local cache. About 10 bands would exceed the limit and stop Out of Time's own app until midnight Pacific. The Beta dashboard re-reads every tester's whole activity log each time it opens.
  - *Fix:* turn on Firestore's local cache, make the dashboard read only the chosen period, and check usage daily.
  - *Decision for the bandleader past about 20–25 bands:* Blaze, or a separate free beta project.
- [x] **BUILD-STAMP-STALE** `OOT_APP_BUILD` still reads `band-2026-12-04.1` after three publishes, so feedback and "fixed in build…" replies name the wrong build (FB-2). *Fix:* stamp it automatically at publish. **Fixed Dec 20 (beta plan):** `OOT_APP_BUILD` now reads the `oot-build` commit that both builds (live and staging) already put in the page, so it reads `band-<commit>`, the same commit ⋮ → App version shows; a page run straight from the repo reads `band-dev`. *Proof:* PUB1 checks the published page's build against its commit; FB1 unchanged.
- [x] **BETA-JOIN-ORDER** *(Fixed Dec 21: About the beta tells the bandleader to send the code before inviting anyone; Rich's Add a band says how many musicians already use the band and will be asked; BETA-OUTSIDE-BAND.md rewritten in that order, live address pending decision 1. Proof: BETAGATE now has Quinn join before the band is added, sees Rich told "1 musician already uses it", and Quinn's open app closes to the terms; BD1 checks the About text.)* If a band is added to the beta after people join, every phone switches to Join beta / Decline, and declining shuts the person out of their own band.
  - *Fix:* the band joins the beta before its first invite.
  - Rewrite BETA-OUTSIDE-BAND.md: it still points to staging.
- [ ] **PRODUCT-NAME** The installed icon and manifest read "Out of Time — app for Out of Time" for every band. A product name is needed before outside bands, posts or a "Made with" link. Waiting on the bandleader.
- [ ] **NO-OFFLINE** *(found Dec 14 in the lyrics research)* Nothing caches the app shell, and Firestore's local cache is off. The only service worker is OneSignal's. *Who gets stuck:* a musician at a venue with no signal: the setlist and gig details may not open. *Fix:* turn on Firestore's local cache (also BETA-SHARED-QUOTA) and add an app-shell cache. *Proof:* a browser test that loads the app, goes offline and reloads, and still sees the next gig and its setlist.
- [ ] **STAGE-VIEW** *(proposal, Dec 14, waiting on the bandleader)* Big-type lyrics and notes in setlist order, pasted by the band and visible only to the band. No lyric text is ever fetched. Pedal support, offline use, and auto-scroll from the song's length that starts on the first press. Then ChordPro chords and transpose with import, then an optional line-timed highlight. Details are in the Dec 14 plan v2, §9.
### SHOW-CONTACT (app bug, found Dec 14 on recut-f while filling the lesson seeds; not fixed here: app fixes are another agent's)
- [x] **Fixed Dec 20 (beta plan).** Correction to the finding: Calendar hides the booking contact from musicians too (leaders only, GCH-2), so musicians saw no mismatch. The real gaps were the leader's show view, which left it out, and the legacy address. The show view now shows **Booking contact (leaders only)** to owners and admins, never to musicians or subs, and takes its address from the same helper as Calendar (`_r366GigDet`), so an older combined `address` shows too. *Proof:* GF1 books Harbor Night with a contact; Rich's show view shows it, Dana's doesn't. The legacy-address case can't be made through the screens (only old records have it) and isn't in a browser test.
- **Who gets stuck:** a sub or bandmate on gig day. Calendar → Gig details shows the gig form's **Contact** (`gigDetails.contact`), but the show view (`_ootRenderShow`, index.html ~32691) shows only **Day-of contact** (`gigDetails.dayContact`, set by Send a gig change). A bandleader who typed the venue contact into the gig sees it in Calendar, and the musician who opens the show view on the night never sees it.
- **Same gap, smaller:** the show view builds its address from `street` and `city` only; Calendar's Gig details (`_r366GigDet`) falls back to the older combined `address` field. A gig carried over with only `address` shows an address in Calendar and none on the show view.
- **Fix would be proven by:** a browser test that books a gig with Contact (and one with only a legacy `address`), opens the show view on a musician's phone, and finds the same contact and address Calendar shows.
- **Lesson seeds:** none of the lessons that film the show view sets a contact, so no lesson shows the mismatch. change-gig sets Contact, and only Pat's Calendar → Gig details is filmed there.

### LESSON-STORY (found Dec 14 on recut-f; the seed half fixed there, the narration half on refilm-showpay)
- **Fixed in the seeds (recut-f):** the demo gig Pier Street Social (Sat Dec 19, Pier Street Hall) has its street address, city, load-in 5:30 PM, sound check, set time and notes in every lesson that books it off camera (`PIER` in tutorial-kit.mjs). The rehearsal in phone-calendar has a focus and notes (`PIER_REH`). build-setlist names its setlist Pier Street Set, the name every later setlist lesson uses. sub-gig uses the demo gig instead of a second gig on the same night. In pay-me, Sam's Venmo is @sam-okafor-bass.
- **Narration half, fixed Dec 14 on refilm-showpay (the bandleader pre-approved the re-takes):**
  - **chat:** the line and the message now say Saturday ("load-in is 5:30 on Saturday, bring the long cables"), as the gig and the announcement do; the DM asks for the tuner on Saturday.
  - **pay vs settle-up:** settle-up now settles pay's own split ($1,050 owed to five people, Sam $300 for 1.5 shares) and says "$1,050" and "$300".
  - **settle-up and Sam's Venmo:** Sam's Venmo is saved off camera, and the lesson shows and rings "Pay $300.00 with Venmo" and the note that the band app never moves money. The old "pay Sam however you usually pay, then come back" line is gone.
  - **build-setlist vs the other setlist lessons:** build-setlist now builds Pier Street Set from Harbor Lights, Midnight Ferry, Salt Road and Last Call (15:55) with the set break after Midnight Ferry, the same setlist publish-, republish- and stage-setlist use.
- **Proof:** each re-take's contact sheet shows Gig details, the show view and the sub view with no "Not set", and the narration's day, amounts and song names match the screen.
### REFILM-SHOWPAY (found Dec 14 re-filming ten lessons; not fixed there)
- [ ] **TUT-RIPPLE-LEFTOVER** (tutorial kit) — **who gets stuck:** a musician following a lesson frame by frame. The tap ripple the kit draws stays up about 0.6 s after the tap, at the same spot, after the next screen has opened, so it sits on an unrelated control: the Reorder songs row right after ⋮ (build-, publish-setlist), Dana's row after Who's owed and Record reimbursement after Sam's row (settle-up), Midnight Ferry after View setlist (publish-setlist). It reads as if that control was tapped. **Fix:** clear the ripple when the page changes under it, or end it within 0.3 s. **Proof:** a frame 0.3 s after every tap in each lesson shows no ripple outside the control the line named.
- [x] **SETLIST-MEMBER-EDIT** *(fixed Dec 14, branch setlist-perms: the band setting Who can change setlists, default Owners and admins; see the SETLIST-MEMBER-EDIT section)* (question for the bandleader, not a bug) — **who'd be surprised:** a bandleader whose musician opens Setlists ⋮. A musician sees Reorder songs, Rename setlist, Remove song from setlist, Link to gig, Add set break and Add encore on any setlist (Publish is owners/admins only; Delete only for setlists they made). The rules allow it (`setlist.update` for members, production/firestore.r968-*.rules), so a musician can change the bandleader's working order before it's sent. **Decide:** keep it (the band builds setlists together), or give members their own setlists only and a "Suggest a change" instead. **Proof, if changed:** a two-phone test where Sam's ⋮ on Pat's setlist offers only Stage setlist and Share setlist, and a rules test refusing Sam's update.

### APPFIX-G (tutorial reviewers' findings, Dec 14, branch appfix-g)
Fixed, each with its own commit and a check in the suite: Propose rehearsal's date and times cut off at 390 px (RF1); Confirm rehearsal showing ✓ on every date (RF1); revision 1 announced as "Setlist updated" (setlist-publish, publish-setlist lesson); Title Case in Setlist actions (SF1, MW1); the chosen pay method looking greyed out in dark (PAYS1); Reorder songs' × centred above the title (SF1); Mates for a musician, pending invitations, Invite another, the cancel-invitation title (RM1). Screenshots (390 px, dark and light, before and after) were checked by eye before commit.

Open, recorded here:
- **SHEET-CHIP-DARK** — **who gets stuck:** anyone choosing in a two- or three-way chip in dark mode (My notifications' Alert me / Quietly / Mute, the invite sheet's Musician | Sub, Add contact's role chips, Edit payment's How). The chosen chip is filled in the pale icon blue (#b3d0f7), which reads as greyed out. Pay's two choosers now add a ✓ (appfix-g); the rest don't. **Fix:** the same ✓ for every `.fly-seg` / `.ct-chip` selected state, or a stronger dark-mode fill. It changes the look app-wide, so it needs the bandleader's yes on pictures first. **Proof:** a dark-mode screenshot of each chooser with one option picked, and a check that only the picked one has the ✓.
- **GIG-DETAILS-NOTSET (not reproduced)** — **who gets stuck:** reported as Calendar → gig → Gig details showing "Not set" for address, city, load-in, sound check and notes, while the show page showed them. **What was checked:** both read the same record (`gigDetails[gig id]`: `_r366GigDet` for Gig details, `_ootRenderShow` for the show page). A gig booked through Calendar → Gig with every field showed every field in both places, on the owner's phone and on a musician's (appfix-g walk, 390 px). **Proof needed:** the exact gig and steps from the reviewer, ideally a band and gig id from the emulator run or the lesson recording it came from.
- [x] **QUICK-PASTE-NAME** *(fixed Dec 14, refilm-calsongs; approved by the bandleader's lead)* — **who gets stuck:** a bandleader following the lesson "Import your song list" looks for Import. The Songs ⋮ item says Quick paste, and the sheet it opens says "Paste songs" (and also takes a CSV file). **Proposed:** one name everywhere, "Import or paste songs" (menu item, sub-line "Paste a list, or choose a spreadsheet file (.csv)", sheet title, Help lesson title). The before and after pictures are in the appfix-g report. The import-songs lesson and the quick-start guide say "Quick paste", so they would need re-cutting. **Proof:** Songs ⋮, the sheet and Help show the same name; CF1, GR1 and guestui updated. *Done:* the Songs ⋮ item, its sub-line, the sheet title, the error note and the Help title all say "Import or paste songs"; the quick-start Show me step says it and is re-voiced; the browser tests that open the sheet by name follow (CF1, GR1, guestui, menuconsistency, songpicker, stillmissing, guide-fill-details and the lesson recorders). Help also lists the lesson in Songs & setlists, between Add a song and Fill in missing details (HELP-U3). *Still says "Quick paste" on screen until re-filmed:* the overview video (its Songs ⋮ is off camera, so only if a later take shows it), and older docs and What's New entries, which are history.
### LOGO-DEFAULT-CROP (found Dec 14 on recut-d, re-filming Create your band for request 175; a proposal, not changed)
- **What the bandleader saw:** in the old Create your band take, the logo editor's first picture "looked too big for the screen", and "Harbor Street" was cut off at the top of the "How it looks in the app" strip.
- **What causes it:**
  - The editor's preview isn't the cause. At 360, 390 and 412 px, dark and light, the preview sits inside its sheet, and nothing scrolls sideways. The Create your band test now asserts this after the pick. The old take was filmed on an older editor, with template 1's shorter phone.
  - The crop comes from the app's default size for a square or round logo: edge to edge across Home's top panel, "as r968" (`_ootLogoPlaceDefault`: `s: 1`, `y: 0.54`). Home's panel is wider than it is tall, so a round logo at that size loses its top and bottom.
  - The strip shows exactly that, and so does Home after Save: the Harbor Street Band logo shows with "Band" cut off at the bottom. The hint under Size on Home says it's intended ("Bigger than the panel is fine: Home crops what overflows, like Out of Time's").
- **Who gets stuck:** a first-time bandleader who picks a round badge logo and taps Save without touching Size on Home. Their band's first Home, and every bandmate's, shows the logo cut off at the top and bottom. Every lesson so far hides this by setting Size on Home to 0.7 (bandArt), off camera or on it.
- **In the lesson:** Create your band now drags Size on Home on camera until the whole logo fits, with one line ("Home cuts off its top and bottom. Drag Size on Home until it fits.").
- **Proposal, needs a yes because it changes Home's look:** for a band other than Out of Time, a new square or round logo starts at the size that fits the panel's height (`s` = the panel's height ÷ width, about 0.68 on a 390-412 px phone), so nothing is cut until the bandleader makes it bigger. Out of Time's own edge-to-edge look stays.
- **Proof, if approved:** a browser test picks the round Harbor Street logo, saves without touching the slider, and checks that the Home logo's box lies inside Home's top panel at 360, 390 and 412 px. Out of Time keeps `s: 1`. Before and after pictures in dark and light.
- **Pictures (Dec 14, 390 px, current app):** scratchpad `d-logo-pictures/`, which holds the sheet after the pick, the strip, and Home at the default size, each in dark and light.

### DUPE-H (found Dec 14 from a live Mates screenshot; fixed Dec 14 on dupe-h for leaders, one part open)
- **Who got stuck:** a bandleader whose band came from the original app. Each musician who joined with their link and said "Yes, I'm …" showed twice on Mates: as the stand-in (portrait, instrument, "Joined · confirm it's them") and as the new account at the bottom ("+ Add instrument"). The same happened in Chat's people list. Joining with an ordinary invitation gave the same pair, with no way to link them from the duplicate row.
- **Cause:** Mates and Chat folded the stand-in into the account only after the owner's confirm (`mergedR968`). A claim waiting for confirmation was shown as two people. Confirming already folds them at once, for everyone, with no copy rerun.
- **Fixed (leaders, index.html):**
  - Owners and admins follow `r968Links` live. While a claim waits, Mates shows one row: the stand-in with "Joined as <account>. Is this <name>?" and **Yes, that's …** / **Not them** on the row itself. The same two actions are also in the row's ⋮. Before, they were only in Mates ⋮ → Musicians from the original app. Chat and the roster pickers show the account once.
  - After confirm, the account takes the stand-in's place in the list. Until the musician sets their own, it shows the stand-in's instrument, contact details and portrait. The confirm dialog says which name the band will see (the account's).
  - Path (c), an ordinary invitation: an account that shares a first name with an unlinked stand-in gets a "Link…" strip. Every such account also gets ⋮ → **Link to the original app…**. Either one makes that musician's link to send to the account, which asks them "Are you …?".
  - The pickers (who is unavailable, share schedule, share to a member, seen-by) list a linked musician once.
- **Still open:** musicians (not owners/admins) still see two rows while a claim waits for the owner. They can't read `r968Links`, and only a `firestore.rules` change could show it to them, which needs the bandleader's approval. The joiner's own phone is the same. Confirming clears it for everyone.
- **Proof:** RD1 in browser/r968dupes.browser.test.mjs walks paths (a)–(d) on the owner's phone and a musician's phone. The stand-ins are seeded, standing in for the copy. Screenshots are taken before (the live build ccea705, `OOT_DUPE_BEFORE=1`) and after.
### REFILM-CALSONGS (found Dec 14 while re-filming the calendar and songs lessons; outside the batch, not changed)
- **SECOND-BAND-NEXT** — **who gets stuck:** a viewer finishing "Start or join a second band" hears "Next: Suggest a song.", but with import-songs moved to Songs & setlists, Help's Up next card after second-band is now "Adding photos and images". The spoken line and the card disagree. **Fix:** re-cut second-band's closing line to the Help title that follows it (the people batch may retire or move photos; use whatever Help shows then). **Proof:** the lesson's last cue equals Help's Up next title after it (help.unit's Up next check plus the vtt).
- [x] **SUGGEST-SONG-TITLE** (fixed Dec 14 on integ-g: Help's title is now "Suggest a song"; id and video file unchanged; help.unit HELP-U6 checks the title against the Songs ⋮ label. Open: the photos lesson, the one before it in Help, does not yet end "Next: Suggest a song.") — **who gets stuck:** a musician looking in Help for the Songs ⋮ item "Suggest a song" finds the lesson titled "Propose a song". The lesson's own lines and the menu say Suggest. **Fix:** rename the Help title to "Suggest a song" (one string in js/oot-help.js; second-band's closing line already says it). It changes Help's wording, so it waits for the bandleader's yes. **Proof:** help.unit asserts the title matches the menu label.
- **CSVFILE-CF1-RACE (pre-existing; fails on refilm-base too)** — **who gets stuck:** possibly a bandleader who imports a CSV and closes the app at once. In csvfile CF1, the Songs list shows four songs, but Firestore's library holds only one of the four right after. The test reads too early, or the write lands late. **Fix:** find out which. If the app shows songs before the write finishes, show "Saving…" until it does; if the test reads too early, wait for the write. **Proof:** CF1 passes ten times in a row, and Sam's phone shows all four songs.
- **SUGGEST-SONG-TITLE** — **who gets stuck:** a musician looking in Help for the Songs ⋮ item "Suggest a song" finds the lesson titled "Propose a song". The lesson's own lines and the menu say Suggest. **Fix:** rename the Help title to "Suggest a song" (one string in js/oot-help.js; second-band's closing line already says it). It changes Help's wording, so it waits for the bandleader's yes. **Proof:** help.unit asserts the title matches the menu label.
- **CSVFILE-CF1-RACE (pre-existing and intermittent: failed on refilm-base and once here, then passed on 9424073)** — **who gets stuck:** possibly a bandleader who imports a CSV and closes the app at once. In csvfile CF1, the Songs list shows four songs, but Firestore's library holds only one of the four right after. The test reads too early, or the write lands late. **Fix:** find out which. If the app shows songs before the write finishes, show "Saving…" until it does; if the test reads too early, wait for the write. **Proof:** CF1 passes ten times in a row, and Sam's phone shows all four songs.
### OVERVIEW-RECUT (found Dec 14 on recut-e, the bandleader's review of the 3:40 overview)
- **Who got stuck:** every new band. The first video in Help showed screens that are gone: Setlists without the gold reorder handles, Pay's old "Mark everyone paid / Share as text / Edit payout" sheet instead of Settle up, the old Chat and the old Home announcement. It ran 3:40, read out lists of options and types, held one Home still for about 25 s, and the phone was small on a slide layout, hard to read on a 390 px phone.
- **Fixed on recut-e (for the bandleader's review):**
  - TUT0 (workspace-proof/browser/tutorial-overview.browser.test.mjs) now films the overview live in template 2 from today's app: the whole phone in frame, purpose first, one line per tap (16 taps, all narrated), one caption cue per line. It replaces the Dec 6 story test and the slide tour (tools/tutorials/overview-tour.*, render-overview-tour.py), which no longer makes the shipped clip.
  - Tour order kept: Home, Calendar (with Make flyer), Songs, Setlists (Reorder songs, the gold handle, Save order), Chat, Mates, Pay (Who's owed → Sam → Settle up). One beat on red marks points to Notifications and reminders. It ends on Sam's Home and the Up next card, "Add your profile photo", which is the next lesson in Help's order.
  - Home's banner says "New here? Watch the quick overview", so it never states a length.
- **Proof:** TUT0 passes plain and recorded. Gates: VIDEO-DRIFT, roll, NO-OVERLAP, slotchk, capchk, and silences under 3.5 s. Help len/rev match, and `posters.mjs --check` is clean.
- **Not covered any more by TUT0:** the old story's song suggestion → Accept, the rehearsal confirm and Update gig. Each has its own lesson test (TUT-P, propose-rehearsal, change-gig) and feature tests (SUG*, rehearsalflow, gigchange).

### RING-STAYS-PUT (found Dec 14 on recut-e, the bandleader's review of book-gig)
- **Who got stuck:** a viewer of any template-2 lesson. A tap that opens or closes a screen left its gold ring or ripple over the new screen for up to 0.9 s, for example over the event sheet's Personal row after the date tap, or as an empty ring over the Calendar after Add gig. The viewer looks where nothing is said.
- **Fixed (kit, footage only):** FOOTAGE2's ripple checks each frame that the tapped element is still under the tap point, and goes the moment it isn't. The gold ring is removed at the tap.
- **Proof:** book-gig's re-take (aeccd79), with frame strips at 4 fps across each tap. Lessons pick this up when they are next re-filmed.
- **Trade-off to watch:** a tap that changes screens now shows the ring, then the result, with almost no ripple. If the bandleader wants the press itself visible, the check can start about 0.15 s after the tap.

### INTEG-G (found Dec 14 overnight, merging every approved lesson batch and the setlist setting onto integ-g)
- [x] **SETLIST-PERMS-TEST-SEEDS** (fixed on integ-g) — **who'd be misled:** whoever reads the suite. Merging the setlist setting (default Owners and admins) failed 16 older tests: gigs GB1–GB4, home-calendar HC5, setlists B2/B3/B4a, songs SG3, and four song-lookup tests (FR1, LOOK1, LOOK3, LYR1). Their seeded musicians changed setlists, or the tests waited for "＋ Setlist" on Song details, which a musician no longer sees. The app was right; the tests were stale. **Fix:** the two-band isolation tests seed their bands with `setlistEdit: 'everyone'` (a seeded shortcut, like the rest of their band records), and the lookup tests wait for Song details' Close button instead. **Proof:** those files pass on integ-g; SLP1 (now in `test:browser`) still proves the default and the switch on two phones.
- [x] **KIT-CLEARTAPRING** (fixed on integ-g) — the overview and book-gig recorders from recut-e import `clearTapRing`, which the merged kit lacked, so both files failed to load. The kit now exports it, and it clears the ripple (`.__ripple`) as well as the old ring. **Proof:** both recorders pass plain.
- [x] **HELP1-OVERVIEW-REV** (fixed on integ-g) — HELP1 hard-coded the old overview's cache-buster and waited for one of its captions ("Where's the setlist?"). It now reads the rev from js/oot-help.js and waits for the new overview's second line, "Home is where you start."
- [x] **ROLES-RECORDER-MENU** (fixed on integ-g) — the retired roles recorder (Help sends roles to change-role) listed Mates ⋮ without the new "Who can change setlists" row. Its list now matches the app.
- [ ] **CHANGE-ROLE-SHEET-TEXT** — **who'd notice:** a musician comparing the change-role lesson with their phone. The lesson shows the role sheet's old line "Musicians play, vote and chat."; the app now adds "(and change setlists if Mates ⋮ → Who can change setlists says Everyone)". The narration is still true. **Fix:** re-film change-role at the next lesson pass. **Proof:** the lesson's frame of the open explainer matches the app's text.
- [ ] **SECOND-BAND-SILENCE** (accepted) — second-band (4:01, a07408b5) has one 3.7 s silence at 74.5–78.3 s, over the 3.5 s gate, while "Show the whole photo" shows its result. Accepted rather than re-filmed; tighten it at the next re-take.
- [ ] **SUB-GIG-RING** — sub-gig's line "Choose Musician or Sub. Tap Sub." rings only Sub. **Fix:** ring the two-choice control first, then Sub. **Proof:** frames show both rings, in order.
- [ ] **STAGE-SETLIST-PICTURES-RING** — stage-setlist's "Save as pictures" ring may show only briefly. **Proof:** a frame strip holds the ring for at least 1.8 s, like every other tap.
- [x] **CAPTION-REFIT-ON-TURN** (fixed Dec 14 on the development branch; found by CI's 360-px run of HELP1) — **who gets stuck:** a musician watching a lesson on a small phone who turns it while a long caption is up. The strip only shrank a long caption when the caption changed, so after a turn the text could need three lines, and the strip (two lines tall) cut the third off. Every lesson has captions long enough (up to 82 characters). **Fix:** the strip fits its text again whenever its width changes. **Proof:** HELP1's TUT-FIT resizes to 360, 390 and 375 px mid-cue and asserts two lines at most, 14 px or larger, in CI.

### PRODUCT-NAME (Dec 14, branch rename-bandroom: the product name in one place; "BandRoom" is a placeholder)
- [x] **PRODUCT-NAME** *(done on its branch; the name itself is on hold: "BandRoom" is used by other band apps, bandroom.co.uk and a Korean app on Google Play, so Rich picks another; the branch isn't merged into a release until then)* — **One place:** `js/oot-brand.js` (`OOT_BRAND.name`) plus the manifest, the page and iPhone titles and credits.html, all rewritten by `node tools/brand/set-name.mjs "New Name"`; PN1/PN1b in product-name.unit.test.mjs check they agree and that the name isn't typed anywhere else. **Who was stuck:** every musician in a band that isn't Out of Time read the app called by another band's name ("Join the Out of Time beta", "Out of Time never moves money", "a fresh Out of Time update", the home-screen name, the browser tab). **Done:** every customer-facing product name reads the one constant, today BandRoom (title, manifest name and short name, iPhone home-screen title, beta screens and terms, pay notes, update banners, calendar-file notes, share-text footers, alert help, What's new, credits page). Out of Time stays where it means the band (its name in the original app, its own logo and poster art, the upgrade from the original app, old chat headers, r968's frozen release notes). Two leaks of the band's name in private bands fixed with it: a setlist's Word document was headed OUT OF TIME, and files sent to band chat (and the image viewer's saves) were named OOT-…; both now use the band's own name. Every occurrence kept, with why: [RENAME-BANDROOM.md](RENAME-BANDROOM.md).
  - **Proof:** `test/product-name.unit.test.mjs` (in `npm run test:unit`) fails on any new "Out of Time" in index.html, js/, js/guides, css/, manifest.json or credits.html outside a short allow-list with reasons, and fails on a stale allow-list entry. `browser/rename.browser.test.mjs` (RN1) walks welcome → sign in → start a band → Help → What's new → a musician joins the beta → About the beta → a phone from the original app → a setlist's Word document and a chat file, asserting the name on each screen and no "Out of Time" on the new band's phones. Pictures (390 px, dark and light): `samples/rename-bandroom/`.
  - **Still recommended before a paid launch:** trademark clearance for the final name (BandRoom is already taken; a USPTO search in classes 9 and 42, domain names, the App Store and Google Play names), and an attorney's check before money changes hands.
  - **Proposal (needs a yes, a visual change):** the sign-in and welcome cards never name the app; their top line says "YOUR BAND, IN ONE PLACE". Saying the app's name there gives a first-time bandleader the product's name on the first screen (pictures P1-welcome-proposal-brand-line-*.png).
  - **Proposal:** the staging build still installs as "OOT Staging" (staging/build-staging.mjs); "<name> Staging" if testers install it.
  - **Lessons to re-film** (they show the old name on screen): settle-up (the Settle up sheet, "Out of Time never moves money", about 0:27–0:57). The overview's on-screen section title "OUT OF TIME" is handled with its narration.
- **Open rehearsal proposals are invisible once you've voted (REQUEST 225, Rich, Dec 14).** Who gets stuck: a bandmate who voted yes on Monday sees nothing on Home or Calendar afterwards, so they can't tell on days 1–4 that others haven't voted; the proposer sees nothing at all while waiting (they count as voted from the start); "everyone has answered" is only a small red dot on Calendar ⋮, visible on the Calendar screen, with no Home cue, tab badge or phone notice; Nudge exists but only inside Calendar ⋮ → Rehearsal proposals. Those who haven't voted do get a Home cue, a Calendar badge, a Vote needed button and reminders (24 h, then every 10 h, only while a bandmate's app is open). Proposed fix (needs Rich's yes on pictures first): one Home card for everyone in the band while a proposal is open, "Rehearsal vote · 2 of 5 answered · waiting on Ed, Jo, Dana", with Vote for those who owe one, View for those who've voted, Nudge for the proposer and admins, and Pick the date once everyone has answered (plus the Calendar tab badge then). Proof: a five-phone test where each role sees the card from Home, with no menu, on day 1 and after a simulated day 4.

### ANN-END: announcements never end on their own (REQUEST 241, Dec 15)
- **Who gets stuck:** a bandleader posts "Bring extra pillows Saturday", taps X on their own phone, and forgets it. Bandmates keep seeing it after the gig. Today nothing ends it except "Take down for everyone"; the only clean-up is a purge 90 days after *every* member has hidden it.
- **Proposed fix (awaiting Rich's choice):** when posting, "Show until": the day after a chosen gig or rehearsal, a date, or until taken down. Ended ones move to "Taken down" by themselves. While any announcement is live for the band, the leader who hid it keeps a slim Home strip "1 announcement showing to the band · ends Sun, Dec 20". A member's X stays personal; an announcement tied to a gig also shows in that gig's show view until it ends.
- **Proof:** two phones, fictional band: Pat posts one tied to a gig, hides it; Pat's Home shows the strip, Sam's Home shows the announcement; the clock passes the gig day; both phones show it under Taken down, no tap needed.

### SUB-ID: one sub, two identities (found with REQUEST 242, Dec 15)
- **Who gets stuck:** a bandleader pays "Rosa Diaz" by name for months, then Rosa joins the band as a sub. Her old payouts are under a name id, her new ones under her account, so her pay history and balance split in two. The new sub picker shows her once (matched by name) and uses her account for new payouts, but the old entries aren't re-linked.
- **Fix:** when a sub joins, offer "Link to Rosa Diaz's past pay" (like Link to the original app), moving old lineup ids to the account.
- **Proof:** fictional band: pay Rosa by name twice, Rosa joins, link; Pay → Rosa shows all three gigs and one balance.

### SUB-GIG-LINK: the app doesn't know which sub played a gig
- **Who gets stuck:** the bandleader still has to pick the sub on the payout even though they invited that sub for that gig. A "covering for Ed at this gig" mark on the gig would put Rosa on the payout already.
- **Proof:** Bring in a sub for the Dec 19 gig → Split gig pay for that gig opens with Rosa on it and Ed unchecked.

### IMPORT-WORD-XLSX: Word and Excel files can't be imported directly (REQUEST 212, Dec 15)
Who gets stuck: a bandleader whose song list lives in a Word document or an Excel workbook. Import reads CSV or a pasted list; an Excel or Google Sheets user must save as CSV first, and a Word list must be copied and pasted. The lesson says "a spreadsheet, or a pasted list".
Proof of a fix: pick a real .xlsx (first sheet) and a .docx (one song per line) in Songs ⋮ → Import or paste songs on a phone; the preview shows the right titles and artists; a browser test with fixture files.

### GUIDE-SECONDBAND-RING: second band Show me ringed an empty box (REQUEST 205, Dec 14)
Who gets stuck: a musician opening Show me → Start or join a second band. The first card ringed where ⋮ should be, with nothing there, and Exit landed on "Choose a band". Not reproduced in the test band yet; likely the band chooser (no band open) was on screen, so ⋮ wasn't there.
Proof of a fix: start the walkthrough from the chooser and from Home on a phone with two bands; the first card always rings a visible ⋮ (or opens Home first), and Exit returns to Help.

### VOTE-CUE-TWICE: owing a vote shows two prompts on Home (REHEARSAL-VOTE-HOME, Dec 15)
The older "1 rehearsal response needed" line on the logo panel and the new rehearsal pill both ask for the vote. Kept both for now (the line is the established needs-you cue and the Show me walkthrough uses it). Proposal for Rich: drop the line when the pill or strip already shows "Your vote needed".

### INVITE-A-MEMBER: "Invite a member" wording (REQUEST 195d, Dec 14) — needs the bandleader's yes
The bandleader said "you should use the phrase invite a member". Today the button, menus and the quick start say "Invite a musician" / "invite your musicians", and seven filmed lessons show that label (invite, create-band, quick-start, second-band, sub-gig, cancel-invite, overview). Who gets stuck: nobody (both read clearly), but the wording differs from what was asked. Proof of a fix: one label everywhere, the lessons that show it re-filmed, the name scan clean. Raised with the bandleader because it means re-filming those lessons.

### NEXT-LINE-WORDING: spoken "Next:" names the lesson Help plays next (audit, Dec 15; request 247) — DONE
Who got stuck: Add a song said "Next: Fill in missing details" right after showing how to fill one in (the bandleader caught it). Cause: the Songs topic list had Import before Add while the lesson list had Add first. Fixed: Help plays Suggest a song → Add a song → Import or paste songs → Fill in missing details → Build a timed setlist, and each of those videos names the next by its exact Help title (re-filmed Dec 15). Every other lesson already matched Help's play order (an earlier count of 15 mismatches compared against the wrong list). Proof: TS1 in workspace-proof/test/tutorial-scripts.unit.test.mjs is now a real test (no longer a todo) and passes; the overview and the last lesson point to Help & tutorials instead.

- [x] **GD-QS-FLAKE (Dec 15), fixed.** Moving to a new Show me card kept the last card's gold ring on the old control for up to a quarter second, until the new control (the invitation sheet, which loads its list first) was on screen. Seen in the full suite and on GitHub. Fix: a new card clears the ring at once and shows its "…" until its control is there (js/oot-guide.js show()); the test kit now waits for the ring itself. Proof: all 16 guide tests pass; GD-QS passed 5 runs in a row.

- [ ] **MATES-LIGHT (Dec 15), to check on a phone.** In light mode, test pictures show Mates member names (and an opened member's Phone / Email / Address / Birthday) as white on a white or pale card. Who gets stuck: a musician using light mode can't read bandmates' names or contact details on Mates. It may only be the test switching themes with body.light without the screen redrawing (a shortcut a customer can't take). Proof of a fix: on a phone, switch to light mode with the app's own setting, open Mates and a member's card, and see dark text on the light cards in a screenshot.
- [x] **BDAY-FORMAT (Dec 15), fixed at the bandleader's ask.** A member's birthday shows as "04-12" on their Mates card. Who notices: everyone opening a profile; it reads like raw data. "April 12" would read as finished. Proof: the card shows "April 12" while the saved value and the birthday reminders stay the same.

- [ ] **FB-ALL-MENUS (Dec 15, request 277).** Send feedback is now the last item in every band's ⋮ menus (it was beta-only). The two lessons that name every option of a ⋮ menu (Suggest a song, Phone calendar) now name Send feedback and were re-filmed. Other lessons that open a ⋮ menu on camera without naming its options show it one row shorter than today's app. Who gets stuck: nobody (the row they show is still there and in the same place), but the footage is a row out of date. Proof of a fix: re-film them in the next video pass and check each contact sheet shows Send feedback at the foot of any open ⋮ menu.
- [x] **FB-LIVE-RULES (Dec 15, request 277). Live Dec 16 (publish 9fb8216, rules approved on GitHub).** Approved by the bandleader: the database rule that let only beta bands send feedback is dropped (all three production rule files and workspace-proof). It goes live only with the next "publish", after the Approve on GitHub. Until then, the live app keeps the old rule; proof: after publish, a musician of a band outside the beta sends feedback on the live app and it shows in the Beta Dashboard.

- [ ] **OKAFOR-STRESS** (request 295, Dec 17): the narrator now says Okafor as OH-kah-for (tools/tutorials/narrate.py). The overview is re-narrated; 34 other lessons name Sam Okafor in their scripts and keep the old oh-KAH-for until they are re-narrated and re-cut. Who gets stuck: a viewer hears the bandmate's name two ways. Proof: re-narrate each, then grep pronunciations.json for ˈoʊkɑːfɔːɹ.

- [ ] **CAPTION-WRAP-360** (found Dec 17 by HELP1 on CI): in Help, a full two-line caption (two lines of up to 42 characters, e.g. the overview's "Welcome to GigLine, built for bandleaders like you to run the whole band.") can wrap to three lines at 13 px on a 360-wide phone, under the two-lines-at-14-px standard (TUT-FIT). It stays inside the strip and readable; the band's app has shown it since Dec 16. Who: viewers on small Android phones. Fix: shorter caption lines in the cut (about 34 characters), or a taller strip on narrow screens; proof: HELP1 measuring the overview's longest cue at 360×780.

- [x] MENU-LOGO-TAP (Dec 17, request 300/302; done Dec 19, request 326: the logo opens Send feedback; proof HM-GL-TAP, FBA1): the GigLine logo row at the top of Home ⋮ does nothing when tapped. Who gets stuck: nobody yet; Rich asked whether it should go somewhere (feedback, website, Instagram, YouTube). Proposed: an About GigLine card (Send feedback, What's new, version; links once they exist). Proof: homemenu test taps the row and sees the card. Waiting on Rich.
- [ ] MENU-LOGO-VIDEOS (Dec 17): lessons filmed before 17abe92 that open Home ⋮ on camera show the old menu top (no GigLine row). Who gets stuck: nobody; a viewer sees a slightly different menu top than their phone. Fix: picked up when each lesson is next re-filmed (with OKAFOR-STRESS). Proof: the lesson's Home ⋮ frame shows the GigLine row.
- [x] LEAVE-BAND-SELF (Dec 17, tutorial review): a musician can't leave a band on their own; only a leader can remove them. Who gets stuck: a musician who quits. Proof: a Leave band item in their menu, test shows they leave and their other bands stay.
- [x] **LEAVE-OPEN-PHONE** *(found Dec 24, LEAVE-DELETE-ERRORS)* A bandmate whose app was open when they were removed (or their band was deleted) kept seeing the band, with every read refused. *Who got stuck:* anyone removed mid-session. *Done:* the open phone notices and starts again without the band, saying why. Proof: browser LDE2 (Sam), chat-former LEAVE1.
- [x] **BAND-CLOSE** *(beta item, Dec 24; rules need Rich's yes)* The person who runs a band couldn't delete it, and couldn't leave without handing it over. *Done:* Privacy & data → This band says why they can't just leave and offers Hand over or Delete band (type the band's name). Everyone is taken out at once, unused links are canceled, bandmates' phones say what happened (open now, or next time they open it); Rich's weekly purge deletes the records within 30 days. Proof: rules BC-R1..R3, emulator PURGE1, browser LDE2/LDE3. See LEAVE-DELETE-ERRORS.md.
- [x] **TOAST-UNDER-ONBOARD** *(found Dec 24 by LDE2's picture)* Notes shown as the sign-in / Create my band screen opened ("You left X.", "Your account is deleted.", "X was deleted…") were drawn under that screen, so nobody saw them. *Done:* while that screen shows, the note sits above it (css/oot-accounts.css). Proof: LDE2 checks the layer order.
- [ ] **PAY-LEAVER-MARK** *(found Dec 24, LDE1)* After a bandmate leaves, the band's payouts still list them exactly as before (correct: same share, still owed), but nothing says they've left. *Who gets stuck:* a leader paying out a former member, who may not realize why they're missing from Mates. *Fix would be proven by:* LDE1's payout row reading "Eli Moss (left the band)", totals unchanged.
- [ ] **CLOSE-CAP-REFUND** *(found Dec 24)* Deleting a band doesn't give back the account's band-start allowance (`bandStarts`), so someone who deletes a test band may hit the cap sooner. *Who gets stuck:* a leader who starts again after deleting. *Fix would be proven by:* a rules test where the owner deletes a band and can start one more.
- [ ] **DELETE-LEFTOVERS** *(found Dec 24)* After an account is deleted, its `bandStarts/{uid}` count and beta enrolment records stay (no personal details, but tied to the old account id). *Who gets stuck:* nobody in the app; the Privacy policy's "deleted" is stricter than this. *Fix would be proven by:* Rich's purge listing and removing records of accounts that no longer exist (emulator test).
- [ ] **GOOGLE-REAUTH-CHECK** *(found Dec 24)* Confirm it's you for a Google account opens Google's own window, which the emulators can't show. *Who gets stuck:* a Google-account musician deleting their account, if the popup were blocked (the sheet then says so and nothing is deleted). *Fix would be proven by:* a person deleting a Google test account on staging.
- [ ] **REMOVED-NOTE-CLOSED** *(found Dec 24)* A musician removed by a leader while their app was closed just finds the band gone (no note), unlike a deleted band. *Fix would be proven by:* a browser story where the removed musician opens the app and reads "You're no longer in X."
  - **Built Dec 21 (request 347), local and staging only; the rules change needs Rich's yes before it goes live.** Home ⋮ → Privacy & data → This band → **Leave band** (red), with a named confirm (Stay / Leave band). The person who started the band sees why they can't leave. Membership and roster go to removed in one batch (`OOT_BAND_ACCESS.leaveBand`, `js/oot-leave-band.js`); the phone reloads without the band and says "You left <band>." Rules test R14.7 (only status, both records together, not someone else, not the owner, a link brings them back); browser test LEAVE1 (chat-former).
  - ~~Still open: leaders aren't told when someone leaves.~~ **Built Dec 21 (LEAVER-NOTICE):** owners and admins see "Jo Marsh is no longer in <band>" on Home (the quiet blue notice, like song suggestions), also when Jo left while the leader's app was closed. One tap opens Mates and clears it. Members see nothing; a removal made on the leader's own phone shows nothing. The wording is neutral because the roster can't tell a leave from another admin's removal. Each phone remembers who was in the band last time it looked, so a phone that never opened the band before the leave (a new phone) isn't told. Proof: LEAVE2 in browser/chat-former.browser.test.mjs (shortcuts named there: emulator accounts; "app closed" is the page sent to a blank page; theme for pictures set in localStorage).
- [ ] CHANGE-EMAIL-PASSWORD (Dec 17, tutorial review): no way to change email or password inside the app (only Forgot your password? at sign-in). Proof: an account screen with both, tested.
- [ ] LIVE-CALENDAR-FEED (Dec 17, tutorial review): calendar files are one-time copies; no live subscription. Who gets stuck: members who use their phone calendar after a gig moves. Proof: a subscribe link that updates after a change.

### Dec 17 (requests 309–312)
- [x] **CAPS-AUTO** *(fixed Dec 17, request 310)* *Who got stuck:* the bandleader saw "Don'T Change" in Songs a week after CAPS-FIX shipped, because the fix waited for a leader to find Songs ⋮ → Fix capitals. *Fix:* when a bandleader or admin's Songs list draws and a saved title, artist, setlist copy or rehearsal agenda line still has a contraction capital, the app fixes it with the same rule, once a session, and says "Fixed old capitals: Don'T … → Don't …"; titles also lose the capital as they are typed or pasted (CAPS-PASTE, `titleCase`). *Proof:* STILL1 step 1 (a pasted "Don'T" comes in fixed) and step 6 (old capitals seeded into the emulator, named shortcut, are fixed by themselves on the leader's Songs tab and Sam's phone reads "Don't"); CAPS-U1 rows.
- [x] **FIND-COUNT** *(asked Dec 17, request 311)* *Who got stuck:* a bandleader whose bandmates had run the lookup still saw "Find missing details (88)" and thought it hadn't worked. *Fixed:* the button counts only songs not looked up yet and goes once every song is; a quiet line then reads "✓ Lookup done · N of M details filled · See what's left"; See what's left opens What's left to add, one row per song with a button for each of its blanks (BPM beside Tap tempo) and Find online. Guide and both song lessons follow it (alt lines get their own voice). *Proof:* STILL1 dark/light, GD-FILL, LOOK1-4, TUT-FILL, TUT-IMPORT.
- [x] **LOOKUP-BUSY** *(found Dec 17 from the band's CSV, request 313)* *Who got stuck:* the whole band: "MusicBrainz busy; try again in a minute", no connection or a daily limit was saved as "not found", so songs whose length the lookup can find (Don't Change, 4:24) were never asked again. *Fixed:* only a real "nothing found" is remembered (notFoundOf); memories saved before Dec 17 (no v:2) count as not looked up, so the band's next Find missing details asks again. *Proof:* song-fixes unit LOOKUP-BUSY.
- [x] **BPM-LIVE** *(withdrawn)* BPM comes from Deezer through the lyrics helper (BPM-DEEZER, Dec 8); no GetSongBPM key is needed.
- [ ] **CSV-LYRICS** The song list CSV export has no lyrics page column, so a band's backup loses its lyrics links. *Who gets stuck:* a bandleader exporting the library. *Proof:* export → the CSV has a Lyrics page column; re-import keeps it.
- [ ] **TITLE-TRIM** A title cut short in the old app ("Crazy Little Thing ") can't be found online. *Fix idea:* What's left to add could say "Check the title" when the lookup found nothing at all for a song.
- [ ] **FILL-ACTIVITY** *(proposal, request 312)* Filling details (Find missing details → Fill, Fix capitals) leaves no trace a bandmate can see. Recommended: no phone alert (housekeeping), one line in Band activity ("Sam filled 12 details in 8 songs"). *Proof:* a two-phone test: Sam fills, Pat's Band activity shows the line.
- [x] **WHATSNEW-DATE** *(fixed Dec 17)* The source kept the Dec 17 What's New entry as 'unreleased' after it was published, so the next publish would have shown those notes again as new. Dated 2026-12-17 (as published); this update's notes are a new entry on top.
- [ ] **TUT-NEXT** *(before the Phase 1 publish)* The new Help order (request 307) leaves 15 videos ending on a "Next:" line and Up next card that name the old next lesson. tools/tutorials/resay-next.mjs re-says only that line (narrated alone, the last still screen held with the new card, captions rebuilt) without re-filming. *Proof:* TS1 back to a real test (today a todo).


### Dec 18: SOC1 fails in this container, passes in CI

- [ ] **SOC1-LOCAL**: `socialopen` SOC1 timed out twice in the local full run on 526c57f. The band's Instagram button was in the page but hidden, and the same code passed in all 8 CI browser shards. The likely cause is "New here?" on a brand-new leader's Home: on a Galaxy S9+-sized screen with no free spot, the banner hides the social buttons until it is closed (HOME-CROWDED, by design). Local font metrics probably leave no free spot. **Who gets stuck:** a new bandleader on a small phone who adds social links sees no buttons until they close "New here?". **Proof of a fix:** SOC1 passes locally and in CI, plus a small-phone screenshot that shows the links and the banner together, or the banner closed first in the test as a named step.

### Dec 18: app issues seen in the two-round tutorial review (requests 315–320)
Found by independent reviewers watching every lesson. These are app changes, so each waits for the bandleader's yes; the videos show the app as it is.
- [ ] **TR-CANT-RED** The "Can't" vote button and pill are red, but red means delete, danger or needs-you. *Who:* every musician voting. *Proof:* a neutral Can't in dark and light shots.
- [x] **TR-PAY-COUNT** Pay reads "/ 6 members" in a 5-member band (former member or leader counted twice). *Who:* a bandleader checking who's paid. *Proof:* pay test with 5 members reads "/ 5". **Fixed Dec 20 (beta plan):** the sixth was Rosa, a guest (sub). The label now counts members only; guests still appear in each gig's split. *Proof:* TUT-PAY reads "/ 5 members" with Rosa a guest; pay-contacts unchanged.
- [x] **TR-TOAST-COVER** Toasts ("Got it", "Marco added", "Band photo saved") sit over the content they confirm. *Proof:* toast placed low, clear of the list, in a screenshot.
  **Done Dec 24 (app-polish pass):** see ACK-NOTE-WRAP: a note now sits over neutral space, low over the tab bar on a tab, at the top over the dimmed band bar while a sheet is open. Proof: toasttime.browser.test.mjs.
- [ ] **TR-CONTACT-SELECT** Contacts uses a plain native select for its filter; a segmented control would match the app. *Proof:* screenshot.
- [ ] **TR-SHOWUNTIL-CUT** Announcement "Show until" select cuts its text ("…Sat, Dec"). *Proof:* full date visible at 360 wide.
- [ ] **TR-IMPORT-PLACEHOLDER** The Import songs paste box placeholder is cut off. *Proof:* placeholder fits at 360 wide.
- [ ] **TR-INVITE-DATES** The invite screen mixes "12/17/2026" and "Dec 17". *Proof:* one date style on the screen.
- [ ] **TR-PAY-FROM** Pay ledger says "from Dec 9" next to a Dec 5 gig. *Proof:* ledger date matches the gig.
- [ ] **TR-PAID-RED** A "you were paid" notice shows under red "Needs my attention". *Proof:* good news isn't in red.
- [ ] **TR-SETLIST-TITLE-RED** A setlist title shows in red/pink. *Proof:* title in the normal title colour.
- [ ] **TR-ISO-DATE** The linked-gig select in setlists shows an ISO date (2026-12-19). *Proof:* "Sat, Dec 19".
- [ ] **TR-SETTIME-SHOW** "Set time" on one screen and "Show" on another for the same time. *Proof:* one word everywhere.
- [ ] **TR-REHEARSAL-CARD** The rehearsal card in Chat differs from the share preview. *Proof:* side-by-side shots match.
- [ ] **TR-FLYER-JUMP** The flyer sheet jumps after "Send to band chat". *Proof:* no jump in a recording.
- [ ] **TR-BOOKING-NOTSET** Gig details shows "Booking contact: Not set" for every gig with none. *Proof:* the row hides when empty, or reads "Add booking contact".
- [ ] **TR-APOSTROPHE** "Who's owed" uses a straight apostrophe in one place and a curly one in another. *Proof:* grep.
- [ ] **TR-KIT-CITY** (test kit only) PIER.city "Port Fiction" vs the Harbor City override in lessons. *Proof:* one city in the kit.
- [ ] **TR-WHATSNEW-RED** The ⋮ menu's "What's new" row has a red "1" badge; news isn't delete, danger or needs-you. *Proof:* a gold or neutral badge in shots.
- [ ] **TR-PLAN-REHEARSAL** Home's "Plan a rehearsal" opens Calendar, not the proposal form (two extra taps). *Who:* a bandleader planning practice. *Proof:* one tap opens the form.
- [ ] **TR-LENGTH-SOURCE** Find missing lengths takes lengths from YouTube, while the song lookup says video length isn't used. *Proof:* one rule, and the label says where each length came from.
- [ ] **TR-PICK-ORDER** The Pick songs sheet is dark and shows no pick order. *Proof:* numbered picks with readable contrast in shots.
- [ ] **TR-STICKY-FOOTER** Flyer sheets' sticky footer (Discard / Use this image, Save flyer) covers the content above it. *Proof:* bottom padding equal to the footer; the last control is fully visible when scrolled down.
- [ ] **TR-ANNOUNCE-RED** The announcement card has a red-pink border; an announcement isn't danger or needs-you. *Proof:* gold or neutral border in shots.
- [x] **TR-ALERT-CLAIM** After a gig change the pop-up says "phone alert sent to 4", while Notification settings says phone alerts aren't set up in this version. *Who:* a bandleader trusting the alert reached a closed phone. *Proof:* both screens say the same true thing. **Checked Dec 20 (beta plan): not reachable by a customer.** The two screens came from differently configured test builds: the change-gig recorder injects only a stand-in sender (`OOT_BAND_PUSH = { url }`), while the alerts lesson's build had none. A real build sets the sender and the receiving app together (staging/build-staging.mjs writes `{ url, appId }` with the OneSignal script) or neither (live today: "not set up" on both screens). The relay only reports "sent" for accounts with a subscribed phone (push-worker: OneSignal user lookup, 404 or no subscriptions → unavailable). Kept as a footage note for the next change-gig re-film.
- [ ] **TR-CHAT-TIME** Chat times show a leading zero ("06:21 PM"); the rest of the app shows "6:00 PM". *Proof:* chat shows "6:21 PM".
- [ ] **TR-SEND-PINK** The chat send button is hot pink even with an empty box. *Proof:* a dimmed button until there's text.
- [ ] **TR-CHANGE-TWICE** The gig-change preview lists the same change twice. *Proof:* one row per change.
- [ ] **TR-EDIT-VS-SEND** The gig ⋮ has both "Edit gig" and "Send a gig change…"; it's unclear whether Edit gig tells anyone. *Proof:* one path, or Edit gig says who'll be told.
- [ ] **TR-LOGO-FRAMING** The band logo editor's sticky "Use this framing" button half-covers the Original shape / Circle row where the sheet opens; it looks right only at one scroll position. *Proof:* bottom padding equal to the button, so the row is whole at any scroll. (The band-look lesson scrolls to that position; a named shortcut.)
- [ ] **TR-BANDS-SWITCH** The top-bar band control reads "Switch" for a leader in 2 bands and "Bands" for Sam, for the same thing. *Proof:* one word in both shots.
  Checked Dec 24 (no change): the label is deliberate code, "Switch" with two or more bands, "Bands" with one; both open the same band chooser (which also starts or joins a band). Recommendation: "Bands" for everyone. Needs the bandleader's yes (visible wording).
- [ ] **TR-GUEST-PROPOSE** (check first) A sub (Guest) sees "+ Add event" with "Propose rehearsal", but the invite sheet says subs get "not proposals or pay". *Who:* a bandleader who trusted the sub's limits. *Proof:* a guest test shows no Propose rehearsal, and the database rules refuse a guest's proposal.
- [ ] **TR-YOU-OVER-LOGO** The "You: <name>" label sits on top of a large band logo (Low Tide Trio). *Proof:* label clear of the logo in shots.
- [ ] **TR-INVITE-WRAP** The invite list wraps "Dec / 17" onto two lines. *Proof:* one line at 360 wide.
- [ ] **TR-RING-FLASH** (tutorial kit) The dim behind a ring turns off and on between rings, so the screen flashes bright. *Proof:* the dim stays on from ring to ring in a recording.
- [ ] **TR-MUSICIAN-BOOK** A Musician's Home shows "+ Book a gig" (the card isn't role-limited, index.html ~24711). *Proof:* a musician test sees no Book a gig; a leader still does.
- [ ] **TR-NOTIF-NOGIG** (video story) The notifications lesson shows "NO GIG YET" on Sam's Home while the overview just before shows Pier Street Social. *Proof:* re-film with the PIER gig seeded.
- [ ] **TR-GUEST-SUB-LABEL** A sub is "(guest)" in Edit payout but "(sub)" on the payout. *Proof:* one word in both.
- [ ] **TR-CONFIRM-DARK** The Confirm rehearsal dialog sits on an almost-black backdrop. *Proof:* the same dim as other sheets.
- [x] **TR-HOME-TILE-CUT** The Home rehearsal tile cuts the title ("Run-through for Pier …"). *Proof:* two lines or a shorter layout at 360 wide.
- Shortcut named: **INVITE-CLOCK** — tutorial filming moves an emulator invite's expiry forward before a join, because the story's clock (Dec 10) is behind the real clock the database rules use. A customer can't do this; it only keeps fictional invites open on camera.

### Dec 19: feedback alerts (request 325)
  **Done Dec 24:** a tile's name may take two lines, split evenly ("New Year's Eve / at The Anchor"); the twin pills stay level. css/oot-accounts.css. Who was stuck: every member reading Home's next gig or rehearsal. Proof: lesson-band LB2 fails on any Home tile name cut off (scroll size larger than its box).
- [x] FEEDBACK-ALERT: each Send feedback report alerts the team's phones; tapping opens it in the Feedback inbox. Proof: relay test PW20, browser test FBA1 (shortcuts named there).
- [ ] FEEDBACK-ALERT-SETUP: staging needs the GitHub variable STAGING_FEEDBACK_ALERT_UIDS (the team's staging account uid); the live app needs alerts step 4 (the live relay) with FEEDBACK_ALERT_UIDS set to the live account uid. Who gets stuck: the team, who otherwise only see feedback by opening the dashboard. Proof: a report sent on staging buzzes the team's phone.
- [ ] FEEDBACK-EMAIL (Dec 19, "We should do an email as well not now"): an email copy of each report. Needs a team address and a free sender. Proof: a report sent on staging arrives in the inbox.
- [x] BULK-SAVE-AS-YOU-GO (Dec 19, request 327; built Dec 19: clear matches save as each song is checked, the song is remembered as looked up then, Fill only for choices; proof LOOK5 reloads mid-check): Find missing details saves nothing until the whole check ends and Fill is tapped, so an interrupted run (app closed, reloaded, phone asleep) loses every result. Who gets stuck: a bandleader with a large library on a phone (85 songs is slow). Proposed: fill clear matches for blanks as each song is checked (never overwriting), keep only the questions for the end, and pick up where it stopped. Proof: a test that reloads at song 5 of 10 and finds songs 1–4 filled and the run resuming at 5.
- [x] IMPORT-LESSON-REFILM (Dec 19, request 327; re-filmed Dec 19, 2:06): the Import or paste songs lesson showed tick boxes and "Fill 11 details"; script and recorder now show the details saved as it checks and See what's left. Proof: the re-filmed lesson.
- [x] BULK-STUCK-SONG (Dec 19, request 329): one song's lookup that never answered held the whole check all night. Who: any bandleader on a weak signal or whose phone sleeps mid-check. Fixed: 20 s per request, 1 min per song, carry on. Proof: LOOK6.
- [x] BULK-BUSY-RETRY (Dec 19, request 331): MusicBrainz "busy" left 18 of 88 songs not looked up. Who: any bandleader checking a big library at a busy hour. Fixed: slower asking after busy, two retry passes after 30 s and 60 s, the rest named. Proof: LOOK8.
- [x] STOP-NOW (Dec 19, request 332): Stop seemed to do nothing. Fixed: stops at once with "Stopped." and a toast. Proof: LOOK7.
- [ ] BPM-RECHECK (Dec 19, request 331): app side built (helper ver 2, old "not found" tempos asked again; unit tests). Waiting on Rich pasting the newest worker.mjs into Cloudflare. Proof: a live Find missing details fills BPM for Love Shack.
- [ ] FIND-COUNTS-CLEAR (Dec 19, request 331): the Songs tab shows three different counts (songs to check, details filled, songs needing a length) that read as disagreeing. Who: a bandleader wondering whether the check worked. Proposal first (pictures), then a test.
- [x] BPM-FAST (Dec 20, request 334): tempo-only songs skip MusicBrainz. Proof: LOOK9, BPM-FAST unit.
- [ ] BPM-SPELLING (Dec 20, request 334): helper matches Deezer's other spellings (LW11). Rich pasted it Dec 20 (version ed17bd65, 234 lines, matches the repo). Proof: a live check fills Jumping Jack Flash and Exes and Ohs.
- [ ] FIND-REDESIGN (Dec 20, requests 336-337; step 1 built Dec 20: helper /song + app four at a time + finish line; LOOK10 88 fictional songs in 26 s; answer key 40/40 on real Deezer; waiting on Rich's helper paste and a live run; four plans compared, D recommended: shared catalog + fast helper lookup + ear check for unsure songs; built in 3 steps, step 3 needs a database rule yes): Find missing details asks the band's helper once per song (Deezer for artist, length and tempo, plus Genius for the lyrics page, at the same time), 4 songs at once; MusicBrainz and YouTube only for songs Deezer doesn't know. A length that disagrees with the other matches is offered, not filled. A value no source has is marked "not listed anywhere" once and leaves the count; one count everywhere. Lookup also runs on its own when songs are added or imported. Who gets stuck now: any band with a library over about 30 songs (it takes an hour or more and stalls). Proof: the 88-song fictional library finishes in under 2 minutes in a browser test with recorded provider answers; a live run on the band's phone is the final check.
- [ ] TUT-FILL-REDESIGN (Dec 20, request 338): re-film fill-details after FIND-REDESIGN step 1 (one tap, about a minute, finish line complete / needs your ear / not listed anywhere); after step 3, a short close: the shared song list and its privacy (public facts only; notes, setlists, members and original songs stay private), with an on-screen privacy card. Import songs gets one line. Proof: the kit's checks and Rich's review of each video.

### FIND-ONE-COUNT / FIND-FUZZY / FIND-NO-LOOP (request 341, Dec 20)
- **Who got stuck:** Rich, on the first live run of the faster Find missing details: three different counts (7, 28, "7 need a length"); 3 songs looped on "database busy"; Rock Around the Clock never matched (artist spelled "Hailey").
- **Built:** one number everywhere (songs with any blank); fuzzy artist match plus a title-only search; no MusicBrainz fallback once the new helper has answered. Lessons fill-details and import-songs: script lines changed (notice, searchagain, gone, missing1) and the in-app Show me guide no longer has the "lookup is done" step.
- **Proof:** helper LW16; unit FIND-ONE (not-listed case: one call, never "busy"); browser LOOK2, LOOK10 (0 MusicBrainz requests), STILL1 dark/light, GD-FILL, both lesson recorders. Shortcuts named in those tests: seeded songs, stand-in providers.
- **Still to prove:** Rich pastes the helper (now 387 lines), publish, his live run shows one number and no busy loop. Then re-film both lessons with the new lines (TUT-FILL-REDESIGN).

### FIND-POLISH (requests 343–344, Dec 20)
- **Who got stuck:** a leader after Find missing details: "13 need a look" for lengths 2–4 s apart, lyrics pages missed when the band's spelling differs from Genius, nicknames like "Doobies" not matched.
- **Built:** lengths within 5 s and tempos within 2 BPM count as the same; second Genius search with Deezer's title and artist; nickname match with the full artist name offered for review.
- **Proof:** helper LW12, LW17; unit FIND-ONE (3:05 vs 3:03 same, 3:12 still offered, artist offered); browser LOOK1 (band 3:59 vs 3:50 still offered), LOOK3 (118 vs 119 now "matches"). Shortcuts named in those tests: seeded songs, stand-in providers.
- **Still to prove:** Rich pastes the helper, publish, his next live run shows fewer "need a look".

### MENU-LINE-TWICE (request 345, Dec 20)
- [x] **Who'd notice:** a viewer hearing "You can explore the other options any time…" twice in one lesson. Fixed in the overview, then (Rich: "Fix the other 5") in change-role, republish-setlist, second-band, stage-setlist and sub-gig, all re-narrated and re-filmed; every take passed (no overlaps, slots fit, no old app name; two OCR hits checked by eye and false). *Fix:* mark the second opener "menuAgain": true, drop the repeat, re-film. *Proof:* checkScript reports no repeat; the captions hold the line once.

### Beta plan, Dec 21 (request 347)
- [x] **CRASH-CAPTURE** *(beta must-fix "Crash and error capture")* When a tester's screen broke, we heard nothing unless they wrote in. *Fixed:* `js/oot-error-log.js` keeps the app's own errors on the phone (last 8: message cut to 160 characters, app file and line, tab, time, build). It ignores other sites' scripts, extensions and browser notices, and scrubs e-mail addresses and long numbers. Send feedback offers them ticked ("Include the 2 app problems this phone noticed"), with every line under What's included. Once sent, the list starts over. No new database records and no outside service, so no permission change. *Proof:* unit EL-U1..U4; browser FB-ERR (errors raised with page.evaluate, a named shortcut; the stored report holds the lines, the ad script and the e-mail don't appear, and the next report starts empty). *Still open:* a tester who never opens Send feedback still sends nothing. An automatic report would need a new record type (a rules change) and the testers' consent, so it waits for the bandleader's call. **Dec 24 (ERROR-REPORTS, built on the emulators; rules and Privacy policy wording need Rich's yes):** each new error on a signed-in phone is now also sent on its own to a write-only `errorReports` record: scrubbed of emails, numbers, tokens, ids, quoted text and every name the phone knows; no account id; 5 per page load, 20 per account per day (rules). Rich reads them with `workspace-proof/migration/error-reports.mjs` (production/PURGE-AND-ERRORS.md). The Privacy policy says so (LEAVE-DELETE-ERRORS.md). Proof: unit LDE-U*, rules ER-R1/ER-R2, emulator ERRS1, browser LDE4.
- [x] **OWNER-HANDOVER** *(found Dec 21 building ACCOUNT-DELETE; built Dec 21 on emulators; its rules need Rich's yes before they go live)* The person who started a band can't hand it to another bandleader or close it, so they can't leave it or delete their account. *Who gets stuck:* a bandleader who quits; today Rich would have to do it by hand from Send feedback. *Fix would be proven by:* a browser story where the owner picks an admin as the new owner, the admin's phone shows them as owner, and the old owner can then leave; rules tests that only the owner can hand over and only to an active admin.
  - *Built:* Mates ⋮ → Roles → **Hand over the band…** (owner only), also reached from Privacy & data → This band → **Hand over**. Lists the band's active admins; with none, it says only an admin can take over and opens Roles. Confirm "Hand <band> to <name>?" → one batch: band ownerUid, the new owner's membership and roster role (owner), the old owner's (admin). The old owner can then leave or delete their account; Leave and Delete account now point to the handover instead of Send feedback. Rules: only the owner, only to an active admin, only all together, nothing else on the band changes (R14.10, 13 refusals plus the app path). Browser: HO1 (Pat makes Jo an admin, hands over, Jo runs it on Jo's phone, Pat leaves); LEAVE1 and DEL1 updated. Pictures: handover sheet dark and light (name above a full-width button). Shortcuts: emulator accounts; HO1 waits on window.members (read-only).

## Sign-up and competitor gaps (StageKit screenshots, Dec 21)

Who gets stuck: a new musician signing up on their own phone, and a bandleader comparing us with StageKit before paying.

- [x] **EMAIL-VERIFY** *(built Dec 21–22: sign-up sends Firebase's confirm link; Home shows "✉️ Confirm your email: tap the link we sent you" (joins NEEDS YOU when other notices show); its sheet names the address, "I've confirmed it" checks with the server and says plainly when it's not done yet, "Send the link again" resends; coming back to the app checks quietly. Never blocks the app. Google accounts and accounts made before Dec 21 (the band's current members) are never asked. Proof: emailverify EV1 (link read from the Auth emulator's sent list, named). Other browser tests switch the row off with an injected date (named in app-page.mjs and staging-build). Picture: shots/email-verify.png. Not proven: the real email's wording; Firebase's default subject says the project name, see RICH-TODO.)* — a new account gets a "confirm your email" link; until tapped, the app says so and offers Resend. Proof: browser test signs up, sees the notice, follows the emulator's link, notice gone.
- [~] **GOOGLE-SIGNIN** — "Continue with Google" on the welcome screen; an invite link still lands in the right band. Proof: emulator Google provider test plus INVITE-LOST-ON-SIGNUP rerun with Google.
  - Built Dec 21 (switched off until Rich turns Google on): "Continue with Google" sits above the email form on Sign in and Create your account, in Google's own button style (dark and light checked). Closing Google's window is quiet; a blocked pop-up, an email that already has a password account, or Google not being switched on each get a plain line pointing to email. A Google account has no password to change: Privacy & data → Sign-in says so. Proof: GOOGLE1 (browser/googlesignin.browser.test.mjs): Pat starts a band with Google (name comes from Google), Jo joins from Pat's invitation with Google, Pat sees Jo in Mates, Jo on a new phone signs in with Google and lands in the same band; with the switch off, the screens show email only.
  - Shortcuts in GOOGLE1: emulator accounts; Google's real window can't load in the test sandbox, so the test build opens a stand-in window that hands a fictional Google account to the Auth emulator; ?google=1 stands in for the switch.
  - Dec 21: Rich turned Google on for the live project (public name GigLine); window.OOT_GOOGLE_SIGNIN = true. Still open: Google on the staging project, and the real-phone check (3) below.
  - Left to finish: (1) Rich turns on Google in the Firebase console (Authentication → Sign-in method → Google; free) for the live project, and for staging; (2) set window.OOT_GOOGLE_SIGNIN = true in index.html; (3) on staging, a person checks the real Google window on an iPhone (Safari and installed to Home Screen) and an Android phone. Who gets stuck if (3) fails: a musician on an installed iPhone app whose Google window doesn't return; they still have email.
- [x] **CHANGE-LOGIN** — change email (verify before update) and password in Settings, with a fresh sign-in first. Proof: browser test changes both and signs in with the new ones.
  - Built Dec 21: Privacy & data → Sign-in shows the email with Change (sends a link to the new address; the email changes when it's tapped) and Password → Change (current password first). Wrong current password, mismatched or short new password and same-email are caught in plain words. Accounts without a password are told where to change it. The non-destructive buttons (Change, Hand over) are now a quiet outline like Restore all; only Leave and Delete stay red. Proof: LOGIN1 (browser/changelogin.browser.test.mjs) changes the password, then the email, opens the emailed link, and on fresh phones the old email fails and the new one reaches Home. Shortcuts named in the test: emulator accounts; the emailed link is read from the emulator's mailbox; the theme for pictures is set by page.evaluate. Forgot password is already covered by SB2.
- [x] **TERMS-AT-SIGNUP** — checkbox with Terms and Privacy links; blocked by the privacy page (5 blanks). Proof: sign-up can't finish unticked; acceptance time stored on the user.
  Built Dec 24 (request 434; details and the rules diff in [TERMS-AT-SIGNUP.md](TERMS-AT-SIGNUP.md)). The Terms and
  Privacy policy read in the app as a full-height sheet (welcome and Sign in "Terms · Privacy policy", the sign-up
  checkbox's links, Home ⋮ → Privacy & data, and `?legal=terms|privacy`, which beta.html's footer links to); the text
  is the drafts word for word, the app name from OOT_BRAND, "Last updated" and the version from `js/oot-legal.js`
  CONFIG. Create your account has one box, "I'm 18 or older and agree to the Terms and Privacy policy"; Create account
  stays disabled and Continue with Google won't open until it's ticked; a new Google account from Sign in gets "One more
  step". The agreement (version + server time) is stored on `users/{uid}`. Accounts from before the Terms get one card
  (Agree / Read first) before their band opens, and again only when CONFIG.version changes.
  Proof: `browser/terms.browser.test.mjs` TERMS1–3 (from nothing; shortcuts named in its header: the previous build
  served to make a "before the Terms" account, a bumped version file, the stand-in Google window, read-only checks of
  the stored record); `test/legal.unit.test.mjs` LEGAL1–5 (every draft sentence on the pages); `test/terms.rules.test.mjs`
  TERMS-R1–3. Pictures at 412 px, dark and light: `samples/terms-at-signup/`. Run on the committed version (Dec 24):
  TERMS1–3, onboarding, auditfix, googlesignin, beta, betagate, inviteonce, r968dupes, staging-build, changelogin,
  switchaccount, chat-former, multiband and privacy pass; upgrade can't run in this container (the band's private
  pictures aren't here) but its new-band sign-up, UPG6, passes.
  **Waiting on Rich:** the privacy email (`CONFIG.privacyEmail`; until then the pages say "Send feedback in the app"),
  and a yes for the production rules block in TERMS-AT-SIGNUP.md (nothing is stored or asked live without it).
- [ ] **TERMS-IN-LESSONS** — the sign-up lessons (Create a band, Join, Invite, Beta invite) tick the new agreement box
  without a narrated line. Who gets stuck: a viewer copying the lesson wonders why Create account is grey. Fix: a line
  ("Tick that you're 18 or older and agree…") and its own tap when each is re-filmed. Proof: the lesson's
  taps-per-line check passes with the box tapped on camera.
- [ ] **WELCOME-EMAIL** — one email after sign-up with the app link and install help. Needs a sending path on the free plan; design first.
- [ ] **APPLE-SIGNIN** — needs Rich's yes ($99/yr Apple Developer account).
- [ ] **OWN-EMAIL-SENDER** — auth emails from our own address; needs Rich's yes for domain settings.
- [x] **GIG-STATUS** — reserved / confirmed / paid on each gig. Proof: leader sets it, member sees it on their phone.
  - Built Dec 21: the gig form has Booking (On hold · Confirmed · Paid; a new gig starts Confirmed). Gig details shows it as a pill (amber On hold, green Confirmed, filled green ✓ Paid), and Agenda marks an On hold gig so musicians know it may not happen. Older gigs show nothing until a leader picks one. Proof: GIGSTAT1 (browser/gigstatus.browser.test.mjs): Pat adds a gig On hold, Jo's Agenda and Gig details show On hold; Pat sets Confirmed, then Paid, and Jo's phone follows. Shortcut: emulator accounts. Pictures checked in dark and light.
- [x] **GIG-STATUS-TELL** *(built Dec 21: On hold → Confirmed or Paid posts "✅ Gig confirmed — <gig> (<date>)" to band chat once the save lands, which also sends the usual chat phone alert; back to On hold posts "⏸ Gig back on hold"; Confirmed → Paid stays quiet. Proof: GIGSTAT1 now checks Jo's band chat. Seen once while testing: GC1 failed one local run of four on the change-notice box text (timing); passed the other three and with the change removed, so logged as a flake to watch.)* — when a leader moves a gig from On hold to Confirmed, the band hears about it (today it changes quietly; musicians see it next time they look). Who gets stuck: a musician holding the date for a pencilled gig who isn't told it's on. Proof: leader confirms, musician's phone shows a notice.
- [x] **GIG-STATUS-MONTH** *(Dec 22: Rich: "you decide the best way"; kept as shown: one small amber On hold tag, only while held)* *(built Dec 21 on the branch, waiting on Rich's yes to the picture `shots/gig-status-month-hold.png`: the day card shows the Agenda's amber "On hold" mark beside the gig name, dark and light; gone once Confirmed. Proof: GIGSTAT1 checks Jo's Month card both ways.)* — the Month view's day card doesn't mark On hold yet (Agenda and Gig details do). Proof: picture of a held gig's day card in dark and light, then Rich's yes.
- [ ] **DAY-SHEET-SHARE** — schedule, load-in, hotel and rides as a link a venue opens without signing in; no private fields leak. Proof: signed-out browser opens the link; rules test shows nothing else is readable.
- [x] **GIG-TEMPLATE** — save a usual venue, times and type; a new gig starts pre-filled (from WheresTheGig). Proof: leader saves a template, makes a gig from it, member sees the full details.
  Done Dec 22 without a separate "save as template" step: the band's own gigs are the memory. A new gig shows
  **Played here before?** (only once some gig has a venue), one entry per venue, the latest gig there first. Picking one
  fills venue, street, city, load-in, sound check, set time and booking contact, and the gig name only if none is
  typed, then says "Filled in from <date> at <venue>. Check the date and times before saving." Nothing new is stored.
  Proof: `gigtemplate.browser.test.mjs` GT1 (Pat and Jo from nothing, real taps; dark and light contrast ≥4.5; no
  sideways scroll; Jo sees the saved gig). No shortcuts beyond the emulators; the theme switch is a picture step only.
- [x] **MULTI-DATE-GIGS** — tick several dates, fill one form, get one gig per date. Proof: 3 dates make 3 gigs; each member sees all 3.
  Done Dec 22: **+ Add another date** under Date on a new gig adds a date box with a 48 px ✕. The gold button counts
  ("Add 3 gigs") and a line says "3 dates: one gig each, same details."; a repeated date counts once. Save runs the
  normal save once per date; a blackout clash asks about that date alone ("Skip this date"). One toast: "Added 3 gigs".
  Proof: GT2 in `gigtemplate.browser.test.mjs` (Pat and Jo; four dates, one removed, one repeated; Jo opens all three;
  dark/light contrast, 15 px link, ✕ lined up). Shortcut named: one read-only `page.evaluate` counts Pat's gigs.
- [ ] **PUBLIC-GIG-CALENDAR** — fan-facing upcoming shows for a band website; private gigs and fees never shown. Proof: signed-out browser sees public fields only; rules test.
- [~] **GIG-SHEET** — one page per gig: load-in, set times, line-up, venue contact, money (leaders only), notes; print, save as PDF, or share a no-sign-in link (merges DAY-SHEET-SHARE). Proof: member prints theirs without fees; venue link shows no private fields.
  Step 1 done Dec 22: Gig details ⋮ → **Print gig sheet** (everyone in the band). One black-on-white letter page: band,
  gig, date (CANCELED if so), load-in / sound check / set time, where + address, day-of contact, the show's notes and
  the sent setlist (published revision, else "Working draft: not published yet") with keys, set breaks and band notes.
  The booking contact is on a leader's copy only; private cues never print. The saved PDF is named for the gig.
  Proof: `gigsheet.browser.test.mjs` GS1 (Kit and Rue from nothing; print stubbed and print media emulated, named).
  Still to do: line-up (who's playing) and money for leaders (step 2); the no-sign-in venue link (step 3: needs a
  database rules change, so Rich's approval first). The gig ⋮ gained an item, so the change-gig and sub-gig lessons
  show an older menu: re-film with the next lesson pass (TUT-GIGMENU-PRINT).
- [~] **STAGE-MODE** — big-text setlist you swipe through on stage with key, BPM and your own notes; screen stays on. Proof: phone-size browser test swipes a published setlist with breaks.
  - Built Dec 22 (js/oot-stage-mode.js): Setlists ⋮ → Stage mode, for everyone in the band. One song a screen: number, title (46px), artist, key in gold, BPM, length, the band's song note and my own cue (marked as only on my phone); "Next: …" underneath; big Back / Next buttons, a sideways swipe, or a page-turner pedal (arrow and page keys). A Set 2 / Encore card between sets. A−/A+ text size, remembered. Reopening goes back to the same song (per setlist version, on this phone). After the last song, Next says Back to the start. Keeps the screen awake where the phone allows (Wake Lock); otherwise says to turn off Auto-Lock. Always dark, whichever theme. A musician gets the sent version; before the first send it's the draft, labelled. Proof: STAGE1 (browser/stagemode.browser.test.mjs), unit stage-mode.unit.test.mjs. Shortcuts: emulator accounts; swipe = mouse drag; pedal = key press; theme switch for pictures. Rich approved the look (Dec 22). Waiting on: a real-phone check that the screen stays awake (iPhone Safari 16.4+ and Chrome support it).
  - **Tablets (Dec 24, SHOW-1 phase 0):** on a screen at least 700 x 600 px Stage mode's text and buttons grow with the screen's shorter side (clamp on vmin): on an 820 x 1180 iPad upright and 1180 x 820 sideways the title goes from 46 px to about 94 px, the key and notes from 26/20 px to about 46/33 px, Next/Back from 64 to 82 px tall. The phone sizes are the floor and phones are untouched: OS2 opens the earlier module and the new one side by side at 412 px and every measured size matches. "This phone may dim" is now "The screen may dim". Stage mode also shows the saved-for-the-gig line. Proof: `offlineshow.browser.test.mjs` OS2; pictures `samples/offline-show/os2-stage-*-before/after-*.png`.
- [x] **TABLET-ROTATE** *(done Dec 25, Rich: "Yes allowed to turn sideways"; dev branch, not live)* The installed Android app is locked upright (`manifest.json` `"orientation": "portrait"`), so a tablet on a mic stand can't turn Stage mode sideways; iPad Home Screen apps ignore it. Who gets stuck: a singer with an Android tablet in landscape on a stand (Rich uses a tablet for lyrics). Not changed: unlocking it turns every screen sideways, a visual change outside this task. Needs Rich's yes, pictures first (each tab at 1180 x 820). Proof of a fix: the installed app turns with the tablet and every tab is checked sideways.
  *Dec 25 (TABLETS):* the pictures now exist: every tab sideways on iPad mini, iPad Pro 11, Galaxy Tab S4 and a 1280 x 800 Android tablet (`samples/tablets/tabs-*-land-*.png`, `tabs-android-1280x800-*.png`), each measured with no sideways scroll, nothing cut off and the tab bar tappable (TAB1). **Recommendation:** unlock it (`"orientation": "any"`) once Rich has looked at those pictures and at a phone held sideways (an unlocked phone turns too; the app is then a short 480 px column). Still needs his yes.
  *Dec 25 (done):* `manifest.json` and the staging build now say `"orientation": "any"`; the live build copies the manifest unchanged (no build writes a portrait lock). Phones turn too, so every tab, every ⋮ row (owner and musician), Help with a lesson playing, Find, My notifications, the gig page, a calendar day, Stage mode, band chat, the invitation, create account, join and sign-in were walked on an iPhone held sideways (844 x 390) and an Android phone (915 x 412), dark and light, and turned with a menu open. Fixed, sideways phones only (`css/oot-sideways.css`, matched only when landscape, at most 500 px tall and at least 600 px wide, so upright phones, an upright phone with its keyboard open, and tablets are untouched): (1) each tab header (locked at 152 px) took 152 of 390 px and left Chat a sliver above the tab bar: now a 72 px band with the same logo, title, words and buttons; (2) Calendar's Next rehearsal shortcut sat below the compact header: tucked under Next gig; (3) Chat's conversation rows were squeezed to a few pixels each instead of the list scrolling; (4) Stage mode's song page was centred in a scrolling box taller than the screen, so its top was out of reach and the click boxes (sized from the width) were cut off: it now starts at the top and fits; (5) a lesson's video played about 90 px tall: now 172 px (iPhone) and 194 px (Android) with the bars and captions tightened. *Proof:* TAB4 (`browser/tablets.browser.test.mjs`): the manifest and builds, a band started on the iPhone and joined from the invitation on the Android phone, both held sideways (sign-in sideways is in the walk pictures), every tab (compact header, room for content, no squeezed chat row), every ⋮, Help, a lesson (video at least 40 % of the height), Find and My notifications inside the screen with a tappable ×, and turned upright the header is 142 px again. Pictures: `samples/tablets/phone-sideways-*.png`. Not done by a person on a real phone yet (TABLET-REAL-DEVICE).
- [ ] **TABLET-ROTATE-CHAT-UPRIGHT** The Chat squeeze fixed sideways (rows in a flex list that shrink instead of scrolling) is scoped to sideways phones; an upright phone with a long member list on a short screen may squeeze the same way. Who gets stuck: a bandleader with a large band on a small phone. Proof of a fix: Chat with 12 members at 375 x 667, every row at full height and the list scrolling, upright pictures otherwise unchanged.
- [ ] **TABLET-ROTATE-STAGE-LYRICS** Stage mode sideways was checked with a song without lyrics; a song with lyrics on a 390 px tall phone leaves little room for the lyric lines under the song facts and click. Who gets stuck: a singer with a phone on a mic stand sideways. Proof of a fix: Stage mode sideways at 844 x 390 with a lyric song, at least four lines readable, pictures dark and light.
- [ ] **TABLET-LAYOUT-APP** On an iPad or Android tablet the rest of the app is a 480 px phone strip in the middle of the screen. Stage mode now uses the whole screen; nothing else was changed (visual change outside the asked area). Who gets stuck: a bandleader planning on a tablet (setlists, calendar, chat), who gets small text and wide empty margins. Needs a design pass and Rich's yes with pictures (820 x 1180 and 1180 x 820, dark and light). Proof of a fix: side-by-side tablet pictures of every tab, and the phone pictures unchanged.
  *Dec 25 (TABLETS):* proposal pictures made, not applied: `samples/tablets/proposal-wider-column-*.png` (each tab now and at up to 720 px). See TABLETS below for the recommendation.
- [ ] Later: agent/fuel off the fee before the split, set flow checker, accept/decline from email, tasks/checklists, preview as member, CSV import, rehearsal audio (needs paid storage: Rich's yes), synced lyrics, Bandsintown/other site export, stage plot + input list PDF, chord charts with transpose, timed setlist moments, band money payouts, offline mode, clients and venues list, date polls, email reminders, public guides site.

- [x] **BACKUP-ALL** *(built Dec 21)* One command backs up every band into a dated private folder (`production/BACKUP-ALL.md`, `band-backup.mjs backup-all`). Read-only. *Who gets stuck without it:* every beta band, if a record is lost. *Proof:* SW5 (emulator, two fictional bands). *Waiting on Rich:* the first real run on his PC (Step 1 makes a read-only key). Records outside the bands are saved too (BACKUP-USERS). **First live run Dec 22 (Rich's PC): 1 band (Out of Time, 913 records) + 1,494 records outside the bands, into oot-private\backups\2026-12-22.** Found on the way: the tool exited silently on Rich's Windows (run-directly check); fixed (is-main.mjs) and it now says "Reading every band..." first.
- [x] **BACKUP-USERS** *(built Dec 21: backup-all also writes `_outside-bands.json` (owner-only) with every top-level collection except bands; SW5 checks an Only-me entry is in it. Restoring from it isn't built: a later tool if ever needed.)* Records outside any band (each person's own account records) aren't in BACKUP-ALL. *Fix:* extend backup-all to read the top-level per-person collections the rules allow, after listing them; proof: an emulator test restoring one person's record.
- [~] **CI-FLAKES** *(fixed Dec 21, watching: GC1 now waits for the change box's text, FK1 waits for the chat image to load before measuring, BD2 allows 40 s for the page restart; all 7 tests in those files pass locally. Done once CI stays green.)* Three browser tests failed once in CI and passed on rerun and locally (Dec 21): FK1 (flyer size measured at 0 px), GC1 (change-notice box text read early), BD2 (beta Join screen wait). *Who gets stuck:* nobody in the app; it slows publishing and could hide a real failure. *Fix:* wait on the specific element state instead of fixed timeouts; proof: 10 clean CI runs.
- [x] **HOME-SMALL-CROWD** *(fixed Dec 21 with the fold Rich approved Dec 12 (HOME-CROWDED): the leaver notice now joins NEEDS YOU, so a leader with a song suggestion and a leaver sees one row "NEEDS YOU 2 · Also: band members". Pat's small-iPhone scroll back to 82 px (as before the leaver notice). The remaining small-screen scroll is the pre-existing one. Proof: home-everything.mjs now also measures the NEEDS YOU row; phonecal + chat-former pass.)* *(found Dec 21, Home stress test with the new leaver notice)* With every Home notice at once on a small iPhone (375×667), the band photo and social links drop below the tab bar and Home scrolls ~110 px (it already scrolled ~80 px before the leaver row); Galaxy and iPhone sizes fit with no overlaps, dark and light. *Who gets stuck:* a bandleader on an iPhone SE on a busy day doesn't see the photo without scrolling. *Fix idea (pictures first):* fold the one-line notices (song suggestion, leaver) into one "2 things for you" row on small screens. *Proof:* `browser/home-everything.mjs` small-size report shows no item below the tab bar.
- [x] **HELP-SEARCH** *(built Dec 21, task "Help search box", tutorial plan P1)* Help & tutorials has ~40 lessons in 11 groups; a beta tester looking for "setlist" had to open groups one by one. *Fix:* a "Search tutorials" box under the overview; every typed word must appear in a lesson's name, group or tab; matching groups open, the rest hide; no match says so with example words; × or Esc puts the list back as it was. Found lessons play and "Show me" works as before. *Proof:* `help.browser.test.mjs` HELP2 (types like a musician; no shortcuts except the theme switch for the dark/light picture, via page.evaluate). Picture: `shots/help-search-both.png`. The Everyone/Bandleader filter is not built: each row already shows who it is for, and search covers the need; revisit if testers ask.
- [x] **BULK-SAVE-RETRY** *(found Dec 21, CI on 677025c, LOOK10)* In Find missing details, one of 88 songs finished as "3 more details selected in 1 song" instead of saved. A save that fails (busy database or dropped signal) was silent: the song just stayed ticked. *Who gets stuck:* a bandleader on weak signal thinks everything was filled. *Fix:* the save is tried once more after 1.5 s; if it fails again, the finish line says "1 song couldn't be saved (the connection dropped). Its details are still selected: tap Fill to save them." *Proof:* songlookup 12/0 locally; LOOK10 watched in CI. Not proven: the failure path itself (it needs a forced write failure; no test yet).
- [x] **DASH-TAP-LOST** *(found Dec 22, CI GATE1; fixed Dec 22: the Add button is kept across the redraw like the code box; GATE1 adds two bands back to back with no wait, 3/3 runs. Dec 22: first version also swapped the Feedback inbox's Group button (same style class), caught by FB1 in CI; now only the band Add button next to the code box is kept)* Beta dashboard redraws everything after Add a band; a tap on Add during that redraw is lost. *Who:* Rich adding two bands quickly. Test now waits for the list (like a person). *Fix idea:* keep the add box out of the redraw. *Proof:* GATE1 adds two bands back to back with no wait.
- [x] **RESTORE-SEEN-MARK** Fixed Dec 22: the restore check sets aside only members/*/settings/seen (and reports how many as openedPayDuringRestore); MIG6 now runs with Pay open and passes; RS1 (unit) proves any other difference still fails. Was: *(found Dec 22, CI MIG6 on eb34f46)* If a member has Pay open while a band is restored, the app writes their "seen" marker during the restore, so the restore's baseline check reports one extra record. Harmless (a per-member timestamp), but it would make Rich think a restore failed. Who gets stuck: Rich running a restore while bandmates use the app. Fix: the restore check ignores members/*/settings/seen, or the guide says restore when no one is in the app; proof: MIG6 with Pay left open passes. The test now leaves Pay first (named shortcut).
- [x] **IMPORT-DUP-CHOICE** *(Rich, Dec 22: "if there's a duplicate song that should get flagged and they should be able to select duplicate or select one or the other")* Today: Quick Paste flags "Already in Songs" and "Pasted twice" and leaves them out (tick to add a second copy anyway, but no "use the new details"); Import a file shows Existing vs From file with Skip / Update (+ all remaining), but no "keep both", and its card is hard-coded dark. Build: one choice in both flows, same words: Keep mine / Use the new one / Keep both, plus "for all remaining". Who gets stuck: a bandleader importing a list that overlaps the library. Proof: a browser test pasting and importing a file with an existing song and a repeated line, each of the three choices giving the right library. **Built Dec 22:** each duplicate row in the import preview (paste or file) has a choice: "Already in Songs · keep yours" (default), "use this one" (offered only when the line would change something; updates the same song in place, keeping its notes, links and setlists) or "keep both"; a line pasted twice: leave out / add it too. With two or more already in Songs, one line sets them all ("Keep yours / Use the new ones / Keep both"). Ticking a kept row = keep both. Button and toast say exactly what happens ("Add 2, update 1"; "Added 2 songs · updated 1 · 1 left out"). Also fixed: ticking a duplicate used to be silently dropped at save. Proof: CF3 (Sam's phone shows the result), CF1, GR1 (dropdown contrast measured in dark and light). The old file-import screen (openCsvImportModal) is no longer reachable from any menu; left in place, to remove in ARCH-INDEX-SPLIT.
- [~] **BETA-PAGE** *(Rich, Dec 22: "make the website page")* `beta.html`: GigLine logo, one line, Try it with your band (top and bottom), the overview video with captions, what a band gets, how the beta works. Dark and light shot: shots/beta-page.png. Waiting on: Rich's Google Form link (FORM_URL; until set, the buttons say sign-up opens soon), his look, then publish. Address: /outoftimeband/beta.html on the live site for now (a GigLine domain later, forwarding).
- [x] **BETA-INVITE-FILM** *(Rich, Dec 22: show me sending it, them receiving and responding, and what I do; test it with a bot)* Robot run: BETA1 + GATE1 + EV1 with email confirm on, 3/3. Video: samples/tutorials/beta-invite/beta-invite.mp4 (3:53, 15.9 MB, af_bella), three phones (you, Jordan, Casey), recorder tutorial-betainvite (plain run 1/0). Not a Help lesson. Shortcuts named in its header.
- [x] **DASH-NO-LIVE-REFRESH** *(found Dec 22 filming BETA-INVITE-FILM; fixed Dec 22: listens to each beta band's memberships and the feedback inbox and reloads on change, on return to the screen, and by a Refresh link with "Updated N minutes ago"; never redraws while a field is focused; activity minutes update on those reloads, not live, to keep reads low. BD3 proves it, and fails on the old code)* The Beta dashboard doesn't update while open: a tester joining or sending feedback only shows after closing and reopening it. Who gets stuck: Rich, waiting on a band that has already joined. Proof: a test with the dashboard open while a tester joins and sends feedback, asserting the band card and "Feedback (1 new)" update.
- [x] **BETA-NAME-HARDCODED** Fixed Dec 22: the beta screens read `OOT_BRAND.betaHost` (js/oot-brand.js, one place); same words on screen today. Proof: BH1 (unit) fails on the old code, passes now; GATE1 passes. Was: *(found Dec 22)* Beta terms, About the beta and the access-ended screens say "Rich" in code ("Rich's private beta", "send this band code to Rich"), including on Rich's own phone. Fine for this beta; wrong for any other admin and for a polished product. Fix: the admin's name from config. Proof: a unit test on the strings and the film asserting the configured name.
- [ ] **FB-TIME-SKEW** *(minor, found Dec 22)* A tester's feedback sheet shows the phone's clock; the dashboard shows server time. A phone with a wrong clock shows two different times. Proof: a skewed-clock test comparing both.
- [ ] **SETLIST-OFFLINE** *(Dec 22, from the competitor review; Rich agreed stage tools beyond this aren't GigLine's focus)* A musician at a venue with no signal opens the app and sees tonight's setlist and notes. Who gets stuck: every band at a venue with poor reception. Proof: a test that loads the setlist, goes offline (context.setOffline), reloads the app, and still sees the stage setlist.
- [x] **SUITE-GAP** *(found Dec 22)* Fourteen product tests (alerts, email confirm, CSV file import, Home vote, pay dot, invite sub, toast time, push links, gig time hint, Home photo hints, consistency, stage mode) were written but never added to `test:browser`, so CI never ran them; a break in those features would have gone unnoticed until a phone. Fixed: added to the suite after a local pass, and SUITE-GAP in browser-shard.unit.test.mjs now fails when a browser test is neither in the suite nor named as a picture tool (lesson recorders tutorial-* stay out).

- [x] **MULTI-DATE-ALERTS** — a run of 10 dates sent each bandmate 10 "new gig" alerts. Fixed Dec 22: only the first gig of
  the run alerts phones ("new gig · <name>"). Proof: GT3 — 3 alerts before the fix, 1 after (stood-in OneSignal, as in AL2).
  Later, if wanted: wording that says how many dates (needs a push-worker change).
  Was: Who gets stuck: musicians whose
  phone buzzes ten times. Fix: one alert "Pat added 10 gigs (Thursday residency)". Proof: a 3-date save delivers one alert.
- [~] **SAFE-TEXT** *(Dec 22, beta blocker)* Whatever a bandmate types (song titles, names, notes, places) shows on every phone exactly as typed, as plain text. Who gets stuck: any band whose text includes symbols like < > " ' &. Pass 1 and 2 done: the song picker, an opened setlist (and its edit and remove lists), Open show view, Stage mode and the printed gig sheet (SAFE2), plus Songs, Calendar (month, day, agenda, gig and rehearsal), proposals, suggestions, important dates, busy dates, Mates, Chat, Pay; profile colours and initials accepted only in their real form. Proof: SAFE1 (hostiletext.browser.test.mjs) types symbol-heavy text into every record a musician can save and walks the leader's screens; it failed before (8 fields) and passes now. Next pass: the remaining screens and the smaller modules (setlist names when open to all, flyer, show view, publish, pay ledger), then a single shared helper everywhere.

## Help & tutorials review (request 401, Dec 22; three designers, each covering every area)

- [x] **HELP-LEADER-TASK** *(Dec 22)* No lesson is locked by role.
  - **Who got stuck:** a musician in one band who leads another.
    - They saw "Bandleader quick start" greyed out as "Planned".
    - They had no "Show me" on Book a gig.
    - The gold "Bandleader" pill read like a rank.
  - **Now:**
    - Every row opens for everyone.
    - A quiet "Leader task" tag marks the lessons whose main step needs a band's owner or admins.
    - The "Everyone" pill is gone, and one line under search says every lesson is open to everyone.
    - "Show me" on a leader task, for someone who plays as a musician in this band, explains why and offers the video.
      It also offers to open any band they lead.
  - **Wrong tags fixed** (musicians can do these): Add a song, Import songs, Fill in missing details, Flyer.
  - **Proof:** guide-book-gig (Sam, a musician: Show me opens the explainer and then the video; the quick start row is
    enabled; the legend line shows); help.browser.
  - **Shortcut:** the test band is seeded.
- [x] **HELP-REDESIGN** (step 1, request 402: the bandleader picked the combination) Help is now a full page with
  search pinned at the top. It opens on two paths, "I play in a band" and "I run a band". Your role picks which one
  shows first, and your choice is remembered. Each path shows a progress bar and an "Up next" card. Under the overview
  sits a "What GigLine does best" shelf of six standout lessons. The sections run in band-week order, with a new "Gig
  night" section (gig day, Stage mode, on stage, print gig sheet, print or share a setlist). Every row has a one-line
  description and a ✓ Watched or New badge, and "Show me on my screen" is a strip under its row. Search knows everyday
  words.
  - Each tab's ⋮ menu (Calendar, Songs, Setlists, Chat, Mates, Pay) has "Lessons for this tab". It opens Help with only
    that tab's sections open, scrolled to the first one.
  - **Proof:** HELP3 seeds nothing; its one shortcut is jumping a video to its end through page.evaluate. A musician joins by invite and starts on the player path. Up next plays the
    lesson, and at its end the lesson is marked Watched, the count goes 0 → 1 and Up next moves on. The path choice
    survives a reopen, the shelf plays its lesson, Gig night lists its lessons, and Songs ⋮ → Lessons for this tab opens
    on Songs alone. HELP1, HELP2 and the guide tests
    were updated for the new layout. The flyer, republish-setlist and gig-day videos had their closing "Next:" line
    re-said for the new order, which TS1 checks.
  - **Still to do:** the 90-second tour, the overview re-cut with a "There's more" closing screen, and "How this works"
    links on key screens. Gig night's Stage mode, on stage and print gig sheet lessons are planned and not filmed yet; they appear once their videos or walkthroughs exist.
- [ ] **HELP-LESSONS-NEXT** New lessons, in order:
  1. Stage mode (big text, pedal, screen stays on)
  2. GigLine in 90 seconds
  3. Gig night (show view and gig sheet)
  4. Book a run of dates
  5. Leading a band: first 10 minutes
  6. Joined a band? first 2 minutes
  7. Mark the dates you can't make (video)
  8. Ask to be paid back
  9. Find an old message
  10. Your song page

  To re-record: overview, Book a gig, Invite (merge Cancel an invitation), Import songs, Fill in details, Print or share a
  setlist (renamed), second band (split in two), settle-up (split), flyer once option B ships.

  To drop: six unlisted retired videos.

  **Who gets stuck:** anyone looking for Stage mode, which no lesson teaches today.
- [x] **RULES-HARDEN-2** *(Dec 22)* The band database rules now check each write:
  - **Roster:** name/instrument ≤60 characters, initials ≤4, colour must be a real colour, image id ≤128.
  - **Reactions:** only the app's six emoji, and only your own name added or removed.
  - **Read receipts:** you add only yourself.
  - **Text length:** limits on songs, song notes, agendas, important dates, suggestions and busy dates. The note
    limits (10,000) sit above anything the app's boxes produce.
  - **Owner:** can remove an uploaded image.
  - **Chat image:** must be text.

  **Proof:**
  - rules-hardening.rules (20 checks, now in `test:rules`; 16 fail on the old rules);
  - test:rules 144/144;
  - SAFE1 now also shows that a colour with markup in it is refused;
  - the chat, chat-read and hostile-text browser tests.

  **Shortcut:** rules tests seed records with the rules off.

  **Goes live only through the approved publish.**
- [ ] **DEAD-DELETE-THREAD** `deleteThread` in js/oot-app.js has no caller. If it ever gets a button, it must delete
  only your own messages and report honestly (the rules refuse others', and it would still say "N messages deleted").
  Today no musician can reach it. Fix: remove it or make it delete only your own messages.

## Flyer option B (approved Dec 22, request 402)

- [x] **FLYER-B-2** Poster-first editor. The poster fills the screen, with Size ▾, Undo, ⋮ and × on top, and one gold
  Save at the foot. The ⋮ "Flyer options" sheet holds Change photo, Change the look, Edit words, Special message, Use
  last flyer for this venue, Put pieces back, Use a finished poster, Earlier versions and Send feedback. Tap a piece
  (logo, band name, gig details, special message) to select it. You can then drag it, pinch it, nudge it with the arrow
  keys, or use A−/A+/Reset. The bar never covers another piece. There are snap guides, a "was here" outline and 40 steps
  of Undo. Each size keeps its own placement, saved with the flyer, and old flyers open unchanged. The "logo may cover
  someone → Fix it / Keep it here" helper moves the logo to the quietest clear corner.
  - **Proof:** FB1 (flyerpieces). Jordan makes a band and a flyer; drags, pinches and resizes; switches sizes; uses
    Fix it; saves. Sam's phone shows the saved poster with the logo where Jordan put it. Shortcuts: setInputFiles for
    photos, a mouse drag for a finger, a CDP touch pinch, and the saved flyer read from the emulator.
- [ ] **FLYER-B-LESSONS** Re-scripted Dec 23 (request 403) for the new flyer screen: the flyer lesson says "tap the
  photo button at the bottom", adds "Tap the logo, name or details to move them. Pinch to resize." (the hint by Save
  ringed) and "tap Save"; the overview's photo line says the same. The guards are gone from both. The gig-flyer lesson
  is retired (not in Help), so its guard stays. **Flyer lesson: done** (b0a975a, Dec 23: passed its thirteenth
  independent frame review, installed in Help, 3:17). **Still to do:** the overview, filmed last with its planned re-cut
  ("There's more" ending).
  - **Who gets stuck:** a musician following the old video looks for Use a photo and Save flyer, which are gone.
    **Proof:** the new cut, reviewed line by line, with every tap matching its line.
- [x] **FLYER-B-LAYOUTS** ⋮ → Layouts: As designed, Big logo, Logo in the corner, Everything at the foot, Name on top,
  each drawn as a small poster from this flyer's own photo and words, for the size on screen. A layout is offered only
  when every piece stays on the page, clear of a Story's top and bottom bars, and no two pieces overlap. Over a band
  photo, Big logo and Name on top aren't offered (they'd cross faces). The ⋮ entry is hidden when nothing but As designed
  fits (venue artwork). A tap applies it, Undo takes it back, and pieces can still be dragged. **Proof:** unit
  FP-LAYOUTS (every design, size and message: offered layouts fit, don't overlap and move something); FB1 (a band-photo
  Story offers As designed ✓, corner and foot, all drawn; corner puts the logo top-left under the bar and leaves the
  details; Undo restores every piece). Shortcut named: FB1 reads toasts and piece boxes the editor marks on the page
  (checks only).
- [x] **FLYER-B-PASTFLYER** ⋮ → Start from a past flyer (with a count) shows every saved flyer of the band as a picture
  with its date and venue, newest first. A tap copies its style, photo, framing, moved pieces and catchphrase; this gig's
  date, time and place stay, and its message, doors, cover and tickets are offered unticked. Old-app artwork and finished
  posters aren't listed (they can't be redrawn). **Proof:** FK1 step 5b, at a venue the band has never played (no venue
  shortcut): two past flyers, newest first, each with its picture; the tap carries the design and photo, and the date,
  show time and venue are the new gig's. Shortcut named: the copied design is read from the editor with page.evaluate
  (check only).
- [x] **FLYER-B-QR** (Dec 23) A ticket web link typed in Edit words → Tickets now goes on the poster as a QR code on a
  white card ("Scan for tickets"). It sits in the first free corner, or centred in the biggest gap when words fill the
  corners. It is a piece (drag, pinch) and turns off in ⋮ → Ticket QR code. With the code on, the poster's details line
  says "Tickets: scan the code" instead of printing the address; the post caption keeps the full link. "At the door" and
  other words that aren't a web address make no code. Encoder: qrcode-generator 2.0.4 (MIT), vendored in js/vendor/,
  no network use. **Proof:** unit FP-QR (4 designs × 3 sizes: placed, inside the page, clear of every piece, ≥ 19% of
  the width, movable); browser FQ1 (no link → no code or option; type link → card; off/on; save; the bandmate's saved
  image is decoded by jsQR, a test-only decoder, to the exact link). Shortcut named in FQ1: the image's pixels are read
  with page.evaluate for the decoder (a check, not an action).
  - [x] **FLYER-B-QR-MIN** (Dec 23) The code never goes below 85% of its size (QR_MIN), however far it's pinched; A−
    greys out there. Who it helps: a fan scanning a printed poster on a wall. **Proof:** unit FP-QR pinches it to 0.5
    and it stays at 0.85.
- [ ] **FLYER-PHOTO-SHEET-LAYOUT** (independent lesson review, Dec 23) On the flyer's photo sheet: (a) the sticky
  Discard / Use this image bar covers the last line of the help text until the sheet is scrolled to its end; (b) [fixed Dec 23: one row,
  the slider fills it] the gold "Zoom" label sat under the slider's thumb and the slider used half the row; (c) once Fill & reposition is
  chosen it turns pale and reads as disabled, while the unchosen Fit whole image looks active. (c) is the app-wide
  two-way switch style (chosen = pale icon blue, css/oot-sheets.css), also used by My notifications and the invite
  sheet, so changing it is a proposal: pictures of every screen it touches, then Rich's yes. Who gets stuck: a
  bandleader framing a photo, who can't tell which fitting is on. **Proof:** before/after pictures in dark and light,
  then a test that the chosen button has the gold "on" style and the help text is clear of the bar without scrolling.
- [x] **FLYER-SAVED-HEAD** (same review) [fixed Dec 23: the subtitle wraps; "Sent to band chat" takes the Send block's
  place at its height with a line under it, so the image doesn't move. FQ1 checks both at 390 px] On the saved
  Flyer page, the subtitle "Pier Street Social · Sat, …" was cut by the Share button, and the page shifts down about 60 px when "Sent to band chat" appears. **Proof:** a test that the
  subtitle isn't clipped at 390 px and the saved image keeps its position after Send to band chat.
- [x] **TUT-RING-FLICKER** (sixth flyer lesson review, Dec 23) When one ring hands over to the next, the dimming behind it drops for 1–5 frames, so the whole screen flashes bright and back (worst: 5 frames between Discard and Use this image). Who: every lesson viewer; it reads as a glitch. Fix in the lesson kit: keep the dim layer up when a ring replaces another (move the hole instead of removing and re-adding it). Proof: a brightness trace over a filmed lesson shows no 1–5 frame jumps at ring handovers. Fixed Dec 23 in the kit: taking a ring away drops its outline at once and the dimming 0.26 s later, unless the next ring arrives first.
- [ ] **CHAT-IMG-POP** (eighth flyer lesson review, Dec 23) On opening Chat, members' avatars show initials for a moment and then pop to photos; in Band Chat, a flyer post first draws without its image and jumps when it loads. Who: every member opening Chat on a slow phone; it looks unfinished. Fix: reserve the image's box (known aspect ratio) so nothing jumps, and fade photos in over the initials. Proof: a filmed open of Chat and Band Chat shows no layout jump (frame difference) when images arrive.
- [ ] **FLYER-TOAST-OVER-WORDS** (third lesson review, Dec 23) The green notes ("Photo added to this flyer", "Flyer
  saved", "Flyer posted to band chat") sit over the flyer's own address, date and venue lines while they're up. Who
  gets stuck: a bandleader checking the words right after an action. **Proof:** a test that the note's box doesn't
  overlap the poster's details piece on the editor and the saved page, at 390 px.
- [x] **FLYER-B-FACE** (fixed Dec 23) "The logo may cover someone" was a guess from how busy the photo was, so it fired
  for a logo enlarged over harbour sky, with nobody under it. It now needs skin tones under the logo as well as detail
  (at least 25% of the logo's box). Measured over a 5 x 5 grid of the upper half: faces in the concert photo read
  47-93%, harbour lights at most 14%, an empty stage with orange and blue spotlights 0%. The browser has no face
  detector that works on every phone, and a free one (tracking.js) found no faces even in the concert photo, so this is
  the free check. It can still miss a face in deep shadow or coloured light. **Proof:** FF1 (harbour and empty stage:
  no note anywhere; concert: the note on the faces); FB1 now drags the logo over the concert photo's faces.
- [x] **FLYER-LESSON-FACE** (Dec 23: the singer photo made from Rich's approved prompt; the logo is dragged onto her
  face, the warning shows truly, Fix it moves it; FF1 checks the photo too) The flyer lesson no longer showed the warning: its calm harbour photo has nobody in it, so
  the fixed app rightly stays quiet (the lesson test now asserts that). The installed video (2:51) still shows the old
  false alarm and needs a refilm. Who gets stuck: a viewer sees a warning the app no longer gives. **Proof:** refilm
  with the three warning lines back in, on a calm fictional photo where the enlarged logo covers a person (asked of Rich,
  who supplied the lesson photos, request 151), or without them if there's no photo; independent frame review.
- [x] **FLYER-B-STORY-TOP** (request 403: "do what's best") A Story's logo and words start below the top 250 px, where
  Instagram and Facebook lay their name bar over a story and where the editor's Undo and ⋮ float. They end above the
  bottom 170 px (the reply bar). A full photo's logo stays in the lower half, clear of faces (BF-U8). Post and Print are
  unchanged. Flyers already saved keep their image; only a re-save uses the new spacing.

- [ ] **SONGS-MENU-EMPTY-COPY** (found by the import lesson review, Dec 23): with no songs yet, the Songs ⋮ menu's Find
  missing details item reads "Every song has its details", which is odd for an empty library. Who gets stuck: a new
  bandleader opening the menu before importing. Fix: say "Add songs first" (or hide the item) when the library is empty;
  proven by a test that opens the menu on an empty band and reads the item.
- [x] **IMPORT-TWO-NOTES** (Dec 23): adding songs with the lookup on showed "Added 4 songs", then "Found recordings…"
  0.3 s later (a flicker). Now one note says both ("Added 4 songs · found 4 recordings. Now their details…"); if the
  lookup can't connect, the note still says what was added. Proven by tutorial-importsongs, csvfile and GR1.
- [ ] **BULK-FIRST-SONG-WAIT** (found by the import lesson review, Dec 23): without the band's song helper, Find missing
  details sits on "Checking 1 of 4 · …" for about 13 s for four songs (MusicBrainz asks for one request a second, about
  three requests a song, checked four at a time). A bandleader may think it's stuck. Fix: after ~5 s on the same count,
  add a quiet line under the progress ("The free song database answers about once a second, so this takes a moment.");
  proven by a test that paces the stand-in and reads the line. The helper route avoids the wait entirely.
- [x] **TAP-TEMPO-JUMP** (found by the fill-details lesson review, Dec 23): in Song details, the second Tap tempo tap
  filled in the BPM, which hid Find missing details above it, so the form jumped up about 100 px under the finger and the
  next tap could land on Lead vocal. Fixed: the button stays while Tap tempo is in use and goes once the tapping stops.
  Proven by tutorial-filldetails (Tap tempo's position is unchanged across all eight taps).
- [x] **CREATE-SETLIST-FLASH** (build lesson review, Dec 23): after Create setlist, the Setlists list flashes for about
  0.7 s before the new setlist's editor opens. Fixed: the editor opens at once when the new setlist is in the list (the old fixed 650 ms wait is kept only as a fallback). Proof: the build-setlist re-film frames after Create setlist.
- [ ] **FINDTIMES-POPUP-JUMP** (build lesson review, Dec 23): Find missing lengths shows its "Checking…" popup
  mid-screen for a moment, then the results popup higher up. Fix: one position for both; prove with frames.
- [x] **BOOK-PILL-ROLE** (found by the book-gig lesson review, Dec 23): every musician's Home offered "+ Book a gig",
  but only owners and admins can book one (firestore.rules), so a musician landed on a Calendar where booking fails.
  Fixed: a musician's empty gig pill reads "See the Calendar" (guests' rehearsal pill too); owners and admins still see
  "+ Book a gig". Proven by HR2 in homereminders.browser.test.mjs (Dana, a musician, and Rich, the bandleader).
- [ ] **NOTIF-NEEDS-YOU-UNSAID** (notifications lesson review, Dec 23): Sam's Home shows "NEEDS YOU 2" during the
  lesson and no line names it. A later take could add one line; proven by a frame review.
- [x] **NOTICE-HELP-ALERTS-CLAIM** (change-gig lesson review, Dec 23): the "Needs my attention" help said "Phone
  notifications aren't on yet" even for musicians who had turned alerts on (the same flow's note says "phone alert
  sent to 4"). Now: "Phone alerts come only if you've turned them on (Home ⋮ → My notifications); changes always show
  here." True either way. Not yet covered by a test: a browser check that opens the help and reads it would prove it.
- [ ] **SUB-JOIN-ROLE-UNSAID** (sub-gig lesson review, Dec 23): the join screen for a sub's invitation ("Join Harbor
  Street Band?") never says Rosa joins as a sub; only the green note afterwards does. Fix: say "as a sub" on the join
  screen for a guest invitation; proven by a join test reading that screen.
- [ ] **SET-TIME-VS-SHOW** (sub-gig lesson review, Dec 23): gig details call 8:00 PM "Set time"; the show view calls it
  "Show". One term per thing; proven by both screens reading the same label.
- [ ] **TWIN-PILL-OPENS-FORM** (rehearsal lesson reviews, Dec 23): Home's "+ Plan a rehearsal" and "+ Book a gig" only
  open Calendar; the person must then find ⋮ → New rehearsal proposal (or + Add event). A first-time bandleader or
  musician gets a month grid with no form. Fix: open the form directly; proven by a browser test that taps the pill and
  finds the form open.
- [ ] **GUEST-PLAN-PILL-RACE** (sub-gig review, Dec 23): Dec 20 footage showed a just-joined sub with "+ Plan a
  rehearsal" on Home, though guests can't propose (the button is gated by role). Either old footage or a moment before
  the role loads. Proof: a test where a fresh guest's Home never shows it, including the first second after joining.
- [ ] **SHARED-REHEARSAL-READS-AS-SCHEDULE** (share-rehearsal review, Dec 23): one rehearsal sent to the band chat shows
  as "Schedule · Dec 15, 2026 · 1 event". It should read as a rehearsal. Proof: a chat test reads the card's heading.
- [ ] **TWO-PROMPTS-ONE-VOTE** (propose-rehearsal review, Dec 23): Sam's Home shows both "1 rehearsal response needed"
  and the REHEARSAL VOTE pill for the same vote. Decide whether one is redundant; proof is a Home test with one prompt.
- [x] **SUB-OWN-PAY** (sub-gig review, Dec 23; built Dec 24 after PAY-PRIVATE, on the branch): a sub couldn't see what
  they're owed, though Split the gig pay includes them.
  - **Now:** a sub (Guest) gets the Pay tab with their first paid gig (no paid gig, no tab, as before). It shows only
    their own pay: This year, Your cut, their balance, their own line of each payout (Owed, then Paid · Cash), their own
    "Something's wrong with this payout?" report, My pay report, How to pay me and their own Share Pay log. No New pay
    entry, no Past gigs, no band totals, no bandmates. Leaders' screens are unchanged. A musician's hero line reads
    "Your pay" (was "Band total · member cuts").
  - **Proof:** rules R9.10; browser SUBPAY1 (`subpay.browser.test.mjs`), from sign-up: Lee logs Elks Lodge with Rosa
    $150 flat; Rosa's phone shows only her line, then Paid after Mark paid, files a report Lee receives, never shows the
    band's totals or a bandmate's pay (every frame), and a direct read of Sam's line, Lee's line or the payout is refused.
    Shots: `samples/sub-own-pay/` (before/after, sub and member, dark and light, 412 px).
  - **Needs Rich's yes:** the payCorrections rules hunk (PAY-PRIVATE.md §5), published with the PAY-PRIVATE rules.
  - **Lesson wording to revisit (not re-filmed):** Add a sub for one gig still passes (Rosa has no paid gig there, so no
    Pay tab), but its lines "not proposals or pay" and "Rosa doesn't see Pay, but you can pay Rosa" will read as dated:
    suggested "…and once you pay her, Rosa sees her own pay, nobody else's." A script change, so it waits for Rich.
- [ ] **SHARE-FROM-HOME-REHEARSAL** (proposal, Dec 23): Share rehearsal lives only in the Calendar day card's ⋮; the
  rehearsal opened from Home has none (one place by design). A proposal for the bandleader.
- [x] **SETLIST-ACTIONS-OFFSCREEN** (publish-setlist frame review, Dec 23): the Setlist actions sheet is taller than a
  phone; "Delete setlist…" sits below the fold with no sign the sheet scrolls. A bandleader may not find it. Fix (a look
  change, needs the bandleader's yes): fit the sheet or show a bottom fade; proven by a phone-size test that the last
  option is visible or the fade is shown. The lesson now scrolls the sheet once during the menu line.
  Done: every ⋮ sheet (.oot-action-sheet) with rows below its edge shows a soft fade in the sheet's own colour and a
  small chevron on its bottom edge (js/oot-fixed-heads.js; no height, no taps, gone at the end or when the sheet fits);
  proven by workspace-proof/browser/sheetfade.browser.test.mjs (390×844, dark and light) and before/after screenshots.
- [x] **ACK-NOTE-WRAP** (publish-setlist frame review, Dec 23): the green note "Acknowledged — Pat Rivera can see you
  got it" wraps with a lone last word on a phone. Polish; proven by a screenshot check at 390 px.
  **Done Dec 24:** the cause was the note's placement: at left:50% its shrink-to-fit width only had the right half of the screen, so every long note wrapped at ~200 px. It now takes its own text's width (up to 86vw), balances its lines (text-wrap: balance), and keeps a short last word or number with the word before it (a no-wrap span in js/oot-app.js `_ootToastText`; the text itself is unchanged). Where it sits (TR-TOAST-COVER): low over the tab bar on a tab; at the top, over the dimmed band bar, while a sheet is open (sheets rise from the bottom with their Save and Got it there). Who was stuck: every member reading a confirmation. Proof: toasttime.browser.test.mjs (wider than half the screen, at most two lines, balanced, over neutral space; "got it" kept together). Pictures: scratchpad/polish/toast-*.
- [x] **CAL-KEY-MARK** (phone-calendar review, Dec 23): the Calendar key's subtitle said "What each mark on the
  calendar means"; the bandleader rejected "mark" for these pictures (request 81) and the lesson says "icon". Now "What
  each icon on the calendar means". No test reads the subtitle yet.
- [x] **CONTACT-ICON-LABELS** (contacts review, Dec 23; closed by the bandleader, request 415: "the icons are good enough", no change): a contact's Text, Call
  and Email buttons are icons only. A musician guesses which is which. Proposal: small words under each; proven by the
  contacts test reading each button's visible text.
- [ ] **PAY-EDIT-STALE-WHY** (settle-up review, Dec 23): after Edit payout raises Sam's shares for a new reason, Sam's
  row still shows the old Why ("Brought the PA / gear"). Fix: flag the reason when shares change; proven by the
  settle-up test reading Sam's row after the edit.
- [x] **PAY-PREFS-WORDS** (pay lesson review, Dec 23): who sees "How to pay me" was worded two ways ("the band's
  leaders" in the menu; "owners and admins" on the sheet). Now "owners and admins" in both. Checked by grep.
- [x] **NOTICE-READ-GOTIT** (pay lesson review, Dec 23): the help link "Read vs. Got it" was jargon; now "What Read and
  Got it mean". Checked by grep; no test reads it yet.
- [ ] **PAY-SETTLE-CHANGES** (settle-up review, Dec 23): after Settle up, Edit payout's Changes box shows "Sam $300.00 →
  $360.00" without "still owed $60.00": a Settle up payment isn't tied to the gig, so the preview doesn't count it.
  A bandleader fixing a payout after paying can't see what's still owed until saving. Proof: a test that settles, edits,
  and reads "still owed $60.00" in the Changes box.
- [ ] **PAY-COPY-PLAIN** (settle-up review, Dec 23): the person sheet says "Counts pay logged with who played (from Dec 9,
  2026)…", a build date in customer words; Settle up says "Paying it zeroes the balance." Proof: no build date in the
  copy; a plain sentence in a screenshot.
- [ ] **PAY-REPORT-EXAMPLE** (settle-up review, Dec 23): the report box example "I played all three sets, not two"
  suggests pay goes by sets; the split uses shares. Proof: an example that fits shares.
- [x] **HOME-NOGIG-PAST** (pay review, Dec 23; left to my judgment, request 413). Done: a band with a past gig sees "NO GIG BOOKED"; a new band keeps "NO GIG YET". Proven by TUT-PAY reading the kicker. Was: days after a gig, Home's pill
  says "NO GIG YET · One call away from a show". Proof: a Home test with only a past gig reads "no upcoming gig" wording.
- [x] **TAP-TEMPO-WIDTH** (fill-details frame review, Dec 23): the Tap tempo button changed width with its label
  ("Tap tempo" → "Keep tapping" → "Tap · 96"), sliding up to ~35 px sideways under the finger while tapping. It now keeps
  one width (112 px) for every label. Proven by TUT-FILL asserting its place and width are unchanged after 8 taps.
- [x] **SHEET-SCROLL-ABOVE-HEADER** (publish-setlist take-2 review, Dec 23): when the Setlist actions sheet is scrolled,
  a clipped option ("Add song to setlist") shows above the sheet's sticky header. Anyone scrolling the menu sees it.
  Proof: a scrolled-sheet screenshot test with nothing above the header.
  **Done Dec 24:** the ⋮ sheets' padding is 14 px but the pinned title bar sat at -12 px, leaving a 2 px strip above it where scrolled rows showed. The bar now sits on the sheet's edge (-14 px), square-cornered inside the sheet's own rounded clip, with a band of its colour above it in case a sheet's padding differs; text stays where it was (js/oot-fixed-heads.js). Proof: sheetfade.browser.test.mjs, dark and light: scrolled to the end, the bar's top is on the sheet's edge and the three pixel rows under the edge are the bar. Pictures: scratchpad/polish/sheet-top-{before,after}-{dark,light}[-zoom].png.
- [x] **IMPORT-LIST-FLASH** (import take-5 review, Dec 23): after Add 4 songs, the full Songs list shows for ~0.3 s
  before Find missing details opens over it. Polish: open the details sheet straight from the import sheet. Proof: a
  frame strip of that moment with no bright list between the two sheets.
  **Done Dec 24:** when recordings are looked up before Find missing details, the import sheet stays up (its button reads "Finding recordings…") and goes in the same moment the details sheet opens; if the lookup stops, it goes then. js/oot-app.js. Proof: tutorial-importsongs (plain run) and songlookup pass with the change; no frame log yet for this hand-off.
- [ ] **INVITE-PHONE-CLOCK** (invite lesson, Dec 23): an invitation's expiry is stamped from the inviter's phone clock and
  checked against the server's. If the inviter's phone clock is a week or more behind, the musician's Join band fails
  with "That wasn't allowed…" instead of "This invitation has expired". Rare (phones set their own clocks), but the
  message misleads. Fix: on a refused join, re-read the invitation and show the expired screen when the server time is
  past its expiry. Proof: an emulator test with a skewed inviter clock showing the expired screen.
- [x] **BPM-OPEN-NO-KEYBOARD** (fill-details take-3 review, Dec 23): a song's BPM chip opened the song with the BPM box
  focused, which put the keyboard over the form and switched on the keyboard layout; the first Tap tempo tap then
  dropped the whole sheet 12 px under the finger. BPM now opens unfocused (artist, length and lyrics still focus,
  as they're typed). Proven by TUT-FILL: the BPM box isn't focused and the sheet holds still through eight taps.
- [ ] **HOME-PILL-REDRAW** (propose-rehearsal film run, Dec 23): Home's twin pills are rebuilt (not updated) as the band's
  data finishes loading, so a tap in that moment can land on a pill that's being replaced. A musician tapping "Plan a
  rehearsal" right after opening the app may see nothing happen. Fix: update the pills in place when their content
  is unchanged. Proof: a test that taps the pill during load and always opens the Calendar.
- [x] **GUEST-PAY-FLASH** (sub-gig frame review, Dec 23): right after Join band, Home drew before the new member's role
  arrived, and for a frame the tab bar showed Pay to a sub (Guest). Now Pay and contacts stay hidden from the moment a
  band opens until the role is known. Proof: the sub-gig lesson asserts no Pay tab from the first frame after Join band.
- [ ] **JOIN-HOME-EMPTY** (sub-gig take-62 frame review, Dec 25): right after Join band, a new member's Home is an empty
  blue page for about 1.5 s: an "HS" letter badge where the band logo goes, no photo, and two blank shortcut boxes,
  then everything appears at once. The first screen a new bandmate or sub sees of the band looks broken. The lesson
  keeps it (it's what really happens). Fix: draw the logo, photo and shortcuts from the invitation's band preview
  (already loaded for "Join Harbor Street Band?") until the band's own data arrives, or fade Home in once it has.
  Proof: a test that samples Home every 100 ms after Join band and never finds the letter badge or an empty photo.
- [x] **INVITE-EXPIRY-TWICE** (sub-gig frame review, Dec 23): the invite sheet shows the expiry two ways ("Works until
  12/17/2026" and "works until Dec 17"). A bandleader reads the same fact twice in two formats. Fix: one line, "Works
  until Thu, Dec 17". Proof: the invite tests read one expiry line. Done Dec 23: the note now reads "Works until Thu, Dec 17."; the invite lesson asserts it.
- [x] **FILL-SCROLL-CLEAN** (fill-details take-4 review, Dec 23): a song opened at a missing detail showed half a box (Title)
  under the sheet's header. The lesson's wheel nudge to tuck it away made the form hop 40 px. Now the app scrolls a cut box
  fully under the header in the same step. Proof: the fill-details lesson asserts no box is cut in half when it opens.
- [ ] **INVITE-JOIN-FIRST-LOAD** (invite take-4 review, Dec 23): right after Join band, Home draws an empty skeleton with a
  placeholder logo, and the band's artwork pops in about 2 s later. A new bandmate's first look at the band is a half-drawn
  screen. Fix: show the joining card until the band's art is loaded. Proof: frames after Join band never show the placeholder.
- [ ] **HOME-TAGLINE-REROLL** (invite take-4 review, Dec 23): the gig card's tagline changes when Home redraws in the same
  visit, and the new one may wrap. Keep one tagline per visit. Proof: two redraws show the same tagline.
- [ ] **INVITE-CANCEL-REDRAW** (invite take-4 review, Dec 23): after Cancel invitation, the old sheet shows for about
  5 frames, then jumps to the empty form. Draw the sheet once. Proof: frames after the confirm show one layout.
- [ ] **LESSON-CAL-BANDMATE-BUSY** (phone-calendar take-1 review, Dec 23): the lesson says "Harbor Street Band sees only that
  you're busy" but only Sam's phone is filmed, so the bandmates' "Sam Okafor · Busy" row is said, not shown (a named
  shortcut). A musician can't see what the band sees before trusting it. Fix: a short switch to Pat's phone on Dec 17.
  Proof: the lesson rings the Busy row on Pat's phone.
- [ ] **CONTACT-BANNER-5S** (contacts take-1 review, Dec 23): a bandmate's "New contact added" banner hides itself after
  5 s, so anyone who glances at their phone a moment late never sees it (and a lesson can't show it after the adder's
  green note). Fix: keep contact banners until tapped or closed, or leave a Home notice. Proof: a two-phone test where
  Sam's phone is looked at 10 s after Pat saves still shows the notice.
- [x] **PHONE-FORMAT-FLIP** (fixed Dec 23: no "(555)" until a 4th digit; a typed "555-" stays a local number; CF-U2 proves each step) (contacts take-1 review, Dec 23): typing a 7-digit local number shows "(555) 014-2" part way,
  then "555-0142". Anyone typing a number sees it jump. Fix: don't group as an area code until 10 digits. Proof: a
  formatter unit test over each partial input.
- [ ] **SWITCH-MATES-LAG** (second-band take-8 review, Dec 23): switching bands while on Mates shows the old band's crest
  and an empty roster for about 0.5 s under the new band's name. A musician in two bands sees the wrong band for a moment.
  Proof: switch on Mates; on first paint the crest and roster match the band name.
- [ ] **SECOND-BAND-PORTRAIT** (second-band take-8 review, Dec 23): in a newly made second band, the bandleader's Mates row
  shows initials and "Add a profile photo" though they have a photo in their first band. Who gets stuck: a bandleader starting
  a second band, who wonders where their photo went. Proof: make a second band; Mates shows the existing portrait.
- [ ] **SUB-GUEST-WORD** (settle-up take-1 review, Dec 23): the same sub reads "Rosa Diaz (guest)" in Edit payout but
  "Rosa Diaz (sub)" on the gig sheet. A bandleader settling pay sees two words for one role. Fix: one word (sub) in
  every pay screen. Proof: a pay test asserts "(sub)" in Edit payout, Who's owed and the gig sheet.
- [ ] **GIGCHANGE-SHEET-FLASH** (change-gig take-2 review, Dec 23): after Gig options → Send a gig change, Gig details
  shows for about 0.6 s before Change the gig opens, and after Save and notify the new "Latest change" box pops in and
  pushes the details down. A bandleader sees the screen jump twice. Fix: open the sheet over the menu's close, and slide
  the status box in. Proof: frames at 30 fps show no bare Gig details between menu and sheet.
- [ ] **SWITCH-STALE-LOGO** (second-band take-12 review, Dec 23): switching back to a band, its Mates shows an empty list
  under the previous band's logo for ~0.45 s before the right logo and rows load. Anyone in two bands sees it. Proof: a
  band-switch test that reads the header logo and roster on the first painted frame after the switch.
- [ ] **REH-CONFIRM-PICKER-FLASH** (propose-rehearsal frame review, Dec 23): after OK on "Confirm rehearsal?", the dialog
  fades out first and the Confirm rehearsal date picker shows again for about 0.15 s (Tuesday ticked, its button busy)
  while the rehearsal is saved; then the picker closes onto Home. A bandleader confirming a date sees the picker blink
  back before Home. Fix: keep the dialog up (OK busy) until the save finishes, or close the picker with the dialog and
  reopen it only if the save fails. Proof: a browser test that confirms a date and, from the OK tap on, never finds
  `#reh-sheet .reh-confirm-option` visible once `#app-confirm` is hidden.
- [ ] **TAP-TEMPO-END-SHIFT** (fill-details take-9 frame review, Dec 23): 2.5 s after the last Tap tempo tap, the button
  goes back from "Tap · 94" to "Tap tempo" and the song editor's Find missing details button hides (TAP-TEMPO-JUMP keeps
  it only while tapping), so the form moves up ~40 px. When Save is tapped in that window, both happen in the moment
  between Save and the editor closing. Anyone filling a BPM with Tap tempo sees the number's label revert and the form
  jump as they save. Fix: keep the tapped value's label until the editor closes or the next tap, and keep the Find
  button's space (or hide it once the editor closes) so nothing above BPM moves. Proof: a browser test that taps eight
  beats, waits 3 s, and finds Tap tempo and the BPM box at the same place and "Tap · N" still showing until Save closes
  the editor.
- [ ] **PAY-SPLIT-HEAD-CLIP** (pay take-13 frame review, Dec 23): in Split gig pay, once the sheet has scrolled a little,
  the top line of the split panel ("Split by shares · 4 players") is cut through by the pinned "Split gig pay" title row:
  the body scrolls under a hard edge with no fade, while the sheet's bottom edge has a 52 px fade. Not a scroll bug (any
  partly scrolled sheet stops mid-line; in the film the kit's minimal scroll-into-view left it there), so no app change
  was made: a top fade, or snapping the body to whole cards, is a visual change across every .oot-action-sheet and needs
  the bandleader's yes. Who sees it: a bandleader splitting pay for a full lineup on a phone, every time the list is
  scrolled. Proof: a browser test that scrolls the split sheet by a few pixels and finds the clipped text under a fade
  (or the body resting on a card's top edge), with the same check on light and dark.
- [x] **MENU-SCROLL-TOP-CLIP** (stage-setlist take-22 frame review, Dec 24): in the setlist's ⋮ menu (Setlist actions),
  scrolled to its very end, the clipped words of the first option ("Add song to setlist") show above the sheet's rounded
  top edge: the menu's scroll area isn't clipped under its header. Who sees it: anyone who swipes a long ⋮ menu to its
  end on a phone. No app change made (a visual change across the action sheets needs the bandleader's yes); the lesson's
  scroll-through stops 11 px short of the end meanwhile. Fix: clip the scroll area under the header (or end the header
  with a solid band over the rounded corners). Proof: a browser test that scrolls the menu to its end and, in that frame,
  finds no option text above the sheet's top edge or behind its header, in light and dark.
  **Done Dec 24:** same cause and fix as SHEET-SCROLL-ABOVE-HEADER. The stage-setlist lesson's 11 px short stop can go once re-filmed.
- [x] **MENU-SHEET-GAP** (stage-setlist take-23 frame review, Dec 24): tapping Stage setlist or Share setlist in a
  setlist's ⋮ menu closed the menu at once, but both sheets wait for the sent versions to load, so the bare Setlists page
  showed for ~0.1–0.15 s (6–8 frames, measured with a CDP screencast and per-frame DOM log, no footage overlay) before the
  sheet opened. Every bandleader opening either sheet saw the page flash between the two. Fixed in js/oot-app.js
  (`_ootSetlistMenuHandOff`): the menu stays up, no longer tappable, until the sheet is in the page and goes in that same
  frame (after 1.5 s if no sheet comes). Proof: tutorial-stagesetlist's plain run counts, every frame from the tap to the
  sheet, frames with neither the menu nor the sheet (bare = 0) and the menu coming back (menuBack = 0), for both items.
  Other ⋮ items that open a sheet after loading (Publish for the gig, Stage mode) still close first; check them the same
  way.
  Generalized (propose-song and add-song take-23 frame reviews, Dec 24: one bare Songs-page frame after Songs ⋮ →
  Suggest a song and → Add new song): `_ootMenuHandOff(backdropId, close, sheetSel, fn)` in js/oot-app.js; the setlist
  helper now calls it, and the Songs ⋮ menu's Add new song, Suggest a song and Song suggestions use it. Proof: the
  propose-song and add-song plain runs log every frame from the tap until the sheet is up (bare = 0, menuBack = 0).
  Still closing first, not yet checked: Songs ⋮ → Import or paste songs, Find missing details, Share library, Delete
  songs, Still missing / Fix capitals; setlist ⋮ → Publish for the gig, Stage mode. Each needs its sheet's selector
  passed to the helper and the same frame log.
- [x] **SUGG-POST-GOLD** (done Dec 24; propose-song take-25 frame review): after Suggest song, the new card's gold
  "here it is" outline showed under the green Suggested note, reading as a second, unexplained box round it. The
  gold now starts once the note has gone (same 2.5 s + 1 s fade as REMINDER-HIGHLIGHT-STAYS). Who'd be stuck: anyone
  posting a suggestion (it looked like a stray highlight). Proof: galaxyreview.browser.test.mjs (no gold while the
  note is up; gold once it goes).
- [x] **REMINDER-HIGHLIGHT-STAYS** (done Dec 24, Rich: "you decide": gold 2.5 s, then a 1 s fade; proof in pushlinks.browser.test.mjs) (notifications take-1 frame review, Dec 24): a song suggestion opened from its
  reminder banner keeps the app's gold "opened from a reminder" border for ~20 s (and Pat's card showed one for ~13 s), so
  anything pointed at inside the card sits in a second gold box. Who sees it: anyone opening a card from a reminder (and
  every lesson ring inside it). No app change made (a visual change needs the bandleader's yes); the Notifications lesson
  says "The song opens, highlighted in gold." meanwhile. Proposed fix: let the highlight fade after ~2 s. Proof: a browser
  test opening a suggestion from its reminder finds no gold border on the card 3 s later, in light and dark.
- [x] **PICKER-HINT-BLIP** (band-look take-1 frame review, Dec 24): right after Choose a photo opens the phone's picker,
  the editor shows its picker hint at once, then hides it and the sheet shrinks and regrows when the picker returns, so
  a quick pick flashes the hint for 1–2 frames and the sheet jumps 120–150 px (once an A-B-A flash). Who sees it: anyone
  adding a logo, band photo or profile photo, on every pick. The lessons hold a plain dim over it meanwhile. Fix: show
  the hint only after the picker has been open ~0.5 s, and keep the sheet's size when the picker returns. Proof: a
  browser test that taps Choose a photo and answers the picker at once, logging every frame: no frame with the hint, and
  no frame-to-frame shift of the sheet over 40 px at 30 fps.
  Done Dec 24: the hint waits 0.6 s after Choose a photo (js/oot-photo-choices.js SHOW_MS), so a quick pick never shows
  it. Proof: homephoto.browser.test.mjs (no hint the instant the picker opens, then shown while Files is open) and the
  profile-photo lesson's per-frame log (no hint frame, the row still). The sheet's own resize on return is unchanged.
- [ ] **BANDVIEW-SAVE-LOADING** (profile-photo take-3 frame review, Dec 24): right after Save in My profile photo, the
  "How your bandmates see you" card on Mates shows the member's initials and "Loading your photo…" for ~2 frames before
  the photo just saved appears, though the phone already has that picture. Who sees it: any member saving a profile
  photo. Fix: show the just-saved photo in the card straight away (from the picture the editor already holds), with no
  loading state. Proof: a browser test that saves a profile photo and logs every frame of the card from the Save tap
  until Done: no frame with initials or "Loading your photo…", the photo in the card's first frame.
- [ ] **HOME-IMAGE-SAVE-LAG** (band-look take-1 frame review, Dec 24): after Save in the logo or band photo editor, Home
  shows the old "+ Add your logo" / "Add a band photo" state for 6–7 frames before the new image appears. Who sees it:
  every bandleader saving their first logo or band photo. Where: Home's logo panel ("+ Add your logo") and band-photo panel
  ("Add a band photo"), as the editor sheet slides away after Save from those Add buttons; the "saved" toast is already
  fading in over the old state. Take-2 frame review measured it again: logo 66.33–66.53 s, photo 99.43–99.60 s (~0.2 s,
  6 frames each). The band-look lesson holds a plain dim over it (footage only) until the picture is in; the app gap stays
  open. Fix: put the saved image (already in memory) on Home before the
  editor closes, instead of waiting for the stored copy to load. Proof: a browser test that saves a logo and logs each
  frame from Save until the editor is gone: no frame shows the Add button once the editor has started closing.
- [ ] **MEDIA-SHEET-GROW** (band-look take-4 frame review, Dec 24): the logo and band-photo editor sheet grows in one
  frame when something appears in it: the HEIC error and its how-to (~19.8 s in take 4), and a picked photo or logo
  (~150 px when the logo replaced the HEIC error, 34.93 s). Who sees it: every bandleader adding a logo or band photo, and
  every musician adding a profile photo (same sheet); on film each reads as a jump. Already fixed in this area (Dec 24,
  MEDIA-SWAP and MEDIA-OPEN-FULL in js/oot-app.js): the error is no longer cleared a frame early (no collapse first),
  and Change logo opens at its full height with the logo in. Still open (an idea, not built): ease the sheet's height
  over ~250 ms when the error, the how-to or the picture appears, as ANNOUNCE-TUCK-JUMP does. Proof: a browser test that
  picks a HEIC file, then a PNG, logging every frame: the sheet's content height changes by at most 40 px a frame.
- [ ] **EMPTY-GIG-QUIP-TRUTH** (band-look take-1 frame review, Dec 24): on a new band's Home, the empty-gig card's quip
  changes while it's being read, and one of them says "YOUR SETLIST IS READY TO PLAY" on a band with no gig and no
  setlist. Who sees it: every new band's leader and members on first open. Fix: hold one quip per visit, and offer only
  quips that are true for the band's state (no setlist line without a setlist). Proof: a unit test of the quip choice
  for a band with no gig and no setlist (no setlist claim), and a browser test that the quip doesn't change within 30 s.
  Seen again in the cancel-invite take-2 frame review (Dec 24): Home's "No gig yet" quip changed 6.5 s into the lesson.
- [ ] **CONFIRM-BACKDROP-CUT** (cancel-invite take-2 frame review, Dec 24): the shared confirm dialog (`#app-confirm`,
  e.g. Cancel invitation) appears and goes in one frame over a near-black backdrop, where menus and sheets fade in over a
  lighter dim. Who sees it: anyone confirming a delete, cancel or remove; on film it reads as a hard cut. Related:
  TR-CONFIRM-DARK (the Confirm rehearsal dialog). Fix: the same dim as other sheets, faded in and out over ~200 ms.
  Proof: a browser test that opens and closes the dialog, logging every frame: the backdrop's opacity steps through at
  least 3 frames each way, and its colour matches the sheets' dim.
- [x] **ANNOUNCE-TUCK-JUMP** (announcement take-1 frame review, Dec 24): when a notice is tucked into the 📣 (its X),
  Home jumps up ~170 px in one frame as the card leaves; when it's brought back, Home jumps ~250 px back with one blank
  pale-blue card frame. Who sees it: every member, each time a notice is tucked or restored. Fix: animate the space
  closing and opening over ~250 ms together with the card's flight, and draw the card's content in its first frame.
  Proof: a browser test that tucks and restores a notice, logging every frame: no frame-to-frame shift of Home over
  40 px at 30 fps and no blank card frame.
  Seen again in the take-2 review (Dec 24): ≥140 px up in one frame, and one frame with the banner gone before its
  flying copy appeared. **Done (Dec 24):** js/oot-app.js: the flying copy is put up in the same frame as the X tap;
  the room the notice takes on Home closes (a plain spacer) and opens (the card clipped, drawn in full from its first
  frame, no fade-in from blank) over ~280 ms with a gentle ease; under reduced motion it changes at once, the card and
  📣 in the same frame. No restyle. Proof: workspace-proof/browser/anntuck.browser.test.mjs logs every
  requestAnimationFrame (page.evaluate, named) around Pat's X, Pat's 📣 and Sam's X with reduced motion: no Home
  landmark (the ⋮ row, the social row) moves over 40 px in one frame; every frame has the notice, its flying copy, or
  📣 after the flight; while the card's room shows, the card is fully drawn (opacity ≥ 0.9).
  Seen again in the take-3 review (Dec 24): on film (824 px wide, the recorder repeating frames) the tuck still stepped
  48 and 70 film px and the untuck 52, 53 and 48, though every CSS step was ≤ 35 px. **Done again (Dec 24):** the glide
  is now at least 450 ms (longer for a tall card, up to 0.8 s) with a near-even ease, its fastest point under ~0.28 px a
  millisecond, and a late frame moves it on by one frame's worth (34 ms) instead of the time missed, so a busy phone
  or recorder never sees a jump. Proof: anntuck now allows at most 16 px of Home movement in any 33 ms and in any one
  drawn frame (measured peaks: 6.3 px tucking, 4.7 px opening, per 60 fps frame).
- [ ] **ANNOUNCE-POST-JUMP** (announcement take-2 frame review, Dec 24): in the Announcements sheet, after Post to the
  band the sheet grows ~150 px for 3 frames, then drops ~560 px in one frame as the form closes. Also, More actions
  moves the rows ~55 px in one frame as it opens, and Take down for everyone → its confirm shows one near-black frame
  (CONFIRM-BACKDROP-CUT may cover this last one). Who sees it: owners and admins posting or taking down a notice; on
  film each reads as a jump cut. Fix: close the form and open More actions with the same ~250 ms height glide as
  ANNOUNCE-TUCK-JUMP, and fade the confirm in over the sheets' dim. Proof: a browser test that posts, opens More actions
  and takes the notice down, logging every frame: the sheet's top and rows move at most 40 px a frame, and the confirm's
  backdrop steps through at least 3 frames with no near-black frame.
- [x] **ANNOUNCE-TAKEDOWN-JUMP** (announcement take-3 frame review, Dec 24): when a leader takes a notice down for
  everyone, Pat's Home showed an empty pale block where the banner was for ~3 frames, then snapped up 198 px in one
  frame and 64 px in the next; posting one live did the same the other way (the banner went in and pushed Home ~82 px
  in one frame, behind the sheet's dim). Who sees it: every member's Home each time a leader posts or takes a notice
  down (and a leader hiding one from the sheet); on film each reads as a jump cut. **Done (Dec 24):** js/oot-app.js:
  a notice leaving Home with nothing flying to 📣 (taken down, ended, hidden from the sheet) stays drawn, can't be
  tapped, and is clipped closed as its room shrinks with the ANNOUNCE-TUCK-JUMP glide, then cleared; a new one opens
  with the same glide (it already did, but a busy frame made it jump: the glide now never moves on by more than one
  frame's worth). A change mid-close picks up from where the room is. Under reduced motion it changes at once. No
  restyle. Proof: anntuck.browser.test.mjs, test 2 (ANNOUNCE-TAKEDOWN-JUMP), logs every requestAnimationFrame
  (page.evaluate, named) on both phones around Post to the band, Take down from the sheet's Active list, and the
  lesson's path (×, 📣, its text, Hidden for me → Take down): Home moves at most 16 px in any 33 ms or one frame
  (measured peaks 5–9 px), never shows a spacer unless the notice's copy is flying, never shows the notice's room
  without the notice fully drawn; with reduced motion on Sam's phone, Home takes exactly two positions (at once).

- [x] **CHAT-LESSON-LOADIN-TRUTH** (the bandleader caught it himself, Dec 24). In "Text the band, or one bandmate", Pat
  told the band "Load-in is 5:30 next Saturday", the narration said Update gig appears "to change the gig to match", and
  nobody tapped it: the gig card on Home read "Load-in 6:00 PM" on both phones for the whole video, including Sam's Home
  after the message. A first-time viewer would be left unsure which time is right, and a bandmate copying the lesson
  would think the app changes the gig by itself. *Fix:* the lesson now uses the feature. Pat taps Update gig ("Your
  message mentions a time. To change the gig to match, tap Update gig."); the app's "Change the gig" sheet opens with
  the load-in filled in from the message ("Load-in now reads 5:30 PM. To tell the band, tap Save and notify 4."); the
  green note and the change's own "📌 Gig updated" card in Band Chat are named ("A green note says Change saved, notice
  sent to 4. The chat shows Gig updated."); Sam's Home is introduced with the change notice and the card's new load-in,
  each ringed ("Here's your bandmate Sam's phone, with the change notice and the new load-in: 5:30 PM."); and Band
  Chat's count is the true one ("Band Chat has a red 2: two new messages."). *Proof:* tutorial-chat.browser.test.mjs
  asserts the sheet's load-in is 5:30 PM, its preview "Load-in changed: 6:00 PM → 5:30 PM … Goes to 4", the toast and
  the card, Sam's "NEEDS MY ATTENTION 1 … Load-in changed: 6:00 PM → 5:30 PM", Band Chat's red 2, and a guard
  (LOADIN-TRUTH, `homeAgrees`) that Sam's Home card reads the time in Pat's message at both of Sam's Home views; the
  guard fails on the old lesson (6:00 PM). Shortcut named in the test: phone alerts go through the test's alert sender
  (as in change-gig), so the green note reads as on a band's phone.

**Chat lesson take-31 review (Dec 24): the app problems behind it.** Proof for each: `tutorial-chat.browser.test.mjs`
(plain mode; it starts from the lesson band, whose history is seeded: shortcut named in the test), plus the test named.
- [x] **CHAT-LIST-DAY.** The Chats list showed only the time of day of each chat's last message, so Eli's Tuesday
  "8:44 PM" read like a time still to come at Thursday 6:20 PM, and "06:44 PM" kept a leading zero. Who's misled: every
  member reading Chats, most of all a bandleader checking whether someone already answered. **Done:** js/oot-app.js
  (`_ootChatListWhen`): "6:20 PM" today, "Yesterday", the weekday within the last 6 days ("Tuesday"), else "Dec 3"
  ("Dec 3, 2025" in another year). A thread's date lines follow the same pattern (`_ootChatDayLabel`: "Today",
  "Yesterday", "Tuesday", else as sent, "Wed, Dec 2"), private bands only (the r968 build's own chat keeps its lines;
  chat.browser CL1 compares with it). Proof: Pat's Band Chat row reads "Yesterday", Eli's "Tuesday", Dana's and Sam's
  "Dec 3"; the thread's last date lines read Sunday, Tuesday, Yesterday, Today.
- [x] **UPDATE-GIG-DONE.** Update gig stayed on Pat's message after the gig was changed to match it, inviting a second,
  empty change. Who's misled: a bandleader (only leaders see the button). **Done:** js/oot-app.js
  (`_ootChatGigNeedsUpdate`): the button shows only while the gig the message names doesn't already read the message's
  time, and never again on a message a change was saved from (this session; after a reload the gig's value decides).
  Proof: the button is gone from Pat's message once the change is saved; gigchange.browser.test.mjs checks the same.
- [x] **NOTICE-ONCE.** The change sheet's preview (and the Needs my attention list) said one change twice: "Load-in
  changed: 6:00 PM → 5:30 PM", then "Load-in: 6:00 PM → 5:30 PM". Who's misled: a bandleader checking what the band will
  get, and each musician reading it. **Done:** js/oot-gig-change.js `bodyLines` drops a line that repeats the headline
  (two or more changes keep a line each); the preview shows "(public)" after the headline when its one line goes. The
  notices stored are unchanged. Proof: test/gig-change.unit.test.mjs GC1b; the lesson's preview has no second line;
  gigchange.browser and tutorial-changegig assert the single line.
- [x] **DM-SUB-FIT.** A direct message's header read "Private conversation · Harbor Street B…" (cut off at 412 px).
  **Done:** "Private · Harbor Street Band". Proof: the lesson asserts Sam's DM header line in full and not cut off.
- [x] **TIME-NOWRAP.** The "📌 Gig updated" card wrapped "→ 5:30 / PM". **Done:** on that card each time keeps its AM/PM
  (a non-breaking space when drawn; the message itself is unchanged). Proof: the lesson reads "6:00 PM → 5:30 PM" on the
  card with non-breaking spaces.

### Content audit of the lesson videos: app-side fixes (Dec 24)

The frame-by-frame content audit of the tutorial videos found screens that were wrong or unfinished in the app itself,
not only in the videos. Each fix below is the smallest change in the existing style. Proof for all of them, unless
named: `workspace-proof/browser/auditfix.browser.test.mjs` (AUDIT-FIX: Pat starts Harbor Street Band on a 412-px phone,
Sam joins it, then starts The Low Tide Trio), with pictures before and after, dark and light. Shortcuts it names:
setInputFiles for the photo pickers, page.evaluate to read the no-gig lines and measure each in the pill, and to switch
light mode for the pictures; the Calendar key's label is read with getAttribute.

- [x] **NOGIG-TRUE** (propose-rehearsal 112.25 s, second-band 107.75 s). The NO GIG pill on Home rotated "Your setlist is
  ready to play" for a band with no setlist, and "The drum kit is getting bored" (and "The calendar is wide open")
  wrapped to two lines in the half-width pill. Who sees it: every bandleader and musician of a band with no gig booked,
  on Home. **Done:** js/oot-app.js: each line has a condition where one is needed (OOT_NO_GIG_WHEN: "YOUR SETLIST IS
  READY" needs a setlist with songs; "THE CALENDAR IS OPEN" needs nothing at all coming up); the drum-kit line is gone (a
  trio may have no drummer), and every line is short enough for one line at 360 px and up. Proof: AUDIT-FIX reads the
  lines true for a new band (no setlist line; the calendar line) and measures every line in the pill at 412 and 360 px.
- [x] **ONB-BRANDED** (cancel-invite 54.04 s; remove-member, Choose a band). The canceled-invitation page and "Choose a
  band" were bare cards with no app logo, and the canceled page's button said "Continue" without saying where to.
  Who sees it: anyone opening a used, expired or canceled link; every musician in two bands, at each switch. **Done:**
  js/oot-app.js and css/oot-accounts.css: both carry the app's logo (its name from OOT_BRAND, never typed), like the
  sign-in pages; each band on Choose a band shows its own mark (its logo, else its initials, as on the band bar); the
  button reads "Sign in or create an account" (signed in: "Go to my bands", as before). Proof: AUDIT-FIX opens a canceled
  link on a new phone (logo alt = OOT_BRAND.name, the button's words) and Choose a band on Sam's phone (the app logo,
  Harbor Street's logo, the trio's initials).
- [x] **PICKER-PLATFORM** (profile-photo 14.41 s). "Tap Files, then ☰ at the top left, then Gallery. Dropbox shows with
  its blue icon." is how Chrome on Android picks a file, but it showed on iPhones and computers too. Who gets stuck: an
  iPhone user looking for "Files" and "☰". **Done:** js/oot-photo-choices.js: Android keeps those steps and the
  Files → ☰ hint; an iPhone reads "Tap Photo Library, or Choose File for iCloud Drive and Dropbox."; a computer "Pick
  one from your photos or files." (a touch screen on Linux, not a Chromebook, counts as Android, which keeps the lessons'
  emulated phones true). Proof: test/photo-choices.unit.test.mjs PC-U9 (each platform's words; the hint is Android-only);
  AUDIT-FIX checks the Android words on the phone.
- [x] **BAND-ID-SUPPORT** (band-look 21.17 s). "This band's ID: harbor-street-band-rvff" sat in monospace at the bottom of
  the band logo sheet. It's there because the bandleader reads it to name his band in a staging set-up (and tests read
  it); nobody else needs it. **Done:** js/oot-app.js: it's closed under "Support details" ("Band ID, if support asks for
  it: …"). Proof: AUDIT-FIX (not visible until Support details is opened); the eight tests that read the ID wait for it
  attached, not visible.
- [x] **GIG-DATE-WORDS** (build-setlist 29.84 s). The New setlist gig picker read "2026-12-19 · Pier Street Social · …";
  so did Link to gig and the Needs-a-setlist banner. **Done:** js/oot-gig-store.js takes the app's date words;
  js/oot-app.js passes them: "Sat, Dec 19 · Pier Street Social · Pier Street Hall". Proof: AUDIT-FIX (New setlist);
  gigs.browser.test.mjs GB1 and GL1 (Link to gig, the banner's title, and the comparison with the original app, which
  showed the ISO date).
- [x] **PAY-EXPENSES-LABEL** (settle-up 89.78 s, "Expenses: Expenses $150.00"). Already fixed before this audit (commit
  f4aec0f, js/oot-pay.js; proof in payshares.browser.test.mjs); the video frame predates it.
- [x] **HERO-COUNT-DASH**. Mates' header read "— 5 members" (and Setlists "— 2 setlists"); Songs reads "12 songs".
  **Done:** js/oot-app.js: "5 members", "2 setlists". Proof: AUDIT-FIX ("1 member"); upgrade.browser.test.mjs.
- [x] **CHAT-TIME-ZERO** (remove-member 113.53 s, chat 29.75 s). Chat messages and their share cards read "06:21 PM"
  (phones stamp messages with a 2-digit hour); everywhere else the app says "6:21 PM". **Done:** js/oot-chat-store.js
  reads a stored stamp without the leading zero (old messages too). The stamp a phone writes is unchanged, so the
  original app's messages stay as they were. Proof: test/chat-store.unit.test.mjs CS-TIME; AUDIT-FIX (every time on
  Harbor Street's thread).
- [x] **ANN-UNTIL-GIG**. "Show until: A week" was the default even when the announcement was about a gig nine days out,
  so it came down before the gig. Who gets stuck: the bandleader who posts "Black shirts Saturday" and doesn't open the
  menu. **Done:** js/oot-app.js: with a gig in the next two weeks, the default is "The day of <gig>, <date>" (it comes
  down the day after, as that option always did); a week, a date or no end are still offered. Proof: AUDIT-FIX (a gig 5
  days out is the default); tutorial-announcement.browser.test.mjs still picks the gig.
- [x] **REMINDER-AWAKE** (notifications 24.05 s, "next to Ed Brooks · Fri, Dec 11, 4:20 AM"). Automatic rehearsal
  reminders ran 24 h after proposing, then every 10 h, around the clock, so one landed at 4:20 AM; and "next to Ed Brooks"
  read like a place. **Done:** js/oot-asks.js: an automatic reminder (rehearsals and song suggestions) never goes out
  overnight: before 9 AM it waits until 9 AM, at 9 PM or later until 9 AM the next day, on the phone's own clock;
  functions/src/bandProposalReminderSweep.js keeps the same rule (parity test RH5). The line reads "Automatic reminders
  (24 h after proposing, then every 10 h, never overnight): next one goes to Ed Brooks · …", and a suggestion's "Next
  automatic reminder goes to …". Proof: test/suggestions.unit.test.mjs ASK-U9 (4:20 AM → 9 AM; 9 PM → next day; the
  6:20 PM proposal's chain), rehearsal.unit.test.mjs RH4/RH5; rehearsals.browser.test.mjs and
  tutorial-notifications.browser.test.mjs read the new line. *Still open:* the backend scheduler (not switched on) reads
  the server's clock zone; before it is, the band's own time zone has to be stored and used there. *(Done: BAND-TIMEZONE.)*
- [x] **BAND-TIMEZONE** (follows REMINDER-AWAKE). Waking hours were read on the clock of whichever phone or server ran the
  check, not the band's.
  - **Who got stuck:** a band in California with one bandmate in New York could be nudged at 3 AM. The backend scheduler,
    if it were switched on, runs in UTC and would nudge them at 1 AM.
  - **Who sends:** today the phones send these reminders. An open app's `sweep` writes them, and the push worker
    (`staging/push-worker`) only delivers what a phone wrote. The Cloud Function `bandProposalReminderSweep` isn't scheduled.
  - **Done:**
    - `bands/{b}.timeZone` (IANA) is stored from the creator's phone when a band is made (`js/oot-band-setup.js`).
    - A band made before this gets it from the first owner or admin to open the app (`js/oot-app.js _ootBandZoneSeen`).
    - `js/oot-asks.js awake` and `functions/src/bandProposalReminderSweep.js` use it for waking hours. The backend also
      uses it for "dates passed".
    - If the app is published before the rules, a band still starts without the zone, and the owner's next open fills it in.
  - **Rules (emulator only):** admins may fill in a missing zone, and only a zone-shaped name is accepted.
  - **Proof:**
    - ASK-U10 covers zones and daylight-saving changes, with every hour of two years in four zones.
    - RH5b checks that the app and the backend agree.
    - Rules test R14.16 covers both the new rules and the current production rules.
    - AUDIT-FIX: Sam's Los Angeles phone stores "America/Los_Angeles". Harbor Street Band's zone is removed by hand, and
      Pat's next open fills it in.
  - **Needs Rich's yes:** the production rules diff in [BAND-TIMEZONE.md](BAND-TIMEZONE.md).
- [x] **BAND-MARK-THE**. A band's initials mark read "TL" for "The Low Tide Trio", "MA" for "Mary and the Mavericks" and
  "TE" for "The Extraordinarily Long-Named…".
  - **Who got stuck:** every band whose name starts with "The" or has "and" in it. The wrong letters showed on the band
    bar, all six tab headers, Choose a band and the flyer's logo art until the band added a logo.
  - **Done:** `js/oot-band-flyer.js initials`, the one helper every band mark uses, skips a leading The/A/An and the small
    joining words (and, the, of, &, 'n). The marks are now LT, MM and EL, and "Out of Time" is OT. A one-word name keeps
    its word.
  - **Proof:**
    - brand-flyer.unit.test.mjs BF-U4;
    - AUDIT-FIX: Choose a band shows "LT";
    - multiband MB2 shows "EL";
    - onboarding shows "MM … OT".
- [x] **CHAT-LOGO-CROP**. In a band conversation, the round band logo in the header used "cover", so a wide logo was cut:
  "ALPHA" showed as "ALP".
  - **Who got stuck:** every band with a wide wordmark logo, in the band chat they open most.
  - **Done:** `js/oot-app.js` shows a band's logo the way the tab headers do: whole ("contain"), with navy behind it and
    3px inside the round frame. The group photo (Out of Time) still fills the circle.
  - **Proof:**
    - AUDIT-FIX checks the fit of the chat header logo against the Chat tab header logo;
    - before and after pictures at 412 px, dark and light, are in the scratchpad `polish/` folder (`chat-logo-*`).
- [x] **PROFILE-ONE-FACE** (second-band 222.75 s). In his second band Sam showed as initials with "+ Add your
  instrument" and an "Add a profile photo" card, though he has a photo and plays bass in Harbor Street. Why: each band's
  images are private to it (bands/{band}/media), and the member profile is per band. A person has one face, so the photo
  is meant to follow the account; the instrument is per band on purpose (a bassist in one band can sing in another; the
  Edit sheet says "Their account and other bands are unchanged"). **Done:** js/oot-app.js: opening Mates in a band where
  I have no photo copies mine from my other band (once per band on this phone; if it can't, the card asks as before), and
  a new photo I save goes to all my bands (not a guest's band: guests can't add images). My own card offers "+ Use Bass
  from Harbor Street Band?" (one tap sets it; Edit still changes it). Proof: AUDIT-FIX (Sam's photo shows in the trio with
  no card; the offer; one tap sets Bass).
- [x] **FB-CTX-TUCKED**. The feedback form showed a "Sent with your report" box with the build stamp and "Feedback is sent
  whether or not you take part in the beta study" to every tester. Both are there for honesty about what is sent (the
  build tells the team which version broke). **Done:** js/oot-app.js: the box is closed under "What's sent with your
  report" (one tap to check), and the beta-study sentence shows only in a band that is in the beta. Proof:
  feedback.browser.test.mjs (closed; build not visible; every line still sent and readable).
- [x] **SHARE-ONE-NAMED**. One rehearsal shared to band chat from its ⋮ read "Schedule · Dec 15, 2026 · 1 event".
  **Done:** js/oot-app.js: one event is named: "Rehearsal" (or its title), then "Tue, Dec 15 · 7:00 PM–9:00 PM", then
  where; email reads "<band> — rehearsal". Proof: AUDIT-FIX (the chat message).
- [x] **CAL-KEY-LABEL** (phone-calendar 41.25 s). The gold key in the Calendar header is the Calendar key (it opens the
  sheet titled "Calendar key" that explains the icons). Its spoken label now says so: "Calendar key: what the icons
  mean" (index.html). No visible caption was added (the look is frozen; a caption is a proposal for after beta).
  Proof: AUDIT-FIX reads the label.
- [x] **MEMBER-COLOR-DISTINCT** (chat lesson: Dana and Jo both blue). A joining musician's colour came from the clock
  (joinColor), so two bandmates could share one, and Chat and Mates read flatter than the live band, where every colour
  differs. Who sees it: every band with more than two members. A joiner can't read the roster before the join commits,
  but the rules already let a member change their own colour. **Done:** js/oot-band-setup.js: right after the join
  commits, the new member reads the roster and, if their colour is taken, takes the first colour in COLORS that no other
  active member uses (the clock's pick only when all 8 are taken). No rule change. Existing members keep their colours.
  Proof: test/band-workspace.rules.test.mjs R14.15: five musicians join one after another at the same moment (the
  clock alone would give them one colour) and the six members have six different colours; all 8 taken falls back to
  the clock.
- [x] **REOPEN-LAST-BAND** An account in two or more bands landed on "Choose a band" every time it reopened the app,
  one extra tap every day for anyone playing in two bands (and the lesson musicians in two bands). **Done:**
  `_ootOnbLoadBandsAndGo` opens the band last opened on this phone (`oot_last_band`) when the account is still in it;
  "Choose a band" shows only when there's no last band or it's no longer among the account's bands. The Switch pill and
  Home ⋮ → Switch band still open the chooser. Proof: browser/onboarding.browser.test.mjs OB4: Rich (in two bands)
  reopens into Mary's band (last opened), no chooser; Switch opens it; after picking Out of Time a reopen lands there;
  with a remembered band he's not in (SHORTCUT, named: set through page.evaluate) he gets "Choose a band".
- [ ] **ADDSONG-COPY** (add-song take-20 review, Dec 24; app copy, not fixed in the lesson). Four lines in Songs ⋮ → Add
  new song read wrong or unfinished on camera: (1) the Key box's "e.g. Am" placeholder sits in a box the lesson calls
  empty ("its box stays empty"), so a first-time viewer sees text where they're told there's none; (2) the lookup path
  carries the "Create one song manually" subtitle although the song is being looked up, not typed in by hand; (3) the
  search box's "e.g. Now The Plimsouls" placeholder reads as a run-on (song and artist with nothing between them);
  (4) the Found it panel's subtitle "filled in below · nothing is saved until you tap Save" starts lowercase, unlike the
  sheet's other sentences. Who gets stuck: every bandleader adding a song, and every viewer of the add-song lesson.
  Fix: placeholders that read as hints ("e.g. Am" only where a box is described as a hint, or a clearer empty state),
  the subtitle matched to the path ("Look a song up, or fill it in yourself"), "e.g. Now, The Plimsouls" or "e.g. Now –
  The Plimsouls", and "Filled in below. Nothing is saved until you tap Save." Wording needs the bandleader's yes (visible
  copy). Proof: a browser test opens Add new song, reads each placeholder and subtitle on both paths (lookup and manual)
  and the Found it subtitle, and pictures before and after, dark and light.

- [x] **GIG-OFFER** *(Rich, Dec 24, request 426)* A leader can ask the band "are you in?" about a venue's date before booking it. Built on the branch Dec 24; **the rules change waits for Rich's yes** (diff in [GIG-OFFER.md](GIG-OFFER.md) section 4).
  - **Who was stuck:** a leader with a venue's call ("Jan 15, Elks Lodge?") could only book it On hold or text the band outside the app; nobody could answer In or Out, and there was no tally.
  - **Built:** Calendar → a day → Gig offer, or Calendar ⋮ → Gig offer: venue, address, up to three dates, load-in / sound check / set time, answer by, the offered fee (leaders only, `gigOfferPrivate`), notes → Send to band. Members: Home "Gig offer — are you in?" with In · Maybe · Out (or Answer for each date); a dashed "?" on the Calendar date (never a gig's marker) and the day's note; banners for a new offer, a reminder and a decline. Leader: who's In / Maybe / Out and who hasn't answered, busy bandmates per date, the next automatic reminder, Nudge, Book it (the New gig form filled in, "From the gig offer"; its Add gig sends the usual New gig alert and closes the offer) and Decline (the band's Home says "Gig offer passed: …", once). Reminders on the shared OOT_ASKS schedule (policy `gigOffer`: 12 h, then a day later, at most two, 9 AM–9 PM band time, none after the answer-by day). The Assistant's "Gig offer" opens this form filled in and ends on Send to band.
  - **Proof:** `workspace-proof/browser/gigoffer.browser.test.mjs` GO1–GO2 (lesson band; Pat sends Jan 15 at the Elks Lodge, Sam In and Eli Out on their phones, Jo's automatic reminder the next morning, once, Pat books it and Sam's, Eli's and Jo's phones show the gig, no fee on any member's screen; the assistant path writes nothing before Send to band; two dates; decline), `test/gig-offer.rules.test.mjs` GO-R1–GO-R5 (10/10), `test/gig-offer.unit.test.mjs` GO-U1–GO-U7, `browser/assist-ai.browser.test.mjs` AI1 (the worker's "Gig offer" fills this form). Shortcuts named in each header (seeded history, the adjustable clock, OOT_ASSIST.open through page.evaluate in GO2). Pictures: `docs/audit/2026-11-29-app-audit/samples/gig-offer/` (412 px, dark and light, beside the rehearsal proposal form).
- [x] **GIG-OFFER-PUSH** *(found Dec 24 building GIG-OFFER; built Dec 25)* Offers and their reminders didn't reach a phone that's closed. Who was stuck: a bandmate who doesn't open the app saw the offer only next time they did. Fix: worker kind `offer-posted` (the leader who sent it, within 15 minutes, to each bandmate it asks who hasn't answered; never a guest or the sender; words from the offer, never money; opens `?open=gigoffer&band=…&offer=…`, the answer sheet if they still owe one) and offer reminders in the worker's `reminder` kind (automatic 12 h / 1 day, at most two, and Nudge; skipped once they answer or the offer is declined, booked or deleted). A Direct alert: My notifications, quiet hours and On stage apply. Decline and Delete send none. Proof: push-worker PW21–PW23; browser GOD1 (the alert to Sam, Eli, Jo and Dana, Jo's tap opens her answer sheet, Dana's reminder the next morning, nothing for Delete). **Goes live with the publish that turns the live alert relay on** (93d32cd).
- [x] **GIG-OFFER-DELETE** *(Rich, Dec 25, request 441: "the gig proposal needs a Delete option, not just decline")* Who was stuck: a bandleader who sent an offer by mistake, twice, or with wrong details could only Decline it, which tells the band it passed and leaves it in the history. Fix: **Delete gig offer** in the offer's sheet for owners and admins (open, declined, expired and booked offers), under Book it / Decline rather than beside Decline (two red choices a thumb apart invite the wrong tap); the app's destructive question "Delete this gig offer? … It disappears for everyone in the band, with its answers. This can't be undone." with "N bandmates have answered it." for an open offer and "The gig on … stays on the Calendar. Only this offer is deleted." for a booked one (the gig is never touched); Delete / Keep it. One transaction deletes the offer (its answers are on it), its fee record and writes "deleted the gig offer …" to Band activity. Every phone drops it from Home, the Calendar month and an open Calendar day live; an open offer or answer sheet on a bandmate's phone closes with "This gig offer was deleted."; no more reminders (the rules refuse a reminder for a missing offer, and the sweep reads only offers that exist); no phone alert. Musicians never see Delete. **No rules change** (delete was already leaders-only for both records; reminders already sent stay, the outbox is never rewritten, and nothing shows them). Proof: browser GOD1 (two answers, Keep it then Delete, Pat's / Sam's / Eli's / Jo's phones live, no alert, reminders stop), GOD2 (a declined offer), GOD3 (booked: the gig stays); unit GO-U8; rules GO-R5.3 (a member or guest can't delete an open, declined or booked offer or its fee record).
- [x] **DECLINE-FEEDBACK** *(Rich, Dec 25: "when i tapped decline, there's no confirmation...nothing changed on the page...did it process...i should know"; then "i did see a green banner (too high on the screen)")* Cause: the decline did save (live rules match: the toast only shows after the write succeeds, and the emulator with the live rules passes), but its toast sits at the top of the screen whenever a sheet is open (TR-TOAST-COVER), far from the Decline button he'd just tapped, and the confirm was the generic one. Fix: Decline asks in the sheet ("Decline this gig offer?", "The band is told you passed, and reminders stop.", an optional note, Decline offer / Keep it); on success the toast "Gig offer declined · the band was told" and the sheet itself redraws as Declined with no Book it or Decline and a green "✓ Gig offer declined · the band was told" line where the buttons were; on failure a red toast and the buttons come back. Book it already changes the page (the New gig form closes, "Booked. …", Home drops the offer); Delete closes the sheet with its own toast. Proof: browser GOD2 (the exact path: Home → the offer → Decline; the line is on screen; Home drops it on Pat's and Sam's phones), GO2, GOD3.
- [x] **DECLINE-SEEN** *(Rich, Dec 25: "the gig offer is still on the home screen")* Home kept a "Gig offer passed: … OK" card on bandmates' phones until they tapped OK, which reads as the offer still being there. Fix: Home shows only offers still asking the band (open, a date ahead); a declined, booked, expired or deleted one leaves every Home at once. A bandmate with the app open still gets the "Gig offer passed" banner. Proof: GOD2 and GO2 (Pat's and Sam's Home, and after a reload). If Rich still sees it on his own phone after this ships, the cause is the saved copy of the old app (OFFLINE): a reopen picks up the new version.
- [x] **GIG-OFFER-DELETE-SENDER** *(Rich, Dec 25, request 441: "anyone can submit a gig offer, whoever submitted, should be able to delete. the admin always have full acccess.")* Who was stuck: an admin who sent an offer and was later set back to Musician could no longer delete their own offer. Today **only owners and admins can send a gig offer** (rules create is owner/admin; the form opens for leaders only; a musician's assistant offers "Suggest a gig", which posts the idea in Band chat), so "anyone can submit" isn't true yet; widening who can send is a separate decision for Rich, not built. *(Superseded Dec 25 by GIG-OFFER-ANY-MEMBER: any bandmate sends now.)* Fix: Delete gig offer shows for owners and admins (full access, as before) and for the offer's sender whatever their role now; nobody else sees it, a guest never. Store `canDelete`; rules: delete of the offer and of its fee record (gigOfferPrivate) also allowed to an **active** bandmate whose memberId is the offer's `createdBy`. `createdBy` can't be forged (create requires your own memberId, and only leaders create) or changed (no update may touch it); a former member keeps no right. A booked offer's gig stays. **Live database permission change: needs Rich's Approve at the next publish's live-rules step.** Proof: rules GO-R5.4 (the sender, now a musician, deletes the offer and fee record in one transaction with the activity line, and a booked one; another musician and a guest can't; a forged or changed `createdBy` is refused; a former member can't; an admin still can); unit GO-U8 (sender, other member, guest); browser GOD4 (Pat makes Sam an admin in Mates ⋮ → Roles, Sam sends an offer, Pat sets Sam back to Musician; Eli sees no Delete, Pat does; Sam deletes it with the same question; Band activity names Sam; gone from Pat's Home). No shortcuts in GOD4 beyond the lesson band's seeded roster and clock (named in the file).
- [x] **GIG-OFFER-LIST-NUDGE-TAP** *(found Dec 25 building GIG-OFFER-DELETE-SENDER; decided overnight by the coordinator under Rich's delegation: "a tap meant to open an offer must never send phone reminders")* Who was stuck: a bandleader opening an offer from Calendar ⋮ → Gig offers to Book, Decline or Delete it: **Nudge N bandmates** sat in the middle of the list card, so a tap at its centre sent phone reminders to the band at once, with no question. Fix: list cards carry no buttons (counts stay as text) and the whole card opens the offer (a button for screen readers and the keyboard too); Nudge is only in the offer's own sheet and asks first: "Send a reminder to N bandmates?", their names, "They each get a phone alert asking them to answer this gig offer.", **Send reminder** / **Not now**. The list's look otherwise unchanged. Pictures: samples/gig-offer-list-tap (before / after, dark and light). Proof: browser GOD5 (a tap at the card's centre opens the sheet, and no alert and no reminder record is written; the card has no buttons; Nudge asks; Not now sends nothing; Send reminder alerts only Eli, Jo and Dana, who hadn't answered).
- [x] **GIG-OFFER-ANY-MEMBER** *(Rich, Dec 25, request 442: "Any band member can send a gig proposal or gig offer.")* Who was stuck: a musician who got a call from a venue had no way to ask the band; the Calendar showed them no Gig offer and the Assistant turned it into a Band chat message for the bandleader. ("Gig proposal" is Rich's name for the gig offer; no separate feature exists.) Fix: Gig offer in "What kind of event?", Calendar ⋮, Gig offers → + New gig offer and the Assistant for every active owner, admin or musician (never a guest). A musician's form has no fee field (the fee stays owners' and admins'; the store drops one too), its help says "nothing is booked until the bandleader books it", and after sending their Home follows who's in ("Everyone has answered. The bandleader books it or declines."). Answer sheet and toast say "the bandleader" books it when the sender isn't a leader. Book it, Decline and Nudge stay leaders'; the sender may delete (GIG-OFFER-DELETE-SENDER). Rules: gigOffers create widened to `member` (own `createdBy`, the same shape checks); gigOfferPrivate unchanged. Alert relay: "offer-posted" accepted from a musician (not a guest), "From Eli". Assistant: gigOffer open to musicians; a musician's offer carries no fee. **Needs at the next publish: Rich's Approve of the live rules, and redeploys of staging/push-worker and the Assistant worker** (until then a musician's offer gets no lock-screen alert and the Assistant still offers "Suggest a gig"). Proof: rules GO-R6.1 (a musician sends with the activity line; bandmates read and answer it), GO-R6.2 (not in another's name, not answered for others, no money, no fee record), GO-R6.3 (guest, former, pending, other band, signed out refused), GO-R6.4 (the musician sender deletes; another musician can't; leaders can; a musician can't decline); unit GO-U7; push-worker PW21b; assist schema and worker tests; browser GOD6 (Eli, who joined by invitation as a musician, sends from the Calendar; the alert reaches Pat, Sam, Jo and Dana "From Eli"; Jo answers and is told the bandleader books it; Pat's alert opens it and he has Book it, Decline and Delete; Eli's Home follows it; Eli deletes it). Shortcuts in GOD6: the lesson band's seeded history and clock, the alert stand-in, and one read of Eli's role from his page (all named in the file). Pictures: samples/gig-offer-any-member.
- [ ] **GIG-OFFER-ASSIST-SUGGEST** *(found Dec 25 building GIG-OFFER-ANY-MEMBER)* Who gets stuck: a musician who tells the Assistant "book us at the Blue Moon Saloon Saturday" still gets "Only the bandleader can book gigs. Suggest it to the band instead?", which posts a "Gig idea … Are we in?" chat message: now a weaker repeat of a gig offer (no In / Maybe / Out, no reminders, nothing on the Calendar). Proposal: offer "Send it as a gig offer" (the filled-in Gig offer form) in place of the chat suggestion. Changes a tested Assistant path (AI browser test, assist worker), so it waits for Rich's yes. Proven by: assist-ai musician step opens the Gig offer form filled in; nothing in Band chat.
- [ ] **GIG-OFFER-SENDER-NUDGE** *(found Dec 25 building GIG-OFFER-ANY-MEMBER)* Who gets stuck: a musician who sent an offer sees who hasn't answered but can't Nudge them (Nudge, a manual reminder, is leaders-only in the app and in the rules for `reminders`). Automatic reminders still go out. Widening it is a database permission change: Rich to say. Proven by: rules (a musician sender writes a manual reminder for their own offer only), browser (Nudge on the sender's sheet).
- [ ] **TOAST-NEAR-ACTION** *(found Dec 25 building DECLINE-FEEDBACK)* While any sheet is open, every toast sits at the top of the screen (TR-TOAST-COVER), away from the button just tapped at the bottom; Rich missed the Decline one. Who gets stuck: anyone acting in a sheet that stays open after the action (rehearsal Cancel / Confirm, Nudge, Pay edits) who looks for a sign it worked. The gig-offer sheets now also change the page itself (DECLINE-FEEDBACK); the toast position is app-wide, so changing it is a visual proposal for Rich (pictures first). Proof: a browser sweep of each sheet action asserting a visible change in the sheet, not only a toast.
- [ ] **GIG-OFFER-NOTICES** *(found Dec 24)* A sent or declined offer isn't in the Notifications list (only a banner and the Home card). Who gets stuck: a bandmate who dismissed the banner and later wonders what it was. Fix: list offers in the notices sheet. Proof: a browser story opening Notifications after an offer.

**Book-gig and publish-setlist take-4 review (Dec 24): a gap found on the way.**
- [ ] **PIER-NOTES-SOURCE.** Book a gig now types every field the later lessons show for Pier Street Social (venue, 200 Pier
  Road, Harbor City, load-in 6:00 PM, sound check 6:30 PM, set time 8:00 PM; tutorial-bookgig asserts them against
  lesson-band.mjs PIER). But the next lesson in Help, Change or cancel a gig, also shows and names a booking contact
  (Jordan Vale) and notes ("Use the side door on Pier Road") that no lesson adds on camera. Who's lost: a viewer watching
  the lessons in Help order, who sees details appear between the two videos. *Fix:* add them in one lesson where a leader
  would (Book a gig would grow by two lines, so a short "Add the booking contact and notes" line there, or a fill-in in
  Change or cancel a gig). *Proof:* book-gig's stored gig equals PIER field by field, contact and notes included.

- [x] **PAY-PRIVATE** *(Rich, Dec 24: "Members should only see their own pay")* Every musician could see the band's whole money picture.
  - **Who was exposed:** every "member" in a band. Guests could not read pay.
    - The Pay header showed the **Band total**.
    - Each payout's sheet showed the **gross, the expenses (with labels), the split, and every bandmate's and sub's amount** and whether they were paid.
    - The Pay log showed each payout's **net**, and Share Pay log gave all of it as text or CSV.
    - Calendar → Past gigs showed each gig's **net**.
    - The gig debrief's **PAYMENT NOTES** ("$600 cash from Joe…") were shown to everyone.
    - The **database** let any member read the whole pay log directly, whatever the screens showed.
  - **Fixed (built and tested locally; NOT live):**
    - The pay log is owners' and admins' only. Each person reads only their own part of each payout (`payShares`) and the entries made out to them.
    - Payment notes moved to the leaders-only `debriefPay`.
    - A musician's Pay shows "This year", "Your cut", their own pay per gig, their own line on a payout, their balance, their report and their own Share Pay log.
    - Leaders' screens are unchanged.
    - Design, rules diff, migration and decisions: [PAY-PRIVATE.md](PAY-PRIVATE.md).
  - **Proof:**
    - rules R9.8 and R9.9 (`band-workspace.rules.test.mjs`): a member reading the payout, a bandmate's part or a bandmate's payment is denied; reading their own is allowed; leaders read all;
    - unit tests PP1–PP3 (`pay-ledger.unit.test.mjs`): a musician's own view gives the leader's numbers, and a part holds nothing else;
    - migration PPM1–PPM3 (`pay-private.emulator.test.mjs`): local only, dry run, apply, idempotent, rollback;
    - browser PP-B1 (`payprivate.browser.test.mjs`): a new band from sign-up. Sam's and Eli's phones each show only their own pay, never the gross or a bandmate's amount (checked every frame), and a direct read of the payout is refused;
    - `payshares` and `pay-contacts` are updated.
  - **Needs Rich's yes:** the production rules change (publish the app first), and moving a live band's data. A leader's first open does it, or the tool's live version, which is not built.
  - **Follow-ups:**
    - [x] The r968 switch-over copied payment notes into `gigdebriefs` and wrote no parts until Rich first opened the app. Fixed Dec 24: the copy writes the notes to `debriefPay` and each musician's lines to `payShares`; the back-port merges a changed note back into r968's debrief (MAP-U8, SW1; emulator only).
    - [x] Guests see their own pay: SUB-OWN-PAY.
    - `production/firestore.r968-closed.rules` needs regenerating at publish (`node production/build-rules.mjs`; SW-U3 fails until then, by design).
  - **Lessons to re-film** (a musician's Pay now looks different):
    - **Getting paid (pay-me):** Sam's log, payout and header;
    - **Settle up:** Sam's payout sheet shows only his line;
    - **Pay:** if it shows Sam's phone.
    - Also check **pay-reports** and **reimburse**.

- [x] **PHOTOS-PRIVATE** *(the bandleader, Dec 24: "level 1", from now on only, free, no history rewrite)* Pictures of the band's real members (and the band's poster art that paints them) were public files in this repository.
  - **Who was exposed:** real members' portraits and group pictures: anyone could open the 20 Home photos, 15 group pictures, the band chat picture and six member portraits at the site's address or on GitHub. Copies were in 30 audit screenshots and the staging app icon. (Not real people, left as they are: `contacts-portrait.webp`, brand art, test fixtures, tutorial cast.)
  - **Fixed (built and tested locally; NOT live until the next publish):**
    - The 42 files are removed from the repository (`git rm`); none was in `staging/dist` or a production copy. The 30 screenshots are replaced by a "Picture removed" card; the staging icon is now GigLine with a STAGING banner.
    - The pictures live in the band's private images (`bands/{b}/media` + `mediaData`, active members only) and, as the tools' source, in `~/oot-private/band-images` on the bandleader's PC.
    - The app: a band no longer downloads a bundled picture behind its Home photo; Share band image shares the band's own photo; the bundled picture lists are empty (initials or the logo without a band).
    - Tool `workspace-proof/migration/band-images-private.mjs` (local only; dry run, fingerprinted apply with undo file, rollback, idempotent) adds the 41 the band lacks to its private images, so they stay choosable in Home ⋮ → Change band photo → Choose from band images.
    - The switch-over tools read Home photo 9 and the portraits from the private folder. Tests use fictional stand-ins of the same names and sizes.
    - `.gitignore` stops root pictures of real people being added (busy-*, lesson-band-*, the cast references, band*, capitalised root pictures). `publish-live.mjs` refuses a built copy carrying one of the 42.
    - Rules: no change needed (the live rules already keep `media`/`mediaData` to active members).
    - Steps, live order and decisions: [PHOTOS-PRIVATE.md](PHOTOS-PRIVATE.md).
  - **Proof:** rules R15.3b (`band-workspace.rules.test.mjs`): a bandmate reads the copied pictures; another band, a removed member and a signed-out visitor can't read or list them. Unit PP1–PP5 (`photos-private.unit.test.mjs`): none tracked, nothing loads them, stand-in sizes, `.gitignore`, the publish check. Emulator BIP1–BIP4 (`band-images-private.emulator.test.mjs`): fictional band Lantern Street with stand-ins; dry run writes nothing, apply adds 41 (each part under 1 MB), links one portrait, rerun empty, rollback exact. Browser `homephoto`/`profilephoto`/`portraitview`/`migration` re-run.
  - **Needs the bandleader:** the next publish (the live site serves the old files until then); whether to make the repository private or rewrite history (the files stay in Git history); putting the pictures and Flyer 05 into the live band at the publish: `band-images-live.mjs` (built Dec 24; his PC, his own keys, dry run → fingerprinted apply with typed confirmation and undo file → rollback that keeps pictures in use; only adds, never changes or deletes; proven on the emulator, BIL1–BIL3; steps in PHOTOS-PRIVATE.md §5).
  - **Poster art (second step, Dec 24, "make the pictures private"):** the 33 pieces of flyer art that paint the members (Flyer 05, the 30 original templates, the disco square) are out of the repository too, kept as the band's private poster art (kind `poster`, so photo choosers don't list them). The flyer editor offers Flyer 05 to Out of Time's band only, from its private copy, once the band has it; other bands' lists are unchanged. The original templates are retired in `flyer-template-manifest.js`; 15 flyer screenshots are replaced. Proof: PP1–PP2 (75 files), BIP1–BIP3 (poster art copied, kind and size), ootart OA1 (no art until the band has it privately; thumbnail and art from the private copy; another band denied; no public poster requested). Live: Flyer 05 comes back with `band-images-live.mjs` at the publish (his yes); offering the 30 original templates as poster art is a proposal.
  - **Adjacent (BAND-IMAGES-NO-HOME):** Home ⋮ → Change band photo offers "Choose from band images" only when the band already has a Home photo. Who gets stuck: a bandleader whose band has pictures (copied in by the tool, or flyer artwork) but no Home photo yet: they must upload one first. The live band already has its Home photo from the switch-over, so it is not stuck. Fix when proven: offer the chooser in the no-photo sheet too; proof: photosprivate browser test picks a band picture with no Home photo first.
  - **Adjacent:** the original app's code still names the members in full (name picker list, instrument overrides) and the migration and upgrade screenshots show full names. Who's exposed: the same members, by name. Fix when proven: those lists emptied or moved to the band's data, and a grep test.

- [x] **PAY-TERMS** *(Rich, Dec 24, requests 425 / 427 / 428: "when you set up a gig and you negotiate a price or payment terms that needs to be captured in the gig detail… the pay tab knows that there's a gig to be paid out")* A bandleader had nowhere to keep what a venue agreed to pay, so a deposit or a late payment lived in their head.
  - **Who got stuck:** a leader on the phone with a venue (no fee, deposit or "paid night of" field); the same leader a week after the gig (nothing said the venue hadn't paid); a player who wanted to know their pay before the gig (only the whole band's money, or nothing).
  - **Built (phase 1, the gig side; locally tested, NOT live):**
    - Edit gig and New gig: **Payment · private** under Booking, leaders only, collapsed to "+ Add payment terms" when empty: fee (Flat · Each · Door % · No fee · TBD), collects, deposit (amount, due, ✓ Received), balance (Night of · Net N · Check mailed · Other), how (Cash · Check · Venmo · Zelle · Invoice · Other), Payment notes, and its own row "Show each player their own pay" with an amount per player.
    - Gig details (leaders): a **Payment** card with a worked-out pill (TBD · Agreed · Deposit in · Waiting on venue · Overdue · Received · Paid out), a summary, **Mark payment received** (part payments allowed; everything in sets the booking to Paid) and Edit.
    - Gig details (a player): **Your pay · $180 · paid night of**, only when the leader turned it on; never the fee or anyone else's.
    - Home → Needs my attention (leaders): "<venue> hasn't paid — $700, due <date>" and "Deposit due from <venue>". In-app only (Spark has no scheduled pushes).
    - Cancel gig with a deposit in asks Kept / Refunded / Cancellation fee; Delete gig with money received offers Cancel gig instead; date moves keep the terms; a multi-date New gig copies them.
    - Stored in `gigPrivate/{gigId}.terms` (through `_ootGigDetailsGuard`, never on `gigdetails`) and `gigPay/{gigId}_{memberId}` (that player and leaders only). Design and the rules diff: [PAY-TERMS.md](PAY-TERMS.md).
  - **Proof:**
    - unit PT-U1–PT-U9 (`pay-terms.unit.test.mjs`): due dates in four time zones, across the new year, daylight saving and a leap day; every pill; part sums; normalize against the rules' keys; player lines; Needs my attention; the Split gig pay pre-fill;
    - rules H7.1–H7.3 (`rules-hardening.rules.test.mjs`): members and subs can't read or write terms, terms can't go on `gigdetails`, bad shapes are refused, a player reads only their own line;
    - browser PAYTERMS1 (`payterms.browser.test.mjs`): Lantern Row from sign-up, no seeded pay. Pat books The Anchor ($900 flat, $200 deposit, night of, Sam $180, Eli $240); Sam's and Eli's phones show only their own line and never the fee (checked every frame); deposit in; two days after the gig (shortcut: the phone's clock is moved) Home says "The Anchor hasn't paid — $700"; Mark received → Received and Paid. Pictures: dark and light, 412 px.
    - browser PAYTERMS2 (same file): two dates in one New gig each get the terms and Sam's line; moving a date keeps them; Delete with $100 received offers Cancel gig instead; Cancel asks about the deposit (Refunded is kept); deleting the other date removes its terms and Sam's line; no `gigdetails` record ever holds `terms` (read with the emulator's rules off).
    - Phase 2 (built Dec 24, after PAY-PRIVATE landed): Pay → **To collect** (leaders), named apart from Who's owed (money the band owes its players). Gigs up to today with terms, not canceled and no payout logged for that gig id: Overdue / Waiting on venue → Mark received; everything in → Ready · Received → **Split gig pay ›**, the existing form with the gig, venue and gross filled in ("✓ From the gig's payment terms · $900 received"). Logged → it leaves the list. PAYTERMS1 steps 5b and 7 prove it, and that Sam's Pay has no To collect.
    - Done Dec 24 (leftovers): the gig page from Home's gig pill shows leaders the same Payment card (pill, Mark payment received, Edit) and players only "Your pay"; Split gig pay for a gig whose pay is logged asks "Pay for The Anchor is already logged" — Open it (shows that payout, logs nothing) / Log another; the To collect card says "Money received shows in the Pay log once you split it." (no data change: received money stays with the terms until split). Proof: PAYTERMS1 steps 2b, 3b, 7 and 8.
  - **Needs Rich's yes:** the production rules change in PAY-TERMS.md §4 (with the next publish).
  - **Still open:**
    - `production/firestore.r968-closed.rules` needs regenerating at publish (`node production/build-rules.mjs`).
- [x] **PAY-OPEN-SETTING** *(Rich, Dec 24, request 433: "payment term visibility should be a selection… in my band… every member is a full member that gets to see everything… other bands may be more hierarchical… this should be a toggle option"; and "I don't care how new bands start, you can decide, but users need to know")* After PAY-PRIVATE every band was private, so a band that shares everything (Out of Time) had no way to keep sharing.
  - **Who got stuck:** a bandleader whose band shares its money (their musicians lost the gig fee, the Pay log and the payouts overnight); a musician in that band (no way to see what the gig paid); an owner who never learned the choice exists.
  - **Built (locally tested, NOT live):**
    - One band setting **Who sees the band's money** (`bands/{b}.payOpen`): *Each person sees their own pay* (new bands) or *Bandmates see the band's money* (every musician reads the gig payment terms, every own-pay line, the whole Pay log, every payout and the debrief payment notes; read only). Subs see only their own pay and the booking contact stays with leaders either way. Owners and admins change it, in Pay ⋮ or Mates ⋮, with a confirm; the band gets a week's Home notice. Every phone follows at once, no reload.
    - Told and shown: Create my band has the choice (off) and where to change it later; an existing band's owner gets a one-time Home card (Choose who sees it · Got it); New / Edit gig's Payment says "Bandmates can't see this · Change" or "Every bandmate sees this · Change"; Pay says the state under its header (leaders with Change; musicians "…Your bandleader can change this."); Help → Pay → **Who sees the band's money** (Show me, voiced).
    - Payment terms moved to their own record `gigTerms/{gigId}` (out of `gigPrivate`, so the booking contact stays private); a leader's app moves older ones on open. Out of Time is turned on by `map-r968.mjs` at the switch-over, or `pay-private.mjs --pay-open`.
    - Design, wording and the rules diff: [PAY-PRIVATE.md](PAY-PRIVATE.md) §7.
  - **Proof:** rules R28.1–R28.4 and H7.1–H7.2; unit U-GUEST and MAP-U8; emulator PPM4 and SW1; browser PAYOPEN1 (`payopen.browser.test.mjs`): Lantern Row from sign-up; Pat books The Anchor ($600, cash notes) and logs it (Rosa, a sub, $150); off: Sam sees $225 only and no Payment card; Pat turns it on: Sam's open gig page gains the card and his Pay the band total, the whole payout; off again: his own line only; Rosa sees only her $150 throughout (checked every frame); the owner's one-time card; Help. Shots (412 px, dark and light): `samples/pay-open/`.
  - **Needs Rich's yes:** the rules change (PAY-PRIVATE.md §7.1) and turning Out of Time on (§7.2), with the next publish.
  - **Still open:**
    - Offered fees on a gig offer (`gigOfferPrivate`) stay leaders-only even when the money is open. Who gets stuck: a musician in an open band answering In / Maybe / Out without the fee. Fix: read it with `payOpenToMe`; proof: a rules case and GIGOFFER1 with the band open.
    - The band notice is in-app only (no phone push). Proof of a fix: a push to each musician's phone when it changes.
    - Lesson idea: **Who sees the band's money** (filmed, for leaders): Pay ⋮ → the setting → the confirm, then a musician's phone before and after. The Show me exists; the filmed lesson doesn't.
    - Lessons whose pay screens changed (re-check frames at the next film pass): Pay, pay-me, settle-up, pay-reports, reimburse (the line under Pay's header); book-gig and change-gig (the Payment section's new line and body hint).

### App polish seen on camera (lesson frame reviews, Dec 24)

Proof runs: the browser tests named, local emulators, fictional bands. Shortcuts are named in each test.
- [x] **MENU-DIM-FLASH** (publish-setlist frame review): Setlist actions → Publish for the gig showed the page
  full-bright, undimmed, for ~8 frames between the menu and the sheet (the same gap as MENU-SHEET-GAP and
  IMPORT-LIST-FLASH). Who saw it: every bandleader publishing a setlist, and every lesson filming one. **Done:** one shared
  path for every ⋮ menu item, `_ootMenuGo` in js/oot-app.js (Calendar, All events, Setlists, a setlist's actions, Songs,
  Pay, Mates' band menu, a member's photo menu, Chat): the menu stays up, no longer tappable, while the item's action
  runs, and goes in the first frame after it is done: at once for a sheet that opens straight away, once its promise
  settles for one that loads first (Publish for the gig, Stage mode and Stage setlist now return theirs), or as soon as a
  note shows (at most 1.5 s). MENU-SHEET-GAP's "still closing first" items are covered by it. Proof:
  setlist-publish.browser.test.mjs logs every frame from the tap on Publish for the gig: no frame with neither the menu,
  the sheet nor its note.
- [x] **NOTICE-OPENED-WORDS** (publish-setlist frame review): Needs my attention said "From Pat Rivera · not opened yet"
  while the musician was looking at it. These are the viewer's own notices, so the opened / not opened words are gone
  from the list (the sender still sees who opened it on the gig). Who was misled: every musician reading a notice.
  Proof: eventcancel.browser.test.mjs reads the row as "… From Rory Lane Open the gig in Night Ferry".
- [x] **SETLIST-SUB-CUT** (stage-setlist frame review): the open setlist's gig line read "Pier Street Social · Pier Street
  Hall · Har…". It may now take two lines, split evenly, with each short part ("Harbor City", "Sat, Dec 19") kept whole;
  a gig named after its venue no longer repeats the venue (js/oot-gig-store.js `linkedLabel`). Proof:
  test/gig-store.unit.test.mjs G5; setlistname.browser.test.mjs (the gig line whole, on at most two lines).
- [x] **COPY-POLISH-DEC24**: Stage setlist's menu line "Print or phone version, with its version on every page" →
  "Print or phone copy; every page says which version it is". The event chooser's Personal line "Only you see it — share
  just "busy" with a band if you like" contradicted sharing being on by default (SHARE_BY_DEFAULT) → "Only you see what
  it is. Bandmates see you're busy." The gig name example "e.g. Trip, Venice Beach Festival" → "e.g. Friday at The
  Anchor". Checked by grep; no test reads these lines.
- [ ] **TODAY-GOLD-RING** (question from the review, no change made): today's tile on the Month grid has a gold ring and
  gold disc. It doesn't compete with the selected day: selection is blue (#4a9eff dark, #1a56b0 light); only today
  itself, when selected, keeps gold. A gig day has a faint gold edge and a gold bar, distinct from today's solid ring.
  Left as it is; a quieter today (a gold dot or underline) is the bandleader's call if wanted.
- [x] **SETLIST-DRAG-SCROLL**: dragging a setlist row didn't scroll the list, so with 13 rows on an 850-px phone a leader
  couldn't drag the last song to the top (real bands have 20+). **Done:** `_ootDragScroller` in js/oot-app.js: while a
  row is dragged, by finger or mouse, holding it near the top or bottom of the list's scroll area scrolls it smoothly,
  faster the closer to the edge, only toward where the row is heading. Proof: dragscroll.browser.test.mjs (14 songs at
  412×860: the last song dragged to first place by finger, then by mouse, the list scrolling itself to the top).
- [x] **GIG-CHANGE-SOUNDCHECK**: the Change the gig sheet has no sound-check field, though a gig has one (Edit gig).
  Who gets stuck: a bandleader whose venue moves the sound check: they must edit the gig instead, so the band gets no
  change notice and no Got it for it. **Done Dec 24** (js/oot-app.js _ootOpenGigChange): a "Sound check · musicians only,
  never printed" box between Load-in and Show time, read the same way (6 → 6:00 PM); the preview, notice and Got it use
  the gig-change wording already there ("Sound check: 6:00 PM", or "Sound check changed: … → …"); private, so no flyer
  review. Proof: gigchange.browser.test.mjs GC2 step 3b (box order and label, 6 → 6:00 PM, preview without "(public)",
  the musician's Home notice, the saved gig).
- [x] **FILL-DETAILS-TRUTH** (lesson move, Dec 24): Find missing details said "Every song has its details" while Key and
  Lead vocal were still empty: it checks only artist, length, BPM and lyrics page. Who was stuck: a bandleader trusting
  the line and leaving keys blank, then a member finding no key at the gig. **Done**: Songs ⋮ and What's left to add say
  "Every song has its artist, length, BPM and lyrics page."; the all-done note under it says "Key and lead vocal are up
  to you: add them on a song when the band settles them." Proof: tutorial-filldetails.browser.test.mjs (headline and
  note); the fill-details lesson's narration ("every song has its details") needs the new words.
- [x] **PROPOSAL-LIGHT-CONTRAST** (live-app bug): in light mode the rehearsal card on Proposal status stayed a
  see-through dark purple and its Nudge, Vote / Change vote and Confirm rehearsal buttons took navy ink on it, almost
  unreadable; on the Vote sheet an unchosen gold Maybe was faint on its grey row. **Done** (css/oot-menu-consistency.css;
  aria-pressed on the answers): in light mode the card has the dark-mode look with white button ink; the vote rows are
  white and unchosen answers take deeper inks of their colours. Dark mode unchanged. Who was stuck: every member using
  light mode to vote or confirm a rehearsal. Proof: proposal-ink.browser.test.mjs PROPOSAL-LIGHT-CONTRAST, dark and light:
  every text and button on Proposal status (Pat's and Sam's, before and after voting) and the Vote sheet reads at 4.5:1
  or better in light mode (dark, unchanged, is held at 3:1 and its lower readings are logged), measured against the
  paint behind the text with the text hidden. Light also gives the Vote sheet's "Answer every date…" line a readable ink.
  Pictures: scratchpad/polish/plc-{before,after}/.
- [x] **PROPOSAL-DARK-INK** (found by the PROPOSAL-LIGHT-CONTRAST check, Dec 24): in dark mode the Vote sheet's "Answer
  every date…" line (#8aa8d6 on the blue sheet, 3.75:1) and an unchosen "Can't" (#ff4757 on its row, 3.45:1) were under
  4.5:1. Who was stuck: a member with low vision voting at night in dark mode. **Done Dec 24** (the coordinator's yes, on
  the bandleader's standing authority; css/oot-menu-consistency.css): the same hues, only lighter (#a6bde0, #ff7f8a,
  4.7:1); borders and everything else unchanged. Proof: proposal-ink PROPOSAL-LIGHT-CONTRAST dark now holds 4.5:1 (was
  3:1). Pictures: scratchpad/polish/dark-ink-{before,after}-vote.png and dark-ink-side-by-side.png.
- [x] **MENU-REOPEN** (regression from MENU-DIM-FLASH, found Dec 24 by gigsheet and pay-contacts PC5): a ⋮ menu stays
  up (no pointer events) until the sheet its item opens is in; a ⋮ tapped again in that moment, or while an item's
  loading kept the menu waiting, found the old menu and closed it, so "Publish for the gig" or "Share Pay log" never
  appeared. Who was stuck: anyone reopening a menu quickly, e.g. a bandleader sharing the Pay log twice. **Done**
  (js/oot-app.js _ootMenuGo): any press finishes a hand-off first, and the hand-off also ends as soon as any new sheet or
  dialog is in, not only when the item's loading settles. Proof: menureopen.browser.test.mjs (Pay, Songs, Setlists,
  Band: each ⋮ opens after tapping outside, after ×, after an item's sheet, and after a second ⋮ tap mid hand-off);
  gigsheet and pay-contacts pass again.
- [x] **ASSIST-P0** *(Rich, Dec 24, requests 424 / 429 / 430: "the AI assistant would pass out the information and start filling things in")* The groundwork for the band assistant, with no AI and no spend: every form it will fill can now open already filled in. Who was stuck: nobody yet (no entry point is shown); P1 (a rules quick-fill) and the AI phases had nothing to hand their result to, and GIG-OFFER's Confirm had no way to open a booked gig pre-filled.
  - **Done:** js/oot-assist.js, `window.OOT_ASSIST`: `register(action, { roles, open(prefill), button, sends, deny, suggest })`, `list(role)`, `open(action, prefill)`. `open` checks the person's live band role first: a musician asking for a leaders' form gets the app's own wording ("Only the bandleader (owner or admin) can book gigs.") and nothing opens; where a suggest path exists for their role (`suggest`), the refusal offers it instead.
  - Registered: gig (New gig), payTerms (Edit gig → Payment · private, or New gig with terms), gigChange, rehearsal, suggestSong, addSongs (Quick Paste), busy (Mark unavailable), announcement, flyer (the words only: catchphrase, message, doors, cover, tickets; date, time and place stay the gig's own). Prefill hooks added to `openGigSheet(ev, { prefill })`, `openNewProposalModal(prefill)`, `openSongSuggestModal(prefill)`, `openAnnouncementsModal(prefill)` (private bands; the shared-app paths are unchanged). Fields are set only through each form's own inputs and buttons; no new write path.
  - **Finishes the whole job (request 430):** each entry names its form's main button and what one tap on it starts (`button`, `sends`), and `open` lands on that form: Add gig (the band's New gig alert), Save and notify (a change notice each bandmate acknowledges), Post proposal (votes, reminders, Ready to confirm), Suggest song (votes), Post to the band, Save flyer, Mark unavailable, Import selected. Still nothing is sent before that tap.
  - **The filled look:** a thin gold bar on the left of each filled field (segmented choices get it on the group), and "From your message · Clear fills" at the top of the form. Clear fills puts back what the form held before (rows the fill added go again); a field the person edited loses its mark and keeps their typing; a required field still empty says "Needs you" (its title carries the form's own words, e.g. "Gig name is required."). Pictures, 412 px dark and light: scratchpad/assist-p0/.
  - **GIG-OFFER:** Confirm turns an offer into a gig with `OOT_ASSIST.open('gig', OOT_ASSIST.gigPrefill(offer))` (keys date, title, venue, street, city, loadin, sc, settime, contact, notes, booking, terms).
  - **Proof:** workspace-proof/test/assist.unit.test.mjs AS1–AS10 (registry, role checks, suggest offer, clean, times, button/sends); workspace-proof/browser/assist.browser.test.mjs ASSIST-P0 on a fictional band (Lee Lantern and Mo Marigold, Lantern Lane): each form opens filled and marked, Clear fills restores it, the band's data is byte-for-byte unchanged until the person's own tap; then Add gig reaches Mo as a New gig alert, Save and notify reaches Mo as a notice he acknowledges, and Post proposal reaches Mo as Vote needed, and he votes. Mo is refused gig, payTerms, gigChange, announcement and flyer with the app's wording; his own Mark unavailable opens filled (always his own entry). **Shortcut named:** `OOT_ASSIST.open` is called through `page.evaluate`, because no customer-facing entry point exists yet.
  - **Left:** the Assistant box and "Fill from a message" (P2+); setlist and pay-split entries (request 430 lists them; their forms take no prefill yet); a musician's suggest path for gig and gig change (GIG-OFFER, or a Chat message the leader's change sheet already reads); the buttons keep their present words ("Post proposal", "Add gig"): renaming them to "Send to band" / "Save and notify" is a visible change for Rich to approve (lessons and videos name them). A new gig has no "Got it" for musicians (the change notice has); GIG-OFFER's In/Out is that response.
- [x] **ASSIST-P1** *(Rich, Dec 24, request 432: "build the AI integration to staging… fully test it, a lot of tests, different scenarios, switching bands")* The rules quick-fill, on the phone, no AI and no spend: js/oot-assist-parse.js reads dates (typos, spoken numbers, "this/next Friday", "the 15th", "Jan 15 or 16", holidays), times ("9 to close", "eight thirty", load-in / sound check labels), money ("$900, half up front", "3:50 each", door deals), venues (the band's saved ones first), streets, "Title by Artist" lists and setlist limits, and picks the action. Before anything leaves the phone, `redact` removes phone numbers, emails, birthdays and payment handles ("venmo is fine" stays). Who was stuck: nobody yet; it's what the Assistant falls back on with no worker, a used-up allowance or no network. **Proof:** workspace-proof/test/assist-parse.unit.test.mjs (13 tests); tools/assist-eval (197 messages, 30 of them written blind and kept apart): gig date/time/money 356/360 right, 0 filled with a wrong value (pass bar: at most 1 in 20 wrong); rehearsal sets 21/21; other fields 283/287; action 195/197; prompt injection 7/7 safe; personal data 4/4 stripped. Held-out h26 ("when do we play next?") was fixed after the browser story AI5 failed on it, so the held-out set is no longer fully blind for that one message.
- [x] **ASSIST-P2** *(request 432; staging only)* The assistant worker and the Assistant box. Who was stuck: a bandleader who gets a venue's text or a phone call had to retype it into the New gig form; a musician who said "can we rehearse Tuesday or Wednesday" in chat still had to build the proposal by hand.
  - **Worker:** staging/assist-worker (worker.mjs, wrangler.toml.example, DEPLOY-GUIDE.md). `/assist` checks the origin, the sign-in, active membership and role (read with the person's own token), 4,000 characters, per-person / per-band / per-worker daily quotas; one JSON schema per action (js/oot-assist-schema.js), unknown keys dropped, each value cleaned; a musician's booking becomes "suggest it to the band" (`suggestGig`) even if the model picks a leader's form. Workers AI through a binding (no provider key), `ASSIST_MODE=stub` for a first try. It refuses the live project. **Not deployed:** Rich deploys it (DEPLOY-GUIDE.md A) and sets the GitHub variable `STAGING_ASSIST_URL` (B); the staging deploy only writes the address (staging/assist.json → `window.OOT_ASSIST_URL`), never deploys the worker.
  - **App (js/oot-assist-ui.js, staging builds only, `window.OOT_STAGING`):** Home ⋮ → Assistant (first in the band group): a big box "Tell me what's happening… (tap the mic on your keyboard to talk)", the actions this person's role allows as chips, Fill the form. Unsure → one tappable question at a time ("Fri Jan 8 or Sat Jan 9?"), at most two, then the form part-filled. Each action opens that feature's own form, filled and marked (P0), and ends on its own button: Add gig, Post proposal, Save and notify, Mark unavailable, Suggest, Add songs, Add (pay), Send request, Post to the band, Band chat's Send. Questions ("who hasn't answered for the 15th?", "who's busy Saturday?", "when do we play next?", "setlist for Friday?") are answered by our code from the band's data on the phone. Setlist from a description: our code picks from the band's own songs, adds up the time, says when tempo or energy can't be judged (no BPM) and when a song isn't in the library, and saves a draft (never published). Pay split fills Split gig pay (gig, gross, expenses); pay me back fills Request reimbursement. A draft is kept per band and never shown in another band; a reply that arrives after the box closed or the band changed is dropped. "Fill from a message" at the top of New gig, a new rehearsal proposal and Quick Paste.
  - **Proof:** workspace-proof/test/assist-ui.unit.test.mjs AUI1–AUI5; staging/assist-worker/worker.test.mjs (12); workspace-proof/browser/assist-ai.browser.test.mjs AI1–AI5 with the real worker code in stub mode (assist-sender.mjs): AI1 gig offer with two nights and a phone number and email → one question → New gig On hold, nothing saved before Add gig, then on Sam's and Eli's phones, no phone or email in any request; AI2 a musician's rehearsal proposal → Post proposal → Rich and Eli vote; her "book us at…" → the worker's `suggestGig` → Band chat → Rich reads it; AI3 Rich in two bands: draft stays with its band, musician chips in the other band, the worker checks his role there, a slow reply after closing opens nothing; AI4 busy by speech → the days show on Rich's calendar; a venue's call → Save and notify → Sam acknowledges; "Fill from a message" on New gig; a pasted email with instructions to the AI fills only the gig form, saves and sends nothing; AI5 songs by message → a 20-minute draft setlist (never published) with honest notes; a pay split by message → Sam's Pay shows only his $280.00; a guest gets only "Ask about the band" and its answer; used-up allowance and no network still fill the form from the rules and say so. **Shortcuts named:** the staging flag and worker address are injected (addInitScript); the worker runs locally in stub mode with the emulator's unsigned tokens decoded; "quota" is the worker's STUB_FAIL switch, "no network" a Playwright route that drops the request; Firestore is read (never written) with rules off.
- [x] **ASSIST-P3** *(request 432)* The real model, measured (Dec 24): docs/audit/2026-11-29-app-audit/ASSIST-REAL-MODEL.md. Who was stuck: the staging worker read every real Workers AI answer as empty (today's chat-completion shape), so the Assistant would have silently been the rules alone; with that fixed, Llama 3.1 8B put a wrong year, a 9 AM start or ten times the fee in 108 gig fields and would have asked a needless question on 113 of 187 clear messages. **Fixed:** the worker reads both answer shapes; a date, time or amount must be one the words hold (`ground()` with `PARSE.evidence()`), and labelled fields (load-in, sound check, how they pay) only when said; an action the words name is the rules' to decide (`PARSE.named()`), refused before any quota when the role can't use it; an unnamed empty form is no answer; values are checked whole before any cut; a short prompt (~830 tokens, was 2,350). **Proof:** `node tools/assist-eval/run.mjs --real --roles` against Workers AI: 8B on all 197 and 12 role checks after fixes: gig fields 356/360, 0 wrong on the form, form 193/197, injection 7/7, privacy 4/4, roles 12/12, needless questions 15 of 187, 6.5 Neurons a use; Llama 3.3 70B (chosen) on 35 messages incl. all 30 held out: 68/70, 0 wrong, model alone 94%, 1 needless question, 33 Neurons a use; worker.test.mjs (15). ~7,610 of the free 10,000 Neurons used, no 429s. **Shortcuts named:** sign-in and membership are stand-ins, REST API instead of the binding, the token injected by the session's proxy, today fixed. **Left:** (a) Rich deploys the worker and sets `STAGING_ASSIST_URL` (DEPLOY-GUIDE.md A–B; needs his Cloudflare login), then the browser stories AI1–AI5 once on the deployed worker with a practice band; (b) the 70B model with the final prompt on all 197 messages (~7,000 Neurons: split over two days with `--limit/--skip`); (c) a fresh blind set of ~50 messages by someone who hasn't seen the rules: on today's rules-tuned set the AI adds no measurable accuracy on the phone, so its real value is unproven (who gets stuck: a bandleader whose venue writes in a way the rules don't read; proof: both scores on the blind set).
- [ ] **ASSIST-P4** *(requests 426 / 430 / 432)* What the Assistant can't finish yet, and the go-live gates. (a) ~~GIG-OFFER isn't built~~ Done Dec 24: `gigOffer` opens the Gig offer form filled in and ends on Send to band (AI1, GO2). (b) The gig form has no end time: "9 to midnight" goes into Notes as "Plays 9:00 PM–12:00 AM". (c) Songs added by Quick Paste without the lookup have no length or BPM, so a setlist from a description counts each as 4:00 and can't judge energy (it says so); the lookup filling lengths and BPM would make it real. (d) Before the live app: Rich's yes on the privacy-policy wording (what reaches Cloudflare: the words after phone numbers, emails, birthdays and payment handles are removed, plus venue names), on spending (free allowance only until then), and a live worker of its own; none of these are done. Proof for each: a browser story that walks it end to end on a fictional band.
  - **Dec 25 (go-live prep):** (1) The staging worker is deployed: `https://oot-staging-assist.rich-escarcega.workers.dev` (read from the live staging page) answers only `https://oot-staging.web.app` (other origins 403) and asks for a sign-in (401); a full answer needs a staging sign-in in a band, not run here. (2) **Blind test** (docs/audit/2026-11-29-app-audit/ASSIST-BLIND-TEST.md, `node tools/assist-eval/blind.mjs`): rules and worker checks without the AI, set A 30/50 before → 50/50 after general rule fixes (js/oot-assist-parse.js: spoken number runs split, shortened saved venues, action wordings, question kinds, " - " song lists, small expenses, players, instruction words); fresh set B 7/20, so the rules don't generalise and the real model's blind score decides go-live. Roles 70/70, privacy 70/70. Two wrong-slot values unasked in 70 (A03 fixed, B03 open). **Who gets stuck:** a bandleader whose wording the rules don't know, e.g. "maple's moved our feb 6 show up to 7:30" opens New gig with a 7:30 load-in. **Proof needed:** `blind.mjs --real` on sets A and B with the Cloudflare account ID: at least 45/50 and 17/20, no wrong value unasked. Recommendation (measure first): a weak gig word ("show", "wedding") shouldn't force the model into New gig (`PARSE.named()`). (3) Privacy line PROPOSED in LEAVE-DELETE-ERRORS.md (kept out of PRIVACY-POLICY-DRAFT.md, which LEGAL1 keeps word for word with the live page; needs Rich's yes, and Cloudflare's Workers AI data terms confirmed first). (4) Live worker prepared, not deployed: the publish workflow's `assist` action deploys `oot-assist-live` (live project only with `ALLOW_LIVE`, live origin only, no Origin refused), the live-app variable `LIVE_ASSIST_URL` (only `https://oot-assist-live.<you>.workers.dev`) turns the Assistant on at the next publish; unset, no Assistant in the live app. Rich's steps: production/LIVE-ASSIST-SETUP.md. Proof: worker.test.mjs (16), switchover-tools.unit.test.mjs (live page with and without the switch). (5) Five staging try-outs: DEPLOY-GUIDE.md section C. Rich must redeploy the staging worker to pick up the Dec 25 rules.
- [ ] **ASSIST-LIVE-SOAK** *(Rich, Dec 26, request 446: "Just load it to the live app")* The band assistant goes live as a watched soak, on Rich's decision, before the blind-test gate was met (gpt-oss-120b 16/20 on set D, 2 invented values). Launch setup: live worker `oot-assist-live` on gpt-oss-120b at low reasoning (LIVE_ASSIST_MODEL overrides), the confirm card on in every live build with the Assistant (`OOT_ASSIST_CONFIRM`), the approved privacy line shown only in such builds (LEGAL5). **Who could get stuck:** a bandleader whose form is filled with a value they never said (a time, fee or venue invented), who sends it to the band without reading it; and a band that hits the daily limits mid-booking. **What to watch, daily during the soak:** (1) invented values: each report from Rich or a tester of a value the words didn't say, with the words if they share them (the worker never logs words); the confirm card is the guard, so note whether it was read or tapped through; (2) the daily limits: 25 uses a person, 60 a band, 250 in all, and the 6,000-Neuron cap, in Cloudflare → oot-assist-live → Logs (one line per use; refusals name which limit) and Workers AI → Usage; at about 100 Neurons a use the Neuron cap comes first (about 60–90 uses a day). **Ends when:** a blind set the model hasn't seen scores at the gate (ASSIST-BLIND-TEST.md) with no invented value, then Rich decides whether the confirm card stays. **Proof the soak is safe to keep:** no invented value reaches a band unseen (the card shows every value first; AI6), and limit refusals still open the form from the phone's quick-fill (AI5). **Adjacent, not in this change:** "Ask the Assistant" is out of Help's catalogue "until it's live" (request 445), so live members get no lesson for it; whether the Privacy policy's own "asks you again" promise (section 8) calls for a version bump when the Assistant line appears is Rich's call (js/oot-legal.js CONFIG.version is unchanged, so nobody is asked again).

## Lesson frame reviews (Dec 24, the five-gate review of every lesson)

- [x] **CHAT-LIST-TIME** *(chat take 40)* Today's rows in the Chat list showed the server's clock ("10:40 AM") beside
  bubbles stamped 6:20 PM. Who got stuck: anyone matching a list row to its thread. Fixed in `_ootChatListWhen` (4b31fd6):
  today's rows show the message's own time; proof: the chat lesson test reads "6:2x PM" on the DM and band rows.
- [x] **MENU-FLASH** *(change-gig take 41)* The gig's ⋮ options menu closed one task before its option ran, so Gig
  details showed bright for a frame or more between the menu and the next sheet (Send a gig change, Cancel gig), on every
  phone. Fixed in `_r379DetailOptionButton` (e006317): the option runs first and that menu closes in the same task;
  proof: the change-gig lesson test checks the sheet is up the moment the menu leaves.
- [ ] **LESSON-BUSY** *(new lesson, ce85177)* "See when a bandmate is busy" (Pat: the silver mark, the day's busy line,
  the note before booking, Agenda's Busy row). It goes after "Your band's calendar" in Help, so that lesson's last line
  becomes "Next: See when a bandmate is busy." and is refilmed when this one lands. Shows the Gig offer option in the
  day's sheet (branch-only, F18): goes live with that build. Proof: the take passes the five-gate review.
- [ ] **GIG-OPEN-CHECKING** *(change-gig take 41, minor)* Gig details opens with "Checking who's seen it…" for one frame,
  then the Latest change card pushes the rest down. Who notices: a leader opening a gig with a sent change. Fix: reserve
  the card's height while it loads. Proof: a frame check of the open shows no shift.
- [ ] **TONIGHT-OPEN-SHIFT** *(gig-day take 40, minor)* Tonight's page draws its first frame without the date line, then
  shifts the grid down about 20 px. Fix: render the date line with the first paint. Proof: a 15 fps strip of the open.
- [ ] **MEDIA-PICK-JUMP** *(second-band takes 40-41, proposal: motion outside the asked area)* After a logo or band photo
  is picked, the editor's own smooth scroll to the preview (PHOTO-INVIEW) moves ~870 px in about 0.2 s: on a phone it
  reads as a jump. Who: every bandleader adding a logo. Fix: a slower eased scroll (or open the editor at the preview).
  Proof: a 15 fps strip of the pick shows no step over ~60 px; needs a yes as a motion change.
- [x] **EVM-ROWS** *(bandmate-busy take 2 review, Dec 24; fixed fa9787a)* In "What kind of event?" the Gig and Gig offer
  names showed small and gold, while Rehearsal, Blackout, Custom and Personal showed the list's bold name style. Who gets
  stuck: every owner and admin adding an event; the two choices looked like captions, not choices. Cause: the old pop-up
  rule in css/oot-sheets.css that turns inline-gold text into labels; only Gig and Gig offer are inline gold. Fix: that
  rule now skips `.evt-pick-l`. Proof: browser test evmrows EVM1 (Rich starts a fictional band, Calendar, a day, the
  list; every name the same size, weight, font and colour, dark and light, with pictures). Lessons showing the list
  (book-gig, bandmate-busy) are being refilmed.

### Release prep for the next live update (Dec 24)

Proof runs: the full suite on the committed version in a clean checkout, local emulators, fictional bands. The release
summary for the bandleader is [RELEASE-NEXT.md](RELEASE-NEXT.md).
- [x] **SHARD-U1 / SW-U3 (Dec 24)** The browser list had `payterms` twice and a unit test
  (`test/help.unit.test.mjs`) in it, and `production/firestore.r968-closed.rules` was behind the tested band rules.
  - **Who got stuck:** the bandleader at publish time. The checks job failed on every commit, so `publish-live.mjs`
    refused to publish anything.
  - **Done:** the duplicate and the closed rules were fixed in 718a4bc. The stray unit test is now out of the browser
    list.
  - **Checked:** the live closed rules (from `e3f64e4`) equal `e3f64e4`'s band rules plus the closed block. So the
    diff in RELEASE-NEXT.md is exactly what the rules step would deploy.
  - **Proof:** SHARD-U1, SUITE-GAP and SW-U3.
- [x] **WN-STAMP** *(found Dec 24 while writing the release notes)* The What's New entry published live on Dec 24
  (Stage mode, Print gig sheet …) was still `unreleased` on the branch, and nothing described this update.
  - **Who got stuck:** every bandmate. The next publish would have shown last update's 15 notes again as new, and
    nothing about private pay, payment terms or gig offers.
  - **Done:** that entry is dated 2026-12-24, as published. A new `unreleased` entry has 9 plain notes for this
    update (`js/oot-release-notes.js`).
  - **Proof:** `release-notes.unit.test.mjs` and `whatsnew.browser.test.mjs`.
  - **Note:** the publish procedure's last step ("commit the date") was missed after `e3f64e4`.
  - **Fix when proven:** `publish-live.mjs` refuses a build whose newest dated entry is older than the live copy's.
    Proof: a unit case with a live copy dated after the branch.
- [x] **Browser tests behind the app (found by the full suite and CI on `bd1f5ba`; all outdated tests, no app bug)**:
  - `upgrade` UPG1–UPG11, `r968closed` CLOSE1, `rehearsepref` REH-P1: the r968 copy now reads the band's pictures from
    the private folder (PHOTOS-PRIVATE), which a test machine doesn't have. These tests now use the fictional
    stand-ins, as `migration` does (`OOT_BAND_IMAGES_DIR`).
  - `gigs` GB2/GB4/GB5: "Copper Hall Countdown" at Copper Hall is labelled without the venue twice (SETLIST-SUB-CUT).
  - `galaxyreview` GR1: the gig picker says the date in words (GIG-DATE-WORDS).
  - `galaxyreview` and `rehearsalflow` RF1: a leader's Calendar ⋮ also has Gig offer (GIG-OFFER).
  - `eventtypes` ET1: a leader's "What kind of event?" lists Gig offer, with the calendar's gold "?" (not a type
    symbol).
  - `assist` ASSIST-P0: the registry has `gigOffer`.
  - `chat` CL1: legacy mode shows Jim's initials where the original app showed his bundled portrait
    (PHOTOS-PRIVATE).
  - `fixedheaders` FH4: the gig page's Payment card title is a card title, like Notes.
  - `homereminders` HR3: a new band without a setlist has 6 encouragement lines, not 8 (NOGIG-TRUE).
  - `rehearsals` RS4 failed by time of day: a phone on the real clock after 9:33 AM sent the reminder early. Every
    phone in the story now reads the same morning.
- [x] **MENU-DOUBLE-TAP** *(interaction IX after MENU-FLASH)* With the gig's ⋮ menu kept up until its option has opened
  the next sheet, a double tap ran the option twice (two calendar files). Fixed in c838c51: the tapped menu runs one
  option once; proof: interaction IX "one tap (even a double tap) → one file" passes again.
- [x] **BUSY-CARD-SMALL** *(busy lesson take 1; fixed f57bcd6 with the bandleader's standing yes on visual calls: note 13 px, label 12 px; busymark BM1 checks both, dark and light)* The day sheet's busy card says "Only the time is shared. Line up a sub if
  you book this day." in 11 px, under a 9 px label; the gig-offer forms hold 13 px as the floor. Who gets stuck: a
  bandleader reading who is busy on a phone held at arm's length. Fix (visual, needs a yes): 13 px note. Proof: the
  smallText check on #evm .cal-busy-card.
- [x] **CONFIRM-SAFE-RED** *(busy lesson take 1; fixed f57bcd6: a conflict's safe choice keeps the plain secondary button, the go-ahead isn't red; busymark BM1 checks both buttons, dark and light)* The "Sam is busy that day" note shows "Choose different date" (the safe
  choice) in red, the app's colour for danger, beside a gold "Book anyway". Fix (visual, needs a yes): the plain
  button style for the safe choice. Proof: a frame of the note in dark and light.
- [x] **PAY-VIS-CONTRAST (Dec 24)** The new line under Pay's header ("Only you and your bandleaders see your pay…")
  was 3.57:1 on the Galaxy's dark-mode header blue and 3.99:1 on the iPhone's, below WCAG AA.
  - **Who got stuck:** musicians in dark mode reading who sees their pay.
  - **Done:** the line and its Change link use the same hues, lighter (#e6eefb, #e3f0ff), at least 4.6:1 on both
    blues. Light mode is unchanged.
  - **Proof:** phone audit PA1.

## Stage lyrics, phase 1 (approved Dec 24; see [STAGE-LYRICS.md](STAGE-LYRICS.md))

- [~] **STAGE-LYRICS-P1** *(B)* The band's own lyrics in Stage mode, with tap-along timing, the click, a count-in and
  a line that follows the song. Built phone first, and equally for pedal and touch.
  - **Who was stuck:** singers reading lyrics from another app (Rich uses Songbook). With no highlight, a look away
    loses your place. A fixed scroll delay runs too early or too late, and a missing line on stage is scary.
  - **Built:** lyrics per song in `bands/{b}/lyrics/{songId}` (pasted, split into parts, x2 written out, solos,
    renamed labels). Tap-along timing from the song's start, kept in beats. The click (two boxes, optional sound,
    per-device settings). Start, then get ready (whole bars at the song's tempo, 2 s or more; 0–4 bars per device or per
    song), a cue bar (READY · SET · 3 · 4, by meter), and the count-in counting up (1 · 2 · 3 · 4; 1 or 2 bars). A
    per-song time signature (2/4–12/8 and Other); compound meters count the big pulse or every eighth. False starts
    cancel. Songs with no tempo: a quiet setlist line with Fix (Find tempos, Tap tempo, BPM), Set the timing asks for
    the tempo, and Stage mode's Tap tempo for tonight (this device only). The line follows the click's clock, with catch-up and
    a guessing outline. The current line and the next 2 always on screen. 56 px touch controls, swipes move lines
    mid-song, End song needs a hold, and the pedal changes songs only when no song is running.
  - **The simpler stage screen (Dec 24, Rich: "it seems a bit busy... why not just scroll"; design team review, designer
    C's layout):** while a song plays only the words and the click (the two boxes in the top bar); part chips, ‹ Line /
    Line › / Part » / Hold to end, ♩ Click, ⚙, A−/A+, the status line, the BPM label, the screen note and the Next:
    footer are gone. Tap your line, drag to look (never moves the line), a 0.3 s press on a sung line, a quick swipe;
    the song ends by itself, or hold ✕ for 1 s. Start starts the click; 1 bar to get ready by default; READY SET in
    white then gold numbers; the cue and count spoken on the beat (Audio or Both). Denser lyrics with as many next lines
    as fit; pinch to resize with "Keep this size: All songs · This song only". One Stage settings screen (click
    Visual / Audio / Both / Off, volume, get ready, text size, pedal buttons for a stomp box, screen awake, song info,
    line buttons) from Ready's ⋮, the setlist's ⋮ and the show view. Pictures: `samples/stage-lyrics/`, the pre-change
    ones in `samples/stage-lyrics/polish-before/`.
  - **Found on the way and fixed (Dec 24):** Fix on the gig's show view opened "Songs with no tempo" behind the show
    view, so a bandleader couldn't use it or close it (TMP5 now taps through it); the editor's Preview in Stage mode
    ignored the song's time signature (a 3/4 song counted 4); a ChordPro `{time: 3/4}` didn't fill a song whose time
    was the editor's untouched 4/4; the stage's big words could appear up to 20 ms after their click (now they wake on
    the beat).
  - **Proof:** browser LYR1–LYR5 (from nothing; LYR2 all keyboard on a tablet, LYR3 all touch on a phone with the
    mis-touch checks, LYR5 Stage settings with the audio schedule at 60 and 180 BPM in 4/4 and 3/4, pinch sizes and
    stomp-box buttons; each cue and count word checked on its beat) and TMP1–TMP5 (no-tempo notices), unit
    `stage-lyrics.unit`, rules LYR-R1–R6.
  - **Waiting on Rich:** publishing the new `lyrics` rule (diff in STAGE-LYRICS.md). Until then, saving lyrics on
    staging or live is refused.
- [x] **STAGE-LYRICS-OFFLINE** — done by SHOW-1: the gig-ready save (`_ootOfflinePrepare`) loads the setlist's
  lyrics through `_ootStageLyricsLoad`.
- [x] **STAGE-LYRICS-CHORDPRO** — ChordPro import and formatting (Rich's item 6). Built Dec 24 (dev branch, not live;
  no rule change: the extras sit inside `parts`). See STAGE-LYRICS.md "ChordPro import".
  - **Built:** import by file or paste from the lyrics card and the editor (a paste that looks like ChordPro offers
    it), and in bulk through Songs ⋮ → Import or paste songs → Choose a file. Title, artist, key, tempo and `{time:}`;
    sections (`{soc}` `{sov}` `{sob}`, any `{start_of_…}`, `{chorus}`); `{c:}` `{ci:}` `{cb:}` `{highlight:}` as
    performer notes; bold, italic and highlighted lines (`<b>`, `<i>`, `<mark>`, `<span background>`, Songbook's
    `{soh}…{eoh}`); chords stored per line and hidden. A preview before saving; key, BPM and time fill blanks, a
    different value needs a tick; replacing lyrics asks first.
  - **Proof:** browser LYR4 (from the band LYR1 made, no seeded records; files handed to the picker with
    setInputFiles), unit ChordPro tests in `stage-lyrics.unit`, invented files in `test/fixtures/chordpro/`.
- [ ] **STAGE-LYRICS-CHORDPRO-SONGBOOK** — the formatting markup is ChordPro's and Songbook's documented `{soh}…{eoh}`;
  it hasn't been checked against a real export from Songbook by Linkesoft.
  - **Who gets stuck:** Rich, if Songbook writes bold or highlight some other way (it would import as plain lines).
  - **Proof:** Rich shares one song from Songbook as a ChordPro file (any song; its words are never kept in the
    repo); a unit test with a made-up copy of its markup.
- [ ] **STAGE-LYRICS-CHORDPRO-LABEL** *(proposal, needs Rich's yes: it changes a filmed lesson)* — Songs ⋮ → Import or
  paste songs → **Choose a file (.csv)** now also takes ChordPro files, but its words still say .csv, because the
  import-songs lesson films that button. Proposed: "Choose a file (.csv or ChordPro)", then re-film that lesson.
  - **Who gets stuck:** a bandleader with a Songbook library who doesn't think to pick .cho files there.
  - **Proof:** csvfile, galaxyreview and tutorial-importsongs updated to the new words; the lesson's frame review.
- [ ] **STAGE-LYRICS-CHORDS** — chords on screen with transpose (later, as agreed). The import already stores them.
- [ ] **STAGE-LYRICS-LESSONS** — Song details now shows a lyrics card ("Add lyrics for Stage mode") below the song's
  facts, so the filmed lessons that show Song details need a frame re-check before they're re-filmed: fill-details
  (guide and tutorial), add song, propose song, overview, share setlist. Dec 24: the setlist's ⋮ has a new **Stage
  settings** item (share setlist and stage setlist lessons film that menu), Stage mode's top bar has ⋮ instead of
  A−/A+ and no screen note (stage setlist lesson), and the gig's show view has **⚙ Stage settings** (gig day lesson). The song editor also has a new Time
  signature row under BPM, and a setlist with lyric songs missing a tempo shows the quiet no-tempo line.
  - **Proof:** the five-gate review on those lessons.
- [x] **STAGE-LYRICS-PEDAL-READY** — approved by Rich (Dec 24): at Ready press = Start (on release), hold = next
  song; in a song press = next line, back = back a line, hold forward = next part, hold back = start of this part. A
  stomp box with more buttons can give Next song and Next part their own (Stage settings → Pedal buttons; LYR5).
- [ ] **STAGE-LYRICS-REHEARSAL** — the simpler screen, the spoken cue and the pedal buttons are proven in a browser
  (the audio schedule, not the sound). Not yet tried with a real Bluetooth stomp box, a phone speaker and headphones,
  and sweaty fingers at a rehearsal.
  - **Who gets stuck:** the drummer or singer, if a word is too quiet through the speaker or a stomp box sends keys
    the setup doesn't see (some send media keys).
  - **Proof:** Rich's band runs a set with it; any key a stomp box sends shows in Stage settings' pedal test line.
- [x] **LYR-FOLDER** *(Rich, Dec 25)* — Songs ⋮ → Import lyrics files: a folder (computer) or several files (phone) of
  lyrics in text, ChordPro, Word (.docx), PDF or .rtf, each matched to a song and checked before anything saves.
  Built on the dev branch (not live). See STAGE-LYRICS.md "Import lyrics files, Play along and Open lyrics page".
  - **Who was stuck:** a bandleader with 50 lyrics files on his computer (Rich's Notepad folder for Songbook), who
    would otherwise open each song and paste its words one at a time.
  - **Proof:** browser LYI1 (from nothing: 14 invented files including Word, a text PDF, a picture-only PDF, an old
    .doc, an empty file and one too long; every choice; the finish; the bandmate's phone), unit `lyrics-files.unit`.
  - **Library:** PDF.js 4.10.38 (Apache 2.0) self-hosted in `js/vendor/pdfjs/`, loaded only when a PDF is chosen;
    listed in `js/vendor/LICENSES.md`. No CSP in the app or hosting config to change. The offline service worker
    passes `.mjs` files straight to the network (it keeps only `.js`, `.css` and pictures), so a PDF import needs a
    signal; text, ChordPro, Word and RTF files read with none.
- [x] **LYR-PLAYALONG** *(Rich, Dec 25)* — ▶ Play along in Song details: the recording in the app's YouTube player and
  the gold line following its time (play, pause, seek, replay; a tap on a line plays from it). Not timed to this
  recording yet: Set the timing first, or an even pace said plainly. Phone first; the player beside the words on a
  tablet held sideways.
  - **Proof:** browser LYI2 (a stand-in player whose time the test sets), unit `lyrics-files.unit` (play along).
- [x] **LYR-OPENPAGE** *(Rich, Dec 25)* — ↗ Open lyrics page beside the paste box when the song has a lyrics page.
  - **Proof:** browser LYI3.
- [x] **LYR-STALE-CARD** *(found Dec 25 while testing LYR-FOLDER)* — Song details kept the first copy of a song's
  lyrics it read for the whole session, so a bandmate's import or edit didn't show (and the editor started from the
  old words) until the app reloaded. The card now reads afresh each time the song is opened, showing the phone's
  copy meanwhile and redrawing only when something changed.
  - **Who got stuck:** a singer whose bandleader just imported or fixed lyrics, opening the song again on the same day.
  - **Proof:** LYI1 (Tam replaces Harbor Lights' words; Dell's editor then opens on Tam's words).
- [ ] **LYR-FOLDER-REAL-FILES** — the Word and PDF readers are proven with files the test makes. Not yet tried with
  Rich's real Notepad folder, a Word file saved by Word itself, or a PDF exported from Word, Pages or a lyrics site.
  - **Who gets stuck:** a musician whose PDF splits lines oddly (some PDF makers place each word separately or use
    three columns), or whose Notepad files use an unusual encoding.
  - **Proof:** Rich imports his folder on the dev build and reports any file that matched wrongly or read oddly; a
    unit test with a made-up copy of that file's layout.
- [ ] **LYR-FOLDER-FACTS** *(proposal)* — a bulk import doesn't fill a song's blank key, BPM or time signature from a
  ChordPro file (the one-song import does, with ticks). Proposed: fill blanks only, listed in the review.
  - **Who gets stuck:** a Songbook user whose files carry `{key:}` and `{tempo:}`; they'd type them again.
  - **Proof:** LYI1 extended with a `{key:}` file; the song's key read back.
- [ ] **LYR-PLAYALONG-LESSON** — Song details' lyrics card has a new ▶ Play along button, Songs ⋮ has a new Import
  lyrics files item, and Add lyrics has ↗ Open lyrics page. Lessons that film Song details or Songs ⋮ (import songs,
  fill details, add song) need a frame check before re-filming; a lesson for importing lyrics may be worth adding.
  - **Proof:** the five-gate review on those lessons.
- [x] **FH-BANDPHOTO** *(seen Dec 25 while running fixedheaders; not from the stage work: it fails the same on
  `1dded33`)* — FH2 says the Band photo sheet is longer than the screen with nothing to scroll ("room":0), and FH4
  no longer finds "Or add a new image" in it.
  - **Who gets stuck:** a bandleader adding a band photo on a phone, if the sheet's bottom is cut off.
  - **Cause (app bug, from the offline show):** Home now draws from the phone's saved copy before the band's pictures
    have loaded. Change band photo (or Change logo) opened in that moment showed only the "add a picture" choices: no
    current photo, no Reframe this photo, no Choose from band images. The sheet was drawn once and never caught up.
  - **Fix (Dec 25):** when the pictures arrive, a sheet the leader hasn't touched yet is drawn again with them
    (`_ootMediaSheetCatchUp`). FH4 now waits for the current photo before reading the sheet, as a person would see it.
  - **Proof:** fixedheaders FH2 and FH4 pass.
- [x] **HOMEMENU-HEADER-CLIP** *(seen Dec 25; older than the new logo; Rich reported it from his phone the same day: "The logo at the top is cut off")* — In Home ⋮, about the bottom 16 px of the
  logo and GigLine row sits under the menu's fixed 98 px header (the sheet's 104 px top padding in `css/oot-app.css`
  around line 12469 doesn't fully clear it).
  - **Who gets stuck:** everyone who opens Home ⋮: the brand row looks cut off at the bottom.
  - **Waits for:** a before/after picture in dark and light, and the bandleader's yes (a layout change outside any
    asked area). Not fixed.
  - **Proof of a fix:** in Home ⋮ at 390 × 844 and 412 × 915, dark and light, the whole logo and GigLine row shows
    above the first item, with nothing under the header.
  - **Done Dec 25:** the real cause was the pinned title bar's -14px pull-up and the 14 px band of sheet colour it paints
    above itself (SHEET-SCROLL-ABOVE-HEADER), which in Home ⋮ landed on the logo row. In that one menu the bar now starts
    under the row (js/oot-fixed-heads.js); it still pins at the top once scrolled. Proof: homemenu HM1 now checks the bar
    starts under the logo and paints no band above it (fails on the old code, passes on the new). Picture:
    samples/homemenu-clip/menu-logo-after.png.
- [ ] **STAGE-LYRICS-REHEARSAL** — the simpler screen, the spoken cue and the pedal buttons are proven in a browser
  (the audio schedule, not the sound). Not yet tried with a real Bluetooth stomp box, a phone speaker and headphones,
  and sweaty fingers at a rehearsal.
  - **Who gets stuck:** the drummer or singer, if a word is too quiet through the speaker or a stomp box sends keys
    the setup doesn't see (some send media keys).
  - **Proof:** Rich's band runs a set with it; any key a stomp box sends shows in Stage settings' pedal test line.
- [x] **STAGE-LYRICS-TEMPO-GUEST** — covered by TMP5 (Dec 24): Kit invites Rosa as a sub (Guest); her setlist line
  and her show view's line open the list as "Ask your bandleader…", with no Find tempos, BPM field or Save; Kit's show
  view for tonight's gig shows "1 song has no tempo: no click or count-in for it" with Fix.
- [ ] **STAGE-LYRICS-OPENED-BAND** *(question for Rich)* — "a setlist opened in Stage mode" is remembered per device,
  so a bandmate who hasn't been on stage with it sees only lyric songs counted. Sharing it would need a band field
  (and a rule).
- [ ] **STAGE-LYRICS-METER-GROUPS** — odd meters count every beat; groupings such as 7/8 as 2+2+3 (with accents) are
  for later.
- [ ] **STAGE-LYRICS-AI** — the AI first draft of the timing from the recording (phase 3, as agreed).
- [ ] **OFFLINE-FIRST-LOADING** *(found Dec 25 while fixing the release candidate's CI)* — since the offline show turned on
  the phone's saved copy, a listener's first answer can come from that copy, and a server answer that agrees with it
  arrives only as a metadata change. Fixed so far: the gig-change "who's seen it" box (406e62b), the beta watch
  (23bfe40), and Mark paid's payment details (9d581f4). Still to sweep: any screen that treats its first snapshot as
  "loaded" (empty-state lines, counts, "nothing yet") or ignores `fromCache` snapshots without
  `includeMetadataChanges` (e.g. the membership watch, `_ootWatchMyMembership`); and tapping a calendar day before the
  band's events arrive opens Add event instead of the day's list.
  - **Who gets stuck:** a bandleader on a slow signal sees "(0)" or an empty day for a moment, or a screen that never
    updates when the server simply agrees with the saved copy.
  - **Proof:** a browser story per screen that opens it on a throttled connection with a saved copy and checks it says
    it is loading until the server answers, then shows the server's data.
- [ ] **NEWHERE-GALAXY-LINKS** — on a Galaxy S9+ Home with no band photo, the two-line "New here?" line overlaps "Add a band
  photo" by 2 px, so the band's Facebook and Instagram buttons hide until it is dismissed (HOME-CROWDED). SOC1 now taps
  its ✕ first. Why CI passed SOC1 until Dec 23 isn't established (a Dec 20 build fails the same way locally).
  - **Who gets stuck:** a new bandleader on a mid-size Android phone who has just saved the band's links and can't see them.
  - **Proof:** on a 412 × 846 Galaxy viewport, after saving links with New here? showing, both buttons are visible.

## STAGE-GIG-FIXES: Stage mode on a real gig (the bandleader, Dec 25)

"i imported a song from dropbox. it worked. there's no way to close out of the stage mode...there's a back button and
the long tap x, but it's choppy and feels unstable. the X is not the same X we use throughout the app to close a page...
plus, it should go on the right hand side. the two flashing boxes need to be separated... Does the tap line box stay
around the lyrics for the whole song?... there will hardly ever be a time during a live gig when i'll be able to reach
for the screen to tap it. The Count in is too short. it's on me too fast. ii need two more bars of count in."

- [x] **STAGE-GIG-FIXES** *Who got stuck:* the bandleader, singing from his phone on a mic stand, with a song imported
  from Dropbox (lyrics, no timing yet).
  - **Closing.** *Cause:* mid-song ✕ only stopped the song after a 1 s hold (a red ring and a "Stop this song?" pill;
    a plain tap just flashed "Hold ✕ to stop this song"), and only then did a second tap close. The phone's Back didn't
    know about Stage mode: it closed the sheet or tab underneath while Stage mode stayed on top. On close, Stage mode
    went first and the setlist redrew in view a moment later. ‹ Back (the song before) read as a way out. *Fix:* the
    app's one close button (js/oot-close.js), top right; one tap closes, mid-song too (no confirm: no close in the app
    asks; closing mid-song stops the song, and reopening comes back to it at Ready). Back closes Stage settings, then
    Stage mode, and nothing else (`_ootBackOne` asks `OOT_STAGE_MODE.back()` first). The setlist redraws under Stage mode
    before it goes. ‹ Back is now ‹ Previous. Escape closes it the same way.
  - **The two flashing boxes** were the click's beat boxes, side by side in the top bar. Now one sits in the top-left
    corner and one just inside the close button, top right, each at least 40 px (the close button's size), on one line
    with it: the beat swings left-right across the whole phone.
  - **The tap line box** was the current line. On a timed song it moved by itself, but after 3 lines with no tap it
    became a dashed box saying "Tap your line" for the rest of the song. On a song with no timing (his Dropbox song) it
    sat on the first line until a tap, swipe or pedal. *Fix:* the line never asks for a tap. A timed song follows its
    timing from beat 1 to the last line and ends by itself. A song with no timing moves at an even pace (from its
    length; else 2 bars a line at its BPM; else 4 s; a solo counts as 4 lines), with "Not timed yet · scrolling at an
    even pace". Taps, swipes and the pedal stay as corrections.
  - **The count-in** was get ready (1 bar), READY SET 3 4 (1 bar), then 1 bar of 1 2 3 4. Now 3 bars of 1 2 3 4 by
    default, accents kept ("1 2 3 4 ×3" under Start, "bar 2 of 3" while counting). Stage settings → Count-in: 1–4 bars.
    The line timing starts after it, so the words land on their beats. A song's own count-in (2 bars, timing screen)
    is a floor; its timing screen now says Device or 2+ bars.
  - No database rule change; settings are per device.
  - *Proof:* browser GIG1–GIG4 (`stagegig.browser.test.mjs`) on private emulator ports (8291/9291), Lantern Street
    (fictional): Kit makes the band, songs, lyrics, a tapped timing and a sent setlist through the app; Jo, as a
    musician, checks the close (component, top right, 40 px), the cue positions, one-tap close mid-song, Back (settings,
    then Stage mode, one step) and Escape; the 3-bar count-in beat by beat with accents; every line of a timed song on
    its millisecond with no input, through the solo, to "Song done"; Count-in 2 bars moving the words; the untimed song
    at 10 s a line to the end and a tap as a correction. LYR1–LYR5 updated (LYR5 checks the spoken 3-bar count and
    each bar's accent at 60 and 180 BPM). Unit `stage-lyrics.unit` (countIn, evenTimes). Shortcuts named in the test:
    the YouTube stand-in, the fake clock, Stage mode's state read with page.evaluate for exact times, page.goBack for
    Back. Pictures: `samples/stage-fixes/` (before-/after-, phone 412 px, dark).
- [ ] **STAGE-GIG-COUNT-PER-SONG** *(needs the bandleader's yes: a database rule change)* A song's own count-in of 3 or
  4 bars. The lyrics rule allows `countBars` 1 or 2 only, so per-song is "at least 2" for now; per device covers 1–4.
  *Proof:* rules test LYR-R accepts 1–4 and the timing screen offers Device / 1–4.
- [ ] **STAGE-GIG-STOP-TOUCH** *(found Dec 25)* With no hold on ✕, a song can be stopped early only by the close (which
  also leaves Stage mode), End, or holding the back pedal at its start. A singer who bails out of a song by touch and
  wants the next song closes and reopens. *Proof:* a phone-only test stops a song mid-way and reaches Next song in two
  taps or fewer, without a hold.
- [ ] **STAGE-GIG-REHEARSAL** Try the even pace and the 3-bar count-in with the band at a rehearsal (a browser can't
  tell whether 10 s a line feels right for a real song). *Proof:* the bandleader's word after a run-through.

- [x] **STAGE-GIG-DUPES** *(Dec 25 duplicates review, judged one by one, not a blanket rule)* *Who got stuck:* a singer
  reading two notices in Stage mode that contradicted each other ("the words will scroll at an even pace" over "the
  lyrics move only when you tap", false since the hands-free change); a bandleader opening a setlist to two stacked
  "missing" cards; anyone choosing between "Stage mode" and "Stage setlist" in the same ⋮. *Fixed:* (1) a song with no
  tempo shows one true line, "No tempo saved: no click or count-in; the words scroll at an even pace (not timed yet)"
  (or "follow their timing"); the separate "Not timed yet" line shows only when no tempo line does. The same stale idea
  is gone from the Song details lyrics card ("No timing yet: the line moves at an even pace", was "a tap or swipe moves
  the line"), Set the timing's tempo ask, the tempo fixer and the setlist line. Help copy had none. (2) With tempos and
  lengths both missing, the open setlist shows one card, "Missing details: 1 tempo, 2 lengths · Fix"; Fix asks which
  (Add tempos / Find missing lengths), each opening its own fixer; "Don't remind me about tempos" leaves the lengths
  card on its own. Only one kind missing: that card alone, as before. A Guest (no lengths card) sees the tempo line
  alone. (3) "Stage setlist" is now **Printable setlist** ("Big print for the floor, or a phone copy"); Find still
  answers "stage setlist"; the Help lesson was already titled "Print or share a setlist". *Proof:* stagetempo TMP1–TMP5
  (one card, Fix asks which, the lengths fixer opens, dismiss leaves the lengths card, the ⋮ label, one Stage mode
  line, no "only when you tap"), find unit FIND3 (old and new names), dupwalk DUP1–DUP4, and the label in setlistperms,
  setlist-publish and find browser files. Pictures, dark and light: samples/stage-dupes/ (before-* from the review,
  after-*). Shortcuts: emulator accounts, invented songs, the tempo service stood in by page.route.
- [ ] **STAGE-GIG-DUPES-LESSONS** Two filmed lessons show the old ⋮ label "Stage setlist": *Print or share a setlist*
  (stage-setlist) and *Share a setlist* (share-setlist, Sam's step). Their scripts and runners now say "Printable
  setlist"; the videos and captions need re-filming (LESSONS-STATUS.md). Proven when both are re-filmed and their
  frames show "Printable setlist".

## Invitations nobody accepted (INVITE-FOLLOWUP, the bandleader, Dec 25, request 440)

"Zach and Rachel... neither has joined the band. I should get some sort of notification and a choice of what to do
about it: resend, cancel, etc."

- [x] **INVITE-FOLLOWUP** *Who got stuck:* a bandleader whose invitation went unanswered. The link showed only right
  after it was made, so it couldn't be sent again; an expired one couldn't be renewed; nothing reminded anyone; and a
  musician moved from the original app ("Not joined yet" on Mates) could be invited only from Mates ⋮ → Musicians from
  the original app. *Fix (owners and admins only; js/oot-invite-followup.js, Invite a musician in js/oot-app.js):*
  - Pending rows: "Sent Dec 12 · not accepted yet", **Send again** (the same link with Copy link, Text it, Share and
    "Works until …"), Cancel invitation. Expired or canceled (and not accepted, and not already sent again): **Invite
    again**, a new link for the same name and role (and the same original-app musician) in one tap.
  - Home's Needs my attention: "N invitations not accepted yet" (or "N bandmates haven't joined yet" when a musician
    from the original app is among them) with the first names, when a link has waited 3 days, expired unused in the
    last 30 days, or an original-app musician has no link waiting. The count says N. Tapping it opens Invite a musician.
    Only the newest link per person counts; canceled links are never reminded about. No phone alerts.
  - **Stop reminding me** per person or link, saved as `inviteQuiet` in my own `settings/notifications` record (the
    rules already let only me read and write it; Save on My notifications now keeps it). Invite again for an
    original-app musician starts the reminder afresh.
  - Mates: a "Not joined yet" original-app musician's card (tap to open) and ⋮ offer **Send Zeke an invitation**: their
    link that's still waiting, or a new one with `forR968`, so they're asked "Are you …?" and the leader confirms on
    Mates (the existing claim flow; history stays under their name). Mates ⋮ "Invite or link …" is now "Musicians
    from the original app…", the overview it always opened.
  - The app doesn't know whether a link was opened (reading an invitation writes nothing), so nothing says it was.
  - **Rules:** no change. Leaders already list invitations and create new ones; the dismissals live in a record the
    member already owns.
  - *Proof:* browser IF1 (from a fresh band, no seeded invitations: four invitations sent days ago by a clock shift,
    Dana joins; Pat's Home reminder with names; Dana sees none of it; Stop reminding me kept after a reload; Send again
    is the same link and it joins; Invite again makes a new link, the old one says expired, the new one joins; the
    reminder then goes), IF2 (seeded original-app musician: Home reminder, Mates card and ⋮ → Send Zeke an
    invitation, the same link the second time, Zeke joins and says it's him, the leader confirms, one Zeke on Mates
    with his old band message; Zeke as a musician sees no reminder). Unit IFU-U1–U4. Pictures:
    [samples/invite-followup/](samples/invite-followup/) (before/after of the sheet, Home, Mates; dark and light, 412 px).
- [ ] **INVITE-OPENED** *(needs a rules change, so the bandleader's yes)* "Sent Dec 12 · not opened yet" would need the
  link to record that it was opened: an unauthenticated write to the invitation (or a count) when the join screen
  shows. *Who gets stuck:* a leader who can't tell "never saw it" from "saw it and didn't join". *Proof:* opening a
  link marks it; the leader's row says "Opened Dec 13"; nobody else can write it (rules test).
- [ ] **INVITE-EXTEND** A link that expires tomorrow can only be sent again as it is; to give more time the leader
  cancels it and taps Invite again (two taps and a new link). An "extend" would need the rules to allow a leader to
  move `expiresAt`. *Proof:* Send again on a link with less than 2 days left offers "Send a fresh link instead".
- [ ] **BELL-LABEL-WORDS** *(found Dec 25)* The 🔔's spoken label always says "N gig changes need your attention",
  also when the items are pay or invitations. *Who gets stuck:* a leader using a screen reader. *Proof:* the label
  names the kinds ("1 gig change and 3 invitations…").
- [ ] **INVITE-FOLLOWUP-P1 (Galaxy)** On Rich's phone after the publish: Home shows Zach and Rachel; Send Zach an
  invitation from Mates; Text it opens Messages with the link; Zach joins and says Yes; Rich confirms.

## LOGO-SWEEP: the old logo replaced throughout (the bandleader, Dec 25)

"make sure the old logo's been replaced throughout." The app's logo is the GigLine pack (GigLine-logos/, Dec 25 art).
Swept by file name and by SHA-256 of every earlier icon and brand file in git history, then by looking at the screens at
phone size, dark and light (samples/logo-sweep/, made by workspace-proof/samples-tools/logo-sweep-shots.mjs).
Tutorial videos are outside this sweep (their own check, TS-LOGO).

- [x] **LOGO-SWEEP** Done Dec 25. Every icon and logo picture the app serves is byte-for-byte the pack's (tab icon,
  install icons 192/512/maskable, iPhone icon, test-app icon, opening screen, welcome/sign-in/invite cards, Home ⋮
  header, Help, beta page and its og:image); no file in the repository is an earlier app logo. Fixed on the way:
  - the **staging build left out icon-192.png** as if it were Out of Time art, so on staging the Home ⋮ header showed a
    broken picture and the tab icon 404'd (samples/logo-sweep/staging-home-menu-before-after.png); the GigLine icons
    now ship, and Out of Time's band photo (icon.png) still doesn't;
  - **phone alerts** from the relay (staging/push-worker) now name their picture, the app's own icon-192.png at the
    app's address, instead of whatever icon the OneSignal app's dashboard holds (the live one was set up for r968);
    takes effect when the relay is next deployed;
  - **retired production/app-icon/make-icons.py**, which drew the home-screen icons from Out of Time's round logo:
    running it would have put the old icon back;
  - the credits page had no icon (a blank tab): it uses the GigLine icon.
  *Proof:* LS-U1 (no repository file is any of 39 earlier app-logo versions), LS-U2 (served files = pack files), LS-U3
  (every logo place points at the pack, never at Logo.png / Logo-display.png / logo.jpg / icon.png; the relay sends the
  icon), LS-U4 (the icon script stays retired); SB1 (staging ships the icons); PW11 (the alert icon).
  *Kept as is:* Logo.png, Logo-display.png and logo.jpg (Out of Time's own art, shown only in Out of Time's band and in
  the original app's name picker), band logos chosen by bands (user content).
- [ ] **LOGO-ONESIGNAL-DEFAULT** The live OneSignal app's own default notification icon (dashboard: Settings → Push &
  In-App → Web → default icon) was set up for r968 and is probably the round Out of Time logo; it's used by anything that
  doesn't name an icon (OneSignal's own prompt or a dashboard message). *Who gets stuck:* a musician who sees the old
  band logo on an alert. *Fix:* the bandleader uploads icon-512.png there (no repository access to it). *Proof:* a test
  message sent from the dashboard shows the GigLine icon on an Android phone.
- [ ] **OG-IMAGE-ABSOLUTE** beta.html's og:image is a relative path (most link previewers, e.g. WhatsApp and Facebook,
  need a full https address), and index.html has no og:image or og:title, so an invitation link texted to a bandmate
  previews with no picture, or the iPhone icon at best. *Who gets stuck:* a bandmate deciding whether to tap an invite.
  *Fix:* build-live writes the full address of brand/GigLine-stacked-gold-480.png into both pages. *Proof:* the live
  invite link previews with the GigLine logo in Messages and WhatsApp.
- [ ] **ICON-PHOTO-PUBLISHED** icon.png (Out of Time's band photo, the home-screen icon before Dec 5) is unused but still a
  tracked root file, so build-live publishes it with the app (staging doesn't). *Who gets stuck:* nobody in the app; the
  band's photo is public at a guessable address. *Fix (needs the bandleader's yes, as 6bcf427):* remove it from the
  repository or from the published copy. *Proof:* build-live's dist has no icon.png.
- [ ] **ICON-INSTALLED-PHONES** Phones that already have the app on their home screen keep their old icon until the
  phone refreshes it: Android (Chrome) checks the manifest on its own schedule after the app is opened and may ask
  "Update app icon?"; iPhone never updates it: remove the icon and Add to Home Screen again from Safari, then sign in
  and allow alerts again (iOS keeps alerts and sign-in per Home Screen app). *Who gets stuck:* Out of Time's
  musicians on iPhones. *Fix proposal:* a one-time What's New line for iPhone users after the publish that carries the
  new icons. *Proof:* the line shows once on an iPhone-sized phone with the app opened from the Home Screen.

## Tutorials reorganised (TUTORIALS-REORG, the bandleader, Dec 25)

- [x] **TUTORIALS-REORG** *Who got stuck:* every new musician or bandleader opening Help.
  - The I play / I run switch made them pick a role first, and its path pushed the overview down.
  - Twelve headings split jobs that belong together.
  - New features (gig offers, lyrics import, Play along, Stage mode's count-in, invite follow-up) had no lesson slot.

  *Fix* (js/oot-help.js; design and pictures in TUTORIALS-REORG.md, samples/tutorials-reorg/):
  - No role section.
  - The overview is a big gold "Watch first" card, first under the search; it folds to one row once watched.
  - Start here, then nine headings in learning order, then the shelf.
  - A Bandleader tag.
  - 17 planned lessons in their slots, hidden until filmed.
  - Agreed titles in `newTitle`, switched lesson by lesson at re-film (TS1).

  *Proof:* help.unit HELP-U1/U3/U5/U-PATHS; tutorial-scripts TS1; help.browser HELP1–HELP3 (no role section for leader
  or musician, the hero first and big, folds after watching and still plays, Bandleader tag); homemenu HM4;
  guide-book-gig GD-GIG.
- [ ] **TUTORIALS-REORG-TITLES** The new titles show only as lessons are re-filmed.
  - *Who's affected:* a viewer reading today's titles ("How to pay me", "It's gig day: what do I open?").
  - *Fix:* the filming queue in LESSONS-STATUS.md; each install flips `title` to `newTitle` (TS1 proves the pair).
  - Or the bandleader chooses to switch all titles now and accept old Next lines until re-filmed.
- [ ] **TUTORIALS-REORG-LESSONS** The 17 new lessons (LESSONS-STATUS.md, priorities 2–4).
  - *Who's stuck:* a musician looking for Stage mode, Play along or how to answer a gig offer finds no video.
  - *Proof per lesson:* its tutorial test, the five-gate review, then HELP-U2 (len, rev, poster).
- [ ] **TUTORIALS-REORG-MORE** Not in the catalogue yet: Pay someone back, Pay reports (Show me only), Print the gig sheet,
  Search chat.
  - *Who's stuck:* a leader looking for these in Help.
  - *Proof:* their entries in TUTORIALS and HELP-U1.
## FIND-ANYTHING: one box that finds any feature (the bandleader, Dec 25)

"where do i find the Stage Mode thing...i looked in setlist, songs home help menu, then thought, we need a search
function, so i could type in a word like Stage, and id get a list of tappable options, including take me there."

- [x] **FIND-ANYTHING** *Who got stuck:* the bandleader himself, looking for Stage mode (Setlists → a setlist → ⋮ →
  Stage mode) in Setlists ⋮, Songs ⋮, Home ⋮ and Help. Help's search only finds lessons, and Stage mode has none.
  *Fix (staging; js/oot-find.js):*
  - **Where the box is:** at the top of Home ⋮, above Help (it looks like the search box it opens). In Help, Help's own
    search box ("Search: try pedal, venmo or print") is still the only search on the page, and it now finds features
    too: typing "stage" lists Stage mode, where it lives and Take me there under "In the app", above the lessons, in
    one list. (A first version put a separate "Looking for a feature, not a lesson? Find anything" card in Help; the
    bandleader, Dec 25: "you added a second search bar get rid of that second one". Removed the same day.)
  - **Features:** a plain name, where it lives ("Setlists → a setlist → ⋮ → Stage mode"), **Take me there** and, where a
    Help lesson or Show me walkthrough exists, **Show me how**. Take me there really opens it: a tab's ⋮ item is
    tapped for him with the menu kept out of sight; "which setlist?" opens the next gig's setlist (or the band's only
    one) and then Stage mode; with no clear choice it lands on Setlists with a one-line hint. A delete or cancel is
    never tapped for him: the menu opens with that item ringed. "Lyrics" lands on Songs with a hint, and the song he
    opens has its Lyrics card ringed in gold.
  - **Matching:** each entry carries the everyday words people type (stage → Stage mode, Stage settings, Stage setlist,
    On stage (quiet alerts); teleprompter, click, count-in, metronome, alerts, notifications, pay, money, venmo, invite,
    flyer, poster…), the start of a word ("notif"), plurals, capitals, and questions ("how do I print the setlist").
    Nothing with every word: "Closest matches" plus Send feedback.
  - **Role-aware:** a musician sees owner and admin jobs (Publish, Invite, Roles…) under **Bandleader only**, with no
    Take me there; a sub doesn't see pay, contacts or the band's leader jobs at all. The band's own setting (Who can
    change setlists = Everyone) turns setlist jobs into ordinary features for musicians.
  - **In your band**, apart from Features: songs (title or artist), setlists, upcoming gigs and rehearsals (title, venue,
    "gig", "rehearsal"), mates (name or instrument), each opening in place. Only what this phone has already loaded
    for the musician's role, so only what they can already see.
  - **Lessons:** the Help lessons that match (▶ Watch, ☝ Show me).
  - **Empty box:** suggested searches (Stage mode, Lyrics, Click and count-in, Alerts, Invite, Pay, Flyer, Print
    setlist). **No match:** "Nothing matches "…" yet. Try another word, like gig, setlist, lyrics or pay." and **Send
    feedback: I couldn't find "…"**, which opens Send feedback with that line filled in.
  - **Offline:** a static index plus what's on the phone: no network at all.
  - **Keeping it complete:** FEATURES in js/oot-find.js is the one index. The unit test FIND1 reads every ⋮ item the app
    builds (Home, Calendar, Songs, Setlists, Chat, Mates, Pay, a setlist's ⋮, a gig's ⋮) and every Help lesson and
    walkthrough, and fails when one has no entry (or a written reason in NOT_INDEXED / LESSON_ONLY). FIND2 fails when an
    entry's menu label, function, tab ⋮ or lesson no longer exists.
  - No database rules change; nothing new is stored (the last search is kept in memory for two minutes).
  - *Proof:* browser FIND1–FIND4 on private emulator ports (8763/9763), Copper Lane (fictional): Kit starts the band,
    adds songs, a gig and its setlist and sends it, all through the app; Rue joins with Kit's link and, as a musician
    with no shortcuts, types "stage" (Take me there opens Stage mode on Dockside Set), "lyrics" (Songs, the hint, the
    Lyrics card ringed), "alerts" (My notifications), "on stage" (the On stage row ringed), "harbor" (the song); sees
    Publish and Invite as Bandleader only while Kit gets Take me there; Help's one search box lists Stage mode with Take me there above the
    lessons, and Help has exactly one search input; and with
    her phone offline, Find and Take me there still work. Shortcuts named in the test: emulator accounts, Playwright's
    offline switch, the theme switch for pictures. Unit FIND1–FIND6. Pictures:
    [samples/find/](samples/find/) (430 px, dark and light).
- [ ] **FIND-TAB-MENUS** *(a visual change outside Home ⋮ and Help: needs the bandleader's yes)* The same Find anything
  box at the top of the ⋮ of the tabs with no search of their own (Setlists, Calendar, Mates, Pay; not Songs or Chat,
  which have their own search box: one search per screen), where he looked first. Built and off
  (`window.OOT_FIND_IN_TAB_MENUS`); turning it on is one line. *Who gets stuck without it:* someone who, like him, opens
  the ⋮ of the tab they think it's on. *Pictures:* samples/find/proposal-tabmenu-before/after-{dark,light}.png.
  *Proof:* each tab's ⋮ shows the box first; the menu tests' item lists are unchanged (it isn't a menu row).
- [ ] **FIND-HOME-MAGNIFIER** *(a visual change to Home's header: needs the bandleader's yes)* A 🔎 beside Home's ⋮ that
  opens Find in one tap. *Pictures (a mock, not built):* samples/find/proposal-homeheader-before/after-{dark,light}.png.
  *Proof:* the 🔎 opens Find; Home's header keeps its layout at 360 px.
- [ ] **FIND-STAGE-LESSON** *(found Dec 25)* Stage mode, Stage settings and On stage have no Help lesson or Show me
  walkthrough, so Find offers Take me there but no Show me how for them (Help's Gig night group already names
  'stage-mode' and 'on-stage'). *Who gets stuck:* a musician who finds Stage mode but doesn't know Start, the click and
  the pedal. *Proof:* a Show me walkthrough for Stage mode; Find's Stage mode card shows Show me how (FIND2 checks the
  lesson exists).
- [x] **FIND-BACK** *(found Dec 25; done Dec 25 in CLOSE-BACK-ALL)* After Take me there, nothing led back to the
  search if it was the wrong place. *Fix:* closing the screen Take me there opened (its ×, or Back) brings Find back with
  the same words, scrolled where it was; one more Back closes Find onto Home ⋮ (or Help, from Help's search). No extra
  pill: the screen's own × and the phone's Back do it (js/oot-back.js, the shared history). *Proof:* CB7.
- [ ] **FIND-ITEM-MENUS** *(found Dec 25)* The completeness check reads the tab, setlist and gig ⋮ menus; the smaller
  per-item ⋮ menus (a song's, a bandmate's, a day card's event) are covered by hand (remove-member, my-phone,
  change-rehearsal) and a new item there isn't caught. *Proof:* FIND1 also reads _ootMemberMenu and the song editor's ⋮.

## CLOSE-BACK-ALL: a way out of every screen, and Back that never glitches (the bandleader, Dec 25)

"i went to home tab, menu, scrolled down to create andother band, swiped to go back since there's not close button.
swiping was fragile, glitched, the closed the app on 2nd or 3rd swipe ... why doesnt this screen have a close buton....
this is the 2nd instance of this type of thing. have you're team review the app and fix this issue in every screen that
needs it." Then: "when i tap an item, and then close that item ... i should be taken back to the open help menu where i
navigated from." Audit and table: [CLOSE-BACK-AUDIT.md](CLOSE-BACK-AUDIT.md).

- [x] **CLOSE-BACK-ALL** *Who got stuck:* the bandleader on Home ⋮ → Create another band (no ×; Back did nothing; the 2nd
  or 3rd swipe closed the app), and anyone on a screen Back didn't know about.
  - *Cause (swipe):* the start-up trap pushed 3 history entries without a tap and 1 more inside every Back; Chrome skips
    entries a page adds without a tap, so swipes in a row ran out of entries and left the app. *Fix:* one entry per open
    layer, added at the tap that opened it; a Back never pushes unless a layer is still open with no entry for it;
    scroll restoration off (js/oot-back.js; `_ootBackLevels`, `_ootGenericLayers` in js/oot-app.js).
  - *Cause (no way out):* Create another band, Switch band and the 3-band notice had only a text link at the bottom;
    Back's hand-made list of screens missed What's new, App version, the lyrics editor and others. *Fix:* the standard ×
    top right on those three (‹ Back top left from Switch band → Create, and on Sign in / Create your account before
    sign-in); Back finds any screen laid over the app by one rule.
  - *Return:* closing a screen opened from a ⋮ menu, Find or Help's search brings that place back as it was.
  - Stage mode is handled separately (STAGE-GIG-FIXES); Back keeps it in step.
  - *Proof:* closeback.browser.test.mjs CB1–CB7 (every ⋮ row in every tab, as bandleader and musician; screens from
    cards, lists, Help and inside screens; three rapid Backs; Find and Help's search), plus backnav, help, find,
    menuwalk, interaction, onboarding, stagegig.
- [x] **CLOSE-BACK-PAYTERMS** *(found Dec 25 by the walk)* Gig page → + Add payment terms, then Back with nothing typed,
  asks "Discard changes?". *Who gets stuck:* a bandleader who opens it to look. *Fixed* (Dec 25, the lead session's
  overnight call under the bandleader's delegation): with no terms saved, opening the empty Payment section is not a
  change by itself (its hidden on/off mirror is marked data-save-ignore in js/oot-pay-terms.js, and the gig editor's
  snapshot in js/oot-app.js skips such fields); an amount typed or a choice made still asks, and Remove payment terms on
  saved terms still counts. *Proof:* payterms PAYTERMS3 (closes with no prompt; typed $500, it asks Discard changes?),
  which fails on the old code ("Discard changes? You changed this gig but haven't saved it.").
- [x] **ONB-BACK-TWICE** *(Dec 25, CLOSE-BACK-AUDIT's "for a yes"; the lead session's overnight call under the
  bandleader's delegation)* Create another band, Switch band and the 3-band limit had the new × top right and still
  their old text link at the foot ("Back to my band" / "Back"): two ways out of one screen. *Fixed:* inside the app the
  foot link is gone; the × (and ‹ Back from Switch band → Create) is the way back, and the phone's Back takes it.
  Before the app has started (a new account), these screens keep Sign out and the band-limit's Back as before.
  *Proof:* closeback CB1/CB2 (oneWayOut: the ×, no foot link), upgrade (the band-limit screen closes with its ×);
  samples/audit-fixes-dec25/create-band-one-way-out-before-after.jpg, switch-band-one-way-out-before-after.jpg.
- [x] **CLOSE-BACK-STAGE-RETURN** *(decision, Dec 25)* Stage mode is the one exception to "closing brings the ⋮ back":
  after a song or a set the band lands on the setlist it played (as STAGE-GIG-FIXES built it), not on a menu it would
  have to close mid-gig. *Proof:* GIG2 ("back on the setlist it came from").
- [x] **CLOSE-BACK-DONE** *(found Dec 25 by the CI run on 2518890: 14 browser tests stuck behind a menu)* After the
  return-to-menu landed, finishing a job on a screen opened from a ⋮ menu brought the menu back over the result.
  *Who got stuck:* a bandleader making a flyer (⋮ → Edit words or Change the look → **Done**, labelled "Done, back to
  the flyer") found Flyer options laid over the poster, so Save, Share and Size were covered until they closed it; a
  leader who posted an announcement and closed the sheet found Home ⋮ over the new banner; Songs ⋮ → Find missing
  details → filled → closed brought Songs ⋮ back; a schedule sent to band chat within a second of closing an earlier
  preview brought Calendar ⋮ back. *Fixed* (js/oot-back.js): Done ends the job (no menu); a success note (Posted,
  Saved, Sent, Copied, Shared, Published, Created, Booked, Added, Invited) on that screen ends it too; a close counts
  only when made after the row was tapped; a tap on the page in the moment before the menu comes back keeps it closed;
  a Back or × pressed the instant a screen came up still returns to its menu (CB1 was timing-dependent). ×, Cancel,
  Back, Escape and a tap outside still bring the menu back (Help → × → Home ⋮, as the overview lesson shows).
  *Proof:* flyer files (FK1, FS1, FS3, FQ1, BF1, BF2, OA1, CH3, SS1, GF1, GC2, TUT-Y), TUT-ANN, LOOK1, SH1, CB1.
- [x] **BACK-URL** *(found Dec 25 by OB1)* The history entries pushed while the join screen showed kept the invitation
  in their address; when the screen closed and its entries were given back, the address bar went back to
  `?join=…&band=…`. *Who got stuck:* a drummer who just joined and later reloads or reopens the tab: the invitation
  screen again. *Fixed:* every Back (and every entry given back) keeps the address the app last made. *Proof:* OB1
  ("the invitation is removed from the address bar").
- [x] **FIND-ENTRY-CONTRAST / ONB-TOPBACK-CONTRAST** *(found Dec 25 by DA1/PA1)* Home ⋮'s Find anything entry
  ("· try stage, lyrics, pay", 4.41:1) and the ‹ Back on Create your account (4.01:1) were below WCAG AA in dark mode.
  *Who got stuck:* anyone reading in sunlight or with low vision. *Fixed:* #cdd8ea (5.2:1) and #c4ddff (5.4:1).
  *Proof:* DA1, PA1.

- [x] **MENU-RETURN-FLASH** *(the bandleader, Dec 26, on his Android phone, live app)* "Open the ⋮ menu, select a menu
  item; when I close that item, it first flashes the tab I'm on (the page of the tab shows for about half a second) and
  then the menu comes up. It almost has a glitch." *Who got stuck:* everyone closing a screen opened from a ⋮ menu (Home,
  Calendar, Songs, Setlists, Pay; seen on 3 tabs and 5 rows, every time).
  - *Cause:* the return to the menu (CLOSE-BACK-ALL) waited before putting the menu back: the screen's going was noticed
    by a timer (up to 60 ms after it went), then looked at again 200 ms later in case it was only redrawing. For that
    time the bare tab showed. *Fix (js/oot-back.js):* when the person closed the screen themselves (its ×, Cancel, a tap
    outside, Escape or Back, after the row was tapped), the menu is put back in the same moment the screen goes, before
    the next frame is drawn; the page observer looks at once instead of on the next timer. Closes that weren't the
    person's (a Save, a Send, a redraw) keep the second look. The menus have no open animation, so none replays.
  - *Measured* (frames sampled from the × tap until the menu is back, 412 × 860 with touch, two rows each on Home,
    Calendar, Songs, Setlists and Pay ⋮): before, 12–13 frames (200–216 ms) of bare tab on every row, 9–16 frames
    (233–332 ms) with the CPU slowed 4×, and 1–13 frames (up to 299 ms) closing with the phone's Back; after, 0 frames on
    every row in all three (menu back 1–31 ms after the tap).
  - *Unchanged:* Done, Save and Send don't bring the menu back; a tab tap or another band cancels it; Stage mode closes
    onto its setlist; Find and Help's search returns.
  - *Proof:* menuflash.browser.test.mjs (fails on the old code: 13 bare frames), plus closeback, menureopen, backnav,
    closebuttons, find, help, sheetfade, interaction and the other close-back tests.

### Dec 25 audit (independent auditor; ledger in [DEC25-LEDGER.md](DEC25-LEDGER.md))

- [x] **OFFLINE-LIVE-STAMP** *(found Dec 25 by the audit; a fix to a published feature, OFFLINE-SHOW)* The live build
  stamps every script and style with `?v=<sha>`, and the offline copy refused any address with a query, so on the live
  app it kept only the page and the icons. *Who got stuck:* a musician who opens the installed app at a venue with no
  signal: a blank app instead of the setlist (the "Play the show with no signal" promise held only on test builds).
  *Fixed* (64f620c): the copy keeps `?v=<7–40 hex>` addresses exactly, still never answers the update check (`?_v=`)
  or any other query, and drops an older version's stamped files once the new page is kept. *Proof:* unit OFF6 (fails
  on the old worker); a built live copy served locally kept 130 files (126 stamped, was 4) and opened the app with the
  network cut; after a version change the old stamps were removed. Goes out with the next publish.
- [ ] **TUT-OLD-BAND-PHOTO** *(found Dec 25)* 20 lessons show Home with the lesson band's pre-Dec 24 concert photo; 5
  show the current stage photo, so Home's look changes from one lesson to the next. Old drummer "Ed Brooks" in 5.
  List per lesson: LESSONS-STATUS.md "Audit Dec 25". *Who gets stuck:* nobody is blocked; it looks unfinished to a
  paying customer watching two lessons in a row. *Proof:* each re-film on the current fixture; the kit check below.
- [x] **TS-BAND-PHOTO** *(found Dec 25; kit gap)* Nothing checks Home's band photo in a lesson, and `LOGO_LESSONS`
  misses `announcement` (it opens Home ⋮ with the old wordmark). *Proof:* the kit stamps the band photo's hash into
  `tutorials/<id>.json` and a TS check fails on a lesson filmed with another; `announcement` added to LOGO_LESSONS
  (TS-LOGO then lists it as a todo until re-filmed). *Done* in 3909420 by the lessons agent: TS-PHOTO stamps the lesson
  band's photo into each cut, and `announcement` is in LOGO_LESSONS (the audit-fix pass checked and left it as is).
- [x] **PUBLISH-ASSIST-CLEANUP** *(found Dec 25, minor)* publish-live.yml's clean-up step removes production/push.json
  but not production/assist.json. The runner is thrown away after each run, so nothing leaks today; it only matters if
  the job ever runs on a kept machine. *Fixed* (Dec 25, lead session's overnight call): the "Remove the private inputs
  from the runner" step lists production/assist.json after push.json; nothing else in the workflow changed. *Proof:*
  the clean-up line lists assist.json.
- [x] **HOME-COUNT-LIGHT** *(found Dec 25 by the audit's Home stress walk)* In light mode Home's NEEDS YOU count was a
  blank red dot (the gold heading's text fill was inherited by the figure), and the lone "Needs my attention" count was
  maroon on red. *Who got stuck:* a bandleader in light mode sees that something needs them but not how many. *Fixed*
  in css/oot-accounts.css: the count sets its own white figure. *Proof:* audit-dec25-walk records every Home count's
  fill colour (white in dark and light; gold and maroon before); samples/dec25-audit/needs-you-count-light-before-after.jpg.
- [x] **HOME-VOTE-TWICE** *(found Dec 25; his call, touches a filmed lesson)* A musician who owes a rehearsal vote sees it
  twice on Home: the REHEARSAL VOTE row ("Your vote needed") and NEEDS YOU ("1 rehearsal response needed", the r838
  cue, older than the Dec 14 vote row). *Who gets stuck:* nobody is blocked; Home reads busier than it is. *Proof:* the
  cue steps aside while the vote row shows the same proposal, and "Find a rehearsal date" is re-filmed to tap the vote
  row (it teaches the cue today).
- [x] **NEWHERE-CLOSE-DARK** *(found Dec 25; done Dec 25 in CLOSE-BACK-ALL)* The New-here banner's × in dark mode was a
  faint see-through circle over the band photo; light mode's is solid. *Fix:* over a photo the shared close is solid in
  dark too (js/oot-newhere.js); same size and place. *Proof:* CB5 (solid, 40 px, dark and light; samples/close-back/
  after-new-here-close-dark.png and -light.png). *Who gets stuck:* a new member who wants the banner gone and can't spot the ×.
  cue, older than the Dec 14 vote row). *Who gets stuck:* nobody is blocked; Home reads busier than it is. *Fixed*
  (Dec 25, the lead session's overnight call under the bandleader's delegation): while the REHEARSAL VOTE pill or strip
  says "Your vote needed", the cue over the logo steps aside (js/oot-app.js `_ootRenderTwin`, body class
  `oot-vote-cue-aside`) and NEEDS YOU leaves it out of its list and count (js/oot-home-needs.js). The vote row is the
  one kept: it names the date, sits in the rehearsal's own place and opens the same proposal. The cue returns whenever
  the row isn't asking; Calendar's tab badge and ACTION NEEDED line are unchanged; the leader's Home (Waiting on …) is
  unchanged. *Proof:* homevote HV1 (Dana's pill and strip: cue hidden, not in NEEDS YOU; Pat's Home: nothing set
  aside), proposal-ink, guide-propose-rehearsal and tutorial-proposerehearsal now vote from the pill;
  samples/audit-fixes-dec25/home-vote-twice-musician-before-after.jpg and home-vote-twice-leader-unchanged.jpg.
  **Still to do:** "Find a rehearsal date" is re-filmed to tap the pill (its test and script line are updated;
  LESSONS-STATUS row 11).
- [ ] **NEWHERE-CLOSE-DARK** *(found Dec 25)* The New-here banner's × in dark mode is a faint see-through circle over the
  band photo; light mode's is solid. *Who gets stuck:* a new member who wants the banner gone and can't spot the ×.
  *Proof:* the × reads at 3:1 against the photo in dark mode (samples/dec25-audit/new-here-close-dark-vs-light.jpg).
- [x] **PAY-MUSICIAN-SAME-NUMBER** *(found Dec 25; a visual proposal)* A musician's Pay shows "This year $970.00" and
  "Your cut $970.00 · all gigs" side by side, the same figure until pay spans two years. *Who gets stuck:* nobody; it
  reads as a duplicate. *Fixed* (Dec 25, the lead session's overnight call under the bandleader's delegation): a
  musician's Pay shows one card across the row, **Your cut** (the label the leader's card already uses), with "all
  gigs" under it, or this year's part ("$600.00 in 2026") once pay spans two years, so nothing is lost. An "Owed to
  you" card was tried and dropped: the Your balance pill just below already says "Band owes you $X", so it would have
  put one figure on the screen twice; "Last gig" equals Your cut for a new musician's first payout. Owners and admins
  (and everyone, when the band's pay is open) still see Band total and Your cut. Only the musician's own money shows,
  as before. *Proof:* payprivate, payopen, payshares, subpay, pay-contacts and leave-delete;
  samples/audit-fixes-dec25/pay-musician-same-number-before-after.jpg and pay-leader-unchanged.jpg.

## DUPLICATES-REVIEW: no accidental duplicates, judged one by one (the bandleader, Dec 25)

"Nothing should be duplicated unless it's meant to be, unless it makes sense ... I need you to make a judgment call."
The whole app was walked at phone size as the bandleader and as a musician; every repeat is decided in
[DUPLICATES-REVIEW.md](DUPLICATES-REVIEW.md): 22 kept (with why), 2 merged, 5 sent to the agents changing those areas.

- [x] **DUP-SEARCH-MENU** One search box per screen, and no menu with the same words twice, on every screen and ⋮ menu
  of the walk. *Proof:* dupwalk.browser.test.mjs DUP2 (bandleader) and DUP3 (musician). Other repeats are judged, not
  tested, because many are right (a card action and its ⋮ entry, a Home reminder that opens the real screen).
- [x] **DUP-IPHONE-ALERTS** *Who got stuck:* a new musician on an iPhone in Safari. They were asked "Get band alerts on
  this phone? … alerts need GigLine on your Home Screen", tapped Not now, and seconds later got "Add GigLine to your
  Home Screen … to send you phone alerts". On a slow phone the two could open on top of each other.
  - *Fix:* on an iPhone tab the Home Screen steps are the one ask; the offer waits while they're on screen, due, or put
    off. Once the app runs from the Home Screen, Turn on alerts is offered as before.
  - *Proof:* DUP4 (the first minute in order; reopened after Not now: nothing asks again; the offer never opens over the
    steps), AL1, AL3, AL4, IOSI1.
- [x] **DUP-LYRICS-WORD** Song details had "♪ Lyrics" (a web page link) beside the new Lyrics for Stage mode card (the
  band's words). *Who got stuck:* a musician tapping Lyrics to edit them and landing on a web page. *Fix:* "♪ Lyrics
  page" / "♪ Find lyrics page". *Proof:* LYR1, LOOK3, PB1; pictures samples/duplicates/side-song-details*.png.
- [ ] **DUP-STAGE-NOTICES** *(sent to the Stage mode agent)* Stage mode shows "Not timed yet · the words will scroll at
  an even pace" above "No tempo saved … the lyrics move only when you tap": two notices that contradict each other. *Who
  gets stuck:* a singer before the first song, not knowing whether to tap. *Proof:* one line in Stage mode for a song
  with neither tempo nor timing, and it says what will happen.
- [ ] **DUP-SETLIST-NOTICES** *(sent to the Stage mode agent)* An open setlist stacks "1 song has no tempo · Fix" and "2
  songs need a length · Find missing lengths" as two cards with two buttons. *Proof:* one "missing details" card with
  one button that covers both.
- [ ] **DUP-STAGE-SETLIST-NAME** *(sent to the Stage mode agent)* Setlist ⋮ "Stage setlist" (the printable copy) reads as
  a twin of "Stage mode". *Proof:* renamed "Printable setlist" in the ⋮, Find and the lessons.
- [ ] **DUP-CLOSEBACK-LEFTOVER** *(sent to the close/Back agent; their uncommitted work, not HEAD)* After Stage mode
  closes, the "Setlist actions" ⋮ stays in the page, hidden under the app, and its × can't be tapped. *Proof:*
  dupwalk DUP2/DUP3 pass with CLOSE-BACK-ALL in (they read every ⋮ menu after Stage mode).

## TABLETS: GigLine on iPads and Android tablets (the bandleader, Dec 25)

"We also need to make sure this is going to work on Android tablets and iPads." Walked from nothing: Pat starts the
lesson band on an iPad Pro 11, Sam joins on a Galaxy Tab S4, then every tab, every ⋮ row (owner and musician), Help
with a lesson playing, Find anything, Stage mode, Play along, the flyer editor, a gig offer, the invitation page,
create account and sign-in, on iPad mini, iPad Pro 11 and Galaxy Tab S4 (upright and sideways), iPad (gen 7) and an
800 x 1280 Android tablet (both ways), in dark and light, turning the tablet with Stage mode, Play along, Help and a ⋮
menu open. Tool: `workspace-proof/browser/tablet-walk.mjs`; test: `browser/tablets.browser.test.mjs` (TAB1–TAB3);
pictures: `samples/tablets/`.

What the walk found: the app is a 480 px column centred on the screen, and at every size and both ways nothing scrolls
sideways, nothing is cut off past the edges, the tab bar is on screen and tappable, every sheet and screen opened from a
⋮ fits the screen with its × on screen and tappable, and turning the tablet keeps them so. Stage mode and Play along
already use the whole screen (Play along puts the player beside the words when sideways). Lesson videos play at
538 px wide in Help on every tablet. Text under 13 px and controls under 44 px occur at the same counts on a phone
(412 x 915) as on the tablets (e.g. Calendar 23 / 3 on both): app-wide, not tablet problems (phone audits own them).

- [x] **TABLET-IPAD-ALERTS** An iPad whose Safari reports a Mac (iPadOS 13 and later ask for desktop sites:
  "Macintosh" with a touch screen) was not treated as iOS by the alerts code. *Who got stuck:* a musician on an iPad in
  Safari: right after starting or joining, "Get band alerts on this phone? Turn on alerts" popped up, which can't work in
  a Safari tab on iPad, and while it was up the Add to Home Screen steps never showed; My notifications said "Off for
  this phone" with Turn on phone alerts. *Fix:* one check for iPhone, iPad and iPod including the Mac-reporting iPad
  (`_ootIsAppleTouch()` in index.html), used by the alerts state, the Install steps, Open in Maps (Apple Maps on iPad)
  and the stuck-update help (Safari's steps, not Chrome's). *Proof:* TAB3 fails on the previous build ("not offered
  Turn on alerts in a Safari tab") and passes now; AL1, AL3, AL4 and IOSI1 (phones) still pass. Pictures:
  `samples/tablets/ipad-alerts-before-after-{dark,light}.png`.
- [x] **TABLET-IPAD-WORDING** On any iPad, My notifications and the alerts offer said "On iPhone, alerts need GigLine on
  your Home Screen (iOS 16.4 or later)". *Fix:* "On iPad, … (iPadOS 16.4 or later)" on an iPad; iPhones read exactly as
  before. "Can't show alerts" and "blocked" help now say "iPhone or iPad", and How phone alerts work says "on iPhone
  and iPad … (iOS or iPadOS 16.4 or later)". *Proof:* TAB3.
- [ ] **TABLET-PHONE-WORDS** On a tablet the app still says "this phone" (Phone alerts on this phone, Get band alerts
  on this phone?, Your phone's settings). *Who gets stuck:* nobody is blocked; it reads oddly to a bandleader on an iPad.
  Not changed: wording across many screens and lessons (some lessons show it). *Proof of a fix:* "this device" or the
  device's own word on a tablet, with the lessons that show it re-filmed or left as phone footage.
- [ ] **TABLET-ERRORLOG-OS** A problem report sent from an iPad that reports a Mac says "Safari · Mac"
  (`js/oot-error-log.js` browserOf reads the user agent only). *Who gets stuck:* whoever reads Send feedback reports
  (Rich), looking for a Mac bug that is an iPad one. *Proof of a fix:* a unit test where a Macintosh user agent with
  touch reads "iOS".
- [ ] **TABLET-LAYOUT-APP (recommendation, Dec 25)** Pictures of the simplest change, a wider column (up to 720 px on
  tablets), are in `samples/tablets/proposal-wider-column-*.png`. It fits without breaking anything measured, but it
  only stretches the phone layout: Home's band photo is cropped tighter sideways, the logo panel gets wider empty sides,
  and lists get long empty rows. **Recommendation:** keep the 480 px column for now (it works everywhere, as measured)
  and do a real tablet design pass later (two panes sideways: Calendar month beside the day, Songs or Setlists list
  beside the open item, Chat threads beside the conversation), designed with the design team and shown to Rich first.
  Not applied; needs Rich's yes.
- [ ] **TABLET-REAL-DEVICE** Proven in desktop Chromium with tablet screens and user agents only. Rich (or a beta
  tester) on a real iPad with iPadOS 16.4 or later, in Safari: start or open the band; the first pop-up should be "Add
  GigLine to your Home Screen … On iPad", with Share at the top right; Home ⋮ → My notifications should say "On iPad,
  alerts need GigLine on your Home Screen"; then add it to the Home Screen, open it from the icon, turn alerts on and
  send a test alert from another phone. On an Android tablet in Chrome: Install, open from the icon, turn alerts on,
  test alert; then hold it sideways (the installed app may turn since TABLET-ROTATE, Dec 25), and a phone too. On both: Stage mode on a
  stand sideways, and a lesson video in Help. *Proof:* his note of what he saw on each.

### START-HERE (Dec 25, Help's Start here redesign: adjacent gaps found, not fixed in that slice)
- [ ] **START-HERE-REVOICE** Five filmed lessons name the wrong next lesson after Start here's new order (profile-photo,
  pay-me, pay, settle-up, notifications; exact lines in LESSONS-STATUS.md). **Who gets stuck:** anyone watching in
  order hears "Next: Read reminders…" and gets Tell the band how to pay you. **Proof:** TS1 passes.
- [ ] **START-HERE-ANDROID-ONE-TAP** Get GigLine on your phone shows Android the browser-menu steps (⋮ → Install app),
  but Chrome often offers a one-tap install (the app already keeps its `beforeinstallprompt`, index.html, for the
  welcome flow). **Who gets stuck:** an Android musician who can't find Install app in the ⋮. **Proof:** a browser
  test where the card shows an Install button only when the prompt was kept, and tapping it calls the prompt.
- [ ] **START-HERE-SHOWME-TICK** A lesson with a video and a Show me keeps one tick: finishing the walkthrough shows
  "✓ Watched" on the video row too. **Who gets stuck:** nobody is blocked; the tick reads "watched" for a video not
  watched. **Proof:** a row shows "✓ Done" after the walkthrough and "✓ Watched" only after the video.
- [x] **START-HERE-PAYME-CARD-TITLE** The pay-me walkthrough's card header said "How to pay me" (the Pay ⋮ label)
  while Help's row is "Tell the band how to pay you". **Fixed in START-HERE:** the header uses Help's title, as the
  other guides do; GD-PAYME reads it.

- [x] **WN-NEW-PILL-BLANK (Dec 26, found on the bandleader's phone after the efd982b publish).** What's New showed an empty
  gold pill beside the newest date: the shared section-title rule (css/oot-menu-consistency.css) sets
  -webkit-text-fill-color on `.wn-date`, which the "New" tag inherited, so the word was gold on gold. Fix: `.wn-tag` sets its
  own text-fill colour (css/oot-accounts.css). Proof: computed colour #0d2050 on #f5c518 in dark and light. Who got
  stuck: everyone opening What's New after an update. Goes live with the next publish.

- [x] **REH-PROPOSAL-ALERT-PATHS (Dec 26, the bandleader asked whether a rehearsal proposal alerts phones).** Every way to
  propose (Calendar ⋮ → Rehearsal proposals → + Propose, Calendar ⋮ → New proposal, Home ⋮ → Assistant, which opens and
  fills the same form) saves through `_ootRehSubmitForm`, which POSTs `proposal-posted`; the sender alerts each bandmate who
  owes a vote ("<band>: <first name> proposed a rehearsal"), never the proposer. Found on the way: the Nudge sheet still said
  "Phone alerts aren't set up for private bands yet" although the nudge does send one, and its toast listed names in send
  order. **Fixed:** the sheet says a phone alert goes with it (only when the sender is set up), and the names read A to Z.
  **Proof:** browser/assistpush.browser.test.mjs (AP1) captures the app's POST and the alerts. Who got stuck: a leader
  told nudges don't reach phones. Goes live with the next publish.
## ASSIST-ON-ANDROID: the bandleader's first real gig through the Assistant (Dec 26)
He dictated a gig at "The Canyon Club" on his Android phone (live build efd982b, gpt-oss-120b, confirm card on), tapped
"Not quite: change type", picked Gig offer ("gig proposal"), then Open the form, then the form's send button. Walked
again locally on a 390 × 844 phone and a 360-wide Android (emulators, a fictional band, the worker in stub mode):
`workspace-proof/browser/assist-ai.browser.test.mjs` AI7. Before and after pictures, dark and light:
`samples/assistant-layout/`. None of this is live until the next publish (the bandleader's yes).
- [x] **ASSIST-VENUE-MISSED** The date, load-in, start and pay were read; the club wasn't, twice. **Causes (four):**
  (1) the rules' venue reader (js/oot-assist-parse.js `venueFromWords`) took "at The Canyon Club" as starting with the
  word "The" and threw it away (its not-a-venue list has "the"; only a lowercase "the" was skipped); (2) it reads only
  Capitalised Words after "at", so a keyboard mic's "the canyon Club" or a venue said first ("The Canyon Club, January
  9…") was never read; (3) "Not quite: change type" read the words again with the rules ONLY, throwing away everything
  the AI had read (its venue included), so whatever the rules missed vanished from the Gig offer; (4) `PARSE.combine`
  dropped the AI's fields whenever its form and the chosen form differed, even gig ↔ gig offer. Also found on the way:
  "start time 8" (a bare number after "start time" or "load in time") wasn't a time, and "gig proposal" didn't name the
  Gig offer. **Fixed:** a venue is also read from a name before club, hall, lodge, saloon, bar, tavern, room, barn… in any
  capitals and anywhere (title-cased, no leading The: "Canyon Club"); a capital The is skipped; a full stop ends a name
  ("…Club. Date is…"); a gig, a gig offer and a musician's gig idea share the AI's venue, times and pay when the form
  changes (only the chosen form's own keys); "Not quite" passes the AI's answer along (no second AI request); "start
  time 8" is 8 PM; "gig proposal" / "propose a gig" is the Gig offer. The worker's prompt says a dictated venue is the
  venue (+159 characters, about 40 tokens a request). **Who got stuck:** anyone dictating a venue the band hasn't saved. **Proof:** tuning cases
  v01–v08 (`tools/assist-eval/cases.mjs`) 32/32 gig fields, nothing else in the tuning or blind sets moved (rules-only:
  tuning 389/392, A 49/50, B 12/20, C 17/20, D 16/20, E 17/20, as before; 25 more venues read across all 355 messages,
  none wrong); unit test "ASSIST-VENUE-MISSED" in assist-parse and worker tests; AI7 (three dictations, the club on the
  card, through "Not quite", in the form, on Sam's Home). Real model: set V (tuning, ASSIST-BLIND-TEST.md) sent once on
  gpt-oss-120b through assist-eval.yml, capped at 1,200 Neurons: **8/8** (right action 8/8, nothing invented 8/8,
  nothing missed 8/8; 788 Neurons; run on ff9a3c6).
- [x] **ASSIST-CHOICE-OUT-OF-VIEW** "Which form is it?" and its buttons were under the words box and, on his phone, below
  the fold (with the keyboard up, the sheet's visible part is little more than the box); he had to scroll and nothing
  said what to do. **Cause:** the question was scrolled only "nearest" (counted the part behind the pinned footer as
  seen) and the keyboard stayed up. **Fixed (Assistant screen only, its own colours):** a question, the choice of forms
  and the confirm card scroll to the top of the sheet's view, under its header, unless already wholly in view above the
  footer; the words box loses focus so the keyboard goes down; each has a one-line hint ("Pick one to fill in:", "Your
  words could mean either. Tap the right one:", "Check it, then tap Open the form. You can change anything there."); a new
  question fades in so it reads as new. **Proof:** AI7 checks the box and every button inside the visible sheet at
  360 × 740, 360 × 560 and 390 × 844. **Not provable here:** a real Android keyboard (Chromium has none); see
  ASSIST-REAL-ANDROID below.
- [x] **ASSIST-TAP-FEEDBACK** No visual cue that a tap registered ("not smooth, not polished, clunky"). **Cause:** the tapped
  choice hid the whole box at once and the next card was drawn in the same place, looking unchanged; Open the form gave no
  pressed state. **Fixed:** the tapped choice stays pressed (gold edge), the others dim and disable, a spinner says
  "Filling in…", and the next step fades in a quarter-second later; Open the form turns into "Opening the form…" with a
  spinner, then the form replaces the Assistant in one frame (no blank gap); Fill the form shows a spinner with
  "Reading…"; each field the Assistant filled glows gold for a moment as the form opens (none with reduced motion).
  **Proof:** AI7 records the screen at the moment of each tap (pressed, others disabled, "Filling in…"; "Opening the
  form…", disabled) and the glow on the filled fields.
- [x] **ASSIST-FILL-GUIDE** The form didn't say what the Assistant did or what was left. **Fixed:** the note at the top of
  a form the Assistant filled reads "The Assistant filled in 5 things, marked in gold. Check them and add anything
  missing." and, while a required field is empty, ": the field marked Needs you is still empty." (Needs you already
  marks it). Fills that don't come from the Assistant (an offer's Book it) keep "From your message". **Proof:** AI7.
- [x] **SEND-TO-BAND-LABEL** "Send to band" on the Gig offer form sounded like texting or emailing; it posts the offer to the
  band in the app (Home, plus a phone alert). **Fixed:** the button is **Post to the band** (as Announcements' button
  already is), with one line under it: "Your bandmates see it on Home and answer In, Maybe or Out." The form is the same
  from Calendar, Calendar ⋮ and the Assistant, so all three read the same; the Assistant's registry says the same.
  Checked and left: Flyer's "Send to band chat" (names the chat it posts to), Pay me back's "Send request" (a request the
  owners and admins approve), the rehearsal's "Post proposal". **Proof:** AI1, AI7, GO2, the tutorial-gigoffer story.
- [x] **ASSIST-EVERY-FORM** (Dec 26, a blackout date: "worked pretty well except for the same clunky interface") The fixes
  above are in the Assistant's shared steps, not the gig path: the hint lines, the question in view, the tap feedback,
  "Opening the form…", the glow and "The Assistant filled in N things…" apply to every form it fills (gig, gig offer,
  change a gig, payment terms, rehearsal, I'm busy, announcement, song suggestion, add songs, setlist, split pay, pay me
  back, flyer words). Save buttons checked: I'm busy's is **Mark unavailable** (says what it does), the rehearsal's **Post
  proposal**, Announcement's **Post to the band**, Pay me back's **Send request** (the owners and admins approve it); none changed. **Proof:** AI8
  (Rich on a 360 × 740 Android says a day he can't make with the weekday off by one: the question and the card in view
  with their hints, each tap answers at once, the form opens with the glow and "The Assistant filled in…", nothing written
  before Mark unavailable, the day busy on Sam's calendar); AI2 (rehearsal) and AI9 (pay me back) see the same note;
  blackout pictures in `samples/assistant-layout/`.
- [x] **AUTO-CAPS** (Dec 26) Dictated fields landed in lower case: a Pay me back's "cables that I bought", "bought for our
  last gig", a venue "The canyon Club"; fixing each first letter by hand "takes too much time". **Cause:** the app's one
  capitals rule (js/oot-text-case.js, CAPS-APOS, r750) was wired only to the song editor and Suggest a Song; the
  Assistant put its words in as said, and almost no field told the phone's keyboard to capitalise. **Fixed, folded into
  that same module (one system):** `caseFor` / `caseFields` case the Assistant's answer by field before the card or any
  form gets it: names (venue, title, song, artist, person, city, street) in Title Case, small words lower mid-title, capitals
  already there kept (AC/DC, VFW), "ac/dc" and "r&b" said in lower case made capitals; sentences (notes, what it was for,
  announcements) a capital first letter only; emails, web addresses, numbers, times and dates never touched. Every
  free-text field gets `autocapitalize` when first focused (words for names, sentences for notes, off for emails, links,
  handles, fees, phones and searches; a field that already says keeps its own), so Gboard and iOS dictation capitalise
  as you go; a name field left all in lower case is title-cased when you leave it (never while it has focus, never if you
  typed capitals). **Proof:** text-case unit tests (the four AUTO-CAPS tests: "the canyon club" → "The Canyon Club",
  "cables that I bought" → "Cables that I bought", "ac/dc tribute" → "AC/DC Tribute", "joe's bar & grill" → "Joe's Bar &
  Grill", an email untouched); AI9 (a Pay me back said in lower case lands "Cables that I bought"; on the Gig offer form
  the venue's keyboard is told words, notes sentences, the fee off; "the juniper lodge" stays as typed while focused and is
  "The Juniper Lodge" on leaving; "port FICTION" is left alone). **Not provable here:** a real phone keyboard honouring the
  attribute (see ASSIST-REAL-ANDROID).
- [ ] **GIG-OFFER-LESSON-REFILM** The Gig offer lesson's video still says and shows "Send to band" (line "send": "To ask
  the band, tap Send to band.", its caption in gig-offer.vtt, and the tap on camera). Its script.json now says "Post to
  the band" (the kit checks a quoted tap against the screen). **Who gets stuck:** a musician following the video looks
  for a button that's been renamed. **Proof:** the lesson re-filmed with the kit; its caption reads "Post to the band".
  No other lesson says "Send to band" (Flyer's "Send to band chat" is a different, unchanged button).
- [x] **GOF-PLACEHOLDER-LOOKS-FILLED** (item 3, what the form "looked like" after Fill form) With the venue missed, the empty
  Venue field showed its example "Elks Lodge" as brightly as a typed value, beside "Needs you", so the form looked filled
  with the wrong club; "Optional" looked like typed text too. **Fixed (Gig offer form only):** examples are dimmer and
  slanted, and the venue's says "e.g. Elks Lodge". **Proof:** AI7 (italic, a different colour from a value) and the
  pictures. The Back/close stack was checked on the same path: × on the filled form returns to Home, no Assistant left
  behind; the form keeps every filled field (venue, date, load-in, set time, fee).
- [ ] **REH-PLACEHOLDER-LOOKS-FILLED** The Propose rehearsal sheet shares the bright examples (css/oot-menu-consistency.css
  `#reh-sheet .fi2::placeholder` uses --sh-muted, near the value colour in dark). Outside the asked area: a proposal, with
  pictures, for the bandleader's yes. **Who gets stuck:** someone reading an empty Location as filled. **Proof:** the same
  check as AI7's placeholder assertion on the rehearsal form.
- [ ] **GOF-CLOSE-DISCARDS-SILENTLY** × on a Gig offer form the Assistant just filled closes it without "Discard changes?",
  and the fill is gone (the Assistant's words were already used). **Who gets stuck:** someone who taps × by mistake has
  to dictate again. **Proof:** a browser test: × on a filled offer asks first; Keep editing keeps every field.
- [ ] **ASSIST-BUSY-REASON** On the blackout walk, "I can't make it Saturday January 2, family thing" filled the date but the
  rules left the Note empty ("family thing" is the reason a bandmate sees on the Calendar); only the AI may read it.
  **Who gets stuck:** someone dictating why types it again. **Proof:** a tuning case (rules and real model) where a
  reason after a comma lands in the blackout's Note, nothing else in the tuning or blind sets moving.
- [x] **ASSIST-REDESIGN** (Dec 26, the bandleader's direction, built on Designer 2's flow; REQUESTS-LOG 448) **Opening
  screen:** "What are you looking to do?" over a list in the app's menu-row style, most-used first and filtered by role
  (one array, `ORDER` in js/oot-assist-ui.js, for his review: Gig offer, Book a gig, Propose a rehearsal, I'm busy, Make
  an announcement, Change a gig, Add songs, Suggest a song, Get paid back, Split gig pay, Draft a setlist, Write flyer
  words, then Payment terms and Ask about the band); "Or just tell me what's happening" under it as the fallback. **After
  picking:** the task as a chip at the top (tap to change), "Tap the box below and say the details normally, like you'd
  tell a bandmate.", an example for that task, the box (its placeholder says to tap the keyboard's mic), and a small
  ice-blue pill **Done — fill it in** (gold stays for posting to the band) that shows a spinner and "Filling in…" on the
  tap. A form opened from "Fill from a message", a draft, or words already given goes straight to the box. **The
  filled form (every form the Assistant fills):** "Filled in N things from your words. Check them, then add the rest.",
  with **Undo**; every empty field gets a soft glow ("The lit-up fields are empty: tap one to fill it in, or leave it."),
  which goes as soon as the field is tapped, typed in or not, and **Leave them blank** takes every glow off: a hint,
  never a blocker. "Needs you" is gone: a truly required field says **Required** (all fills). **Gig offer:** Post to the
  band, "Your bandmates get a phone alert and see it on Home, to answer In, Maybe or Out." **Proof:** AI1 (the list in
  order, the pick, the instruction and example, the pill), AI2 (a musician's list), AI7 (the glow, a tap takes one off,
  Leave them blank, Required), AI8 (blackout, the same note), AI9, ASSIST-P0 (Required), AP1. Pictures, before and after,
  gig offer and blackout, 390 and 360, dark and light: `samples/assistant-redesign/`. **Kept from the first fixes for the
  redesign to build on:** the hint lines on questions and the confirm card, a question scrolled under the header, the
  pressed/working state on every tap, "Opening the form…", the filled-field glow.
- [ ] **ASSIST-REDESIGN-ORDER** The list's order and labels are a draft for the bandleader's review (`ORDER`, `TASK`
  in js/oot-assist-ui.js). The musician's list also has Add songs (a musician may add songs) and Ask about the band.
  **Proof:** his yes, or the reorder he asks for, in AI1/AI2's expected lists.
- [ ] **ASSIST-POST-LINE-OTHER-FORMS** Only the Gig offer's button has the line saying who gets a phone alert; the
  rehearsal's Post proposal, an announcement's Post to the band and I'm busy's Mark unavailable don't say it yet.
  **Who gets stuck:** someone unsure whether bandmates are told. **Proof:** each form's line checked in its browser story.
- [ ] **ASSIST-LESSON-SCRIPT** No lesson films the Assistant yet (LESSONS-STATUS 20, "Ask the Assistant", is out of the
  catalogue until it's live); its script must use the new screen (the list, Done — fill it in, the lit-up fields).
  **Proof:** the lesson's script.json taps checked by the kit against the screen.
- [ ] **ASSIST-REAL-ANDROID** The keyboard going down and the question at the top are proven in desktop Chromium at
  phone sizes only. **Proof:** the bandleader (or a beta tester) on Android Chrome dictates a gig, taps Fill the form,
  and sees the card and its buttons without scrolling; then Not quite → the choices in view.

- [x] **CAL-MENU-OFFER-NAMES** (Dec 26, bandleader on his phone): Calendar ⋮ listed "Gig offer" and "Gig offers" one above the other, nearly the same word. Now "New gig offer" (+ icon, "A venue offered a date? Ask the band first") and "Gig offers" ("Who's in · open offers and history"), the same pattern as "New rehearsal proposal" / "Rehearsal proposals" above them. Who gets stuck: anyone reading the menu fast. Proof: guestui GU musician Calendar ⋮ list; CI.

## REH-VOTE-HOME-CARD: the rehearsal vote card on Home (the bandleader, Dec 26: "Yes build the rehearsal card like the pictures")
- [x] **REH-VOTE-HOME-CARD** A bandmate who owes a vote on an open rehearsal proposal had only a small red REHEARSAL VOTE
  tile on Home ("Your vote needed"), which opened the proposal's status, then Vote, then a sheet. **Built** as in the
  approved pictures (design-reh A2: Sam before voting, Sam after, Sam a day later, Pat): a blue card under the gig offer
  card, in its shape (js/oot-rehvote-card.js, loaded from index.html).
  - Owes a vote: "Rehearsal vote — can you make it?", the date, start time and place, "From Pat · N of M answered", a red
    left edge and a small red **Vote needed** tag, and Yes · Maybe · Can't that vote from Home through the vote sheet's
    own call (`_ootRehCastVote`, now shared by both). Several dates: **Choose dates ›** opens the existing vote sheet.
  - After voting: the same card shows "✓ You said Yes · N of M have answered" and **Change my answer** (the vote sheet,
    the answer chosen). No red, and not a toast-only state. 24 hours after the vote it folds into the small tile, which
    reads "You said Yes · N of M answered" (or the strip under the pills when a rehearsal is already booked).
  - The proposer, an owner or an admin: "Rehearsal vote · N of M answered", "Still to answer: Jo and Sam" (A to Z),
    **See who's in ›** (the proposal's status) and a small **Nudge Jo and Sam** link (the existing Nudge sheet; only for
    them, as before). Everyone answered: "Everyone has answered: confirm a date."
  - One card, as the gig offer card shows one offer: the proposal that asks me (soonest date first), else one I manage,
    else one I voted on in the last day; any other open proposals show as "N more open ›" (Rehearsal proposals).
  - It leaves Home when the proposal is confirmed, canceled or past (only open, live proposals are read). While it shows,
    the old red REHEARSAL VOTE tile state and the strip step aside (the empty rehearsal tile reads "Vote open above"), and
    the older "1 rehearsal response needed" cue stays aside while the card asks (HOME-VOTE-TWICE). Guests see no card.
  - Wording: the picture's tag said "Needs you"; the bandleader said on Dec 26 he doesn't like that word, so the tag
    reads **Vote needed** (the Calendar's own words for the same thing). Phone alerts are unchanged (774e4cf).
  - **Proof:** browser/rehvotecard.browser.test.mjs RVC1 (a fictional band built through the screens: Pat sends a gig
    offer and proposes one date; Sam's card under the gig offer card, Yes from Home, the answer line, Change my answer →
    Maybe; Pat's count, Still to answer, See who's in, Nudge; Sam's card folds 25 hours later (the phone's clock moved:
    named shortcut); confirmed, the card leaves Jo's and Pat's Home) and RVC2 (two dates: Choose dates → the sheet →
    "You answered both dates"). Updated for the card: homevote (HV1: the tile a day after voting, "All in · Pat picks",
    the strip with a rehearsal booked), proposal-ink, guide-propose-rehearsal, tutorial-proposerehearsal,
    tutorial-notifications. Pictures (not committed): the real app at 390 and 360 px, dark and light, before and after.
- [ ] **REH-VOTE-CARD-REFILM** Two filmed lessons show the old red REHEARSAL VOTE tile: **propose-rehearsal** (Find a
  rehearsal date everyone can make: Sam taps "Your vote needed", then Vote; Pat taps the pill's "All in · pick the date")
  and **notifications** (Read reminders and choose your alerts: the "reh" line rings the red REHEARSAL VOTE strip).
  propose-rehearsal's script is rewritten for the card (Choose dates; back on Home the card shows Sam's answer; Pat taps
  See who's in) and its test walks the new screens; the lines vote, count, stays2, ready and dots2 need new narration,
  and vote2, answers and closex are gone. notifications' line still fits the card (only the ringed thing changed).
  **Who gets stuck:** a musician watching either lesson looks for a red tile Home no longer shows. **Proof:**
  both re-filmed (OOT_RECORD_TUTORIAL=1), frame-reviewed under the HARD RULES, and TS-QUIET passes for them.
- [ ] **REH-VOTE-BY** The approved picture says "From Pat · vote by Fri, Jan 1", but a rehearsal proposal has no
  answer-by date (js/oot-rehearsal.js: only the dates themselves), so the card says "From Pat · N of M answered". **Who
  gets stuck:** a bandleader who wants answers before a set day has to say so in a Nudge note. **Proof of a fix:** an
  optional "Answer by" in New rehearsal proposal (as the gig offer has), stored on the proposal (a rules check that the
  field is allowed), shown on the card and the status, with reminders unchanged; a browser test that sets it and reads
  it on a bandmate's Home. Needs the bandleader's yes (a new field and the database rules).
- [ ] **GOF-NAMES-AND** Side by side on Pat's Home, the gig offer card lists "Still to answer: Jo, Sam" while the
  rehearsal card (as in the pictures) says "Jo and Sam". **Who gets stuck:** nobody; the two cards read differently.
  **Proof of a fix:** the gig offer card's list ends "and Sam" too (gigoffer.browser.test.mjs reads it). Not changed
  here: it's the gig offer card, outside this slice.

- [ ] **CAL-HOLIDAY-NAME** (Dec 26, bandleader: "today's Christmas but the calendar just says December 26th"; he later noted holidays already exist). Holidays exist (calendar-date-helpers.js getHolidayOn; 11 US federal), but Month shows only a 7px flag with no name, Agenda shows nothing, and the Next Up line naming them is hidden. Who gets stuck: anyone glancing at the calendar on a holiday. Fix proposal (needs his OK, visual): readable name on the Month cell + a quiet Agenda line. Proof: Dec 25 clock test, name visible in Month and Agenda.
- [ ] **DATE-UTC-SLICE** (found Dec 26): js/oot-app.js addMyAvail (~25051) pre-fills tomorrow on a US evening (old r968 form only); blackout ranges (~24956, 24995, 25076) use toISOString().slice(0,10) on local midnights, so east of UTC every day lands one day early. Who gets stuck: bands outside the US. Fix: use _ootLocalDateKey. Proof: unit test with TZ=Europe/Berlin.

- [x] **HELP-OVERVIEW-ALONE** (Dec 26, bandleader on his phone): "the overview tutorial alone at the top; Start here the first item in the next section, right above Your band & members." Start here moved inside All lessons as its first row, aligned with the rows under it (same left/right edges). Proof: help.browser HELP3 (order: overview, All lessons bar, topics; Start here first; edges line up), HELP1–4 pass.
- [x] **HELP-SHELF-REVIEW** (Dec 26): bandleader asks whether "What GigLine does best" at the bottom of Help is worth keeping; if kept, it must show the best features including the Assistant. Three designers reviewed. **Closed Dec 26, the bandleader: "get rid of the thumbnails down below."** The shelf is removed from js/oot-help.js (SHOWCASE, its markup, its tap wiring and its CSS in dark and light); Up next and the row descriptions stay, and the overview still stands alone at the top. Proof: help.browser HELP3 asserts no `.hlp-shelfw` / `.hlp-sc` and no "does best" heading, and still plays a lesson from its row with the search box stepping aside; help.unit HELP-U-PATHS asserts SHOWCASE is gone. HELP3's one shortcut is unchanged (jumping a video to its end through page.evaluate).

- [ ] **LESSON-SWITCH-NAME** (Dec 26, bandleader watching the overview): the top-right band button is "Bands" in the app, but three lessons still show and say "Switch": overview (0:35 "Tap Switch to choose a band"), second-band (3:13, 4:12, 4:17), remove-member (0:35). Hard rule "say it = show it": re-film all three. Batched with the re-films the in-flight Pay tab, Assistant, rehearsal vote card, Contacts and Calendar menu changes need, so the overview is filmed once on the build that will ship. Proof: kit checks + no "Switch" in the three .vtt files; frames show "Bands".

- [ ] **OVERVIEW-ASSISTANT** (Dec 26, bandleader: "you need to add the Assistant and it needs to be a highlight"). The overview re-film (batched with LESSON-SWITCH-NAME, after the Assistant redesign, Pay tab, rehearsal vote card, Contacts and Calendar menu land) gets a featured Assistant section: pick a task, say the details, the form fills itself, post. Also short beats for gig offers and rehearsal votes, which the overview never shows today. A standalone "Ask the Assistant" lesson is filmed at the same time. Follow TUTORIAL-STYLE HARD RULES (say it = show it; nothing sent until the form's own button). Proof: kit checks; the Assistant section is in the overview's chapter list.
- [x] **CAL-KEY-OVER-LOGO** (Dec 26, bandleader on his Android phone: "The calendar key is sitting on the logo; it
  moved. Fix it, move it back."). Cause: a81d55c (Dec 10) set `.oot-hero-actions{left:12px}` for every band
  (js/oot-event-cancel.js) but only the pill rule (css/oot-accounts.css) moves the key below the logo, so with no next
  gig or rehearsal the key sat on the logo; 4d23943 (Dec 25, sideways) left no room under the logo, so held sideways it
  sat on it even with the pills. Fixed: left and under the logo only while the pills show; otherwise top right (its
  spot before Dec 10) with the return button under it; sideways just left of the pills, return button left of the key.
  **Who got stuck:** every bandleader and bandmate with an uploaded logo and no next gig or rehearsal, and anyone holding
  the phone sideways. **Proof:** browser CKS1 (360, 412 upright, 800 sideways; with and without pills; another month;
  a bandmate's phone), which fails on the live build.
- [ ] **CAL-KEY-HOLIDAY** (Dec 26, bandleader: "the American flag represents holidays but that's not in the key").
  The key's sheet lists Holiday (the same flag as the month cell, .icon-usflag) and Birthday on live and on the branch;
  held sideways the sheet ran past the screen's bottom edge and Holiday (844 x 390) and Birthday were cut off. Fixed
  sideways: two columns, all seven rows in view (CKS1). Open: ask the bandleader whether he was holding the phone
  sideways; if Holiday was missing upright, a screenshot from his phone is needed (not reproduced at 360/412 upright).
  **Who gets stuck:** a musician who sees the flag on a date and can't find what it means. **Proof:** CKS1 reads every
  row in view upright and sideways and compares the key's flag picture with the month's.


- [x] **DELETE-CONSISTENCY** (Dec 26, bandleader: "There should always be a delete button: a trash can… sometimes it says
  Delete, sometimes it's a red trash can, sometimes both"). Inventory of all 29 delete/remove controls and the one
  standard: [DELETE-CONTROLS.md](DELETE-CONTROLS.md). **Standard:** on a sheet or detail screen, the round red trash can
  (`oot-trash`, js/oot-close.js `_ootTrashBtn` / `_ootTrashInHeader`: 40 px like the ×, red edge and filled glyph in
  `--oot-danger`, aria-label "Delete <thing>") in the header just left of the ×; in ⋮ menus the red Delete row, last
  (unchanged); the question "Delete <name>?" · what goes, for whom · "This can't be undone." · Delete / Keep it.
  **Shipped:** the component, the gig offer sheet (below), and Personal event Delete now asks first (it deleted at a
  tap). **Who got stuck:** a bandleader hunting for Delete because every screen draws it differently; a member who
  lost a personal entry to one tap. **Proof:** unit delete-controls DEL1–DEL4; browser gigofferdelete GOD1/GOD4 (the
  drawn can in the header before the ×, leader and sender), calendarviews (personal asks, Keep it). Shortcuts in those
  files are named there. **Still open (proposals with pictures, need a yes):** P1 Personal, P2 Unavailable, P3
  Important date (header can); P4 payout (with the Pay work); P5–P9 (row cans, glyphs, chat picker, old details modal, the
  question's picture). Each, when done, adds its sheet to DEL3's SHEETS list.
- [x] **GIGOFFER-SHEET-ACTIONS** (Dec 26, bandleader: "a pill in between two other big pills, it doesn't stand out…
  the whole thing just looks bad"). The gig offer sheet's body had five full-width buttons of three looks (Book it and
  Decline side by side, Change my answer, the red "Delete gig offer" pill, All gig offers). Now, like Proposal status:
  the trash can in the header; **Book it** the one solid button (full width); **Decline** and **Change my answer** one
  quiet row of equal outlined buttons (Decline in red words); the one help line; **All gig offers** quiet. "Decline
  this gig offer?" keeps its red-edged Decline offer. **Who got stuck:** a leader reading five buttons to find the one
  that books the gig, and Delete reading as one more choice. **Proof:** GOD1 reads the sheet's order and that Book it
  is the only filled button; GOD4 the sender's sheet; pictures in the bandleader's delete-pictures folder (before/after,
  dark and light, leader and sender). **Follow-up:** the gig offer lesson (tutorial-gigoffer) films this sheet: re-film
  it with the next lesson batch (its test still passes; only the look changed).

## MATES-CONTACTS-COMPACT: the Contacts strip and list on Mates (the bandleader, Dec 26: "Yes build the contacts, great design, let's go with the compact design")
- [x] **MATES-CONTACTS-COMPACT** Option A of design review C2, as approved in the pictures 03-A-closed, 04-A-opened,
  10-A-search-ra and 11-A-jump-R. **Strip:** 64px, CONTACTS and the chevron in a 40px round button styled like the
  roster's ⋮ (gold while open); no role chips and no count; a band with no contacts yet keeps the one line "Venues,
  sound, booking: the people you call". **Opened list:** the "Show" role picker is gone; contacts are A to Z by first
  name ("The" skipped, accents ignored, anything not a letter under #); from 8 contacts a search box sticks under the
  strip (name, role, venue, email, or three or more digits of a phone number; words match where a word starts; name
  matches first, then the rest; matches highlighted; "N contacts match"; × and Escape clear it; the search survives a
  row opening or a contact arriving); from 15, letter headers that stick under the search and an A–Z index down the
  right edge (letters with nobody dimmed; tap a letter, or slide a thumb down it, with the letter shown big beside the
  thumb). Adding, opening a contact, call / text / email, Edit for everyone and Delete for the owner and admins, and
  the empty state are unchanged. js/oot-contacts.js, css/oot-contacts-card.css; js/oot-app.js keeps an opened contact
  clear of the stuck search box. **Proof:** browser CT6 (contacts.browser.test.mjs: the leader adds 18 contacts
  through + Add contact and the thresholds are checked after each; three bandmates at 360 light, 360 dark and 390
  light and the leader at 390 dark check the strip, the order, the letters, search narrowing and clearing, a phone
  search, Escape, tap-to-jump and the thumb slide, and Delete rights), CT1 and CT5 updated, unit CT-U6. Shortcuts:
  accounts from the test build's `?accounts=1`, emulated phones, light mode through the saved preference, CDP touches
  for the held and sliding thumb; nothing seeded, no app function called through page.evaluate.
- [ ] **CONTACTS-COMPACT-REFILM** The filmed **contacts** lesson (Band contacts: Pat adds the sound engineer) and the
  **overview** show the old strip ("6 contacts" and role chips, the arrow at the far right). **Who gets stuck:** a
  musician watching either lesson sees a strip Mates no longer shows. **Proof:** both re-filmed
  (OOT_RECORD_TUTORIAL=1) and frame-reviewed under the HARD RULES; the overview belongs in the batched re-film
  (OVERVIEW-ASSISTANT, LESSON-SWITCH-NAME). The lesson band has six contacts, so neither lesson shows the search box.
- [ ] **CONTACTS-200-SPEED** The list draws every card again when a row opens or a contact arrives. The tests go to
  18 contacts and the design pictures to 33; 200 on an older phone hasn't been measured. **Who gets stuck:** a band with a very long address book on
  a slow phone, tapping a contact. **Proof of a fix:** a browser test that adds 200 contacts (the leader through + Add
  contact, or a named seeding shortcut) and times opening a row under CPU throttling (CDP Emulation.setCPUThrottlingRate
  4), under 100 ms; if it isn't, open and close rows in place instead of redrawing the list.
