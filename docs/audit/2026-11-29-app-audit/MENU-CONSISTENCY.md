# Menu consistency: every menu, sheet, form and page on six tabs (Dec 11)

The bandleader, after reviewing the live app: screens look haphazard, as if built by different people, and he had to
point out each inconsistency himself. He asked for every menu in every tab to be checked and made consistent.

**Scope.** Home, Calendar, Songs, Setlists, Chat and Mates, and the full-screen pages reached from them (invite,
What's New, Help & tutorials, the chat thread, the flyer editor, onboarding / Create my band, the Bands chooser, the
Home ⋮ settings pages). The Pay tab is handled separately (PAY-OWED-SHEET and the Pay helper's work) and is not
changed here.

**The standard (Option E).** Menus, detail views and forms open as a sheet: Stage Blue body (`--sh-bg`), gold title
top left, round quiet × top right, the title row fixed while the body scrolls; × or a backdrop tap closes it.
Read-only section titles gold, Exo 2 12.5 px 700 capitals .04em; form labels gold in sentence case; values white;
help lines `#c3d3ec` (the light tokens in light mode). Pages: one heading pattern (a gold section title above its
card; the one exception is the gold line-word-line divider on Chat and Mates, kept by the bandleader on Dec 11), Option E cards, about 24 px between sections, one gold primary per screen, secondary buttons outlined, no
r968 decorations (✦ rules, spaced-out capitals, glossy gradients).

**How it was checked.** The local emulator app with the fictional practice band (Pat Rivera starts *Harbor Street
Practice*, fills the practice band from Home ⋮, adds a gig from the Calendar), Galaxy size 412 × 915, dark and light.
Each of the 63 items below was opened by tapping, as a person would, and measured in the page: the container, its
surface colour, the title's colour, size and place, the ×, every text's colour and contrast against what is behind
it, capitals and letter-spacing, sparkles, gradients and gold buttons. Before/after pictures:
[samples/menu-consistency/](samples/menu-consistency/) (one file per fixed item and theme, before on the left, after on the right, named as
below: `cal-key-dark.png`, `home-help-tutorials-light.png`…). The test MC1 (`workspace-proof/browser/menuconsistency.browser.test.mjs`)
now walks the ⋮ menus and main forms and asserts the standard in both themes.

**Result.** 63 items checked (126 with both themes). 33 were off the standard; 31 are fixed, 2 are kept on purpose
(see the end). On Dec 11 the bandleader kept the Chat and Mates gold dividers (items 50 and 55; see the end). 30 already met it (most ⋮ menus and module sheets were moved in COLOUR-E and the Dec 10 sheet work).

## Inventory

| # | Tab | How you reach it | What was off | Fix | Status |
|---|---|---|---|---|---|
| 1 | Home | Home tab | "You:" `#4a6a9a` on the logo panel (1.6:1); your name in `#4a9eff` (3.2:1) | "You:" muted `#c3d3ec`, the name white (the panel is Stage Blue in both themes) | Fixed |
| 2 | Home | ⋮ | – (the reference ⋮ sheet) | – | OK |
| 3 | Home | ⋮ → Help & tutorials | Navy gradient card with a gold edge, navy rows with borders, blue title in light | Sheet surface, gold title row with hairline, topics as cards, "Browse by topic" a section title, counts muted | Fixed |
| 4 | Home | ⋮ → What's New | Navy page card, title `#ffd84a` 17 px, each update a gold-edged box with its date inside | Sheet surface and gold title; each date is a section title above its card | Fixed |
| 5 | Home | ⋮ → Announcements | "＋ New announcement" a light-blue line (`#a8caff`); "Active on your Home" a grey label | New announcement is an outlined button; "Active on your Home" a section title | Fixed |
| 6 | Home | ⋮ → Band Activity | "No activity yet." `#aaaabb` | Muted | Fixed |
| 7 | Home | ⋮ → Change logo | – (light: "Shows on Home…" `#cfe0ff` on white, 1.1:1) | Help line muted | Fixed (light) |
| 8 | Home | ⋮ → Change band photo | Light: help line and "Add a photo credit" pale (1.1–1.2:1) | Muted | Fixed (light) |
| 9 | Home | ⋮ → Add social links | – | – | OK |
| 10 | Home | ⋮ → My notifications | – | – | OK |
| 11 | Home | ⋮ → Display Mode | – | – | OK |
| 12 | Home | ⋮ → Arrange Tabs | – | – | OK |
| 13 | Home | ⋮ → Privacy & Data | "Restore all" `#4a6a9a` (2.4:1), orange outline when active | Outlined secondary; dashed and muted when there is nothing to restore; the row title white | Fixed |
| 14 | Home | ⋮ → App version & updates | Light-blue spaced labels, green values, a blue outlined capitals button, "UPDATE NOW" in capitals; header × centred under the title | Section titles gold, versions in cards, Copy running version secondary, Update now the gold primary (sentence case), title row fixed | Fixed |
| 15 | Home | ⋮ → About the beta | Navy card with a gold edge, title `#ffd84a`, no × | Sheet surface, gold title with hairline, round × top right (and a backdrop tap closes it), the band code in a card | Fixed |
| 16 | Home | ⋮ → Create another band (onboarding) | Near-black page, tiny light-blue capitals, white title, light-blue links | Stage Blue page, the step on an Option E card, gold title, labels gold, links quiet | Fixed |
| 17 | Home | ⋮ → Sign Out | – (the shared confirm) | – | OK |
| 18 | Home | Next gig → the gig page | – (Option E since COLOUR-E) | – | OK |
| 19 | Home | Bands (band bar) → Choose a band | Same as 16 | Same as 16; band rows outlined | Fixed |
| 20 | Calendar | Calendar tab | Header ✦ rule, sub-title 2.8 px spaced, month name 2 px spaced | ✦ rule removed, sub-title a section title, month name .02em | Fixed |
| 21 | Calendar | ⋮ | – | – | OK |
| 22 | Calendar | Key (the key drawing in the header) | A dropdown under the key: navy box, pills with spaced capitals | The standard ⋮ sheet "Calendar key" (title, sub-line, ×, rows) | Fixed |
| 23 | Calendar | Tap a day with a gig (day drawer) | Navy "backstage pass" panel, "December 18" 2 px spaced capitals, gold Russo times, "Add setlist" `#4a9eff` (2.7:1); light: white on white | Sheet surface, gold date title with "Event details" under it, event card, times white, Make flyer / Add setlist outlined | Fixed |
| 24 | Calendar | Tap an empty day (What kind of event?) | – | – | OK |
| 25 | Calendar | → Show, performance (New gig) | Labels `#aaa` / `#ffd84a` Russo capitals (1.3:1 in light); Open in Maps a navy pill | Labels gold, sentence case; Open in Maps and Pick from Contacts outlined | Fixed |
| 26 | Calendar | → Practice (New rehearsal) | Same labels; "Agenda — songs to work on" grey; two gold buttons (Add, Add rehearsal) | Labels gold, sentence case; empty agenda muted; Add outlined | Fixed |
| 27 | Calendar | → Unavailable (Mark Unavailable) | Red capitals labels; help line `#6f86ab` (3.5:1) | Labels gold, sentence case; help line muted | Fixed |
| 28 | Calendar | Gig → Gig details | – | – | OK |
| 29 | Calendar | Gig details ⋮ | – | – | OK |
| 30 | Calendar | Agenda → filter | Light: navy rows, names invisible (1.0:1), Show all types dark | Rows are cards, names in the value colour, Show all types outlined | Fixed (light) |
| 31 | Calendar | ⋮ → Share band schedule | Light: dates pale yellow (1.1:1) | Dates in the value colour | Fixed (light) |
| 32 | Calendar | ⋮ → Rehearsal proposals | Centred title under a ✨ badge, empty space for the badge, faint empty line (2.4:1 in light) | Sheet surface, title left with ×, + New proposal outlined under it, empty line muted | Fixed |
| 33 | Calendar | ⋮ → New rehearsal proposal | Purple sheet, 13 px pink title with spacing, grey capitals labels, purple dashed button | Sheet surface, gold title, gold sentence-case labels, + Add another date outlined | Fixed |
| 34 | Songs | Songs tab | Header ✦ rule and 2.8 px spaced sub-title | As 20 | Fixed |
| 35 | Songs | ⋮ | – | – | OK |
| 36 | Songs | ⋮ → Add New Song | "Find the song" a small light-blue label; light: Find button pale (1.1:1) | Label gold; Find outlined | Fixed |
| 37 | Songs | ⋮ → Quick Paste | Title and × not on one row (× centred under the title); Cancel a grey filled button | Title row; Cancel outlined | Fixed |
| 38 | Songs | ⋮ → Suggest a song | – | – | OK |
| 39 | Songs | ⋮ → Song suggestions | – | – | OK |
| 40 | Songs | ⋮ → Find missing details | – | – | OK |
| 41 | Songs | ⋮ → Share Library | Light: the send buttons grey (4.1:1) | Outlined secondary | Fixed (light) |
| 42 | Songs | ⋮ → Delete Songs | As 37; light: the list a grey well (2.0:1 for artists) | Title row; Cancel outlined; the list a card | Fixed |
| 43 | Songs | Tap a song (Song details) | – | – | OK |
| 44 | Setlists | Setlists tab | Header ✦ rule and spaced sub-title | As 20 | Fixed |
| 45 | Setlists | ⋮ | – | – | OK |
| 46 | Setlists | ⋮ → Add Setlist | Navy gradient sheet, 13 px title, 9 px spaced light-blue labels, a green Create setlist | Sheet surface, gold title row, gold labels, Create setlist the gold primary, Cancel outlined | Fixed |
| 47 | Setlists | ⋮ → Share All Setlists | Light: "Share just one setlist instead…" `#8fc2ff` (1.7:1); send buttons grey | Quiet link colour; outlined buttons | Fixed (light) |
| 48 | Setlists | Tap a setlist | – (setlist colours are the band's own) | – | Kept |
| 49 | Setlists | Setlist actions ⋮ | – | – | OK |
| 50 | Chat | Chat tab | Header ✦ rule and spaced sub-title; a 150 px gap above Band Chat; "MEMBERS" a gold line-word-line divider | As 20; the list starts under the header. The Members divider stays the gold line, word, line (divider B, the bandleader's Dec 8 pick; on Dec 11 he kept it over a plain section title): gold #f5c518 lines and word in dark, #d4a017 lines and deep-gold #7a5800 word in light, Russo One capitals (`chat-divider-*.png`) | Fixed; divider kept Dec 11 |
| 51 | Chat | ⋮ | – | – | OK |
| 52 | Chat | ⋮ → Search chats | – | – | OK |
| 53 | Chat | ⋮ → Shared items | Light: meta line `#9fb3cc` (1.9:1); Open setlist / Open link green outlines (1.7:1) | Meta muted; buttons outlined secondary | Fixed (light) |
| 54 | Chat | Band Chat (the thread page) | Older navy page with r712 gradients and gold glow lines in the header and composer; your bubbles `#2f6dff`, white text 4.4:1; Open setlist pink on the bubble (3.6:1) | The Chat tab's Stage Blue page with one hairline under the header and above the composer, the chat name gold, Chats outlined; bubbles a step deeper (`#2459d6`, 6:1); Open setlist / Update gig outlined white | Fixed |
| 55 | Mates | Mates tab | Header ✦ rule and spaced sub-title; "CONTACTS" line-word-line divider; "Contact list" 2 px spaced | As 20; the Contacts divider stays the gold line, word, line, the same as Chat's (kept Dec 11); Contact list .02em (`mates-divider-*.png`) | Fixed; divider kept Dec 11 |
| 56 | Mates | ⋮ | – | – | OK |
| 57 | Mates | ⋮ → Invite a musician | Navy card, title an 11 px light-blue caption, light-blue labels | Sheet surface, gold title row, gold labels, Invitations a section title | Fixed |
| 58 | Mates | ⋮ → Share Contacts (Export contacts) | 13 px title with 2 px spacing; "Save to this device" a 9 px light-blue label | Sheet title; section title; the option a card | Fixed |
| 59 | Mates | ⋮ → My profile photo | Light: help lines pale (1.1–1.2:1) | Muted | Fixed (light) |
| 60 | Mates | ⋮ → How to pay me | – | – | OK |
| 61 | Mates | ⋮ → Roles | – | – | OK |
| 62 | Mates | Tap a bandmate (inline details) | "Phone:" etc. 9 px spaced; "Not set" `#4a6a9a` (1.6:1) | Labels gold, "Not set" muted, the details on the card colour | Fixed |
| 63 | Calendar / Home | Gig → Make flyer (flyer editor) | Title an 11 px light-blue caption (2.2:1 in light), the gig as the heading | Gold title "Flyer", the gig muted under it | Fixed |

Not walked by tapping: **Send feedback** only exists for a band in the beta (`_ootFbOn`); its sheet is a module sheet
(`.oot-sheet-card`) and takes the same rules. The **onboarding welcome and sign-in** steps use the same `#oot-onboard`
card as item 16 and get the same rules.

## Kept on purpose

- **The gold "line, word, line" divider on Chat (Members) and Mates (Contacts)** (divider B). The bandleader picked it
  on Dec 8 and, after seeing it turned into a plain section title on staging, kept it on Dec 11 ("like the yellow
  divider in the original… make sure we use the yellow line on that tab as well"). Section 8 of
  `css/oot-menu-consistency.css` draws it: two 5 px gold lines fading outward (`#f5c518`; `#d4a017` in light) with the
  word between them in the section-title token (`--sh-label`: `#f5c518` dark, 8.0:1 on the page; `#7a5800` light,
  5.9:1), Russo One 15 px capitals 2.5 px apart, as on Dec 8. Screen readers hear it as a heading. MC1 asserts it in
  both themes. Pictures: `samples/menu-consistency/chat-divider-*.png`, `mates-divider-*.png`.

- **Calendar day drawer and Rehearsal proposals stay inline panels with the sheet look**, not moved into
  `.oot-action-sheet`: both are positioned by many older layout rules and tests read them in place; they now have the
  sheet surface, gold title left and round × right. Moving them is in the checklist (MENU-CONSISTENCY, What's left).
- **Setlist names in their own colour** (pink, teal…) and **member colours** in Chat: the band chose them, and they are
  how people find a setlist or a bandmate (COLOUR-E "Kept on purpose").
- **Sheets open centred, not from the bottom edge**, as Home ⋮ and the Pay reference sheets do; the module sheets sit
  at the bottom. Both are the same sheet; moving every one to one position changes many layout tests and was not asked.
- **Icons in ⋮ rows** read 3.2:1 on their tile; they are non-text (3:1 needed) and match the reference sheets.
