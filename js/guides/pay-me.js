// "Show me": How to pay me (Help lesson 'pay-me', for everyone). Pay ⋮ (Mates ⋮ for a sub without Pay) → How to pay me → Venmo → preferred way → Save,
// then it opens How to pay me again to end on the way to be paid that was saved.
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  var APP = (window.OOT_BRAND && window.OOT_BRAND.name) || 'the app';   // PAY-NOT-IN-APP: the money moves in Venmo, never in the app
  function vis(sel) { var e = document.querySelector(sel); if (!e) return false; var r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
  // SUB-SHOWME-PAY (Dec 30): a sub has no Pay tab until they've played a paid gig; their How to pay me is in Mates ⋮. Same
  // steps and the same voices (the Mates line is Add your profile photo's), another way in.
  function noPay() { try { return (' ' + (document.body.getAttribute('data-cant') || '') + ' ').indexOf(' pay.read ') >= 0; } catch (e) { return false; } }
  function menu() { return noPay() ? '#band-roster-menu-btn' : '#pay-menu-btn'; }
  function row() { return noPay() ? '#band-roster-action-sheet .rm-payme' : '#pay-action-sheet .pay-menu-handles'; }
  G.add('pay-me', {
    title: 'Tell the band how to pay you',   // Help's title (START-HERE); the Pay ⋮ item is still How to pay me
    steps: [
      { get tab() { return noPay() ? 'band' : 'pay'; }, get target() { return menu(); },
        get text() { return noPay() ? 'Tap ⋮ for the Mates options.' : 'Tap ⋮ for the pay options.'; },
        get say() { return noPay() ? 'Tap the three dots for the Mates options.' : 'Tap the three dots for the pay options.'; },
        get clip() { return noPay() ? 'tutorials/guide/profile-photo/1.mp3' : undefined; } },
      { get target() { return row(); }, text: 'Tap How to pay me.' },
      { target: '#oot-pay-handles label:has(.hp-venmo)', text: 'Type your Venmo username, then tap Next step.', next: true },
      { target: '#oot-pay-handles .hp-prefer', text: 'Tap the way you’d like to be paid.',
        done: function () { return !!document.querySelector('#oot-pay-handles .hp-prefer button[aria-pressed="true"]'); } },
      { target: '#oot-pay-handles .hp-save', text: 'Tap Save.', done: function () { return !vis('#oot-pay-handles'); } },
      { get target() { return menu(); }, text: 'Saved. To see it, tap ⋮ again.', say: 'Saved. To see it, tap the three dots again.' },
      { get target() { return row(); }, text: 'Tap How to pay me.' },
      { target: '#oot-pay-handles label:has(.hp-venmo)', text: 'Done. Your bandleader now knows where to send your pay. The money moves in Venmo, not in ' + APP + '. Only you and the band’s leaders see this.', final: true }
    ]
  });
})();
