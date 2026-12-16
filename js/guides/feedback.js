/** Show me: Send feedback (anyone in a band that is in the beta: Send feedback is only in its menus). Home ⋮ → Send
 *  feedback → kind → an example typed for them, then their own words → Send; it ends on the report in My feedback. */
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  var fb = function (s) { return document.querySelector('#oot-fb ' + s); };
  var EXAMPLE = 'The calendar didn’t show Saturday’s rehearsal after I voted for it.';
  var demo = { t: 0, i: 0, at: 0 };
  G.add('feedback', {
    // Send feedback is only in the menu of bands in the beta: elsewhere the lesson isn't listed (GUIDE-FEEDBACK-BETA).
    when: function () { return typeof window._ootFbOnNow === 'function' ? window._ootFbOnNow() : true; },
    title: 'Send feedback',
    steps: [
      { tab: 'home', target: '#home-menu-btn', text: 'Tap ⋮ for the menu.', say: 'Tap the three dots for the menu.' },
      { target: '#home-menu-popup .oot-fb-entry', text: 'Tap Send feedback.' },
      { target: '#oot-fb .fb-cats', text: 'Tap the kind: Something broke, I have an idea, or Other feedback.',
        done: function () { return !!fb('.fb-cat[aria-checked="true"]'); } },
      // The bandleader (Dec 14): type an example as a demonstration, then ask for theirs. The example is typed into the
      // box and cleared again before the member's turn, so it can never be sent by mistake.
      { target: '#oot-fb .fb-text', text: 'Here’s an example. Say what happened, or what you’d like, in your own words.',
        enter: function () {
          var ta = fb('.fb-text'); if (!ta) return;
          demo.at = 0; demo.i = 0; ta.value = '';
          clearInterval(demo.t);
          demo.t = setInterval(function () {
            var t = fb('.fb-text'); if (!t) { clearInterval(demo.t); return; }
            t.value = EXAMPLE.slice(0, ++demo.i);
            if (demo.i >= EXAMPLE.length) { clearInterval(demo.t); demo.at = Date.now(); }
          }, 45);
        },
        demo: true, done: function () { return !!demo.at && Date.now() - demo.at > 3000; },
        leave: function () { clearInterval(demo.t); var t = fb('.fb-text'); if (t) t.value = ''; } },
      { target: '#oot-fb .fb-text', text: 'Now type your own feedback. Then tap Next step.', next: true },
      { target: '#oot-fb .fb-send', text: 'Tap Send.', done: function () { return !!fb('.fb-done'); },
        alt: { target: '#oot-fb .fb-ask', text: 'The box is empty, so nothing was sent. Tap Write my feedback and add a few words, or Cancel feedback to stop.' },
        quit: function () { return !fb('.fb-text') && !fb('.fb-done'); },
        backIf: function () { var t = fb('.fb-text[data-rewrite]'); if (t) t.removeAttribute('data-rewrite'); return !!t; } },
      { target: '#oot-fb .fb-tab-mine', text: 'Tap My feedback.', done: function () { return !!fb('.fb-item'); } },
      { target: '#oot-fb .fb-item', text: 'Done. Your feedback is here, with any reply and what happened to it.', final: true }
    ]
  });
})();
