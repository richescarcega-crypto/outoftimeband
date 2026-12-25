/** Show me: Bandleader quick start (leaders: owners and admins). A tour the member watches (`auto`): it moves on by
 *  itself, with Back and Pause on the card. Inviting the musicians comes first and is shown step by step (Mates ⋮ →
 *  Invite a musician → the invitation sheet), then songs (Songs ⋮ → Add new song, Import or paste songs), then the
 *  first gig, and it ends on the band's Home. Each of those has its own lesson. Order and wording: the bandleader's
 *  notes, Dec 14. The tour opens menus and the invitation sheet to show them, and closes them as it moves on; it
 *  never creates an invitation or a song. */
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  function click(id) { var b = document.getElementById(id); if (b) b.click(); }
  function gone(sel) { var e = document.querySelector(sel); if (e) e.remove(); }
  G.add('quick-start', {
    title: 'Set up your band: songs, a gig, invites',   // Help's title (TUTORIALS-REORG)
    role: 'leader',
    auto: true,
    steps: [
      { tab: 'band', target: '#band-roster-menu-btn', text: 'First, invite your musicians. On Mates, tap ⋮.',
        say: 'First, invite your musicians. On Mates, tap the three dots.' },
      { tab: 'band', target: '#band-roster-action-backdrop .rm-invite', text: 'Then tap Invite a musician.',
        enter: function () { if (!document.getElementById('band-roster-action-backdrop')) click('band-roster-menu-btn'); },
        leave: function () { gone('#band-roster-action-backdrop'); } },
      { tab: 'band', target: '#oot-invite .inv-create', text: 'Type who it’s for, then tap Create invitation link. Text the link to them.',
        enter: function () { gone('#band-roster-action-backdrop'); if (!document.getElementById('oot-invite') && window._ootOpenInviteSheet) window._ootOpenInviteSheet(); },
        leave: function () { gone('#oot-invite'); } },
      { tab: 'songs', target: '#songs-menu-btn', text: 'Next, add your songs. On Songs, tap ⋮.',
        say: 'Next, add your songs. On Songs, tap the three dots.' },
      { tab: 'songs', target: '.songs-options-sheet .ss-add', text: 'Add new song adds one. Import or paste songs adds a whole list.',
        enter: function () { if (!document.querySelector('.songs-options-sheet')) click('songs-menu-btn'); },
        leave: function () { if (window.closeSongsMenu) window.closeSongsMenu(); } },
      { tab: 'cal', target: '#sc-cal .dc.td', text: 'Then book your first gig: on Calendar, tap its date, then Gig.' },
      { tab: 'home', target: '#sc-home .hero-tagline', text: 'That’s the start. Your band’s Home shows everyone what’s next. Help has a Show me for each step.', final: true }
    ]
  });
})();
