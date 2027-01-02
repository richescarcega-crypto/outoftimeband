// "Show me": text the whole band in Band Chat (Help lesson 'chat'). Ends on the text that was sent.
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  function vis(sel) { var e = document.querySelector(sel); if (!e) return false; var r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
  var typed = '';
  // Kept as it is typed: a message sent between two looks (they are a quarter of a second apart) still ends the lesson.
  if (typeof document !== 'undefined') document.addEventListener('input', function (e) { if (e.target && e.target.id === 'cin' && e.target.value.trim()) typed = e.target.value.trim(); }, true);
  G.add('chat', {
    title: 'Band chat and direct messages',
    steps: [
      { target: '#tb-chat', text: 'Tap Chat.' },
      { target: '#chat-threads .chat-band-row .chat-thread-open', text: 'Tap Band Chat.',
        done: function () { typed = ''; return vis('#chat-thread-screen .chat-input-bar') && (!(window._ootTab && _ootTab()) || vis('#chat-threads .chat-band-row.is-open')); } },   // a tablet always has a conversation open: the band's is the one meant
      // Typing and send are one step: the ring holds the box and the send button together, so it never jumps mid-word.
      { target: '#chat-thread-screen .chat-input-bar', text: 'Type your message, then tap send.', say: 'Type your message, then tap the send arrow.',
        done: function () {
          var c = document.getElementById('cin'), v = c ? c.value.trim() : '';
          if (v) { typed = v; return false; }
          if (!typed) return false;
          var m = document.querySelector('#cmsgs > [id^="msg-"]:last-child');
          return !!(m && m.textContent.indexOf(typed) >= 0);
        } },
      { target: '#cmsgs > [id^="msg-"]:last-child', text: 'Sent. Everyone in the band sees your message in Band Chat.', final: true }
    ]
  });
})();
