// "Show me": it's gig day, what do I open? (Help lesson 'gig-day'). Home's Tonight card → times → Directions → the setlist.
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  G.add('gig-day', {
    title: 'Gig day',
    steps: [
      { tab: 'home', target: '#oot-twin .oot-pill-gig', text: 'Tap Tonight on Home.' },
      { target: '#oot-show .sv-grid', text: 'Load-in and show times are at the top. Tap Next.', next: true },
      { target: '#oot-show .sv-maps', text: 'Directions opens the venue in your map app. Tap Next.', next: true, optional: true },
      // No setlist linked yet? The last card rings the times instead, so the walkthrough never waits on an empty screen.
      { target: ['#oot-show .sv-songs', '#oot-show .sv-grid'], text: 'Tonight’s setlist shows here too, in playing order, with each song’s key.', final: true }
    ]
  });
})();
