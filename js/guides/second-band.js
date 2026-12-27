/** Show me: Start or join a second band, and switch between them (everyone). The Home menu offers an existing member
 *  "Create another band" (joining another band is done from that band's invitation link, not from the menu), so this
 *  starts a second band from Home ⋮, lands on its Home, then goes back with Bands at the top; it ends on the first
 *  band's Home with its name. */
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  var onb = function (state) { var o = document.getElementById('oot-onboard'); return state ? !!(o && o.style.display !== 'none' && o.getAttribute('data-onb') === state) : (!o || o.style.display === 'none'); };
  G.add('second-band', {
    title: 'A second band',
    steps: [
      { tab: 'home', target: '#home-menu-btn', text: 'Tap ⋮ for the menu.', say: 'Tap the three dots for the menu.' },
      { target: '#home-menu-popup .hm-new-band', text: 'Tap Create another band. If you were invited to a band, just open the invitation link instead.' },
      { target: '#oot-onboard .onb-band-name', text: 'Type the new band’s name.',
        done: function () { var i = document.querySelector('#oot-onboard .onb-band-name'); return onb() || !!(i && i.value.trim() && document.activeElement !== i); } },
      { target: '#oot-onboard .onb-create-band', text: 'Tap Create my band.', done: function () { return onb(); } },
      { tab: 'home', target: '#oot-band-bar .bb-switch', text: 'This is your new band’s Home. To go back to your first band, tap Bands at the top.',
        done: function () { return onb('choose-band'); } },
      { target: '#oot-onboard[data-onb="choose-band"] .onb-bands', text: 'Tap your first band.', done: function () { return onb(); } },
      { tab: 'home', target: '#sc-home .hero-tagline', text: 'Done. You’re back in your first band. Bands, at the top, moves you between your bands any time.', final: true }
    ]
  });
})();
