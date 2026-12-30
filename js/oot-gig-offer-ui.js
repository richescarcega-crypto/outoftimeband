/**
 * GIG-OFFER screens (request 426). The data and rules are js/oot-gig-offer.js; this file draws them, in the rehearsal
 * proposal's own sheet (#reh-sheet, js/oot-app.js _ootRehSheet), so offers look and behave like proposals:
 *
 *   Leader   Calendar + → Gig offer (the day picked), or Calendar ⋮ → Gig offer: venue, address, date (up to three
 *            options), load-in / sound check / set time, "answer by", the offered fee (leaders only) and notes.
 *            Post to the band. Then the offer's sheet: who's In, Maybe, Out and who hasn't answered, busy bandmates per
 *            date, the next automatic reminder, Nudge, Book it (the one solid button) and Decline; the round red
 *            trash can in the sheet's header deletes it (any status; DELETE-CONSISTENCY).
 *   Member   Home: "Gig offer — are you in?" with In · Maybe · Out (one date), or Answer for each date (two or three).
 *            Calendar: a dashed "?" marker on the date (never a gig's marker); tapping the day shows the offer.
 *            A musician sends an offer too (GIG-OFFER-ANY-MEMBER, Dec 25: "Any band member can send a gig proposal or
 *            gig offer."): the same form without the fee; afterwards their Home follows who's in, and they may delete
 *            it; Book it, Decline and Nudge stay with the leaders. A guest sends none.
 *   Everyone A banner while the app is open when an offer arrives, a reminder arrives, or the leader declines. Home
 *            shows only offers still asking the band: a declined, booked, expired or deleted one leaves Home at once
 *            (DECLINE-SEEN, Dec 25: a "passed" card that waited for OK read as the offer still being there).
 *   Phones   A phone alert when an offer is sent and for each reminder (GIG-OFFER-PUSH: staging/push-worker kinds
 *            'offer-posted' and 'reminder'); Decline and Delete send none.
 *
 * GOF-CARD-TAP (Dec 27, following the bandleader's REH-CARD-TAP request for the rehearsal vote card under it): Home's
 * gig offer card opens the offer (its sheet: who's in, Book it · Decline and the trash can for leaders, Answer In, Maybe
 * or Out for a bandmate) wherever it is tapped: the title, the date line, the names. A › in the card's top line says so
 * (a real button, for keyboards and screen readers) and the card lightens a little while pressed. The leader's "See
 * who's in ›" row opened the same sheet, so it is gone: one way in, as on the rehearsal card. In · Maybe · Out and
 * Answer for each date keep their own jobs (their taps never also open the offer).
 *
 * After Decline or Delete the page itself changes where the leader is looking (DECLINE-FEEDBACK, Dec 25): Decline
 * redraws the offer as Declined with a green "Gig offer declined · your band sees it in Gig offers" line where its buttons were;
 * Delete closes the sheet. A bandmate whose sheet shows an offer that was deleted sees it close, with a short note.
 *
 * Book it opens the normal New gig form, filled in from the offer (OOT_ASSIST 'gig'), so its own Add gig sends the
 * usual New gig alert; once that gig is saved on one of the offer's dates the offer closes (Booked). The assistant's
 * "Gig offer" opens this form, filled in (OOT_ASSIST 'gigOffer'); nothing is sent before Post to the band.
 */
(function (W) {
  'use strict';
  if (!W || !W.document) return;
  var doc = W.document;
  var GO = function () { return W.OOT_GIG_OFFER; };
  function call(name) { var f = W[name]; if (typeof f !== 'function') return undefined; return f.apply(null, [].slice.call(arguments, 1)); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(t, tone) { try { call('toast', t, { tone: tone || 'info' }); } catch (e) {} }
  function members() { return Array.isArray(W.members) ? W.members : []; }
  function me() { return String(W.ME == null ? '' : W.ME); }
  function name(id) { try { return call('_ootRehName', id) || String(id); } catch (e) { return String(id); } }
  function names(ids) { try { return call('_ootRehNames', ids) || ''; } catch (e) { return (ids || []).join(', '); } }
  function first(id) { return String(name(id)).split(' ')[0]; }
  function when(ms) { try { return call('_ootRehWhen', ms) || ''; } catch (e) { return ''; } }
  function voters() { return GO().voterIds(members()); }
  function leader() { try { return !!call('_ootIsBandAdmin'); } catch (e) { return false; } }
  /** GIG-OFFER-ANY-MEMBER (Rich, Dec 25: "Any band member can send a gig proposal or gig offer."): owners, admins and
   *  musicians send offers; a guest (a sub) doesn't. Booking and declining stay with the leaders. */
  function canSend() { if (leader()) return true; try { return call('_ootMyBandRole') === 'member'; } catch (e) { return false; } }
  var DENY = 'Only bandmates can send gig offers (a guest can\u2019t).';
  /** Who books this offer, for the words: its sender if they're an owner or admin now, else "the bandleader". */
  function booker(o) {
    var by = String((o && o.createdBy) || ''), m = members().filter(function (x) { return String(x.id) === by; })[0];
    return m && (m.role === 'owner' || m.role === 'admin') ? first(by) : 'the bandleader';
  }
  /** I sent this offer (a musician following their own offer; leaders follow every offer). */
  function sentByMe(o) { return !!o && !!me() && String(o.createdBy) === me(); }
  function bandOn() { try { return !!call('_ootIsBandMode'); } catch (e) { return false; } }
  function prettyTime(t) { var R = W.OOT_REHEARSAL; return t && R ? R.prettyTime(t) : ''; }
  function time24(t) { var A = W.OOT_ASSIST; return t ? (A && A.time24 ? A.time24(t) : '') : ''; }
  var C = { 'in': '#06d6a0', maybe: '#f5c518', out: '#8aa8d6', none: '#8aa8d6' };   // red only for Decline (and danger)
  var MARK = { 'in': '✓', maybe: '?', out: '–' };

  // ── Look: the proposal sheet's, plus what an offer adds (13 px and up everywhere) ──
  var X = ':root' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (n) { return ':not(#_' + n + ')'; }).join('') + ' ';
  var css = [
    '#home-gigoffer{box-sizing:border-box;width:100%;margin:0 0 8px;padding:10px 12px;border-radius:12px;border:1px solid rgba(245,197,24,.55);border-left:3px solid #f5c518;background:linear-gradient(135deg,rgba(245,197,24,.14),rgba(6,14,28,.92));color:#fff;font:500 14px/1.35 "Exo 2",sans-serif;flex-shrink:0;}',
    '#home-gigoffer[hidden]{display:none!important;}',
    '#home-gigoffer .gof-k{display:flex;justify-content:space-between;align-items:center;gap:8px;font:400 13px/1.2 "Russo One",sans-serif;letter-spacing:.6px;color:#f5c518;}',
    '#home-gigoffer{cursor:pointer;-webkit-tap-highlight-color:transparent;transition:filter .12s;}',
    '#home-gigoffer:active:not(:has(button:active)){filter:brightness(1.18);}',
    '#home-gigoffer .gof-k>span:first-child{flex:1;min-width:0;}',
    '#home-gigoffer .gof-go{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;margin:-6px -6px -6px -2px;padding:0;border:0;border-radius:50%;background:none;color:inherit;font:400 24px/1 "Exo 2",sans-serif;cursor:pointer;}',
    '#home-gigoffer .gof-go::before{content:"\\203A";}',
    '#home-gigoffer .gof-what{margin-top:4px;font-weight:700;font-size:15px;color:#fff;}',
    '#home-gigoffer .gof-sub{margin-top:2px;font-size:13px;color:#c5cee0;}',
    '#home-gigoffer .gof-rem{margin-top:3px;font-size:13px;color:#f5c518;}',
    '#home-gigoffer .gof-btns{display:flex;gap:8px;margin-top:9px;}',
    '#home-gigoffer .gof-btns button{flex:1;min-height:44px;border-radius:12px;background:transparent;font:600 15px/1 "Exo 2",sans-serif;cursor:pointer;touch-action:manipulation;}',
    '#home-gigoffer .gof-open{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;margin-top:9px;min-height:44px;padding:0 12px;border-radius:12px;border:1px solid rgba(245,197,24,.6);background:rgba(245,197,24,.08);color:#ffe08a;font:600 14px/1.2 "Exo 2",sans-serif;cursor:pointer;}',
    'body.light #home-gigoffer{background:#fff8e1;color:#1a2a4a;border-color:#c99a00;}',
    'body.light #home-gigoffer .gof-k,body.light #home-gigoffer .gof-rem{color:#7a5600;}',
    'body.light #home-gigoffer .gof-what{color:#1a2a4a;}',
    'body.light #home-gigoffer .gof-sub{color:#4a5a78;}',
    'body.light #home-gigoffer .gof-open{color:#6b4c00;background:#fff3c4;border-color:#c99a00;}',
    'body.light #home-gigoffer:active:not(:has(button:active)){filter:brightness(.95);}',
    // Light: the answer colours darkened enough to read on cream (In green, Maybe gold, Out slate).
    'body.light #home-gigoffer .gof-ans[data-answer="in"],body.light #reh-sheet .gof-pick[data-answer="in"][aria-pressed="false"]{color:#047a5a!important;border-color:#06a57c!important;}',
    'body.light #home-gigoffer .gof-ans[data-answer="maybe"],body.light #reh-sheet .gof-pick[data-answer="maybe"][aria-pressed="false"]{color:#7a5600!important;border-color:#c99a00!important;}',
    'body.light #home-gigoffer .gof-ans[data-answer="out"],body.light #reh-sheet .gof-pick[data-answer="out"][aria-pressed="false"]{color:#3a4f75!important;border-color:#6f86ad!important;}',
    // The tentative Calendar marker: a dashed ring with "?", in the gig gold, never the gig's own icon.
    '.gof-pip{position:relative;display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;border:1.5px dashed #f5c518;border-radius:50%;color:#f5c518;font:700 10px/1 "Exo 2",sans-serif;box-sizing:border-box;cursor:pointer;opacity:.95;}',
    'body.light .gof-pip{border-color:#a67c00;color:#a67c00;}',
    '.gof-daynote{display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;text-align:left;padding:9px 12px;margin-bottom:6px;border-radius:8px;border:1px dashed rgba(245,197,24,.7);background:rgba(245,197,24,.07);color:#fff;cursor:pointer;font:500 14px/1.3 "Exo 2",sans-serif;}',
    '.gof-daynote b{display:block;font:400 13px/1.2 "Russo One",sans-serif;letter-spacing:.6px;color:#f5c518;}',
    'body.light .gof-daynote{background:#fffbea;color:#1a2a4a;border-color:#c99a00;}',
    'body.light .gof-daynote b{color:#7a5600;}',
    // In the proposal sheet: the offer card and form keep the proposal's look; only sizes are raised to 13 px.
    X + '#reh-sheet .gof-card *{font-size:max(13px,1em);}',
    X + '#reh-sheet .gof-form .oot-form-label,' + X + '#reh-sheet .gof-decline-ask .oot-form-label{font-size:13px !important;}',
    X + '#reh-sheet .gof-card .gof-title{font-family:"Russo One",sans-serif;font-size:16px;color:#f5c518;}',
    // The offer card stays dark in light mode (its inline colours are for a dark card), so its gold and fee lines keep
    // their dark-mode colours there too.
    X + 'body.light #reh-sheet .gof-card .gof-title{color:#f5c518 !important;-webkit-text-fill-color:#f5c518 !important;}',
    X + 'body.light #reh-sheet .gof-card .gof-fee{color:#ffe08a !important;-webkit-text-fill-color:#ffe08a !important;}',
    X + '#reh-sheet .gof-note-line{font-size:13px;line-height:1.4;}',
    X + '#reh-sheet .gof-fee{color:#ffe08a;font-size:13px;border:1px dashed rgba(245,197,24,.55);border-radius:10px;padding:6px 9px;margin-top:8px;}',
    X + '#reh-sheet .gof-help{font-size:13px;line-height:1.4;margin:0 0 10px;color:#c5cee0;}',
    X + 'body.light #reh-sheet .gof-help{color:#4a5a78;}',
    // GIGOFFER-SHEET-ACTIONS (DELETE-CENTRED, Dec 26): a centred pair of equal buttons (js/oot-close.js .oot-acts):
    // Book it solid green, Decline solid grey (red is only for delete); the help line centred; the can centred below.
    X + '#reh-sheet button.gof-book{cursor:pointer;background:#06d6a0 !important;border:1px solid #06d6a0 !important;color:#061018 !important;-webkit-text-fill-color:#061018 !important;}',
    X + '#reh-sheet .gof-acts{display:flex;gap:8px;margin-top:8px;}',
    X + '#reh-sheet .gof-acts button{flex:1;min-height:44px;border-radius:12px;font:600 15px/1 "Exo 2",sans-serif;cursor:pointer;}',
    X + '#reh-sheet .gof-tip{text-align:center;font-size:13px;}',
    X + '#reh-sheet .gof-mine{display:flex;align-items:center;justify-content:space-between;gap:8px;}',
    // In "Decline this gig offer?" Decline offer is the decision, so it keeps the full red edge.
    X + '#reh-sheet button.gof-decline-ok{border:1.5px solid #ff4757 !important;color:#ff4757 !important;-webkit-text-fill-color:#ff4757 !important;}',
    X + 'body.light #reh-sheet button.gof-decline-ok{border-color:#c8102e !important;color:#c8102e !important;-webkit-text-fill-color:#c8102e !important;}',
    X + '#reh-sheet .gof-tip{margin:8px 2px 0;}',
    X + '#reh-sheet .reh-answer{font-size:15px !important;}',
    // DECLINE-FEEDBACK: what just happened, where the buttons were (green, like the app's success notes).
    X + '#reh-sheet .gof-done{display:flex;align-items:center;gap:8px;margin-top:12px;padding:10px 12px;border-radius:12px;border:1px solid #06d6a0;background:rgba(6,214,160,.12);color:#8ff5d6;font:600 15px/1.3 "Exo 2",sans-serif;}',
    X + 'body.light #reh-sheet .gof-done{color:#047a5a;background:#e6fbf4;border-color:#06a57c;}',
    X + '#reh-sheet .gof-decline-note{display:block;width:100%;box-sizing:border-box;min-height:64px;margin-top:4px;}',
    // SEND-TO-BAND-LABEL (Dec 26): under Post to the band, what it does, in the form's help line's colour.
    X + '#reh-sheet .gof-send-help{font-size:13px;line-height:1.4;margin:8px 2px 0;color:#c5cee0;text-align:center;}',
    X + 'body.light #reh-sheet .gof-send-help{color:#4a5a78;}',
    // GOF-PLACEHOLDER-LOOKS-FILLED (Dec 26): an empty field's example ("e.g. Elks Lodge") was as bright as a value, so an
    // empty Venue read as filled with "Elks Lodge". In this form an example is dimmer and slanted, unlike any value.
    X + '#reh-sheet .gof-form .fi2::placeholder{color:rgba(216,228,248,.5) !important;-webkit-text-fill-color:rgba(216,228,248,.5) !important;font-style:italic;opacity:1 !important;}',
    X + 'body.light #reh-sheet .gof-form .fi2::placeholder{color:#8792a6 !important;-webkit-text-fill-color:#8792a6 !important;}'
  ].join('\n');
  function inject() {
    if (doc.getElementById('oot-gof-style')) return;
    var st = doc.createElement('style'); st.id = 'oot-gof-style'; st.textContent = css;
    (doc.head || doc.documentElement).appendChild(st);
  }

  // ── Store and listeners ──
  var store = null, gen = 0, known = null, statusSeen = {}, seenRem = null, sweepTimer = null, hooks = false, pending = null, sig = '';
  var deleting = {}, flash = null;   // offers this phone is deleting (no "was deleted" note for them); the line after Decline
  // What this phone just did, shown at once while the band's copy catches up (a transaction's change reaches the
  // listener a moment after it commits): { id: 'gone' } after Delete, { id: { status: 'declined', … } } after Decline.
  var overlay = {};
  function bandKey() { return store ? store.bandId() : ''; }
  function loadSeen(k) { try { return JSON.parse(W.localStorage.getItem(k + bandKey()) || '{}') || {}; } catch (e) { return {}; } }
  function saveSeen(k, v) { try { W.localStorage.setItem(k + bandKey(), JSON.stringify(v)); } catch (e) {} }
  function list() {
    if (!store || store.status() !== 'ready') return [];
    return store.list().filter(function (o) { return overlay[o.id] !== 'gone'; }).map(function (o) {
      var x = overlay[o.id];
      return x && typeof x === 'object' && o.status === 'open' ? Object.assign({}, o, x) : o;
    });
  }
  function get(id) { return list().filter(function (o) { return String(o.id) === String(id); })[0] || null; }
  function live(o) { return GO().isLive(o, Date.now()); }
  function owesMe(o) { return live(o) && voters().indexOf(me()) >= 0 && !GO().hasAnswered(o, me()); }

  function reset() {
    gen++;
    if (store) { try { store.dispose(); } catch (e) {} }
    store = null; known = null; statusSeen = {}; seenRem = null; pending = null; sig = ''; deleting = {}; flash = null; overlay = {};
    var h = doc.getElementById('home-gigoffer'); if (h) h.remove();
  }
  function listen() {
    reset(); rosterRetry = 0;
    if (!bandOn() || !GO() || !W.firebase) return;
    inject();
    var g = gen;
    store = GO().createStore({ getSession: function () { return call('_ootSetlistStore').ready; }, FieldValue: W.firebase.firestore.FieldValue });
    var un = store.listen(function () { if (g === gen) apply(); });
    try { W._ootBandListenerUnsubs.push(function () { un(); }); } catch (e) {}
    store.ready.then(function () { if (g !== gen) return; seenRem = loadSeen('oot_gof_seen_'); setTimeout(function () { if (g === gen) sweepNow(); }, 3000); }, function () {});
    ensureSweep();
  }
  function apply() {
    if (!store) return;
    var rows = list();
    if (store.status() === 'ready') {
      if (known && members().length) {
        rows.forEach(function (o) {
          var was = statusSeen[o.id];
          if (!known[o.id] && live(o) && String(o.createdBy) !== me()) banner({ title: first(o.createdBy) + ' sent a gig offer', message: GO().headline(o) + ' — are you in?', onTap: function () { openOffer(o.id); } });
          if (was === 'open' && o.status === 'declined' && String(o.declinedBy) !== me()) { var t = GO().declineText(o); banner({ title: t.title, message: t.message, onTap: function () { call('_gotoTab', 'home'); } }); }
        });
      }
      known = {}; rows.forEach(function (o) { known[o.id] = true; statusSeen[o.id] = o.status; });
    }
    deliverReminders();
    if (store.status() === 'ready') goneOffers();
    renderHome();
    var s = rows.filter(live).map(function (o) { return o.id + ':' + (o.dates || []).join(','); }).join('|');
    if (s !== sig) { sig = s; try { var cal = doc.getElementById('sc-cal'); if (cal && cal.classList.contains('on')) call('rCal'); } catch (e) {} }
    refreshSheet();
  }
  /** GIG-OFFER-DELETE: a sheet or Calendar day still showing an offer that was deleted (or closed) catches up. */
  function goneOffers() {
    var box = doc.querySelector('#reh-sheet .reh-sheet-box[data-gof-offer]');
    if (box) {
      var bid = box.getAttribute('data-gof-offer');
      if (!get(bid)) {
        if (flash && flash.id === bid) flash = null;
        call('_ootRehCloseSheet');
        if (!deleting[bid]) toast('This gig offer was deleted.', 'info');
      }
    }
    Array.prototype.forEach.call(doc.querySelectorAll('.gof-daynote[data-offer]'), function (b) {
      var o = get(b.getAttribute('data-offer'));
      if (!o || !live(o)) b.remove();
    });
  }
  /** Marks a sheet as showing offer id (goneOffers closes it if the offer is deleted). */
  function tag(box, id) { if (box && box.setAttribute) box.setAttribute('data-gof-offer', String(id)); return box; }
  function banner(o) {
    try { if (call('_ootNotifAllows', 'direct') === false) return; } catch (e) {}
    try { call('showAppBanner', Object.assign({ icon: '🎸' }, o)); } catch (e) {}
  }
  function deliverReminders() {
    if (!store || !seenRem || !members().length || store.status() !== 'ready') return;
    var changed = false;
    store.reminders().forEach(function (r) {
      if (seenRem[r.id]) return;
      seenRem[r.id] = Date.now(); changed = true;
      var o = get(r.offerId);
      if (!o || !owesMe(o)) return;
      banner({ icon: '🔔', title: 'Reminder: ' + (r.title || 'Gig offer: are you in?'), message: r.note ? '“' + r.note + '” — ' + name(r.createdBy) : (r.message || GO().headline(o)), onTap: function () { openOffer(o.id); } });
    });
    if (changed) saveSeen('oot_gof_seen_', seenRem);
  }
  var rosterRetry = 0;
  function sweepNow() {
    if (store && (store.status() === 'loading' || (store.status() === 'ready' && !members().length)) && rosterRetry < 20) {
      // The offers or the roster aren't in yet (a slow start): try again shortly rather than wait half an hour for the
      // next sweep.
      rosterRetry++; var g = gen; setTimeout(function () { if (g === gen) sweepNow(); }, 1500);
      return Promise.resolve([]);
    }
    if (!store || store.status() !== 'ready' || !members().length) return Promise.resolve([]);
    rosterRetry = 0;
    var n = {}; members().forEach(function (m) { n[m.id] = m.name; });
    return store.sweep(voters(), n).then(function (all) {
      // GIG-OFFER-PUSH: each automatic reminder this phone wrote also reaches its one recipient's phone.
      var sent = [];
      (all || []).forEach(function (j) { (j.results || []).forEach(function (r) { if (r.sent) sent.push(r); }); });
      if (sent.length) pushReminders(sent);
      return all;
    }).catch(function () { return []; });
  }
  /** Phone alerts for reminders this phone just wrote ([{ memberId, sent, notificationId }]); never throws. */
  function pushReminders(results) {
    try { return Promise.resolve(call('_ootPushReminders', results)).catch(function () { return null; }); } catch (e) { return Promise.resolve(null); }
  }
  function ensureSweep() {
    if (!sweepTimer) sweepTimer = setInterval(sweepNow, GO().SWEEP_EVERY_MS);
    if (hooks) return; hooks = true;
    try { doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'visible') setTimeout(sweepNow, 1100); }); } catch (e) {}
    try { W.addEventListener('online', function () { setTimeout(sweepNow, 1800); }); } catch (e) {}
  }

  // ── Home ──
  function homeHost() {
    var home = doc.getElementById('sc-home'); if (!home) return null;
    var el = doc.getElementById('home-gigoffer');
    if (!el) {
      el = doc.createElement('div'); el.id = 'home-gigoffer'; el.setAttribute('role', 'group'); el.hidden = true;
      var before = doc.getElementById('home-suggestion-notice') || doc.getElementById('next-gig-countdown');
      if (before && before.parentNode === home) home.insertBefore(el, before); else home.appendChild(el);
    }
    return el;
  }
  var rosterWait = null;
  /** GOF-CARD-TAP: the › in the card's top line (drawn by CSS, so the card's words stay its words). */
  function go(o) { return '<button type="button" class="gof-go" aria-label="Open gig offer: ' + esc(GO().headline(o)) + '"></button>'; }
  /** The card's title. In a tablet's narrow column (TABLET-APP) the date and the time each stay in one piece. */
  function what(o) {
    var t = GO().headline(o); if (!W._ootTab || !W._ootTab()) return esc(t);
    // Each piece carries its dot in front, in the 14 px the outer box cuts off: a piece that starts a line shows none.
    return '<span class="gof-parts"><span>' + t.split(' · ').map(function (x, i) { return '<span class="gof-part">' + (i ? '<i> · </i>' : '') + esc(x) + '</span>'; }).join('') + '</span></span>';
  }
  function renderHome() {
    var el = homeHost(); if (!el) return;
    // Who owes an answer needs the roster: until it has loaded, wait (never "0 of 0 answered").
    if (!voters().length) { el.hidden = true; if (!rosterWait) rosterWait = setTimeout(function () { rosterWait = null; if (store) apply(); }, 700); return; }
    var rows = list(), html = '', mode = '';
    var mine = rows.filter(owesMe)[0];
    // Only offers still asking the band (open, a date ahead): declined, booked, expired and deleted ones leave Home.
    var lead = rows.filter(function (o) { return live(o) && !owesMe(o) && (leader() || sentByMe(o)); })[0] || null;   // GIG-OFFER-ANY-MEMBER: and its musician sender
    if (mine) {
      mode = 'answer:' + mine.id;
      var rem = (store.reminders() || []).filter(function (r) { return String(r.offerId) === String(mine.id); });
      html = '<div class="gof-k"><span>Gig offer — are you in?</span>' + go(mine) + '</div><div class="gof-what">' + what(mine) + '</div>' +
        '<div class="gof-sub">From ' + esc(first(mine.createdBy)) + (mine.answerBy ? (GO().answerByPassed(mine, Date.now()) ? ' · answers were due ' : ' · answer by ') + esc(GO().prettyDate(mine.answerBy)) : '') + ' · not booked yet</div>' +
        (rem.length ? '<div class="gof-rem">🔔 Reminder received ' + esc(when(rem[rem.length - 1].createdAt)) + '</div>' : '') +
        ((mine.options || []).length === 1
          ? '<div class="gof-btns">' + GO().ANSWERS.map(function (a) { return '<button type="button" class="gof-ans" data-answer="' + a + '" style="border:1.5px solid ' + C[a] + ';color:' + C[a] + '">' + GO().LABEL[a] + '</button>'; }).join('') + '</div>'
          : '<button type="button" class="gof-open">Answer for each date <span aria-hidden="true">›</span></button>');
    } else if (lead) {
      mode = 'lead:' + lead.id;
      var s = GO().summarize(lead, members());
      html = '<div class="gof-k"><span>Gig offer · ' + esc(s.countText) + '</span>' + go(lead) + '</div><div class="gof-what">' + what(lead) + '</div>' +
        '<div class="gof-sub">' + esc(s.owed.length ? 'Still to answer: ' + names(s.owed) : leader() ? 'Everyone has answered: book it or decline.' : 'Everyone has answered. The bandleader books it or declines.') + '</div>';
    }
    if (el.getAttribute('data-html') !== html) {
      el.innerHTML = html; el.setAttribute('data-html', html);
      el.setAttribute('data-mode', mode.split(':')[0]); el.setAttribute('data-offer', mode.split(':')[1] || '');
      el.setAttribute('aria-label', mode.indexOf('answer') === 0 ? 'Gig offer, are you in?' : 'Gig offer answers');
      Array.prototype.forEach.call(el.querySelectorAll('.gof-ans'), function (b) {
        b.onclick = function (e) { e.stopPropagation(); answerAll(mine.id, b.getAttribute('data-answer'), b); };
      });
      var op = el.querySelector('.gof-open');
      if (op) op.onclick = function (e) { e.stopPropagation(); openAnswer(mine.id); };   // Answer for each date
      var gb = el.querySelector('.gof-go');
      if (gb) gb.onclick = function (e) { e.stopPropagation(); openOffer(el.getAttribute('data-offer')); };
    }
    // GOF-CARD-TAP: anywhere else on the card (the title, the date, the names) opens the same offer; the card's own
    // buttons stop their taps, so an answer never also opens it.
    el.onclick = function (e) { if (e.target && e.target.closest && e.target.closest('button')) return; var id = el.getAttribute('data-offer'); if (id) openOffer(id); };
    el.hidden = !mode;
  }
  /** ALL-BANDS-CAL: an In that crosses another of my dates asks first. The offer's own times are one set for every date. */
  function mineFree(o, dates) {
    var U = W.OOT_ALL_BANDS_UI; if (!U || !o || !dates.length) return Promise.resolve(true);
    return U.check(dates.map(function (d) { return { kind: 'gig', date: d, start: o.loadin || o.sc || o.settime || '' }; }), { ok: 'Answer In anyway' });
  }
  function answerAll(id, a, btn) {
    if (btn) btn.disabled = true;
    var o = get(id);
    mineFree(o, a === 'in' ? ((o && o.options) || []).map(function (x) { return x.date; }) : []).then(function (yes) { if (yes) answerAllNow(id, a, btn); else if (btn) btn.disabled = false; });
  }
  function answerAllNow(id, a, btn) {
    store.answer(id, a, voters()).then(function () {
      toast('Answer sent: ' + GO().LABEL[a] + '. It isn’t booked until ' + booker(get(id)) + ' books it.', 'success');
    }, function (err) { if (btn) btn.disabled = false; fail('Answer not sent', err); });
  }
  function fail(prefix, err) {
    try { console.warn('[gig offer]', prefix, err); } catch (e) {}
    var code = err && (err.code || (err.cause && err.cause.code));
    toast(prefix + ' — ' + (code === 'permission-denied' && !(err && /bandleader|bandmates/.test(err.message)) ? 'You don\u2019t have permission to do that.' : code === 'unavailable' ? 'No connection. Check your signal and try again.' : (err && err.message) || 'Something went wrong.'), 'error');
  }

  // ── Calendar: the tentative marker and the day's note ──
  function onDate(ds) { return list().filter(function (o) { return live(o) && (o.dates || []).indexOf(ds) >= 0; }); }
  function pip(ds) {
    var on = onDate(ds); if (!on.length) return '';
    return '<div class="gof-pipwrap" style="position:relative;display:inline-flex;align-items:center;justify-content:center;"><span class="gof-pip" role="img" aria-label="Gig offer, not booked" title="Gig offer · not booked yet" data-offer="' + esc(on[0].id) + '" onclick="event.stopPropagation();OOT_GIG_OFFER_UI.openOffer(\'' + esc(on[0].id) + '\')">?</span></div>';
  }
  function dayNote(host, ds) {
    onDate(ds).forEach(function (o) {
      var b = doc.createElement('button'); b.type = 'button'; b.className = 'gof-daynote'; b.setAttribute('data-offer', o.id);
      var mineOwed = owesMe(o);
      b.innerHTML = '<span aria-hidden="true" class="gof-pip" style="flex:0 0 auto;width:22px;height:22px;font-size:13px;">?</span><span style="flex:1;min-width:0;"><b>Gig offer · not booked yet</b>' + esc(GO().placeOf(o)) + (o.settime ? ' · Set ' + esc(o.settime) : '') + '<br><span style="font-size:13px;color:inherit;opacity:.85;">' + (mineOwed ? 'Tap to answer In, Maybe or Out' : 'Tap to see who’s in') + '</span></span><span aria-hidden="true" style="font-size:18px;">›</span>';
      b.onclick = function (e) { e.stopPropagation(); try { call('clM', 'evm'); } catch (x) {} if (mineOwed) openAnswer(o.id); else openOffer(o.id); };
      host.appendChild(b);
    });
  }

  // ── The form (any bandmate but a guest: GIG-OFFER-ANY-MEMBER) ──
  var draft = null;
  function blankDraft(p) {
    p = p || {};
    var d0 = new Date(); d0.setDate(d0.getDate() + 14);
    var dates = (Array.isArray(p.dates) && p.dates.length ? p.dates : [p.date || call('_ootLocalDateKey', d0)]).slice(0, 3);
    return { venue: p.venue || '', street: p.street || '', city: p.city || '', dates: dates.map(function (d) { return String(d || ''); }),
      loadin: time24(p.loadin), sc: time24(p.sc), settime: time24(p.settime), answerBy: p.answerBy || '', fee: '', notes: p.notes || '', title: p.title || '' };
  }
  function openForm(opts) {
    opts = opts || {};
    if (!canSend()) { toast(DENY, 'error'); return; }
    if (!store) listen();
    inject();
    draft = blankDraft({ date: opts.date });
    render();
    // Closing (×, the phone's Back, a tap outside) asks first once something is typed, or the Assistant filled it.
    var d0 = draft, w = W._ootSaveWatch ? W._ootSaveWatch(doc.getElementById('reh-sheet'), {
      snap: function () { return JSON.stringify(draft); },
      alive: function () { return draft === d0 && !!doc.querySelector('#reh-sheet .gof-form'); } }) : null;
    if (w) w.message = function () { return 'You haven\u2019t posted this gig offer yet.'; };
    if (opts.prefill && W.OOT_ASSIST) fillPrefill(opts.prefill);
  }
  function render() {
    var f = draft;
    call('_ootRehSheet', 'Gig offer', function (box) {
      box.classList.add('gof-form');
      var help = doc.createElement('div'); help.className = 'gof-help';
      help.textContent = 'A venue offered a date? Ask the band first. Each bandmate answers In, Maybe or Out; nothing is booked until ' + (leader() ? 'you tap Book it.' : 'the bandleader books it.');
      box.appendChild(help);
      function field(label, key, opt) {
        opt = opt || {};
        var w = doc.createElement('label'); w.className = 'oot-form-label';
        w.style.cssText = 'display:block;font-size:13px;color:#aab;font-family:Russo One,sans-serif;letter-spacing:.5px;margin-bottom:8px;';
        w.textContent = label;
        if (opt.optional) {   // the Assistant's grey "optional" tag (ASSIST-FIELDS-C), on the form itself
          var tag = W.OOT_ASSIST && W.OOT_ASSIST.optionalTag ? W.OOT_ASSIST.optionalTag() : null;
          if (tag) w.appendChild(tag); else w.textContent = label + ' (optional)';
        }
        var i = doc.createElement(opt.area ? 'textarea' : 'input');
        if (!opt.area) i.type = opt.type || 'text';
        i.className = 'fi2 gof-f-' + key; i.value = f[key] || ''; i.placeholder = opt.ph || '';
        if (opt.mode) i.inputMode = opt.mode;
        i.style.cssText = 'display:block;width:100%;margin-top:3px;';
        i.oninput = function () { f[key] = i.value; };
        i.onchange = function () { f[key] = i.value; };
        w.appendChild(i); box.appendChild(w);
        return i;
      }
      field('Venue', 'venue', { ph: 'e.g. Elks Lodge' });
      field('Street address', 'street', { ph: 'Optional' });
      field('City', 'city', { ph: 'Optional' });
      var dl = doc.createElement('div'); dl.className = 'oot-form-label';
      dl.style.cssText = 'font-size:13px;color:#aab;font-family:Russo One,sans-serif;letter-spacing:.5px;margin:4px 0 6px;';
      dl.textContent = f.dates.length > 1 ? 'Dates the venue offered' : 'Date';
      box.appendChild(dl);
      f.dates.forEach(function (d, idx) {
        var row = doc.createElement('div'); row.className = 'reh-date-row gof-date-row';
        row.style.cssText = 'display:flex;gap:6px;align-items:center;margin-bottom:6px;';
        var i = doc.createElement('input'); i.type = 'date'; i.className = 'fi2 gof-date'; i.value = d; i.setAttribute('aria-label', 'Date ' + (idx + 1));
        i.style.cssText = 'flex:1;min-width:0;margin:0;';
        i.oninput = i.onchange = function () { f.dates[idx] = i.value; };
        row.appendChild(i);
        if (f.dates.length > 1) {
          var rm = doc.createElement('button'); rm.type = 'button'; rm.className = 'reh-remove-date reh-date-x'; rm.textContent = '×'; rm.setAttribute('aria-label', 'Remove date ' + (idx + 1));
          rm.style.cssText = 'width:36px;height:36px;border-radius:50%;border:1px solid #8aa8d6;background:transparent;color:#c5d6f0;cursor:pointer;flex-shrink:0;font-size:18px;';
          rm.onclick = function () { f.dates.splice(idx, 1); render(); };
          row.appendChild(rm);
        }
        box.appendChild(row);
      });
      if (f.dates.length < GO().MAX_DATES) {
        var add = doc.createElement('button'); add.type = 'button'; add.className = 'reh-add-date gof-add-date'; add.textContent = '+ Add another date option';
        add.style.cssText = 'border:1px dashed #c47dff;background:transparent;color:#efb7ff;border-radius:10px;padding:8px;width:100%;cursor:pointer;margin-bottom:10px;font-size:14px;';
        add.onclick = function () { f.dates.push(''); render(); };
        box.appendChild(add);
      }
      var times = doc.createElement('div'); times.style.cssText = 'display:flex;flex-wrap:wrap;column-gap:6px;';
      box.appendChild(times);
      [['Load-in', 'loadin'], ['Sound check', 'sc'], ['Set time', 'settime']].forEach(function (t) {
        var i = field(t[0], t[1], { type: 'time' });
        var w = i.parentNode; w.style.flex = '1 1 40%'; w.style.minWidth = '0'; times.appendChild(w);   // two to a row, as the rehearsal form's times
      });
      field('Answer by', 'answerBy', { type: 'date', optional: true });
      if (leader()) {   // the fee is owners' and admins' only: a musician's form has no fee field (they can't read it back)
        var fee = field('Offered fee · leaders only', 'fee', { ph: '$ (only owners and admins see it)', mode: 'decimal' });
        fee.parentNode.classList.add('gof-fee-label');
      }
      field('Notes', 'notes', { area: true, ph: 'What the venue said (optional)' });
      var warn = doc.createElement('div'); warn.className = 'reh-sheet-warn gof-warn';
      warn.style.cssText = 'font-size:13px;color:#ffb4bd;min-height:16px;margin:4px 0;';
      box.appendChild(warn);
      // SEND-TO-BAND-LABEL (Dec 26, the bandleader: "Send to the band sounds like do you want to text it or email it"):
      // the button says what it does, posting the offer to the band in the app, and one line says where it shows.
      var send = doc.createElement('button'); send.type = 'button'; send.className = 'sb reh-sheet-submit gof-send'; send.textContent = 'Post to the band';
      send.style.cssText = 'width:100%;margin-top:8px;';
      send.onclick = function () { submit(send, warn); };
      box.appendChild(send);
      var sh = doc.createElement('div'); sh.className = 'gof-send-help';
      sh.textContent = 'Your bandmates get a phone alert and see it on Home, to answer In, Maybe or Out.';
      box.appendChild(sh);
    });
  }
  function submit(btn, warn) {
    var f = draft; if (!f) return;
    var P = W.OOT_PAY_TERMS;
    var cents = P ? P.toCents(f.fee) : 0;
    var terms = f.terms && typeof f.terms === 'object' ? f.terms : null;
    if (cents) terms = P.normalize(Object.assign({}, terms || {}, { fee: 'flat', cents: cents }));
    else if (terms && P) terms = P.normalize(terms);
    if (!leader()) terms = null;   // GIG-OFFER-ANY-MEMBER: a musician never writes a fee
    var fields = { title: f.title, venue: f.venue, street: f.street, city: f.city, dates: f.dates.filter(Boolean), answerBy: f.answerBy, notes: f.notes,
      loadin: prettyTime(f.loadin), sc: prettyTime(f.sc), settime: prettyTime(f.settime) };
    try { GO().newOffer(Object.assign({ by: me() || 'x' }, fields)); } catch (err) { warn.textContent = err.message; return; }
    warn.textContent = '';
    btn.disabled = true;
    store.create(fields, voters(), terms).then(function (id) {
      draft = null;
      try { if (W.OOT_ASSIST) W.OOT_ASSIST.end(); } catch (e) {}
      call('_ootRehCloseSheet');
      var others = voters().filter(function (m) { return m !== me(); });
      toast('Gig offer sent to ' + (others.length === 1 ? '1 bandmate' : others.length + ' bandmates') + '. Each answers In, Maybe or Out on their phone.', 'success');
      try { call('_ootBeta', 'offer.sent'); } catch (e) {}
      try { call('_ootPushEvent', 'offer-posted', 'id', id); } catch (e) {}   // GIG-OFFER-PUSH: each bandmate's phone
      setTimeout(function () { openOffer(id); }, 400);
    }, function (err) { btn.disabled = false; fail('Not sent', err); });
  }
  /** The assistant's prefill (OOT_ASSIST 'gigOffer'): through the form's own inputs, marked, with Clear all. */
  function fillPrefill(p) {
    var A = W.OOT_ASSIST; if (!A || !A.isPrefill(p)) return null;
    var dates = (Array.isArray(p.dates) ? p.dates : (p.date ? [p.date] : [])).slice(0, 3);
    while (draft.dates.length < dates.length) draft.dates.push('');
    if (dates.length) render();
    var box = function (sel) { return function () { return doc.querySelector('#reh-sheet ' + sel); }; };
    var fields = [];
    ['venue', 'street', 'city', 'notes'].forEach(function (k) { if (p[k]) fields.push({ key: k, value: p[k], find: box('.gof-f-' + k) }); });
    dates.forEach(function (d, i) { fields.push({ key: 'date' + i, value: d, find: function () { return doc.querySelectorAll('#reh-sheet .gof-date')[i] || null; } }); });
    ['loadin', 'sc', 'settime'].forEach(function (k) { var t = time24(p[k]); if (t) fields.push({ key: k, value: t, find: box('.gof-f-' + k) }); });
    if (p.answerBy) fields.push({ key: 'answerBy', value: p.answerBy, find: box('.gof-f-answerBy') });
    if (leader() && p.terms && p.terms.cents && W.OOT_PAY_TERMS) { fields.push({ key: 'fee', value: W.OOT_PAY_TERMS.inputText(p.terms.cents), find: box('.gof-f-fee') }); draft.terms = p.terms; }
    if (p.title && p.title !== p.venue) draft.title = p.title;
    var d0 = draft;
    return A.fill({
      fields: fields,
      required: [{ key: 'venue', find: box('.gof-f-venue'), text: 'Add the venue' }, { key: 'date0', find: function () { return doc.querySelector('#reh-sheet .gof-date'); }, label: function () { var r = doc.querySelector('#reh-sheet .gof-date-row'); return r ? r.previousElementSibling : null; } }],
      note: function () { var h = doc.querySelector('#reh-sheet .gof-help'); return h ? { parent: h.parentNode, before: h.nextSibling } : null; },
      intro: function () { return doc.querySelector('#reh-sheet .gof-form > .gof-help'); },
      alive: function () { return draft === d0 && !!doc.querySelector('#reh-sheet .gof-form'); }
    });
  }

  // ── The offer: leader's view (and a member's read of it) ──
  var openId = null;
  /** opts.list: a card in Calendar ⋮ → Gig offers, where a tap anywhere opens the offer, so it carries no buttons
   *  (GIG-OFFER-LIST-NUDGE-TAP: a tap meant to open it sent reminders). Nudge lives in the offer's own sheet. */
  function card(o, opts) {
    var inList = !!(opts && opts.list);
    var G = GO(), s = G.summarize(o, members()), shown = G.displayStatus(o, Date.now()), isOpen = shown === 'open', lead = leader();
    var color = o.status === 'booked' ? '#06d6a0' : (isOpen ? '#f5c518' : '#8a93a6');
    var c = doc.createElement('div');
    c.className = 'proposal-card-premium reh-card gof-card'; c.setAttribute('data-offer-id', o.id); c.setAttribute('data-status', shown);
    c.style.cssText = 'background:linear-gradient(135deg,rgba(58,42,6,' + (isOpen ? '.55' : '.25') + '),rgba(6,14,28,.92));border:1px solid ' + color + '55;border-left:3px solid ' + color + ';border-radius:12px;padding:12px;margin-bottom:8px;';
    var badge = { open: 'Offer · not booked', booked: 'Booked', declined: 'Declined', expired: 'Expired' }[shown] || shown;
    var h = '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;"><div style="min-width:0;flex:1;"><div class="reh-title gof-title">' + esc(G.placeOf(o)) + '</div>' +
      '<div class="reh-meta" style="font-size:13px;color:#c5cee0;margin-top:3px;">' + esc([o.street, o.city].filter(Boolean).join(', ')) + ([o.street, o.city].filter(Boolean).length ? ' · ' : '') + 'From ' + esc(name(o.createdBy)) + '</div></div>' +
      '<span class="reh-badge gof-badge" role="status" style="flex-shrink:0;display:inline-flex;align-items:center;gap:5px;font-size:13px;font-weight:600;color:' + color + ';"><span aria-hidden="true" style="font-size:13px;">' + (isOpen ? '◌' : '●') + '</span>' + esc(badge) + '</span></div>';
    var t = G.timesText(o);
    if (t) h += '<div class="gof-note-line" style="color:#dbe9ff;margin-top:6px;">' + esc(t) + '</div>';
    if (o.answerBy && isOpen) h += '<div class="gof-note-line gof-answer-by" style="color:#ffe08a;margin-top:3px;">' + (G.answerByPassed(o, Date.now()) ? 'Answers were due ' : 'Answer by ') + esc(G.prettyDate(o.answerBy)) + '</div>';
    if (o.notes) h += '<div class="gof-note-line" style="color:#b8c7e0;margin-top:4px;font-style:italic;">' + esc(o.notes) + '</div>';
    h += '<div class="reh-status-lead" style="margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(0,0,0,.22);"><div class="reh-count gof-count" style="font-family:Russo One,sans-serif;font-size:15px;color:#fff;">' + esc(s.countText) + '</div>' +
      (isOpen ? '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:4px;"><span class="reh-owed gof-owed" style="font-size:13px;color:' + (s.owed.length ? '#f5c518' : '#06d6a0') + ';">' + esc(s.owed.length ? 'Still to answer: ' + names(s.owed) : 'Everyone has answered') + '</span><span class="gof-nudge-slot"></span></div>' : '') + '</div>';
    if (o.status === 'booked') h += '<div class="reh-closed gof-closed" style="margin-top:8px;font-size:13px;color:#06d6a0;">✓ Booked by ' + esc(name(o.bookedBy)) + ' for ' + esc(G.prettyDate(((o.options || []).filter(function (x) { return x.id === o.bookedOptionId; })[0] || {}).date)) + ' · on the Calendar.</div>';
    if (o.status === 'declined') h += '<div class="reh-closed gof-closed" style="margin-top:8px;font-size:13px;color:#c5cee0;">Declined by ' + esc(name(o.declinedBy)) + ' · ' + esc(when(o.declinedAt)) + '. ' + esc(G.declineText(o).message) + (o.declineNote ? '<div class="gof-decline-said" style="margin-top:4px;font-style:italic;">“' + esc(o.declineNote) + '”</div>' : '') + '</div>';
    if (shown === 'expired') h += '<div class="reh-closed gof-closed" style="margin-top:8px;font-size:13px;color:#c5cee0;">Every date passed before it was booked.</div>';
    c.innerHTML = h;
    s.options.forEach(function (row) {
      var r = doc.createElement('div'); r.className = 'reh-opt gof-opt'; r.setAttribute('data-option-id', row.id);
      r.style.cssText = 'margin-top:8px;padding:8px;border-radius:9px;background:rgba(0,0,0,.18);border:1px solid ' + (o.bookedOptionId === row.id ? '#06d6a0' : 'rgba(255,255,255,.06)') + ';';
      var people = ['in', 'maybe', 'out', 'none'].map(function (k) {
        var ids = row[k] || []; if (!ids.length) return '';
        return '<div class="reh-opt-group gof-group" data-answer="' + k + '" style="display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin-top:4px;"><span style="font-size:13px;color:' + C[k] + ';min-width:84px;font-weight:700;">' + (k === 'none' ? 'No answer' : MARK[k] + ' ' + G.LABEL[k]) + '</span>' +
          ids.map(function (mid) { return '<span class="reh-person gof-person" data-member="' + esc(mid) + '" data-answer="' + k + '" style="display:inline-flex;align-items:center;font-size:13px;padding:2px 8px;border-radius:999px;border:1px solid ' + (k === 'none' ? '#3a4a6a' : C[k]) + ';color:' + C[k] + ';">' + esc(first(mid)) + '</span>'; }).join('') + '</div>';
      }).join('');
      r.innerHTML = '<div style="display:flex;justify-content:space-between;gap:6px;align-items:center;"><span class="reh-opt-label gof-opt-label" style="font-family:Russo One,sans-serif;font-size:14px;color:#fff;">' + esc(row.label) + '</span></div>' +
        '<div class="reh-opt-tally gof-tally" style="font-size:13px;color:#c5cee0;margin:4px 0 5px;">' + row['in'].length + ' in · ' + row.maybe.length + ' maybe · ' + row.out.length + ' out · ' + row.none.length + ' no answer</div>' +
        busyHtml(row.date) + people;
      c.appendChild(r);
    });
    if (s.expected.indexOf(me()) >= 0) {
      var mine = G.answersFor(o, me()), my = doc.createElement('div'); my.className = 'reh-mine gof-mine';
      my.style.cssText = 'margin-top:8px;font-size:13px;color:#dbe9ff;';
      var myText = doc.createElement('span'); myText.className = 'gof-mine-text';
      myText.textContent = G.hasAnswered(o, me()) ? 'Your answer: ' + s.options.map(function (x) { return (s.options.length > 1 ? x.label + ' ' : '') + G.LABEL[mine[x.id]]; }).join(' · ') : 'You haven\u2019t answered yet.';
      my.appendChild(myText);
      // A leader changes their own answer here (Option B): a small "Change" link beside it, not a third big button.
      if (lead && isOpen && !inList && G.hasAnswered(o, me())) {
        var mc = doc.createElement('button'); mc.type = 'button'; mc.className = 'gof-mychange oot-link'; mc.textContent = 'Change';
        mc.setAttribute('aria-label', 'Change my answer');
        mc.onclick = function () { openAnswer(o.id); };
        my.appendChild(mc);
      }
      c.appendChild(my);
    }
    if (isOpen && lead) {
      var next = G.nextReminders(o, voters(), Date.now()).filter(function (r) { return r.memberId !== me(); });
      var stop = G.reminderStopReason(o, voters(), Date.now());
      var line = inList ? '' : call('_ootNudgeLine', o, 'gof-nudged');   // REMINDED-BY
      if (line) { var nl = doc.createElement('div'); nl.innerHTML = line; nl.firstChild.style.cssText = 'margin-top:6px;font-size:13px;color:#b8c7e0;'; c.appendChild(nl.firstChild); }
      var rl = doc.createElement('div'); rl.className = 'gof-reminders'; rl.style.cssText = 'margin-top:6px;font-size:13px;color:#b8c7e0;';
      rl.textContent = next.length ? 'Next automatic reminder: ' + name(next[0].memberId) + ' · ' + when(next[0].dueAt) + ' (at most two each)'
        : stop === 'answer-by-passed' ? 'Automatic reminders stopped: the answer-by day has passed.' : stop === 'everyone-answered' ? 'Everyone has answered.' : !s.owed.some(function (id) { return id !== me(); }) ? 'Only your answer is missing.' : 'Both automatic reminders have gone out.';
      c.appendChild(rl);
      var fee = doc.createElement('div'); fee.className = 'gof-fee'; fee.hidden = true; c.appendChild(fee);
      store.readTerms(o.id).then(function (terms) {
        var P = W.OOT_PAY_TERMS;
        if (!terms || !P || !terms.cents) return;
        fee.hidden = false; fee.textContent = 'Offered fee · leaders only: ' + P.money(terms.cents);
      });
      var nudgeIds = s.owed.filter(function (id) { return id !== me(); });
      if (nudgeIds.length && !inList) {
        var nb = call('_ootRehBtn', 'remind', 'Nudge ' + (nudgeIds.length === 1 ? first(nudgeIds[0]) : nudgeIds.length + ' bandmates'), function () { nudge(o.id, nudgeIds, nb); });
        if (nb) { nb.classList.add('gof-nudge'); nb.style.fontSize = '13px'; c.querySelector('.gof-nudge-slot').appendChild(nb); }
      }
    }
    return c;
  }
  function busyHtml(date) {
    var out = [];
    try {
      var A = W.OOT_AVAILABILITY, u = A ? A.unavailableFor({ date: date, startTime: '', endTime: '' }, call('_ootAvEntries') || []) : { byMember: {}, band: [] };
      (u.band || []).forEach(function () { out.push('Whole band'); });
      Object.keys(u.byMember || {}).forEach(function (mid) { if (voters().indexOf(String(mid)) >= 0) out.push(name(mid)); });
    } catch (e) {}
    try { (call('_ootBusyOn', date) || []).forEach(function (b) { var n = name(b.memberId); if (out.indexOf(n) < 0) out.push(n); }); } catch (e) {}
    return out.length ? '<div class="reh-unavail gof-busy" style="font-size:13px;color:#ffcf8a;margin:0 0 5px;">Busy that day: ' + esc(out.join(', ')) + '</div>' : '';
  }
  function openOffer(id) {
    var o = get(id);
    if (!o) { toast('That gig offer is no longer here.', 'info'); return; }
    inject();
    openId = o.id;
    var done = flash && flash.id === o.id ? flash : null;
    call('_ootRehSheet', 'Gig offer', function (box) {
      box.classList.add('gof-status');
      box.setAttribute('data-offer-id', o.id);
      tag(box, o.id);
      box.appendChild(card(o));
      if (done) {
        var dl = doc.createElement('div'); dl.className = 'gof-done'; dl.setAttribute('role', 'status');
        dl.innerHTML = '<span aria-hidden="true">✓</span><span>' + esc(done.text) + '</span>';
        box.appendChild(dl);
      }
      var isOpen = GO().displayStatus(o, Date.now()) === 'open';
      // GIGOFFER-SHEET-ACTIONS (the bandleader, Dec 26: "book it should be before decline… on the left, decline on the
      // right… I don't want the decline button to be solid red, cuz then it'll look like delete"): a leader's Book it ·
      // Decline, an equal centred pair, Decline solid grey; their own answer changes from "Change" in the card. A
      // musician's gold Change my answer / Answer, centred. Then the help line, and the can, centred, on its own.
      var acts = doc.createElement('div'); acts.className = 'oot-acts gof-status-acts';
      if (isOpen && leader()) {
        var bk = doc.createElement('button'); bk.type = 'button'; bk.className = 'gof-book'; bk.textContent = 'Book it';
        bk.onclick = function () { bookIt(o.id); };
        var dc = doc.createElement('button'); dc.type = 'button'; dc.className = 'gof-decline oot-btn-grey'; dc.textContent = 'Decline';
        dc.onclick = function () { declineIt(o.id); };
        acts.appendChild(bk); acts.appendChild(dc);
      } else if (isOpen && owesMeOrAnswered(o)) {
        var ch = doc.createElement('button'); ch.type = 'button'; ch.className = 'sb gof-answer-btn';
        ch.textContent = GO().hasAnswered(o, me()) ? 'Change my answer' : 'Answer In, Maybe or Out';
        ch.onclick = function () { openAnswer(o.id); };
        acts.appendChild(ch);
      }
      if (acts.children.length) box.appendChild(acts);
      if (isOpen && leader()) {
        var tip = doc.createElement('div'); tip.className = 'gof-help gof-tip';
        tip.textContent = 'Book it opens New gig filled in from this offer; Add gig puts it on the Calendar and alerts the band. Decline closes the offer, and your band sees that in Gig offers.';
        box.appendChild(tip);
      }
      // GIG-OFFER-DELETE (leaders and the offer's sender, any status), drawn the app's one way (DELETE-CENTRED): the
      // round red trash can, the last thing on the sheet, centred. (GIG-OFFER-ALL-LINK-REMOVED: the list of offers is
      // Calendar ⋮ → Gig offers; the sheet no longer repeats it.)
      if (leader() || (store && store.canDelete && store.canDelete(o))) {   // GIG-OFFER-DELETE-SENDER: its sender too
        var del = call('_ootTrashBtn', 'Delete gig offer', function () { deleteIt(o.id, del); }, 'gof-delete');
        if (del) call('_ootTrashInFoot', box, del);
      }
    });
    if (done) { flash = null; var dn = doc.querySelector('#reh-sheet .gof-done'); if (dn && dn.scrollIntoView) try { dn.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
  }
  function owesMeOrAnswered(o) { return voters().indexOf(me()) >= 0; }
  function refreshSheet() {
    var ov = doc.getElementById('reh-sheet'); if (!ov || !openId) return;
    var box = ov.querySelector('.gof-status');
    if (box && String(box.getAttribute('data-offer-id')) === String(openId)) {
      var o = get(openId), old = box.querySelector('.gof-card');
      if (o && old) { var was = old.getAttribute('data-status'); var nc = card(o); old.replaceWith(nc); if (was !== nc.getAttribute('data-status')) openOffer(o.id); }
    }
  }

  // ── A member's answer (Home's In · Maybe · Out covers one date; this sheet covers two or three, and changes) ──
  function openAnswer(id) {
    var o = get(id);
    if (!o || !live(o)) { toast('This gig offer is closed.', 'info'); return; }
    inject();
    openId = null;
    var picks = Object.assign({}, GO().answersFor(o, me()));
    call('_ootRehSheet', 'Gig offer — are you in?', function (box) {
      box.classList.add('gof-answer');
      tag(box, o.id);
      var info = doc.createElement('div'); info.className = 'gof-help';
      info.textContent = GO().headline(o) + '. ' + (o.answerBy ? (GO().answerByPassed(o, Date.now()) ? 'Answers were due ' : 'Answer by ') + GO().prettyDate(o.answerBy) + '. ' : '') + 'Not booked yet: ' + booker(o) + ' books it once the band has answered.';
      box.appendChild(info);
      (o.options || []).forEach(function (opt) {
        var row = doc.createElement('div'); row.className = 'reh-vote-row gof-vote-row'; row.setAttribute('data-option-id', opt.id);
        row.style.cssText = 'padding:8px;border-radius:10px;background:rgba(0,0,0,.2);margin-bottom:6px;';
        row.innerHTML = '<div style="font-family:Russo One,sans-serif;font-size:14px;margin-bottom:6px;">' + esc(GO().prettyDate(opt.date)) + '</div>';
        var btns = doc.createElement('div'); btns.style.cssText = 'display:flex;gap:6px;';
        GO().ANSWERS.forEach(function (a) {
          var b = doc.createElement('button'); b.type = 'button'; b.className = 'reh-answer gof-pick'; b.setAttribute('data-answer', a); b.textContent = GO().LABEL[a];
          b._paint = function () { var on = picks[opt.id] === a; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.style.cssText = 'flex:1;border-radius:12px;min-height:44px;padding:8px 4px;border:1.5px solid ' + C[a] + ';background:' + (on ? C[a] : 'transparent') + ';color:' + (on ? '#061018' : C[a]) + ';font-family:\'Exo 2\',sans-serif;font-size:15px;font-weight:' + (on ? '700' : '600') + ';cursor:pointer;'; };
          b.onclick = function () { picks[opt.id] = a; btns.querySelectorAll('.gof-pick').forEach(function (x) { x._paint(); }); };
          b._paint(); btns.appendChild(b);
        });
        if (W.OOT_ALL_BANDS_UI) row.appendChild(W.OOT_ALL_BANDS_UI.under(function () { return { kind: 'gig', date: opt.date, start: o.loadin || o.sc || o.settime || '' }; }));
        row.appendChild(btns); box.appendChild(row);
      });
      var save = doc.createElement('button'); save.type = 'button'; save.className = 'sb reh-sheet-submit gof-save-answer'; save.textContent = 'Send my answer';
      save.style.cssText = 'width:100%;margin-top:8px;';
      save.onclick = function () {
        if ((o.options || []).some(function (x) { return !picks[x.id]; })) { toast('Answer every date.', 'error'); return; }
        save.disabled = true;
        mineFree(o, (o.options || []).filter(function (x) { return picks[x.id] === 'in'; }).map(function (x) { return x.date; })).then(function (yes) { if (yes) send(); else save.disabled = false; });
      };
      var send = function () {
        store.answer(o.id, picks, voters()).then(function () {
          call('_ootRehCloseSheet');
          toast('Answer sent. It isn\u2019t booked until ' + booker(o) + ' books it.', 'success');
        }, function (err) { save.disabled = false; fail('Answer not sent', err); });
      };
      box.appendChild(save);
    });
  }

  // ── Nudge, Book it, Decline ──
  /** Nudge asks first: it sends phone alerts (GIG-OFFER-LIST-NUDGE-TAP). */
  function nudge(id, ids, btn) {
    var q = nudgeText(ids);
    if (btn) btn.disabled = true;
    Promise.resolve(call('appConfirm', { title: q.title, message: q.message, okLabel: q.okLabel, cancelLabel: q.cancelLabel, destructive: false })).then(function (yes) {
      if (yes) sendNudge(id, ids, btn); else if (btn) btn.disabled = false;
    }, function () { if (btn) btn.disabled = false; });
  }
  function nudgeText(ids) {
    var one = ids.length === 1;
    return { title: one ? 'Send a reminder to ' + first(ids[0]) + '?' : 'Send a reminder to ' + ids.length + ' bandmates?',
      message: (one ? '' : names(ids) + '.\n\n') + (one ? 'They get' : 'They each get') + ' a phone alert asking them to answer this gig offer.',
      okLabel: 'Send reminder', cancelLabel: 'Not now' };
  }
  function sendNudge(id, ids, btn) {
    var n = {}; members().forEach(function (m) { n[m.id] = m.name; });
    store.remind(id, ids, { mode: 'manual', actionId: 'n' + Date.now(), voters: voters(), names: n }).then(function (res) {
      var sent = res.filter(function (r) { return r.sent; }).map(function (r) { return r.memberId; });
      toast(sent.length ? 'Reminder sent to ' + names(sent) + '.' : 'No reminder needed: they\u2019ve answered.', sent.length ? 'success' : 'info');
      if (sent.length) pushReminders(res);   // GIG-OFFER-PUSH: their phones too
    }, function (err) { fail('Not sent', err); }).then(function () { if (btn) btn.disabled = false; });
  }
  function bookIt(id) {
    var o = get(id); if (!o || !live(o)) return;
    var s = GO().summarize(o, members());
    if ((o.options || []).length > 1) {
      call('_ootRehSheet', 'Book it — which date?', function (box) {
        tag(box, o.id);
        var info = doc.createElement('div'); info.className = 'gof-help'; info.textContent = 'Pick the date to book. The others are let go.';
        box.appendChild(info);
        s.options.forEach(function (row) {
          var b = doc.createElement('button'); b.type = 'button'; b.className = 'reh-confirm-option gof-book-date'; b.setAttribute('data-option-id', row.id);
          b.style.cssText = 'display:block;width:100%;text-align:left;min-height:52px;margin-bottom:8px;padding:8px 12px;border-radius:12px;border:1px solid rgba(6,214,160,.6);background:rgba(6,214,160,.08);color:#e8fff7;font-size:15px;cursor:pointer;';
          b.innerHTML = '<b>' + esc(row.label) + '</b><br><span style="font-size:13px;">' + row['in'].length + ' in · ' + row.maybe.length + ' maybe · ' + row.out.length + ' out' + '</span>';
          b.onclick = function () { startBooking(o, row.id); };
          box.appendChild(b);
        });
      });
      return;
    }
    startBooking(o, o.options[0].id);
  }
  function startBooking(o, optionId) {
    var date = ((o.options || []).filter(function (x) { return x.id === optionId; })[0] || {}).date;
    store.readTerms(o.id).then(function (terms) {
      pending = { offerId: o.id, date: date, at: Date.now() };
      call('_ootRehCloseSheet');
      var A = W.OOT_ASSIST;
      var pre = GO().gigPrefill(o, optionId, terms);
      if (A) A.open('gig', pre); else call('openGigSheet', null, { prefill: pre });
      // The fill's note says where these came from.
      var tries = 0;
      (function relabel() { var n = doc.querySelector('#gd-body .oot-af-note .oot-af-from'); if (n) { n.textContent = 'From the gig offer'; return; } if (++tries < 40) setTimeout(relabel, 50); })();
      toast('Check the details, then tap Add gig. The band gets the usual New gig alert and the offer closes.', 'info');
    });
  }
  /** js/oot-app.js saveEvent: a gig saved on the date being booked closes its offer. */
  function afterSave(ev) {
    if (!pending || !ev || ev.type !== 'gig' || ev.date !== pending.date || Date.now() - pending.at > 3 * 3600e3) return;
    var p = pending; pending = null;
    store.book(p.offerId, String(ev.id), ev.date).then(function (r) {
      if (!r.already) toast('Booked. The gig offer is closed; the band has the new gig.', 'success');
    }, function (err) { fail('The gig is saved, but the offer is still open', err); });
  }
  /** Decline asks first, in the sheet (DECLINE-FEEDBACK): the band is told you passed, with an optional note. */
  function declineIt(id) {
    var o = get(id); if (!o || !live(o)) { toast('This gig offer is already closed.', 'info'); return; }
    call('_ootRehSheet', 'Decline this gig offer?', function (box) {
      box.classList.add('gof-decline-ask');
      tag(box, o.id);
      var info = doc.createElement('div'); info.className = 'gof-help';
      info.textContent = GO().headline(o) + '. Your band sees it as declined in Gig offers, and reminders stop.';
      box.appendChild(info);
      var lab = doc.createElement('label'); lab.className = 'oot-form-label';
      lab.style.cssText = 'display:block;font-size:13px;color:#aab;font-family:Russo One,sans-serif;letter-spacing:.5px;margin-bottom:8px;';
      lab.textContent = 'A note for the band (optional)';
      var note = doc.createElement('textarea'); note.className = 'fi2 gof-decline-note'; note.maxLength = 200; note.placeholder = 'e.g. The venue went with another band';
      lab.appendChild(note); box.appendChild(lab);
      var acts = doc.createElement('div'); acts.className = 'gof-acts';
      var ok = doc.createElement('button'); ok.type = 'button'; ok.className = 'gof-decline gof-decline-ok'; ok.textContent = 'Decline offer';
      var keep = doc.createElement('button'); keep.type = 'button'; keep.className = 'gof-keep'; keep.textContent = 'Keep it';
      keep.style.cssText = 'background:transparent;border:1px solid rgba(138,168,214,.55);color:#dbe9ff;';
      keep.onclick = function () { openOffer(o.id); };
      ok.onclick = function () {
        ok.disabled = true; keep.disabled = true; ok.textContent = 'Declining…';
        store.decline(o.id, note.value).then(function () {
          overlay[o.id] = { status: 'declined', declinedBy: me(), declinedAt: Date.now() };
          if (note.value.trim()) overlay[o.id].declineNote = note.value.trim().slice(0, 200);
          apply();
          flash = { id: o.id, text: 'Gig offer declined · your band sees it in Gig offers' };
          openOffer(o.id);
          toast('Gig offer declined · your band sees it in Gig offers', 'success');
        }, function (err) { ok.disabled = false; keep.disabled = false; ok.textContent = 'Decline offer'; fail('Not declined', err); });
      };
      acts.appendChild(ok); acts.appendChild(keep); box.appendChild(acts);
    });
  }
  /** GIG-OFFER-DELETE: leaders or the offer's sender, after the destructive question; the sheet closes and every phone drops the offer. */
  function deleteIt(id, btn) {
    var o = get(id); if (!o) return;
    var q = GO().deleteText(o, voters(), Date.now(), me());
    Promise.resolve(call('appConfirm', { title: q.title, message: q.message, okLabel: q.okLabel, cancelLabel: q.cancelLabel, destructive: true })).then(function (yes) {
      if (!yes) return;
      if (btn) btn.disabled = true;
      deleting[o.id] = true;
      store.remove(o.id, voters()).then(function () {
        overlay[o.id] = 'gone'; apply();
        if (doc.querySelector('#reh-sheet .reh-sheet-box[data-gof-offer="' + String(o.id).replace(/"/g, '') + '"]')) call('_ootRehCloseSheet');
        toast('Gig offer deleted · it\u2019s gone for the whole band', 'success');
      }, function (err) { delete deleting[o.id]; if (btn) btn.disabled = false; fail('Not deleted', err); });
    });
  }

  // ── All offers (Calendar ⋮ → Gig offers) ──
  function openList() {
    inject();
    openId = null;
    var rows = list(), open = rows.filter(live), past = rows.filter(function (o) { return !live(o); }).slice(0, 5);
    call('_ootRehSheet', 'Gig offers', function (box) {
      box.classList.add('gof-list');
      if (canSend()) {   // GIG-OFFER-ANY-MEMBER: every bandmate but a guest
        var nw = doc.createElement('button'); nw.type = 'button'; nw.className = 'reh-add-date gof-new'; nw.textContent = '+ New gig offer';
        nw.style.cssText = 'border:1px dashed #f5c518;background:transparent;color:#ffe08a;border-radius:10px;padding:10px;width:100%;cursor:pointer;margin-bottom:10px;font-size:14px;';
        nw.onclick = function () { openForm({}); };
        box.appendChild(nw);
      }
      // CAL-MENU-ONE-ROW: the list is where an offer starts, so an empty list says how.
      if (!open.length) { var e = doc.createElement('div'); e.className = 'gof-help gof-empty'; e.textContent = canSend() ? 'No open gig offers. When a venue offers a date, tap + New gig offer to ask the band who\u2019s in.' : 'No open gig offers.'; box.appendChild(e); }
      open.concat(past).forEach(function (o, i) {
        if (i === open.length && past.length) { var hh = doc.createElement('div'); hh.className = 'gof-help'; hh.style.margin = '12px 2px 6px'; hh.textContent = 'History · booked, declined and expired'; box.appendChild(hh); }
        var c = card(o, { list: true }); c.style.cursor = 'pointer'; c.setAttribute('role', 'button'); c.setAttribute('tabindex', '0'); c.setAttribute('aria-label', 'Open gig offer: ' + GO().placeOf(o)); c.onclick = function () { openOffer(o.id); }; c.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openOffer(o.id); } };
        box.appendChild(c);
      });
    });
  }
  /** For Calendar ⋮: how many offers wait for me (an answer, or a leader's decision once everyone answered). */
  function dueCount() {
    return list().filter(function (o) { return owesMe(o) || (leader() && live(o) && !GO().summarize(o, members()).owed.length); }).length;
  }

  // ── The assistant ──
  function register() {
    var A = W.OOT_ASSIST; if (!A || A.get('gigOffer')) return;
    var isDay = function (d) { return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d); };
    A.register('gigOffer', {
      label: 'Gig offer', button: 'Post to the band', roles: ['owner', 'admin', 'member'], deny: DENY,
      sends: 'Sends the offer to the band: each bandmate answers In, Maybe or Out, reminders follow, then the bandleader books it or declines.',
      clean: function (o) {
        var p = A.pick(o, ['date', 'title', 'venue', 'street', 'city', 'loadin', 'sc', 'settime', 'notes', 'answerBy'], 1000);
        if (Array.isArray(o && o.dates)) p.dates = o.dates.map(function (d) { return String(d && typeof d === 'object' ? d.date : d); }).filter(isDay).slice(0, 3);
        if (p.date && !isDay(p.date)) delete p.date;
        if (p.answerBy && !isDay(p.answerBy)) delete p.answerBy;
        if (o && o.terms && typeof o.terms === 'object' && leader()) p.terms = o.terms;   // the fee: leaders only
        return p;
      },
      open: function (p) { openForm({ prefill: p, date: p.date || (p.dates || [])[0] }); }
    });
  }
  register();
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', register);

  /** For a phone alert's link: true / false once the band's offers have loaded, null before. */
  function has(id) {
    var st = store ? store.status() : 'loading';
    return st === 'ready' ? !!get(id) : (st === 'denied' || st === 'error') ? false : null;
  }
  /** A tapped alert: the answer sheet if I still owe one on a live offer, else the offer's sheet. */
  function openFromAlert(id, tries) {
    // Who owes an answer needs the roster: wait for it (a few seconds at most) rather than open the wrong sheet.
    if (!voters().length && (tries || 0) < 30) { setTimeout(function () { openFromAlert(id, (tries || 0) + 1); }, 200); return; }
    var o = get(id); if (o && owesMe(o)) openAnswer(id); else openOffer(id);
  }
  W.OOT_GIG_OFFER_UI = { listen: listen, reset: reset, canSend: canSend, openForm: openForm, fillForm: function (p) { return draft ? fillPrefill(p) : null; }, openOffer: openOffer, openAnswer: openAnswer, openList: openList, has: has, openFromAlert: openFromAlert,
    pip: pip, dayNote: dayNote, afterSave: afterSave, dueCount: dueCount, count: function () { return list().length; }, sweep: sweepNow, renderHome: renderHome };
})(typeof window !== 'undefined' ? window : null);
