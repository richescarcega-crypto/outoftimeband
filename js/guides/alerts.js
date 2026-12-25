/** Show me: Get alerts on your phone (everyone). Home ⋮ → My notifications → Phone alerts on this phone → Test my
 *  alerts; it ends on the settings sheet, on your notification preferences. (A phone's own Allow prompt is the phone's,
 *  not the app's: the walkthrough names it but can't show it.) */
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  G.add('alerts', {
    // Listed only once a build sets up phone alerts (GUIDE-ALERTS-NOT-SET-UP): until then it would teach a button no one has.
    when: function () { return !!(window.OOT_BAND_PUSH && window.OOT_BAND_PUSH.appId); },
    title: 'Turn on phone alerts',   // Help's title (TUTORIALS-REORG)
    steps: [
      { tab: 'home', target: '#home-menu-btn', text: 'Tap ⋮ for the menu.', say: 'Tap the three dots for the menu.' },
      { target: '#home-menu-popup .hm-notif', text: 'Tap My notifications.' },
      { target: '#oot-prefs .np-phone', text: 'Phone alerts on this phone says if alerts reach this phone. If it shows Turn on phone alerts, tap it, then Allow.', next: true },
      { target: '#oot-prefs .np-test', text: 'Tap Test my alerts.',
        done: function () { var o = document.querySelector('#oot-prefs .np-test-out'); return !!(o && o.textContent.trim()); } },
      { target: '#oot-prefs .np-test-out', text: 'Done. These are your notification preferences. Change any choice above, then tap Save to keep it.', final: true }
    ]
  });
})();
