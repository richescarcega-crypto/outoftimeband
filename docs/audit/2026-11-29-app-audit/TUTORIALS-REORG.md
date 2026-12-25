# Tutorials reorganised (TUTORIALS-REORG, the bandleader, Dec 25)

> "i do't like the I play in a band/i runs a band section of the tutorial. drop that. move the tutorials under Start
> Here. consulte your design team. i want to the overview video first and prominent. with the new features we've added
> and will be adding, we need new tutorial and the. you need to ensure your title them appropriately and place them in
> the ttuorials categories appropriately in sensicle order."

How it was read: drop the role switch (and the progress bar and Up next card that belonged to it); the overview is the
first and biggest thing in Help; Start here comes right after it, and every other heading sits below Start here; new
lessons for the new features get plain, action-led titles and go in the right heading, in learning order.

**A note on the design team.** This session had no way to start separate designer agents. The three views below
were written one after another by the same agent. Each covers all seven areas (a–g) on its own, as the Dec 22 rule asks.
They're honest alternatives, not three independent people. Mocks: `samples/tutorials-reorg/mock-designer-{a,b,c}-{dark,light}.png`
(static pictures, 390 × 844, not the app).

## The three designs, side by side

| Area | Designer A: "Calm and by tab" | Designer B: "One road, in learning order" | Designer C: "Find it fast" |
|---|---|---|---|
| (a) The role section | Delete it; put nothing in its place | Delete it, with its progress bar and Up next; Start here does the guiding | Delete it; put five shortcut chips under the search box (Stage mode, Lyrics, Pay, Setlist, Alerts) |
| (b) Overview and Start here | A wide card across the top, the poster cut to a strip, with "WATCH FIRST · 8 MIN" and ▶ Play. Start here is a plain list under it that's always open. Once watched, the card shrinks to a one-line "✓ Watched" | A big gold card, the first thing under the search box: the full phone poster (96 × 207) with ▶ on it, a "WATCH FIRST" pill, the title, the one-line promise, 8:17 and ▶ Play. Start here (pink, open the first time) comes right under it. Once watched, it folds to a short gold row: "8:17 ✓ Watched · Watch again". | A medium card, "NEW HERE? Start with the 8-minute tour". Start here becomes a numbered checklist (1, 2, 3); the steps not filmed yet show "Coming soon". Once watched, the card goes away and "Watch the overview again" moves into the header |
| (c) Headings and order | Eight headings named after the tabs (Home, Calendar, Songs, Setlists, Chat, Mates, Pay), so a musician looks where they are | Ten headings named after jobs, in the order a band meets them: Start here · Your band & members · Calendar & rehearsals · Gigs · Songs · Setlists · Gig night · Chat & announcements · Getting paid · Your bands & account | Six big buckets: Get started · Plan · Music · On stage · Talk · Money, plus "Run the band" for everything a leader does |
| (d) Titles | Verb first, under 7 words ("Make someone an admin") | Verb first, the screen's own words, no jargon; a title can keep a menu label (Suggest a song) | Short nouns ("Stage mode", "Pay privacy"), so the chips and search match |
| (e) Placement | By the tab where the lesson happens | By the job, in learning order inside each heading: set up, invite, plan, book, songs, setlists, play the show, get paid | By the bucket; leader lessons all move to "Run the band" |
| (f) Leader-only lessons | A small outline "Bandleader" tag | A small outline "Bandleader" tag on the row and in the end panel ("Bandleader · 1:10"), plus one line: "Every lesson is open to everyone. Bandleader marks lessons for whoever runs the band." | Their own heading, "Run the band (Bandleader)" |
| (g) New lessons | The 17 in the list below | The same 17, each placed in its heading (table below) | The same 17, plus a "Stage mode in 60 seconds" teaser in the chips |
| Lessons not filmed yet | Hidden | Hidden (a Show me walkthrough, where one exists, is listed as "Show me, step by step") | Shown greyed as "Coming soon" |
| The "What GigLine does best" shelf | Removed | Kept, moved below the headings, so nothing sits above the overview | Removed; the chips take its place |

### Weighing them

- **A:** calm, but the tab headings split jobs that belong together. Booking a gig happens in Calendar, a sub in Mates
  and the pay in Pay. Its wide crop of the overview poster also loses the phone picture. Tab names are already on every
  row as a chip, so the headings would repeat them.
- **C:** fast for someone who knows what they want, but:
  - the chips are a new element outside the ask, and the coming Find anything search does that job better;
  - "Coming soon" rows are rows you can't tap, which the bandleader ruled out ("don't show broken items");
  - a leader-only heading brings the role split back under another name.
- **B:** keeps what works today (the pink Start here, the coloured headings, Open all), removes exactly what was asked,
  makes the overview the biggest thing on the page in the same gold as the live card, and orders the jobs the way a new
  band lives them. Its order also keeps every filmed lesson's position, so no video's "Next: …" line is wrong today.

## The bandleader's decision (Dec 25): B, with a smaller overview

> "tutorial page B the overview is way to big. go with C" — then — "if not C, becuase it has problems you outlined.
> go with B but make the overview smaller."

Built as B, with the overview card cut to one short gold row (5eff8cf):
- a 56 × 76 poster, the WATCH FIRST pill, "Watch the overview", "8:17 · The whole app" and a round ▶;
- at most 100 px tall, against 243 px in the first build;
- the one-line promise is read to screen readers;
- once watched, it's at most 72 px: "✓ Watched · Watch again".

Start here is now on the first screen of a 390 × 844 and a 360 × 780 phone (HELP3 checks both). Nothing else changed
from B. Pictures: `samples/tutorials-reorg/after-b2-*-{dark,light}.png`, beside `before-*` (live) and `after-*` (the
first B build).

## Recommendation: Designer B, with A's "hide what isn't filmed" (first build, before the bandleader's size note)

Built that way:

1. **No role section.** The I play / I run switch, its progress bar and Up next are gone, for leaders and musicians alike.
2. **The overview first and big.** It's a gold card, the same gold as the live overview card, so it doesn't look duller:
   - a 96 × 207 phone poster with ▶ on it;
   - a **WATCH FIRST** pill, the title, the one-line promise, "8:17 · The whole app" and ▶ Play.
   - **After it's watched** (finished, or 90% through, on this phone), it folds to a short row: "8:17 ✓ Watched · Watch
     again". It still plays, and the end panel offers "Next: Add your profile photo".
3. **Start here** right under it (pink, open the first time), then the legend, then **All lessons** with nine headings,
   then the shelf.
4. **Bandleader tag.** "Leader task" became "Bandleader" on the rows, in the end panel and in the legend. The leader
   gate on Show me is unchanged.
5. **Not filmed means hidden.** A lesson with no video and no walkthrough isn't listed. Search, Lessons for this tab and
   Next only reach things that play. Why: a greyed row is something a paying customer taps and nothing happens. The plan
   is still visible in the development preview (OOT_HELP_SHOW_PLANNED) and in LESSONS-STATUS.md.
6. **Search** also matches the agreed new titles (typing "admin" finds "Change someone's role").

### Titles: why the new ones aren't on screen yet (a decision for the bandleader)

Every filmed lesson ends "Next: <the next lesson's title>." (HARD RULE 2, test TS1). Renaming a lesson in Help today
would make the video before it name a title Help no longer shows, right as the end panel shows the new one. So:

- Each filmed lesson whose title changes keeps its current `title` and carries its agreed `newTitle`.
- When the filming stream re-films lesson P, P's last line says the next lesson X's **new** title. In the same change,
  X's `title` becomes its `newTitle`. TS1 checks each pair.
- New lessons (not filmed yet) already carry their new titles.

**If you'd rather see every new title today,** say so. It's a one-line change per lesson, at the cost of about a dozen
videos ending on an old title until they're re-filmed.

## Headings, lessons and order (as built)

✓ = filmed and in Help today; ☝ = Show me walkthrough only; ○ = planned (hidden until filmed). **B** = Bandleader tag.

| Heading | Lesson (title today → agreed title) | State |
|---|---|---|
| (first) | Watch the overview | ✓ (re-film for the new Help screen and logo) |
| **Start here** (START-HERE, Dec 25) | Set up your band: songs, a gig, invites (B), **owners and admins only**, also under Your band | ☝ |
| | **Get GigLine on your phone** (Add to Home Screen + Turn on phone alerts, merged; old ids `install`, `alerts`) | ☝ |
| | Add your profile photo | ✓ + ☝ |
| | Mark the dates you can't make (moved from Calendar & rehearsals) | ☝ |
| | **Tell the band how to pay you** (moved from Getting paid; was "How to pay me") | ✓ + ☝ |
| **Your band & members** | Set up your band: songs, a gig, invites (B) | ☝ |
| | Make it your band: logo and band photo → **Add your band's logo and photo** (B) | ✓ |
| | Pick the Home photo from band pictures (B) | ○ new |
| | Invite your musicians (B) | ✓ |
| | Send an invitation again (B) | ○ new |
| | Change someone's role → **Make someone an admin** (B) | ✓ |
| | Remove someone from the band (B) | ✓ |
| | Cancel a pending invitation → **Cancel an invitation** (B) | ✓ |
| | Choose who can edit setlists (B) | ○ new |
| | Band contacts: call, text, email from the app → **Call, text or email from band contacts** | ✓ |
| **Calendar & rehearsals** | Your band's calendar → **Put band dates in your phone's calendar** | ✓ |
| | Add a personal event only you see | ○ new |
| | See when a bandmate is busy | ✓ |
| | Find a rehearsal date everyone can make | ✓ |
| | Share a rehearsal → **Send a rehearsal's details** | ✓ |
| **Gigs** | Send a gig offer, then book it (B) | ○ new (was "Ask the band about a gig offer") |
| | Answer a gig offer | ○ new |
| | Book a gig (B) | ✓ |
| | Change or cancel a gig (B) | ✓ |
| | Bring in a sub for a gig (B) | ✓ |
| | Make and share a gig flyer | ✓ |
| **Songs** | Import or paste songs | ✓ |
| | Add a song with its recording and lyrics | ✓ |
| | Fill in missing song details (autofill and Tap tempo) → **Fill in missing song details** | ✓ |
| | Import a folder of lyrics files | ○ new |
| | Set the timing for scrolling lyrics | ○ new |
| | Suggest a song (the Songs ⋮ label) | ✓ |
| | Vote on a suggested song | ○ new |
| **Setlists** | Build a timed setlist (B) | ✓ |
| | Send the setlist to the band (B) | ✓ |
| | Change a sent setlist and send it again → **Change a setlist and send it again** (B) | ✓ |
| **Gig night** | It's gig day: what do I open? → **Find everything for tonight's gig** | ✓ |
| | Use Stage mode: count-in and stomp box | ○ new |
| | Play along with scrolling lyrics | ○ new |
| | Print or share a setlist | ✓ |
| | Play the show with no signal | ○ new |
| **Chat & announcements** | Band chat and direct messages → **Message the band or one bandmate** | ✓ |
| | Post an announcement (B) | ✓ |
| **Getting paid** | Split the gig pay (B) | ✓ |
| | Mark people paid, or report a pay mistake | ✓ |
| | Choose who sees the band's money (B) | ☝ (was "Who sees the band's money", the Pay ⋮ setting's words) |
| **Your bands & account** | Notifications and reminders → **Read reminders and choose your alerts** (moved from Start here) | ✓ |
| | Start or join a second band, and switch between them → **Start or join another band** (title flipped with START-HERE) | ✓ |
| | Leave a band or delete your account | ○ new |
| | Send feedback | ☝ |

Merged headings: Set up your band + Members & contacts → **Your band & members**; Calendar + Rehearsals → **Calendar &
rehearsals**. Lessons for this tab: Home → Start here and Your band; Calendar → Calendar & rehearsals and Gigs; Mates
→ Your band & members; the rest as before.

Also missing, from the app and CHECKLIST.md (lower priority, not yet in the catalogue): Pay someone back (Reimburse)
and Pay reports (Show me only today), Print the gig sheet, Search chat, and the gig's payment terms (part of Book a gig
when re-filmed).

## Start here, redesigned (START-HERE, the bandleader, Dec 25: "Go with your recommendation")

Asked: "The word alerts is in two of those three videos on under begin here is that right? … I want your team to
consider what needs to go under the start here." Two of three rows were about alerts and a third (Add to Home Screen)
was the same phone set-up, while the things a new member does first (the dates they can't make, how to be paid) were
deep in other headings. Built as recommended:

| # | Row | Who sees it | What it is |
|---|---|---|---|
| 1 | Set up your band: songs, a gig, invites | owners and admins of the band open now | the quick-start tour; still under Your band & members for everyone (the one repeat in Help, on purpose: the first thing a new bandleader needs, where they look first) |
| 2 | Get GigLine on your phone | everyone, unless the app already runs from the Home Screen in a build without alerts | one Show me: the Home Screen steps card for this phone (iPhone: Share → Add to Home Screen; Android: ⋮ → Install app), skipped when already installed; then Home ⋮ → My notifications → Turn on phone alerts → Allow → Test my alerts, ending on the test's answer. In an iPhone browser tab it ends by sending them to the new icon (Apple only gives alerts there); in a build without alerts it ends after the Home Screen |
| 3 | Add your profile photo | everyone | video + Show me |
| 4 | Mark the dates you can't make | everyone | Show me (moved from Calendar & rehearsals; listed once) |
| 5 | Tell the band how to pay you | everyone | video + Show me (moved from Getting paid; listed once) |

- Read reminders and choose your alerts moves to the top of Your bands & account.
- Find anything gets no row (the search box at the top of Help is that feature); Ask the Assistant is out of the
  catalogue until it's live.
- **One row design for every lesson in Help:** a 40 × 56 tile (the poster, or a navy tile with a gold edge and ☝ for a
  walkthrough), the title and its line, then a meta line: "▶ 1:16" or "☝ Show me", the Bandleader tag, the tab chip,
  ✓ Watched / ✓ Done / New. A video that also has a walkthrough carries a small outlined "☝ Show me" pill on that line
  (its own button, above the row's play button) in place of the full-width "Show me on my screen" bar. No tab chips
  inside Start here (its rows span the app).
- **Progress:** Start here's line reads "Your first steps · 2 of 5 done", counted on this phone from Help's own
  watched list, for the rows this person sees. A walkthrough counts once its Finish is tapped (Exit no longer marks it).
  Other headings' screen-reader labels say "lessons", not "videos".
- The line "Every lesson is open to everyone. Bandleader marks lessons for whoever runs the band." is gone.
- **Next lines:** the filmed order changes (profile photo → Tell the band how to pay you; Getting paid → Split the gig
  pay, Mark people paid; then Read reminders, then Start or join another band), so five lessons' last lines must be
  re-voiced: LESSONS-STATUS.md has the exact lines. TS1 fails until they are.
- **Pictures** (390 wide, deviceScaleFactor 2, Help just opened with Start here open, and Start here scrolled under the
  header): `samples/start-here/{before,after}-{musician,bandleader}-{dark,light}.png` and `…-starthere.png`. Before is
  74a7e0a (the branch before this change). Side by side: the gold edges, the pink Start here and the coloured headings
  are unchanged; the walkthrough tiles add a gold-edged navy tile where there was no picture; the gold "Show me on my
  screen" bar becomes a gold outlined pill, so each row is shorter and nothing is flatter or less saturated.
- **Proof:** unit HELP-U1, U3, U5, HELP-U-PHONE; browser HELP1–HELP4 and GD-PHONE1–4 (`guide-alerts.browser.test.mjs`, rewritten, replacing
  GD-ALERTS). Shortcuts named in those tests: the phone-alert stand-in (OneSignal and the sender, as DUP4), a
  not-yet-asked notification permission, an iPhone user agent and navigator.standalone, all set before the page loads;
  the light theme for the tile check; seeking a video to its end.

## Pictures (390 × 844, dark and light)

Before is the build just before this change (220869b, the same Help as live); after is this branch.

| | Before | After |
|---|---|---|
| First visit | `samples/tutorials-reorg/before-1-first-{dark,light}.png` | `after-1-first-{dark,light}.png` |
| Overview watched, Start here open | `before-2-watched-{dark,light}.png` | `after-2-watched-{dark,light}.png` |
| Bottom of the list | `before-3-bottom-{dark,light}.png` | `after-3-bottom-{dark,light}.png` |

The bandleader's chosen version (B with a smaller overview) is `after-b2-{1-first,2-watched,3-bottom}-{dark,light}.png`.

How they're made: `workspace-proof/samples-tools/tutorials-reorg-shots.mjs`. The shortcuts are named in its header:
light mode is switched through page.evaluate, and "watched" is written to the phone's list instead of watching 8
minutes. Side by side, the after hero is the same gold as live, larger, and above everything else; the headings and rows
are unchanged in colour.

## Proof

- **Unit tests,** `workspace-proof/test/help.unit.test.mjs`:
  - HELP-U1: the ten headings; every new lesson is under its heading; `newTitle` only on filmed lessons.
  - HELP-U3: the filmed order is unchanged.
  - HELP-U5: every lesson is listed once; Lessons for this tab names real headings.
  - HELP-U-PATHS: no paths; the Bandleader tag.
- **Unit test** `test/tutorial-scripts.unit.test.mjs` TS1: every video's Next line still matches Help.
- **Browser tests,** `workspace-proof/browser/help.browser.test.mjs`:
  - HELP1: the headings, Start here open the first time, the player, the end panel.
  - HELP2: search.
  - HELP3: no role section for the leader or a musician; the hero first, big, with Watch first; it folds after
    watching and still plays; the Bandleader tag; the shelf; Gig night; Lessons for this tab.
- **Browser tests,** elsewhere: `homemenu.browser.test.mjs` HM4 (Your band & members) and
  `guide-book-gig.browser.test.mjs` (Bandleader tag, legend).
- **How they were run:** local emulators on private ports (8263/9263), a fictional band (Pat Rivera's Harbor Street
  Band; Sam joins through Pat's real invite link).
- **Shortcuts named in the tests:**
  - playback is started muted, and the end is reached by seeking the video through page.evaluate;
  - phone Back is page.goBack;
  - the planned-lessons preview flag is set through page.evaluate.
