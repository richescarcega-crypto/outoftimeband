# Send feedback — 2026-12-04

**For Rich.** This page covers:
- how a tester sends feedback, from any tab or halfway through a task;
- what is sent with it, and what never is;
- what happens on a slow or dead connection;
- the Feedback inbox in your Beta Dashboard;
- how a tester finds out you fixed it;
- what you need to do before the first outside-band invitations.

Everything here was tested on local emulators with two fictional bands (FB1). Nothing was published.

## Where testers find it
**⋮ → Send feedback** is in every band that is in the beta, for every musician who has joined the beta. It is the last item of each menu:

| Where | Menu |
|---|---|
| Home | ⋮ (just above Sign Out, which always stays last) |
| Calendar | ⋮ |
| Songs | ⋮ |
| Setlists | ⋮ |
| Chat | ⋮ (new: the Chat tab had no ⋮ before; in a beta band this is its one item) |
| Mates | ⋮ |
| Pay | ⋮ |
| Add Song and Song details | the song's ⋮ |
| Make flyer, and a saved flyer | the flyer's ⋮ |

It opens **on top of** whatever is open. Cancel, Send, ✕ and the phone's Back all close only the feedback sheet, so the song or flyer underneath is exactly as the tester left it, unsaved words included.

Bands outside the beta don't see the entry.

## What the tester fills in
1. One of three choices:
   - **Something broke** asks *"What did you try, and what happened?"*;
   - **I have an idea**;
   - **Other feedback**.

   Only the words are required. With no choice made, the report counts as Other feedback.
2. One text box, up to 2,000 characters. What they type is kept on the phone until it is sent, even if they close the sheet or the app.
3. **＋ Add a screenshot (optional).** Only a picture the tester picks. They see it before sending and can remove it. The app never captures the screen itself.

## What is sent with it (shown to the tester before sending)
Under **Sent with your report**, the sheet lists:
- **Where:** for example *Songs → Add Song*, *Calendar → Make flyer* or *Setlists*;
- **Build:** the band app's build;
- **Time;**
- **From:** their name and band;
- **Screenshot:** "None", or "The one you chose".

**Never sent:** anything on the screen apart from its name. That means:
- not what they have typed in the song or flyer;
- no chat messages;
- no calendar details or pay.

The rules refuse any extra field (R22.1).

## Slow or dead connection
- **Send** shows *Sending…*. If the server hasn't confirmed after 6 seconds, it shows **Not sent yet. Your report is saved on this phone and will send when you're back online.** The words stay on screen, and there is a **Retry** button.
- The report has an id made on the phone. However many times it is retried (Retry, reconnecting, reopening the app), the server keeps **one** report. A second copy is refused. FB1 retries while offline, comes back online and finds exactly one report. R22.2 proves the refusal.
- **✓ Sent. Thank you!** appears only once the server has the report.
- A report still waiting shows at the top of **My feedback** as *Not sent yet* with **Retry now**. It also sends by itself the next time the app opens online.

## My feedback (the tester's own list)
In the same sheet, **My feedback** lists the tester's reports. Each one shows:
- its status: **New, In review, Planned, Fixed** or **Closed**;
- its choice, where it was sent from, and the date;
- their own words;
- a line about what you did, for example *"Fixed in build band-2026-12-05.1 — Find loads results again — try adding your song once more. Please try it again."*

When you change a status, the tester is told once, the next time they open the app. The ⋮ entry then reads **Send feedback · 1 update** until they look.

A tester only ever sees their own reports. Bandmates and the bandleader can't read them (R22.4, FB1).

## Your Feedback inbox (Home ⋮ → Beta Dashboard → Feedback)
- **Counts:** reports, bugs, ideas, other, open. The tab says how many are **new**.
- **Filters:**
  - **All · Bugs · Ideas · Other**;
  - **Feature**: Home, Calendar, Flyers, Songs, Setlists, Chat, Mates, Pay, Help, Other;
  - **Band**;
  - **Status**: open, any, or one status.
- **Each report** shows:
  - the tester and band;
  - the choice, where it was sent from, the build and the date;
  - their words, in quotes, exactly as written;
  - **View screenshot**, when there is one.
- **Same issue from several testers:** tick their reports, then **Group as one issue**.
  - The group lists every report with each tester's own words, plus how many people and bands.
  - **Ungroup** takes one report back out.
- **Status:** choose New, In review, Planned, Fixed or Closed, then **Save**. It applies to the whole group.
  - **Fixed** needs the build the fix is in (pre-filled with the current build) and takes a short note on what to retest (300 characters).
  - **Closed** takes an optional note.
  - Only your administrator account can change a status, and nobody can change a tester's words (R22.5).
- **Activity:** when the tester takes part in the beta study, **Their activity** opens their timeline in the dashboard. That timeline lists **Their feedback**, with **Open in Feedback** to come back.
  - Someone no longer in the beta (left, revoked or band removed) shows *"Not in the beta now — no activity to show."*
  - Their feedback still arrives.

Usage shows that someone stopped; their feedback says why.

## Before the first outside-band invitations (needs your approval)
1. **Deploy the candidate to staging, with its rules.** The `betaFeedback` rules ship in the same file as the app's rules: `workspace-proof/firestore.rules`, copied to staging and to `production/firestore.r968-*.rules`.
2. **The administrator document** from BETA-DASHBOARD.md (`betaAdmins/{your uid}`). The same account reads the inbox.
3. **Add each band's code** in the dashboard (BETA-DASHBOARD.md). Send feedback appears in that band at once.
4. **At every deploy, bump `OOT_APP_BUILD`** in `index.html` (one line, for example `band-2026-12-05.1`). That value is what reports carry and what "Fixed in build" refers to.
   - The original app's *Build Version* string has not changed since July, so it can't tell two band-app builds apart (FB-2 in the checklist).

## The realistic case (FB1, two fictional bands)
1. **Lee Park** (Harbor Street Band) joins the beta, then starts adding *Harbor Lights Shuffle* by *The Fictional Tides*.
2. Lee opens the song's ⋮ → **Send feedback**.
   - The sheet shows *Songs → Add Song*, the build, the time and *Lee Park · Harbor Street Band*.
   - Lee picks **Something broke**, writes what happened, cancels once (the song is intact, and the words are kept), reopens, and attaches a picture of the song screen.
3. The connection drops. Send says **Not sent yet**; Retry while still offline says it again.
4. The connection returns, and the report sends itself: **one** report, screenshot included. Nothing typed in the song was sent.
5. **Done**: Lee is back in the song with the title and artist intact, and saves it.
6. **Pat** (bandleader, in the study) reports the same problem in their own words.
   - Pat's My feedback shows only Pat's report.
   - From Make flyer, Cancel leaves Pat's unsaved format choice in place.
7. **Morgan** (Velvet Static Trio) sends an idea from Setlists.
8. In the inbox, Rich:
   - filters bugs, ideas, a band and Songs;
   - views Lee's screenshot;
   - groups Lee's and Pat's reports with both wordings kept;
   - goes from Pat's report to Pat's activity and back;
   - marks the group **Fixed** with a build and a note.
9. Lee reopens the app and is told *"Rich fixed something you reported (build r1002-fb)…"*. **My feedback** shows *Fixed in build r1002-fb — Find loads results again — try adding your song once more.*

Screenshots: `samples/feedback/fb-0` … `fb-5`.

**Shortcuts FB1 takes:**
- the administrator document is created directly, standing in for your console step;
- band codes are copied by the test;
- the dead connection is the browser's offline switch;
- the "chosen" screenshot is a file handed to the picker;
- the "only one report" and "no song text sent" checks read the stored reports with rules off (an auditor's read).

## Phone alerts for new feedback (request 325)
Each report buzzes the team's phones: "GigLine feedback · <kind>", then "<first name> (<band>): <their words>". Tapping it opens the report in Beta dashboard → Feedback. The musician's own phone gets nothing.

To turn it on for staging (once):
1. Firebase console → the staging project → Authentication → Users → copy the **User UID** of your staging account (the same one that has the `betaAdmins` document).
2. GitHub → repository Settings → Secrets and variables → Actions → **Variables** → New variable `STAGING_FEEDBACK_ALERT_UIDS` = that UID (several: comma separated). The next staging deploy passes it to the alert sender.
3. On your phone, in that account: Home ⋮ → My notifications → Turn on phone alerts.

For the live app: the live alert relay (ALERTS-PLAN.md step 4) gets `FEEDBACK_ALERT_UIDS` = your live account's UID. Not a secret, but kept out of the repository.
