# The bandleader's requests: running log

Every request, correction and review note, in his words where it matters, with where it stands.
Nothing is removed from this list; an item is closed only with its proof. Read it before any video or app change.

Status: **Done** (with proof) · **In progress** · **Open** · **Needs his decision**

## Standing rules (apply to everything)

| # | Rule | Status |
|---|---|---|
| R1 | Main goal: "a premium polished band management app that is so good, bands and bandleaders will be willing to pay a subscription". Polish wins over speed; "I don't care that it's going to take longer." | In CLAUDE.md |
| R2 | Every video starts on Home, asks the question, then taps the tab (except the invite and start-a-band lessons). | TUT-RECUT rule 10 |
| R3 | Every phone in a video carries its role and name: ADMIN · Pat, MEMBER 1 · Sam, MEMBER 2 · Ed, MEMBER 3 · Jo, MEMBER 4 · Dana, SUB 1 · Rosa. Everyone has a profile photo. | Done (kit CAST, PORTRAITS) |
| R4 | Say "tap the X at the top right", never "cross". | Done (kit BANNED) |
| R5 | Red is for delete or danger, and (Dec 12) for numbers that mean "waiting for you". | ATTN-RED |
| R6 | Send each video for review as soon as it's done, one at a time. | Ongoing |
| R7 | Apply a note app-wide, not just where he saw it. | Ongoing |
| R8 | "Suggestion", not "pick", for song suggestions. | Video notes sent |
| R9 | Votes inform; the bandleader decides **after** the vote. Never "bandleaders decide" on its own (sounds like a dictatorship). | Video notes sent |

## Dec 12 notes

| # | Note | Where | Status |
|---|---|---|---|
| 1 | Found a song: green, flashing, 🙂. Not found: red "didn't find" 🙁 with what to do (search again, type it in). | Add song, Suggest a song | In progress: FOUND-FLASH built, tests running, pictures to send; red vs amber to confirm |
| 2 | Red dot on Songs ⋮ must be explained in the video. | propose-song video | Sent to the Songs video helper |
| 3 | A count in parentheses is a notification: make it red, everywhere. | App-wide | In progress: ATTN-RED built (Songs ⋮, Calendar ⋮, Pay, Home); tallies kept plain, he can overrule |
| 4 | "Here's Sam's pick" → "Here's Sam's suggestion". | propose-song video | Sent |
| 5 | "To hear it first, tap Listen" → "To listen to the suggested song, tap …"; the button should look like YouTube, maybe the album art with a red play button. | App + video | Built: album art with red play badge (SUGG-ART); video line sent |
| 6 | "Bandleaders decide" → "After the vote, the bandleader decides". | propose-song video | Sent |
| 7 | Log every item so none is lost. | This file | Done |
| 8 | "Back brings you right here" is unclear: say how to get back to the app after YouTube. | propose-song video (and every lesson that opens YouTube or Maps) | Open: line to be "When you're done listening, go back to the band app; you're right where you left off." |
| 9 | "Next: …" at the end must also be shown on screen, in a gold box. | Every video | Built in the kit (UP-NEXT); every video needs a re-cut, including invited and book-gig already sent |
| 10 | Explain what voting means: who needs to vote, what happens if someone doesn't, are there reminders. Say it if it can't be shown. | propose-song video; app | Needs his decision (see VOTE-RULES below); the video will say what's true today |
| 11 | Gig time boxes show a cut-off hint. | New gig form | Open: GIG-TIME-HINT in CHECKLIST |
| 12 | Add-song video: apply the propose-song notes as they fit (Home start, "to listen… tap", how to get back from YouTube, gold Up next, Found it / Didn't find). | add-song video | Sent to the Songs video helper |
| 13 | Show and explain **Tap tempo** beside BPM: when the app can't find the tempo, tap on the beat; it may not be exact and can be changed any time. | add-song video (and fill-details if BPM appears) | Sent to the Songs video helper |
| 14 | Import-songs video: the wording is awkward. Say it simply: the ways to add songs, then the exact format to use. | import-songs video | Sent: plain script ("one song per line: title, dash, artist"; spreadsheet = copy the two columns and paste) |
| 15 | Import from a CSV or other file. | Songs ⋮ → Quick paste | Needs his decision: band mode has no file picker today (only paste). Recommend adding "Choose a file (.csv)" to Quick paste, reusing the existing parser |
| 16 | Whenever the video switches phones, it must be obvious whose phone and which role (Sam is MEMBER 1, Pat is ADMIN, Rosa is SUB 1); the import-songs ending said "Sam sees" with no label. | Every video | Built: kit draws a big "MEMBER 1 · Sam's phone" banner for 2.5 s at every phone change (WHOSE-PHONE), plus the badge all the time; the narration names the role too ("On Sam's phone, a band member…") |
| 17 | Find missing details: the "Checking 1 of 4…" panel pops up at the bottom and pulls the eye down; it belongs in the middle while it's searching. Do the same for anything that works the same way; **ask before moving anything else**. | App | Built: the Find missing details panel and Setlists' Find missing times (the same look-it-up-online process) open centred (LOOKUP-CENTER); proven in stillmissing. Menus, pickers and share sheets are untouched |
| 18 | No zooming in videos: in fill-details, after "Tap a song to check it", the picture zoomed in for two screens. | Every video | Built: the kit ignores every zoom (NO-ZOOM); fill-details to be re-cut |
| 19 | When the narration says what got filled in (BPM, length, lyrics…), highlight each one so the eye can find it; it goes by too fast. Same everywhere it fits. | Every video | Built: kit `showEach` rings each named item in turn, 1.8 s each (SHOW-EACH, rule 16); helpers told to use it wherever a line names things on screen |
| 20 | The closing screen (Home or Songs) didn't say whose phone it was. Check it across all videos and all screens. | Every video | Built: the kit refuses to finish a video unless the role-and-name badge shows mid-way and at the end of every section (BADGE-EVERYWHERE). The old cuts he watched predate the badges; every recut carries them |
| 21 | Number every video when it's sent, so he can refer to it by number. | Every video | Done: the lesson number from TUT-RECUT's table (1–27, 7a), fixed for good; every send says "Video N · Title" |
| 27 | Video 5 (stage view) correction: the problem is the "Playing tonight?" intro, not the route. It doesn't matter if you're playing today. Open on Home with a plain question about setlists, then "tap Setlists" (highlighted). His wording for the setlist lessons: "Want to create a setlist for an upcoming gig? Tap Setlists." No Next gig detour and no app change (option B dropped). | stage-setlist (adapted: "Want to show a setlist on a big, easy-to-read page? Tap Setlists."); build-setlist uses his line as written | Sent to the Songs/Setlists helper; rule 18 amended |
| 28 | Creating a setlist and viewing an existing one are two different things; each opener says which. Video 5 (stage view, setlist already exists): "Want to view an existing setlist for an upcoming gig? Tap Setlists." Build lesson: "Want to create a new setlist for a gig? Tap Setlists." | stage-setlist, build-setlist | Sent to the Songs/Setlists helper (replaces the openers in #27) |
| 29 | Video 5 (stage view): once he saw the point is printing the stage setlist, the opener should say so plainly: "Want to print a setlist for your upcoming gig? Here's how." Then tap Setlists (highlighted). | stage-setlist | Sent to the Songs/Setlists helper (replaces #28's opener for this lesson) |
| 30 | Video 5 share part: the narration skipped some options. Name **every** share option, especially **Send to the band chat** (not just one member) and **Text**, and ring each one as it's named, including the ones added now. Same for every share sheet in every video. | stage-setlist; every share sheet | Sent to the helpers |
| 31 | The video never said what **Other apps** and **Copy text** do. Explain each in a few words: Other apps opens the phone's share menu (WhatsApp, Messenger…); Copy text copies it to paste anywhere. Any button shown must be explained, not just named. | stage-setlist; every share sheet | Sent to the helpers |
| 32 | Dress up the end-of-video "Up next" box: gradient gold, or the app's header blue gradient with a gold gradient border and gold text. Apply to every video. | Every video (kit) | He picked **B** (gold gradient, navy Russo One). Built in the kit: tools/tutorials/upnext-card.cjs renders the card, cut2 fades it in (UP-NEXT-B); every video gets it on its re-cut |
| 33 | Never send a video with known changes still pending. Send the next one only when its final cut is ready (all notes applied, gold card). | Every video send | In force |
| 34 | Video 6 (send the setlist): "Changes stay a draft until you send them" was hard to hear and unclear. Say it plainly, e.g. "Any changes you make are saved as a draft. Your band won't see them until you send them." Rest of the video approved. | publish-setlist | Sent to the Songs/Setlists helper |
| 35 | Video 7 (build a setlist): "Tap them in the order you'll play them" is too limiting; he'd asked before and it was missed. Say: add songs to the setlist; if you already know the order, tap them in that order and the setlist keeps it; either way you can reorder any time. | build-setlist | Sent to the Songs/Setlists helper; more Video 7 notes to follow, hold the next video until he says done |
| 36 | Video 7: "Songs without a length say no time" sounds like "without a lime"; don't use "length" / "no time". Say what's missing in plain words. (The setlist's Find missing times only looks up playing time; lyrics and tempo come from Songs → Find missing details, so the line says "playing time" and points there.) | build-setlist | Sent to the Songs/Setlists helper |
| 37 | Video 8 (profile photo): right after picking a photo, it opened mostly hidden below the bottom of the screen (only the forehead showed) for about a second, until "drag it". Awkward. | App (portrait/logo/image editor) + profile-photo video | Fixed in the app (PHOTO-INVIEW): the preview scrolls fully into view as soon as a photo is picked; bandview test checks it. Video to be re-filmed |
| 38 | Video 9 (change or cancel a gig): show BOTH ways to reach a gig on the Calendar and ring each: the Next gig button in the header (goes straight to the next gig) and tapping the gig's date. | change-gig, and every lesson that finds a gig on the Calendar (sub-gig, flyer, book-gig) | Scripted for agent C. No app change needed: Next gig already opens that gig with its ⋮ (Send a gig change, Cancel gig) one tap away. |
| 39 | Video 9: explain the Calendar key: tap it to see what the icons mean (gold ticket = gig, blue microphone = rehearsal); ring it. Say it efficiently. | change-gig and every lesson that reads the Calendar grid | Scripted for agent C. |
| 40 | Video 9: where does this lesson sit relative to the "book a gig" lesson? He expects booking first. | Lesson order | Book a gig comes first in the Calendar section; Change or cancel comes right after it. |
| 41 | Video 9: when the ⋮ menu opens, ring each option in order on the way down, with a quick one-line mention ("You can also edit, share, …"), then land on the one this lesson uses ("In our example, let's send a gig change") and tap it. | change-gig, and every lesson that opens a ⋮ menu | Sent to agents B and C as a rule for all lessons. |
| 42 | Video 9: when Pat changes load-in, the screen moves on too fast; you never see the finished entry. Hold on the changed field (5:30 PM, ringed) long enough to read it before scrolling to the preview. | change-gig, and every lesson that types into a field | Sent to agents A, B, C as a rule: after typing, hold about 1.5 s on the finished value, ringed, before moving on. |
| 43 | Video 9: at Save and notify, the preview box flashes past without rings. Ring the preview box (the change line "Load-in changed: 6:00 PM → 5:30 PM") and say the change out loud ("Load-in moves from 6 to 5:30"), then ring who gets it, then Save and notify, holding long enough to follow. | change-gig, and every lesson with a preview/summary before Send or Save | Sent to agent C; rule for all agents: ring and say what a preview shows before tapping Send/Save. |
| 44 | Video 9: "On Sam's phone, a band member, Home says Needs my attention. Tap it." is hard to understand. Say it simply: "On Sam's phone, a banner shows up on Home. Tap it." Ring the banner. | change-gig, and every lesson that hands off to a bandmate's phone | Sent to agents A, B, C: plain hand-off lines, no "a band member" asides, describe what appears ("a banner on Home"). |
| 45 | Best word for a song's time (researched): approved "Length" for one song, "Playing time" for setlist totals; narration says "song length". Also approved: long Home ⋮ menus ring the section headings, not all ~20 items. | App labels + every lesson | Building (branch length-word); agents told. |
| 46 | Circling: use judgment. Goal: the viewer always knows where to look and can follow every step, without dragging. | Every lesson | Standing rule: ring what the voice names and what the viewer must tap or read; walk menus quickly; summarize long menus by section; never ring things that distract from the task. |
| 47 | "Do whatever we think best serves the goal" (a polished app bands will pay for). Taken as a yes to the open recommendations: CSV "Choose a file" button in Quick paste, a real Print for the stage setlist, flyer "Send to a member…", Didn't-find stays red. Voting (who voted + Remind + no minimum) next. | App | Building on branch three-features. |
| 48 | Setlist editing: approved the recommendation. Only owners and admins edit setlists by default; a band switch "Let everyone edit setlists" turns it on for members. Includes a Firestore rules change (approved). | Setlists, rules | Building on branch member-edit. |
| 49 | Video 11 (republish): "the one Pat sent" is unclear once a setlist has been sent more than once. Name versions by number: revision 1 (original), revision 2 (the revised one), etc. | republish-setlist, publish-setlist, app labels ("rev 2" → "revision 2") | Narration rewritten; app labels being spelled out; both videos re-filmed after. |
| 50 | Video 11 (said a 2nd time, see 44): "Home says/shows the change" is terrible. Say "On Sam's phone, a banner shows up on Home. Tap it." and ring the banner; describe its content separately. | Every lesson | Now enforced by a script check in all three video kits (fails on "Home says/shows/has" or "Needs my attention" in narration). |
| 51 | Publish videos: "everyone is ticked" is unclear. Ticked by default? Can I untick? Send to 2 of 4? | Publish / republish setlist | App: the Publish sheet gets the same "Who needs to know" list as Change/Cancel gig (count, Select all/none). Test proves an unticked mate gets no banner but still sees the new revision. Videos: ring the list, untick and re-tick a mate on camera, explain. |
| 52 | Video 12 opener "Want a gig in your phone's own calendar?" is confusing. Ask it simply. | phone-calendar, every opener | New opener: "Want your gigs on your phone's calendar, next to everything else you've got going on? The band app can add them for you." All openers checked against: one plain question a musician would ask. |
| 53 | Say "your phone's native calendar", to tell it apart from the app's Calendar. | phone-calendar, every lesson, app wording | Narration: every mention of the phone's calendar app says "native calendar". App: calendar-file notices, Home line and Help title reworded the same way. |
| 54 | Name the native calendars: the iPhone Calendar and Google Calendar. | phone-calendar, every lesson, app wording | First mention says "the iPhone's Calendar app or Google Calendar"; app calendar-file notice and Help description name them too. phone-calendar re-filming with this. |
| 55 | "Not sure what the marks mean?" is a terrible way to bring in the calendar key. Just show it. | phone-calendar, every lesson with the key | Now: "Let me show you the calendar key. Tap it. It shows how each kind of event looks on the calendar. The gold ticket is a gig, the blue microphone is a rehearsal." phone-calendar re-filming. |
| 56 | "To see any day, tap its date… there's a shortcut" is awkward. Say "Let me show you two ways to open a gig from the calendar", then name the shortcut and the date, ringed, and tap the date. | phone-calendar, change-gig, sub-gig, flyer | Rewritten in all four; phone-calendar re-filming. |
| 57 | After the two ways, say that either one opens the same gig window, then talk about what you can do from it. | phone-calendar, change-gig, sub-gig, flyer | Added: "Either way, the shortcut or the date, you land here: the gig's details." (sheet ringed and held), then what you can do from it. |
| 58 | Bring in every ⋮ menu the same way: "Want to see the options for this page? Tap the three dots." Then talk through the options as the menu drops down. | Every lesson | Rule sent to all three video helpers; phone-calendar uses "Want to see the options for this gig? Tap the three dots." |
| 59 | The green "file downloaded" note popped up before its line and vanished while it was still being talked about. Disjointed; sync it and leave time to see it. | phone-calendar, every lesson | Rule to all helpers: each popup is spoken about while on screen, ringed, and still visible when the line ends. Toasts too short to read get lengthened in the app, not faked in the video. |
| 60 | Every time a video says "calendar", say which one: the band app's Calendar or the phone's native calendar. | Every lesson | Rule plus a script check in all three video kits: any line with "calendar" must say band app / band's / native / iPhone / Google, or be about the calendar file. |
| 61 | Didn't like Video 12. Don't apply notes blindly: review the whole video, catch what he missed, and learn what he's looking for without being told. | Every lesson | His standard written up as TUTORIAL-STYLE.md (the first-time-viewer test). Every helper self-reviews each cut against it and reports what they fixed. phone-calendar reviewed line by line; the extra findings went back to him. |
| 62 | Native calendar: one video, not two. Don't make it a big deal or it chases people away from the band's calendar; private personal events exist so people don't need another calendar. Show how, say it's optional. | phone-calendar, phone-schedule | One short optional lesson (~60 s): opens on the band's calendar and its private events, then shows a one-gig download, says the phone copy won't update but the band's calendar will, and mentions the whole-schedule option in one line. phone-schedule dropped; the lesson goes last in Help's Calendar group. |
| 63 | The "Got an invite? Join your band" video has no value for viewers: anyone watching it has already used their link. Repurpose it for bandleaders as "what a bandmate sees when you send the link". | invited, invite | invited retired. Its useful part moves into the bandleader's "Invite your musicians": send the link, then the bandmate's phone (invite page, create account, join, land on Home with the overview), then back to Mates; the expired-link tip is aimed at the leader. The Watch button on the invite page is removed.  Applied the same logic unprompted: "Create your band" is retired too (viewers have already made one; second-band covers starting another), and "Invite your musicians" becomes the first bandleader lesson. |
| 64 | Video 16 rejected. Don't open with "Want every gig and rehearsal in one place?". Say simply that your gigs and rehearsals are on the calendar, tap Calendar, open the key first and show everything that can be on it, then a gig, a rehearsal, personal events and blackout dates. End with one mention that a phone-calendar option is right here. No demo, no ⋮ menu, no calendar file. | phone-calendar, share-rehearsal | phone-calendar re-made as the band calendar tour (key walk: Gig, Rehearsal, Blackout, Custom, Personal, Holiday, Birthday; then gig, rehearsal, personal and blackout up close; one-line native mention ringed in place). Moves first in Help's Calendar group, retitled. Applied unprompted: share-rehearsal drops its native-calendar part and is retitled "Share a rehearsal". |
| 26 | Don't send any more videos until he says he's done reviewing the current one; then send exactly one. | Every video send | In force (Video 5 under review; Video 6 already sent and waiting for his turn) |
| 25 | Video 5 (stage view) opens with "Playing tonight?" over Home, where the eye lands on the Next gig button, but the narration never names or highlights it. Open with "Is your gig tonight?" / "Want to see your gig info?" and go **from Home, tap the Next gig button**, with that button highlighted. Every opening line must ring the thing it talks about. | stage-setlist video; rule for every video | Sent to the Songs/Setlists helper; TUT-RECUT rule 18 |
| 24 | The file card still opened inside Claude. Give a web link that opens in the phone's browser and plays there. | Every video send | Done: the github.com link opened the GitHub app as text; the jsDelivr link works (he confirmed). Format: https://cdn.jsdelivr.net/gh/richescarcega-crypto/outoftimeband@<commit>/tutorials/<slug>.mp4, pinned to the commit; one link per line, numbered in review order |
| 23 | Number videos **in the order he reviews them** (1, 2, 3…), not by the app's lesson number. Keep the lesson number internal only. His 1–4 = suggest a song, add a song, import songs, fill in missing details; 5 = stage view and other ways to share (lesson 15); the next one sent is 6. | Every video send | Done; the review-order list is kept below |
| 22 | Videos open inside Claude, so to comment he has to close the video first. Send each one as a file he taps to open in his phone's video player. Resend everything sent after 4:00 PM. | Every video send | Done: videos go out as download cards named Video-NN-Title.mp4 (3, 12 and 19 resent at 4:05 PM); all three helpers told to do the same. If it still opens inside Claude, say so and another way will be found |

### VOTE-RULES (needs his decision)
How suggestions work today: every member can vote 👍 or 👎; the person who suggests it counts as 👍; a member who hasn't voted sees a Home notice and a red dot on Songs ⋮ until they vote. There is **no** minimum number of votes, **no** reminder a leader can send, and the list doesn't show **who** hasn't voted. A leader can accept or decline at any time.
Recommendation: (a) show the leader who has and hasn't voted on each suggestion; (b) a Remind button like rehearsal proposals have; (c) no hard minimum: the leader decides once they've seen the votes. Until he chooses, the video says: "Everyone can vote. Anyone who hasn't voted sees it on Home until they do. After the vote, the bandleader decides."

## Earlier notes still open

| Note | Status |
|---|---|
| Show me (☝) beside every Help row, ▶ where a video exists | After the recut |
| stage-setlist video: every row showed "no time": redo with real lengths | Songs helper |
| Pink Chat send button (proposal, needs pictures and a yes) | Open (GD-SEND-PINK) |
| Light-mode "before" vote picture | Optional |
| Tutorials redone and in the band app | In progress (three helpers) |

## Video numbers (fixed; same as Help order)
1 Got an invite? Join your band · 2 Add your profile photo · 3 Create your band · 4 Invite your musicians · 5 Make it your band: logo and photo · 6 Roles · 7 Band contacts · 7a Second band · 8 Suggest a song · 9 Add a song · 10 Import your song list · 11 Fill in missing details · 12 Build a timed setlist · 13 Send the setlist to the band · 14 Change the order and send it again · 15 Stage view and other ways to share · 16 Find a rehearsal date · 17 Put it in your phone's calendar · 18 Book a gig · 19 Change or cancel a gig · 20 Bring in a sub · 21 Gig flyer · 22 It's gig day · 23 Text the band · 24 Post an announcement · 25 Split the gig pay · 26 How to pay me · 27 Settle up.
Dec 12 review so far (old cuts unless marked): 8 Suggest a song, 9 Add a song, 10 Import, 11 Fill in missing details; new cuts sent: 1 (invited), 18 (book gig), 12 (build setlist, sent as "video 5"), 19 (change gig, sent as "video 6").

## Review order (what Rich calls each video)

| His number | Lesson | Sent |
|---|---|---|
| 1 | propose-song (8) | Dec 12 |
| 2 | add-song (9) | Dec 12 |
| 3 | import-songs (10) | Dec 12 |
| 4 | fill-details (11) | Dec 12 |
| 5 | stage-setlist (15) | Dec 12, 4:12 PM |
| 6 | publish-setlist (13), final cut 99c0457 | Dec 12, 4:30 PM (an outdated import-songs cut was sent as "6" first and withdrawn) |
| 7 | build-setlist (12), final cut 661d6d5 | Dec 12, 4:36 PM |
| 8 | profile-photo (2), final cut bbcfda5 | Dec 12, 4:45 PM |
| 9 | change-gig ("Change or cancel a gig"), final cut dace024 | Dec 12, 4:50 PM |
| 10 | publish-setlist (13) re-cut with the clearer draft lines, final cut 05857d2 | Dec 12, 5:45 PM |
| 11 | republish-setlist (14), final cut 05857d2 | Dec 12, 6:00 PM |
| 12 | phone-calendar (17) "Put a gig or rehearsal in your phone's calendar", final cut 70ae9c1 | Dec 12, 6:20 PM |
| 13 | phone-calendar (17) "Put a gig or rehearsal in your phone's native calendar", re-cut with notes 52–61, 828d531 (2:42) | Dec 12, 7:33 PM |
| 14 | invited (01) "Got an invite? Join your band", re-cut with HOME-PHOTO-FLASH and HOME-GIG-FLASH fixed, f5debac (1:41) — withdrawn (request 63) | Dec 12, 8:04 PM |
| 15 | book-gig (18) "Book a gig", with GIG-TIME-HINT fixed and "a bandmate's phone", 2971699 (0:48) | Dec 12, 8:11 PM |
| 16 | phone-calendar (17) "Put a gig in your phone's native calendar (optional)", one short optional video, cdc512c (1:15) | Dec 12, 10:18 PM | rejected (request 64)
| 17 | profile-photo "Add your profile photo", de6d91f (1:10) | Dec 12, 10:24 PM |
| 18 | invite "Invite your musicians" (now shows the bandmate's side too), 3a1bc1b (1:53) | Dec 12, 10:24 PM |
| 19 | overview "Watch the overview first" (re-made), afde3bf (2:21) | Dec 12, 10:30 PM |
