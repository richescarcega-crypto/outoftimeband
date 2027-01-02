# GigLine privacy policy (draft for Rich's review)

**Status:** draft, updated 2026-12-30 (Riffley wording, approved Dec 30). Not legal advice. Rich answered the open questions on Dec 24 (request 434): the suggested retention times, 18 and older, California. One blank remains: the go-live date (filled in on the day). The privacy contact address is giglinesupport@gmail.com (made Dec 24). An attorney should read it before paid launch. Written in plain words on purpose.

**Band assistant (approved by Rich, Dec 26, "Yes"):** the section 2 row "A daily count of how often you ask Riffley" and the section 4 paragraph "If you use Riffley..." appear in the app only in builds that include the Assistant (every staging build; the live app only when production/assist.json is present). js/oot-legal.js marks them `assist`; the wording was proposed in LEAVE-DELETE-ERRORS.md.

---

## GigLine privacy policy

**Last updated:** [date the beta opens]

GigLine is an app for running a band: gigs, rehearsals, songs, setlists, flyers, chat and pay. This page says what GigLine keeps about you, who can see it, and how to get it deleted.

### 1. Who we are
GigLine is run by Rich Escarcega ("we"). Questions about your information: **giglinesupport@gmail.com**.

### 2. What we keep, and why

| What | Why | Who can see it |
|---|---|---|
| Your sign-in email and the name you give (with "Continue with Google": the email and name on your Google account; we don't receive your Google password, contacts or photos) | To sign you in and show bandmates who you are | Your bands. Your email is shown only where you choose to share contact details |
| Your band's content: songs, setlists, gigs, rehearsals, flyers, photos, logos, messages, pay records | It is the app | Members of that band, by role. Booking contacts are for bandleaders. Each band chooses whether bandmates see the band's pay and payment terms or only their own pay; subs always see only their own |
| Your availability and personal events | So the band can plan around you | Bandmates see "busy" only, never what a personal event is |
| Feedback you send | To fix and improve GigLine | Rich's beta administrator account only |
| Error lines (only if you leave the box ticked when sending feedback) | To find what broke | Rich's beta administrator account only |
| Error reports the app sends on its own when something breaks: the error, where in the app's code, the screen, the app version and the browser type. Emails, phone numbers, names and sign-in codes are removed first, and a report isn't linked to your account | To find and fix what broke | Only Rich |
| Beta usage reports (only while you're in the beta and agreed to it) | To learn which screens help bands | Rich's beta administrator account only |
| Alert settings and a device alert token | To send the alerts you turned on | Nobody; the app uses it to deliver alerts |
| A daily count of how often you ask Riffley (no words) | To keep within the free daily limits | Nobody; it is deleted after two days |

### 3. What we never collect
Your location, your contacts list, your personal calendar, screen or audio recordings, and anything for advertising. Photos you upload have their hidden location and camera details removed on your phone before they are stored.

### 4. Who stores it
GigLine runs on Google Firebase (Google's sign-in, database and file storage). Google stores the data for us and is not allowed to use it for its own purposes. Alerts to your phone are passed on by a small Cloudflare service, which keeps only what it needs to deliver them.

If you use Riffley, the AI assistant (the button on Home, or Home ⋮ → Riffley), the words you type or say to it are read on your device first. They go to Cloudflare's AI service only after you pick a form, so it can help fill it in. Words for “I'm busy” and Personal events are never sent to it. Before any words are sent, the app removes the phone numbers, emails, birthdays and payment usernames it recognizes. If you tap Riffley's microphone, your phone or browser turns your speech into words, and it may use its maker's internet service to do that. Along with your words it sends your band's saved venue names and today's date. Cloudflare doesn't keep the words after answering (except in rare cases its safety and legal rules require) and doesn't use them to train AI. We don't save them either: they aren't added to your band or kept in our logs. Nothing goes to your band until you tap the form's own button. You don't have to use Riffley; every form works without it.

Links you open (YouTube, lyrics, music sites) take you to those services, which have their own policies. We do not sell or rent your information, and we do not share it for advertising.

### 5. How long we keep it
- Band content stays while the band uses GigLine.
- Feedback and error lines: kept until 90 days after the issue is fixed.
- Error reports the app sends on its own: deleted after 90 days.
- Beta usage reports: deleted 90 days after the beta ends. You can delete yours any time in Home ⋮ → About the beta → Leave and delete my usage history.
- After you delete your account: removed within 30 days, except band records your bandmates still need, such as a past gig you played, which keep your name.

### 6. Your choices
- Leave the beta and delete your usage history: Home ⋮ → About the beta.
- Turn alerts off: Home ⋮ → My notifications.
- Leave a band: Home ⋮ → Privacy & data → Leave band. Your messages, votes and setlists stay with the band, marked "(left the band)". If you run the band, you first hand it to a bandmate or delete it.
- Delete a band you run: Home ⋮ → Privacy & data → Delete band. Everyone in the band loses it at once, and its records are deleted within 30 days.
- Delete your account: Home ⋮ → Privacy & data → Delete account. Your phone, email, address, birthday, payment handles, private song notes, photo, busy times and your own calendar entries are removed, you leave every band, and your sign-in is deleted. Messages, votes and setlists you added stay with each band, marked "(left the band)". If you run a band, you first choose, for each one: hand it to a bandmate, or delete it.
- See, correct or delete anything else: ask at the contact address above.

### 7. Children
GigLine is for people 18 and older. We don't knowingly keep information about anyone younger; if you think a child has an account, tell us at the contact address and we'll delete it.

### 8. Changes
If this policy changes in a way that matters, for example what is collected, the app shows the new version and asks you again before collecting anything new.

### 9. Law
This policy is governed by the laws of the State of California, without taking away any protection the law where you live gives you.

**California residents.** You can ask what personal information we hold about you, ask us to correct or delete it, and we will not treat you differently for asking. Send requests to the contact address above; we answer within 45 days. We do not sell or share personal information as California law defines those words.

**If you live outside the United States** (including the EU, the UK, Canada and Australia). GigLine is run from California and your information is stored on Google's servers, mostly in the United States; by using GigLine your information is transferred there, under Google's standard data-protection terms. We use your information to provide the app you signed up for (that's the legal basis: running the service you asked for), to keep it secure, and, only if you agree, for beta usage reports. You can ask us to see, correct, delete or download your information, to stop using it for anything optional, and you can complain to your local data-protection authority. We answer within 30 days.

**Do Not Track.** GigLine has no advertising or cross-site tracking, so it treats every visitor the same whatever their browser's Do Not Track setting.
