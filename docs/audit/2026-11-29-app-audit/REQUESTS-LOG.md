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
| 65 | Video 18 (invite): the link's button row was narrated out of order (Text it, then Copy link) and Share was never mentioned. Name them in order: Copy link, Text it, Share, and say what Share does. | invite, every lesson | invite re-filmed with the row walked left to right, each button ringed as it's named; Share explained (the phone's share menu). Made a standing rule for every lesson: name every button in a row, in on-screen order, none skipped. All three helpers are checking their lessons against it. |
| 66 | Remove the big blue mid-screen "Sam's phone" splash at each phone change. The badge at the top of every shot already says whose phone it is (bandleader, bandmate or sub). | every multi-phone lesson | The switch banner (added Dec 12) comes out of the shared video kit; the top badge stays on every section. Accepted lessons with a phone change are re-cut (from raw recordings where kept, else re-filmed), with a check that no splash appears. |
| 67 | "Tap the X to finish" is wrong wording: you tap the X to close the screen and carry on. | every lesson | Standard line: "Tap the X at the top right to close this screen." (or say where it goes back to). The kit's lint now fails "to finish"/"to leave" after "Tap the X". Folded into the re-takes already queued for the splash removal. |
| 68 | Invite video's ending "Links expire, so send a new one" is too clipped. Say it in a fuller sentence: links have an expiry, so if one doesn't work, send a new one. | invite | Two lines: "Each invitation link works for 7 days." (the works-until date ringed) and "If a bandmate's link has expired, send a new one from the three dots." Same re-take as requests 65–67. |
| 69 | Overview (Video 19): open the calendar key and show every kind of event; it never mentions Personal events, which are very important and a key selling point. | overview | Calendar section re-made: the key open with every kind named in order (gig, rehearsal, blackout, important date, personal, holiday, birthday), and Personal sold in its own line (just yours; share as busy and the band sees only that), over a personal event on the month. |
| 70 | Event type names: use "Blackout" and "Custom" everywhere (the key's words), not "Unavailable" / "Important date". | app (event picker, Agenda filter, sheets), every calendar video | Display labels changed app-wide; stored ids unchanged (no data migration). The Personal sheet's "Show me as unavailable" wording is a different meaning and stays. Calendar tour, book-gig and overview narration use Blackout / Custom. |
| 71 | Overview: don't cut it short, he likes how it moves through the tabs. Say "personal calendar" (the real benefit of personal events). It mentions album art opening YouTube but never shows it: ring the art, enlarge it, shrink back to the full page, then show or say it opens YouTube. Some songs in Songs and the setlist have no album art. | overview, fictional band data | Overview keeps its original length and sections. Personal line uses "personal calendar". Album art ringed, zoomed in and out, then the YouTube step shown or said. Every song in the stills gets art. |
| 72 | Video 20 (change-gig): it only says tap the gig's date. Point out both ways into the gig details: tap the gig's date, or tap the next-gig shortcut in the Calendar header. | change-gig, sub-gig, flyer, calendar tour, any lesson opening a gig | Replaces the earlier "one way in" rule. Two lines wherever a gig is opened from Calendar: "Tap the gig's date, then the gig." and "For your next gig, there's a shortcut: tap it at the top." (header widget ringed). change-gig and sub-gig re-taken; others folded into queued takes. |
| 73 | Video 20 (change-gig): on the gig details, name what's there (load-in, soundcheck, show start, flyer, setlist…), then say to tap the three dots to edit. Don't lump the three dots in with the details. | change-gig and every lesson that lands on gig details | Gig details walked top to bottom in on-screen order, each item ringed as named; then the task line ("To change the gig, tap the three dots."). Same pattern for any details screen. |
| 74 | The gold "New here? Watch the overview" banner: show it on Home the first time, as an invitation; once closed it never comes back; when they close it, pop up a message that the overview and all tutorials are in Home's three-dot menu, and they'll find them useful. It shouldn't be in every video. | app (Home), every video | ✕ now shows a toast pointing to Home's three-dot menu for all tutorials; dismissed stays gone. Videos start with the banner dismissed off camera (kit default, named as a seeding shortcut), except the invite lesson's first Home for Sam. Accepted lessons that show it are re-taken. |
| 75 | Video 23 (sub-gig): the opening ("your sub joined by invite, like any musician") was too fast and unclear. Set up the scenario ("Need a substitute musician for a gig? …"), then show the steps: invite page, choose Sub instead of Musician, get the link, send it, the sub opens the link and joins. Go quicker than the invite video, but show every step. When Rosa opens the gig, don't name every field again: say Rosa can see all the gig details and hold the page a few seconds. | app (invite flow), sub-gig, any lesson where a second person views details already walked | App: the invite sheet gets a Musician / Sub choice; a Sub link joins as a Guest directly (rules allow only the invited role). sub-gig re-scripted around it. Rule: a details screen already walked in a lesson is shown, not re-walked, when a bandmate sees it. invite (Video 21) re-taken for the new choice. |
| 76 | Video 23 (sub-gig): also say briefly what the sub can't do (peace of mind for the leader): e.g. can't edit or change the flyer, the gig. And the pay line mentions paying Rosa but shows nothing: point to the pay tutorial instead. | sub-gig | Lines from the guest rules (can view gig, setlist, flyer, songs, chat; can't change gig/setlist/flyer/songs; never sees pay, proposals, contacts; can't invite), shown on Rosa's phone (no ⋮ on the gig, View flyer). Last line points to "Gig pay: split it and settle up" in Help & tutorials. |
| 77 | Video 24 (roles): "Sent a link to the wrong person?" doesn't say what link or why. Say it's the band invitation you sent to someone joining, and it went to the wrong person. | roles | Line becomes "Sent a band invitation to the wrong person? Cancel it, and the link stops working." (kept-footage re-cut). |
| 78 | Video 24 (roles): "Want more Mates options? Tap the three dots." should be a statement: "To see more Mates options, tap the three dots." The lines after it (the menu tour, then cancelling an invitation) are jumbled. | roles; every lesson with a "Want to see the options…?" lead-in | Rule: three-dots lead-ins are statements ("To see the song options, tap the three dots."). Roles re-taken: the menu tour now reads the on-screen labels in order (Invite a musician, Share contacts, My profile photo, How to pay me, Roles, Band photo, Band logo), and the cancel steps follow in screen order. The other 9 lessons are re-cut from kept footage. |
| 79 | Video 24 (roles): Lee's invitation is cancelled but was never shown being made, so there is no context. Build the scenario: you mean to invite a musician, create the invite, copy or text the link, then realize it went to the wrong person, so you cancel it. Give context people can relate to. | roles (and any lesson that acts on something made off camera) | Roles re-take shows: Invite a musician → "for Lee (keys)" → Create invitation link → Text it → "Oops, you texted it to the wrong Lee" → Cancel invitation → confirm → toast; the old link no longer works. Rule: never act on something the viewer didn't see made, unless a line says where it came from. |
| 80 | Video 24 (roles): the closing line ("Only the owner and admins invite, change roles or remove someone.") sounds halting, with pauses in unnatural places. Restate it so it flows like a person talking. | roles; every narration line | Closing becomes conversational ("Only you and your admins can invite people, change roles, or remove someone."), rendered and checked for pause placement; every re-take line is checked for stiff list cadence. |
| 81 | Video 25 (calendar tour): "see what each mark means" — "mark" is a bad word for the little calendar pictures (gig, rehearsal, blackout…). Find a better professional term. | phone-calendar; any lesson naming the calendar's icons | "Icon", the standard UX-writing term for a small picture (Apple HIG, Material). Lines: "Tap the key at the top to see what each icon means." / "The ticket icon is a gig…" / "The microphone icon is a rehearsal…" / "Custom is for any date your band wants to remember." Kept-footage re-cut. |
| 82 | Video 25 (calendar tour): the line after "your personal calendar too" ("Share one as busy, and your band sees only that.") is unclear. Restate it. | phone-calendar; overview has the same line | "Your bandmates can't see your personal events." / "Want them to know you're busy? Share it as busy. They'll see Busy, not the details." (wording matched to what the app shows bandmates). Overview line checked too. |
| 83 | Video 25 (calendar tour): "For your next gig, there's a shortcut at the top, tap it" — but nothing is tapped and the video jumps to the rehearsal on the 15th. Confusing; sort it out. | phone-calendar; rule for every lesson | The shortcut is tapped on camera, the same gig opens ("It opens the same gig details."), X closes it, then on to Dec 15. Rule: a line that says "tap" must show the tap and its result. |
| 84 | Video 25: restructure the shortcut line ("there's a shortcut to your next gig in the calendar header, tap it to go to the gig"); when it opens, mention its further menu options and point to the gig tutorial instead of re-showing them; then give a reason for moving to the 15th ("let's look at the rehearsal on the 15th; tap the 15th with the rehearsal icon"). | phone-calendar; rule: every scene change gets a reason | Lines: "There's a shortcut to your next gig, up in the calendar's header. Tap it." / "Here's your next gig. Its three dots have more options." / "To learn them, watch Change or cancel a gig, in Help & tutorials." / "Tap the X to close it." / "Now let's look at the rehearsal on the 15th." / "Tap the 15th, the day with the microphone icon." |
| 85 | Video 25: opening the rehearsal, "This is a rehearsal" is redundant (we already know). Cut it; make it cleaner. | phone-calendar; rule for every lesson | "Here's where it is, and when it starts and ends." Rule: never announce what the previous line already established. |
| 86 | Video 25: when the personal date is shown ("only you can see it"), open its details page; when the blackout date is shown, open its details too, so viewers see what they look like. | phone-calendar | The Dec 17 personal sheet is opened (with the busy tick box, request 82). The Dec 22 blackout opens, its details are held and described in one line, then X. |
| 87 | Video 25: when the calendar-export option is mentioned, open the Calendar menu and highlight it. Not a big deal, but better shown. | phone-calendar | Calendar ⋮ opened, the export item ringed by its real label, closed; not tapped through. |
| 88 | Video 26 (contacts): the voice pace is good but the typing in the Add contact fields lags behind it, so the viewer waits. Make the typing faster so it keeps up with the narration. | contacts; rule for every lesson with typing | Faster typing; each field finished by the time its words end. Rule: typing never trails the voice. |
| 89 | Video 26: "Pick how they like to be reached" sounds like an elementary-school sentence. Use something like "Select their preferred contact method." | contacts; tone rule for every lesson | Line changed; other lines in the lesson tightened to the same professional tone (e.g. "Enter their name, role, phone and email."). Rule: plain, adult, professional wording. |
| 90 | Video 26: "Check the details" doesn't fit and isn't needed. Cut it; just say save the contact. | contacts | "Everyone in the band will see this contact. Tap Add contact to save it." |
| 91 | Video 26: "Everyone in the band will see this contact" is another elementary-school sentence. Say something like: once saved, the contact is visible to all members on their contacts screen. | contacts; tone pass on every lesson | "Tap Add contact. Once it's saved, every band member has it in their contacts." All three recut agents do a tone pass on every line (before → after list reviewed before narration). |
| 92 | Video 26: on Sam's phone, say that Sam sees the newly created contact when the contact list opens, not just "Sam taps the contact". | contacts; rule: on the second phone, say what they see | "Now let's look at your bandmate Sam's phone. Sam taps Mates." / "Sam taps Contact list." / "Sam sees the new contact, Marco, in the list." (ringed) / "Sam taps it." |
| 93 | Video 26: "Marco prefers text so it's first" — improve: Marco's preferred contact method is text, so it's highlighted and in the first position. | contacts | "Marco's preferred contact method is text, so it's highlighted and listed first." (wording matched to what the app shows) |
| 94 | Video 26: when the contact opens there are small boxes and "Copy" that are never mentioned. What are they, and why aren't we talking about them? At least mention them. | contacts; rule: every control visible in a focus shot gets a mention | The open card is walked in on-screen order: the number (tap to call), the email + Copy (copies the address), venue, "Prefers: a text", and the card's ⋮ (real labels for a musician). |
| 95 | Video 26: the preferred method is also marked with the word "Preferred"; mention that when pointing it out. | contacts | "Marco's preferred contact method is text, so it's listed first and labelled Preferred." |
| 96 | Video 27 (share-rehearsal): "On your bandleader Pat's phone, it appears in the band chat" gives the impression only Pat sees it. Say it's sent to the band chat, where it shows up for all members. | share-rehearsal; rule for every lesson showing a band-wide result on one phone | "It's in the band chat for every member. Here it is on your bandleader Pat's phone." All three recut agents check their lessons. |
| 97 | Video 29 (gig-day): "Tap Tonight" isn't enough. It's the Next gig shortcut on Home, which reads Tonight on the gig's day. Say so. | gig-day; any lesson that taps Tonight or Rehearsal today | "On Home, tap your Next gig shortcut. On gig day, it reads Tonight." with the pill ringed. Sent to the gigs helper |
| 98 | Guest-UI Pay tab: a sub (Guest) sees no Pay tab (option A), recommended. Invitation links: once someone joins with a link it should stop working; no reason to keep it. | GUEST-UI; INVITE-ONCE | A shipped in GUEST-UI. Single-use links being built by the setup helper; rules change waits for his approval before deploy; Invite video line becomes "Each link works once, for one person, within 7 days." |
| 99 | Video 31 (roles): the opener says "or remove someone?". Say "remove someone from the band". | roles | Line re-cut sent to the setup helper |
| 100 | Video 31 (roles): "To see Ed's options" is wrong; after "Ed joined as a Musician", say we're making Ed an admin, then "tap the three dots next to Ed's name". | roles (Ed and Jo lines) | "Let's make Ed an admin. Tap the three dots next to Ed's name."; Jo: "Tap the three dots next to Jo's name." Folded into the request-99 re-cut |
| 101 | Video 31 (roles): "To see Jo's options" doesn't say why; the point is removing Jo. Say "To remove Jo, tap the three dots" by the name. | roles (Jo line) | "To remove Jo, tap the three dots next to Jo's name." Folded into the request-99 re-cut |
| 102 | Video 31 (roles), Lee: not "to see more Mates options, tap the three dots"; the purpose is adding Lee, so say that. Rule: a three-dots lead-in states why you tap. | roles; every lesson with "to see … options" | Refined in his words: "To add Lee, first open the Mates menu. Tap the three dots at the top." All three helpers listing other lessons with the old wording |
| 103 | Video 31 (roles), Lee: "Let's say you want to invite Lee. First open the Mates menu. Menu options include…" Read the options, then settle on the one you need. | roles (Lee section) | "Let's say you want to invite a new keyboard player, Lee." / "First, open the Mates menu. Tap the three dots at the top." / "Menu options include Invite a musician, Share contacts, My profile photo, and How to pay me." / "Also Roles, Band photo, and Band logo." / "In this case, tap Invite a musician." (his wording) With the 99–101 fixes |
| 104 | Video 31 (roles): "Oops, sent it to the wrong Lee" doesn't say what went wrong or how you knew. And after canceling, wrap up: invite the right Lee the same way, as in the Invite your musicians video. | roles (Lee section) | Lee Park (keys) vs Lee Chen (a friend): "Oops. You texted Lee Chen, a friend, not Lee Park, your new keyboard player." / "Cancel it, so Lee Chen can't join with that link." / "To invite Lee Park, make a new invitation, as in Invite your musicians." One re-take with 99–103, after single-use links |
| 105 | Video 32 (fill-details): as Songs opens, don't just say "Tap Find missing details". First point out the header message, say it means key song details are missing (name them), that the app can fill them in, then tap. | fill-details | "Notice Find missing details at the top. N songs have something missing." / what can be missing (length, tempo in BPM, artist, lyrics page) / "The app can fill these in for you. Tap Find missing details." Sent to the songs helper |
| 106 | Video 32 (fill-details): don't say "each ticked". Say the blue check mark means the missing information was successfully found. | fill-details | "A blue check mark means the app found that detail. Each shows where it came from." / "To skip a detail, tap its check mark to clear it." Same re-take as 105 |
| 107 | Video 32 (fill-details): "Nothing is" is too terse. Say details not found would show on that list, then that in our example all the missing information was found. | fill-details | "Any details the app couldn't find would be listed here." / "In our example, all the missing information was found. Tap Done." Same re-take |
| 108 | Video 32 (fill-details): "setlists add up their playing time" should show it: say the setlist length is reflected in the setlist header and highlight it. | fill-details | Short visit to Setlists: "To help plan the gig, the total set time shows in the setlist header." (his wording) with the time ringed. Same re-take |
| 109 | Video 32 (fill-details): "Tap a song to check it" jumps in; lead with the purpose: "to review the song details, tap the song". | fill-details | "To review the song's details, tap the song." Same re-take |
| 110 | Video 32 (fill-details): "If nothing is found, enter it yourself" is said while ringing a box that has a number. Empty a box (pretend it wasn't found), highlight it, say you can type it in, and show the number being typed. | fill-details | BPM emptied off camera (named shortcut); "If a detail isn't found, its box stays empty, like this BPM." / "Type it in yourself." (typed on camera) / "The app never overwrites what you type." Same re-take |
| 111 | Video 33 (overview): "links to your socials" isn't a good phrase. Call them your social media pages (Facebook, Instagram, maybe TikTok), and show them on the Home picture, highlighted when mentioned. | overview; any lesson saying "socials" | "…links to your social media pages, videos and flyers" with the Home social buttons shown and ringed. Sent to the setup helper |
| 112 | Video 33 (overview): the flyer line shows a flyer without how you got there. Show Next gig shortcut (or the Calendar gig date) → gig page → Create flyer → flyer page. | overview | Three stills: Home with Next gig ringed ("Ready to promote a show? Tap your Next gig shortcut, or the gig's date in Calendar.") → gig card with Make flyer ringed (the app's label) → flyer editor. Same re-render |
| 113 | Video 33 (overview): "the band can't see them" isn't right. The band can't see personal event details, but does see you're busy, so you may not be available for a gig that day. | overview | "Bandmates can't see the details, just that you're busy and may not be free that day." |
| 114 | Video 33 (overview): on reflection the overview needn't walk the flyer steps (withdraws 112), but say it better: the app lets members create flyers, then show the open flyer. | overview | "Looking to promote a gig? Band members can make a flyer right in the app." over the open flyer. Also: roles video wrongly said only admins make flyers; fixed in its re-take |
| 115 | Video 33 (overview): "turns it into your personal calendar too: doctor, day job, family" is rushed and hard to understand. Reword or smooth it. | overview | "You can add your own events too, like a doctor's appointment or a family dinner." Same re-render |
| 116 | Video 33 (overview): "add one song or import a bunch" is too casual. Say songs can be added one at a time or imported as a group from files like Excel or Word. | overview; possible feature | "Add songs one at a time, or import a whole list from a spreadsheet." App reality: paste or .csv only (Excel/Sheets can save as CSV); no direct .xlsx/.docx. Direct Excel/Word import offered to him as a feature |
| 117 | Video 33 (overview): "members can suggest what to play next" isn't said well. Members suggest songs to be considered as additions to the song list. | overview | "Members can suggest songs to add to the band's song list. The band votes on each one." Same re-render |
| 118 | Video 33 (overview): "chat with the band" but the Chat tab is never introduced. While on Home, say you talk to the band as a whole or individually using the Chat tab, highlight the Chat tab, then show the Chat page. | overview (every tab section) | Each section opens on Home with its tab ringed ("To talk with the whole band, or one bandmate, use the Chat tab."), then the tab's page; same for Calendar, Songs, Setlists, Mates, Pay. Same re-render |
| 119 | Video 33 (overview): open by saying it's an overview of the app's functions and features, designed to help bandleaders with band management and organization. And the ending doesn't introduce the next video. | overview | Opening: "This is a quick overview of the Out of Time band app and its main features." / "It's built to help bandleaders run their band and keep every member organized and in sync." Ending: "That's the tour. Next, add your profile photo, so your bandmates know who's who." over an end card. Same re-render |
| 120 | Video 33 (overview), Pay: opening on a gig pay detail with "Log what a gig paid and subtract expenses" is wrong. On Home, introduce it ("track pay and payout for each gig with the Pay tab"), highlight the Pay tab, show the Pay page, then open an existing gig's detail. | overview | Home + Pay ringed: "Track what each gig paid, and each member's payout, with the Pay tab." → Pay list, a gig ringed → that gig's detail: "Subtract expenses, then split it evenly, or with extra shares and fees for subs." Same re-render |
| 121 | Video 34 (gig-day): "No signal at the venue?" isn't enough. Say if the venue's Wi-Fi isn't adequate for phones or tablets, the app still shows what it last loaded. | gig-day | "If the venue's Wi-Fi or phone signal is weak or down," / "this screen still shows everything your phone last loaded." Sent to the gigs helper |
| 122 | Did the Tap tempo demo (request 13) ever get done, and in which video? | add-song; fill-details | Done in Add a song (re-take in progress: "No tempo found? Tap along to the beat…", taps on camera, BPM fills). Now also in Fill in missing details: the empty BPM box is filled with Tap tempo on camera |
| — | (Found during the INVITE-ONCE review, not raised by him) A musician removed from the band can never be added back: a new link says "ask the bandleader to add you back", and the bandleader has no way to. A sub sent a musician's link silently stays a Guest. | REJOIN-REMOVED (CHECKLIST) | Building: a fresh one-use invitation re-activates a removed member, or raises a Guest to the link's role. Rules change goes in the approval bundle; any Mates "Add back" button is shown to him as a picture first |
| 123 | Dec 14 morning: approves the invitation-link security changes (invite a sub, one-use links, removed members rejoin). "Go ahead and let's get the sub thing going." | INVITE-SUB, INVITE-ONCE, REJOIN-REMOVED | Approved. Rules and app ship together at integration (new rules need the new app's join step), after the full suite. |
| 124 | Approves changing the app's own "ticked" labels to check-mark wording (e.g. "Fill 11 ticked details"). | app copy, app-wide | Approved; to build at integration, with before/after pictures. |
| 125 | Add direct Excel and Word song import to the plan. | import-songs | Approved for the plan (ROADMAP); today the picker takes .csv only. |
| 126 | Video 39 (publish-setlist): "Your band won't see them until you send them" is awkward. Say the draft becomes final once it's sent to the band. | publish-setlist | "Any changes you make are saved as a draft." / "When you send it, the draft becomes the band's final setlist." Line-only re-cut. Done: 4d00cc1 (1:30). |
| 127 | Video 41 (invite): "It's just you" opener should say the bandleader/admin is the one who adds members, then "let me show you how". | invite | "It's just you so far. Only the bandleader and admins can invite members. Here's how." Line-only re-cut. Done: 6680783 (2:13, re-take with the card ringed). |
| 128 | Video 42 (band-look): opener should be "add or change", not just "change". | band-look | "Want to add or change your band's logo or photo?" Line-only re-cut. Superseded by 129. |
| 129 | Video 42 (band-look): is there one video or two for adding vs changing? A first-time band adds; it should start from a blank Home with the Add logo / Add photo buttons, which go away once added; changing is through the Home menu. | band-look | One video (TUT-RECUT row 5). New take: blank Home, "+ Add your logo" and "Add a band photo" ringed and used (buttons disappear), then Home ⋮ Change logo / Change band photo for later. |
| 130 | Video 43 (roles): Lee's invite never mentions the Musician / Sub choice (thought Lee was a sub). | roles | Lee Park is scripted as a new keyboard player (full member), so Musician is right; the video will say and ring it: "Lee is joining as a full member, so leave Musician selected." |
| 131 | Video 43 (roles): "Jo's account and other bands stay" is unclear; delete it. Mention in the second-band video that being removed from one band leaves your other bands as they were. | roles; second-band | Line deleted from roles. Second-band gets "If you're removed from one band, your other bands stay just as they were." if a slot fits. |
| 132 | App: the Mates "Remove from band" row's "Their account and other bands stay" is unclear; combine into one clear line. | Mates menu (app copy); roles video | "Removes them from this band only. Any other bands they're in stay as they are." Roles re-filmed against the new text. |
| 133 | Video 45 (add-song): the big yellow "Add a song" button on Songs is never mentioned; the video goes to the three dots. Say you can tap the button or use the three dots. | add-song; check every lesson for skipped primary buttons | Opening re-take: ring and tap the yellow button, then "You'll also find it in the three dots menu." |
| 134 | Video 46 (build-setlist): after adding songs the video closes the setlist with an X. Nobody saves with an X; replace it with a Save button. | Setlist editor header; build-setlist re-take | Songs already save on "Add selected songs"; the narration also said "top right" for a top-left X. Asked Rich: Save vs Done. |
| 135 | The reorder handle (≡) is too light, you can barely see it. Make it more visible in the app, not only for the videos. | Every drag handle (setlists, set breaks, band mode, rehearsal agenda) | Dark #1a3a8a on navy → gold, larger, 44 px target; before/after dark and light for approval; re-take lessons that show it after approval |
| 136 | Video 47 (republish-setlist): "the band sees revision 1…" — what's meant is the band won't see the change until you send it. | republish-setlist | "The band won't see it until you send the revised setlist." / "Here it is on Sam's phone: the order you sent, with a note you're editing." Filmed in one take with request 135. |
| 137 | Video 45 (add-song): open as a new band filling its empty song list for the first time (earlier "suggest" note cancelled). | add-song | "Ready to fill your band's song list? Let's add your first song." Line-only re-cut. |
| 138 | Video 45 (add-song): say the app retrieves up to three versions; listen to each to find the one the band will cover, then come back and tap it. | add-song | "The app finds up to three versions…" / "To find the one your band will cover, tap each play button and listen." / "Once you've found it, return to this page and tap the version you intend to cover." (Rich's wording)" Same re-cut as 137; demonstrate a play tap if the kit can. |
| 139 | Video 45 (add-song): "its box stays empty, like this key" doesn't say you can type it in; viewers will wonder if they can override it. | add-song; check other lessons for the same gap | Add "You can always type it in yourself." and type the key on camera. Same take as 137/138. |
| 140 | Video 34 (second-band) rebuild: open with a scenario (Sam in a second music project); say clearly who can start a band; after Create, add logo and photo first (Rich supplying Low Tide Trio art) instead of "invite from Mates" over a blank Home; show inviting two ways (a Harbor Street member who has the app, and an outsider without it); polish Switch: one tap between bands, why it helps, nothing shared between bands. | second-band | Art received; script shown; welcome toast change approved ("Welcome to <band>! Start with your logo and band photo."); filming. No beta-approval line. Facts: any member can start a band (not role-based); in the beta it needs Rich's approval (bandStarters); 3 bands per account. |
| 141 | Video 43 (roles) is too long with three features under one title; split into separate videos so people find each task from the menu. Group with adding a member and adding a sub. Keep each narration standalone. | roles → Change someone's role / Remove someone from the band / Cancel an invitation; Help + TUT-RECUT order: Invite your musicians → Invite a sub → Change role → Remove → Cancel invitation → Band contacts | Sent to A after the second-band film. |
| 142 | Approved: retire "Find a recording" from Help (it duplicated Add a song + Fill in missing details, and still said "ticked"). Approved the second-band script; no beta-approval line (Rich asked what it meant: any new band needs his approval during the beta; left out as it would date). | Help; find-recording | B removes the Help entry and links. |
| 143 | Video 49 (propose-rehearsal): "Want the band to vote on a few rehearsal dates?" is a weak opener; say something like "Want to get a rehearsal on the calendar? Propose it to the band", then show how. | propose-rehearsal | Hook re-cut; also drop "In the band app," and bridge 2-of-5 → all five. |
| 144 | Video 49 (propose-rehearsal): mention the red dot on the three dots once everyone has answered (that's why you tap it). Cover what happens if someone doesn't respond: does the proposal sit forever, are automatic reminders (push/email/text) sent, and how the band and admin see the status. | propose-rehearsal; CHECKLIST if gaps found | B verifying facts in code, then a script for Rich before filming. |
| 145 | Video 49 (propose-rehearsal): two dates were proposed but it only says Saturday works. Ring the first date's responses and say why it doesn't work, then ring the second's to show all yeses. | propose-rehearsal | Same take as 143/144; script to Rich first. |
| 146 | Include auto reminders and the admin Nudge in Video 49, brief. Turn on phone notifications and whatever else improves the app — a polished app people would pay for, no shortcuts. | propose-rehearsal; push for private bands; PROPOSAL-NEVER-CLOSES; PROPOSAL-ROW-DOT | B: script + row dot + take. C: push research and plan (security, Spark), proposal expiry build. |
| 147 | Reminders, Nudge and the rest apply to anything that can be proposed (song suggestions, rehearsal proposals, any other). Make a standalone video on notifications covering both, instead of adding to existing videos. | all proposal/vote types; new lesson "Notifications and reminders"; propose-rehearsal keeps no reminder section | C: inventory + shared build + lesson script; B: reminder section removed from Video 49. |
| 148 | While a proposal is open, how do the leader and members know? Something persistent on Home (dot, banner, pill or button) for both. Notifications must be tested; in the original app they sometimes went out twice. | Home presence for open proposals; push reliability (no duplicates) | C: inventory + one design with pictures for approval; duplicate-proof emulator tests; Rich's real-phone checklist. |
| 149 | Decisions: song suggestions remind non-voters at 1 day and 2 days; at 7 days the leader may Accept, Decline or Re-propose (restarts notifications for non-voters), looping every 7 days until chosen. Expired rehearsal proposals → history (deletable). Reminders by option B (Cloudflare cron). Lock down the live alert service to signed-in band members. Alerts must reach people even when the app isn't open. | push, cron, shared asks, worker lock-down | C building in that order; Rich does account setup steps himself. |
| 150 | Video 52 (flyer): it taps the gig body, not the card's Make flyer button. Demonstrate and narrate both ways (card button, or gig details → Make flyer); refer to it again for change/revise flyer. Can a gig have multiple flyers, e.g. different formats for Facebook and Instagram? | flyer lesson re-take | One current flyer per gig, with versions; the button reads Make → View → Update flyer; one flyer exports to every size (post, story, US Letter) at Share. Band chat line: "To share it with the band in the app, tap Band chat." then "Bandmates can open it there and share it wherever they like." Share section cut to one line: "Share it anywhere: text, email, social media, or print." Gig details path: "This is where all the gig's details live. Let's make a flyer." then Make flyer; no read-out. Option lists not read out: "In this example, tap Choose a photo." No walk-through of each option (0:52); keep it short Script to Rich first. |
| 151 | Video 52 (flyer): after picking a photo, briefly show how to try a different one. Rich is sending flyer images to use in the demo. | Changing it needs no save: after a pick, the sheet button reads "Choose a different photo". Line: "Want a different photo? Tap Choose a different photo." Images received: pick a busy stage photo, swap without saving to the waterfront mic photo, then save. Script to Rich first (recut-c). | open |
| 152 | Video 52 (flyer, 2:04): the lead-in to the Share flyer page and the walk-through on it are awkward and slow. Say why we go there and what you can do, in general, with quick highlights. | New lines: "Flyer saved. Now get it out there: tap Share." / "From here, send it to the band, post it, text or email it, download it, or print it." (one quick sweep of rings) / "To share it with the band in the app, tap Band chat." Script to Rich first (recut-c). | open |
| 153 | Video 52 (flyer, 1:44): the size choices at the top of Share flyer are explained too slowly and awkwardly. It should be an overview, not step by step. Also asked what "US Letter" means. | Folded into one overview: "Pick a size: social post, phone story, or a printed poster." with one quick sweep. Recommended renaming the app's "Print (US Letter)" to "Print a poster (8½ × 11)"; waiting for Rich's yes. | open |
| 154 | Video 52 (flyer): the band chat step is duplicative, saying tap Band chat and then explaining the confirm again. Tighten it way up. | One cue: "To share it with the band in the app, tap Band chat, then Send." No line on the confirm screen (recut-c). | open |
| 155 | Video 52 (flyer): never showed viewing the flyer again from the gig card or details (View flyer), or that you can revise it. Say the app walks you through a revised flyer, the band is told, and View flyer then shows the revised one. | Ending added, overview only: View flyer, gig changes, Update flyer, revised flyer, share it to Band chat, View flyer shows the new one. Accuracy: saving a revision does not notify the band by itself (the toast says to share it), and the gig drives the flyer, not the reverse. Asked Rich whether to add one-tap "Send to band chat" after saving a revision (recut-c). | open |
| 156 | Video 34c (second band): "Show the whole photo" shrank the band photo and added blurry bars above and below on Home. Mention that you can change the photo if it doesn't fit, or remove the blur. | Fill can't keep all three (the photo is 1.5:1, the frame about 1.08:1), so Show the whole photo stays, with the new hint explaining the blur (request 158), plus "Don't like how it fits? Tap Change band photo and pick another." Blur only appears when a photo's shape doesn't match Home; asked Rich for a taller (4:5) version of the photo (recut-a, after the roles split). | open |
| 157 | Pending app changes: "go with what makes the app more polished so people will pay for it." Reorder handle: "I wanted it brighter whiter not darker." | Approved: setlist Done button (134); grip stays gold #f5c518 in dark, bolder and bigger, navy in light (135, recut-b f8d9e7e; Rich: "can remain gold I just want to see them better"; approved from pictures: "Yes I like the gold reorder handles"); rules-scoped reminders sign-in account instead of an IAM key, with a roster field whitelist (149, recut-c, Rich deploys); "Print a poster (8½ × 11)" label; one-tap "Send to band chat" after saving a flyer, never automatic (recut-c). Before/after pictures to follow. | open |
| 158 | Not every photo will fit, so the live app should give the guidance; the tutorial only points people there, without spending time on it. | Band photo editor: the hint changes with Fill or Show whole (explains the blurred fill), plus a shape tip when the photo's shape is far from Home's. The tutorial keeps only "Don't like how it fits? Tap Change band photo and pick another." (recut-a, pictures first). | open |
| 159 | Video 53 (gig day): "Want to see everything for today's show" is an elementary-school sentence; something like "I want to review the gig details for tonight's show" is better. | New opener: "To review the gig details for tonight's show, tap your Next gig shortcut on Home." / "On the day of the show, the shortcut's date changes to Tonight." (Rich: say it better) / "This page has all of tonight's gig details: load-in, show time, the setlist, and the venue." (replaces "Everything's on one screen"). Cut "The setlist shows each song's key." and the scroll back up (already named) (recut-c, after the flyer). | open |
| 160 | Video 54 (chat): the "want to text the band or one bandmate" opener should explain you can message bandmates in the app, all together in Band Chat or one member by tapping their name. | New opener: "Message your bandmates right in the app, all together or one at a time." / "Tap Chat at the bottom." / "Band Chat goes to all members. To message one person, tap their name." The reaction list is no longer read out (recut-c). | open |
| 161 | Video 54 (chat): on Sam's phone, point out the red dot on Chat, which is how you know there's a new band chat message. | Added: "The red dot on Chat means there's something new to read." (dot ringed), then "Band Chat is marked new." if shown (recut-c). | open |
| 162 | Video 54 (chat): after Pat replies to Sam's tuner message, show how Sam knows: another notification on Chat. | New ending on Sam's phone: "The red dot on Chat means Pat replied." / "Sam taps Chat. Pat's chat is marked New." The marker is also ringed on Pat's side when Sam's message arrives (recut-c). | open |
| 163 | Video 57 (pay-me): "Want to tell the band how to pay you" is disliked. Something like "To assist the admin in getting you paid, enter your pay preferences." | New opener: "To help your bandleader pay you, add your payment preferences in the Pay tab." The menu and payment-list read-outs were also cut (flagged ahead) (recut-c). | open |
| 164 | Video 58 (settle-up): the "band owes five people $600" line is awkward. | New line: "The band still owes five people a total of $600 from this gig." Opener and payment-method list also flagged ahead (recut-c). | open |
| 165 | Video 58 (settle-up): say that the actual payment does not happen in the app. You pay in Venmo (or however), then come back and record it. | New lines: "First, pay Sam in Venmo or however you usually pay. The app doesn't move money." / "Then come back here to record it: tap Settle up." / "Tap Mark paid to record it." (recut-c). | open |
| 166 | Video 58 (settle-up): "record" (the verb) is pronounced like the noun. Fix the pronunciation. | Phoneme override for the verb in narration only (captions unchanged), applied to every verb use in pay and settle-up, with a pronunciation table in the kit so future scripts get it (recut-c). | open |
| 167 | When a payment is made, the member's Pay tab should get a red dot so they know there's something to look at. | Gap confirmed: only Songs and Chat get tab dots. Building a Pay tab dot (payment marked to you, new entry including you, a report waiting for leaders) that clears when viewed, a bell notice for the payee, and a phone alert if cheap. The settle-up video points it out on Sam's phone (recut-c). | open |
| 168 | Video 59 (change role): don't describe every role in the role menu. There's a button that explains them; mention it, then go straight to picking Admin. | The three role descriptions are cut. New line: "To see what each role can do, tap What can each role do?" (link ringed, not tapped), then "For Ed, pick Admin." Opener flagged: "Give a bandmate more say in running the band by changing their role." (recut-a). | open |
| 169 | "Approve the eight smaller retakes yourself and send me only the five bigger ones and then let's do the new one." | Lead approves after checking against Rich's notes and the gates: gig-day, announcement, pay, pay-me, change-role, build-setlist, republish-setlist, add-song Next line. Sent to Rich: flyer, second-band, settle-up, chat, propose-rehearsal. Then the new "Notifications and reminders" lesson. | open |
| 170 | Video 60 (remove member): band chat history stays, but what about Jo's direct chats with individual members? Clarify. | Being verified on the emulator: whether DM history stays and is marked, and whether new DMs can still be sent. Intended: history stays, marked "(left the band)", read-only. The video gets a truthful line shown in the Chat list (recut-a). | open. Rich's rule: DMs remain only in the remaining members' chats; Jo can no longer see them. Line: "Bandmates keep their direct messages with Jo. Jo can't see this band's chats anymore." |
| 171 | Video 61 (cancel invite): be clear the link is an invite link. "Say you sent an invite link to the wrong person." | Wording changed to "invite link" throughout: "Sent an invite link to the wrong person? Here's how to cancel it." Grammar and confirm-line fixes flagged ahead (recut-a). | open |
| 172 | Cancel-invite doesn't need its own video. You usually discover a wrong link while inviting, so cancelling belongs in the invite member / invite sub lessons, right then and there. | Cancel-invite retired from Help. The invite lesson gets "Sent it to the wrong person? Tap Cancel invitation right here." / "Then make a new invite link for the right person." The sub lesson gets the same line if it sends a link. Remove-member's Next line becomes "Next: Band contacts." (recut-a, recut-c). | open |
| 173 | Having watched all of cancel-invite: keep it, but as cancelling an invite days later (Lee can't join, or you change your mind), and retitle it. The wrong-person case still goes in the invite videos. | Kept as "Cancel a pending invitation": the Lee Park story, "Invited someone, but plans changed? Cancel their invite link before it's used.", proof on Lee Park's phone, Lee Chen lines dropped, Help order kept (recut-a; lead approves). | open |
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
| 18 | invite "Invite your musicians" (now shows the bandmate's side too), 3a1bc1b (1:53) | Dec 12, 10:24 PM | rejected (request 65)
| 19 | overview "Watch the overview first" (re-made), afde3bf (2:21) | Dec 12, 10:30 PM |
| 20 | change-gig "Change or cancel a gig" (all 8 options named, no splash), f598bfb (1:43) | Dec 12, 11:05 PM | rejected (request 72)
| 21 | invite "Invite your musicians" re-made (requests 65–68: Copy link / Text it / Share in order, 7-day line, close-this-screen, no splash), c5e5a31 (2:05) | Dec 12, 11:17 PM | reviewed, no notes (banner on Pat's Home removed in re-take, request 74)
| 22 | change-gig "Change or cancel a gig" re-made (requests 72–74: both ways into the gig, full details walk before the three dots, no banner), cda5b75 (1:53) | Dec 12, 11:52 PM | approved ("I like it the way it is")
| 23 | sub-gig "Bring in a sub for a gig" re-made (both ways in, Rosa's details walk, no banner), faf0cc3 (1:18) | Dec 13, 1:09 AM | rejected (request 75)
| 24 | roles "Roles: admins, guests, and removing someone" re-take (no banner), ea703c9 (2:32) | Dec 13, 1:14 AM | rejected (requests 77–80)
| 25 | phone-calendar "Your band's calendar" tour (replaces Video 16; key walk, gig details in screen order, export line), f8c1937 (2:00) | Dec 13, 1:26 AM | reviewed: re-take (requests 81–87)
| 26 | contacts "Band contacts" re-take (no banner), a1cec8e (1:26) | Dec 13, 1:39 AM | reviewed: re-take (requests 88–94)
| 27 | share-rehearsal "Share a rehearsal" (new short lesson replacing the native-calendar demo; statement ⋮ lead-in, tone pass, no-overlap guard), 857872c (0:53) | Dec 13, 2:02 AM | reviewed: re-cut (request 96)
| 28 | stage-setlist "Stage view and other ways to share" re-cut (tone pass, X top right, no second phone), 213b6f5 (1:29) | Dec 13, 2:19 AM | approved ("I'm good with video 28")
| 29 | gig-day "It's gig day: what do I open?" re-cut (one Got it line, tone pass, Sam's own phone), d2d9591 (0:49) | Dec 13, 2:21 AM | reviewed, done: re-cut (request 97)
| 30 | contacts "Band contacts" re-take (requests 88–95: faster typing, preferred method, Sam sees it, card walk, labelled Preferred, ⋮ for musicians), dd4ec6b (2:05) | Dec 13, 2:25 AM | approved (no comments)
| 31 | roles "Members, invitations and roles" re-take (requests 77–80: lead-ins, exact menu labels, Lee invited then canceled on camera, natural closing line), 925ea80 (2:58) | Dec 13, 3:06 AM | reviewed, done: re-take (requests 99–104)
| 32 | fill-details "Fill in missing details" re-cut (request 96 line, tone pass, no gap over 3.6 s), 4bede83 (1:44) | Dec 13, 3:06 AM | reviewed, done: re-take (requests 105–110)
| 33 | overview "Watch the overview first" (busy line in his words; no silence over 3 s), e871600 (2:50) | Dec 13, 3:28 AM | reviewed, done: re-render (requests 111, 113–120)
| 34 | gig-day "It's gig day: what do I open?" re-take (request 97: Next gig shortcut reads Tonight on gig day, ringed), b5ea1ce (0:53) | Dec 13, 3:54 AM | reviewed, done: re-cut (request 121)
| 35 | second-band "Start or join a second band" re-cut (tone pass, three-dots purpose line, BANDMATE badge), aaf27de (1:01) | Dec 13, 3:56 AM | approved ("I'm good with that video")
| 36 | share-rehearsal "Share a rehearsal" re-take (request 96: in the band chat for everyone, then Pat's phone; three-dots purpose line), ffaf2bd (0:53) | Dec 13, 3:59 AM | approved ("I'm good with that video")
| 37 | import-songs "Import your song list" re-cut (request 96 every-member line, three-dots purpose, check-mark wording, no gap over 3.5 s), 352db2c (1:20) | Dec 13, 4:00 AM | approved ("I'm good with that video")
| 38 | profile-photo "Add your profile photo" re-cut (statement lead-in with purpose, tone pass, every bandmate then Pat's phone), 29b8d9d (1:10) | Dec 13, 4:02 AM | approved ("I'm good with that video")
| 39 | publish-setlist "Publish a setlist" re-cut (section 7 rules: tab line, notice line, green note), 0f58400 (1:30) | Dec 14, morning | reviewed: re-cut (request 126) |
| 40 | overview "Watch the overview first" re-render (requests 111, 113–120: what the app is, tabs introduced on Home, social pages shown, flyer, Pay path, handoff), 4d3ec7e (3:40) | Dec 14, morning | approved ("That video is pretty good, approved") |
| 41 | invite "Invite your musicians" re-take (single-use line "Each link works once, for one person, within 7 days.", 30 ms typing, section 7 lines), 56770e2 (2:07) | Dec 14, morning | approved once request 127 is in ("Other than that the video is good") |
| 42 | band-look "Make it your band: logo and band photo" (first time seen in re-cut form: purpose lines, request 85 lines, Next line), ae1c7c2 (2:11) | Dec 14, morning | reviewed: new take (request 129) |
| 43 | roles "Roles: admins, guests, and removing someone" re-take (requests 99–104: opener, purpose lines, Lee Park/Lee Chen wrong-person story and wrap-up, admin flyer fix, menu lines), c1bb218 (3:15) | Dec 14, morning | approved once requests 130–131 are in ("the rest is good") |
| 44 | propose-song "Suggest a song" re-cut (section 7 lines, Options include menu, note line, "Your suggestion counts as one vote"), e065edb (1:41) | Dec 14, morning | approved ("I'm good with that video") |
| 45 | add-song "Add a song with its recording and lyrics" new take (empty Key box ringed, Tap tempo 120, section 7 lines), a5c58f4 (2:10) | Dec 14, morning | reviewed: re-take opening (request 133) |
| 46 | build-setlist (158b9bb) | reviewed: re-take opening + Done button (requests 134) | fill-details held back: its button still read "Fill 11 ticked details" (request 124); re-take after the wording change |
| 47 | republish-setlist (9419bb7) | reviewed: re-take (requests 135, 136) | |
| 45b | add-song re-take (6620f3d, 2:00) | approved; "suggest" note cancelled by Rich; new opening line (request 137) | request 133 opening |
| 48 | phone-calendar tour (2ceac13, 3:25) | done reviewing | empty Note box ringed ~0.8 s, flagged |
| 36b | band-look new take (45dbd4b, 2:15) | approved | request 129: blank Home, Add buttons vanish, Change via ⋮ |
| 34b | second-band fix (5cdb5bc, 1:10) | reviewed: rebuild (request 140) | request 131 line |
| 43b | roles re-take (c69de5c, 3:20) | reviewed: split into three (request 141) | requests 130–132 |
| 46b | fill-details re-take (f6bbd76, 2:43) | done reviewing | request 124 check-mark wording, with before/after |
| 49 | propose-rehearsal (b3e2e7d, 2:28) | reviewed: requests 143–145 | flagged: "In the band app," opener |
| 50 | book-gig (a90cdeb, 0:53) | approved | |
| 51 | sub-gig (3d0a9da, 1:53) | done reviewing | |
| 52 | flyer (8c6ebb2, 2:52) | done reviewing: re-take (requests 150–155); Rich: "you make the call", no script review | |
| 34c | second-band v3 (recut-a a848103, 4:02, request 140) | done reviewing: photo re-take (request 156) | |
| 53 | gig-day (recut-c d3e20bc, 0:55) | done reviewing: re-take (request 159) | |
| 54 | chat (recut-c 00bbe9b, 2:03) | done reviewing: re-take (requests 160–162; reaction list flagged ahead) | |
| 55 | announcement (recut-c 23223ce, 1:32) | done reviewing: re-take (opener, menu-groups read-out, double confirm line, all flagged ahead) | |
| 56 | pay (recut-c ab23d1d, 2:03) | done reviewing: re-take (opener, flagged ahead) | |
| 57 | pay-me (recut-c 8d6e968, 1:00) | done reviewing: re-take (request 163 plus flags) | |
| 58 | settle-up (recut-c 2ce1440, 1:50) | done reviewing: re-take (requests 164–167 plus flags) | |
| 59 | change-role (recut-a e5159a0, 1:10, request 141) | done reviewing: re-take (request 168 plus opener) | |
| 60 | remove-member (recut-a 21839e0, 1:18, request 141) | done reviewing: re-take (request 170) | |
| 49b | propose-rehearsal re-take (recut-b fee4822, 2:45, requests 143–145) | approved (done reviewing, no notes) | |
| 61 | cancel-invite (recut-a c738ee2, 1:27, request 141) | done reviewing: re-take as "Cancel a pending invitation" (requests 171–173) | |
| 59b | change-role re-take (recut-a d6e2b4f, 0:59, request 168) | approved by lead (request 169): notes applied, gates pass | |

- 2026-12-13: Video 34d second-band v4 (3496309, 4:20) sent to Rich. It has the 156 option a fit hint, "Don't like how it fits?", Change band photo, and closing the menu with the X.
- 2026-12-13: Request 170 app fix ready on recut-a (not yet committed). DM threads with a removed member stay for remaining members, read-only, with "(left the band)" and the composer replaced by a note. Rules R8.5 and chat-former browser test pass; the old build fails. Approved by the lead.
- 2026-12-13: Video 12 build-setlist re-take (824dd84, 2:13, 1d1150f4) approved by the lead under request 169. The "Want to…" opener is gone, the "linked" line appears once plus its confirmation, and only Add set break is ringed in the menu. Frames checked.
- 2026-12-13: Video 24c "Cancel a pending invitation" (1:15, d977931f) approved by the lead (requests 171–173). Video 23 invite, wrong-person fold-in (2:39): approved except one line, which becomes "Type Sam's name again, then tap Create invitation link."
- 2026-12-13: The add-song lesson's last line is now "Next: Fill in missing details." (5b9ff3f, 2:09, 915915cb). Approved by the lead. Republish-setlist is being re-filmed with the two "saved" lines merged and the Select all/none read-out cut.
- 2026-12-13: Video 14 republish-setlist (e94306a, 1:58, 1870f13d) approved by the lead under request 169. It has the gold handles, a single "saved as a draft" line and no option read-out. Its Help entry is added at integration.
- 2026-12-13: recut-a 551e1fe approved by the lead:
  - Video 23 invite (2:39, 09b8f610), with the wrong-person fold-in and "Type Sam's name again".
  - Video 24c cancel-invite (1:16, d977931f).
  - Video 24b remove-member (1:25, a51df8a8): request 170's line "Bandmates keep their direct messages with Jo. Jo can't see this band's chats." plays over Jo's marked row.
  - The request 170 app fix.
  A runs the full suite next.
- 2026-12-14: Video 52 flyer take 6 (7aca79e) passes its gates but went back to C before Rich saw it. The fixes:
  - the "Want to…?" opener
  - the muddled "two ways in" section
  - "In this example" said three times
  - the swap now says no need to save first (151)
  - the share screen's option read-out becomes one "why" line (152)
  - the duplicate Send-to-band-chat lines in the revision section (154/155)
  The flyer goes back to Rich after a re-take.
- 2026-12-14: 49 older browser tests still use "Rich" as a fictional test user. C will rename them in a separate commit, after settle-up.
- 2026-12-14: Video 54b chat re-take (ed862ff, 2:16) sent to Rich, covering requests 160–162. One flag for him: "To react, tap the message and pick one." plays over Sam's phone, while the other lines say "Sam taps…".
- 2026-12-14: Video 52b flyer re-take (8d632a8, 2:50) checked by the lead. All six script fixes are in. It is held until Rich finishes second-band v4 and chat.
- 2026-12-14: C's rename of the "Rich" test users will change only names, emails and variables in tests, not comments. A real-looking full name used as a test user becomes fictional.
- 2026-12-14: Video 58b settle-up re-take (4e3dff9, 1:51) checked by the lead. It covers requests 164–167: "The app doesn't move money," "record" pronounced as a verb, and the red dot on Sam's Pay tab. The option read-out at the end was replaced. Queued for Rich after second-band v4, chat and flyer.
- 2026-12-14: Video 34d second-band v4 (3496309) approved by Rich: "Approve that video".
- 2026-12-14: Video 54b chat re-take (ed862ff) approved by Rich: "Video approved". The "To react" line stays as it is.
- 2026-12-14: Video 53b gig-day re-take (f6b6244, 0:58, d08d329b) approved by the lead under request 169. It covers request 159: the purpose-first opener, the date-to-Tonight shortcut line, "The gig details are all on this page", and the setlist-key scroll-back cut.
- 2026-12-14: Video 52b flyer re-take (8d632a8) approved by Rich: "I thought I already saw the flyer gig and approved it".
- 2026-12-14: Video 56b pay (0cc9aab, 2:01, 9036a04f) and Video 57b pay-me (0cc9aab, 0:50, 943d8379, request 163) approved by the lead under request 169. Pay's opener is now "Split gig pay with the band right in the app, including subs and extra shares."
- 2026-12-14: Video 58b settle-up re-take (4e3dff9) approved by Rich: "Video approved". All five of Rich's re-takes are now approved.
- 2026-12-14: Video 24 announcement re-take (22f0b4e, 1:21, 7d2efe13) approved by the lead under request 169, with the agreed opener, no six-groups line, and "Take down for everyone, then Take down".
- 2026-12-14: New lesson "Notifications and reminders" (22f0b4e, 1:52, d9445e2b) sent to Rich for review.
- 2026-12-14: "Notifications and reminders" lesson (22f0b4e) approved by Rich: "I'm okay with that video approved". The "band app's Calendar" line stays. All of Rich's queued videos are now approved.
- 2026-12-14 (174): The flyer line "All the gig's details live here" mispronounces "live". It will be reworded to "This page has all the gig's details. Tap Make flyer." All scripts will be checked for words the voice can misread.
- 2026-12-14 (175): Create your band: the Add your logo and Add a band photo pills aren't clearly ringed or shown being tapped, and in the logo editor the first picture looks too big for the screen. The lesson will be re-scripted and re-filmed to current rules, and the oversized logo checked as a possible app bug.
- 2026-12-14 (176): Rich chose option A: "Go with option a we'll just roll out any fixes as updates". Tonight's release goes live as is. The flyer "live" fix and the Create your band re-take follow in a later update.
- 2026-12-14 (177): Rich: "Make all the fixes you recommended". The lead's review of overview, book-gig, flyer and create-band found more issues, and all fixes are being made: overview re-filmed with current screens at about 2:30, and its banner changed to "Watch the quick overview"; book-gig opener and event-type read-out; four flyer wording fixes; create-band brought to current style.
- 2026-12-14 (178): Rich asked for the same depth of review on every other finished lesson, and pre-authorized the lead to make any change that keeps the lessons consistent, without asking. A review of 29 lessons is under way, in three groups.
- 2026-12-14 (179): Logo default. Rich: new bands' logos should **not** start smaller. Instead, the app should explain that a big logo is trimmed on Home by design, not by error, and how it handles oversized photos. Three lines in the logo sheet were rewritten: "starts big on Home, like a poster… on purpose, not an error", "Cleaned up for you… cut it to a circle", and "Any size of image works". These are on branch logo-copy and will go in the next update.
- 2026-12-14 (180): Rich asked for a plan, as a PDF, covering:
  - splitting index.html;
  - a researched marketing plan (honest verdict on a weekly YouTube channel, a three-point plan);
  - a full notifications audit (who is notified, duplicates, dismiss and snooze, the rules);
  - what beta needs;
  - value-added items from the build history not yet built;
  - Facebook beta-tester posts (short and casual, a few tries);
  - what he's missing.

  Four research tracks ran. The PDF "The plan from here" was sent. The findings are recorded in CHECKLIST (Notifications audit and beta-readiness review, Dec 14). Decisions waiting on Rich are listed in §9 of the plan.
- 2026-12-14 (181): Rich asked for one up-to-date plan document holding everything (post changes, proposals, options), and for research on whether a lyrics module makes sense. He uses a separate lyrics app on a tablet with set-pace scrolling, and saw an app with lyrics lit in time (most likely Stage Traxx). Post 3 was dropped and rewritten for bandleaders (3a and 3b); post 2 now leads with scheduling and keeps pay. Recommendation: a stage view, not a lyrics library. Bands paste their own lyrics, with big type, a foot pedal, offline use, and auto-scroll that starts on the first press; chords and transpose next; the line highlight later. The plan PDF v2 was sent; it replaces v1.
- 2026-12-14 (182): App name. Rich asked for name ideas and whether Claude is the right source. Answer: Claude can generate and screen names; the final check is a USPTO search, domains and both app stores, plus a trademark attorney before charging. Shortlist: Bandroom (top pick), Load-In, Setbreak, In the Pocket. Taken names (another band app, another band app, another band app, another band app, another band app and others) were ruled out. Waiting on Rich.
- 2026-12-14 (183): Overview review, second pass (Rich, line by line):
  - Calendar: the key opens first (kinds of event shown, not named; the gig ticket ringed), then the next gig's date. "Gigs and rehearsals sit on one month" is cut. Sam's line: "Every bandmate sees the same dates. Here's Sam's phone: same gig, same rehearsal."
  - Flyer: the three start buttons get their own line.
  - Close lines: "Tap the X to close this screen." ("at the top right" makes the voice stumble; now the rule for every lesson).
  - Chat: "Bandmates can message each other right in the app." Band Chat or one member. Sam sends the band message on camera, and it arrives on Pat's phone.
  - Mates: "Manage your band's roster on the Mates tab." / "Everyone's here, with their photo." The Contact list is added (Marco, sound engineer).
  - Pay: the problem first ("can be a real headache"), then a tour of the tab (totals, New pay entry with extra or partial shares, reimbursement, the Pay log). The Who's owed / Settle up example is cut (it has its own lesson).
  - Ending: the overview stands alone. It ends on Help & tutorials, not "Next:".
  - Opener: "This is an app for running your band…" ("an", not "one"; the name goes in once chosen).
- 2026-12-14 (184): Overnight (Rich asleep, "make decisions … consistent with our main goal"):
  - film the overview;
  - re-film every lesson still saying "at the top right";
  - finish and review the lesson re-films;
  - integrate onto integ-g;
  - run the full suite;
  - prepare the live update for Rich's one GitHub approval in the morning.
- 2026-12-14 (185): Name chosen: **BandRoom** (one word, capital B and capital R; Rich: "Keep it"). Product-facing text only. Infrastructure keeps its oot / Out of Time names (repo, Firebase, Cloudflare, address, code keys). Rich's band stays "Out of Time". Overview opener: "BandRoom is an app for running your band, from booking to payday." Trademark clearance is still recommended before paid launch.
- 2026-12-14 (186): Setlist edit rights. Rich: only admins create, delete or reorder setlists by default, with a band toggle to allow everyone. Being built as "Who can change setlists: Owners and admins / Everyone in the band", default owners and admins, enforced in the rules. The rules change waits for Rich's GitHub approval.
- 2026-12-14 (187): Name on hold. Rich found a Google Play "BandRoom" app; a fuller screen also found bandroom.co.uk (a UK band diary app) and other BandRoom products. Recommendation: drop BandRoom. Rich will choose again from a properly screened shortlist (both app stores, the web including non-US band apps, domains, USPTO). The rename branch keeps the name in one constant and is held; nothing ships under BandRoom. The overview opener stays nameless: "This is an app for running your band, from booking to payday." ("an", and "payday" kept, per Rich). "Tap the X to close this screen." replaces "at the top right" in every lesson.
- 2026-12-14 (184, results): Overnight work done. Nothing was published.
  - Every approved lesson batch (base, show/pay, calendar/songs, people, the six "top right" re-films, the 3:38 overview and book-gig) plus the setlist setting were merged on integ-g and onto this branch (4a8faa9; app code identical to the tested 6782a01).
  - Full suite on the committed integ-g: unit, rules (140/140, both sets), switchover 4/4, and every browser file. The 17 browser failures were stale tests, not app faults (mostly the new setlist default); fixed in 6782a01 and re-run green. The rename branch is not merged.
  - The live update waits for Rich: it carries the setlist-setting rules change, so it needs his GitHub approval.
- 2026-12-14 (188): Rich chose the name **GigLine** (capital G, capital L). Quick screen: no app, company or mark called GigLine found; near-matches flagged to Rich (GigLink, an iPhone app for musicians; Michigan State's "Gigline" student-performer service). USPTO and domain checks are Rich's to run. Built on branch rename-gigline; ships with the next approved update.
- 2026-12-14 (189): Rich asked whether to ship the two name-leak fixes (setlist Word doc header "OUT OF TIME", chat downloads "OOT-…"). Recommendation: change both; they go out with the GigLine rename.
- 2026-12-14 (190): Rich is reviewing every lesson video on his phone in the staging app before approving the live update in GitHub. Video links sent; captions show only in the app's player.
- 2026-12-14 (191): Overview notes (Rich's phone review): "keeps the record" mispronounced (the noun was forced to the verb; that line now opts out); tap + New pay entry so Split gig pay and Request reimbursement are on screen while described; pay line names Venmo, Zelle or cash; the ending starts on Home, says tutorials exist, then shows Home ⋮ → Help & tutorials on camera.
- 2026-12-14 (192): Profile photo: show Zoom working (slide it, the photo grows and shrinks in the box) and the drag, not just describe them. Rich approved the lesson with that change.
- 2026-12-14 (193): Standing rule for every video Rich approves: it uses the new app name (GigLine) wherever the app is named and shows no "Out of Time" / "OOT" anywhere, on screen or spoken. Enforced by filming approved lessons on a build with GigLine and an OCR scan of every second of footage for the old name before a take is kept. First scan: settle-up shows "Out of Time never moves money" on screen and must be re-filmed.
- 2026-12-14 (194): "Invite your musicians" approved.
- 2026-12-14 (195): Bandleader quick start ("Show me" walkthrough), Rich's notes:
  - it moves on by itself, with enough time to read (no Next); Pause and Back on the card;
  - one card sat silent for 3 to 4 seconds ("I thought the thing froze");
  - inviting comes first and is shown step by step, then adding songs, then the rest as it was;
  - he asked for the phrase "Invite a member". The tour says "invite your musicians" and names the menu item as the screen shows it ("Invite a musician"). Renaming the menu item is offered as a choice.
  Built as a tour mode in the walkthrough engine (only the quick start uses it; walkthroughs where the member does the task still wait for their tap). Every card's voice is now fetched when the tour opens, which is the likely cause of the silent card.
- 2026-12-14 (196): Notifications lesson notes: say to tap the song's YouTube picture to listen before voting; "to choose what reaches you" becomes "to set notification preferences". The alerts walkthrough's last card says "These are your notification preferences" too.
- 2026-12-14 (197): Notifications lesson: "Each kind of message has its own choice" becomes "its own notification setting".
- 2026-12-14 (198): Every "Show me" walkthrough (Rich calls them quick start videos), from the Send feedback review:
  - open by saying what it shows ("Let's look at how to send feedback"), starting on Home and navigating from there;
  - say that it's interactive: the member taps through and types, it doesn't move on by itself;
  - Send feedback types an example into the box as a demonstration, then asks for the member's own words;
  - Send with an empty box says why ("There's nothing to send yet…") and offers Write my feedback or Cancel feedback.
  Built in the walkthrough engine, so every walkthrough gets it: an opening card on Home (Start), a "Tap <tab> at the bottom" card when the task is on another tab, "Your turn" on every card that waits for the member, and "Next step" for the card's own button (it was "Next", which every guide's words also used). The example feedback is cleared before the member's turn, so it can't be sent by mistake.
- 2026-12-14 (199): "Make it your band" (band-look) approved. OCR scan: no frame names the old app.
- 2026-12-14 (200): Change role: point to "What can each role do?" but don't read the roles out (asked before; the two lines describing admins, musicians and guests were still in). Replaced with one line: "Each role is explained here, whenever you want to check."
- 2026-12-14 (201): Remove a bandmate, rebuilt: from Home, show Jo on Mates; back on Home, say one app can hold several bands and each person can play in more than one, and ring the Bands button; Jo's phone shows Jo's three bands; then remove Jo from Harbor Street Band. Say what "stays" means: the band still sees what Jo sent in Band Chat, and the messages Jo sent Pat stay in Pat's chat with Jo, then show both. Pat's Bands button lists Pat's own bands, so Jo's bands are shown on Jo's phone.
- 2026-12-14 (202): Cancel an invitation approved.
- 2026-12-14 (203): Contacts video: open with "keep their contact information" (it's every way to reach them, not just a number); the preferred-method line says to pick their preferred way if you know it, or any way until you find out; show that both the number and the phone icon call; finish the copy-email thought (it goes on the clipboard so you can paste it into your phone's email app).
- 2026-12-14 (204): Second band video: when it says what each band keeps separate, include the calendar.
- 2026-12-14 (205): Second band Show me: the first card ringed an empty box where ⋮ should be, so it couldn't go on; Exit then landed on "Choose a band". Not reproduced in the test band yet; asked for a screenshot.
- 2026-12-14 (206): Suggest a song: the opening line is now "Suggest a song with the exact version you'd like the band to cover." (was "…with the exact recording you mean").
- 2026-12-14 (207): Working style: the bandleader stops the session to post notes; keep steps short so notes get through, and read every note before revising.
- 2026-12-14 (208): Suggest a song: after the three versions come back, say to tap a version's red ▶ to hear it on YouTube and check it's the version you'd like the band to cover; and if none is right, find the next three. The Suggest form had no way to the next three (only Add Song had More results), so it now has More results too: the next page of the same search, added under the first, no repeats. The lesson rings the ▶ (not tapped: a tap leaves for YouTube) and taps More results.
- 2026-12-14 (209): Suggest a song: the look-up filled length and lyrics but BPM showed "–". The app already looks up the tempo (Deezer, through the band's lyrics helper, on staging and live); the lesson's test had no helper, so it couldn't. The lesson now has one (named shortcut) and says "The app fills in its length, beats per minute and lyrics page for you", then "Anything it can't find, add later with Find missing details in Songs." Pat's song page shows the tempo too.
- 2026-12-14 (210): Suggest a song: show the album art in the picture box (not just the red YouTube badge), include it in what the look-up brings in, and say "tap the album art" to hear the song on YouTube. The suggestion card already used album art (looked up like Songs, iTunes by song and artist) with the YouTube frame as a fallback; the made-up song had none in the test. Sam's chosen version now shows its album art too (SUGG-ART-PICK), the lesson's test answers the art lookup with a made-up cover (named shortcut), and the lines say "…its length, beats per minute, lyrics page and album art" and "To hear it, tap the album art. It plays Sam's version on YouTube."
- 2026-12-14 (211): Suggest a song, the ending: when the accepted song shows in Songs, the Find missing details button was there too. Ideally everything is found while suggesting, so nothing is missing. It is now (length, BPM, lyrics page, artist; album art shows), so the button hides itself. The lesson says "Neon Tide is in the list, with all its details", shows briefly where Find missing details appears when a song has blanks (footage only), then "Suggest a song found everything this time, so the button stays hidden." The test checks the button is hidden.
- 2026-12-14 (212): Add a song, notes to do together: (1) open on the empty song list of a new band and say the aim is to bring in the songs the band already plays (not a suggestion); two ways, import all at once (the faster way; the bandleader's choice: the template filled in a spreadsheet, or a pasted list) and one at a time for one that was forgotten; show both; the import reads CSV (Excel and Sheets save as CSV) or a pasted list, not a Word file, so say "a spreadsheet, or a pasted list"; (2) say beats per minute with length and lyrics page (the lesson had no tempo helper); (3) "A green note says Saltwater Shuffle is added, at 3:29" heard like a clock time: now "A green note says Saltwater Shuffle is added." Other scripts' times are clock times (load-in), left as they are.
- 2026-12-14 (213): Import or paste songs: it's the preferred way, so it moves ahead of Add a song (now the one-at-a-time way). The import should find every detail up front (recording, length, BPM, lyrics page) so Find missing details ideally never shows; rework the video to show and say it. Done in code (IMPORT-DETAILS: the box is checked by default; the details sheet runs on the imported songs after Add) and in the Help order; script and test reworked; filmed once Rich finishes reviewing.
- 2026-12-14 (214): Import or paste songs approved in review. Changes: leave one detail not found in the import (so Find missing details shows at its end); the Find missing details lesson starts from that button on the Songs header (a detail wasn't captured during import), taps it to see what's missing and look again. Done in both scripts and tests (Harbor Lights' BPM is the one not found; the setlist playing-time ending is dropped as import now fills lengths).
- 2026-12-14 (215): Fill in missing details (old take), notes: (1) where the blue check marks and each detail's source are explained, beats per minute isn't named again; name it. (2) Drop the ending about the setlist's total playing time: setlists are the next video. Done: the check mark and source lines (now saying "beats per minute") moved into Import or paste songs, where the details sheet now runs; the reworked Find missing details lesson (REQUEST 214) has no setlist ending.
- 2026-12-14 (216): Build a timed setlist video approved by Rich.
- 2026-12-14 (217): Change order and send the setlist again: "The band won't see it" sounded like "see her"; say it plainly (the band won't see the revised setlist until it's sent). "Here it is on Sam's phone: still the order you sent" was unclear; say Sam still sees the original, unrevised setlist. Done: "The band won't see the revised setlist until you send it out." and "On your bandmate Sam's phone, it's still the original setlist." (shortened after the first take: its caption split left "changes." alone)
- 2026-12-14 (218): Same video: "Back on your phone, to send the new order": call it the revised setlist, not the reorder. Done: "Back on your phone, to send the revised setlist, tap the three dots again." The opening line's "the new version" also became "the revised setlist", so the video uses one name.
- 2026-12-14 (219): Rich finished reviewing Change order and send the setlist again (notes 217–218); moving to the next video.
- 2026-12-14 (220): Stage setlist and other ways to share: open with something like "there are many ways to share and use the setlist, let me show you a few", then the rest. Done, as two lines (15 words a line): "There are many ways to share and use a setlist." "Let me show you a few."
- 2026-12-14 (221): Rich finished reviewing Stage setlist and other ways to share (note 220); moving to the next video.
- 2026-12-14 (222): Your band's calendar: "Your own plans go here" is a bad sentence. Call it personal: each member has a personal calendar inside the band calendar, so band bookings and personal plans show together; no personal details are shared, bandmates only see that you're busy. Done: three new lines before "Tap the 17th, your dentist visit.": "GigLine gives each member a personal calendar, inside the band app's Calendar." / "You see the band's bookings and your personal plans together." (the gig and the dentist visit rung) / "Your personal details are never shared. Bandmates can only see that you're busy."
- 2026-12-14 (223): Rich finished reviewing Your band's calendar (note 222); moving to Find a rehearsal date everyone can make.
- 2026-12-14 (224): Find a rehearsal date everyone can make: "On the band's Home screen, tap Plan one in Calendar" is awkward and unclear. Done: "No rehearsal is booked yet. On the band's Home screen, tap Plan one in Calendar." (the button reads "+ Plan one in Calendar" under No rehearsal; its wording is offered to Rich as a separate change).
- 2026-12-14 (225): Find a rehearsal date (question + request): after a proposal is sent and some have voted, how do the proposer, admins and every member know it's still open? A voter who said yes on Monday should see on days 1–4 that others haven't voted, so the band can follow up; those who haven't voted should be prompted. Wants a reminder (button or banner) that stays visible to everyone, not hidden in a menu. Answer pending: checking what the app shows each role today.
- 2026-12-14 (226): Rich finished reviewing Find a rehearsal date everyone can make (notes 224–225); moving to Share a rehearsal.
- 2026-12-14 (227): Share a rehearsal video approved by Rich; moving to Book or change a gig.
- 2026-12-14 (228): Book or change a gig: the Home button reads Book a gig only while no gig is booked; once one is, it shows the next gig, and more gigs are booked from Calendar. Reword and redo. Done: "Add a gig to the band app's Calendar, so everyone sees it." / "With no gig booked yet, there's a Book a gig button on Home. Tap it." and, on Sam's Home after the gig is booked: "Once a gig is booked, this button shows the next gig, not Book a gig." / "To book more gigs, use Calendar at the bottom and pick the date." Rich finished reviewing this video.
- 2026-12-14 (229): Rich finished reviewing Bring in a sub for a gig (no notes); moving to the next video.
- 2026-12-14 (230): Staging, Show me "Fill in missing details" stopped at step 2 on Rich's band (every song complete): the sheet said every song has its details and the card waited for a Check button that wasn't there. "If it was designed to stop here … we don't need this." Fix: the walkthrough now follows the lesson (the Find missing details button on Songs → look-up → Fill → Still missing → Fill in → Save → Done), and with no blank anywhere it says "No song has a blank right now, so there's nothing to find …" and ends (new engine option endIf, voiced).
- 2026-12-14 (231): Staging, Show me "Vote on rehearsal dates" stopped at step 2 (no open proposal to vote on). Fix: it says "No rehearsal proposal is waiting for your vote right now. When one is, it shows here and on Home." and ends. Every walkthrough also now says "Not on your screen? It may not apply to your band right now. Tap Exit to leave." when a step's control hasn't shown for 12 s, so none can look broken.
- 2026-12-14 (232): Staging, Show me "Book a gig" stopped after tapping Dec 24, a date that already has a gig: the day's details opened, not the new-event sheet. Fix: the card now rings + Add event there: "That date already has something on it. To add a gig there too, tap + Add event. Or tap the X and pick an empty date.", and carries on from the sheet.
- 2026-12-14 (233): Staging, Show me "Gig day" opened with "Tap Tonight on Home.": a poor description (the card ringed reads NEXT GIG). Fix: "On Home, tap your next gig. It opens everything you need on show day: times, directions and the setlist." (voiced).
- 2026-12-14 (234): Flyer video looks shrunk. Finding: the video is the same size as the others (Home frames match); the Flyer editor itself uses 11-12.5px text, smaller than the rest of the app. Proposal (needs Rich's yes, with before/after pictures): raise the Flyer editor's text to the app's sizes.
- 2026-12-14 (235): Show me: Exit or Finish? And both dropped him on Home or Calendar instead of back in Help & tutorials. Fix: Exit leaves part-way; the last card shows only Finish (no Exit beside it); Finish and Exit both reopen Help & tutorials on the tab it was opened from, same group open, same scroll spot (GUIDE-RETURN).
- 2026-12-14 (236/237): Flyer video ending: explain WHY Update flyer appears. The venue calls and moves the show 8:00 → 9:00 PM; Pat changes it in the gig's details (now on camera: ⋮ → Edit gig → set time → Save changes → Save and tell); "The app knows the flyer now shows the old show time." / "So the flyer button now says Update flyer." Show time, not load-in, because load-in isn't printed on the flyer. Re-film after Rich is done reviewing the flyer video.
- 2026-12-14 (238): Flyer video, Sam's part: "On your bandmate Sam's phone, notice the red dot on Chat at the bottom." / "Something new was posted for the band. Sam taps Chat to read it." / "The new flyer, with the 9:00 PM show, is marked current; the old one, replaced." Rich done reviewing the flyer video: re-film queued.
- 2026-12-14 (239): "It's gig day: what do I open?" video approved.
- 2026-12-15 (240): "Band chat and direct messages" video approved.
- 2026-12-15 (241): Announcements: a leader who hides one (X) on their phone may forget it's still showing to the band; wants an end date when posting, auto-end the day after a gig it's about, a reminder to the leader of live announcements, and clarity on what members' X does. Done reviewing the announcement video. Proposal sent; awaiting Rich's choice.
- 2026-12-15 (242): Split the gig pay: a band with 10 or 20 subs would get a row for every sub. Rich's idea: one Subs drop-down; "think about it, don't take it as gospel". Built (SUB-PICK): band members only on the split; "+ Add a sub who played" opens a list of every sub (joined subs and subs paid before, one entry each, most recent first, with last paid date and last flat fee; search past 6); the picked sub's last fee comes back; "+ Someone new" for a first-time sub; a typed name matching a known sub becomes that sub. Lesson re-scripted (tick/pick); re-film after tests pass. Done reviewing the video.
- 2026-12-15 (243): "How to pay me" video approved.
- 2026-12-15 (244): "Too much to read": a short list of what's waiting on Rich, then process everything, filming the videos in an order where none undoes another. Done: all app changes landed before any re-take; one queue films import-songs, add-song, flyer, announcement, propose-rehearsal, republish-setlist, contacts, sub-gig, settle-up, create-band, join-band, second-band. Waiting on Rich: OK for the live database rules (announcement end dates); a screenshot of the second-band Show me if it recurs; go-ahead to publish live.
- 2026-12-15 (225, built): Open rehearsal vote on every Home (REHEARSAL-VOTE-HOME). Nothing booked: the rehearsal pill becomes REHEARSAL VOTE with the date and "Your vote needed" (red), "Waiting on Dana, Ed and Jo", or "All in · pick the date" / "All in · Pat picks". A rehearsal booked: a strip under the pills with the count. Tap opens the vote. "+ Plan one in Calendar" renamed "+ Plan a rehearsal". Test HV1 (three phones, dark and light pictures in samples/homevote). Propose-rehearsal lesson re-scripted to show it; Pat confirms from the Home pill.
- 2026-12-15 (203, 204, 212, 172, 193 follow-up from the independent audit): Contacts script now has all four wording changes; second band says "Each band's songs, calendar, gigs, chat and pay are kept separate."; import and add-song openers say bring in the songs the band already plays, all at once (fastest), and add a forgotten one one at a time; Bring in a sub gets "Sent it to the wrong person? Cancel invitation is right here."; settle-up, create-band and join-band re-filmed because their old takes still show the old app name on screen (scan: settle-up 29 frames, create-band 12, join-band 5). Flyer editor text raised to 12-13.5px (was 10.5-12.5), before/after checked in dark and light. Statuses: 217/218 (republish-setlist) and 224 (propose-rehearsal) were scripted and are now being filmed; 241 built (ANN-END).
- 2026-12-15 (245): Rich approved the live database rules change for announcement end dates (endsOn, forEvent). To be applied with the live publish, rules first.
- 2026-12-15 (246): "Don't add too much in your responses … you have an authorization to make the changes as I outlined so make them." Replies stay short; only decisions that need the bandleader are raised.
- 2026-12-15 (189, finished): the last "OOT-" file names (flyer image, all-setlists file, schedule/pay/library text, .ics and .csv) now use the band's own name in a private band, like the rest; the original band's app keeps "OOT". The "OUT OF TIME / Who are you?" picker only shows in the original app (accounts off), so no private band reaches it. Tests added for 205 (walkthrough started from Choose a band), 231 (nothing to vote on) and 232 (date that already has a gig).
- 2026-12-15 (247): "video 6 of 13 [Add a song], ended by closing with, Next, fill in missing details. I don't think that's right...we showed how to fill missing details within that video." Fixed: the Songs lessons now hand off in Help order, Suggest a song → Add a song → Import → Fill in missing details → Build a setlist. Re-filmed Suggest a song, Add a song and Import. The Help topic list had Import before Add (lesson list had Add first); both now Add first. Also regenerated the production rules files so they include the approved announcement end-date change (local files only, nothing deployed).
- 2026-12-15 (248): (video 7, Propose a rehearsal) "make the phrase Rehearsal Vote RED (Bold), so members don't ignore it." Done: the REHEARSAL VOTE label on Home, in the rehearsal pill and in the strip under the pills, is red, larger and heavier, in dark and light. Before/after pictures from HV1 (samples/homevote).
- 2026-12-15 (249): "yes, of course, re-film" (the other Next lines). Checked against the order Help actually plays: all other lessons already named the right next lesson (my count of 15 was against the wrong list). Made Suggest a song and Add a song say the exact Help titles, re-filmed them, and turned TS1 into a real test so a wrong Next line fails the suite.
- 2026-12-15 (250): The bandleader approved video 8 of 13, "Change the order and send it again" (republish-setlist). Also: "I won't worry about the Next Video item at the end of each video. You make sure you fix it and get it right." Owned by TS1 (real test) from now on.
- 2026-12-15 (251): The bandleader approved video 9 of 13, "Make and share a gig flyer" (flyer).
- 2026-12-15 (252): (video 10, Post an announcement) "put a red border around an announcement posted to Home tab". Done: the announcement card on Home has a 4px red border in place of the thin gold one ("thick enough … for the eyes to catch") (dark #ff5a78, light #d0204a), the app's needs-you red. Before/after in dark and light; video 10 re-filmed.
- 2026-12-15 (253): The bandleader approved video 13 of 13, "Mark people paid, or report a pay mistake" (settle-up): "just fix the next video at the end so it's correct." It is the last lesson in Help, so it now ends "That's the last lesson. You'll find them all in Help & tutorials." (was "That's Pay. …"); re-filmed.
- 2026-12-15 (254): The bandleader approved video 12 of 13, "Band contacts" (contacts): "fix the ending next...". It says "Next: Start or join a second band, and switch between them.", which is the lesson Help plays next; asked the bandleader what they expected before changing it.
- 2026-12-15 (255): The bandleader, on my question about video 12: "You're the freaking builder and consultant." Decided myself: Contacts already ends with the lesson Help plays next ("Next: Start or join a second band, and switch between them."), checked by TS1; kept. Lesson: decide endings myself and do not ask about them.
- 2026-12-15 (256): "the How To for iphone users should be up front when the app is new on their phone … deploy only on iphones … so it won't deploy on android. do it if you can." Built (js/oot-ios-install.js): on an iPhone or iPad (an iPad that reports as a Mac is recognised by touch), in a browser tab, in a band, once Home has settled and nothing else (sheet, guide, message) is on screen, "Add GigLine to your Home Screen" rises from the bottom with three steps; Chrome on iPhone and in-app browsers (Instagram, Facebook…) get their own steps. Not now: back in 3 days. I've added it: never again on that phone. Never on Android, never when opened from the Home Screen. Test IOSI1 (simulated phones; a real iPhone check is still needed). Pictures: samples/ios-install. Note: the icon saved to the Home Screen is still Out of Time's (BR-3, needs GigLine artwork).
- 2026-12-15 (257): Announcements: "i asked for a way to take it down, but still be aware that an annoucement exists … your solution was … another announcement telling me there's an existing annoucement … maybe a banner to flash once a day or once every 12 hours … come up with a better way … make it premium." Built ANN-TUCK: × shrinks the card into a gold 📣 button on the band bar (every tab; a count when more than one); no strip on Home. About every 12 hours on that phone, and again on the morning of its last day, opening Home drops the card down for 6 seconds with a draining gold line, then it tucks itself back. Touching it keeps it open; 📣 opens it any time; "Keep on Home" puts it back; tapping its text opens Announcements with it showing (leaders: Take down there). Ended or taken down: 📣 disappears by itself. For every member, not only leaders. Test ANN-TUCK (browser/anntuck.browser.test.mjs). Pictures: samples/anntuck. Video 10 (announcement) to be re-filmed for the new step.
- 2026-12-15 (258): "make this one a shiloette also" (a concert photo of a famous guitarist, 260 × 174). Tried two automatic cutout tools here; both gave shapeless blobs. Told the bandleader a clean silhouette needs an image tool and a bigger photo, and flagged that a recognisable famous player's photo and guitar could raise rights issues if used for GigLine's branding.
- 2026-12-15 (259): The bandleader sent four GigLine logo candidates (the kneeling guitarist, a singer in a mini skirt, and the two together side by side or overlapping) and asked for my opinion, and for it to go to "the designers" with their reasoning: they like the singer because "sex sells" and expect male players to be drawn to the app; they don't mind breaking traditional logo rules with two figures. No designer is reachable from this session, so I wrote a brief they can paste. Tested all four as phone icons (gold on blue, 200/96/48 px): the overlapping pair merges into one shape when small; the side-by-side pair still reads as two performers. Recommended the side-by-side pair (it says "band", not "solo singer"). Logo still on hold until they choose.
- 2026-12-15 (260): "Go with logo 3 that's the one" (my number 3: the singer and the kneeling guitarist side by side; their file GigLine-logo-1.png). Made the app icons from it, gold on the app's blue: icon-192/512 (rounded, see-through corners), icon-maskable-512 (figures inside Android's safe circle), apple-touch-icon (180, solid). Before/after: samples/app-icon. Staging keeps its own staging icon on purpose, so the two can't be confused on a phone.
- 2026-12-15 (261): "i want to see what the logos look like if the images remain black and white … the blue they currently sit in, plus three more options … including a white background … mock up … in an app page". Made phone Home Screen mock-ups (dark and light wallpaper) of five: blue with black figures, blue with white, white with black, gold with black, black with white (samples/app-icon/bw-mock-*.png). Then "share your thoughts on the logos" and "and the color": recommended gold with black figures. Their choice: "i like 4 and then 3 next" → the icons are now black figures on the app's gold (#F5C518 to #E8A800); white with black figures is the runner-up. They will design a larger branding image (logo plus the name GigLine) for later use.
- 2026-12-15 (262): The bandleader sent the finished branding image (the two figures over "GigLine", black on gold, 2000 × 2000): "use this one". Kept it in the repository (brand/GigLine-stacked-gold.png) for the sign-in screen, website and flyers. The app icon now uses the figures from this image (the designer's refined artwork), without the lettering: a phone prints "GigLine" under the icon already, and inside a small icon the lettering shrinks to a few pixels and makes the figures smaller (comparison: samples/app-icon/icon-from-branding.png). Using the image with its lettering as the icon is a one-step change if they prefer it. Showing it inside the app (sign-in screen) is a proposal: pictures first.
- 2026-12-15 (263): "use B when apppriate and use A when appropriate. i lke both.." (B = the figures-only icon, A = the full image with the name). B stays the phone app icon. A (a 480 px web copy, brand/GigLine-stacked-gold-480.png) now sits at the top of the first-impression screens: welcome (large), welcome back and an invitation (medium), sign in and create account (small). Other setup screens keep only the text line. Picture: samples/app-icon/branding-on-onboarding.png. Link-preview image (what a texted link shows) is a later proposal: it needs the live address.
- 2026-12-15 (264): "do with it" (go with the logo on the first screens). Before staging: the full suite and GitHub's checks found two failures. The migration photo check now leaves out the corner where both apps draw the social buttons. The Show me guides no longer keep the last card's ring for a moment on a new card (GD-QS-FLAKE).
- 2026-12-15 (265): "you're going to film it again for the live app yes? all videos need to be revised" Every lesson in Help re-filmed from today's app (the seven retired lessons skipped: not in Help). Each passed its gates (one tap a line, timing, drift, overlaps, old-name scan) and was sent one at a time.
- 2026-12-15 (266): The overview, rewritten line by line from the bandleader's notes: each Home shortcut ringed while it is named; announcements reworded; Chat shown as a tab with its red mark only; Calendar's key, Dec 19's yellow ticket, shared events and Personal Events, then Sam's phone with the gig only (no Dec 16 rehearsal); the gig's details with load-in and show time ringed one at a time (each time now its own span in the day card, escaped; no visible change); the flyer maker described, its options not shown; Songs' two ways to fill; Setlists as a tab only; the reorder and second chat part removed; Mates profiles and contacts, Marco held two seconds; Pay ends at the Pay log; Help with every group closed, Start here opened two seconds and closed. Shortcut named in the test: Help & tutorials opened once off camera, Start here closed, through the app's own screens.
- 2026-12-15 (267): "make sure and check pronunciation so i don't have to send it back" Every line of every lesson phonemized and read. Fixed in narrate.py (captions unchanged): times ("6:00" was "six zero zero"; now "6 o'clock", "5 30", "from 8 to 9 PM"), "use"/"uses" as the verb, "invite link" stressed IN-vite, "Okafor" oh-KAH-for, and "$300, and" (was "300, dollars and"). The seven lessons already filmed with those words were re-filmed.
- 2026-12-15 (268): "there's no video on how to make a flyer?" There is: "Make and share a gig flyer" (Help → Gigs). Proposed trimming it to the bandleader's outline (share described not tapped; the show-time change cut to one line); waiting for the yes.
- 2026-12-15 (269): "trim it to my outline yes … I want to see all revised videos in the live app" The flyer lesson trimmed: make the flyer from the gig, a busy first photo swapped for a better one, Save; sharing described (Share and Send to band chat ringed, not tapped); one line that the app asks for an updated flyer when the gig changes; the closing line still names "It's gig day: what do I open?". The show-time change, revised flyer and Sam's chat were cut. Live: waiting for the word "publish" (rules first, request 245).
- 2026-12-15 (270): Overview notes, round two (more may follow; filming waits): the setlist opens on camera ("Tap Pier Street Set to open it.") and stays open while "For a deeper dive, see the setlist lessons" is said; Sam's profile opens on camera with phone, email, address and birthday (Sam filled them in off camera on Sam's phone through Mates); after the Contact list opens, "There's Marco Ruiz, your sound engineer." with Marco held a few seconds before Pay. Contacts section of Mates: redesign options being drawn (dark and light, beside today's) for the bandleader to choose; no change until chosen. Noted for the same proposal: Birthday shows as "04-12"; "April 12" would read better.
- 2026-12-15 (271): Overview Pay, rewritten from the bandleader's notes: "Working bands know how tricky it can be to manage gig pay. GigLine makes it easy, repeatable and trackable. GigLine does the math and keeps the record. Tap Pay." Band total and Your cut each named and ringed on their own; Who's owed tapped open, held, closed; New pay entry opened with both choices shown (Request reimbursement seen, not talked about); "The Pay log holds all gig pay activity, to review anytime. Tap Pay log." opened and held two seconds. The Help & tutorials ending kept as it is ("keep that").
- 2026-12-15 (272): "For contacts I'll go with C but the background is way too dark, lighten it up a little." Mates' Contacts is now one address-book card (css/oot-contacts-card.css, js/oot-contacts.js _ootContactsPillText): the divider keeps its gold line with a star (the header already says ROSTER & CONTACTS); the card reads CONTACTS with the band's contact picture on the left, how many contacts, and up to two of their roles as gold chips (+N for the rest); opened, the card, the list and a full-width + Add contact sit in one gold frame. Lighter blue than the mockup. Narration in the overview and the Band contacts lesson now says "Tap Contacts."; both re-filmed. A filming of the overview with the old card was stopped.
- 2026-12-15 (273): Contacts clarified: "lighter" meant the opened list where the contacts are kept; the CONTACTS header card stays dark (not black) with a bolder title, so the eye reads it as the header and the list as different. Done: header card deep navy with a bigger, bolder gold CONTACTS; opened list a lighter blue; light mode a cream header over a white list. Overview and Band contacts re-filmed.
- 2026-12-15 (274): "open Sam Okafor, his birthday says 04-12 … you indicated you were changing that" The overview video was current; "April 12" had only been proposed (BDAY-FORMAT). Now done: a mate's profile shows the birthday as "April 12" (display only; the saved value is unchanged). The overview test checks it; overview re-filmed.
- 2026-12-15 (275): Overview Songs → Setlists too abrupt: the CSV line now lingers two seconds; setlists open with "Let's talk about setlists." ("Setlists are part of every gig." removed), then "GigLine makes setlists easy to build, change and share."; the open setlist is held one more second before the next tab (the bandleader said "chat"; the next tab after Setlists is Mates). Overview re-filmed with request 274.
- 2026-12-15 (276): Overview Pay: while Who's owed is open, a new line: "Watch the Pay lessons to learn how to record a payment and clear what's owed." the list lingers another second, then closes.
- 2026-12-15 (277): Overview ending extended. After Help & tutorials closes, the GigLine logo fills the screen: "Welcome to GigLine, built for bandleaders like you to run the whole band. We hope you enjoy exploring and using the app. We'd love your comments. Here's how to send them." Then Home ⋮ → Send feedback → I have an idea → a note → Send → "It goes straight to the GigLine team. We read every one." → Done, and the logo again: "Thanks for watching. See you at the next gig." "Every band should be able to send feedback": Send feedback is now in every band's ⋮ menus, not only beta bands (app and database rules; the live rules change goes with the next publish, approved here). Feedback wording says "the GigLine team" instead of a first name, since every band now sees it.
- 2026-12-15 (278): "Include the logo and GigLine in the opening of the overview as well." The overview now opens on the GigLine logo: "Welcome to GigLine, built for bandleaders like you to run the whole band." then Home: "Here's a quick tour of GigLine, from booking to payday." The ending keeps the logo, the comments invitation, Send feedback, and "Thanks for watching." (the welcome isn't said twice). Also asked: show in the Out of Time app, where it fits, that Out of Time is part of GigLine (the band still calls it the Out of Time app); placement drawn as a proposal first.
- 2026-12-15 (279): The bandleader chose C for "Out of Time is part of GigLine": an opening screen, not a badge on Home (A, "too busy") or a separate card (B). Built for every band, beta too: the band's own logo and name, "PART OF", then the GigLine mark (GigLine alone, large, on a first visit or for a band with no logo yet); about two seconds while the app starts, then it fades into Home on its own; only on a fresh start, never when switching back to the app; it never blocks a tap. Kept off Home (no room under the logo; to the side would spoil the centred look). Also asked: a small GigLine logo in the Help & tutorials header; added beside the title.
- 2026-12-16 (280): "Publish". 9fb8216 published to the band's app after all 10 checks were green: rules first (announcement end dates; Send feedback for every band), approved on GitHub, then the app (opening screen, GigLine mark in Help, Send feedback in every menu, updated overview and lessons). Proof still open: a non-beta band sends feedback on the live app and it shows in the Beta Dashboard.
- 2026-12-16 (281): Phone alerts when the app is closed: "write the alerts plan of the three scenarios … you make the call … free as long as it works well … don't limit our ability to grow … I do care a little about security." Plan in ALERTS-PLAN.md. Call: the free Cloudflare relay + OneSignal now (already built and tested; Firebase stays on Spark; no database key in the relay), then move the sender into Firebase at paid launch, when Blaze is needed anyway.
- 2026-12-16 (282): "Start step 1" (ALERTS-PLAN.md). Step 1 done in code, on the local test databases with fictional bands; no real phone yet (step 3). The relay: taps open inside the app at the live address; each gig shows one alert (the newest); every band's choices fit in one or two tags; new alerts for a new gig, an announcement, band chat, a direct message and a published setlist, each read and worded by the relay from the record; only a gig or rehearsal change or cancellation breaks quiet hours and On stage. The app: no old "Turn on notifications?" banner in a band; Sign out takes the phone off alerts; no alert for the band you have open; Got it clears that gig's alert; "Messages and requests to me" says what it covers; tapping a chat alert opens that conversation; on an iPhone in Safari, Show me how opens the Add to Home Screen steps. Tests: relay PW1–PW18, browser AL1–AL3. Left open: CHAT-ALERT-CLEAR, SUGGESTION-QUIET-ALERT. Next is step 2 (the bandleader: free Cloudflare and OneSignal accounts).
- 2026-12-16 (283): "step by step provide me links. what's the hold up" (alerts step 2). Sign-up steps for Cloudflare and OneSignal sent. The bandleader already has Cloudflare (the live app's `oot-push` worker stays untouched). The staging deploy now puts the relay on Cloudflare as `oot-staging-push` and points staging at it, once GitHub has the Cloudflare token and account ID and the staging OneSignal App ID; the OneSignal REST key goes only into the worker's Cloudflare secret box, typed by the bandleader. Bundling checked locally with wrangler (dry run).
- 2026-12-16 (284): Alerts step 2 part A done by the bandleader, two steps at a time ("provide two steps at a time"). Cloudflare token "GigLine staging relay" (Workers only, no zones, expires in a year) and account ID saved as GitHub secrets; OneSignal web app "GigLine staging" (site https://oot-staging.web.app, Same origin click, no welcome alert, only a Custom link prompt so OneSignal never asks on its own) with its public App ID saved as a GitHub variable. The live "Out of Time App" and the live oot-push worker untouched.
- 2026-12-16 (285): Alerts step 2 finished. The staging deploy put the relay on Cloudflare (two paste slips, an address around the account ID and a line break in the token, are now cleaned up by the workflow); staging verified pointing at it. The bandleader made a OneSignal REST key "GigLine staging relay" and typed it into the worker's Cloudflare secret `ONESIGNAL_REST_KEY`; it never came through chat or GitHub. Next: step 3 on real phones.
- 2026-12-16 (286): "let's do the galaxy test now". First real-phone alert: Mr. Magoo (a test account on the bandleader's Galaxy, joined to OOT Staging Band by invitation) got "Save and tell" for Melissa's Christmas party on the lock screen as a Chrome alert; tapping it opened the gig with Got it. Fixed on the way: the relay now logs OneSignal's answers (status codes only) and keeps Cloudflare logs on across deploys; the OneSignal key was re-made. Found: INVITE-LOST-ON-SIGNUP. The staging gig's show time was set back to 8:00 PM.
- 2026-12-16 (287): Galaxy lock-screen check: "i got two notices on my phone...one took me to the app box where i tap confirm. the other is the chat tab". One Save and tell sent two alerts (the gig change and the automatic "📌 Gig updated" band chat line). Fixed: that chat line no longer sends its own alert (PUSH-GIG-CHAT-DUPE, relay test PW19). Also recorded: catch-up banners flash too fast to read (CATCHUP-TOASTS-FAST) and a new rehearsal sends no alert (REHEARSAL-ADDED-NO-ALERT).
- 2026-12-17 (288): Galaxy re-check on staging d11d2d3: one Save and tell now gives one alert (heard, then found in the pull-down list; tapping it opened the gig with Got it). With the phone dozing (Always On Display), the alert sounds but shows no text; that is the phone's lock-screen setting (Icons), not the app.
- 2026-12-17 (289): Galaxy checks, "lets move on...it's working fine". New gig alert works (opens the gig). Band chat alert works once the app isn't on the phone's screen (the app keeps alerts quiet while it is open, by design); tapping it opens Band chat. Fixed the "0 members" under the band chat name (CHAT-ZERO-MEMBERS).
- 2026-12-17 (290): Galaxy install and alerts, "worked". Installed from Chrome (Install) onto the Home Screen after turning on Samsung's "Add new apps to Home screen"; alerts stopped after removing the earlier copy (relay "sent 0 unavailable 2") and came back after My notifications → Turn on phone alerts. Recorded ANDROID-INSTALL-HOME and ALERTS-LOST-ON-REINSTALL. Galaxy part of alerts step 3 done.
- 2026-12-17 (291): Overview video notes: "I don't want to start with the announcement"; first set the stage: whose phone (the label at the top), the band's name, the role pill ("why doesn't Pat's phone say Pat, why does it say owner"), the Bands button and the bell; say up front that the tour moves between the bandleader Pat's phone and the member Sam's phone; keep it short. Announcement last on Home, one short line ("post announcements to the whole band", ringed). Then follow the tab order as shown: Home, Calendar, Songs, Setlists, Chat, Mates, Pay (Chat was second). Draft script sent for a yes before filming.
- 2026-12-17 (292): Overview: "Bands switches between bands you play in is not a good sentence at all ... delete that whole sentence" → "Multiple music projects can be managed within GigLine." then the button tapped, its list showing two bands, held with nothing more said, and no band tapped; the rest as planned, tabs in bottom-bar order. Pat leads a second band (made off camera), so the button reads Switch on screen and the line says "Tap Switch to move between your music projects."
- 2026-12-17 (293): Overview re-filmed with requests 291 and 292 (two phones, whose phone, band name, role pill, bell, two bands under Switch; tabs in bottom-bar order). 5:59, 18.2 MB (crf 28). Sam's idle phone lost ~7 s of video tail in two takes; the roll check now lets the drift markers decide for marked lessons (both phones' markers lined up within 0.05 s). Shortcuts: two fictional bands seeded through the app between cuts; Back taken off camera.
- 2026-12-17 (294): Overview notes: "The transition from chat to mates is too quick ... take a break and move to the next one"; in Chat, open the band chat to show the message just sent and linger a few seconds, then move to the next tab.
- 2026-12-17 (295): "The pronunciation of Sam's last name is incorrect the accents on the first syllable" → Okafor said OH-kah-for in narration. Then "Done with my review".
- 2026-12-17 (296): Overview: "put a personal event on Pat's calendar ... it's purple ... when you go over to Sam's calendar ... point out ... everything that's on Pat's calendar is on Sam's calendar except the personal event which is private to Pat"; say it tight, then continue.
- 2026-12-17 (297): "Overview is ready ... lets get the video loaded on the original app and get the original app updated". HELP1 now waits for the overview's opening line (Home moved to 0:47). Publish waits for the bandleader's "publish" once all checks are green.
- 2026-12-17 (298): "Stop the presses" (publish held). Overview Songs revision: after "one at a time", the rehearsal scenario (someone can't remember how a song starts; tap the album art to open the band's YouTube version, pointed out, not set up), then tap the song to see its details and edit them, then "many more features ... see the song lessons", then move on.
- 2026-12-17 (299): "Overview is ready" (6:38, 11fe4b4).
- 2026-12-17 (300): "i want the logo to be at the top of the home menu when the menu opens. tapping the logo should go somewhere, maybe? email, suggestions, website (if we had one), instagram, youtube channel...thoughts? use the full logo if it'll fit and look good, if not, use the logo without the name." (Publish still waiting for "publish".)
- 2026-12-17 (301): "take C and move the existing logo and use the logo with gigline and put the logo in the center like B." Read as: the right-hand mockup's header (Menu, band name, X), with the full GigLine logo centered on top; picture first.
- 2026-12-17 (302): "one more.line up all 5 togehter.  take B and add GigLIne to the right of the small logo.  center it relateive to the small logo from top to bottom clear?" Read as: option E = B with the GigLine word to the right of the small logo, centered top to bottom; picture of all five, nothing built.
- 2026-12-17 (303): "Build E" Built option E in Home ⋮ (GigLine mark + name, centered), homemenu test extended; tap target still open (MENU-LOGO-TAP).
- 2026-12-17 (304): "publish" Published f48c87e to the band's app (overview 6:38, Home ⋮ option E, everything on staging) after all 10 checks passed.
- 2026-12-17 (305): band text for swapping to the GigLine icon (iPhone + Samsung), given in chat.
- 2026-12-17 (306): tutorial questions (personal events, no Calendar heading, flyer, notifications, sharing, rehearsal proposals, new band / several bands, subs, song autofill) and "prepare a document ... structure of the tutorial ... main topics ... make sure your list is thorough". Made the Tutorial map page; no lesson or menu changes yet (Rich: "hold off").
- 2026-12-17 (307): "what are we missing ... create a proposal ... have a second set of eyes look at it ... share with me that document so I can review it and approve it and then ... revise, edit, add, reorganize tutorials". Draft, independent review against the app, revised Tutorial change proposal (61 lessons, 11 headings, 3 phases) sent for approval. Nothing built yet.
- 2026-12-17 (308): "Yes I approve the revision" + asked whether members must reinstall for new tutorials (answer: no, updates arrive on their own). Starting Phase 1.
- 2026-12-17 (309): "Just keep working on this ... make decisions ... unless it's really critical". Phase 1 under way: Help in 11 headings, three retitles, Change or cancel a gig re-filmed (it showed the test build's "phone alerts aren't set up" toast; now filmed with alerts on every phone, as a band has them).
- 2026-12-17 (310): "Don't Change still has a capital t ... you built a fix ... apparently that's not working". The fix (Fix capitals) only ran when a leader tapped it in Songs ⋮. Now it runs by itself when a leader's Songs list draws (CAPS-AUTO), and pasted titles are fixed as they come in (CAPS-PASTE). Reaches phones at the next publish.
- 2026-12-17 (311): "how does that update across all phones work" (a bandmate filled details; the leader's Find missing details still read 88). Answer: Fill saves to the band for everyone at once; the count is songs with any blank, and the live app has no BPM lookup, so nearly every song keeps a blank BPM. Asked: count only songs the app can still find something for (FIND-COUNT).
- 2026-12-17 (312): "does the app notify any band members that the details [are] updated ... should we ... is [it] tracked ... in the What's new". Answer: no alert, and not recorded anywhere a bandmate sees; What's New lists app updates, not band actions. Recommended: no alert (housekeeping), but a line in Band activity (FILL-ACTIVITY). Also found What's New would have shown the Dec 17 notes again at the next publish (fixed: dated 2026-12-17, new notes for this update on top).
- 2026-12-17 (313): "rethink the sentence that ends with the review tab ... communicate that the online lookup executed, it worked, but there's still some items" + "just implement the change as you just outlined and I will send you a CSV". Built FIND-COUNT (✓ Lookup done · N of M details filled · See what's left → What's left to add, one button per missing detail). The CSV (88 songs: 80 BPM, 74 lengths blank) showed the lookup does find songs like Don't Change (4:24), but "MusicBrainz busy" answers were saved as "not found" (LOOKUP-BUSY, fixed: they're asked again). Also seen: titles cut short in the old app (TITLE-TRIM), songs with two studio versions to choose from, obscure songs; the CSV has no lyrics column (CSV-LYRICS).
- 2026-12-17 (314): "check and revise ... what's next ... any song video ... the overview video needs to incorporate the new looks". 13 lesson endings re-said to name the next lesson in the 11-topic Help (TS1 strict again), song videos checked (only Fill details and Import songs show the new lookup line; both re-filmed), overview re-filmed (6:39). Four CI tests that still used the old Help headings fixed.
- 2026-12-17 (315): "Review all the videos one more time, have a second set of eyes review, list any issues, repair, review again ... when you and your review team are satisfied I approve ... do not wait for me". Review round 1: 31 lessons in Help, every spoken line checked against its frame by four independent reviewers. Read as approval of the video fixes, not a "publish" (the band's live app is updated only on "publish").
- 2026-12-17 (316): "The overview shouldn't end with next lesson ... the overview ending is welcome to GigLine, designed for bandleaders like you ... introduce the videos below and make a suggestion on where to start and show the logo". Overview stays exempt from the Next: rule; it closes on the GigLine logo: welcome line, the lessons listed below it in Help, start with Start here. Send feedback moves before the close.
- 2026-12-17 (317): "I don't want you to mention all the options when you drop down menus ... create some hard rules ... encoded wherever you encode them ... open the menu, show them ... say something like as you can see there are numerous other options". HARD RULE 1 in TUTORIAL-STYLE.md (new HARD RULES list, pointed to from CLAUDE.md): open the menu, say "You can explore the other options any time, or find lessons in Help & tutorials." over it, then tap the one item. Enforced by tutorial-kit menuRuleProblems (checkScript) and unit test TK-MENU; the 5 lessons not in Help are marked retired. "Dismiss the menu" read as: pause on the open menu so it's seen, then tap.
- 2026-12-17 (318): "Of the three serious items number three go ahead and fix that one change it how you see fit" (Suggest a song's faked "Find missing details (1)"): the faked part is cut from the lesson.
- 2026-12-17 (319): "Not this menu does more ... other menu options can be explored, find the tutorial for help". The menu line (HARD RULE 1, MENU_INTRO) is now: "You can explore the other options any time, or find lessons in Help & tutorials."
- 2026-12-18 (320): "Yes I approve your most recent menu reference sentence" (open the menu, hold it open over the menu line, tap one item; never closed and reopened). MENU_INTRO approved as is.
- 2026-12-18 (321): "Yes publish". Publishing aa11d0a to the band's app (three tutorial review rounds, 12 re-filmed lessons, menu hard rule, overview logo close, Find missing details updates). All 10 checks green; database rules unchanged since f48c87e, so no rules approval needed.
- 2026-12-19 (322): Overview notes. Calendar: the date opens a summary; tapping it opens the full gig page ("where you edit the gig, share it and more"), and the flyer is made from there. Flyer: "fills itself in, using your band's photo", then Use a photo → Choose a photo → Use this image, and the new photo shows with the gig's details on top (shown, not explained); "Or print paper flyers for distribution." Songs: CSV or one at a time (said, not shown); the rehearsal scenario reworded; "Now let's view a song's details. Tap Mustang Sally."; "Explore song details in the dedicated song lessons." Setlists: the Dec 19 gig at Pier Street Hall ringed on the card, 5 songs just under 18 minutes, opened, the album art, then its ⋮ shown with add or remove, rename, reorder and share ringed (overview-only exception to the menu rule, the bandleader's ask). Chat: "See the chat lessons for more", then back to Home; Mates named over Home, then "Tap Mates." Contacts: the phone and text icons ringed as they're named. Pay: "cumulative pay is reported here"; New pay entry opens and both choices are ringed. Every "Tap the X" line removed (screens close silently). Pronunciation: YouTube (YOU-tube) and Okafor (OH-kuh-fer). Flyer: kept the app's band-photo start (the bandleader: "keep the photo in it but let the viewer know it self-populates… then tap to change").
- 2026-12-19 (323): "That's good let's load that up and get it to the app" (the 8:20 overview, b9e6efa; CI green, staging deployed, rules unchanged). Waiting for the word "publish" before going live. Also asked where Send feedback is captured and whether it needs an email: today it is saved in the database and read in Home ⋮ → Beta Dashboard → Feedback; nothing is emailed. Proposed: a phone alert to the GigLine team on each new report (free, uses the existing alerts), email later if wanted.
- 2026-12-19 (324): "Publish". Publishing b9e6efa (8:20 overview) to the band's app; rules unchanged.
- 2026-12-19 (325): "Build phone alerts for feedback" ("We should do an email as well not now"). Each Send feedback report now alerts the GigLine team's phones: "GigLine feedback · An idea" with the musician's first name, band and words; the sender's own phone never gets it. The alert sender reads the report as the sender (theirs, just sent) and takes the team from its own setting (FEEDBACK_ALERT_UIDS, passed by the staging deploy from the GitHub variable STAGING_FEEDBACK_ALERT_UIDS), never from the request. Tapping it opens that report in Beta dashboard → Feedback, even though the team member isn't in that band. Relay test PW20, browser test FBA1. Works on staging once the variable is set; on the live app once alerts step 4 (the live relay) is done. Email: later (FEEDBACK-EMAIL).
- 2026-12-19 (326): "make that tappable and open the comments" — the GigLine logo at the top of Home ⋮ now opens Send feedback (MENU-LOGO-TAP). Looks the same; homemenu test HM-GL-TAP and FBA1 tap it.
- 2026-12-19 (327): On the live app, Songs → Find missing details reached about 76 of 85, and an hour later every song showed its blanks again. Cause (from the code, no live data read): the check keeps everything in memory and saves nothing until it finishes and Fill is tapped; the list of songs already looked up is also saved only at the end. If the app closes, reloads (an update, or the phone clearing it in the background) or the phone sleeps before Fill, it all starts over. Nothing was lost from the band's songs; the found details were never saved. Proposed fix (BULK-SAVE-AS-YOU-GO), waiting on the bandleader.
- 2026-12-19 (328): "Yes" to BULK-SAVE-AS-YOU-GO. Find missing details now saves each clear match for a blank as soon as its song is checked (never changing what the band has), remembers the song as looked up right then, and keeps only choices (two versions, a value different from the band's) for Fill. A check cut short keeps what it found, and the Songs tab's button checks only the rest. Shows "N details saved so far" while it runs and "✓ Saved" on each saved detail. Tests: LOOK5 (reload mid-check), LOOK1/2/4, STILL1, GD-FILL; the Show me guide's two lines re-voiced; the Import songs lesson re-scripted for re-filming.
- 2026-12-19 (329): Rich's live check sat on "Checking 54 of 87 · My Sharona…" overnight. Cause: a lookup request that never got an answer (weak signal, or the phone asleep mid-request) had no time limit, so the check waited for ever. Fix (BULK-STUCK-SONG): each provider request gives up after 20 seconds, and each song after a minute counts as "Couldn't check this one just now"; the check carries on, and the next run checks it again. Test LOOK6 (one song's requests never answered). Note: a web app pauses while the phone is locked or the app is in the background; with save-as-you-go (327) what was found is kept and the next run picks up the rest.
- 2026-12-19 (330): "publish" — 6cc4d6a live (requests 325–329: feedback alerts, tappable menu logo, Find missing details saves as it goes and skips a stuck song, re-filmed Import songs lesson). Rules unchanged.
- 2026-12-19 (331): Rich's Find missing details on the live app: 18 songs "Not looked up yet", most songs missing BPM, and the counts don't agree. Causes: (1) MusicBrainz answered "busy" for 18 songs; busy isn't "not found", so they stayed not looked up. Fix (BULK-BUSY-RETRY): the check asks MusicBrainz more slowly after a busy answer, and at the end tries the busy songs again after 30 s, then 60 s; any still busy are named ("couldn't be checked: the song database was too busy"). A song that never answered isn't retried in that check. Test LOOK8. (2) BPM: Deezer has the tempo for most of the band's songs (checked against the real Deezer with the current helper code: Love Shack 133, Johnny B. Goode 164, Don't Change 163, Gimme Some Lovin' 150), so the live helper is most likely the Dec 8 copy (strict search only). Fix (BPM-RECHECK): the helper now answers ver 2; the app trusts a BPM "not found" only from ver 2, and BPM "not found" memories from before are asked again. Rich's step: paste the newest worker.mjs into Cloudflare (LYRICS-HELPER-BPM-DEPLOY.md). Unit tests LOOK-U14, BPM-RECHECK. (3) The counts: the button counts songs not looked up yet (18), the line counts details (267 of 352), "need a length" counts lengths (17); recorded as FIND-COUNTS-CLEAR for a wording proposal.
- 2026-12-19 (332): "I press the stop button but that doesn't appear to have any effect… give a recognition or a confirmation." Stop waited for the song being checked (up to a minute) with no sign. Fix (STOP-NOW): Stop ends the check at once, the sheet says "Stopped. Checked N of M songs. Saved …", a toast says "Stopped. N details saved." Test LOOK7.
- 2026-12-20 (333): "Publish" — 488bb6e live (requests 331, 332: busy-song retries, Stop at once, old BPM misses asked again). Rules unchanged. Rich asked for the helper paste steps (BPM-RECHECK).
- 2026-12-20 (334): "seems to not be finding things… is slow" → "lets stop, save and then rewrite code that makes it go faster"; "i don't want to enter by hand". (1) BPM-FAST: a song missing only its tempo (artist, length and lyrics page there) asks only the tempo helper, no MusicBrainz or YouTube, with a 0.4 s gap between such songs. Test LOOK9, unit BPM-FAST. (2) BPM-SPELLING (helper): Deezer's spelling often differs from the band's (Jumpin' / Jumping, Rock 'N Roll / Rock and Roll, Ex's & Oh's / Exes and Ohs, "Crazy Little Thing" for "… Called Love"); a looser match after the exact one, the artist still required. Real Deezer, 14 of the band's titles: 12 tempos (was 10); the other 2 are listed with tempo 0. Test LW11. Rich pastes the helper once more.
- 2026-12-20 (335): "Publish" → 2b04cf2 published live (faster BPM check BPM-FAST; helper BPM-SPELLING already pasted as version ed17bd65). Workflow success on 2577ea1. Next: Rich reruns Find missing details on his phone.
- 2026-12-20 (336): "take a step back … rethink if there's a better way … I can't send this app out and ask people to pay … when the feature works like this". Diagnosis given (not built): MusicBrainz first, 3-5 requests a song at 1 a second and often "busy" for browsers; YouTube search spends the daily allowance; one song at a time; values that exist nowhere stay "missing" forever; three different counts. Measured: Deezer alone through the helper, 4 songs at a time, 20 of the band's titles in 5.8 s (17 tempos, 17 lengths; Jenny 7:56 is a long version, so lengths need a check). Proposal FIND-REDESIGN, waiting for Rich.
- 2026-12-20 (337): Rich approved Plan D ("Yes I like that plan … eventually that's a good idea"); asked what to do with the band's songs meanwhile (answer: type nothing; Step 1 finishes them). Step 1 started.
- 2026-12-20 (338): "build this process into the songs tutorial … is there a standalone fill tutorial … highlight the benefit … talk about the privacy and protection … economy of words … maybe build some clips". Reviewed: the standalone lesson is "Fill in missing song details" (fill-details, Songs group). Plan: re-film it when Step 1 ships (speed, honest finish line); add the shared song list and its privacy line when Step 3 is built (a lesson shows only what the app does). One line in Import songs: details fill themselves.
- 2026-12-20 (339): Rich clarified: the tutorial point is the shared song list ("almost like peer-to-peer sharing … demonstrates the benefit of not only that process but this app"). Proposed: build the shared list right after Step 1 (before the ear check); fill-details lesson closes on it with a privacy card; one beat in the Overview. Draft words: "When one band confirms a song, every GigLine band gets it instantly. The more bands, the smarter it gets. Only public song facts are shared. Your notes, setlists, members and original songs stay private." Waiting for Rich; the database rule change needs his yes.

## 340 — Dec 20: Rich deployed the new helper (/song, 362 lines) and said "publish"
- Published f1e8908 (FIND-REDESIGN step 1: one helper call per song, four at a time, finish line). Rules unchanged; all 9 CI test jobs green.
- Rich asked if the shared song list means testing with a second band against Out of Time. Answer: the shared list helps from day one with one band (Deezer fills it as songs are confirmed); a second, fictional test band proves the sharing, never real members' records.

## 341 — Dec 20: first live run of the new Find missing details; "one number"; Rich: "Yes make the changes"
- Live run (Rich's phone, 10:45): 11 songs checked in about 2 minutes, 4 lengths saved (Hurts So Good 3:39, Nip it in the Bud 3:32, Sharp Dressed Man 4:13, Sweet Caroline 3:19); songs needing a length went from 11 to 7.
- What went wrong: 3 songs Deezer didn't match fell back to MusicBrainz, which said busy, so the check paused and retried ("Trying 3 songs again in 26 s"). Rock Around the Clock: the band's artist is spelled "Bill Hailey and the Comets" (Deezer: "Bill Haley & His Comets"), and Deezer's title is "(We're Gonna) Rock Around The Clock".
- Rich: "Why is the number of missing items different … one details I want": the button said 7 (never looked up), What's left said 28 (any blank), the header said 7 need a length.
- Fixes (approved): ONE-COUNT (header, button and What's left all count songs with any blank; the button checks all of them each time); FIND-FUZZY (artist a letter off still matches; the title alone is searched last); FIND-NO-LOOP (a song Deezer doesn't list is "not listed" at once, no MusicBrainz, nothing to retry). The helper changed again: Rich pastes it once more.

## 342 — Dec 20: Rich deployed the helper again (6143087c, 387 lines) and said "Publish"
- Published 37a53a2 (ONE-COUNT, FIND-FUZZY, FIND-NO-LOOP). Rules unchanged; all 9 CI test jobs green.

## 343 — Dec 20: live run after publish 37a53a2, then "open items list prioritized … html … before beta testers … you make the priority plan"
- Live run: 28 of 28 songs checked in one pass, no busy loop, 6 details saved. Still noisy: "13 need a look" (lengths 2–4 s apart offered as replacements), lyrics pages missed (Genius asked with the band's spelling), nicknames ("Doobies") don't match. Three fixes proposed (FIND-POLISH); no answer yet.
- Rich asked for a thorough, prioritized open-items list as an HTML page, aimed at getting GigLine to beta testers as soon as is reasonable, with Claude setting the priority plan.

## 344 — Dec 20: "make the changes if it will help going forward … not specific for these songs. i filled the blanks"
- Built FIND-POLISH as general rules, not per-song fixes: a length within 5 s or a tempo within 2 BPM of the band's counts as the same (nothing offered to replace it); when Genius misses with the band's spelling, the helper asks again with Deezer's title and artist; a one-word nickname that starts a word of the full artist name ("Doobies" → The Doobie Brothers) matches, and the full name is offered as a change to review. The helper changed: Rich pastes it again.
- Delivered the prioritized beta plan as a private page (decisions, must-fix before the first outside band, phone checks, first weeks, before paying).

## 345 — Dec 20: "there's a duplication in the overview video … find the dup … delete the duplicative language and fix the video"
- Sent the overview to Rich's phone first (a 17.5 MB copy of the Dec 19 cut).
- Found: the Songs part is said once; the duplicate is the Home ⋮ menu line, "You can explore the other options any time, or find lessons in Help & tutorials.", said word for word at 7:00 (before Help & tutorials) and again at 7:34 (before Send feedback).
- Fixed: the second one (fbmore) is deleted; the menu stays on screen a moment and "Then tap Send feedback." follows. New standing rule in TUTORIAL-STYLE HARD RULE 1: the menu line is said once per video ("menuAgain"), checked by menuRuleProblems and unit test TK-MENU-ONCE. Overview re-narrated (af_bella) and re-filmed.
- Same repeat found in five other lessons (change-role, republish-setlist, second-band, stage-setlist, sub-gig): not changed yet; offered to Rich.

## 346 — Dec 20: "Fix the other 5"
- change-role, republish-setlist, second-band, stage-setlist and sub-gig: the second menu line removed (opener marked "menuAgain"), re-narrated (af_bella) and re-filmed. Each says the line once now; every take passed its checks.

## 347 — Dec 20: "Start doing what you can do on that priority list … just keep working … send me a list of what I need to do"
- Working down the beta plan's must-fix list on my own; Rich's to-do list is now at the top of the beta plan page and kept current.
- Done first: INVITE-LOST-ON-SIGNUP (the invitation survives "Not you? Sign out" and Create account).
- Dec 20–21, done: alerts never over-claim, the right notice replaced, Pay counts members, show view (address, leaders-only booking contact), real build stamp, null-safe exports, Rename band, safe links (http/https only), photo location stripped (test), Samsung install note, error capture in Send feedback, privacy policy draft (5 blanks for Rich), shared-data leftovers closed for private bands, band multi-delete test.
- Dec 21, built and waiting on Rich's yes (a database permission change): Leave band (Privacy & data). Not live until he says yes and publish.
- Rich's to-do (beta plan page): Cloudflare helper + publish; 7 decisions; 5 privacy blanks; 1–2 friendly bands; yes to 3 database changes (booking contact for subs, leave band, delete account).

## 348 — Dec 21: "Yes to all 3" (the 3 database permission changes); Cloudflare helper pasted; "publish"
- Rich pasted the helper (398 lines, version bde02c58 active). "publish": the full suite on 9c3e25a found the Help list still gave the 6 re-cut lessons their old lengths and cache tags (phones could keep the old cut); fixed in 8f6a300 and that commit is the one published once all 9 CI test jobs are green. One CI job on 9c3e25a (ROW-DOT light) failed once and passed locally on the same commit. Rules unchanged, so no rules approval.
- Yes to all 3, built on emulators (not live; a rules change waits for Rich's approval on GitHub at the next publish):
  - GCH-2: the booking contact moved to bands/{b}/gigPrivate (owners and admins only); the band-wide gig record keeps none; a leader's app moves older contacts on open. Rules test R14.8; GF1 checks the database (a direct database read, not a phone).
  - LEAVE-BAND-SELF: Privacy & data → Leave band (red, both themes). Rules test R14.7, browser LEAVE1.
  - ACCOUNT-DELETE: Privacy & data → Delete account (red, both themes). Removes the person's own details from every band, leaves each, deletes Only-me entries and beta log, then the sign-in. A band's starter is told to hand it over first (OWNER-HANDOVER logged). Rules test R14.9, browser DEL1. Privacy draft updated.
- Published a85401b live (all 9 CI jobs green; rules unchanged, so no approval). On CI's newer Chromium a tapped rehearsal proposal card, left in :hover, drew blank white in light mode (white labels on white); the 3% hover brighten is now mouse-only. Light-mode proposal cards also stay dark wherever the list opens.
- Full suite on the database work found the switch-over copy still wrote the booking contact onto band-wide gig details (then a leader's app moved it, and a rerun of the copy saw a conflict): the copy now writes it to the leaders-only record; the recovery report lists booking contacts changed in the new app.
- Rich: "Publish". b52082e sent live (all 9 CI jobs green): GCH-2, Leave band, Delete my account. The rules changed, so the rules step waits for Rich's approval on GitHub.
- Rich approved the rules on GitHub: b52082e is live (rules + app), run 50744211898 green.

## 349 — Dec 21: "keep building towards our goal. don't wait for me. if something needs my approval, keep working on other items. make this a rule"
- Added to CLAUDE.md as a standing rule ("Keep building; never wait"). Approval gates unchanged.
- Next item built: BETA-JOIN-ORDER (see CHECKLIST). Beta plan page updated (Rich's to-do list down to 3).

## 350 — Dec 21: "we need a YT page. if i load a video link, can you view it?"
- Answered: this session can't open YouTube (the host isn't allowed here) and can't watch a stream; it can check a video file Rich uploads, frame by frame. A channel page needs Rich's Google account: Claude prepares the name, description, banner, and each lesson's title, description and chapters.

## 351 — Dec 21: "research a competing app called another band app … what do they have that we don't … signing people up, email confirmations, whatever else is in a typical setup"
- Their site, Instagram and Facebook can't be opened from here; the comparison rests on Rich's 9 screenshots. another band app says it launches in December; its screens are a promise, not tested proof.
- Comparison page with build / later / skip / needs-your-yes verdicts made for Rich (private page). Gaps recorded in CHECKLIST under "Sign-up and competitor gaps".
- Recommended next, free and no approval: email confirmation, Google sign-in, change email/password, accept terms at sign-up, welcome email. Apple sign-in ($99/yr) and our own email address need Rich's yes.

## 352 — Dec 21: "heres another" (3 another band app screenshots)
- Added another band app section to the comparison page. We already match availability (Busy/Free/Maybe + clashes), rehearsals and setlists. New gaps: gig templates, add many gigs at once, public gig calendar for a band website, posting gigs to Bandsintown and similar. Their long sign-up form is a pattern to avoid.

## 353 — Dec 21: another band app pricing screenshot
- Added another band app pricing section to the comparison page: Free $0 forever; Pro $149/yr per band (one payer, whole band uses it, 14-day trial); Bandleader $249/yr for up to 5 bands; paid plans from January. Their paid hook is client quotes, contracts, invoices and receipts. Pricing stays Rich's decision; suggestion recorded: copy the shape (generous free plan, one payer per band, multi-band deal), not the numbers, until beta bands say what they'd pay.

## 354 — Dec 21: another band app screenshots (13)
- Added to the comparison page. Closest rival: installable web app, per-band pricing (Free 5 members/10 gigs; Pro £7.99/mo; Manager £14.99/mo up to 5 bands). Pattern across all four rivals: per-band price, ~5-band leader plan, printable gig sheet, stage mode, money splits with paid ticks.
- New build items: GIG-SHEET (print/PDF/share, merges DAY-SHEET-SHARE), STAGE-MODE; venue defaults folded into GIG-TEMPLATE. Rehearsal audio needs file storage (paid plan: Rich's yes).

## 355 — Dec 21: "let's see a comparison, followed by what you think … add? don't add? we have? future? maybe? … borrow the best ideas … i'll approve … do you have enough to make good assessments?"
- Comparison page rebuilt as one side-by-side matrix (names kept privately) with a verdict per row, an "only we have" list, an honest "enough to judge?" note (screenshots only; untried; another band app features page missing; willingness to pay unknown until beta), and a 6-stage proposed plan.
- Waiting on Rich's approval before the plan goes into ROADMAP. Per the standing rule, work continues meanwhile on items already approved.

## 356 — Dec 21: "approved. Google paid plan...not now. sign in with apple..we'll discuss. … iphone … $99? different than android? free vs paid? emails from our own address?"
- Competitor-informed plan added to ROADMAP (approved). Paid Google plan: not now. Apple sign-in / App Store: to discuss. Questions answered in chat.
- Next: building stage 1 (sign-up items, gig status), starting with confirm your email.

## 357 — Dec 21: "use free middle step" (practice audio)
- The song form's practice field now reads "Practice recording link", suggests YouTube, Google Drive or Dropbox, and explains sharing as "Anyone with the link". Links already opened safely; SR3 now proves a Drive link opens. Tests: unit 294/0; songreturn + bandtask 4/0. Full suite not yet run on this commit.

## 358 — Dec 21: "agree with your thoughts on Apple $99. Maybe...right now, stay with current setup."
- Recorded in ROADMAP: web app for now; Apple is a maybe.

## 359 — Dec 21: "do we need the email now, or after beta? website for marketing … first thing people do is google it … tutorials"
- Website moved to "during beta" in ROADMAP, with the video lessons as guides. Own-address email can wait until after beta, but the same domain serves both; domain purchase needs Rich's yes.

## 360 — Dec 21: "find me an affiliate program / app that can help the app grow"
- Researched: Rewardful, FirstPromoter, Tolt start around $49–69/month with trials only; they need a payment system (Stripe) first. Recommended a free built-in refer-a-band reward now, paid affiliate tool after revenue. Added to ROADMAP.

## 361 — Dec 21: "keep building out the app toward our goal and breaking up the big html file"
- ARCH-INDEX-SPLIT step 1: styles moved out of index.html into css/oot-app.css and css/oot-accounts.css (53,695 → 36,214 lines; CI cap 37,500). Identical computed styles and screenshots in dark and light. Next: scripts by tab, then stage 1 of the approved plan (confirm your email, Google sign-in, change login, gig status).

## 362 — Dec 21: "in the song detail we're not utilizing the discography nor the practice reference link fields. what are they for? do we need them?" → "Remove Discography"
- Practice link kept (it is the Drive/Dropbox practice recording, shown as ▶ Practice recording). Discography removed from the song form and from Song resources; the subtitle now reads "Lyrics and practice links". A link saved earlier stays in the song's record (editing keeps it). SR3 checks the field is gone.

## 363 — Dec 21: "publish...do other work that you can...we'll do the email later...i told you not to stop working and waiting on an approval from me."
- c41a999 sent live (all 10 CI jobs green; full suite passed locally, one rules flake passed on rerun). Includes the index split (styles in css/, app code in js/oot-app.js), Discography removed, practice link Drive/Dropbox hint. Rules unchanged since b52082e, so no rules approval needed.
- Rule restated: never stop to wait on an approval; keep building the next item.
- Next item while publishing (index split, step 3): measured a cold open on slow 3G at 40.5 s; five oversized icons were 5.5 MB of the 7 MB. Resized to display size ×4 (no visible change), 17.1 s now. Check CU3 added.

## 364 — Dec 21: "i want to focus on what needs to happen, build, fix, to get us to being able to bring on beta testers. Does your current approach fulfill that mission?"
- Answered: partly. The image fix helps a tester's first open on weak signal (40 s → 17 s) and was cheap; deeper code splitting moves to before paid launch. Beta queue, by who gets stuck: 1 OWNER-HANDOVER, 2 CHANGE-LOGIN (+ forgot password check), 3 GOOGLE-SIGNIN, 4 GIG-STATUS, 5 first backup + daily usage watch, 6 TERMS-AT-SIGNUP (waits on the privacy blanks). Email confirmation later (Rich).
- OWNER-HANDOVER built (rules R14.10, browser HO1). Its rules wait for Rich's yes on GitHub when published.

## 365 — Dec 21: "use heycatch to market app?"
- Answered: not now. About $20 to try, then about $80 every 4 weeks (review-site listings; its own site couldn't be opened from here). Paid tool, and marketing belongs after beta with the website. Revisit after beta.


## 366 — Dec 21: beta queue item 2, CHANGE-LOGIN
- Built change email and change password in Privacy & data → Sign-in (LOGIN1). Change and Hand over buttons moved off red (red means delete or danger).

## 367 — Dec 21: beta queue item 3, GOOGLE-SIGNIN
- Built "Continue with Google" on Sign in and Create your account (GOOGLE1), switched off until Google is turned on in the Firebase console. Privacy draft notes what Google shares.

## 368 — Dec 21: beta queue item 4, GIG-STATUS
- Built Booking (On hold / Confirmed / Paid) on gigs: set in the gig form, shown on Gig details and in Agenda (GIGSTAT1). Follow-ups logged: tell the band when a held gig is confirmed; mark held gigs in Month.

## 369 — Dec 21: "Publish keep building will do Google a little later"
- Publish e88ef90 live (change login, gig status, handover, smaller icons; Google sign-in stays off). Google console step later.

## 370 — Dec 21: Rich enabled Google sign-in in the Firebase console
- Switched "Continue with Google" on in the app (index.html). Goes live with the next publish.

## 371 — Dec 21: leaders are told when someone leaves (LEAVER-NOTICE)
- Rich: "keep building". Beta queue item (OWNER-HANDOVER follow-up). Home notice for owners and admins; one tap opens Mates and clears it. Proof: LEAVE2.
- Fix: "or use email" under Continue with Google was 3.97:1 on the blue sign-up card; now #d3e1f5 (above 4.5:1). Caught by PA1 in CI.

## 372 — Dec 21: Rich: "Publish" (Continue with Google + leaver notice)
- Publish request for cd03345 after all CI shards passed.

## 373 — Dec 21: Rich: "no down time" is a hard rule
- Added to CLAUDE.md under "Keep building; never wait": while waiting on CI, a publish or an approval, keep building and testing the next item.

## 374 — Dec 21: GIG-STATUS-TELL
- Band chat line when a held gig is confirmed (or goes back on hold). Proof: GIGSTAT1. Publish of cd03345 (Google sign-in + leaver notice) finished: live.

## 375 — Dec 21: GIG-STATUS-MONTH picture
- On hold mark on the Month day card, built on the branch; picture sent to Rich for a yes before it goes live.

## 376 — Dec 21: backup every band (BACKUP-ALL)
- backup-all command + production/BACKUP-ALL.md for Rich; SW5 proves it on the emulator. Logged CI-FLAKES (FK1, GC1, BD2) and BACKUP-USERS.

## 377 — Dec 21: CI-FLAKES fixes
- GC1, FK1, BD2 wait on the real element state. Rich away for 1-2 h: keep building; give him a to-do list when back.

## 378 — Dec 21: RICH-TODO.md
- One list of what Rich needs to do (PC, phone, decisions), kept current.

## 379 — Dec 21: Home stress test includes the leaver notice
- home-everything.mjs: Jo joins and leaves; Pat sees the notice. Galaxy/iPhone fit; small iPhone already scrolled (HOME-SMALL-CROWD logged).

## 380 — Dec 21: leaver notice folds into NEEDS YOU
- Uses the Dec 12 approved fold; no new look.

## 381 — Dec 21: Search tutorials box in Help
- HELP2 passes; dark/light picture in shots/help-search-both.png.

## 382 — Dec 21: Find missing details retries a failed save and says so

## 383 — Dec 22: Confirm your email (EMAIL-VERIFY, beta list)
- EV1 passes; existing members never asked; RICH-TODO: public-facing name.

## 384 — Dec 22: Rich: "you decide the best way"
- On hold Month mark kept as shown; testers use the live address (beta gate). Recorded in CHECKLIST, BETA-OUTSIDE-BAND, RICH-TODO.

## 385 — Dec 22: Rich: "Publish"
- Publishing 4820720 live (full CI green, on staging): email confirm, Help search, bulk-save retry, On hold Month mark, beta dashboard Add fix.

## 386 — Dec 22: Rich: duplicate songs on import should be flagged with a choice (keep both, or one or the other)
- Logged IMPORT-DUP-CHOICE; partly there today (see CHECKLIST). Building next.

## 387 — Dec 22: publish of 4820720 finished (Publish the band app: success)

## 388 — Dec 22: Rich: send the overview video first ("this is the app I built... would you be interested"), then the setup steps
- BETA-OUTSIDE-BAND.md: new "First message: the overview" with the live video link; the welcome message becomes the second message.

## 389 — Dec 22: Rich: a page people land on when they tap the link; "make the website page"
- beta.html built (not live). Needs: his OK on the look, a Google Form for sign-ups, then publish.

## 390 — Dec 22: Rich: is our app better than the five? Then: skip another band app's stage tools?
- Honest verdict saved (now in the private research page): GigLine runs the band better than four of them; one is ahead on stage.
- Rich agreed: no song sections, backing tracks, click or MIDI. The setlist itself, big and readable, is the stage item worth doing (STAGE-MODE, already in the approved plan). Offline stays where the approved plan has it (after launch), logged as SETLIST-OFFLINE.

## 391 — Dec 22: Rich: "Keep working towards the goal"
- DASH-NO-LIVE-REFRESH fixed (BD3). IMPORT-DUP-CHOICE built (CF3). STAGE-MODE built (STAGE1).
- Found SUITE-GAP: 14 product tests were never in the automatic run. Guard added; the tests added to the suite after a local pass.

## 392 — Dec 22: Rich: "Both look good" (duplicate-song choice and Stage mode pictures)
- Both approved. Full suite green on 29290e8; on staging. Live waits on Rich's "publish".

## 393 — Dec 22: Rich: "Publish"
- Published 29290e8c50467a9d99a3d60f35db60f3d2fd3306 (full suite green): beta dashboard live refresh, duplicate-song choice, Stage mode, 14 tests back in the suite.

## 394 — Dec 22: Rich: "Yes I'll try it" (Stage mode at the next gig or rehearsal)
- Waiting on his report on whether the screen stays on. Meanwhile GIG-TEMPLATE built from the approved plan.

## 395 — Dec 22: Rich: AirTurn pedal (5–6 buttons, green light; also drives his lyrics app)
- Explained: Stage mode hears the pedal in a keyboard mode (arrows, Page Up/Down, Space, Enter); MIDI mode it can't hear.
- Rich: "I'm not going to test it now test it another time keep building". Real-pedal check added to his to-do list.

## 396 — Dec 22: Rich: security + legal review ("risk first reward... what costs money... is it worth it")
- Private report (repo is public): code/rules audit by an independent reviewer + legal/cost options. Not in the repo.

## 397 — Dec 22: Rich: "Continue to break up the HTML file" then "Move this towards the beta... fixes we need for security and user interface"
- Beta blockers first (security findings, beta loose ends); ARCH-INDEX-SPLIT continues after.

## 398 — Dec 22: Rich: Make flyer redesign
- Not keen on the Make flyer layout or its big buttons (rest of the app uses ⋮ menus). Wants alternative designs.
- Slick photo picking (phone photos, other sources). Move the logo and the gig details separately (drag, drop, break apart)
  so they don't cover the important part of a photo. Special message line ("bring a can for the food drive"): still
  there? reposition it too. Templates that place the details differently. Reuse saved flyers from past gigs. What else?
- Pictures of options first; nothing changes in the app until Rich picks.

## 399 — Dec 22: Rich: "Go with flyer option b. What else do you need from me. Send me the security log again... let's keep building"
- Option B picked (poster first, one ⋮ Flyer options menu), with A's selection toolbar and C's "logo covers a face → Fix it".
- Build order: movable pieces (saved per size, old flyers open unchanged) → the new screen → layouts → reuse any past flyer.
- Sent the private security + legal report again (scratchpad, not the repo) and the list of what's waiting on Rich.

## 400 — Dec 22: Rich: "Protect the code and execute all of the security suggestions that are free... send me a new list... what's been taken care of... what I still need to consider"
- Done in code: old pre-switch rules files removed (with a guard test), web-only Home social links, publish copies tracked files only, fictional contact examples, per-account limit on the song lookup helper, publishing able to target a separate site repository. Database limits in progress, emulator-tested; live only via the approved publish.
- Making the code private: checked first. Private repos get 2,000–3,000 Actions minutes a month (one full run is ~158) and environment approval reviewers need Enterprise on private repos. Options sent to Rich before any repo change.
- Private status list sent (scratchpad, not the repo).

## 401 — Dec 22: Rich: Help and tutorials review (all high priority, "don't skimp")
- Likes the new Help menu and the Notifications lesson.
- Lessons are tagged "Bandleader": does that lock members out? A musician can lead another band; don't lock anyone out. Find a better way to show who a lesson is for.
- Which lessons need re-recording after recent changes, including the overview? Does the overview cover enough: add a closing screen where the narrator names 5–10 other features without demonstrating them (e.g. Notifications, Stage mode screen-stay-on)?
- Is Stage mode (screen stays on) covered anywhere?
- Compare the lessons with every feature on the phone; find the gaps, especially the features unique to GigLine versus competitors (what to show off).
- Produce the list of needed lessons and where each goes in the menu; review the menu's layout, hierarchy, flow, tab placement, titles and search; propose improvements. Use the design team.
- Rich (same day): don't split the areas between designers. Each designer reviews ALL areas independently; compare their viewpoints and pick the best or a combination. Now a standing rule in CLAUDE.md.

## 402 — Dec 22: Rich: "Build the combination, and keep building flyer option B"
- Build the recommended combination of the three designers' Help proposals:
  - "I play in a band / I run a band" paths with progress, and an Up next card;
  - a "What GigLine does best" shelf;
  - full-page Help with search on top, and sections in the order a band's week runs, including Gig night;
  - rows with a one-line description, Watched/New badges, and Show me as a strip under the row;
  - search by everyday words.
- Then, in later steps: the new lessons (Stage mode first), the 90-second tour and overview re-cut, and "How this works" links on key screens.
- Keep building flyer option B (approved earlier): step 2, the poster-first screen with a ⋮ Flyer options menu, a selection toolbar, drag and resize, and the "logo covers a face → Fix it" helper; then layouts and reuse of past flyers.
- Status (Dec 22): the Help combination's step 1 is built and tested (HELP-REDESIGN in CHECKLIST). The flyer, republish-setlist and gig-day videos had their closing "Next:" line re-said for the new order. Flyer option B step 2 is being built alongside.

## 403 — Dec 23: Rich: "do what's best for the app and achieving our goal"
- The answer to: should new Story flyers start lower, so the logo clears the editor's floating buttons?
- Decision: yes. A Story's words and logo now start below the top 250 px, where Instagram and Facebook lay their name bar over every story. They also end above the bottom 170 px (the reply bar), without pushing a photo's logo up over faces. Post and Print are unchanged.
- Then keep building the flyer and Help plan in priority order.
- Repeated Dec 23 (same words). Built next: FLYER-B-QR, the ticket QR code. Fixing the flyer lesson after the
  independent frame review (verdict: fix first).

## 404 — Dec 23: Rich: "Yes" (to: fix the logo warning first, then refilm that part of the flyer lesson)
- The flyer lesson passed its eleventh review and was installed (2:51). Its logo warning fired over empty harbour sky.
- Recommendation given: the false alarm is the app's, not the film's. Fix the check, then refilm on a photo where the
  logo really covers a person, then review again.
- Built: FLYER-B-FACE (skin tones plus detail; FF1 proves harbour and stage lights stay quiet and faces warn).
- Waiting on: a calm fictional photo with a person in it (Rich supplied the lesson photos, request 151). Until then the
  lesson test runs without the warning lines (FLYER-LESSON-FACE).

## 405 — Dec 23: Rich: the flyer lesson's photo line ("For another, tap the photo button…") needs better wording:
"to select a different photo" is the phrasing to use.
- Done: "It starts with the band photo. To select a different photo, tap the photo button at the bottom." It goes into
  the next take of the flyer lesson (with FLYER-LESSON-FACE).

## 406 — Dec 23: Rich: "This photo is too busy behind the band name" — doesn't like that language; say the photo's
images keep the gig information from sitting or reading properly on it.
- Done: "On this busy photo, the gig details are hard to read." Goes into the next take of the flyer lesson.

## 407 — Dec 23: Rich: run the lesson language past a language expert; no haphazard changes. "There's a better way to say"
it in other places too: sentence structure and word choice.
- Doing: three independent copy editors (voice-over editor, UX writer, plain-language specialist) each review every
  line of the flyer lesson. Compared side by side; one recommended version goes to Rich before any line changes.
- Then the same review for the other lessons' scripts, lesson by lesson, before each is refilmed.

## 408 — Dec 23: Rich: "Use the new wording" (the flyer lesson language review). Applied all 30 changes.

## 409 — Dec 23: Rich: "if you need a photo, create a prompt for chat and we'll have chat create what you need."
- Gave Rich an image prompt: the same harbour at dusk with one fictional singer at the mic, face centred a third of the
  way down (where the enlarged logo lands), warm-lit, bottom 45% calm for the gig details, no text or logos.
- On arrival: check FF1-style that the warning shows over the singer and the details read, then restore the lesson's
  three warning lines (FLYER-LESSON-FACE) and refilm.

## 410 — Dec 23: Rich: "keep working, overview later, just apply the same principles that we've outlined to all the lessons, have the reviewers review it, the language experts"
- Standing process for every lesson in Help (the overview last): three independent language reviewers (voice-over
  editor, app-wording writer, plain-language specialist) each cover the whole script; the combined wording is checked
  against the screen and the kit's lint, applied without a separate approval, then refilmed and passed by an
  independent frame review before it's installed. Order: Help order, starting with Import or paste songs.

## 411 — Dec 23: Rich: go with the best edits; only change a line if it improves the lesson and tells a better story, never change for the sake of change; keep moving and trust the judgment on language.
- Applied to the request 410 process: each reviewer suggestion is taken only if it makes the line clearer, truer to the
  screen or the story better; "keep" is the default. No per-lesson wording approval is asked; the frame review still gates install.

## 412 — Dec 23: Rich: "short is the one" (the tap's ring before it in the lesson videos)
- The short hold stays: a tap lands as its words end, with its ring up at least ~1 s (was 1.8 s, which made taps
  late). Recorded as a HARD RULE in TUTORIAL-STYLE.md; the kit already does it (4bd452e).

## 413 — Dec 23: Rich: "go ahead a publish what you have to publish" / visuals: "you decide what's best"
- Publish: approved for the newest fully green commit (CI green, the publish tool's 10 checks). Blocked first by one
  failing rules test (a sub leaving a band), being fixed; publish goes out as soon as a run is fully green.
- The three visual proposals (Setlist actions sheet fade, words under contact buttons, Home wording after a past gig)
  are left to my judgment. The standing checks still apply: side by side with live, dark and light, never duller.

## 414 — Dec 23: Rich: "database, yes, approved" (SUB-OWN-PAY)
- A sub sees their own payout lines for gigs they played, and nothing else of the band's pay. Shipped as its own update
  after today's publish; proven by rules tests that a sub can't read anyone else's lines. GitHub's rules approval step
  still runs at publish.

## 415 — Dec 23: Rich: "contact buttons the icons are good enough"
- CONTACT-ICON-LABELS closed with no change: Text, Call and Email stay icons only.

## 416 — Dec 24: Rich: "I authorized you to approve" (the publish's rules step)
- Tried it: GitHub refuses the approval from this session ("Resource not accessible by integration"). The live-rules
  step only takes a person signed in to GitHub, which is the safeguard, so it stays that way.
- Rich: "Keep working I'll approve it when I get home." Lesson work carries on; the publish finishes after his tap.

## 417 — Dec 24: Rich: "You decide on the best place to put the pay" (a sub's own pay, SUB-OWN-PAY)
- Decision: Mates ⋮ → "My pay", as built and tested. Subs have no Pay tab, and Mates is where their own details live,
  so it's one tap from where they already look. Ships as its own update after today's publish (rules approval).

## 418 — Dec 24: Rich: "fade length....you decide what works best for the app user experience" (REMINDER-HIGHLIGHT-STAYS)
- Decision: a card opened from a reminder keeps its gold outline 2.5 s, then fades out over 1 s (gone at 3.5 s; with
  reduced motion it simply goes at 3.5 s). Long enough to find the card on arrival, short enough not to box what you
  read or point at next. Re-renders (votes coming in) carry on the fade, not restart it. Proof: the push-links browser
  story checks gold on arrival and none 4 s later.

## 419 — Dec 24: Rich: "going live? WHAT DO YOU NEED", then "i approved"
- Needed: his approval of the publish run's database-rules step (GitHub only takes it from him). He approved it;
  the run finished green (rules check, rules deploy, app publish). Live now: the work ready at 198e625 (new flyer
  screen and flyer lesson, earlier lessons and fixes). Next publish: SUB-OWN-PAY (approved, request 414), today's
  lessons and app fixes, after the full suite on the committed version.

## 420 — Dec 24: Rich: freeze the look through beta; make the lesson band look full
- "Once we do this I'll stop requesting the type of changes that change the look… any changes that I want to make
  I'll create a log." Look freeze set up in LOOK-FREEZE-LOG.md (what's frozen, what isn't, the log table).
- "If you were to use the screens from the live app it was better… more songs… past setlists… chat more filled…
  the member screen on staging has a lot of faces… inconsistent." Recommendation: keep the fictional band (his
  standing rule: no real members' records on film or in tests; members' names, faces and messages would be in
  public videos) but make it look like a real working band: one cast everywhere, a full song library, past and
  current setlists, past gigs, a lived-in chat. Built once as the shared lesson band before any re-filming.

## 421 — Dec 24: Rich: show two bands in the lessons; bandmates see that someone has a personal event
- Two bands: Pat leads Harbor Street and is an admin in a second band led by Dana (a plain member in Harbor
  Street). Lessons switch bands and do a quick tour: the other band's songs, chat, pay and calendar. Already
  supported by the app (per-band roles, Switch band, band bar); added to the shared lesson-band plan.
- Personal events: bandmates' calendars shouldn't be blank. A neutral marker (not violet) on the Month grid, the
  member's name and part ("Sam (bass) · busy 2–5 PM"), never what or where, and booking conflicts that name the
  part so a sub can be lined up. Builds on PV1 busy sharing; closes PRIV-1. Behind a flag until Rich sees pictures.
  Open decision for Rich: whether sharing busy time is on or off by default for a new personal event.
- Lessons: redo the calendar/personal-event lesson, add a standalone "Personal events and bandmates' busy time"
  lesson and a short "Two bands, one account" lesson, filmed with the full lesson band.

## 422 — Dec 24: Rich: "Yes make it default" (real cover song titles in the lesson band)
- The shared lesson band's library uses real cover titles by default (invented list kept as fallback). No real
  album art, no lyrics text, lookups shown only for the fictional songs.

## 423 — Dec 24: Rich: "I answered that question I said make it default"
- His "Yes make it default" (422) also answered the busy-time question: sharing busy time is ON by default for a
  new personal event (the member can turn it off per event; bandmates see only busy and when, never what or
  where; saved events keep their setting). Real cover titles stay the lesson-band default.

## 424 — Dec 24: Rich: opinion on an AI setup assistant (like a competitor's helper)
- Not to build now. Design team review: three reviewers (product design, AI/platform engineering, business),
  each covering all eight areas (value, scope options, how to build on this stack, cost, risks, effort,
  competitive note, verdict); side-by-side comparison and one recommendation to Rich.

## 425 — Dec 24: Rich: payment terms on a gig, linked to Pay
- Capture the negotiated price and payment terms in the gig's details, and link the gig to the Pay tab so Pay knows a
  gig is waiting to be paid out. Design team review first (three reviewers, each covering every area), then a
  recommendation with pictures for Rich before building.

## 426 — Dec 24: Rich: gig offer the band answers In/Out before the leader confirms
- Asked whether a venue's offer ("Jan 15, Elks Lodge?") can go to the band as a proposal: the calendar shows who's
  free, members say yes/no, the leader confirms, then the gig is set up; and whether the AI helper could do it.
  Answer: not for gigs today (rehearsal proposals do it for rehearsals). Logged as GIG-OFFER.

## 427 — Dec 24: Rich: "Members should only see their own pay"
- Decision on request 425's open question. Members see only their own pay: not the gig's fee or gross, not other
  members' cuts, in Pay, gig details, payout sheets, history, reports, shares or exports. Leaders (owners/admins) see
  everything. Built on the branch with emulator rules. The production rules change and the live-data move still need
  Rich's yes at publish.

## 428 — Dec 24: Rich: "two other items… just go with your best judgment"
- Decided on Rich's behalf (requests 425 and 427):
  - (1) Payment terms are stored leader-only in gigPrivate.terms, which needs a rules change. It is built on the branch
    with emulator rules. Going live is still part of a publish, which Rich triggers.
  - (2) An optional per-gig line shows each member their OWN pay ("Your pay: $240 · paid night of"). It is off by
    default, and it never shows the fee or other members' pay.
- Build order: payment terms on the gig side now; Pay's "To be paid" after PAY-PRIVATE lands; then GIG-OFFER.

## 429 — Dec 24: Rich: the AI assistant across the app, not just gigs
- Rich wants the assistant for proposing rehearsals, proposing songs, flyers ("at least some" of the settings), and
  "whatever else I haven't mentioned but would be a meaningful addition". Design team review (three reviewers, each
  covering all areas): action catalogue, entry points, flyer limits, safety, architecture, the no-AI groundwork that
  can be built now, cost, effort, and a recommendation.

## 430 — Dec 24: Rich: an assistant-made item must go out to the band and start their responses
- Example: a gig, or a rehearsal proposal, set up through the assistant. Once the leader finishes, it goes to every
  band member and starts their response (In/Out, votes, Got it), the same as across every other feature.
- Decided:
  - Every assistant action ends on that feature's own send step. One tap ("Send to band", "Save and notify",
    "Publish") sends the notice, opens the responses, and starts the usual reminders.
  - There's no separate manual work after the assistant, and nothing goes out before that one tap.

## 431 — Dec 24: Rich: "let's go with your plan"; can people just talk to it in normal English?
- The assistant plan is approved as the direction:
  - P0 and P1 now;
  - the AI after beta on the Cloudflare free allowance, still needing his yes on the privacy wording and the helper deploy.
- Answered: speak naturally through the keyboard mic. The text fills the right form, which asks on screen when
  unsure. The one box takes any supported action, plus "who/what" questions answered by our code. It doesn't talk back
  by voice, and it isn't an open chat.
- Added to the P2 plan: a test set of real spoken-style messages (rambling, "um", wrong day names, two details in one
  breath), scored before launch. If the free model gets a gig's date, time or money wrong more than 1 time in 20,
  switch to a stronger model before beta users see it.

## 432 — Dec 24: Rich: build the AI assistant now, staging only; the beta waits for it
- "Let's definitely work on that AI feature… to the staging app… continue to get the live app fully updated… in
  parallel build the AI integration… fully test… a lot of tests, different scenarios, switching bands… I want this
  for the beta, so the beta is going to be delayed and that's fine."
- He also asked to be reminded of the other priorities and "all the other items that we intend to implement":
  RICH-TODO.md was rewritten as the full plan.

## 433 — Dec 24: Rich: pay and payment-terms visibility is the band's choice
- "Payment term visibility should be a selection… in my band I don't want to keep that private… every member is a full
  member that gets to see everything… other bands may be more hierarchical… the bandleader wants to lock down what the
  members can see… this should be a toggle option."
- Decision: one band setting, "Bandmates see the band's money", for owners to change. On: every member sees the payment
  terms and the whole pay log. Off: each member sees only their own pay. New bands start Off, and the owner sees the
  choice when the band is set up and in band settings. Rich's band is switched On.

## 434 — Dec 24: Rich answers the privacy blanks
- "use your suggestions, my state is California." Feedback kept 90 days after a fix; beta usage reports deleted 90 days
  after the beta; deleted accounts removed within 30 days; 18 and older; California law, with a California rights and
  Do Not Track section. Left: the dedicated privacy email (Rich creates it) and the go-live date.
- Then: "the app should be sold anywhere in the world or to anyone who operates anywhere in the world." Added a
  section for people outside the US (EU, UK, Canada, Australia): transfer to the US, legal basis, rights, complaint to
  a local authority, 30-day answers. Worldwide sales make an attorney's review before paid launch more important.

## 435 — Dec 24: Rich at the desktop: Cloudflare key and the app's support email
- Rich made a Cloudflare Workers AI token (Workers AI template, his account only) and pasted it into the secure
  form. Checked: the token is active and a real model answered. Real-model scoring of the assistant started (free
  allowance only).
- Rich made the app's support and privacy address: giglinesupport@gmail.com. It is now the privacy contact in the
  app's pages (js/oot-legal.js CONFIG.privacyEmail), the privacy policy draft and the beta terms.
- Band badge for "Out of Time": Rich chose OT (the current default, "The" and "of" skipped). No change needed.

## 436 — Dec 24: Rich: on-stage lyrics that scroll in time with the song, and tablets
- "we should build in showing lyrics and scrolling during a performance… the challenge is getting the scroll timing
  right… the first time you set up scrolling on a song, it plays the song and the user taps the beginning of each
  lyric line… each line gets highlighted as the song plays… if you look away and back… you have to find your spot."
- "i use a tablet for my lyrics… is gigline designed to work on ipad and android tablet."
- "run by design team… don't just build what i described… figure out the best way… using AI maybe?"
- Sent to the design team (three designers, each covering every area independently): sync method, setup, the stage
  screen, tablets, where it lives in the app, cost and lyric rights. Recommendation comes back to Rich first.
- Rich: "Build stage lyrics" — the recommended plan (STAGE-LYRICS-DESIGN.md), phases 1 to 3, approved. Phase 0
  (opens with no signal, Stage mode sized for tablets) already started. Still needs his yes later: the lyrics database
  rule at publish, letting the app turn sideways on tablets (pictures first), and the privacy wording for phase 3.
- Then: "build phone first... don't split up the work between phone and tablet... build with tablet in mind going
  forward." And the timing: "i listen to the song play and tapped the line as the song played... and THAT provided
  the timing... the next time... the correct line was highlighted... pretty good." Changed the build: one phone-first
  screen that grows on tablets (no separate tablet layout); tap-along timing with the song's recording and the
  self-moving highlight (with one-tap catch-up) moved into the first build. The AI first draft stays a later step.

## 437 — Dec 24: Rich: how a live start really works (count-in, click, stomp)
- "i can't do this during a live gig... i won't be able to tell the app when the song starts... maybe 3 or 4
  seconds?... a button stomp... we need a metronome... two boxes flashing the bpm and an option for audio click...
  i need to tap, stomp or swipe to next song, start click... tap the button to start scroll... a timing delay...
  3 to 5 second... sometimes... the lyrics might be too late or too soon... the lyric was not on the page. can be
  scary... songbook by linkesoft... chordpro format... highlight line... bold... notes... we want new, slick, fast,
  accurate."
- Built into the stage lyrics work: Start by tap, stomp or Space before the song; a count-in in beats at the song's
  BPM (so the wait matches the click exactly, seconds as fallback) with a 4-3-2-1 countdown; a metronome with two
  flashing boxes and an optional audio click for headphones (also for songs without lyrics); the timing map runs on
  the same clock as the metronome; the current line and the next ones are never off the screen; the pedal changes
  songs only between songs; ChordPro import with bold, highlighted lines and performer notes (chords kept for later).
- Count-in follow-ups (Dec 24): a settle-in time after Start, then a cue bar on the beat ("READY · SET · 3 · 4"),
  then his count-in counting UP ("1 · 2 · 3 · 4"); every phase on the song's own tempo and time signature (settle in
  whole bars); time signature per song (3/4, 6/8 big-pulse count, 5/4…). Missing tempo: a quiet, dismissible setlist
  line with a Fix list (Find tempos lookup first, tap tempo as fallback), a prompt in Set the timing, a note and "Tap
  tempo for tonight" (this device only) in Stage mode, and a count in the Ready for the gig check. Rich: "doit".
- Stage screen too busy (Dec 24): "i don't know if we need all those choice and selections… why the verse, chorus
  guitar solo selections? why not just scroll like we discussed. line part hold to end… what's all that?" Then: "i need
  lyrics and click cue… the menu should allow a selection between visual and audio click." Sent to the design team
  (three designers, each covering every element). Fixed requirement: the stage shows lyrics and the click cue; the
  click choice (visual, audio) lives in the menu.
- "don't need time, key, etc... unless the design team thinks there's real value... i don't use anymore, but maybe
  other musicians would like it." Default: key, BPM and time signature off the stage screen; the design team decides
  whether an optional "show song info" setting is worth offering.
- Simpler stage screen picked (designer C base: lyrics and click only, no buttons mid-song). Rich: "ok… best to show
  more lyrics per square inch of screen, maybe allow a pinch to increase or decrease size… have a save and apply to all
  selection or apply to this one only." Denser default, two-finger pinch, then "Keep this size: All songs · This song
  only" (per device); shown after the song if pinched mid-song.
- "tapping start should start the click… for a beat of 4 or whatever the time is for that song… then, the audio cue,
  then the count in. gotta give the user time to get ready… mostly, will be the drummer." Start = click begins at
  once; default get-ready is one bar in the song's time; then the cue bar and count-in, audible (spoken or tones)
  when the click is set to Audio or Both.
- Single stomp box mapping approved (Dec 24): before a song, press = Start, hold = next song; during a song, press =
  next line. Rich: "OK to number 1".
- Logo shadow (Dec 25): Rich sent five box-shadow mockups; three designers voted independently (Close charcoal 14
  points, Lower-right 9, Deep lift 8, Soft halo 7, Warm amber 7). Rich: "Charcoal on light". Done in CSS on the light
  opening screen, light sign-up card and the beta page; dark screens keep the gold glow; the logo file and app icon are
  unchanged. Before/after: samples/logo-charcoal-before-after.png.
- Rich (Dec 25): "i want all the changes... all three new shadows where you can. for sure the shadows under the two
  people in the logo and the name gigline." New master art from his Close charcoal mockup (floor shadow under the
  figures, dark-gold shadow on the wordmark, brighter yellow); rebuilt the splash/Help/onboarding logo, the 2000 px
  logo, all app icons (figures with their floor shadow), the test-app icon, and the Home ⋮ wordmark (now with its
  shadow). The box shadow stays the charcoal CSS one on light screens. Note: the master comes from a 936 px mockup, so
  the 2000 px print file is upscaled; a full-resolution original would be better for print.
- Rich: "i like the yellow gradient in the original... can we get that back?" The new art keeps its shadows on the
  original top-to-bottom gradient (#F4C417 to #E8A800) in the logo and every icon; the Home ⋮ word is back to the
  app's gold (#F5C518).
- Rich: "too dark... gradient, but more like the original". The main logo now uses a light gradient centred on the original flat gold (#F9D02A to #F0BA0C); the app icons keep the original icon gradient exactly.
- Rich: "Logo looks good" (Dec 25). Final logo images: commit 84efe65.

## 438 — Dec 25: Rich: import a folder of lyrics files, and play along with the recording
- "I copy lyrics from let's say genius or any lyrics… copy it to notebook and then I load notebook into songbook app
  and it accepts notebook as a cord pro file… I have a bunch of notebook files sitting on my hard drive… a folder with
  50 files in it… can I just point the app say that folder have it imported and somehow identify it with a song."
- "When I open up songbook… there's a button on the screen or I can play the song and the scroll will start I can hear
  the song and watch the lyrics scroll at the same time."
- "Other musicians may use PDF and word documents we want to be able to allow people to import those file formats as
  well yes?"
- No lyrics from the internet (they're copyrighted and licensed services cost money): the words are the band's own.
- **Built (dev branch, not live; STAGE-LYRICS.md "Import lyrics files, Play along and Open lyrics page"):** Songs ⋮ →
  Import lyrics files (a folder on a computer, several files on a phone; text, ChordPro, Word .docx, PDF and .rtf;
  each file matched to a song, forgiving about typos; a review with Matched / Pick a song / Add as a new song / Skip
  and Replace current lyrics? before anything saves; an honest finish). ▶ Play along in Song details (the recording
  in the app's player, the gold line following it; Set the timing first or an even pace, said plainly). ↗ Open lyrics
  page beside the paste box. Proof: browser LYI1–LYI3, unit lyrics-files. **Waiting on:** the lyrics rule publish
  (same as STAGE-LYRICS-P1).

- **439 (Dec 25) "Publish"**: the bandleader approved the publish, the database permission changes and the Privacy
  wording. Published `b3833e6` (main `8718079`, 9:21 UTC); the rules deployed first after his approval on GitHub
  (live-rules). The first try timed out while GitHub downloaded the project; the re-run went through. He then opened
  the app and set Pay ⋮ → Who sees the band's money → "Bandmates see the band's money" ("done"). Still open: the
  `oot-cleaner` key (yes-line 4), within three weeks of the first band deletion. The lyrics rule is now live, so
  entry 438 waits only on the next publish.

## 440 — Dec 25: Rich: invitations nobody accepted (Zach and Rachel)
- "Zach and Rachel... neither has joined the band. I should get some sort of notification and a choice of what to do
  about it: resend, cancel, etc. That doesn't exist? It needs to. I want to send another invite to them."
- It didn't exist: a link showed only right after it was made, an expired one couldn't be renewed, and nothing reminded
  the leader.
- **Built (dev branch, not live; CHECKLIST "Invitations nobody accepted"):** for owners and admins only.
  - Invite a musician: each pending row says when it went out ("Sent Dec 12 · not accepted yet") and offers
    **Send again** (the same link: Copy link, Text it, Share, "Works until …") and Cancel invitation. An expired or
    canceled one offers **Invite again** (a new link for the same name and role in one tap). The app can't tell
    whether a link was opened, so it doesn't say.
  - Home's Needs my attention: "3 invitations not accepted yet · Riley, Sam, Zeke" once a link has waited 3 days or
    expired unused, and for musicians moved from the original app who haven't joined. Tapping it opens the invitation
    list; **Stop reminding me** on each row turns it off for that person (saved with my own notification settings).
    No phone alerts.
  - Mates: a "Not joined yet" musician from the original app has **Send Zeke an invitation** on their card and in
    their ⋮. It uses the original app's linking: they're asked "Are you Zeke Marlow?", you confirm on Mates, and their
    history stays theirs.
  - No database rules change. Proof: browser IF1–IF2, unit IFU-U1–U4.
- For Zach and Rachel on the live band (not checked: live data stays untouched): if Mates shows them as "Not joined
  yet", they're musicians moved from the original app, and once this is published Rich sees them on Home and taps
  **Send Zach an invitation** on Mates. If they were sent ordinary links, their rows in Invite a musician offer Send
  again or Invite again. Until it's published, Mates ⋮ → Musicians from the original app → Invite Zach / Copy their
  link works today.

- **Dec 25, live alerts setup ("let's get the alerts set up")**: the live relay `oot-push-live` was put up by the
  publish tool's relay action. The bandleader turned off OneSignal's automatic prompt and welcome alert, made a REST key
  and typed it into Cloudflare as a secret himself; the relay check printed Ready. He added the live-app variable
  LIVE_PUSH_URL. The switch turns on at the next publish, with gig offer alerts (GIG-OFFER-PUSH), new-rehearsal alerts
  and the reinstall notice. Found on the way: the live app had sent no phone alerts since Dec 8 (LIVE-GAPS.md).

- **Dec 25, "i pre approve...yes publish when ready"**: standing yes for the NEXT publish, covering the work listed to him:
  the alerts switch, gig offer alerts, reminders and the Decline/Delete/Home fixes, invite follow-up, the logo fix,
  lyrics folder import and Play along, re-filmed lessons, the new-rehearsal alert and the reinstall notice. Conditions:
  the candidate is fully green with the live check done, and he gets the summary when it goes out. Any database
  permission change still needs his Approve on GitHub (live-rules), and anything new outside that list waits for its
  own yes. The assistant is not included.

- **Dec 25, "the new logo is not on the overview video. make sure the old logo's been replaced throughout."**: the app
  side (LOGO-SWEEP; the videos are the tutorial work's, TS-LOGO). Swept every icon, logo and page by file name and by
  the fingerprints of all 39 earlier logo files, and looked at each screen in dark and light. The app already showed
  the new logo on every screen of the app itself; fixed: the staging copy's broken Home ⋮ icon, phone alerts now
  carry the GigLine icon (relay, at its next deploy), the old icon script that would redraw the Out of Time icon is
  retired, and the credits page gets the icon. A check (LS-U1 to LS-U4) fails if an old logo comes back. Open for the
  bandleader: the OneSignal dashboard's own default icon, and iPhones keep the old home-screen icon until re-added.
  Pictures: samples/logo-sweep/.

## 441 — Dec 25: Rich: "the gig proposal needs a Delete option, not just decline"; Decline gave no sign; alerts for offers
- "the gig proposal needs a Delete option, not just decline."
- "when i tapped decline, there's no confirmation...nothing changed on the page...did it process...i should know."
  Then: "i did see a green banner (Too hihg on the screen), that said the band has been notifitied. but the gig offer
  is still on the home screen".
- "let's get the alerts set up": gig offers and their reminders reach bandmates' phones (GIG-OFFER-PUSH).
- **Built (dev branch, not live; GIG-OFFER.md sections 1–2, CHECKLIST GIG-OFFER-DELETE, DECLINE-FEEDBACK,
  DECLINE-SEEN, GIG-OFFER-PUSH):** Delete gig offer for owners and admins (open, declined, expired, booked; a booked
  offer's gig stays), behind the app's destructive question with how many bandmates answered; every phone drops it live,
  an open sheet on a bandmate's phone closes with "This gig offer was deleted.", reminders stop, Band activity says so,
  no alert. Decline now asks in the sheet with an optional note, and the sheet itself shows Declined with a green line
  where the buttons were; Home shows only offers still asking the band. Phone alerts when an offer is sent and for each
  reminder; none for Decline or Delete. **No rules change.** Proof: browser GOD1–GOD3 and GO2, unit GO-U8, rules
  GO-R5.3, push-worker PW21–PW23.
- The decline itself had worked (no live rules problem): its toast sits at the top while a sheet is open
  (TR-TOAST-COVER). Moving toasts app-wide is a visual proposal (CHECKLIST TOAST-NEAR-ACTION).
- **Waiting on:** the next publish (the alerts part with the live alert relay).
- Then: "anyone can submit a gig offer, whoever submitted, should be able to delete. the admin always have full
  acccess." (GIG-OFFER-DELETE-SENDER). **Today only owners and admins can send a gig offer**: a musician gets "Suggest a
  gig" (the idea goes to Band chat for the bandleader to book). Widening who can send is not built; Rich to say if he
  wants it. **Built (dev branch, not live):** Delete shows for owners and admins (full access) and for whoever sent the
  offer, whatever their role now (an admin who was set back to Musician); nobody else, a guest never. The sender can't
  be faked or changed, and someone who left the band keeps no right. Proof: rules GO-R5.4, unit GO-U8, browser GOD4.
  **Waiting on: Rich's Approve of the live database rules at the next publish** (a permission change).
- Found while building it, decided overnight by the coordinator (Rich delegated overnight decisions): in Calendar ⋮ →
  Gig offers, Nudge sat in the middle of a leader's offer card, so a tap meant to open it sent the band phone reminders
  (GIG-OFFER-LIST-NUDGE-TAP). **Built (dev branch, not live):** the list card opens the offer wherever it's tapped and
  has no buttons; Nudge is only in the offer's sheet and asks "Send a reminder to N bandmates?" first. Proof: browser
  GOD5; pictures samples/gig-offer-list-tap.

- **Dec 25, "i do't like the I play in a band/i runs a band section of the tutorial. drop that. move the tutorials
  under Start Here. consulte your design team. i want to the overview video first and prominent... we need new tutorial
  and the. you need to ensure your title them appropriately and place them in the ttuorials categories appropriately in
  sensicle order."** (TUTORIALS-REORG). Three designs side by side in TUTORIALS-REORG.md; recommended and built:
  Designer B, with A's "hide what isn't filmed".
  - The role switch, its progress bar and Up next are gone.
  - The overview is a big gold card first under the search, with a Watch first pill and ▶ Play. Once watched, it folds
    to a short row ("✓ Watched · Watch again").
  - Start here comes right under it, then nine headings in learning order: Your band & members, Calendar & rehearsals,
    Gigs, Songs, Setlists, Gig night, Chat & announcements, Getting paid, Your bands & account. Then the shelf.
  - "Leader task" became a small **Bandleader** tag.
  - 17 new lessons are in the catalogue (hidden until filmed); the gig offer lesson is retitled "Send a gig offer, then
    book it".
  - New action-led titles for filmed lessons wait in `newTitle` and switch as each is re-filmed. That keeps every
    video's "Next:" line true (HARD RULE 2). **For the bandleader:** say if you'd rather see all new titles now.
  - The filming queue is in LESSONS-STATUS.md.
  - On staging only (c9e3b29, ec38fc0). Tests: HELP1–3, HM4, GD-GIG, help unit.

- **Dec 25, "where do i find the Stage Mode thing...i looked in setlist, songs home help menu, then thought, we need a
  search function, so i could type in a word like Stage, and id get a list of tappable options, including take me
  there."** (FIND-ANYTHING): Stage mode is Setlists → a setlist → ⋮ → Stage mode. Built on staging: Find anything, a box
  at the top of Home ⋮, and Help's own search box finds features too (no second box on Help, after his "get rid of that
  second one"). Typing lists features with where each lives, Take me
  there (it really opens it: "stage" opens Stage mode on the next gig's setlist) and Show me how where a lesson exists;
  the band's own songs, setlists, gigs and mates under In your band; the matching lessons. Leader jobs show to musicians
  as Bandleader only. Works with no signal. A check fails if a ⋮ item or lesson is added without an index entry. Needs
  his yes (pictures in samples/find/): the same box at the top of every tab's ⋮ (built, off), and a 🔎 in Home's header.
  Not published live (not in the pre-approved list).

- **Dec 25, "i imported a song from dropbox. it worked. there's no way to close out of the stage mode...there's a back
  button and the long tap x, but it's choppy and feels unstable. the X is not the same X we use throughout the app to
  close a page...plus, it should go on the right hand side. the two flashing boxes need to be separated... Does the tap
  line box stay around the lyrics for the whole song?... The Count in is too short... ii need two more bars of count
  in."** (STAGE-GIG-FIXES, CHECKLIST).
  - Close: the app's one close button, top right; one tap closes, mid-song too. The phone's Back closes Stage mode (Stage
    settings first) and nothing underneath. The choppy feel came from the 1 s hold, Back acting on the screen under
    Stage mode, and the setlist redrawing in view after it closed. ‹ Back (the song before) is now ‹ Previous.
  - The two flashing boxes (the click's beat boxes) now sit apart: top-left corner, and just inside the close, top right.
  - His question: on a timed song the gold line moved by itself, but after 3 lines with no tap it turned into a dashed
    "Tap your line" box for the rest of the song; on his Dropbox song (no timing) it waited on line 1 for a tap. Now it
    never needs a tap: timed songs follow the timing to the end; untimed songs move at an even pace from their length
    (or BPM), labelled "Not timed yet · scrolling at an even pace".
  - Count-in: 3 bars of 1 2 3 4 (was 1), accents kept; Stage settings → Count-in 1–4 bars; the words still land on time.
  - Dev branch only, not published. Tests: GIG1–GIG4, LYR1–LYR5, stage-lyrics unit.
  - **For the bandleader:** a song's own 3–4 bar count-in needs a database rule change (yes/no).

- **Dec 25, "tutorial page B the overview is way to big. go with C", then "if not C, becuase it has problems you
  outlined. go with B but make the overview smaller."** Kept B and made the overview one short gold card (5eff8cf).
  - Watch first, the title, 8:17 and ▶.
  - At most 100 px tall (243 before); "✓ Watched · Watch again" once seen.
  - Start here shows on a phone's first screen.
  - Pictures: samples/tutorials-reorg/after-b2-*. On staging only.
- **Dec 25, "It looks like we already had a search bar at the top ... you added a second search bar get rid of that
  second one"** (FIND-ANYTHING): the "Find anything" card under Help's search is gone. Help's one search box now lists
  the matching features (where each lives, Take me there) above the lessons. A test checks Help has exactly one search
  input. Pictures: samples/find/help-search-stage-{dark,light}.png.

- **Dec 25 night, decisions taken under the bandleader's overnight delegation** ("you make the decision"):
  - FIND-TAB-MENUS: **no.** One Find box in Home ⋮ plus Help's one search box is enough; a box in every tab's ⋮ would
    be the kind of duplicate he asked us not to add. Left off.
  - FIND-HOME-MAGNIFIER: **not now.** It changes the Home header (outside the asked area) and Home ⋮ is one tap away.
  - FIND-BACK: closing a screen opened from Find returns to the results (routed to CLOSE-BACK-ALL).
  - Find anything goes out with the next publish if the full suite and the Dec 25 audit are green.

- **Dec 25, "i went to home tab, menu, scrolled down to create another band, swiped to go back since there's not close
  button. swiping was fragile, glitched, the closed the app on 2nd or 3rd swipe ... why doesnt this screen have a close
  buton....this is the 2nd instance ... have you're team review the app and fix this issue in every screen that needs
  it"**, then **"when i tap an item, and then close that item, i'm navigated back to the home tab, i should be taken back
  to the open help menu where i navigated from"** (CLOSE-BACK-ALL, with FIND-BACK). Audit: CLOSE-BACK-AUDIT.md.
  - Why the app closed: the old Back trap pushed three history entries at start-up and one more on every Back. Chrome
    skips entries a page adds without a tap, so each swipe used one up; by the 2nd or 3rd swipe in a row Chrome went
    past them all and left the app. Create another band and Switch band weren't known to Back at all (Back did nothing,
    so he swiped again). Chrome also restored the scroll on each same-page Back: the glitch.
  - Now: one history entry per open screen, added at the tap that opened it; each Back closes exactly one layer. Every
    screen over the app is found by one shared rule, not a list that missed some (What's new, App version, the lyrics
    editor, a portrait, Announcements …).
  - Create another band, Switch band and the 3-band notice have the app's standard × top right; Create another band from
    Switch band has ‹ Back to it; Sign in and Create your account have ‹ Back to the welcome screen.
  - Closing a screen opened from any ⋮ menu (×, Cancel, Back, a tap outside) brings that menu back, scrolled where it
    was; Back again closes the menu. The same for Find anything (Take me there → close → the results, same words and
    scroll → Back → Home ⋮) and Help's search. Help's lesson → Back → Help where it was → Back → Home ⋮.
  - The chat thread's ‹ Chats pill keeps its look; its tap area grew to 44 px (it was 33 px tall).
  - Proof: closeback.browser.test.mjs CB1–CB7 walk every ⋮ row in every tab as the bandleader and as a musician, plus
    screens from cards, lists, Help and inside screens. Pictures: samples/close-back/. Dev branch only, not published.

- **Dec 25 night, "nothing should be duplicated unless it's meant to be, unless it makes sense ... I need you to make a
  judgment call, not just apply a blanket policy"** (DUPLICATES-REVIEW; decisions taken under the overnight delegation).
  - The whole app was walked at phone size as the bandleader and as a musician; each repeat was judged in
    DUPLICATES-REVIEW.md: 29 found, 22 kept with a reason, 2 merged, 5 sent to the agents changing those areas.
  - Fixed: an iPhone in Safari was asked about alerts and then, seconds after Not now, asked again in other words to add
    the app to the Home Screen; now the Home Screen steps are the one ask.
  - Fixed: Song details had two things called Lyrics; the web link now reads "♪ Lyrics page".
  - Sent to the Stage mode agent: Stage mode's two contradicting notices (merge), the open setlist's two "missing"
    cards (merge), and "Stage setlist" → "Printable setlist". Sent to the close/Back agent: a hidden leftover setlist ⋮
    after Stage mode in their uncommitted work.
  - New check, dupwalk DUP1–DUP4: one search box per screen, no menu item twice, first-run prompts one at a time. No
    blanket "no duplicates" test. Pictures: samples/duplicates/. Dev branch only, not published.
- **Dec 25, duplicates review follow-up (STAGE-GIG-DUPES).** Stage mode's two notices are one true line; the stale "the
  lyrics move only when you tap" is gone everywhere (Stage mode, Song details' lyrics card, Set the timing, the tempo
  fixer and setlist line; Help had none). The open setlist's tempo and length cards are one card, "Missing details:
  1 tempo, 2 lengths · Fix", and Fix asks which fixer. Setlist ⋮ "Stage setlist" is now "Printable setlist" (Find keeps
  "stage setlist"). Pictures: samples/stage-dupes/. Two lessons showing the old label need re-filming. Dev branch only.
- **Dec 25, audit fixes decided overnight (HOME-VOTE-TWICE, PAY-MUSICIAN-SAME-NUMBER, PUBLISH-ASSIST-CLEANUP,
  ONB-BACK-TWICE, CLOSE-BACK-PAYTERMS).** The bandleader was asleep and had delegated overnight decisions to the lead
  session; these four were the lead session's calls under that delegation. A musician's Home asks for a rehearsal vote
  once (the REHEARSAL VOTE pill or strip; the "1 rehearsal response needed" cue steps aside and NEEDS YOU doesn't count
  it); a musician's Pay shows one card, Your cut (the "This year" card repeated its figure, and an "Owed to you" card
  would have repeated the Your balance pill); publish-live.yml's clean-up also removes production/assist.json. (The
  kit's LOGO_LESSONS already listed announcement, 3909420, so that item was left as is.) Create another band and Switch
  band keep only the × (the old "Back to my band" / "Back" link at the foot is gone), and + Add payment terms closes
  without "Discard changes?" when nothing was typed. "Find a rehearsal date" needs a re-film (LESSONS-STATUS row 11). Pictures:
  samples/audit-fixes-dec25/. Dev branch only; nothing live.

## 442 — Dec 25: Rich: "Any band member can send a gig proposal or gig offer."
- "Any band member can send a gig proposal or gig offer."
- "Gig proposal" is his name for the gig offer (request 441 used it the same way). The app has no separate gig-proposal
  feature; rehearsal proposals were already open to every bandmate. Nothing was invented.
- **Built (dev branch, not live; GIG-OFFER.md section 1b, CHECKLIST GIG-OFFER-ANY-MEMBER):** any active owner, admin or
  musician sends a gig offer from Calendar → a day → Gig offer, Calendar ⋮ → Gig offer, Gig offers → + New gig offer
  or the Assistant. A musician's form has no fee field (the fee stays owners' and admins'); they follow their offer on
  Home and may delete it; Book it, Decline and Nudge stay with owners and admins. Wording that named the sender as the
  one who books it now says "the bandleader" when the sender is a musician. Phone alerts go out "From Eli".
  Guests, former and pending members and outsiders still can't send one. Proof: rules GO-R6.1–GO-R6.4, unit GO-U7,
  push-worker PW21b, assist worker and schema tests, browser GOD6.
- **Waiting on:** the next publish (Rich chose: publish the current version first, this one after). Three approvals
  at that publish: the **live database rules** (create widened to musicians), and **redeploying the alert relay**
  (staging/push-worker: it refused a musician's "offer sent" alert) and **the Assistant worker** (it turned a
  musician's gig offer into "Suggest a gig"). Until the relay is redeployed, a musician's offer reaches bandmates'
  Home and banner but not their lock screens.


## 443 — Dec 25: Rich: "We also need to make sure this is going to work on Android tablets and iPads."
- "We also need to make sure this is going to work on Android tablets and iPads."
- **Walked (dev branch, not live; CHECKLIST "TABLETS"):** from nothing (start a band on an iPad, join on a Galaxy Tab),
  every tab, every ⋮ row as owner and musician, Help with a lesson playing, Find anything, Stage mode, Play along, the
  flyer editor, a gig offer, the invitation page and sign-in, on iPad mini, iPad Pro 11, iPad (gen 7), Galaxy Tab S4
  and an 800 x 1280 Android tablet, upright and sideways, dark and light, turning the tablet with screens open. Nothing
  was broken in the layout: no sideways scroll, nothing cut off, every × on screen and tappable, the tab bar always
  reachable. Pictures: samples/tablets/.
- **Fixed:** an iPad whose Safari reports itself as a Mac (the iPadOS default) was offered "Turn on alerts", which
  can't work in a Safari tab, and the Add to Home Screen steps never appeared; My notifications said "Off". Now it gets
  the Home Screen steps and "On iPad, alerts need GigLine on your Home Screen (iPadOS 16.4 or later)". Open in Maps and
  the stuck-update help treat it as an iPad too. Proof: TAB1–TAB3 (browser/tablets.browser.test.mjs).
- **Needs his decision (pictures first, nothing applied):** (1) a wider app column on tablets
  (samples/tablets/proposal-wider-column-*.png); recommendation: not this, a proper two-pane tablet design later;
  (2) letting the installed Android app turn sideways (TABLET-ROTATE; it is locked upright today).
- **Needs a real device:** iPad Safari itself, Add to Home Screen and real alerts on iPad (iPadOS 16.4+), Chrome's
  Install and alerts on an Android tablet (CHECKLIST TABLET-REAL-DEVICE lists the steps).

## 444 — Dec 25: Rich: "Yes allowed to turn sideways"
- "Yes allowed to turn sideways" (his yes to TABLET-ROTATE, from request 443).
- **Done (dev branch, not live):** the installed app is no longer locked upright (`manifest.json` and the staging build
  say `"orientation": "any"`; the live build copies the manifest as it is).
- **Walked:** phones turn too, so on an iPhone held sideways (844 x 390) and an Android phone (915 x 412), dark and
  light: every tab, every ⋮ row as owner and musician, Help and a lesson playing, Find anything, My notifications, a
  calendar day, the gig page, Stage mode, band chat, the invitation, create account, join and sign-in, and turning with
  a menu open.
- **Fixed, sideways phones only (upright phones and tablets unchanged):** the tab headers took 152 of 390 px (Chat
  showed a sliver): now a compact 72 px band; Calendar's Next rehearsal shortcut fell below the header; Chat rows were
  squeezed flat instead of scrolling; Stage mode's song page had its top out of reach and the click boxes cut off; a
  lesson's video played about 90 px tall (now 172 to 194 px). Proof: TAB4 in browser/tablets.browser.test.mjs; pictures
  samples/tablets/phone-sideways-*.png.
- **Still open:** Chat's squeeze on a small upright phone with a big band (TABLET-ROTATE-CHAT-UPRIGHT), Stage mode
  sideways with lyrics on a phone (TABLET-ROTATE-STAGE-LYRICS), and a real phone and tablet in hand (TABLET-REAL-DEVICE).

## 445 — Dec 25: Rich: "what needs to go under the start here" (START-HERE)
- "The word alerts is in two of those three videos on under begin here is that right? Do we need to consider I want
  your team to consider what needs to go under the start here" — then, on the recommendation: "Go with your
  recommendation".
- Yes: two of Start here's three rows were about alerts (Turn on phone alerts; Read reminders and choose your alerts),
  and Add to Home Screen was a third about the same phone set-up. Start here now holds what a new member does first,
  on their own phone (TUTORIALS-REORG.md, "Start here, redesigned"):
  1. **Set up your band: songs, a gig, invites** (the quick-start Show me), at the top only for the band's owners and
     admins; still under Your band & members for everyone.
  2. **Get GigLine on your phone**: one Show me in place of "Add to your Home Screen" and "Turn on phone alerts" (their
     old ids still open it). Add to Home Screen first (iPhone: Share → Add to Home Screen; Android: ⋮ → Install app),
     skipped when the app already runs from the Home Screen; then My notifications → Turn on phone alerts → Allow →
     Test my alerts, ending on the test. An iPhone in Safari is sent to the new icon for the alerts; a build without
     phone alerts ends after the Home Screen.
  3. **Add your profile photo** (video and Show me).
  4. **Mark the dates you can't make** (Show me), moved from Calendar & rehearsals.
  5. **Tell the band how to pay you** (video and Show me), moved from Getting paid.
- **Read reminders and choose your alerts** moved to Your bands & account. **Find anything** has no row (the search
  box at the top of Help is it) and **Ask the Assistant** is out of the catalogue until it's live.
- Every lesson row in Help has one design: a same-size tile (poster, or a gold-edged ☝ for a walkthrough), the title,
  its line, then "▶ 1:16" or "☝ Show me"; a video with a walkthrough has a small "☝ Show me" pill on that line instead
  of the full-width "Show me on my screen" bar. No tab chips inside Start here. Start here's line counts progress
  ("Your first steps · 2 of 5 done", for the rows that person sees; a walkthrough counts once Finish is tapped, not on
  Exit); other headings count "lessons". The line "Every lesson is open to everyone. Bandleader marks lessons for
  whoever runs the band." is gone.
- **Proof:** unit HELP-U1, U3, U5, HELP-U-PHONE; browser HELP1–HELP4, GD-PHONE1–4 (replaces GD-ALERTS). Pictures:
  `samples/start-here/` (before and after, musician and bandleader, dark and light).
- **Waiting on:** five filmed lessons' last lines name the wrong next lesson in the new order (TS1 fails until they're
  re-voiced; LESSONS-STATUS.md lists the lines). Nothing is live until the next publish.

## 446 — Dec 26: Rich: "Just load it to the live app" (the band assistant; ASSIST-LIVE-SOAK)
- "Publish the AI soak I can explore it I don't want to have to wait till tomorrow I may have some change requests",
  then "Just load it to the live app". On the privacy-policy line for the Assistant (LEAVE-DELETE-ERRORS.md, proposed
  Dec 25): "Yes".
- **This overrides the blind-test gate, on Rich's decision.** The gate (ASSIST-BLIND-TEST.md, "Before the live app")
  was not met: the best scorer, gpt-oss-120b, got 16/20 on blind set D with 2 invented values. Rich chose to put it
  live now and watch it, rather than wait for set E.
- **What changed for the launch:**
  - The live worker's model is `@cf/openai/gpt-oss-120b` at low reasoning (`REASONING:low`), the best scorer; Llama
    scored worse. The `LIVE_ASSIST_MODEL` live-app variable still overrides it. Limits unchanged: 25 uses a person,
    60 a band, 250 in all, 6,000 Neurons a day (.github/workflows/publish-live.yml; production/LIVE-ASSIST-SETUP.md).
  - Because the gate wasn't met, every live build with the Assistant shows the confirm card ("Here's what I
    understood": the form and each value, before anything is filled): production/build-live.mjs sets
    `window.OOT_ASSIST_CONFIRM = true` whenever production/assist.json is present. Staging is unchanged.
  - The privacy line, approved Dec 26, is in PRIVACY-POLICY-DRAFT.md and the app's Privacy page (js/oot-legal.js,
    section 4 paragraph and a section 2 row), shown only in builds that include the Assistant.
- **Proof:** unit LEGAL1, LEGAL5 (legal.unit.test.mjs), ASSIST-P4 and ASSIST-LIVE-SOAK (switchover-tools.unit.test.mjs),
  the worker's own tests, and the assistant browser stories (AI6 is the confirm card).
- **Watching:** CHECKLIST ASSIST-LIVE-SOAK.

## 447 — Dec 26: Rich: "Yes build the rehearsal card like the pictures" (REH-VOTE-HOME-CARD)
- Approved the design team's Home rehearsal vote card (design-reh A2: Sam before voting, Sam after voting, the "a day
  later" variant, and Pat), the recommended variant: the card shrinks to the small tile a day after voting.
- **Built:** a blue card under the gig offer card, in its shape. A bandmate who owes a vote votes Yes, Maybe or Can't
  from Home (Choose dates opens the vote sheet when there are several); after voting the same card shows their answer
  and Change my answer, and folds into the small tile 24 hours later. The proposer, owner or admin sees the count,
  "Still to answer", See who's in and a Nudge link. The card goes when the proposal is confirmed, canceled or past; the
  old red REHEARSAL VOTE tile steps aside while it shows. The picture's "Needs you" tag reads "Vote needed" (Rich said
  on Dec 26 he doesn't like "needs you"). No "vote by" date: proposals don't have one (CHECKLIST REH-VOTE-BY).
- **Proof:** browser RVC1 and RVC2 (rehvotecard.browser.test.mjs), HV1 updated. CHECKLIST REH-VOTE-HOME-CARD; two
  lessons to re-film (REH-VOTE-CARD-REFILM). Nothing is live until the next publish.

## 448 — Dec 26: Rich: the Assistant redesign, "What are you looking to do?" (ASSIST-REDESIGN)
- In his words, paraphrased: change "What do you need?" to "What are you looking to do?", with a list to scroll through
  of everything the Assistant can do, most-used first (he'll review the order). Once a task is picked, tell the person
  to tap the big box and speak normally. When they're done, a button like "Done, process" (not "Fill form", which
  sounds amateur; a smaller, more attractive pill, not the giant gold bar) fills the form and shows it. Fields it
  couldn't fill are highlighted, not labelled "Needs you"; tapping into one takes the highlight off, and there must be a
  way to just move on, because there may be no information for every field.
- Built on Designer 2's flow with his changes, for every form the Assistant fills, dark and light, 360 and 390 wide.
  Before/after pictures: `samples/assistant-redesign/`. Details and proof: CHECKLIST ASSIST-REDESIGN; the order is
  ASSIST-REDESIGN-ORDER for his review. Nothing is live until the next publish (his yes).

## 449 — Dec 26: Rich: "get rid of the thumbnails down below" (HELP-SHELF-REVIEW)
- The "What GigLine does best" row of lesson posters at the bottom of Help & tutorials is gone. Every lesson it
  pointed to is still in its topic in All lessons, and the overview still stands alone at the top.
- **Proof:** help.browser HELP3 and help.unit HELP-U-PATHS. CHECKLIST HELP-SHELF-REVIEW (closed). Nothing is live
  until the next publish.

## 450 — Dec 26: Rich: "The calendar key is sitting on the logo; it moved. Fix it, move it back." and "the American flag represents holidays but that's not in the key" (CAL-KEY-OVER-LOGO, CAL-KEY-HOLIDAY)
- **What he saw (reproduced on the live build, efd982b, with a fictional band that has an uploaded logo):** the key sat
  on the band's logo in the Calendar header in two cases. (1) No next gig or rehearsal (the two pills hidden), upright,
  at every phone width: since Dec 10 (a81d55c, "Calendar key: the key drawing again, on the left under the logo") the
  rule `body.oot-band-mode #sc-cal #calendar-hero .oot-hero-actions{left:12px;right:auto}` in js/oot-event-cancel.js
  moved the key left for every band, but only the pill rule in css/oot-accounts.css drops it below the logo, so with no
  pills it stayed at the top, on the logo. (2) Held sideways (Dec 25, 4d23943), even with the pills: the header is one
  72 px band with no room under the logo, so the key (still left:12px, bottom:3px) sat on it. The return-to-this-month
  button also sat on the Next rehearsal pill sideways.
- **Built:** the left placement applies only while the pills show (upright: under the logo, Rich's Dec 10 spot,
  unchanged). With no pills the key is top right again, where it sat before Dec 10, and the return button sits just
  under it. Sideways the key sits just left of the pills (with no pills, top right) and the return button left of the
  key. No other tab changes; colours unchanged.
- **The key and Holiday:** the key's sheet already lists Holiday (the same US flag the month marks the day with) and
  Birthday, on live and on the branch. Held sideways, though, the sheet is taller than the screen: Holiday (844 x 390)
  and Birthday sat below the bottom edge, reachable only by a scroll. Sideways the sheet now shows two columns, all
  seven rows at once. If he saw it upright on his phone with Holiday missing, that is not reproduced here (CHECKLIST
  CAL-KEY-HOLIDAY asks which).
- **Proof:** browser CKS1 (calkeyspot.browser.test.mjs): 360 and 412 upright and 800 sideways, no pills and with pills,
  this month and another, the key clear of the logo, the pills and the return button; the key lists Holiday with the
  month's flag and Birthday, all rows in view sideways; a bandmate who joins sees the same. CKS1 fails on the live
  build. Nothing is live until the next publish.

## 451 — Dec 26: Rich: "There should always be a delete button: a trash can" (DELETE-CONSISTENCY, GIGOFFER-SHEET-ACTIONS)
- "I have a feeling we're getting away from consistency. Sometimes it says Delete, sometimes it's a red trash can,
  sometimes both. You added the delete button to the gig offer, but it looks terrible: a pill in between two other big
  pills, it doesn't stand out. It needs to be a delete icon like we have in the rest of the app. The pills above and
  below it, the whole thing just looks bad."
- **He was right:** 29 delete/remove controls in six looks (DELETE-CONTROLS.md). **Standard:** the round red trash can
  in a sheet's header left of the ×; the red Delete row last in ⋮ menus; "Delete <name>?" … Delete / Keep it.
- **Built:** the gig offer sheet (trash can in the header for leaders and the sender; Book it the one solid button;
  Decline and Change my answer quiet; All gig offers quiet); Personal event Delete asks first. Reimbursement requests
  (Pay) get the same can.
- **Proposals (pictures, need his yes):** Personal, Unavailable and Important date sheets to the header can; payout;
  row cans and glyphs; chat message picker; the question's picture. Nothing is live until the next publish.

## 452 — Dec 26: Rich: closing a screen opened from a ⋮ menu flashes the tab first (MENU-RETURN-FLASH)
- "Every time I navigated, let's say open the menu and then I selected a menu item within that menu, when I close that
  menu item it first flashes the tab that I'm on. You see the page of the tab for about a full half second and then the
  menu comes up, so it almost has like a glitch." Seen on about three tabs and five items, every time.
- **Done:** the menu is put back in the same moment the screen closes (no frame of the bare tab), for the × and for the
  phone's Back. Before: about 200 ms of bare tab here, up to 330 ms with the CPU slowed 4×; after: none.
- **Proof:** CHECKLIST MENU-RETURN-FLASH; menuflash.browser.test.mjs. Goes live with the next publish.

## 453 — Dec 26: Rich: "Yes build the contacts, great design, let's go with the compact design" (MATES-CONTACTS-COMPACT)
- His asks (Dec 26): take the role pills and the count off the Contacts strip, make it sleeker and fix the badly
  placed arrow; take the "Show" role picker out of the opened list; sort A to Z by first name with letter headers; a
  search box for long lists and an A–Z jump for 200 contacts. He approved option A of design review C2 (03-A-closed,
  04-A-opened, 10-A-search-ra, 11-A-jump-R).
- **Built:** a 64px strip with CONTACTS and a 40px round chevron button like the roster's ⋮; the opened list A to Z by
  first name with no role picker; a search box from 8 contacts (name, role, venue, email or phone, highlighted, names
  first); letter headers and an A–Z index (tap or slide) from 15. Everything else about Contacts is unchanged.
- **Proof:** browser CT6 (contacts.browser.test.mjs), CT1 and CT5 updated, unit CT-U6. CHECKLIST MATES-CONTACTS-COMPACT;
  two lessons to re-film (CONTACTS-COMPACT-REFILM). Nothing is live until the next publish.

## 454 — Dec 26: Rich: "the calendar drop-down menu is much cleaner like that, make that change" (CAL-MENU-ONE-ROW)
- Approved design M3 option A, "one row each", for Calendar ⋮.
- **Built:** Calendar ⋮ has one row for Rehearsal proposals and one for Gig offers (the separate "New rehearsal
  proposal" and "New gig offer" rows are gone). Each list starts with its own + New (+ New proposal, + New gig offer),
  which opens the same form; empty lists say how to start. Gig offers shows whenever the person may send one or offers
  exist. Calendar → a day and Home's "+ Plan a rehearsal" are unchanged. Find and the tests follow the new path.
- **Proof:** browser CALMENU1 and CALMENU2 (calmenu.browser.test.mjs) and the updated proposal and gig offer stories.
  CHECKLIST CAL-MENU-ONE-ROW (closes CAL-MENU-OFFER-NAMES); propose-rehearsal re-film batched (CAL-MENU-REFILM).
## 455 — Dec 26: the bandleader: "this page is the worst page of the app… we need a total reworking of this" (PAY-REWORK)
- His words, in order: "I'm not happy with the way the pay tab looks… it's posted twice… I don't like the log being
  displayed… I'm not impressed with the big giant gold button… I don't like how it drops down"; then on the proposal
  pictures: "I like better the second one… there should be one button… enter transaction… and I definitely don't want
  to see the who's owed all opened up… some kind of nice unobtrusive notice"; then "Other income… expenses covered by
  reimbursement", "Option a in connection with approving my own reimbursement" and "Only the leader can split gigpay".
- **Built:** CHECKLIST PAY-REWORK, PAY-YOURCUT-LABEL, PAY-OWNER-DUP, PAY-OWED-SELF, PAY-INCOME, PAY-SOLE-APPROVER,
  ONLY-LEADER-SPLITS (UI), PAY-REQ-DELETE. The money maths is unchanged.
- Then: "I set up a reimbursement transaction and now I want to delete it… there should always be… a trash can":
  PAY-REQ-DELETE (owners and admins; the round red trash beside ×, asks first).
- **Waiting on approval:** ONLY-LEADER-SPLITS-RULES and PAY-REQ-DELETE-OWN-RULES (rules changes). **To do:** PAY-REWORK-REFILM (four lessons).
- **Proof:** browser/payrework.browser.test.mjs and the updated Pay stories; pictures in `samples/pay-rework/`.
  Nothing is live until the next publish.
## 456 — Dec 26: the bandleader: "make these five or six items and that when you tap it there's a larger narrative" (WELCOME-HIGHLIGHTS)
- His list, in his order: the Assistant ("saves keystrokes and time"); proposing gigs and rehearsals (notifications,
  tracking, voting, auto-post to calendar); band and personal calendar (personal events kept confidential); the song
  list's auto-fill (BPM, lyric link, YouTube link, album art); then "Stage mode and set list and flyer create I want all
  those added"; pay split; managing multiple music projects (last).
- **Built:** the welcome card keeps its behaviour and gains a lead line, nine highlight rows that open a short
  paragraph in place (one at a time), and ▶ Watch the overview (Help & tutorials, overview first) with Not now pinned at
  the bottom. On a 360×640 phone the rows scroll between the heading and the buttons. The Assistant row shows only in
  builds that have the Assistant. Wording softened where the app can't back the claim (no "90 percent"; a gig offer is
  booked with a tap, not posted automatically; offline "once you've opened tonight's setlist").
- **Proof:** TW1 and TW2 (tutwelcome.browser.test.mjs). CHECKLIST WELCOME-HIGHLIGHTS (the overview doesn't yet show
  items 1, 2, 4 and 6: OVERVIEW-ASSISTANT). Waiting on his review of the wording. Nothing is live until the next publish.
## 457 — Dec 26: the bandleader on the welcome card's paragraphs: "sounds like elementary school… clear, polished, showing the benefits" (WELCOME-COPY-V3)
- His words: "I don't like the sentence skip most of the typing… you need to use the phrase manual entry… a time-saving
  feature"; "have some experts look at it… clear polished showing the benefits of the program". Three writers each wrote
  all nine. He chose writer 1 for the Assistant and writer 3 for the rest, with: "Don't use the word busy days use the
  word blackout days or personal days or both. And don't say nothing reaches the band until you check it and tap or say
  it better something like tap the ploy to send to band" (heard as "tap Post to send to band"), and "keep the new
  guidelines… make any necessary changes in any of the other line items".
- **Built:** the nine paragraphs in `HIGHLIGHTS` (js/oot-welcome-tutorials.js); titles unchanged. The Assistant ends
  "Look it over, then one tap sends it to the band." (his meaning; the button's label differs by form, so no one label
  is named). "Blackout days" in the Assistant row; the calendar and bands rows say bandmates see only that you're
  "unavailable" (the app's own word for that status), so "busy" is gone from the card.
- **Proof:** TW1 and TW2 (tutwelcome.browser.test.mjs, now checking the new wording and no "busy days", "!" or em
  dash). Picture: welcome-pictures/v3/assistant-open-dark.png. Nothing is live until the next publish.

## 458 — Dec 26: the bandleader: "Go with center… where the delete button is the lowest on the screen by itself, it should also be centred, on every other screen" (DELETE-CENTRED)
- His words, in order: "The delete button needs to be down at the bottom, not by the close X on the top right. The
  other buttons are too big; none of them need to be that big"; "I like number one, but make the delete button small
  at the bottom; it doesn't have to be the whole row"; "balance them, and make the delete button smaller again"; "book
  it should be before decline… on the left, decline on the right… I don't want the decline button to be solid red cuz
  then it'll look like delete"; "what is the little white drop down on the bottom right hand side… that should be in the
  menu"; "make sure that the delete button is the same size as it is on other screens"; "Go with center, and in other
  instances within the app where the delete button is the lowest on the screen by itself, it should also be centred, on
  every other screen."
- **Built:** CHECKLIST DELETE-CENTRED and GIG-OFFER-ALL-LINK-REMOVED (the gig offer sheet; Personal event,
  Unavailable, Important date, the r968 blackout; row cans, the chat picker and the question's glyph), the standard in
  DELETE-CONTROLS.md. Pay sheets: with the Pay work. **To do:** GIG-OFFER-LESSON-REFILM (the lesson shows the old
  sheet); IDATE-ACTION-ROW-SPACE (found, not changed).
- **Proof:** unit delete-controls DEL1–DEL5; browser gigofferdelete, availability, calendarviews, gigoffer,
  tutorial-gigoffer, busymark. Pictures in the bandleader's delete-pictures/v3. Nothing is live until the next publish.

## 459 — Dec 26: the bandleader on the saved flyer: "There's a share button and a send to band button that seems a bit duplicative" (FLYER-ONE-SHARE)
- His words: "There's a share button and a send to band button that seems a bit duplicative"; on the proposal picture
  (yellow button gone, flyer moves up, the Saved notice points to Share): "Yes make the change".
- **Built:** the saved flyer's yellow "💬 Send to band chat" button and the line under it are gone. The green notice
  gets a second line: "Tap Share to send it to the band chat or other apps." Share → Band chat (first in the sheet)
  asks "Send flyer to <band>?" and posts it; a version 2 or later says "This replaces the earlier flyer" and bandmates'
  chat marks the earlier flyer "Older flyer — replaced by version N below" (the same post the old button made).
  The Assistant's flyer note and the flyer lesson's script now say Share → Band chat → Send.
- **Proof:** FS1 (flyerstory: version 2 saved, the notice checked, Share → Band chat → Send, Dana sees v1 replaced),
  FQ1, TUT-FLY, TUT-Y. Pictures: `flyer-pictures/share-one/`. CHECKLIST FLYER-ONE-SHARE; the two flyer lessons that
  show the old button are on FLYER-ONE-SHARE-REFILM. Nothing is live until the next publish.
## 460 — Dec 26: the bandleader on the Assistant's screens (ASSIST-FIELDS-C, ASSIST-ONE-LINE, ASSIST-PREPARE-BUTTON)
- Screen 2: "at the bottom where it says done fill it in I don't like that I wanted to say something like prepare
  for or prepare proposal whatever fits generate generate form something like that" → the button says "Prepare gig
  offer", "Prepare blackout" and so on ("Prepare form" when no task is picked).
- Screen 3, the Gig offer form: "that is way too much narrative… you don't need to tell me how many pieces of
  information captured to be very concise" → one line. After several rounds his final words: "Tap any filled-in field
  to edit." ("Don't use the phrase change it, use the phrase edit"), with "Leave them blank" and "Clear all" under it
  ("How about clear all": Undo and the older Clear fills are both Clear all now).
- Screen 4: "I expected to see the fields that needed information… they're not highlighted enough" → three options;
  "Yes go with c": gold edge and glow, "+ Add city" inside, a grey "optional" by the label; filled fields plain; no red.
- Screen 1 ("What are you looking to do?"): "we should do a search pill or bar there rather than have that list… tap
  and speak… and then you can provide one or more options" → ASSIST-SEARCH-BAR, waiting on a mock-up (not built).
- **Proof:** assist-ai AI1, AI7, AI8; assist ASSIST-P0; pictures in `assistant-pictures/fieldsC/`. The Assistant and
  gig-offer lessons need re-filming at the next pass (GIG-OFFER-LESSON-REFILM, ASSIST-LESSON-SCRIPT). Nothing is live
  until the next publish.
## 461 — Dec 26: the bandleader: "Yes let's build it" (the Assistant's search bar, ASSIST-SEARCH-BAR)
- His ask (request 460): "we should do a search pill or bar there rather than have that list… some kind of icon that I
  tap and speak to you and say something like I want to create a gig or I want to add a song… and then you can provide
  one or more options… to tap". He saw four mock-ups (opened, a clear gig, a vague ask, no match): "I like what I see…
  Yes let's build it".
- **Built:** one bar and a big gold mic with "Try saying" lines; Best match with what it understood and "Open <form>"
  (said once, the form filled from the same words); "Or did you mean"; equal choices for vague words; "I can't help
  with that one yet." with the full list; the mic falls back to the keyboard's mic with a clear line where speech
  recognition isn't available.
- **Proof:** assist-search SB1–SB4, assist-ai, assistpush, the rank() unit test; pictures in
  `assistant-pictures/searchbar/`. ASSIST-LESSON-REFILM added to the re-film batch. Nothing is live until the next publish.

## 462 — Dec 26: the bandleader: "Yes prepare" (REH-VOTE-BY)
- He said yes to building the rehearsal proposal's optional "Answer by" day, and that he'll approve the database rules
  part on his phone (on GitHub) at the next publish.
- **Built:** "Answer by (optional)" in Propose rehearsal, the gig offer's field and words; stored on the proposal.
  Sam's Home card reads "From Pat · vote by Sat, Jan 2" (without the day, "N of M answered" as before); the proposal
  status shows "Vote by …"; reminders name the day, as the gig offer's do. The Assistant doesn't fill it (it doesn't
  for gig offers either).
- **Proof:** browser RVC3, rules R10.1b, unit RH-BY1; pictures in voteby-pictures/. CHECKLIST REH-VOTE-BY. The rules
  change (one optional `answerBy` key on proposal create) goes live only with his approval at the next publish.
## 463 — Dec 26: the bandleader on the Share flyer sheet: "too busy… unclear setup" (FLYER-SHARE-SHEET)
- His words: "I still don't like this page it's too busy big buttons at the top I don't like I don't like the bottom
  this is a unclear setup we need to make this better I need some options"; on the options: "get rid of that yellow
  button and just put that option in the send menu"; on the size names: "should just be Facebook Instagram paper flyer
  etc."; on v3: "I like that better that's good but I don't like the phrase shape to fit the flyer shaped to fit we
  don't need that in there do we?" (also his report: tapping Letter didn't change the picture).
- **Built:** option B v3 without "The flyer is shaped to fit." (sheet and menu). One top card: a larger preview (tap
  for full size) and "Made for ▾" (Instagram post, Facebook post, Instagram or Facebook story, Text or WhatsApp, Paper
  flyer to print 8½ × 11; remembered on the phone, Instagram post first). SEND: Band chat, One bandmate, Other apps,
  Post it, then mark it posted (Instagram or Facebook). KEEP: Print it (paper flyer only), Save to phone, Caption ›. Gone: the format pills,
  the six big buttons, "Send as a message", the separate Print button, the always-open caption box and the log line
  (toasts instead). The picture race is fixed: the last pick always wins, with a loading state and Try again.
- **Proof:** FSS1 (flyershare.browser.test.mjs, also 4× CPU throttle) and the updated flyer stories. Pictures:
  `flyer-pictures/share-sheet/`. CHECKLIST FLYER-SHARE-SHEET. Nothing is live until the next publish.
## 464 — Dec 26: the bandleader on Find anything: "when I close that box it should take me back to where I started" (FIND-RETURN)
- His words: "When I go into the Home menu and tap in the search bar and put in 'flyer', it brings up a screen that
  says like 'take me here', 'show me this', and then there's a lesson at the bottom. I'm tapping on the top items like
  'take me there' and it started a video, but when I close that video it took me back to the Home screen instead of
  back to what I was looking at (the flyer info options). And there were more problems there too, I can't even recall,
  but it's not working smoothly … when I close that box it should take me back to where I started, the previous
  screen, so that I can look at the next item and explore."
- **Built:** anything opened from a Find result (a lesson video, a ☝ walkthrough, the sheet, panel or tab Take me there
  opened) comes back to the same results when closed with ×, Cancel, the phone's Back or Escape: the words still typed,
  the list where it was, the keyboard down. A Save, Send or Post still ends the trip. Find's × then brings Home ⋮
  back. Twelve rough edges found on the walk and fixed (CHECKLIST FIND-RETURN), among them: a video went to Help's
  list first (only a second × got back); every Take me there through a ⋮ item never came back; the same lesson was listed twice.
- **Proof:** findreturn.browser.test.mjs (leader and musician, "flyer", "gig offer", "setlist", "pay", "rehearsal").
  Pictures: find-pictures/. Open: FIND-SETTINGS-DONE (Stage settings has only Done). Nothing is live until the next
  publish.
## 465 — Dec 26: the bandleader on the Assistant's form line and its colours (ASSIST-FIELDS-C2)
- His words: "Remove the clear all and the other little sentence whatever it was I forget the colors make sure you're
  staying with the brighter gold color the highlight fields that don't have anything in them and instead of having a
  field tap any filled in field to edit just say tap any field to edit because that covers building fields and
  populated fields" ("building" is "blank" misheard by dictation).
- **Built:** the Assistant's line reads "Tap any field to edit." with nothing under it (Leave them blank and Clear all
  removed; other fills keep their Clear all). Every empty field's "+ Add …" prompt is the same bright gold #f5c518 as its
  edge (text fields' placeholders were a pale #ffe08a that read as white); #7a5800 in light mode. The Assistant's grey
  "optional" is 13 px, like the forms' own.
- **Proof:** assist-ai AI7 (every "+ Add" prompt computes to the same colour in dark and light; "optional" 13 px; the
  line exactly "Tap any field to edit."), AI8, assist-search SB1. Pictures: `assistant-pictures/fieldsC2/`. CHECKLIST
  ASSIST-FIELDS-C (follow-up C2). Nothing is live until the next publish.
## 466 — Dec 26: the bandleader on the Band logo and Band photo sheets: "tighter more concise more polished" (MEDIA-SHEET-SIMPLE)
- His words: "Band bar icon what the hell does this mean"; "Show the whole photo should have a zoom option because I
  want to start with seeing the whole photo and then I want to be able to zoom it to where I want it"; on the photo
  sheet, a finger on the photo didn't scroll and Reframe "didn't do anything for like 2 seconds", and "all the buttons and
  the business and the words… we need to rethink at it present this better tighter more concise more polished"; on the
  redesign, "much simpler and much easier to understand… have we given up any features", and then "Just add the
  adjustment icon now".
- **Built:** both sheets rebuilt to the approved design (js/oot-brand-sheet.js): one preview in Home's shape, one Zoom,
  Change picture and Save. A round logo on a background is cut out by itself (Undo round cut-out is in Change picture);
  Adjust small icon is in Change picture (the small icon follows Home until it's adjusted). The photo opens whole and
  Zoom goes from Whole photo to Close-up. The words under the logo moved to Home ⋮ → Words under the logo; the Band ID
  to Home ⋮ → App version & updates → Support details. Nothing else was given up.
- **Proof:** browser/mediasheet (MS1 to MS6) and the updated Home, logo and photo stories; CHECKLIST MEDIA-SHEET-SIMPLE,
  PHOTO-ZOOM-FROM-WHOLE, PHOTO-SCROLL-TRAP, REFRAME-LAG. **To do:** LESSON-REFILM-MEDIA-SHEETS. Pictures:
  `media-pictures/`. Nothing is live until the next publish.
## 467 — Dec 26: the bandleader on Mates → Contacts: "the add contacts button needs to be and remain at the top" (CONTACTS-ADD-AT-TOP)
- His words (Galaxy, live app): "When I added a contact the screen refreshed showed the contact but there was no more ad
  contact button I had to close contact and reopen it for the ad contact button to come back"; then "Upon closer look it
  did come back the ad contact button but it was at the bottom of the page and you have to scroll and if I have a
  hundred contacts that would be ridiculous to have to scroll to the bottom so we need to fix that the ad contacts
  button needs to be and remain at the top no matter how many contacts you have" ("ad" is "add" misheard by dictation).
- **Found:** the button was never removed. Since the Contacts card (Dec 15) it closed the frame at the foot of the list,
  so every contact pushed it further down; from 2 contacts it was below the screen after a save. Both the previous live
  build (efd982b) and the current one (edae6ac) have it.
- **Built:** + Add contact sits in the strip that sticks under CONTACTS: a full-width row under 8 contacts (and above
  "No contacts yet" with none), a compact gold "+ Add" beside the search box from 8. Only one button; none at the
  bottom. A new contact scrolls into view under the strip after Save. The search box reads "Search contacts" so it has
  room to type at 360 px.
- **Proof:** browser CT7 (contacts.browser.test.mjs), CT5 updated. Pictures: `contacts-pictures/addbtn/` (compare.jpg,
  before/after at 390 dark and light, top and middle). CHECKLIST CONTACTS-ADD-AT-TOP. Nothing is live until the next
  publish.
## 468 — Dec 26: the bandleader on his Galaxy after the edae6ac publish: "The green update bar is not going away again" (UPD-STUCK)
- His words: "The green update bar is not going away again"; then "I pulled down on the app to refresh it refresh when it
  came back it was gone and the app was updated but I don't like doing that other members are not going to know what to
  do".
- **Found:** reproduced on the published page with its real service worker and a phone-speed server: Update now on "A
  fresh update is ready" closed the card, the phone's Back history gave the card's entry back 0.3 s later, and that
  history move cancelled the reload still on its way. The old build stayed and the card came back at every check.
- **Built:** the Back history stands still once the page is leaving (the update reload, and on Chrome every page load);
  the service worker asks the server for the page afresh, and the update reload never opens the saved copy while the
  server is answering. No-signal opening unchanged. No manual step: a dropped update reload is started again by itself
  after 20 s (twice), and one that lands on the old build updates again by itself (twice) before any note; the last-resort
  note says "Pull down on the app to refresh it" instead of clearing browser data.
- **Proof:** browser/updatestuck UPDS1–UPDS3 (failed before, pass now), UPDS5–UPDS6 (automatic retries), unit OFF7.
  CHECKLIST UPD-STUCK.
- **His phone today:** pull down to refresh (what he did), or on the card tap **Later**, then tap the green bar at the top
  straight away (or Home ⋮ → App version & updates → Update now). Nothing is live until the next publish.
## 469 — Dec 26: the bandleader on Home's rehearsal vote card: "nothing opens up" (REH-CARD-TAP)
- His words (his Galaxy, with a screenshot of "Rehearsal vote · 1 of 4 answered"): "When I tap the rehearsal proposal.
  It's not [tappable] nothing opens up there's no way to delete it view it edit it" ("Capital" in the dictation was
  "tappable"). Then: "When I tap this [See who's in] part of the rehearsal proposal a screen opens up that shows me the
  detail and has a delete button in there somewhere I think we don't need the [See who's in] part I think we just need
  to be able to tap anywhere on that proposal and have that screen show up and that can show me [who's in] and then
  I'll see the delete button in there."
- **Built:** a tap anywhere on the card opens that screen (the proposal: votes, Vote, and for a leader its ⋮ with Edit
  proposal and Cancel proposal); the "See who's in ›" row is gone; a quiet › and a press state say the card opens.
  Nudge and the vote buttons keep their own jobs. × and Back return to Home. Bandmates see it and vote, with no Edit
  or Cancel.
- **Proof:** browser/rehcardtap (RCT1 to RCT3), with rehvotecard, homevote and tutorial-proposerehearsal updated;
  CHECKLIST REH-CARD-TAP. Pictures: `rehearsal-card-pictures/tap/`. **Asked, not built:** REH-STATUS-DELETE-VISIBLE
  (Cancel proposal is in the sheet's ⋮, not a visible red can) and GOF-CARD-TAP (the gig offer card has the same dead
  title). **To do:** the propose-rehearsal lesson's dots2 line ("tap See who's in") needs new words at its re-film.
  Nothing is live until the next publish.
## 470 — Dec 26: the bandleader on the proposal's Delete: "it's buried in the menu" (REH-DELETE)
- His words: "talk to your design team about putting the delete button on the first page of that screen that opens up
  when you tap [See who's in] right now it's buried in the menu three dot menu you have to access that's not bad but it
  might make more sense to have it on the page itself without having to go into the menu question is where". After the
  three designers' pictures: "For the first item go with three or delete all these shows and the permission that's
  needed that's fine" (Designer B's "Can always in view"; read as also removing "All rehearsal proposals").
- **Built:** the standard red can, centred and pinned to the Proposal status sheet's bottom edge (always in view) for
  the proposer, owners and admins; it asks "Delete <title>?" naming who already voted, then deletes it for the whole
  band, votes and all. Cancel proposal is retired; "All rehearsal proposals" is gone; the list's ⋮ ends with Delete
  proposal. Bandmates' Home cards go, an open sheet closes, and each gets "Pat deleted '<title>'". The database rule
  he approved lets the same people delete open and canceled proposals.
- **Proof:** browser/rehdelete (RDL1, RDL2), rules R10.10; CHECKLIST REH-DELETE. Pictures:
  `rehearsal-card-pictures/delete/compare.jpg`. **The live rules change waits for his live-rules approval at the next
  publish**, and must ship with the app change. Nothing is live until the next publish.

## 471 — Dec 26: the bandleader on the welcome card with the app's features: show it to members three times (WELCOME-3-OPENS)
- **Asked:** "I want that card of features… to open up when the members of my band open their app… allow them to close
  it without going in and then they should be on the homepage… show it for the next three times they open it and when
  they try to close it you can say it's going to open two more times because Rich really wants you to look at it and if
  they click through it you don't have to show it again."
- **Built:** js/oot-welcome-tutorials.js. The card shows on up to 3 app opens (a fresh start, or back after 30 minutes
  away), once per open. Not now → "<bandleader's first name> really wants you to see these · So this will open two more
  times… Watch the overview and it won't show again." with Got it (back to Home) and ▶ Watch the overview. The third Not
  now says where the tutorials are, for good. ▶ Watch the overview on either card ends it. VERSION 2, so members who
  closed the old one-time card get it again. The bandleader himself sees "Worth a few minutes" (no name).
- **Proof:** browser/tutwelcome TW3 (Sam: three opens then gone; Lee: watching ends it), TW1/TW2 updated. The test's
  start-up script now keeps what the app saved across reloads, so the "never again" checks are real. CHECKLIST
  WELCOME-3-OPENS.

## 472 — Dec 27: the bandleader: the Assistant lesson goes in Help; "check with your designers… where it should fall in the order" (ASSIST-LESSON-HELP-ROW)

- **Asked:** put the Assistant lesson in Help without asking; have the designers decide its heading and its place in the
  order, then put it there.
- **Done:** three designers, each covering every point. Placed last under Your bands & account, after Your other bands
  (A and C; B preferred Gigs after Book a gig). Bandleader pill kept. Not in Start here. Shown only where the Assistant is
  offered, in Help and in Find.
- **Proof:** unit suite 514 pass; browser/assist-ai AI1; help.browser HELP1–3. CHECKLIST ASSIST-LESSON-HELP-ROW;
  follow-up ASSIST-LESSON-NEXT-LINE (second-band's closing line).

## 473 — Dec 27: follows the bandleader's REH-CARD-TAP request: the gig offer card opens the same way (GOF-CARD-TAP)

- **Asked:** nothing new; REH-CARD-TAP (469) made Home's rehearsal vote card open when tapped anywhere, and the gig
  offer card right above it still opened only from its "See who's in ›" row or its answer buttons.
- **Done:** the gig offer card now works the same way: a tap anywhere opens the offer's sheet; the "See who's in ›"
  row is gone; a › in the top line (a real button for keyboards and screen readers) and a slight press state. In ·
  Maybe · Out and Answer for each date keep their own jobs. No colour or size changes.
- **Proof:** browser/gigoffer GO1–GO2, gigofferdelete GOD1–GOD6; unit suite. CHECKLIST GOF-CARD-TAP; follow-up: the
  gig offer lesson's filmed take still shows the old row (its narration already says "tap the card"); re-film with the
  next batch.

## 474 — Dec 27: the bandleader: the Calendar key moved to the right, but the overview shows it on the left; are the Next gig / Next rehearsal shortcuts gone? (CAL-KEY-ONE-SPOT)

- **Found:** the shortcuts show only when a gig or rehearsal is ahead (by design). The key jumped between top right
  (nothing booked) and bottom left (shortcuts showing).
- **Done:** upright, the key is always bottom left, under the logo, matching the overview video; the header looks the same
  either way. Proof: browser CKS1. CHECKLIST CAL-KEY-ONE-SPOT.


## 475 — Dec 27: the bandleader: the pay lessons make it sound like you pay inside the app (PAY-NOT-IN-APP)

- **Asked:** "you say you can settle up and pay via Venmo, tap the button… people will think you can actually pay through
  the app. Payment happens through Venmo or Cash App; you track it in GigLine." Probably more than one place, in the
  Show me and the pay lessons.
- **Done:** every pay line on screen, in Show me and in the lessons now says GigLine keeps track and the money moves in
  Venmo, Cash App, PayPal, Zelle or cash (How to pay me, Settle up's "Open Venmo to pay $300.00", Reimbursement, What's
  new, Show me pay-me and pay-open). Re-filmed pay-me, pay, settle-up, sub-gig and the overview, with the language
  reviewers' pay fixes and without the retired menu line (477). CHECKLIST PAY-NOT-IN-APP.

## 476 — Dec 27: the bandleader: the logo and band photo lessons mix old and current screens (TUT-BANDLOOK-STALE)

- **Asked:** look at the change-your-logo / change-your-band-photo video; it mixes current screens with ones that no
  longer exist.
- **Found:** one lesson covers both (band-look; Find's Change logo and Change band photo open it). The live build
  (edae6ac) has the new simple logo and photo sheets but still plays the Dec 25 take, filmed on the old sheets: Home and
  the ⋮ menu are current, the sheets (0:12–1:07, 1:21–1:41, 2:13–2:24) are gone. The branch already has the re-filmed
  take (a3fa0f9, 2:40, rev d0d657c7), checked frame by frame against today's app: all current, one take. It goes live
  with the pending publish (93f9c5a).
- **Proof:** browser TUT-LOOK, mediasheet MS1–MS6, help.browser; unit suite. CHECKLIST TUT-BANDLOOK-STALE; follow-up
  TUT-BANDLOOK-UNDO-LINE (one line names a menu item that isn't shown).

## 477 — Dec 27: the bandleader: "It moves on by itself" and the lessons' wording; run it by language people (LANG-PASS)

- **Asked:** the Show me opening card "It moves on by itself. Tap Pause any time." is "some of the worst use of the
  English language I've ever seen… just play the thing"; check the wording of every walkthrough and lesson with
  language people. Then, on the editors' findings: "For the menu line delete it. Go ahead with the calendar app
  language change."
- **Done:** three editors (a radio-script editor, a UX writer and a plain-language musician) reviewed every Show me
  card and lesson line independently; a fix went in where two agreed or one found something plainly wrong. The tour
  card says only what it shows; the hands-on card says "You do each step yourself. Tap Start, then tap what's circled
  in gold."; Show me lines fixed and re-narrated. HARD RULE 1 changed: the menu line is retired (the menu stays on
  screen, then the item is tapped). Calendar names: "GigLine's Calendar" and "your phone's calendar app", in lessons,
  Show me and the app's calendar-file notes. New HARD RULE 15 (no talk about the walkthrough or the app's lessons).
  Lessons re-filmed in batches (CHECKLIST LANG-PASS).
- **Proof:** unit TS-NOMETA, TK-MENU, TK-MENU-PENDING, TK-ALL; guide browser tests; the re-filmed lessons' recorders.

## 478 — Dec 27: the bandleader: Show me finger tile and › button do the same thing; chose option A with a dark gold-bordered SHOW ME tile, same-size video tile, two tiles on rows with both (HELP-ROW-ONE-TAP)

- **Asked:** a Help row with only a walkthrough had the ☝ tile on the left and a round pink › on the right, both
  starting the same thing ("duplicative and confusing"); run it by the design team. The designers' options went back;
  he chose option A, with his changes (mockup A2), and approved the A2 picture on Dec 27 ("I like it go with that").
- **Done:** no round button on the right of any Help lesson row. The ☝ tile is navy with a gold border and the words
  SHOW ME under the finger (no gold fill). A video's tile is its poster with a white ▶ in the middle and its length in
  the corner, the same size (56 × 72) and the same gold border. A row with one of them is one button: tap anywhere. A
  row with both shows the two tiles side by side (▶ poster, then ☝ SHOW ME), each its own button with its own label for
  screen readers; the rest of that row is not a button. The meta line no longer repeats "▶ 1:15" or "☝ Show me";
  Bandleader, the tab chip, New and ✓ Watched / Done stay, and a watched or done lesson gets a small green ✓ on its tile.
  Only the lesson rows changed (the overview card, headings and search are as they were).
- **Proof:** browser help HELP1–HELP4 (HELP4 checks tile size and colours in dark and light, no round button, the two
  tiles' order, labels and jobs, that the rest of a two-tile row does nothing, and the ✓ on the tile), the Show me
  stories (guide-*) now tap the ☝ SHOW ME tile. Before/after pictures in dark and light. CHECKLIST HELP-ROW-ONE-TAP;
  follow-up HELP-ROW-REFILM (the overview's Help ending shows the old rows).

## 479 — Dec 27: Independent lesson review, Dec 27: app truth fixes (LESSON-REVIEW-DEC27)

- **Asked:** fix what independent video reviewers found wrong in the app itself (not the films): the payer's own
  payout line, "(guest)" for a sub, a pay receipt under the red count, a round logo too big for Home, the invite
  example, cut-off text (stage setlist titles, Show until, the import box and toast, the reminder banner, Linked gig),
  Made for on the flyer's Share sheet, Help lengths a second long, the pay "Counts…" line, and the stray "›" on Home.
  Three larger changes as pictures only: where toasts sit, Start here ticking itself, and the tile under an open
  rehearsal vote.
- **Done:** the fixes listed in CHECKLIST LESSON-REVIEW-DEC27 (look unchanged apart from each fix); before/after phone
  pictures (dark, and light for the payout and logo). Proposals A10 (TOAST-SPOT), A13 (STARTHERE-AUTOTICK) and A14
  (VOTE-OPEN-TILE) wait for the bandleader's yes, with mockups. The round-logo fit (A4) is held for his choice: it
  conflicts with the approved full-width round logo (homelogo LF1).
- **Proof:** unit suite (HELP-U2 now checks lengths against the files; SP-U3b STAGE-WRAP); the browser tests named in
  the checklist entries.

## 480 — Dec 27: Independent lesson reviews, Dec 27: fix the lesson films, then the timing review's shared causes (LESSON-REVIEW-DEC27)

- **Asked:** fix the lessons the Dec 27 reviews failed and film each once more. The truth review of 7e430bd gave seven
  must-fixes (phone-calendar stops before the result; invite never sends the new link; add-song implies a key lookup;
  "anyone can send a gig offer"; subs can't see contacts; the Dec 26 clash between the Assistant's and the gig offer's
  gigs; the change-role Help card). The timing review then failed 12 of 14 lessons, mostly for six shared causes. Fix
  those causes in the kit, with checks while filming, before any more takes.
- **Done:** script and recorder fixes for all seven must-fixes (gig offer moved to Sat Dec 12, unit LF8). Kit checks
  TAKE-QA A–F (tutorial-qa.mjs): rings that cross nearby words (padding now shrinks to the free gap); a dim left with
  nothing lit (the held dim now lifts once the new sheet is still); pictures loading on camera; ringed controls cut off
  (the kit glides them into view first); the end hold (1.5–3 s, on the file's audio); taps 0.15 s from the words. Each
  lesson's timing must-fixes, plus its polish items where it is re-filmed anyway. Every lesson opens on Home, so all
  takes wait for the round-logo commit (A4); invite and band-look also wait for the app's join and editor fixes.
- **Proof:** unit suite (TK-QA, LF8); trial takes with the checks (book-gig passes; fill-details' trial failed on exactly
  the two faults the reviewers found); plain runs of every recorder touched. Review state per lesson in
  LESSONS-STATUS.md.

## Requests 481 to 483 (Dec 27)

- **481 (FAST-OPEN, OPENING-GAP)** "Loading the app is lagging… five whole seconds"; stuck on the blue loading page. Built;
  CHECKLIST FAST-OPEN has the cause, the measurement and the tests.
- **482 (APP-VERSION)** a version number that updates, at the top of What's new. Built. Notes in What's new are written by
  hand; the number goes up by itself with every publish.
- **483 (SOCIAL-PAD)** the faint pill behind Home's Facebook and Instagram buttons. Removed.

## Requests 484 to 486 (Dec 27)

- **484 (SONG-DETAILS-TOP)** Song details: every button at the top, Stage mode lyrics included, goes into one drop-down so the
  song's details come first. Three independent designs done and shown side by side; the choice became 487 to 490. Built.
- **485 (SONG-LYRICS-LAG)** the blank blue space for a second or more before Stage mode lyrics appear in Song details. The
  phone's own copy now shows at once; otherwise the space says "Checking for lyrics…". It is now in the song's ⋮ (487).
- **486 (CONTACT-LETTERS)** Contacts with the A–Z index: no letter headings in the list, only the A–Z on the right. Built.

## Requests 487 to 491 (Dec 27)

- **487 (SONG-PAGE)** "The song detail should start with the name of the song ... then the artist then probably the time the
  beats per minute ... the notes can come below that and everything else should move to the menu"; "take add to setlist and add
  to rehearsal out of the drop-down menu put that back on the detail page above notes but make the buttons a little smaller";
  "play along sounds like if I'm going to be at a gig". The page, the ⋮ in two groups (Lyrics, This song), Practice this song
  and Set lyrics to scroll. Built, not published.
- **488 (ONE-RECORDING)** "that practice recording link again even I could get confused about that ... how does that differ from
  the YouTube version". One link, one box; a different one is Another recording. Search says what each is. Built, not published.
- **489 (HOW-LYRICS-WORK)** "there should be a lessons link in there. Because I don't really even understand the difference
  between stage mode and play along and fix timing". One page in the song's ⋮. Built; its lessons are not filmed yet.
- **490 (SETLIST-STAGE)** "you go to that setlist you bring it up and you select stage mode that's what makes sense to me and the
  tap along timing should have been something that you set up for each song". Stage mode is a button on the open setlist, with
  the number of songs whose lyrics still need setting. Built, not published.
- **491 (CAL-LOGO-SIZE)** "the logo on the calendar app header is too small it's smaller than all the other ones". Two rules shrank it on
  phones; it now matches the other tabs and the key stays under it. Built, not published.


## Request 492 (Dec 27)

- **492 (HOME-PILL-TITLES)** Home's shortcuts: "the title of each pill should be bigger ... the biggest text because that's what these
  pills are"; "three lines of info", the name on one line because "we'll tap it to get in and see the full name"; no more brown.
  Seven colour pairs shown on the whole Home; the bandleader picked number 1: navy rehearsal with a sky-blue edge, royal-blue gig with
  a gold edge and title. Both start at the same height, booked or empty; titles and dates always show whole on narrow phones.
  Several events in one day now read NEXT GIG / "2 gigs" / "Tomorrow · Load-in 4:30 PM". Test: homepills.browser.test.mjs (HP1). Live Dec 28 (version 1009).

## Request 493 (Dec 27)

- **493 (MATES-MENU-ORDER)** Mates ⋮: "we want the most important most used stuff up front stuff that's not used as frequently goes down at
  the bottom"; then "I'll just go with the order of your team picked". Leaders: People, You, Band settings, then Lessons and Send feedback.
  Bandmates: the same order without headings. Shorter second lines; an eye for Who sees the band's money. Live Dec 28 (version 1009).
- **494 (SETLIST-HEAD, Dec 28)** The open setlist's header: Stage mode was "way too big"; "maybe that can just be an arrow like a back
  arrow"; the name and details should "cover more of the header"; "you don't need to say for gig night just get rid of those words
  and start it with the number of songs left to set the scroll"; and the missing lengths, said again in the card below, go from the
  header. Built as the picked design 1: arrow, the name across the header, a small Stage button at the bottom right, "1 song not set
  to scroll yet" for whoever edits songs. The count line reads "4 songs", "4 songs · at least 7:51 playing time" or "4 songs · 15:02
  playing time". Closed cards keep their words. Checked in setlisthead (SLH1, SLH2) and lyricsstory. Not published yet.
- **495 (INVITE-NAME, Dec 28)** Mates ⋮ → "Invite a musician" also cancels invitations and shows who hasn't joined, so the name should
  cover that, "but the main thing is to invite a musician". Three designers answered; the bandleader picked number 1: the row is
  "Invitations" with "Invite a musician, check or cancel" under it. The screen is titled Invitations, "Invite a musician" heads the
  form, "Sent invitations" heads the list. The yellow button on a new band's Mates page still says Invite a musician. Help paths,
  Find, the empty states and the quick start guide say Invitations. Lessons that show the row are re-filmed. Not published yet.
- **497, changed Dec 28:** the bandleader doesn't want the Earlier/Later and One line late buttons in Practice ("too visually confusing"), and the new setup screen no longer causes the problem. Taken out before it was ever published. A song saved one line late is set again: open it, Start over. If it's ever needed, their idea is one scroll control you drag until the words match.
- **504 (STAGE-FIRST, Dec 28)** Stage mode and scrolling lyrics are among the app's best features: promote them. A notice the first time
  someone opens Stage mode, with Watch the tutorial and a way to dismiss it; once dismissed it comes back one more time, then never. The
  lesson is in that screen's own menu, and highlighted in Help. The lesson walks the whole way: a song in the song list, its lyrics
  imported, into the setlist for a gig, and scrolling on stage. Built (STAGE-TIP, STAGE-FIRST); the lesson is to be filmed (STAGE-LESSON).
- **505 (LYRICS-ANY-FILE, Dec 28)** Don't focus on ChordPro: bands keep lyrics as PDF, CSV, Word and more. All of them import, and the
  button says so. Built.
- **503 (SUB-WORDS, Dec 28)** The sub lesson's words are poor: open with "bringing in a sub without sharing confidential band information";
  one clear sentence each for Copy link, Text it and Share ("Share offers more ways to send the invitation"); and say plainly that a
  canceled link stops working and nobody can use it to join. To be re-filmed.
- **502 (WORD-PHOTO, Dec 28)** Band logo and photo lesson: never "picture", always "photo", in the app and the lessons; the green note must
  not cover the tabs; no band photo with bars left and right. App words changed; the lesson is to be re-filmed.
- **501 (SEVEN-YES, Dec 28)** "Yes to all 7": the note above the tabs, Start here's own ticks, the vote on the rehearsal tile, the owed
  warning, the admin words, the drag label, and drawings to end the calendar lesson. The first six built; the lesson is next. Proof: SY1, SY2.
- **500 (ALREADY-SET, Dec 28)** Set lyrics to scroll on a finished song now says "✓ Already set to scroll", and doesn't ask its tempo again. The notice is green; the line times are now grey-blue, so the two don't match. The two big source buttons became one small link, "Tap along live instead" (approved Dec 28 with the publish). Proof: LST6.
- **499 (PRACTICE-TOP, Dec 28)** Practice opened with half the lyrics area empty: "they need to start higher right". The words start under the
  buttons, and the gold line stays a quarter of the way down. Proof: lyricsstory LST6.
- **498 (TAP-SCREEN, Dec 28)** Set lyrics to scroll: "the window to see the lyrics is too small", tapping the lyrics opened the fix tools
  instead of marking the line, no visible restart, no clear way to stop, and no lesson covers it. Three designers each covered all four
  points; the bandleader chose A ("For the set scroll I like A"), with gold meaning "being sung now" as in Practice: the old screen's gold
  meant "tap when this starts", so two songs were saved one line late. Practice has "One line late? Fix it". Proof: LST6, unit ONE-LINE-LATE. Also to fix with it: a tap while paused records a time; a pedal press can record during a question.
- **497 (SCROLL-SHIFT, Dec 28)** In Practice the words ran about a line behind the singer: "add that feature that will allow me to move the
  song forward or back". Practice → Words off? Move them → Earlier or Later (0.25 s each, every line together) → Save, for the whole band and
  Stage mode too. Whoever edits songs. Proof: lyricsstory LST1, unit SCROLL-SHIFT.
- **496 (YOUR-BANDS, Dec 28)** The band bar says Bands but Home ⋮ said "Switch band" for the same list: "It doesn't say switch band ...
  it just says band". Then: "Yes, change it to Your bands". Home ⋮ and the Help search path read Your bands. Not published yet.
- **506 (SHORT-OVERVIEWS, Dec 29)** The 9-minute overview may be too long: "maybe we should have a heading called videos to get started".
  Four specialists compared; then "Yes start those short videos". Four short films; scripts being written. See SHORT-OVERVIEWS in CHECKLIST.
- **507 (NEW-LEADER-THREE, Dec 29)** "Yes build all three", from mock-ups: a Home line with the next setup step, Import or paste songs on an
  empty Songs page, and Pay saying what to tap. Proof: newleader NL1 (two phone sizes), payrework.

## 508 — Dec 29: pricing for several bands; one calendar across all of a musician's bands
- Pricing: three independent views and a second opinion compared in SUBSCRIPTIONS-NEXT.md. Decided Dec 29: "Let's go with your pricing" ($9 a month, $3 each extra band).
- Calendar: each band's calendar should also show the person their other bands' dates and personal events, and catch conflicts across them.
  Plan in CHECKLIST ALL-BANDS-CAL; pictures before any build.

## 509 — Dec 29: how does another band app's website and merch feature work?
- Answered from what its public listing says; how the merch is sold isn't stated. Idea to weigh later, not built: a public band page made from
  what the app already holds (photo, public gigs, links, a booking form), with a link to the band's existing merch shop. Pictures first.

## 510 — Dec 29: a full feature post for ChatGPT, then an answer to its two reports

- The feature post was given in chat in three groups: live now, going live soon, long-term.
- The two reports (competitor analysis, platform review) are answered in a private document. Nothing is built or bought from them without a yes. See CHECKLIST, COMPETITOR-REPORTS.

## 511 — Dec 29: answers to the product review and the music licensing review

- Both are answered in private documents, with copyable text for ChatGPT. Nothing is built, bought or sent from them without a yes.
- Asked: what Deezer is used for, and whether Discogs or AllMusic could supply album art. See CHECKLIST SONG-SERVICES-TERMS.

## 512 — Dec 29: "Build the calendar as picture showed it"

- Built from the written design (the pictures were lost with the disk). Real screens go to the bandleader before it goes live. CHECKLIST ALL-BANDS-CAL.

## 513 — Dec 29: yes to publishing the all-bands calendar and the two Help headings when the full test passes

- "Videos to get started" stays hidden until its first video is ready; "Your first steps" shows at once.
- The Pay menu wording found the same day is held for the next yes.

## 514 — Dec 29: the consolidated music services response, with twelve questions

- Answered in chat with copyable text. Findings: CHECKLIST SONG-SERVICES-TERMS. Nothing is built, bought, switched on or sent.

## 515 — Dec 29: "Yes, build the tempo trial on the test site", and the final music services review

- Built as a test-site page and its own helper; the app and the live build are untouched, and Find still uses Deezer. 50 songs, tempo, key, misses,
  wrong matches and response time beside the musician's own taps. Waiting for the GetSongBPM key (staging/README.md).
- Rule kept from the review: changing a music provider must not take away anything the app does today.
- Separate approvals still needed: provider inquiries, YouTube layout and song-tile pictures, a music lawyer, switching Find off Deezer.

## 516 — Dec 29: yes to the YouTube and song tile pictures; then "summarize what we're going to do" and how it affects going live

- Pictures only: before and after on several screen sizes, and several original tile ideas. Nothing in the app changes from them.
- Recommended in answer: stop adding features once the calendar and lessons are out, and do only what selling needs. Waiting for the bandleader's answer.

## 517 — Dec 29: feature freeze: "I don't want to update the app anymore and upset that but we can continue to work on the side on some of these future items ... for commercialization"

- The all-bands calendar and the approved lessons are the last updates to the live app. After them, only a fix for something broken or unsafe goes live, with a yes.
- Work for selling (payments, sales page, hosting move, music services, terms, support) is built and tested on the test site or local emulators, away from the live app.
- New feature ideas are written down, not built.

## 518 — Dec 29: album covers stay: "I say we just use the album art and if somebody wants to complain they" (message ended there)

- Decision: keep album covers beside songs, in the paid version too. Told first: the source's terms don't clearly allow it and the covers could be cut off.
- Proposed, not approved: our own square only when no cover is found, which would also be the fallback if covers ever stop. Design not picked.
- Still on the music lawyer's list before charging (SONG-SERVICES-TERMS in CHECKLIST).

## 519 — Dec 29: "I like the color for each artist ... should we move to that or keep the current look"; then "I want their honest opinion because it might be too busy"

- Three blind reviews (visual design, usability, a longtime bandleader; none told anyone's preference): all three keep the current Songs rows, 80 to 85% sure. The color competes with the covers, unrelated artists share one, and people may think it means something.
- Recommended: keep the current look. The bandleader's final word is pending. Nothing built.
- Idea for the selling update, not approved: drop the bright gold line on top of each song row (all three raised it) and put a thin outline round each cover.
- Also Dec 29: no more unasked design side work like the song tiles.

## 520 — Dec 29: Songs page: "Yes, keep the current look"; "publish the calendar when it passes"; "publish the lessons when they pass"

- Songs rows stay as they are.
- Lessons: standing yes to publish each group once every film has two passing independent reviews and the full test is green. How to get paid still waits for a yes to its Pay menu wording, because the film shows it.
- Pay menu line: "Yes, change the Pay line" (Dec 29). A musician sees "Your pay log, your report and how to pay you"; owners and admins keep today's line. Goes out with the first lessons group, after the calendar.

## 521 — Dec 29: "Yes, add the Stage warning"

- An owner or admin who taps Stage with changes the band hasn't been sent is asked first: Send changes first, or Play the sent version. After sending, Stage mode opens by itself.
- A member who changed the setlist but can't send it is told Stage mode plays the sent version. Nobody else sees anything new.
- Goes out with the first lessons group, after the calendar. Proof: STAGE2 (two phones).

## 522 — Dec 29: a plan for a more conversational Assistant, with its own name

- An outside plan was reviewed against the code and answered in chat. The chosen name stays out of this public repository until it has been cleared.
- On the roadmap only. Nothing is built, bought or renamed until the bandleader approves each phase.

## 523 — Dec 29: the Assistant's logo is chosen (goes with 522)

- Logo Concept #01 of the eight made outside: a letter mark with a guitar neck, a cyan sound wave through it, deep navy, bold modern type, and a matching rounded-square icon.
  Keep that design; don't draw a different one. The files came later the same day.
- Wanted: wide logo, the mark alone, transparent PNG, vector, dark and light versions, small icon sizes. Button and welcome wording are in the chat, with the name, until clearance.
- Nothing goes into the app until the bandleader approves it.
- Artwork received the same day. A traced, scalable copy (light, dark, mark alone, app icon) was sent back beside the original; it matches, and stays readable at 32 px. The files stay out
  of this repository until the name is cleared.
- Final artwork report (Dec 29): use the supplied production files, not the traced copy; navy #002042, cyan #00C7E6, white #FFFFFF; the simplified mark where space is tight; no
  font to license. Made with AI, so it may not be protectable by copyright: the name and logo need a trademark search before launch. Production files received and checked the same day: colours exact, true vector,
  clear backgrounds, simplified mark good at 24 px. Before launch: the lettering in the wide logo needs a clean redraw (the trace left lumpy curves and leaning edges when large),
  and the navy app icon needs an edge in dark mode, where it nearly disappears.

## 524 — Dec 29: "Yes, include the Quietly fix, keep working"

- Quietly in My notifications keeps a message in the app with no pop-up, for band chat and for messages and requests to me. Schedule changes still pop up. A closed phone was already right.
- Goes out with the first group of lessons. Proof: NP1 (two phones, a real band message and a real direct message).

## 525 — Dec 29: a closed announcement stays closed; opening the app is slow and comes in sections

- "The announcement at the top fires every time I open it … I usually just click the X." Decision: after X it stays hidden, but available from the announcement icon. The design team decides what's best and for how long;
  the bandleader goes with their pick. Three designers, each covering everything, then one recommendation. CHECKLIST ANN-PEEK-TOO-OFTEN.
  *Decided and built (not live yet):* it never comes back by itself (all three). 📣 keeps it through its last day; with no last day, 7 days for a bandmate (two said 7, one 14), and for a leader as long as the band can see it.
  📣 stays gold with no glow or number (it has only things already seen). "Keep on Home" is gone; Announcements → Show on my Home does the same. *Not taken:* a list of ended announcements for bandmates, and renaming "Hidden for me".
- "It took a long time to open, like 3 seconds, and it opened in sections … not real fast nor smooth." Being measured, then fixed, on the side (local branch open-smooth).

## 526 — Dec 29: publish the Venmo amount fix without waiting for the lessons

- "Post without waiting for lesson for venmo." A yes to publish PAY-LINK-AMOUNT as soon as the full test passes. The Quietly fix (524) and the closed-announcement change (525) are in the same version and go with it.
- Asked which model to use: stay on the current one. A separate check of the whole app on the strongest model before selling is a proposal only (CHECKLIST PRESALE-REVIEW).

## 527 — Dec 29: Band chat shows Alert me and Mute only

- Asked whether Band chat should keep Quietly beside Mute, with "a yes is your OK to put it live after its full test", the bandleader said: "Do what you think is best."
- Built: Band chat offers Alert me and Mute; an earlier Quietly shows as Mute and works the same. Messages and requests to me keeps Alert me and Quietly.
- This also frees the notifications lesson to be filmed.

## 528 — Dec 29: Send again didn't update the invitation's date

- The bandleader sent two invitations again by copying the link into a text. The rows still said "Sent Dec 25", and they also saw "Expired" beside the same names.
- Cause: Send again showed the same link and recorded nothing. The Expired rows were older links, already replaced; the ones sent work until Jan 1.
- Also: Home still said the invitations weren't accepted after they were sent again. Same cause, same fix: the reminder rests for 3 days.
- Built (INVITE-SENT-AGAIN). "Yes, publish the invitation fix when it passes."

## 529 — Dec 29: check everything else that is sent, resent or expires

- "Have your agents look into similar type activity in the app and whether things expire and when… or resend anything similar like subs."
- Two independent read-only checks are running, each over the whole app: one from the code, one following each person. Findings go in the CHECKLIST; fixes are proposed, not built, until the bandleader says yes.

## 530 — Dec 29: every tap should show it was registered

- "There needs to be something that lets you know that your tap was registered", after Stop reminding me worked with no sign of it. "Have your team look into that" for the whole app.
- Built for Invitations (TAP-SEEN), with the invitation fix. The two checks from 529 now cover every other tap too.

## 531 — Dec 29: the bell's page sits too low

- "It sits way too low on the screen; you need to move it up." Built: it opens mid-screen (BELL-SHEET-LOW). Picture sent before it goes live.

## 532 — Dec 29: no window sits at the bottom of the screen

- Band photo and logo also open too low, "the third one I've seen": "they should be centered or even a little higher than center." App-wide rule (WINDOWS-CENTRED); a test keeps it.
- Also asked: the status of Android and Apple tablets. Answer: works in both directions as a phone-width column, Stage mode uses the whole screen; tested on simulated tablets only (TABLETS, TABLET-REAL-DEVICE, TABLET-LAYOUT-APP).

## 533 — Dec 29: yes to the centered windows and the eight fixes

- "Yes, publish the centered windows and eight fixes when they pass" (WINDOWS-CENTRED, TAP-SAFETY).

## 534 — Dec 29: the tablet is the Stage mode screen

- The bandleader runs the app on a phone about 90% of the time and performs from a tablet in Stage mode, "so the lyrics are nice and big in front of me. It's important we build that out." They will check the live app on a real tablet at home (TABLET-REAL-DEVICE).
- Under way: a walk of that exact use, one login on a phone and a tablet (STAGE-TABLET). Anything built is shown in pictures and needs a yes before it goes live.

## 535 — Dec 29: the whole app built out for tablets

- "I want to build out the whole app for tablets because while that's my use case it may not be the same for others." Replaces the Dec 25 plan to leave tablets as a phone-width column until the selling update (TABLET-LAYOUT-APP).
- Next: the design team, each covering the whole app, then side-by-side pictures for the bandleader to choose from. Phones stay exactly as they are. Nothing goes live without a yes.

## 536 — Dec 29: combine the best of the three tablet designs

- The bandleader doesn't want to pick one of the three: "have some other people look at these designs, different experts … there's good and bad in all, so master consultants to combine the best of all … I want to arrive at the best possible look."
- Under way: four fresh experts judge every screen of all three; a lead designer combines the best into one; two more people check it against the three and today's app; the lead fixes what they find. The bandleader sees one finished design. Nothing is built until they say yes.

## 537 — Dec 29: bring the best ideas without being asked

- "Can't we make it a rule that you come up with all the good ideas and stop giving me simplistic solutions." Added to CLAUDE.md as "Bring the best answer first". What was missed on the tablet designs: a fresh expert review and one combined design should have come before anything was shown.

## 538 — Dec 29: publish everything when the full test passes

- "Keep working, publish everything when the full test passes": band chat choices, the invitation fix, the centered windows, the eight fixes and the phone calendar lesson.
- The combined tablet design is finished (all seven tabs, sideways and upright, dark and light, a musician's Calendar and Pay, a brand-new band) with a tap-through sample the bandleader can open on a tablet. Not built in the app; it waits for their yes.
- The Stage mode on a tablet check is finished; its findings are STAGE-TABLET-1 to 8 in CHECKLIST.md.

## 539 — Dec 29: "Build it" (the combined tablet design)

- The bandleader's yes to build the combined tablet design, one piece at a time, phones unchanged. Each piece still needs their yes before it goes live. "Keep working" while they are flying.
- Order: the tablet size rule with proof that phones don't change, the shared frame (side tabs, short header), Setlists and Chat, Calendar, Home, Songs, Mates and Pay, then Help and the forms. The screens not drawn yet are drawn and shown before they are built.

## 540 — Dec 29: approved subscription and device access policy

- The bandleader's approved policy: pay for bands owned, not devices. $9 a month for the first band, $3 for each extra one ($90 and $30 a year); members and subs free; one account on any number of Android and Apple phones and tablets, at once; computers later and not advertised until ready.
- Recorded in SUBSCRIPTIONS-NEXT.md (policy, billing rules, device tests, sales wording, customer questions), the subscriptions plan, the draft terms and ROADMAP 39. "It does not authorize immediate development or changes to the live application."

## 541 — Dec 29: no other apps named in public; desktop comes third

- "Don't refer to any other apps publicly." The app, the lessons and the site named none. The planning notes in this public project did: the research moved to a private page and the names came out. Older versions of the project still hold them.
- The extra-band line beside the price is approved.
- Desktop: it opens at the web address today with formatting faults, like the tablet. A proper layout will be built, "a real big bonus": quicker at home, and files on the computer go straight in. Everything must sync by itself between phone, tablet and desktop. Order: phone, tablet, desktop.

## 542 — Dec 30: one save button on every Calendar form; Month | Agenda on Rehearsal proposals

- "The save feature is not consistent among all the events... have your design experts evaluate to determine if we need to consider changes." Three designers each judged all the forms, dark and light. All three agree: one gold button with words, as wide as the fields. Two were off: Custom (a picture of a check mark) and Blackout (an outline, a slip-back from UNAV-SAVE-RED). Personal's was gold but smaller.
- Wording: the different words stay, because each says what the tap does: Add (it's on the calendar), Post (the band answers), Mark (you're out). Changing something says Save changes. Only Custom gets new words: Add custom date. Personal keeps Save until its lesson is filmed again, then Add personal event.
- "Calendar tab, menu, rehearsal proposals: the calendar month and agenda headings are on the page, bug." Confirmed in both views. The page now opens over the whole Calendar, dimmed; its title and × stay put; a tap outside closes it.
- Also fixed on Custom: a save that fails says so (it said nothing), the title sat on the window's edge, tiny labels in two colors, an off switch that looked on.
- Proof: `calforms.browser.test.mjs` CSV1 (dark and light) and CPB1. Live Dec 30, version 1028. One test part hung once while creating a band; it passed on a rerun and 120 repeats, and its cause wasn't found.

## 543 — Dec 30: five bands, one calendar

- The bandleader asked whether someone in five bands sees every band's gigs on whichever calendar is open, without visiting each band. Yes: Agenda names the band under each gig, Month marks the date with its initials, and a tap reads it in place. Bandmates see only Busy and the times, and only if the person shares.
- Proof: `allbands.browser.test.mjs` AB3, five bands with a gig each on five nights in a row (before, only two bands were tested).
- Found on the way: NEXT-WEEK-WRONG (CHECKLIST).

## 544 — Dec 30: the rest of the tablet screens approved

- After seeing the 12 drawings again (Agenda, a mate's page, a song from a setlist, Help playing, Book a gig, a musician's Home, Create a band, a new band's Pay, Agenda in light): "yes. publish those...got with 'em".
- Taken as: build them as drawn, then put them live once the full test passes. Phones stay the same. Anything that has to differ from a drawing is shown first.
- The same day: "Publish the update" (Stage, Contacts and Agenda, from f8edfcff).

## 545 — Dec 30: the Assistant becomes Riffley

- "instead of Assistant, shouldn't it say Riffley the Assistant or something like that?" Answered with a table: Ask Riffley on the menu; the logo and a hello on its own screen; Riffley in its messages and its lesson. The bandleader, on the name check: "it has been checked, go withit", then "yes, go with it." and "and the logo, what about that?"
- Built: Home ⋮ → Ask Riffley with the approved small mark (navy in light mode), the approved horizontal logo on its screen (dark and light), the hello on a phone's first two openings, Find anything, the welcome card, Privacy. The name lives in js/oot-brand.js. Nothing about what it does changed.
- Its Help lesson says "Assistant" aloud, so it's filmed again and goes live with the change.
- Proof: `assist-search.browser.test.mjs` RIF1.
- On the first pictures (logo 88 px): "it's too big. it's bigger than the gigline logo. shrink it considerably… noticeably smaller, but not too small… consult your team or experts." Five sizes drawn on the real screen; three designers judged each on their own (two picked D's 44 px art, one 48 px). The bandleader picked **D**: the art without its tiny built-in line (unreadable that small), and "Your GigLine AI Assistant" under it as readable text. Built with the designers' fixes: the logo lines up with the text, and the X centres on it.
- What was missed: check a new logo beside the app's own logo before showing it.
- "on riffley..hold on." (held), then: "the sentence under riffley, change it to AI Assistant, make it a bit smaller and move it up so it nestles to the right of the "R" and under iffley." Built: **AI Assistant**, exactly as wide as the name above it on any phone's font.
- "move the AI Assistant a little bit closer to the R and make the AI Assistant font smaller until if fits". Built: tight against the R's leg, ending inside the name.
- "Riffley looks right": off hold. Goes live after its new lesson passes both reviews and the full test is green.

## 546 — Dec 30: build up Riffley, without spending money

- "so we're clear, i want to build or improve upon riffley's capabiltiies per the plan agreed to, i don't want to spend money right now...it moeny is required.  when and how much.  i know eventually we'll need to buy tokens or whatever, but for beta and personal use maybe not."
- Step 2 (follow-up questions) started on its own branch. Free allowance only; see ROADMAP.

## 547 — Dec 30: the Stage settings button on the Tonight page

- "go with the new, but give it a gold border". Built: the page's outlined button with a gold edge (deeper gold in light), words centered in it and in Directions, and Directions on its own line under the venue. Not live yet.
- "the stage setting descrption should include scroll or lyric scroll or scrolling." and "that's what it is. it's the scrolling lyrics setup, isn't it?" Built: the button is a title with "For scrolling lyrics: click, text size, pedal" under it; the setlist menu says the same; the sheet says where each song's own scrolling is set; Help search finds it by scroll.
- "should say click, lyric scroll, pedal": the line under Stage settings now reads "Click, lyric scroll, pedal"; the setlist menu matches.
- "make the click, lyric scroll, pedal smaller..lefrt justify to the S in Stage...don't center it under Stage settings." / "giver me 5 mock ups" / "different sizes" / "use E": title 22 px, small line 12 px, starting under the S.

## 548 (Dec 30)
- The music-licensing lawyer review is off the before-selling list (the bandleader's decision).

## 549 (Dec 30): Riffley first on every form that adds something
- "on the calendar tab, the variouse proposal pages, gig, rehearsal , to setting blackoput date..basically all event set up pages should have riffley option..on some you say add from message with a little emblem, but that's not good enough. when someone opens up those screen to add an event, they should be dircted todo it via riffley."
- "all other scrrens on other tabs that fit this use pattern should alos have a riffley option."
- Found: only New gig, the rehearsal proposal and Quick Paste songs carried a small "Fill from a message" link. The event chooser, Gig offer, New rehearsal (leader), Blackout, Custom date and Personal had nothing. Custom date and Personal have no Riffley action yet.
- Shown a card with a talk box inside each form: "no...too much.  it should be a link to Riffley.  show the Riffley logo and some how, communicate to the user to use riffley to auto enter...then a tap navigates to the Riffley page for that event or menu item."
- "the riffely logo by itself is not enough.  use a cue or phrase to communicate that Riffley the AI Assistnat cna auto fill." / "make it polished, professional, consult team."
- Now: one link row at the top of each form, opening Riffley's own page set to that form.

## 550 (Dec 30): Riffley's logo, final and locked
- "You're spelling riffley Rriffley" (the guitar R sat right before the full name). "drop the first Big R...the one witht he guitar built in and replace it with the big R in the Blue background. I don't want both big R's"
- "no. 5 is a good start, but show me 5 more mockups making the Riffley smaller...it needs to be towards the center of the Big Blue R with the AI assistant from no. 5 under it." Picked: "5D". Then: "lock it in so it never changes".
- Now: 5D on Riffley's screen, dark and light, and in brand/ for the form links. riffley-logo.unit.test.mjs fails if a logo file changes; the rule is in CLAUDE.md. Goes live with the Riffley update.
- Missed: the doubled R should have been caught when the artwork first arrived. Read a logo out loud, letter by letter, before using it.
- The form link's color: "the big R in th e blue box, is blended into the dark backgrfond. no good ..change the backg round"; pale cyan: "thats an ugly paler blue, mock up 10 different shades of blue"; "show full screens so i have context"; picked "Use number 8" (Electric blue #1f6bff, white words). Missed: check a logo against every background it will sit on before showing it, and show color choices on the full screen.
- "but you took out AI Assistant. add it back" (the link had used the logo without its small line). Now: the whole logo everywhere; the version without the line is deleted. Missed: a locked logo is used whole.
- Words on the link: "then say auto fill form. delete the rest". Now: the whole logo and "Auto-fill form", nothing else, the same on every form.
- "make the auot fill form text color a different color so it doesn';t look like part od Riffley". Now: the words and arrow are gold (#ffdd55), the logo stays white.
- "yes, lock that in": the link design is final. The rule is in CLAUDE.md; a unit test for it ships with the working link.
- The working link (local/riffley 2aed63ba): on all 20 forms and the event list. Real-screen pictures sent to the bandleader Dec 30. Not live: needs their yes, the full test and the assistant service redeployed.
- Riffley step 2, follow-up questions (546): built, local/riffley-talk 43575dd0. Off in live builds. Still needs: the merge with the form link, pictures with the locked logo, a small real-AI try on the free allowance, and the bandleader's yes. Their call too: the privacy page line about what words go to the AI should add "or which question you asked".
  - Blind tests (Dec 30): 48 of 60 on the first fresh set; after fixing those misses, 36 of 60 on the second, with 5 wrong or misleading answers. The bar for live is 57 of 60 and no confident wrong answers, so follow-up questions stay off in live. New approach: the phone answers only what it fully understands; the AI only picks from fixed choices while our code looks up every fact; otherwise tappable questions. The free allowance's daily number comes first.
  - Third set (Dec 30): 34 of 40 everyday, 1 wrong. Fourth set, on a band never seen before: 34 of 40 everyday, 1 wrong among the hard ones. The bar (36 of 40, 0 wrong) isn't met on a first run, so questions are parked: off in live, all four sets kept as regression tests. The bandleader's later choice: phone-only answers with tappable questions, or the AI once there is a paid allowance.
- **The Assistant sends words to its AI only after a form is picked; "I'm busy" words are never sent** (found Dec 30, the bandleader: "Yes published the small privacy fix"). Live Dec 30 as version 1030, after the full test and an outside check. Because the AI no longer double-checks busy days, the phone's own reading was corrected with it: working hours, "until", days in a row; it asks when hours could be day or night. Missed at first: the effect of taking the AI away on the busy form's times; a second reviewer caught it.
- Privacy page wording to match (words read on the device first, "I'm busy" and Personal never sent, the microphone may use the phone maker's internet service): approved Dec 30 ("Use the new wording"); goes with the Riffley update.
- **"make riffley live, yes"** (Dec 30): the Riffley update and its online helper go live once the review fixes, a second check and the full test pass. Order: helper first, then the app.
- **552. Riffley's question must be seen** (Dec 30, on a phone: Prepare gig offer "grinds away but comes back"; "it was asking for clarification below… needs to be more prominent, maybe another color"; new look approved "yes use it"). The question comes first on the page in gold, with big answers; the hello, how-to and Prepare step aside once words are given. Test: riffley-question.browser RQ1. Next update.
- **553. Color looks** (Dec 30, asked again Dec 31 UTC): a choice of color schemes, including when a band is set up; "it may not be everybody's cup of tea". See THEME-CHOICE. Being designed; not live.
- **554. "Stage mode" becomes "Gig mode"**, on the setlist header too, and Stage settings becomes "Gig setup". Being built on the side; not live.
- **555. Chords above the words, on or off** (a guitarist wants them, a drummer doesn't). See STAGE-LYRICS-CHORDS: the ChordPro import already keeps them. Being built on the side; not live.
- **556. Gear checklist on a gig** (lights, mixer, PA, monitors, drum kit…; some venues provide it all), included when the gig's details are printed. Being built on the side; not live.
- **557. The band's YouTube page** as a third social link, or one Social media button that opens a list: both to be drawn. Not live.
- **558. Is the click accurate?** Measured against exact beats in a simulated phone browser, 50 s each at 60, 97, 120 and 183 BPM: tempo within 0.003 BPM, no drift; gaps between clicks off by 1.5 to 4.7 ms on average, 10 ms at worst; the flash 12 to 19 ms late typically, 35 ms at worst. Not measured: a real phone, its speaker, or Bluetooth headphones. To be tightened.
- **559. Tutorials on hold** until 553 to 557 are built, because they change what the lessons show, the overview above all.
- **560. Each musician's own notes on the lyrics** (Dec 31 UTC): a drummer's HH and RD cues and a guitarist's notes must not show to each other, and chords are one person's choice. Today a song has one shared set of lyrics, and an import's notes go into it: `{c: HH}` shows to everyone, HH typed in a line stays in the shared words, `[RD]` is taken for a chord and hidden. Leaning: one shared set of words and scroll timing, each person's private notes on top, chords on or off per person. With two experts; needs a database permission change, so a separate yes.
- **561. Riffley stops listening at a pause** (Dec 31 UTC, on a phone, live): speak naturally with pauses, a clear way to stop, and a way to add more. Cause: the mic ends at the first pause and the app moves on by itself. Being fixed on the side. **Approved Dec 31 UTC: "riffley listening fix go live when ready, yes."** On its own, after a fresh review and the full test. Not live yet.
- **562. Riffley's steps aren't clear enough**: the buttons that move to the next step "are not as clear and intuitive as I'd like… better, more polished guidance". Three experts are each reviewing the whole flow.
- **563. The setlist you press is the one that opens** (found Dec 31 UTC while tracing a failed test): approved, "issue setlist fix when ready". After a fresh review and the full test. Not live yet.
- **564. Rethink the tutorial lineup** (Dec 31 UTC): lessons wait until the changes stop; keep a list of features to consider (TUTORIAL-CANDIDATES.md). Experts to decide: what deserves a tutorial, the headings, the order in each, what the overview series highlights, whether "Your first steps" stays and what it holds, and whether to add "GigLine Special Features" (Riffley, Gig mode, flyer maker, song detail fill, and others). Four independent plans, then fresh judges, then one combined plan for the bandleader. No change to Help without a yes.
- **565. Riffley asks for missing details** (Dec 31 UTC): after the person talks, Riffley compares what it caught with the form's boxes and asks for what's missing (contact, contact's phone number, load-in time, answer-by date), spoken or typed: "a back and forth dialogue". Conversation designers, then a combined design and pictures. In RIFFLEY-FLOW.md. Needs a yes before it goes live.
- **566. The Welcome page** (Dec 31 UTC): "a bit dark and there's no GigLine logo"; consult designers. Its list of features may be the "featured" videos: bring it into the tutorials under the overview. The list must hold the best features, no fluff, complete, in order of priority. "Watch the overview" needs a rethink now that there is a series. Pictures first; nothing live without a yes.
- **567. Taps feel slow on Android** (Dec 31 UTC): "tapping in the android app has a bit of a delay. more than is typical with apps." Measure tap to first visible response and to the finished screen on a slowed phone, every tab and common button; fix the causes; before/after numbers.
- **568. First look on a real Android tablet** (Dec 31 UTC; "things look pretty good"). Songs, upright: song details take twice the width of the list; instead the list fills the screen, a tap opens the details wide enough for every field, closing brings the list back. Songs, sideways: details stay open by default but are far too wide. Turning the tablet is slow and hangs before it settles. Mates: Contacts is wider than Mates; should be the other way around. Pay: a pay log is open by default (don't), and its detail is too wide for its panel. Calendar: "What kind of event" is open by default (don't; tap a date to open it); the calendar key moved from the heading to beside Agenda (put it back); upright, the first row of dates is squashed.
- **569. The flashing click on an Android tablet, upright** (Dec 31 UTC): it doesn't alternate sides properly; sometimes it does, sometimes one side keeps flashing; one side flashed blue, then the same side again in gold. Lyric size and screen are good. Sideways still to be tried.
- **570. The count-in, heard and seen** (Dec 31 UTC): is there audio? Wants it in wired or wireless headphones. The voice says the bar first: "1 2 3 4, 2 2 3 4, 3 2 3 4, 4 2 3 4", so he knows when the band starts. The last count-in bar, however many are chosen (2, 3, 4 or more), is green as the visual cue.
- **571. The "First line in" countdown is too big** (Dec 31 UTC): keep it, much smaller, so more lyrics show at the start.
- **572. Pinch the lyrics, one size for every song** (Dec 31 UTC): pinching makes the words bigger or smaller and that size applies to all songs until the next pinch. Replaces the "All songs / This song only" choice he asked for earlier.
- **573. Pinching the lyrics lags badly on the Android tablet** (Dec 31 UTC): "it does pinch, but there's so much lag I couldn't tell."
- **Yes to going live, 569 to 573 together** (Dec 31 UTC, "Publish Stage fixes"): the flash, the count-in, the first-line countdown, pinch for all songs and the pinch lag, after a fresh review and a green full test. Not the Gig mode name or full screen.
- **574. Riffley's questions, corrections to the drawings** (Dec 31 UTC):
  - Under any offered answers, one box to speak or type, the same on every question: the "I'm listening" box he likes, with a microphone. Never "Answer by talking".
  - Under that, **Skip**: a simple pill, a different color from the answers. It replaces "Not sure yet", "No contact yet" and "Not agreed yet".
  - No "Still to ask"; it clutters and differed from screen to screen. Every question screen has the same layout.
  - "Done talking" goes; a more polished word. Two neat pills side by side at the bottom (go to the form, and finished answering), not two giant ones.
  - Riffley asks about every box (sound check, address and pay too), so the form never says "Still missing": what's empty was skipped.
  - "Tell Riffley more" can stay on the form.
  - "Post to the band" reads oddly: something like "Send offer to band"; the team picks. (On Dec 26 he said "Send to the band" sounded like a text or an email, so the word must name what is sent.)
- **575. Notes and approvals** (Dec 31 UTC):
  - **Yes to live, as one update:** the flash fix, spoken bar numbers and green last bar, the small first-line countdown, pinch (569 to 573), the name Gig mode (554) and full-screen lyrics. The flash fault is the same upright and sideways, seen at 114 BPM.
  - **Welcome page:** he likes the drawn phone page (yellow band with the logo, nine blue rows, Watch the overview and Not now). Order: ours, Gig mode first. Build it.
  - **Chat on the Android tablet:** the chat panel narrower, the members panel wider.
  - **Private notes (560):** he will explain more when his notes are finished. Meanwhile he wants three alternatives to the design drawn. Nothing is built before that talk.
  - The question about owners-and-admins-only boxes on a gig offer was not clear to him: ask it again in plain words, with a picture.
- **576. Each band chooses whether to hide details** (Dec 31 UTC): "some bands, like mine, don't conceal any info… other bands might enjoy the ability to hide certain info. We need the option to elect. Figure out where and how to professionally place and phrase this election."
- **577. The page is called "Member Access Settings"** (Dec 31 UTC): his name for the band choice in 576.
- **578. Private notes: use our recommendation** (Dec 31 UTC): "go with your opinions / recommendation". Notes in { } start out visible only to the person who imported them, sharing one is their choice; we pick the best design after the three alternatives are judged, then build it. The database permission change still needs his separate yes before live.
- **579. "Build the questions"** (Dec 31 UTC): the Riffley question screens are approved to build as pictured. Going live needs a separate yes.
- **580. "Yes"** (Dec 31 UTC): the lyrics import fix goes live with the Gig mode update, once it passes review and the full test.
- **581. Each band decides who sees what admins see** (Dec 31 UTC): the Member Access Settings page holds that choice, and the gig offer's contact, phone and answer day follow "Who sees booking details?". Build it; live and the database permission change each need a yes. Missed here: a settled choice was asked again as a fixed rule. Check the approved design before asking.
- **582. "Yes build it"** (Dec 31 UTC, said twice): private notes screens, as the six pictures show. Live and the database permission change each need a yes.
- **583. "Publish tablet changes"** (Dec 31 UTC): the 568 tablet changes, as the eleven pictures show, go live as their own update after Gig mode, once the tests, a fresh review and the full test pass. No database permission change.
- **584. "i don't like the pay log open by default...have the heading with a dropdown to see the log."** (Dec 31 UTC): Pay opens with the Pay log closed, phone and tablet; the heading opens it. Money still owed never hides behind it. Pictures first, then a yes before live. Missed here: "nothing opens by itself" (568) was taken to mean the payout only, and the same question wasn't asked about the list.
- **585. Rethink the tutorials, don't just re-film** (Dec 31 UTC): "we're going to have to rethink tutorials and not just re-film without considering the changes we've added to the app... need to have the right categorization also, and the right order within categories." Three fresh plans (teaching, onboarding, working bandleader), then fresh judges combine them with TUTORIAL-LINEUP.md into one. Planning only; filming still waits for the app to settle.
- **586. Getting ready for beta bands** (Dec 31 UTC): "I have some good beta leads...not in a big rush, just want to start thinking about it and what still needs to be built". Proposed, not approved: one band first, then three to five. Before the first: crash recovery, offer and Riffley pay fixes, Member Access Settings, the new overview, terms at sign-up with the privacy email, a fresh privacy and security check, a new count of daily database use, a fresh backup, a walk-through on a real iPhone and Android by someone new. Not before: subscriptions, desktop, color looks, gear checklist.
- **587. Which lyric files we take, and how it works for every band** (Dec 31 UTC): research and a proposal, not approved. Proposed order: chords typed on their own line above the words; notes marked for one person; more file endings and zip files; scans and photos last. See CHECKLIST LYRIC-CHORDS-ABOVE, LYRIC-NAMED-NOTES, LYRIC-MORE-FILES, LYRIC-SCANS.
- **588. Before the beta** (Dec 31 UTC): "let's make the following happen before the beta, i'm willing to discuss. Color Schemes, gear checklist, tutorials (some will most likely change again, but beta users will use them...)". This replaces 586, which had color looks and the gear checklist after the start. Order: finish what changes the screens (Member Access Settings, Welcome page, color looks, gear checklist), then film the first lessons. Blue and gold stay the default, so lessons are filmed once. Pictures and a yes still come before anything goes live; the gear checklist also needs a yes for its database permission.
- **589. Build the fix for chords typed above the words** (Dec 31 UTC): approved to build (LYRIC-CHORDS-ABOVE). Going live needs its own yes, after pictures.
- **590. Tutorials: film after the new screens are finished, but have the plan ready to implement now** (Dec 31 UTC): right categories, the categories themselves in order of priority, the right order inside each, lessons for new and changed features, reviewed thoroughly by good agents. Yes to filming last (588). TUTORIAL-PLAN.md is the starting point; a feature-by-feature coverage check and a test of the headings come next, then scripts, then two fresh reviews.
- **591. Telling people the app works on phones, tablets and computers** (Dec 31 UTC): asked whether there's a plan. The policy (540) and draft sales wording exist; nothing in the app tells anyone. Proposed, not approved: DEVICES-TOLD in the checklist. Computers aren't promised until DESKTOP-LAYOUT is done and tested (540).
- **592. "Build device messages"** (Dec 31 UTC): DEVICES-TOLD approved to build, phone and tablet only. Pictures and a yes before live.
- **593. A code to scan from phone to tablet** (Dec 31 UTC): "someone using the app first, on the phone, but wants to open on their tablet... gotta make that easy". Added to DEVICES-TOLD: the phone shows the code and how that person signs in; the code opens the app on Sign in and holds no personal details. Signing in by the code alone (approved on the phone) is a later proposal with its own security check: DEVICE-PAIRING, not approved.
- **594. No "Next" in tutorials** (Dec 31 UTC): "eliminate the 'Next' in tutorials as it's causing lots of refilms... maybe we'll add it back once the tutorials are set and done." HARD RULE 2 changed. The spoken line and its card come off the end of today's 31 films without filming again (NEXT-TRIM); Help's Next button stays.
- **595. Remind the leader to tell subs about gig changes** (Dec 31 UTC): "yes" to building SUB-NOT-TOLD. A line under the names for each sub, and the gig remembers a sub once ticked. Pictures and a yes before live.
- **584, approved** (Dec 31 UTC): "Include the Pay log". The closed Pay log goes live with the tablet update once its tests pass; pictures seen, upright, sideways and light. Tablet only.


## 551 — Dec 30: full screen in Stage mode

- "In stage mode like for gig night when I'm going to scroll lyrics there should be a button I think that allows you to go full screen with the lyrics and get all the other [clutter] off the screen except maybe a next button or a back button." The bandleader will use an iPad on stage about 90% of the time.
- Built: a Full screen button beside ⋮. Only the words stay, larger when a tablet or phone is sideways (an upright phone's width limits it, so there the size is the same), with the click's two boxes, a thin progress line and the same button to come back. While a song plays, a tap only shows the buttons for 5 seconds and the next puts them away; the line never moves. They read "Hold for next song" and have to be held; between songs one tap is enough. The choice is kept for the next song and the next gig. Back leaves full screen first, then Stage mode.
- The browser's own full screen is used on Android and computers. Not on an iPad: a downward drag ends it there and the browser puts its own button over the words (published browser compatibility notes, read Dec 30). On an iPad the browser's bars go when the app is opened from the Home Screen; Stage settings say so.
- Proof: `stagefull.browser.test.mjs` SF1 to SF6 and unit tests. Not live. A real iPad still to try (STAGE-FULL in CHECKLIST.md).

## 554 — Dec 31: Stage mode becomes Gig mode

- "Change it from stage mode to gig mode and on the setlist header where it's at stage add gig mode change it to gig mode. … that would be a feature in stage setup or now it's called gig setup."
- Built, not live: Gig mode and Gig setup everywhere the app says them (the open setlist's button, menus, the show view, tips, Help, Find anything, the song page). Searching the old names still finds them first. File names, ids and saved settings keep the old words. What's new keeps its dated notes as they were sent and says the new names at the top.
- Two films in the app show the old button and three scripts say it (GIG-MODE-LESSONS in CHECKLIST.md); nothing was filmed.

## 558 — Dec 31: is the click accurate?

- "make sure the beats per minute and the flash … the click the sound and the flash is accurate so can you compare that timing to the timing of a real metronome."
- Measured against exact arithmetic (a perfect metronome), not a physical one: 50 seconds each at 60, 97, 120 and 183 BPM. The tempo was already right. Single gaps were off by up to 12 ms and the flash came up to 36 ms late.
- Built, not live: the sound's clock is tied to the app's at one point and every click is counted from there; the flash goes on the nearest screen frame; the words use the same time. A changed phone clock doesn't move it, and after a call the click comes back on the beat.
- Where the phone says how late its sound comes out, the sound is sent that much earlier. Proof: the click tests in `stage-lyrics.unit.test.mjs` and LYR5. Still to hear on a real phone and Bluetooth headphones (CLICK-BLUETOOTH in CHECKLIST.md).

## 555 — Dec 31: the Welcome page

- "the welcom page..i like" and "welcome page, use your order." Earlier: "the page is a bit dark and there's no gigline logo ... somehow incorporate this list into the tutorial under overview ... best features, no fluff, but needs to be complete and ordered in priority."
- Built as drawn, not live: a full page with the logo on gold, nine features with Gig mode first, short films behind the play marks, the overview's real length. The same list is folded under the overview in Help. Home's "New here?" line is retired.
- The old card's pay line was untrue and is fixed. Gaps are in CHECKLIST.md under WELCOME-PAGE (no film yet for Gig mode or the calendar).

## 588, 591, 592 — Dec 31: one login on a phone and a tablet

- "Build device messages", then "is there a way to use a qr code so someone using the app first, on the phone, but waants to open on their tablet...how will they do that...gotat make that easy..." and "or vias versa".
- Built, not live: Home ⋮ → Use GigLine on another device, with a code to scan and steps in the person's own sign-in words, from a phone to a tablet or a tablet to a phone. The same line is on sign-up, the Welcome page and invitations. See DEVICES-TOLD in CHECKLIST.md.
- The gold button on the Welcome page is Your first steps until a short overview film exists; the nine-minute one isn't offered there.
- Signing in by code with nothing typed: a proposal only, in DEVICE-CODE-SIGNIN.md. Recommendation: wait.

## Live: version 1037 (Dec 31 2026, 22:23 UTC)

- The Gig mode update (551, 554, 558, 569 to 573, 575 and the import fix 580) is live, built from 86d034a0. Full test 53034063049: every part passed; browser-2 failed once on TUT-FILL's banner and passed when rerun. "Not live" in those entries above is now out of date.
- Correction to SUB-NOT-TOLD: on live, Change the gig (first notice) and Cancel gig already tick subs. Only Edit gig and sending a setlist leave them out. The reminder keeps subs ticked on Change and Cancel.
- **596. Every tutorial is open to everyone** (Dec 31 UTC): "a sub could become a band leader but they're not going to know the value of the app if they don't see some of those tutorials... make every tutorial available to everyone but you can say in this tutorial that the role determines whether you have access". The plan's lists by role are gone; each lesson says who does it. **Missed:** the bandleader had already decided this on Dec 25 (TUTORIALS-REORG: no role section, a small tag); three planners, two judges and two reviewers brought the split back and nobody checked it against that decision. From now on a plan is checked against the request log before it's shown.
- **590 and 596, approved** (Dec 31 UTC): "lesson list is approved, everyone can see every video". The list, its order and the roles rule. The Help change that shows it still needs pictures and a yes before live; still open: the overview's closing words, the recording, the Gig mode button on Tonight, five people to try it.
- **590, overview closing** (Dec 31 UTC): "Use the new closing". The new overview ends: "Welcome to GigLine, built for bandleaders and the musicians they play with. To begin, tap Your first steps in Help & tutorials."
- **597. A recording for the lessons** (Dec 31 UTC): the bandleader sent a 30-second original, "Valley Porch", for FILM-RECORDING. Not in the repo. Open: whether a full version with singing exists, its words, and written permission from everyone on it. If it's used, the practice band's song takes its name, length and tempo.
- **597, more** (Dec 31 UTC): "Valley Porch" was made with an AI music tool and is instrumental as far as we can tell. Words written for it and sent; a sung version is awaited. If used: say on YouTube that it's AI-made, and never say a person wrote or played it.
- **598. Riffley's question panel sits in the center** (Dec 31 UTC): "riffley screen use centered". Chosen from pictures of both. RIFFLEY-PANEL-PLACE is decided; live needs its own yes.
- **597, a second song** (Dec 31 UTC): the bandleader sent a YouTube link to an original song and says its author approved. The page can't be opened from here, so nothing about it has been checked. Open: title, words, tempo, who sings and recorded it, the approval in writing, and embedding allowed. The link stays out of the repo until the approval is in writing.
- **597, decided** (Dec 31 UTC): "Use Valley Porch". The other song is dropped. It's music with no singer, so Practice is filmed as a musician singing along to a backing track, and no line says the recording is sung. Needs: a version of about two minutes, on YouTube on the bandleader's account, embedding on, marked AI-made. Practice band: Valley Porch replaces Harbor Lights where a recording plays, with its true length and tempo and the words written for it.
- **597, changed** (Dec 31 UTC): "amazing grace works". Valley Porch is set aside. The bandleader's own band records Amazing Grace (public domain words and tune, their own arrangement) on a phone and sends it here. Needs written permission from everyone on it, then YouTube with embedding on. In 3/4: check the scroll and click with it before filming.
- **597, a link** (Dec 31 UTC): a well-known act's cover of Amazing Grace, sold on the music services. The song is free to use; that recording isn't ours to use in lessons without the act's permission. YouTube's license line couldn't be read from here. Lesson miss: ask for a link first, and look for a usable version before handing the bandleader steps.
- **599. The logo should match each color look** (Dec 31 UTC): bands will pick colors that go with their logo, so Harbor Street's logo gets a recolored version for each new look, made by the bandleader's image tool. Use them in the color pictures and any lesson that shows a look. The app never recolors a band's logo. Missed: the looks were shown with a blue and gold logo that only suits one of them.
- **597, chosen** (Dec 31 UTC): Amazing Grace by the Band of the U.S. Air Force Reserve (Southern Aire), 2:10, about 70 beats a minute, three verses clearly sung; its listing and its file say public domain. The live 2006 version is quieter, the words are hard to make out and it ends with talk at a party. A ready-made video goes to the bandleader to upload. Before filming: match the lyrics to the sung words, check 3/4, never suggest the Air Force endorses the app.
- **599, received** (Dec 31 UTC): four recolored logos, all spelled right with clear corners.
- **600. Words in the color boxes** (Dec 31 UTC): each box on "Pick your band's colors" should say what its colors are for (header, button and so on). Missed: a stranger can't tell what plain stripes stand for.
- **599, final logos** (Dec 31 UTC): a second set replaces the first. The lettering and ring take the look's colors; the lighthouse, guitar and water keep natural ones, so the logo isn't lost in the look. The first request to the image tool put every part in the look's colors: too much.
- **601. Song key fix goes with the tablet update** (Jan 1 UTC): "Include the song key fix". Live once it passes review and the full test.
- **602. Build all five color looks as pictured** (Jan 1 UTC): "build all five volor looks as pictured." Real screens and a yes before live; admins saving band colors needs a database permission yes. He also asked whether members of one band can choose their own: yes, per phone (Display mode), and it follows them in every band on that phone.
- **603. Sub reminder goes live** (Jan 1 UTC): "Publish sub reminder". In the next update after the tablet one, once the two-leaders test passes.
- **604. Gear checklist form: a better design** (Jan 1 UTC): "i'm not crazy about the interface here... i want a few more alternatives." His thoughts ("this is not law"; experts are "NOT to be influenced"): a needed item should be checked whether the band or the venue supplies it, then a better way to show which; "Venue has it" on every row looks ON when it isn't; unneeded items look too much like venue items; at the least, an inactive button sits further back. Several makers, fresh judges, then alternatives with a recommendation. The rest of the gear checklist stands.
- **605. Welcome page and scan code go live** (Jan 1 UTC): "Should the Welcome page and the scan code go live once the review and the full test pass? yes". Includes the gold button "Your first steps".
- **606. Gig mode button on the Tonight page goes live** (Jan 1 UTC): "whether the Gig mode button on the Tonight page should go out with that second update. Yes". Goes with the sub reminder, Welcome page and scan code.
- **607. Gear checklist by Riffley** (Jan 1 UTC): "the gear checklist can be produce using riffley?" Not built today. Proposed: say or paste it ("We're bringing the PA, mics and lights. The venue has the mixer and a sound tech."), Riffley fills the answers, whatever wasn't mentioned stays "not set yet", the leader checks it and saves. Built after the new form is chosen; free AI allowance only; live with its own yes.
- **608. Riffley works the same way on every form** (Jan 1 UTC): "riffley should engage in a back and forth...what about mixer, light or sound engineer? untill all the items are addressed, THE riffley provides the user a look at what it captured...just like gig proposal...every form that riffley helps with shold work the same way. i'll need a list of what riffely works with and what is doesn't...do an audit...i think there's more opportunity to use riffley that we probably missed." Gear: yes, add Riffley (607). One pattern everywhere: say it, Riffley asks about what's missing until everything is answered or skipped, then shows what it captured, then the person saves. Audit: every form and action in the app, works / doesn't / missed chance.
- **609. The gear checklist remembers the venue** (Jan 1 UTC): "the gear check list should somehow attach to venues and when another date at that venue is booked, the gear checklist starts with the setup from the prior gig. this needs to be communciated to the member setting up the gear list." Goes with whichever form design (604) is chosen.
- **610. Gear checklist form: B, with changes** (Jan 1 UTC): "i like B cause the tap bubbles are cleaner. i don't like B's half fille in screen. just keep the bubble filled in..why do we need We Bring added...it's duplicative. also...when it a new venue, thus a new list, i want each item to default to Not Needed... then the user taps only We Bring or Venue provides... The final All Done window i like the way A presents. but categorize the list by We bring (1), Venue Provides (2) and Not needed (3)." So: three columns of bubbles, filled only, no words in rows; a new list starts all Not needed; then a last look grouped in that order, then Save. There is no "not set yet" any more, so blank and not needed are one thing and nothing new needs saving. What we missed: the words in the chosen bubble repeated the column heading.
- **611. Build the nine new Riffley uses, in the listed order** (Jan 1 UTC): yes. The list and order are in RIFFLEY-AUDIT.md, part 4. Each works the four-step way (say it, it asks what's missing, it shows what it captured, you save), on the free AI allowance, and each needs its own yes before it goes live.
- **612. Two YouTube channels** (Jan 1 UTC): "i have a personal Youtvbe account and i have band videos posted there...i need an out of time YT page and a gigline YT page... gigline YT page to market/promote the app and show tutorials... the YT icon on the home tab of the Out of Time app should go to the Out of Time YT page...need help figuring out the best way to establihse these. talk to your AI agents who know this type of thing."
- **613. The YouTube button on Home** (Jan 1 UTC): "set up YT link on home tab". Live in version 1041. Both channels (612) are set up; more band videos come later.
- **614. Tab changes and turning the tablet are slow** (Jan 1 UTC): on a real Android tablet with 1039, 3 to 8 seconds a tab in both directions, the button often not lit until the page changed, about 2 seconds to settle after turning. "more so than any commercial app i use." Top priority. Goal: lit at once, page within 100 ms, turn settled at once.
- **615. Gear checklist look** (Jan 1 UTC): "gear checklist if good to go". The screens are approved; live after its review, the full test and a yes to its database permission.
- **616. Riffley uses 3, 5 and 9 as drawn** (Jan 1 UTC): "Build all three". Each needs its own yes before live.
- **617. Blinking click in Gig mode** (Jan 1 UTC): confirmed fixed on the real tablet.
- **618. Home's band link icons** (Jan 1 UTC): the bandleader's own Facebook, Instagram and YouTube pictures in place of the circles. "i want each icon the exsact same size." "make sure each looks good. make any adjustments you need... make it happen." All three are the same rounded square, each mark centered. Missed the first time: same size means the same height as well as width. Goes out with the next update.
