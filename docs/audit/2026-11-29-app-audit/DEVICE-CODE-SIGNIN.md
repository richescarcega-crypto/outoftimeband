# Signing in on a second device by code: a proposal

Not built. Today's page (Home ⋮ → Use GigLine on another device) opens Sign in on the other device; the person then signs in
the way they always do. This is what it would take to skip that step.

**What the person would see.** On the tablet, Sign in gets a third choice: "Use my phone". It shows a code. They point the
phone's camera at it, the phone opens GigLine and asks "Sign in on a new iPad near you? [Yes, sign in] [No]". They tap Yes, and
the tablet opens their band. Nothing typed on either device: about 6 taps, whether they use Google or a password.

**Why the code sits on the new device.** If the phone showed a code that signs in whoever scans it, a photo of the phone's
screen would be a key to the account. This way round, the code is worthless until the person approves it on a phone that is
already signed in.

**What it needs**
- A one-time code: random, long, good for 2 minutes and one use, and stored scrambled.
- A small server piece (about 3 functions): make a code, approve a code, hand the waiting device its sign-in. The app can't do
  this alone, because only a server may issue a sign-in for someone.
- An approval page on the phone that names the device and place, plus an email afterwards: "A new device signed in".
- A list of signed-in devices with Sign out, so a lost tablet can be cut off. That part is worth having by itself.

**Risks**
- *Someone tricks a member into approving their code* (the known weakness of this method). The approval page has to be blunt:
  "Only tap Yes if you are holding both devices." The time limit and the email help; they don't remove the risk.
- *Guessing codes:* long codes, a limit on tries, and a limit per person.
- *iPhone and iPad:* the scan opens the browser, not the Home Screen app, so on a phone running GigLine from its icon the
  approval may ask for a sign-in in the browser first. That would undo the benefit, and needs a test on real devices before
  anything else is built. A short number typed into the app is the fallback.
- A mistake here opens accounts, so it needs its own security review.

**Cost.** Running it: a few server calls per new device, so cents a month at beta size. Building it: the app part is small; the
server piece, database rules, security review and real-device tests are most of the work.

**Recommendation.** Wait. A person adds a device once or twice a year, and with a saved password or Google the page built now
takes about the same number of taps with no new way into an account. Look again if beta bands get stuck at the sign-in step.
