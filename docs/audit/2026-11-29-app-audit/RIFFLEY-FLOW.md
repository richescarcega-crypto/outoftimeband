# Talking to Riffley: the new flow (requests 561 and 562)

Status: design, Dec 31 2026. Not live. Three separate full reviews (voice designer, step-by-step designer, tester of older
non-technical musicians), combined. All three: no Pause button, one gold button always at the bottom, listen until told,
words never lost, the same details shown once.

**Every Riffley screen:** one full-width gold button fixed at the bottom, above the keyboard. A second choice is outlined, just
above it. "‹ Back" top left keeps the words. The heading says where you are (no step numbers: some people see a question page,
some don't). Tapping outside never closes it while listening. Closing keeps the words until the form is sent; "Start over" clears.

1. **Tell me what you need.** "Take your time. Pauses are fine." A large words box, two examples as plain text, "Show everything I
   can do". Gold with mic: **Start talking**; once there are words: **Next**. The same screen whether opened from the menu or from a form.
2. **I'm listening.** A mark that moves with the voice; words appear large, newest in view. After quiet: "Still listening. Tap Done
   talking when you're finished." Gold: **Done talking**. If the phone ends it, start again quietly. If that fails, or after 60 quiet
   seconds: "I stopped listening. Your words are safe." with **Keep talking**. Never moves on by itself.
3. **Did I hear you right?** Their words; tap a word to fix it. "This looks like: Gig offer · Change". If unsure, choices with plain
   differences: Gig offer "Ask the band first. Nothing is booked." New gig "It's booked. Tell the band." Outlined with mic:
   **Add more**. Gold: **Next**. Words go to the AI only from here, for a band form the person has seen named; Personal and
   blackouts never.
4. **Waiting.** "Filling in your gig offer…"; after 5 seconds "Still working. Your words are safe." Back works. If it fails, the form
   opens with what the phone understood, and says so.
5. **One quick question,** only if needed, alone on the page: large answers, "Say or type it", "Not sure, leave it blank".
6. **The form is the check.** The separate "Here's what I understood" page goes: the facts are seen once, where they can be changed.
   At the top: "Riffley filled this in. Check it, then tap <the form's own button>. Nobody has seen it yet." Then "Not mentioned: pay,
   address." Outlined: **Tell Riffley more**, which goes back to listening, changes only what's mentioned, marks what changed and
   offers **Undo**. Hand-made changes stay.

**Installed iPhone app:** only the keyboard's mic works. The words box opens ready: "Tap the mic on your keyboard and talk. If it stops,
tap it again. Then tap Next." Never show a listening screen the app can't control.

**Removed:** the magnifying glass, the hello after the first uses, "Best match", "Open New gig", "Prepare …", "Open the form", "Not quite:
change type", the second summary, instructions still showing after they're done.

**Outside the asked area, so pictures and a yes first:** a form's last button fixed at the bottom of every form; empty optional boxes no
longer glowing gold. The Riffley logo and the Auto-fill link stay locked as they are, including when the link hides.

**Where the reviews differed:** numbered steps (one for, one against: headings only); a separate check page (two for, but it repeats the
form: dropped, to be judged on the pictures); choosing the type on its own page (only when unsure).

**Only a real phone can prove:** long pauses on Android, lost or doubled words, a beep at each restart, a loud room, Bluetooth, a call
or lock mid-sentence, the gold button above the keyboard with large text.

## Riffley asks for what's missing: a back-and-forth (request 565, Dec 31 UTC)

The bandleader: once the person finishes, Riffley compares what it caught with the form's boxes and asks for the missing ones: "Do you have a contact?",
"Contact phone number?", "Load-in time?", "Date we must respond by?". The person speaks or types each answer. "That would be a back and forth dialogue with
Riffley." This replaces step 5 above. Design in progress; not built, not live.

Fixed points for the design:
- The phone works out what's missing from the form's own boxes: no AI request to choose a question, so it costs nothing. Answers are read by the phone's
  rules first. The free allowance (25 requests a person, 60 a band, 250 for everyone, per day) must not be spent on small answers.
- A contact's phone number or email is kept on the phone and put straight in its box: never sent to the AI. Personal events and blackouts never leave the phone.
- Only boxes this form has and this person may fill (a musician's gig offer has no pay). Never ask what was already said, or what can be worked out.
- Skip any question, or go straight to the form, at any moment, with every word and answer kept. The person still sends or saves it themselves.
