# Delete controls: inventory and the one standard (DELETE-CONSISTENCY, Dec 26)

The bandleader, Dec 26: "There should always be a delete button: a trash can. I have a feeling we're getting away from
consistency. Sometimes it says Delete, sometimes it's a red trash can, sometimes both. You added the delete button to
the gig offer, but it looks terrible: a pill in between two other big pills, it doesn't stand out. It needs to be a
delete icon like we have in the rest of the app."

He is right: the app has **six different looks** for delete (below). The two that already read as "the app's delete"
are the **⋮ menu's red Delete row** (red words, a white trash can on a red disc, a divider above it) and the **round red
trash can** (Important dates, Song suggestions, Calendar day cards). The standard keeps those two and retires the rest.

## The standard

### 1. On a sheet or detail screen: the round red trash can in the header, left of the ×

```
 GIG OFFER                        (🗑) (×)
```

- **Look:** a 40 px circle, the ×'s size (44 px tap ring), 1.5 px red edge, faint red fill, the filled trash glyph
  (`M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z`, the ⋮ Delete row's and the
  Important date sheet's) at 18 px, all in `--oot-danger` (#ff4757 dark, #c8102e light). No word, no pill.
- **Place:** the sheet's header row, immediately left of the ×, the same on every sheet, whatever buttons the sheet
  has. Never in the action row (beside Decline, Save or Approve), so a red choice and Delete are never a thumb apart.
  Google Calendar's event sheet does the same (the bin in the header).
- **Name:** `aria-label` and `title` "Delete <thing>" ("Delete gig offer", "Delete reimbursement request").
- **Who:** only people who may delete see it (the rules decide; the button follows them).
- **Code:** `js/oot-close.js` (with the × and the ⋮ danger rows):
  - `_ootTrashBtn(label, onClick, cls)` → `<button type="button" class="oot-trash <cls>" aria-label="Delete …">`
  - `_ootTrashInHeader(sheetBox, button)` → puts it just before the header's ×
  - `_ootTrashify(existingButton, label)` → for a button already in the HTML
  - class **`oot-trash`**; the look is injected once by oot-close.js; a screen adds no styling of its own.

### 2. In a ⋮ menu: the red Delete row, last (already the standard; unchanged)

`_ootPopMenu(btn, key, [ …, { label: '🗑 Delete <thing>…', danger: true, fn } ])` → `_ootDangerRow`: bold red words,
the trash can on a red disc, a divider above, always the last row. Cancel… rows are red with ⊘ and no divider.

### 3. In a list row or card (proposal, not shipped): the same can, 32 px

A row that deletes itself in place (a song suggestion, an announcement) uses the same component at 32 px
(`oot-trash oot-trash-sm`, to add), at the row's right edge. Until then those rows keep what they have (below).

### 4. The question: one wording everywhere

```
appConfirm({ title: 'Delete <name, or "this <thing>">?',
             message: '<what goes, and for whom>. This can’t be undone.',
             okLabel: 'Delete', cancelLabel: 'Keep it', destructive: true })
→ toast '<Thing> deleted'
```

Red **Delete**, quiet **Keep it**. Removing a person or a payout keeps the verb **Remove** ("Remove Sam from Harbor
Street Band?" / Remove / Keep it): nothing is destroyed. Delete never skips the question.

## Inventory (Dec 26, branch claude/peaceful-maxwell-hw7kjr at b7dbc8d)

Looks: **can** = round red trash can · **row** = ⋮ red Delete row (the standard) · **pill** = full-width outlined
button with a word · **word** = a word or word+emoji button · **sq** = rounded-square trash · **×** = a small × on a chip.

| # | Thing | Where (file:line) | Look today | Who sees it | Asks first? | Standard? |
|---|---|---|---|---|---|---|
| 1 | **Gig offer** | Gig offer sheet, `js/oot-gig-offer-ui.js` ~590 | was: red pill "🗑 Delete gig offer" between Change my answer and All gig offers. **Now: can in the header** | leaders; the offer's sender | yes: "Delete this gig offer?" Delete / Keep it | **fixed** |
| 2 | Setlist | Setlists → a setlist → ⋮, `js/oot-app.js` 25801 | row | `setlist.delete` (leaders; sender with "Everyone") | yes: "Delete setlist?" | yes |
| 3 | Song | Song details ⋮ → Delete song…, `js/oot-app.js` 34131 | row | owners, admins | yes: "Delete from library?" (Cancel) | yes (cancel label "Cancel") |
| 4 | Songs, several | Songs ⋮ → Delete songs, `js/oot-app.js` 26049; the picker's "Delete selected" 26745 | row → solid red pill in its picker | owners, admins | yes: "Delete selected songs?" | yes (the picker's pill is the action itself) |
| 5 | Gig / rehearsal | Calendar → the event's ⋮ → Delete gig…, `js/oot-app.js` 5469; details ⋮ 23825 | row | owners, admins (hand-added events) | yes: "Delete <title>?" Delete / Keep it | yes |
| 6 | Event (old details) | Gig details modal "🗑 Delete event", `js/oot-app.js` 24312; blackout 24877 | pill (Russo One caps) | personal mode / older screens | yes: "Delete event?" | no: pill (old screen) |
| 7 | Custom date, other event in a day | Calendar day drawer card, `js/oot-app.js` 23339 | sq 30 px | leaders | yes: "Delete date?" / "Delete event?" | close (square, not round) |
| 8 | Important date | Important date sheet, `index.html` 1073 (`#idate-delete-btn`) | can 38 px, in the action row beside the Save icon | leaders | yes: "Delete date?" | close (action row, not header) |
| 9 | Rehearsal proposal (expired) | the proposal's ⋮ → Delete proposal, `js/oot-app.js` 11060 | row | proposer, owners, admins | yes: "Delete <title>?" | yes (label lacks "…") |
| 10 | Rehearsal proposal (open) | ⋮ → Cancel proposal | red Cancel row (⊘) | proposer, leaders | yes | yes (Cancel, not Delete) |
| 11 | Announcement | Home announcements, `js/oot-app.js` 31553 (active), 31517 (history) | can 28 px, a different (outline) glyph | author, admins | yes: "Delete announcement for everyone?" | close (glyph, size) |
| 12 | Contact | Contacts → a contact's ⋮ → Delete contact…, `js/oot-contacts.js` 396 | row | leaders (band mode) | yes: "Delete <name>?" | yes |
| 13 | Member | Mates → a member's ⋮ → Remove from band…, `js/oot-app.js` 13455 | row | owners, admins | yes: "Remove <name> from <band>?" | yes (Remove) |
| 14 | Member (old roster) | `js/oot-app.js` 31090: a can revealed by the card's kebab | can 30 px, outline glyph | admins, older roster | yes: "Remove <name>?" | old screen |
| 15 | Song suggestion | Songs → Suggestions card, `js/oot-app.js` 4162 (`.suggestion-delete-icon`) | can 34 px | the suggester, admins | yes: "Remove suggestion?" (Cancel) | close (row can; wording "Remove") |
| 16 | Saved flyer | Flyer ⋮ → Delete saved flyer, `js/oot-app.js` 20015 | row (its own action sheet) | leaders | yes: "Delete saved flyer?" | yes |
| 17 | Payout | Pay → a payout → the can, centred at the bottom (`.ps-remove`, "Remove this payout"), `js/oot-pay.js` paySheet (and `js/oot-app.js` 34383) | standard can (`oot-trash`), centred foot | owners, admins | yes: "Remove this payout?" Remove (unchanged) | **done** (Pay work) |
| 18 | Reimbursement request | Pay → a request → the can, centred at the bottom (`.rq-delete`), `js/oot-pay.js` requestSheet | standard can (`oot-trash`), centred foot | owners, admins (musicians: rules change pending, CHECKLIST PAY-REQ-DELETE-OWN-RULES) | yes: "Delete this reimbursement request?" Delete / Keep it | **done** (PAY-REQ-DELETE) |
| 19 | Payment terms | New/Edit gig → payment terms "Remove payment terms", `js/oot-pay-terms.js` 399 | underlined word | leaders | no (form field; Save decides) | n/a (part of a form) |
| 20 | Pay problem report | "Withdraw report", `js/oot-pay-edit.js` 487 | pill | the reporter | — | no (Pay work) |
| 21 | Chat message | long-press picker "🗑 Delete", `js/oot-app.js` 8849 | word + emoji | the author | yes: "Delete this message?" | no (word) |
| 22 | Chat, several | selection bar, `js/oot-app.js` 9090 (`#chat-sel-delete`) | can 32 px, outline glyph | everyone (own: delete; others: hide) | yes | close (glyph) |
| 23 | Chat conversation | chat ⋮ → Delete conversation / ALL band chat, `js/oot-app.js` 9217 | row | owners (band chat) | yes | yes |
| 24 | Personal event | Personal sheet "Delete" under Save, `js/oot-app.js` 22884 | word (secondary button) | the account only | **was no** → now yes: "Delete <title>?" Delete / Keep it | **asks now**; look: proposal P1 |
| 25 | Unavailability | Unavailable sheet "Remove this entry", `js/oot-app.js` 11905 | pill (Russo One caps) | the member; leaders for others | yes: "Remove unavailability?" | no: proposal P2 |
| 26 | Rehearsal form date | "×" on a date chip, `js/oot-app.js` 11376 (and gig offer form 383) | × | the form's author | no (form; Save decides) | n/a (form) |
| 27 | Set break | Setlist set break "×", `js/oot-app.js` 27996 | × | setlist editors | yes: "Remove <break>?" | n/a (in-list edit) |
| 28 | Beta usage history | "Leave and delete my usage history", `js/oot-app.js` 33417 | word | the tester | yes | n/a (decision screen) |
| 29 | Band / account | Privacy & data → Delete band / Delete account, `js/oot-leave-band.js` 43, `js/oot-delete-account.js` 49 | word buttons on their own sheet; typed name to confirm | owner / the account | yes (strongest: type the name) | n/a (the whole screen is the decision) |

Counts: the ⋮ row (the standard) 10 · round can 6 (three sizes, two glyphs) · pill 5 · word 4 · square 1 · × 2.

## What shipped in this change

- **The component** `oot-trash` in js/oot-close.js (no screen used it before; it is the app's existing can, unified).
- **Gig offer sheet** (GIGOFFER-SHEET-ACTIONS): the Delete pill is gone; the can is in the header left of the × for
  leaders and for the offer's sender (open, declined, booked or expired). The actions were rebuilt like Proposal status:
  **Book it** is the one solid button (full width, green); **Decline** and **Change my answer** are one quiet row of
  equal outlined buttons (Decline in red words, the only red in the body); the help line; **All gig offers** quiet.
  A musician's sheet: their answer button, All gig offers, and (if they sent it) the can in the header.
- **Personal event delete asks first** (it deleted at a tap): "Delete Dentist? · Tue, Jan 12. Your bands stop seeing
  you as busy then. This can't be undone." Delete / Keep it. The Delete button itself is unchanged (proposal P1).

## Proposals (pictures first; not shipped)

| P | Screen | Today | Proposed |
|---|---|---|---|
| P1 | Personal event sheet | "Delete" secondary button under Save | the header can; Save alone at the bottom |
| P2 | Unavailable sheet | "REMOVE THIS ENTRY" red pill above Save | the header can ("Delete unavailability"); Save alone |
| P3 | Important date sheet | 38 px can beside the Save icon in the action row | the header can; the Save icon alone |
| P4 | Payout sheet (Pay work) | "Remove this payout…" red pill | the header can ("Remove payout"), Remove / Keep it question kept |
| P5 | Calendar day cards (custom date, blackout) | 30 px rounded square | the 32 px round can (`oot-trash-sm`) |
| P6 | Announcements, chat selection, old roster | outline (stroke) glyph, 28–32 px | the filled glyph, 32 px (`oot-trash-sm`) |
| P7 | Chat message picker | "🗑 Delete" word | the can glyph with its word under it, like the picker's other actions |
| P8 | Old gig details modal (personal mode) | "🗑 DELETE EVENT" pill | the header can |
| P9 | Confirm dialog's picture | a blocky bin (`M3 6h18…`) | the same filled glyph as the can |

Pictures: `delete-pictures/` in the bandleader's checkout (not committed), one phone each, dark and light:
01–02 the gig offer sheet before/after (leader), 03–04 (sender, a musician), 05 a booked offer, 06 the question;
07–12 the proposals P1–P3 today/proposed (opened with a made-up record and redrawn in the test browser; nothing saved).
The committed samples in `samples/gig-offer-delete/` (the sheet pictures) show the new sheet.

Why 13 IDs: the sheets' generic button looks (css/oot-menu-consistency.css) use up to twelve, and repainted the first
attempt as a white square; the component's rules carry thirteen so it reads the same on every sheet, and the
menu-consistency × and secondary-button rules skip `.oot-trash`.

Proof: unit `test/delete-controls.unit.test.mjs` (DEL1 the component, DEL2 header placement, DEL3 every sheet on the
standard uses it and has no Delete word/pill, DEL4 the gig offer's one solid button); browser
`gigofferdelete.browser.test.mjs` GOD1 and GOD4 (the drawn sheet: can in the header just before the ×, "Delete gig
offer", Book it the only solid button; the leader and the sender), `calendarviews.browser.test.mjs` (personal delete
asks). Add a sheet to DEL3's `SHEETS` when it moves to the standard.
