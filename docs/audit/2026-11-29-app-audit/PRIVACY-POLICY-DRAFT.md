# GigLine privacy policy (draft for Rich's review)

**Status:** draft, updated 2026-12-24. Not legal advice. Rich answered the open questions on Dec 24 (request 434): the suggested retention times, 18 and older, California. One blank remains: the go-live date (filled in on the day). The privacy contact address is giglinesupport@gmail.com (made Dec 24). An attorney should read it before paid launch. Written in plain words on purpose.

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

### 3. What we never collect
Your location, your contacts list, your personal calendar, screen or audio recordings, and anything for advertising. Photos you upload have their hidden location and camera details removed on your phone before they are stored.

### 4. Who stores it
GigLine runs on Google Firebase (Google's sign-in, database and file storage). Google stores the data for us and is not allowed to use it for its own purposes. Alerts to your phone are passed on by a small Cloudflare service, which keeps only what it needs to deliver them. Links you open (YouTube, lyrics, music sites) take you to those services, which have their own policies. We do not sell or rent your information, and we do not share it for advertising.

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

---

## PROPOSED, not live: the band assistant (ASSIST-P4, Dec 25). Needs Rich's yes.

Only goes in the app's Privacy page (js/oot-legal.js, section 4) in the same publish that turns the Assistant on in
the live app (production/LIVE-ASSIST-SETUP.md). Until then the live app has no Assistant, so the policy doesn't need it.

**Add to section 4 ("Who stores it"), after the Cloudflare alerts sentence:**

> If you use the Assistant (Home ⋮ → Assistant), the words you type or say are sent to Cloudflare's AI service so it
> can tell which form to fill in. Before they leave your phone, the app removes phone numbers, emails, birthdays and
> payment usernames. Along with your words it sends your band's saved venue names and today's date. Nothing is saved
> from it: the words are used for that one request, are not added to your band, and are not kept in our logs. Nothing
> goes to your band until you tap the form's own button. You don't have to use the Assistant; every form works without it.

**Add to section 2's table, one row:**

| What | Why | Who can see it |
|---|---|---|
| A daily count of your Assistant uses (no words) | To keep within the free daily limits | Nobody; it is deleted after two days |

**Checked against the code (staging/assist-worker/worker.mjs and js/oot-assist-ui.js, Dec 25):**
- Sent from the phone: the stripped words (`PARSE.redact`: phone numbers, emails, birthdays, Venmo/Zelle/PayPal/Cash App
  names), the band's id, its saved venue names (up to 40), today's date, the chosen form if any, and the person's sign-in
  token (checked, never stored). The worker strips the words again.
- Stored by the worker: only the use counts per person, per band and in all, keyed by account id, band id and day,
  with a two-day expiry (in memory, or Workers KV if set up). The words and the answer are never stored.
- Logged by the worker: one line per use with the role, the form and how many fields were filled (and the names of any
  fields dropped). Never the words. A model error logs Cloudflare's error message (first 160 characters), which is
  Cloudflare's text, not the person's.
- The AI model runs on Cloudflare's own servers (Workers AI, Llama 3.3 70B). It is not sent to Meta or any other company.

**Still to confirm before the yes (not checkable from this session):** Cloudflare's Workers AI data-usage terms. The
repo doesn't record them, and developers.cloudflare.com was blocked from this session. Before saying yes, Rich (or
Claude, with that site allowed) reads Cloudflare's "Workers AI → Platform → Data usage / Privacy" page and confirms
two things the line relies on: Cloudflare doesn't keep the prompts and answers after the request, and doesn't use them
to train models. If either isn't so, the sentence "Nothing is saved from it" changes to say what Cloudflare keeps and
for how long.
