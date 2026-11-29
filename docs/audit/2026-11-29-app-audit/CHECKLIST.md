# Open findings checklist

- **Source:** the 2026-11-29 app audit ([README.md](README.md)). Line numbers refer to `index.html` at `2fcec4b` unless noted.
- **Evidence labels:** **B** = verified in the browser against local emulators; **C** = read in the code; **P** = needs a real phone.
- **Updating:** tick an item and note the commit when it is fixed and tested.

## Private-band data isolation

- [x] **ISO-1** *(B)* "Send to Band Chat" from a setlist writes to the shared `messages` collection; another band's chat shows it.
  - **Fixed (chat & sharing change):** in private-band mode band chat is `bands/{b}/messages`. Browser test CH1: an ALPHA bandmate receives the share; BRAVO cannot see it, and a direct read is refused.
- [x] **ISO-2** *(C)* "Send to a member…" DMs and the flyer's "Send to chat" use the same shared path (`saveMsg`).
  - **Fixed:** DMs are `bands/{b}/dms/{pair}/messages`, readable only by the two members (CH2, rules R8.2). The flyer posts to band chat (CH3).
- [x] **ISO-3** *(B)* Chat band thread and DMs read the shared `messages` and `reactions`.
  - **Fixed in private-band mode:** the shared listeners never start, and reactions live with their messages. Every chat test checks zero access to shared `messages`, `reactions` and `members`.
- [ ] **ISO-4** *(B)* Roster comes from the hardcoded six Out of Time members plus the shared `members` collection; identity comes from the name picker (`oot_me`), not band membership.
  - **Partly fixed:** in private-band mode `ME`, `myName` and `members` come from the band membership and roster (`bands/{b}/members`). That covers chat, DM recipients and Mates (CH1, CH4, CH5).
  - **Still open:** the name picker still appears before sign-in; Pay "per member", proposals and other shared features still use the old roster.
- [ ] **ISO-13** *(B)* Private-band mode: push notifications are switched off (no chat, gig or proposal pushes). Push targets and the notification log are Out of Time's shared setup. A band-scoped push design is needed (CH6 shows private-band pages make no push calls).
- [ ] **ISO-14** *(C)* Private-band mode: roster editing (Add Member, rename, remove, member field edits, band-image choice saved on the member) shows "Editing the band roster isn't available for private bands yet." Roster profiles are managed in `bands/{b}/members` (owners/admins by rules); an in-app editor is needed.
- [ ] **ISO-15** *(C)* Private-band mode: reaction documents can be written by any band member (band chat) or either DM participant. Reactions are not validated per reacting member.
- [ ] **ISO-16** *(C)* Private-band mode: activity tracking (`activity`) is still shared; the chat send path still calls `_trackActivity`.
- [ ] **ISO-5** *(B)* Mates contacts read the shared `contacts`.
- [ ] **ISO-6** *(B)* Pay screen and gig history read the shared `pay`.
- [ ] **ISO-7** *(B)* Rehearsal proposals (Calendar and the Home banner) read the shared `proposals`.
- [ ] **ISO-8** *(B)* Song suggestions and votes (Home card, Songs) read the shared `suggestions`.
- [ ] **ISO-9** *(C)* Announcements, Important Dates and availability are shared.
- [ ] **ISO-10** *(C)* Notification settings (`notifprefs`), notification log (`notiflog`) and activity (`activity`) are shared. Push targets are Out of Time member ids, and the push link is the Out of Time URL.
- [ ] **ISO-11** *(C)* The "joined Out of Time" push goes to member id 3; `_bootstrapAdmin` names a specific person.
- [ ] **ISO-12** *(C)* Proposal reminders backend (`functions/`) reads the shared `proposals`.

## Exports and sharing

- [ ] **EXP-1** *(B)* ICS end date equals the start date in US time zones. `new Date('YYYY-MM-DD')` is parsed as UTC, then `getDate()` runs in local time (≈36921). Browser results for a 2026-12-12 event:
  - America/Los_Angeles and America/New_York: DTEND `20261212` (zero-length).
  - UTC and Europe/Berlin: DTEND `20261213` (correct).
- [ ] **EXP-2** *(B)* ICS descriptions contain a literal `\n`. The code builds `'\\n'`, then `_icsEscape` doubles the backslash. See `samples/private-band-ALPHA__OOT-Events.ics`.
- [ ] **EXP-3** *(C)* ICS has no event times (all-day only), no line folding, and crashes if any event lacks a date (sort).
- [ ] **EXP-4** *(B)* Pay export in a private band contains the shared pay entries.
- [ ] **EXP-5** *(B)* Pay "Per member" and "YOUR TOTAL" divide by the Out of Time roster (6), not the band.
- [ ] **EXP-6** *(B)* Pay net is written as raw floating-point text. Example: gross **$100.10** − expenses **$90.05** exports Net as **`10.049999999999997`** in both the CSV and the text export. Expected **`10.05`**. (`_genCSVPay` `String(net)`; `_buildPayTextExport` `'$' + net`.)
- [ ] **EXP-7** *(B)* RTF writes "·" (and any non-ASCII text) as raw UTF-8 under `\ansi`, so it shows garbled. See `samples/private-band-ALPHA__OOT-ALPHA_Setlist.rtf`.
- [ ] **EXP-8** *(C)* CSV has no UTF-8 BOM (Excel may show garbled characters), no formula-injection guard (`=`, `+`, `-`, `@`), and values containing `\r` are not quoted.
- [ ] **EXP-9** *(B)* Contacts `.vcf` in a private band contains the six Out of Time members (`ORG:Out of Time`) plus the shared contacts. See the redacted sample.
- [ ] **EXP-10** *(C)* Crash risks: setlist share with no name (`toUpperCase`), library CSV with a missing title (sort).
- [ ] **EXP-11** *(C)* "OUT OF TIME" headings, the `OOT-` filename prefix, `out-of-time-contacts.vcf`, the ICS `PRODID`/`@outoftime` UID, and "Shared from Out of Time band app." are hardcoded for every band.
- [ ] **EXP-12** *(C)* The image viewer always saves `OOT-Image.jpg`, even for PNG images.
- [ ] **EXP-13** *(P)* Android may refuse to share `.ics`, `.rtf` and `.vcf` as files (`canShare`), so the raw text would be shared instead.
- [ ] **EXP-14** *(P)* Importing the `.ics` into Apple and Google Calendar; opening the `.rtf` in Pages and Word; opening the `.csv` in Excel and Numbers.
- [ ] **EXP-15** *(B)* "Share All Setlists" offers "Android / phone share sheet" on every device, including iPhone.

## Branding (a second band sees Out of Time)

- [ ] **BR-1** *(B)* Home Facebook and Instagram buttons point to Out of Time's accounts.
- [ ] **BR-2** *(C)* Flyer backgrounds have Out of Time art baked in, plus a hardcoded tagline; member images and band photos are Out of Time's.
- [ ] **BR-3** *(C)* App name, page title, manifest and start URL are "Out of Time"; the logo alt text is "Out of Time".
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
- [ ] **UI-5** *(C)* Band Image text mentions an "Auto" rotation that no longer exists.
- [ ] **UI-6** *(C)* Display Mode shows "CURRENT" next to the opposite mode.
- [ ] **UI-7** *(C)* Build Version says "Tap Update to Latest Version", but the button reads UPDATE NOW.
- [ ] **UI-8** *(C)* Mates naming: the tab is "Mates", the button aria-label "Roster options", the sheet "BAND OPTIONS".
- [ ] **UI-9** *(C)* Share uses ⇧, ↗ and an SVG; Delete has four looks; Hide uses a trash icon on announcements; the same bell stands for three Home-menu items; ⌘ is used for Paste.
- [ ] **UI-10** *(C)* About 9 close buttons, the chat reactions, and the member card edit/trash/⋮ buttons have no accessible label.
- [ ] **UI-11** *(C)* "Manage" is mentioned in help text, but no Manage action exists.

## Privacy and network

- [ ] **NET-1** *(B)* Song titles and artists for every band are sent to `itunes.apple.com` for artwork. Misses are looked up again on every render.
- [ ] **NET-2** *(C)* Saved YouTube and practice links open without a URL-scheme check.

## Not tested yet

- [ ] **UNT-1** Flyer creation, Save to Gig, Download PNG, Share, Send to Band Chat.
- [ ] **UNT-2** Image viewer Share / Copy / Download; chat photos.
- [ ] **UNT-3** Admin-only screens: Member Activity, Notification Log.
- [ ] **UNT-4** Push delivery (no emulator; the push service was blocked).
- [ ] **UNT-5** Quick Paste and CSV import, multi-delete and the YouTube-link clear, in private-band mode.
- [ ] **UNT-6** Announcements, Important Dates and availability screens in private-band mode (the code reads shared data).

## Real-phone checks

- [ ] **PH-1** Share sheet with files (`.txt`, `.csv`, `.ics`, `.rtf`, `.vcf`) on Android and iOS.
- [ ] **PH-2** Facebook and Instagram buttons open their apps.
- [ ] **PH-3** Artwork loading on cellular.
- [ ] **PH-4** Song editor BAND/MINE tab taps (Android focus) and the keyboard layout (`:has()` needs Chrome 105+ / Safari 15.4+).
- [ ] **PH-5** Confirm dialogs above action sheets on small screens.
- [ ] **PH-6** Setlist drag-reorder by touch; Home next-gig tap; Calendar day taps; the drawer on small screens.
- [ ] **PH-7** Success messages after slow or failed writes on weak signal.
- [ ] **PH-8** Push notifications.
