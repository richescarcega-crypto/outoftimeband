# Tutorial inventory (2026-12-05)

Rich's plan: the overview first, then "I got a band invite" right after it; five topics that open one at a time; each
lesson shows why a musician would use it, how, and what bandmates see afterwards. Fictional band, current release screens.
The live Help screen lists only lessons that play; unfinished ones stay on the checklist (VID-5).

## Plays today
| Video | State | What it needs |
|---|---|---|
| Watch the overview (1:30) | Plays, Voice A, captions | **Update.** It follows one show from booking to the night, and shows Home, Calendar, Songs, Setlists and Chat, but not Mates or Pay. Rich's brief: short, benefit-first, the new opening line, all seven tabs with one benefit each, no menu walkthroughs. Reuse its scenes (show details, suggested recording, timed set, confirmed rehearsal, flyer, update read on Sam's phone); add Mates and Pay. |
| Start your band and invite your first musician (TUT1) | Plays, Voice A, captions | **Check, probably keep.** The steps are still the current ones (suite passes TUT1). The new approval gate only refuses accounts that aren't approved, so the owner shown is assumed approved; say nothing about it on screen. |

## Missing (in Rich's order)
| Topic | Lesson | Notes / what has to be verified first |
|---|---|---|
| Start here | **I got a band invite — what do I do?** (Ed, returning) | First for bandmates. Ed opens his link, signs in, joins, "Are you Ed?" → Yes, opens his first setlist. Steps exist (UPG3/UPG5). |
| Start here | My first five minutes as a bandmate | Home, next gig, current setlist, band chat. |
| Start here | Home and its ⋮ menu | Owner and musician views differ; record both. **Decide first:** the Beta Dashboard item shows only for the beta administrator (Rich). Proposal: leave it out of the lesson (it isn't a band feature). |
| Songs & setlists | Propose a song | Suggest → votes → owner/admin Accept into Songs or decline. Exact recording via search or pasted link. **Verify:** where the lyrics link comes from (practice fill adds lyrics search links; a suggestion has a recording link only). |
| Songs & setlists | Find the right recording and lyrics | Add Song → Find, Change recording, lyrics link. |
| Songs & setlists | Manage the song library | Add, find, edit, delete. **Verify on the current build:** "Remove from setlist" (setlist only) vs Delete song (library): what happens to setlists that contain a deleted song. |
| Songs & setlists | Build a timed setlist | Choose the gig, add, reorder, set break, total time, last-minute change. |
| Songs & setlists | Share your setlist | Builder side, plus the receiving musician: where the current version is, and how a shared copy shows its version ("Published rev 2"). |
| Gigs, rehearsals & calendars | Book or change a gig | Bandmates see the "New gig" banner and the calendar; a change uses Send a gig change → Got it. |
| Gigs, rehearsals & calendars | Propose a rehearsal | Organizer sees who hasn't answered. Date change or cancel. |
| Gigs, rehearsals & calendars | Answer with your availability | Yes / Maybe / No per night. |
| Gigs, rehearsals & calendars | Use an outside calendar | **Verified in code:** the app offers only a one-time calendar file (.ics) per event: "One-time copy. Future changes won't update automatically." A cancel file marks it canceled when opened. **No subscribed feed and nothing flows back.** **Untested here:** how Apple Calendar, Google Calendar and Outlook each import the file and the cancel file (needs real phones/accounts; can't be done from this environment). Record the lesson around the one-time copy. |
| Gigs, rehearsals & calendars | It's gig day — what do I open? | Venue and time, current setlist, latest band message (show view). |
| Chat, flyers & sharing | Band chat and direct messages | Who receives each; Search chats; Shared items. |
| Chat, flyers & sharing | How sharing works | Per tab: send to band chat, share outside, copy link, export a file. **Verified in code:** chat can't attach a document or file from the phone; what can be shared is setlists, flyers, links and calendar/CSV/PNG exports. Rich's "document" example needs a decision (a link to a document, or not covered). |
| Chat, flyers & sharing | Make and share a gig flyer | Revised sequence: gig → Make flyer → starting point → poster → Save flyer → Share; what the recipient sees. |
| Chat, flyers & sharing | Send something outside the app | Recipient without an account: what they get, and that later edits don't follow. |
| Members, contacts & pay | Members, invitations and roles | Who can change roles (owner/admin). |
| Members, contacts & pay | Save a venue contact | A booker or sound engineer saved without inviting them. |
| Members, contacts & pay | Pay out a gig | One fictional payout; owner vs musician view. |

## Still to verify before recording
- Outside calendars (Apple, Google, Outlook): import and cancel behavior on real accounts. Not possible from here.
- Song deletion vs removal from a setlist: effect on existing setlists.
- Lyrics links: where a musician gets them for a new song.
- Help screen with VoiceOver and TalkBack (topic open/closed is announced via `aria-expanded`; real screen readers not available here).
