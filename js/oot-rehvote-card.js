/**
 * REH-VOTE-HOME-CARD (approved Dec 26: "build the rehearsal card like the pictures"). Home's blue rehearsal vote card,
 * under the gig offer card and shaped like it (js/oot-gig-offer-ui.js), in the rehearsal blue:
 *
 *   Owes a vote   "Rehearsal vote — can you make it?" · the date, time and place · "From Pat · N of M answered" (or
 *                 "From Pat · vote by Fri, Jan 1" when the proposal has an "Answer by" day, REH-VOTE-BY), a red
 *                 edge and a small red "Vote needed" tag; Yes · Maybe · Can't for a single date (they vote straight from
 *                 Home), or "Choose dates ›" (the vote sheet) when there are several dates.
 *   Voted         The same card, the same size: "✓ You said Yes · N of M have answered" and "Change my answer" (the vote
 *                 sheet). No red. About a day (24 h) after the vote it folds into the small rehearsal tile, which reads
 *                 "You said Yes · N of M answered" (js/oot-app.js _ootVoteHome).
 *   Proposer,     "Rehearsal vote · N of M answered" · "Still to answer: Jo and Alex" (A to Z) · a small "Nudge Jo and
 *   owner, admin  Alex" link (the existing Nudge sheet).
 *
 * REH-CARD-TAP (Dec 26, the bandleader: "When I tap the rehearsal proposal ... nothing opens up there's no way to delete it
 * view it edit it"): the whole card opens the proposal (its status sheet, as Calendar ⋮ → Rehearsal proposals → the title
 * does): the votes per date, Vote / Change vote, and for the proposer, an owner or an admin the proposal's ⋮ (Edit,
 * Re-propose), Confirm and the red Delete can pinned at the sheet's foot (REH-DELETE). A › in the card's top line says so (a real button, for keyboards and screen readers) and
 * the card lightens a little while pressed. The leader's "See who's in ›" row opened the same sheet; the bandleader
 * (Dec 26): "I think we don't need the [See who's in] part I think we just need to be able to tap anywhere on that
 * proposal and have that screen show up", so it is gone: one way in. Yes · Maybe · Can't, Choose dates, Change my
 * answer, Nudge and "N more open" keep their own jobs (their taps never also open the proposal).
 *
 * One card, like the gig offer card: the proposal that asks me first (owed, soonest date), then one I manage, then one I
 * voted on in the last day. Other open proposals show as "N more open ›" (Calendar ⋮ → Rehearsal proposals).
 * Confirmed, canceled and past proposals leave Home (they are no longer open). While the card shows, the twin pills'
 * REHEARSAL VOTE state and the strip under them step aside, so the vote is never on Home twice.
 *
 * The data, the vote and the nudge are the existing ones (_ootRehCastVote, _ootRehOpenVote, _ootOpenProposalStatus,
 * _ootRehOpenRemind): this file only draws them. Phone alerts are unchanged.
 */
(function (W) {
  'use strict';
  var doc = W.document;
  var DAY = 864e5;
  function call(name) { var f = W[name]; if (typeof f !== 'function') return undefined; return f.apply(null, [].slice.call(arguments, 1)); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function me() { return String(W.ME == null ? '' : W.ME); }
  function first(id) { return String(call('_ootRehName', id) || id).split(' ')[0]; }
  /** "Jo", "Jo and Alex", "Alex, Jo and Sam": first names, A to Z. */
  function andList(ids) {
    var n = call('_ootSortNames', (ids || []).map(first)) || [];
    return n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : (n[0] || '');
  }
  function R() { return W.OOT_REHEARSAL || {}; }
  var LABEL = { yes: 'Yes', maybe: 'Maybe', no: 'Can\u2019t' };   // the vote sheet's words

  // The gig offer card's metrics (#home-gigoffer), in the rehearsal pill's blue.
  var css = [
    '#home-rehvote{box-sizing:border-box;width:100%;margin:0 0 8px;padding:10px 12px;border-radius:12px;border:1px solid rgba(79,155,255,.6);border-left:3px solid #4f9bff;background:linear-gradient(135deg,rgba(79,155,255,.20),rgba(6,14,28,.92));color:#fff;font:500 14px/1.35 "Exo 2",sans-serif;flex-shrink:0;}',
    '#home-rehvote[hidden]{display:none!important;}',
    '#home-rehvote{cursor:pointer;-webkit-tap-highlight-color:transparent;transition:filter .12s;}',
    '#home-rehvote:active:not(:has(button:active)){filter:brightness(1.18);}',
    '#home-rehvote .rvc-k>span:first-child{flex:1;min-width:0;}',
    '#home-rehvote .rvc-go{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;margin:-6px -6px -6px -2px;padding:0;border:0;border-radius:50%;background:none;color:#b3d8ff;font:400 24px/1 "Exo 2",sans-serif;cursor:pointer;}',
    '#home-rehvote .rvc-go::before{content:"\\203A";}',
    '#home-rehvote[data-mode="owe"]{border-left-color:#ff5a78;}',
    '#home-rehvote .rvc-k{display:flex;justify-content:space-between;align-items:center;gap:8px;font:400 13px/1.2 "Russo One",sans-serif;letter-spacing:.6px;color:#b3d8ff;}',   // DA1: 5:1 on the card's blue where it meets Home's blue (#8cc4ff read 4.1:1)
    '#home-rehvote .rvc-tag{flex:0 0 auto;font:800 11px/1.2 "Exo 2",sans-serif;letter-spacing:.3px;color:#fff;background:#d62839;border-radius:10px;padding:2px 8px;}',
    '#home-rehvote .rvc-what{margin-top:4px;font-weight:700;font-size:15px;color:#fff;}',
    '#home-rehvote .rvc-sub{margin-top:2px;font-size:13px;color:#c5cee0;}',
    '#home-rehvote .rvc-btns{display:flex;gap:8px;margin-top:9px;}',
    '#home-rehvote .rvc-btns button{flex:1;min-height:44px;border-radius:12px;background:transparent;font:600 15px/1 "Exo 2",sans-serif;cursor:pointer;touch-action:manipulation;border:1.5px solid;}',
    '#home-rehvote .rvc-ans[data-answer="yes"]{color:#06d6a0;border-color:#06d6a0;}',
    '#home-rehvote .rvc-ans[data-answer="maybe"]{color:#f5c518;border-color:#f5c518;}',
    '#home-rehvote .rvc-ans[data-answer="no"]{color:#8aa8d6;border-color:#8aa8d6;}',
    '#home-rehvote .rvc-ans:disabled{opacity:.5;}',
    '#home-rehvote .rvc-open{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;margin-top:9px;min-height:44px;padding:0 12px;border-radius:12px;border:1px solid rgba(79,155,255,.6);background:rgba(79,155,255,.10);color:#cfe3ff;font:600 14px/1.2 "Exo 2",sans-serif;cursor:pointer;text-align:left;}',
    '#home-rehvote .rvc-done{display:flex;align-items:center;flex-wrap:wrap;gap:0 8px;margin-top:9px;min-height:44px;padding:6px 12px;box-sizing:border-box;border-radius:12px;border:1px solid rgba(79,155,255,.45);background:rgba(79,155,255,.08);color:#e6f0ff;font:600 15px/1.3 "Exo 2",sans-serif;}',
    '#home-rehvote .rvc-tick{color:#06d6a0;font-weight:800;}',
    '#home-rehvote .rvc-cnt{font-weight:500;color:#c5cee0;font-size:14px;}',
    '#home-rehvote .rvc-links{display:flex;justify-content:flex-end;align-items:center;gap:14px;margin-top:4px;margin-bottom:-2px;}',
    '#home-rehvote .rvc-links .rvc-more{margin-right:auto;}',
    '#home-rehvote .rvc-lnk{background:none;border:0;padding:3px 2px;min-height:24px;line-height:18px;font:600 13.5px "Exo 2",sans-serif;color:#b3d8ff;text-decoration:underline;text-underline-offset:3px;cursor:pointer;}',
    'body.light #home-rehvote{background:#eaf2ff;color:#1a2a4a;border-color:#2f6fd0;}',
    'body.light #home-rehvote[data-mode="owe"]{border-left-color:#d0204a;}',
    'body.light #home-rehvote .rvc-k{color:#1a56b0;}',
    'body.light #home-rehvote .rvc-what{color:#1a2a4a;}',
    'body.light #home-rehvote .rvc-sub{color:#4a5a78;}',
    'body.light #home-rehvote .rvc-ans[data-answer="yes"]{color:#047a5a!important;border-color:#06a57c!important;}',
    'body.light #home-rehvote .rvc-ans[data-answer="maybe"]{color:#7a5600!important;border-color:#c99a00!important;}',
    'body.light #home-rehvote .rvc-ans[data-answer="no"]{color:#3a4f75!important;border-color:#6f86ad!important;}',
    'body.light #home-rehvote .rvc-open{color:#0b2a5c;background:#d6e6ff;border-color:#2f6fd0;}',
    'body.light #home-rehvote .rvc-done{color:#0b2a5c;background:#f5f9ff;border-color:#9dbdf0;}',
    'body.light #home-rehvote .rvc-tick{color:#047a5a;}',
    'body.light #home-rehvote .rvc-cnt{color:#4a5a78;}',
    'body.light #home-rehvote .rvc-lnk{color:#1a56b0;}',
    'body.light #home-rehvote .rvc-go{color:#1a56b0;}',
    'body.light #home-rehvote:active:not(:has(button:active)){filter:brightness(.95);}'
  ].join('\n');
  function inject() {
    if (doc.getElementById('oot-rvc-style')) return;
    var st = doc.createElement('style'); st.id = 'oot-rvc-style'; st.textContent = css;
    (doc.head || doc.documentElement).appendChild(st);
  }

  /** Under the gig offer card when there is one, else where it would be: above the twin pills. */
  function host() {
    var home = doc.getElementById('sc-home'); if (!home) return null;
    var el = doc.getElementById('home-rehvote');
    if (!el) { el = doc.createElement('div'); el.id = 'home-rehvote'; el.setAttribute('role', 'group'); el.hidden = true; }
    var go = doc.getElementById('home-gigoffer');
    if (go && go.parentNode) { if (el.previousSibling !== go) go.parentNode.insertBefore(el, go.nextSibling); }
    else {
      var a = doc.getElementById('oot-twin') || doc.getElementById('home-suggestion-notice') || doc.getElementById('next-gig-countdown');
      if (a && a.parentNode) { if (el.nextSibling !== a) a.parentNode.insertBefore(el, a); }
      else if (!el.parentNode) home.appendChild(el);
    }
    return el;
  }

  /** What the card shows, or null: { mode:'owe'|'voted'|'lead', p, s, more }. */
  function model(now) {
    var R = W.OOT_REHEARSAL;
    if (!R || !call('_ootTwinEnabled')) return null;
    var voters = call('_ootRehVoterIds') || [];
    if (!voters.length) return null;   // the roster hasn't loaded: never "0 of 0 answered"
    var live = call('_ootOpenProposalList') || [];
    if (!live.length) return null;
    var st = null; try { st = call('_ootRehStore'); } catch (e) {}
    var m = me(), t = now == null ? Date.now() : now;
    var rows = live.map(function (p) {
      var s = R.summarize(p, W.members || []);
      var o = (s.options || [])[0] || {};
      var at = Number(((p.respondedAt || {})[m]) || 0);
      var mgr = false; try { mgr = !!(st && st.isManager && st.isManager(p)); } catch (e) {}
      return { p: p, s: s, owe: s.owed.indexOf(m) >= 0, mgr: mgr, voted: voters.indexOf(m) >= 0 && R.hasResponded(p, m) && at > 0 && t - at < DAY,
        soon: String(o.date || '') + ' ' + String(o.startTime || '') };
    });
    rows.sort(function (a, b) { return a.soon.localeCompare(b.soon) || ((a.p.proposedAt || 0) - (b.p.proposedAt || 0)); });
    var pick = rows.filter(function (r) { return r.owe; })[0], mode = 'owe';
    if (!pick) { pick = rows.filter(function (r) { return r.mgr; })[0]; mode = 'lead'; }
    if (!pick) { pick = rows.filter(function (r) { return r.voted; })[0]; mode = 'voted'; }
    if (!pick) return null;
    return { mode: mode, p: pick.p, s: pick.s, more: rows.length - 1 };
  }

  function whatLine(p, s) {
    var opts = s.options || [];
    var when = opts.length === 1 ? String(opts[0].label).split('–')[0] : opts.length + ' dates to choose from';
    return when + (p.location ? ' · ' + p.location : '');
  }
  function count(s) { return s.responded.length + ' of ' + s.expected.length; }
  function render() {
    inject();
    var el = host(); if (!el) return null;
    var v = null; try { v = model(); } catch (e) { v = null; }
    if (!v) { el.hidden = true; el.removeAttribute('data-mode'); el.removeAttribute('data-html'); el.innerHTML = ''; return null; }
    var p = v.p, s = v.s, html = '', single = (s.options || []).length === 1;
    var what = '<div class="rvc-what">' + esc(whatLine(p, s)) + '</div>';
    var go = '<button type="button" class="rvc-go" aria-label="Open proposal: ' + esc(p.title || 'Rehearsal') + '"></button>';   // the › is drawn by CSS, so the card's words stay its words
    var more = v.more ? '<button type="button" class="rvc-lnk rvc-more">' + v.more + ' more open ›</button>' : '';
    if (v.mode === 'owe') {
      html = '<div class="rvc-k"><span>Rehearsal vote — can you make it?</span><span class="rvc-tag">Vote needed</span>' + go + '</div>' + what +
        '<div class="rvc-sub">From ' + esc(first(p.proposedBy)) + ' · ' + (p.answerBy && R().prettyDate ? '<span class="rvc-by">' + (R().answerByPassed(p, Date.now()) ? 'votes were due ' : 'vote by ') + esc(R().prettyDate(p.answerBy)) + '</span>' : esc(count(s)) + ' answered') + '</div>' +
        (single
          ? '<div class="rvc-btns">' + ['yes', 'maybe', 'no'].map(function (a) { return '<button type="button" class="rvc-ans" data-answer="' + a + '">' + LABEL[a] + '</button>'; }).join('') + '</div>'
          : '<button type="button" class="rvc-open rvc-choose">Choose dates <span aria-hidden="true">›</span></button>') +
        (more ? '<div class="rvc-links">' + more + '</div>' : '');
    } else if (v.mode === 'voted') {
      html = '<div class="rvc-k"><span>Rehearsal vote — can you make it?</span>' + go + '</div>' + what +
        '<div class="rvc-sub">From ' + esc(first(p.proposedBy)) + '</div>' +
        '<div class="rvc-done" role="status"><span class="rvc-tick" aria-hidden="true">✓</span><span class="rvc-mine">' + esc(call('_ootMyRehAnswer', p, s) || '') + '</span><span class="rvc-cnt">· ' + esc(count(s)) + ' have answered</span></div>' +
        '<div class="rvc-links">' + more + '<button type="button" class="rvc-lnk rvc-change">Change my answer</button></div>';
    } else {
      var nudge = s.owed.filter(function (id) { return String(id) !== me(); });
      html = '<div class="rvc-k"><span>Rehearsal vote · ' + esc(count(s)) + ' answered</span>' + go + '</div>' + what +
        '<div class="rvc-sub">' + (s.owed.length ? 'Still to answer: ' + esc(andList(s.owed)) : 'Everyone has answered: confirm a date.') + '</div>' +
        (more || nudge.length ? '<div class="rvc-links">' + more + (nudge.length ? '<button type="button" class="rvc-lnk rvc-nudge">Nudge ' + esc(nudge.length <= 3 ? andList(nudge) : nudge.length + ' bandmates') + '</button>' : '') + '</div>' : '');
    }
    var key = v.mode + ':' + p.id + ':' + html;
    if (el.getAttribute('data-html') !== key) {
      el.innerHTML = html; el.setAttribute('data-html', key);
      el.setAttribute('data-mode', v.mode); el.setAttribute('data-proposal', String(p.id));
      el.setAttribute('aria-label', v.mode === 'lead' ? 'Rehearsal vote answers: ' + (p.title || 'Rehearsal') : 'Rehearsal vote: ' + (p.title || 'Rehearsal') + ', can you make it?');
      var id = String(p.id), optionIds = (p.options || []).map(function (o) { return o.id; });
      var on = function (sel, fn) { var b = el.querySelector(sel); if (b) b.onclick = function (e) { e.stopPropagation(); fn(b); }; };
      Array.prototype.forEach.call(el.querySelectorAll('.rvc-ans'), function (b) {
        b.onclick = function (e) {
          e.stopPropagation();
          var answers = {}; answers[optionIds[0]] = b.getAttribute('data-answer');
          Array.prototype.forEach.call(el.querySelectorAll('.rvc-ans'), function (x) { x.disabled = true; });
          call('_ootRehCastVote', id, answers, optionIds).then(function (kind) {
            if (kind === false) Array.prototype.forEach.call(el.querySelectorAll('.rvc-ans'), function (x) { x.disabled = false; });   // ALL-BANDS-CAL: Go back
            render(); }, function (err) {
            Array.prototype.forEach.call(el.querySelectorAll('.rvc-ans'), function (x) { x.disabled = false; });
            call('_ootRehFail', 'Vote not saved', err);
          });
        };
      });
      on('.rvc-choose', function () { call('_ootRehOpenVote', id); });
      on('.rvc-change', function () { call('_ootRehOpenVote', id); });
      on('.rvc-go', function () { call('_ootOpenProposalStatus', id); });
      // REH-CARD-TAP: anywhere else on the card (the title, the date, the names) opens the same proposal; the card's own
      // buttons stop their taps, so a vote or a nudge never also opens it.
      el.onclick = function (e) { if (e.target && e.target.closest && e.target.closest('button')) return; call('_ootOpenProposalStatus', id); };
      on('.rvc-nudge', function () { call('_ootRehOpenRemind', id); });
      on('.rvc-more', function () { call('_ootOpenProposals'); });
    }
    el.hidden = false;
    return v.mode;
  }

  W.OOT_REH_VOTE_CARD = { render: render, model: model };
})(window);
