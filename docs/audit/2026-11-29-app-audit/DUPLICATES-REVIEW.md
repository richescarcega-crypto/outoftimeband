# Duplicates review (the bandleader, Dec 25)

"Nothing should be duplicated unless it's meant to be, unless it makes sense. Does it make sense to have two search
bars in the Help menu? ... Don't go deleting any instances of duplication if we need to have that duplication. I need
you to make a judgment call, not just apply a blanket policy." He then delegated the decisions overnight ("you make the
decision"), so every item below has a decision, not a question.

## How it was checked

- **The walk:** `workspace-proof/browser/dupwalk.browser.test.mjs` (DUP1–DUP4), on the committed app (HEAD), phone size
  (412 × 915), private emulators, a fictional band (Copper Lane).
  - Kit signs up and starts the band from nothing. He invites Zeke (who never joins; 4 days pass) and Rue (who does).
  - He adds two songs, one with lyrics and a recording, then next month's gig with a published setlist, and a gig offer.
  - Then Kit (bandleader) and Rue (musician) each open every tab, every tab ⋮, Home ⋮, Find anything, Help (searched),
    My notifications, Song details, the setlist ⋮, Stage mode, the gig details, the gig offer and Invite.
  - Each screen's buttons, headings, search boxes, menus and the layers on screen were recorded:
    [samples/duplicates/inventory.json](samples/duplicates/inventory.json).
  - DUP4 is an iPhone in Safari, as a new musician's first minute on Home. It is Chromium with Safari's user agent, not a
    real iPhone.
- **Shortcuts a musician can't take:**
  - emulator accounts and the test build (`?accounts=1`);
  - Playwright's clock for "4 days pass";
  - links handed between phones by the test;
  - screens read with read-only `page.evaluate`, and the light theme switched with `toggleDarkMode`;
  - DUP4's OneSignal stand-in and alert-sender address injected before load;
  - one call of the alerts offer through `page.evaluate`, standing in for its timer on a slow phone.
- **What a test checks, and what it doesn't:** only the two repeats that are never right.
  - Checked: one search box per screen, and no menu listing the same words twice. These run on every screen of DUP2
    and DUP3.
  - Checked: DUP4's first-run order (one notice at a time; the same ask not twice in a row).
  - Not checked by a test: every other repeat. Each is judged below, because many of them are right.

## Decisions

Verdicts: **KEEP** (it helps), **MERGE/REMOVE** (accidental or confusing; which copy stays), **SENT** (a decision in an
area another agent is changing right now: sent to the coordinator, not edited here).

| # | Screen | The repeated thing | Verdict | Why | Status |
|---|---|---|---|---|---|
| 1 | Help | Two search boxes (Find anything's box inside Help, and Help's own) | REMOVE (done earlier, ddf6452) | The bandleader's example: two boxes doing one job on one screen. Help's box stays and also lists matching features. | Done; DUP2/DUP3 now check one box on every screen |
| 2 | iPhone, first minute on Home | "Get band alerts on this phone? … alerts need GigLine on your Home Screen. Show me how / Not now", then, a moment after Not now, "Add GigLine to your Home Screen … needs to be on your Home Screen to send you phone alerts" with the steps. On a slow phone the offer could also open on top of the steps. | MERGE: the Home Screen steps stay | Same ask twice in a row, the second right after "Not now". The steps card does the whole job: it says why (alerts) and shows the steps. On an iPhone tab the offer now waits while the steps are on screen, due, or put off with Not now. It still asks after "I've added it" if the app is still in Safari (AL3). Once the app runs from the Home Screen, the real Turn on alerts offer comes as before. | **Fixed** (js/oot-app.js `_ootMaybeOfferPhoneAlerts`); DUP4, AL1, AL3, AL4, IOSI1 pass. Before: [1](samples/duplicates/before-iphone-1-alerts-offer.png), [2](samples/duplicates/before-iphone-2-then-homescreen-steps.png). After: [1](samples/duplicates/after-iphone-1-tutorials-welcome.png), [2](samples/duplicates/after-iphone-2-homescreen-steps-only.png) ([light](samples/duplicates/after-iphone-2-homescreen-steps-only-light.png)) |
| 3 | Song details | Two things called Lyrics: "♪ Lyrics" / "♪ Find lyrics" (a link to a lyrics web page) and the new "Lyrics for Stage mode" card (the band's own words: Edit lyrics, Set the timing, Play along) | KEEP both; rename the link "♪ Lyrics page" / "♪ Find lyrics page" | Different things, both useful: the web page is where you copy words from, and the card holds the band's words. Same name, two meanings: a musician tapping "Lyrics" to edit them landed on a web page. Same place, same size, one word added. | **Fixed**; LYR1, LOOK3, PB1 updated and pass. [Side by side, dark](samples/duplicates/side-song-details.png), [light](samples/duplicates/side-song-details-light.png) |
| 4 | Find anything, Help search | "Take me there" / "▶ Show me how" on every result card | KEEP | One per result: each opens its own feature or lesson. | — |
| 5 | Home ⋮ | Find anything box at the top and Help & tutorials (whose search also finds features) | KEEP | Two doors that people use: Find is the app-wide search; Help's search shows features above lessons so someone in Help isn't sent elsewhere. One box per screen holds. No Find box in every tab's ⋮ (decided Dec 25, REQUESTS-LOG). | — |
| 6 | Home, bell | "Needs my attention: 1 invitation not accepted yet · Zeke" on Home, and the 🔔 1 badge | KEEP | The bell is on every tab; Home is where a leader looks first. Both open the same list. | — |
| 7 | Home, Invite, Mates ⋮, Find | Ways to reach Invite a musician: the Home reminder, Mates ⋮, Find "invite", the Help lesson | KEEP | The reminder links to the real screen, as the bandleader asked (INVITE-FOLLOWUP). Mates ⋮ is its home. | — |
| 8 | Invite a musician | Send again / Invite again / Stop reminding me, and "Someone hasn't joined?" text explaining them | KEEP | The text explains the links once; it isn't a second control. | — |
| 9 | Home, Help, first run | "New here? Watch the quick overview" on Home; the one-time "Welcome … Watch the tutorials" card; Help's "Watch the overview" card; Home ⋮ "Help & tutorials · Start here · a quick overview" | KEEP | Each is for a different moment. The welcome card is once per phone and switches the New here line off. New here lasts the first 14 days. Help's card is the overview itself. The menu line is where returning people look. In DUP4 they never show at once. | — |
| 10 | Help | Lesson titles | KEEP | 36 lessons, no title twice (inventory `help-lessons`). "Invite your musicians" and "Set up your band: songs, a gig, invites" overlap on purpose: one task, and the first-day tour. | — |
| 11 | Songs | Live-filtering "Search songs" box with a "Search" button | KEEP | The list filters as you type; the button closes the keyboard so the results show, which people expect from a search box. | — |
| 12 | Songs | "Find missing details (2)" and "See what's left" on the screen; the same two in Songs ⋮; "2 need details" in the header | KEEP | A card or screen action plus its ⋮ menu entry is the app's pattern. The header is a count, not a control. | — |
| 13 | Song details and Songs ⋮ | "Import a ChordPro file" on one song; "Import lyrics files" (a folder) in Songs ⋮ | KEEP | One song where you are, and many at once. | — |
| 14 | Song details | YouTube icon by the title and "▶ Play along" | KEEP | One opens the recording; the other plays it with the words scrolling. | — |
| 15 | Song details, Songs | Find missing details for one song, and for the whole library | KEEP | Different scope, same lookup. | — |
| 16 | Mates ⋮ / Pay ⋮ / Setlists ⋮ | "How to pay me" (Mates, Pay), "Who sees the band's money" (Mates, Pay), "Who can change setlists" (Mates, Setlists) | KEEP | Mates ⋮ is the band's settings; each also sits where the feature lives, where people look. | — |
| 17 | Home ⋮ / Mates ⋮ / Home | Change logo, Change band photo (Home ⋮); Band logo, Band photo (Mates ⋮); "+ Add your logo", "Add a band photo" on Home before there is one | KEEP | The Home spots disappear once set; Home ⋮ changes what's on Home; Mates ⋮ lists the band's settings (name, photo, logo). | — |
| 18 | Every tab ⋮ | "Lessons for this tab" and "Send feedback" | KEEP | A per-tab shortcut, in the same place on every tab. | — |
| 19 | My notifications | "Alert me" ×4, "Quietly" ×2, "Just keep a record" ×2 | KEEP | One choice per kind of alert. | — |
| 20 | Gig offer | Decline and Delete gig offer | KEEP | Decline tells the band it isn't happening and keeps the record; Delete removes it. Delete permissions are another agent's area. | — |
| 21 | Gig offer | Home card (tap the card; GOF-CARD-TAP retired its "See who's in" row), the Calendar day's offer, the 🔔 | KEEP | Home only while the offer is open; the Calendar is where the date lives. | — |
| 22 | Chat ⋮ | "Search chats" alongside Find anything | KEEP | Find looks for features, songs, setlists and gigs, not message text. | — |
| 23 | Mates | "Add a profile photo" card, Mates ⋮ "My profile photo", the Help lesson | KEEP | The card goes once there's a photo or Not now; the menu entry is for changing it later. | — |
| 24 | Setlist ⋮ | Stage mode, Stage settings, Stage setlist | SENT (Stage mode agent): rename "Stage setlist" → "Printable setlist" | Three different things; but "Stage setlist" reads as a twin of Stage mode. Find already calls it "print or phone copy". | Sent. [Kit's menu](samples/duplicates/kit-setlist-kebab.png), [Rue's](samples/duplicates/rue-setlist-kebab.png) |
| 25 | Stage mode | "Not timed yet · the words will scroll at an even pace." above "No tempo saved: no click or count-in; the lyrics move only when you tap." | SENT (Stage mode agent): MERGE into one line | Two notices about the same song that contradict each other (scroll at an even pace / move only when you tap). Keep one true line, e.g. "No tempo or timing yet: the lines move when you tap. Tap tempo for tonight adds the click." | Sent. [Dark](samples/duplicates/kit-stagemode.png), [light](samples/duplicates/kit-stagemode-light.png) |
| 26 | Setlists (open setlist) | "1 song has no tempo · Fix" card above "2 songs need a length · Find missing lengths" card | SENT (Stage mode agent): MERGE into one card | Two "this setlist is missing details" cards stacked, each with its own button, ahead of the songs. One card: "2 songs need a length, 1 a tempo · Find missing details". | Sent. [Dark](samples/duplicates/kit-setlists.png), [light](samples/duplicates/kit-setlists-light.png) |
| 27 | Setlists → Stage mode → close (the uncommitted CLOSE-BACK-ALL work in the shared folder, not HEAD) | After Stage mode closes, the "Setlist actions" ⋮ is left in the page under the app; its × can't be tapped and it stays behind Home ⋮ later | SENT (close/Back agent): REMOVE the leftover | A second, hidden copy of a menu. HEAD doesn't do it (DUP2/DUP3 pass there); CLOSE-BACK-STAGE-RETURN says Stage mode returns to the setlist, not the menu. | Sent |
| 28 | Find anything | The Help card inside Find | SENT (already being removed by the Find agent) | Help is one row below Find in Home ⋮. | In flight |
| 29 | The Assistant | Home ⋮ → Assistant, and "Fill from a message" at the top of New gig, Propose rehearsal and Quick Paste | KEEP (read from the code; the Assistant is staging-only, so the walk's build doesn't show it) | Both open the same box: one from the menu, one inside the form you're already filling. | — |

**Counts:** 29 items. KEEP 22 (one of them, #3, with a rename so the two lyrics things read differently). REMOVE or
MERGE 2 (#1, done earlier; #2, fixed now). SENT to other agents 5 (#24–#28). Nothing is left for the bandleader to
answer.

## Rules of thumb used (for the next feature)

- **A second copy is fine when:**
  - it is in a different place people actually look (a tab's own ⋮, Home);
  - it opens the same real screen, not a copy of it;
  - it goes away once done (empty-state prompts).
- **A second copy is a defect when it is on the same screen at the same time.** That covers:
  - two boxes;
  - two notices saying the same thing;
  - two menu rows with one label;
  - one word meaning two things on one screen (#3).
- **Prompts on first run queue, never stack**, and one "Not now" isn't followed by the same ask in other words.

## Records

REQUESTS-LOG (Dec 25 night, DUPLICATES-REVIEW); CHECKLIST (DUPLICATES-REVIEW).
