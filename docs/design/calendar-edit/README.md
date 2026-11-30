# Calendar event editing: design review (2026-11-30)

**Mockups** (Galaxy width, 412 CSS px; app colours; November Party and a rehearsal on Tue, Dec 1):
- [all-four.png](all-four.png): side by side
- one per phone at Galaxy scale: [optA-galaxy.png](optA-galaxy.png), [optB-galaxy.png](optB-galaxy.png), [optDelete-galaxy.png](optDelete-galaxy.png), [optMusician-galaxy.png](optMusician-galaxy.png)
- source: [mockups.html](mockups.html)

These are mockups, not the app. Nothing is implemented until Rich picks a layout.

## What's the same in both

- **Header:** EVENT DETAILS · TUE, DECEMBER 1, then **+ Add event** (it adds to that day), then ✕.
- **Each event's own card:**
  - a GIG / REHEARSAL label above the title
  - its place
  - its times in a musician's order: **Load-in 5:30 PM · Sound check 6:45 PM · Show 8:00 PM**. Today's drawer reads "Set · Load-in · Sound check".
- **Gig actions stay with the gig:** **Make flyer**, and **Add setlist**, which becomes **View setlist · 18** once one is linked.
- **Delete** is in the event's ⋮ and asks first, naming the event and date: "Delete November Party? Tue, December 1 · Fictional Ballroom…". It points to **Cancel gig** when the point is to tell the band it's off.

## Option A — visible Edit
- **✎ Edit gig** / **✎ Edit rehearsal** beside each title: one tap.
- ⋮ holds the rest: Share details, Send a gig change, Cancel gig, Delete.

## Option B — Edit first in ⋮
- The card is quieter. **✎ Edit gig** is the first, highlighted line in ⋮: two taps.
- The mockup shows the menu open.

## What an ordinary musician sees (either option)
- No Edit and no Delete.
- ⋮ keeps what helps them play: Share gig details, Add to my phone's calendar, I can't make it…
- **View setlist** stays; Make flyer is the leader's.
- **+ Add event** stays: a musician can add a rehearsal idea or mark themselves unavailable.
- **Gap found:** today's rules let any member edit any event, gigs included. Hiding Edit isn't enough, so the rules would change with the implementation (gigs: owners and admins only).

## Recommendation: Option A
- **Rich edits often** (load-in times, moving a date). A labelled button is found at a glance on a phone, and a hidden one has to be learned.
- **There's room:** the drawer has space for it with the label moved above the title (no truncation at 412 px).
- **The ⋮ stays for rarer actions,** so Delete is never next to the thumb by accident.

## What the implementation must prove (after the choice)
**Opening Edit:** the existing details are filled in: date, title, venue, times, notes, and the rehearsal's agenda.

**Moving a date:**
- **Same record:** the event keeps its ID, so the setlist link, flyer, gig changes and notices still point at it.
- **Calendar:** it leaves the old day and shows **once** on the new day.
- **Home:** the countdown or the rehearsal pill updates.

**Rehearsals: both kinds.**
- One booked directly.
- One confirmed from a proposal: a linked rehearsal keeps its proposal link, and is cancelled rather than deleted.

**Walkthrough** with fictional events, through the screens, including a bandmate's phone seeing the move.
