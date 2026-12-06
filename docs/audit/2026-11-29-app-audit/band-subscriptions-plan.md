# Band subscriptions and musicians in multiple bands: planning draft

Status: **planning only** (ROADMAP §39, 2026-12-06). Nothing is built, no billing exists, and the live app and the
Firebase project are unchanged. The private beta stays free.

## The model

- **One sign-in per musician.** The account belongs to the person, not the band. This already works: an account can be
  in several bands, with a chooser at sign-in and Home ⋮ → Switch band (OB4, ROADMAP §1).
- **One subscription per band.** Whoever pays for a band covers everyone in it: musicians, admins and substitutes.
  Nobody pays to join a band.
- **Each band keeps its own roster, songs, setlists, calendar, chat and finances.** Already true: every record lives
  under `bands/{bandId}/…` and the rules keep other bands out (R-series rules tests). A subscription changes what a band
  may do, never who can see it.

**Ed's example.** Rich pays for Out of Time and invites Ed. Ed signs up free and plays in Out of Time. Later Ed starts
Ed Brooks Trio with the same account: he pays for the Trio and switches between the two bands. Rich's payment never
covers the Trio, and Ed's never covers Out of Time. If Ed's subscription lapses, the Trio is affected; Ed's place in Out
of Time isn't.

## Price to test

**$9 a month or $90 a year per band** (the year is two months free). It covers unlimited members and substitutes. These
are test prices for interviews and a landing page, not commitments.

## Recommendations

### A leader who pays for several bands
- Each band is billed separately at the same price, all on one account and one card.
- **Account ⋮ → Billing** lists every band you pay for: plan, next renewal and receipts. Cancelling one leaves the others
  alone.
- No multi-band discount at launch. Revisit if beta leaders run several bands, for example a second band at half price.
  It's simpler to test one price first.

### Substitutes
- Free and unlimited, using the existing **Guest** role. Guests see the calendar, setlists and songs they're given but
  not pay, member contacts or rehearsal votes (the current rules already enforce this).
- A substitute in five bands pays nothing; each band's subscription covers them there.
- Substitutes don't count toward any limit, so a band never has to drop a sub to stay within a plan.

### A change in who pays
- Add a **payer** to each band, separate from **owner**. Usually it's the same person, but the drummer could pay while
  Rich runs the band.
- **Handing over:** the current payer taps Transfer billing and picks a bandmate. The bandmate accepts and adds a card,
  and the switch happens at the next renewal. The band never lapses, and nobody is charged twice for the same period.
- **The payer leaves the band or stops paying:** the band runs normally to the end of the paid period. Owners and admins
  see "Nobody is paying for {band} after {date}" with a Take over billing button. The payer's other bands are
  unaffected.
- Only owners and admins can take over billing, so a guest can't end up paying.

### When a band cancels (or a payment fails)
1. **To the end of the paid period:** everything works as before.
2. **Payment failed:** the provider retries for about 14 days. The band keeps working while the payer is asked to fix
   the card.
3. **Read-only for 90 days:** everyone can still open, read and export setlists, songs, the calendar, chat and the pay
   history (the existing guarded export). Nothing new can be added, and members can still leave.
4. **After 90 days:** the band is hidden but kept. Resubscribing within 12 months brings it all back as it was.
5. **Deletion:** after 12 months, with emails at 30 days and 7 days before (export link included). Deleted for good.
- Musicians' accounts, portraits and other bands are never touched. Only the cancelled band's records are.
- Finances are kept for the full 12 months, since bands may need payout history for taxes.

### The private beta
- Free for as long as the beta runs. Beta bands get at least 30 days' notice before any charge and keep everything they
  made. A "founding band" price (for example, the first year at $60) is a decision for Rich.

## What it would take to build (not now)

- **Payments need a server.** A payment provider (for example Stripe Checkout and its customer portal) tells the app
  that a band has paid by sending a message to a server. On Firebase, that means Cloud Functions, which need the **Blaze
  (pay-as-you-go) plan**. The project stays on Spark, so this is the first decision before any build. The alternatives
  are a small payment service outside Firebase or a no-code checkout with manual activation during an early paid pilot.
- **Data:** `bands/{b}/billing` (status, plan, period end, payer member id), written only by the server and never by the
  app. Rules read it to allow writes while a band is active or paid and to make a cancelled band read-only.
- **App:** Account ⋮ → Billing; a band banner for "ends on {date}" and "read-only"; Transfer billing; and the start-a-band
  step offering Subscribe once the beta ends.
- **Proof:** a rules test for active, past-due, read-only and hidden bands, and a browser story with Rich, Ed and a
  substitute in two bands using the payment provider's test mode, before any real card.
- **Sold as a web app** (the current home-screen app), so no app-store cut. A store app would bring the stores' payment
  rules.

## Future Help lesson: "One account, several bands: who pays?"

About 60 seconds, two phones, using Ed's example:
1. Ed accepts Rich's invite and signs up free. "Out of Time is paid for by Rich, and that covers everyone he invites."
2. Ed starts Ed Brooks Trio from the same account: Home ⋮ → Start a band → Subscribe ($9 a month or $90 a year).
3. The band chooser shows both bands; Switch band moves between them. "Each band has its own songs, chat and money.
   Nothing crosses over."
4. A substitute joins the Trio as a guest: "Subs are always free."
5. Billing shows "You pay for: Ed Brooks Trio", with Out of Time not listed. "If you stop paying for the Trio, Out of
   Time doesn't change."
6. Closing card: who pays, what happens if a band stops paying (read-only, export, back within 12 months).

Recorded once billing exists. Until then it stays on the lesson list as "future".

## Decisions needed from Rich before implementation

1. **Price:** keep $9 a month / $90 a year, or test others first?
2. **Payments:** move the project to Blaze for Cloud Functions, use a payment service outside Firebase, or run a manual
   paid pilot first? (This involves spending money and changes the project's plan, so it needs your approval.)
3. **Payment provider** and who receives the money (personal or a business account; sales tax handling).
4. **Terms, refund and data-retention policy:** wording for cancellation, read-only time, deletion and refunds. This is
   a legal document, so it needs your approval and possibly advice.
5. **Beta-to-paid move:** notice period, whether there's a founding-band price, and whether Out of Time itself pays.
6. **Who may pay:** owners only, or owners and admins (recommended: owners and admins)?
7. **The cancellation schedule:** 90 days read-only and 12 months kept, or other lengths?
8. **Multi-band discount:** none at launch (recommended), or a second band at a lower price?
