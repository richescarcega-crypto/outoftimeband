# Band subscriptions and musicians in multiple bands: planning draft

Status: **planning only** (ROADMAP §39). Decisions recorded 2026-12-06. Nothing is built, no billing exists, and the live
app and the Firebase project are unchanged. The project stays on Spark and the private beta stays free. Rich approves
any spending, live billing and customer-facing terms separately.

## The model

- **Updated Dec 29:** $9 for the first band owned, $3 for each extra one ($90 and $30 a year), on any number of devices. This replaces
  every "same price per band" and "no multi-band discount" line below. Policy: [SUBSCRIPTIONS-NEXT.md](SUBSCRIPTIONS-NEXT.md).
- **One sign-in per musician.** The account belongs to the person, not the band. This already works: an account can be
  in several bands, with a chooser at sign-in and Home ⋮ → Switch band (OB4, ROADMAP §1).
- **One subscription per band.** It covers everyone invited to that band: musicians, admins and substitutes. A musician
  who plays in several bands uses one sign-in and pays no individual fee.
- **Each band keeps its own roster, songs, setlists, calendar, chat and finances.** Already true: every record lives
  under `bands/{bandId}/…` and the rules keep other bands out (R-series rules tests). A subscription changes what a band
  may do, never who can see it.

**Ed's example.** Rich pays for Out of Time and invites Ed. Ed signs up free and plays in Out of Time. Later Ed starts
Ed Brooks Trio with the same account: he pays for the Trio and switches between the two bands. Rich's payment never
covers the Trio, and Ed's never covers Out of Time. If the Trio stops paying, Ed's place in Out of Time doesn't change.

## Decisions (Rich, 2026-12-06)

| # | Topic | Decision |
|---|---|---|
| 1 | First paid pilot | A few willing band leaders. Each gets an invoice or a hosted payment link, and their band is activated by hand. Automated billing is revisited once we know people will pay. Moving to Blaze is a separate decision. |
| 2 | Provider, account, tax | Stripe is the first provider to evaluate. Rich designates the receiving account and confirms sales-tax handling **before the first payment is accepted**. |
| 3 | Terms and refunds | Plain-language draft covering renewal, cancellation, refunds and data export, with policy choices flagged. Rich reviews the wording before anything is public. Draft: [band-subscriptions-terms-draft.md](band-subscriptions-terms-draft.md). |
| 4 | Beta to paid | Beta leaders get 30 days' notice and must **opt in**; nobody is moved to paid automatically. Out of Time stays complimentary as the development and demonstration band. One published price. No permanent founding-band discount until pilot feedback. |
| 5 | Who can pay | The band owner manages billing by default and can designate another member (for example the band's treasurer) as the band's payer. Being the payer gives no access to Rich's platform dashboard. Becoming a band admin never makes anyone responsible for a bill. |
| 6 | Cancellation | Full access through the paid period, then 90 days read-only with export for the owner. Band data is kept for **12 months in total** after paid access ends, the 90 days included. The owner gets advance notice before deletion. Cancelling one band leaves everyone's access to their other bands intact. **Storage costs to be confirmed and approved by Rich before this is promised publicly.** |
| 7 | Price to test | $9 a month or $90 a year per band, including invited musicians and substitutes. Same price for every pilot band. Track how many leaders personally pay for a second band before deciding on a multi-band discount. |

## How each case works

### A leader who pays for several bands
- Each band is paid for separately at the same price. In the pilot, that means one invoice or payment link per band. With
  automated billing later, it would be one Billing page listing each band, its renewal date and receipts.
- No multi-band discount. The pilot record counts leaders paying for more than one band (decision 7).

### Substitutes
- Free and unlimited, as **Guests**. Guests see the calendar, setlists and songs but not pay, member contacts or
  rehearsal votes (enforced by the current rules). A substitute in five bands pays nothing.

### Who pays, and changing it
- Each band has a **payer**: the owner unless the owner designates another member. It's a separate setting from the
  band roles (owner, admin, musician, guest).
  - Making someone an admin never makes them the payer.
  - Being the payer never grants admin rights or access to the platform dashboard. That stays limited to `betaAdmins`.
- **Changing the payer:** the owner picks the member, and the member accepts. In the pilot, the next invoice goes to the
  new payer. The band never lapses and nobody is charged twice for one period.
- **The payer leaves the band or stops paying:** the band runs to the end of the paid period. The owner is told and can
  pay or designate someone else.

### When a band's paid access ends
1. **Through the paid period:** everything works as before. A failed payment is followed up by hand in the pilot.
2. **Days 1–90 after it ends:** read-only. Everyone can still see the band's records, and the owner can export them
   (the existing guarded export). Nothing new can be added, and members can still leave.
3. **Day 91 to month 12:** hidden but kept. Paying again restores the band as it was.
4. **Before deletion:** the owner is told in advance, with an export link. The proposal is 30 days' and 7 days' notice.
   Then the band's records are deleted.
- Only that band's records are affected. Musicians' accounts, portraits and other bands are untouched.

### Out of Time
- Complimentary as the development and demonstration band (decision 4). It never receives an invoice.

## The manual pilot (no automated billing, stays on Spark)

1. Rich picks a few willing leaders from the beta, with 30 days' notice. Each opts in by replying.
2. Rich sends each leader a Stripe invoice or hosted payment link for $9 a month or $90 a year, from the account Rich has
   designated, with sales tax confirmed first (decision 2).
3. When the payment shows in Stripe, Rich marks the band as paid. The proposal is a `pilotBands/{bandId}` record made in
   the Firebase console (paid until, plan, payer member), like `betaBands` today. App accounts can't write it; rules
   tests would prove that before it's used. Nothing in the app changes for musicians during the pilot.
4. The pilot record notes for each band:
   - monthly or yearly;
   - whether the owner or a designated member paid;
   - renewals and cancellations;
   - whether the leader pays for a second band.
5. Decide afterwards: automated billing (and with it Blaze or an outside service), the price, and any discount.

## Before promising the cancellation policy publicly

- **Storage cost to confirm (decision 6).** A band's records are small text: songs, setlists, events, chat. Images are
  stored as compressed data inside records. The plan is to measure Out of Time's actual stored size, from its
  read-only export and the Firestore usage page, then estimate 12 months' storage for 10, 100 and 1,000 cancelled bands
  against Spark's free limits. Rich approves before the policy is public.
- **Deletion is a manual step** on Spark (no scheduled functions). The pilot needs a written procedure and a dated list
  of deletion notices to send, kept with INTERNAL-ADMIN-LOG.md.

## What automated billing would take (later, not now)

- A payment provider tells the app that a band has paid by sending a message to a server. On Firebase, that means Cloud
  Functions, which need **Blaze**. The alternative is a small service outside Firebase. Both are decisions for after the
  pilot.
- **Data:** `bands/{b}/billing`, written only by the server. Rules make a band read-only when access ends.
- **App:** a Billing page, banners for "ends on {date}" and "read-only", and Designate payer.
- **Proof:** a rules test for active, read-only and hidden bands, and a browser story with Rich, Ed and a substitute in
  two bands using Stripe's test mode.

## Future Help lesson: "One account, several bands: who pays?"

About 60 seconds, two phones, using Ed's example. Recorded once billing exists; until then it stays on the lesson list
as future.
1. Ed accepts Rich's invite and signs up free. "Out of Time is paid for by its band, and that covers everyone invited."
2. Ed starts Ed Brooks Trio from the same account, and that band has its own subscription.
3. The band chooser shows both bands, and Switch band moves between them. "Each band has its own songs, chat and money.
   Nothing crosses over."
4. A substitute joins the Trio as a guest: "Subs are always free."
5. The Trio's treasurer is designated as payer. "Paying for the band doesn't make them an admin, and making someone an
   admin doesn't make them pay."
6. Closing card: if a band stops paying, it's read-only for 90 days with export and kept 12 months in total. Ed's other
   bands are unaffected.

## Still open (none blocks the planning draft)

- Rich: the receiving Stripe account and sales-tax handling, before the first payment.
- Rich: review of the terms wording before it's public.
- Storage-cost estimate, then Rich's approval before the cancellation policy is promised publicly.
- Deletion notice timing: 30 and 7 days is proposed.
- Which beta leaders are invited to the pilot, and when the 30-day notice goes out.
