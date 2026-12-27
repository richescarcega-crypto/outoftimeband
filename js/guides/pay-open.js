// "Show me": Who sees the band's money (Help lesson 'pay-open', for owners and admins; PAY-OPEN-SETTING, request 433).
// Pay ⋮ → Who sees the band's money → the two choices. It ends on the choices; the bandleader picks (nothing is changed
// for them).
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  G.add('pay-open', {
    title: 'Who sees the band’s money',
    role: 'leader',
    steps: [
      { tab: 'pay', target: '#pay-menu-btn', text: 'Tap ⋮ for the pay options.', say: 'Tap the three dots for the pay options.' },
      { target: '#pay-action-sheet .pay-menu-payopen', text: 'Tap Who sees the band’s money.' },
      { target: '#oot-pay-open .slp-list', text: 'Pick one: each person sees only their own pay, or everyone sees all the band’s pay. You can change it any time.', final: true }
    ]
  });
})();
