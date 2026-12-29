# Lessons status (Dec 25, after the b3833e6 publish)

One line per lesson, in the order a new band meets them in Help ("Start here" first). The live app now has stage
lyrics and the simpler stage screen (Stage settings in the setlist's ⋮ and the show view), pay privacy (a musician's
Pay shows only their own pay), payment terms on gigs, gig offers, the "I'm 18 or older" box at sign-up, the Agree card
and the new logo (the Home ⋮ wordmark, the welcome and sign-up screens, Help). Import lyrics files and ▶ Play along are
on the branch and ship with the next publish, which is also when re-filmed lessons reach Help.

Three reasons apply to many lessons, so they're named once here:
- **Fixture**: filmed before the lessons moved to the shared lesson band (Dec 24, 08:30–12:10), so its gig, setlist,
  times or people can disagree with the other lessons (Gate C).
- **Logo**: shows the old GigLine logo (Home ⋮ wordmark, welcome or sign-up screen).
- **Stage**: shows the setlist's ⋮ or the show view before Stage settings (held since Dec 25).

Status: **up to date**, **re-film** (why), or **new** (to be made). Updated as takes are installed.

**Dec 27 correction (request 480):** this table was last checked on Dec 25 and its "up to date" marks are not to be
trusted: the independent reviews of Dec 27 found errors in lessons marked up to date here, chat among them (the old
"Switch" button, a ring on the wrong thing, "a banner" for a card the screen calls Needs my attention). From now on
the record of which videos are correct is the review gate, `samples/tutorials/reviews.json` (unit test REV1): a
video counts as correct only when its exact rev has passed both the timing review (rule 9) and the truth review
(rule 12). Rows below marked **re-film (request 480)** are being re-filmed in that batch.

### Review gate state (request 480; a pass counts only for the exact video rev it names)

**Since Dec 28 the record is `samples/tutorials/reviews.json`, checked by unit test REV1.** Passed so far: band-look,
book-gig, sub-gig, invite, change-gig, remove-member, bandmate-busy, assistant, republish-setlist, contacts, gig-offer, publish-setlist, profile-photo, change-role, cancel-invite, fill-details. The table below is the history of the first review round. Verdicts are copied from the independent reviewers' reports, never set by whoever filmed. The timing review of the 14
lessons at 7e430bd passed only book-gig and change-role. Its shared causes are now checked as each take is filmed
(TAKE-QA A–F, tutorial-qa.mjs). The round-logo decision (A4: full-width logo, "You: <name>" on a dark pill) changes
Home, which every lesson opens on, so every lesson gets another take after that commit.

| Lesson | Rev reviewed | Timing review (rule 9) | Truth review (rule 12) | Next |
|---|---|---|---|---|
| phone-calendar | 90741a07 (7e430bd) | **fail**: rings cut the event time and the GIG label; Share named while off screen | **fail**: stops before the result (must-fix 1) | script and recorder fixed; another take after A4 |
| invite | fa0ca5c9 (7e430bd) | **fail**: Sam's Home blank after Join band | **fail**: new link never sent; "first person" (must-fix 2) | script fixed; filmed after the app's join fix and A4 |
| add-song | 6fb3aab6 (7e430bd) | **fail**: rings clip "3:29", "genius.com", "from MusicBrainz" | **fail**: implied the app looks up the key (must-fix 3) | line fixed; rings by the kit (TAKE-QA A); another take after A4 |
| bandmate-busy | 86f3eaee (7e430bd) | **fail**: the tap on Gig ~1 s after the words | **fail**: "anyone can send a Gig offer" (must-fix 4) | line reordered so Gig is ringed early; another take after A4 |
| contacts | f6b2a1d4 (7e430bd) | **fail**: Text chosen with no tap or list; ring cuts "Preferred"; list jumps after the tap; end 1.26 s | **fail**: "whole band"/"everyone" (must-fix 5) | all fixed in the recorder and script; another take after A4 |
| assistant | 8386b8ed (7e430bd) | **fail**: a lit patch left floating at 15.7 s | Dec 26 clash (must-fix 6, fixed by moving gig-offer) | fixed, with polish; another take after A4 |
| cancel-invite | e5bf2016 (7e430bd) | **fail**: ring covers "Sent Dec" | pass (polish: Lee now plays trumpet) | ring padding by the kit; another take after A4 |
| profile-photo | fba13843 (7e430bd) | **fail**: "SO" and "Loading your photo…" after Save | pass | cut from Save to the drawn card; another take after A4 |
| remove-member | 8af95446 (7e430bd) | **fail**: photos pop in on Mates; ends 0.94 s after the words | pass | cut to the drawn roster; 2 s end; another take after A4 |
| band-look | 1536d1ce (7e430bd) | **fail**: old Home after Save (twice, app fix in testing); Zoom ring cuts its labels | pass (polish noted) | ring fixed; filmed after the app's editor fix and A4 |
| change-gig | e3e46fe1 (7e430bd) | **fail**: rings on the preview, the red box and the GIG label; 5:30 typed before it's said | pass (polish noted) | all fixed, with polish; another take after A4 |
| fill-details | d66aef03 (7e430bd) | **fail**: the BPM box cut off at the sheet's edge | pass (polish noted) | fixed, with polish; another take after A4 |
| book-gig | 8223b5ac (7e430bd) | pass | pass | passed both, but shows Home: another take after A4 |
| change-role | d7180db8 (7e430bd) | pass | film passes; Help card fixed (must-fix 7) | shows Home: another take after A4 |
| gig-offer | 8ae36370 (7e430bd) | not reviewed | **fail**: "anyone"; Dec 26 clash (must-fixes 4, 6) | moved to Sat Dec 12 (LF8); another take after A4 |
| publish-setlist, republish-setlist | 174ee587, 661ff898 (8806434) | not reviewed | not reviewed | filmed before the new checks; another take after A4 |
| every other lesson | its current rev | not reviewed under the gate | not reviewed under the gate | every lesson opens on Home, so every lesson needs another take after A4 |


| # | Lesson | Status | Why |
|---|---|---|---|
| 0 | Watch the overview | installed Dec 25 (take 59 at 2703a31, 7:44, rev 2ef46e5d) | New GigLine title and end cards (seamless gold), Printable setlist in the setlist ⋮, Switch band with only the ×, Help closing back to the menu, Home (no menu) after Done; every pause 3 s or less (HARD RULE 14) |
| 1 | Add your profile photo | **re-film (request 480)**: old "Switch" button and the Contacts card's removed count and role chips (review R1). Was marked up to date: | take 64 (Dec 25) installed, 1:15, rev d7929f73: ends "Next: Tell the band how to pay you." (START-HERE). Before: **re-voice**; filmed Dec 24 on the lesson band; START-HERE: last line must be "Next: Tell the band how to pay you." (was "Next: Read reminders and choose your alerts.", 593566c) |
| 2 | Read reminders and choose your alerts | up to date | take 65 (Dec 25) installed, 2:15, rev 2d8d03bc: ends "Next: Start or join another band." (START-HERE); the X line now says it goes back to the menu, as it does. Before: **re-voice**; take 50 (Dec 25: new logo, lesson band) installed in 9a9a02c; START-HERE moves it to Your bands & account: last line must be "Next: Start or join another band." |
| 3 | Add your band's logo and photo | up to date | take 61 (Dec 25) installed, 2:34, rev 3dee3b12: current logo and photo, close-back menus. Before: re-film; Logo (Home ⋮), Fixture; filmed Dec 18. Take 55 (Dec 25) not installed: 4.0 s quiet before "tap Save" (HARD RULE 14, trimmed for the next take) and filmed before CLOSE-BACK-ALL (Change logo's X now returns to the Home ⋮ menu) |
| 4 | Invite your musicians | up to date | take 55 (Dec 25) installed in c303940: "Sent … · not accepted yet" with Send again, the "I'm 18 or older" box with its own line and tap, the new logo, the lesson band's photo; ends "Next: Make someone an admin." (title flipped) |
| 5 | Make someone an admin | up to date | take 61 (Dec 25) installed, 1:35, rev 38133654: Band options returns after the close. Before: re-film; Fixture ("Ed Brooks"), old photo, old Invite sheet; a shorter last hold (a7aa88e). Filmed at a HEAD with INVITE-FOLLOWUP (a5ebf11) and CLOSE-BACK-ALL (99ed079) |
| 6 | Remove someone from the band | up to date | take 61 (Dec 25) installed, 2:18, rev 4079686b: current photo and logo. Before: re-film; Fixture |
| 7 | Cancel a pending invitation | up to date | take 55 (Dec 25) installed in 9386b9a: the pending row's Send again / Cancel invitation, the lesson band's photo, the new logo; ends "Next: Call, text or email from band contacts." (title flipped). Its own title flips to "Cancel an invitation" when Remove someone is installed |
| 8 | Call, text or email from band contacts | **re-film (request 480)**: "Contact options" left open under the Up next card at the end; initials before photos (review R2). Was marked up to date: | take 61 (Dec 25) installed, 2:11, rev 8b21abc1: current photo and logo. Before: re-film; Fixture, old photo |
| 9 | Put band dates in your phone's calendar | up to date | take 75 (Dec 25) installed, 2:30, rev b6e54c30: Calendar ⋮ now lists Gig offer, and its subtitle names it ("Rehearsal proposals, gig offers and sharing the schedule", app fix). Before: take 54 (Dec 25) installed in fd675e7; its title flips to "Put band dates in your phone's calendar" when contacts is installed. **GIG-OFFER-ANY-MEMBER (Dec 25):** Sam (a musician) opens "What kind of event?" and Calendar ⋮, which now also list Gig offer; the film shows them without it (re-film when convenient; the steps taught are unchanged) |
| 10 | See when a bandmate is busy | up to date | take 76 (Dec 25) installed, 1:19, rev 256ce35d: the day's chooser now has Gig offer under Gig, so the line says "Owners and admins book gigs; anyone can send a Gig offer. Tap Gig." Before: take 55 (Dec 25) installed in 389b4a6: EVM-ROWS, the lesson band's photo, the new logo. **GIG-OFFER-ANY-MEMBER (Dec 25):** Sam's (a musician's) "What kind of event?" now also lists Gig offer; the film shows it without (re-film when convenient; the steps taught are unchanged) |
| 11 | Find a rehearsal date everyone can make | up to date | take 61 (Dec 25) installed, 2:55, rev 4dd342b6: Sam votes from Home's "Your vote needed" pill. Before: re-film; take 55 (Dec 25) installed in 9386b9a (Eli Brooks, the current photo, Calendar ⋮ with Gig offer); Up next card redrawn balanced; ends "Next: Send a rehearsal's details." (title flipped). **HOME-VOTE-TWICE (Dec 25):** the lesson teaches Home's "1 rehearsal response needed" cue, which now steps aside while the REHEARSAL VOTE pill asks for the vote; re-film tapping the pill's **Your vote needed** (the filming test and the "vote" line are updated; the caption and video still show the cue) |
| 12 | Send a rehearsal's details | up to date | take 68 (Dec 25) installed, 1:19, rev 3e9ac7b5: lesson band's photo and the new logo; ends "Next: Send a gig offer, then book it." Before: re-film; Fixture, old photo |
| 13 | Send a gig offer, then book it | **re-film (request 480)**: the removed "See who's in" button, 4.1 s of silence, booked with 2 of 5 answered, no Calendar shown (review R5). Was marked up to date: | take 73 (Dec 25) installed, 1:43, rev 6059f37d: first filming. Pat sends the offer from the Calendar ("Anyone in the band can send a gig offer"), Sam answers In from Home and never sees the fee, Pat books it from the offer; ends "Next: Book a gig." Help lists it for bandleaders (booking is leaders-only), open question in the report. Before: new |
| 14 | Book a gig | **re-film (request 480)**: old "Switch" button (review R3). Was marked up to date: | take 41 (Dec 25) has EVM-ROWS and the Payment section's new line |
| 15 | Change or cancel a gig | re-film | the Payment section's "Bandmates can't see this · Change" line came after the take |
| 16 | Bring in a sub for a gig | up to date | take 62 (Dec 25) installed, 2:28, rev 7e1c06d4: Rosa's part starts after the opening screen; JOIN-HOME-EMPTY logged. Before: re-film; Fixture; Stage (show view); the gig ⋮ has Print gig sheet (TUT-GIGMENU-PRINT). The pending invitation row now reads "Sent … · not accepted yet" with Send again (INVITE-FOLLOWUP, a5ebf11), so it is filmed at a HEAD with it. |
| 17 | Make and share a gig flyer | up to date | take 61 (Dec 25) installed, 3:28, rev 04b720aa: current photo and logo, Undo's line. Before: re-film; Fixture; Undo's own line and the photo sheet glide (bd7f467) |
| 18 | Import or paste songs | up to date | take 61 (Dec 25) installed, 2:22, rev 0f0786c2: Songs ⋮ with Import lyrics files. Before: re-film; Fixture; Songs ⋮ has Import lyrics files. The file button still reads "Choose a file (.csv)": renaming it to "(.csv or ChordPro)" waits on the bandleader (STAGE-LYRICS-CHORDPRO-LABEL) |
| 19 | Add a song with its recording and lyrics | up to date | take 63 (Dec 25) installed, 1:54, rev d67ccb80: Tap tempo's taps held to the beat (the box reads 96, as said). Before: re-film; Song details has the lyrics card's ▶ Play along and Songs ⋮ a new item |
| 20 | Fill in missing song details | up to date | take 61 (Dec 25) installed, 1:36, rev fea621c0: the finish line's truth wording. Before: re-film; the finish line now says "Every song has its artist, length, BPM and lyrics page." (FILL-DETAILS-TRUTH); Songs ⋮ item. The fuller redesign take (TUT-FILL-REDESIGN) still waits on the helper paste |
| 21 | Suggest a song | up to date | take 61 (Dec 25) installed, 2:30, rev 9e5b28bb: no pause over 3 s (was 4.0 s). Before: re-film; Fixture; Song details' lyrics card; two timing fixes |
| 22 | Build a timed setlist | up to date | take 61 (Dec 25) installed, 2:30, rev 3919c519: Printable setlist in the setlist ⋮. Before: re-film; Stage, Fixture |
| 23 | Send the setlist to the band | up to date | take 61 (Dec 25) installed, 1:34, rev ed538b74: ends "Next: Change a setlist and send it again.". Before: re-film; Stage |
| 24 | Change a setlist and send it again | up to date | take 61 (Dec 25) installed, 2:36, rev 1f751bd2: Printable setlist; ends "Next: Find everything for tonight's gig.". Before: re-film; Stage, Fixture ("Ed Brooks"), old photo; its setlist ⋮ shows "Stage setlist", now "Printable setlist" (0f9de2f); ends "Next: Find everything for tonight's gig." |
| 25 | Find everything for tonight's gig | up to date | take 62 (Dec 25) installed, 0:52, rev a3869344: the show view's Stage settings, Got it, offline note. Before: re-film; Stage (the show view's ⚙ Stage settings) |
| 26 | Print or share a setlist | up to date | Dec 29: 1:47, rev 7b3db6dc, both reviews passed: full sentences, each button ringed as it is named, the page preview sharp, the last line says what the file buttons make (Android won't share a Word file). Before: take 61 (Dec 25) installed, 1:41, rev 9977694d: Printable setlist sheet, Phone layout. Before: re-film; Stage (Stage mode's ⋮ top bar, no A−/A+), Fixture, old photo; the setlist ⋮ item is now "Printable setlist" (0f9de2f, STAGE-GIG-DUPES-LESSONS); the 11 px short stop in the menu scroll goes (MENU-SCROLL-TOP-CLIP is fixed). Ends "Next: Band chat and direct messages." (chat's title is pinned by TS4 until chat is re-filmed) |
| 27 | Band chat and direct messages | **re-film (request 480)**: chat: old "Switch" button in Pat's scenes, Home ringed during the Chat-dot line, "you" and "Pat" mixed, "a banner" for Needs my attention (review R4). Was marked up to date: | take 44 (Dec 24) on the lesson band; nothing it shows has changed |
| 28 | Post an announcement | up to date | take 61 (Dec 25) installed, 2:03, rev 93c16102: no pause over 3 s (was 5.7 s). Before: re-film; Fixture; rings kept clear of the next line (6ea9612) |
| 29 | Split the gig pay | up to date | take 64 (Dec 25) installed, 1:56, rev d21b604c: ends "Next: Mark people paid, or report a pay mistake." (START-HERE). Before: re-film; Fixture; Pay's who-sees line under the header. START-HERE: until then, re-voice to "Next: Mark people paid, or report a pay mistake." |
| 30 | Tell the band how to pay you | up to date | take 64 (Dec 25) installed, 1:15, rev e185c8e9: ends "Next: Add your band's logo and photo." (START-HERE). Before: re-film; pay privacy: Sam's Pay looks different (This year, Your cut, his own line); Fixture. START-HERE: until then, re-voice to "Next: Add your band's logo and photo." |
| 31 | Mark people paid, or report a pay mistake | up to date | take 64 (Dec 25) installed, 3:09, rev e76d19d7: ends "Next: Read reminders and choose your alerts." (START-HERE). Before: re-film; pay privacy: Sam's payout shows only his own line; Fixture. START-HERE: until then, re-voice to "Next: Read reminders and choose your alerts." |
| 32 | Start or join another band (was "…a second band, and switch between them") | re-film | Logo (Home ⋮) |
| — | Who sees the band's money | proposed | a Show me exists; a filmed lesson is logged (PAY-OPEN follow-ups) |
| — | Import lyrics files / Play along | proposed | with the next publish (LYR-PLAYALONG-LESSON) |
| — | Pay reports, Reimburse | no video | Show me walkthroughs only; their screens are checked when Pay is re-filmed |

## START-HERE (Dec 25): five last lines to re-voice

Start here was redesigned (the bandleader: "Go with your recommendation"; TUTORIALS-REORG.md, "Start here,
redesigned"). It changes the filmed order: Tell the band how to pay you moves up to follow Add your profile photo, and
Read reminders and choose your alerts moves to Your bands & account (before Start or join another band). Help's filmed
order is now: overview, profile photo, **pay-me**, band look … announcement, pay, **settle-up**, **notifications**,
second band. Five lessons name the wrong next lesson; TS1 fails until these are re-voiced (no re-film needed: only the
last line changes). Walkthrough-only rows (Get GigLine on your phone, Mark the dates you can't make) aren't videos, so
no Next line names them.

Dec 25: every filmed lesson now carries today's logo and band photo, so TS-LOGO and TS-PHOTO-REFILM are strict (six lessons' `tutorials/<id>.json` stamps had never been shipped; they matched the installed videos).

Done Dec 25: all five re-filmed under the new order (profile-photo, pay-me, pay, settle-up take 64; notifications take 65).

| Lesson (file) | Ended | Ends now |
|---|---|---|
| Add your profile photo (`profile-photo`) | "Next: Read reminders and choose your alerts." | "Next: Tell the band how to pay you." |
| Tell the band how to pay you (`pay-me`) | "Next: Mark people paid, or report a pay mistake." | "Next: Add your band's logo and photo." |
| Split the gig pay (`pay`) | "Next: How to pay me." | "Next: Mark people paid, or report a pay mistake." |
| Mark people paid, or report a pay mistake (`settle-up`) | "Next: Start or join a second band, and switch between them." | "Next: Read reminders and choose your alerts." |
| Read reminders and choose your alerts (`notifications`) | "Next: Add your band's logo and photo." | "Next: Start or join another band." |

Two titles flip in the same change, by the title rule below: pay-me's is now **Tell the band how to pay you** (profile
photo's new line names it) and second-band's is **Start or join another band** (notifications' new line names it).
Their own videos are unchanged.

## Filming queue after TUTORIALS-REORG (Dec 25, for the filming stream)

Help was reorganised (TUTORIALS-REORG.md, commits c9e3b29 for the order and titles, ec38fc0 for the Help top):
- no role section, and the overview first and big;
- Start here, then nine headings;
- a small **Bandleader** tag in place of "Leader task".

The filmed lessons keep their order, so no Next line is wrong today.

**The title rule.** Each filmed lesson whose title changes carries `newTitle` in js/oot-help.js.
- When you re-film lesson P, its last line is "Next: <the next filmed lesson's newTitle, or title if it has none>."
- In the same commit that installs P, set that next lesson's `title` to its `newTitle` and delete `newTitle`.
- TS1 checks each pair.
- A new lesson you install goes in its slot below. The lesson before it gets a new last line naming it, so that
  lesson is re-filmed or re-voiced in the same change (as with Gig offer before Book a gig).

**Every new lesson follows TUTORIAL-STYLE's HARD RULES:**
- open with one plain statement of purpose;
- the menu line the first time a menu opens, never again;
- at most 15 words a line, with the tapped label said in its line;
- ring what's named;
- the short tap;
- the lesson band's fixtures (Pat, Sam, Pier Street Social, the same setlist);
- today's logo pack;
- no silence over 3.5 s;
- end "Next: …".

### Priority 1: re-films already due, in Help order (the Next line each must say once all of P1 is in)

| # | Lesson | Last line |
|---|---|---|
| 0 | Watch the overview | (no Next) It films Help's new top: the gold Watch first card, Start here, All lessons. Its end lines about Start here still fit (#hlp-t-start is unchanged) |
| 1 | Add your profile photo (up to date) | "Next: Tell the band how to pay you." (re-voice only; START-HERE) |
| 2 | How to pay me → Tell the band how to pay you (START-HERE: in Start here) | "Next: Add your band's logo and photo." |
| 3 | Make it your band → Add your band's logo and photo | "Next: Invite your musicians." |
| 4 | Invite your musicians | "Next: Make someone an admin." |
| 5 | Change someone's role → Make someone an admin | "Next: Remove someone from the band." |
| 6 | Remove someone from the band | "Next: Cancel an invitation." |
| 7 | Cancel a pending invitation → Cancel an invitation | "Next: Call, text or email from band contacts." |
| 8 | Band contacts → Call, text or email from band contacts | "Next: Put band dates in your phone's calendar." |
| 9 | Your band's calendar → Put band dates in your phone's calendar | "Next: See when a bandmate is busy." |
| 10 | See when a bandmate is busy | "Next: Find a rehearsal date everyone can make." |
| 11 | Find a rehearsal date everyone can make | "Next: Send a rehearsal's details." |
| 12 | Share a rehearsal → Send a rehearsal's details | "Next: Send a gig offer, then book it." (once P2-1 is in; "Next: Book a gig." until then) |
| 13 | Book a gig (up to date) | "Next: Change or cancel a gig." |
| 14 | Change or cancel a gig | "Next: Bring in a sub for a gig." |
| 15 | Bring in a sub for a gig | "Next: Make and share a gig flyer." |
| 16 | Make and share a gig flyer | "Next: Import or paste songs." |
| 17 | Import or paste songs | "Next: Add a song with its recording and lyrics." |
| 18 | Add a song with its recording and lyrics | "Next: Fill in missing song details." |
| 19 | Fill in missing song details (autofill…) → Fill in missing song details | "Next: Suggest a song." (until the lyrics lessons are in) |
| 20 | Suggest a song | "Next: Build a timed setlist." |
| 21 | Build a timed setlist | "Next: Send the setlist to the band." |
| 22 | Send the setlist to the band | "Next: Change a setlist and send it again." |
| 23 | Change a sent setlist… → Change a setlist and send it again | "Next: Find everything for tonight's gig." |
| 24 | It's gig day → Find everything for tonight's gig | "Next: Print or share a setlist." (until Stage mode is in) |
| 25 | Print or share a setlist | "Next: Message the band or one bandmate." |
| 26 | Band chat… → Message the band or one bandmate (up to date) | "Next: Post an announcement." (re-voice only) |
| 27 | Post an announcement | "Next: Split the gig pay." |
| 28 | Split the gig pay | "Next: Mark people paid, or report a pay mistake." |
| 29 | Mark people paid, or report a pay mistake | "Next: Read reminders and choose your alerts." |
| 30 | Notifications and reminders → Read reminders and choose your alerts (START-HERE: Your bands & account) | "Next: Start or join another band." |
| 31 | Start or join a second band… → Start or join another band | last lesson: ends pointing to Help & tutorials |

### Priority 2: new lessons for features that are live or ship with the next publish

Each lesson has a title, heading, slot (after) and tag, then an outline.

1. **Send a gig offer, then book it** (Gigs, before Book a gig, Bandleader). The draft script is in samples/tutorials/gig-offer.
   - Hook: "Ask the band who's free before you say yes to a gig."
   - Calendar ⋮ (the menu line), then Gig offer: date, venue, fee hidden from bandmates; Send to band. **Re-film (SEND-TO-BAND-LABEL, Dec 26):** the button is now Post to the band; the "send" line, its caption and the tap are stale in the video (script.json already updated).
   - On Sam's phone, the offer and In; back on Pat's, the answers.
   - Book it fills the new gig; Delete for an offer that fell through, with its confirm.
   - Next: Answer a gig offer.
2. **Answer a gig offer** (Gigs, after it, everyone, short).
   - Hook: "When your bandleader asks about a gig, say if you're in or out."
   - On Sam's phone: the banner on Home, the offer card, In / Out, and what Pat sees.
   - Next: Book a gig.
3. **Use Stage mode: count-in and stomp box** (Gig night, after Find everything for tonight's gig, everyone).
   - Hook: "Stage mode puts the setlist on your screen, big, for the show."
   - Setlists → a setlist → ⋮ (menu line), then Stage mode.
   - Stage settings: count-in (Visual / Audio / Both, 1 or 2 bars), Pedal buttons for a stomp box, screen awake.
   - Next song by pedal, ringed; the count-in counting on its beat.
   - Next: Play along with scrolling lyrics.
4. **Play along with scrolling lyrics** (Gig night, after Stage mode, everyone).
   - Hook: "Practise with the words scrolling in time with the song."
   - Song details, the lyrics card, then ▶ Play along: the scroll, pause.
   - Point to Set the timing.
   - Next: Print or share a setlist.
5. **Import a folder of lyrics files** (Songs, after Fill in missing song details, everyone with song editing).
   - Hook: "Bring in your whole lyrics folder at once, one file per song."
   - Songs ⋮ (menu line again: "menuAgain"), then Import lyrics files.
   - Choose files (Android Files / Dropbox, iPhone Files); the review list matching each file to a song; Import.
   - Song details now shows the lyrics.
   - Next: Set the timing for scrolling lyrics.
6. **Set the timing for scrolling lyrics** (Songs, after it, everyone).
   - Hook: "Tap along once, and the lyrics scroll in time."
   - Song details → lyrics → Set the timing: tap each line as it's sung; Save.
   - Play along now follows it.
   - Next: Suggest a song.
7–8. **START-HERE (Dec 25):** these two are now one Show me, **Get GigLine on your phone** (Start here), with no video
   planned; a filmed version would follow the same steps. Kept below for that.
7. **Add GigLine to your Home Screen** (Start here, first, everyone).
   - Hook: "Put GigLine on your phone like any other app."
   - iPhone: Safari's Share, then Add to Home Screen. Android: the browser's Install app.
   - Open it from the icon.
   - Say exactly where the phone's own screens are, since they can't be filmed in the app (TUTORIAL-STYLE 5).
   - Next: Turn on phone alerts.
8. **Turn on phone alerts** (Start here, everyone).
   - Hook: "Get a buzz when a gig changes or the band needs you."
   - Home ⋮ (menu line), My notifications, Turn on phone alerts, Allow (the phone's own prompt, named), Test my alerts.
   - Films only on a build with alerts set up (the Show me is gated the same way).
   - Next: Add your profile photo.
9. **Send an invitation again** (Your band & members, after Invite your musicians, Bandleader).
   - Hook: "Someone hasn't joined yet? Send their link again."
   - Home's Needs my attention, "invitations not accepted yet", then Invite a musician.
   - The pending row "Sent … · not accepted yet": Send again (Copy link, Text it, Share, each named and ringed).
   - Invite again on an expired one; Stop reminding me.
   - Next: Make someone an admin.

### Priority 3: features in the app with only a Show me, or none

10. **Choose who sees the band's money** (Getting paid, after Mark people paid, Bandleader).
    - Pay ⋮, the setting, the confirm.
    - Sam's Pay before and after.
11. **Add a personal event only you see** (Calendar & rehearsals, after Mark the dates you can't make, everyone).
    - + Event, Personal · Only me, Show me as unavailable.
    - What bandmates see: "busy", no details.
12. **Mark the dates you can't make** (has a Show me; film it here; START-HERE: now in Start here, after the profile photo).
    - Calendar, the date, I'm busy.
13. **Vote on a suggested song** (Songs, after Suggest a song, everyone).
    - Sam's Home vote card or Songs' suggestion: yes / no, the count.
14. **Pick the Home photo from band pictures** (Your band & members, after Add your band's logo and photo, Bandleader).
    - Home ⋮, Change band photo, Choose from band images.
15. **Play the show with no signal** (Gig night, last, everyone).
    - With the phone offline: "Offline — showing what this phone last loaded at …"; the setlist and Stage mode still open.
16. **Choose who can edit setlists** (Your band & members, Bandleader).
17. **Leave a band or delete your account** (Your bands & account, everyone).
    - Leave band (red) and its named confirm.
    - Delete account explained, not done on camera.
18. **Set up your band: songs, a gig, invites** (has a Show me; film when the P1 set is in).

### Priority 4: when the feature ships

19. **Find anything with search** (START-HERE: no row in Help; the search box at the top of Help is it).
    - Home ⋮'s Find anything: "stage" lists Stage mode with Take me there and Show me how.
20. **Ask the Assistant** (START-HERE: out of the catalogue until it's live).
    - Not before the Assistant is approved for musicians.

Not in the catalogue yet: Pay someone back, Pay reports, Print the gig sheet, Search chat. Add them when there's room.
The gig's payment terms belong in Book a gig's next take.

## Audit Dec 25 (independent auditor, read-only on the videos)

How it was checked: every poster (`tutorials/posters/*.jpg`) and 8 evenly spaced frames from every video
(`tutorials/*.mp4`, first and last frame included) side by side, against the app at HEAD photographed on the lesson band
at 390 × 844 (samples/dec25-audit/); the kit's checks run on HEAD (unit `tutorial-scripts`: TS1 and TS-QUIET pass,
TS2 and TS-LOGO are todos that still fail, listed below). Nothing was re-filmed here.

**Re-filmed after this audit (rows below describe the old videos; not re-checked):** bandmate-busy (389b4a6),
phone-calendar (fd675e7), cancel-invite and propose-rehearsal (9386b9a).

**Two things apply to many lessons, so they're named once:**
- **Old background.** Home's band photo in the shot is the pre-Dec 24 concert photo (guitars, crowd, coloured lights),
  not the lesson band's current stage photo (`samples/tutorials/overview/art/harbor-street-stage.jpg`, the band on
  stools under string lights, as in book-gig, notifications, profile-photo, chat, change-gig). A viewer who watches two
  lessons in a row sees the band's Home change. Lessons with the old photo: band-look, invite, change-role,
  remove-member, cancel-invite, contacts, phone-calendar, propose-rehearsal, share-rehearsal, sub-gig, flyer,
  import-songs, propose-song, build-setlist, announcement, pay, pay-me, settle-up.
  **Posters** with the old photo: announcement, band-look, propose-rehearsal (the rest open on another tab).
- **Old drummer.** "Ed Brooks" (and the "Ed's phone" label) where the lesson band's drummer is **Eli Brooks**:
  change-role, propose-rehearsal, republish-setlist, pay (also in the overview's Chat list and remove-member's Mates).
  The change-role poster says "BANDMATE · Ed's phone".

**Per lesson (Help order).** "Up to date" means nothing wrong was found beyond the status table above.

| Lesson | What's wrong now |
|---|---|
| Watch the overview | **Old logo** on the poster, the first frame and the closing card (flat black figures, no floor shadow, no wordmark shadow; today's pack is `brand/GigLine-stacked-gold*.png`). Home ⋮ wordmark is the old one. TS-LOGO fails (logo pack null). TS-QUIET: 7 holds over 3.5 s (3.6–7.7 s). Chat list shows "Ed Brooks". Pay shows a $600 band total with "Who's owed 5 people", which no other lesson's Pay agrees with. TS2: the flyer lesson repeats the overview's "make flyer › photo button › choose a photo" run. |
| Add your profile photo | Up to date. |
| Read reminders and choose your alerts | Up to date (logo pack current). |
| Add your band's logo and photo (band-look) | Old background (it *adds* the old concert photo, so the re-film must add the current one). Home reads "NO GIG YET · TIME TO HIT THE PHONES" while other lessons have Pier Street Social booked. TS-LOGO fails. |
| Invite your musicians | Old background. The "You're invited" card shows the **old app icon** (flat). The Invite a musician sheet is the pre-INVITE-FOLLOWUP one: pending rows now read "Sent Dec 10 · not accepted yet" with **Send again**, Cancel invitation and Stop reminding me. Sign-up lacks the 18-or-older line (already queued). TS-LOGO fails. |
| Change someone's role → Make someone an admin | "Ed Brooks", "Ed's phone" (poster too). Old background. Old Invite sheet in the shot. TS-QUIET: 5.0 s at 69.3 s (pending). No `tutorials/change-role.json` (filmed before the kit stamp). |
| Remove someone from the band | Old background; "Ed Brooks" on Mates. Otherwise fine. |
| Cancel a pending invitation → Cancel an invitation | **The step it teaches changed:** a pending row now has Send again, Cancel invitation and Stop reminding me under "Sent … · not accepted yet"; the video's row has a small "Cancel invitation" link only. Old background. TS-LOGO fails. |
| Band contacts → Call, text or email… | Old background; Home "NO GIG YET · ONE CALL AWAY FROM A SHOW" (fixture). |
| Your band's calendar → Put band dates in your phone's calendar | Old background on the first frame. |
| See when a bandmate is busy | Background current. "What kind of event?" rows are the old small gold ones (EVM-ROWS, already listed). |
| Find a rehearsal date everyone can make | Old background; "Ed Brooks". Calendar ⋮ in the shot predates Gig offer. Poster has the old photo. |
| Share a rehearsal → Send a rehearsal's details | Old background; "NO GIG YET · THE AMPS ARE ON STANDBY" (fixture). Last line "Next: Book a gig." must become "Next: Send a gig offer, then book it." when that lesson is installed. |
| (new) Send a gig offer, then book it | Not filmed. Note: this table's row 13 calls it "Ask the band about a gig offer"; Help's title is "Send a gig offer, then book it" (use Help's). |
| Book a gig | Up to date. |
| Change or cancel a gig | Background current. Payment line as already listed. |
| Bring in a sub for a gig | Old background. Old Invite sheet (Sub). Mates ⋮ "Band options" and Rosa's show view predate Stage settings. |
| Make and share a gig flyer | Old background on the first frame. TS2 duplicate with the overview (see above). |
| Import or paste songs | Old background. Songs ⋮ lacks **Import lyrics files**. |
| Add a song with its recording and lyrics | Songs ⋮ lacks Import lyrics files; Song details lacks **▶ Play along**. |
| Fill in missing song details | Songs ⋮ in the shot lacks Import lyrics files. |
| Suggest a song | Old background; "NO GIG YET · TIME TO HIT THE PHONES". TS-QUIET 4.0 s at 85.7 s (pending). |
| Build a timed setlist | Old background on the first frame. |
| Send the setlist to the band | Setlist ⋮ in the shot predates **Stage settings**. |
| Change a sent setlist… | Old background; "Ed Brooks" in the notify list. |
| It's gig day → Find everything for tonight's gig | The show view lacks ⚙ Stage settings (already listed). |
| Print or share a setlist | Old background; setlist ⋮ predates Stage settings. |
| Band chat and direct messages | Up to date. |
| Post an announcement | Old background (poster too). **Home ⋮ with the old GigLine wordmark** (second shot): this lesson is **missing from `LOGO_LESSONS`** in `workspace-proof/browser/tutorial-logo.mjs`, so TS-LOGO can't catch it. TS-QUIET 5.7 s at 78.8 s (pending). |
| Split the gig pay | Old background; "Ed Brooks"; Pay header has no "Bandmates see only their own pay · Change" line. |
| How to pay me → Tell the band how to pay you | Old background; Sam's Pay shows the band total, which a musician no longer sees by default. |
| Mark people paid, or report a pay mistake | Old background; Sam's payout shows everyone's cut (pay privacy). |
| Start or join a second band… | Maya's "You're invited" card shows the **old app icon**; old Invite sheet rows. TS-LOGO fails. TS2: repeats Invite's "Mates › Invite a musician › Create invitation link" run. |

**Kit gaps found:** (1) `LOGO_LESSONS` misses `announcement` (it opens Home ⋮). (2) Nothing checks Home's band photo:
a re-film on an old fixture would pass every check. A cheap check: the kit stamps the band-photo file's hash into
`tutorials/<id>.json` like the logo pack, and TS-LOGO's twin fails on a lesson filmed with another photo. (3) The
"Play the show with no signal" lesson (Priority 3, item 15) films the test build; until 64f620c the live build's
offline copy kept no scripts (OFFLINE-LIVE-STAMP), so what that lesson shows didn't happen on the live app.

## Re-film batch Dec 26–27 (LESSON-REFILM-DEC26 in CHECKLIST)

Filmed with the kit (template 2, Kokoro af_bella) on the branch build after the edae6ac publish, on local emulators
with fictional bands. Each take passed the kit's checks, TS-QUIET and its lesson test, and its frames were watched.

| Lesson (file) | Length | rev | What changed on screen |
|---|---|---|---|
| Start or join another band (`second-band`) | 5:02 | b650d25b | Bands label; the simple Band logo and Band photo sheets |
| Split the gig pay (`pay`) | 2:04 | 78e07286 | New transaction; year totals; Pay ⋮ → Pay log |
| Send a gig offer, then book it (`gig-offer`) | 1:50 | 33735d29 | Post to the band; Book it · Decline pair |
| Remove someone from the band (`remove-member`) | 2:20 | 6a3c1f63 | Bands label |
| Mark people paid, or report a pay mistake (`settle-up`) | 3:20 | 0b3fb258 | "4 bandmates to pay"; Pay ⋮ → Pay log |
| Make and share a gig flyer (`flyer`) | 3:40 | 94c616ab | One Share; the Share flyer sheet; Band chat asks first |
| Tell the band how to pay you (`pay-me`) | 1:15 | 05d542ce | "4 bandmates to pay" |
| Call, text or email… (`contacts`) | 2:11 | 24e2301f | Compact strip; + Add contact at the top |
| Add your band's logo and photo (`band-look`) | 2:40 | d0d657c7 | The simple Band logo and Band photo sheets |
| Watch the overview (`overview`) | 9:23 | 85ec1887 | A featured Assistant section; gig offer and rehearsal vote cards; Bands; Contacts; Pay |
| Read reminders and choose your alerts (`notifications`) | 2:19 | c936318d | The blue rehearsal vote card |
| Find a rehearsal date everyone can make (`propose-rehearsal`) | 2:47 | de9af917 | Calendar ⋮ → Rehearsal proposals; tap the card (REH-CARD-TAP); the pinned delete can |
| Ask the Assistant (`assistant`, new; not in Help until the bandleader says yes: ASSIST-LESSON-HELP-ROW) | 1:39 | b4b3c4df | Pat types a booked gig; Best match New gig; Open the form; names it Winter Ball; Add gig; Sam's Calendar |

## Mates ⋮ menu order (request 493, Dec 27): which lessons show the old menu

The Mates ⋮ menu now puts what's used most first. Owners and admins see three headed groups: People, You and Band
settings. Bandmates see the same order as a plain list, and the second lines are shorter. The question for each lesson
that opens Mates: does its film show this menu on camera, or does its script say the old wording? Checked against the
recorders and scripts on Dec 27. None of these are re-filmed yet.

**They show the old menu on camera (re-film after the menu change is live):**
- `cancel-invite`: Pat opens ⋮ ("To see them, at the top right, tap the three dots"), taps Invite a musician, and later sees "The menu is back".
- `change-role`: Eli, now an admin, opens Mates ⋮ and taps Invite a musician; "The menu is back" shows it again.
- `roles`: Lee opens Mates ⋮. The script names the items in the old order: options2 "Invite a musician, Share contacts, and My profile photo", options3 "Also How to pay me, Roles, Band photo, and Band logo". Rewrite both lines to the new groups before re-filming.
- `sub-gig`: Pat opens Mates ⋮ ("To invite a sub, tap the three dots at the top") and taps Invite a musician.

**They don't show the menu (no change needed for this):**
- `profile-photo`: rings the ⋮ button only ("use My profile photo in these three dots"). The menu isn't opened, and the line is still true.
- `chat`, `contacts`, `overview`, `pay`, `pay-me`, `settle-up`: they open the Mates tab only, to wait for it to load. Pay-me and settle-up use Pay ⋮ → How to pay me, which isn't this menu.
- `second-band`: uses the Invite a musician button on the Mates page and Home's ⋮, not the Mates ⋮ menu.
