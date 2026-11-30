# Home on the day of a gig: design review (2026-11-30)

**Reproduced on `eece12d`** (fictional band, Galaxy width with Chrome's bar, 412 × 770; the original logo and catchphrase; the six-person photo; November Party today, Load-in 5:30 · Sound check 6:45 · Show 7:30 PM). Script: `workspace-proof/browser/tonight-repro.browser.test.mjs` (by hand, not in the suite).

| What Rich saw on the Galaxy | On eece12d | Why |
|---|---|---|
| November Party twice | Yes: the Next Gig card and a separate TONIGHT card below it | Next Gig stays a countdown card; the show-day card (`#oot-tonight`) is added under it |
| Empty countdown tiles | Yes: DAYS / HRS / MIN with no numbers | On the day the countdown stops filling the tiles but still shows them |
| TONIGHT! clipped | Yes: the line ends 7 px below the card's bottom edge | "TONIGHT! 🎸" is added under the tiles in a card of fixed height (144 px) |
| The photo loses faces | Yes: the photo drops from 249 to 134 px, so the cover crop cuts heads | The extra Tonight card takes 115 px from the photo |
| 8 PM hard-coded | Yes: a 7:30 PM gig tomorrow shows 1 d 10 h 16 m; the right answer is 1 d 9 h 46 m (30 min long) | The countdown aims at `date + 'T20:00:00'` whatever the show time |
| Tomorrow → today with Home open | Yes: past midnight it still counts down (00:19:58 to 8 PM); no Tonight state | Nothing re-renders Home when the date changes; only the 8 PM target triggers it |

## The two layouts (same logo, event and photo)

- **A — the Next Gig card becomes Tonight, in place** (same 144 px slot). **TONIGHT**, **Open show ›**, the title, the venue, then three tiles: **Load-in 5:30 PM · Sound check 6:45 PM** (only if set) **· Show 7:30 PM**. Band photo **249 px**: **all six people**, as on any gig day.
- **B — a compact Tonight row** (66 px): TONIGHT, title, venue, then "Load-in 5:30 · Check 6:45 · Show 7:30 PM"; a tap opens the full show. Band photo **327 px**, but this wide group photo is zoomed to fill the taller panel, so **only the middle four people show**. More height doesn't mean more of the band.

Images: [now-A-B.png](now-A-B.png) (eece12d today | A | B), one per phone at Galaxy scale: [A-galaxy.png](A-galaxy.png), [B-galaxy.png](B-galaxy.png).

## Other cases, shown with A ([A-cases.png](A-cases.png))

- **A rehearsal that day:** the rehearsal pill stays at the foot of the logo panel (it opens the rehearsal), and the Tonight card opens the gig. Each appears once. Photo 243 px, the usual 6 px reminder cost.
- **Two gigs today, same band:** the card shows the next one to load in, and **"TODAY · 1 OF 2 ›"** swaps to the other. Each gig appears once and opens its own show.
- **A gig in another band too:** this band's show fills the card. The other band's is one line on the photo, "Also today · **Second Set**: Late Show · Load-in 10:00 PM ›", which opens it in that band.
- **Canceled:** the card stays in place, red, "TONIGHT · CANCELED", with the times struck through and a CANCELED stamp. The title stays readable. **Details ›** shows who canceled and why.

## Recommendation: A

- **Arrival at a glance:** a musician sees when to arrive, in the place Next Gig always is.
- **Nothing moves:** the photo keeps its height and all six people.
- **B's extra height crops** a wide group photo instead of showing more of it.

## Once chosen, the build must prove (fictional events, through the screens)

- **The same card through the day:** the day before, the countdown aims at the gig's own time (a 7:30 PM gig ends at 7:30, not 8).
- **At midnight, with Home open, the card turns into Tonight.**
- **One November Party on Home;** Open show opens its show view.
- **The edge cases:** a rehearsal the same day, two gigs the same day, a gig in another band, and a canceled show, each appearing once and opening the right details.
- **Galaxy width with Chrome's bar:** the photo keeps its height and all six people, and nothing is cut off.
