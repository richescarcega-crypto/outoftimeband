/** Show me: Bandleader quick start (leaders: owners and admins). A short tour with Next: where songs go in, where the
 *  first gig is booked, where musicians are invited; it ends on the band's Home. Each of those has its own lesson. */
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  G.add('quick-start', {
    title: 'Bandleader quick start',
    role: 'leader',
    steps: [
      { tab: 'songs', target: '#songs-menu-btn', text: 'Bandleaders: first, your songs. ⋮ here has Add new song, and Import or paste songs for a whole list.',
        say: 'Bandleaders: first, your songs. The three dots here have Add new song, and Import or paste songs for a whole list.', next: true },
      { tab: 'cal', target: '#sc-cal .dc.td', text: 'Next, your first gig: on Calendar, tap its date, then Gig.', next: true },
      { tab: 'band', target: '#band-roster-menu-btn', text: 'Then your musicians: ⋮ on Mates has Invite a musician. Send each one the link.',
        say: 'Then your musicians: the three dots on Mates have Invite a musician. Send each one the link.', next: true },
      { tab: 'home', target: '#sc-home .hero-tagline', text: 'That’s the start. Your band’s Home shows everyone what’s next. Help has a Show me for each step.', final: true }
    ]
  });
})();
