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

### Stage mode: the live routine
Rich's routine: next song → click → Start → get ready → a cue bar → he counts the band in → the song. Every step after
Start runs on the song's own click (its BPM and time signature), so a fast song moves through them faster and a slow
song slower.

- **Ready:**
  - The title, key, BPM (and time signature when it isn't 4/4), and the next song.
  - The part labels as 56 px chips.
  - The click bar: ♩ Click, two boxes, the BPM with its note (♩, or ♩. in 6/8), and ⚙.
  - A big **▶ Start**, with a plain line saying what comes: "1 bar to get ready, a cue bar (READY · SET · 3 · 4), then
    count the band in (1 · 2 · 3 · 4)…".
  - The first line waits in white about a third of the way down.
- **The click** runs on every song with a BPM, with or without lyrics.
  - Two boxes flash in turn at the BPM. Beat 1 of each bar is gold (and the higher click), in the song's meter.
  - The sound is optional and booked ahead on the audio clock, so it doesn't drift.
  - ⚙ sets these for this device: visual, sound, volume, accent, and the time to get ready.
  - The click can run before Start; it carries on through everything.
- **Start** (the button, or a pedal press, which starts on release):
  1. **Get ready:** whole bars at the song's tempo, so the cue lands on the beat.
     - Automatic is the fewest bars lasting at least 2 s: 1 bar of 4/4 at 60 BPM (4 s), 1 bar at 120 (2 s), 2 bars at
       180 (2.67 s).
     - ⚙ can pick None or 1–4 bars, and a song can set its own in Set the timing. With no BPM it is 2 seconds.
     - The screen is calm: a ring showing the beat of the bar, with the boxes flashing from Start onward.
     - **▶ Go now** (a second Start tap) skips straight to the cue bar.
  2. **The cue bar:** one bar of big words on the beat: READY · SET · 3 · 4 (3/4: READY · SET · 3; 2/4: READY · SET;
     5/4: READY · SET · 3 · 4 · 5). It starts on a bar's beat 1.
  3. **The count-in Rich says to the band:** big 1 · 2 · 3 · 4, for 1 bar (or 2, a per-song setting). A small row shows
     where he is in the bar.
     - 6/8, 9/8 and 12/8 count the big pulse by default (6/8 "1 · 2", 12/8 "1 · 2 · 3 · 4"). A song can count every
       eighth instead, and then the click goes in eighths too. The BPM is the dotted quarter (shown "BPM ♩.").
     - 7/8 and other odd meters count every beat. Groupings like 2+2+3 are left for later.
  4. **Play:** "Play" shows on the song's beat 1, and the lyrics clock starts there.
  - **A false start** is easy to fix: a pedal press during any of these, or **Cancel**, goes back to Ready.
  - With no BPM there's no cue bar: the get-ready time, then a countdown in seconds ("Starts in 3").
- **Running, with timing:**
  - Through the intro, a countdown shows to the first line.
  - Then the line moves by itself on the click's clock: big and gold, with a gold bar on its left.
  - The previous line is dimmed; the next lines fade.
  - After 3 lines with no correction it shows it's guessing: a dashed outline instead of solid gold, the words
    "◌ Guessing · tap your line", and more lines around it.
  - A tap on a line, a press or a part label puts it right. Presses also gently learn tonight's tempo (within
    0.75–1.33 of the map). Jumps, going back and long stops never teach it a wrong tempo.
- **Running, with no timing:** the first line lights on the song's beat 1, and each press, tap or swipe moves one line.
- **Never off the screen:**
  - The current line and at least the next 2 are always inside the lyrics area.
  - The reading spot moves up for long lines, and the view never scrolls the current line away.
- **Controls mid-song:** ‹ Line, Line ›, Part » and **Hold to end** sit in a 56 px row.
  - From Start on, Stage mode's Back and Next song buttons hide, so a stray touch can't change songs.
  - A sideways swipe moves a line.
  - A tap on End says "Hold the button to end the song"; holding it ends the song.
- **Done:** going past the last line, holding the pedal, the End key or Hold to end gives "Song done". Next song is
  back, and **↺ Start again** replays the song.
- **Songs without lyrics:** Stage mode as before, plus the click bar when the song has a BPM.
- **Pedal hints** appear only after a pedal key has been pressed on that device. Pedal keys are Right, Down, PageDown,
  Space and Enter forward; Left, Up and PageUp back; End ends.

| State | Pedal forward (press) | Pedal forward (hold 0.6 s) | Pedal back | Swipe | Touch |
|---|---|---|---|---|---|
| Ready | Start (on release) | Next song | Previous song | Changes song | ▶ Start; Next song / Back buttons |
| Get ready, cue bar, count-in | Cancel (a false start) | – | Cancel | – | ▶ Go now (get ready only), Cancel |
| Running | Next line (on the last line: song done) | End song | Back a line | Moves a line | Tap a line, ‹ Line, Line ›, Part », part chips, Hold to end |
| Done | Next song | – | Previous song | Changes song | Next song, ↺ Start again |

### Time signature (Song details)
- The song editor has a new **Time signature** row under BPM: 4/4 (the default), 2/4, 3/4, 5/4, 6/8, 7/8, 9/8,
  12/8, or Other… (any n/d).
- It is saved as `ts` in the song's details. The songdetails rule has no key list, so no rule change is needed.
- Set the timing shows the meter, the BPM's note, and the count-in settings: Count in (1 or 2 bars), Count (big pulse
  or every ♪, for compound meters), and Get ready (Device, or 0–4 bars for this song).
- Taking `{time: 3/4}` from a ChordPro file belongs to the ChordPro import slice (CHECKLIST STAGE-LYRICS-CHORDPRO).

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

**Decisions for Rich to confirm:**
- **The pedal at Ready:** a press starts the song (on release) and a hold goes to the next song. After a song (Done),
  a press goes to the next song. If he prefers press = next song at Ready too, Start would need the button or a second
  pedal key.
- **False starts:** a pedal press during get ready, the cue bar or the count-in cancels. Only the on-screen **Go now**
  skips to the cue bar.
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
  - get ready in bars at 60 and 180 BPM, with every word landing on a click
  - the click's beat clock and the saved count-in fields
- **Browser:** `workspace-proof/browser/stagelyrics.browser.test.mjs`, written from nothing (no seeded users or
  records).
  - **LYR1:** Kit makes the band, pastes and edits lyrics, sets the timing by tapping to the recording, and sends a
    setlist.
  - **LYR2:** all keyboard (the pedal) on an 820 x 1180 tablet, turned to 1180 x 820.
  - **LYR3:** all touch on a 412 px phone, including Go now, Cancel, settle None, and 4/4, 3/4 and 6/8 words each
    checked 10 ms before and on their beat. The first line lights at 4.0 s.
- **Browser:** `workspace-proof/browser/stagetempo.browser.test.mjs` (TMP1–TMP4) covers:
  - the setlist line (only songs that matter), dismissing it, and its return
  - Tap tempo for tonight, checked as not saved to the band
  - Find tempos and Save tempos
  - the timing screen asking for the tempo
- **Shortcuts named in the test's header:**
  - emulator accounts
  - the pedal is a key press
  - a stand-in YouTube player whose time the test sets, because the test machine can't reach YouTube
  - Playwright's fake clock moved by hand
  - a mouse drag for a swipe
  - tablet sizes are viewport sizes
  - theme switching for pictures
- **Pictures:** `samples/stage-lyrics/`, at 412 px phone, 820 x 1180 and 1180 x 820, dark and light.

## Not in phase 1
- **ChordPro import and formatting** (bold, a highlighted line, `{comment:}` notes, .cho/.chopro/.pro/.txt with
  title, artist, key, tempo, `{time:}`, sections and comments, chords kept but hidden). This is the next slice.
- **The AI first draft of the timing** (phase 3, as agreed).
- **Lyrics in the offline save:** done. The offline show's gig-ready save reads the setlist's lyrics.
