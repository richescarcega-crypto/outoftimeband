/**
 * OOT_HELP — Help & tutorials (Home ⋮): the lesson list and the player (moved out of index.html, Dec 9, tutorial track).
 *
 * The list (TUTORIALS-REORG, the bandleader, Dec 25: TUTORIALS-REORG.md): the overview first and big ("Watch first";
 * once watched it folds to one row), then the special features (HELP-FEATURES: js/oot-features.js, the Welcome page's
 * list, folded; the lessons that are only about one of them are listed there and nowhere else), then Your first steps,
 * then the headings in the order a band learns the app. The
 * "What … does best" poster shelf that sat under them is gone (HELP-SHELF-REVIEW, the bandleader, Dec 26: "get rid
 * of the thumbnails down below"). No role section: every lesson is for everyone, and a small Bandleader tag marks the ones whose main
 * step is done by whoever runs the band. START-HERE (the bandleader, Dec 25): Your first steps holds what a new member does
 * first on their own phone, with Set up your band at its top for the band's owners and admins only, and a progress
 * line ("2 of 5 done"); every lesson row has one design (a same-size tile, title, line, "▶ 1:16" or "☝ Show me").
 * Every video row says how long it is. Only lessons with a video are listed
 * (OOT_HELP_SHOW_PLANNED, a development preview, lists the planned ones too). Every topic shows to every band: the
 * lessons are for brand-new bands (the bandleader, Dec 12), so Members, invitations and roles sits under Running the band.
 * The first time someone opens Help, Your first steps is open; after that, the topic they had open (and the scroll) is kept.
 *
 * The player: ‹ Tutorials and a CC toggle above the video, the lesson title, the video, and a caption strip under it
 * (the lesson's .vtt, the cue that is playing, at most two lines). Captions are on by default. A lesson whose video
 * still has captions burned in (`burned: true`, until it is re-recorded) has no strip, and its CC shows off. The track
 * is loaded "hidden", so the browser never draws the captions a second time. When the video ends, an end panel offers
 * ▶ Next (the next lesson in the list's order), ↺ Replay and ‹ All tutorials.
 *
 * Each lesson's `rev` is the first 8 hex digits of its .mp4's SHA-1, so phones fetch a re-recorded lesson instead of a
 * cached one; `len` is its length (m:ss); the poster is tutorials/posters/<file name>.jpg, a payoff frame near the end
 * (tools/tutorials/posters.mjs makes both and checks them; the HELP1 test checks them too).
 */
(function (root, factory) {
  var node = typeof module === 'object' && module.exports;
  var api = factory(node ? require('./oot-brand.js') : root.OOT_BRAND);   // the product's name (js/oot-brand.js)
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_HELP = api;
})(typeof self !== 'undefined' ? self : this, function (BRAND) {
  'use strict';
  var NAME = (BRAND && BRAND.name) || 'the app';

  var LEADER = 'leader', ALL = 'everyone';
  // HELP-LEADER-TASK (Rich, Dec 22: "don't lock anybody out"): every lesson is open to everyone. A lesson whose main step
// is done by a band's owner or admins carries a quiet "Bandleader" tag ("Leader task" until TUTORIALS-REORG) (a role is per band: a musician in one band
// can run another); other lessons carry no tag.
  // HELP-KEYWORDS (request 401, Dec 22): the everyday words musicians type, so search finds a lesson by what it does,
  // not only by its title ("print", "pedal", "venmo", "availability" found nothing before).
  var KEYWORDS = {
    overview: 'tour intro introduction what is gigline features',
    // START-HERE (Dec 25): one walkthrough for the Home Screen and phone alerts (the old 'install' and 'alerts').
    'phone-setup': 'push notification alerts install home screen add to home screen iphone android safari share app icon buzz lock screen test',
    notifications: 'alerts reminders mute quiet on stage do not disturb settings bell',
    'quick-start': 'leader new band setup first steps begin',
    'profile-photo': 'picture avatar portrait face selfie',
    invite: 'add member join link text email bandmate musician',
    'gig-day': 'tonight show night load in soundcheck directions map gig sheet print got it',
    'gig-offer': 'offer inquiry hold request venue asked are you free in out book it delete',
    'book-gig': 'add gig new show booking date venue',
    'change-gig': 'edit cancel update time load in got it',
    'propose-rehearsal': 'rehearsal vote poll practice date availability when',
    unavailable: 'availability busy away vacation blackout cant make out of town',
    'phone-calendar': 'google calendar apple calendar outlook subscribe sync export ics',
    'bandmate-busy': 'busy bandmate conflict sub available personal event agenda clash',
    'share-rehearsal': 'send rehearsal text practice',
    'propose-song': 'vote request suggest idea new song cover',
    'add-song': 'song library recording youtube lyrics key tempo bpm chart',
    'import-songs': 'paste list spreadsheet csv bulk copy',
    'fill-details': 'tempo bpm length duration lyrics key autofill tap tempo missing',
    'build-setlist': 'set list order running time sets break',
    'publish-setlist': 'send setlist share band publish',
    'republish-setlist': 'update setlist changed resend revision',
    'stage-setlist': 'print pdf gig mode stage mode big text pedal page turner airturn bluetooth screen on share text email',
    chat: 'message dm text talk group search',
    flyer: 'poster promo social instagram facebook advert graphic',
    announcement: 'news notice pin message band',
    'band-look': 'logo picture photo brand image',
    'change-role': 'admin owner permission leader promote',
    'remove-member': 'kick leave former member',
    'cancel-invite': 'invite link revoke undo',
    'sub-gig': 'substitute fill in dep stand in guest player',
    pay: 'money split payout cut share fee cash',
    'pay-me': 'venmo zelle paypal cash app payment details bank',
    'pay-open': 'money private open see fee pay log payout who sees visibility share bandmates',
    'settle-up': 'paid owed mistake wrong amount reimburse',
    contacts: 'phone number call text email venue',
    'second-band': 'another band switch multiple bands',
    assistant: 'riffley assistant ai type say speak voice dictate fill form automatic',
    feedback: 'bug problem idea suggestion report help contact',
    // TUTORIALS-REORG (Dec 25): lessons planned for the new features (hidden until filmed or given a Show me).
    'band-pictures': 'home photo band pictures images choose picture background',
    'invite-again': 'resend invite again link not joined reminder expired',
    'setlist-permission': 'who can edit setlists permission change setlist',
    'personal-event': 'personal event only me private appointment busy',
    'answer-offer': 'gig offer in out yes no answer reply available',
    'lyrics-import': 'lyrics folder files chordpro word pdf text csv excel spreadsheet dropbox drive import',
    'lyrics-timing': 'match fix lyrics timing scroll speed sync set the timing',
    'vote-song': 'vote song suggestion thumbs yes no',
    'find-your-way': 'find way around tabs menu three dots red mark badge bell notices start new basics help',
    musicians: 'musician member player bandmate what do i do offer answer practice gig pay basics new',
    'stage-mode': 'gig mode gig setup stage mode full screen fullscreen lyrics scroll scrolling teleprompter count in click metronome pedal stomp box airturn bluetooth big text',
    'play-along': 'play along practice practise home scrolling lyrics teleprompter karaoke words',
    'offline-show': 'offline no signal wifi venue no internet airplane',
    'leave-band': 'leave band quit delete account remove me close account'
  };
  // HELP-COMBINATION (request 402, Dec 22): what each lesson does, in one line under its title.
  var DESC = {
    overview: 'An app for the whole band: plan it once, everyone knows what\'s next.',
    'find-your-way': 'The tabs, the red marks, the bell, the three dots and Help.',
    musicians: 'One gig, from the offer to getting paid, on a musician\'s phone.',
    'phone-setup': 'Add it to your Home Screen, then turn on alerts and test them.',
    notifications: 'What reminders and red marks mean, and how to choose which alerts you get.',
    'quick-start': 'Your first songs, first gig and invites, in order.',
    'profile-photo': 'So bandmates know who\'s who in Chat and Mates.',
    invite: 'Send a link by text, email or any app, and see what your bandmate sees when they join.',
    'gig-day': 'Tonight\'s times, directions and Got it on one screen.',
    'gig-offer': 'Ask the band who\'s free for an offered date, then book it in one tap.',
    'book-gig': 'Pick the date, add the venue and times, and the whole band sees it.',
    'change-gig': 'Tell the band what changed and see who tapped Got it.',
    'propose-rehearsal': 'Offer a few dates, everyone votes, book the winner.',
    unavailable: 'Block out dates so nobody books you by mistake.',
    'phone-calendar': 'Every gig and rehearsal in your phone\'s calendar app.',
    'bandmate-busy': 'See who\'s busy before you book a gig that day.',
    'share-rehearsal': 'Send the rehearsal details by text or chat.',
    'propose-song': 'Suggest a song and the band votes on it.',
    'add-song': 'The recording, lyrics page, length and tempo in one place.',
    'import-songs': 'Paste a whole song list at once.',
    'fill-details': 'Add a detail the app couldn\'t find, like a tempo with Tap tempo.',
    'build-setlist': 'Put songs in order and see the running time.',
    'publish-setlist': 'Everyone gets the same setlist on their phone.',
    'republish-setlist': 'Swap a song; the band sees what changed.',
    'stage-setlist': 'Print it, save it as images or a file, or send it as a message.',
    chat: 'Band chat and one-to-one messages, in the app.',
    flyer: 'A poster made from the gig, ready for socials.',
    announcement: 'A notice at the top of everyone\'s Home.',
    'band-look': 'Your logo and band photo, across the app.',
    'change-role': 'Make someone an admin, so they can help run the band.',
    'remove-member': 'Take someone off the band\'s list.',
    'cancel-invite': 'Stop an invitation link nobody has used.',
    'sub-gig': 'A sub sees the gig, not the band\'s pay or contacts.',
    pay: 'Shares, flat amounts and the reasons, for all to see.',
    'pay-me': 'Tell the band how you\'d like to be paid.',
    'pay-open': 'Each person sees their own pay, or bandmates see it all.',
    'settle-up': 'Mark people paid, or report a pay mistake and fix it.',
    contacts: 'Call, text or email from the band\'s contact list.',
    'second-band': 'Join or start another band, and switch between them.',
    assistant: 'Say or type what you need; it fills in the form for you.',
    feedback: 'Tell us what works and what doesn\'t.',
    'band-pictures': 'Choose Home\'s band photo from the photos your band already has.',
    'invite-again': 'Someone hasn\'t joined yet? Send the link again, or a fresh one.',
    'setlist-permission': 'Decide who in the band can change setlists.',
    'personal-event': 'Your own plans, private to you; bandmates only see you\'re busy.',
    'answer-offer': 'Say if you\'re in or out, so your bandleader can book it.',
    'lyrics-import': 'PDF, Word, text, a spreadsheet and more, matched to your songs.',
    'lyrics-timing': 'Tap along once, and the lyrics scroll in time with the song.',
    'vote-song': 'Say yes or no to a song a bandmate suggested.',
    'stage-mode': 'One song, from adding its lyrics to watching them scroll at the gig.',
    'play-along': 'Practice at home: the lyrics scroll with the recording.',
    'offline-show': 'Weak signal at the venue? Tonight\'s gig and setlist are still on your phone.',
    'leave-band': 'Step out of one band, or close your account for good.'
  };
  // TUTORIALS-REORG (Dec 25): the role paths ("I play in a band" / "I run a band") are gone, at the bandleader's ask.

  // Lessons recorded lately: marked New for 30 days, until watched.
  var ADDED = { 'bandmate-busy': '2026-12-24', 'change-gig': '2026-12-21', 'pay-me': '2026-12-17' };
  function isNew(id, now) { var a = ADDED[id]; if (!a) return false; var t = Date.parse(a + 'T12:00:00'); return (now || Date.now()) - t < 30 * 864e5; }
  var AUD = { leader: 'Bandleader', everyone: '' };
  var audPill = function (l) { return AUD[l.aud] ? '<span class="hlp-aud hlp-aud-' + l.aud + '">' + AUD[l.aud] + '</span>' : ''; };
  // TUTORIALS-REORG (the bandleader, Dec 25; docs/audit/2026-11-29-app-audit/TUTORIALS-REORG.md): Your first steps and nine more
  // headings after the overview, in the order a new musician or bandleader learns the app. `title` is what Help shows today and what the
  // lesson before it says in its last line ("Next: <title>.", HARD RULE 2, test TS1). `newTitle` is the agreed,
  // action-led title: when a lesson is re-filmed, its `title` becomes its `newTitle` in the same change that installs
  // the re-filmed lesson before it (whose last line names it). A lesson without `file` isn't recorded yet: it's hidden
  // (only a Show me walkthrough lists it), never shown as a dead "Coming soon" row. The filming queue is LESSONS-STATUS.md.
  var TUTORIALS = {
    overview: { id: 'overview', title: 'Watch the overview', sub: 'An app for the whole band: plan it once, everyone knows what\'s next.', aud: ALL,
      file: 'tutorials/overview', len: '9:10', rev: '5edb8405', burned: false },   // narrated, no captions in the picture
    topics: [
      // FIRST-VIDEOS (Dec 29): the short films to watch first, right under the overview's gold card, in the order each
      // one names the next. The Stage mode lesson is listed here, not under its own heading, so nothing is listed twice.
      { id: 'first', title: 'Videos to get started', lessons: [
        { id: 'find-your-way', title: 'Find your way around', aud: ALL },
        { id: 'musicians', title: 'What musicians do in ' + NAME, aud: ALL },
        { id: 'stage-mode', title: 'Scroll your lyrics on stage, start to finish', aud: ALL }
      ] },
      // START-HERE (the bandleader, Dec 25: "Go with your recommendation"; TUTORIALS-REORG.md): what a new member does
      // first, on their own phone. Owners and admins also see Set up your band at the top (JOB_GROUPS' leadOnly); it
      // stays under Your band & members for everyone. Find anything needs no row (Help's search box is it), and the
      // Assistant stays out of the catalogue until it's live.
      { id: 'start', title: 'Your first steps', lessons: [
        // 'start-band' (Create your band) and 'invited' (Got an invite?) retired Dec 13 (second-band and invite teach them).
        { id: 'phone-setup', title: 'Get ' + NAME + ' on your phone or tablet', aud: ALL },   // Show me: Home Screen, then alerts ('install', 'alerts': ALIASES)
        { id: 'profile-photo', title: 'Add your profile photo', aud: ALL, file: 'tutorials/profile-photo', len: '1:16', rev: 'a7d863d5', burned: false },
        { id: 'unavailable', title: 'Mark the dates you can\'t make', aud: ALL },
        { id: 'pay-me', title: 'Tell the band how to pay you', aud: ALL, file: 'tutorials/pay-me', len: '1:16', rev: 'c5f28cf3', burned: false }
      ] },
      // STAGE-FIRST (request 504, Rich Dec 28: "one of the better features of this app … it needs to be promoted and
      // highlighted"): everything about lyrics that scroll, in one heading right under Your first steps.
      { id: 'stage', title: 'Gig mode & scrolling lyrics', lessons: [   // the whole road ('stage-mode') is in Videos to get started
        { id: 'lyrics-import', title: 'Import your lyrics files', aud: ALL },   // LYR-FOLDER
        { id: 'lyrics-timing', title: 'Set lyrics to scroll', aud: ALL },
        { id: 'play-along', title: 'Practice a song with scrolling lyrics', aud: ALL }
      ] },
      { id: 'band', title: 'Your band & members', lessons: [
        { id: 'quick-start', title: 'Set up your band: songs, a gig, invites', aud: LEADER },
        { id: 'band-look', title: 'Add your band\'s logo and photo', aud: LEADER, file: 'tutorials/band-look', len: '2:22', rev: 'f5878a37', burned: false },
        { id: 'band-pictures', title: 'Pick the Home photo from your band photos', aud: LEADER },
        // Dec 13: the first bandleader lesson. Includes the bandmate's side: the invite page, an account, Join band.
        { id: 'invite', title: 'Invite your musicians', aud: LEADER, file: 'tutorials/invite', len: '2:43', rev: '31220d00', burned: false },
        { id: 'invite-again', title: 'Send an invitation again', aud: LEADER },   // INVITE-FOLLOWUP
        // Dec 14: photos and mates retired, Dec 13: roles became three lessons (their old ids open these: ALIASES).
        { id: 'change-role', title: 'Make someone an admin', aud: LEADER, file: 'tutorials/change-role', len: '1:32', rev: 'f7b2f6b8', burned: false },
        { id: 'remove-member', title: 'Remove someone from the band', aud: LEADER, file: 'tutorials/remove-member', len: '1:49', rev: '300c9c73', burned: false },
        { id: 'cancel-invite', title: 'Cancel an invitation', aud: LEADER, file: 'tutorials/cancel-invite', len: '1:18', rev: '879c8a7c', burned: false },
        { id: 'setlist-permission', title: 'Choose who can edit setlists', aud: LEADER },
        { id: 'contacts', title: 'Call, text or email from band contacts', aud: ALL, file: 'tutorials/contacts', len: '2:32', rev: '3e3f3297', burned: false }
      ] },
      { id: 'cal', title: 'Calendar & rehearsals', lessons: [
        { id: 'phone-calendar', title: 'Put band dates in your phone\'s calendar', aud: ALL, file: 'tutorials/phone-calendar', len: '3:02', rev: '1b264cf4', burned: false },
        { id: 'personal-event', title: 'Add a personal event only you see', aud: ALL },
        // TUT-BUSY (Dec 24): BUSY-MARK, the silver mark, the day's busy card, the note before booking, Agenda's Busy row.
        { id: 'bandmate-busy', title: 'See when a bandmate is busy', aud: ALL, file: 'tutorials/bandmate-busy', len: '1:20', rev: 'bb4f3a67', burned: false },
        { id: 'propose-rehearsal', title: 'Find a rehearsal date everyone can make', aud: ALL, file: 'tutorials/propose-rehearsal', len: '2:38', rev: 'b1d035d9', burned: false },
        { id: 'share-rehearsal', title: 'Send a rehearsal\'s details', aud: ALL, file: 'tutorials/share-rehearsal', len: '1:17', rev: 'c04b2f6a', burned: false }
      ] },
      { id: 'gigs', title: 'Gigs', lessons: [
        // TUT-OFFER (Dec 25): GIG-OFFER is live. Send the offer, read the answers, book it (or delete it).
        { id: 'gig-offer', title: 'Send a gig offer, then book it', aud: ALL, file: 'tutorials/gig-offer', len: '2:01', rev: '61df8ce3', burned: false },
        { id: 'answer-offer', title: 'Answer a gig offer', aud: ALL },
        { id: 'book-gig', title: 'Book a gig', aud: LEADER, file: 'tutorials/book-gig', len: '1:11', rev: 'a4407b6c', burned: false },
        // Request 307 (tutorial proposal, approved Dec 17): the change-and-cancel video, filmed Dec 14.
        { id: 'change-gig', title: 'Change or cancel a gig', aud: LEADER, file: 'tutorials/change-gig', len: '2:21', rev: 'cd4af5bd', burned: false },
        { id: 'sub-gig', title: 'Bring in a sub for a gig', aud: LEADER, file: 'tutorials/sub-gig', len: '2:42', rev: '089187b2', burned: false },
        { id: 'flyer', title: 'Make and share a gig flyer', aud: ALL, file: 'tutorials/flyer', len: '3:32', rev: 'fb3889c8', burned: false }
      ] },
      { id: 'songs', title: 'Songs', lessons: [
        { id: 'import-songs', title: 'Import or paste songs', aud: ALL, file: 'tutorials/import-songs', len: '2:16', rev: '55ee1539', burned: false },
        { id: 'add-song', title: 'Add a song with its recording and lyrics', aud: ALL, file: 'tutorials/add-song', len: '1:44', rev: '6d1213ad', burned: false },
        { id: 'fill-details', title: 'Fill in missing song details', aud: ALL, file: 'tutorials/fill-details', len: '1:31', rev: '27c397c2', burned: false },
        // SUGGEST-SONG-TITLE: the Songs ⋮ menu's own label.
        { id: 'propose-song', title: 'Suggest a song', aud: ALL, file: 'tutorials/propose-song', len: '2:24', rev: '9cf0b6fc', burned: false },
        { id: 'vote-song', title: 'Vote on a suggested song', aud: ALL }
      ] },
      { id: 'sets', title: 'Setlists', lessons: [
        { id: 'build-setlist', title: 'Build a timed setlist', aud: LEADER, file: 'tutorials/build-setlist', len: '2:24', rev: 'eaf0c78d', burned: false },
        // Dec 14: the old "Share your setlist" became three lessons (TUT-RECUT). 'share-setlist' opens the first (ALIASES).
        { id: 'publish-setlist', title: 'Send the setlist to the band', aud: LEADER, file: 'tutorials/publish-setlist', len: '1:29', rev: 'c19b4db0', burned: false },
        { id: 'republish-setlist', title: 'Change a setlist and send it again', aud: LEADER, file: 'tutorials/republish-setlist', len: '2:27', rev: 'c8079cec', burned: false }
      ] },
      { id: 'night', title: 'Gig night', lessons: [
        { id: 'gig-day', title: 'Find everything for tonight\'s gig', aud: ALL, file: 'tutorials/gig-day', len: '0:50', rev: '38651dd2', burned: false },
        { id: 'stage-setlist', title: 'Print or share a setlist', aud: ALL, file: 'tutorials/stage-setlist', len: '1:47', rev: '7b3db6dc', burned: false },
        { id: 'offline-show', title: 'Play the show with no signal', aud: ALL }
      ] },
      { id: 'talk', title: 'Chat & announcements', lessons: [
        { id: 'chat', title: 'Band chat and direct messages', newTitle: 'Message the band or one bandmate', aud: ALL, file: 'tutorials/chat', len: '2:47', rev: '85c17ea1', burned: false },
        { id: 'announcement', title: 'Post an announcement', aud: LEADER, file: 'tutorials/announcement', len: '1:59', rev: 'c17a8079', burned: false }
      ] },
      { id: 'pay', title: 'Getting paid', lessons: [
        // Dec 12: "Gig pay and band contacts" became two lessons. Pay: shares, who played, why, How to pay me, settle up.
        { id: 'pay', title: 'Split the gig pay', aud: LEADER, file: 'tutorials/pay', len: '1:58', rev: '1a81c022', burned: false },
        { id: 'settle-up', title: 'Mark people paid, or report a pay mistake', aud: ALL, file: 'tutorials/settle-up', len: '3:12', rev: 'ad89a367', burned: false },
        // PAY-OPEN-SETTING (request 433, Dec 24): a Show me walkthrough for now.
        { id: 'pay-open', title: 'Choose who sees the band\u2019s money', aud: LEADER }
      ] },
      { id: 'account', title: 'Your bands & account', lessons: [
        { id: 'notifications', title: 'Read reminders and choose your alerts', aud: ALL, file: 'tutorials/notifications', len: '2:27', rev: '7be0c49e', burned: false },
        { id: 'second-band', title: 'Start or join another band', aud: ALL, file: 'tutorials/second-band', len: '4:48', rev: 'fad5d126', burned: false },
        // ASSIST-LESSON-HELP-ROW (Dec 27, the bandleader: of course it goes in Help; its place set by a three-designer
        // review). Last under Your bands & account, after second-band: it's opened from Home ⋮ like this heading's other
        // rows, it shortcuts forms taught earlier, and its closing line ("That's the last lesson") stays true only as the
        // last video. Bandleader pill: the film books a gig. Listed only where the Assistant is offered (the same switch
        // as Home ⋮ → Assistant), so no one is taught a feature their app doesn't have.
        { id: 'assistant', title: 'Ask Riffley to fill in a form', aud: LEADER, file: 'tutorials/assistant', len: '1:59', rev: 'adb85d54', burned: false,
          when: function () { return !!(typeof window !== 'undefined' && window.OOT_ASSIST_UI && window.OOT_ASSIST_UI.offered()); } },
        { id: 'leave-band', title: 'Leave a band or delete your account', aud: ALL },
        { id: 'feedback', title: 'Send feedback', aud: ALL }
      ] }
    ]
  };

  // ── Pure helpers (unit tested in workspace-proof/test/help.unit.test.mjs) ──────────────────────────────────────────
  /** 105.9 → "1:45": rounded DOWN, as every video player shows a length (LEN-FLOOR, Dec 27: the overview's card read
   *  9:11 for a 9:10 video). Lengths in TUTORIALS must equal fmtLen of the file (help.unit HELP-U2, posters.mjs). */
  function fmtLen(sec) { var s = Math.floor(Number(sec) || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  /** The poster of a lesson: its file's name in tutorials/posters/. */
  function posterOf(l) { return l && l.file ? l.file.replace(/^tutorials\//, 'tutorials/posters/') + '.jpg' : ''; }
  /** Is this topic listed for this band? */
  /** Is this lesson listed? (recorded, or the planned-lessons preview is on) */
  // SUB-HELP (Dec 30): a lesson that teaches something only some roles can do names that permission, and Help doesn't
  // list it (nor search, nor a video's Next) for a role without it: the same table the app hides the controls by
  // (js/oot-band-access.js PERMISSIONS, checked against firestore.rules). Lessons not named here need nothing beyond
  // being in the band, or are leaders' lessons shown to everyone with the Bandleader tag.
  var NEEDS = {
    'profile-photo': 'portrait.own', 'contacts': 'contacts.read',
    'add-song': 'library.create', 'import-songs': 'library.create', 'fill-details': 'library.create',
    'lyrics-import': 'library.create', 'lyrics-timing': 'library.create',
    'propose-song': 'suggestion.create', 'vote-song': 'suggestion.vote', 'propose-rehearsal': 'proposal.read',
    'gig-offer': 'gigOffer.create', 'answer-offer': 'gigOffer.read'
  };
  function roleMay(role, perm) {
    var A = typeof window !== 'undefined' ? window.OOT_BAND_ACCESS : null, who = A && A.PERMISSIONS && A.PERMISSIONS[perm];
    return !role || !who || who.indexOf(role) >= 0;   // no band role (solo) or no table: as before
  }
  function lessonShown(l, env) { if (NEEDS[l.id] && env && !roleMay(env.role, NEEDS[l.id])) return false;
    if (l.when) { try { if (!l.when()) return false; } catch (e) { return false; } } return !!l.file || !!(env && env.planned) || !!(typeof window !== 'undefined' && window.OOT_GUIDE && window.OOT_GUIDE.has(l.id)); }   // a walkthrough counts as ready
  // HELP-BY-TAB (Rich, Dec 12, option C): the list is grouped by the app's tabs, in tab-bar order, after a pink
  // Getting started. TUTORIALS keeps its plan topics (the lesson data); this map only says where each lesson is listed.
  // A recorded lesson not named here is listed under More at the end, so nothing ever goes missing.
  var GROUPS = [
    { id: 'start', title: 'Getting started', sub: 'Your first steps', ico: '🚀', c: '#e866b4', d: '#9c2f74', ids: ['find-your-way', 'musicians', 'phone-setup', 'profile-photo', 'invite', 'invite-again', 'notifications', 'quick-start'] },
    { id: 'home', title: 'Home', ico: '🏠', c: '#f5a623', d: '#936415', ids: ['gig-day', 'offline-show', 'band-look', 'band-pictures', 'announcement', 'second-band', 'assistant', 'leave-band', 'feedback'] },
    { id: 'cal', title: 'Calendar', ico: '📅', c: '#4f7bff', d: '#2f4a99', ids: ['phone-calendar', 'bandmate-busy', 'gig-offer', 'book-gig', 'change-gig', 'propose-rehearsal', 'share-rehearsal', 'flyer', 'sub-gig', 'unavailable', 'personal-event', 'answer-offer'] },
    { id: 'songs', title: 'Songs', ico: '📀', c: '#14b8a6', d: '#0c6e64', ids: ['propose-song', 'vote-song', 'add-song', 'import-songs', 'fill-details', 'lyrics-import', 'lyrics-timing', 'play-along'] },
    { id: 'sets', title: 'Setlists', ico: '🎵', c: '#9b6bff', d: '#5d4099', ids: ['build-setlist', 'publish-setlist', 'republish-setlist', 'stage-mode', 'stage-setlist', 'setlist-permission'] },
    { id: 'chat', title: 'Chat', ico: '💬', c: '#22b8e8', d: '#146e8b', ids: ['chat'] },
    { id: 'mates', title: 'Mates', ico: '', img: 'css/tab-mates.png', c: '#ff8a3d', d: '#995325', ids: ['change-role', 'remove-member', 'cancel-invite', 'contacts'] },
    { id: 'pay', title: 'Pay', ico: '💰', c: '#2fbf6a', d: '#1c7340', ids: ['pay', 'pay-me', 'settle-up', 'pay-open'] }
  ];
  // TUTORIALS-REORG (Dec 25): Your first steps, then nine headings in the order a band learns the app. The headings hold the
  // same lessons as TUTORIALS.topics, in the same order; a heading shows only lessons that are recorded (or have a Show
  // me walkthrough), and is dropped while empty.
  var JOB_GROUPS = [
    { id: 'first', title: 'Videos to get started', sub: 'Watch these first', ico: '▶', c: '#2f80ed', d: '#1c4d8f', feat: true },
    // Set up your band leads Your first steps for a band's owners and admins only (it's under Your band & members for all).
    { id: 'start', title: 'Your first steps', sub: 'Get set up', ico: '🚀', c: '#e866b4', d: '#9c2f74', lead: ['quick-start'] },
    { id: 'stage', title: 'Gig mode & scrolling lyrics', sub: 'Never lose your place', ico: '📜', c: '#b07f00', d: '#5e4300', feat: true },
    { id: 'band', title: 'Your band & members', ico: '🎸', c: '#f5a623', d: '#936415' },
    { id: 'cal', title: 'Calendar & rehearsals', ico: '📅', c: '#4f7bff', d: '#2f4a99' },
    { id: 'gigs', title: 'Gigs', ico: '🎤', c: '#7a5cff', d: '#45339b' },
    { id: 'songs', title: 'Songs', ico: '📀', c: '#14b8a6', d: '#0c6e64' },
    { id: 'sets', title: 'Setlists', ico: '🎵', c: '#9b6bff', d: '#5d4099' },
    // HELP-GIG-NIGHT (request 402): the show itself, in one place.
    { id: 'night', title: 'Gig night', ico: '🌙', c: '#d9487a', d: '#8a2449' },
    { id: 'talk', title: 'Chat & announcements', ico: '💬', c: '#22b8e8', d: '#146e8b' },
    { id: 'pay', title: 'Getting paid', ico: '💰', c: '#2fbf6a', d: '#1c7340' },
    { id: 'account', title: 'Your bands & account', ico: '👤', c: '#7a8aa6', d: '#495366' }
  ].map(function (g) { var tp = TUTORIALS.topics.filter(function (t) { return t.id === g.id; })[0]; g.ids = (g.lead || []).concat(tp ? tp.lessons.map(function (l) { return l.id; }) : []); return g; });
  /** Does this person run the band open now (owner or admin)? env.role is the band role Help was opened with. */
  function leads(env) { return !!(env && (env.role === 'owner' || env.role === 'admin')); }
  /** The tab a lesson happens on (from the by-tab groups), for the chip in the jobs layout. */
  function tabOf(id) {
    var names = { start: 'Home', home: 'Home', cal: 'Calendar', songs: 'Songs', sets: 'Setlists', chat: 'Chat', mates: 'Mates', pay: 'Pay' };
    var fix = { 'import-songs': 'Songs', 'band-look': 'Home', 'invite': 'Mates' };
    if (fix[id]) return fix[id];
    for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i].ids.indexOf(id) >= 0) return names[GROUPS[i].id];
    return '';
  }
  /** The special features (js/oot-features.js), when loaded. */
  function FEATURES() { return typeof window !== 'undefined' ? window.OOT_FEATURES : null; }
  function jobs(env) { return !(env && env.layout === 'tabs'); }
  /** The groups as listed: each with its shown lessons (empty groups dropped), then More for anything unmapped. */
  function groups(T, env) {
    var all = [], seen = {};
    T.topics.forEach(function (tp) { tp.lessons.forEach(function (l) { all.push(l); }); });
    var find = function (id) { for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i]; return null; };
    var out = (jobs(env) ? JOB_GROUPS : GROUPS).map(function (g) {
      var ls = [];
      g.ids.forEach(function (id) {
        if (g.lead && g.lead.indexOf(id) >= 0 && !leads(env)) return;   // Set up your band in Your first steps: leaders only
        var l = find(id); if (l) { seen[id] = 1; if (lessonShown(l, env)) ls.push(l); }
      });
      return Object.assign({}, g, { lessons: ls });
    });
    var rest = all.filter(function (l) { return !seen[l.id] && lessonShown(l, env); });
    out.push({ id: 'more', title: 'More', ico: '✨', c: '#7a8aa6', d: '#495366', lessons: rest });
    return out.filter(function (g) { return g.lessons.length; });
  }
  /** What Help lists under its topics: the groups without the lessons that live in the special features (HELP-FEATURES),
   *  so no lesson is listed twice. order() and Next keep every lesson: the films' last lines name them. */
  function listed(T, env) {
    var F = FEATURES(), home = F ? F.homed(env && env.role, api) : {};
    return groups(T, env).map(function (g) { return Object.assign({}, g, { lessons: g.lessons.filter(function (l) { return !home[l.id]; }) }); }).filter(function (g) { return g.lessons.length; });
  }
  /** The lessons as listed, in order (the overview first): Next follows this order. */
  function order(T, env) {
    var out = [T.overview], had = {};
    groups(T, env).forEach(function (g) { g.lessons.forEach(function (l) { if (l.file && !had[l.id]) { had[l.id] = 1; out.push(l); } }); });
    return out;
  }
  /** The playable lesson after `id` in the listed order, or null at the end. */
  function nextOf(T, id, env) { var o = order(T, env); for (var i = 0; i < o.length - 1; i++) if (o[i].id === id) return o[i + 1]; return null; }
  // Old lesson ids that still open something (a saved link, a Help bookmark): 'roles' was split three ways on Dec 13.
  // Dec 14: the retired photos and mates lessons (and their video names) open the lessons that replaced them.
  var ALIASES = { roles: 'change-role', 'share-setlist': 'publish-setlist', 'find-recording': 'add-song',
    photos: 'band-look', 'photos-images': 'band-look', mates: 'invite', 'members-roles': 'invite',
    install: 'phone-setup', alerts: 'phone-setup' };   // START-HERE (Dec 25): one walkthrough for both
  function byId(T, id) { if (id === 'overview') return T.overview; if (ALIASES[id]) id = ALIASES[id]; var hit = null; T.topics.forEach(function (tp) { tp.lessons.forEach(function (l) { if (l.id === id) hit = l; }); }); return hit; }
  function vttTime(s) { var p = String(s).trim().split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; }
  /** A .vtt's cues: [{ start, end, text }] (text keeps its own line breaks). */
  function parseVtt(text) {
    var out = [];
    String(text || '').replace(/\r/g, '').split(/\n\n+/).forEach(function (block) {
      var lines = block.split('\n'), i = lines.findIndex(function (x) { return x.indexOf('-->') >= 0; });
      if (i < 0) return;
      var m = /([\d:.]+)\s*-->\s*([\d:.]+)/.exec(lines[i]); if (!m) return;
      var t = lines.slice(i + 1).join('\n').trim(); if (t) out.push({ start: vttTime(m[1]), end: vttTime(m[2]), text: t });
    });
    return out;
  }
  /** The text of the cue playing at time t ('' between cues). */
  function cueAt(cues, t) {
    for (var i = 0; cues && i < cues.length; i++) {
      var c = cues[i], a = c.startTime != null ? c.startTime : c.start, b = c.endTime != null ? c.endTime : c.end;
      if (t >= a && t < b) return c.text;
    }
    return '';
  }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function src(l, ext) { return l.file + ext + (l.rev ? '?v=' + encodeURIComponent(l.rev) : ''); }
  function store(kind) { try { return kind === 'local' ? localStorage : sessionStorage; } catch (e) { return null; } }
  function get(kind, k) { try { var s = store(kind); return s ? s.getItem(k) : null; } catch (e) { return null; } }
  function set(kind, k, v) { try { var s = store(kind); if (s) s.setItem(k, v); } catch (e) {} }

  // ── Styles for what this module adds (the card, rows and topics keep their rules in index.html) ────────────────────
  var CSS = [
    '#oot-help .hlp-gico{flex:0 0 44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:22px;background:rgba(245,197,24,.14);border:1.5px solid #f5c518;}',
    // HELP-ROW-ONE-TAP (the bandleader, Dec 27: the ☝ tile and the round › on the right started the same thing; he chose
    // option A). One tile per way to learn, the same size and gold-bordered: the video's poster with a ▶ and its length,
    // or a navy ☝ SHOW ME tile. No round button on the right. A row with one tile is one button; a row with both has
    // two tile buttons side by side (watch, then Show me) and the rest of that row is not a button.
    '#oot-help .hlp-tiles{display:flex;gap:8px;flex:0 0 auto;}',
    '#oot-help .hlp-panel .hlp-tile{position:relative;flex:0 0 56px;width:56px;height:72px;margin:0;padding:0;border-radius:9px;box-sizing:border-box;border:2px solid #f5c518;font:inherit;}',
    '#oot-help button.hlp-tile{cursor:pointer;-webkit-appearance:none;appearance:none;}',
    '#oot-help button.hlp-tile:focus-visible{outline:3px solid #fff;outline-offset:2px;}',
    '#oot-help .hlp-gtile{display:flex;flex-direction:column;align-items:center;justify-content:center;background:#16306b;color:#f5c518;}',
    '#oot-help .hlp-gh{font-size:24px;line-height:1;}',
    '#oot-help .hlp-gw{margin-top:6px;font:400 9px/1 "Russo One",system-ui,sans-serif;letter-spacing:0;text-transform:uppercase;white-space:nowrap;color:#f5c518;}',
    '#oot-help .hlp-vtile{display:block;background:#0a1630;}',
    '#oot-help .hlp-vtile .hlp-thumb{position:absolute;inset:0;width:100%;height:100%;border-radius:7px;object-fit:cover;}',
    '#oot-help .hlp-pl{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);width:28px;height:28px;border-radius:50%;box-sizing:border-box;padding-left:2px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.92);color:#0d2050;font-size:12px;line-height:1;box-shadow:0 2px 6px rgba(0,0,0,.5);}',
    '#oot-help .hlp-tlen{position:absolute;right:3px;bottom:3px;padding:2px 4px;border-radius:4px;background:rgba(0,0,0,.78);color:#fff;font:700 10px/1 "Exo 2",system-ui,sans-serif;font-variant-numeric:tabular-nums;}',
    '#oot-help .hlp-tick{position:absolute;right:-8px;top:-8px;width:20px;height:20px;border-radius:50%;box-sizing:border-box;border:2px solid #2a4a8c;background:#3ddc84;color:#0d2050;font:700 11px/16px system-ui,sans-serif;text-align:center;}',
    '#oot-help .hlp-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0;}',
    '#oot-help .hlp-panel small.hlp-meta:empty{display:none;}',
    'body.light #oot-help .hlp-panel .hlp-tile{border-color:#d9a900;}',
    'body.light #oot-help .hlp-tick{border-color:#fff;background:#2fbf6e;color:#fff;}',
    '#oot-help .hlp-item small.hlp-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:4px;}',
    '#oot-help .hlp-aud{display:inline-block;border-radius:999px;padding:1px 8px;font-size:13px;font-weight:650;letter-spacing:.2px;}',
    '#oot-help .hlp-aud-leader{background:transparent;color:#cfe0ff;border:1px solid rgba(207,224,255,.5);}',
    '#oot-help .hlp-aud-everyone{background:rgba(74,158,255,.18);color:#cfe0ff;border:1px solid rgba(74,158,255,.55);}',
    '#oot-help .hlp-overview .hlp-aud{background:#0d2050;color:#f5c518;border-color:#0d2050;}',
    '#oot-help .hlp-len{font-variant-numeric:tabular-nums;}',
    '#oot-help .hlp-tab{display:inline-block;border-radius:6px;padding:1px 7px;font-size:11.5px;font-weight:650;background:rgba(255,255,255,.12);color:#e6eeff;border:1px solid rgba(255,255,255,.28);}',
    'body.light #oot-help .hlp-tab{background:#eef2f8;color:#2a3650;border-color:#c5cfdf;}',
    // HELP-SEARCH (Dec 21): one box finds lessons by any word in their name, group or tab.
    '#oot-help .hlp-list [hidden],#oot-help .hlp-find [hidden]{display:none !important;}',
    '#oot-help .hlp-find{position:relative;margin:12px 0 2px;}',
    '#oot-help .hlp-gate{position:absolute;left:12px;right:12px;bottom:12px;z-index:5;background:#10285e;border:1.5px solid rgba(143,194,255,.6);border-radius:16px;padding:14px;box-shadow:0 10px 30px rgba(0,0,0,.45);color:#e8efff;font-size:15px;line-height:1.4;}',
    '#oot-help .hlp-gate b{color:#fff;}',
    '#oot-help .hlp-gate p{margin:8px 0;}',
    '#oot-help .hlp-gate-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;}',
    '#oot-help .hlp-gate-btns button{min-height:44px;padding:8px 14px;border-radius:12px;font:inherit;font-weight:650;border:1.5px solid rgba(143,194,255,.6);background:transparent;color:#fff;}',
    '#oot-help .hlp-gate-btns .hlp-gate-switch{background:#f5c518;border-color:#f5c518;color:#14213d;}',
    'body.light #oot-help .hlp-gate{background:#fff;color:#1d2a44;border-color:#8a9bbd;}',
    'body.light #oot-help .hlp-gate b{color:#0d1b38;}',
    'body.light #oot-help .hlp-gate-btns button{color:#14213d;border-color:#8a9bbd;}',
    // ── Request 402 (the designers' combination): full-page Help, sticky search, paths, Up next, row descriptions (the shelf went Dec 26). ──
    '#oot-help{align-items:stretch;}',
    '#oot-help .hlp-card{width:min(600px,100vw);height:100%;max-height:100%;box-sizing:border-box;border-radius:0;border-top:0;border-bottom:0;padding:0 14px calc(env(safe-area-inset-bottom,0px) + 18px);}',
    '#oot-help .hlp-card.hlp-playing{height:100%;max-height:100%;padding-top:calc(env(safe-area-inset-top,0px) + 12px);}',
    '@media (min-width:700px){#oot-help{align-items:center;}#oot-help .hlp-card,#oot-help .hlp-card.hlp-playing{height:calc(100dvh - 40px);max-height:calc(100dvh - 40px);border-radius:18px;border:1px solid rgba(245,197,24,.45);}}',
    '#oot-help .hlp-top{position:sticky;top:0;z-index:4;background:inherit;margin:0 -14px;padding:calc(env(safe-area-inset-top,0px) + 12px) 14px 10px;border-bottom:1px solid rgba(143,194,255,.22);}',
    '#oot-help .hlp-top .hlp-head{margin-bottom:8px;}',
    '#oot-help .hlp-top .hlp-find{margin:0;}',
    '#oot-help .hlp-card.hlp-playing .hlp-top{position:static;margin:0;padding:0;border:0;background:transparent;}',
    '#oot-help .hlp-card.hlp-playing .hlp-top .hlp-find{display:none;}',
    // TUTORIALS-REORG: the overview hero. Big until watched ("Watch first"), then one row ("✓ Watched · Watch again").
    // The bandleader (Dec 25): "go with B but make the overview smaller": one short gold card, about a third of the first
    // build's height, so Your first steps and the headings show on a phone's first screen.
    '#oot-help .hlp-list .hlp-overview.hlp-hero,body.light #oot-help .hlp-list .hlp-overview.hlp-hero{display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;min-height:0;margin:12px 0 8px;padding:8px 10px 8px 8px;border-radius:16px;text-align:left;border:0;background:linear-gradient(135deg,#ffd53d,#f5c518 45%,#e2a900);color:#0d2050;box-shadow:0 4px 12px rgba(0,0,0,.28);font:inherit;cursor:pointer;}',
    'body.light #oot-help .hlp-list .hlp-overview.hlp-hero{box-shadow:0 3px 10px rgba(20,33,61,.16);}',
    '#oot-help .hlp-hpost{position:relative;flex:0 0 auto;}',
    '#oot-help .hlp-hero .hlp-hpost .hlp-thumb{display:block;width:56px;height:76px;border-radius:9px;object-fit:cover;object-position:center 35%;box-shadow:0 2px 6px rgba(0,0,0,.3);}',
    '#oot-help .hlp-hero .hlp-tx{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:3px;}',
    '#oot-help .hlp-first{align-self:flex-start;border-radius:999px;padding:2px 8px;background:#0d2050;color:#ffd84a;font:800 11px/1.2 system-ui,sans-serif;letter-spacing:.8px;text-transform:uppercase;}',
    '#oot-help .hlp-list .hlp-hero b,body.light #oot-help .hlp-list .hlp-hero b{font:400 18px/1.15 \'Russo One\',system-ui,sans-serif;color:#0d2050;}',
    '#oot-help .hlp-hero small.hlp-meta,body.light #oot-help .hlp-hero small.hlp-meta{margin:0;font-size:14px;color:#2a3550;font-weight:650;}',
    '#oot-help .hlp-hero .hlp-done{color:#0d5c2c;}',
    '#oot-help .hlp-hgo{flex:0 0 48px;width:48px;height:48px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#0d2050;color:#ffd84a;font-size:19px;box-shadow:0 2px 6px rgba(0,0,0,.3);}',
    '#oot-help .hlp-list .hlp-overview.hlp-hero.hlp-hero-done{padding:6px 10px 6px 6px;border-radius:14px;box-shadow:0 2px 8px rgba(0,0,0,.2);}',
    '#oot-help .hlp-hero-done .hlp-hpost .hlp-thumb{width:40px;height:54px;border-radius:7px;}',
    '#oot-help .hlp-hero-done .hlp-hgo{flex-basis:36px;width:36px;height:36px;font-size:14px;}',
    '#oot-help .hlp-list .hlp-hero-done b,body.light #oot-help .hlp-list .hlp-hero-done b{font-size:16px;}',
    '#oot-help .hlp-seg{display:flex;gap:4px;padding:4px;border-radius:14px;background:rgba(3,10,30,.35);}',
    '#oot-help .hlp-segb{flex:1 1 0;min-width:0;min-height:44px;padding:6px 8px;border:0;border-radius:11px;background:transparent;color:#e8efff;font:inherit;font-weight:700;font-size:15px;line-height:1.2;}',
    '#oot-help .hlp-segb[aria-selected="true"]{background:#f5c518;color:#14213d;box-shadow:0 2px 6px rgba(0,0,0,.25);}',
    '#oot-help .hlp-prog{display:flex;align-items:center;gap:10px;margin:12px 2px 10px;font-size:15px;font-weight:650;color:#fff;}',
    '#oot-help .hlp-bar{flex:1 1 auto;min-width:40px;height:8px;border-radius:99px;background:rgba(255,255,255,.2);overflow:hidden;}',
    '#oot-help .hlp-bar i{display:block;height:100%;border-radius:99px;background:#f5c518;}',
    '#oot-help .hlp-pcount{color:#cfe0ff;font-variant-numeric:tabular-nums;white-space:nowrap;}',
    '#oot-help .hlp-upnext{display:flex;align-items:center;gap:12px;width:100%;min-height:64px;box-sizing:border-box;text-align:left;padding:10px 12px;border-radius:14px;border:1.5px solid rgba(245,197,24,.85);background:#2a4a8c;color:#fff;font:inherit;}',
    '#oot-help .hlp-upnext .hlp-thumb{width:40px;height:56px;border-radius:8px;}',
    '#oot-help .hlp-upnext .hlp-gico{flex:0 0 40px;height:44px;display:flex;align-items:center;justify-content:center;font-size:22px;border-radius:10px;background:rgba(245,197,24,.18);}',
    '#oot-help .hlp-upnext .hlp-tx{flex:1;min-width:0;}',
    '#oot-help .hlp-upnext .hlp-play{flex:0 0 44px;width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#f5c518;color:#14213d;font-size:18px;opacity:1;}',
    'body.light #oot-help .hlp-upnext .hlp-play{background:#14213d;color:#f5c518;}',
    '#oot-help .hlp-upnext small{display:block;font-size:13px;font-weight:650;color:#ffd84a;}',
    '#oot-help .hlp-upnext b{display:block;font-size:17px;line-height:1.2;}',
    '#oot-help .hlp-also,#oot-help .hlp-alldone{margin:10px 2px 0;font-size:14px;line-height:1.35;color:#cfe0ff;}',
    '#oot-help .hlp-also b{color:#fff;}',
    '#oot-help .hlp-item .hlp-desc{display:block;margin-top:2px;font-size:14px;line-height:1.3;font-weight:400;color:#cfe0ff;}',
    '#oot-help .hlp-done{color:#6ee79a;font-size:13px;font-weight:650;}',
    '#oot-help .hlp-new{background:#f5c518;color:#14213d;border-radius:999px;padding:1px 8px;font-size:13px;font-weight:700;}',
    'body.light #oot-help .hlp-top{border-bottom-color:#d6deec;}',
    'body.light #oot-help .hlp-seg{background:#e2e9f6;}',
    'body.light #oot-help .hlp-segb{color:#1d2a44;}',
    'body.light #oot-help .hlp-prog{color:#14213d;}',
    'body.light #oot-help .hlp-bar{background:#d6deec;}',
    'body.light #oot-help .hlp-bar i{background:#c99a00;}',
    'body.light #oot-help .hlp-pcount,body.light #oot-help .hlp-also,body.light #oot-help .hlp-alldone{color:#3a4a6b;}',
    'body.light #oot-help .hlp-also b{color:#14213d;}',
    'body.light #oot-help .hlp-upnext{background:#fff;color:#14213d;border-color:rgba(201,154,0,.85);box-shadow:0 2px 8px rgba(20,33,61,.1);}',
    'body.light #oot-help .hlp-upnext small{color:#7a5600;}',
    'body.light #oot-help .hlp-item .hlp-desc{color:#3a4a6b;}',
    'body.light #oot-help .hlp-done{color:#1d7a3e;}',
    '#oot-help .hlp-find input{width:100%;box-sizing:border-box;min-height:44px;padding:10px 44px 10px 38px;border-radius:12px;border:1.5px solid rgba(143,194,255,.55);background:rgba(255,255,255,.08);color:#fff;font:500 16px/1.2 system-ui,sans-serif;}',
    '#oot-help .hlp-find input::placeholder{color:#b8c7e0;}',
    '#oot-help .hlp-find input::-webkit-search-cancel-button,#oot-help .hlp-find input::-webkit-search-decoration{-webkit-appearance:none;appearance:none;display:none;}',
    '#oot-help .hlp-find .hlp-fico{position:absolute;left:12px;top:50%;transform:translateY(-50%);font-size:16px;pointer-events:none;}',
    '#oot-help .hlp-find .hlp-fclear{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:40px;height:40px;border:0;background:transparent;color:#cfe0ff;font-size:20px;cursor:pointer;}',
    '#oot-help .hlp-nofind{margin:14px 4px;color:#cfe0ff;font-size:15px;}',
    // FIND-ANYTHING (Dec 25): Help's one search box also lists the app's features (js/oot-find.js), above the lessons.
    '#oot-help .hlp-feats{margin:12px 0 4px;}',
    '#oot-help .hlp-feats-h{margin:0 4px 8px;font:700 13px/1.2 "Exo 2",system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#f5c518;}',
    '#oot-help .hlp-ff{margin:0 0 10px;padding:12px;border-radius:14px;background:#13254a;border:1.5px solid rgba(143,194,255,.35);}',
    '#oot-help .hlp-ff-n{display:block;font:700 17px/1.25 "Exo 2",system-ui,sans-serif;color:#fff;}',
    '#oot-help .hlp-ff-what{display:block;margin-top:3px;font-size:15px;line-height:1.4;color:#fff;}','body.light #oot-help .hlp-ff-what{color:#14213d;}',
    '#oot-help .hlp-ff-w{display:block;margin-top:3px;font-size:14px;line-height:1.35;color:#cfe0ff;}',
    '#oot-help .hlp-ff-go{margin-top:10px;min-height:44px;padding:8px 16px;border-radius:12px;border:1.5px solid #f5c518;background:#f5c518;color:#14213d;font:700 15px/1.1 "Exo 2",system-ui,sans-serif;cursor:pointer;}',
    '#oot-help .hlp-ff.hlp-ff-lo{background:transparent;border-style:dashed;}',
    '#oot-help .hlp-ff-pill{display:inline-block;margin-top:8px;border-radius:999px;padding:1px 9px;font-size:13px;font-weight:650;color:#cfe0ff;border:1px solid rgba(207,224,255,.5);}',
    'body.light #oot-help .hlp-feats-h{color:#7a5600;}',
    'body.light #oot-help .hlp-ff{background:#f3f6fc;border-color:#c5d2ea;}',
    'body.light #oot-help .hlp-ff.hlp-ff-lo{background:transparent;}',
    'body.light #oot-help .hlp-ff-n{color:#14213d;}',
    'body.light #oot-help .hlp-ff-w,body.light #oot-help .hlp-ff-pill{color:#3a4a6b;border-color:#8a9abb;}',
    'body.light #oot-help .hlp-ff-go{background:#14213d;border-color:#14213d;color:#f5c518;}',
    'body.light #oot-help .hlp-find input{background:#fff;color:#14213d;border-color:#9cbcf0;}',
    'body.light #oot-help .hlp-find input::placeholder{color:#5a6a86;}',
    'body.light #oot-help .hlp-find .hlp-fclear,body.light #oot-help .hlp-nofind{color:#2a3650;}',
    '#oot-help .hlp-allbar{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:14px 0 8px;}',
    '#oot-help .hlp-allbar .hlp-section-title{margin:0;}',
    '#oot-help .hlp-all{min-height:36px;padding:4px 12px;border-radius:999px;border:1.5px solid rgba(143,194,255,.6);background:transparent;color:#cfe0ff;font:650 13px/1 system-ui,sans-serif;cursor:pointer;}',
    'body.light #oot-help .hlp-all{color:#1a3a8a;border-color:#9cbcf0;}',
    '#oot-help .hlp-pbar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex:0 0 auto;}',
    '#oot-help .hlp-cc{min-width:48px;min-height:36px;border-radius:8px;border:1.5px solid rgba(143,194,255,.6);background:transparent;color:#cfe0ff;font:700 13px/1 system-ui,sans-serif;letter-spacing:.5px;cursor:pointer;}',
    '#oot-help .hlp-cc[aria-pressed="true"]{background:#f5c518;border-color:#f5c518;color:#0d2050;}',
    '#oot-help .hlp-cc:disabled{opacity:.55;cursor:default;}',
    '#oot-help .hlp-ptitle{flex:0 0 auto;font-weight:650;}',
    '#oot-help .hlp-stage{position:relative;display:flex;flex-direction:column;min-height:0;}',
    '#oot-help .hlp-card.hlp-playing .hlp-stage{flex:1 1 auto;}',
    '#oot-help .hlp-stage .hlp-video{width:100%;}',
    '#oot-help .hlp-cap{flex:0 0 auto;box-sizing:border-box;height:56px;margin:8px -8px 0;padding:4px 8px;overflow:hidden;border-radius:10px;background:#050b18;color:#fff;font:600 clamp(14px,4.1vw,17px)/1.3 system-ui,sans-serif;text-align:center;display:flex;align-items:center;justify-content:center;}',
    '#oot-help .hlp-cap[hidden]{display:none;}',
    '#oot-help .hlp-cap>span{display:block;max-width:100%;}',
    '#oot-help .hlp-end{position:absolute;inset:0;display:flex;flex-direction:column;align-items:stretch;justify-content:center;gap:10px;padding:18px;border-radius:10px;background:rgba(5,11,24,.86);}',
    '#oot-help .hlp-end[hidden]{display:none;}',
    '#oot-help .hlp-end button{min-height:48px;border-radius:12px;padding:10px 14px;font:650 15px/1.25 system-ui,sans-serif;text-align:left;cursor:pointer;border:1.5px solid rgba(143,194,255,.6);background:rgba(10,30,64,.9);color:#f3f7ff;}',
    '#oot-help .hlp-end .hlp-end-next{background:#f5c518;border-color:#f5c518;color:#0d2050;}',
    '#oot-help .hlp-end .hlp-end-next small{display:block;font-weight:500;font-size:13px;opacity:.85;margin-top:2px;}',
    // HELP-BY-TAB (option C): gold overview card, pink Getting started, coloured tab rows set in, one open at a time;
    // its videos are thin, lighter cards with a thin gold edge, beside a line in the tab's colour.
    '#oot-help .hlp-list .hlp-overview{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:16px;}',
    '#oot-help .hlp-thumb{flex:0 0 auto;object-fit:cover;background:#0a1630;}',
    '#oot-help .hlp-overview .hlp-thumb{width:52px;height:74px;border-radius:9px;box-shadow:0 2px 6px rgba(0,0,0,.25);}',
    '#oot-help .hlp-overview .hlp-tx{flex:1;min-width:0;}',
    '#oot-help .hlp-overview .hlp-play{width:42px;height:42px;flex:0 0 42px;font-size:16px;}',
    '#oot-help .hlp-list .hlp-topics{border:0;border-radius:0;background:none;overflow:visible;}',
    '#oot-help .hlp-list .hlp-topic,#oot-help .hlp-list .hlp-topic+.hlp-topic,#oot-help .hlp-list .hlp-topic:last-child{border:0;margin:0 0 8px 16px;}',
    '#oot-help .hlp-list .hlp-topic.hlp-feat{margin:0 0 8px 16px;}',
    '#oot-help .hlp-list .hlp-tbtn{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;padding:6px 12px;border:0;border-radius:14px;color:#fff;background:linear-gradient(100deg,var(--c),var(--d));box-shadow:0 3px 10px rgba(0,0,0,.22);font-size:15px;}',
    '#oot-help .hlp-list .hlp-feat .hlp-tbtn{min-height:60px;padding:10px 14px;border-radius:16px;}',
    '#oot-help .hlp-list .hlp-ttl{flex:1;font:400 15px/1.2 \'Russo One\',system-ui,sans-serif;letter-spacing:.2px;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.45);}',
    '#oot-help .hlp-list .hlp-feat .hlp-ttl{font-size:17px;display:block;}',
    '#oot-help .hlp-tw{flex:1;min-width:0;}',
    '#oot-help .hlp-tsub{display:block;margin-top:3px;font-size:13px;font-weight:650;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.4);}',
    '#oot-help .hlp-tico{flex:0 0 28px;width:28px;height:24px;display:flex;align-items:center;justify-content:center;font-size:20px;line-height:1;}',
    '#oot-help .hlp-feat .hlp-tico{font-size:26px;flex-basis:32px;width:32px;height:30px;}',
    '#oot-help .hlp-tico-img{background:center/contain no-repeat;filter:drop-shadow(0 1px 1px rgba(0,0,0,.5)) brightness(1.5);}',
    '#oot-help .hlp-list .hlp-n{margin-left:auto;min-width:24px;text-align:center;font-weight:800;font-size:12.5px;color:#fff;background:rgba(0,0,0,.3);border-radius:999px;padding:2px 8px;}',
    '#oot-help .hlp-list .hlp-chev{color:#fff;font-size:20px;}',
    '#oot-help .hlp-list .hlp-panel{margin:8px 0 6px 10px;padding:0 0 0 10px;border-left:3px solid var(--c);}',
    '#oot-help .hlp-list .hlp-panel .hlp-item{display:flex;align-items:flex-start;gap:12px;margin:0 0 7px;padding:9px 10px;border-radius:13px;background:#2a4a8c;border:1.5px solid rgba(245,197,24,.75);box-shadow:0 2px 8px rgba(0,0,0,.18);color:#f3f7ff;}',
    '#oot-help .hlp-panel .hlp-tx{flex:1;min-width:0;}',
    '#oot-help .hlp-panel .hlp-item b{font-size:14.5px;line-height:1.25;}',
    '#oot-help .hlp-panel .hlp-item small{color:#dbe6fb;}',
    '#oot-help .hlp-panel .hlp-item small.hlp-meta{margin-top:3px;}',
    'body.light #oot-help .hlp-list .hlp-panel .hlp-item{background:#fff;color:#14213d;border-color:rgba(201,154,0,.8);box-shadow:0 2px 8px rgba(20,33,61,.1);}',
    'body.light #oot-help .hlp-panel .hlp-item small{color:#45526a;}',
    'body.light #oot-help .hlp-list .hlp-n{background:rgba(0,0,0,.3);color:#fff;border:0;}',
    'body.light #oot-help .hlp-list .hlp-chev{color:#fff;}',
    '#oot-help .hlp-list .hlp-overview b{font-size:18px;line-height:1.15;}',
    'body.light #oot-help .hlp-tico-img{filter:drop-shadow(0 1px 1px rgba(0,0,0,.4));}',
    'body.light #oot-help .hlp-aud-leader{background:transparent;color:#2b3d63;border-color:#8a9bbd;}',
    'body.light #oot-help .hlp-aud-everyone{background:#e6f0ff;color:#1a3a8a;border-color:#9cbcf0;}',
    'body.light #oot-help .hlp-cc{color:#1a3a8a;border-color:#7a8aa6;}',
    'body.light #oot-help .hlp-cc[aria-pressed="true"]{background:#f5c518;border-color:#c99a00;color:#0d2050;}',
    // HELP-FEATURES: the special features, folded under the overview. Its rows are the Welcome page's (js/oot-features.js).
    '#oot-help .hlp-list .hlp-topic.hf-topic{margin:0 0 8px;}',
    '#oot-help .hf-topic .hlp-tbtn .hlp-tico{font-size:28px;color:#fff !important;}',
    '#oot-help .hf-topic .hlp-tsub{font-size:14px;}',
    '#oot-help .hlp-list .hf-topic .hlp-panel{margin:8px 0 6px;padding:0;border:0;}',
    '#oot-help .hf-topic button.ft-b{gap:9px;padding:6px 9px;font-size:15.6px;}#oot-help .hf-topic .ft-i{flex-basis:33px;height:33px;}#oot-help .hf-topic .ft-c{flex-basis:10px;}#oot-help .ft-row[hidden]{display:none;}',
    // On a tablet the list sits beside the topics, like any topic's lessons.
    'html.oot-tablet #oot-help .hf-topic button.ft-b{min-height:58px;padding:8px 16px;gap:14px;font-size:18px;}html.oot-tablet #oot-help .hf-topic .ft-i{flex-basis:40px;height:40px;}',
    'html.oot-tablet #oot-help .hf-topic .ft-n{padding-left:70px;}html.oot-tablet #oot-help .hf-topic .aft .ft-pic{max-width:400px;}',
    'html.oot-tablet.oot-side #oot-help .hf-topic .ft-side:not(.aft){display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start;}html.oot-tablet.oot-side #oot-help .hf-topic .ft-n{padding-left:16px;}'
  ].join('\n');
  function injectCss(doc) {
    if (doc.getElementById('oot-help-css')) return;
    var st = doc.createElement('style'); st.id = 'oot-help-css'; st.textContent = CSS; doc.head.appendChild(st);
  }

  /**
   * Open Help. opts.play: a lesson id to play straight away. env: { planned: bool, onLesson(kind 'started'|'finished', id) } (index.html).
   */
  /** The walkthroughs (js/oot-guide.js), when loaded. */
  function curTab() { var on = document.querySelector('[id^="sc-"].on'); return on ? on.id.slice(3) : ''; }
  function clickTab(t) { var sc = document.getElementById('sc-' + t); if (sc && sc.classList.contains('on')) return; var tb = document.getElementById('tb-' + t); if (tb) tb.click(); }
  function G_() { return typeof window !== 'undefined' ? window.OOT_GUIDE : null; }
  function open(opts, env) {
    opts = opts || {}; env = env || {};
    var doc = document, T = TUTORIALS;
    injectCss(doc);
    var old = doc.getElementById('oot-help'); if (old) old.remove();
    var st = { open: '', top: 0 }, placed = get('session', 'oot_help_place'), J = jobs(env);
    if (placed) { try { st = Object.assign(st, JSON.parse(placed)); } catch (e) {} }
    else if (!get('local', 'oot_help_seen')) st.open = J ? 'first,start' : 'start';   // the first time: the first videos and Your first steps are open
    // The jobs layout lets several groups be open at once: st.open is then a comma list of group ids.
    var isOpen = function (id) { return J ? (',' + st.open + ',').indexOf(',' + id + ',') >= 0 : st.open === id; };
    set('local', 'oot_help_seen', '1');
    var save = function () { set('session', 'oot_help_place', JSON.stringify(st)); };
    var cc = get('local', 'oot_help_cc') !== '0';
    // Watched (finished, or 90% through) is kept on this phone, for the ticks and the path's progress.
    var seen = function () { try { return JSON.parse(get('local', 'oot_help_watched') || '{}') || {}; } catch (e) { return {}; } };
    var markWatched = function (id) { if (!id) return; var w = seen(); if (w[id]) return; w[id] = Date.now(); set('local', 'oot_help_watched', JSON.stringify(w)); };
    // START-HERE (Dec 25): a walkthrough finished (or left) counts as done, a video watched as watched.
    // STARTHERE-AUTOTICK: a Your first steps step whose result exists (env.stepDone, from the band's own records) is Done.
    var stepDone = function (l) { try { return !!(env.stepDone && env.stepDone(l.id)); } catch (e) { return false; } };
    var finished = function (l) { return !!seen()[l.id] || stepDone(l); };
    var badge = function (l) { return finished(l) ? '<span class="hlp-done">✓ ' + (l.file && !stepDone(l) ? 'Watched' : 'Done') + '</span>' : (isNew(l.id) ? '<span class="hlp-new">New</span>' : ''); };
    var guided = function (l) { var g = G_(); return !!(g && g.has(l.id)); };
    var myRole = function () { return doc.body && doc.body.getAttribute('data-band-role'); };
    // START-HERE: one row for every lesson: its tile(s), the title, its one line, and a meta line with the Bandleader tag,
    // the tab chip (not in Your first steps, whose lessons span the app), Watched / Done or New.
    // HELP-ROW-ONE-TAP (the bandleader, Dec 27): the tile says what the lesson is (a ▶ poster with its length, or ☝ SHOW
    // ME), so the meta line no longer repeats "▶ 1:15" or "☝ Show me", and no round button sits on the right.
    var meta = function (l, o) {
      o = o || {};
      if (l.id === 'overview') return '<small class="hlp-meta"><span class="hlp-len" aria-hidden="true">' + esc(l.len) + '</span><span>' + (seen().overview ? '<span class="hlp-done">✓ Watched</span> · Watch again' : '') + '</span></small>';
      var tab = o.chip && tabOf(l.id);
      var kind = (l.file || o.guide) ? '' : '<span class="hlp-soon">Planned — not recorded yet (preview only)</span>';
      return '<small class="hlp-meta">' + kind + audPill(l) + (tab ? '<span class="hlp-tab">' + esc(tab) + '</span>' : '') + (J ? badge(l) : '') + '</small>';
    };
    var tx = function (l, o) { return '<span class="hlp-tx"><b>' + esc(l.title) + '</b>' + (DESC[l.id] ? '<small class="hlp-desc">' + esc(DESC[l.id]) + '</small>' : '') + meta(l, o) + '</span>'; };
    // The small green ✓ on a tile's corner: this lesson is watched or done on this phone.
    var tick = function (l) { return finished(l) ? '<span class="hlp-tick" aria-hidden="true">✓</span>' : ''; };
    var img = function (l) { return '<img class="hlp-thumb" alt="" loading="lazy" src="' + esc(posterOf(l) + (l.rev ? '?v=' + encodeURIComponent(l.rev) : '')) + '">'; };
    var plIco = '<span class="hlp-pl" aria-hidden="true">▶</span>';
    // The video tile's inside (the poster, ▶, the length in its corner); the ☝ SHOW ME tile's inside.
    var vIn = function (l, sr) { return img(l) + plIco + '<span class="hlp-tlen hlp-len" aria-hidden="true">' + esc(l.len) + '</span>' + (sr ? '<span class="hlp-sr">Watch, ' + esc(l.len) + '. </span>' : ''); };
    var gIn = '<span class="hlp-gh" aria-hidden="true">☝</span><span class="hlp-gw">Show me</span>';
    var row = function (l, g) {
      var chip = J && !(g && (g.id === 'start' || g.id === 'first'));
      // No video yet, but a walkthrough: the whole row runs it.
      if (!l.file && guided(l)) return '<button type="button" class="hlp-item hlp-guideonly" data-g="' + esc(l.id) + '">' +
        '<span class="hlp-tile hlp-gtile">' + gIn + tick(l) + '</span>' + tx(l, { chip: chip, guide: true }) + '</button>';
      if (!l.file) return '<button type="button" class="hlp-item" disabled aria-disabled="true">' + tx(l, { chip: chip }) + '</button>';
      // A video with a walkthrough too: two tile buttons, watch then Show me; the rest of the row is not a button.
      if (guided(l)) return '<div class="hlp-item hlp-dual" data-id="' + esc(l.id) + '"><span class="hlp-tiles">' +
        '<button type="button" class="hlp-tile hlp-vtile" data-l="' + esc(l.id) + '" aria-label="' + esc('Watch ' + l.title + ', ' + l.len) + '">' + vIn(l) + tick(l) + '</button>' +
        '<button type="button" class="hlp-tile hlp-gtile" data-g="' + esc(l.id) + '" aria-label="' + esc('Show me ' + l.title) + '">' + gIn + '</button></span>' +
        tx(l, { chip: chip }) + '</div>';
      // A video only: the whole row plays it.
      return '<button type="button" class="hlp-item" data-l="' + esc(l.id) + '"><span class="hlp-tile hlp-vtile">' + vIn(l, true) + tick(l) + '</span>' + tx(l, { chip: chip }) + '</button>';
    };
    // "Show me" (Dec 12): a walkthrough on the member's own screen, beside the video, for lessons that have one.
    // HELP-LEADER-TASK (Dec 22): offered to everyone. A walkthrough marked role 'leader' needs a step only a band's owner
    // or admins have; for anyone else, Show me explains that and offers the bands they do lead (leaderGate below).
    var leaderGuide = function (id) { var g = G_(); return !!(g && g.GUIDES && g.GUIDES[id] && g.GUIDES[id].role === 'leader'); };
    /** The bands this account leads (owner or admin), other than the one open now. */
    var ledBands = function () {
      var on = (typeof window !== 'undefined' && window.OOT_ONB && window.OOT_ONB.bands) || [], cur = (typeof window !== 'undefined' && window.OOT_DATA_CONFIG && window.OOT_DATA_CONFIG.setlists && window.OOT_DATA_CONFIG.setlists.bandId) || '';
      return on.filter(function (b) { return (b.role === 'owner' || b.role === 'admin') && String(b.bandId) !== String(cur); });
    };
    // START-HERE: Your first steps counts what this person has done of the rows they see ("2 of 5 done"); the other headings
    // count their lessons (videos and walkthroughs alike).
    var lessonsN = function (n) { return n + (n === 1 ? ' lesson' : ' lessons'); };
    var startSub = function (g) { var d = g.lessons.filter(finished).length; return g.sub + ' · ' + d + ' of ' + g.lessons.length + ' done'; };
    var group = function (g) {
      var on = isOpen(g.id), n = lessonsN(g.lessons.length), st0 = g.id === 'start' ? startSub(g) : g.feat ? g.sub + ' · ' + n : '';
      var ico = g.img ? '<span class="hlp-tico hlp-tico-img" style="background-image:url(' + g.img + ')"></span>' : '<span class="hlp-tico">' + g.ico + '</span>';
      return '<div class="hlp-topic' + (g.id === 'start' || g.feat ? ' hlp-feat' : '') + '" data-t="' + g.id + '" style="--c:' + g.c + ';--d:' + g.d + '">' +
        '<button type="button" class="hlp-tbtn" id="hlp-t-' + g.id + '" aria-expanded="' + on + '" aria-controls="hlp-p-' + g.id + '" aria-label="' + esc(g.title + ', ' + (st0 || n)) + '">' + ico +
          (st0 ? '<span class="hlp-tw"><span class="hlp-ttl">' + esc(g.title) + '</span><small class="hlp-tsub">' + esc(st0) + '</small></span>'
            : '<span class="hlp-ttl">' + esc(g.title) + '</span><span class="hlp-n">' + g.lessons.length + '</span>') +
          '<span class="hlp-chev" aria-hidden="true">›</span></button>' +
        '<div class="hlp-panel" id="hlp-p-' + g.id + '" role="region" aria-labelledby="hlp-t-' + g.id + '"' + (on ? '' : ' hidden') + '>' + g.lessons.map(function (l) { return row(l, g); }).join('') + '</div></div>';
    };
    // Back from a video or a walkthrough: each row's Watched / Done mark, and Your first steps' count, as they are now.
    var paintTicks = function () {
      box.querySelectorAll('.hlp-topic .hlp-item').forEach(function (b) {
        var id = b.getAttribute('data-l') || b.getAttribute('data-g') || b.getAttribute('data-id'), l = id && byId(T, id), m = b.querySelector('.hlp-meta'); if (!l || !m) return;
        var o = m.querySelector('.hlp-done,.hlp-new'); if (o) o.remove();
        if (J) m.insertAdjacentHTML('beforeend', badge(l));
        var tk = b.querySelector('.hlp-tick'), t1 = b.querySelector('.hlp-tile'); if (tk) tk.remove(); if (t1) t1.insertAdjacentHTML('beforeend', tick(l));
      });
      var sg = gs.filter(function (g) { return g.id === 'start'; })[0], sb = box.querySelector('#hlp-t-start'), sub = sb && sb.querySelector('.hlp-tsub');
      if (sg && sub) { var t = startSub(sg); sub.textContent = t; sb.setAttribute('aria-label', sg.title + ', ' + t); }
    };
    var onSteps = function () { if (!box.isConnected) { window.removeEventListener('oot-steps', onSteps); return; } paintTicks(); };
    var F = J ? FEATURES() : null, role = myRole() || '';   // HELP-FEATURES: the jobs layout only
    var gs = listed(T, Object.assign({}, env, { role: myRole() }));
    // Above All lessons: Your first steps, then Stage mode & scrolling lyrics (request 504).
    var feat = gs.filter(function (g) { return g.id === 'start' || g.feat; }).map(group).join('');
    var tabs = gs.filter(function (g) { return g.id !== 'start' && !g.feat; }).map(group).join('');
    // HELP-FEATURES (WELCOME-PAGE, the bandleader, Dec 31: "somehow incorporate this list into the tutorial under
    // overview"): the Welcome page's list, folded under the overview. Its lessons are the films its rows play.
    var special = null;
    if (F) {
      var fs = F.forRole(role, api);
      special = { id: 'special', title: F.TITLE, sub: fs.length + ' features, best first', ico: '★', c: '#1f6ad6', d: '#1c4d8f',
        lessons: fs.map(function (f) { return f.lesson; }).filter(Boolean) };
      F.css(doc);
    }
    var specialHtml = !special ? '' : '<div class="hlp-topic hf-topic" data-t="special" style="--c:' + special.c + ';--d:' + special.d + '">' +
      '<button type="button" class="hlp-tbtn" id="hlp-t-special" aria-expanded="' + isOpen('special') + '" aria-controls="hlp-p-special" aria-label="' + esc(special.title + ', ' + special.sub) + '"><span class="hlp-tico" aria-hidden="true">★</span>' +
        '<span class="hlp-tw"><span class="hlp-ttl">' + esc(special.title) + '</span><small class="hlp-tsub">' + esc(special.sub) + '</small></span><span class="hlp-chev" aria-hidden="true">›</span></button>' +
      '<div class="hlp-panel" id="hlp-p-special" role="region" aria-labelledby="hlp-t-special"' + (isOpen('special') ? '' : ' hidden') + '>' + F.html(role, 'hf', api) + '</div></div>';
    var mid = J ? '<div class="hlp-allbar"><h3 class="hlp-section-title">All lessons</h3><button type="button" class="hlp-all"></button></div>'
      : '<h3 class="hlp-section-title">By tab</h3>';
    var ov = T.overview;
    // TUTORIALS-REORG: the overview, first and big until this phone has watched it; then one quiet row to watch again.
    var hero = function () {
      var done = !!seen().overview, pic = esc(posterOf(ov) + '?v=' + encodeURIComponent(ov.rev));
      return '<button type="button" class="hlp-item hlp-overview hlp-hero' + (done ? ' hlp-hero-done' : '') + '" data-l="overview" aria-label="' + esc(ov.title + ', ' + ov.len.replace(':', ' minutes ') + ' seconds. ' + ov.sub + (done ? ' Watched.' : ' Watch this first.')) + '">' +
        '<span class="hlp-hpost"><img class="hlp-thumb" alt="" src="' + pic + '"></span>' +
        '<span class="hlp-tx">' + (done ? '' : '<span class="hlp-first">Watch first</span>') + '<b>' + esc(ov.title) + '</b>' + meta(ov) + '</span>' +
        '<span class="hlp-hgo" aria-hidden="true">▶</span></button>';
    };
    var FIND = '<div class="hlp-find" role="search"><span class="hlp-fico" aria-hidden="true">🔎</span><input type="search" id="hlp-find-input" placeholder="Search: try pedal, venmo or print" aria-label="Search tutorials" autocomplete="off" enterkeyhint="search"><button type="button" class="hlp-fclear" aria-label="Clear search" hidden>×</button></div>';
    var box = doc.createElement('div');
    box.id = 'oot-help'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Help and tutorials');
    box.innerHTML = '<div class="hlp-card"><div class="hlp-top"><div class="hlp-head"><img class="hlp-gl" src="brand/GigLine-stacked-gold-480.png" alt=""><b>Help &amp; tutorials</b><button type="button" class="hlp-close" aria-label="Close">✕</button></div>' +
        FIND + '</div>' +
      '<div class="hlp-list">' +
        hero() + specialHtml +
        '<div class="hlp-feats" hidden></div>' +
        '<p class="hlp-nofind" role="status" hidden></p>' +
        // HELP-OVERVIEW-ALONE (the bandleader, Dec 26): the overview stands alone at the top; Your first steps is the first
        // row of All lessons, right above Your band & members.
        mid + '<div class="hlp-topics">' + feat + tabs + '</div>' +
      '</div>' +
      '<div class="hlp-player" hidden>' +
        '<div class="hlp-pbar"><button type="button" class="hlp-back">‹ Tutorials</button><button type="button" class="hlp-cc" aria-pressed="false" aria-label="Captions">CC</button></div>' +
        '<div class="hlp-ptitle"></div>' +
        '<div class="hlp-stage"><video class="hlp-video" controls playsinline preload="metadata"></video>' +
          '<div class="hlp-end" role="group" aria-label="Lesson finished" hidden></div></div>' +
        '<div class="hlp-cap" aria-hidden="true" hidden><span></span></div>' +
      '</div></div>';
    doc.body.appendChild(box);
    window.addEventListener('oot-steps', onSteps);
    var q = function (s) { return box.querySelector(s); };
    var card = q('.hlp-card'), list = q('.hlp-list'), pl = q('.hlp-player'), v = q('video'), x = q('.hlp-close');
    var ccBtn = q('.hlp-cc'), cap = q('.hlp-cap'), capTx = q('.hlp-cap>span'), end = q('.hlp-end');
    var opener, cur = null, track = null;
    // ── A tablet (TABLET-HELP): the lessons beside the list of topics, in the tab's place, so one topic is open at a time and
    // the list stays while a lesson plays. Look: css/oot-tablet.css. A phone has none of it. ──
    var beside = function () { return typeof window !== 'undefined' && !!window._ootTab && window._ootTab(); };
    var every = special ? gs.concat(special) : gs;   // the topics and, last, the special features (a topic is named first)
    var oneOpen = function () { var id = allIds.filter(isOpen)[0] || (allIds.indexOf('start') >= 0 ? 'start' : allIds[0]); if (st.open !== id) setOpen(id); };
    var tabletLayout = function () {
      var on = beside(), sc = doc.querySelector('#cnt > .sc.on'), door = doc.getElementById('oot-onboard');
      box.querySelectorAll('.hlp-phead,.hlp-about').forEach(function (n) { n.remove(); });
      box.classList.toggle('hlp-in', on && !!sc && (!door || door.style.display === 'none') && !doc.getElementById('oot-stagemode'));
      box.style.background = box.classList.contains('hlp-in') ? getComputedStyle(sc).background : '';
      if (!on) return;
      every.forEach(function (g) {
        var h = doc.createElement('div'); h.className = 'hlp-phead';
        h.innerHTML = '<span class="hlp-pico" aria-hidden="true">' + g.ico + '</span><span class="hlp-pt"><b>' + esc(g.title) + '</b><small>' + esc(g === special ? g.sub : lessonsN(g.lessons.length)) + '</small></span>';
        q('#hlp-p-' + g.id).prepend(h);
      });
      oneOpen(); if (!pl.hidden) about();
    };
    /** Under the lesson that is playing: what it is, and the topic's other lessons. */
    var about = function () {
      var old = q('.hlp-about'); if (old) old.remove(); if (!cur) return;
      var g = every.filter(function (x) { return isOpen(x.id) && x.lessons.indexOf(cur) >= 0; })[0] || every.filter(function (x) { return x.lessons.indexOf(cur) >= 0; })[0];
      if (g) setOpen(g.id);
      card.classList.toggle('hlp-ov', !g);
      var more = g ? g.lessons.filter(function (l) { return l.file && l !== cur; }) : [], a = doc.createElement('div'); a.className = 'hlp-about';
      a.innerHTML = (DESC[cur.id] ? '<p>' + esc(DESC[cur.id]) + '</p>' : '') + (g ? meta(cur, { chip: true }) : '') +
        (more.length ? '<h3>More in ' + esc(g.title) + '</h3>' + more.map(function (l) {
          var tab = tabOf(l.id); return '<button type="button" class="hlp-mrow" data-m="' + esc(l.id) + '"><span class="hlp-mpic">' + img(l) + plIco + '</span><span><b>' + esc(l.title) + '</b><small>' + esc([l.len, AUD[l.aud], tab].filter(Boolean).join(' · ')) + '</small></span></button>'; }).join('') : '');
      a.querySelectorAll('.hlp-mrow').forEach(function (b) { b.onclick = function () { play(byId(T, b.getAttribute('data-m'))); }; });
      pl.appendChild(a);
    };
    /** Another tab, or a button of the band's bar: Help goes, and what was tapped opens. */
    var away = function (e) {
      if (!box.isConnected) { doc.removeEventListener('click', away, true); return; }
      if (box.classList.contains('hlp-in') && e.target.closest && e.target.closest('#tabs .tb, #oot-band-bar button')) shut();
    };
    doc.addEventListener('click', away, true);
    box.ootLayout = tabletLayout;
    var tutorials = function (typing) {
      if (pl.hidden || !box.isConnected) return;
      pl.hidden = true; card.classList.remove('hlp-playing'); end.hidden = true; cur = null; track = null;
      v.pause(); v.removeAttribute('src'); v.removeAttribute('poster'); v.replaceChildren(); v.load();
      list.hidden = false;
      paintHero(); paintTicks();
      x.setAttribute('aria-label', 'Close Help & tutorials');
      card.scrollTop = st.top || 0;
      card.classList.remove('hlp-ov'); if (beside()) { oneOpen(); if (typing === true) return; }
      (opener || x).focus({ preventScroll: true });
    };
    // HELP-TOP (Rich, Dec 12): Help opens at the top every time; only Back from a video returns to where he was.
    // FIND-RETURN (the bandleader, Dec 26: "it started a video but when I close that video it took me back to the Home
    // screen instead of back to what I was looking at"): a lesson opened straight from somewhere else (Find anything's
    // Show me how or a lesson it found) closes in one step, back to where it was opened from, not to Help's list first.
    // ‹ Tutorials still goes to the list; from there Help works as usual.
    var direct = !!opts.play;
    if (direct) box.setAttribute('data-direct', '1');
    var undirect = function () { direct = false; box.removeAttribute('data-direct'); };
    var shut = function () { direct = true; close(); };
    var close = function () { if (!pl.hidden && !direct) { tutorials(); return; } if (!pl.hidden) { try { v.pause(); } catch (e) {} } st.top = 0; save(); box.remove(); doc.removeEventListener('keydown', onEsc, true); };
    // Escape closes one step, as × does (a keyboard or a tablet with one).
    var onEsc = function (e) {
      if (e.key !== 'Escape' || !box.isConnected || doc.getElementById('oot-find') || doc.getElementById('oot-guide') || card.querySelector('.hlp-gate')) return;
      if (e.target && e.target.closest && e.target.closest('#oot-help .hlp-find input') && e.target.value) return;   // the search box clears first
      e.preventDefault(); close();
    };
    doc.addEventListener('keydown', onEsc, true);
    x.setAttribute('aria-label', 'Close Help & tutorials');
    x.onclick = function (e) { if (beside() && e.isTrusted) shut(); else close(); };   // a tablet: the list is there already, so × leaves Help; Back still goes a step at a time
    // A leader-task walkthrough opened by someone who isn't an owner or admin in this band: say so plainly, show the video
    // if there is one, and offer each band they do lead (switching there, then Help again, runs it).
    var leaderGate = function (id) {
      var l = byId(T, id);
      var bandName = 'this band'; try { bandName = window._ootBandName() || bandName; } catch (e) {}
      var led = ledBands();
      var old = card.querySelector('.hlp-gate'); if (old) old.remove();
      var gate = doc.createElement('div'); gate.className = 'hlp-gate'; gate.setAttribute('role', 'dialog'); gate.setAttribute('aria-label', 'Bandleader lesson');
      gate.innerHTML = '<b>' + esc(l ? l.title : 'This walkthrough') + '</b>' +
        '<p>This walkthrough uses steps a band\'s owner or admins do. Your role is set per band, and in ' + esc(bandName) + ' you play as a ' + (myRole() === 'guest' ? 'sub' : 'musician') + '.</p>' +
        (led.length ? '<p>You lead ' + led.map(function (x) { return '<b>' + esc(x.name) + '</b>'; }).join(', ') + ': open it there and tap Show me again.</p>' : '') +
        '<div class="hlp-gate-btns">' +
          led.map(function (x) { return '<button type="button" class="hlp-gate-switch" data-b="' + esc(x.bandId) + '">Open ' + esc(x.name) + '</button>'; }).join('') +
          (l && l.file ? '<button type="button" class="hlp-gate-watch" data-l="' + esc(l.id) + '">▶ Watch the video</button>' : '') +
          '<button type="button" class="hlp-gate-close">Close</button></div>';
      card.appendChild(gate);
      gate.querySelector('.hlp-gate-close').onclick = function () { gate.remove(); };
      var w = gate.querySelector('.hlp-gate-watch'); if (w) w.onclick = function () { gate.remove(); var row = box.querySelector('.hlp-topic [data-l="' + id + '"]'); if (row) row.click(); };
      gate.querySelectorAll('.hlp-gate-switch').forEach(function (sb) { sb.onclick = function () { st.top = 0; save(); box.remove(); try { window.ootSwitchBand(sb.getAttribute('data-b')); } catch (e) {} }; });
    };
    box.querySelectorAll('.hlp-topic button[data-g]').forEach(function (b) {
      b.onclick = function () {
        // GUIDE-RETURN (Rich, Dec 14): Finish or Exit brings the member back to this list, at the same spot and on the tab they left from.
        // START-HERE (Dec 25): only Finish marks it done (Your first steps' count); Exit leaves it as it was.
        var id = b.getAttribute('data-g'), back = { top: card.scrollTop, tab: curTab() };
        var r = myRole();
        if (leaderGuide(id) && r && r !== 'owner' && r !== 'admin') { leaderGate(id); return; }
        st.top = 0; save(); box.remove();
        G_().start(id, { onEnd: function (finished) { if (finished) markWatched(id); if (back.tab) clickTab(back.tab); var hb = open(Object.assign({}, opts, { play: null, at: back.top }), env); if (hb) hb.classList.add('hlp-return'); } });   // on top of any sheet the walkthrough left open (My feedback); closing Help shows it
      };
    });
    q('.hlp-back').onclick = function () { undirect(); tutorials(); };
    box.addEventListener('click', function (e) { if (e.target === box) close(); });
    // ── Captions: the strip shows the cue that is playing; text that would need a third line is set smaller. ──
    var fit = function () {
      var fs = 17; capTx.style.fontSize = '';
      while (fs > 13 && capTx.offsetHeight > cap.clientHeight - 6) { fs--; capTx.style.fontSize = fs + 'px'; }
    };
    // A phone turned mid-cue changes the strip's width but not its text: fit again, or a third line is cut off.
    var capW = 0;
    if (window.ResizeObserver) new window.ResizeObserver(function () { var w = cap.clientWidth; if (w && w !== capW) { capW = w; if (!cap.hidden && capTx.textContent) fit(); } }).observe(cap);
    var syncCap = function () {
      var t = (track && track.cues) ? cueAt(track.cues, v.currentTime).replace(/\s*\n\s*/g, ' ') : '';
      if (capTx.textContent !== t) { capTx.textContent = t; if (!cap.hidden) fit(); }
    };
    var showCc = function () {
      var burned = !cur || cur.burned;
      ccBtn.disabled = burned;
      ccBtn.setAttribute('aria-pressed', String(!burned && cc));
      ccBtn.setAttribute('aria-label', burned ? 'Captions are in the video' : (cc ? 'Captions on' : 'Captions off'));
      cap.hidden = burned || !cc;
      if (!cap.hidden) fit();
    };
    ccBtn.onclick = function () { cc = !cc; set('local', 'oot_help_cc', cc ? '1' : '0'); showCc(); syncCap(); };
    ['timeupdate', 'seeked', 'loadeddata'].forEach(function (ev) { v.addEventListener(ev, syncCap); });
    v.addEventListener('timeupdate', function () { if (cur && v.duration && v.currentTime / v.duration >= 0.9) markWatched(cur.id); });
    // ── End of the video: Next, Replay, All tutorials. ──
    v.addEventListener('ended', function () {
      if (!v.ended || !cur) return;
      tell('finished', cur); markWatched(cur.id);
      var nx = nextOf(T, cur.id, Object.assign({}, env, { role: myRole() }));   // SUB-HELP: Next skips what this person's list doesn't show
      end.innerHTML = (nx ? '<button type="button" class="hlp-end-next"><span aria-hidden="true">▶</span> Next: ' + esc(nx.title) + '<small>' + (AUD[nx.aud] ? AUD[nx.aud] + ' · ' : '') + esc(nx.len) + '</small></button>' : '') +
        '<button type="button" class="hlp-end-replay"><span aria-hidden="true">↺</span> Replay</button>' +
        '<button type="button" class="hlp-end-list"><span aria-hidden="true">‹</span> All tutorials</button>';
      if (nx) end.querySelector('.hlp-end-next').onclick = function () { play(nx); };
      end.querySelector('.hlp-end-replay').onclick = function () { end.hidden = true; v.currentTime = 0; var p = v.play(); if (p && p.catch) p.catch(function () {}); };
      end.querySelector('.hlp-end-list').onclick = tutorials;
      end.hidden = false; capTx.textContent = '';
      end.querySelector('button').focus({ preventScroll: true });
    });
    v.addEventListener('play', function () { end.hidden = true; });
    var allIds = every.map(function (g) { return g.id; });
    var allBtn = box.querySelector('.hlp-all');
    var setOpen = function (id) {
      st.open = id; save();
      var n = 0;
      box.querySelectorAll('.hlp-topic').forEach(function (el) {
        var on = isOpen(el.getAttribute('data-t')); if (on && el.getAttribute('data-t') !== 'special') n++;
        el.querySelector('.hlp-tbtn').setAttribute('aria-expanded', String(on));
        el.querySelector('.hlp-panel').hidden = !on;
      });
      if (allBtn) allBtn.textContent = n === gs.length ? 'Close all' : 'Open all';
    };
    if (allBtn) {
      setOpen(st.open);
      allBtn.onclick = function () { setOpen((allBtn.textContent === 'Close all' ? [] : gs.map(function (g) { return g.id; })).concat(isOpen('special') ? 'special' : []).join(',')); };
    }
    box.querySelectorAll('.hlp-tbtn').forEach(function (b) {
      b.onclick = function () {
        var id = b.parentNode.getAttribute('data-t'), was = isOpen(id);
        if (beside()) { tutorials(true); setOpen(id); q('#hlp-p-' + id).scrollTop = 0; return; }
        if (J) setOpen(allIds.filter(function (x) { return x === id ? !was : isOpen(x); }).join(','));
        else setOpen(was ? '' : id);
        if (was) return;
        // The tab you open slides to the top, just under the header, so its videos are in view.
        var head = q('.hlp-top'), y = card.scrollTop + b.getBoundingClientRect().top - card.getBoundingClientRect().top - (head ? head.offsetHeight : 0) - 6;
        var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (card.scrollTo) card.scrollTo({ top: Math.max(0, y), behavior: still ? 'auto' : 'smooth' }); else card.scrollTop = Math.max(0, y);
      };
    });
    // HELP-SEARCH (Dec 21): typing narrows every group to the lessons whose name, group or tab holds each word typed;
    // groups with a match open, the rest hide. Clearing puts the groups back as they were.
    (function () {
      var inp = q('#hlp-find-input'), clr = q('.hlp-fclear'), none = q('.hlp-nofind'), feats = q('.hlp-feats');
      // FIND-ANYTHING (Dec 25): the same box finds the app's features too (js/oot-find.js): name, where it lives and
      // Take me there, above the lessons. One box, one list (the bandleader: no second search on Help).
      var finder = function () { return typeof window !== 'undefined' && window.OOT_FIND; };
      var shown = [];
      var paintFeats = function (words) {
        shown = [];
        if (!feats) return 0;
        if (!words.length || !finder()) { feats.hidden = true; feats.innerHTML = ''; return 0; }
        var r; try { r = finder().search(inp.value, finder().ctx()); } catch (e) { r = null; }
        if (!r) { feats.hidden = true; return 0; }
        var yes = r.features.slice(0, 4), lo = r.leaderOnly.slice(0, yes.length >= 4 ? 1 : 2);
        shown = yes;
        feats.innerHTML = (yes.length || lo.length ? '<p class="hlp-feats-h">In the app</p>' : '') +
          yes.map(function (f, i) { return '<div class="hlp-ff" data-f="' + esc(f.id) + '"><span class="hlp-ff-n">' + esc(f.name) + '</span>' + (f.what ? '<span class="hlp-ff-what">' + esc(f.what) + '</span>' : '') + '<span class="hlp-ff-w">' + esc(f.where) + '</span><button type="button" class="hlp-ff-go" data-i="' + i + '">Take me there</button></div>'; }).join('') +
          lo.map(function (f) { return '<div class="hlp-ff hlp-ff-lo" data-f="' + esc(f.id) + '"><span class="hlp-ff-n">' + esc(f.name) + '</span>' + (f.what ? '<span class="hlp-ff-what">' + esc(f.what) + '</span>' : '') + '<span class="hlp-ff-w">' + esc(f.where) + '</span><span class="hlp-ff-pill">Bandleader only</span></div>'; }).join('');
        feats.hidden = !(yes.length || lo.length);
        return yes.length + lo.length;
      };
      if (feats) feats.onclick = function (e) { var b = e.target.closest('.hlp-ff-go'); if (!b) return; var f = shown[+b.getAttribute('data-i')]; if (!f) return; st.top = 0; save(); box.remove(); finder().run(f); };
      var norm = function (t) { return String(t || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); };
      var apply = function () {
        var words = norm(inp.value).split(' ').filter(Boolean);
        if (beside() && words.length) tutorials(true);   // the lesson that was playing makes way for what is found
        clr.hidden = !inp.value;
        list.classList.toggle('hlp-searching', !!words.length);
        box.querySelectorAll('.hlp-allbar, .hlp-section-title').forEach(function (el) { el.hidden = !!words.length; });
        var nf = paintFeats(words);
        if (!words.length) { none.hidden = true; box.querySelectorAll('.hlp-topic, .hlp-topic .hlp-item, .hlp-overview, .ft-row').forEach(function (el) { el.hidden = false; }); setOpen(st.open); return; }
        var hits = 0;
        var ovB = q('.hlp-overview'); if (ovB) { var okO = words.every(function (w) { return norm(ovB.textContent + ' overview tour start ' + KEYWORDS.overview).indexOf(w) >= 0; }); ovB.hidden = !okO; if (okO) hits++; }
        box.querySelectorAll('.hlp-topic').forEach(function (tp) {
          var gt = norm(tp.querySelector('.hlp-ttl') ? tp.querySelector('.hlp-ttl').textContent : ''), n = 0;
          tp.querySelectorAll('.hlp-panel .hlp-item').forEach(function (b) {
            var lid = b.getAttribute('data-l') || b.getAttribute('data-g') || b.getAttribute('data-id') || '';
            var nl = byId(T, lid);   // the agreed new title finds it too, before the lesson is re-filmed under it
            var hay = norm((b.querySelector('b') ? b.querySelector('b').textContent : '') + ' ' + ((nl && nl.newTitle) || '') + ' ' + gt + ' ' + (b.querySelector('.hlp-tab') ? b.querySelector('.hlp-tab').textContent : '') + ' ' + (KEYWORDS[lid] || ''));
            var ok = words.every(function (w) { return hay.indexOf(w) >= 0; });
            b.hidden = !ok; if (ok) n++;
          });
          // A feature whose film is a lesson listed under a topic isn't shown as well: each lesson is found once.
          if (tp.getAttribute('data-t') === 'special') F.forRole(role, api).forEach(function (f) {
            var r = tp.querySelector('.ft-row[data-f="' + f.id + '"]'), t = norm(special.title);
            var hay = norm(f.title + ' ' + f.words + ' ' + f.homes.map(function (id) { return KEYWORDS[id] || ''; }).join(' '));
            var once = !gs.some(function (g) { return f.lesson && g.lessons.indexOf(f.lesson) >= 0; });
            var ok = words.every(function (w) { return t.indexOf(w) >= 0; }) || (once && words.every(function (w) { return hay.indexOf(w) >= 0; }));
            r.hidden = !ok; if (ok) n++;
          });
          tp.hidden = !n; hits += n;
          tp.querySelector('.hlp-tbtn').setAttribute('aria-expanded', String(!!n));
          tp.querySelector('.hlp-panel').hidden = !n;
        });
        if (beside()) {   // one topic beside the list: the one that was open if it has a match, else the first that does
          var has = Array.prototype.filter.call(box.querySelectorAll('.hlp-topic'), function (tp) { return !tp.hidden; }), pick = has.filter(function (tp) { return isOpen(tp.getAttribute('data-t')); })[0] || has[0];
          if (pick) setOpen(pick.getAttribute('data-t')); else box.querySelectorAll('.hlp-panel').forEach(function (p) { p.hidden = true; });
        }
        hits += nf;
        none.hidden = !!hits;
        none.textContent = hits ? '' : 'Nothing matches "' + inp.value.trim() + '". Try another word, like gig, setlist or pay, or tell us what you were looking for: Home ⋮ → Send feedback.';
      };
      inp.addEventListener('input', apply);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } if (e.key === 'Escape' && inp.value) { e.preventDefault(); e.stopPropagation(); inp.value = ''; apply(); } });
      clr.onclick = function () { inp.value = ''; apply(); inp.focus(); };
    })();
    var tell = function (kind, l) { try { if (env.onLesson && l) env.onLesson(kind, l.id); } catch (e) {} };   // the beta study (index.html)
    var play = function (l, from) {
      if (l && l.id === 'overview') set('local', 'oot_overview_watched', '1');
      tell('started', l);   // the menu's dot goes away
      if (pl.hidden) { opener = from; st.top = card.scrollTop; save(); }
      cur = l; end.hidden = true; capTx.textContent = '';
      q('.hlp-ptitle').textContent = l.title;
      v.removeAttribute('src');
      v.setAttribute('poster', posterOf(l) + (l.rev ? '?v=' + encodeURIComponent(l.rev) : ''));
      // The track is never `default`: the strip shows it, so the browser must not draw it too.
      v.innerHTML = '<source src="' + src(l, '.mp4') + '" type="video/mp4"><track kind="captions" srclang="en" label="English" src="' + src(l, '.vtt') + '">';
      var te = v.querySelector('track'); track = te.track; track.mode = 'hidden';
      te.addEventListener('load', syncCap);
      track.addEventListener('cuechange', syncCap);
      v.load();
      list.hidden = true; pl.hidden = false; card.classList.add('hlp-playing'); card.scrollTop = 0;
      showCc();
      x.setAttribute('aria-label', direct ? 'Close video' : 'Close video and return to tutorials');
      if (beside()) { about(); x.setAttribute('aria-label', 'Close Help & tutorials'); }
      (beside() ? (ccBtn.disabled ? x : ccBtn) : q('.hlp-back')).focus({ preventScroll: true });
      var p = v.play(); if (p && p.catch) p.catch(function () {});
    };
    box.querySelectorAll('.hlp-list .hlp-item[data-l], .hlp-list .hlp-vtile[data-l]').forEach(function (b) {
      b.onclick = function () { play(byId(T, b.getAttribute('data-l')), b); };
    });
    if (F) F.wire(q('.hf-topic'), {
      scroller: function () { return beside() ? { el: q('#hlp-p-special'), head: q('#hlp-p-special .hlp-phead').offsetHeight } : { el: card, head: q('.hlp-top').offsetHeight }; },
      play: function (id, b) { play(byId(T, id), b); }
    });
    var startLesson = function (id) {
      if (id === 'overview') { var o = q('.hlp-overview'); if (o) o.click(); return; }
      var b = box.querySelector('.hlp-topic [data-l="' + id + '"]') || box.querySelector('.hlp-topic [data-g="' + id + '"]');
      if (b) b.click();
    };
    // Back from the overview: the hero folds to its one-row form once it counts as watched.
    var paintHero = function () {
      var o = q('.hlp-overview'); if (!o) return;
      var hid = o.hidden; o.outerHTML = hero();
      var n = q('.hlp-overview'); n.hidden = hid; n.onclick = function () { play(T.overview, n); };
    };
    st.top = 0; card.scrollTop = opts.at || 0;   // HELP-TOP: never reopens part-way down, except back from a walkthrough (GUIDE-RETURN)
    // HELP-TAB-LESSONS (request 402): a tab's ⋮ → "Lessons for this tab" opens Help on that tab's sections, scrolled to the first.
    if (opts.groups && opts.groups.length && allBtn) {
      var want_ = opts.groups.filter(function (id) { return allIds.indexOf(id) >= 0; });
      if (want_.length) {
        setOpen(want_.join(','));
        var first_ = q('#hlp-t-' + want_[0]);
        if (first_ && !beside()) { var head_ = q('.hlp-top'); card.scrollTop = Math.max(0, card.scrollTop + first_.getBoundingClientRect().top - card.getBoundingClientRect().top - (head_ ? head_.offsetHeight : 0) - 6); }
      }
    }
    tabletLayout();
    var want = opts.play && byId(T, opts.play);
    if (want && want.file) play(want);
    return box;
  }

  if (typeof window !== 'undefined') window.addEventListener('load', function () {   // the window became a tablet's, or a phone's
    if (window.OOT_TABLET) window.OOT_TABLET.changed(function () { var b = document.getElementById('oot-help'); if (b && b.ootLayout) b.ootLayout(); });
  });

  /** Has this phone started the overview? (The Home ⋮ dot.) */
  function overviewWatched() { return get('local', 'oot_overview_watched') === '1'; }
  /** HELP-TAB-LESSONS: which Help sections hold each tab's lessons. */
  var TAB_GROUPS = { home: ['first', 'start', 'band'], calendar: ['cal', 'gigs'], songs: ['songs', 'stage'], setlists: ['sets', 'stage', 'night'], chat: ['talk'], mates: ['band'], pay: ['pay'] };
  var api = { lessonShown: lessonShown, listed: listed, TAB_GROUPS: TAB_GROUPS, KEYWORDS: KEYWORDS, DESC: DESC, isNew: isNew, overviewWatched: overviewWatched, TUTORIALS: TUTORIALS, AUD: AUD, fmtLen: fmtLen, posterOf: posterOf, groups: groups, GROUPS: GROUPS, JOB_GROUPS: JOB_GROUPS, tabOf: tabOf, order: order, nextOf: nextOf, byId: byId, parseVtt: parseVtt, cueAt: cueAt, CSS: CSS, open: open };
  return api;
});
