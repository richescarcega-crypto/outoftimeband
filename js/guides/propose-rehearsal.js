/** "Show me": Find a rehearsal date everyone can make (Help lesson propose-rehearsal), the musician's part: voting
 *  on the dates the bandleader proposed. Every musician votes on every proposal, so it is the part most people do
 *  (the leader proposes and confirms once; the video shows that). Ends on the musician's vote on the proposal. */
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  var mem = { id: '' };
  var draft = function () { return window._ootRehVoteDraft || null; };
  var unanswered = function () {
    var d = draft(), rows = document.querySelectorAll('#reh-sheet .reh-vote-row');
    for (var i = 0; i < rows.length; i++) if (!d || !d.answers[rows[i].getAttribute('data-option-id')]) return rows[i];
    return null;
  };
  G.add('propose-rehearsal', {
    title: 'Vote on rehearsal dates',
    steps: [
      { tab: 'cal', target: '#cal-viewbar .cal-more', text: 'Tap ⋮ for the calendar options.', say: 'Tap the three dots for the calendar options.' },
      { target: '#cal-more-menu [data-k="proposals"]', text: 'Tap Rehearsal proposals.',
        // Done once the list is open (REQUEST 231: with nothing to vote on there is no Vote button to wait for).
        done: function () { var l = document.getElementById('proposals-list'); if (!l) return false; var r = l.getBoundingClientRect(); return r.width > 0 && r.height > 0; } },
      { target: '#proposals-list .reh-card[data-needs-vote="1"] [data-reh-action="vote"]', text: 'Tap Vote on the rehearsal.',
        // REQUEST 231: with no proposal waiting for this member's vote, say so and end (it used to wait for a Vote button).
        endIf: { target: '#proposals-list', clip: 'tutorials/guide/propose-rehearsal/none.mp3',
          text: 'No rehearsal proposal is waiting for your vote right now. When one is, it shows here and on Home.',
          test: function () { var l = document.getElementById('proposals-list'); if (!l) return false; var r = l.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !l.querySelector('.reh-card[data-needs-vote="1"]'); } },
        done: function () { var s = document.querySelector('#reh-sheet[data-proposal-id]'); if (s && document.querySelector('#reh-sheet .reh-vote-row')) { mem.id = s.getAttribute('data-proposal-id'); return true; } return false; } },
      // The ring moves to the next date without an answer.
      { get target() { var r = unanswered(); return r ? '#reh-sheet .reh-vote-row[data-option-id="' + r.getAttribute('data-option-id') + '"]' : '#reh-sheet .reh-vote-row'; },
        text: 'For each date, tap Yes, Maybe or Can’t.',
        done: function () { return !!document.querySelector('#reh-sheet .reh-vote-row') && !unanswered(); } },
      { target: '#reh-sheet .reh-save-vote', text: 'Tap Save vote.', done: function () { return !document.querySelector('#reh-sheet .reh-save-vote'); } },
      { get target() { return '#proposals-list .reh-card' + (mem.id ? '[data-proposal-id="' + mem.id + '"]' : '') + ' .reh-mine'; },
        text: 'Done. Your vote is on the proposal. The bandleader picks the date that works for everyone, and it goes on the calendar.', final: true }
    ]
  });
})();
