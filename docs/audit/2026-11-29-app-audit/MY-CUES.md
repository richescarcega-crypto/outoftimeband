# My cues: private notes on shared lyrics (request 560) and chords (555)

Status: design, Dec 31 2026. Not built, not live. Two experts worked separately and reached the same model.

**Model.** The band shares one set of words, chords, scroll timing and deliberate band notes. Each person has a private
layer: cues on lines, and whether chords show (off to start). Bandmates' phones never receive another person's layer,
leaders' included. Promise "bandmates never receive them", not "nobody can": whoever runs the database could.
Full private copies were rejected: every correction and the scroll timing would drift apart.

**Records.** `members/{me}/lyricLayers/{songId}`: cues saved one by one (two devices never overwrite each other), each with
its line's words, neighbours, part and which repeat; plus a display setting per person. `songNotes` (plain text) stays.
Shared lyrics gain an id per line and a revision that every save raises, so an outdated phone can't bring removed notes
back or strip the ids. New permissions: separate approval at publish.

**Import.** A review before saving, asked once per kind of mark ("HH: 14 times in 9 songs. My cue, chord, words or band
note?") and remembered. The last page shows "Everyone sees" beside "Only you see". Default for notes: only me.
`{c: HH}` and `[RD]` (not a real chord): suggest a cue. HH in a lyric line: ask, never remove silently. `[C]` and `[D]`
stay chords unless changed. Clean the stored chord line too: it keeps the raw `[RD]`. A song that already has words:
"Keep the band's words, add my cues", differences shown. A replacing import must stop wiping others' chords, notes, timing.

**Adding a cue.** In the song's lyrics view (not while a song runs, where a tap already means "I'm on this line"): press a
line, then HH, RD, CR, STOP, FILL or own words; this chorus or every chorus.

**When words change.** Match by line id, then exact words and neighbours, then a close match. Unsure: "Cues to place",
never deleted or guessed. Cues never add a scroll step. Timing survives when the line order is unchanged.

**On stage.** Short cues are solid bright tags left of the line, bright before the line is reached; a wider side margin on
tablets. Long ones sit above the line. Chords sit above their syllable in another colour and wrap with the words.

**Notes already imported.** The app can't know who wrote them. Each person marks Mine, Band or Not sure. "Mine" copies to
the private layer and leaves the shared record in one step: both happen or neither. Unclaimed notes stay until a leader
puts them away, with undo. Subs can copy, not remove. Back up first. Bandmates may already have seen old notes.

**Also.** Subs get their own cues and chords on/off. Saved for no signal along with the setlist. Leaving offers a download;
deleting an account must erase layers, and private notes in bands already left (a gap today).

**Safe order.** 1 permissions, tested with two members, a sub and an outdated phone. 2 private cues, safe import and chords
on/off. 3 line ids. 4 sorting old notes. **Later:** changing the key, a singer's own line, sharing cues, other arrangements.

**Biggest risks.** A private note published by mistake; a cue on the wrong repeat mid-song; cleanup or an old phone losing or
restoring notes.

## How the bandleader types notes (Dec 31 UTC), and what the import does today

"Comments, scroll pauses, bolded type and other personal notes… usually bracketed in { }. I put them in a line of lyrics between
words or on a separate line by itself. The note appears without the { } in the place I put it." So a cue's **place between two words**
matters: it must show there, not only as a tag beside the line. Checked with an invented song in js/oot-chordpro.js:

| Typed | Today |
|---|---|
| `{c: HH}` on its own line | a note, shown to the whole band |
| `{c: HH}`, `{ci: …}` or `{HH}` between words | **stays in the words with its { }, shown to the whole band** (MIDLINE-BRACES, live) |
| `{HH}` on its own line | dropped as an unknown instruction |
| `{pause: 10}` on its own line | dropped; between words it stays in the words with its { } |
| bold and highlight | kept, for the whole line rather than the words marked |

**So the import must:** read every { } wherever it stands; keep a note's place between words; suggest any short unknown one as a cue, never
drop it; say what it skipped. Bold on part of a line should stay on that part. **Scroll pauses are not needed
(decided Dec 31 UTC: "we don't need scroll pauses with gigline"):** `{pause: x}` is taken out wherever it stands, never shown and never
offered as a cue; the review's skipped list may count them. Whether bold is shared or personal: ask in the import review, like the notes.
**Songs already imported** hold these in the shared words, { } and all, so they can be found reliably and offered under "Which are yours?".

## What the drawings settled (Dec 31)

Drawn over the app's own Gig mode and sheets with an invented song, phone and tablet; nothing built.

- **In its place, pink, no edge tag.** A solid pink tag between the words, without { }. Gold, blue, light blue and green already mean something in Gig mode. Bright on lines still to come, dimmed once sung. A tag at the left edge as well said everything twice, cut off STOP and FILL on a phone and pushed 3 of 10 lines onto another row.
- **On its own line** a cue sits above the next lyric line and is never a scroll step.
- **With chords on,** the cue is in the row of words and chords stay above their syllables; a chord typed right after a cue stays with the next word.
- **Wrapping.** A cue is tied to the word after it (at a line's end, the word before). A chord is tied to its word.
- **Room.** At the moment drawn: a tablet upright shows 3 whole lines ahead with chords and 4 without, sideways 3 and 5; the phone showed 5 either way. Chords stay off to start.
- **Import check:** one page across the full width with a switch, What you see / What the band sees. Two columns broke nearly every line, on a tablet's sheet too.
- **Adding a cue:** a "My cues" row in the song's ⋮ menu; press a line, tap the word it goes before (or Whole line), pick the cue, then Only this chorus or All choruses. Neither is picked in advance, and Done waits for the choice: a cue on the wrong repeat is one of the biggest risks.
- **Which are yours?** asks once per mark, as the import does, not once per note.
- **Buttons in a row line up.** In every sheet drawn, the outlined button (Cancel, Back, Change) sits a few pixels higher than the gold one beside it. Line them up in the build, same top and same height.

**Read in the code, for the build:** anything in [ ] is stored as a chord today; `isChord()` already knows [RD] and [HH] aren't. A line's chords are kept as a second copy of the whole line, so cleaning cues or {pause: x} must clean both copies. A chord line inside a part that also has words is lost by the import today. `L.carry()` already matches unchanged lines after an edit.

**Open:** is bold the bandleader's own, or the band's? Drawn as "Only me".
