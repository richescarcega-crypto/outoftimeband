// "Show me": build a setlist (Help lesson 'build-setlist'). Ends on the setlist with its songs and total playing time.
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  function vis(sel) { var e = document.querySelector(sel); if (!e) return false; var r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
  G.add('build-setlist', {
    title: 'Build a setlist',
    // SHOWME-WHO (Dec 30): offered to whoever may add a setlist (owners and admins, and everyone when the band lets
    // everyone change setlists); without it Help keeps the video and offers no Show me.
    when: function () { return typeof window._ootCan !== 'function' || !!window._ootCan('setlist.create'); },
    steps: [
      { tab: 'sets', target: '#setlists-menu-btn', text: 'Tap ⋮ for the setlist options.', say: 'Tap the three dots for the setlist options.' },
      { target: '#setlists-action-sheet .songs-sheet-btn', text: 'Tap Add setlist.' },
      { target: '#r636-setlist-name', text: 'Type a name for the setlist, then tap Next step.', next: true },
      { target: '#r636-create-save', text: 'Tap Create setlist.' },
      { target: '#r639-empty-add-songs', text: 'Tap Add songs.' },
      { target: '#song-picker #picker-list', text: 'Tap the songs in the order you’ll play them, then tap Next step.', next: true },
      { target: '#song-picker button[onclick="addPickedSongs()"]', text: 'Tap Add selected songs.',
        done: function () { return !vis('#song-picker') && document.querySelectorAll('#ssl .sr').length > 0; } },
      { target: '#eh .setlist-edit-hero-r886', text: 'Done. Your setlist shows how many songs it has and its total playing time.', final: true }
    ]
  });
})();
