# Where Riffley works, where it doesn't, and what we missed


**Which code.** "Live" is 86d034a0 (its Riffley files are identical in wt-full, and the line numbers are from there). "Built" is the branch `local/riffley-flow` (marked *flow*). Gear is `local/gear-social` (marked *gear*).

**How often** is my estimate for a five-piece band that plays most weekends and rehearses most weeks. The repo holds no usage numbers, so treat it as a working guess.

**The one pattern:** you say it → Riffley asks about what's missing until everything is answered or skipped → it shows what it captured → you save.

**The short answer**
- Live: Riffley fills **20 forms** from a link on the form, plus Payment terms and questions from Home → Ask Riffley. **None of them asks about what's missing.** It asks only when your words could mean two things, at most twice.
- Built, not live: **7 forms** follow the whole pattern. **14 don't yet**, including everything about money and songs.
- **The question screens can't be tried on staging as built.** Staging turns on the older follow-up-questions page, and that switches the new screens off.

**What a use costs.** The Neurons run out first, not the 250 requests. One fill costs about 75 to 100, so 6,000 is about **60 to 80 fills a day for all bands together**. Questions the app asks itself, and answers it reads on the phone, cost nothing. Adding words or changing the form by voice is usually one more request.

---

## 1. Works today (live)

Every row has the same gap: **it doesn't ask what's missing.** You say it, a card shows "Here's what I understood," the form is filled with the empty boxes lit, and you save. "Also lost" is what the form has a box for but Riffley drops.

| Form | Who | How often | Also lost or worth knowing | Where |
|---|---|---|---|---|
| New gig | Owners, admins | Weekly | Booking contact is never filled. Extra dates are not read. | assist-schema.js:34; assist-ui.js:1446; app.js:24979 |
| Gig offer | Everyone but subs | 1 to 4 a month | A second date in a venue's email ("let me know by January 20") prompts "Feb 6 or Jan 20?" and Answer by stays empty | assist-schema.js:36; assist-forms.js:216 |
| New rehearsal | Owners, admins | Weekly | Songs you name go in Focus, not in the songs list | assist-forms.js:331-334; app.js:19203-19208 |
| Propose rehearsal | Everyone but subs | 1 to 2 a month | Answer by | assist-forms.js:314-322 |
| I'm busy (blackout) | Everyone but subs | A few a month for the band | Never sent to the AI. **Wrong person risk: see part 5.** | assist-schema.js:43; assist-forms.js:323 |
| Custom date | Everyone but subs | A few a year | | assist-forms.js:335 |
| Personal event | Everyone but subs | Varies | Never sent to the AI. Which bands see "busy" isn't read. | assist-schema.js:57; app.js:23672 |
| Announcement | Owners, admins | 2 to 4 a month | | assist-forms.js:326 |
| Change the gig | Owners, admins | 1 to 3 a month | Sound check lands in the Note although it has its own box. Day-of contact is never read. | assist-ui.js:1453-1455; assist.js:616; app.js:15630 |
| Add new song | Everyone but subs | 2 to 4 a month | Time signature, lyrics link | assist-schema.js:58; app.js:33739 |
| Import or paste songs | Everyone but subs | Once at the start, then rarely | | assist-forms.js:206, 325 |
| Suggest a song | Everyone but subs | 2 to 4 a month | Length, BPM, lyrics link | assist-forms.js:324; app.js:14232-14237 |
| New setlist from a description | Owners, admins; musicians if the band allows it | Weekly or so | No length said: it assumes an hour and doesn't ask | assist-ui.js:73, 1404 |
| Split gig pay | Owners, admins | After every paid gig | Who played, a sub's flat amount, and who paid each cost | assist-ui.js:1505-1526; pay.js:431-452 |
| Other income | Owners, admins | 0 to 3 a month | | assist-forms.js:351 |
| Ask to be paid back | Everyone but subs | 1 to 3 a month | Receipt photo is yours to add, rightly | assist-forms.js:219; pay.js:1134-1143 |
| Record a bandmate's reimbursement | Owners, admins | 1 to 2 a month | | assist-forms.js:352 |
| Add contact | Everyone but subs | 1 to 2 a month | Phone and email are filled on the phone and not sent | assist-forms.js:347-349 |
| Flyer words | Owners, admins | Each public gig | Offers catchphrases to pick from | assist-ui.js:1224; assist-forms.js:328 |
| Venue details (on a flyer) | Owners, admins | Once a venue | Phone stays on the phone | assist-forms.js:224, 358 |
| Payment terms | Owners, admins | Most paid gigs | **Only from Home → Ask Riffley. The form itself has no Riffley link.** | assist.js:591; assist-forms.js:199-225 |
| Ask about the band | Everyone, subs too | Could be daily | Seven questions, one at a time, no follow-ups: next gig, next rehearsal, who hasn't answered, who's busy, a gig's setlist, a gig's details, my pay (opens Pay only) | assist-schema.js:64; assist-ui.js:124-187 |

Also live: a link on "What kind of event?", which works out which Calendar form you mean (assist-forms.js:200).

---

## 2. Built, not live

| What | What it does | Full pattern? | What's still open | Where |
|---|---|---|---|---|
| Gig offer questions | 8 questions: where and when, set time, load-in and sound check, venue's deadline, pay, contact, address, anything else | Yes | Needs the Member Access work for its contact boxes | flow assist-ask.js:39 |
| New gig questions | 9 questions, including on hold or confirmed, and how they pay | Yes | Extra dates still not read | flow assist-ask.js:40 |
| New rehearsal questions | 5 questions | Yes | "What are we working on?" still doesn't fill the songs list | flow assist-ask.js:41 |
| Propose rehearsal questions | 5 questions | Yes | | flow assist-ask.js:42 |
| Personal questions | 4 questions, all on the phone | Yes | Doesn't ask which bands see "busy" | flow assist-ask.js:43 |
| Blackout questions | 2 questions, never asks why | Yes | Doesn't ask or hear **who** is out | flow assist-ask.js:44 |
| Announcement questions | 2 questions | Yes | | flow assist-ask.js:45 |
| "Tell Riffley what to change" | Changes the filled form by voice, with Undo | Part of it | Only on those 7 forms | flow assist.js:402-432; flow assist-ui.js:1742 |
| Follow-up questions about the band | "When's the next gig?" then "What's the setlist?" Answered on the phone, no AI | Not a form | Parked; on in staging only | assist-talk.js:1-28; build-staging.mjs:124 |
| Times and pay read better | "They need an answer by January 20" goes in Answer by; unclear pay is marked or left blank | Helps all forms | On its own branch | local/riffley-times-fix |

On these 7 the look at what was captured is the filled form itself: "Riffley filled this in. Look it over, then tap…" (flow assist.js:404). That matches the approved design.

**Before he can try it:** staging sets the follow-up switch (flow build-staging.mjs:124), and the question screens run only when that switch is off (flow assist-ui.js:878). A staging build today would show neither his approved screens nor a hint why.

**Also:** the "nextapp" worktree (wt-nextapp, `local/weekday-tests`) does **not** contain the question screens or the gear checklist. Both are on their own branches and still have to be joined.

---

## 3. Doesn't work with Riffley, and right that it doesn't

| Place | Who | How often | Why it's right | Where |
|---|---|---|---|---|
| Sign-up, sign-in, change email or password | Everyone | Once | Passwords and email; no band yet | app.js:12499-12501; account-login.js:73-76 |
| Name your band, your name | New leader | Once | Two boxes; Riffley needs a band first | app.js:12634-12635 |
| Join a band from an invitation | New member | Once | One name | app.js:12733 |
| Invite a musician or sub | Owners, admins | A few a year | One name and one tap; then you text the link | app.js:12945 |
| Connect musicians from the original app | Owners, admins | Once | Picking who is who must be exact | app.js:13098, 13747 |
| Roles, hand over the band, remove someone | Owners, admins | Rare | A mistake is costly | app.js:14940, 14971 |
| Leave or delete a band, delete account | Each person | Rare | Meant to be slow | leave-band.js:122; delete-account.js:241 |
| Band name, words under the logo | Owners, admins | Rare | One short box | app.js:21482, 13492 |
| Band links (Facebook, Instagram) | Owners, admins | Once | Paste is quicker; a web address is hard to say | app.js:13398-13399 |
| Logo, photos, photo credit | Each person, leaders | Rare | It's pictures | app.js:17059; brand-sheet.js:624 |
| My phone, email, address, birthday | Each person | Rare | Private, and never goes to the AI | app.js:14878-14881 |
| Member's name and instrument | Owners, admins | Rare | Two boxes | app.js:14903-14904 |
| Who sees what, who can change setlists | Owners, admins | Rare | One tap; affects everyone | pay-open.js:96; setlist-perms.js:112 |
| Alerts and quiet hours | Each person | Rare | Switches | app.js:16765-16777 |
| Band chat and private messages | Everyone | Daily | They're your own words; the keyboard has a mic | index.html:688 |
| Searches: songs, chat, contacts, Help | Everyone | Daily | Two letters is quicker | index.html:753; app.js:15319; contacts.js:466; help.js:702 |
| Answer an offer, vote, "Got it" | Everyone | Weekly | One tap | gig-offer-ui.js:83; oot-rehvote-card.js |
| Reminder notes, decline note, "tell the band" note | Leaders | Some weeks | One optional line | app.js:11743, 5516; gig-offer-ui.js:781 |
| Cancel a gig or rehearsal | Leaders | Rare | A wrong guess alerts everyone | app.js:15631; event-cancel.js:185 |
| Publish a setlist | Leaders | Weekly | One button; goes to everyone | app.js:16259 |
| Mark people paid, mark a payment in | Leaders | After gigs | Already filled in; money must be exact | pay.js:790-805; pay-terms.js:603 |
| Fix a payment already logged | Leaders | Rare | Money, one box | pay-edit.js:418-422 |
| Report a pay problem, and the reply | Musicians, leaders | Rare | Private between two people | pay-edit.js:489, 539 |
| Turn down a reimbursement | Leaders | Rare | One private line | pay.js:1229 |
| How to pay me | Each person | Once | Payment names never go to the AI | pay.js:1082-1091 |
| Song lyrics, and importing lyrics files | Everyone but subs | At the start | Paste or a file is better than talking | lyrics-ui.js:301, 518; lyrics-import.js:164 |
| Set lyrics to scroll, tap tempo | Everyone but subs | At the start | You tap along with the music | lyrics-ui.js:842; stage-tempo.js:211 |
| Find missing song details | Everyone but subs | At the start | It already looks them up | app.js:33425 |
| Songs from a spreadsheet | Everyone but subs | Once | A file already has the answers | app.js:27642 |
| My private song notes | Each person | Now and then | Private, one box | app.js:34059 |
| Gig mode setup, print choices, share lists, event filter | Everyone | Some weeks | Switches and sliders | stage-settings.js:167; app.js:16393, 23288, 23099 |
| Flyer look and photo | Leaders | Public gigs | You choose with your eyes | app.js:18348-18382 |
| Flyer caption, share to social | Leaders | Public gigs | The app already writes it from the gig | app.js:18858, 16856 |
| Find a venue online, pick a phone contact | Leaders, members | Rare | Search and tap | app.js:18934; contacts.js:627 |
| Send feedback | Everyone | Rare | One box, your own words | app.js:34635 |

File names are in `js/` and start with `oot-` ("app.js" is js/oot-app.js). index.html also holds older pop-ups (old announcement, agenda, suggestion, proposal and add-member boxes, index.html:956-1011). I didn't count them: private bands use the newer sheets.

---

## 4. Missed chances, ranked by value to a working band

### Worth it

| # | What you'd say | Who and how often | Today | What it takes | Requests a use | Where |
|---|---|---|---|---|---|---|
| 1 | **"What's still missing for Saturday?"** Riffley opens a gig you already have and asks only about its empty boxes: contact, load-in, address, pay, then gear | Owners, admins; most gigs | Riffley's link is on new forms only. Edit gig has none. **Book it** on an offer opens New gig filled, with no Riffley link, just when contact and pay details are needed | Medium. The questions exist; they need to start from a saved gig and fill Edit gig | 0 for asking and short answers; 1 if you open with a long message | assist-forms.js:14, 201, 271; app.js:24768-24799; gig-offer-ui.js:752 |
| 2 | **The gear checklist** (he has said yes) | Owners, admins; most gigs | No Riffley at all | Small to medium. See part 6. All on the phone | 0 | gear oot-gear.js:146-208 |
| 3 | **Paste one message, get several jobs:** "Booked at the Elks Jan 16 at 8, $600. Rehearse the Tuesday before at 7. Tell the band to wear black." | Owners, admins; weekly | Tried it: only the announcement is filled, and the rest is dropped without a word. Home offers several forms, but you can open only one | Medium to large. Split into jobs on the phone, show "I heard 3 things," then do each form in turn. Each keeps its own Save | 1 a job, so 2 or 3. Could be 0 to 1 if the phone reads the plain ones | assist-schema.js:158-163; assist-ui.js:600 |
| 4 | **The whole pay split:** "Elks paid 800, everyone played, Dana gets a flat 150, Sam paid 40 for gas" | Owners, admins; after every paid gig | Tried it on the phone's rules: only 800 and the venue came through. Dana and Sam have nowhere to go, AI or not | Medium. Read band names and amounts on the phone; show the sum before Save; ask when unsure, never guess | 1 (0 if phone only) | assist-schema.js:47-48; pay.js:431-452 |
| 5 | **Several gigs at once:** "Elks Jan 16, Rusty Anchor Jan 23, Blue Note Feb 6" | New bands in their first hour; then a few times a year | Tried it: it asks "Jan 16 or Jan 23?" and drops two gigs. The app has no way to bring in a list of gigs | Large. Needs a list to check before saving, like Import songs. Best help for a beta band's first day | 1 | assist-parse.js:1258; assist-schema.js:34 |
| 6 | **Change a rehearsal:** "Move Monday to 7:30 at Sam's" | Owners, admins; 1 to 3 a month | Change the gig has Riffley; changing a rehearsal doesn't | Small. Same boxes as New rehearsal | 0 to 1 | assist-forms.js:202; app.js:25514-25550 |
| 7 | **Songs to work on:** "Work on Valerie and Superstition" | Owners, admins; weekly | Goes in Focus as words; the songs list stays empty | Small. Match names to your Songs on the phone; ask about any that don't match | 0 extra | app.js:19203-19208 |
| 8 | **Fix a setlist by talking:** "Drop Jolene, put Valerie after Superstition, end with Proud Mary" | Whoever edits setlists; weekly | Riffley only drafts a new one | Medium. Show before and after; never touch the published one until you publish | 0 to 1 | app.js:28966; assist-ui.js:1404 |
| 9 | **Ask in Find anything:** "What time is load-in Saturday?" | Everyone, subs too; could be daily | Find anything says nothing matches. Riffley could answer, but sits in another menu | Small, once follow-up questions are approved: offer "Ask Riffley" when nothing matches | 0 | find.js:786; assist-talk.js |

### Maybe

| What you'd say | Who and how often | Why only maybe | Requests | Where |
|---|---|---|---|---|
| "Valerie is in E flat, Superstition in E minor, Jolene in C-sharp minor" | Everyone but subs; mostly at the start | Quick for many keys at once; for one song, tapping wins | 0 to 1 | app.js:34975 |
| From a chat message: "Could we do Tuesday or Wednesday?" → Propose rehearsal | Everyone but subs; a few a month | "Update gig" already does this for a time. A bandmate's words shouldn't go to the AI without their say, so phone only | 0 | app.js:15755-15780 |
| "How did it go?" on the drive home: pay in, note for next time at this venue | Leaders; after each gig | Good habit, but it's three short jobs. Better as part of #3 | 0 to 1 | app.js:15887-15893 |
| Change a saved contact, song or custom date by talking | Everyone but subs; rare | Usually one box | 0 to 1 | contacts.js:285; app.js:7976 |
| "Make Saturday's flyer, no cover, club look" | Leaders; public gigs | Words already work; the look is chosen by eye | 1 | app.js:18348 |
| "Sam's out on the 16th, who can sub?" | Leaders; a few a year | Useful, but the app has no way to ask several subs yet. That comes first | 0 | app.js:12945 |

Found along the way: a gig write-up page ("What went well / What didn't") is still in the code but can't be opened, because a saved gig always opens its details first (app.js:24892, 24987-25072). It's a decision, not a Riffley job.

---

## 5. Forms that break the one pattern, and the fix

### Fix first: it can put the wrong thing in

| Form | What goes wrong | Fix | Where |
|---|---|---|---|
| Blackout | A leader says **"Sam is out Jan 12 to 14."** Riffley fills the dates and leaves **you** as the person who's out. Same in the built version | Hear the name and set Who is unavailable. A name it doesn't know: ask "Who's out?" Musicians can only mark themselves, so tell them that. All on the phone | assist-forms.js:323 (no name passed); assist.js:731 (the form can take one); flow assist-ask.js:44 |
| Change the gig | Sound check goes in the Note, not its box, so the gig keeps the old time | Put it in the box | assist-ui.js:1455; assist.js:616 |

### All the breaks

**Live:** all 20 forms and Payment terms miss step 2, asking. **When the built version goes live, 7 are fixed and these 14 still break it.** The fix is the same engine each time: a short list of questions, asked only for what's empty, each with Skip.

| Form | Missing step | What Riffley should ask, only if you haven't said it | Where |
|---|---|---|---|
| Split gig pay | Asks nothing; drops names | Which gig? What came in? Did everyone play? Any costs, and who paid them? | assist-ui.js:1505 |
| Change the gig | Asks nothing | Which gig? What's changing? Anything to tell the band? | assist.js:614 |
| Payment terms | Asks nothing; no link on the form | What do they pay? Any deposit? How and when is the rest paid? (Best as part of New gig and #1, not its own link) | assist.js:591 |
| New setlist | Guesses an hour | How long? How many sets? Any must-plays, opener or closer? | assist-ui.js:73 |
| Add new song | Asks nothing | Who recorded it? What key? Who sings it? (the lookup finds length and BPM) | assist-forms.js:343 |
| Suggest a song | Asks nothing | Who recorded it? Why this one? | assist-forms.js:324 |
| Import or paste songs | Asks nothing | "Got 12. Any more?" The preview is already the look | assist-forms.js:325 |
| Add contact | Asks nothing | What do they do, and where? Phone or email? Best way to reach them? | assist-forms.js:347 |
| Ask to be paid back | Asks nothing | What was it for? How much? When? | assist-forms.js:329-330 |
| Record a bandmate's reimbursement | Asks nothing | Who? What for? How much? When? | assist-forms.js:352 |
| Other income | Asks nothing | What was it? How much? Any costs? | assist-forms.js:351 |
| Flyer words | Asks only for the catchphrase | Doors? Cover? Where do people get tickets? | assist-ui.js:1224 |
| Custom date | Asks nothing | What is it? What day? All day? Every year? | assist-forms.js:335 |
| Venue details | Asks nothing | Street and city? Phone? Website? | assist-forms.js:358 |

Proof that only 7 have questions: flow assist-ask.js:38-46. The other 14 keep the older page: flow assist-ui.js:637, 1711.

**Two cautions**
- On one- or two-box forms (Other income, Suggest a song), ask one question with everything still missing in it. Three screens for one box is worse than typing.
- Money is never worked out or assumed. If two amounts could fit, ask.

---

## 6. The gear conversation

**In one line:** one open question, then at most three short ones that only name what's still open, then the form, filled in, to look over. Usually two questions. No AI, no allowance used, and it works the same when the allowance is gone.

### How it decides what to ask

The app's nine common items, plus the band's own (merch box, banner) from its last five lists.

| Order | Group | Items | Asked as |
|---|---|---|---|
| 1 | Everything | All | **"What are you bringing, and what does the venue have?"** *Say as much as you like at once.* |
| 2 | Sound | PA speakers, mixer, mics and stands, monitors | "What about the mixer and monitors?" |
| 3 | Lights and sound tech | Lights, sound tech | "What about lights and a sound tech?" |
| 4 | On stage | Drum kit, amps, cables and power strips | "What about the drum kit, amps, and cables and power strips?" |
| 5 | Your own things | Merch box, banner and so on | Added to the last question: "…and the merch box?" |

- Only open items are named. **Three or fewer left: one question for all of them**, whatever their group: "What about the mixer, lights and sound tech?"
- An answered item never comes up again. No group is asked twice, except to clear up one unclear reply.
- Answer buttons under each question: **We bring them · Venue provides them · Not needed · I'll ask the venue.** They apply to everything the question names.
- **Been here before?** The last list is offered first, by button: "Same as December 31?" **Same as last time · Something's different.** It's never filled in silently.

### A typical gig

| Who | Words | What fills |
|---|---|---|
| Riffley | What are you bringing, and what does the venue have? | |
| You | "We're bringing the PA, mics and monitors. They've got a mixer." | We bring: PA speakers, Mics and stands, Monitors. Venue provides: Mixer |
| Riffley | *So far: We bring 3 · Venue provides 1.* What about lights and a sound tech? | |
| You | "We've got the lights. They have a sound guy." | We bring: Lights. Venue provides: Sound tech |
| Riffley | What about the drum kit, amps, cables and power strips, and the merch box? | |
| You | "Just the cables. We don't need the rest." | We bring: Cables and power strips. Not needed: Drum kit, Amps, Merch box |
| Riffley | The form opens, filled | We bring 5 · Venue provides 2 · Not needed 3 |
| You | Look it over, tap **Save** | Saved. Nothing was saved before this |

Three answers, ten items.

### When you don't know yet

| Who | Words | What fills |
|---|---|---|
| Riffley | What about the mixer, lights and sound tech? | |
| You | "We've got lights. I don't know about the mixer or the sound tech yet, I'll ask Dana." | We bring: Lights. Mixer and Sound tech stay **Not set yet** |
| Riffley | *Okay. I left the mixer and sound tech open.* (next question, or the form) | Nothing guessed |
| The form | "2 not set yet" at the foot. Save still works | Come back later: Riffley asks only about those two |

"Don't know," "not sure," "I'll ask," and **Skip** all mean the same thing: leave it open. An open item is **never** turned into "Not needed."

### How each kind of reply is read

| You say | It fills |
|---|---|
| "The venue has everything except the drums" | Venue provides everything still open. Drum kit: asks "Are you bringing the drum kit, or don't you need one?" |
| "They've got the rest" / "We don't need the rest" | Applies to what that question named, and only that |
| "We'll use their mixer but bring our own mics" | Mixer: Venue provides. Mics and stands: We bring |
| "Sound guy," "engineer," "someone to run sound" | Sound tech |
| "Light guy," "lighting engineer" | Not on the list, so it's added as your own item, **Lighting tech**, with the side you said |
| "Our friend Dana's doing sound" | Sound tech: We bring. Her name isn't kept |
| "House kit," "they have a backline" | House kit: Drum kit, Venue provides. Backline: asks "Does that cover the drum kit and the amps?" |
| "We need a fog machine" | New item, asks "Are you bringing it, or does the venue have one?" |
| "Mics yes, but they have stands" | Mics and stands: We bring. Adds **Mic stands**: Venue provides |
| "Yes" or "No" to a question with more than one item | Doesn't guess. "Yes, you're bringing them, or yes, the venue has them?" / "Not needed, or not sure yet?" with buttons |
| "Actually, they have monitors" | Monitors moves to Venue provides, with **Undo** |
| "That's all" | Straight to the form; the rest stays Not set yet |
| Something it can't read | Asks once more with an example, then leaves it open |

### How it ends

The gear form itself is the look at what was captured, so there's no extra page. At the top: **"Riffley filled this in. Look it over, then tap Save. Nobody has seen it yet."** Each item shows We bring, Venue provides, Not needed or Not set yet, and one tap changes it. Small pill: **Tell Riffley what to change**, such as "We're bringing the mixer after all."

### What it needs

- The new gear form, whichever of the three he picks (A is recommended). All three can take the Riffley link at the top.
- **A place to keep "Not needed."** Today only "bring" and "venue" are saved, and anything else is thrown away (gear oot-gear.js:37). Without this, reopening a list turns "Not needed" back into "Not set yet," and Riffley would ask about it again.
- A list of everyday names for each item, kept on the phone. Every sentence above becomes a test.
- Owners and admins only, the same as the form.

---

## The order I'd do it in

1. Fix the wrong-person blackout and the sound check box. Both are small.
2. Join the built questions and turn them on for staging, so he can try them.
3. Gear checklist conversation, once the form is picked.
4. Questions for the 14 other forms, pay first. This finishes "every form works the same way."
5. "What's still missing for Saturday?", then one message into several jobs.

## Not confirmed

- **No real AI was used.** The "tried it" results come from the phone's own rules, run on the code. The AI may read a sentence better, but it can't fill boxes that aren't in its list, and it opens one form at a time.
- Which AI model the live helper runs, and whether its limits match the code. The repo's settings say gpt-oss-120b, 250 requests and 6,000 Neurons; a setting outside the repo can change the model.
- How often bands really do any of this.
- How anything looks on a phone. I read code and didn't open the app.
- Whether the built branches join cleanly.
