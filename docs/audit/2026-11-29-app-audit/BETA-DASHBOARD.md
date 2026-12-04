# Beta Dashboard and beta study — 2026-12-04

**For Rich.** This page covers:
- what each tester sees and agrees to;
- what you see;
- how time is measured;
- the two setup steps that only you can take.

Everything here was tested on local emulators with two fictional bands (BD1). Nothing was published.

## What a tester sees
The first time a musician opens Home in a band that is **in the beta**, one card asks them. If they take part, Rich, who runs the beta, can see:
- their name and band;
- the screens they open and the actions they take (for example "Opened a setlist", "Saved a flyer");
- roughly how long they spend: how long a screen is showing, and how long they are actively using it.

**Never collected:**
- anything they type;
- chat messages;
- their personal calendar;
- pay amounts;
- location;
- screen recordings.

Only the beta administrator account can see it. Bandmates and the bandleader cannot.

The card has two buttons: **Take part** and **Not now**. **⋮ → Beta study** later shows the same text with **Stop taking part** and **Stop and delete what I shared**. Saying no is not a problem: the dashboard shows only "Not taking part", and nothing about them is collected.

Screenshot: `samples/beta-dashboard/bd-0-notice-on-sams-phone.png`.

## What you see (Home ⋮ → Beta Dashboard, only on the administrator account)
- **Periods:** Last 7 days · Last 30 days · Full beta.
- **Bands:** for each band:
  - people with accounts, taking part, and outside the study;
  - who used it in the period;
  - active this week, quiet 7+ days, and haven't used a feature;
  - invited by name but never joined, and unused open invitation links;
  - sessions, time on screen and active time.
  - Tap a band to open its people.
- **People:** filters for
  - Invited, never joined;
  - Joined, hasn't used a feature;
  - Active this week;
  - Quiet 7+ / 14+ / 30+ days;
  - Outside the study.

  Each person shows their **last action and its date** (what to ask about when you follow up). Tap one to see:
  - first used;
  - days used;
  - **Came back after first try** (yes when they used it on two different days);
  - recent sessions as a path, for example *Calendar → Gig details → Make flyer → Saw the poster preview → Saved a flyer → View flyer → Share flyer*, each with time on screen and active time;
  - time by screen.
- **Features:** each workflow shows Started, Finished and "Left part-way", step by step, with **People** (each person once) beside **Tries** (every attempt), so one keen tester can't make a feature look popular:
  - **Make a flyer:** opened Make flyer → saw the poster → saved → opened Share. The poster appears as soon as Make flyer opens, so the first two steps differ only when someone leaves before it draws.
  - **Share the band's flyer:** View flyer → Share.
  - **Answer a rehearsal proposal**
  - **Suggest a song**
  - **Accept a suggestion**
  - **Use a setlist**

  Below the workflows, screens are listed by distinct people, visits, time on screen and active time.
- **Feedback:** every band's reports from ⋮ → Send feedback, with filters, grouping, statuses and fix notes. When a tester takes part in the study, their report links to their activity, and back. See FEEDBACK.md.

**Who counts as what:**
- **Invited, never joined:** only an invitation made *for a named person* is shown under that name: a "Who is it for?" name, or a musician from the original app. Unnamed links are only counted.
- **Outside the study:** removed members aren't listed, and sample mates aren't people. Everyone in this group is **never counted as inactive**:
  - "Hasn't answered the study notice";
  - "Not taking part";
  - "Stopped taking part";
  - "No account yet", for roster musicians from the original app.
- **Active / quiet:** based on the last time they used any feature. Home on its own doesn't count.

## How time is measured (the dashboard shows this too)
- **On screen** counts while a screen is showing in the app. It pauses when the app goes to the background or the phone locks.
- **Active** counts only while the screen is showing and the tester touched, typed or scrolled in the last **60 seconds**. Opening the app counts as a touch.
- So a setlist left open on a music stand keeps adding on-screen time, but stops adding active time one minute after the last touch.
- These don't count:
  - a screen seen for under a second;
  - the same tap twice within 2 seconds (it is one action);
  - returning to a screen when a sheet on top of it closes, which isn't "opening" it again.
- A session ends after 30 minutes with nothing.
- Each stretch of time is saved once, under its own id. A refresh, a reconnect or a retry can resend it, but the server keeps only the first copy.
- If the phone is offline, the stretch stays on the phone until the server confirms it.
- **Limit:** seconds spent just before the app is killed are lost if the phone never reopens the app. When the app goes to the background first (the normal case), they are saved.

## Two setup steps only you can take (production waits for your approval)
1. **Make your account the beta administrator.** No app account can do this. In the Firebase console → Firestore:
   1. create the collection `betaAdmins`;
   2. add a document whose ID is **your account's UID** (Authentication → Users → your email → User UID);
   3. give it any one field, for example `note: "Rich"`.

   Reopen the app: **Home ⋮ → Beta Dashboard** appears.
2. **Add each beta band.**
   1. The bandleader opens **⋮ → Beta study**, which shows the band code and a Copy button, and sends it to you.
   2. Dashboard → Bands → **Add a band to the beta** → paste → Add.
   3. Its musicians are asked on their next visit to Home.

The rules that make this private ship in the same file as the app's rules: `workspace-proof/firestore.rules`, copied to staging and to `production/firestore.r968-*.rules`. They take effect at the next rules deploy, which needs your approval.

## What the rules guarantee (rules test R21, in the suite)
- Nothing is recorded until the tester says yes, and nothing after they stop.
- Only names from a fixed list, never free text. Typed text, a location field, or "active longer than on screen" are refused.
- A resend of the same stretch is refused, so nothing counts twice. Nothing can be edited afterwards.
- Individual activity can be read only by the administrator account. Bandmates can't read it, and neither can the band owner.
- The tester can delete their own activity.
- The administrator can read the **roster, memberships and invitations of beta bands only**, never chat or pay, and nothing from bands outside the beta.
- A band can't add itself to the beta, and nobody can make themselves administrator.

## The practical example (BD1, two fictional bands)
In BD1, Rich opens **Bands → Harbor Street Band**:
- **Sam Rivers** shows *Quiet 14+ days · Last: Opened song suggestions · Nov 14 (20 days ago)*.
- Tapping Sam shows the one session, *Opened the app → Songs → Song suggestions*, with 5 s on screen, and **Came back after first try: No**.
- So Sam tried suggesting a song and stopped at the list. Something to ask Sam about.
- In Velvet Static Trio, **Quinn Ash** tried Setlists 9 days earlier and **came back** today to send a chat message. The message was counted once; its words were not stored.

**Shortcuts BD1 takes:**
- the administrator document is created directly, standing in for your console step;
- Sam's and Quinn's phone clocks are set back to stand in for time passing;
- one "app went to the background" event is simulated (headless browsers never background a page);
- the band codes are copied by the test;
- the privacy check reads the stored activity with rules off (an auditor's read).
