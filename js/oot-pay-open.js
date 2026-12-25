/**
 * OOT_PAY_OPEN — "Who sees the band's money", a band setting (PAY-OPEN-SETTING, request 433, Dec 24).
 *
 * Rich: "payment term visibility should be a selection… in my band… every member is a full member that gets to see
 * everything… other bands may be more hierarchical… the bandleader wants to lock down what the members can see… this
 * should be a toggle option."
 *
 *   bands/{bandId}.payOpen   missing or false (every new band, unless the owner turns it on at setup) — each person sees
 *                            only their own pay (PAY-PRIVATE): their line of each payout, their own-pay line on a gig.
 *                            true — every musician (role 'member') sees the band's money as owners and admins do: each
 *                            gig's payment terms, the whole Pay log, every payout and the debrief payment notes. Only
 *                            owners and admins still change any of it.
 * Subs (guests) see only their own pay either way. The booking contact (GCH-2) stays with owners and admins either way.
 * Enforced by firestore.rules (payOpenToMe); js/oot-pay.js, js/oot-pay-terms.js and js/oot-band-access.js follow it live.
 *
 * Here: the live listener on the band record, the setting's sheet (Pay ⋮ and Mates ⋮, owners and admins), its confirm
 * and the band's notice (a Home announcement), the line under the Pay totals, the owner's one-time Home card, and the
 * choice on Create my band. Uses index.html's globals (db, ME, myName, _ootSetlistStore, appConfirm, toast, …).
 */
(function (root) {
  'use strict';
  var W = root;
  function g(name) { return W[name]; }
  function call(name) { var f = W[name]; if (typeof f !== 'function') return undefined; return f.apply(null, [].slice.call(arguments, 1)); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  var TITLE = 'Who sees the band\u2019s money';
  var LABEL = { own: 'Each person sees their own pay', all: 'Bandmates see the band\u2019s money' };
  var SUB = {
    own: 'Musicians see only what they\u2019re paid. Gig fees, the Pay log and payouts stay with owners and admins.',
    all: 'Every musician sees each gig\u2019s payment terms, the whole Pay log and every payout.'
  };
  var HELP = 'Owners and admins always see everything, and only they change it. Subs (guests) see only their own pay. Booking contacts stay with owners and admins.';
  var WHERE = 'Pay \u22ee or Mates \u22ee \u2192 ' + TITLE;

  var state = { open: false, loaded: false, gen: -1, bandId: '' };

  function isBandMode() { try { return !!call('_ootIsBandMode'); } catch (e) { return false; } }
  function role() { try { return call('_ootMyBandRole') || ''; } catch (e) { return ''; } }
  function isLeader() { var r = role(); return r === 'owner' || r === 'admin'; }
  function session() { try { return call('_ootSetlistStore').session(); } catch (e) { return null; } }
  function bandName() { try { return call('_ootBandName') || 'your band'; } catch (e) { return 'your band'; } }
  function firstName() { var n = String((typeof myName !== 'undefined' && myName) || '').trim(); return n.split(/\s+/)[0] || 'The bandleader'; }

  /** The band's setting, as last read. */
  function isOpen() { return !!state.open; }
  /** Has the band record answered yet (Pay waits for it, so an open band's log doesn't flash "mine" first)? */
  function loaded() { return !!state.loaded; }
  /** Am I a musician who reads the band's money? (Owners and admins always do; guests never.) */
  function openToMe() { return isBandMode() && role() === 'member' && state.open; }

  // ── Live: the band record ─────────────────────────────────────────────────────────────────────────────────────
  function listen() {
    if (!isBandMode()) return;
    var gen = g('_ootBandListenerGen');
    if (state.gen === gen) return;
    state.gen = gen; state.open = false; state.loaded = false; state.bandId = '';
    var st; try { st = call('_ootSetlistStore'); } catch (e) { return; }
    if (!st || !st.ready) return;
    st.ready.then(function (s) {
      if (gen !== g('_ootBandListenerGen')) return;
      state.bandId = st.bandId;
      var unsub = g('db').doc('bands/' + st.bandId).onSnapshot(function (snap) {
        if (gen !== g('_ootBandListenerGen')) return;
        var d = snap.exists ? (snap.data() || {}) : {};
        var first = !state.loaded;
        state.loaded = true;
        apply(d.payOpen === true, first);
      }, function () { state.loaded = true; apply(false, true); });
      try { g('_ootBandListenerUnsubs').push(unsub); } catch (e) {}
    }, function () {});
  }

  /** A new value from the band record: Pay, the gig pages and the debrief follow at once. `quiet`: the first read. */
  function apply(v, quiet) {
    var before = state.open;
    state.open = !!v;
    var s = session(); if (s && s.band) s.band = Object.assign({}, s.band, { payOpen: state.open });
    try { if (W.OOT_PAY_UI && OOT_PAY_UI.ensureFeed) OOT_PAY_UI.ensureFeed(); } catch (e) {}
    try { if (W.OOT_PAY_UI && OOT_PAY_UI.visLine) OOT_PAY_UI.visLine(); } catch (e) {}
    try { if (W.OOT_PAY_TERMS && OOT_PAY_TERMS.refreshVis) OOT_PAY_TERMS.refreshVis(); } catch (e) {}
    try { call('_ootDebriefPayListen'); } catch (e) {}
    try { var sc = document.getElementById('sc-pay'); if (sc && sc.classList.contains('on')) call('rPay'); } catch (e) {}
    homeNotice();
    var ov = document.getElementById('oot-pay-open'); if (ov && ov.getAttribute('data-saving') !== '1') draw(ov);
    if (!quiet && before !== state.open && role() === 'member') {
      try { call('toast', state.open ? 'Your bandleader opened the band\u2019s money: you now see gig fees, the Pay log and every payout.' : 'Your bandleader made the band\u2019s money private: you now see only your own pay.', { tone: 'info', duration: 6000 }); } catch (e) {}
    }
  }

  // ── The setting's sheet ───────────────────────────────────────────────────────────────────────────────────────
  function draw(ov) {
    var v = state.open ? 'all' : 'own', leader = isLeader();
    var closeBtn = g('_ootCloseBtn') ? call('_ootCloseBtn', 'slp-close', 'Close ' + TITLE) : '<button type="button" class="oot-x slp-close" aria-label="Close">\u00d7</button>';
    ov.innerHTML = '<div class="onb-card oot-sheet-card slp-card" role="dialog" aria-modal="true" aria-labelledby="po-title">' +
      '<div style="display:flex;align-items:center;gap:8px"><div class="onb-brand" id="po-title" style="flex:1;margin:0">' + esc(TITLE) + '</div>' + closeBtn + '</div>' +
      '<div class="slp-band">' + esc(bandName()) + '</div>' +
      '<div class="slp-list" role="radiogroup" aria-labelledby="po-title">' + ['own', 'all'].map(function (k) {
        var on = k === v;
        return '<button type="button" role="radio" class="slp-opt" data-v="' + k + '" aria-checked="' + on + '"' + (leader ? '' : ' disabled') + '>' +
          '<span class="slp-mark" aria-hidden="true">\u2713</span><span class="slp-txt"><b>' + esc(LABEL[k]) + '</b><span>' + esc(SUB[k]) + '</span></span></button>';
      }).join('') + '</div>' +
      '<div class="slp-help">' + esc(HELP) + '</div></div>';
    ov.querySelector('.slp-close').onclick = function () { ov.remove(); };
    ov.querySelectorAll('.slp-opt').forEach(function (b) {
      b.onclick = function () {
        var next = b.getAttribute('data-v') === 'all';
        if (!leader || next === state.open || ov.getAttribute('data-saving') === '1') return;
        confirmChange(next).then(function (ok) { if (ok && ov.isConnected) save(ov, next); });
      };
    });
  }
  /** The plain-words confirm before the band's money opens or closes. */
  function confirmChange(next) {
    var ask = next
      ? { title: 'Let bandmates see the band\u2019s money?', message: 'Every musician in ' + bandName() + ' will see each gig\u2019s fee, deposit and payment notes, the whole Pay log and every payout. Subs still see only their own pay. The band gets a short notice.', okLabel: 'Let them see it', cancelLabel: 'Keep it private' }
      : { title: 'Make the band\u2019s money private?', message: 'Each musician will see only their own pay. Gig fees, the Pay log and payouts stay with owners and admins. The band gets a short notice.', okLabel: 'Make it private', cancelLabel: 'Keep it open' };
    ask.destructive = false; ask.icon = false;
    try { return Promise.resolve(call('appConfirm', ask)); } catch (e) { return Promise.resolve(false); }
  }
  function save(ov, next) {
    var s = session();
    ov.setAttribute('data-saving', '1');
    ov.querySelectorAll('.slp-opt').forEach(function (b) { b.setAttribute('aria-checked', String((b.getAttribute('data-v') === 'all') === next)); });
    var write = s && s.setPayOpen ? s.setPayOpen(next) : Promise.reject(Object.assign(new Error('no band'), { code: 'unavailable' }));
    write.then(function () {
      ov.removeAttribute('data-saving'); apply(next, true); notice(next);
      call('toast', next ? 'Saved \u2014 bandmates now see the band\u2019s money.' : 'Saved \u2014 each person now sees only their own pay.', { tone: 'success' });
    }, function (err) {
      ov.removeAttribute('data-saving'); draw(ov);
      try { call('_ootBandWriteFailed', err, 'setting'); } catch (e) {}
    });
  }
  /** The band's short notice: an announcement on everyone's Home for a week. */
  function notice(next) {
    var text = next ? firstName() + ' let bandmates see the band\u2019s money: gig fees, the Pay log and every payout.'
      : firstName() + ' made the band\u2019s money private: each bandmate now sees only their own pay.';
    var d = new Date(); d.setDate(d.getDate() + 7);
    var ends = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    try {
      call('_ootBandWrite', function () {
        return call('_ootBandScopedCollection', 'announcements').add({ text: text, by: String(typeof ME !== 'undefined' ? ME : ''), byName: String((typeof myName !== 'undefined' && myName) || 'Bandleader'), createdAt: Date.now(), dismissedBy: [], active: true, endsOn: ends });
      }, 'announcement').catch(function () {});
    } catch (e) {}
  }
  /** Open the sheet (owners and admins). */
  function open() {
    if (!isLeader()) return;
    var ov = document.getElementById('oot-pay-open');
    if (!ov) { ov = document.createElement('div'); ov.id = 'oot-pay-open'; ov.className = 'oot-sheet-ov'; document.body.appendChild(ov); }
    ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
    draw(ov); ov.style.display = 'flex';
  }
  /** The ⋮ row's sub-line: what it's set to now. */
  function rowSub() { return state.open ? 'Now: bandmates see it all' : 'Now: each person sees their own pay'; }

  // ── In context: under the Pay totals ──────────────────────────────────────────────────────────────────────────
  function payLineHtml() {
    if (!isBandMode()) return '';
    inject();
    var r = role();
    if (r === 'owner' || r === 'admin') return '<span class="pay-vis-t">' + esc(state.open ? 'Bandmates see the band\u2019s money' : 'Bandmates see only their own pay') + '</span> \u00b7 <button type="button" class="pay-vis-change">Change</button>';
    if (r === 'member') return '<span class="pay-vis-t">' + esc(state.open ? 'Your band shares its money: you see every payout. Your bandleader can change this.' : 'Only you and your bandleaders see your pay. Your bandleader can change this.') + '</span>';
    if (r === 'guest') return '<span class="pay-vis-t">Only you and the bandleaders see your pay.</span>';
    return '';
  }

  // ── The owner's one-time Home card (bands that started before the setting) ────────────────────────────────────
  function toldKey() { return 'oot_payopen_told_' + (state.bandId || '') + '_' + String(typeof ME !== 'undefined' ? ME : ''); }
  function told() { try { return localStorage.getItem(toldKey()) === '1'; } catch (e) { return false; } }
  function markTold() { try { localStorage.setItem(toldKey(), '1'); } catch (e) {} }
  function homeNotice() {
    var el = document.getElementById('home-payopen-notice');
    var show = isBandMode() && state.loaded && state.bandId && role() === 'owner' && !told();
    if (!show) { if (el) el.remove(); return; }
    inject();
    if (!el) {
      var before = document.getElementById('home-suggestion-notice'); if (!before) return;
      el = document.createElement('section'); el.id = 'home-payopen-notice'; el.className = 'hpo-card'; el.setAttribute('aria-labelledby', 'hpo-title');
      before.parentNode.insertBefore(el, before);
    }
    var html = '<div class="hpo-title" id="hpo-title"><span aria-hidden="true">$</span>' + esc(TITLE) + '</div>' +
      '<div class="hpo-text">' + esc(state.open
        ? 'Right now every bandmate sees the band\u2019s money: gig fees, the Pay log and every payout. You can make it private, so each person sees only their own pay.'
        : 'Right now each bandmate sees only their own pay. If your band shares everything, you can let every bandmate see the band\u2019s money.') + '</div>' +
      '<div class="hpo-where">Change it any time in ' + esc(WHERE) + '.</div>' +
      '<div class="hpo-acts"><button type="button" class="hpo-change">Choose who sees it</button><button type="button" class="hpo-ok">Got it</button></div>';
    if (el.getAttribute('data-html') !== html) { el.setAttribute('data-html', html); el.innerHTML = html; }
    el.querySelector('.hpo-ok').onclick = function () { markTold(); el.remove(); };
    el.querySelector('.hpo-change').onclick = function () { markTold(); el.remove(); open(); };
  }
  /** Create my band chose already (setup card): no Home card for that band. */
  function toldFor(bandId) { try { localStorage.setItem('oot_payopen_told_' + bandId + '_' + String(typeof ME !== 'undefined' && ME ? ME : (W.OOT_ONB && OOT_ONB.user && OOT_ONB.user.uid) || ''), '1'); } catch (e) {} }

  // ── Create my band: the choice, off by default ────────────────────────────────────────────────────────────────
  function setupHtml() {
    inject();
    return '<div class="onb-po" role="group" aria-labelledby="onb-po-t"><div class="onb-po-t" id="onb-po-t">' + esc(TITLE) + '?</div>' +
      '<p class="onb-po-p">Right now each bandmate sees only their own pay. If your band shares everything, turn on <b>' + esc(LABEL.all) + '</b>.</p>' +
      '<label class="onb-po-row"><input type="checkbox" class="onb-pay-open"><span>' + esc(LABEL.all) + '<small>Gig fees, the Pay log and every payout. Subs still see only their own pay.</small></span></label>' +
      '<p class="onb-po-p onb-po-later">You can change this later in ' + esc(WHERE) + '.</p></div>';
  }
  function setupValue(card) { var c = card && card.querySelector('.onb-pay-open'); return !!(c && c.checked); }

  // ── Styles ────────────────────────────────────────────────────────────────────────────────────────────────────
  var css = [
    // Under the Pay totals: one quiet line; Change is a text button with a 44 px tap area. Dark mode: the same hues, light
    // enough for 4.5:1 on the Pay header's brightest blue (#0e67d1; phone audit PA1). Change is white: the blue
    // behind it reaches #116cd4, where the old #e3f0ff read 4.41:1 (design audit DA1); white reads 5.1:1.
    '#pay-vis{display:flex;align-items:center;flex-wrap:wrap;gap:2px 4px;margin:-2px 0 10px;padding:0 14px;font:400 13px/1.35 "Exo 2",sans-serif;color:#e6eefb;}',
    'body.light #pay-vis{color:#4a5d7e;}',
    '#pay-vis .pay-vis-change{background:none;border:0;padding:0 4px;min-height:44px;margin:-12px 0;color:#fff;font:700 13px "Exo 2",sans-serif;text-decoration:underline;text-underline-offset:3px;cursor:pointer;}',
    'body.light #pay-vis .pay-vis-change{color:#1d5fbf;}',
    // The owner's one-time Home card, in the Home notices' colours.
    '#home-payopen-notice{box-sizing:border-box;width:100%;margin:0 0 8px;padding:12px;border:1px solid #637baa;border-radius:12px;background:#172d53;color:#fff;font:400 14px/1.4 "Exo 2",sans-serif;}',
    'body.light #home-payopen-notice{background:#eaf1ff;color:#19345d;}',
    '#home-payopen-notice .hpo-title{display:flex;align-items:center;gap:8px;font-weight:700;font-size:15px;}',
    '#home-payopen-notice .hpo-title span{width:24px;height:24px;border-radius:7px;background:rgba(245,197,24,.16);color:#f5c518;display:inline-flex;align-items:center;justify-content:center;font:700 14px "Russo One",sans-serif;}',
    'body.light #home-payopen-notice .hpo-title span{color:#8a6100;background:#fff3c4;}',
    '#home-payopen-notice .hpo-text{margin-top:6px;}',
    '#home-payopen-notice .hpo-where{margin-top:6px;font-size:13px;color:#c3d3ec;}',
    'body.light #home-payopen-notice .hpo-where{color:#4a5d7e;}',
    '#home-payopen-notice .hpo-acts{display:flex;gap:8px;margin-top:10px;}',
    '#home-payopen-notice .hpo-acts button{flex:1;min-height:44px;border-radius:12px;font:700 14px "Exo 2",sans-serif;cursor:pointer;}',
    '#home-payopen-notice .hpo-change{background:#f5c518;border:0;color:#0d2050;}',
    '#home-payopen-notice .hpo-ok{background:transparent;border:1px solid rgba(169,201,242,.6);color:#fff;}',
    'body.light #home-payopen-notice .hpo-ok{background:#fff;border-color:#7b93b8;color:#19345d;}',
    // Create my band: the choice.
    '.onb-po{margin:14px 0 4px;padding:12px;border:1px solid rgba(169,201,242,.3);border-radius:12px;background:rgba(10,22,40,.25);}',
    'body.light .onb-po{background:#f3f7fd;border-color:#c3d4ec;}',
    '.onb-po .onb-po-t{font:700 15px "Exo 2",sans-serif;color:inherit;}',
    '.onb-po .onb-po-p{margin:6px 0 0;font-size:13px;line-height:1.4;opacity:.9;}',
    '.onb-po .onb-po-row{display:flex;align-items:flex-start;gap:10px;margin:10px 0 0;font:600 15px/1.35 "Exo 2",sans-serif;cursor:pointer;}',
    '.onb-po .onb-po-row input{width:22px;height:22px;flex:0 0 auto;margin:1px 0 0;accent-color:#f5c518;}',
    '.onb-po .onb-po-row small{display:block;margin-top:2px;font-weight:400;font-size:13px;opacity:.85;}'
  ].join('\n');
  function inject() {
    if (document.getElementById('oot-po-style')) return;
    var st = document.createElement('style'); st.id = 'oot-po-style'; st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }

  W.OOT_PAY_OPEN = {
    TITLE: TITLE, LABEL: LABEL, SUB: SUB, HELP: HELP, WHERE: WHERE,
    isOpen: isOpen, loaded: loaded, openToMe: openToMe, listen: listen, apply: apply, open: open, rowSub: rowSub,
    confirmChange: confirmChange, payLineHtml: payLineHtml, homeNotice: homeNotice, toldFor: toldFor,
    setupHtml: setupHtml, setupValue: setupValue
  };
})(typeof self !== 'undefined' ? self : this);
