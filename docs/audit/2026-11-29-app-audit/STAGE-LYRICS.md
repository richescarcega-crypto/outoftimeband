# Stage lyrics, phase 1 (approved Dec 24): what was built, and the rule that needs Rich's yes

The plan is in [STAGE-LYRICS-DESIGN.md](STAGE-LYRICS-DESIGN.md). This page covers what phase 1 does, how it is
proven, and the one database rule that has to be published before it works for real bands. **Nothing is deployed.**
The rule is in the emulator rules and the generated production rules file only.

## What a musician sees

The design is phone first and grows with the screen (fluid sizes) to an 820 x 1180 or 1180 x 820 tablet. There are
no tablet-only layouts. Everything works by hand, and a stomp box or page-turner pedal does the same jobs. No feature
needs a pedal.

### Song details: lyrics and timing
- **Add lyrics for Stage mode** is a dashed card on any song, shown to whoever can edit songs. Subs and guests see
  nothing on a song with no lyrics.
- **Paste the words:**
  - Blank lines split the words into parts.
  - `[Chorus]`, `Verse 2:` and `Chorus x2` are read as labels.
  - A chorus sung twice with no label is named Chorus. The other blocks become Verse 1, Verse 2 and so on.
  - Pasted website junk ("You might also like", "Embed", contributors) is dropped.
- **Editing:**
  - "Chorus is marked x2" offers **Write it out** or **Sing it once**.
  - **+ Solo or instrumental** adds a part with no words.
  - Each part's label can be renamed in the preview.
  - **Preview in Stage mode** shows the song as it will look.
- **Saving:** Save is dimmed until something changes. The card then shows the parts, the line count and
  "Edited by …". Every bandmate sees the same words.
- **Privacy:** a note in the editor says the lyrics stay private to the band. They are never in public shares,
  notifications, the share-setlist text or the feedback form, and the words go in as plain text only.
- **Set the timing** (a full-screen tap-along):
  1. Play the song's saved YouTube recording in the app's own player, or tap along live at rehearsal.
  2. Tap **♩ Song starts** on beat 1.
  3. Tap **Next line ›** as each line starts. The pedal, Space or the arrow keys work too.
- **Fixing the timing:**
  - Tap a line to re-tap from it (the recording plays from just before it).
  - Nudge any line, or the first downbeat, by ±0.25 s.
  - **Check it** lights the lines with the song.
  - Correct the BPM; it is saved as the song's BPM.
  - Set the count-in: 1 or 2 bars in the song's meter (seconds, 0–15, for a song with no BPM), how a compound meter
    counts, and this song's get-ready bars.
  - The map is kept in beats from the song's start, so it follows tonight's BPM.

### Stage mode: the simpler stage screen (Rich and the design team, Dec 24)
Rich: "i need lyrics and click cue"; "don't need time, key, etc... unless the design team thinks there's real value";
"best to show more lyrics per square inch of screen". The three designers' reviews and mockups are compared in the
session notes; the build follows designer C (accessibility and mis-touch safety) with the bandleader's fixed
requirements. The rule: **while a song plays, nothing on the screen can end, skip or change the song.**

His routine: next song → Start (the click starts) → get ready → a cue bar → he counts the band in → the song. Every
step after Start runs on the song's own click (its BPM and time signature), so a fast song moves through them faster
and a slow song slower.

- **Ready (before Start):**
  - Top bar: ✕, the title with "Song 1 of 5" under it, the click's two boxes (when the click is Visual or Both) and
    ⋮ for Stage settings. A−/A+ are gone: pinch, or Stage settings.
  - A big gold **▶ Start** with one line under it: "or stomp · click 1 bar · **READY SET 3 4** · **1 2 3 4**".
  - The first lines waiting, the first in white, its part name (VERSE 1) above it.
  - At the bottom: **‹ Back** and **Next song ›** with the next song's name inside the button (no "Next:" footer).
  - Only here: the band note, my cue, the no-tempo line with Tap tempo for tonight, and the song's key, BPM and time
    if Stage settings → Show song info is on (off by default; the designers saw some value for other musicians, so
    it's a choice, not on by default).
- **Start** (the button, or the pedal on release; Rich Dec 24: "tapping start should start the click... for a beat of
  4 or whatever the Time is for that song... then, the audio cue, then the count in"):
  1. **The click starts at once**, seen, heard or both (Stage settings → Click).
  2. **Get ready: 1 bar of the click** in the song's time: 4 clicks in 4/4, 3 in 3/4, 2 big pulses in 6/8. Stage
     settings can choose None or 1–4 bars; a song can set its own in Set the timing. With no BPM: 2 seconds. A gold
     ring shows the beat beside a bold **GET READY**.
  3. **The cue bar** on the beat: READY · SET · 3 · 4 (3/4: READY · SET · 3; 2/4: READY · SET). READY and SET in white,
     the numbers in gold, the heaviest type on the screen, each popping in on its click. No labels.
  4. **The count-in he says to the band:** big gold 1 · 2 · 3 · 4 (1 bar, or 2 per song). One row under it shows the
     whole routine (READY SET 3 4 | 1 2 3 4), done words dim, the word on now lit.
     - 6/8, 9/8 and 12/8 count the big pulse by default; a song can count every eighth. Odd meters count every beat.
  5. **Play** on the song's beat 1; the lyrics clock starts there.
  - **Heard as well as seen:** with the click on Audio or Both, the cue and count are spoken on their beats ("ready",
    "set", "three", "four", then "one" … "four"), booked on the Web Audio clock like the clicks, so they're on the
    beat to the sample and work with no signal. With the click on Visual or Off the words are on screen only.
  - **A false start:** the back pedal or the small **Cancel** goes back to Ready (the click stops). A forward press
    while getting ready skips to the cue bar.
  - With no BPM there's no cue bar: the get-ready time, then a countdown in seconds ("Starts in 3").
- **Playing: only the words and the click.**
  - Top bar: the title, small and dim, and the two boxes. No part chips, line buttons, Click button, gear, A−/A+,
    "Following" label, BPM label, screen note or footer.
  - The gold current line about a third down at most, the last 2 sung lines faded above it (3 on a tall tablet), and as
    many next lines as fit below. Dense by default: the next lines are the old next-line size (24 px on a phone, never
    under 13 px), the gold line a fifth larger, tighter spacing.
  - Part names (CHORUS, VERSE 2) are small labels in the lyrics, gold for the part being sung.
  - On a tablet on its side the words sit in a centred column about 34 characters wide.
  - "Drag to look · tap your line to catch up", faint at the bottom, on the first song of the night only.
  - **Guessing** (3 lines with no correction): a dashed gold outline with "Tap your line" under the words.
- **Catching up, with no buttons:**
  - **Tap the line you're on:** it becomes the current line and teaches tonight's tempo (within 0.75–1.33 of the map;
    jumps, going back and long stops never teach it). A tap is under 10 px of movement and under 300 ms.
  - **A line already sung needs a 0.3 s press**, so a brush never jumps back a verse.
  - **Drag to look:** dragging never changes the line; the view glides back to it 3 s after you let go.
  - **A quick sideways swipe** moves one line.
  - **Repeats:** drag to the earlier part and tap its first line, or hold the pedal (below).
- **Ending:** the song ends by itself after its last line (with timing, after that line's length; with no timing, a
  press or swipe past it). To stop early: **hold ✕ for 1 second** ("Stop this song?"; a tap says "Hold ✕ to stop
  this song"), hold the back pedal at the start of the song, or the End key. Escape mid-song never closes.
- **Done:** "Song done", **↺ Start again**, and Next song › with its name. The click stops with the song.
- **Pinch to resize** (Rich Dec 24), at Ready and while playing: two fingers only, so it's never a tap or a drag and
  never moves the line. "Text 120%" shows while pinching (55%–200%; the next lines never under 13 px). Then a pill for
  5 s: **Keep this size: All songs · This song only**. All songs is this device's size (Stage settings → Text size);
  This song only keeps a size for that song on this device; no choice keeps it for that song tonight. While a song
  plays, the pill waits until the song is done. Stage settings → **Reset song sizes** clears the song sizes. All on
  this device (localStorage), never in the band's data.
- **Songs without lyrics:** Stage mode's song card as before (title, facts, notes, Next: footer, Back / Next ›), with
  ♩ Click and the boxes when the song has a BPM.

#### Stage settings (one screen, set once per device)
From Stage mode's ⋮ at Ready (never mid-song), the setlist's ⋮ → **Stage settings**, and the gig's show view
("Ready for the gig") → **⚙ Stage settings**. Always dark. All on this device only.
- **Click:** Visual / Audio / Both / Off (Visual by default), volume (85% by default, shown for Audio and Both),
  accent the first beat.
- **Time to get ready after Start:** None, 1 bar (default) to 4 bars.
- **Text size** (A− / 100% / A+) with a live preview of a gold line and a next line, and **Reset song sizes (n)**.
- **Pedal buttons:** one pedal works with no setup. A stomp box with more buttons (Rich has a 5–6 button one) teaches
  each job its button: tap **Set**, press the button. Jobs: Start / next line, Back a line (optional), Next song
  (optional, only between songs), Next part (optional, only in a song). A learned button wins; the usual keys keep
  their jobs unless a learned button took them; any other key does nothing. A test line says what each button does.
- **Screen:** Keep the screen awake in Stage mode (on), and whether this device can ("The screen may sleep: set it to
  stay on for the show." where it can't).
- **On the stage screen:** Show song info (key, tempo, time) at Ready (off), Show line buttons (‹ Line, Line ›,
  Part ») while a song plays (off; for people who want big buttons).

#### The pedal (approved by Rich, Dec 24)
| State | Forward (press) | Forward (hold 0.6 s) | Back (press) | Back (hold 0.6 s) | Swipe | Touch |
|---|---|---|---|---|---|---|
| Ready | Start (on release) | Next song | Previous song | – | Changes song | ▶ Start; ‹ Back / Next song › |
| Get ready | Go now (to the cue bar) | – | Cancel | – | – | Cancel |
| Cue bar, count-in | – | – | Cancel | – | – | Cancel |
| Playing | Next line (past the last: song done) | Next part | Back a line | Start of this part (at its start: the part before; at the song's start: stop) | Moves a line | Tap your line; drag to look; hold ✕ to stop |
| Done | Next song | – | Previous song | – | Changes song | ↺ Start again; Next song › |

Holding forward no longer ends the song (the riskiest mapping: one long stomp ended it). A stomp box's own Next song
and Next part buttons do just that, Next song only between songs.

### Spoken cue (the voice)
- **Words:** "ready", "set", "one" … "twelve", each under 0.41 s so it fits a beat at 180 BPM. Bundled in
  `js/oot-stage-voice.js` (39 KB), so they load with the app's shell and work offline; decoded once after the first tap.
- **Voice:** Kokoro-82M, voice af_bella (the voice of the app's "Show me" guides, Rich's pick on Dec 12), made locally by
  `tools/tutorials/make-stage-voice.py` (speed 1.35, silence trimmed, −12 LUFS, mono MP3 40 kb/s).
- **Licence:** the Kokoro-82M model and its voices are released under the **Apache License 2.0** (hexgrad/Kokoro-82M),
  which allows bundling and commercial use; kokoro-onnx (the runner) is MIT. No account or paid service.
- **Timing:** each word is booked on its beat on the Web Audio clock, starting where the word starts in its clip; the
  click on the same beat steps back under the word. A word that hasn't loaded is a tone (lower for the cue, higher for
  the count, beat 1 accented).
- **Not checked here:** hearing it through a real phone speaker and headphones at a rehearsal (the test checks the
  schedule, not the sound).

### Time signature (Song details)
- The song editor has a new **Time signature** row under BPM: 4/4 (the default), 2/4, 3/4, 5/4, 6/8, 7/8, 9/8,
  12/8, or Other… (any n/d).
- It is saved as `ts` in the song's details. The songdetails rule has no key list, so no rule change is needed.
- Set the timing shows the meter, the BPM's note, and the count-in settings: Count in (1 or 2 bars), Count (big pulse
  or every ♪, for compound meters), and Get ready (Device, or 0–4 bars for this song).
- A ChordPro file's `{time: 3/4}` fills it on import (below).

### ChordPro import (Rich uses Songbook by Linkesoft)
- **Where:**
  - On a song with no lyrics, under "Add lyrics for Stage mode": **📄 Import a ChordPro file (Songbook and other
    chord apps)**.
  - In the lyrics editor: **📄 Import ChordPro**. Pasting ChordPro into the editor also offers "Import as ChordPro".
  - Many songs at once: Songs ⋮ → Import or paste songs → Choose a file now also takes ChordPro files (several at once,
    or one file holding several songs). Each song is a row marked "🎤 With lyrics", with the file's title, artist, key
    and BPM, and the same duplicate choices as a CSV. The button's words are unchanged ("Choose a file (.csv)") because
    the import lesson films them; a new label is a proposal (CHECKLIST STAGE-LYRICS-CHORDPRO-LABEL).
- **Files:** .cho, .chopro, .chordpro, .pro, .crd, and .txt with ChordPro in it, or pasted text. `{new_song}`/`{ns}`
  separates songs in one file.
- **Preview before saving:** the parts with their names, bold, italic and highlighted lines, performer notes, and a
  summary ("8 parts · 11 lines · 3 notes · chords kept for later, not shown yet"). Under **From the file**:
  - Key, BPM (`{tempo:}`) and time signature (`{time:}`) fill the song's blanks ("added to the song").
  - A different value is only a tick box ("Use D · the song has A"), off by default. Capo is shown for reference.
  - A file whose title isn't this song's says so; the song keeps its name.
- **Replacing:** a song that already has lyrics asks "Replace the lyrics?" (with its parts and lines, and that the
  timing has to be set again). In bulk, one question lists all of them. Keep them leaves everything as it was.
- **What maps to what:**
  - Sections: `{start_of_chorus}`/`{soc}`, `{sov}` verse, `{sob}` bridge, and any `{start_of_…}`, named by their
    argument or `label="…"`. `{chorus}` repeats the last chorus. Tab and grid sections are left out.
  - Outside sections it reads like pasted lyrics: a blank line starts a part, and "Verse 2:" or `[Chorus]` name one.
  - Performer notes: `{c:}`/`{comment:}`, `{ci:}` (italic) and `{cb:}`/`{highlight:}` (highlighted). A note sits
    where it was written, in green italics with ✎, in the editor and in Stage mode. It is never a stage step.
  - A comment that is only a part name (`{c: Chorus}`) names the part after it, repeats it when nothing follows, or
    is an instrumental part (`{c: Fiddle solo}`).
  - **Formatting**, per line: `<b>` bold, `<i>` italic, and highlighted with `<mark>`, `<span background=…>` or
    Songbook's `{soh}…{eoh}`. A line with any bold or highlighted words shows bold or highlighted.
  - **Chords** `[G]` are taken out of the words and stored line by line (`chords` in each part) for the later
    chords-with-transpose feature. They are never shown yet. A part of only chords (an intro riff) is an
    instrumental part.
  - `#` lines and other directives (`{define}`, `{columns}`…) are skipped.
- **Stored:** in the same lyrics record. Each part may add `fmt` (per line), `chords` (per line) and `notes`
  (`{ at, text, s }`), all plain strings with sizes checked. The rule's field list is unchanged (these sit inside
  `parts`).
- **Editing afterwards:** the editor's text holds only the words. A line that is still the same keeps its formatting,
  chords and notes after an edit; a changed line loses them.
- **Not checked against a real Songbook export:** the formatting markup above is ChordPro's, and `{soh}`/`{eoh}` is
  Songbook's highlight as documented. A real export from Rich's Songbook would confirm it (CHECKLIST).

### Import lyrics files, Play along and Open lyrics page (Rich, Dec 25)
Rich copies lyrics from websites into Notepad files, one per song (sometimes ChordPro), and keeps about 50 of them in
a folder. Songbook by Linkesoft opens them. He asked: "can I just point the app at that folder, have it imported and
identify each with a song?" Other musicians keep theirs in Word or PDF. He also wants what Songbook gives him: open a
song, press play, hear the recording and watch the lyrics scroll with it. **Lyrics are never fetched from the
internet** (they're copyrighted and the licensed services cost money): the words are always the band's own files or
pastes.

**Import lyrics files** (Songs ⋮ → Import lyrics files; for whoever can edit songs, in a band):
- **Choosing:** on a computer, **📁 Choose a folder** (the whole folder at once; files in sub-folders count too). On a
  phone, **📄 Choose files** (several at once). Hidden files and files that aren't lyrics (pictures, …) are left out
  and counted ("1 other file in the folder (not lyrics files) left out").
- **File kinds:**
  - `.txt` and `.text` (UTF-8, Notepad's "Unicode" UTF-16, or older Windows text): through the paste-and-split. A
    first line that is the song's title as a lyrics site writes it ("Harbor Lights Lyrics", "Title - Artist") is
    left out of the words.
  - ChordPro (`.cho`, `.chopro`, `.chordpro`, `.pro`, `.crd`, or a `.txt` with ChordPro in it): through the ChordPro
    reader, with its formatting, notes and hidden chords. `{new_song}` makes more than one song from one file.
  - Word `.docx`: a line per paragraph; an empty paragraph starts a new part; a paragraph of several lines (soft line
    breaks) is a verse. A short line that is all bold or in a Heading style is a part name; the first, or one in the
    Title style, is the song's title. Read by the app's own code with the browser's built-in unzip (no library).
  - PDF: its text, with lines rebuilt from where the words sit; a gap well over the usual line spacing starts a new
    part; a page in two columns is read the left column first; page numbers are dropped. Read with PDF.js 4.10.38
    (Mozilla, Apache 2.0), kept in the app at `js/vendor/pdfjs/` and loaded only when a PDF is chosen, so the app's
    start-up is unchanged. Up to 40 pages.
  - `.rtf`: stripped to plain text (paragraphs and line breaks kept).
  - **Listed and skipped, each with what to do:** a PDF that is a picture of the words ("This PDF is a picture of the
    words, so the app can't read it. Paste the words instead." No OCR), an old Word `.doc` ("save it as .docx or
    .txt, then try again"), a PDF with a password, an empty or unreadable file.
- **Matching** (`js/oot-lyrics-files.js`): the ChordPro `{title:}` (or a Word title) if there is one, else the file
  name without its extension, track number ("03 - ", "Track 4"), "lyrics"/"chords" and underscores. "Artist - Title"
  and "Title - Artist" are both tried. Forgiving about case, accents, punctuation, "the", "a", "&"/"and" and "(live)"
  tags, and small typos (an edit-distance score, or the words in common). The artist, when both have one, breaks
  ties. **Sure** = the same title once forgiven, or a score of 0.9+ (0.8+ when well ahead of the next song).
  Otherwise the closest song (0.6+) is only offered. Two files that match one song: the closer keeps it, the other is
  asked.
- **The review, before anything is saved** (a card per file, two columns on a tablet; the files that need a choice
  first):
  - **✓ Matched to <song>**, with a song picker to change it;
  - **? Pick a song**, with "Closest in your songs: Lantern Road. Is it that one?" and **Use Lantern Road**, or "No
    song called "Midnight Ferry" in your songs";
  - **+ Add as a new song** (its title editable) and **Skip**, on every unsure card and in the picker;
  - a song that already has lyrics: **Replace current lyrics?** (unticked: its lyrics are kept; says the timing has to
    be set again when it had one);
  - the file's parts and lines and its first three lines;
  - a file too big for the lyrics rule (over 20,000 characters, 80 parts, 600 lines in a part, or a 300-character
    line, which means a file with no line breaks) is flagged with what to do, **never cut**.
  - A summary on top ("14 files · 6 matched · 1 new song · keeping 1 song's lyrics · 1 to pick · 1 skipped · 4 can't
    be imported") and one **Import N** button.
- **Import:** new songs are added to the band's list first (the lyrics rule needs the song), then the lyrics are saved
  four at a time with "Importing 12 of 47…". The finish is honest: "Imported 7 · 6 skipped · 1 needs a song", with
  the new songs, kept lyrics, skipped, unreadable and unpicked files and anything not saved listed by name. Nothing
  about key or BPM is changed by a bulk import.
- **Every bandmate sees them:** Song details now reads a song's lyrics afresh each time it is opened (it used to keep
  the first copy it read for the whole session, so a bandmate's import or edit didn't show until the app reloaded;
  found while testing this).

**▶ Play along** (Song details, on a song with lyrics and a YouTube recording; everyone in the band, subs too):
- The recording plays in the app's own YouTube player (the one Set the timing uses). Always dark, like Stage mode.
  Phone: the player small at the top, Start over and Play below it, the words big under them. A tablet held sideways:
  the player and buttons on the left, the words on the right.
- **Timed to this recording:** the gold line is the line the recording has reached (the saved first downbeat plus each
  line's offset, in the recording's seconds), so it follows play, pause, the player's own scrubber and replay. A tap
  on a line plays from 0.4 s before it. Space plays or pauses; Escape closes.
- **Not timed to it yet** (no timing, or tapped live at rehearsal, or to another recording): "The words aren't timed to
  this recording yet" offers **⏱ Set the timing** (whoever edits songs: tap along once) or **▶ Play with even
  scrolling**, which says plainly: "No timing yet, so the words move at an even pace through the recording. They
  won't match the singer exactly."

**↗ Open lyrics page** (Add lyrics / Edit lyrics, under the paste box): when the song has a lyrics page (the Songs
tab's lyrics link, or one Find missing details found), it opens in a new tab, so copy and paste takes a few taps.
Nothing is read from the page by the app.

### Songs with no tempo
The click, get ready, the cue bar, the count-in and the moving lyrics all need a BPM, so members are told quietly
where one is missing. There is no push and no Home banner, and it's easy to ignore.
- **Only songs that matter:** a song with lyrics, or any song of a setlist opened in Stage mode on this device.
- **The setlist:** one quiet line above the songs, in the style of "Find missing lengths":
  - The wording: "2 songs have no tempo · the click and moving lyrics won't work for them · Fix".
  - "Don't remind me for this setlist" hides it for this person on this device.
  - It comes back only when a song not in that list turns up without a tempo.
- **Fix:** a list of those songs.
  - **🔎 Find tempos** comes first. It uses the app's own tempo lookup (BPM-FAST, GetSongBPM) for all the songs at
    once, shows "Found 84 BPM · GetSongBPM · Use 84" or "Not found: …", and the user accepts each one.
  - A BPM field and **Tap tempo** (the song editor's own reckoning) are the fallback for each song. Then **Save tempos**.
  - Saving needs the song-edit permission. Anyone else is told to ask their bandleader, and that Stage mode has Tap
    tempo for tonight.
- **Set the timing** asks for the tempo first when there is none, with Tap tempo. **Skip** keeps the timing in seconds.
- **Stage mode, before Start:** "No tempo saved: no click or count-in; the lyrics move only when you tap."
  - **Tap tempo for tonight** gives this device a tempo, and with it a click, get ready, a cue bar and a count-in.
  - It is never saved to the band, and it lasts 18 hours. Clear takes it away.
  - It never blocks Start.
- **The gig's show view:** under "Saved for tonight", the same count of the setlist's songs with no tempo, with Fix.

**Decided:**
- **The pedal (approved by Rich, Dec 24):** at Ready a press starts the song (on release) and a hold goes to the next
  song; in a song a press is the next line. Back is back a line, hold forward is the next part, hold back is the start
  of this part. A stomp box can teach each job its own button (Stage settings → Pedal buttons).

**For Rich to confirm:**
- **Which songs matter:** "opened in Stage mode" is remembered per device, not across the band.

## The rule that needs Rich's yes (not published)
The rule is new: `bands/{b}/lyrics/{songId}`. It is in `workspace-proof/firestore.rules` and generated into
`production/firestore.r968-closed.rules` (`node production/build-rules.mjs`). It is not deployed anywhere.

```
match /lyrics/{songId} {
  allow read: if activeMember(bandId);
  allow create, update: if hasRole(bandId, ['owner', 'admin', 'member'])
    && request.resource.data.keys().hasOnly(['songId', 'text', 'parts', 'timing', 'countBars', 'countBy', 'countSec', 'settleBars', 'updatedBy', 'updatedAt'])
    && request.resource.data.songId == songId
    && request.resource.data.text is string && request.resource.data.text.size() <= 20000
    && request.resource.data.parts is list && request.resource.data.parts.size() <= 80
    && request.resource.data.get('countBars', 1) in [1, 2]
    && request.resource.data.get('countBy', 'pulse') in ['pulse', 'each']
    && (request.resource.data.get('countSec', 3) is number && request.resource.data.get('countSec', 3) >= 0 && request.resource.data.get('countSec', 3) <= 15)
    && (request.resource.data.get('settleBars', 0) is int && request.resource.data.get('settleBars', 0) >= 0 && request.resource.data.get('settleBars', 0) <= 4)
    && (request.resource.data.get('timing', null) == null
        || (request.resource.data.timing is map
            && request.resource.data.timing.keys().hasOnly(['t', 'b', 'bpm', 'n', 'start', 'src', 'yt', 'by', 'at'])
            && request.resource.data.timing.t is list && request.resource.data.timing.t.size() <= 600
            && (request.resource.data.timing.by == myMemberId(bandId)
                || (resource != null && resource.data.get('timing', null) == request.resource.data.timing))))
    && request.resource.data.updatedBy == myMemberId(bandId)
    && request.resource.data.updatedAt == request.time
    && exists(/databases/$(database)/documents/bands/$(bandId)/library/$(songId));
  allow delete: if hasRole(bandId, ['owner', 'admin']);
}
```

In plain words:
- **Who reads:** every active member of the band, subs and guests included, because they play from the setlist.
  Outsiders and removed members can't read.
- **Who saves:** whoever can edit songs today (owners, admins, musicians). Guests and subs are read-only.
- **What a save must look like:**
  - It is signed as the person saving, at the server's time, and only for a song in the band's library.
  - It has a size limit, and only these fields: the words, parts, timing, count-in bars (1 or 2), how a compound
    meter counts (pulse or each), countdown seconds (0–15) and get-ready bars (0–4).
  - New timing must be signed by whoever tapped it. Someone fixing the words can keep a bandmate's timing unchanged.
- **Delete:** owners and admins, which happens with the song.
- **Until it's published:** saving lyrics on staging or live is refused, and the editor says "Not saved".

Rules tests: `workspace-proof/test/stage-lyrics.rules.test.mjs` (LYR-R1 to LYR-R6), covering roles, outsiders,
shape, signature, the timing owner, the count-in limits and delete.

## Proof
- **Unit:** `workspace-proof/test/stage-lyrics.unit.test.mjs` covers:
  - parsing and labels, x2, the junk filter and the round trip
  - the follower: intro, on-time moves, guessing after 3 lines, snap and learning, jumps and stops
  - the one clock: taps → beats → tonight's seconds
  - the cue words and count for 4/4, 3/4, 2/4, 5/4, 6/8 (pulse and eighths), 12/8 and 7/8
  - get ready: 1 bar of the song's meter by default, a device or song setting of 0–4 bars, every word on a click
  - the click's beat clock and the saved count-in fields
  - the click's Visual / Audio / Both / Off (and older saved switches), the spoken cue booked at its beat on the audio
    clock (from where the word starts in its clip), a tone for a missing word, nothing booked for Visual
  - text sizes (tonight, the song's, the device's; reset; limits) and pedal buttons (usual keys, learned buttons, one
    job each)
  - ChordPro: meta, sections, `{chorus}`, notes, comments as part names, bold, italic and highlighted lines, chords
    kept, two songs in one file, tab left out, bad values and markup refused; the extras through the record, the
    stage lines, x2 and an edit (invented files in `test/fixtures/chordpro/`)
- **Browser:** `workspace-proof/browser/stagelyrics.browser.test.mjs`, written from nothing (no seeded users or
  records).
  - **LYR1:** Kit makes the band, pastes and edits lyrics, sets the timing by tapping to the recording, and sends a
    setlist.
  - **LYR2:** all keyboard (the pedal) on an 820 x 1180 tablet, turned to 1180 x 820: the simpler screen (none of the
    removed controls), the click from Start, exactly 1 bar before READY, each cue and count word and the boxes on
    their beat, white READY SET then gold numbers, only ✕ as a button while playing, at least 6 next lines, 2 sung
    lines above, guessing with "Tap your line", the centred landscape column, hold forward for the next part, hold
    back for the part's start and the part before, Escape never closing mid-song, hold back at the song's start to
    stop, the click stopping with the song, and next song only when stopped.
  - **LYR3:** all touch on a 412 px phone: Start, Cancel, tap your line, the first-song hint, and the mis-touch checks
    (a drag never moves the line and glides back after 3 s; a brush on a sung line does nothing, a 0.3 s press goes
    back; a tap on ✕ or the empty screen mid-song never ends or skips the song; hold ✕ for 1 s stops it); Stage
    settings → get ready None; 4/4, 3/4 and 6/8 words each checked 10 ms before and on their beat.
  - **LYR5:** Stage settings on a phone: Visual / Off / Both; at 60 and 180 BPM in 4/4 and 3/4, the first click at
    Start, exactly one bar before READY, every spoken word and click booked at its beat's audio time; pinch to
    resize at Ready and mid-song (the line never moves, the choice waits for the song's end), All songs and This song
    only kept after reopening, no choice kept for tonight, Reset song sizes; a stomp box's four buttons learned, an
    unassigned key ignored, Next song ignored mid-song; line buttons and song info.
  - **LYR4:** ChordPro. Kit imports an invented .cho from the lyrics card with its preview; Jo sees the formatting in
    Stage mode on his own phone; a paste offers the import; importing over Harbor Lights asks first; Songs ⋮ takes
    a file with two songs.
- **Unit:** `workspace-proof/test/lyrics-files.unit.test.mjs`: file names as titles; the matcher (exact, case and
  punctuation, a letter off or missing, "&"/"and", "the" left off, Artist - Title both ways, the ChordPro title, two
  songs of one name told apart by the artist or asked, a guess only, nothing close); two files for one song; plain
  text with a site's title line; ChordPro with two songs; Word paragraphs, bold and heading part names and the title;
  RTF; PDF lines, part gaps, two columns, page numbers and no text; the limits; UTF-8, UTF-16 and Windows text; play
  along synced, tapped to another recording, tapped live, even pace and no length.
- **Browser:** `workspace-proof/browser/lyricsimport.browser.test.mjs`, from nothing (no seeded users or records):
  - **LYI1:** Dell makes Harbor Street and seven songs, pastes Harbor Lights' words, then Choose a folder with 14
    invented files (plus a picture and a hidden file): exact, misspelt, already has lyrics (kept), garbled (the guess
    used), a new song (added), one skipped, one left unpicked, ChordPro, Word, a text PDF, a picture-only PDF, an old
    .doc, an empty file and one too long. The picker refuses a song another file has. The finish reads "Imported 7 ·
    6 skipped · 1 needs a song", and what was saved is read back. Tam sees the new song and its lyrics on her phone,
    then on it (412 px, touch: no folder button) imports two files and ticks Replace current lyrics.
  - **LYI2:** Play along with no timing: the question, even scrolling (said plainly) moving with the recording; Set
    the timing from there; then the gold line follows the recording through play, a seek back, pause, a tap on a line
    and Start over, on a phone, an 820 x 1180 tablet and 1180 x 820 (player beside the words).
  - **LYI3:** Open lyrics page opens the song's lyrics page in a new tab; a song without one has no button.
  - Shortcuts: emulator accounts; setInputFiles for the folder and file pickers; the files, the Word file and both
    PDFs are invented and made by the test; the stand-in YouTube player; what was saved read back with rules off; the
    lyrics page caught as a new tab (not loaded); viewport sizes for tablets; theme switching for pictures.
- **Browser:** `workspace-proof/browser/stagetempo.browser.test.mjs` (TMP1–TMP5) covers:
  - the setlist line (only songs that matter), dismissing it, and its return
  - Tap tempo for tonight, checked as not saved to the band
  - Find tempos and Save tempos
  - the timing screen asking for the tempo
  - TMP5: tonight's gig show view line with Fix, and a sub (Guest, no song-edit permission) told to ask the
    bandleader, from the setlist line and from the show view
- **Shortcuts named in the test's header:**
  - emulator accounts
  - the pedal is a key press
  - a stand-in YouTube player whose time the test sets, because the test machine can't reach YouTube
  - Playwright's fake clock moved by hand
  - a mouse drag for a swipe
  - tablet sizes are viewport sizes
  - theme switching for pictures
  - LYR4: files handed to the file picker with setInputFiles; the saved time signature read back from the database
  - LYR5: the booked sounds read from the click's log with page.evaluate (the test checks the schedule, not the
    sound); the pinch's two fingers sent as touch points through the browser's DevTools input; a stomp box's buttons
    are key presses
  - TMP5: the invitation link handed from Kit's phone to Rosa's
- **Pictures (Dec 25):** `samples/lyrics-import/`: the import's start, review and finish on a 412 px phone and an
  820 x 1180 tablet, Play along (phone; tablet standing up and sideways) and Open lyrics page, dark and light.
- **Pictures:** `samples/stage-lyrics/`, at 412 px phone, 820 x 1180 and 1180 x 820, dark and light (Stage mode is
  dark in both), from the LYR and TMP runs on the committed version. The simpler screen: phone-6 Ready, phone-7 get
  ready / cue / intro, phone-8 a line, phone-9 Song done, phone-14 Stage settings, phone-15 pinch and Keep this size,
  phone-16 pedal buttons, phone-17 line buttons (an option), tablet-portrait-1 to 4 and tablet-landscape-following.
  **Before** (the busier screen, same names): `samples/stage-lyrics/polish-before/`.

## Not in phase 1
- **Chords on screen and transpose** (the chords are stored by the ChordPro import, hidden for now).
- **The AI first draft of the timing** (phase 3, as agreed).
- **Lyrics in the offline save:** done. The offline show's gig-ready save reads the setlist's lyrics.
