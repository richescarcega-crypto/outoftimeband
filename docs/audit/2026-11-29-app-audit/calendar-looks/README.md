# Calendar looks: four directions for the Month view

Rich, Dec 9: *"I've never been thrilled with the color of the months and the days. I wanted more gold, maybe the month
to almost look like 3D raised letters… let me see some ideas."*

These are mockups only. Nothing here is merged into the app. Each concept is one CSS file in this folder. It is
injected over the real app, which runs on the local emulators with a fictional band, and screenshotted.

| File | What it is |
|---|---|
| `marquee.css` | **A: Opening Night** (bold, dramatic) |
| `black-tie.css` | **B: Black Tie** (refined, minimal luxury) |
| `out-of-time.css` | **C: Out of Time** (built from the band logo: chrome-blue and gold) |
| `pad-machine.css` | **D: Pad Machine** (music gear) |
| `shots.mjs` | Builds the band through the app's screens and takes the screenshots and contrast readings |
| `contrast-cal.mjs` | Contrast reading for the month panel (see "Contrast" below) |

The screenshots are not committed. They are made by `shots.mjs` at 412 px wide, deviceScaleFactor 2, dark and
light. The full tab is shown, header included.

## The current look, and what's wrong with it

The month sits on a flat, bright electric-blue panel. The weekday names are seven blue gradient buttons. The days are
navy rounded squares with grey-white numbers. Today has a gold outline. Nothing marks a gig day except its small
ticket icon. The gold appears only as a flat yellow "DECEMBER 2026" and yellow weekday text. The blue reads as a
default widget colour, not as the band. The weekday "buttons" look tappable but do nothing.

## A: Opening Night (bold / dramatic)

**Idea.** The month is a theatre marquee. The name is set in extruded gold letters: a polished gradient fill, four
1 px steps of darker gold for the depth, a cast shadow and a warm halo. The sign is ringed top and bottom by bulbs
that chase, by alternating two half-sets of bulbs. The weekdays sit on a backlit cream readerboard strip with black
letters and a gold frame. The grid is a dark stage floor with faint plank lines and a soft light falling from the top.
A gig night is a tile lit from above in gold, with a gold border and a gold date. Today is the spotlight: a bright
pool and a white rim, with the date on a lit gold bulb.

**What makes it pop.** It's the only concept that gives Rich exactly what he asked for, 3D raised gold letters, and
then pushes further: the bulbs, the readerboard, and gig nights that glow. On a phone it reads as "show night" at a
glance.

**Readability.** The readerboard letters are near-black on cream (16:1). Day numbers are warm white on dark tiles
(12.6:1). The gold date on gig tiles is 7.8:1. Today's date is dark on the gold bulb (14.6:1). Only two pseudo-
elements animate, with opacity steps and no layout. Under `prefers-reduced-motion` the bulbs stay still.

**Light theme ("matinee").** A cream stage floor with white tiles. The marquee keeps its navy sign, because signs are
signs. The readerboard flips to black with cream letters. Gig tiles are a warm gold wash with a dark-gold date. Today
has a navy rim with the gold bulb.

## B: Black Tie (refined / minimal luxury)

**Idea.** An engraved invitation instead of a widget. The panel is ink black, framed by a gold hairline. The month is
set in Cinzel, a typeface the app already loads, with wide tracking and a polished gold-leaf gradient carrying one
soft specular line. A centred hairline with a small lozenge sits under it. The weekdays are small engraved capitals
on a single gold rule; there are no buttons. The day tiles are whisper-thin outlines so the serif numbers breathe. A
gig night gets a champagne wash and a gold base rule. Today is a fine double gold ring around its number. Nothing
moves.

**What makes it pop.** It pops through restraint. It looks expensive the way a watch dial or a tour laminate does,
and the gold is precious because there's little of it.

**Readability.** This concept has the highest contrast on the day numbers: 15.3:1 dark, 15.6:1 light. The weekday
labels are 10.6:1 dark and 5.9:1 light. The month name's lightest gradient stop is 6.2:1 on black. In light mode the
darkest-bronze lettering on ivory is 3.4:1, which passes for large text (26 px) but is the thinnest margin of any
concept. If B is chosen, darken the light-mode month by one step.

**Light theme ("ivory card stock").** The panel is ivory with a bronze hairline frame and bronze-gold lettering, ink
navy numbers, a champagne gig wash, and a bronze ring for today.

## C: Out of Time (logo-led: chrome-blue + gold)

**Idea.** The month is lettered like the band's logo. The fill is electric blue. A thick gold outline is drawn under
the fill (`paint-order: stroke`). Behind it are a navy inline shadow and two fading blue "echo" copies trailing
down-right, the motion trail in the logo, all with a slight forward lean. The panel is the logo's royal-blue disc with
its electric-blue rim. The weekdays sit on a navy bar between two gold rails. The day tiles are blue glass, with a
light top edge fading to navy. A gig day gets the logo treatment: a gold outline, a navy inline and two gold echo
offsets. Today is the logo's gold clock face, with the date on a gold disc ringed by twelve hour ticks.

**What makes it pop.** It makes the calendar unmistakably *Out of Time's*, not a generic calendar recoloured. The
clock for "today" is a small joke that bandmates will get.

**Readability.** The weekday labels are gold on navy, 12.1:1. Day numbers are 9.2:1. The gig date is 6.2:1. Today's
date is navy on gold, 12.0:1. The month fill against the panel is 3.9:1; the gold outline carries the letter shapes
and the size is 28 px, so it passes for large text, but this lettering is the busiest of the four. The rehearsal mark
is 4.4:1 and the unavailable mark 4.3:1 on the blue glass. Both are lower than on navy but above the 3:1 needed for
icons.

**Light theme.** The panel is pale blue-white with the same logo lettering, which works on light too. The weekday bar
stays navy and gold. The tiles are white glass with navy numbers. Gig days get a gold outline with blue echoes. Today
keeps the gold clock.

## D: Pad Machine (music gear)

**Idea.** The month becomes a drum machine. The header is a brushed-metal faceplate with four corner screws. The
month sits on a raised, polished gold nameplate with stamped navy letters, like an amp badge: "3D gold" built as an
object, not as lettering. The weekdays are screen-printed on the faceplate, each with a short gold underline. Every
day is a soft rubber pad with a convex highlight and a pressed shadow. A gig night is a pad lit amber from inside.
A rehearsal pad glows blue at the rim. Today wears an LED ring that slowly breathes, and it is still under reduced
motion.

**What makes it pop.** Gigs jump off the month: two lit amber pads are visible from across the room. It speaks
musicians' language, and the tiles are honest, pressable shapes, which is what they are.

**Readability.** The month name is navy stamped on gold, 9.0:1. The weekday labels are 13.2:1. Day numbers are
9.8:1. On a lit gig pad the date and ticket mark are drawn dark (13.0:1 and 11.7:1), because a gold icon on a gold
pad would vanish. The dark-mode unavailable mark is the app's red at 3.3:1 on the grey pad. It passes, but it is the
lowest icon in this concept.

**Light theme ("vintage beige gear").** A warm grey-beige faceplate with cream rubber pads. The gig pads are still lit
amber. Today has a blue LED ring.

## Contrast (measured in the real app, 412 px, both themes)

The shared DA1/PA1 helper (`workspace-proof/browser/contrast.mjs`) hides text with a low-specificity rule, which
these concepts' `!important` rules outrank. It also skips gradient lettering. So `contrast-cal.mjs` hides each label
with an inline `!important` style for the background screenshot, and judges gradient lettering stop by stop: the
weakest gradient colour against the pixels behind it. Each figure is the lowest ratio in its group. Text needs 4.5:1,
or 3:1 for large text (the month names); event marks need 3:1 (WCAG 1.4.11).

| Group | Before dark | A dark | B dark | C dark | D dark | Before light | A light | B light | C light | D light |
|---|---|---|---|---|---|---|---|---|---|---|
| Month name (≥3) | 5.36 | 5.87 | 6.23 | 3.88 | 8.99 | 5.94 | 5.87 | 3.43 | 5.80 | 8.99 |
| Weekday labels | 5.04 | 16.18 | 10.63 | 12.10 | 13.16 | 7.63 | 16.11 | 5.94 | 10.86 | 10.48 |
| Day numbers | 11.66 | 12.62 | 15.31 | 9.20 | 9.81 | 15.35 | 15.88 | 15.55 | 16.36 | 14.47 |
| Gig-day number | 11.76 | 7.75 | 10.77 | 6.21 | 13.03 | 15.37 | 7.86 | 7.68 | 9.13 | 13.03 |
| Today's number | 11.18 | 14.63 | 13.45 | 12.04 | 8.55 | 9.55 | 12.84 | 8.83 | 11.74 | 7.14 |
| Unavailable-day number | 9.33 | 8.40 | 8.72 | 5.57 | 5.24 | **4.01** | 6.89 | 6.83 | 6.84 | 6.32 |
| Gig mark (≥3) | 11.58 | 10.72 | 10.31 | 7.00 | 11.69 | 3.49 | 4.75 | 4.71 | 4.95 | 11.69 |
| Rehearsal mark (≥3) | 6.81 | 6.64 | 6.95 | 4.44 | 4.13 | **2.73** | 6.81 | 6.88 | 6.75 | 6.42 |
| Personal mark (≥3) | 8.76 | 8.57 | 8.88 | 6.41 | 5.27 | 3.40 | 5.52 | 5.58 | 5.48 | 5.20 |
| Unavailable mark (≥3) | 5.66 | 5.59 | 5.70 | 4.34 | 3.26 | 3.26 | 5.73 | 5.78 | 5.72 | 5.48 |

Every concept passes every group in both themes.

The current light theme does not pass: it keeps the dark navy tiles but draws the marks in the light-mode palette.
The rehearsal mark is 2.73:1 and the unavailable red date 4.01:1. This is logged as **CAL-LIGHT-MARKS** in
CHECKLIST.md. All four concepts fix it, because their light themes put the light-mode marks on light tiles.

The header card, the Next gig / Next rehearsal pills, the Month | Agenda toggle and the tab bar are untouched by
every concept. Tap targets are unchanged: the 7×6 grid, the cell sizes within a few pixels, and the same `onclick`.

## What applying one would involve

All four restyle only the same elements:

- `#calendar-hero-date-row` and its `::before` / `::after`: the sign, faceplate or frame.
- `#calendar-hero-date-nav` (height) and `#mlbl` (the month name).
- `#cgrid` (panel background and frame), `#cgrid .dhdr` (weekday labels) and `#cgrid .dc` (day tiles).
- `.dc .dn` (date), `.dc.td` (today) and `.dc.has-blackout .dn` (unavailable day).
- Light theme: the same selectors under `body.light`, plus `.cal-marker svg.oot-evt-*` / `.cal-pip-personal svg` for
  the marks on light tiles. These use the app's own `light` colours from `js/oot-event-types.js`.

The mockups lean on `!important` and a 3-ID prefix (`#sc-cal #cgrid-wrap #cgrid …`, `#calendar-hero-date-row:not(#oot-x)`)
to beat the 20+ layered month-label and grid rules already in `index.html` (r248 to r3xx blocks around lines 830–6000).
A real merge should:

1. **Retire the stacked old rules** for `.mlbl`, `.dhdr`, `.dc` and `#calendar-hero-date-row` in `index.html` and
   put one block in their place. This is the bulk of the effort and the risk, because some old rules also size the
   header for small phones (`cal-header-fit`, the `clamp()` font sizes).
2. **Mark gig days in markup.** `rCal()` already computes `eventTypes`. Add `has-gig` (and `has-rehearsal` for D) to
   the `.dc` class list, one line, instead of the mockups' `:has(.oot-evt-gig)`. `:has()` works in current Chrome and
   Safari but is slower and older Android WebViews lack it.
3. **Month name animation.** `.mlbl.flip` (the month-change animation) moves the element; the extrusion and filter
   come along. Check it on swipe for A and C. D's nameplate is a box, so it flips as one.
4. **Re-run the audits.** DA1/PA1 and the Calendar browser tests (calendarviews, phonecal, eventtypes, keepplace) on
   a phone-sized viewport, plus a check at 360 px wide: the month name sizes were chosen for 412 px. "SEPTEMBER 2026"
   is the longest month and must be checked in A and C, where the letters are widest.

Rough effort, including tests and a phone check:

| Concept | Effort | Notes |
|---|---|---|
| B Black Tie | ~½ day | Simplest. No animation, no pseudo-element art except one hairline and a lozenge. |
| D Pad Machine | ~½–1 day | Simple shapes. Needs `has-gig` / `has-rehearsal` classes and the LED animation guard. |
| A Opening Night | ~1 day | Bulbs, readerboard and drop-shadow extrusion. Check long month names at 360 px. |
| C Out of Time | ~1 day | Stroke, echo shadows and the clock gradient. Check long month names and how the text stroke renders in Safari. |

**Performance.** The heavy effects (stacked `drop-shadow` filters in A and B, layered text-shadows in C) are on the
one month label only. The 31 day tiles use plain gradients and box-shadows, with no filters and no backdrop blur.
The animations are A's two bulb layers (opacity steps) and D's today outline colour, both inside
`prefers-reduced-motion: no-preference`.

## Recommendation

**A: Opening Night**, with D's lit gig tiles kept in mind as a variant.

A answers Rich's own brief, 3D raised gold letters, and takes it further than he pictured: a marquee, a readerboard
and a spotlight are the language of a band's night out. It keeps the band's navy and gold, has the strongest gig
signal of the dark-tile concepts, and works in both themes with every label well above AA. B is the most elegant and
the cheapest, but it may read as quiet next to the band's loud logo. C is the most "on brand", but the logo lettering
at 28 px is busy and its month contrast is the lowest. D is the most fun and the clearest at showing gig nights, but
it moves the app's look towards grey hardware, away from the navy brand.

## How the pictures were made (shortcuts a customer can't take)

- The emulator test build with `?accounts=1`. The phone is emulated by Playwright (412 × 915, deviceScaleFactor 2,
  touch).
- The fictional band, *Velvet Static (fictional)*, is made through the app's own sign-up. A gig on today+3 and
  today+10, a rehearsal, a personal appointment and an unavailable day are added through Calendar → the date →
  *What kind of event?*. The holiday flag is Christmas, from the app's built-in US holidays. Nothing is seeded.
- Light mode is set through the app's saved preference (`localStorage.darkMode = '0'`) before the page loads.
- **Each concept's CSS is injected with `page.addStyleTag`.** That is the mockup shortcut: none of it is in the app.
- Google Fonts, which the app already loads (Russo One, Exo 2 and Cinzel), are let through in the screenshot browser,
  so the mockups use the real typefaces. The test harness blocks them by default.
- Toasts are hidden, and contrast is read with `page.evaluate` (`contrast-cal.mjs`).
- The band has no uploaded logo, so the header shows the "VS" initials where Rich's phone shows the Out of Time logo.
- While iterating, the CSS was checked against a saved static copy of the same page (scripts removed). The final
  pictures and numbers above come from the live app on the emulators.

Run, from `workspace-proof`:

```
npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace \
  "node ../docs/audit/2026-11-29-app-audit/calendar-looks/shots.mjs <out-dir> [before,marquee,…]"
```

It writes `dark-<concept>.png`, `light-<concept>.png` and `contrast.json` to `<out-dir>`.
