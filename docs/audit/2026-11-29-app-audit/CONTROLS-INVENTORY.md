# Controls inventory: one gig, both roles (2026-11-30, branch `claude/peaceful-maxwell-hw7kjr`)

Galaxy width (412 × 770, Chrome's bar showing). **Leader** = owner or admin; **Musician** = member.

**Belongs to** says what each control changes:
- **Date**: the day itself (add another event on it).
- **Event**: this one gig or rehearsal.
- **Band**: everything the band shares.

| Where | Control | Leader | Musician | Belongs to | Notes |
|---|---|---|---|---|---|
| Home · Next Gig | tap the card → that day's details | ✓ | ✓ | event | |
| Home · Tonight | **Open show** | ✓ | ✓ | event | |
| Show view | **✎ Edit gig** beside the title | ✓ | — | event | The editor opens above the show. × or Back returns to the show. |
| Show view | Directions | ✓ | ✓ | event | Times read in playing order: Load-in · Sound check · Show. |
| Calendar header pill | → the next gig's day | ✓ | ✓ | event | |
| Calendar day drawer header | **+ Add event** | ✓ | Propose rehearsal | date | |
| Drawer card | **✎ Edit gig / ✎ Edit rehearsal** | ✓ | — | event | frequent: a visible label |
| Drawer card | MAKE FLYER / linked setlist pill | ✓ | setlist only | event | |
| Drawer card | **⚠ Flyer still shows the old date — Update flyer** | ✓ | — | event | only while the saved flyer is out of date |
| Drawer card ⋮ | ↗ Share details | ✓ | ✓ | event | |
| Drawer card ⋮ | ⇄ Send a gig change… | ✓ | — | event | Overlaps **✎ Edit gig** plus the review sheet (finding GF-6). |
| Drawer card ⋮ | ⊘ Cancel gig… | ✓ | — | event | destructive: named confirmation, and the band is told |
| Drawer card ⋮ | 🗑 Delete gig… | ✓ | — | event | destructive: names the gig and date; points to Cancel |
| Gig details | **✎ Edit gig** in the title area | ✓ | — | event | Cancel keeps the original values and goes back to the details. |
| Gig details | ⋮ options | ✓ | hidden | event | |
| Gig details | change box: Got it | — | ✓ | event | |
| Gig details | change box: who acknowledged | ✓ | — | event | |
| Rehearsal details | **✎ Edit rehearsal** | ✓ | — | event | including rehearsals confirmed from a proposal |
| Edit sheet → Save | **Review: Save and tell N / Save without telling anyone** | ✓ | — | event | |
| Home ⋮ | Switch band, settings | ✓ | ✓ | band | |
| Home ⋮ | Change logo, Change band photo | ✓ | hidden | band | moved from the pills on Home, Dec 9 (HOME-EDIT-MENU) |
| Home logo / photo (empty) | + Add your logo / Add a band photo | ✓ | plain note | band | HOME-EDIT-MENU |

## Cases checked
- **Long gig name:** "The Extremely Long Harbor Lights Supper Club New Year's Warm-Up Night". The title wraps beside **✎ Edit gig**; the button doesn't shrink below its label (CE1 and HT screens).
- **Two events on one day:** each card carries its own Edit and ⋮. The flyer line attaches to the right card.
- **Light and dark themes:** the review sheet and the flyer line use the app's sheet colours in both.
- **Galaxy width with Chrome's bar:** every screenshot in `samples/gigflow/` is taken at 412 × 770.
