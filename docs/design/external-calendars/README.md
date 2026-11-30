# External calendars: three ways to connect (2026-11-30)

**What's built today:** a **one-time copy**. **📅 Add to my calendar** shares a correct `.ics` file. This phone remembers the copy, and when a copied gig or rehearsal changes or disappears, Home says **My phone calendar is out of date**. The musician then taps **Update my calendar** or **Mark canceled in my calendar**.

| | A. Google events, visible privately in OOT | B. OOT schedule subscribed on the phone (recommended next) | C. Two-way editing (OOT ⇄ Google) |
|---|---|---|---|
| **What the musician gets** | Their own Google appointments appear in *their* OOT Agenda and conflict checks, marked Only me. | The band's gigs and rehearsals appear in their phone's calendar app as a subscribed calendar ("Fictional Fridays"). | OOT events are written into their Google Calendar. Edits made there flow back. |
| **After a reschedule** | Re-read on each open, so it's always current. | The same entry moves (same UID) on the calendar app's next refresh. | The same event updates in place, both ways. |
| **After a cancel** | It disappears from OOT. | The entry disappears (or shows canceled) on the next refresh. | The event is deleted or marked canceled. |
| **Duplicates** | None (read-only). | None from the feed. Earlier one-time copies stay until deleted, and OOT already lists them in **My phone calendar**. | A risk if both sides create the same event; needs a stored link per event. |
| **How fast changes arrive** | Immediately, in OOT. | **iPhone:** follows its fetch setting (can be every 15 minutes or so). **Google Calendar "From URL":** typically 8–24 hours, not adjustable. So the in-app notice and push still carry urgent changes. | Minutes, through a server sync. |
| **Privacy** | The musician's Google token stays with their account. Nothing is shared with the band unless they choose "show me as busy". | The feed URL is a secret per musician, which they can reset. It lists only what that musician can already see. | Write access to their Google Calendar is the most sensitive scope. |
| **Setup for Rich** | A Google Cloud project, an OAuth consent screen, and Google's verification of the Calendar scope (a review before public use). | One small server endpoint that builds the feed (Firebase Functions on the Blaze plan, or a Cloudflare Worker reading Firestore with a service account), plus a reset-my-link button. The calendar file is already built: `js/oot-ics.js` runs unchanged on a server. | Everything in A and B, plus stored refresh tokens on a server, conflict rules, and Google's review of write scopes. |
| **Setup for the musician** | Sign in with Google once and allow read-only calendar access. | Tap **Subscribe on this phone**. iPhone adds it to Calendar. On Android it goes into Google Calendar (Samsung Calendar shows Google calendars). | Sign in with Google and allow read and write access. |
| **Effort** | Medium | Small to medium | Large |

## Recommendation
1. **B, a subscribed band schedule,** answers "is my phone calendar current?" without asking musicians to re-share files. Keep the in-app notice and lock-screen alert for urgent same-day changes, because Google's refresh is slow. Retire the one-time copy once B ships, or keep it as an offline fallback.
2. **A later, as an opt-in,** for conflicts: "you have something at 2 PM" without anyone seeing what.
3. **Not C.** Two-way editing lets a musician change a band gig from Google, which fights the leader-only rules, and it needs the heaviest Google review.

## Decisions that stay with Rich
- the server choice and cost for B (Functions on Blaze, or a Cloudflare Worker)
- creating and verifying the Google project for A
