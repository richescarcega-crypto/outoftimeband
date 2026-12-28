// "Show me": Find missing details (Help lesson 'fill-details'). It follows the lesson (REQUEST 214): Songs → the Find
// missing details button (it shows while a song has a blank) → the look-up (saving as it goes) → See what's left to
// add → a detail → Save → Done → the songs (ONE-COUNT, request 341).
// With no blank anywhere, it says so and ends (REQUEST 230: it used to wait on an empty sheet).
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  function vis(sel) { var e = document.querySelector(sel); if (!e) return false; var r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
  var SONG = '#song-info-modal.on';
  G.add('fill-details', {
    title: 'Fill in missing song details',
    steps: [
      // ONE-COUNT (request 341): the button shows whenever a song has a blank, and checks every one of them (seconds a song).
      { tab: 'songs', target: '#songs-find-missing', text: 'Tap Find missing details.',
        done: function () { return vis('#oot-bulk') || vis('#oot-still'); },
        endIf: { target: '#lib-count', clip: 'tutorials/guide/fill-details/none.mp3',
          text: 'Every song already has its details, so there’s nothing to fill in.',
          test: function () { var b = document.getElementById('songs-find-missing'), n = document.getElementById('songs-missing-note'), sc = document.getElementById('sc-songs'); return !!(sc && sc.classList.contains('on') && b && b.hidden && (!n || n.hidden)); } } },
      { target: '#oot-bulk .bk-prog', text: 'The app looks up each missing detail online. Keep the app open.', optional: true },
      // BULK-SAVE-AS-YOU-GO (request 327): what's found for a blank is saved as each song is checked.
      { target: '#oot-bulk .bk-list', text: 'A green check means that detail is already saved. Tap Next step.', next: true, optional: true },
      { target: ['#oot-bulk .bk-still', '#oot-bulk .bk-fill:not([disabled])'], text: 'Tap See what’s left.',
        alt: { target: '#oot-bulk .bk-fill:not([disabled])', text: 'Tap Fill to save the versions you picked.' },
        done: function () { return vis('#oot-still') || !vis('#oot-bulk'); } },
      { target: ['#oot-still .sm-chip', '#oot-still .sm-ok'], text: 'What the lookup couldn’t find is listed here, song by song. Tap a detail to add it yourself.', optional: true,
        alt: { target: '#oot-still .sm-ok', text: 'Every song has its details now. Tap Done.' },
        done: function () { return vis(SONG) || (!vis('#oot-still') && !vis('#oot-bulk')); } },
      { target: '#si-save-btn', text: 'Type the detail in. For BPM, you can tap the Tap button on the beat. Then tap Save.', say: 'Type the detail in. For the tempo, you can tap the Tap button on the beat. Then tap Save.', optional: true,
        done: function () { return !vis(SONG); } },
      { target: ['#oot-still .sm-ok', '#oot-still .sm-chip'], text: 'Tap Done.', optional: true,
        alt: { target: '#oot-still .sm-chip', text: 'Other songs still have a detail to add. Tap one, or tap the X to close this screen.' },
        backIf: function () { return vis(SONG); },
        done: function () { return !vis('#oot-still') && !vis(SONG); } },
      { target: '#library-list .song-lib-card', text: 'Done. Your songs now have their lengths, BPM and lyrics pages.', say: 'Done. Your songs now have their lengths, tempos and lyrics pages.', final: true }
    ]
  });
})();
