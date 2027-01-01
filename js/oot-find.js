/**
 * OOT_FIND — Find anything (FIND-ANYTHING, the bandleader, Dec 25: "where do i find the Stage Mode thing...i looked in
 * setlist, songs home help menu, then thought, we need a search function, so i could type in a word like Stage, and id
 * get a list of tappable options, including take me there.").
 *
 * One box, opened from the top of Home ⋮, from every tab's ⋮ (beside Lessons for this tab) and from Help's search
 * ("Find … anywhere in the app"). Typing lists:
 *  - Features: each with a plain name, a one-line "where it lives" breadcrumb, Take me there (navigates and opens it) and
 *    Show me how when a Help lesson or walkthrough exists. A feature that needs a choice (which setlist?) opens the next
 *    gig's setlist when there is one, else lands on the list with a one-line hint.
 *  - Bandleader only: what owners and admins do, named so a musician knows it exists, with no Take me there.
 *  - Lessons: the Help lessons that match (▶ Watch, or ☝ Show me for a walkthrough).
 *  - In your band: songs, setlists, upcoming gigs and rehearsals, and mates, from what this phone already has loaded
 *    (so only what the musician can already see, and it works with no signal).
 *
 * The feature index is FEATURES below: one entry per thing a musician might look for. To add one, give it an id, a name,
 * `where` (the breadcrumb), optionally `what` (one plain sentence: what it is), `words` (the everyday words people type: synonyms, loose words), optionally `who` (who can
 * use it), `lesson` (a Help lesson id), and `go` (how Take me there gets there; see run()). The unit test
 * (workspace-proof/test/find.unit.test.mjs) fails when a ⋮ menu item or a Help lesson has no entry, or an entry's
 * menu label, function or lesson no longer exists.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_FIND = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ── Where each tab's ⋮ is ──────────────────────────────────────────────────────────────────────────────────────────
  var MENUS = {
    home: '#home-menu-btn', cal: '#cal-viewbar .cal-more', songs: '#songs-menu-btn', sets: '#setlists-menu-btn',
    chat: '#chat-menu-btn', band: '#band-roster-menu-btn', pay: '#pay-menu-btn'
  };
  var TAB_NAMES = { home: 'Home', cal: 'Calendar', songs: 'Songs', sets: 'Setlists', chat: 'Chat', band: 'Mates', pay: 'Pay' };

  // who: 'leader' (owners and admins), 'owner', 'member' (not a sub), or 'can:<action>' (js/oot-band-access.js, which
  // follows the band's own settings, e.g. Who can change setlists). Leader-only entries show to musicians under
  // "Bandleader only", with no Take me there. `hideIfNot: true` hides an entry outright (a sub and the band's pay).
  var FEATURES = [
    // ── Setlists ──
    { id: 'stage-mode', name: 'Gig mode', aka: 'Stage mode', where: 'Setlists → a setlist → Gig mode', tab: 'sets',
      what: 'Big lyrics on your phone at the gig, while the band plays.',
      words: 'gig mode stage mode live mode perform performance play show gig night big text one song at a time teleprompter prompter lyrics scrolling scroll words pedal page turner swipe next song full screen fullscreen only the words', go: { setlist: 'stage', item: 'Gig mode' } },
    { id: 'stage-settings', name: 'Gig setup: click, count-in, text size, pedal', aka: 'Stage settings', where: 'Setlists → a setlist → ⋮ → Gig setup', tab: 'sets',
      words: 'gig setup gig settings stage settings stage mode scroll scrolling lyrics lyric click metronome count in countin cue ready set beat tempo bpm text size font bigger smaller pedal page turner bluetooth airturn stomp box screen awake sleep headphones audio visual volume', go: { call: 'OOT_STAGE_SETTINGS.open', item: 'Gig setup' } },
    { id: 'stage-setlist', name: 'Printable setlist: print or phone copy', where: 'Setlists → a setlist → ⋮ → Printable setlist', tab: 'sets', lesson: 'stage-setlist',
      words: 'stage setlist printable print printed pdf paper copy picture image big text share phone copy gaffer floor monitor', go: { setlist: 'print', item: 'Printable setlist' } },
    { id: 'publish', name: 'Publish the setlist for the gig', where: 'Setlists → a setlist → ⋮ → Publish for the gig', tab: 'sets', who: 'leader', lesson: 'publish-setlist',
      words: 'publish send setlist band got it final version republish update revision', go: { setlist: 'menu', item: 'Publish for the gig' } },
    { id: 'add-setlist', name: 'Add a setlist', where: 'Setlists → ⋮ → Add setlist', tab: 'sets', who: 'can:setlist.create', lesson: 'build-setlist',
      words: 'new create setlist set list build make timed running time', go: { menu: 'sets', item: 'Add setlist' } },
    { id: 'add-to-setlist', name: 'Add songs to a setlist', where: 'Setlists → a setlist → ⋮ → Add song to setlist', tab: 'sets', who: 'can:setlist.update', lesson: 'build-setlist',
      words: 'add song songs setlist picker put in include', go: { setlist: 'menu', item: 'Add song to setlist' } },
    { id: 'set-break', name: 'Add a set break', where: 'Setlists → a setlist → ⋮ → Add set break', tab: 'sets', who: 'can:setlist.update',
      words: 'set break intermission set 2 second set divider half', go: { setlist: 'menu', item: 'Add set break' } },
    { id: 'encore', name: 'Add an encore', where: 'Setlists → a setlist → ⋮ → Add encore', tab: 'sets', who: 'can:setlist.update',
      words: 'encore end last song', go: { setlist: 'menu', item: 'Add encore' } },
    { id: 'reorder', name: 'Reorder a setlist\u2019s songs', where: 'Setlists → a setlist → ⋮ → Reorder songs', tab: 'sets', who: 'can:setlist.update', lesson: 'build-setlist',
      words: 'reorder order move drag rearrange sort song order', go: { setlist: 'menu', item: 'Reorder songs' } },
    { id: 'rename-setlist', name: 'Rename a setlist', where: 'Setlists → a setlist → ⋮ → Rename setlist', tab: 'sets', who: 'can:setlist.update',
      words: 'rename name title change setlist', go: { setlist: 'menu', item: 'Rename setlist' } },
    { id: 'remove-from-setlist', name: 'Remove a song from a setlist', where: 'Setlists → a setlist → ⋮ → Remove song from setlist', tab: 'sets', who: 'can:setlist.update',
      words: 'remove take out drop song setlist', go: { setlist: 'menu', item: 'Remove song from setlist' } },
    { id: 'link-gig', name: 'Link a setlist to a gig', where: 'Setlists → a setlist → ⋮ → Link to gig', tab: 'sets', who: 'can:setlist.update',
      words: 'link connect gig show which setlist', go: { setlist: 'menu', item: 'Link to gig' } },
    { id: 'share-setlist', name: 'Share a setlist', where: 'Setlists → a setlist → ⋮ → Share setlist', tab: 'sets', lesson: 'stage-setlist',
      words: 'share send text email export copy message setlist', go: { setlist: 'menu', item: 'Share setlist' } },
    { id: 'share-all-setlists', name: 'Share all setlists', where: 'Setlists → ⋮ → Share all setlists', tab: 'sets',
      words: 'share export every all setlists text', go: { menu: 'sets', item: 'Share all setlists' } },
    { id: 'setlist-perms', name: 'Who can change setlists', where: 'Setlists → ⋮ → Who can change setlists', tab: 'sets', who: 'can:band.setlistEdit',
      words: 'permission permissions edit allow musicians everyone change setlists who', go: { menu: 'sets', item: 'Who can change setlists' } },
    { id: 'delete-setlist', name: 'Delete a setlist', where: 'Setlists → a setlist → ⋮ → Delete setlist', tab: 'sets', who: 'can:setlist.delete',
      words: 'delete remove setlist trash', go: { setlist: 'menu', item: 'Delete setlist', show: true } },

    // ── Songs ──
    // SONG-PAGE (request 487): the bandleader, Dec 27: "if somebody does a search ... is it going to come up and say what
    // that means". `what` is that one plain sentence, shown under the name. `aka`: another name for it (its old one, or what the screen says), which a search finds just as well.
    { id: 'song-lyrics', name: 'Song lyrics', where: 'Songs → a song → ⋮ → Add lyrics or Edit lyrics', tab: 'songs', lesson: 'add-song',
      what: 'The words your band sings. Add them once; they scroll when you practice, and show big on stage in Gig mode.',
      words: 'lyrics lyric words teleprompter prompter scroll scrolling karaoke sing chords chordpro gig mode stage mode', go: { song: 'lyrics' } },
    { id: 'practice-recording', name: 'Another recording', where: 'Songs → a song → Add another recording', tab: 'songs',
      what: 'A second recording to listen to, like your band’s own. If your version is in the YouTube link, you don’t need it.',
      words: 'another second practice practise recording link our version own rehearsal take google drive dropbox listen audio', go: { song: 'practice' } },
    { id: 'how-lyrics', name: 'How lyrics work', where: 'Songs → a song → ⋮ → How lyrics work', tab: 'songs',
      what: 'Add lyrics, set them to scroll, practice, Gig mode: what each one is for, in order.',
      words: 'how lyrics work explain help difference between start steps', go: { song: 'how' } },
    { id: 'play-along', name: 'Practice this song', where: 'Songs → a song → ⋮ → Practice this song', tab: 'songs', lesson: 'play-along',
      what: 'Practice at home: the lyrics scroll with the recording. At a gig, use Gig mode.',
      words: 'play along practice practise home learn rehearse scroll scrolling lyrics karaoke recording words', go: { song: 'play' } },
    { id: 'lyrics-timing', name: 'Set lyrics to scroll', where: 'Songs → a song → ⋮ → Set lyrics to scroll', tab: 'songs', who: 'can:library.create', lesson: 'lyrics-timing',
      what: 'Tap along with the song once. After that its lyrics scroll in time, at practice and at the gig.',
      words: 'match fix set timing time sync scroll scrolling speed tap along lines move lyrics', go: { song: 'time' } },
    { id: 'youtube-link', name: 'YouTube link', where: 'Songs → a song → YouTube link', tab: 'songs', lesson: 'add-song',
      what: 'The version your band plays. Practice uses it.',
      words: 'youtube link video recording our version band original listen', go: { song: 'yt' } },
    { id: 'import-lyrics', name: 'Import lyrics files', where: 'Songs → ⋮ → Import lyrics files', tab: 'songs', who: 'can:library.create',
      words: 'import lyrics files folder chordpro word pdf text csv excel spreadsheet dropbox drive upload', go: { menu: 'songs', item: 'Import lyrics files' } },
    { id: 'add-song', name: 'Add a song', where: 'Songs → ⋮ → Add new song', tab: 'songs', who: 'can:library.create', lesson: 'add-song',
      words: 'add new song library create recording youtube spotify key tempo', go: { menu: 'songs', item: 'Add new song' } },
    { id: 'import-songs', name: 'Import or paste songs', where: 'Songs → ⋮ → Import or paste songs', tab: 'songs', who: 'can:library.create', lesson: 'import-songs',
      words: 'import paste list csv spreadsheet excel bulk many songs', go: { menu: 'songs', item: 'Import or paste songs' } },
    { id: 'suggest-song', name: 'Suggest a song', where: 'Songs → ⋮ → Suggest a song', tab: 'songs', who: 'member', hideIfNot: true, lesson: 'propose-song',
      words: 'suggest propose request idea vote cover new song', go: { menu: 'songs', item: 'Suggest a song' } },
    { id: 'song-suggestions', name: 'Song suggestions and votes', where: 'Songs → ⋮ → Song suggestions', tab: 'songs',
      words: 'suggestions vote votes voting pending history approve', go: { menu: 'songs', item: 'Song suggestions' } },
    { id: 'find-missing', name: 'Find missing song details (autofill, Tap tempo)', where: 'Songs → ⋮ → Find missing details', tab: 'songs', who: 'member', hideIfNot: true, lesson: 'fill-details',
      words: 'missing details tempo bpm tap tempo length duration artist autofill blank fill in', go: { menu: 'songs', item: 'Find missing details' } },
    { id: 'song-notes', name: 'Song notes and my own cues', where: 'Songs → a song → Song details', tab: 'songs',
      words: 'note notes cue cues reminder personal key bpm details song info', go: { song: 'details' } },
    { id: 'song-search', name: 'Search songs', where: 'Songs → the search box', tab: 'songs',
      words: 'search find song songs title artist filter library', go: { tab: 'songs', focus: '#song-search', type: true } },
    { id: 'share-library', name: 'Share the song list', where: 'Songs → ⋮ → Share library', tab: 'songs',
      words: 'share export song list library repertoire', go: { menu: 'songs', item: 'Share library' } },
    { id: 'delete-songs', name: 'Delete songs', where: 'Songs → ⋮ → Delete songs', tab: 'songs', who: 'leader',
      words: 'delete remove songs trash', go: { menu: 'songs', item: 'Delete songs', show: true } },

    // ── Calendar ──
    { id: 'book-gig', name: 'Book a gig', where: 'Calendar → tap the date → Show, performance', tab: 'cal', who: 'leader', lesson: 'book-gig',
      words: 'gig show book booking add new date venue performance concert', go: { tab: 'cal', hint: 'Tap the date of the gig, then Show, performance.' } },
    { id: 'add-rehearsal', name: 'Add a rehearsal', where: 'Calendar → tap the date → Practice, run-through, prep', tab: 'cal', who: 'leader',
      words: 'rehearsal practice add new run through prep jam', go: { tab: 'cal', hint: 'Tap the date, then Practice, run-through, prep.' } },
    { id: 'propose-rehearsal', name: 'Find a rehearsal date everyone can make', where: 'Calendar → ⋮ → Rehearsal proposals → + New proposal', tab: 'cal', who: 'can:proposal.create', hideIfNot: true, lesson: 'propose-rehearsal',
      words: 'propose proposal new vote poll date when rehearsal availability doodle', go: { menu: 'cal', item: 'Rehearsal proposals', focus: '#proposals-list .r828-proposal-add-btn', panel: '#proposals-list' } },
    { id: 'proposals', name: 'Rehearsal proposals and votes', where: 'Calendar → ⋮ → Rehearsal proposals', tab: 'cal', who: 'can:proposal.read', hideIfNot: true,
      words: 'proposals votes vote history confirm rehearsal', go: { menu: 'cal', item: 'Rehearsal proposals', panel: '#proposals-list' } },
    // GIG-OFFER-ANY-MEMBER (Dec 25): any bandmate but a sub sends one (the leaders book it).
    { id: 'gig-offer', name: 'Ask the band about a gig offer', where: 'Calendar → ⋮ → Gig offers → + New gig offer', tab: 'cal', who: 'member', lesson: 'gig-offer',
      words: 'offer gig offer new venue ask hold in maybe out available', go: { menu: 'cal', item: 'Gig offers', focus: '#reh-sheet .gof-new' } },
    { id: 'gig-offers', name: 'Gig offers: who\'s in, open offers and history', where: 'Calendar → ⋮ → Gig offers', tab: 'cal', who: 'member', lesson: 'answer-offer',
      words: 'gig offers offered list history answers in maybe out booked declined', go: { menu: 'cal', item: 'Gig offers' } },
    { id: 'share-schedule', name: 'Share the band schedule', where: 'Calendar → ⋮ → Share band schedule', tab: 'cal', lesson: 'share-rehearsal',
      words: 'share schedule send dates list calendar text upcoming', go: { menu: 'cal', item: 'Share band schedule' } },
    { id: 'phone-calendar', name: 'Put a gig in your phone\u2019s calendar', where: 'Calendar → a gig → ⋮ → Download calendar file', tab: 'cal', lesson: 'phone-calendar',
      words: 'phone calendar google apple outlook ical ics sync export subscribe native', go: { gig: 'menu', item: 'Download calendar file' } },
    { id: 'unavailable', name: 'Mark the dates you can\u2019t make', where: 'Calendar → tap the date → I\u2019m busy', tab: 'cal', lesson: 'unavailable',
      words: 'unavailable busy away vacation holiday blackout cant make out of town conflict', go: { tab: 'cal', hint: 'Tap the date you can\u2019t make, then mark it busy.' } },
    { id: 'show-view', name: 'Show view: tonight\u2019s run sheet', where: 'Calendar → a gig → ⋮ → Open show view', tab: 'cal', lesson: 'gig-day',
      words: 'show view tonight gig day night run sheet times setlist notes load in soundcheck stage', go: { gig: 'call', call: '_ootOpenShow', item: 'Open show view' } },
    { id: 'gig-sheet', name: 'Print the gig sheet', where: 'Calendar → a gig → ⋮ → Print gig sheet', tab: 'cal',
      words: 'print gig sheet paper pdf one page times where notes', go: { gig: 'menu', item: 'Print gig sheet' } },
    { id: 'share-gig', name: 'Share a gig', where: 'Calendar → a gig → ⋮ → Share gig', tab: 'cal',
      words: 'share gig send details text', go: { gig: 'menu', item: 'Share gig' } },
    { id: 'change-gig', name: 'Change or cancel a gig', where: 'Calendar → a gig → ⋮ → Send a gig change… or Cancel gig…', tab: 'cal', who: 'leader', lesson: 'change-gig',
      words: 'change edit cancel canceled update time gig got it', also: ['Cancel gig…'], go: { gig: 'menu', item: 'Send a gig change', show: true } },
    // Send a gig change has no date, so moving a gig to another day is Edit gig.
    { id: 'move-gig', name: 'Move a gig to another day', where: 'Calendar → a gig → ⋮ → Edit gig', tab: 'cal', who: 'leader',
      words: 'move reschedule postpone change edit date day gig', also: ['Edit '], go: { gig: 'menu', item: 'Edit gig', show: true } },
    { id: 'change-rehearsal', name: 'Change or cancel a rehearsal', where: 'Calendar → a rehearsal → ⋮ → Edit rehearsal or Cancel rehearsal…', tab: 'cal', who: 'leader',
      words: 'change edit move reschedule cancel canceled rehearsal practice', also: ['Cancel rehearsal…'], go: { tab: 'cal', hint: 'Open the rehearsal, then ⋮.' } },
    { id: 'venue-note', name: 'Note for next time at a venue', where: 'Calendar → a gig → ⋮ → Note for next time here', tab: 'cal', who: 'member', hideIfNot: true,
      words: 'venue note next time parking load in remember', go: { gig: 'menu', item: 'Note for next time here' } },
    { id: 'flyer', name: 'Make a gig flyer', where: 'Calendar → a gig → Flyer', tab: 'cal', lesson: 'flyer',
      words: 'flyer poster promo promote advert social instagram facebook graphic share', go: { gig: 'open', hint: 'Tap Flyer on the gig.' } },
    { id: 'filter-events', name: 'Filter the event list', where: 'Calendar → All events → ⋮ → Filter events', tab: 'cal',
      words: 'filter events list all events agenda only', go: { tab: 'cal', hint: 'Open All events, then ⋮ → Filter events.' } },
    { id: 'bandmate-busy', name: 'See when a bandmate is busy', where: 'Calendar → the date → Busy', tab: 'cal', lesson: 'bandmate-busy',
      words: 'busy bandmate conflict available who can make clash', go: { tab: 'cal', hint: 'A silver mark on a date means a bandmate is busy: tap the date.' } },
    { id: 'sub-gig', name: 'Bring in a sub for a gig', where: 'Mates → ⋮ → Invitations → as a sub', tab: 'band', who: 'leader', lesson: 'sub-gig',
      words: 'sub substitute dep fill in stand in guest player', go: { menu: 'band', item: 'Invitations' } },

    // ── Chat ──
    { id: 'band-chat', name: 'Band chat', where: 'Chat', tab: 'chat', lesson: 'chat',
      words: 'chat message messages talk group text band chat', go: { tab: 'chat' } },
    { id: 'dm', name: 'Message one bandmate', where: 'Chat → a bandmate\u2019s name', tab: 'chat', lesson: 'chat',
      words: 'dm direct message private one to one text bandmate', go: { tab: 'chat', hint: 'Tap a bandmate\u2019s name to message just them.' } },
    { id: 'chat-search', name: 'Search chats', where: 'Chat → ⋮ → Search chats', tab: 'chat',
      words: 'search messages find chat history old message', go: { menu: 'chat', item: 'Search chats' } },
    { id: 'shared-items', name: 'Shared items in chat', where: 'Chat → ⋮ → Shared items', tab: 'chat',
      words: 'shared links files flyers setlists attachments photos', go: { menu: 'chat', item: 'Shared items' } },
    { id: 'announcements', name: 'Announcements', where: 'Home → ⋮ → Announcements', tab: 'home', lesson: 'announcement',
      words: 'announcement announcements news notice pinned post bell', go: { menu: 'home', item: 'Announcements' } },

    // ── Mates ──
    { id: 'invite', name: 'Invite a musician', where: 'Mates → ⋮ → Invitations', tab: 'band', who: 'leader', lesson: 'invite',
      words: 'invite invitation add member join link bandmate new musician player', go: { menu: 'band', item: 'Invitations' } },
    { id: 'cancel-invite', name: 'Cancel an invitation', where: 'Mates → ⋮ → Invitations → Pending', tab: 'band', who: 'leader', lesson: 'cancel-invite',
      words: 'cancel revoke invite invitation link pending undo', go: { menu: 'band', item: 'Invitations' } },
    { id: 'roles', name: 'Roles: admin, musician or sub', where: 'Mates → ⋮ → Roles', tab: 'band', who: 'leader', lesson: 'change-role',
      words: 'role roles admin owner permission promote leader musician sub guest', go: { menu: 'band', item: 'Roles' } },
    { id: 'remove-member', name: 'Remove someone from the band', where: 'Mates → a bandmate → ⋮ → Remove from band', tab: 'band', who: 'leader', lesson: 'remove-member',
      words: 'remove kick leave former member delete bandmate', go: { tab: 'band', hint: 'Tap ⋮ on the bandmate\u2019s card, then Remove from band.' } },
    { id: 'original-app', name: 'Musicians from the original app', where: 'Mates → ⋮ → Musicians from the original app', tab: 'band', who: 'leader',
      words: 'original app old app link linked confirm r968 history', go: { menu: 'band', item: 'Musicians from the original app' } },
    { id: 'profile-photo', name: 'My profile photo', where: 'Mates → ⋮ → My profile photo', tab: 'band', who: 'can:portrait.own', lesson: 'profile-photo',
      words: 'profile photo picture avatar portrait face selfie me', go: { menu: 'band', item: 'My profile photo' } },
    { id: 'my-phone', name: 'My phone and email', where: 'Mates → your card → ⋮ → My phone & email', tab: 'band',
      words: 'phone email number contact details my info', go: { tab: 'band', hint: 'Tap ⋮ on your own card, then My phone & email.' } },
    { id: 'pay-me', name: 'How to pay me (Venmo, Zelle…)', where: 'Mates → ⋮ → How to pay me', tab: 'band', lesson: 'pay-me',
      words: 'pay me venmo zelle paypal cash app cashapp payment details bank paid money', go: { menu: 'band', item: 'How to pay me' } },
    { id: 'band-name', name: 'Change the band\u2019s name', where: 'Mates → ⋮ → Band name', tab: 'band', who: 'owner',
      words: 'band name rename change name', go: { menu: 'band', item: 'Band name' } },
    { id: 'contacts', name: 'Band contacts: call, text, email', where: 'Mates → Contacts', tab: 'band', who: 'can:contacts.read', hideIfNot: true, lesson: 'contacts',
      words: 'contacts contact phone number call text email venue promoter sound tech booker', go: { tab: 'band', focus: '#contacts-list, #ml' }, tablet: { where: 'Mates → Contacts', go: { call: '_ootShowContacts', focus: '#contacts-pane' } } },
    { id: 'share-contacts', name: 'Share contacts', where: 'Mates → ⋮ → Share contacts', tab: 'band', who: 'can:contacts.read', hideIfNot: true,
      words: 'share contacts vcf export address book', go: { menu: 'band', item: 'Share contacts' } },

    // ── Pay ──
    { id: 'pay', name: 'Split the gig pay', where: 'Pay → + New transaction → Split gig pay', tab: 'pay', who: 'leader', hideIfNot: true, lesson: 'pay',
      words: 'pay money split payout cut share fee cash earnings paid gig pay', go: { tab: 'pay' } },
    { id: 'pay-log', name: 'Pay log: every payout', where: 'Pay → ⋮ → Pay log', tab: 'pay', who: 'can:pay.read', hideIfNot: true,
      words: 'pay log payouts payout history money paid earnings my pay gig pay', go: { menu: 'pay', item: /^pay log/i }, tablet: { where: 'Pay → Pay log', go: { call: 'OOT_PAY_UI.openLogSheet', focus: '#pl .pay-log-row' } } },
    { id: 'pay-report', name: 'Pay report', where: 'Pay → ⋮ → Pay report', tab: 'pay', who: 'can:pay.read', hideIfNot: true,
      words: 'pay report money statement earnings total year tax', go: { menu: 'pay', item: /pay report$/i } },
    { id: 'reimburse', name: 'Reimbursement requests', where: 'Pay → ⋮ → My paid-back requests', tab: 'pay', who: 'can:pay.read', hideIfNot: true,
      words: 'reimburse reimbursement expense expenses paid back gas costs receipt money', go: { menu: 'pay', item: 'My paid-back requests' } },
    { id: 'past-gigs', name: 'Past gigs and their pay', where: 'Pay → ⋮ → Past gigs', tab: 'pay', who: 'can:pay.read', hideIfNot: true,
      words: 'past gigs history old previous pay money', go: { menu: 'pay', item: 'Past gigs' } },
    { id: 'record-reimbursement', name: 'Record a reimbursement', where: 'Pay → + New transaction → Reimbursement → For a bandmate', tab: 'pay', who: 'leader',
      words: 'record reimbursement pay back expense money', go: { tab: 'pay', hint: 'Tap + New transaction, then Reimbursement, then For a bandmate.' } },
    { id: 'pay-open', name: 'Who sees the band\u2019s money', where: 'Pay → ⋮ → Who sees the band\u2019s money', tab: 'pay', who: 'leader', lesson: 'pay-open',
      words: 'money private open see visibility who sees pay fee', go: { menu: 'pay', item: 'Who sees the band' } },
    { id: 'settle-up', name: 'Mark people paid, or report a pay mistake', where: 'Pay → bandmates to pay, or ⋮ → Pay log → a payout', tab: 'pay', who: 'can:pay.read', hideIfNot: true, lesson: 'settle-up',
      words: 'paid owed settle settle up mistake wrong amount money', go: { tab: 'pay', hint: 'Tap the \u201cbandmates to pay\u201d line, or \u22ee \u2192 Pay log and the gig\u2019s payout.' },
      tablet: { where: 'Pay → a payout in the Pay log', go: { call: 'OOT_PAY_UI.openLogSheet', focus: '#pl .pay-log-row', hint: 'Tap the gig\u2019s payout. It opens beside the log.' } } },
    { id: 'share-pay', name: 'Share the pay log', where: 'Pay → ⋮ → Share Pay log', tab: 'pay', who: 'can:pay.read', hideIfNot: true,
      words: 'share pay log export csv spreadsheet money', go: { menu: 'pay', item: 'Share Pay log' } },

    // ── Home ⋮ and you ──
    { id: 'notifications', name: 'Alerts and notification settings', where: 'Home → ⋮ → My notifications', tab: 'home', lesson: 'notifications',
      words: 'notifications notification alerts alert notify buzz sound mute push reminders bell settings what i hear', go: { menu: 'home', item: 'My notifications' } },
    { id: 'on-stage', name: 'On stage (quiet alerts)', where: 'Home → ⋮ → My notifications → On stage', tab: 'home', lesson: 'notifications',
      words: 'stage on stage quiet silence silent mute do not disturb dnd alerts notifications', go: { menu: 'home', item: 'My notifications', focus: '#oot-prefs .np-stage-state' } },
    { id: 'quiet-hours', name: 'Quiet hours', where: 'Home → ⋮ → My notifications → Quiet hours', tab: 'home', lesson: 'notifications',
      words: 'quiet hours night sleep mute silence alerts notifications', go: { menu: 'home', item: 'My notifications', focus: '#oot-prefs .np-quiet' } },
    { id: 'phone-alerts', name: 'Phone alerts on this phone', where: 'Home → ⋮ → My notifications → Phone alerts', tab: 'home', lesson: 'phone-setup',
      words: 'phone alerts push lock screen notifications turn on test install home screen', go: { menu: 'home', item: 'My notifications', focus: '#oot-prefs .np-phone' } },
    { id: 'help', name: 'Help & tutorials', where: 'Home → ⋮ → Help & tutorials', tab: 'home',
      words: 'help tutorial tutorials video videos lesson lessons how to learn guide', go: { menu: 'home', item: 'Help & tutorials' } },
    { id: 'whats-new', name: 'What\u2019s new', where: 'Home → ⋮ → What\u2019s new', tab: 'home',
      words: 'whats new updates changes release notes latest', go: { menu: 'home', item: 'What\u2019s new' } },
    { id: 'band-photo', name: 'Change the band photo', where: 'Home → ⋮ → Change band photo', tab: 'home', who: 'leader', lesson: 'band-look',
      words: 'band photo picture home image background whole photo zoom fill credit', go: { menu: 'home', item: 'Change band photo' } },
    { id: 'band-logo', name: 'Change the band logo', where: 'Home → ⋮ → Change logo', tab: 'home', who: 'leader', lesson: 'band-look',
      words: 'logo brand image band look small icon round cut out circle zoom size', go: { menu: 'home', item: 'Change logo' } },
    { id: 'tagline', name: 'Words under the logo', where: 'Home → ⋮ → Words under the logo', tab: 'home', who: 'leader',
      words: 'tagline catchphrase slogan motto words under logo line text', go: { menu: 'home', item: 'Words under the logo' } },
    { id: 'band-id', name: 'Band ID for support', where: 'Home → ⋮ → App version & updates → Support details', tab: 'home',
      words: 'band id support details identifier code number', go: { menu: 'home', item: 'App version & updates' } },
    { id: 'band-links', name: 'Band links (Facebook, Instagram, YouTube)', where: 'Home → ⋮ → Band links', tab: 'home', who: 'leader',
      words: 'facebook instagram youtube channel social media links website band links', go: { menu: 'home', item: /^(Band links|Add social links)/ } },
    { id: 'band-activity', name: 'Band activity', where: 'Home → ⋮ → Band activity', tab: 'home',
      words: 'activity log history who changed what', go: { menu: 'home', item: 'Band activity', missing: 'Band activity is for the band\u2019s owners and admins.' } },
    { id: 'assistant', name: 'Ask Riffley', where: 'Home → ⋮ → Ask Riffley', tab: 'home',
      words: 'riffley assistant ai ask smart voice fill form type it', lesson: 'assistant', go: { menu: 'home', item: 'Ask Riffley', missing: 'Riffley isn\u2019t switched on for this band yet.' } },
    { id: 'display', name: 'Light or dark mode', where: 'Home → ⋮ → Display mode', tab: 'home',
      words: 'dark light theme display mode night colors colours bright', go: { menu: 'home', item: 'Display mode' } },
    { id: 'devices', name: 'Use the app on another device', where: 'Home → ⋮ → Use … on another device', tab: 'home', lesson: 'phone-setup',
      words: 'another device tablet ipad phone second qr code scan link sign in same login', go: { menu: 'home', item: /^Use( |$)/ } },
    { id: 'arrange-tabs', name: 'Arrange tabs', where: 'Home → ⋮ → Arrange tabs', tab: 'home',
      words: 'tabs order arrange reorder hide tab bar', go: { menu: 'home', item: 'Arrange tabs' } },
    { id: 'privacy', name: 'Privacy & data', where: 'Home → ⋮ → Privacy & data', tab: 'home',
      words: 'privacy data delete account leave band personal', go: { menu: 'home', item: 'Privacy & data' } },
    { id: 'switch-band', name: 'Switch band', where: 'Home → ⋮ → Your bands', tab: 'home', lesson: 'second-band',
      words: 'switch band your bands another band other bands change band', go: { menu: 'home', item: 'Your bands', missing: 'You\u2019re in one band. To start or join another: Home ⋮ → Create another band.' } },
    { id: 'new-band', name: 'Start another band', where: 'Home → ⋮ → Create another band', tab: 'home', lesson: 'second-band',
      words: 'create another band new band second start join', go: { menu: 'home', item: 'Create another band' } },
    { id: 'version', name: 'App version & updates', where: 'Home → ⋮ → App version & updates', tab: 'home',
      words: 'version update updates build refresh latest', go: { menu: 'home', item: 'App version & updates' } },
    { id: 'feedback', name: 'Send feedback', where: 'Home → ⋮ → Send feedback', tab: 'home', lesson: 'feedback',
      words: 'feedback bug report problem idea suggestion contact support help broken', go: { call: '_ootFbOpen', item: 'Send feedback' } },
    { id: 'beta', name: 'About the beta', where: 'Home → ⋮ → About the beta', tab: 'home',
      words: 'beta test study about', go: { menu: 'home', item: 'About the beta', missing: 'This band isn\u2019t in the beta.' } },
    { id: 'tonight', name: 'Tonight\u2019s gig on Home', aka: 'Next gig', where: 'Home → Tonight', tab: 'home', lesson: 'gig-day',
      words: 'tonight gig day today directions map load in soundcheck got it next gig', go: { tab: 'home' } },
    { id: 'sign-out', name: 'Sign out', where: 'Home → ⋮ → Sign out', tab: 'home',
      words: 'sign out log out logout signout', go: { menu: 'home', item: 'Sign out' } }
  ];

  // ⋮ items that are deliberately not in the index (the unit test reads this): what they are and why.
  var NOT_INDEXED = {
    'Share': 'the band image viewer\u2019s share, not a feature on its own',
    'Suggest a Song': 'the original app (not a private band)',
    'Add member': 'the original app (not a private band)',
    'Send invite': 'the original app (not a private band)',
    'Band image': 'the original app (not a private band)',
    'Member activity': 'the original app\u2019s admin tools',
    'Notification log': 'the original app\u2019s admin tools',
    'Beta dashboard': 'Rich\u2019s beta administrator tools',
    'Preview tutorials welcome': 'Rich\u2019s beta administrator tools',
    'Fill practice band': 'staging practice data',
    'Practice Set A': 'staging practice data', 'Practice Set B · Acoustic': 'staging practice data',
    'Switch account (staging)': 'staging only',
    'Share rehearsal': 'one rehearsal\u2019s own share, on its day; Share the band schedule is the entry for sharing dates',
    'Band photo': 'the same as Change band photo (Mates ⋮)', 'Band logo': 'the same as Change logo (Mates ⋮)',
    'Change band photo': 'indexed as band-photo', 'Change logo': 'indexed as band-logo',
    'Filter events': 'indexed as filter-events (All events ⋮)', 'Share All events': 'the All events list\u2019s share (indexed under share-schedule\u2019s words)',
    'Copy': 'a button inside a share sheet', 'Download': 'a button inside a share sheet',
    'Who can change setlists': 'indexed as setlist-perms',
    'Rename / Reorder': 'the original app\u2019s setlist menu (a private band has Rename setlist and Reorder songs)',
    'Lessons for this tab': 'Help\u2019s own entry in each tab\u2019s ⋮ (Help is indexed as help)'
  };
  // Help lessons reached through the Lessons group only (no single ⋮ item of their own).
  var LESSON_ONLY = ['overview', 'quick-start', 'republish-setlist', 'propose-song'];

  var STOP = { a: 1, an: 1, the: 1, to: 1, my: 1, i: 1, me: 0, how: 1, do: 1, does: 1, where: 1, is: 1, are: 1, find: 1, can: 1, of: 1, for: 1, on: 0, in: 0, and: 1, or: 1, it: 1, what: 1, whats: 0, with: 1, get: 1, see: 0, there: 1, please: 1 };

  // ── Matching (pure; unit tested) ───────────────────────────────────────────────────────────────────────────────────
  function norm(t) { return String(t == null ? '' : t).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  function stem(w) { return w.length > 3 && /s$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w; }
  function tokens(q) {
    var all = norm(q).split(' ').filter(Boolean);
    var kept = all.filter(function (w) { return !STOP[w]; });
    return (kept.length ? kept : all).map(stem);
  }
  function wordsOf(t) { return norm(t).split(' ').filter(Boolean).map(stem); }
  /** How well one query word matches a list of words: 2 whole word, 1 the start of a word (2+ letters), 0 none. */
  function hit(tok, ws) {
    var best = 0;
    for (var i = 0; i < ws.length; i++) {
      if (ws[i] === tok) return 2;
      if (tok.length >= 2 && ws[i].indexOf(tok) === 0) best = 1;
    }
    return best;
  }
  /** Score fields [[text, weight]…] against the query words: 0 unless every word matches somewhere. */
  function score(toks, fields) {
    if (!toks.length) return 0;
    var lists = fields.map(function (f) { return [wordsOf(f[0]), f[1]]; });
    var total = 0;
    for (var i = 0; i < toks.length; i++) {
      var best = 0;
      for (var j = 0; j < lists.length; j++) { var h = hit(toks[i], lists[j][0]); if (h) best = Math.max(best, h * lists[j][1]); }
      if (!best) return 0;
      total += best;
    }
    return total;
  }
  function isLeader(role) { return role === 'owner' || role === 'admin'; }
  /** 'yes' (can use it), 'leader' (an owner's or admin's: shown as Bandleader only) or 'no' (hidden). */
  function access(f, ctx) {
    var w = f.who, role = ctx && ctx.role;
    if (!w || !role) return 'yes';
    var ok;
    if (w === 'leader') ok = isLeader(role);
    else if (w === 'owner') ok = role === 'owner';
    else if (w === 'member') ok = role !== 'guest';
    else if (w.indexOf('can:') === 0) ok = ctx.can ? !!ctx.can(w.slice(4)) : true;
    else ok = true;
    if (ok) return 'yes';
    if (f.hideIfNot || role === 'guest') return 'no';
    return 'leader';
  }
  function featureScore(f, toks) { return score(toks, [[f.name + (f.aka ? ' ' + f.aka : ''), 3], [f.words, 2], [f.where, 1]]); }

  /** Lessons (Help) that match: { id, title, len, file, guide, aud }. */
  function lessonHits(toks, H, guided) {
    if (!H || !H.TUTORIALS) return [];
    var out = [], T = H.TUTORIALS, K = H.KEYWORDS || {}, D = H.DESC || {};
    var all = [T.overview];
    T.topics.forEach(function (tp) { tp.lessons.forEach(function (l) { all.push(l); }); });
    all.forEach(function (l) {
      var g = !!(guided && guided(l.id));
      if (!l.file && !g) return;
      var s = score(toks, [[l.title, 3], [K[l.id] || '', 2], [D[l.id] || l.sub || '', 1]]);
      if (s) out.push({ id: l.id, title: l.title, len: l.len || '', file: !!l.file, guide: g, aud: l.aud, s: s });
    });
    return out.sort(function (a, b) { return b.s - a.s; });
  }

  /**
   * The results for a query. ctx: { role, can(action), data: { songs, setlists, events, mates, today }, help, guided }.
   * Returns { q, toks, features, leaderOnly, lessons, band: { songs, setlists, events, mates }, total }.
   */
  function search(q, ctx) {
    ctx = ctx || {};
    var toks = tokens(q);
    var out = { q: String(q || '').trim(), toks: toks, features: [], leaderOnly: [], lessons: [], band: { songs: [], setlists: [], events: [], mates: [] }, total: 0, closest: [] };
    if (!toks.length) return out;
    FEATURES.forEach(function (f, i) {
      var a = access(f, ctx); if (a === 'no') return;
      var s = featureScore(f, toks); if (!s) return;
      (a === 'yes' ? out.features : out.leaderOnly).push({ f: f, s: s, i: i });
    });
    var bySc = function (a, b) { return b.s - a.s || a.i - b.i; };
    out.features.sort(bySc); out.leaderOnly.sort(bySc);
    out.features = out.features.map(function (x) { return x.f; });
    out.leaderOnly = out.leaderOnly.map(function (x) { return x.f; });
    out.lessons = lessonHits(toks, ctx.help, ctx.guided).filter(function (l) { return !(l.aud === 'leader' && l.guide && !l.file && ctx.role && !isLeader(ctx.role)); });
    var d = ctx.data || {};
    var pick = function (list, fields) {
      var hits = [];
      (list || []).forEach(function (x, i) { var s = score(toks, fields(x)); if (s) hits.push({ x: x, s: s, i: i }); });
      return hits.sort(function (a, b) { return b.s - a.s || a.i - b.i; }).map(function (h) { return h.x; });
    };
    out.band.songs = pick(d.songs, function (s) { return [[s.title, 3], [s.artist || '', 2]]; });
    out.band.setlists = pick(d.setlists, function (s) { return [[s.name, 3], ['setlist', 1], [s.gig || '', 1]]; });
    out.band.events = pick(d.events, function (e) { return [[e.title, 3], [e.venue || '', 2], [e.type === 'gig' ? 'gig show' : 'rehearsal practice', 1], [e.when || '', 1]]; });
    out.band.mates = pick(d.mates, function (m) { return [[m.name, 3], [m.instrument || '', 2], [m.roleWord || '', 1]]; });
    out.total = out.features.length + out.leaderOnly.length + out.lessons.length + out.band.songs.length + out.band.setlists.length + out.band.events.length + out.band.mates.length;
    // Nothing has every word ("karaoke machine"): the features that have some of them, as Closest matches.
    out.closest = [];
    if (!out.total && toks.length > 1) {
      FEATURES.forEach(function (f, i) {
        if (access(f, ctx) !== 'yes') return;
        var s = 0, n = 0;
        toks.forEach(function (t) { var v = featureScore(f, [t]); if (v) { s += v; n++; } });
        if (n) out.closest.push({ f: f, s: n * 100 + s, i: i });
      });
      out.closest = out.closest.sort(bySc).slice(0, 4).map(function (x) { return x.f; });
    }
    return out;
  }

  /** The setlist a "which setlist?" feature opens: the next gig's (with songs), else the only one with songs. */
  function pickSetlist(setlists, events, today) {
    var withSongs = (setlists || []).filter(function (s) { return (s.songs || []).some(function (x) { return x && !x.divider; }); });
    var gigs = (events || []).filter(function (e) { return e && e.type === 'gig' && !e.canceled && e.date && e.date >= today; })
      .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    for (var i = 0; i < gigs.length; i++) {
      var s = withSongs.filter(function (x) { return x.linkedGigId != null && String(x.linkedGigId) === String(gigs[i].id); })[0];
      if (s) return { setlist: s, gig: gigs[i] };
    }
    return withSongs.length === 1 ? { setlist: withSongs[0], gig: null } : null;
  }
  function nextGig(events, today) {
    return (events || []).filter(function (e) { return e && e.type === 'gig' && !e.canceled && e.date && e.date >= today; })
      .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); })[0] || null;
  }
  /** The empty box's suggestions. */
  var SUGGEST = ['Gig mode', 'Lyrics', 'Click and count-in', 'Alerts', 'Invite', 'Pay', 'Flyer', 'Print setlist'];

  // ── In the app ─────────────────────────────────────────────────────────────────────────────────────────────────────
  var W = typeof window !== 'undefined' ? window : null;
  function fnAt(path) {
    if (!W) return null;
    var cur = W, ps = String(path).split('.');
    for (var i = 0; i < ps.length; i++) { if (cur == null) return null; cur = cur[ps[i]]; }
    return typeof cur === 'function' ? cur : null;
  }
  function call(path) { var f = fnAt(path); if (!f) return undefined; var o = path.indexOf('.') > 0 ? fnAt.ctx(path) : W; return f.apply(o, [].slice.call(arguments, 1)); }
  fnAt.ctx = function (path) { var ps = String(path).split('.'); ps.pop(); var cur = W; ps.forEach(function (p) { cur = cur && cur[p]; }); return cur; };
  function glob(name) { try { return W ? (0, eval)(name) : undefined; } catch (e) { return undefined; } }   // the app's top-level vars (let/var)
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function role() { try { return call('_ootMyBandRole') || null; } catch (e) { return null; } }
  function can(a) { try { var f = fnAt('_ootCan'); return f ? !!f(a) : true; } catch (e) { return true; } }
  function whenLabel(date) {
    try { var d = new Date(date + 'T12:00:00'); return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); } catch (e) { return date; }
  }
  /** What this phone already has: only what the musician can see (the app loaded it under their band role). */
  function bandData() {
    var today = ymd(new Date());
    var lib = glob('library') || [], sets = glob('sets') || [], evs = glob('events') || [];
    var mates = []; try { mates = call('_ootMatesRows') || []; } catch (e) { mates = glob('members') || []; }
    var details = glob('gigDetails') || {};
    var gigName = function (id) { var e = evs.filter(function (x) { return String(x.id) === String(id); })[0]; return e ? e.title || '' : ''; };
    return {
      today: today,
      songs: lib.filter(function (s) { return s && s.title; }).map(function (s) { return { id: s.id, title: s.title, artist: s.artist || '' }; }),
      setlists: sets.filter(function (s) { return s && s.name; }).map(function (s) { return { id: s.id, name: s.name, n: (s.songs || []).filter(function (x) { return x && !x.divider; }).length, gig: s.linkedGigId != null ? gigName(s.linkedGigId) : '' }; }),
      events: evs.filter(function (e) { return e && (e.type === 'gig' || e.type === 'rehearsal') && !e.canceled && e.date && e.date >= today; })
        .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); })
        .map(function (e) { var dd = details[String(e.id)] || {}; return { id: e.id, type: e.type, title: e.title || (e.type === 'gig' ? 'Gig' : 'Rehearsal'), venue: dd.venue || e.venue || e.loc || '', date: e.date, when: whenLabel(e.date) }; }),
      mates: mates.filter(function (m) { return m && m.name; }).map(function (m) { return { id: m.id, name: m.name, instrument: m.instrument || m.inst || '' }; })
    };
  }
  function ctxNow() {
    return { role: role(), can: can, data: bandData(), help: W && W.OOT_HELP, guided: function (id) { try { return !!(W.OOT_GUIDE && W.OOT_GUIDE.has(id)); } catch (e) { return false; } } };
  }
  var hintNow = '';
  function toast(t) { hintNow = t; try { call('toast', t, { tone: 'info', duration: 7000 }); } catch (e) {} }
  /** Back on the results (FIND-RETURN): a hint Take me there left showing ("Tap Flyer on the gig.") is about the screen
      that just closed, so it goes with it. */
  function clearHint() {
    if (!hintNow || !W) return;
    var el = document.getElementById('app-toast'), t = hintNow; hintNow = '';
    if (el && el.style.display !== 'none' && (el.textContent || '').replace(/\s+/g, ' ').trim() === t && fnAt('_toastArm')) try { W._toastArm(0); } catch (e) {}
  }
  function tabTo(id) {
    var b = document.getElementById('tb-' + id);
    var sc = document.getElementById('sc-' + id);
    if (sc && sc.classList.contains('on')) return;
    try { if (fnAt('go')) W.go(id, b); else if (b) b.click(); } catch (e) { if (b) b.click(); }
  }
  function wait(test, ms) {
    return new Promise(function (res) {
      var t0 = Date.now();
      (function tick() { var v = null; try { v = test(); } catch (e) {} if (v) return res(v); if (Date.now() - t0 > (ms || 3000)) return res(null); setTimeout(tick, 60); })();
    });
  }
  /** Scroll an element into view and ring it for a moment, so the eye lands on it. */
  function spot(sel) {
    return wait(function () { var el = document.querySelector(sel); return el && el.offsetParent !== null ? el : null; }, 4000).then(function (el) {
      if (!el) return null;
      try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { el.scrollIntoView(); }
      el.classList.add('oot-find-spot');
      setTimeout(function () { el.classList.remove('oot-find-spot'); }, 2600);
      return el;
    });
  }
  /**
   * FIND-RETURN: a panel inside a tab that Take me there opened (Calendar's Rehearsal proposals) counts as a screen
   * opened from Find while it shows (js/oot-back.js reads [data-oot-layer]), so its × or Back brings Find back. Only
   * this once: the mark goes when the panel closes.
   */
  function asScreen(sel) {
    var on = function (el) { return !!(el && el.isConnected && el.getClientRects().length); };   // it can be position:fixed (no offsetParent)
    wait(function () { var el = document.querySelector(sel); return on(el) ? el : null; }, 3000).then(function (el) {
      if (!el) return;
      el.setAttribute('data-oot-layer', 'find');
      var t = setInterval(function () { if (!on(el)) { el.removeAttribute('data-oot-layer'); clearInterval(t); } }, 300);
    });
  }
  function labelOf(b) { var l = b.querySelector('.songs-sheet-btn-label'); return l ? l.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function itemMatch(lbl, item) { return item instanceof RegExp ? item.test(lbl) : lbl.indexOf(item) === 0; }
  /**
   * Open a ⋮ and tap one of its items, as a person would, without showing the menu (Take me there goes straight to what
   * the item opens). `show`: open the menu and leave it showing, the item ringed (a delete or cancel is never tapped for
   * you). Returns false when the item isn't there for you.
   */
  function viaMenu(opener, item, show) {
    var before = document.querySelectorAll('.oot-action-backdrop').length;
    try { opener(); } catch (e) { return Promise.resolve(false); }
    return wait(function () { var all = document.querySelectorAll('.oot-action-backdrop'); return all.length > before ? all[all.length - 1] : null; }, 2500).then(function (menu) {
      if (!menu) return false;
      var btn = [].filter.call(menu.querySelectorAll('.songs-sheet-btn'), function (b) { return itemMatch(labelOf(b), item); })[0];
      if (!btn) { menu.remove(); return false; }
      if (show) { btn.classList.add('oot-find-spot'); try { btn.scrollIntoView({ block: 'center' }); } catch (e) {} return true; }
      // FIND-RETURN: the menu only passes the tap on, unseen; it isn't a screen the person opened (js/oot-back.js
      // passes over it, so closing what the item opens brings Find back, not "the job is done").
      menu.style.opacity = '0'; menu.style.transition = 'none'; menu.setAttribute('data-oot-transit', '1');
      btn.click();
      return true;
    });
  }
  function openTabMenu(tab, item, show) {
    tabTo(tab);
    var sel = MENUS[tab];
    return wait(function () { var b = document.querySelector(sel); return b || null; }, 2000).then(function (b) {
      if (!b) return false;
      return viaMenu(function () { b.click(); }, item, show);
    });
  }
  function expandSetlist(s) {
    tabTo('sets');
    W._expandedSetlistId = s.id;
    try { if (typeof glob('setsViewState') !== 'undefined') (0, eval)('setsViewState = "list"'); } catch (e) {}
    try { call('rSets'); } catch (e) {}
    return wait(function () { return document.querySelector('#sc-sets .expanded-setlist-header'); }, 2500);
  }
  function chooseHint(kind) {
    return kind === 'setlist' ? 'Open a setlist, then ⋮.' : kind === 'gig' ? 'Open a gig on the Calendar, then ⋮.' : '';
  }

  /**
   * Take me there. A feature's `go`:
   *  - { tab }                      the tab, then `focus` (ringed) and/or `hint` (a one-line toast);
   *  - { menu: tab, item }          the tab's ⋮ item, tapped for you (`show`: the menu left open, the item ringed);
   *  - { setlist: 'stage'|'print'|'menu', item }  the next gig's setlist (or the only one), opened on Setlists, then
   *                                 Stage mode / Stage setlist / its ⋮ item; with no clear choice, Setlists and a hint;
   *  - { gig: 'open'|'menu'|'call', item, call }  the next gig's details (its ⋮ item, or a function given the gig id);
   *  - { song: 'details' or a SONG_GO name } Songs, with a hint; the next Song details opened shows that part;
   *  - { call }                     a function, then `focus`.
   * `missing`: what to say when the ⋮ item isn't there for you.
   */
  function here(f) { return f.tablet && W._ootTab && W._ootTab() ? f.tablet : f; }   // where a tablet has it, when that differs
  function run(f, back) {
    var g = here(f).go || {}, d = bandData();
    var done = function (ok) {
      if (ok === false) {
        // FIND-RETURN: nothing opened, so the person stays on the results they were reading (same words, same place),
        // with the note saying why, instead of being left on a tab with nothing to show.
        if (back && back.q) open({ q: back.q, back: true, at: back.at });
        toast(g.missing || ('It\u2019s not available to you here. It lives at: ' + here(f).where)); return;
      }
      if (g.panel) asScreen(g.panel);
      if (g.focus) spot(g.focus).then(function (el) { if (el && g.type) try { el.focus(); } catch (e) {} });
      if (g.hint) toast(g.hint);
    };
    if (g.setlist) {
      var p = pickSetlist(glob('sets'), glob('events'), d.today);
      if (!p) {
        tabTo('sets');
        // FIND-RETURN: with no setlist at all, "Which setlist? Open a setlist" pointed at nothing.
        var none = !(glob('sets') || []).some(function (x) { return x && x.name; });
        toast(none ? 'No setlists yet. ' + (can('setlist.create') ? 'Add one first: Setlists \u22ee \u2192 Add setlist.' : 'They show here once the band adds one.')
          : 'Which setlist? ' + (g.setlist === 'stage' ? 'Open a setlist, then tap Gig mode.' : chooseHint('setlist') + ' ' + f.name + ' is in that menu.'));
        return Promise.resolve();
      }
      return expandSetlist(p.setlist).then(function () {
        if (g.setlist === 'stage' && fnAt('_ootOpenStageMode')) return W._ootOpenStageMode(p.setlist);
        if (g.setlist === 'print' && fnAt('_ootOpenStage')) return W._ootOpenStage(p.setlist);
        return viaMenu(function () { var k = document.querySelector('#sc-sets .setlist-expanded-kebab'); if (k) k.click(); }, g.item, g.show).then(done);
      });
    }
    if (g.gig) {
      var ev = nextGig(glob('events'), d.today);
      if (!ev) { tabTo('cal'); toast('No upcoming gig yet. ' + chooseHint('gig')); return Promise.resolve(); }
      tabTo('cal');
      if (g.gig === 'call' && fnAt(g.call)) { W[g.call](ev.id); return Promise.resolve(); }
      try { if (fnAt('openGigSheet')) W.openGigSheet(ev); else call('showGigDetail', ev.id); } catch (e) {}
      if (g.gig === 'open') { done(true); return Promise.resolve(); }
      return wait(function () { return document.querySelector('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab') || (window._ootCalPane && _ootCalPane() ? (OOT_TABLET_PANES.gigHost(ev.id) || document.createElement('i')).querySelector('.oot-detail-kebab') : null); }, 3000).then(function (k) {
        if (!k) { done(false); return; }
        return viaMenu(function () { k.click(); }, g.item, g.show).then(done);
      });
    }
    if (g.song) {
      tabTo('songs');
      var sg = SONG_GO[g.song];
      pendingSong(sg || null);
      toast(sg ? sg.hint : 'Tap a song to open Song details.');
      return Promise.resolve();
    }
    if (g.menu) return openTabMenu(g.menu, g.item, g.show).then(done);
    if (g.call) {
      if (f.tab) tabTo(f.tab);
      var fn = fnAt(g.call);
      if (!fn) { done(false); return Promise.resolve(); }
      try { call(g.call); } catch (e) {}
      done(true); return Promise.resolve();
    }
    if (g.tab) { tabTo(g.tab); done(true); }
    return Promise.resolve();
  }
  // A part of one song: Take me there lands on Songs; the next Song details opened (within a minute) shows it: its ⋮ opened
  // with the item ringed, or its box on the page ringed.
  var SONG_GO = {
    lyrics: { hint: 'Tap a song, and its lyrics show here.', menu: true, sel: '.song-menu .sd-lyr-edit, .song-menu .sd-lyr-add' },
    play: { hint: 'Tap a song to practice it.', menu: true, sel: '.song-menu .sd-lyr-play, .song-menu .sd-lyr-nolink' },
    how: { hint: 'Tap a song to see how lyrics work.', menu: true, sel: '.song-menu .sd-lyr-how' },
    time: { hint: 'Tap a song that has lyrics.', menu: true, sel: '.song-menu .sd-lyr-time' },
    yt: { hint: 'Tap a song to see its YouTube link.', sel: '#song-info-modal.on #si-yt' },
    practice: { hint: 'Tap a song to add or play another recording.', sel: '#song-info-modal.on :is(#si-rec-add, #si-rec):not([hidden])' }
  };
  var songWatch = null;
  function pendingSong(sg) {
    if (songWatch) { songWatch.disconnect(); songWatch = null; }
    var m = document.getElementById('song-info-modal');
    if (!sg || !m || !W.MutationObserver) return;
    var until = Date.now() + 60000;
    songWatch = new MutationObserver(function () {
      if (Date.now() > until) { songWatch.disconnect(); songWatch = null; return; }
      if (!m.classList.contains('on') || W.editingSongId == null) return;   // Add new song has no lyrics or menu yet: wait for a saved song
      songWatch.disconnect(); songWatch = null;
      setTimeout(function () {
        if (!m.classList.contains('on') || W.editingSongId == null) return;
        if (sg.menu && !document.querySelector('.song-menu')) { var k = document.getElementById('si-more'); if (k) k.click(); }
        spot(sg.sel);
      }, 250);
    });
    songWatch.observe(m, { attributes: true, attributeFilter: ['class'] });
  }
  function showMe(l) {
    if (!l) return;
    if (l.file && fnAt('_ootOpenHelp')) { W._ootOpenHelp({ play: l.id }); return; }
    if (W.OOT_GUIDE && W.OOT_GUIDE.has(l.id)) W.OOT_GUIDE.start(l.id, {});
  }
  function lessonById(id) {
    var H = W && W.OOT_HELP; if (!H || !id) return null;
    var l = H.byId(H.TUTORIALS, id); if (!l) return null;
    if (l.when) { try { if (!l.when()) return null; } catch (e) { return null; } }   // e.g. the Assistant lesson where it's off
    var g = false; try { g = !!(W.OOT_GUIDE && W.OOT_GUIDE.has(l.id)); } catch (e) {}
    return (l.file || g) ? { id: l.id, title: l.title, len: l.len || '', file: !!l.file, guide: g, aud: l.aud } : null;
  }
  function openBand(kind, id) {
    if (kind === 'song') {
      tabTo('songs');
      var sid = (glob('library') || []).filter(function (s) { return String(s.id) === String(id); })[0];
      if (sid) try { W.showSongInfo(sid.id); } catch (e) {}
      return;
    }
    if (kind === 'setlist') {
      var s = (glob('sets') || []).filter(function (x) { return String(x.id) === String(id); })[0];
      if (s) expandSetlist(s).then(function (h) { if (h) try { h.scrollIntoView({ block: 'start' }); } catch (e) {} });
      return;
    }
    if (kind === 'setlist-stage') {
      var s2 = (glob('sets') || []).filter(function (x) { return String(x.id) === String(id); })[0];
      if (s2) expandSetlist(s2).then(function () { if (fnAt('_ootOpenStageMode')) W._ootOpenStageMode(s2); });
      return;
    }
    if (kind === 'event') {
      var ev = (glob('events') || []).filter(function (e) { return String(e.id) === String(id); })[0];
      if (!ev) return;
      tabTo('cal');
      try { if (ev.type === 'rehearsal' && fnAt('_r382OpenRehearsalDetails')) W._r382OpenRehearsalDetails(ev); else if (fnAt('openGigSheet')) W.openGigSheet(ev); else call('showGigDetail', ev.id); } catch (e) {}
      return;
    }
    if (kind === 'mate') {
      tabTo('band');
      try { var cs = glob('cardStates'); if (cs) cs['mem_' + id] = false; call('rBand'); } catch (e) {}
      spot('#ml [data-mid="' + String(id).replace(/"/g, '') + '"]');
    }
  }
  function feedback(q) {
    if (!fnAt('_ootFbOpen')) return;
    W._ootFbOpen();
    var t = 'I couldn\u2019t find: ' + q;
    wait(function () { return document.querySelector('#oot-fb .fb-text'); }, 2000).then(function (ta) {
      if (!ta) return;
      if (!ta.value) { ta.value = t; ta.dispatchEvent(new Event('input', { bubbles: true })); }
      try { ta.focus(); } catch (e) {}
    });
  }

  // ── The screen ─────────────────────────────────────────────────────────────────────────────────────────────────────
  // The same look as Help's search (js/oot-help.js: the full-page card, the sticky box, gold for the main action).
  var CSS = [
    '#oot-find{position:fixed;inset:0;z-index:20002;display:flex;justify-content:center;align-items:stretch;background:rgba(2,6,16,.78);}',
    '#oot-find .fnd-card{background:#0a1628;color:#e8efff;width:min(600px,100vw);height:100%;box-sizing:border-box;overflow:auto;padding:0 14px calc(env(safe-area-inset-bottom,0px) + 18px);font-family:"Exo 2",system-ui,sans-serif;}',
    '@media (min-width:700px){#oot-find{align-items:center;}#oot-find .fnd-card{height:calc(100dvh - 40px);border-radius:18px;border:1px solid rgba(245,197,24,.45);}}',
    '#oot-find .fnd-top{position:sticky;top:0;z-index:3;background:inherit;margin:0 -14px;padding:calc(env(safe-area-inset-top,0px) + 12px) 14px 10px;border-bottom:1px solid rgba(143,194,255,.22);}',
    '#oot-find .fnd-head{display:flex;align-items:center;gap:10px;margin-bottom:8px;}',
    '#oot-find .fnd-head b{flex:1;font:700 20px/1.2 "Exo 2",system-ui,sans-serif;color:#f5c518;}',
    '#oot-find .fnd-close{width:40px;height:40px;border-radius:50%;border:1px solid rgba(143,194,255,.5);background:transparent;color:#e8efff;font-size:18px;cursor:pointer;}',
    '#oot-find .fnd-box{position:relative;}',
    '#oot-find .fnd-box input{width:100%;box-sizing:border-box;min-height:44px;padding:10px 44px 10px 38px;border-radius:12px;border:1.5px solid rgba(143,194,255,.55);background:rgba(255,255,255,.08);color:#fff;font:500 16px/1.2 system-ui,sans-serif;}',
    '#oot-find .fnd-box input::placeholder{color:#b8c7e0;}',
    '#oot-find .fnd-box input::-webkit-search-cancel-button,#oot-find .fnd-box input::-webkit-search-decoration{-webkit-appearance:none;appearance:none;display:none;}',
    '#oot-find .fnd-ico{position:absolute;left:12px;top:50%;transform:translateY(-50%);font-size:16px;pointer-events:none;}',
    '#oot-find .fnd-clear{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:40px;height:40px;border:0;background:transparent;color:#cfe0ff;font-size:20px;cursor:pointer;}',
    '#oot-find [hidden]{display:none !important;}',
    '#oot-find .fnd-sec{margin:18px 2px 8px;font:700 13px/1.2 "Exo 2",system-ui,sans-serif;letter-spacing:.3px;color:#ffd84a;}',
    '#oot-find .fnd-lead{margin:16px 2px 10px;font-size:15px;line-height:1.4;color:#cfe0ff;}',
    '#oot-find .fnd-chips{display:flex;flex-wrap:wrap;gap:8px;}',
    '#oot-find .fnd-chip{min-height:44px;padding:8px 14px;border-radius:999px;border:1.5px solid rgba(143,194,255,.55);background:rgba(255,255,255,.07);color:#fff;font:600 15px/1.2 system-ui,sans-serif;cursor:pointer;}',
    '#oot-find .fnd-res{margin:0 0 10px;padding:12px;border-radius:14px;background:#13254a;border:1.5px solid rgba(143,194,255,.35);}',
    '#oot-find .fnd-name{display:block;font:700 17px/1.25 "Exo 2",system-ui,sans-serif;color:#fff;}',
    '#oot-find .fnd-what{display:block;margin-top:3px;font-size:15px;line-height:1.4;color:#fff;}','body.light #oot-find .fnd-what{color:#14213d;}',
    '#oot-find .fnd-where{display:block;margin-top:3px;font-size:14px;line-height:1.35;color:#cfe0ff;}',
    '#oot-find .fnd-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;}',
    '#oot-find .fnd-go{min-height:44px;padding:8px 16px;border-radius:12px;border:1.5px solid #f5c518;background:#f5c518;color:#14213d;font:700 15px/1.1 "Exo 2",system-ui,sans-serif;cursor:pointer;}',
    '#oot-find .fnd-how{min-height:44px;padding:8px 14px;border-radius:12px;border:1.5px solid #f5c518;background:rgba(245,197,24,.12);color:#f5c518;font:600 15px/1.1 "Exo 2",system-ui,sans-serif;cursor:pointer;}',
    '#oot-find .fnd-pill{display:inline-block;margin-top:6px;border-radius:999px;padding:1px 9px;font-size:13px;font-weight:650;color:#cfe0ff;border:1px solid rgba(207,224,255,.5);}',
    '#oot-find .fnd-res.fnd-lo{background:transparent;border-style:dashed;}',
    '#oot-find .fnd-row{display:flex;align-items:center;gap:10px;width:100%;min-height:52px;box-sizing:border-box;margin:0 0 8px;padding:8px 12px;border-radius:12px;border:1.5px solid rgba(143,194,255,.35);background:rgba(255,255,255,.05);color:#fff;text-align:left;font:inherit;cursor:pointer;}',
    '#oot-find .fnd-row .fnd-rico{flex:0 0 28px;text-align:center;font-size:18px;}',
    '#oot-find .fnd-row .fnd-rtx{flex:1;min-width:0;}',
    '#oot-find .fnd-row b{display:block;font-size:16px;line-height:1.25;overflow:hidden;text-overflow:ellipsis;}',
    '#oot-find .fnd-row small{display:block;font-size:13.5px;color:#cfe0ff;margin-top:2px;}',
    '#oot-find .fnd-row .fnd-chev{flex:0 0 auto;color:#f5c518;font-size:20px;}',
    '#oot-find .fnd-grp{margin:12px 2px 6px;font-size:13px;font-weight:650;color:#cfe0ff;}',
    '#oot-find .fnd-more{min-height:40px;padding:6px 12px;border-radius:10px;border:1px solid rgba(143,194,255,.45);background:transparent;color:#cfe0ff;font:600 14px/1.1 system-ui,sans-serif;cursor:pointer;margin:0 0 8px;}',
    '#oot-find .fnd-none{margin:22px 2px;font-size:15px;line-height:1.45;color:#cfe0ff;}',
    '#oot-find .fnd-none b{display:block;font-size:17px;color:#fff;margin-bottom:4px;}',
    '#oot-find .fnd-fb{margin-top:12px;min-height:44px;padding:8px 14px;border-radius:12px;border:1.5px solid #f5c518;background:rgba(245,197,24,.12);color:#f5c518;font:600 15px/1.2 "Exo 2",system-ui,sans-serif;cursor:pointer;text-align:left;}',
    'body.light #oot-find .fnd-card{background:#fff;color:#14213d;}',
    'body.light #oot-find .fnd-top{border-bottom-color:#d6deec;}',
    'body.light #oot-find .fnd-head b{color:#7a5600;}',
    'body.light #oot-find .fnd-close{color:#14213d;border-color:#9cbcf0;}',
    'body.light #oot-find .fnd-box input{background:#fff;color:#14213d;border-color:#9cbcf0;}',
    'body.light #oot-find .fnd-box input::placeholder{color:#5a6a86;}',
    'body.light #oot-find .fnd-clear{color:#2a3650;}',
    'body.light #oot-find .fnd-sec{color:#7a5600;}',
    'body.light #oot-find .fnd-lead,body.light #oot-find .fnd-where,body.light #oot-find .fnd-row small,body.light #oot-find .fnd-grp,body.light #oot-find .fnd-none{color:#3a4a6b;}',
    'body.light #oot-find .fnd-chip{background:#f3f6fc;color:#14213d;border-color:#9cbcf0;}',
    'body.light #oot-find .fnd-res{background:#f3f6fc;border-color:#c5d2ea;}',
    'body.light #oot-find .fnd-res.fnd-lo{background:transparent;}',
    'body.light #oot-find .fnd-name,body.light #oot-find .fnd-none b,body.light #oot-find .fnd-row{color:#14213d;}',
    'body.light #oot-find .fnd-row{background:#fff;border-color:#c5d2ea;}',
    'body.light #oot-find .fnd-row .fnd-chev{color:#7a5600;}',
    'body.light #oot-find .fnd-how,body.light #oot-find .fnd-fb{background:#fff6cf;color:#7a5600;border-color:#c99a00;}',
    'body.light #oot-find .fnd-go{background:#14213d;border-color:#14213d;color:#f5c518;}',
    'body.light #oot-find .fnd-pill{color:#3a4a6b;border-color:#8a9bbd;}',
    'body.light #oot-find .fnd-more{color:#2a3650;border-color:#9cbcf0;}',
    // The entry at the top of Home ⋮ and in each tab's ⋮: it looks like the box it opens.
    '.oot-find-entry{display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;min-height:46px;margin:6px 0 10px;padding:10px 14px;border-radius:12px;border:1.5px solid rgba(143,194,255,.55);background:rgba(255,255,255,.08);color:#cdd8ea;font:500 16px/1.2 system-ui,sans-serif;text-align:left;cursor:pointer;}',
    '.oot-find-entry .ofe-ico{font-size:16px;}',
    '.oot-find-entry b{color:#fff;font-weight:650;}',
    'body.light .oot-find-entry{background:#fff;color:#5a6a86;border-color:#9cbcf0;}',
    'body.light .oot-find-entry b{color:#14213d;}',
    // Where Take me there landed: a gold ring for a moment.
    '.oot-find-spot{outline:3px solid #f5c518 !important;outline-offset:3px;border-radius:10px;transition:outline-color .4s;}'
  ].join('\n');
  function css() {
    if (!W || document.getElementById('oot-find-css')) return;
    var st = document.createElement('style'); st.id = 'oot-find-css'; st.textContent = CSS; document.head.appendChild(st);
  }
  var last = { q: '', at: 0 }, going = 0;   // going: a Take me there still on its way (it waits for a tab or a ⋮)
  function rowBtn(cls, ico, title, sub, attrs) {
    return '<button type="button" class="fnd-row ' + cls + '"' + (attrs || '') + '><span class="fnd-rico" aria-hidden="true">' + ico + '</span><span class="fnd-rtx"><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span><span class="fnd-chev" aria-hidden="true">›</span></button>';
  }
  function render(body, r, ctx) {
    if (!r.toks.length) {
      body.innerHTML = '<p class="fnd-lead">Find a feature, a lesson, or a song, setlist, gig or bandmate. Try:</p>' +
        '<div class="fnd-chips" role="list">' + SUGGEST.map(function (s) { return '<button type="button" role="listitem" class="fnd-chip">' + esc(s) + '</button>'; }).join('') + '</div>';
      return;
    }
    var card = function (f, i, max) {
      var l = lessonById(f.lesson);
      return '<div class="fnd-res" data-f="' + esc(f.id) + '"' + (i >= max ? ' hidden' : '') + '><span class="fnd-name">' + esc(f.name) + '</span>' + (f.what ? '<span class="fnd-what">' + esc(f.what) + '</span>' : '') + '<span class="fnd-where">' + esc(here(f).where) + '</span>' +
        '<div class="fnd-acts"><button type="button" class="fnd-go" data-f="' + esc(f.id) + '">Take me there</button>' +
        (l ? '<button type="button" class="fnd-how" data-l="' + esc(l.id) + '"' + (l.file ? '' : ' data-guide="1"') + '><span aria-hidden="true">' + (l.file ? '▶' : '☝') + '</span> Show me how</button>' : '') + '</div></div>';
    };
    if (!r.total) {
      var fbOn = !!fnAt('_ootFbOpen') && (function () { try { return !fnAt('_ootFbOnNow') || W._ootFbOnNow(); } catch (e) { return false; } })();
      body.innerHTML = '<div class="fnd-none" role="status"><b>Nothing matches \u201c' + esc(r.q) + '\u201d yet.</b>Try another word, like gig, setlist, lyrics or pay.' +
        (fbOn ? '<br><button type="button" class="fnd-fb">Send feedback: I couldn\u2019t find \u201c' + esc(r.q) + '\u201d</button>' : '<br>Still stuck? Ask your bandleader, or open Help &amp; tutorials from Home ⋮.') + '</div>' +
        (r.closest.length ? '<h3 class="fnd-sec">Closest matches</h3>' + r.closest.map(function (f, i) { return card(f, i, 99); }).join('') : '');
      return;
    }
    var h = '';
    var MAXF = 8;
    if (r.features.length) {
      h += '<h3 class="fnd-sec">Features</h3>';
      r.features.forEach(function (f, i) { h += card(f, i, MAXF); });
      if (r.features.length > MAXF) h += '<button type="button" class="fnd-more" data-more="fnd-res">Show ' + (r.features.length - MAXF) + ' more features</button>';
    }
    if (r.leaderOnly.length) {
      h += '<h3 class="fnd-sec">Bandleader only</h3>';
      r.leaderOnly.forEach(function (f) {
        h += '<div class="fnd-res fnd-lo" data-f="' + esc(f.id) + '"><span class="fnd-name">' + esc(f.name) + '</span>' + (f.what ? '<span class="fnd-what">' + esc(f.what) + '</span>' : '') + '<span class="fnd-where">' + esc(here(f).where) + '</span><span class="fnd-pill">Bandleader only</span></div>';
      });
    }
    var b = r.band, MAXB = 5, grp = function (title, list, fn) {
      if (!list.length) return '';
      var out = '<div class="fnd-grp">' + esc(title) + '</div>';
      list.forEach(function (x, i) { out += fn(x, i >= MAXB); });
      if (list.length > MAXB) out += '<button type="button" class="fnd-more" data-more="' + esc(title) + '">Show all ' + list.length + '</button>';
      return out;
    };
    var bandH = grp('Songs', b.songs, function (s, hide) { return rowBtn('fnd-song', '📀', s.title, s.artist, ' data-k="song" data-id="' + esc(s.id) + '" data-g="Songs"' + (hide ? ' hidden' : '')); }) +
      grp('Setlists', b.setlists, function (s, hide) { return rowBtn('fnd-setlist', '🎵', s.name, (s.n + (s.n === 1 ? ' song' : ' songs')) + (s.gig ? ' · ' + s.gig : ''), ' data-k="setlist" data-id="' + esc(s.id) + '" data-g="Setlists"' + (hide ? ' hidden' : '')); }) +
      grp('Gigs & rehearsals', b.events, function (e, hide) { return rowBtn('fnd-event', e.type === 'gig' ? '🎤' : '🥁', e.title, e.when + (e.venue ? ' · ' + e.venue : ''), ' data-k="event" data-id="' + esc(e.id) + '" data-g="Gigs & rehearsals"' + (hide ? ' hidden' : '')); }) +
      grp('Mates', b.mates, function (m, hide) { return rowBtn('fnd-mate', '👤', m.name, m.instrument, ' data-k="mate" data-id="' + esc(m.id) + '" data-g="Mates"' + (hide ? ' hidden' : '')); });
    if (bandH) h += '<h3 class="fnd-sec">In your band</h3>' + bandH;
    // FIND-RETURN: a lesson already on a feature card above (its Show me how) isn't listed again under Lessons: the same
    // video twice in one list read as two different things.
    var onCards = {}; r.features.slice(0, MAXF).forEach(function (f) { if (f.lesson && lessonById(f.lesson)) onCards[f.lesson] = 1; });
    var lessons = r.lessons.filter(function (l) { return !onCards[l.id]; });
    if (lessons.length) {
      h += '<h3 class="fnd-sec">Lessons</h3>';
      lessons.slice(0, 6).forEach(function (l) { h += rowBtn('fnd-lesson', l.file ? '▶' : '☝', l.title, l.file ? 'Video · ' + l.len : 'Show me on my screen', ' data-l="' + esc(l.id) + '"' + (l.file ? '' : ' data-guide="1"')); });
    }
    body.innerHTML = h;
  }
  /** Find anything. opts: { q } to start with a query; { back: true, at } when coming back to the results after closing
      what one of them opened (FIND-RETURN): the words stay as typed, the list where it was, and the keyboard stays down. */
  function open(opts) {
    if (!W) return null;
    opts = opts || {};
    css();
    var old = document.getElementById('oot-find'); if (old) old.remove();
    try { call('_ootCloseAllPopMenus'); } catch (e) {}
    var box = document.createElement('div');
    box.id = 'oot-find'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Find anything');
    box.innerHTML = '<div class="fnd-card"><div class="fnd-top"><div class="fnd-head"><b>Find anything</b><button type="button" class="fnd-close" aria-label="Close Find anything">✕</button></div>' +
      '<div class="fnd-box" role="search"><span class="fnd-ico" aria-hidden="true">🔎</span><input type="search" id="fnd-input" placeholder="Try gig mode, lyrics, alerts or a song" aria-label="Find a feature, lesson, song, setlist, gig or bandmate" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="search"><button type="button" class="fnd-clear" aria-label="Clear" hidden>×</button></div></div>' +
      '<div class="fnd-body" aria-live="polite"></div></div>';
    document.body.appendChild(box);
    var q = function (s) { return box.querySelector(s); };
    var inp = q('#fnd-input'), clr = q('.fnd-clear'), body = q('.fnd-body');
    var ctx = ctxNow(), r = null, more = [];
    var close = function () { last = { q: inp.value, at: Date.now(), more: more.slice() }; box.remove(); document.removeEventListener('keydown', onKey, true); };
    // "Show N more" opened: the list opened as far as it was (FIND-RETURN: the place in a long list was lost with it).
    var expand = function (m) {
      body.querySelectorAll(m === 'fnd-res' ? '.fnd-res[hidden]' : '.fnd-row[data-g="' + m + '"][hidden]').forEach(function (x) { x.hidden = false; });
      var b = body.querySelector('.fnd-more[data-more="' + m + '"]'); if (b) b.remove();
      if (more.indexOf(m) < 0) more.push(m);
    };
    var onKey = function (e) { if (e.key === 'Escape' && document.getElementById('oot-find') === box) { e.preventDefault(); e.stopPropagation(); if (inp.value) { inp.value = ''; apply(); } else close(); } };
    document.addEventListener('keydown', onKey, true);
    var apply = function () { clr.hidden = !inp.value; r = search(inp.value, ctx); render(body, r, ctx); more = []; };
    inp.addEventListener('input', apply);
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });
    clr.onclick = function () { inp.value = ''; apply(); inp.focus(); };
    q('.fnd-close').onclick = close;
    box.addEventListener('click', function (e) { if (e.target === box) close(); });
    body.addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return;
      if (t.classList.contains('fnd-chip')) { inp.value = t.textContent; apply(); return; }
      if (t.classList.contains('fnd-more')) { expand(t.getAttribute('data-more')); return; }
      if (t.classList.contains('fnd-fb')) { var qq = r ? r.q : inp.value; close(); feedback(qq); return; }
      if (t.classList.contains('fnd-go')) {
        var f = FEATURES.filter(function (x) { return x.id === t.getAttribute('data-f'); })[0], bk = { q: inp.value, at: q('.fnd-card').scrollTop };
        close();
        if (f) { going += 1; var dn = function () { going = Math.max(0, going - 1); }; Promise.resolve(run(f, bk)).then(dn, dn); }
        return;
      }
      if (t.hasAttribute('data-l')) { var l = lessonById(t.getAttribute('data-l')); close(); showMe(l); return; }
      if (t.hasAttribute('data-k')) { var k = t.getAttribute('data-k'), id = t.getAttribute('data-id'); close(); openBand(k, id); }
    });
    var start = opts.q != null ? String(opts.q) : (Date.now() - last.at < 120000 ? last.q : '');
    inp.value = start;
    apply();
    if (opts.back) {
      clearHint();
      if (last.q === start && last.more) last.more.forEach(expand);
      var cardEl = q('.fnd-card'); if (opts.at) cardEl.scrollTop = opts.at;
      // Focus on the dialog for a screen reader, not the box (on a phone that would raise the keyboard over the list).
      box.setAttribute('tabindex', '-1');
      setTimeout(function () { try { box.focus({ preventScroll: true }); } catch (e) {} }, 30);
      return box;
    }
    // CREATE-NAME-SELECT: a box the person is already typing in is never selected under them.
    setTimeout(function () { try { if (document.activeElement === inp || inp.value !== start) return; inp.focus({ preventScroll: true }); if (start) inp.select(); } catch (e) {} }, 30);
    return box;
  }
  /** The entry for a ⋮ sheet: looks like the search box it opens. */
  function entry(onBefore) {
    css();
    var b = document.createElement('button'); b.type = 'button'; b.className = 'oot-find-entry';
    b.setAttribute('aria-label', 'Find anything: search features, lessons, songs and setlists');
    b.innerHTML = '<span class="ofe-ico" aria-hidden="true">🔎</span><span><b>Find anything</b> · try gig mode, lyrics, pay</span>';
    b.onclick = function (e) { e.stopPropagation(); try { if (onBefore) onBefore(); } catch (x) {} setTimeout(function () { open(); }, 0); };
    return b;
  }

  return { FEATURES: FEATURES, NOT_INDEXED: NOT_INDEXED, LESSON_ONLY: LESSON_ONLY, MENUS: MENUS, TAB_NAMES: TAB_NAMES, SUGGEST: SUGGEST,
    norm: norm, tokens: tokens, score: score, access: access, search: search, pickSetlist: pickSetlist, nextGig: nextGig,
    open: open, entry: entry, run: run, ctx: ctxNow, CSS: CSS,
    /** A Take me there is still on its way (js/oot-back.js: the phone's Back waits for it before calling it a landing). */
    going: function () { return going > 0; } };
});
