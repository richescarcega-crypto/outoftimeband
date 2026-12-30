/** "Show me": Book a gig (Help lesson book-gig, the booking part). Owners and admins book gigs; a musician's date
 *  chooser has no Gig, so this walkthrough is for leaders. Ends on the gig on the calendar. */
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  var mem = { day: '' };
  // A typed field is done once it has words and they have stayed the same for 2 seconds (the rest of the sheet is
  // dimmed, so a person can't tap the next field to move on; typing more keeps it here).
  var seen = {};
  var typed = function (sel) {
    var e = document.querySelector(sel), v = e ? e.value.trim() : '';
    if (!v) { seen[sel] = null; return false; }
    if (!seen[sel] || seen[sel].v !== v) { seen[sel] = { v: v, at: Date.now() }; return false; }
    return Date.now() - seen[sel].at >= 2000;
  };
  G.add('book-gig', {
    title: 'Book a gig',
    role: 'leader',
    steps: [
      // Month grid (or, when the Calendar shows the Agenda list, the Month button that brings the grid back).
      { tab: 'cal', target: '#cgrid-wrap, #cal-viewseg button[data-v="month"][aria-pressed="false"]', text: 'On the Month calendar, tap the date of the gig.',
        // REQUEST 232: a date that already has something opens that day's details, not the new-event sheet; the card
        // rings + Add event there and says so (it used to wait for a sheet that never came).
        // On a tablet a day is always open beside the month: only one that was tapped counts, and there is no X to it: the month and + Add event are both ringed.
        enter: function () { if (window._ootCalPane && _ootCalPane()) OOT_TABLET_PANES.unpick(); },
        alt: { get target() { return window._ootCalPane && _ootCalPane() ? '#sc-cal:has(#cal-drawer[data-tapped] .cal-drawer-add-head)' : '#cal-drawer .cal-drawer-add-head'; },
          get text() { return 'That date already has something on it. To add a gig there too, tap + Add event. Or ' + (window._ootCalPane && _ootCalPane() ? '' : 'tap the X and ') + 'pick an empty date.'; } } },
      { target: '#evm button[data-type="gig"], #cal-drawer[data-tapped] button[data-type="gig"]', text: 'Tap Gig.' },
      { target: '#gd-name', text: 'Type the gig’s name.', done: function () { return typed('#gd-name'); } },
      { target: '#gd-venue', text: 'Type the venue.', done: function () { return typed('#gd-venue'); } },
      { target: '#gd-loadin', text: 'Add the load-in time, if you know it.', next: true },
      { target: '#gig-detail-modal.on #gd-body button.sb', text: 'Tap Add gig.',
        done: function () {
          var d = document.getElementById('gd-date'); if (d && /^\d{4}-\d\d-\d\d$/.test(d.value)) mem.day = String(Number(d.value.slice(8)));
          var m = document.getElementById('gig-detail-modal'); return !!(m && !m.classList.contains('on'));
        } },
      { get target() { return '#sc-cal .dc.has-gig' + (mem.day ? '[onclick="oDy(' + mem.day + ')"]' : ''); },
        text: 'Done. The gig is on the calendar, and your bandmates see it on their phones.', final: true }
    ]
  });
})();
