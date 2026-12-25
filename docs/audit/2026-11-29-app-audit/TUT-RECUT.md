# Tutorial recut (TUT-RECUT, Dec 12)

The bandleader's notes on the videos: parts of each are good, but there is **duplication**, some **need to be broken out**,
and **every video should lead to the next one**. `workspace-proof/test/tutorial-scripts.unit.test.mjs` measured it on the
21 recorded videos: none names the next lesson (TS1), and six runs of taps are taught twice (TS2). The script reading
behind this plan is in the line numbers below (`samples/tutorials/<name>/script.json`).

## Rules for every recut video

1. **One job per video.** It starts where that job starts and ends on the result on screen.
2. **Each job is taught once.** Another video that needs it says so in one line and moves on ("Invite them like any musician."), it doesn't repeat the taps.
3. **The last line is `Next: <title of the next lesson in Help>.`** The final video says "That's every lesson. Help is always in the three dots on Home." It's spoken over the result screen, not a black card (TS1 checks the words against Help's order).
4. **Template 2**, with captions under the phone rather than burned in, and one spoken line per tap held 1.7 s before and 1.9 s after (`tutorial-kit.mjs` already enforces this). Every older "burned" video moves to it.
5. **Voice two (Kokoro `af_bella`)** for every recut video, so all of Help speaks with one voice.
6. **Say what's on screen in everyday words.** The close button is "the X at the top right", never "the cross" (the bandleader, Dec 12; template 2 now refuses "cross" and TS3 checks every script and Show me step). Chat is "text".
7. **Every Home that's filmed shows the band's logo and photo.** The bandleader saw a "weird looking screen" with no logo or photo in the gig and rehearsal footage. Before any Home is filmed, the recorder checks that both phones show the logo and the band photo. Only Create your band, which starts from an empty band, is allowed a bare Home.
8. **Keep what worked.** Reuse the same band (Harbor Street Band: Pat, Sam, Ed, Rosa), the same songs and the same lines wherever the job didn't change.
9. **Every phone on camera is labelled with role and name** (the bandleader, Dec 12: "when you say Pat … I forget who Pat is, so I don't know if I'm looking at an admin screen or a member screen"). The badges are ADMIN · Pat, MEMBER 1 · Sam, MEMBER 2 · Ed, MEMBER 3 · Jo, MEMBER 4 · Dana, SUB 1 · Rosa, and SUB 2 for a second sub (`CAST` in `tutorial-kit.mjs`). Everyone in the cast, Rosa included, has one of the bandleader's profile photos (`samples/tutorials/overview/art/*-portrait.jpg`), which each one adds on their own phone through Mates ⋮ → My profile photo (`myPhoto`), so their faces show on Mates and in Chat.
10. **Every video starts on Home** (the bandleader, Dec 12: "Home is where people land when they open the app, it's home base"). The first shot is Home with the band's logo and photo; the first line asks the question ("Want to add a new song to the band?"); the second line is the tab tap ("Tap Songs."); then the lesson. (Dec 13: the two lessons that started before there was a Home, Got an invite? and Create your band, are retired: Help is only opened inside a band.)

## The new list (Help order; ☝ = has a Show me walkthrough too)

| # | Lesson id | Title | Who | Made from |
|---|---|---|---|---|
| — | overview | Watch the overview | Everyone | keep; last line becomes "Next: Add your profile photo." |
| **Start here** |
| ~~1~~ | ~~invited~~ | ~~Got an invite? Join your band~~ | — | **retired Dec 13** (Rich: whoever opens Help has already used their link). The bandmate's side of joining is now shown inside Invite your musicians. |
| 2 | profile-photo ☝ | Add your profile photo | Everyone | photos-images 14–17 (new short video) |
| ~~3~~ | ~~start-band~~ | ~~Create your band~~ | — | **retired Dec 13**: Help is opened inside a band, so its viewer already made one; starting another band is in second-band. |
| 4 | invite | Invite your musicians | Bandleader | create-band 11–15; **the only place invites are taught**; the first bandleader lesson: opens on the just-made band's Home, then the bandmate's phone with the link (invitation → account → Join band → Home), then the new bandmate on Mates and the link-not-working tip |
| **Set up your band** |
| 5 | band-look | Make it your band: logo and band photo | Bandleader | band-look, all; **the only place logo and photo are taught** |
| 6 | change-role | Change someone's role | Bandleader | split from roles (request 141, Dec 13): Home → Mates → Ed's ⋮ → Change role → Admin; Ed's phone says Admin. The old id `roles` opens this one |
| 6a | remove-member | Remove someone from the band | Bandleader | split from roles: Home → Mates → Jo's ⋮ → Remove from band → Remove; Jo's past text stays in Band Chat, marked "(left the band)" |
| 6b | cancel-invite | Cancel a pending invitation | Bandleader | split from roles; new story (request 172, Dec 13): plans change after Lee Park was invited, so Pat cancels the invite link before it's used; Home → Mates → Mates ⋮ → Invite a musician → Cancel invitation; Lee Park's phone shows the link canceled. A link sent to the wrong person is cancelled and remade in Invite your musicians. **Screen changed Dec 25 (INVITE-FOLLOWUP):** a pending row now puts its actions on a line under it: Send again · Cancel invitation (and Stop reminding me once it's 3 days old). The narration still matches; the filmed row shows only Cancel invitation beside it, so re-film at the next recut |
| 7 | contacts | Band contacts | Everyone | contacts, all |
| 7a | second-band ☝ | Start or join a second band, and switch between them | Everyone | new: from Home ⋮ start a second band (or open a second invite), then the band switcher; the wording about a second band that the bandleader asked for goes here, not in Create your band |
| **Songs** |
| 8 | propose-song ☝ | Suggest a song | Everyone | propose-song, all |
| 9 | add-song | Add a song with its recording and lyrics | Bandleader | find-recording 1–8 |
| 10 | import-songs | Import your song list | Bandleader | import-songs 1–10 |
| 11 | fill-details ☝ | Fill in missing details | Bandleader | find-recording 9–16 + import-songs 11–20, **one video** |
| **Setlists** |
| 12 | build-setlist ☝ | Build a timed setlist | Bandleader | build-setlist 1–19 |
| 13 | publish-setlist | Send the setlist to the band | Bandleader | share-setlist 1–9 |
| 14 | republish-setlist | Change the order and send it again | Bandleader | share-setlist 10–24 (+ build-setlist 20–21) |
| 15 | stage-setlist | Stage setlist and other ways to share (title matches the app's Stage setlist, Dec 14) | Bandleader | share-setlist 26–35 |
| **Rehearsals** |
| 16 | phone-calendar ☝ | Your band's calendar | Everyone | Dec 13 (Rich, request 62 re-made): a tour of the band app's Calendar, first in viewing order and first in Help's Calendar and Rehearsals groups (id kept for links). The key (Gig, Rehearsal, Blackout, Personal; Custom, Holiday, Birthday in one line), a gig (time, place, setlist), a rehearsal, a personal event and a blackout date on the month; ends on one line ringing the Calendar ⋮ for the phone's native calendar, not opened. No native-calendar demo. phone-schedule dropped. |
| 17 | propose-rehearsal ☝ | Find a rehearsal date everyone can make | Everyone | propose-rehearsal, all |
| 17a | share-rehearsal | Share a rehearsal | Everyone | Dec 13 (Rich): re-made live; band chat, a bandmate, text or email. No native-calendar demo (the calendar-file buttons aren't taught). |
| **Gigs** |
| 18 | book-gig ☝ | Book a gig | Bandleader | book-gig 1–4 |
| 19 | change-gig | Change or cancel a gig | Bandleader | book-gig 5–15 |
| 20 | sub-gig | Bring in a sub for a gig | Bandleader | sub-gig 7–12, starting with Rosa joined; the pay part becomes one line pointing at Split gig pay |
| 21 | flyer | Make and share a gig flyer | Bandleader | gig-flyer, all, + photos-images 21–23 (start from your own photo) |
| 22 | gig-day ☝ | It's gig day: what do I open? | Everyone | gig-day, all |
| **Talk to the band** |
| 23 | chat ☝ | Text the band, or one bandmate | Everyone | chat 1–21 (announcements leave) |
| 24 | announcement | Post an announcement | Bandleader | announcement, all |
| **Getting paid** |
| 25 | pay | Split the gig pay | Bandleader | pay 1–15 (+ sub-gig's flat-amount lines 18–19) |
| 26 | pay-me ☝ | How to pay me | Everyone | pay 16–21 |
| 27 | settle-up | Mark people paid, or report a mistake | Everyone | settle-up, all; **the only place settling up is taught** (pay 22–27 go) |

**Sharing** is taught inside the lesson for each thing you share, not in a separate share video, so it's never taught twice:
- setlist: Stage setlist and other ways to share (15)
- flyer: 21
- rehearsal to the band, a bandmate, text or email: 17a
- the phone's native calendar: pointed at once, in 16 (not demonstrated)
- invite link: 4
- song suggestion to the band: 8

The following go away: photos-images (split into 2, 5 and 21), members-roles (split into 4 and 6), share-setlist (split into 13–15), find-recording (split into 9 and 11). share-rehearsal stays, re-made as 17a (Share a rehearsal, Dec 13).
The lessons that are walkthroughs only (alerts, quick-start, unavailable, switch-bands, feedback) stay in their groups with **Show me** and no video.

## Proof

- TS1 and TS2 run strict (`OOT_TUT_RECUT_STRICT=1`, then the default) once every video above is recorded.
- HELP1 plays each video's last few seconds and checks the end panel's **▶ Next** names the same lesson the voice just named.
- A musician account and a bandleader account each walk Help from the top. Every lesson they're shown either plays or starts its Show me.

## Tools (the bandleader asked whether there's a better platform, and whether this team can do it)

- **Paid screen-guide makers** (Scribe, Guidde, Loom, Tango and similar) record a person clicking through. They charge monthly for team use, which the bandleader ruled out (Dec 12), and their videos go stale just like ours.
- **What we use** costs nothing and stays current. The app is recorded by its own tests, so a video is re-made with one command when a screen changes. The voice is Kokoro, which is free and runs locally. The "Show me" walkthroughs run on the real screen, so they can't go out of date.
- **The honest limit** is judgement on pacing and taste. The reviewers here are AI, so the bandleader's notes are the final check on each recut, and every note becomes a rule above with a test behind it.
- **Pictures:** the band art (logo and stage photo) is the bandleader's own, from Dec 11. Making new photo-real art would need an image generator, not this tool.

11. **Up next in gold** *(Dec 12)*: the closing "Next: …" line is also shown on screen, in a gold box ("UP NEXT" over the lesson title), from when it's said to the end (tutorial-kit.mjs cut2, UP-NEXT). Every lesson is re-cut with it.
12. **Coming back from YouTube or Maps** *(Dec 12)*: never "Back brings you right here". Say "When you're done listening, go back to the band app; you're right where you left off."
13. **Suggestion wording** *(Dec 12)*: "suggestion", never "pick"; "After the vote, the bandleader decides", never "Bandleaders decide"; explain voting: everyone can vote, anyone who hasn't sees it on Home until they do. The full log is REQUESTS-LOG.md.
14. **Whose phone** *(Dec 12; Dec 13)*: the badge at the top says whose phone it is on every section (BADGE-EVERYWHERE). There is no big banner at a phone change any more (Rich, Dec 13: the badge already says it); the kit checks that nothing covers the middle of the screen at a phone change (NO-SPLASH). The line said there names whose phone it is, e.g. "Back on your phone, …" or "Here's what your new bandmate, Sam, sees …".
15. **No zooming** *(Dec 12)*: the picture is never zoomed in; the whole phone stays in view (the kit ignores zooms).
16. **Highlight what's named** *(Dec 12)*: when a line names things on screen ("its recording, BPM and length, all filled in"), ring each one in turn, in the order said, at least 1.8 s each (`R.showEach`). Never name something on screen without pointing at it.
17. **Numbered** *(Dec 12)*: every video is sent and reported as "Video N · Title", N being its number in the table above (fixed; never renumbered).

18. **The opening line rings what it talks about.** On Home, the first question names the button the viewer will tap ("Want to see your gig info? From Home, tap the Next gig button.") and that button is ringed before the tap. Prefer the Home button that leads there (Next gig, Next rehearsal, Needs you) over a bottom tab when one exists. (Rich, Dec 12, on the stage-view video.)
18a. **Amended (Rich, Dec 12):** no "tonight"/situational openers that may not apply ("Playing tonight?"). Ask a plain "Want to…?" about the task, then ring and tap the tab or button. Use a Home button only where it truly leads to the task; otherwise the bottom tab is right.

- chat-search: possible short lesson (Chat ⋮ → Search chats), not filmed
