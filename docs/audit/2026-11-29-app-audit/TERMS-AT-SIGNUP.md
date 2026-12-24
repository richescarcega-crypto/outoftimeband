# TERMS-AT-SIGNUP: the Terms and Privacy policy in the app, and the agreement at sign-up

Built Dec 24 (request 434: 18 and older, California, the retention times, the worldwide rights section).

## What a musician sees

- **Reading the pages.** The Terms and the Privacy policy open as a full-height sheet over whatever is on screen, with a
  Terms / Privacy policy switch at the top, "Last updated", and Back (the ✕, the Back button at the foot, or the phone's
  Back). Closing returns to exactly what was under it: a half-filled sign-up form keeps what was typed.
  They open from:
  - the welcome screen and the Sign in screen ("Terms · Privacy policy" at the foot);
  - the sign-up checkbox (both names are links);
  - Home ⋮ → Privacy & data → "Privacy policy and Terms" (Read, Read);
  - any link with `?legal=terms` or `?legal=privacy`, signed in or not. The public beta page (`beta.html`) links there
    in its footer, and the same address can be given to an app store as the privacy policy URL.
- **Creating an account.** One checkbox above Create account: "I'm 18 or older and agree to the Terms and Privacy
  policy". Create account stays disabled until it's ticked. Continue with Google on that screen doesn't open Google
  until it's ticked; tapping it early says "Tick the box first…" and outlines the box in gold.
- **A new Google account made from Sign in** (Google creates the account at once): "One more step" with the same
  checkbox and Continue, before anything else.
- **Accounts from before the Terms** (the original band): on the next open, before the band opens, a plain card:
  "We've added Terms and a Privacy policy. Please read and agree to keep using the app." with **Agree** and **Read
  first**. Read first opens the pages; nothing in the band changes ("Your band's information stays as it is"). Once
  agreed, it isn't shown again on any phone. If the record can't be read (no signal), the band opens and the question
  waits for a later open: nobody is locked out by a network blip.
- **When the Terms change**, bumping `CONFIG.version` in `js/oot-legal.js` asks everyone again on their next open, as
  both texts' Changes sections promise.

## The one value the bandleader gives

`js/oot-legal.js` → `CONFIG.privacyEmail` (the dedicated privacy address). Until it's set, both pages give
**"Send feedback in the app (Home ⋮ → Send feedback)"** as the way to reach us, and the console logs
`[legal] PRIVACY-CONTACT not set …` once per page load. Set it once there; every mention follows.

The same block holds `version` (what people agree to), `lastUpdated` (shown on both pages, now 2026-12-24: change it
to the day the beta opens if you prefer that date) and `operator` (the name in "Who we are").

## What is stored

`users/{uid}` (the account's own record, new): `{ termsV: "2026-12-24", termsAt: <server time> }`. Written at
sign-up (email or Google), by the card, or by "One more step". Deleted with the account (Privacy & data → Delete
account). Each phone also remembers the agreed version locally so it doesn't re-read the record on every open.

## Rules change (emulator rules changed; production needs the same block before this ships)

`workspace-proof/firestore.rules` gains one block. Production's rules are generated from that file
(`node production/build-rules.mjs`), so the rules must be published with the app. Without them nobody is locked
out (the record can't be read, so the app lets everyone in, as when offline), but no agreement is stored and the
original band is never asked. **Needs Rich's yes before it goes live** (database permissions).

```diff
     // Everything not matched below is denied (Firestore default).
 ...
+    // TERMS-AT-SIGNUP (Dec 24): the account's own record holds which version of the Terms and Privacy policy it agreed
+    // to and when (server time). Only that account reads, writes or deletes it (account deletion removes it); no one
+    // lists accounts. Nothing else may be stored on it yet.
+    match /users/{uid} {
+      allow get, delete: if signedIn() && request.auth.uid == uid;
+      allow create, update: if signedIn() && request.auth.uid == uid
+        && request.resource.data.keys().hasOnly(['termsV', 'termsAt'])
+        && request.resource.data.termsV is string
+        && request.resource.data.termsV.matches('^[0-9]{4}-[0-9]{2}-[0-9]{2}[a-z0-9-]{0,12}$')
+        && request.resource.data.termsAt == request.time;
+      allow list: if false;
+    }
     match /users/{uid}/personal/{entryId} {
```

The same block is in the generated `production/firestore.r968-closed.rules` (commit afc57df), ready for review.

`users/{uid}/personal/*` (Only-me calendar) is unchanged: a rule on `users/{uid}` doesn't reach its subcollections.

## Proof

- `workspace-proof/test/legal.unit.test.mjs` (LEGAL1–5): every sentence of PRIVACY-POLICY-DRAFT.md and BETA-TERMS.md
  "The full terms" is on the pages; the contact fallback and the address; "Last updated" and the version from config;
  a bumped version no longer counts; the app name and beta host are never typed in the source; the checkbox wording.
- `workspace-proof/test/terms.rules.test.mjs` (TERMS-R1–3): an account writes its own record as the app does, reads and
  deletes it; nobody else reads, writes, lists or deletes it; only the two fields, a version-shaped string and the
  server's own time (no back-dating).
- `workspace-proof/browser/terms.browser.test.mjs` (TERMS1–3, from nothing, shortcuts named in its header):
  - TERMS1: a new musician reads both pages from the welcome screen; fills Create your account; Create account is
    disabled; the Terms link and the Privacy link open the pages; the phone's Back and the page's Back return to the
    form as typed; ticking enables Create account; the agreement (this version, server time now) is stored; Home ⋮ →
    Privacy & data opens both pages and Back closes only the page; a second phone signs in without being asked; a
    `?legal=privacy` link opens the page with nobody signed in.
  - TERMS2: Continue with Google on Create your account refuses until the box is ticked (no Google window), then
    stores the agreement; a brand-new Google account from Sign in gets "One more step" (Continue disabled until
    ticked; the links open the pages) and its agreement is stored.
  - TERMS3: Sam signs up on the app as it was before this change (no Terms), then opens today's app: the card shows;
    Read first opens Terms, then Privacy, Back returns to the card; Agree opens the band and stores it; reopening
    doesn't ask again; a bumped version asks once more, stores the new version, and then not again.
- Pictures (412 px, dark and light): `samples/terms-at-signup/`.

## Left for later

- The sign-up lessons (Create a band, Join, Invite, Beta invite) tick the box without a narrated line; each gets its own
  line ("Tick that you're 18 or older and agree…") when it is re-filmed (TERMS-IN-LESSONS in CHECKLIST.md).
- An attorney reads both texts before paid launch (BETA-TERMS.md "Still open").
