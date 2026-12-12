/** Show me: Send feedback (anyone in a band that is in the beta: Send feedback is only in its menus). Home ⋮ → Send
 *  feedback → kind → words → Send; it ends on the report in My feedback. */
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  var fb = function (s) { return document.querySelector('#oot-fb ' + s); };
  G.add('feedback', {
    // Send feedback is only in the menu of bands in the beta: elsewhere the lesson isn't listed (GUIDE-FEEDBACK-BETA).
    when: function () { return typeof window._ootFbOnNow === 'function' ? window._ootFbOnNow() : true; },
    title: 'Send feedback',
    steps: [
      { tab: 'home', target: '#home-menu-btn', text: 'Tap ⋮ for the menu.', say: 'Tap the three dots for the menu.' },
      { target: '#home-menu-popup .oot-fb-entry', text: 'Tap Send feedback.' },
      { target: '#oot-fb .fb-cats', text: 'Tap the kind: Something broke, I have an idea, or Other feedback.',
        done: function () { return !!fb('.fb-cat[aria-checked="true"]'); } },
      { target: '#oot-fb .fb-text', text: 'Type what happened or what you’d like, in your own words. Then tap Next.', next: true },
      { target: '#oot-fb .fb-send', text: 'Tap Send.', done: function () { return !!fb('.fb-done'); } },
      { target: '#oot-fb .fb-tab-mine', text: 'Tap My feedback.', done: function () { return !!fb('.fb-item'); } },
      { target: '#oot-fb .fb-item', text: 'Done. Your feedback is here, and so is what Rich does about it.', final: true }
    ]
  });
})();
