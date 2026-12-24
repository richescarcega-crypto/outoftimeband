# Rich's to-do list and the full plan (kept current by Claude)

Updated Dec 24. You don't need to remember any of this. Claude reminds you, one or two steps at a time.

## The plan in one line
Bring the live app fully up to date (lessons re-filmed, fixes published). At the same time, build the AI assistant
on **staging only** and test it hard. **The beta waits for the AI** (your decision, Dec 24).

## Waiting on you (short, in order)
1. **Say "publish"** when Claude says the next live update is ready. It's all on one page,
   [RELEASE-NEXT.md](RELEASE-NEXT.md). It brings:
   - the lesson fixes, the app polish and the chat fixes;
   - "Who sees the band's money", your band's choice;
   - payment terms on gigs, and gig offers;
   - the Terms agreement at sign-up;
   - leave a band, delete a band and delete my account, in the app;
   - your band's photos served privately (the public copies stop working).

   GitHub then asks you to approve the database permission changes. Each is one plain sentence on that page. The
   booking contact rule (GCH-2) is already live since Dec 21.

   Right after the publish, on your phone: Pay ⋮ → Who sees the band's money → "Bandmates see the band's money".
2. **Privacy page (answered Dec 24):** create one dedicated email for privacy questions (a free new Gmail is fine)
   and tell Claude the address. Before paid launch, have an attorney read the privacy policy and beta terms; selling
   worldwide makes this more important.
3. **The AI assistant on staging (scored Dec 24, ASSIST-REAL-MODEL.md):** deploy the assistant worker from your
   Cloudflare account and set one GitHub variable: staging/assist-worker/DEPLOY-GUIDE.md steps A and B, about 15
   minutes. It stays on the free allowance (about 300 uses a day). The Workers AI token used for the scoring can stay
   for re-scoring, or be deleted.
4. **Pictures:** the Harbor Street Band stage photo, Maya's portrait and the optional Trio photo, made from the
   ChatGPT prompts you have.
5. **Your band's photos (done Dec 24, level 1):** 75 pictures and flyer posters moved to private band storage.
   - At your PC, after the next pull, run one copy command that Claude will give you; it keeps your own private copy.
   - At the publish, a yes to put the pictures and Flyer 05 into your live band's private storage.
   - Later and optional: remove them from old versions on GitHub, or make the project private.
6. **Try on your phone:** "Continue with Google" on the live app, and Stage mode at the next gig.
7. **Daily usage glance during beta:** Firebase console → Firestore → Usage. Tell Claude if a day goes over 25,000 reads.
8. **Leave a band, delete a band, delete my account, error reports (built Dec 24 on the emulators):** one yes for
   its database permissions and its Privacy policy lines, both on one page: [LEAVE-DELETE-ERRORS.md](LEAVE-DELETE-ERRORS.md).
   After it's live, a weekly 2-minute check at your PC: [production/PURGE-AND-ERRORS.md](../../../production/PURGE-AND-ERRORS.md).

## Being built now (no action needed)
- **Lessons:** moving all 31 onto the full practice band, then re-filming and reviewing each one against every check
  (LESSON-QA-PLAN.md). You only get a lesson after it passes. Next: "One account, two bands" and "See when a bandmate is busy".
- **App polish seen in the lessons:** menu clipping, flashes between screens, green notes wrapping badly, cut-off
  titles, light-mode contrast on the vote screens, dragging a long setlist.
- **Pay:** members see only their own pay; payment terms on each gig; the "To collect" list on Pay.
- **Gig offer:** the band answers In / Maybe / Out before you book.
- **Busy marker:** bandmates see a silver mark when someone is busy, with their part (for example, bass).
- **The band's own time zone,** so reminders never arrive at night.
- **The AI assistant, staging only:**
  1. Every form can open already filled in.
  2. The app reads simple messages itself, with no AI.
  3. The free Cloudflare AI for the rest.
  4. One "Assistant" box, where you talk through the keyboard mic.
  5. One tap sends to the band and starts their answers.
  6. Hundreds of test scenarios: switching bands, leader vs member, guests, two bands, messy speech, tricky text.

## Before the beta opens
- The AI assistant, tested and on staging, then live with your yes.
- Terms checkbox at sign-up (needs only the privacy email now).
- Leave a band, delete my account, catch app errors automatically. *Built Dec 24 on the emulators; waits for your yes (item 8 above).*
- Gig sheet: print, PDF and a link for the venue with no sign-in.
- Excel and Word song import (approved Dec 14).
- A sub sees what they're owed (SUB-OWN-PAY).

## During the beta
- A public website: features, FAQ and the lessons. Needs a domain, which is your yes.
- Refer-a-band reward.
- Agent commission on the pay split.
- Pay extras: guarantee vs door deals, a 7-day unpaid nudge, owed across all my bands, year-end totals.
- Promote the app: platforms, a landing page and short clips. No spending without your yes.

## Before paid launch
- Prices and plans (your decision):
  - a free plan;
  - one price per band;
  - a leader plan for about 5 bands;
  - a 14-day trial;
  - a lifetime deal for early bands.
- Billing, the hosting move and splitting the big app file (ARCH-INDEX-SPLIT).
- Email reminders and a welcome email (needs a way to send email: a design for the free plan, or the paid plan).
- Public gig calendar for band websites, and a robot check at sign-up.

## After launch, in the order bands ask
- Chord charts with transpose.
- Works with no signal.
- A clients and venues address book.
- Tasks and checklists.
- Quotes, contracts and invoices.
- Your own colour scheme per musician.
- The Gold Leaf calendar look.

## Needs your yes later
- **Paid Google plan:** "not now". It would bring file storage, scheduled jobs and automatic backups.
- **Sign in with Apple and an App Store app:** maybe; stay a web app for now.
- **Emails from our own address:** needs a domain.
