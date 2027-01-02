/**
 * OOT_RELEASE_NOTES — What's new for private bands (Home ⋮ → What's new). CHECKLIST WN-1.
 *
 * One entry per release that bandmates can notice, newest first. Plain language, written for musicians:
 * what they can do now and where to tap. Never build steps, file names or version codes, and never the beta
 * administrator's own tools (those go to docs/audit/2026-11-29-app-audit/INTERNAL-ADMIN-LOG.md).
 *
 * The newest entry may be dated 'unreleased' while it is being written; the build (staging/build-staging.mjs,
 * production/build-live.mjs) stamps it with the publish date, and the release procedure then commits that date.
 * check() is run by the builds and the unit tests: a release with notes that break these rules doesn't build.
 */
(function (root, factory) {
  var node = typeof module === 'object' && module.exports;
  var api = factory(node ? require('./oot-brand.js') : root.OOT_BRAND);   // the product's name (js/oot-brand.js)
  if (node) module.exports = api;
  else root.OOT_RELEASE_NOTES = api;
})(typeof self !== 'undefined' ? self : this, function (BRAND) {
  'use strict';

  var RELEASES = [
    { date: 'unreleased', notes: [
      'Riffley has new colors and a button on Home, on the band photo. Prefer it smaller? Home \u22ee \u2192 Display mode \u2192 Just the R.',
      'Home\u2019s three-dot menu has a new top: search is the magnifying glass beside the \u00d7, Riffley is under the ' + BRAND.name + ' logo, and your band has its own banner.'] },
    { date: '2027-01-02-2', notes: [
      'Moving from tab to tab is much quicker, most of all on a tablet and with a long song list. The button lights as soon as you touch it.'] },
    { date: '2027-01-02', notes: [
      'If the app ever stops saving, it now notices and reconnects. It finishes your last change when it can, and asks you to check it when it can\u2019t be sure. If you were typing, it asks before it reconnects.',
      'Creating an account, starting a band or joining one no longer gets stuck if the app stops saving. It reconnects and carries on.',
      'If you change or delete a personal event with no signal and close the app, your bands now see the right busy time once your signal is back.',
      'If the app is open twice on one phone, both now keep saving.',
      'If something stops your account from being deleted part-way, the app tells you and lets you finish.'] },
    { date: '2027-01-01-3', notes: [
      'The Facebook, Instagram and YouTube buttons on Home have new, bigger icons.'] },
    { date: '2027-01-01-2', notes: [
      'On the day of a gig, tap Gig mode on the Tonight page to start tonight\u2019s setlist. Close it and you\u2019re back on Tonight.',
      'Bandleaders: when you edit, change or cancel a gig, or publish its setlist, a line under the names shows each sub who won\u2019t get the notice. Tap it to tell them too. Canceling a gig still starts with everyone checked, subs too.',
      'Sending a setlist to only some of the band no longer unchecks the others when you change the gig.',
      'In light mode, the line that shows what you changed on a gig is dark enough to read before you tell the band.',
      'Your band\u2019s YouTube channel can sit beside Facebook and Instagram on Home. Bandleaders add it in Home \u22ee \u2192 Band links.'] },
    { date: '2027-01-01', notes: [
      'On a tablet, your lists get more of the screen. Held sideways, Songs, Mates, Pay and Chat give the list more room than before.',
      'Held upright, the songs, your bandmates and the Pay log have the whole page. Tap one to open it over the list, and tap \u2715, Back or outside it to close it.',
      'On a tablet, Pay and the Calendar open nothing until you tap a payout or a date.',
      'On a tablet, the Pay log is closed until you tap its heading. What is still owed shows above it.',
      'On a tablet, the calendar key is in the Calendar\u2019s heading again.',
      'Turning a tablet keeps the song, contact or payout you have open, and the words you were typing.',
      'A song you have open shows a bandmate\u2019s change, such as a new key, right away. Saving your change no longer puts the old one back.',
      'In Gig mode, the flashing click stays in time after a call or anything else cuts off the sound.'] },
    { date: '2026-12-31-3', notes: [
      'Stage mode is now called Gig mode, and Stage settings is Gig setup. On an open setlist, tap Gig mode.',
      'Gig mode has a Full screen button: only your lyrics, larger when your phone or tablet is sideways. While a song plays, tap the words, then hold Next song to change songs.',
      'The click is steadier: every gap is even, and the flash and the words land with the sound you hear, on headphones that are slow too when the phone says so.',
      'In Gig mode, the click\u2019s two flashing boxes take turns on every beat, left then right, even when the phone or tablet is busy.',
      'The count-in now tells you which bar you\u2019re on: 1 2 3 4, 2 2 3 4, 3 2 3 4, on the screen and in the voice. The last bar is green, words and flashes, so you know the song is next. Choose up to 8 bars in Gig setup.',
      'To hear the click and the count in headphones, choose Audio or Both in Gig setup.',
      'While you wait for the first line of a song, the countdown is one small line, so you see more of the lyrics.',
      'Pinch the lyrics with two fingers to make them bigger or smaller: it follows your fingers smoothly, and the size stays for every song until you pinch again.',
      'Importing lyrics keeps every sung word, and the import page shows you anything it leaves out.'] },
    { date: '2026-12-31-2', notes: [
      'Riffley keeps listening while you pause. Tap Done when you\u2019re finished: your words stay in the box, and Add more lets you say the rest, even after Riffley has filled in the form.',
      'In Help, the lesson Add a song with its recording and lyrics is made again: it shows where Riffley can fill in the form for you.',
      'In Help, the lesson Ask Riffley to fill in a form is made again.',
      'Tapping a setlist opens the one you tapped every time, even if a bandmate\u2019s change moves the list at that moment.'] },
    { date: '2026-12-31', notes: [
      'When Riffley needs your answer, the question comes first, in gold, with big buttons.',
      'In light mode, Latest change on a gig is now a white card you can read: what changed, and who has seen it.',
      'On a rehearsal\u2019s songs to work on, the up, down and remove buttons are bigger and easier to tap, and the rows are easier to read.',
      'A new gig, rehearsal or blackout always opens at the top of its form, even after you scrolled down in the last one.',
      'After you mark someone paid, their new balance shows right away. The old one could flash first.',
      'A canceled gig now has a red Canceled tag beside its name. It used to go on saying Confirmed.',
      'On a tablet in light mode, the note your bandleader sends with a gig change is dark enough to read.',
      'Error messages, the line that asks for your rehearsal vote, the Agenda\u2019s filter line and a few other pale words are easy to read in light mode. The vote and filter lines are clearer in dark mode too.'] },
    { date: '2026-12-30-7', notes: [
      'Meet Riffley, your ' + BRAND.name + ' AI Assistant: the Assistant has a name and a logo. Home \u22ee \u2192 Ask Riffley. Say or type what you need, and Riffley fills in the form; nothing goes to the band until you send it.',
      'Riffley fills the form you have open: tap the blue Riffley link, Auto-fill form, then say or paste the details. Nothing is saved until you tap the form\u2019s own button.',
      'Riffley now also fills New rehearsal, Custom date, Personal, Add song, Add contact, Other income, Paid back for a bandmate, and a venue\u2019s details. What you say for Personal is never sent to the AI.',
      'Say when a gig\u2019s time moves (\u201cmoved from 8 to 9\u201d) and Riffley fills in the new one. If you\u2019re busy \u201cFriday after 6\u201d, it asks: all day, or only from 6?',
      'Names and titles with \u201cer\u201d or \u201cum\u201d in them come through whole when you say or type them: Eric no longer turns into \u201cic\u201d, and Umbrella keeps its first letters.',
      'Subs: a bandmate\u2019s card now says that phone and email are shared with band members, not with subs. Show me for Tell the band how to pay you now takes you through Mates.',
      'On a gig\u2019s Tonight page, Stage settings has a gold border and names lyric scroll, and Directions sits on its own line under the venue.',
      'Song lookup names only the services it really asked, on each song and when you check many songs at once.',
      'On a computer, clicking a date on Calendar opens it every time, even while the month is updating.',
      'In Help, Ask Riffley to fill in a form is a new lesson. Two more are made again: Change or cancel a gig, and Call, text or email from band contacts.'] },
    { date: '2026-12-30-6', notes: [
      'iPads and Android tablets have their own layout: lists stay open beside what you tap, and the tabs move to the side when you hold it sideways. Phones look the same as before.',
      'A custom date always starts on the day you tapped. A very quick save could put it on today.'] },
    { date: '2026-12-30-5', notes: [
      'The Assistant sends your words to its AI only after you pick a form. Until then, the app reads them by its own rules.',
      'While I\u2019m busy is the form you picked, what you type isn\u2019t sent to the AI, so a reason you add stays out of it.'] },
    { date: '2026-12-30-4', notes: [
      'In Stage mode, Start and the count-in stay on the screen at every text size. With large words, long lyrics could cover them.',
      'Lyrics corrected on one device reach Stage mode on your others by themselves, never while a song is playing.',
      'Saved for tonight now shows only when every song\u2019s current words are on that device. If not, it says how many songs still need a signal.',
      'Contacts keeps your place in the list after you save, close or delete a contact.',
      'On Agenda, Next week now means the calendar week after this one. Later dates say how many days away they are.'] },
    { date: '2026-12-30-3', notes: [
      'On Calendar, every form now ends in the same gold button, with words that say what it does. A custom date gets Add custom date in place of the check mark, and says so if it couldn\u2019t be saved.',
      'Rehearsal proposals opens over a dimmed Calendar: Month and Agenda no longer show through. Tap outside the window, or ×, to go back.',
      'Band chat shows the right time for you on every message, even when a bandmate is in another time zone.',
      'When you create or join a band on a weak signal, the app says it is still working instead of sitting silent.',
      'In chat, View member now keeps the highlight on the right person in Mates.'] },
    { date: '2026-12-30-2', notes: [
      'In Help, two lessons are made again to match the app as it is now: Read reminders and choose your alerts, and Post an announcement, which shows how to close one and bring it back with the megaphone.'] },
    { date: '2026-12-30', notes: [
      'My notifications is simpler: for Band chat you now choose Alert me or Mute. If you had picked Quietly, it shows as Mute and works the same.',
      'Invitations now show when you send a link again: “Sent Dec 25 · sent again Dec 29”. Musicians from the original app shows it too, with the day the link works until. Old expired links that a newer one replaced no longer clutter the list.',
      'Stop reminding me now answers right where you tapped: “✓ Reminders off”, with Turn back on beside it. Copy link says “✓ Copied”.',
      'Windows open in the middle of the screen now, not down on the tab bar: the bell, band photo and logo, invitations, rehearsals, contacts and the rest.',
      'With a weak signal, the app says when something isn\u2019t sent yet, so you don\u2019t tap twice. Mark paid records one payment however many times it is tapped, and Edit gig can be closed while it waits.',
      'Every gig alert can be answered: an earlier change you haven\u2019t said Got it to shows on the gig with its own button. Cancel gig starts with everyone ticked.',
      'Leaders see who was already reminded, and when, on gig changes, gig offers and song suggestions. Rehearsal reminders stop after the vote-by day.',
      'In Help, the Put band dates in your phone\u2019s calendar lesson is made again, with where to find the file if it doesn\u2019t open by itself.'] },
    { date: '2026-12-29-7', notes: [
      'In Help, the Print or share a setlist lesson is made again: clearer steps, and a sharper look at the printed page.'] },
    { date: '2026-12-29-6', notes: [
      'In My notifications, Quietly now does what it says: messages stay in the app without popping up over what you\'re doing.',
      'When you change the amount before opening Venmo, Cash App or PayPal, the new amount now goes with it.',
      'Closing an announcement now keeps it closed: it no longer drops back down by itself. Tap 📣 at the top to see it again.'] },
    { date: '2026-12-29-5', notes: [
      'In more than one band? Your calendar now shows every band\'s gigs and rehearsals together. Only you see your other bands.',
      'You\'re told before you save, vote Yes or answer In on a date that clashes with another of your bands.',
      'You choose, band by band, whether your bandmates see that you\'re busy with another band. They see only the times: Calendar ⋮ → My other bands.',
      'Changed a setlist after sending it? Tap Stage and you\'re told the band doesn\'t have the changes yet. Owners and admins can send them right there.'
    ] },
    { date: '2026-12-29-4', notes: [
      'On a new phone, the sign-in screen shows straight away instead of a long opening picture.',
      'Naming a new setlist: start typing straight away and no letters go missing.',
      'In Help, the Print or share a setlist lesson is newly filmed.'
    ] },
    { date: '2026-12-29-3', notes: [
      'The app opens faster the first time on a new phone, most of all on a slow signal.',
      'Starting a new band? Home now shows the next step, from adding your songs to inviting your band, and it goes away once you\'re set up.',
      'An empty Songs page now has Import or paste songs, so you can add your whole list at once.',
      'After you tap + Book a gig on Home, a note tells you to tap the day of the gig.',
      'Before your first payout, Pay tells you what to tap to split a gig\'s pay.',
      'Subs are no longer asked to add a profile photo, which they can\'t save.',
      'New lessons in Help: Send the setlist to the band, Add your profile photo, Make someone an admin, Cancel an invitation, and Fill in the missing details, made again to match the app today.'
    ] },
    { date: '2026-12-29-2', notes: [
      '“Watch the overview” on the welcome card now plays the video right away.',
      'In Calendar, the outline around the day you pick is no longer cut off at the edges.',
      'New lessons in Help: Change a setlist and send it again, Call, text or email from band contacts, and Send a gig offer, then book it, made again to match the app today.'
    ] },
    { date: '2026-12-29', notes: [
      'Leaving a band, or removing someone, now says plainly what stays: messages and setlists do; votes on rehearsal and gig dates no longer count.',
      'Search for “move a gig” or “reschedule” and it now takes you to Edit gig, where you change the date.',
      'Follow up on a gig change now tells you who got a phone alert and who only got the reminder in the app.',
      'New lessons in Help: Invite your musicians, Remove someone from the band, See when a bandmate is busy, Change or cancel a gig, and Ask the Assistant, all made again to match the app today.'
    ] },
    { date: '2026-12-28-6', notes: [
      'New lessons in Help: Add your band\'s logo and photo, Book a gig, and Bring in a sub for a gig, all made again to match the app today.',
      'The short message after you save now fades in place, so it never crosses the tabs.'
    ] },
    { date: '2026-12-28-5', notes: [
      'Import a song\'s lyrics from almost any file: PDF, Word, plain text, or an Excel or CSV spreadsheet. Open the song, tap ⋮, then Import a lyrics file.',
      'Songs ⋮ → Import lyrics files takes spreadsheets too: one song per row.',
      'A returning musician says it\'s them? Home now asks the bandleader to confirm, so they get their history.',
      'The short message after you save now sits above the tabs, so it never covers them.',
      'Start here ticks off each step once you\'ve really done it, like adding your photo or sending your first invitation.',
      'While the band is voting on a rehearsal, Home shows how many people have answered.',
      'Removing someone the band still owes? The app tells you how much first.',
      'What can each role do? now says that admins can invite and remove bandmates and see everyone\'s pay.',
      'Changing the band logo: the words Drag to move go away once you move or resize it, so you see the whole logo.',
      'Home\'s cards stay in place while the band photo loads.'
    ] },
    { date: '2026-12-28-4', notes: [
      'Waiting for someone to join? The open Invitations screen now shows Accepted by itself.',
      'Closing a gig offer or a rehearsal proposal before you post it now asks first, so you don\'t lose what you typed.',
      'In Set lyrics to scroll, each line\'s time now matches the time on the recording.',
      'Tell the Assistant why you can\'t make a date, and it puts the reason in the note.'
    ] },
    { date: '2026-12-28-3', notes: [
      'Set lyrics to scroll has much more room for the lyrics. Gold is now the line being sung, just like in Practice. Tap Next line, or the white line, as it starts.',
      'Made a mistake while setting a song to scroll? Start over is always there, Back one also rewinds the recording, and Cancel stops without saving.',
      'Practice starts the lyrics at the top of the screen, so you see more of the song.'
    ] },
    { date: '2026-12-28-2', notes: [
      'Downloaded the full band schedule to your phone\'s calendar? Home now tells you when one of those dates changes.',
      'Changing the band logo, band photo or your profile photo? Closing without saving now asks first, so you don\'t lose the change by accident.',
      'Inviting a sub: the note now says what a sub sees. That\'s gigs, setlists, chat and their own pay, not proposals or the band\'s pay.'
    ] },
    { date: '2026-12-28', notes: [
      'The app opens faster: your band\'s Home, logo and photo show straight away, and the newest details fill in behind them.',
      'What\'s new now starts with your version number. It goes up with every update, and it tells you if a newer one is ready.',
      'Contacts is one plain list again, with more names on the screen. The A to Z down the right side still jumps to a letter.',
      'Open a song and you see the song first: length, BPM, key, notes and links. Everything you can do with it is in its ⋮, with How lyrics work to explain each one.',
      'Play along is now Practice this song, for learning it at home. Set the timing is now Set lyrics to scroll: tap along with a song once, and its lyrics scroll by themselves.',
      'Stage mode is for gig night, so it\'s now on the open setlist: tap Stage. If you edit songs, the setlist also tells you how many still need their lyrics set to scroll.',
      'One recording per song: the YouTube link is the version your band plays, and Practice uses it. Have another one, like your own in Google Drive? Tap Add another recording.',
      'Clear a song\'s YouTube, lyrics or recording link and it now stays cleared, on every bandmate\'s phone.',
      'An open setlist shows its whole name, with an arrow to go back.',
      'Invitations are in one place: Mates ⋮ → Invitations. Invite a musician, see who hasn\'t joined yet, or cancel one.',
      'In more than one band? Home ⋮ → Your bands (it was Switch band) opens the same list as Bands at the top, and a new band is on it straight away.',
      'Your band\'s logo is the same size on the Calendar as on every other tab.'
    ] },
    { date: '2026-12-27', notes: [
      'Rehearsal votes are on Home now, in a blue card under any gig offer. Tap Yes, Maybe or Can\'t right there, or Choose dates when there are several. The card then shows your answer, with Change my answer.',
      'Whoever proposed a rehearsal, and the band\'s owner and admins, see on Home who\'s still to answer, with See who\'s in and a link to nudge them.',
      'Pay is calmer: one card with the band\'s pay and your pay this year, and one button, + New transaction, for Split gig pay, Reimbursement or Other income (tips and merch). Who\'s owed is one short line you tap to open, and the Pay log is in Pay ⋮.',
      'Musicians: Pay shows what the band owes you, your pay this year and + Ask to be paid back. Only the bandleader and admins split gig pay.',
      'A bandleader with no admin to approve it records their own reimbursement straight away.'
    ] },
    { date: '2026-12-26', notes: [
      'Anyone in the band can now send a gig offer: Calendar, tap the date, Gig offer. The band answers In, Maybe or Out, and the bandleader books it. Only owners and admins see the offered fee.',
      'New: the Assistant. Home ⋮ → Assistant. Type what you want, like "a venue offered us Feb 14", and it fills in the form for you. It always shows you what it will save first, and nothing is saved until you tap to confirm.',
      'Help has a new Start here: a few short steps to get the app on your phone, add your photo, mark the dates you can\'t make and tell the band how to pay you, with a count of what you\'ve done.',
      'Works better on iPads and Android tablets, and you can now turn your phone or tablet sideways.',
      'Lessons in Help are re-filmed to match the app as it is now.'
    ] },
    { date: '2026-12-25', notes: [
      'New: Who sees the band\'s money, in Pay ⋮ or Mates ⋮. The band\'s owner or admins choose: bandmates see the whole Pay log and each gig\'s payment, or each musician sees only their own pay.',
      'When each musician sees only their own pay, Pay shows your own line on every payout, your pay in the Pay log and your pay in Past gigs.',
      'Subs who played a paid gig get a Pay tab with only their own pay, and can tell the leaders if a payout looks wrong.',
      'Leaders: New gig and Edit gig have a Payment section for the fee, the deposit and when the venue pays. Gig details shows whether the venue has paid, and Home tells you when a payment is late.',
      'Leaders can turn on Show each player their own pay on a gig, so each player sees just their own figure in Gig details.',
      'Leaders: Pay has a To collect list of gigs a venue still owes, and Split gig pay fills in from the gig\'s payment terms.',
      'New: Gig offers. Before you book a venue\'s date, ask the band In, Maybe or Out from the Calendar, for up to three dates, then tap Book it.',
      'Calendar shows a silver mark when a bandmate is busy, with their part, so you can pick a date everyone can make.',
      'Automatic reminders keep to your band\'s own time zone, between 9 AM and 9 PM.',
      'Menus, sheets and notes open more smoothly, and long setlists drag more easily.',
      'The Terms and Privacy policy are in the app now, under Home ⋮ → Privacy & data. New accounts agree when they sign up, and everyone else is asked once.',
      'Home ⋮ → Privacy & data: leave a band, delete a band you run, or delete your account, each with a clear confirm. Bandmates\' phones say what happened.',
      'New: lyrics in Stage mode. Paste a song\'s words in Song details, tap along once to time them, and on stage the current line lights up with a click and a count-in.',
      'Stage settings: the click, text size, get-ready bars and stomp-box or page-turner pedal buttons. Pinch the words to resize them.',
      'Tonight\'s show works with no signal: the gig, setlist, songs and notes you last opened stay on your phone, and changes send when the signal is back.',
      'A fresh look for the app\'s logo. Your phone\'s Home Screen icon updates after you add the app again, or when your phone refreshes it.'
    ] },
    { date: '2026-12-24', notes: [
      'New: Stage mode. Open a setlist, tap ⋮ → Stage mode, and play from your phone: one song at a time in big text, swipe or use a page-turner pedal for the next song, and the screen stays on.',
      'New: Print gig sheet, in a gig\'s ⋮ menu. One page with the times, where it is, notes and the setlist, to print or save as a PDF.',
      'Booking a gig at a place you\'ve played? Played here before? fills in the venue, address, contact and times from your last gig there.',
      'Help & tutorials: every lesson is open to everyone. Lessons for a band\'s owner or admins say Leader task, so you can learn them for any band you run.',
      'Search in Help understands everyday words: try venmo, pedal, print or availability.',
      'Names, song titles and notes show exactly as your bandmates typed them, on every phone.',
      'A new Help & tutorials: pick I play in a band or I run a band and Up next shows the next lesson to watch, with your progress. Lessons you\'ve watched get a tick, and new ones say New. There\'s a row of what the app does best, and a new Gig night section for the night itself.',
      'New lesson: Change or cancel a gig.',
      'Flyers: the poster fills the screen. Tap the logo, band name or gig details to move them or change their size, and each size (post, story, print) keeps its own layout.',
      'Flyers: a ticket link in Edit words now goes on the poster as a QR code fans can scan. Turn it off in ⋮.',
      'Flyers: ⋮ → Layouts sets up the whole poster in one tap, like Logo in the corner or Everything at the foot, and ⋮ → Start from a past flyer copies the look of any flyer you\'ve made.',
      'Story flyers keep the logo and words clear of the top and bottom of the screen, where Instagram and Facebook put their own buttons.',
      'Song titles with an old capital after an apostrophe, like Don\'T, are fixed by themselves now, in Songs and in setlists. Pasted song lists are fixed too.',
      'Songs shows when the online lookup is done and how many details are filled. See what\'s left lists each song with only the details it still needs; tap one to add it.',
      'Find missing details now asks again for songs the lookup service was too busy to answer, instead of counting them as not found.'
    ] },
    { date: '2026-12-17', notes: [
      'The app has a new name: ' + BRAND.name + '. Your bands, messages, songs and pay are all where you left them.',
      'New in Help & tutorials: Show me. Tap it next to a lesson and the app walks you through it on your own screen, one step at a time, with a gold ring on what to tap and a voice reading each step. Tap Exit to stop.',
      'New lesson: How to pay me. "Switch bands" is now "Start or join a second band, and switch between them".',
      'Voting on rehearsal dates: the answer you tap (Yes, Maybe or Can\'t) now fills in with its colour, so you can see what you picked.',
      'Mark unavailable: Save is gold now. Red is only for deleting.',
      'Uploading a logo or band photo that\'s small? The app tells you it may look blurry and what size to use, and still saves it.',
      'Pay is tidier: + New pay entry (a raised gold button with a banknote), Who\'s owed and the Pay log are three buttons, and each opens as a sheet like every other menu.',
      'Leaders can fix a payout after the fact: Edit payout keeps every payment, asks what changed, and shows anyone already paid what they\'re still owed (or were overpaid).',
      'When a payout changes, the bandmates whose cut moved are told what changed and why. Payments can be edited too.',
      'Something wrong with your pay? Tap "Something\'s wrong with this payout?" on the gig and the bandleader gets your note.',
      'Menus and forms on every tab now look the same: a gold title with ✕ at the top, gold labels, and the calendar key opens as a sheet.',
      'Brighter tab icons: Songs is a gold record, and Mates shows a band on stage, brightened in dark mode so it stands out.',
      'In dark mode, menus and forms are a brighter royal blue, so white text stands out. Pay\'s Who\'s owed and Your cut cards are easier to read.',
      'Buttons and titles use everyday capitals: Add new song, Sign out, Share setlist.',
      'Tap a profile photo on Mates or in Chat and it opens full screen. On your own photo, Reframe my photo lets you move and zoom the picture you already have.',
      'Save stays dimmed until you change something; close with unsaved changes and the app asks before throwing them away.'
    ] },
    { date: '2026-12-11', notes: [
      'Every ⋮ menu is now the same sheet from the bottom of the screen: Home, Chat, a conversation and Calendar match Songs, Setlists, Mates and Pay.',
      'Home ⋮ is grouped (Help, Band, Make it yours, Me, Bands, About), with Help & tutorials at the top.',
      'New to a band? Home shows "New here? Watch the quick overview" for your first two weeks. Not now hides it.',
      'Pay: Band total and Your cut stay at the top while you scroll. Who\'s owed is one line you tap to open.',
      'Split gig pay: when someone gets more or less than one share, or a flat amount, pick why (Ran sound, Brought the PA / gear…, or Other). Everyone sees the reason on the payout and in their pay history.',
      'Pay no longer counts a bandmate twice after they move over from the original app.',
      'Anyone with an account can start a band now: tap Create my band, no approval needed. Each account can start up to 3 bands.'
    ] },
    { date: '2026-12-10-2', notes: [
      'Inviting someone? The invite sheet has Text it next to Copy link: it opens your messages with the invitation and link ready to send.',
      'Schedules, the song library and pay logs shared to band chat read cleanly on a phone, like setlists: no all-caps title or long lines.',
      'The last ALL-CAPS buttons are gone: Open in Maps, Delete / Keep it, the update banner and the rest now use normal capitals.',
      'Pay is tidier: one + New pay entry button opens Split gig pay or Request reimbursement. Pay report, How to pay me, Past gigs and your requests are in Pay ⋮, and an empty Pay log says so.',
      'Split gig pay keeps its title and ✕ at the top while you scroll the form.',
      'Contacts has one Show picker (Promoter, Venue…) instead of a row of buttons.',
      'Chat ⋮ is in every band, with Search chats and Shared items.',
      'Show night puts the setlist first.',
      'Another band you play in has a gig today? Its line on Home takes you to that band\'s Home, and its ✕ hides it for the day.'
    ] },
    { date: '2026-12-10', notes: [
      'Pay: bought something for the band? Pay ⋮ → Ask to be paid back, with a receipt photo from your camera or gallery. A bandleader approves it from the notice on Home.',
      'Pay ⋮ → How to pay me: save your Venmo, Cash App, PayPal or Zelle so a bandleader knows where to send your pay. The money moves in those apps; the app only records it.',
      'Bandleaders can cancel a gig or a rehearsal from its ⋮ menu. It stays on the calendar marked canceled, and the bandmates you pick get a notice.',
      'Contacts: phone numbers format as you type, a spoken email is tidied right away, the preferred way to reach someone comes first, and Copy puts an email address on your clipboard.',
      'A gig with a setlist shows ♫ View setlist. A new setlist for a gig takes the gig\'s name, and each gig has one setlist.',
      'Setlists shared to band chat read cleanly on a phone: no all-caps title or long lines.',
      'Buttons and labels across the app use normal capitals instead of ALL CAPS, and the calendar key sits on the left of the Calendar header.',
      'Pop-ups and ⋮ menus have one calmer look: a lighter blue sheet, every heading in one colour, your details in white, and one gold button for the main thing to do. Empty details say Not set, and all of it is easier to read in light mode.',
      'Home: the logo and band photo are larger. The Next rehearsal / Next gig boxes are slimmer and reach almost to the screen edges, with only a thin line of blue around them, and when an announcement is posted more of the photo still shows.',
      'Bandleaders: Change logo and Change band photo are now in the Home ⋮ menu, so nothing covers your logo or photo. A new band\'s empty Home says Add your logo and Add a band photo; tap either to start.',
      'New lesson in Help & tutorials: Adding photos and images. Your logo, band photo, your own profile photo and flyer photos, and who can change each.',
      'Profile photos: Mates and Chat now call your picture your profile photo. If you don\'t have one yet, Mates offers Add photo (or Not now), and tapping your own photo shows it large with Change my profile photo.',
      'Opening the app no longer flashes an old message at the top; only messages that arrive while the app is open pop up.',
      'Song details: Find missing details now saves what you tick with one tap (Save 2 details to the song) and tells you what was saved. Find lyrics works the same way and also finds the song\'s page on Genius.',
      'Song titles typed without apostrophes, like Aint Talkin Bout Love, are found online too.',
      'Song tempos (BPM) now come from Deezer, filling only blanks: a tempo your band typed is never replaced.',
      'Find missing details shows a clear card for Length, BPM and Lyrics first, each marked Found, Already set, Different or Not found. More tempos are found, even for titles copied from a YouTube video, and a tidier title is offered for you to tick.',
      'Titles with an apostrophe keep the right capitals: Don\'t Stop Believin\', not Don\'T Stop Believin\'.',
      'Find missing times on a setlist says where each time came from.',
      'Every event type has one name and one icon in the calendar key, + Event, Agenda and the filter: Gig, Rehearsal, Blackout, Custom and Personal. Personal events are still seen only by you.',
      'Calendar has a fresh look: the month name in gold, gig days in gold and rehearsal days in blue with a bar underneath, today in a gold circle, and days already gone dimmed. Light mode is easier to read too.'
    ] },
    { date: '2026-12-08-2', notes: [
      'Song lengths for well-known songs: Find looks for the original studio version and checks it against the official audio on YouTube, so most songs fill in by themselves. When there are several versions, pick the one you play.',
      'On a setlist, Find missing times now looks up songs that have no recording linked, saves the times it finds and offers version buttons with each length and year.',
      'Find lyrics also finds the song\'s page on Genius when no lyrics page is linked yet.',
      'Setlists start with the next gig\'s set, then later gigs and drafts. Past setlists are one tap away under Past setlists.',
      'Calendar\'s Agenda shows each date as a card that is easier to read at a glance.',
      'A bandmate who confirmed their original account now shows once in Mates and Chat, with their old photo and messages together.',
      'When an update is ready, the app tells you, so you\'re always on the newest version.',
      'Saving a flyer with Use it on future flyers ticked now keeps the catchphrase for next time before it says saved.'
    ] },
    { date: '2026-12-08', notes: [
      'What\'s New is here: Home ⋮ → What\'s New lists each update by date, newest first, and shows what changed since you last looked.',
      'Watch the overview takes you through all seven tabs at an easier pace, with a few close-ups and fewer step-by-step instructions. Create your band and Join your band are separate, matching cards right below it.',
      'Finish or close a tutorial video to return to the same place in the tutorial list and pick your next lesson.',
      'Adding or suggesting a song? Find shows a few versions with how long each runs, and fills in a blank length, artist and lyrics page. The version you pick also becomes the Practice recording if the song has none yet.',
      'Adding a song to a setlist or a rehearsal shows where it will go, and nothing is added until you tap Add. Then it tells you where it went, for example Added to Saturday Night · Set 2.',
      'Home shows when a song suggestion needs your vote or is ready for a band leader to review. Tap the notice to open Pending. Accept into Songs adds the song to the song list and tells you it was added.',
      'On Songs, tap Find missing details to check the whole library and fill matches together. Songs and setlist headers now show exact playing time and flag songs with no length.',
      'When more than one announcement is active, use the arrows or View all on Home. Hide for me only affects your Home. Band leaders can take a post down for everyone under More actions.',
      'Find fills a blank Duration with the recording\'s length, so it counts toward the setlist\'s playing time. If only the video\'s length is known, it says from video.',
      'A song without a lyrics link? Song details → Find lyrics fills it in when a lyrics page is known, or lets you choose between several. Find missing details skips lyrics once you have a link.',
      'In Songs, a linked video supplies the thumbnail when album art is unavailable.',
      'Calendar has Next gig with its date at the top: one tap jumps to the gig. Chat labels direct messages, and Mates separates the contact directory from band members.',
      'Logging gig pay? + Log Gig Pay now asks which gig, so the payout is dated and marked on that gig. Owners and admins can remove a payout logged by mistake.',
      'Got an invitation? The invitation screen now links to a short video, Got an invite? Join your band.',
      'Light mode is easier to read: clearer text, labels and buttons on all seven tabs.',
      'Starting a new band is by invitation for now. If you\'re joining a band, open the invitation link your bandleader sent you.'
    ] }
  ];

  // A second publish on the same day is dated '2026-12-08-2' (the build adds the number), so phones show it as new.
  var DATE = /^\d{4}-\d{2}-\d{2}(-[2-9])?$/;
  // Words that mean a note was written for the developer or the beta administrator, not for bandmates.
  var NOT_FOR_BANDMATES = [/index_r\d+/i, /\bupload\b/i, /build version/i, /\br9\d\d\b/, /\.html\b/i, /\.js\b/i, /firestore|firebase|rules?\b.*deploy/i,
    /beta dashboard/i, /betaAdmins|bandStarters|betaBands|betaParticipants|betaActivity/i, /\badministrator\b/i, /usage (data|monitoring)/i];

  /** The problems with a list of releases (empty when it's fine to publish). */
  function check(list) {
    var out = [], prev = null;
    if (!Array.isArray(list) || !list.length) return ['There are no release notes.'];
    list.forEach(function (r, i) {
      var label = 'Release ' + (i + 1) + ' (' + (r && r.date) + ')';
      if (!r || (r.date !== 'unreleased' && !DATE.test(r.date))) out.push(label + ': the date must be YYYY-MM-DD or \'unreleased\'.');
      if (r && r.date === 'unreleased' && i !== 0) out.push(label + ': only the newest release can be unreleased.');
      if (r && DATE.test(r.date) && prev && DATE.test(prev) && r.date >= prev) out.push(label + ': releases must be newest first, one entry per date.');
      if (!r || !Array.isArray(r.notes) || !r.notes.length) out.push(label + ': it has no notes.');
      (r && r.notes || []).forEach(function (n) {
        if (typeof n !== 'string' || n.length < 12 || n.length > 300) out.push(label + ': each note is one or two plain sentences.');
        NOT_FOR_BANDMATES.forEach(function (re) { if (re.test(n)) out.push(label + ': "' + n.slice(0, 50) + '…" is not written for bandmates (' + re + ').'); });
      });
      prev = r && r.date;
    });
    return out;
  }

  /** The same list with the unreleased entry dated (used by the builds). */
  function stamp(list, isoDate) {
    if (!DATE.test(isoDate)) throw new Error('stamp needs YYYY-MM-DD');
    // A second update on the same day is dated YYYY-MM-DD-2 (then -3…), so it stays newest and separate.
    var n = 1;
    list.forEach(function (r) {
      if (!r || typeof r.date !== 'string' || r.date.slice(0, 10) !== isoDate.slice(0, 10)) return;
      n = Math.max(n, r.date.length > 10 ? Number(r.date.slice(11)) : 1);
    });
    var dated = list.some(function (r) { return r && typeof r.date === 'string' && r.date.slice(0, 10) === isoDate.slice(0, 10); }) ? isoDate.slice(0, 10) + '-' + (n + 1) : isoDate;
    return list.map(function (r) { return r.date === 'unreleased' ? { date: dated, notes: r.notes.slice() } : r; });
  }

  /** Releases newer than the last one this person saw (all of them on a first visit). */
  function since(list, seenDate) {
    return list.filter(function (r) { return !seenDate || r.date === 'unreleased' || r.date > seenDate; });
  }

  /** "December 5, 2026" (or "Coming in this update" for an entry not yet published). */
  function label(date) {
    if (date === 'unreleased') return 'Coming in this update';
    var p = date.split('-').map(Number);
    var M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return M[p[1] - 1] + ' ' + p[2] + ', ' + p[0] + (p[3] ? ' (update ' + p[3] + ')' : '');
  }

  return { RELEASES: RELEASES, check: check, stamp: stamp, since: since, label: label };
});
