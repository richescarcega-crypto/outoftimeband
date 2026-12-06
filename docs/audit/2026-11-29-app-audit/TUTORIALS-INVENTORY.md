# Tutorial inventory (2026-12-05)

Rich's plan (corrected 2026-12-05 to the rollout order: the beta starts with band leaders): **1. Watch the overview**, **2. Create your band & invite your musicians** (the next visible row, one tap; the approved setup flow, what to prepare before inviting, how existing roster entries work, the first invitation), **3. Got an invite? Join your band** (a smaller link right below; the invitation screen links to the same lesson once it is recorded); then five topics that open one at a time; each
lesson shows why a musician would use it, how, and what bandmates see afterwards. Fictional band, current release screens.
The live Help screen lists only lessons that play; unfinished ones stay on the checklist (VID-5).

## Plays today
| Video | State | What it needs |
|---|---|---|
| Watch the overview (1:30) | Plays, Voice A, captions | **Update.** It follows one show from booking to the night, and shows Home, Calendar, Songs, Setlists and Chat, but not Mates or Pay. Rich's brief: short, benefit-first, the new opening line, all seven tabs with one benefit each, no menu walkthroughs. Reuse its scenes (show details, suggested recording, timed set, confirmed rehearsal, flyer, update read on Sam's phone); add Mates and Pay. |
| Create your band & invite your musicians (today's video: "Start your band and invite your first musician", TUT1) | Plays, Voice A, captions; now the second row of Help | **Update.** Its taps are current (TUT1 passes), but it doesn't yet cover what a leader prepares before inviting, how existing roster entries work (Musicians from the original app), or that starting a band needs approval during the beta. Re-record with those, keeping the good footage. |

## Missing (in Rich's order)
| Topic | Lesson | Notes / what has to be verified first |
|---|---|---|
| Top of Help | **Got an invite? Join your band** (Ed, returning) | The smaller link under the leader's lesson; also linked from the invitation screen. Ed opens his link, signs in, joins, "Are you Ed?" → Yes, opens his first setlist. Steps exist (UPG3/UPG5). |
| Start here | My first five minutes as a bandmate | Home, next gig, current setlist, band chat. |
| Start here | Home and its ⋮ menu | Owner and musician views differ; record both. **Decided (Rich, Dec 5):** show the menu exactly as a beta band leader sees it. The Beta Dashboard item appears only for an account with a `betaAdmins/{uid}` record (added in the Firebase console), so beta band leaders never see it; it is covered separately for the person managing the beta, not in public Help. Rich's live owner account has no such record in the live project (it was set up on staging), which is why it showed Tutorials but no Beta Dashboard. |
| Songs & setlists | Propose a song | **Recorded 2026-12-06** (TUT-P, 1:04, two phones): Sam → Song suggestions → New suggestion → Find → picks the studio version (length and lyrics page filled) → note → Suggest song; Pat sees the recording and details, 👍, Accept into Songs. Lyrics question answered: a suggestion now carries a lyrics page when MusicBrainz links one. Waiting for Rich's phone preview. |
| Songs & setlists | Find the right recording and lyrics | **Recorded 2026-12-06** (TUT-F, 1:43): Add New Song → Find → three versions → details with sources, video runtime apart → band's tempo → Save; Find missing details for older songs; Lyrics. Waiting for Rich's phone preview. |
| Songs & setlists | Manage the song library | Add, find, edit, delete. **Verify on the current build:** "Remove from setlist" (setlist only) vs Delete song (library): what happens to setlists that contain a deleted song. |
| Songs & setlists | Build a timed setlist | **Recorded 2026-12-06** (TUT-S, 1:13): Setlists → the gig's Add setlist (gig preselected) → Create setlist → five songs in playing order → Find missing times → songs and total playing time on the card → ⋮ Add set break → After Neon Tide. Reorder and Publish for the gig are named on the closing card. Waiting for Rich's phone preview. |
| Songs & setlists | Share your setlist | Builder side, plus the receiving musician: where the current version is, and how a shared copy shows its version ("Published rev 2"). |
| Gigs, rehearsals & calendars | Book or change a gig | **Recorded 2026-12-06** (TUT-G, 1:12, two phones): Pat → Calendar → date → Gig → name, venue, load-in, set time → Add gig; Sam's Home shows the next gig with load-in; Pat → ⋮ → Send a gig change… → load-in 5:30 → Save and notify 1; Sam → Needs my attention → Open the gig → Got it; Pat sees Everyone acknowledged. Cancel gig named on the closing card. Waiting for Rich's phone preview. |
| Gigs, rehearsals & calendars | Find a rehearsal date everyone can make | **Recorded 2026-12-06** (TUT-R, 1:06, two phones; replaces "Propose a rehearsal" and "Answer with your availability"): Pat → Calendar ⋮ → New rehearsal proposal → two dates → Post proposal; Sam → Home's response cue → Vote → Can't / Yes → Save vote; Pat → ⋮ → Rehearsal proposals → Confirm rehearsal → Saturday; Sam's Home shows it. Closing card: automatic reminders, answers changeable until confirmed. Date change or cancel not shown. Waiting for Rich's phone preview. |
| Gigs, rehearsals & calendars | Use an outside calendar | **Verified in code:** the app offers only a one-time calendar file (.ics) per event: "One-time copy. Future changes won't update automatically." A cancel file marks it canceled when opened. **No subscribed feed and nothing flows back.** **Untested here:** how Apple Calendar, Google Calendar and Outlook each import the file and the cancel file (needs real phones/accounts; can't be done from this environment). Record the lesson around the one-time copy. |
| Gigs, rehearsals & calendars | It's gig day — what do I open? | Venue and time, current setlist, latest band message (show view). |
| Chat, flyers & sharing | Band chat and direct messages | Who receives each; Search chats; Shared items. |
| Chat, flyers & sharing | How sharing works | Per tab: send to band chat, share outside, copy link, export a file. **Verified in code:** chat can't attach a document or file from the phone; what can be shared is setlists, flyers, links and calendar/CSV/PNG exports. **Decided (Rich, Dec 5):** a fictional rehearsal chart in Google Drive: share it with the intended bandmates as viewers, copy the link into band chat, open it as a musician. Say plainly that chat shares documents by link. Dropbox is mentioned ("works the same way") only once verified. Limit: Google Drive's own screens can't be recorded from the test machine (no Google account); the in-app part is recorded, and the Drive steps are narrated cards unless Rich records them. |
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
