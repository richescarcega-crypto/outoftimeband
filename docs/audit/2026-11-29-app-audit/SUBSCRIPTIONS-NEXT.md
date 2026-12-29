# Getting ready to sell subscriptions: the working order (Dec 29, 2026)

The bandleader's go-ahead (Dec 29): once the lessons and the new-bandleader changes are out, build for subscriptions first.
Price, payer, cancellation and pilot were decided Dec 6 in [band-subscriptions-plan.md](band-subscriptions-plan.md): don't ask again.

| # | Piece | Already there | Can be built now, no approval | Needs the bandleader's yes |
|---|---|---|---|---|
| 0 | A new leader's setup | Walked from sign-up to a sent setlist; Home setup line, song import, Pay wording (Dec 29) | The open NL- items in CHECKLIST | Any new look |
| 1 | Faster first opening | Repeat openings are fast (saved on the phone) | FIRST-OPEN-SPEED, below | Nothing |
| 2 | Own address and hosting | Test site already runs on Firebase Hosting | **Plan drafted Dec 29:** [MOVING-PLAN.md](MOVING-PLAN.md). Next: a rehearsal between two local addresses | The address, its cost, the move |
| 3 | Sales page | Lessons, overview, competitor notes | A draft with a fictional band | The words, the look, putting it online |
| 4 | Payments | Dec 6 decisions, draft terms, **the device policy below (Dec 29)** | **Dates and price rules written Dec 29** (workspace-proof/billing/plan-state.mjs, PLAN1 to PLAN5; not in the app). Two rules in it await a yes: the 30 + 30 day trial, and owner downloads for all 12 months. Next: the read-only and hidden states against local emulators, on their own branch | Payment account, sales tax, terms, database permissions, any spending |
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

## APPROVED POLICY: what a subscription covers (the bandleader, Dec 29, request 540)

This is the one place the policy is kept; other documents point here. It sets direction only. It doesn't approve building billing,
spending, or any change to the live app.

**Price.** Charged by bands owned, never by device, phone type or musician. First band $9 a month or $90 a year; each extra band owned
$3 a month or $30 a year. Members and subs are free. Every feature is included.

**Devices.** One subscription covers every supported device signed in to the same account: Android phones and tablets, iPhones, iPads.
Several at once, replaced or switched between Android and Apple with no extra charge. No device limit; look again only if serious abuse is
documented.

**Computers.** GigLine opens at its web address on a computer today, but in the phone layout, with formatting faults. A proper desktop layout will
be built and is in the same subscription. Don't advertise it before it is built and tested.

**Order of work (the bandleader, Dec 29): phone, then tablet, then desktop.** Desktop never delays the other two.

**Why desktop matters.** At home a leader works faster on a computer, and files already there (songs, lyrics, charts) go straight in without
being moved to a phone or the cloud first. A strong selling point once it is ready.

**Everything stays in step by itself** between phone, tablet and computer; nobody presses Sync.

**Rules for the billing build**
1. Paid status belongs to the account and the active bands it owns. No device, phone type or browser is ever part of it.
2. One paid record per band. Before any payment starts, the server checks that band; if it is paid, every device shows who pays and until when,
   with no way to pay again. Two devices paying at the same moment must end in one subscription.
3. Every musician and sub keeps their own account and role. Paying never changes a role.
4. If the app is ever in Apple's or Google's store, the same policy holds. A subscription bought in a store must be recognised on
   the other kind of phone, and must not double one bought on the web. Check each store's payment rules and fees at that time.

**Tests before selling** (real devices, not only simulated sizes)
- DEV-1: one account on an Android phone, an Android tablet, an iPhone and an iPad together; a change on one shows on the others.
- DEV-2: pay on one, and the others show it paid without signing in again; none offers to pay again.
- DEV-3: tap Pay on two devices at the same moment: one subscription, one charge.
- DEV-4: a new phone replaces an old one, and Android is swapped for Apple: everything is there, nothing to pay.
- DEV-5: a second owned band adds $3, not $9; a member or sub of a paid band is never asked to pay.
- DEV-7: with a phone, a tablet and a computer open together, a change to a song, lyrics, setlist, gig or chat on any one shows on the other two by
  itself, and after a spell with no signal; two people editing the same thing lose nothing without being told.
- DEV-6: Stage mode on a tablet with no signal, after a change made on the phone (STAGE-TABLET-2 and 3).

**Sales page wording, approved as a concept.** Publish it only when what it says is finished and tested.

> ONE SUBSCRIPTION. YOUR ENTIRE BAND.
> Android • iPhone • Android Tablet • iPad
> Starting at just $9/month.
> All your devices. All your bandmates. All features.
> No per-device fees. No per-musician fees. No separate Android or Apple charges. No feature upgrades to purchase.
> Pay for your bands, not your devices.

- *Not ready to say yet:* the tablet names, until the tablet layout is live and tried on a real iPad and a real Android tablet.
- **Approved Dec 29:** a line beside the price, "Own more than one band? Each extra band is $3 a month," so nobody reads
  "one subscription" as covering every band.

**Customer questions (draft)**
- *Do I pay again for my tablet?* No. Sign in with the same account.
- *Can I use my phone and tablet at the same time?* Yes.
- *I'm changing from Android to iPhone. Do I buy it again?* No. Sign in on the new phone.
- *Do my bandmates or subs pay?* No. The band's owner pays; everyone they invite is free.
- *I own two bands.* The first is $9 a month and the second is $3.
- *Does everything look the same on each device?* Your band's information does. A few settings stay on each device, such as text size in Stage mode
  and whether that device gets alerts.
- *Can I use it on a computer?* Not advertised until there is a computer layout.

**Never name another app publicly** (the bandleader, Dec 29): not on the sales page, in ads, lessons, customer answers or this public project.

## Pricing: three independent views (Dec 29; the $9 + $3 result is approved)
The names, prices and links are kept in a private page of the bandleader's, not in this public project.
In short: rivals run from free to $99 a month; most that charge do so by band, some include several bands for one price, and musicians are often free.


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
