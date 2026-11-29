# App-wide audit — 2026-11-29

- **Code audited:** commit `2fcec4b` on `claude/peaceful-maxwell-hw7kjr` (r968 base `41a64c9`).
- **Method:** local Firebase emulators only, with fictional bands **ALPHA Crew** (`alpha-crew`) and **BRAVO Unit** (`bravo-unit`), plus a `SHARED-DECOY` record in every shared r968 collection.
- **Code changes:** none during the audit.
- **Open findings:** [CHECKLIST.md](CHECKLIST.md).
- **Who can do what (private bands):** [PERMISSIONS.md](PERMISSIONS.md).
- **Commercial roadmap:** [ROADMAP.md](ROADMAP.md).
- **Sample files:** [samples/](samples/) (fictional data; one contact file redacted, see below).
- **Re-run:** `workspace-proof/audit/app-audit.mjs` (instructions in its header).

## How it was checked

| Area | Method | Evidence |
|---|---|---|
| Every tab (Home, Calendar, Songs, Setlists, Chat, Mates, Pay) in Band A, Band B and legacy mode | Playwright on the real app; recorded the visible text of each screen and searched for decoy, other-band, roster and branding markers | `report.json` → `screens` (re-run output) |
| Calendar sections, chat band thread and a DM thread, Mates contacts, Pay gig history | Same run, sections opened | Same |
| Exports: events `.txt`/`.ics`, pay `.txt`/`.csv`, library `.txt`/`.csv`, setlist `.txt`/`.csv`/`.rtf`, all setlists `.txt`, contacts `.vcf` | Triggered from the real menus; captured the exact files the app handed to the phone share sheet (`navigator.share` stub) | [samples/](samples/) |
| "Send to Band Chat" from a Band A setlist, then Band B's chat | Same run; shared `messages` collection inspected in the emulator | `report.json` → `shares` |
| ICS end date in US time zones | App's own DTEND expression run in Chromium with `timezoneId` set to America/Los_Angeles, America/New_York, UTC and Europe/Berlin | Results in CHECKLIST.md (EXP-1) |
| Pay CSV / text rounding | App's own net expression with $100.10 − $90.05 | CHECKLIST.md (EXP-6) |
| Outside requests | All non-127.0.0.1 requests recorded and blocked | `report.json` → `external` |
| Exports, sharing, artwork, social links | Code trace (read-only) | Findings cite `index.html` line numbers at `2fcec4b` |
| Menus, wording, icons, confirm dialogs | Code inventory (read-only) | Same |

## Coverage table

> **Superseded for status:** this table reflects `2fcec4b`. Current status: [CHECKLIST.md](CHECKLIST.md). Plan: [ROADMAP.md](ROADMAP.md).

✅ = checked and correct · ⚠️ = checked and wrong · ○ = not checked

| Screen / workflow | Private band (browser) | Legacy (browser) | Code read | Real phone |
|---|---|---|---|---|
| Home next-gig card, rehearsal-on-deck cue | ✅ band data | ✅ | ✅ | ○ |
| Home proposal banner, song-vote card | ⚠️ shared proposal and suggestions shown | ✅ | ✅ | ○ |
| Home social buttons (Facebook, Instagram) | ⚠️ Out of Time accounts | ✅ | ✅ | ○ |
| Calendar grid, drawer, gig detail | ✅ band data | ✅ | ✅ | ○ |
| Calendar rehearsal proposals | ⚠️ shared proposal shown | ✅ | ✅ | ○ |
| Songs library, editor, picker | ✅ band data | ✅ | ✅ | ○ |
| Song suggestions and votes | ⚠️ shared (title sent to iTunes lookup) | ✅ | ✅ | ○ |
| Setlists | ✅ band data | ✅ | ✅ | ○ |
| Chat band thread and DMs | ⚠️ shared messages, Out of Time roster | ✅ | ✅ | ○ |
| Send to Band Chat / Send to a member | ⚠️ **Band A's setlist visible in Band B's chat** | ✅ | ✅ | ○ |
| Mates roster and contacts | ⚠️ Out of Time roster, shared contacts | ✅ | ✅ | ○ |
| Pay, gig history | ⚠️ shared pay | ✅ | ✅ | ○ |
| Events export `.txt` | ✅ band data | ✅ | ✅ | ○ |
| Events export `.ics` | ⚠️ end date, line breaks | ⚠️ same | ✅ | ○ |
| Pay export `.txt`/`.csv` | ⚠️ shared pay, roster divisor, float text | ⚠️ float text | ✅ | ○ |
| Library export `.txt`/`.csv` | ✅ band data (CSV: no BOM / injection guard) | ✅ | ✅ | ○ |
| Setlist export `.txt`/`.csv`/`.rtf` | ✅ band data (RTF garbles "·") | ✅ | ✅ | ○ |
| All setlists `.txt` | ✅ band data | ✅ | ✅ | ○ |
| Contacts `.vcf` | ⚠️ Out of Time members + shared contacts | ✅ | ✅ | ○ |
| Flyer make / save / download / send to chat | ○ | ○ | ✅ (send to chat goes to shared chat) | ○ |
| Image viewer Share / Copy / Download | ○ | ○ | ✅ (always `.jpg`) | ○ |
| Chat photos | ○ | ○ | ○ | ○ |
| Announcements | ⚠️ shared (code) | ○ | ✅ | ○ |
| Push notifications | ○ (no emulator; worker blocked) | ○ | ✅ (Out of Time ids, shared prefs) | ○ |
| Admin screens (member activity, notification log) | ○ | ○ | ✅ | ○ |
| Menus, confirm dialogs, icons | — | — | ✅ | ○ |

## Main findings

1. **Cross-band chat leak (verified).** In private-band mode, Band A's "Send to Band Chat" wrote the whole setlist into the shared `messages` collection, and Band B's band chat displayed it. Member DMs and the flyer's "Send to chat" use the same shared path (code).
2. **Shared data still shown or exported in private bands (verified):** chat, Mates roster and contacts, pay, rehearsal proposals, the Home proposal banner and song-vote card, and the pay and contacts exports.
3. **Identity is still r968's:** the name picker's `Test Musician`, the six Out of Time members, "Jim wants to rehearse". It isn't the band membership.
4. **Exports:**
   - The ICS end date is wrong in US time zones, and descriptions contain a literal `\n`.
   - Pay "per member" uses the Out of Time roster.
   - Pay net is written as unrounded floating-point text.
   - RTF garbles non-ASCII characters.
   - "OUT OF TIME", `OOT-` and `@outoftime` branding is in every file.
5. **Wording and menus:**
   - Confirms labelled DELETE for Sign out, Hide, Restore and an information dialog.
   - "Rename / Reorder" only reorders.
   - "Send Invite" is a stub.
   - "Android / phone share sheet" is shown on every phone.
   - Inconsistent share, delete and hide icons.

See [CHECKLIST.md](CHECKLIST.md) for every item, with its source and status.

## Samples

Every file in [samples/](samples/) is the exact output from the audit run.

- `private-band-ALPHA__*`: exports made in Band A (fictional).
- `legacy__OOT-Events.ics`: the same export in legacy mode with decoy data.
- `private-band-ALPHA__out-of-time-contacts.REDACTED.vcf`: the contacts export from Band A. It contained the six real Out of Time member names, hardcoded in the app. Those names are replaced with `[Out of Time member N]`; everything else is unchanged.
