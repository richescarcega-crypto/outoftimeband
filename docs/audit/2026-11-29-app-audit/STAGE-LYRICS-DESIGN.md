# On-stage lyrics that follow the song (request 436): design team review

Three designers each covered every area independently: (A) performing musician and stage use, (B) audio and AI
engineering, (C) product and market. Their full reports are kept privately; this page compares them and gives the
recommendation. Nothing is built until the bandleader says yes. Phase 0 is already a logged gap (offline show) and
starts now because it's needed with or without lyrics.

## Where all three agree
- Timing learned from a record drifts on stage (tempo, repeats, skipped choruses). So: a highlight that moves by
  itself from a timing map, and one tap or pedal press puts it back on the right line and learns tonight's tempo.
- The current line always sits at the same spot (about a third of the way down), big and gold, with the next line
  below. Looking away and back finds your place in one glance. Built into the existing Stage mode, not a new screen.
- When nobody has corrected it for a while, the highlight shows it's guessing (outline or two lines) instead of
  looking certain. A confidently wrong line is the biggest risk named by all three.
- No setup needed to start: with no timing, each pedal press moves one line.
- AI is for setup at home, not on stage: listening live needs signal, lags, and hears the whole PA.
- The band pastes or types its own lyrics, private to the band. No lyric scraping, no YouTube audio download,
  audio is never stored, no word-by-word karaoke.
- It must work with no signal. Today the app can't open without a connection, so that's fixed first.
- Tablets: the app works on iPad and Android tablets but is a 480 px phone strip in the middle; the installed
  Android app can't turn sideways. The lyrics screen is built tablet-first; the rest of the app gets a tablet layout
  later, with pictures first.

## Where they differ, and the pick
| Question | A | B | C | Pick |
|---|---|---|---|---|
| When the clock starts | pedal on the count-in (sets tempo too) | Go or pedal on the first sung line | start button on the first sung line | First sung line (B, C): intros vary most live |
| Repeats and skips | double-tap pedal = next section | tap a part label (Verse, Chorus) | Chorus again / Skip buttons | Tap a part label (B), plus hold pedal for next part |
| Pedal on the last line | never changes song | moves to next song | taps never change songs | Never changes song by accident (A, C): Next song stays a screen button |
| Making the timing | tap along at rehearsal, YouTube or a file; AI draft later | AI draft from a recording, or tap along | tap along to the song's YouTube in the app, AI later | All three ways, tap-along first, AI draft in phase 3 |
| Sharing the work | band map + personal override | band map + personal tweaks | "Lyrics to do" list with "I'll do this one" | Band map + personal tweaks + C's to-do list |
| Live listening | 1-week experiment | later experiment | experiment at most | Experiment only, after real gigs |

## AI prototype (designer B)
Cloudflare's free Whisper returned word timings for a test clip of fictional lyrics spoken over loud noise: every
line within 0.04–0.32 s. About 190 units per 4-minute song, so roughly 50 songs a day across all bands on the free
allowance. Real singing over a full band was not tested and will be less accurate, which is why a person reviews
the AI's draft before it's used.

## Recommended plan
| Phase | What | Size |
|---|---|---|
| 0 | Setlists, songs and Stage mode open with no signal ("Ready for the gig" saves them to the tablet); Stage mode text grows with the screen | about a week |
| 1 | Paste lyrics (split into parts, Chorus x2 written out), pedal or tap moves the gold line, tablet-first layout | 1.5–2 weeks |
| 2 | Tap-along timing, review and fix, Follow mode with one-tap catch-up, part labels, to-do list | about 2 weeks |
| 3 | AI first draft from a rehearsal recording or song file (audio never kept) | about a week |
| Later | Harmony lines per singer, live-listening experiment, chords with transpose | — |

Needs the bandleader's yes: the plan itself; a database rule for the lyrics (at publish); letting the app turn
sideways on tablets (changes every screen, pictures first); the privacy wording for sending a recording to the AI
(phase 3). Before calling it done: a real Out of Time rehearsal with a tablet and a Bluetooth pedal.

Pricing angle (designer C): part of the band plan, not an add-on. None of the established band apps checked
highlights the current line, so it's a reason to pay.
