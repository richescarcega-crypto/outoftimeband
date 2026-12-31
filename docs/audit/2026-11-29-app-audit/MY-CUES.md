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
