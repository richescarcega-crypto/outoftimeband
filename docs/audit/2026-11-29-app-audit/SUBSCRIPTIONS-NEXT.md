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
- **Timed** (simulated phone, 4x slower processor, average of 3; empty phone to the sign-in screen, before the last logo came out):
  slow connection 13.7 s before, 10.5 s after; ordinary 4G 3.9 s before, 3.5 s after.
