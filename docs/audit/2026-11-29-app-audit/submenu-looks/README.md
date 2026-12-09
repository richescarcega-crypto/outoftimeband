# Sheet looks: one design for every pop-up ("sub-menu")

The bandleader, Dec 9, about four phone screenshots of the test app (Gig Details, the song editor, Rehearsal Details,
and the gig page opened from Home):

> *"There's a lot of inconsistency in presentation, use of color… my eyes don't know where to be drawn. Maybe the
> background can have a lighter color, like a lighter blue (not cream). The text should be one color, the headings of
> the fields should be the same color across, the titles should be a certain color. Use of white — in some cases it
> seems good but other times boring; maybe it should be limited. We need to rethink these sub menus, and there's more,
> not just these four."*

These are mockups only. Nothing here is merged into the app. The real app runs on the local emulators with a fictional
band, a concept stylesheet is injected, and each sheet is screenshotted at phone width.

| File | What it is |
|---|---|
| `sheet-system.css` | **The one sheet system.** Every rule for every sheet, written only in `--sh-*` tokens (it never names a colour) |
| `tokens-stage-blue.css` | **A: Stage Blue** (recommended): the tokens for a lighter cobalt sheet, plus its light theme |
| `tokens-night-set.css` | **B: Night Set**: deep navy, cards removed in favour of rows and hairlines |
| `tokens-daylight.css` | **C: Daylight**: a pale blue "paper" sheet with navy ink, in both themes |
| `sheets.mjs` | The ten sheets that are shot, and the taps that open each one |
| `shots.mjs` | Builds the band through the app's screens, shoots every sheet in every look, and measures contrast |
| `contrast-sheet.mjs` | Contrast for every piece of text in an open sheet, sorted into the system's roles, plus the label-colour count |
| `overview.py` | Puts the screenshots side by side (one picture per sheet, and combined overviews) |

A direction is two stylesheets: its tokens file, then `sheet-system.css`. That is the point of the proposal: the
three directions differ only in tokens, so the rules that make the sheets consistent are written once.

## What is inconsistent today (from his four screenshots, confirmed in the app)

- **Field labels come in four colours and two cases.** Gold capitals in Gig Details, blue-grey capitals in Rehearsal
  Details and on the gig page, grey sentence case in the song editor's form, light blue in the song's stat tiles.
  "EDIT DETAILS" is gold. Measured over the ten sheets below, today's field labels are drawn in
  **6 different colours** (12 in the light theme).
- **Values have no rule.** Date, venue and set time are bold, street, city, load-in and sound check are regular, in
  the same grid. The gig page's times are huge gold; the same times are white elsewhere.
- **Colour everywhere, so nothing leads.** A gold/blue glowing hero card, an olive-and-gold Flyer tile, a purple
  Setlist tile, green bold calendar status text, gold underlined links, a gold close ×.
- **Four button styles on one sheet.** Gold outline (Add to setlist), blue outline (Lyrics), dashed (Find missing
  details), solid green (Save), and a green Save that collides with the ✨ badge.
- **Every legacy sheet header carries a ✨ emoji badge** (23 separate `::before` rules), centred over a centred title.
- **Empty fields** show a lone "—" in a full-size card (Focus / Goals, Notes).
- **Long labels wrap**: "BOOKING CONTACT (LEADERS ONLY)" takes two lines in a half-width card.

## The sheet system (the same in every direction)

| Role | Rule | Token |
|---|---|---|
| Sheet | One surface colour, one hairline edge, 20 px corners. No glow, no corner gradient, no ✨ badge | `--sh-bg`, `--sh-edge` |
| Title | The sheet's name, left-aligned in the header, Russo One 20 px. The one coloured text | `--sh-title` |
| Record name | The gig's or rehearsal's own name under the header: value colour, 24 px bold. Replaces the glowing hero card | `--sh-value` |
| Field label | **One colour on every sheet**, 11.5 px bold capitals, tracked, never wrapping (a long one takes the full row) | `--sh-label` |
| Value | **One colour, one weight (600), 16 px** everywhere. The run sheet's times and the song's key/BPM are a size up (20 px), same colour | `--sh-value` |
| Muted | Help lines, sub-titles, descriptions under menu items | `--sh-muted` |
| Empty value | One short line, *Not set*, muted italic, and the card shrinks to fit | `--sh-muted` |
| Primary button | The one filled button on a sheet (Save, Save changes, Edit gig, Add to rehearsal, Suggest song) | `--sh-primary-bg/-ink` |
| Secondary button | Outlined: Directions, Download calendar file, Lyrics, Add to setlist…, Find missing details, Flyer/Setlist tiles | `--sh-secondary-*` |
| Quiet button | No outline: close ×, ⋮, small links (Download again, Clear saved link, Who sees what here?) | `--sh-quiet-*` |
| Status | A dot and plain text, not bold sentences: on / OK, warning, canceled | `--sh-ok`, `--sh-warn`, `--sh-bad` |
| Lists of choices | ⋮ menus and "What kind of event?" become rows split by hairlines: value-colour label, muted description. Event types keep their colour on the icon only, because it means something on the calendar | |

**Gold** is the brand accent. Stage Blue uses it for the sheet title and the primary button, and nowhere else.
Night Set and Daylight use it only on the primary button. **White** is kept for values (dark directions) or for the
field cards (light sheets), never for both labels and values at once.

## A: Stage Blue (recommended)

**Idea.** The sheet is a lighter, richer cobalt (`#1d3d73`, two steps up from today's near-black navy), as he asked.
Titles are gold, every field label is ice blue (`#a9c9f2`), every value is white. Fields sit on soft tinted cards with
no outlines, so the eye reads label → value without boxes competing. One gold filled button per sheet.

**Why it answers him.** It is the lighter blue he described, not cream. It gives each kind of text exactly one colour
("the text should be one color, the headings of the fields the same color across, the titles a certain color"), and it
keeps the band's navy-and-gold look, so the rest of the app doesn't need to change to match.

**Light theme.** A pale blue sheet (`#eaf1fb`) with white field cards, cobalt titles (gold can't be read as text on a
light sheet), slate-blue labels and navy values. The primary button stays gold with navy lettering.

## B: Night Set

**Idea.** Keeps today's deep navy, but removes every card: fields are rows split by thin hairlines, like a printed run
sheet. Titles and values are white, labels steel blue, and gold appears once: the primary button.

**Trade-off.** The calmest and most legible of the three (the highest contrast everywhere), and the closest to a
"clean" pro tool. But it doesn't give him the lighter blue he asked for, and it removes the colour the band likes.

## C: Daylight

**Idea.** The sheet becomes pale blue paper laid over the dark app, in both themes: navy ink, slate-blue labels,
near-white field cards. The primary button is navy with gold lettering, the one touch of gold.

**Trade-off.** The biggest change and the clearest at a glance in sunlight. But it is close to the "cream" he ruled
out, a bright sheet over a dark app is a jolt at night on stage, and it is the most work: every white inline-styled
text in the old sheets has to be found, or it vanishes on the pale sheet.

## Recommendation

**A: Stage Blue.** It is the lighter, richer blue he asked for (not cream), and it keeps the band's navy and gold,
so it still looks like Out of Time while every role (title, label, value, muted, status) gets exactly one colour.
Gold is spent only on the sheet title and the one primary button, so the eye goes to the name of the gig and then to
the action. It passes WCAG AA everywhere in both dark and light themes (lowest: field labels at 5.18:1 dark,
5.31:1 light), and it is the cheapest to build because it keeps today's dark structure.

Known rough edge in the mockup: in the song editor the title ("Billie Jean") sits tight against the stat tiles in
all three directions; the real build should give that header a little more room.

## Inventory: every sheet in the app (75)

Counted from `index.html` and `js/` on this branch. "Rule lines" is how many lines of CSS in `index.html` name the
sheet's ID: a rough measure of how many one-off generations of styling it carries (r3xx/r4xx blocks).

**1. Legacy modals: `.ov > .mo`, header `.moh` / `.mot` (18).** Each has its own ID-scoped rules; most add their own ✨
badge (`#id .moh::before` or `#id .mo::before`). These are the one-offs.

| Sheet | ID | Rule lines | Shot here |
|---|---|---|---|
| What kind of event? / Add event | `#evm` | 24 | yes |
| Gig Details, Rehearsal Details, Edit gig, New gig, New rehearsal, Unavailable | `#gig-detail-modal` (`#gd-body .r366-gig-*`, `.r382-rh-*`, `.r460-*`) | 297 | yes (3) |
| Song details / song editor, Add new song | `#song-info-modal` (`.sd-*`, `#si-*`) | 69 | yes |
| Song links | `#song-resources-modal` | 21 | |
| Rehearsal agenda | `#agenda-modal` | 28 | |
| Song suggestions (original app) | `#votes-modal` | 72 | |
| Announcements | `#announce-modal` | 42 | |
| Add contact | `#contact-modal` | 57 | |
| Add member | `#mm` | 30 | |
| Important date | `#idate-modal` | 63 | |
| Propose rehearsal | `#proposal-modal` | 35 | |
| Make flyer (original) | `#flyer-modal` | 59 | |
| Arrange tabs | `#reorder-modal` | 18 | |
| Display mode | `#display-mode-modal` | 0 (shares `.mo`) | |
| Band image | `#band-image-modal` | 46 | |
| Notifications | `#notifications-modal` | 0 (shares `.mo`) | |
| Privacy & data | `#privacy-modal` | 10 | |
| Member activity | `#member-activity-modal` | 11 | |

**2. Module sheets: `.oot-sheet-ov > .onb-card.oot-sheet-card` (30).** These share one family of classes (`.onb-brand`
title, `.onb-label`, `.onb-input`, `.onb-primary` / `.onb-secondary`, `.oot-x` / `.inv-close`), so they are already
the most consistent; the system restyles them all at once.
`#oot-sugg` (Suggest a song, shot), `#oot-song-pick` (Add to setlist / Add to rehearsal, shot), `#oot-mbr-contact`
(member phone & email, shot), `#oot-mbr-edit` (name & instrument), `#oot-bulk` (Find missing details), `#oot-gc` and
`#oot-gc-pick` (send a gig change), `#oot-notice-sheet`, `#oot-personal` (personal event), `#oot-findtimes`,
`#oot-breakpick`, `#oot-daylist`, `#oot-calfix`, `#oot-dl-offer`, `#oot-edit-review`, `#oot-schedshare` (share
schedule), `#oot-share-pv`, `#oot-social`, `#oot-pub` (publish setlist), `#oot-stage`, `#oot-pay-split`, `#oot-prefs`,
`#oot-portrait-view`, `#oot-vnote` (venue note), `#oot-ann`, `#oot-flyer-panel`, `#oot-flyer-share`,
`#oot-flyer-import`, `#oot-flyer-earlier`, `#ag-filter-sheet` (agenda filter).

**3. ⋮ action sheets: `.oot-action-sheet`, rows `.songs-sheet-btn` (12 + 1 class).** One shared base, but seven add
their own ✨ badge and colours. `#detail-action-sheet` (Gig / Rehearsal options, shot), `#songs-action-sheet`,
`.songs-options-sheet`, `#setlists-action-sheet`, `#setlist-expanded-action-sheet`, `#setlist-edit-action-sheet`,
`#setlist-remove-song-sheet`, `#calendar-events-action-sheet`, `#calendar-events-filter-sheet`,
`#band-roster-action-sheet`, `#member-lightbox-menu-sheet`, `#pay-action-sheet`, `#band-image-share-sheet`.

**4. Full-screen pages and other one-offs (14).** Each has its own class prefix:
`#oot-show` (the gig page from Home, `.sv-*`, shot), `#oot-invite` (`.inv-*`), `#oot-roles`, `#oot-links`,
`#oot-media` (picture picker), `#oot-venue`, `#oot-flyer` (flyer editor), `#oot-fb` (feedback), `#oot-whatsnew`,
`#oot-help`, `#reh-sheet` (rehearsal proposal), `#chat-thread-screen`, `#app-confirm` / `#app-prompt` (dialogs), and
the Calendar day drawer's event cards (`#cal-drawer .cal-event-detail-card`).

Shared vs one-off, in short: family 2 already shares one class set; family 3 shares a base but not its header; families
1 and 4 are styled sheet by sheet. `#gig-detail-modal` alone has about 300 lines of stacked rules. `sheet-system.css`
restyles all four families with one list of role selectors; the ten shot here are the proof.

## Screenshots

Not committed. `shots.mjs` writes them at 390 × 844, deviceScaleFactor 2: each sheet in each look, dark, plus today
and Stage Blue in light mode, and a second picture scrolled down for the long sheets (`-2.png`). `overview.py` makes:

- `overview-all.png`: his four sheets, today | A | B | C.
- `overview-more-sheets.png`: the six other sheets, today | A | B | C.
- `overview-light.png`: every sheet, today light | Stage Blue light.
- `overview-<sheet>.png`: one per sheet, every look side by side (top and scrolled).

## Contrast (measured in the real app, 390 px)

`contrast-sheet.mjs` measures every visible piece of text in the open sheet (the top and the scrolled-down picture):
its colour against the pixels behind it, with the text hidden by an inline `!important` style for the background
picture. It sorts the text into the system's roles. Each figure below is the lowest ratio for that role over all ten
sheets. Text needs 4.5:1, or 3:1 when large (24 px, or 18.66 px bold).

Lowest ratio per role over all ten sheets (top and scrolled). **Bold** is under AA.

| Role | Today dark | A dark | B dark | C | Today light | A light |
|---|---|---|---|---|---|---|
| Title | 7.03 | 5.42 | 17.37 | 11.65 | **2.75** | 9.19 |
| Record name | 11.24 | 10.67 | 16.01 | 14.96 | 7.84 | 15.56 |
| Field label | 7.05 | 5.18 | 6.37 | 5.90 | **1.20** | 5.31 |
| Value | 6.94 | 8.83 | 16.01 | 14.96 | 5.75 | 15.56 |
| Muted | **3.51** | 5.76 | 8.24 | 6.00 | **2.43** | 6.22 |
| Status | 10.24 | 5.62 | 8.24 | 5.31 | 4.82 | 5.52 |
| Primary button | 8.57 | 10.60 | 10.60 | 7.96 | 8.57 | 10.60 |
| Secondary button | 11.07 | 7.69 | 13.92 | 11.65 | 7.26 | 10.60 |
| Quiet button (× ⋮) | 9.29 | 6.86 | 10.23 | 9.23 | **1.24** | 9.15 |
| List choice | 5.32 | 8.83 | 16.01 | 14.96 | 4.84 | 15.56 |
| Input value | 14.27 | 13.04 | 14.28 | 17.68 | 14.25 | 17.68 |
| Input placeholder | 6.01 | 8.51 | 7.34 | 7.10 | **3.37** | 7.07 |
| Other (unsorted) text | 7.47 | none | none | none | **1.37** | none |
| Field-label colours | 6 | 1 | 1 | 1 | 12 | 1 |
| Texts under AA | 1 | 0 | 0 | 0 | 32 | 0 |

C (Daylight) is one theme, the same in dark and light. B was shot in dark only (its light tokens exist but are not
the point of B).

**All three directions pass AA for every text in every sheet shot.** Today's app does not: in dark, the song editor's
"Visible to everyone in the band" hint is 3.51:1; in the light theme 32 texts fail, worst the Edit Gig field labels
(1.20–1.45:1, dark-blue labels on dark-blue cards), the rehearsal's "Download again" link (1.24:1), the BAND/MINE
toggle (1.37:1), the song editor's labels (2.32:1), "GIG OPTIONS" (2.75:1) and placeholders (3.37:1). That is an
existing bug, logged as SHEET-LIGHT-CONTRAST in the checklist.

Today's dark sheets also use 2 title colours, 6 value colours, 4 primary-button styles and 7 secondary-button
styles; each direction uses one per role (secondary buttons show 2 only because a disabled button is muted).

Rerun: `node shots.mjs <out> today,stage-blue,night-set,daylight` writes `contrast.json` (every text) and
`summary.json` (this table).

## Effort to build each in the real app

All three share the same work; they differ only in tokens and in how much the old rules fight back.

1. **Add the system once.** Put the `--sh-*` tokens on `:root` / `body.light` and the role rules in one block in
   `index.html`, without the mockup's `:not(#_1)…` prefix and without `!important`.
2. **Retire the stacked per-sheet rules** that set colours, fonts, glows and the ✨ badge: about 300 lines for
   `#gig-detail-modal`, 70 for `#song-info-modal`, 20–70 for each other legacy modal, and the 23 badge rules. This is
   the bulk of the work and the risk, because some of those rules also fix heights for small phones
   (`r368-static-fit`: the song header is a fixed 98 px with `contain: paint`; edit fields are a fixed 50 px).
3. **Three small render changes**: an `oot-empty` class where a value is "—" (`_r366FieldHtml`, the show view,
   `.sd-fact`) so it reads *Not set*; give the song editor's form labels a class (today they are bare `<div>`/`<span>`
   with inline styles); and sentence-case strings written in capitals (OPEN IN MAPS, MAKE FLYER, GIG OPTIONS).
4. **Tests**: a browser test that opens each sheet family and asserts every field label has one computed colour (the
   `labelColors` check in `contrast-sheet.mjs`) and every text passes AA in both themes; update the consistency
   (CS0) and design-audit (DA1/PA1) baselines; check 360 px wide and Chrome's larger text.

| Direction | Effort | Notes |
|---|---|---|
| A Stage Blue | ~3–4 days | Keeps the dark-on-dark structure, so most inline white text stays readable while old rules are retired one family at a time. Light theme included. |
| B Night Set | ~3–4 days | Same as A, plus turning the gig grid and the show view's cards into rows (the fixed-height fit rules matter most here). |
| C Daylight | ~5 days | A pale sheet inside a dark app: every inline `color:#fff` in the JS-built sheets (many in `#gig-detail-modal` and the r968 modals) must be found, or it disappears. Highest risk of a white-on-pale leftover in a sheet not shot here. |

A sensible order for any of them: the four sheets he sent (one day), then the module sheets (they share classes, so
they move together), then the ⋮ menus, then the remaining legacy modals and full-screen pages.

## How the pictures were made (shortcuts a customer can't take)

- The emulator test build with `?accounts=1`. The phone is emulated by Playwright (390 × 844, deviceScaleFactor 2,
  touch). The emulators run on their own ports (8195 / 9195) so they don't collide with other test runs.
- The fictional band, *Velvet Static Practice*, is made through the app's own sign-up by a fictional leader,
  *Dale Fiction*. Its songs, setlists and three "Sample" mates come from **Home ⋮ → Fill practice band**, tapped like a
  person would; that menu item is offered on the staging build, and `samples=1` stands for that build's flag.
- The gig (*Harbor Lights Night*, every field filled), the rehearsal (notes left empty on purpose), the song on the
  rehearsal (Song details → + Add to rehearsal…) and the calendar file (Rehearsal Details → Download calendar file) are
  all made through the app's sheets. Nothing is seeded.
- Light mode is set through the app's saved preference (`localStorage.darkMode = '0'`) before the page loads.
- **Each concept's CSS is injected with `page.addStyleTag`.** That is the mockup shortcut: none of it is in the app.
- **Empty values are marked with `page.evaluate`** (`data-empty="1"` on any value that is just "—"), so the concepts
  can draw them as *Not set*. In the app this is one class added where each value is rendered.
- Google Fonts (Russo One, Exo 2), which the app already loads, are let through in the screenshot browser.
- Toasts are hidden, and contrast and label colours are read with `page.evaluate` (`contrast-sheet.mjs`).
- While iterating, the CSS was checked against saved static copies of the open sheets (scripts removed). The final
  pictures and numbers come from the live app on the emulators.

Run, from `workspace-proof` (with your own emulator ports, or the defaults):

```
npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace \
  "node ../docs/audit/2026-11-29-app-audit/submenu-looks/shots.mjs <out-dir> [today,stage-blue,night-set,daylight] [sheet,…]"
python3 ../docs/audit/2026-11-29-app-audit/submenu-looks/overview.py <out-dir>
```

It writes `<mode>-<look>-<sheet>.png`, `contrast.json` (every text reading) and `summary.json` (per look: the lowest
ratio per role, anything under AA, and the distinct label colours).
