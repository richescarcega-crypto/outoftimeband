# CLOSE-BACK-AUDIT: a way out of every screen (Dec 25)

The bandleader, Dec 25:

> "i went to home tab, menu, scrolled down to create andother band, swiped to go back since there's not close button.
> swiping was fragile, glitched, the closed the app on 2nd or 3rd swipe. opened again and tapped back to my band which
> worked, but the whole interface is poor. why doesnt this screen have a close buton....this is the 2nd instance of
> this type of thing. have you're team review the app and fix this issue in every screen that needs it."

> "in the home menu, when i tap an item, and then close that item, i'm navigated back to the home tab, i should be
> taken back tothe open help menu where i navigated from. then i can close that screen to move on if i want...or i
> can continue to explore the help menu items."

Checklist: CLOSE-BACK-ALL, FIND-BACK, CLOSE-BACK-PAYTERMS, CLOSE-BACK-STAGE-RETURN. Test:
`workspace-proof/browser/closeback.browser.test.mjs` (CB1–CB7). Pictures: [samples/close-back/](samples/close-back/).
Dev branch only; nothing published.

## How the inventory was taken

A phone-size browser (412 × 860, the test kit’s phone profile) on private local emulators, with a fictional band
("Fictional Fridays Practice", the staging sample songs, a fictional gig "Harbor Night (fictional)" and a fictional
member who joins from the invite link). The walk opens every row of every ⋮ menu in every tab, as the bandleader and as
a member, plus screens reached from cards, lists, Help and from inside other screens (Song details, the Gig page, Gig
details). For each screen it records the kind of screen, its close control (which, where, how big, whether a tap just
outside it still lands on it), what one phone Back does, what the control does, and the history length. The same walk
ran on the build before this change (`OOT_CLOSEBACK_PHASE=before`, assertions off) and on this one.

Shortcuts a customer can't take (named, as CLAUDE.md asks): sign-in runs against the local auth emulator; the band's
songs come from the app's own staging "Fill practice band" button (a staging-only sample, `?samples=1`); the gig and
the invite are made through the app's own screens. The test reads the page's state with `page.evaluate` (to measure,
never to act; the light pictures switch the display mode with it, where a person uses Home ⋮ → Display mode), stands in
Android's Back with `page.goBack()` (the same history step), and scrolls lists with the mouse wheel or by bringing a
row into view, where a person drags with a finger. Chrome's rule that skips entries added without a tap can't be driven
from Playwright, so the test reads the app's own count of entries it added outside a tap (read-only) and requires zero. No production, billing or live band data is touched.

## What was wrong

The walk reached 125 screens (bandleader, musician and before sign-in). Before this change, 4 kinds of screen had no
way out on screen (Create another band, Switch band and Create another band from it, the 3-band notice, Sign in /
Create your account), Back did nothing on 4 more (7 rows across both roles), and closing any of the 100-odd screens
opened from a ⋮ menu dropped the person on the tab instead of the menu. The walk on the old build stopped at Switch
band: there was nothing to tap to leave it.


| Screen | Before | Now |
|---|---|---|
| Home ⋮ → Create another band | No ×; only a text link at the bottom. Back did nothing (four Backs in a row left it open); the 2nd or 3rd swipe left the app | Standard × top right (back to the band); Back closes it onto Home ⋮, scrolled where it was |
| Home ⋮ → Switch band (the band chooser) | No ×; Back did nothing | Standard × top right; Back closes it |
| Switch band → + Create another band | No way back to the chooser but the bottom link | ‹ Back top left (to Switch band) and × top right (to the band) |
| The 3-band limit notice | Bottom link only; Back did nothing | Standard × top right; Back closes it (from the code: the walk's fictional bandleader has one band, so this screen isn't walked) |
| Sign in, Create your account (before sign-in) | No way back to the welcome screen but the browser | ‹ Back top left; the phone's Back takes it too |
| What's new, App version & updates, About the beta, Songs ⋮ → Import or paste songs (as bandleader and musician), and any other screen laid over the app that the trap's hand-made list didn't name | Back did nothing | Back closes them (one shared rule finds any screen over the app) |
| Every screen opened from a ⋮ menu (Home, Calendar, Songs, Sets, Chat, Band, Pay, a card's ⋮) | Closing it (× or Back) dropped him on the tab | The menu comes back, scrolled where it was; Back or its × then closes it |
| Help → a lesson; Find anything → Take me there; Help's search → Take me there | Closing went to the tab | Back to Help / the results, same words and scroll, then Home ⋮ |
| Chat thread's ‹ Chats | 33 px tall | Same look; tap area 45 px |
| Home's "New here?" banner × (NEWHERE-CLOSE-DARK, from the Dec 25 audit) | See-through in dark mode, faint over the band photo | Solid in dark as in light; same size and place |

Every other screen the walk reached already had the app's standard × (40 px, with a tap area that reaches past it),
top right, and Back closed it.

## Root cause of the swipe that closed the app

The old Back trap pushed three copies of the page into the browser history at start-up, and pushed one more from
inside every Back. Chrome on Android skips history entries a page adds without a tap (its "history manipulation
intervention": when `pushState` runs without user activation, the entry being left is marked skippable). None of those
pushes came from a tap, so each Back used up one more entry; by the 2nd or 3rd swipe in a row Chrome went past all of
them and left the app. On Create another band, Back itself did nothing (that screen wasn't on the trap's list), so the
bandleader swiped again, and again. Chrome also put the scroll back on each same-page Back (`scrollRestoration`
"auto"), which made the page jump under the sheet: the glitch he saw.

## The fix (one shared model, `js/oot-back.js`)

- One history entry per open screen, added at the tap that opened it, so Chrome keeps it; one guard entry under them.
  Each Back closes exactly one layer. A screen closed with its own × gives its entry back. A Back never adds an entry
  unless a screen is still open with none left for it. Scroll restoration is manual.
- One rule finds what's open: the named sheets, menus and dialogs the app already knew, plus any screen laid over the
  app (a fixed layer covering 30% of the screen or more, or marked modal). Nothing to keep in sync by hand.
- Return to where you came from: a row tapped in a ⋮ menu, Find anything, or Help's search remembers where it was.
  When the screen it opened is closed (×, Cancel, Back, a tap outside, Escape), that place comes back, still open and
  scrolled where it was. Not when the row went somewhere instead (a tab, another band), opened nothing, or the job
  finished (Save, Send, Share). A tap on the tab bar starts fresh.
- Stage mode (handled separately, STAGE-GIG-FIXES) uses the same history and is the one exception to the return: it
  closes onto the setlist it played.
- The onboarding screens a signed-in person can reach (Create another band, Switch band, the 3-band notice) get the
  app's standard × (`_ootCloseBtn`), top right; a screen reached from another gets ‹ Back top left.

## The standard

- Full page or dialog: the app's standard × top right (40 px, tap area 44 px or more, readable in dark and light).
  A screen pushed from another may use ‹ Back top left instead. Never neither.
- Bottom sheet: grab or tap outside, plus its × when tall (the existing `.songs-sheet-x`).
- One layer per Back; never leave the app while a layer is open. From a tab root, Back goes to Home first.
- Closing returns to exactly where the screen was opened from.

## Proposals that need a yes

None needed for what shipped: every change is inside the asked area (ways out of screens). The new × is the app's
existing close button; the ‹ Back on onboarding screens uses the onboarding's own link colours (light blue on dark,
navy on light).

For a yes, not built: Create another band and Switch band keep their old text link at the bottom ("Back to my band",
"Back") under the new ×. Two ways out of one screen is a duplicate he may not want; we kept the link because it is
where people already look and it says where it goes. If he agrees, drop the bottom link and keep the ×.
**Decided Dec 25 (lead session, overnight, under the bandleader's delegation): dropped; the × stays (ONB-BACK-TWICE).**

## Adjacent gaps found (logged in CHECKLIST)

- CLOSE-BACK-PAYTERMS: Gig page → + Add payment terms, then Back with nothing typed, asks "Discard changes?".

## The walk, screen by screen

Generated from `samples/close-back/walk-before.json` and `walk-after.json` by
`workspace-proof/samples-tools/closeback-audit.mjs`. "closed it; back on the menu" means one Back closed exactly that
screen and the ⋮ menu it came from was back, scrolled where it was. History is the browser's history length while the
screen is open and after one Back (it never shrinks below the app's own entries, so the app is never left).

| Who | Opened from | Screen | Kind | Close control before | Close control now | Back before | Back now | History (open → after Back) |
|---|---|---|---|---|---|---|---|---|
| owner | home ⋮ | Create another band | full page | **none** | standard ×, right top, 40×40 |  |  | 11 |
| owner | home ⋮ | Switch band | full page | (not walked) | standard ×, right top, 40×40 |  |  | 12 |
| owner | Switch band | + Create another band | full page | (not walked) | standard ×, right top, 40×40 |  | also has the × top right | 13 |
| owner | home ⋮ | Help & tutorials | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 12 → 12 |
| owner | home ⋮ | What’s new | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | nothing happened | closed it; back on the menu | 12 → 12 |
| owner | home ⋮ | Announcements | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 12 → 12 |
| owner | home ⋮ | Band activity | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 12 → 12 |
| owner | home ⋮ | Change logo | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 12 → 12 |
| owner | home ⋮ | Change band photo | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 12 → 12 |
| owner | home ⋮ | Add social links | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 12 → 12 |
| owner | home ⋮ | My notifications | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 12 → 12 |
| owner | home ⋮ | Display mode | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 12 → 12 |
| owner | home ⋮ | Arrange tabs | sheet (tall) | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 12 → 12 |
| owner | home ⋮ | Privacy & data | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 12 → 12 |
| owner | home ⋮ | App version & updates | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | nothing happened | closed it; back on the menu | 12 → 12 |
| owner | home ⋮ | About the beta | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | nothing happened | closed it; back on the menu | 12 → 12 |
| owner | home ⋮ | Send feedback | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 12 → 12 |
| owner | cal ⋮ | New rehearsal proposal | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to cal | closed it; back on the menu | 13 → 13 |
| owner | cal ⋮ | Rehearsal proposals | no screen | **none** | — | does its job in place | does its job in place | 13 |
| owner | cal ⋮ | Gig offer | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to cal | closed it; back on the menu | 14 → 14 |
| owner | cal ⋮ | Share band schedule | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to cal | closed it; back on the menu | 14 → 14 |
| owner | cal ⋮ | Lessons for this tab | full page | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to cal | closed it; back on the menu | 14 → 14 |
| owner | cal ⋮ | Send feedback | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to cal | closed it; back on the menu | 14 → 14 |
| owner | songs ⋮ | Add new song | sheet (tall) | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to songs | closed it; back on the menu | 13 → 13 |
| owner | songs ⋮ | Import or paste songs | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | nothing happened | closed it; back on the menu | 13 → 13 |
| owner | songs ⋮ | Import lyrics files | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to songs | closed it; back on the menu | 13 → 13 |
| owner | songs ⋮ | Suggest a song | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to songs | closed it; back on the menu | 13 → 13 |
| owner | songs ⋮ | Song suggestions | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to songs | closed it; back on the menu | 13 → 13 |
| owner | songs ⋮ | Find missing details | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to songs | closed it; back on the menu | 13 → 13 |
| owner | songs ⋮ | Share library | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to songs | closed it; back on the menu | 13 → 13 |
| owner | songs ⋮ | Lessons for this tab | full page | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to songs | closed it; back on the menu | 13 → 13 |
| owner | songs ⋮ | Send feedback | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to songs | closed it; back on the menu | 13 → 13 |
| owner | sets ⋮ | Add setlist | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to sets | closed it; back on the menu | 13 → 13 |
| owner | sets ⋮ | Share all setlists | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to sets | closed it; back on the menu | 13 → 13 |
| owner | sets ⋮ | Who can change setlists | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to sets | closed it; back on the menu | 13 → 13 |
| owner | sets ⋮ | Lessons for this tab | full page | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to sets | closed it; back on the menu | 13 → 13 |
| owner | sets ⋮ | Send feedback | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to sets | closed it; back on the menu | 13 → 13 |
| owner | chat ⋮ | Search chats | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to chat | closed it; back on the menu | 13 → 13 |
| owner | chat ⋮ | Shared items | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to chat | closed it; back on the menu | 13 → 13 |
| owner | chat ⋮ | Lessons for this tab | full page | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to chat | closed it; back on the menu | 13 → 13 |
| owner | chat ⋮ | Send feedback | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to chat | closed it; back on the menu | 13 → 13 |
| owner | band ⋮ | Invite a musician | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to band | closed it; back on the menu | 14 → 13 |
| owner | band ⋮ | Share contacts | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to band | closed it; back on the menu | 13 → 13 |
| owner | band ⋮ | My profile photo | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to band | closed it; back on the menu | 13 → 13 |
| owner | band ⋮ | How to pay me | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to band | closed it; back on the menu | 13 → 13 |
| owner | band ⋮ | Roles | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to band | closed it; back on the menu | 13 → 13 |
| owner | band ⋮ | Who can change setlists | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to band | closed it; back on the menu | 13 → 13 |
| owner | band ⋮ | Who sees the band’s money | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to band | closed it; back on the menu | 13 → 13 |
| owner | band ⋮ | Band name | dialog | Cancel, left lower, 161×48 | Cancel, left lower, 161×48 | went to band | closed it; back on the menu | 13 → 13 |
| owner | band ⋮ | Band photo | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to band | closed it; back on the menu | 13 → 13 |
| owner | band ⋮ | Band logo | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to band | closed it; back on the menu | 13 → 13 |
| owner | band ⋮ | Lessons for this tab | full page | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to band | closed it; back on the menu | 13 → 13 |
| owner | band ⋮ | Send feedback | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to band | closed it; back on the menu | 13 → 13 |
| owner | pay ⋮ | Pay report | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to pay | closed it; back on the menu | 13 → 13 |
| owner | pay ⋮ | My reimbursement requests | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to pay | closed it; back on the menu | 13 → 13 |
| owner | pay ⋮ | How to pay me | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to pay | closed it; back on the menu | 13 → 13 |
| owner | pay ⋮ | Past gigs | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to pay | closed it; back on the menu | 13 → 13 |
| owner | pay ⋮ | Record reimbursement | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to pay | closed it; back on the menu | 13 → 13 |
| owner | pay ⋮ | Who sees the band’s money | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to pay | closed it; back on the menu | 13 → 13 |
| owner | pay ⋮ | Share Pay log | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to pay | closed it; back on the menu | 13 → 13 |
| owner | pay ⋮ | Lessons for this tab | full page | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to pay | closed it; back on the menu | 13 → 13 |
| owner | pay ⋮ | Send feedback | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to pay | closed it; back on the menu | 13 → 13 |
| owner | Home card | Gig details (Home’s gold pill) | full page | standard ×, right top, 40×40 | standard ×, right top, 40×40 | closed it | closed it | 13 → 13 |
| owner | Calendar | A day’s events (day panel) | panel | standard ×, right top, 40×40 | standard ×, right top, 40×40 | closed it | closed it | 13 → 13 |
| owner | Songs list | Song details | sheet (tall) | standard ×, right top, 40×40 | standard ×, right top, 40×40 | closed it | closed it | 13 → 13 |
| owner | A setlist card | The setlist’s ⋮ menu | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | closed it | closed it | 13 → 13 |
| owner | Chat list | Band chat thread | full page | ‹ Back, left top, 72×33 | ‹ Back, left top, 72×33 | closed it | closed it | 13 → 13 |
| owner | Mates list | A mate’s ⋮ options | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | closed it | closed it | 13 → 13 |
| owner | Pay | Pay log | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | closed it | closed it | 13 → 13 |
| owner | Help | A lesson (player) | full page | standard ×, right top, 40×40 | standard ×, right top, 40×40 | closed the lesson; back on Help | closed the lesson; back on Help | 13 → 13 |
| owner | Home ⋮ | Send feedback | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | closed it | closed it; back on #home-menu-popup | 12 → 12 |
| owner | Song details | Song options | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | closed it; back on Song details | closed it; back on Song details | 14 → 14 |
| owner | Song details | Add to setlist | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | closed it; back on Song details | closed it; back on Song details | 14 → 14 |
| owner | Song details | Add to rehearsal | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | closed it; back on Song details | closed it; back on Song details | 14 → 14 |
| owner | Song details | 📄 Import a ChordPro file (Songbook and other chord apps) | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | closed it; back on Song details | closed it; back on Song details | 14 → 14 |
| owner | Song details | BAND | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | closed it; back on Song details | closed it; back on Song details | 14 → 14 |
| owner | Gig page | Gig options | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | closed it; back on Gig page | closed it; back on Gig page | 13 → 13 |
| owner | Gig page | + Add payment terms | full page | standard ×, right top, 40×40 | standard ×, right top, 40×40 | asked to discard changes, then closed | asked to discard changes, then closed | 13 → 14 |
| owner | Gig details | Gig options | sheet (tall) | standard ×, right top, 40×40 | standard ×, right top, 40×40 | closed it; back on Gig details | closed it; back on Gig details | 15 → 15 |
| owner | Gig details | Make a flyer for this gig | full page | × (other), right top, 44×44 | × (other), right top, 44×44 | closed it; back on Gig details | closed it; back on Gig details | 15 → 15 |
| owner | Gig details | ♫SetlistAdd setlist | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | closed it; back on Gig details | closed it; back on Gig details | 15 → 15 |
| member | home ⋮ | Help & tutorials | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 5 → 5 |
| member | home ⋮ | What’s new | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | nothing happened | closed it; back on the menu | 5 → 5 |
| member | home ⋮ | Announcements | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 5 → 5 |
| member | home ⋮ | Band activity | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 5 → 5 |
| member | home ⋮ | My notifications | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 5 → 5 |
| member | home ⋮ | Display mode | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 5 → 5 |
| member | home ⋮ | Arrange tabs | sheet (tall) | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 5 → 5 |
| member | home ⋮ | Privacy & data | sheet (tall) | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 5 → 5 |
| member | home ⋮ | App version & updates | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | nothing happened | closed it; back on the menu | 5 → 5 |
| member | home ⋮ | Send feedback | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to home | closed it; back on the menu | 5 → 5 |
| member | cal ⋮ | New rehearsal proposal | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to cal | closed it; back on the menu | 6 → 6 |
| member | cal ⋮ | Rehearsal proposals | no screen | **none** | — | does its job in place | does its job in place | 6 |
| member | cal ⋮ | Share band schedule | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to cal | closed it; back on the menu | 7 → 7 |
| member | cal ⋮ | Lessons for this tab | full page | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to cal | closed it; back on the menu | 7 → 7 |
| member | cal ⋮ | Send feedback | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to cal | closed it; back on the menu | 7 → 7 |
| member | songs ⋮ | Add new song | sheet (tall) | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to songs | closed it; back on the menu | 6 → 6 |
| member | songs ⋮ | Import or paste songs | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | nothing happened | closed it; back on the menu | 6 → 6 |
| member | songs ⋮ | Import lyrics files | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to songs | closed it; back on the menu | 6 → 6 |
| member | songs ⋮ | Suggest a song | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to songs | closed it; back on the menu | 6 → 6 |
| member | songs ⋮ | Song suggestions | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to songs | closed it; back on the menu | 6 → 6 |
| member | songs ⋮ | Find missing details | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to songs | closed it; back on the menu | 6 → 6 |
| member | songs ⋮ | Share library | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to songs | closed it; back on the menu | 6 → 6 |
| member | songs ⋮ | Lessons for this tab | full page | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to songs | closed it; back on the menu | 6 → 6 |
| member | songs ⋮ | Send feedback | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to songs | closed it; back on the menu | 6 → 6 |
| member | sets ⋮ | Share all setlists | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to sets | closed it; back on the menu | 6 → 6 |
| member | sets ⋮ | Lessons for this tab | full page | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to sets | closed it; back on the menu | 6 → 6 |
| member | sets ⋮ | Send feedback | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to sets | closed it; back on the menu | 6 → 6 |
| member | chat ⋮ | Search chats | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to chat | closed it; back on the menu | 6 → 6 |
| member | chat ⋮ | Shared items | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to chat | closed it; back on the menu | 6 → 6 |
| member | chat ⋮ | Lessons for this tab | full page | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to chat | closed it; back on the menu | 6 → 6 |
| member | chat ⋮ | Send feedback | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to chat | closed it; back on the menu | 6 → 6 |
| member | band ⋮ | Share contacts | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to band | closed it; back on the menu | 6 → 6 |
| member | band ⋮ | My profile photo | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to band | closed it; back on the menu | 6 → 6 |
| member | band ⋮ | How to pay me | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to band | closed it; back on the menu | 6 → 6 |
| member | band ⋮ | Lessons for this tab | full page | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to band | closed it; back on the menu | 6 → 6 |
| member | band ⋮ | Send feedback | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to band | closed it; back on the menu | 6 → 6 |
| member | pay ⋮ | My pay report | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to pay | closed it; back on the menu | 6 → 6 |
| member | pay ⋮ | My reimbursement requests | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to pay | closed it; back on the menu | 6 → 6 |
| member | pay ⋮ | How to pay me | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to pay | closed it; back on the menu | 6 → 6 |
| member | pay ⋮ | Past gigs | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to pay | closed it; back on the menu | 6 → 6 |
| member | pay ⋮ | Share Pay log | dialog | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to pay | closed it; back on the menu | 6 → 6 |
| member | pay ⋮ | Lessons for this tab | full page | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to pay | closed it; back on the menu | 6 → 6 |
| member | pay ⋮ | Send feedback | bottom sheet | standard ×, right top, 40×40 | standard ×, right top, 40×40 | went to pay | closed it; back on the menu | 6 → 6 |
| owner | Find anything | Take me there (alerts → My notifications) | dialog | (not walked) | standard ×, right top, 40×40 |  | closed it; back on Find (same words, same scroll) |  |
| owner | Help search | Take me there (alerts → My notifications) | dialog | (not walked) | standard ×, right top, 40×40 |  | closed it; back on Help (same words) |  |
| new | Welcome | Create your account | full page | **none** | ‹ Back, left top, 69×44 |  |  | 4 |

