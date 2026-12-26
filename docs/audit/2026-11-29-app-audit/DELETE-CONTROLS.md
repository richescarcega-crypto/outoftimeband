# Delete controls: inventory and the one standard (DELETE-CONSISTENCY, Dec 26)

The bandleader, Dec 26: "There should always be a delete button: a trash can. I have a feeling we're getting away from
consistency. Sometimes it says Delete, sometimes it's a red trash can, sometimes both. You added the delete button to
the gig offer, but it looks terrible: a pill in between two other big pills, it doesn't stand out. It needs to be a
delete icon like we have in the rest of the app."

He is right: the app has **six different looks** for delete (below). The two that already read as "the app's delete"
are the **⋮ menu's red Delete row** (red words, a white trash can on a red disc, a divider above it) and the **round red
trash can** (Important dates, Song suggestions, Calendar day cards). The standard keeps those two and retires the rest.

## The standard

How it got here (Dec 26): the first version put the can in the sheet's header, left of the ×. The bandleader turned
that down ("The delete button needs to be down at the bottom, not by the close X"), then shaped the bottom layout over
three rounds of mock-ups ("make it small at the bottom; it doesn't have to be the whole row", "balance them", "Book it
should be before Decline… I don't want the Decline button to be solid red, cuz then it'll look like delete"), and
approved the centred can: **"Go with center, and in other instances within the app where the delete button is the
lowest on the screen by itself, it should also be centred, on every other screen."** (DELETE-CENTRED)

### 1. On a sheet or detail screen: the round red trash can, last, on its own, centred

```
 GIG OFFER                                   (×)
 …the card…
        [  Book it  ]  [  Decline  ]
     Book it opens New gig … (help line, centred)
                    (🗑)
```

- **Look:** the app's standard can, unchanged: a 40 px circle (the ×'s size), 44 px tap ring, 1.5 px red edge, faint
  red fill, the filled trash glyph (`M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z`, the
  ⋮ Delete row's) at 18 px, all in `--oot-danger` (#ff4757 dark, #c8102e light). No word, no pill.
- **Place:** the sheet's last thing, on its own, centred. No divider, no strip across the sheet, never by the ×, never
  in the action row.
- **The buttons above it are balanced** (`.oot-acts`): a centred pair of equal 140 px × 44 px buttons 10 px apart, or
  one centred 290 px primary; never full width. A decline-type choice is solid grey (`.oot-btn-grey`: #4f6688 with white
  text; light #bfcbde with #0b1830 text). **Red is only for delete.**
- **Name:** `aria-label` and `title` "Delete <thing>" ("Delete gig offer", "Delete personal event").
- **Who:** only people who may delete see it (the rules decide; the button follows them).
- **Code:** `js/oot-close.js` (with the × and the ⋮ danger rows):
  - `_ootTrashBtn(label, onClick, cls)` → `<button type="button" class="oot-trash <cls>" aria-label="Delete …">`
  - `_ootTrashInFoot(sheetBox, button)` → the sheet's footer (`.oot-sheet-foot`, also `.oot-trash-foot` as
    js/oot-pay.js names it; kept last), the can centred in it
  - `_ootTrashify(existingButton, label)` → for a button already in the HTML (the Important date sheet)
  - `_ootGdTrash(label, onClick, cls)` (js/oot-app.js) → the same at the foot of `#gig-detail-modal`'s body, which
    every screen of that shared modal redraws, so a can never outlives its screen
  - classes `oot-trash`, `oot-acts`, `oot-btn-grey`; the look is injected once by oot-close.js; a screen adds none.
  - Show or hide a can with the `hidden` attribute, never `style.display` (the look's display wins).

### 2. In a ⋮ menu: the red Delete row, last (already the standard; unchanged)

`_ootPopMenu(btn, key, [ …, { label: '🗑 Delete <thing>…', danger: true, fn } ])` → `_ootDangerRow`: bold red words,
the trash can on a red disc, a divider above, always the last row. Cancel… rows are red with ⊘ and no divider.

### 3. In a list row or card: the same can, 32 px, at the row's edge

A row or card that deletes itself in place (a Calendar day card, the chat selection bar, an announcement) uses the
same component at 32 px (`oot-trash oot-trash-sm`, 44 px tap ring kept), at the row's edge. Not centred: it belongs to
its row, not to the sheet.

### 4. The question: one wording everywhere

```
appConfirm({ title: 'Delete <name, or "this <thing>">?',
             message: '<what goes, and for whom>. This can’t be undone.',
             okLabel: 'Delete', cancelLabel: 'Keep it', destructive: true })
→ toast '<Thing> deleted'
```

Red **Delete**, quiet **Keep it**. Removing a person or a payout keeps the verb **Remove** ("Remove Sam from Harbor
Street Band?" / Remove / Keep it): nothing is destroyed. Delete never skips the question.

## Inventory (Dec 26, branch claude/peaceful-maxwell-hw7kjr at b7dbc8d; "Standard?" as found then, see What shipped)

Looks: **can** = round red trash can · **row** = ⋮ red Delete row (the standard) · **pill** = full-width outlined
button with a word · **word** = a word or word+emoji button · **sq** = rounded-square trash · **×** = a small × on a chip.

| # | Thing | Where (file:line) | Look today | Who sees it | Asks first? | Standard? |
|---|---|---|---|---|---|---|
| 1 | **Gig offer** | Gig offer sheet, `js/oot-gig-offer-ui.js` ~590 | was: red pill "🗑 Delete gig offer" between Change my answer and All gig offers. **Now: the can last, centred** (DELETE-CENTRED) | leaders; the offer's sender | yes: "Delete this gig offer?" Delete / Keep it | **fixed** |
| 2 | Setlist | Setlists → a setlist → ⋮, `js/oot-app.js` 25801 | row | `setlist.delete` (leaders; sender with "Everyone") | yes: "Delete setlist?" | yes |
| 3 | Song | Song details ⋮ → Delete song…, `js/oot-app.js` 34131 | row | owners, admins | yes: "Delete from library?" (Cancel) | yes (cancel label "Cancel") |
| 4 | Songs, several | Songs ⋮ → Delete songs, `js/oot-app.js` 26049; the picker's "Delete selected" 26745 | row → solid red pill in its picker | owners, admins | yes: "Delete selected songs?" | yes (the picker's pill is the action itself) |
| 5 | Gig / rehearsal | Calendar → the event's ⋮ → Delete gig…, `js/oot-app.js` 5469; details ⋮ 23825 | row | owners, admins (hand-added events) | yes: "Delete <title>?" Delete / Keep it | yes |
| 6 | Event (old details) | Gig details modal "🗑 Delete event", `js/oot-app.js` 24312; blackout 24877 | pill (Russo One caps) | personal mode / older screens | yes: "Delete event?" | no: pill (old screen) |
| 7 | Custom date, other event in a day | Calendar day drawer card, `js/oot-app.js` 23339 | sq 30 px | leaders | yes: "Delete date?" / "Delete event?" | close (square, not round) |
| 8 | Important date | Important date sheet, `index.html` 1073 (`#idate-delete-btn`) | can 38 px, in the action row beside the Save icon | leaders | yes: "Delete date?" | close (action row, not header) |
| 9 | Rehearsal proposal (open, expired or canceled), REH-DELETE Dec 26 | Proposal status sheet: **the can, centred, pinned to the sheet's bottom edge** (`_ootRehStatusDeleteFoot`); Calendar ⋮ → Rehearsal proposals list card: ⋮ → Delete proposal, last (the list card has no can) | can / row | proposer, owners, admins | yes: "Delete <title>?" · who already voted · gone for the whole band, votes and all · can't be undone · Delete / Keep it | **fixed** |
| 10 | Rehearsal proposal: Cancel proposal | retired Dec 26 (REH-DELETE): Delete replaces it | — | — | — | removed |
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

## What shipped

**First change (6c5050a):** the component; the gig offer's Delete pill became a can (then in the header); personal
event Delete asks first.

**DELETE-CENTRED (this change, Dec 26):**

| Screen | Before | Now |
|---|---|---|
| Gig offer, leader | can in the header; Book it full width; Decline (red outline) and Change my answer in a row; All gig offers | **Book it · Decline**, an equal centred pair (Decline solid grey); "Change" a link beside "Your answer:" in the card; help line centred; the can last, centred. "All gig offers" removed (GIG-OFFER-ALL-LINK-REMOVED: it is Calendar ⋮ → Gig offers) |
| Gig offer, sender / musician | can in the header; full-width gold Change my answer | one centred 290 px gold button; the can last, centred |
| P1 Personal event | full-width Save, full-width "Delete" | centred Save; the can last, centred |
| P2 Unavailable | full-width "Remove this entry" and Save | centred Save; the can last, centred; the question "Delete this unavailability?" Delete / Keep it |
| P3 Important date | can beside the Save icon | Save icon centred; the can under it, centred |
| P5 Calendar day card | 30 px rounded square | the 32 px round can at the card's edge |
| P6 Chat selection bar, announcements (r968), old roster (r968) | outline glyph, 28–32 px | the 32 px round can; chat's others-only selection keeps the amber Hide eye |
| P7 Chat message picker | "🗑 Delete" emoji and word | the trash glyph and the word, red (a picker row, not a sheet: like the ⋮ Delete row) |
| P8 Old gig form "Delete event" | pill (unreachable: a saved gig opens its read-only view) | removed |
| P8 Blackout sheet (r968) | "🗑 DELETE BLACKOUT" pill | the can last, centred, under the Save icon |
| P9 The question's picture | a blocky bin | the same glyph as the can |

Left alone: ⋮ menus (the red Delete row, last), the question's wording, Pay sheets (the Pay work, same spec), the
announcements' amber "Hide for me" (not a delete), song suggestion rows (already a round can at the row's edge), and the
Important date sheet's empty space under the can (the sticky action row's existing bottom padding; CHECKLIST).

Pictures: `delete-pictures/v3/` in the bandleader's checkout (not committed), one phone each, captioned, dark and light:
01–04 the gig offer (leader, sender) before/after, 05–10 personal event, unavailable, important date before/after. The
committed samples in `samples/gig-offer-delete/` and `samples/gig-offer/leader-status-*` show the new sheet.

Why 13 IDs: the sheets' generic button looks (css/oot-menu-consistency.css) use up to twelve, and repainted the first
attempt as a white square; the component's rules carry thirteen so it reads the same on every sheet, and the
menu-consistency × and secondary-button rules skip `.oot-trash`.

Proof: unit `test/delete-controls.unit.test.mjs` (DEL1 the component; DEL2 the can last, alone, centred, no divider;
DEL3 every sheet on the standard (SHEETS: gig offer, P1, P2, P3, P8) draws it with the component, never a word, pill or
header can; DEL4 the gig offer's pair, grey Decline, Change link, no All gig offers, the 140/290 px sizes; DEL5 list-row
cans, the chat picker, the question's glyph). Browser `gigofferdelete.browser.test.mjs` GOD1 and GOD4 (the drawn
sheet: the can 40 px with a 44 px tap ring, the last thing, centred within 2 px, no divider line; Book it 140×44 ·
Decline 140×44 grey, centred; the sender's one 290 px button), `availability.browser.test.mjs` AB1 (Dana deletes her
entry with the centred can under a Save that isn't full width; the question; the toast; the record gone; no can left on
the next screen), `calendarviews` (personal delete asks), `gigoffer`, `tutorial-gigoffer`, `busymark`. Add a sheet to
DEL3's `SHEETS` when it moves to the standard.
