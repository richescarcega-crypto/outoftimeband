# Event types: one name, one icon (Rich, Dec 9)

Rich's request: "on the agenda, personal and important/custom events need to be identified like gig and rehearsal. make sure the filter has all those items in them. make sure personal are private. ... make sure the calendar/filter/create event all use the same terminology ... all have icons that are consistent between calendar/calendar key, create event and agenda."

Checklist items: EVT-TYPES-NAMES, EVT-TYPES-ICONS, EVT-FILTER-ALL, EVT-PERSONAL-PRIVATE (CHECKLIST.md, "Rich's Dec 8 live-app check"). Proof: ET1 (`workspace-proof/browser/eventtypes.browser.test.mjs`).

Scope: private bands (the app Rich's band uses). The original app (r968) keeps its own words and emoji.

## Before: what each place called each type, and its icon

| Type (stored as) | Calendar key | + Event picker | Agenda (type column) | Agenda filter | Month marker | Day card | Share / text |
|---|---|---|---|---|---|---|---|
| Gig (`gig`) | 🎟️ Gig | 🎟️ GIG | "Gig", plus 🎟️ before the title (CSS) | 🎟️ Gigs | 🎟️ | 🎟️ on the GIG tag (CSS) | "Gig" |
| Rehearsal (`rehearsal`) | 🎤 Rehearsal | 🎤 REHEARSAL | "Rehearsal", plus 🎤 before the title (CSS) | 🎤 Rehearsals | 🎤 | 🎤 on the REHEARSAL tag (CSS) | "Rehearsal" |
| Unavailable (`blackout`) | 🚫 Unavailable | 🚫 UNAVAILABLE | "Unavailable", **no icon** | 🚫 Unavailable | 🚫 | **no icon** | not shared |
| Important date (`custom`, `importantDates`) | ★ (gold) Important date | ⭐ (emoji, green) IMPORTANT DATE | **"Date"**, **no icon** | ★ Important dates | ★ (gold, the gig's colour) | ★ (green) | **"Band date"** |
| Personal (`users/{uid}/personal`) | calendar-with-person SVG, Personal | **🔒** **PERSONAL · ONLY ME** | **"Only me"** / **"Shown busy"**, SVG before the title | calendar-with-person SVG, Personal | calendar-with-person SVG | SVG + **"🔒 Only me"** tag | **"Only me appointments"** |
| Rehearsal proposal | — | 🗳 PROPOSE REHEARSAL (musicians) | — | — | — | — | — |

What was inconsistent:
- Important date had four names ("Important date", "Important dates", "Date", "Band date") and three icons (★ text star, ⭐ emoji, nothing), and two colours (gold like a gig, green).
- Personal had three names ("Personal", "Personal · Only me", "Only me") and two icons (a lock emoji in the picker, a calendar-with-person drawing elsewhere).
- In Agenda, only gigs and rehearsals had an icon; Unavailable, Important date and Personal were plain text in a grey column.
- Gig, rehearsal, unavailable and important-date icons were emoji (they look different on every phone and can't take the app's colours or light mode); Personal was a drawing. Day cards and Agenda drew gig/rehearsal icons with CSS `content:`, so they couldn't be compared or read by a screen reader.

Not type labels (checked, unchanged): Home's twin pills say "Next rehearsal" / "Next gig" in words and have no icons; calendar files (.ics) use the event's own title; notifications only mention rehearsal proposals ("Rehearsal proposal waiting for your response"). Holiday and Birthday in the key are automatic markers, not event types, and keep their flag and cake.

## After: one name and one icon per type

All of them come from one table, `js/oot-event-types.js` (`OOT_EVT`). Every place draws `<svg><use href="#oot-evt-<type>"/></svg>` from one sprite, so the key, the picker, Agenda, the filter, Month and the day cards show literally the same drawing, and ET1 compares the symbol ids.

| Type | Name (everywhere) | Plural (sentences only) | Icon | Colour (dark / light) |
|---|---|---|---|---|
| `gig` | **Gig** | Gigs | A ticket, tipped slightly, notched on both sides, with a perforated stub and a music note on its face | gold `#f5c518` / `#8a6200` |
| `rehearsal` | **Rehearsal** | Rehearsals | A stage microphone: grille capsule, cradle and stand | blue `#4a9eff` / `#1a56b0` |
| `blackout` | **Unavailable** | Unavailable | A "no entry" circle with a bar | red `#ff4757` / `#c8102e` |
| `custom` | **Important date** | Important dates | A star to remember, with a small spark at its shoulder | teal `#06d6a0` / `#03795a` |
| `personal` | **Personal** | Personal | A padlock whose keyhole is a person: locked to you | lavender `#b9a3ff` / `#6a4fd6` |

Why these names:
- **Gig, Rehearsal**: already the same everywhere, and what musicians say.
- **Unavailable**: already used in band mode everywhere ("Blackout" was the original app's word).
- **Important date**: the key, the picker and the filter already said it; "Date" and "Band date" were the odd ones out. It also says why it's on the calendar.
- **Personal**: the key, the filter and the Month marker's title already said it, and it's one word that fits a chip. "Only me" described who can see it rather than what it is, so it now lives in the explanation instead: the picker says "Only you see it — share just "busy" with a band if you like", and the sheet says "Only you see this — not your bandmates, not band admins." A personal event shared as busy shows a small dashed "Busy shared" tag next to its title.
- Plurals only appear where a sentence talks about several: the filter's summary ("Showing Gigs + Rehearsals only") and the share sheet ("Gigs, rehearsals and important dates").

The icons use a 24-pixel grid with 2-pixel round strokes in the type's colour (`currentColor`). They're readable from 12 px (Month, two markers on a date) to 26 px (the picker). In light mode each colour switches to a darker version that's readable on white. Icons beside their name are hidden from screen readers (the name is read out). The Agenda row's label still reads its type.

Where each one shows now:
- **Calendar key**: icon and name for all five, then Holiday and Birthday.
- **+ Event ("What kind of event?")**: the same icon and name. The label is set in capitals by CSS, so the text is still "Gig". Propose rehearsal (for musicians) uses the rehearsal microphone. Each button has `data-type`.
- **Agenda**: every row ends with a type chip (icon and name, tinted with the type's colour). Each date strip starts with the icon of the date's main type. Important-date strips are teal.
- **Agenda filter**: all five types, with the same icon and name. Filtering by any one type shows only that type.
- **Month**: the same icons as date markers (Personal shows only on its owner's phone).
- **Day cards**: the type's icon starts the title. Personal shows a "Personal" chip where "🔒 Only me" used to be.
- **Share / text / email**: "Important date" replaces "Band date". The note under the list now says "Not included: Personal events, anyone's busy time, and unavailable dates."

## Personal stays private (EVT-PERSONAL-PRIVATE)

**No leak found.** What was checked:
- Data: a personal event lives only at `users/{uid}/personal/{id}`. The rules let only that account read or write it (R-PERS.1: bandmates, owners, admins, other bands and signed-out visitors are all refused). "Show me as unavailable" writes only `{ memberId, date, start, end, updatedAt }` to `bands/{b}/busy` (R-PERS.2: a title or note is refused).
- The app loads personal events only for the signed-in account. Agenda's Personal filter, Month's marker, day cards and Agenda rows draw only from that account's own list. Share, text, email and calendar files only include gigs, rehearsals and important dates.
- ET1 (from Dana's phone, after Rich books a personal "Vet visit (fictional)" with a note and shares only busy):
  - Agenda shows the gig, the rehearsal, Rich's unavailable day, the important date and "Rich · Busy" as Unavailable.
  - Filtering by Personal shows nothing.
  - Month has no personal marker.
  - Home, the in-memory events and the calendar-file export hold no trace of the title or note.
  - The band's busy document holds only the interval.
- PV1 and SS1 (existing) cover the database refusal from a bandmate's and another band's phone, conflict prompts (busy, never the title), and share/chat/download.
- Hardening while here: when a different account signs in on the same phone without reloading, the previous account's personal list is cleared at once, before the new account's list loads. (Signing out already reloads the page.)

## Also fixed in the slice

The calendar key button opened and immediately closed on a mouse click (desktop, or a test's click): `pointerup` opened it and the `click` that followed closed it. The click now respects the same 350 ms guard that touch already used. On a phone, the touch handler already stopped the click.
