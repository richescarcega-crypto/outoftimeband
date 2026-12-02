# Upgrading Out of Time at its familiar address (r968 → the band app)

**Status (2026-12-03):** rehearsed end to end in local emulators, on representative records, at a test address shaped like production's (`/outoftimeband/`). Not deployed. Nothing here touched production, real accounts, real invitations or paid services.

**Proof:** `workspace-proof/browser/upgrade.browser.test.mjs` (UPG1–UPG10), rules R19–R20, unit LINK-U1 and MAP-U7.

## 1. What a musician sees, in order

1. **Before.** The original app, exactly as today. In the test, Rich, Amy and Zach tap their names and Amy switches to Light mode (UPG1).
2. **The upgrade is published at the same address.** Opening it again shows the new app; in the test no reload was needed (see §5 on caching).
   - A phone that used r968 greets the person by the name they tapped: **"Welcome back, Amy"**.
   - That is a greeting only. The stored name opens nothing:
     - no band records are on screen;
     - no Out of Time collection is read before sign-in;
     - the stored r968 number is never used as an identity (UPG2).
3. **Rich (owner):**
   - Create my account.
   - The screen says **"Now open your invitation link"**, so musicians don't start a second Out of Time.
   - Rich taps **I'm the bandleader — create our band** → Out of Time.
   - Rich runs the copy (MIGRATION-R968.md).
   - Home shows the original logo, catchphrase and group photo.
4. **Rich sends each musician their own link** from **Mates ⋮ → Musicians from the original app → Invite Amy**. The link keeps the familiar address (`…/outoftimeband/?join=…`).
5. **The returning musician** opens the link → **"Rich Escarcega invited you to Out of Time as Amy Eisenberg Ritz…"** → creates an account → Join → **"Are you Amy Eisenberg Ritz?"** → Yes. Their saved Light mode is still on (UPG3).
6. **Rich confirms** in the same view (**Yes, that's Amy** or **Not them**).
7. **The next copy run** (`--identity-from-band`) moves the musician's earlier direct messages, notes and votes to their account (UPG4).

## 2. Linking safety (who gets stuck, and why nobody sees someone else's messages)

| Case | What happens | Proof |
|---|---|---|
| Invitation used twice (Amy's link forwarded to Rachel) | Rachel is asked "Are you Amy…?", says No, joins as herself. Rich's view flags "Their invitation was used by 2 accounts". | UPG3, LINK-U1 |
| Wrong link / similar names (Ed opens Zach's link and says Yes) | Claim recorded, **nothing shown**. Rich sees "Names differ: Ed Escarcega / Zach Dennert" and taps **Not them**. | UPG3, R19.4 |
| The real Zach after a mistaken claim | Refused ("Someone already said they're Zach") until Rich says Not them; then asked again and confirmed. | UPG3 |
| Unmatched former member | Listed as "Former member — history kept under their name"; cannot be claimed (rules). | UPG3, R19.2 |
| Joins a week late | Opens their own link while already in the band → "Are you Ed?" → Rich confirms → next copy run; Ed's r968 message is his. | UPG5 |
| Brand-new outside band at the same address | Plain welcome, its own band, nothing of Out of Time, no "Musicians from the original app". | UPG6 |
| Mistaken or unconfirmed claim | Earlier DMs and private notes stay under `r968-<n>`, which no account can be (memberships require memberId = uid). A confirmed claim exposes nothing until the copy reruns; only confirmed links of active members are used, and an account confirmed twice is skipped. | R19.4, UPG3/UPG4 |

## 3. Restored features

- **Song suggestions & votes** (Songs ⋮ → Song suggestions; UPG8, R20.1–R20.3, MAP-U7):
  - r968's suggestions come across with who suggested them and who voted (Rachel's "Harbor Moon", 👍 3).
  - A musician suggests a song with a recording link and a note.
  - Votes from two phones at once both count. Each person moves only their own vote.
  - A leader accepts a suggestion once. Two devices tapping Accept together make one song: the second device opens the same song.
  - Then **Song details → + Add to rehearsal…** with a cue; Amy sees the song and cue on the rehearsal.
  - If a song with that title is already in Songs, the leader is asked before a second one is added.
- **Announcements** (recommended: **Home**, the original place; UPG9, R20.4, MAP-U7):
  - Home shows a compact card: author · date · text · ×.
  - × hides it for that person only.
  - **Home ⋮ → Announcements** lists everything: "Show on my Home again", and for leaders, post and "Take down for everyone".
  - After the move:
    - an announcement from the last 30 days stays active, with r968's dismissals mapped to accounts;
    - older ones never show up as new.
  - The compared option, pinned at the top of band chat, is the page setting `?annPlace=chat` (screenshots `ann-1-home-zach` and `ann-3-chat-pinned-zach`).
  - Why Home: everyone sees Home on every open, and it is where r968 put it. The chat pin is only seen by people who open band chat, and it competes with the composer on a 412-px-wide phone.

## 4. Recovery after the band has done new work (UPG10)

`workspace-proof/migration/recover-r968.mjs report|apply` runs on isolated `demo-*` copies only; it refuses any other project.

**The rehearsed case:**
- In the new app: Zach posts in chat, Rich moves the familiar gig, Amy renames its setlist.
- Then a stale r968 page changes the same gig's set time, and Jim posts in r968.

**The report** (`recovery.md`, sample in `samples/upgrade/recovery-report.md` when samples are written) lists:
- **Goes back automatically:**
  - the band's new and changed records, in r968's shapes;
  - messages from musicians with an r968 number;
  - setlists, with set breaks as "— SET BREAK —" lines;
  - payouts, where r968 recomputes the split.
- **Rich must decide (conflicts):** a record changed in both places. It is never written: the moved gig vs r968's new set time.
- **Lost or hidden if r968 reopens:**
  - suggestions and votes;
  - announcements;
  - saved flyer versions;
  - notices;
  - proposals;
  - published setlists;
  - personal busy times;
  - accounts and links;
  - messages from people with no r968 number;
  - reactions and private notes written in the new app.
- **Edited in r968 after the final copy:** e.g. Jim's message. It is not in the band, so check it before switching again.
- **Payouts:** each one's stored split. "Split not on record" payouts are listed: r968 will show its own roster split there.

**Proven:**
- `apply` writes the back-port and skips the conflict.
- The original r968 app, reopened at the same address, shows Zach's message, Jim's late message and the renamed setlist.

## 5. Before the real switch (Rich's list; nothing here was done)

1. **Firebase production project:**
   - turn on Email/Password sign-in;
   - add `richescarcega-crypto.github.io` to Authorized domains.
2. **Rules:** deploy `workspace-proof/firestore.rules` merged with r968's open rules for its root collections. That merge is exactly what every browser test runs (`composeBrowserRules`). Decide when r968's root collections become read-only. Until then a stale r968 page can still write: the "late r968 edit" case.
3. **The page:**
   - publish `index.html` with accounts on (`window.OOT_ACCOUNTS = true`) at the same GitHub Pages address;
   - keep `manifest.json` `start_url`/`scope` `/outoftimeband/` so installed home-screen icons keep working.
4. **Caching:** GitHub Pages serves files with a 10-minute cache.
   - In Chromium the next open showed the upgrade (UPG2 records 0 reloads), but a real phone may keep the old page for up to 10 minutes.
   - The old page keeps working against r968's collections, which is why rules stay open until Rich closes them.
   - Recommended: add a version query (`?v=<build>`) to the page's own script and style tags when publishing, so a new page never runs with an old script.
5. **The copy:** export (EXPORT-R968.md) → create the band in the app → `migrate-r968.mjs migrate … --owner 3` → send links → confirm → `migrate … --identity-from-band` (repeat after late joiners).
6. **Not yet decided:**
   - the cutover window (when r968 goes read-only);
   - `--roster-since`;
   - address/birthday visibility;
   - the recovery deadline (how long r968 stays restorable).

## 6. Shortcuts the tests take (a customer can't)

- **SEEDED:** r968's records are written into the emulator's root collections, standing in for production. In UPG10, a stale r968 page's edit is also written directly.
- **TOOL:** the export, the copy, and the recovery run as commands, as Rich would run them on his PC.
- **PROBES:**
  - `page.evaluate` reads which build is loaded, which collections the page touched, and toasts;
  - rules probes read Firestore as an account;
  - none of these act for anyone.
- **Deploy setting:** `window.OOT_ACCOUNTS = true` is written into the served page, as the staging build does.
