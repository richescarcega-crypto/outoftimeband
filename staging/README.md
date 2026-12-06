# Staging: the two-phone onboarding test

A separate copy of the private-band build (accounts on) for testing on real phones. Out of Time keeps using r968 at its usual address. **Nothing here touches the live project `outoftimeband-27c19`**: the build and deploy scripts both refuse it.

| | |
|---|---|
| Build | `node staging/build-staging.mjs` → `staging/dist/` (≈29 MB; Out of Time photos and flyer art not included) |
| Deploy | `staging/deploy.sh` (Hosting + Firestore rules + membership index; **no Cloud Functions, so the free Spark plan is enough**) |
| Looks like | Title and Home Screen name **OOT Staging**, orange **STAGING** tab at the top, orange-banner icon |
| No push | OneSignal (Out of Time's app id) and the push worker are removed from the staging build |
| Verified locally | `workspace-proof/browser/staging-build.browser.test.mjs` (SB1–SB3) runs this exact output against the emulators |

**Do not run `firebase deploy` from the repository root.** The root `.firebaserc` points at the live project.

## Status (2026-11-29)

- **Staging project:** **none found.** This cloud session has no Google/Firebase login (its token is rejected), so it can't see your projects. It found no staging project ID anywhere in the repo.
- **Deployed:** nothing.
- **No staging URL yet.** After setup it will be `https://<staging-project-id>.web.app`.

## Setup (once, in the Firebase console; all free, no billing)

1. **Create the project.** https://console.firebase.google.com/ → **Create a project** → name it **OOT Staging** → turn **off** Google Analytics → Create. Note the **Project ID** it shows (e.g. `oot-staging-1a2b3`). It stays on the free Spark plan; don't add billing.
2. **Turn on email sign-in.** Build → **Authentication** → Get started → Sign-in method → **Email/Password** → Enable → Save.
3. **Create the database.** Build → **Firestore Database** → Create database → **production mode** → location `nam5 (United States)` → Create.
4. **Register the web app.** Project settings (gear) → General → Your apps → **Web** (`</>`) → nickname "OOT Staging" → Register. Copy the `firebaseConfig` values into `staging/firebase-web-config.json` (same fields as `firebase-web-config.example.json`). These values are public identifiers, not secrets.
5. **Deploy.** From a computer logged in with `firebase login` (as an owner of the staging project):

   ```bash
   staging/deploy.sh
   ```

   Alternatively, connect that computer to this session (Claude desktop app → Settings → Claude Code → Remote Control) and Claude runs it there.

**Already handled by the build:**
- Invitation links and the password-reset "Continue" link return to `https://<id>.web.app`, which Firebase authorizes automatically.
- Hosting, sign-in, Firestore, rules and the membership index all use the staging project ID from `firebase-web-config.json`.
- The emulator and test switches are absent.

## Phone walkthrough: Rich (Samsung Galaxy, Chrome) → Sara (iPhone, Safari)

Use real email addresses you can check (for the reset test). Use names and a band name that make it obvious this is a test, e.g. band **"OOT Staging Band"**.

### Rich, on the Samsung

1. Open **`https://<staging-project-id>.web.app`** in **Chrome**. You should see an orange **STAGING** tab at the top and **"Schedules, setlists and chat for your band"**.
2. Tap **Create an account**. Enter your name, email and a password (6+ characters), then tap **Create account**.
3. On **Create my band**, type **OOT Staging Band** and tap **Create my band**. You land on Home with the band name and an empty, neutral photo panel.
4. Right away, tap **Mates** (it should stay on Mates). Then tap **⋮** → **Invite a musician** → **Create invitation link** → **Share…** → **Messages** → Sara. If Share isn't offered, use **Copy link** and paste it into a message.
5. Install it. Chrome **⋮** → **Add to Home screen** (or **Install app**) → Install. The icon reads **OOT Staging**, with an orange STAGING banner, next to your live Out of Time icon.
6. Make a setlist: **Setlists** → **⋮** → **Add Setlist** → "Saturday Set" → **CREATE**.
7. Share it: tap the setlist → **⋮** → **Share Setlist** → **Send to Band Chat**.

### Sara, on the iPhone

1. In **Messages**, tap Rich's link. It opens in **Safari**. If it opens inside another app's browser, choose **Open in Safari**.
2. She sees **"You're invited to join OOT Staging Band — Rich … invited you"**. She taps **Create an account and join**, fills in name, email and password, then taps **Create account** → **Join band**. She lands on the band's Home and sees "You joined OOT Staging Band."
3. Install it. **Share** button (square with arrow) → **Add to Home Screen** → name **OOT Staging** → **Add**.
4. Open the **OOT Staging** icon.
   - **Expected:** on iPhone, Home Screen apps keep their own sign-in, separate from Safari, so she may need to **sign in once** there. After that it goes straight to the band.
   - **Record what actually happens.**
5. Tap **Chat** → band chat. The **SATURDAY SET** message from Rich is there.

### Next day, both phones

- Swipe both apps closed, then open them from the **OOT Staging** Home Screen icons.
- **Expected:** each opens straight into OOT Staging Band, without signing in, on Home. A tab tapped right away stays.

### Password reset (either phone; Sara's shown)

1. In Safari, open the staging URL. If it opens the band, use Home **⋮** → **Sign Out** first.
2. Tap **I already have an account**, type the email, then tap **Forgot your password?**. It says "Check your email for a password reset link."
3. The email comes from `noreply@<staging-project-id>.firebaseapp.com` (check spam). Tap the link and set a new password.
4. Tap **Continue**. It returns to the staging site. Sign in with the new password and land in the band.

### Optional: an uninvited phone

Open `https://<staging-project-id>.web.app/?band=<band id>` on a third phone or a private tab, and sign up. The band id is the part of the invitation link after `join=` and before the dot. It should show **"You're not in this band."**

## Phone results (pending; fill in after the test)

| # | Check | Samsung (Rich) | iPhone (Sara) |
|---|---|---|---|
| P1 | Staging URL opens; STAGING tab visible | pending | pending |
| P2 | Create account | pending | pending |
| P3 | Create my band → Home | pending | — |
| P4 | Immediate tap on Mates stays | pending | — |
| P5 | Invitation sent via Messages (Share or Copy) | pending | — |
| P6 | Link opens in Safari; invitation shows band and inviter | — | pending |
| P7 | Join → band Home | — | pending |
| P8 | Add to Home Screen; icon reads OOT Staging, distinct from Out of Time | pending | pending |
| P9 | Opening the installed app: signed in? (iPhone may ask once) | pending | pending |
| P10 | Setlist sent → visible in Sara's band chat | pending | pending |
| P11 | Next day: reopen from icon, still signed in, straight to band | pending | pending |
| P12 | Password reset email arrives, link works, Continue returns to staging | pending | pending |
| P13 | Uninvited phone sees "You're not in this band" (optional) | pending | |

## Band photo and flyer checks (pending; added 2026-11-29)

Use fictional images, or photos you're happy to put in a test band.

| # | Check | Samsung (Rich) | iPhone (Sara) |
|---|---|---|---|
| P14 | Home → **Add band photo** → choose from Photos/Gallery; crop by dragging and zooming; Save. Sara's Home shows it. | pending | — |
| P15 | Pick an iPhone **HEIC** photo: converted automatically, or the HEIC help shows | — | pending |
| P16 | Mates ⋮ → **My portrait** → take a photo with the camera; it shows next to the name on the other phone (Mates and Chat) | pending | pending |
| P17 | Gig → **Make flyer** → Save → **Download** phone and print; where the file lands (Gallery/Files); print the Letter PNG | pending | pending |
| P18 | **Send to band chat**: the flyer appears in the other phone's band chat over cellular | pending | pending |

## Home reminders and Back (pending; added 2026-11-30)

| # | Check | Samsung (Rich) | iPhone (Sara) |
|---|---|---|---|
| P19 | One pill → two: Home open on one phone; on the other add a rehearsal on the gig's day. The **Rehearsal on Deck** pill appears above **NEXT GIG** without covering it; each opens its own event. | pending | pending |
| P20 | Home → **Next Gig** → phone **Back**: Home in one press. Calendar → a day → the gig → Back, Back: same month and day. | pending | pending |
| P21 | In a **practice band** (Home ⋮ → Create another band; Songs → **Add 20 sample songs**): search "e", scroll to Valerie → **album art** → YouTube (4+ minutes) → Back: same band, search and row. Then Home → **+ Social links** → any instagram.com address → tap the icon → Back: Home. | pending | pending |

## Home logo (pending; added 2026-11-30)

| # | Check | Samsung (Rich) | iPhone (Sara) |
|---|---|---|---|
| P22 | Under a minute. First check the orange ribbon reads **STAGING · <the commit you deployed>**. Open Home: the round logo already runs edge to edge (top and bottom cropped), with no checkerboard or white corners. Tap it → **Circle** is on → **Use this framing** → reopen Home: the same; NEXT GIG and the photo haven't moved. | pending | — |
| P23 | No gig: keep Home open 30 s. The line under NO GIG SCHEDULED changes every 10 s; nothing else moves. | pending | pending |
| P24 | Home photo → **Change photo** → **Choose from band images** with one photo: you see it at once, marked **Current**, with a note pointing to Photo library / Choose a file. | pending | — |

## Designating Out of Time's staging band (once, before the next deployment)

The original Out of Time logo, catchphrase and poster art (Flyer 05 under a flyer's **Photo**) are offered only to the band whose ID is in `staging/oot-band.json` (gitignored, like `firebase-web-config.json` and `youtube.json`: pulling a new commit never touches them). The art files (`oot-art/`) are part of the site, as r968's flyer art is today at the usual address; only the offer is limited to the band. To find the ID on the build already on the phone:

1. In that band: **Mates → ⋮ → Invite a musician** → create a link.
2. The link ends in `?join=` followed by two parts joined by a dot. The part **before the dot** is the band ID (in `…?join=abc123XYZ.k9f2…` it is `abc123XYZ`).
3. Copy `staging/oot-band.example.json` to `staging/oot-band.json` and put the ID in it. The invitation expires on its own; nobody joins unless they open it.

Builds after `4709043` also show the ID at the bottom of the logo editor (tap the logo on Home).

## Calendar editing (pending; added 2026-11-30)

| # | Check | Samsung (Rich) | iPhone (Sara) |
|---|---|---|---|
| P25 | Home → Next Gig → **✎ Edit gig** → move it to next month → Save. The Calendar shows it there with its setlist; Back → Home shows the new date. On Sara's phone (a musician): no Edit, the ⋮ only shares, View setlist works. | pending | pending |
| P26 | On a gig day (a fictional gig today at 7:30 PM): Home shows **one** Tonight card in the Next Gig spot: Load-in · Sound check · Show 7:30 PM, **Open show ›**. Nothing cut off; the photo keeps everyone. The night before, the countdown ends at 7:30, not 8. | pending | pending |

## YouTube search in Song suggestions (optional; added 2026-12-03)
Staging has **no YouTube search key** unless you add one, so Songs → Song suggestions → Find only works with a pasted YouTube link; typing a song shows "Search isn't set up yet". To turn search on:
1. Google Cloud console, in any project you own (the staging project is fine) → APIs & Services → Library → **YouTube Data API v3** → Enable. Free quota: 10,000 units a day, and one search costs 100 (about 100 searches a day).
2. APIs & Services → Credentials → Create credentials → API key. Edit it:
   - Application restrictions → **Websites** → `https://oot-staging.web.app/*`;
   - API restrictions → **YouTube Data API v3** only.
3. Copy `staging/youtube.example.json` to `staging/youtube.json` and paste the key (the file is gitignored).
4. Redeploy staging. The key ends up in the page, like the Firebase key; the restrictions are what protect it.

**Keeping the key private (2026-12-06):** never paste the key into a chat, an email, an issue or a commit. It goes only into `staging\youtube.json` on the PC you deploy from (gitignored: `git status` never lists it). To get it there, open the Google Cloud console on the PC, Credentials → the key → **Show key** → copy, and paste it straight into the file in Notepad. If the key is ever exposed somewhere else, delete it in Credentials and make a new one; nothing else needs changing. Use a separate key for live (`production\youtube.json`, restricted to `https://richescarcega-crypto.github.io/*`), so testing on staging never uses up the live app's daily searches. BPM: GetSongBPM is deferred; BPM stays typed by hand and the song lookup says it isn't set up.

## Updating `oot-staging` to a newer build

On the computer you deploy from, in the repository folder:

```bash
git fetch origin claude/peaceful-maxwell-hw7kjr && git checkout claude/peaceful-maxwell-hw7kjr && git pull
```

```bash
staging/deploy.sh
```

On **Windows PowerShell**, in the repository folder (one line at a time):

```powershell
git fetch origin claude/peaceful-maxwell-hw7kjr
git checkout claude/peaceful-maxwell-hw7kjr
git pull
git log -1 --format=%h
powershell -ExecutionPolicy Bypass -File staging\deploy.ps1
```

The `git log` line prints the commit you're about to deploy; check it matches the one recommended. `deploy.ps1` does what `deploy.sh` does and refuses the live project.

On the phone, open the staging address. If the old version still shows, close the tab (or the installed app) and open it again.

## Social buttons, portraits and the roster link (pending; added 2026-12-05)

Set up once, as the band's leader on the Samsung: Home ⋮ → **Add social links** → Facebook `facebook.com/profile.php?id=61565057075702`, Instagram `@outoftimecoverband` → **Save**. The two round buttons appear at the bottom right of the Home photo.

| # | Check | Samsung (Rich) | iPhone |
|---|---|---|---|
| P27 | Home: scroll so the photo's bottom is in view. Tap **Instagram** once. Instagram opens on the band's profile, once. Make **one** Back swipe: Out of Time, on Home, scrolled where you left it. | pending | pending: needs a real iPhone (tap ◀ Out of Time at the top left instead of Back) |
| P28 | The same with **Facebook**: one tap, the band's page, one Back swipe → Home as you left it. | pending | pending: needs a real iPhone |
| P29 | Tap Instagram twice quickly: it opens once; one Back still returns to Home. | pending | pending: needs a real iPhone |
| P30 | Mates → tap a bandmate's photo: it opens large (about half the screen's width) with nothing to change; Close. Tap your own: large, with the picture choices and Save underneath. Chat → the band chat → tap a bandmate's photo beside a message: the same large view. | pending | pending |
