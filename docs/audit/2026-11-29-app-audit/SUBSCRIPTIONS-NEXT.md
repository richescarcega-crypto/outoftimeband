# Getting ready to sell subscriptions: the working order (Dec 29, 2026)

The bandleader's go-ahead (Dec 29): once the lessons and the new-bandleader changes are out, build for subscriptions first.
Price, payer, cancellation and pilot were decided Dec 6 in [band-subscriptions-plan.md](band-subscriptions-plan.md): don't ask again.

| # | Piece | Already there | Can be built now, no approval | Needs the bandleader's yes |
|---|---|---|---|---|
| 0 | A new leader's setup | Walked from sign-up to a sent setlist; Home setup line, song import, Pay wording (Dec 29) | The open NL- items in CHECKLIST | Any new look |
| 1 | Faster first opening | Repeat openings are fast (saved on the phone) | FIRST-OPEN-SPEED, below | Nothing |
| 2 | Own address and hosting | Test site already runs on Firebase Hosting | **Plan drafted Dec 29:** [MOVING-PLAN.md](MOVING-PLAN.md). Next: a rehearsal between two local addresses | The address, its cost, the move |
| 3 | Sales page | Lessons, overview, competitor notes | A draft with a fictional band | The words, the look, putting it online |
| 4 | Payments | Dec 6 decisions, draft terms | **Dates and price rules written Dec 29** (workspace-proof/billing/plan-state.mjs, PLAN1 to PLAN5; not in the app). Two rules in it await a yes: the 30 + 30 day trial, and owner downloads for all 12 months. Next: the read-only and hidden states against local emulators, on their own branch | Payment account, sales tax, terms, database permissions, any spending |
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

## Pricing: three independent views (Dec 29; a recommendation, not decided)
Prices below are from search extracts of each maker's own pages; the pages couldn't be opened here, so look at each before quoting it.

| App | Price a month | Several bands |
|---|---|---|
| [BandHelper](https://www.bandhelper.com/main/pricing.html) | Pro $8 (2 to 5 users), $12 (6 to 20) | included; the user limit is for the whole account |
| [Band Mule](https://www.bandmule.com/register.html) | $9.99, 30-day trial | included: all the bands the owner creates |
| [Back On Stage](https://backonstageapp.com/pages/pricing-plans) | $29 / $49 / $79 ($19 / $40 / $63 paid yearly); musicians free | its pages conflict |
| [Bandlio](https://www.bandlio.com/) | $20, 14-day trial, no card (from a search summary; its site not opened) | priced by band; no several-band price found; has an AI helper, "Nix" |
| [BandSlate](https://www.bandslate.com/) | $9 / $19 / $39 for 1 / 2 / 3 bands ($7 and $15 paid yearly; three bands $31 or $39) | priced by band; small free tier |
| [Band Pencil](https://bandpencil.com/pricing) | $29 / $49 / $99 ($24 / $40 / $80 paid yearly) | reports disagree on what the first plan allows |
| [Gigwell](https://www.gigwell.com/pricing) | artists $49, agencies from $99, paid yearly | a booking tool, not a direct rival |
| [Bandinq](https://www.bandinq.com/Pricing) | free tier; $6.99 | seems to be 2 bands free, 5 paid; leans towards finding gigs |
| BandQuill | not confirmed ($10 / $19 / $29 came from another AI) | one reviewer found the app, none found a price |

*Correction:* an earlier version of this note said paying per band is the norm. It isn't: BandHelper and Band Mule include several bands.

- **All three agree:** $9 or $90 for one band; every feature in every plan; no free tier for leaders; musicians and subs free; no card for the
  trial; founding bands get a promise of the price for two years, not a discount; the owner can download everything free for the full
  12 months after stopping (the Dec 6 plan hides records from day 91; that has to change).
- **First answers differed on several bands:** $15 or $150 for up to five bands you own (two of three), or $5 for each extra band (one).
- **Trial:** 30 days, plus 30 more if the band hasn't played a gig yet (two of three); 60 days (one).
- **Biggest risk, all three:** leaders like it and don't pay. Test with about ten outside bands and a hand-sent payment link before building billing.
- **The owner's second opinion (another AI's four proposals, Dec 28), average a month:** one band $7.99 (range $6.99 to $8.99); two $11.49; three
  $14.49; four $17.24; five $19.74.
- **Final round, all three agree (each changed their first answer): $9 a month for the first band, $3 for each extra band the payer owns**
  ($90 and $30 a year). Two $12, three $15, four $18, five $21. $9 rather than $7.99. *Why:* $15 made the second band a $6 jump, where
  most multi-band leaders are; this needs no plan names and no limit. *Loses:* leaders of four or more pay more than under the $15 plan.
  **The bandleader said yes Dec 29 ("Let's go with your pricing").** It replaces the Dec 6 "no multi-band discount" decision. Nobody outside has paid yet, so test it first.
- **The other AI's own final pick:** $7.99 for one band, $3 more for the second and third, $2 more from the fourth ($17.99 for five, $27.99 for ten);
  yearly at ten months' price. It agrees with the team on who pays, free musicians, every feature in every plan, a 30-day trial and testing first.
  With its own example of 1,000 paying leaders: $10,890 a month at its prices, $12,225 at $9 plus $3 (made-up customer counts, before fees).
  *Worth adding from it:* a band that has stopped playing can be archived and no longer counts toward the bill (ARCHIVE-BAND).
