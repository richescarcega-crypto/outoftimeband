// "Show me": Find missing details (Help lesson 'fill-details'). Songs ⋮ → Find missing details → Check → tick → Fill → the songs.
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  function vis(sel) { var e = document.querySelector(sel); if (!e) return false; var r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
  var still = false;   // Still missing has opened (the songs behind it are already on screen, so step 7 waits for it to close)
  G.add('fill-details', {
    title: 'Fill in missing details',
    steps: [
      { tab: 'songs', target: '#songs-menu-btn', text: 'Tap ⋮ for the song options.', say: 'Tap the three dots for the song options.' },
      { target: '#songs-action-sheet .ss-findmissing', text: 'Tap Find missing details.' },
      { target: '#oot-bulk .bk-go', text: 'Tap the Check songs button.' },
      { target: '#oot-bulk .bk-prog', text: 'Each song is being looked up. Keep the app open.' },
      { target: '#oot-bulk .bk-list', text: 'Checked details will be filled. Clear the check mark on any you don’t want, then tap Next.', next: true },
      { target: '#oot-bulk .bk-fill', text: 'Tap Fill details.', done: function () { still = false; return !vis('#oot-bulk'); } },
      { target: '#oot-still .sm-ok', text: 'Tap Done.',
        done: function () { if (vis('#oot-still')) { still = true; return false; } return still; } },
      { target: '#library-list .song-lib-card', text: 'Done. Your songs now have their lengths, BPM and lyrics pages.', final: true }
    ]
  });
})();
