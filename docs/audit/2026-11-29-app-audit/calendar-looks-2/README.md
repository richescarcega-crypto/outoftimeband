# Calendar looks, round 2: five Month-view concepts in blue and gold

Rich, after round 1 (Opening Night, Black Tie, Out of Time lettering, Pad Machine): *"On the calendar I think we need
to stay with the blue and gold theme. I didn't like any of those; I like the original one better… refine it, and in
some cases think outside the box… think fresh."* His first brief still stands: he likes today's calendar but was never
thrilled with the colour of the month name and the day numbers, and wanted more gold, maybe raised letters.

So this round has no costumes (no bulbs, metal, engraving or drum pads). Everything stays in the app's navy, blue and
gold. There are two refinements of today's calendar and three fresh layouts. These are mockups only. Nothing is merged
into the app, and `index.html` and `js/` are untouched.

| File | What it is |
|---|---|
| `1-gold-leaf.css` | **1 · Gold Leaf**: refinement, closest to today |
| `2-midnight-gold.css` | **2 · Midnight & Gold**: refinement, deeper blue |
| `3-gold-nights.css` | **3 · Gold Nights**: fresh, gig nights are gold tiles |
| `4-headline.css` | **4 · Headline**: fresh, the month as a poster headline |
| `5-horizon.css` | **5 · Horizon**: fresh, this week up close |
| `shim.js` | Mockup shim: writes the day classes and small labels that a real `rCal()` would write (see below) |
| `shots.mjs` | Builds a fictional band through the app's screens and takes every screenshot and contrast reading |
| `contrast-cal.mjs` | Round 1's contrast reader, extended to the shim's labels |
| `compose.mjs` | Lays the screenshots side by side with labelled panels |

## The five concepts

**1 · Gold Leaf (refinement).** It keeps today's calendar: the same electric-blue panel, navy tiles and weekday chips.
The month becomes raised gold lettering on a deep-blue band, the day numbers get a clear order (past dimmed, weekends
cooler blue, gigs gold, rehearsals blue, unavailable red), gig and rehearsal days get a short coloured bar under the
tile, and today is a gold disc in a gold ring.

**2 · Midnight & Gold (refinement).** It keeps the same grid, but the bright blue panel becomes deep midnight blue with
an electric-blue rim, so the gold is the brightest thing on screen. The month is satin gold with a light sweep. The
weekday "buttons" become plain labels on one gold rule, because they were never buttons. Tiles are blue glass with a
gold cap for a gig and a blue cap for a rehearsal.

**3 · Gold Nights (fresh).** A gig night is a solid gold tile with the date and the venue's initials (PS, LR) in
navy, and a rehearsal is a solid blue tile, so from arm's length the month reads "gold = we play, blue = we practise".
The heading adds a one-line count under the month: "2 gigs · 2 rehearsals".

**4 · Headline (fresh).** The month name is set big (44 px), in raised gold, into a royal-blue band, with the year
small above it, like a poster headline. Below it the tiles go away. The days sit on open navy with thin week rules,
and the events are discs behind the date: a gold disc for a gig, a blue disc for a rehearsal and a gold ring for
today.

**5 · Horizon (fresh).** Today's week opens up into a taller, lit strip of blue glass with a gold horizon line under
it. Each day in it shows its weekday and a bigger date, and a gig night shows the venue's initials on a gold cap.
Weeks already gone fold down to slim, faded rows (still 44 px tall to tap), so the eye lands on "now" and reads
forward.

**What all five share** (and what fits the pop-up sheet redesign: one label colour, one value rule, gold for the most
important thing). Gold is used for only three things: the month name, gig days and today. Rehearsals are always the
app's rehearsal blue, unavailable days are always the app's red, and personal entries are always lavender: the colours
in `js/oot-event-types.js`, with their `light` variants in light mode. Labels (weekdays, the count) are one pale blue
in dark mode and one ink blue in light mode. Plain day numbers are white or ink, past days are a dimmer step of the
same, and weekends are a cooler step. Nothing animates.

## Pictures

Not committed. `compose.mjs` writes four sheets (2× pixels):

1. `1-overview-dark.png`: Today's calendar, then 1–5, dark mode, 390 px
2. `2-closeups-dark.png`: the month heading and first two weeks of each
3. `3-overview-light.png`: the same as 1 in light mode
4. `4-september-360.png`: the heading at 360 px with the label set to "SEPTEMBER 2026"

## Contrast (measured in the live app, 390 px, both themes)

Each figure is the lowest in its group. Text needs 4.5:1, or 3:1 for large text (the month names). Event marks need
3:1 (WCAG 1.4.11). Gradient lettering is judged by its weakest gradient colour against the pixels behind it. Groups a
concept does not show are marked "–". **Bold** marks a fail.

| Group | Today dark | 1 | 2 | 3 | 4 | 5 | Today light | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Month name (≥3) | 5.36 | 5.69 | 8.23 | 10.41 | 5.18 | 8.97 | 5.94 | 4.21 | 4.25 | 5.02 | 4.81 | 4.93 |
| Year (split out) | – | – | – | – | 5.49 | 11.13 | – | – | – | – | 6.23 | 8.92 |
| Month count | – | – | – | 11.07 | – | – | – | – | – | 8.49 | – | – |
| Weekday labels | 5.04 | 8.22 | 8.62 | 11.22 | 11.28 | 9.78 | 7.69 | 6.58 | 6.00 | 8.35 | 9.06 | 8.26 |
| Weekday inside a day | – | – | – | – | – | 6.24 | – | – | – | – | – | 7.36 |
| Day numbers (incl. past) | 11.66 | 6.32 | 6.60 | 5.73 | 5.20 | 5.26 | 15.35 | 5.06 | 4.92 | 5.06 | 4.88 | 5.10 |
| Gig-day number | 11.76 | 10.73 | 9.11 | 12.01 | 12.88 | 6.95 | 15.37 | 7.18 | 7.42 | 12.01 | 12.88 | 7.61 |
| Venue initials | – | – | – | 8.93 | – | 11.91 | – | – | – | 9.44 | – | 11.91 |
| Today's number | 11.18 | 10.79 | 7.38 | 10.69 | 11.92 | 5.92 | 9.55 | 10.79 | 7.61 | 7.90 | 7.90 | 7.49 |
| Unavailable-day number | 9.27 | 10.24 | 9.25 | 8.56 | 10.28 | 8.68 | **3.99** | 8.14 | 8.14 | 8.14 | 7.74 | 8.14 |
| Gig mark (≥3) | 11.59 | 10.50 | 8.76 | – ¹ | 9.72 | 6.57 | 3.50 | 5.12 | 5.29 | – ¹ | 4.80 | 5.11 |
| Rehearsal mark (≥3) | 6.85 | 6.69 | 5.26 | 6.52 | 6.22 | 3.90 | **2.74** | 7.00 | 6.74 | 6.18 | 6.65 | 6.50 |
| Personal mark (≥3) | 8.77 | 8.55 | 6.73 | 6.87 | 8.16 | 6.59 | 3.40 | 5.67 | 5.48 | 5.67 | 5.39 | 5.67 |
| Unavailable mark (≥3) | 5.67 | 5.51 | 4.79 | 4.43 | 5.33 | 4.49 | 3.26 | 5.88 | 5.88 | 5.88 | 5.59 | 5.88 |

¹ In 3, the gold tile and the venue initials replace the ticket mark on a gig day.

Every concept passes every group in both themes. Today's light theme fails on the rehearsal mark (2.74) and the
unavailable red date (3.99), because it keeps the dark tiles and draws the light-mode marks on them. All five fix
this the same way: light tiles in light mode, with the app's `light` event colours.

The day numbers are lower than today's (5 to 6.6 against 11.7) on purpose. The lowest are the past days, dimmed one
step so the month ahead stands out.

The thinnest margins are Horizon's rehearsal mark in today's lit strip (3.90, needs 3) and the light-mode month names
(4.2 to 5.0, need 3). Tap targets: every day keeps one seventh of the panel width (about 50 px at 390, about 45 px at 360, read from
the screenshots) and at least 44 px of height (Horizon's folded past weeks; the others are 56 px or taller). The
`onclick` and the 7-column layout are unchanged. At 360 px "SEPTEMBER 2026" fits in all five without shrinking (text
spans 28–332 px of 360 at most). Today's app shrinks it to 24 px there.

## What applying one would involve

All five restyle the same elements as round 1: `#calendar-hero-date-row`, `#mlbl`, `#cgrid`, `.dhdr`, `.dc`, `.dn`,
`.dc.td`, `.dc.has-blackout` and the marks. A real merge should:

1. **Retire the stacked old rules** for `.mlbl`, `.dhdr`, `.dc` and `#calendar-hero-date-row` in `index.html` and put
   one block in their place. The mockups beat them with `!important` and a 3-ID prefix. This is the bulk of the
   effort and the risk, as in round 1, because some old rules size the header for small phones.
2. **Write the shim's output in `rCal()`.** That means adding `has-gig`, `has-rehearsal`, `past`, `wkend` and
   `wk-now` to the `.dc` class list. `rCal()` already computes `eventTypes`, today and the column, so this is a few
   lines. Concepts 3 and 5 also need the venue initials from `gigDetails[id].venue`. Concept 4 needs the year in its
   own `<span>` in `#mlbl`, concept 3 needs the month count, and concept 5 needs the weekday inside each day.
3. **Concept 5 only:** row heights become content-sized (`grid-auto-rows:auto`). This changes r308's fixed six-week
   height, which keeps the panels below from jumping between months. Either keep a fixed total height, or accept the
   jump.
4. **Re-run** DA1/PA1 and the Calendar browser tests (calendarviews, phonecal, eventtypes, keepplace) on a phone
   viewport, plus a 360 px check and the month-change animation (`.mlbl.flip`).

| Concept | Effort (incl. tests and a phone check) | Notes |
|---|---|---|
| 1 · Gold Leaf | ~½ day | Closest to today. Needs the classes only. |
| 2 · Midnight & Gold | ~½ day | Same as 1, plus retiring the weekday-chip rules. |
| 3 · Gold Nights | ~1 day | Classes, venue initials and the month count. Check long venue names and a day with a gig and a rehearsal together. |
| 4 · Headline | ~1 day | The year span, the taller header (check that the header card and pills still fit on short phones), and the disc layout. |
| 5 · Horizon | ~1½ days | Variable row heights against r308, weekday labels, and the strip on the first and last weeks of a month and in other months (no `wk-now`). |

## Recommendation

**3 · Gold Nights**, with **1 · Gold Leaf**'s raised heading and today disc if Rich wants to stay closer to what he
knows.

Gold Nights answers the question a band actually asks the calendar, "when are we playing?", from across the room. It
keeps his grid and his blue and gold, and gives gold one job (a gig). The venue initials mean a bandmate rarely has to
open the day. Gold Leaf is the safe choice: it is exactly the calendar he likes, with the gold month and the clearer
day numbers he asked for, and it is the cheapest. Headline is the boldest heading, but its open layout is the biggest
change. Horizon is the most useful for "what's this week", but it is the most work and it changes the fixed month
height.

## How the pictures were made (shortcuts a customer can't take)

- The emulator test build with `?accounts=1`, run from the `workspace-proof` harness on the development branch
  (`claude/peaceful-maxwell-hw7kjr`, where round 1 was also made). The phone is emulated by Playwright at 390 × 844,
  deviceScaleFactor 2, touch.
- The fictional band, *Velvet Static (fictional)*, is made through the app's own sign-up. The events are added through
  Calendar → the date → *What kind of event?*: gigs on today+3 (Pier Street Hall) and today+10 (The Lantern Room),
  rehearsals on today+1 and today+7, a personal appointment on today+13, and an unavailable day on today+19. The
  holiday flag is the app's built-in Christmas. **Nothing is seeded.**
- Light mode is set through the app's saved preference (`localStorage.darkMode = '0'`) before the page loads.
- **Each concept's CSS is injected with `page.addStyleTag`, and `shim.js` with `page.addScriptTag`.** These are the
  mockup shortcuts: none of it is in the app. The shim reads the app's `events` and `gigDetails` and writes the
  classes and labels listed above.
- `page.evaluate` is used to close the day drawer, hide toasts, read contrast (each label hidden by an inline style for
  the background screenshot), and set the label to "SEPTEMBER 2026" for the 360 px check.
- Google Fonts, which the app already loads (Russo One and Exo 2), are let through so the real typefaces show.
- The band has no uploaded logo.

Run from `workspace-proof` (set `OOT_WP` to its `browser` folder when this folder sits in a checkout without it):

```
npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace \
  "node <this folder>/shots.mjs <shots-dir> [before,1-gold-leaf,…]"
node <this folder>/compose.mjs <shots-dir> <sheets-dir>
```
