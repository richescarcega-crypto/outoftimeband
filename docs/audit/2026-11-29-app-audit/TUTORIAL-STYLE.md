# How the bandleader wants a lesson video to feel

## HARD RULES (not suggestions: a lesson that breaks one is not sent)

The bandleader's standing rules for every lesson video. Where a rule says *checked*, the kit or a unit test fails
the lesson automatically; the rest are checked by hand in every review, every time.

1. **Menus (request 317, Dec 17; changed by request 477, Dec 27).** Never list or ring a menu's options. Open the menu,
   leave it on screen a moment so the viewer sees every option, and the next line taps the one item the lesson needs.
   **No menu line (request 477, the bandleader, Dec 27: "For the menu line delete it.").** The old line *"You can explore
   the other options any time, or find lessons in Help & tutorials."* is retired: it is never said, after a menu or
   anywhere else. A menu with only one item may first say what that item allows (opener marked "menuOneItem": true).
   *Checked:* tutorial-kit.mjs `menuRuleProblems` (in checkScript) and unit tests TK-MENU and TK-MENU-PENDING (the lessons
   still filmed with the old line are listed in `MENU_LINE_PENDING` until each is re-filmed).
   *Checked on every take (Dec 29):* J MENU-SEEN: a menu with more than one choice shows, undimmed, for 0.8 s before a ring
   dims it.
   **Overview exception (request 322, Dec 19, the bandleader's own ask):** in the overview only, the setlist ⋮ and
   + New pay entry are opened and what they hold is named, each item ringed as it's said (lines marked
   "menuTour": true). Every other lesson keeps this rule.
2. **Endings.** No lesson says or shows "Next: …" or names another lesson (the bandleader, Dec 31: "eliminate the "Next" in tutorials as it's causing lots of refilms... maybe we'll add it back once the tutorials are set and done"). A lesson ends on its result, on screen and in the last line. Help's own Next button stays: it follows the list by itself. *Checked:* unit test TS1.
   **The last lessons (Rich, Dec 27, request 480: "Fix the endings as proposed, let's go get this done"):** the lessons
   last in Help order (second-band, and the Assistant where it's offered) end on what the viewer can now do, such as
   "Now you can run both bands from one phone." They never end on talk about lessons ("That's the last lesson…",
   "You'll find them all in Help & tutorials"). *Checked:* TS1.
   The **overview** is the exception (request 316): it ends on the GigLine logo with the welcome close — "Welcome to
   GigLine, built for bandleaders like you…", that every task has its own video below it in Help & tutorials, and
   to begin with Start here. Send feedback comes before that close.
   *Team note, Dec 29 (for the bandleader to confirm):* Help's first heading is now "Videos to get started", so the short
   overview points there instead of Start here. It leaves out "every task has its own video", which isn't true yet:
   many lessons have only a Show me.
3. **At most 15 words a line**; a tapped label is said in its line. *Checked:* checkScript.
4. **Show only what a real person can do.** No faked screens (no page.evaluate in what's filmed). Fixture data
   agrees across lessons (same gig, same setlist, same times).
5. **Say it = show it.** What a line names is on screen, ringed, with the screen's own words; no toast or popup
   covers it; values agree with the screen.
6. **Current app only.** The app is GigLine; screens match the current build.
7. **People:** fictional, they/them (except Rosa, the sub: she/her, rule 20), nobody named Rich. **Voice:** Kokoro af_bella.
8. **Red** means delete, danger or needs-you, nothing else.
9. **Review before sending:** every lesson's frames checked line by line by an independent reviewer, fixed, and
   checked again (request 315). **The review gate (request 480, Dec 27):** each pass is recorded against the exact video
   in `samples/tutorials/reviews.json` (the lesson's rev, the reviewer, the date), for this timing review and for the
   truth review (rule 12). Unit test REV1 fails while any lesson's current rev in js/oot-help.js lacks a pass for both, so
   a re-filmed video can't ship on an older review. Passes are entered only from the independent reviewers' verdicts,
   never by whoever filmed the lesson; lessons not yet reviewed this way are listed as "not reviewed under the gate".
   **Checked while filming (TAKE-QA, request 480, from the Dec 27 timing review):** a take fails if its kept footage
   shows (A) a ring crossing words outside what it rings, (B) a dimmed screen with nothing lit for over 0.35 s (the dim
   lifts as every tap lands), (C) a
   picture appearing late, a photo replacing its initials, or "Loading…" words, (D) a ringed control cut off by its
   sheet's edge, a pinned bar or the screen; or if (E) the picture holds under 1.5 s or over 3 s after the last word
   (on the file's audio), (F) a tap lands more than 0.15 s from its line's last word, (G) a line that rings anything
   has no ring up 0.5 s after it starts (the book-gig review, Dec 27), or (S) any frame of the old screen shows after a
   save's tap: each narrated save is cut from the tap to its updated screen (`saveCut`) or says why it needs no cut
   (tutorial-qa.mjs, unit TK-QA). **Added Dec 28:** (H) a ring that leaves out a word or small picture of what it rings;
   (T) a ring that runs onto a visible tab bar (a note floating over the tabs isn't ringed); (S) also, any tap the app
   answers with its note within 4 s is a save, whatever its label, and fails unless it is cut to its result (`saveCut`)
   or excused with a stated reason (`R.noSaveCut`, printed as SAVE-EXCUSED); (R) a line that starts within 2 s of the
   app's note showing tells a result, and fails with nothing ringed: ring the note, or, when the note is over the tab
   bar, the change itself (Eli's row reading Admin, Lee's row reading Canceled), or state why not
   (`R.noResultRing`, printed as RESULT-RING-EXCUSED); (N, from the sub-gig review) a ring, or the box it rings, may
   not overlap the app's note while it shows, unless the ring goes round the note itself: wait for the note to go; (W, a
   warning) a ring up under 0.7 s in the film is too quick to follow. A box is ringed 0.5 s before its first key, and typed at least
   45 ms a key. These checks help the reviewers; they don't replace them.
   **Words before filming (Dec 28, after films kept failing on wording):** an independent reviewer checks every line of a
   new or changed script against the app and for plain speech *before* it is filmed. This doesn't replace the two reviews
   of the finished film.
10. **Sending:** one video at a time, under 20 MB, shown inline.
11. **Closing screens in the overview (request 322, Dec 19).** The overview has no "Tap the X…" lines: an X, Back or a
    second tap on the same pill closes the screen with no line of its own (`R.closeTap`, which shows the tap but isn't
    counted as a line's tap). When closing would raise a "Close without saving?" question, the tour cuts instead.
- **The short tap (Rich, Dec 23, request 412: "short is the one").** A tap lands as its line's last words end. The
    ring is up at least about 1 second before the tap (not 1.8 s), and the tap is never more than about 0.15 s after the
    words. Checked by the kit (tutorial-action.mjs waits; tutorial-kit.mjs TIMING asserts the 1 s floor).

13. **Every video uses the current logo (the bandleader, Dec 25: "the new logo is not on the overview video. make sure
   the old logo's been replaced throughout.").** A lesson that shows the GigLine logo or wordmark (the welcome, invitation
   and sign-up screens, the Home ⋮ wordmark, Help's header, the overview's closing card) is filmed on a build with
   today's logo pack, the files the app itself uses (`brand/`; light screens use the navy word cut from
   `GigLine-wordmark.png`). The kit never keeps its own copy of a logo. When the logo changes, every lesson in
   `LOGO_LESSONS` is re-filmed. *Checked:* the kit stamps the logo pack into each cut (`tutorials/<id>.json` `logo`,
   `tutorial-logo.mjs`); unit test TS-LOGO fails on an old logo file anywhere the kit or a video reads from, a kit
   picture outside `brand/`, or a logo lesson filmed with another pack.
14. **No silence longer than 3.5 s, requested holds included (the bandleader, Dec 25, on the overview's long pauses:
   "you and your design team review the long pause parts and determine what is best").** The design team's decision:
   a hold the bandleader asked for ("lingers two seconds", "stays on screen") is kept at the length he asked for,
   counted from the end of the line (the kit's 0.8 s settle is part of it), never stacked on other waits. While a hold
   shows something to look at, that thing is ringed. A note or toast that comes up is spoken about while it's up, never
   waited out in silence. Mechanical waits (a picker, a screen change, a menu closing) are cut to what the eye needs.
   The closing hold on the last screen or the logo is at most 3 s after the last words. Nothing, the overview included,
   is exempt. *Checked:* unit test TS-QUIET (each lesson's captions and length; the lessons filmed before the rule are
   listed as pending until re-filmed).
15. **No talk about the walkthrough or the app's lessons; every line teaches a step or a result (request 477, the
   bandleader, Dec 27, on the Show me card "It moves on by itself. Tap Pause any time.": "some of the worst use of the
   English language I've ever seen… just play the thing").** A Show me card or lesson line never explains how the
   walkthrough or video works (that it moves on by itself, that you can pause it) and never points to other lessons as
   filler; the opening card says only what it will show (a hands-on one adds, once, that the member does each step). Every
   wording change goes past language reviewers (a radio-script editor, a UX writer and a plain-language musician) before
   it is filmed. *Checked:* unit test TS-NOMETA (every Show me card as the member sees it, and every lesson line).
   **Approved exceptions (Rich, Dec 27: "Keep"):** the overview's "See the Getting paid lessons to record a payment and
   clear what's owed.", sub-gig's "To add her fee, watch Split the gig pay." (reworded Dec 28 by the bandleader, rule 20)
   and stage-mode's line saying where to find the lesson again in Gig mode's three dots (Rich, Dec 28: "at least tell
   them where to find it"). He took out "Next: …" on Dec 31, not these. They stay in today's films. A new film adds no
   pointer to another lesson (HARD RULE 2) unless he says yes to it.

   **Team practice (Dec 29), before filming:** a fresh reviewer checks every new or changed script against the app's
   code, tap by tap (what does the screen really show after the last tap?), before its take. The film's copy of the app
   must first be brought up to date with the live app. The two reviews of the finished film still apply.

20. **Say it the way a person would.** Don't repeat a name in one sentence to avoid a pronoun ('Rosa will see Rosa's
   own pay'). Rosa is she/her (the bandleader, Dec 28). Keep her pronouns the same all through a film. Don't choose
   pronouns for the other characters: reword without a pronoun where possible. *Checked:* unit test TS-NAME2 (a name
   said twice in one line fails; lines filmed before Dec 28 are listed there until they're reworded and re-filmed).

Distilled from his notes on Videos 1–12 (REQUESTS-LOG items 18–60). The rules in TUT-RECUT.md still apply. This page is
the *judgment* behind them: read it before writing a script, and review every cut against it before it's sent.
16. **Photo, never picture (request 502, the bandleader, Dec 28: "Do not use the word picture").** In the voice, captions, titles and
    cards. The app's buttons say Add photo and Change photo.
17. **A filmed photo fills its frame (request 502).** No bars left and right, on the photo screen or on Home.
18. **Say what a button does in one full sentence (request 503).** Never a clipped list of button names, and never "offers more
    ways" without saying ways to do what. "Share offers more ways to send the invitation."
19. **Lyrics files are never "ChordPro files" (request 505).** Show a PDF or Word file, and say the app takes PDF, Word, plain text and
    spreadsheets. ChordPro is named last, if at all.

12. **The screen tells the truth (Rich, Dec 24: the chat lesson's message said load-in 5:30 while the gig card said
   6:00 PM the whole way through; "these are things that I shouldn't be having to point out").** Before any lesson is
   sent, a second independent reviewer watches it as a musician would and checks only what the screen says and shows:
   every time, date, count, name and status agrees with the narration and with every other screen in the lesson;
   nothing untrue or contradictory is on camera (a rotating line that doesn't fit the band, a "No gig yet" beside a gig,
   a count that doesn't match its list, a promised result that never happens); no test-looking or broken text. A known
   app problem that shows on camera is fixed in the app or kept out of the shot; "already logged" is never a reason to
   send. The timing review (rule 9) and this truth review both say "send", or the lesson isn't sent.
   **One source for shared facts (request 480, Dec 27):** song lengths and counts, gig times, setlist revision times,
   names, roles, instruments and emails come from lesson-band.mjs alone; a recorder or script never restates its own.
   Unit tests LF1–LF7 (lesson-facts.unit.test.mjs) fail when a script or recorder states a different value. They can't
   see facts that are only on screen, paraphrases ("about 45 minutes"), dates and weekdays, pay amounts, addresses,
   values a recorder builds in code, or the invented-titles mode: the truth review still checks those.

22. **Rethink before re-filming (request 585, the bandleader, Dec 31).** When the app has changed, no lesson is filmed again from its old
   script. First check the whole set against the app as it is now: is the lesson still needed, is it one job, is it under the right heading,
   and in the right order within it? Then write it new. *Not checked by a test:* the lineup review does it.
23. **Every lesson is open to everyone (request 596, the bandleader, Dec 31; first decided Dec 25).** No list, heading or closed row by role:
   a sub may start a band one day, and sees what the app is worth only by seeing it. The app writes who does the job under the title and above
   the play button, for example "Owners and admins do this. You're a sub in this band." A new film also says it once, where it matters.
   *To be checked by a test when Help changes:* the list is the same for an owner, an admin, a musician and a sub.

## The test: a first-time viewer is never lost

Watch the cut as a musician who has never seen the app. At every second you must be able to answer:
**Where am I? What just happened? Where do I look? Why am I doing this?** If any answer is "not sure", fix the script.

## 1. Say it the way a person would

- Open with one plain statement of what the lesson helps you do: "Message your bandmates right in the app, all
  together or one at a time." / "To help your bandleader pay you, add your payment preferences in the Pay tab." No
  "Want to…?" and no other question opener: the bandleader replaced them with plain statements of purpose
  (requests 143, 159, 160, 163). No "own", no stacked possessives, no app jargon ("role" → "make someone an admin").
- Don't read a list of fields or options aloud ("name, date, venue, set time…"), unless the button-row rule below requires it
  (menus: never, HARD RULE 1). Anything you do name, ring on screen while it's named.
- Introduce things the way you'd show a friend: "Let me show you the calendar key in GigLine's Calendar." Never a quiz
  ("Not sure what the marks mean?").
- Name things precisely, every time:
  - **Calendar**: always say which one: "GigLine's Calendar" or "your phone's calendar app" (request 477, Dec 27: never
    "native calendar"). Where the phone's apps are named, name them once, as a plain sentence, never in brackets:
    "That's the iPhone's Calendar app or Google Calendar." The kits lint this.
  - **Notices**: "On Sam's phone, a banner shows up on Home. Tap it." Never "Home says/shows". The kits lint this.
  - **Closing**: "Tap the X to close this screen." (Leave out "at the top right": the voice stumbles on it. Rich, Dec 14.) Saying where it goes is fine ("…to go back to the card"); "to finish", "to leave", "to be done" are wrong (the X closes the screen). The kit lints this (TK-CLOSEX).
  - **Button rows**: name every button in a row, in on-screen order, ringing each as it is named ("Copy link copies it…", "Text it opens…", "Share opens…").
  - **Versions**: "revision 1", "revision 2". Never "the one Pat sent".
  - **Song time**: "song length" for one song; "playing time" for a set.
  - **People**: by name, with no role asides; no he/she except Rosa, who is she/her, and never a name repeated in one sentence to avoid a pronoun (HARD RULE 20).

## 2. Show it, ring it, hold it

- Whatever the line names is ringed **while it's said**, and stays on screen until the line ends.
- Typed or picked values and before → after changes get a ring and ~1.5–2 s hold (e.g. "load-in 6:00 → 5:30").
- Popups, green notes and toasts: speak about them while they're up, ring them, and assert they're still visible at the
  line's end. Never talk about something already gone; never let one flash by unexplained.
- Before Send / Save / Publish: ring the preview and say what changed and who gets it.

## 3. Walk menus the same way every time

See HARD RULE 1: "To share this rehearsal, tap the three dots." → (the menu stays open a moment, nothing said about it)
→ "From the menu, tap Share rehearsal." Never list or ring the options, and never say the retired menu line (request 477).

## 4. When there are choices, say so, then pick one

- Two routes to the same place: "Let me show you two ways to open a gig from GigLine's Calendar. One is the Next gig
  shortcut. The other is to tap its date." Ring both, tap one, then "Either way, you land here: the gig's details."
- Defaults the viewer can change: say the default and show changing it (e.g. who gets a notice: everyone's ticked;
  untick someone, and the count changes).

## 5. No jumps

- Every change of phone, person or time is announced: "On Sam's phone…", "Back on Pat's phone…", "Say the show moves
  to 8:30…". Something that changes off camera is said before its result is shown.
- If the app gives an instruction on screen (e.g. "delete the old entry if your calendar shows both"), the narration
  says it too.
- Every claim is shown. If a step can't be filmed (e.g. inside the iPhone's own Calendar app), say exactly where the
  viewer does it, and tell the coordinator, so it can be raised with the bandleader.

## 6. Pace

- One tap per line. Enough time to read what's on screen; no rushing off a result.
- Cut anything not shown and not needed for this lesson's job; teach it in its own lesson instead.

## Before any cut leaves your hands

1. Run the lints (banned words, calendar qualifier, caption lines, 15 words).
2. Make a contact sheet and watch the cut once with the captions on, as a first-time viewer.
3. List every moment where you'd ask what, where or why, and fix them. Report that list with the cut.

- **Button rows:** when a lesson narrates a row or list of buttons or options, name every one, in on-screen order (left to right, top to bottom), ringing each as it is named. Never skip one, and say what each does. (Rich, request 65.)
- **Closing a screen:** say "Tap the X to close this screen." or name where it returns ("…to go back to the card"). Never "to finish" or "to leave". (Rich, request 67.)
- **No phone-switch splash:** the top badge alone says whose phone it is. (Rich, request 66.)
- **Menus (⋮):** HARD RULE 1 (above). Never list or ring the options; no menu line.

## 7. Rich's notes from Videos 29–38, applied to every remaining lesson

- **If you mention it, show it and ring it.** Social pages, a tab, a header total, a menu item: ring it on screen while it's named. Never name something the viewer can't see. (Requests 111, 108.)
- **Show how you got there.** Never land on a screen without the taps that reach it. Name the route, and the other route if there is one, such as the Next gig shortcut or the calendar date. (Request 113.)
- **Introduce each tab from Home.** Ring the tab, say what it's for, tap it, then show the page. (Requests 116, 120.)
- **Say the purpose before the tap.** "To remove Jo, tap the three dots next to Jo's name." Never "to see options" or "tap a song to check it". Say "To review the song's details, tap the song." (Requests 100–103, 109.)
- **Explain what the screen is telling you before acting on it.** For example, the "Find missing details" header means something is missing, such as lyrics, tempo or a link, and the app can fill it in. (Request 105.)
- **Plain words that match the screen.** Say "check mark", not tick or untick. Say "tempo in beats per minute", not "BPM" read aloud. Say "your social media pages", not "socials". Say "Next gig shortcut … now reads Tonight", not a vague "tap Tonight". (Requests 97, 106, 111.)
- **Say what didn't happen too.** "Any song details that weren't found would be listed here. In our example, everything was found." (Request 107.)
- **Demonstrate the fallback.** If a line says "type it in yourself", show an empty box, ring it, and fill it on camera. Use Tap tempo where it fits. (Requests 110, 122.)
- **For band-wide results, say everyone gets it, then show one bandmate.** "Everyone in the band gets it. Here it is on Pat's phone." (Request 96.)
- **Be precise about what others see.** "Bandmates can't see the details, just that you're busy and may not be free that day." (Request 114.)
- **Smooth, unhurried sentences.** If a line crams in three ideas, split it or reword it. Read every line aloud at the narration's pace before filming. (Request 115.)
- **Mistake and recovery stories end cleanly.** Say what went wrong, show the fix, then say how to do it right, in this lesson. (Request 104; it no longer points to another lesson, HARD RULE 2, Dec 31.)
- **Real-world conditions in real words.** "If the venue's Wi-Fi or phone signal is weak or down, this screen still shows everything your phone last loaded." Show it on camera. (Request 121.)
- **Open with what the lesson is for and close on its result.** The overview opens by saying what the app is. Every lesson ends naturally, and no lesson, the overview included, names another one (HARD RULE 2, Dec 31). (Requests 117–118.)
- **Flow.** Each line follows from the last one: no jumps of place, person or topic without a bridge sentence.

## 8. Pronunciation
Kokoro guesses whether a word is a noun or a verb. In our lessons "record" is always the verb: re-CORD, as in "record a payment" or "it's recorded".

tools/tutorials/narrate.py applies its PRONOUNCE table automatically. It swaps only the narration's phonemes, so the captions keep the plain word. A line where the word really is a noun ("a record of it") sets `"pron": false`.

To fix another word:
1. Add a row to the table: word regex, wrong phonemes, right phonemes.
2. Narrate the line.
3. Check it by ear and in pronunciations.json.

(Request 166.)

**Avoid "live" as a verb; reword instead.** Kokoro reads "live" and "lives" as the adjective (rhymes with "five"), so "All the gig's details live here" came out wrong. Say "This page has all the gig's details." The kit's script check refuses "live" and "lives" (tutorial-kit.mjs BANNED). Other words the voice could misread were checked by their phonemes on Dec 14 ("read", "close", "minute", "bass"; "lead" and "wind" aren't used), and every current line reads them correctly. A new line with one of them gets the same check: phonemize it, or listen. (Request 174.)
