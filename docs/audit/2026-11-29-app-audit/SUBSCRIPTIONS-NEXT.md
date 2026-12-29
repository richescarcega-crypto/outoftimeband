# Getting ready to sell subscriptions: the working order (Dec 29, 2026)

The bandleader's go-ahead (Dec 29): once the lessons and the new-bandleader changes are out, build for subscriptions first.
Price, payer, cancellation and pilot were decided Dec 6 in [band-subscriptions-plan.md](band-subscriptions-plan.md): don't ask again.

| # | Piece | Already there | Can be built now, no approval | Needs the bandleader's yes |
|---|---|---|---|---|
| 0 | A new leader's setup | Walked from sign-up to a sent setlist; Home setup line, song import, Pay wording (Dec 29) | The open NL- items in CHECKLIST | Any new look |
| 1 | Faster first opening | Repeat openings are fast (saved on the phone) | FIRST-OPEN-SPEED, below | Nothing |
| 2 | Own address and hosting | Test site already runs on Firebase Hosting | A moving plan: old links, installed apps, sign-in, alerts, song links | The address, its cost, the move |
| 3 | Sales page | Lessons, overview, competitor notes | A draft with a fictional band | The words, the look, putting it online |
| 4 | Payments | Dec 6 decisions, draft terms | Test-mode only: paid, ending, read-only and hidden states against local emulators | Payment account, sales tax, terms, database permissions, any spending |
| 5 | Support and restore | Feedback inbox; one-command backup; put back one record; delete account; leave or hand over a band | A timed practice restore of a whole fictional band; a support page | First real backup run (on the bandleader's PC) |

GitHub Pages' terms don't allow paid software, so piece 2 comes before the first payment.

## FIRST-OPEN-SPEED, measured Dec 29 on this branch
- Code and styles in the first download: 1,730 KB compressed in 133 files; js/oot-app.js alone is 707 KB.
- Taking out comments and spare spaces when the app is built (names and logic untouched): **1,248 KB, 28% less.** All 133 files
  still parsed. **Built Dec 29** (production/trim.mjs, unit TRIM1 to
  TRIM3); 25 browser tests pass on the trimmed copy, the published build and updating included. The full suite runs on it
  from the next push. Not timed on a real phone yet.
- Order: (1) trim in both builds, with the full browser suite run on the *trimmed* copy; (2) load seldom-used parts (flyers,
  Assistant, Stage mode, Help) when first opened; (3) ARCH-INDEX-SPLIT. Measure an empty phone before and after each.
- *Also Dec 29:* the page's own comments go too (59 to 28 KB), and the original band's two logo pictures (about 290 KB), which every new
  band downloaded unseen, load only where they are shown. The original app's release notes (54 KB) load only
  for its own band, when opened. Six parts nobody needs at sign-in (the Assistant's three, Stage mode's spoken words, the QR maker, the beta
  dashboard) load just after the first screen (js/oot-later.js, LATER1); the offline copy still saves them. js/oot-app.js is over half of
  what's left, so ARCH-INDEX-SPLIT is the next real gain.
- **FIRST-DOOR (Dec 29, on the branch, not published):** both builds put the sign-in screen itself at the top of the page
  (production/door.js), so a phone with nothing saved sees it while the rest arrives. Same words, same look; a tap is kept and
  opens the right screen once the app is there. Phones already in use, and invitation links, are unchanged. Timed the same way
  on a slow signal, one run each: opening picture at 1.8 s, sign-in screen at 2.8 s, app ready at 9.7 s. Without it the sign-in screen waits for the app. Proof: DOOR-U1 to U3, DOOR1. *Not timed on a real phone.*
- **Timed** (simulated phone, 4x slower processor, average of 3; empty phone to the sign-in screen, before the last logo came out):
  slow connection 13.7 s before, 10.5 s after; ordinary 4G 3.9 s before, 3.5 s after.

## A leader with several bands: what others charge (searched Dec 29; search listings, not yet checked on each price page)
| App | Price | Several bands |
|---|---|---|
| [Back On Stage](https://www.capterra.com/p/218297/Back-On-Stage/) | leader $29/mo, or $26/mo paid yearly; musicians free | not stated |
| [Band Mule](https://apps.apple.com/us/app/band-mule-band-calendar/id761447162) | about $9.99/mo, one person pays for the whole band | per band |
| [BANDZONE](https://the.band.zone/en/info/pricing) | $9.50 to $23/mo by band size | each band pays its own plan |
| [GigFrame](https://gigframe-landing.pages.dev/pricing) | per band, not per musician | each band has its own tier |
| [BandHelper](https://bandhelper.com/main/pricing.html) | by number of users and features (one listing: $5 to $9/mo for 2 to 5 users) | one account can hold several; separate accounts if you'd rather pay per band |
| [Your Music Tools](https://yourmusictools.freshdesk.com/support/solutions/articles/203000053449-subscription-plans) | not in the listing | an Agent plan covers up to 5 bands |

- **What it says:** $9 a band sits at the low end. Paying per band is the norm, and a fair plan for one leader with several bands is rare.
- **Recommendation to bring to the bandleader (not decided):** keep $9/mo or $90/yr a band, and add one leader plan at $19/mo or
  $190/yr for up to 5 bands. Two bands cost $18 either way, so it pays off from the third. A leader with two bands is the common
  case: consider the second band at half price instead. Check each price page before deciding.
