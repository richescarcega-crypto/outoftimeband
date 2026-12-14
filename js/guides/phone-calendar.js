/** "Show me": Put a gig or rehearsal in your phone's native calendar (Help lesson phone-calendar). Every member can. Ends on the gig. */
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  G.add('phone-calendar', {
    title: 'Gig in your native calendar',
    steps: [
      // The whole month is ringed (not one gig's date), so a later month is still a swipe away.
      { tab: 'cal', target: '#cgrid-wrap, #cal-viewseg button[data-v="month"][aria-pressed="false"]', text: 'On the Month calendar, tap the date of the gig. Gigs show a gold ticket.' },
      { target: '#cal-drawer .cal-ev-gig .cal-event-title', text: 'Tap the gig’s name.' },
      { target: '#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab', text: 'Tap ⋮ for the gig options.', say: 'Tap the three dots for the gig options.' },
      { target: '#detail-action-sheet .dt-ics', text: 'Tap Download calendar file.',
        done: function () { return !document.querySelector('#detail-action-sheet .dt-ics') && !!document.querySelector('#gig-detail-modal.on .r366-gig-title'); } },
      { target: '#gig-detail-modal.on .r366-gig-title', text: 'Done. Open the downloaded file and your phone’s native calendar (the iPhone’s Calendar app or Google Calendar) adds the gig. If the gig changes, download it again.', final: true }
    ]
  });
})();
