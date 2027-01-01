/** Show me: Get the app on your phone (everyone). TUTORIALS-REORG Start here (the bandleader, Dec 25: "Go with your
 *  recommendation"): one walkthrough in place of "Add to your Home Screen" and "Turn on phone alerts" (their old ids,
 *  'install' and 'alerts', open this one: ALIASES in js/oot-help.js).
 *
 *  1. Add to Home Screen: the steps card for this phone (js/oot-ios-install.js: iPhone Share → Add to Home Screen,
 *     Android ⋮ → Install app), ringed; it moves on when the card is closed. Skipped when the app is already running
 *     from the Home Screen.
 *  2–6. Home ⋮ → My notifications → Turn on phone alerts, then the phone's Allow → Test my alerts; it ends on the
 *     test's answer (what reaches this phone), not on the settings. Only where this build sets up phone alerts
 *     (GUIDE-ALERTS-NOT-SET-UP), and not in an iPhone browser tab: there alerts need the Home Screen app first.
 *  7. iPhone in a browser tab: open the app from its new icon, and run this Show me there for the alerts.
 *  8. No phone alerts in this build: from now on, open the app from its icon.
 *  Steps that don't apply are skipped (`skip`); each keeps its own voice clip (its number). */
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  var W = window;
  function standalone() {
    try { return !!(W.navigator && W.navigator.standalone) || !!(W.matchMedia && W.matchMedia('(display-mode: standalone)').matches); } catch (e) { return false; }
  }
  function apple() { try { return !!(W._ootIosInstall && W._ootIosInstall.isApple()); } catch (e) { return false; } }
  function tablet() { return !!(W.OOT_DEVICES && W.OOT_DEVICES.onTablet()); }
  function push() { return !!(W.OOT_BAND_PUSH && W.OOT_BAND_PUSH.appId); }
  /** An iPhone or iPad in a browser tab: alerts wait for the Home Screen app (Apple's rule). */
  function iosTab() { return apple() && !standalone(); }
  function alertsHere() { return push() && !iosTab(); }
  function card() { return document.getElementById('oot-ios-install'); }
  G.add('phone-setup', {
    // Nothing to show only when the app is already on the Home Screen and this build has no phone alerts.
    when: function () { return !standalone() || push(); },
    title: 'Get ' + ((W.OOT_BRAND && W.OOT_BRAND.name) || 'the app') + ' on your phone or tablet',   // Help's title
    steps: [
      { tab: 'home', target: '#oot-ios-install .ii-card', skip: standalone,
        text: 'Add the app to your Home Screen: follow the steps on this card, then tap I’ve added it.',
        enter: function () { if (!card() && W._ootIosInstall) W._ootIosInstall.show(true); },
        leave: function () { var c = card(); if (c) c.remove(); },
        done: function () { return !card(); } },
      { tab: 'home', target: '#home-menu-btn', skip: function () { return !alertsHere(); },
        text: 'Now turn on alerts. Tap ⋮ for the menu.', say: 'Now turn on alerts. Tap the three dots for the menu.' },
      { target: '#home-menu-popup .hm-notif', skip: function () { return !alertsHere(); }, text: 'Tap My notifications.' },
      { target: '#oot-prefs .np-phone', skip: function () { return !alertsHere(); }, next: true,
        text: 'Tap Turn on phone alerts, then Allow. If it already says On, you’re set.' },
      { target: '#oot-prefs .np-test', skip: function () { return !alertsHere(); }, text: 'Tap Test my alerts.',
        done: function () { var o = document.querySelector('#oot-prefs .np-test-out'); return !!(o && o.textContent.trim()); } },
      { target: '#oot-prefs .np-test-out', skip: function () { return !alertsHere(); }, final: true,
        text: 'Done. The test shows which alerts reach this ' + (tablet() ? 'tablet' : 'phone') + '.', quiet: tablet() },   // the recorded line says "phone"
      { tab: 'home', target: '#sc-home .hero-tagline', skip: function () { return !(push() && iosTab()); }, final: true,
        text: 'Done. Open the app from its new Home Screen icon, then play this Show me again there to turn on alerts.' },
      { tab: 'home', target: '#sc-home .hero-tagline', skip: push, final: true,
        text: 'Done. From now on, open the app from its icon on your Home Screen.' }
    ]
  });
})();
