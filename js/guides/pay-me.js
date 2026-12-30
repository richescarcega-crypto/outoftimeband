// "Show me": How to pay me (Help lesson 'pay-me', for everyone). Pay ⋮ → How to pay me → Venmo → preferred way → Save,
// then it opens How to pay me again to end on the way to be paid that was saved.
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  var APP = (window.OOT_BRAND && window.OOT_BRAND.name) || 'the app';   // PAY-NOT-IN-APP: the money moves in Venmo, never in the app
  function vis(sel) { var e = document.querySelector(sel); if (!e) return false; var r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
  G.add('pay-me', {
    title: 'Tell the band how to pay you',   // Help's title (START-HERE); the Pay ⋮ item is still How to pay me
    steps: [
      { tab: 'pay', target: '#pay-menu-btn', text: 'Tap ⋮ for the pay options.', say: 'Tap the three dots for the pay options.' },
      { target: '#pay-action-sheet .pay-menu-handles', text: 'Tap How to pay me.' },
      { target: '#oot-pay-handles label:has(.hp-venmo)', text: 'Type your Venmo username, then tap Next step.', next: true },
      { target: '#oot-pay-handles .hp-prefer', text: 'Tap the way you’d like to be paid.',
        done: function () { return !!document.querySelector('#oot-pay-handles .hp-prefer button[aria-pressed="true"]'); } },
      { target: '#oot-pay-handles .hp-save', text: 'Tap Save.', done: function () { return !vis('#oot-pay-handles'); } },
      { target: '#pay-menu-btn', text: 'Saved. To see it, tap ⋮ again.', say: 'Saved. To see it, tap the three dots again.' },
      { target: '#pay-action-sheet .pay-menu-handles', text: 'Tap How to pay me.' },
      { target: '#oot-pay-handles label:has(.hp-venmo)', text: 'Done. Your bandleader now knows where to send your pay. The money moves in Venmo, not in ' + APP + '. Only you and the band’s leaders see this.', final: true }
    ]
  });
})();
