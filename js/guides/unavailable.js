/** "Show me": Mark the dates you can't make (Help lesson unavailable). Every member can. Ends on the marked date. */
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  var mem = { day: '' };
  var ED = '#gd-body[data-av-editor] ';
  G.add('unavailable', {
    title: 'Mark a date you can’t make',
    steps: [
      { tab: 'cal', target: '#cgrid-wrap, #cal-viewseg button[data-v="month"][aria-pressed="false"]', text: 'On the Month calendar, tap the date you can’t make.',
        // A tablet: a day is always open beside the month, so only one that was tapped counts.
        enter: function () { if (window._ootCalPane && _ootCalPane()) OOT_TABLET_PANES.unpick(); },
        alt: { target: '#sc-cal:has(#cal-drawer[data-tapped] .cal-drawer-add-head)', text: 'That date already has something on it. Tap + Add event, or another date.' } },
      { target: '#evm button[data-type="blackout"], #cal-drawer[data-tapped] button[data-type="blackout"]', text: 'Tap Blackout.' },
      { target: ED + '.av-end', text: 'Away for more than one day? Pick the last day under Until date.', next: true },
      { target: ED + 'div:has(> div > .av-startTime)', text: 'Busy for only part of the day? Set From and Until. Leave them blank for all day.', next: true },
      { target: ED + '.av-note', text: 'Add a note if you like, such as Work or Travel.', next: true },
      { target: ED + '.av-save', text: 'Tap Mark unavailable.',
        done: function () {
          var d = document.querySelector(ED + '.av-start'); if (d && /^\d{4}-\d\d-\d\d$/.test(d.value)) mem.day = String(Number(d.value.slice(8)));
          var m = document.getElementById('gig-detail-modal'); return !!(m && !m.classList.contains('on'));
        } },
      { get target() { return '#sc-cal .dc.has-blackout' + (mem.day ? '[onclick="oDy(' + mem.day + ')"]' : ''); },
        text: 'Done. The date is marked on the calendar, and your bandleader sees you can’t make it.', final: true }
    ]
  });
})();
