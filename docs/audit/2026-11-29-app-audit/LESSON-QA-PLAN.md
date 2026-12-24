# Lesson QA plan: every check, every lesson, before it reaches the bandleader

Written Dec 24 after the bandleader caught, himself, a chat lesson whose message said load-in 5:30 while the gig card
said 6:00 PM the whole way through, and asked why lessons weren't being compared with the redesigned screens. Until
now the review checked the camera (rings, taps, jumps, words). It did not check the story, the facts or the app.
This plan is the whole list. A lesson is sent only when every gate below is "pass", and the report to the
bandleader lists each gate's result.

## Gate A: Is it the current app? (staleness)
1. **Every screen matches the current build.** Side-by-side of each screen in the video against the same screen in
   the current app (dark theme, same phone size). Any redesigned layout, label, icon, menu, header, pill or colour
   that differs is a re-film.
2. **Every approved redesign is reflected.** For each [x] redesign in CHECKLIST.md dated after the lesson was filmed,
   the lesson is checked against it.
3. **Every step still works.** The lesson's test passes in plain mode on today's build; a label it taps still exists
   with the same words.
4. **Triggered re-check.** Any app commit that touches a screen a lesson shows marks that lesson "to re-check"
   (lesson-to-screen map kept in the kit), so drift is caught when the app changes, not when the bandleader watches.

## Gate B: Does the screen tell the truth? (content)
5. **Facts agree everywhere.** Times, dates, days, venues, counts, names, roles, instruments and prices agree
   between narration, typed text and every card on every phone, from first frame to last. (The 5:30 / 6:00 PM miss.)
6. **Promises happen.** When a line says a feature does something ("Update gig appears, to change the gig"), either
   it is used and the result is shown, or the line doesn't promise it.
7. **Nothing untrue in the background.** Rotating lines, empty states, badges, counts and reminders fit the band
   shown (no "setlist is ready" without one, no red 1 with nothing behind it, no "No gig" beside a gig).
8. **Cause and effect across phones.** What one person changes is what the other person sees, with the same words.
9. **No test-looking or broken text.** No ids, emails, "test", undefined, NaN, raw HTML, broken images, spinners,
   "Loading…", cut-off or overlapping text, error toasts that aren't the lesson.
10. **Believable fictional band.** Same people, roles, band name and gig across all lessons; dates in the right
    year; an "upcoming" gig is in the future.

## Gate C: Is it consistent with the other lessons?
11. Same feature, same words and same path in every lesson (a button isn't named one way in one lesson and
    another way elsewhere).
12. Same cast and same band facts as the overview and the neighbouring lessons.
13. Endings point to the right next lesson in Help order; the Help card's title, length and poster match the video.

## Gate D: Is the craft right? (existing hard rules)
14. TUTORIAL-STYLE hard rules 1–11: menu line once, ≤15 words, say it = show it, rings up ≥1 s before a short tap
    that lands by words-end + ~0.15 s, no jumps, no long silences, under 20 MB, shown inline.
15. Light-theme spot check of the screens shown, and readability of every word at phone size.

## Gate E: Would a paying bandleader be proud of it?
16. A musician-eyes watch, start to finish, at normal speed, with sound: is anything confusing, silly, slow,
    embarrassing or less polished than the live app?
17. Does it teach the task the way a real band would do it, from their own starting point, and end where the
    bandmates see the result?

## Gate F: Does it work where the band watches it? (added Dec 24, second pass)
18. **Live vs branch.** A lesson never reaches the band's live Help before the app features it shows are live; a
    lesson filmed on staging work is held until that work is published, and re-checked against live after.
19. **Sound and captions.** Narration pronounced right (band, venue and app names), even volume, no clipped words;
    captions match the spoken words exactly and appear in time.
20. **Plays on real phones.** Opens and plays from Help on iPhone Safari and Android Chrome, captions toggle, poster
    and title correct, sensible on a slow connection.
21. **Who can do it.** Leader-only steps are said to be leader-only; a member following the lesson isn't sent to a
    button they don't have.
22. **Other phone sizes and light theme.** The steps still read right on a smaller phone and in light theme (same
    labels, nothing the lesson relies on hidden below the fold).
23. **Coverage.** Help has no lesson for a removed or renamed feature, and the list of core tasks with no lesson
    is kept current.
24. **Starting point.** Each lesson works from what a viewer of the lessons before it would have, or says what's
    needed first.
25. **Privacy.** No real member names, emails, numbers or photos anywhere on screen.

## What this plan can't promise
No checklist catches everything. Each time the bandleader finds something no gate covered, the gate list gets a new
item and a check, the same day, and every lesson already sent is re-checked for it.

## Who checks what
- Gates A, B, C and E: an independent reviewer who did not build the lesson, watching every 0.5 s and every
  caption boundary, with side-by-side frames against the current app.
- Gate D: the existing frame review.
- Automated where possible: test assertions that the facts on each phone match the script (for example, Sam's
  gig card load-in equals the time in Pat's message), the staleness map in item 4, and the kit lint.

## Catching up (Dec 24)
- Every lesson already in Help goes through Gates A, B and C now: content audit and staleness audit running.
- Results come to the bandleader as one list per lesson with pictures, worst first, and a re-film order.
- Re-filmed lessons go through all five gates before sending.
