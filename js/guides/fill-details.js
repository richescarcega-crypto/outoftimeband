// "Show me": Find missing details (Help lesson 'fill-details'). It follows the lesson (REQUEST 214): Songs → the Find
// missing details button (it shows while a song has a blank) → the look-up → Fill details → Still missing → Fill in
// → Save → Done → the songs. With no blank anywhere, it says so and ends (REQUEST 230: it used to wait on an empty sheet).
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  function vis(sel) { var e = document.querySelector(sel); if (!e) return false; var r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
  var SONG = '#song-info-modal.on';
  G.add('fill-details', {
    title: 'Fill in missing song details',
    steps: [
      { tab: 'songs', target: '#songs-find-missing', text: 'Tap Find missing details.',
        endIf: { target: '#lib-count', clip: 'tutorials/guide/fill-details/none.mp3',
          text: 'No song has a blank right now, so there’s nothing to find. When one does, Find missing details shows here on Songs.',
          test: function () { var b = document.getElementById('songs-find-missing'), sc = document.getElementById('sc-songs'); return !!(sc && sc.classList.contains('on') && b && b.hidden); } } },
      { target: '#oot-bulk .bk-prog', text: 'Each song with a blank is looked up online. Keep the app open.' },
      { target: '#oot-bulk .bk-list', text: 'A blue check mark means that detail was found. Clear any you don’t want, then tap Next step.', next: true },
      { target: ['#oot-bulk .bk-fill:not([disabled])', '#oot-bulk .bk-still'], text: 'Tap Fill details.',
        alt: { target: '#oot-bulk .bk-still', text: 'Nothing new was found online. Tap See what’s still missing.' },
        done: function () { return vis('#oot-still') || !vis('#oot-bulk'); } },
      { target: ['#oot-still .sm-fill', '#oot-still .sm-ok'], text: 'Anything not found is listed here. Tap Fill in to add it yourself.', optional: true,
        alt: { target: '#oot-still .sm-ok', text: 'Every song has its details now. Tap Done.' },
        done: function () { return vis(SONG) || (!vis('#oot-still') && !vis('#oot-bulk')); } },
      { target: '#si-save-btn', text: 'Type the detail in, or for BPM use Tap tempo. Then tap Save.', optional: true,
        done: function () { return !vis(SONG); } },
      { target: ['#oot-still .sm-ok', '#oot-still .sm-fill'], text: 'Tap Done.', optional: true,
        alt: { target: '#oot-still .sm-fill', text: 'Another song still has a blank. Tap Fill in for it, or the X to finish later.' },
        backIf: function () { return vis(SONG); },
        done: function () { return !vis('#oot-still') && !vis(SONG); } },
      { target: '#library-list .song-lib-card', text: 'Done. Your songs now have their lengths, BPM and lyrics pages.', final: true }
    ]
  });
})();
