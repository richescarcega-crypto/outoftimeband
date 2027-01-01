/**
 * OOT_ALL_BANDS_UI (ALL-BANDS-CAL, the bandleader's yes Dec 29): one calendar for a musician in several bands.
 *
 *  1. In any band's Calendar I see that band's dates, my other bands' dates (named) and my Personal events, in time order.
 *     Only I see the last two. Another band's date opens a small read-only sheet with "Open in <band>".
 *  2. Booking, voting Yes, answering In or moving a date tells me first when the times cross one of my other dates. Only
 *     crossing times ask; a missing time says so in a quiet line.
 *  3. If I say yes, for each band, that band sees me as Busy with the times I'm booked elsewhere: never which band, what or
 *     where. Asked once per band. Calendar ⋮ → My other bands changes it any time.
 *
 * Reads: each other band's events from this month on, and those events' own times (rules: any active member of a band).
 * Writes: bands/{b}/busy/{uid}__x… = { memberId, date, start, end } (rules: that musician only, nothing else fits), and my
 * two answers in my own account: users/{uid}/personal/other-bands-yes and other-bands-asked { shareWith: [bandId…] }.
 *
 * There is no server in this: what my bands see of me updates while my own app is open, not the moment another leader books me.
 * With no signal, or before every band has answered from the server, busy times are only added, never removed.
 */
(function (W) {
  'use strict';
  var doc = W.document, A = W.OOT_ALL_BANDS, YES = 'other-bands-yes', ASKED = 'other-bands-asked', SHOW = 'oot.otherbands';
  var S = fresh(), timers = {};
  function fresh() { return { uid: '', bands: {}, yes: [], asked: [], prefsIn: false, asking: false, laterAsk: false, syncing: false, again: false }; }

  // ── The app around this file ──
  function call(n) { var f = W[n]; return typeof f === 'function' ? f.apply(null, [].slice.call(arguments, 1)) : undefined; }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function db() { return W.firebase.firestore(); }
  function uid() { try { return W.firebase.auth().currentUser.uid; } catch (e) { return ''; } }
  function here() { return String(call('_ootBandIdNow') || ''); }
  function on() { try { return !!call('_ootIsBandMode') && !!uid(); } catch (e) { return false; } }
  function myBands() { return ((W.OOT_ONB && W.OOT_ONB.bands) || []).filter(function (b) { return b && b.bandId; }); }
  function others() { return myBands().filter(function (b) { return String(b.bandId) !== here(); }); }
  function bandOf(id) { return myBands().filter(function (b) { return String(b.bandId) === String(id); })[0] || null; }
  function name(id) { var b = bandOf(id); return (b && b.name) || 'Your other band'; }
  function shown() { try { return W.localStorage.getItem(SHOW) !== 'off'; } catch (e) { return true; } }
  function today() { return String(call('_ootTodayIso') || new Date().toISOString().slice(0, 10)); }
  function pretty(ds) { var p = String(ds).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); }
  function later(k, ms, fn) { clearTimeout(timers[k]); timers[k] = setTimeout(function () { try { fn(); } catch (e) { try { W.console.warn('[all bands]', k, e); } catch (x) {} } }, ms); }

  // ── Loading my other bands' dates ──
  function start() {
    if (!on()) { stop(); return; }
    if (S.uid !== uid()) { if (S.uid) stop(); S.uid = uid(); }   // first time: answers that arrived before this stay
    var want = {}; myBands().forEach(function (b) { want[b.bandId] = true; });
    Object.keys(S.bands).forEach(function (id) { if (!want[id]) { drop(id); } });
    key();
    if (myBands().length < 2) return;
    myBands().forEach(function (b) { if (!S.bands[b.bandId]) open(b); });
    changed();
  }
  function stop() { key(true); Object.keys(S.bands).forEach(drop); Object.keys(timers).forEach(function (k) { clearTimeout(timers[k]); }); var was = S; S = fresh(); if (was.uid && was.uid === uid()) ['yes', 'asked', 'prefsIn', 'laterAsk'].forEach(function (k) { S[k] = was[k]; }); }   // between two of my own bands my answers stay
  function drop(id) { var b = S.bands[id]; if (!b) return; delete S.bands[id]; [b.un].concat(b.uns).forEach(function (u) { try { if (u) u(); } catch (e) {} }); }
  function open(b) {
    var st = S.bands[b.bandId] = { rows: [], det: {}, uns: [], un: null, server: false, wait: 0, ids: '' }, t = today();
    // From the 1st of this month, so Month's earlier days are filled too.
    st.un = db().collection('bands/' + b.bandId + '/events').where('date', '>=', t.slice(0, 8) + '01').onSnapshot({ includeMetadataChanges: true }, function (qs) {
      if (S.bands[b.bandId] !== st) return;
      st.rows = []; qs.forEach(function (d) { var e = d.data() || {}; if (e.type === 'gig' || e.type === 'rehearsal') st.rows.push(Object.assign({}, e, { id: d.id })); });
      st.server = !qs.metadata.fromCache;
      times(b.bandId, st); changed();
    }, function () { if (S.bands[b.bandId] === st) { st.server = false; st.rows = []; changed(); } });
  }
  /** Each date's own times (a gig's load-in, a rehearsal's start), kept live in tens. */
  function times(bandId, st) {
    var ids = st.rows.map(function (e) { return e.type + '/' + e.id; }).sort(), key = ids.join('|');
    if (key === st.ids) return;
    st.ids = key; st.uns.forEach(function (u) { try { u(); } catch (e) {} }); st.uns = []; st.wait = 0;
    [['gig', 'gigdetails'], ['rehearsal', 'agendas']].forEach(function (k) {
      var mine = ids.filter(function (x) { return x.indexOf(k[0] + '/') === 0; }).map(function (x) { return x.slice(k[0].length + 1); });
      for (var i = 0; i < mine.length; i += 10) (function (ten) {
        var first = true; st.wait++;
        var got = function () { if (S.bands[bandId] !== st || st.ids !== key) return false; if (first) { first = false; st.wait--; } return true; };
        st.uns.push(db().collection('bands/' + bandId + '/' + k[1]).where(W.firebase.firestore.FieldPath.documentId(), 'in', ten).onSnapshot(function (qs) {
          if (!got()) return;
          ten.forEach(function (id) { delete st.det[id]; }); qs.forEach(function (d) { st.det[d.id] = d.data() || {}; }); changed();
        }, function () { st.wait++; got(); changed(); }));   // times refused: never "ready", so nothing is removed on a guess
      })(mine.slice(i, i + 10));
    });
  }
  function itemsOf(id) {
    var st = S.bands[id], b = bandOf(id); if (!st || !b) return [];
    return st.rows.map(function (e) {
      var d = st.det[e.id] || {}, gig = e.type === 'gig';
      return { key: id + '/' + e.id, id: e.id, bandId: id, kind: e.type, date: e.date, start: gig ? d.loadin || d.sc || d.settime || '' : d.startTime || e.startTime || e.start || '', end: gig ? '' : d.endTime || e.endTime || e.end || '',
        title: e.title || (gig ? 'Gig' : 'Rehearsal'), venue: d.venue || e.note || '', loadin: d.loadin || '', sc: d.sc || '', settime: d.settime || '', canceled: !!(e.canceled || d.canceled), hold: gig && d.booking === 'hold', sub: b.role === 'guest' };
    });
  }
  function flat(list) { return [].concat.apply([], list); }
  /** My other bands' live dates (never the band on screen: its own list shows those). */
  function theirs() { return flat(others().map(function (b) { return itemsOf(b.bandId); })).filter(function (x) { return !x.canceled; }); }
  function personal() { return (W._ootPersonal || []).map(function (p) { return { key: 'personal/' + p.id, bandId: '', kind: 'personal', date: p.date, start: p.start || '', end: p.end || '', title: p.title || 'something personal' }; }); }
  /** Whether every other band's dates came from the server just now, times included. */
  function sure(list) { return list.every(function (b) { var s = S.bands[b.bandId]; return s && s.server && !s.wait; }); }

  function changed() {
    later('draw', 120, function () {
      var now = JSON.stringify([shown(), here(), flat(myBands().map(function (b) { return itemsOf(b.bandId); }))]);
      if (now !== S.drawn) {   // only when a date really changed: a redraw under a finger is a jump
        S.drawn = now;
        try { call('_ootRenderAgenda'); } catch (e) {}
        var sc = doc.getElementById('sc-cal'); if (sc && sc.classList.contains('on') && W._ootCalView === 'month') call('rCal');
      }
      refreshNotes();
    });
    later('sync', 1500, sync);
    later('ask', 1800, maybeAsk);
  }

  // ── What each band sees of me ──
  /** My account's own answers, out of my Personal events (js/oot-app.js _ootListenPersonal). Returns true for a record that is one. */
  function pref(id, data) {
    if (id !== YES && id !== ASKED) return false;
    S[id === YES ? 'yes' : 'asked'] = ((data && data.shareWith) || []).map(String); return true;
  }
  function prefsLoaded() { S.prefsIn = true; if (S.uid) changed(); }
  function save(yes, asked) {
    var col = db().collection('users').doc(uid()).collection('personal'), b = db().batch(), now = Date.now();
    var put = function (id, list) { b.set(col.doc(id), { title: 'Busy sharing', date: '1970-01-01', shareWith: list.slice(0, 20), updatedAt: now }); };
    put(YES, yes); put(ASKED, asked); S.yes = yes; S.asked = asked;
    var p = b.commit(); changed(); return p;
  }
  /** DB-CRASH: nobody tapped for these saves. If the library dies they're done again, and nobody is asked to check them. */
  function byItself(fn) { return W.OOT_DB_GUARD ? W.OOT_DB_GUARD.own(fn) : fn(); }
  function sync() {
    if (!on() || !S.prefsIn || myBands().length < 2 || !W.navigator.onLine) return;
    if (S.syncing) { S.again = true; return; }
    var all = myBands(), mine = flat(all.map(function (b) { return itemsOf(b.bandId); })), want = A.busyFor(mine, S.yes.filter(bandOf), today()), full = sure(all), me = uid();
    if (all.some(function (b) { return !S.bands[b.bandId] || S.bands[b.bandId].wait; })) return;   // times still coming: a gig isn't "no time yet"
    S.syncing = true;
    Promise.all(all.map(function (b) {
      var col = db().collection('bands/' + b.bandId + '/busy'), docs = A.busyDocs(want[b.bandId] || {}), who = String(b.memberId || me), pre = who + '__';
      return byItself(function () { return col.where('memberId', '==', who).get({ source: 'server' }); }).then(function (qs) { return byItself(function () {
        var ops = [], have = {};
        qs.forEach(function (d) { if (d.id.indexOf(pre + 'x') === 0) have[d.id.slice(pre.length)] = true; });
        Object.keys(docs).forEach(function (id) { if (!have[id]) ops.push(col.doc(pre + id).set(Object.assign({ memberId: who, updatedAt: Date.now() }, docs[id]))); });
        var said = S.yes.indexOf(String(b.bandId)) < 0;   // sharing is off: take everything back, whatever the signal says about the other bands
        Object.keys(have).forEach(function (id) { if (!docs[id] && (full || said)) ops.push(col.doc(pre + id).delete()); });
        return Promise.all(ops);
      }); });
    })).catch(function (e) { try { W.console.warn('[all bands] busy times', e); } catch (x) {} }).then(function () { S.syncing = false; if (S.again) { S.again = false; later('sync', 300, sync); } });
  }

  // ── Asking once per band ──
  function sheet(id, title, body, wire) {
    var ov = doc.getElementById(id); if (ov) ov.remove();
    ov = doc.createElement('div'); ov.id = id; ov.className = 'oot-sheet-ov oab-ov';
    ov.innerHTML = '<div class="onb-card oot-sheet-card oab-card" role="dialog" aria-label="' + esc(title) + '"><div class="oab-head"><div class="onb-brand">' + esc(title) + '</div>' + call('_ootCloseBtn', 'inv-close oab-close') + '</div>' + body + '</div>';
    doc.body.appendChild(ov); ov.style.display = 'flex';
    ov.querySelector('.oab-close').onclick = function () { ov.remove(); };
    wire(ov); return ov;
  }
  function ticks(list, ticked) { return list.map(function (b) { return '<label class="med-check"><input type="checkbox" class="oab-band" value="' + esc(b.bandId) + '"' + (ticked(b) ? ' checked' : '') + '> ' + esc(b.name || 'Band') + '</label>'; }).join(''); }
  function picked(ov) { return Array.prototype.map.call(ov.querySelectorAll('.oab-band:checked'), function (c) { return c.value; }); }
  var LINE = 'They see only that you\u2019re busy and when. The app never shows them which band, what it is or where.';
  function calendarFree() {
    var sc = doc.getElementById('sc-cal'); if (!sc || !sc.classList.contains('on')) return false;
    return !Array.prototype.some.call(doc.querySelectorAll('.oot-sheet-ov,.ov.on:not(.oot-docked),.oot-action-backdrop,#reh-sheet,#app-confirm,#oot-onboard,' + (W._ootCalPane && W._ootCalPane() ? '#cal-drawer[data-tapped]' : '#cal-drawer')), function (x) { return x.getClientRects().length > 0; });
  }
  /** On the Calendar with nothing open on it (a day included), once, for each band I'm a member of that would learn something.
   *  Never a band I only sub in. */
  function maybeAsk() {
    if (S.asking || S.laterAsk || !on() || !S.prefsIn || !calendarFree() || !sure(myBands())) return;
    var full = myBands().filter(function (b) { return b.role !== 'guest'; }), open = full.filter(function (b) { return S.asked.indexOf(String(b.bandId)) < 0; });
    if (!open.length) return;
    var could = A.busyFor(flat(full.map(function (b) { return itemsOf(b.bandId); })), open.map(function (b) { return String(b.bandId); }), today());
    open = open.filter(function (b) { return Object.keys(could[b.bandId] || {}).length; }); if (!open.length) return;
    S.asking = true;
    // Another phone may have answered already, and a phone's own copy wouldn't know yet.
    db().collection('users').doc(uid()).collection('personal').doc(ASKED).get({ source: 'server' }).then(function (s) {
      S.asking = false; if (s.exists) { S.asked = (s.data().shareWith || []).map(String); open = open.filter(function (b) { return S.asked.indexOf(String(b.bandId)) < 0; }); }
      if (open.length && calendarFree()) ask(open);
    }, function () { S.asking = false; });
  }
  /** Calendar was just opened: everything may have loaded while another tab was up, so nothing else would ask. */
  function opened() { later('ask', 900, maybeAsk); }
  function ask(list) {
    var one = list.length === 1;
    S.laterAsk = true;
    sheet('oab-ask', 'Busy with another band', '<div class="oab-q">' + (one ? 'Let ' + esc(list[0].name) + ' see when you\u2019re booked with another band?' : 'Let your bands see when you\u2019re booked with another band?') + '</div>' +
      (one ? '' : '<div class="oab-ticks">' + ticks(list, function () { return true; }) + '</div>') +
      '<div class="onb-muted oab-line">' + LINE + ' Change it any time in Calendar \u22ee \u2192 My other bands.</div>' +
      '<div class="oot-acts oab-acts">' + call('_ootBtn', 'secondary', 'Don\u2019t share', 'oab-no') + call('_ootBtn', 'primary', 'Share busy times', 'oab-yes') + '</div>', function (ov) {
      var ids = list.map(function (b) { return String(b.bandId); });
      var done = function (yes) {
        ov.remove();
        save(S.yes.filter(function (x) { return ids.indexOf(x) < 0; }).concat(yes), S.asked.concat(ids)).then(function () {
          call('toast', yes.length ? yes.map(name).join(' and ') + (yes.length === 1 ? ' sees' : ' see') + ' only that you\u2019re busy, and when.' : 'Not shared. Only you see your other bands\u2019 dates.', { tone: 'success', duration: 4500 });
        }, function () { S.laterAsk = false; call('toast', 'Not saved. Check your signal and try again.', { tone: 'error' }); });
      };
      ov.querySelector('.oab-yes').onclick = function () { var p = one ? ids : picked(ov); done(p); };
      ov.querySelector('.oab-no').onclick = function () { done([]); };
      ov.querySelector('.oab-close').onclick = function () { ov.remove(); };   // no answer: asked again the next time the app opens
      var sync2 = function () { ov.querySelector('.oab-yes').disabled = !one && !picked(ov).length; };
      Array.prototype.forEach.call(ov.querySelectorAll('.oab-band'), function (c) { c.onchange = sync2; });
    });
  }

  // ── Calendar ⋮ → My other bands ──
  function menuItem() {
    if (!on() || myBands().length < 2) return null;
    var n = S.yes.filter(bandOf).length;
    return { k: 'otherbands', t: 'My other bands', sub: (shown() ? 'Shown on your calendar' : 'Hidden on this phone') + (n ? ' \u00b7 busy times shared' : ' \u00b7 busy times not shared'), fn: settings };
  }
  function settings() {
    var list = myBands();
    sheet('oab-settings', 'My other bands', '<label class="med-check oab-show"><input type="checkbox" class="oab-on"' + (shown() ? ' checked' : '') + '> Show my other bands\u2019 dates on my calendar</label>' +
      '<div class="onb-muted oab-line">Only you see them. This is for this phone.</div>' +
      '<h3 class="oab-sub">Who sees when you\u2019re busy with another band</h3><div class="oab-ticks">' + ticks(list, function (b) { return S.yes.indexOf(String(b.bandId)) >= 0; }) + '</div>' +
      '<div class="onb-muted oab-line">' + LINE + ' Gigs on hold aren\u2019t shared. New dates reach them when you open the app.</div>' +
      '<div class="oot-acts oab-acts">' + call('_ootBtn', 'primary', 'Save', 'oab-save') + '</div>', function (ov) {
      ov.querySelector('.oab-save').onclick = function () {
        var ids = list.map(function (b) { return String(b.bandId); }), yes = picked(ov);
        try { W.localStorage.setItem(SHOW, ov.querySelector('.oab-on').checked ? 'on' : 'off'); } catch (e) {}
        ov.querySelector('.oab-save').disabled = true;
        save(yes, S.asked.filter(function (x) { return ids.indexOf(x) < 0; }).concat(ids)).then(function () { ov.remove(); call('toast', 'Saved', { tone: 'success' }); },
          function () { ov.querySelector('.oab-save').disabled = false; call('toast', 'Not saved. Check your signal and try again.', { tone: 'error' }); });
        if (!W.navigator.onLine) { ov.remove(); call('toast', 'Saved on this phone. Your bands see the change when you\u2019re back online.', { tone: 'info', duration: 4500 }); }
      };
      if (W._ootSaveWatch) W._ootSaveWatch(ov, { save: '.oab-save', close: '.oab-close' });
    });
  }

  // ── On the calendar ──
  function visible() { return on() && shown() ? theirs() : []; }
  function clashKeys(list) {
    var own = itemsOf(here()).filter(function (x) { return !x.canceled; }), all = own.concat(theirs(), personal()), out = {};
    (list || all).forEach(function (x) { if (A.clashes(x, all).some(function (c) { return c.level === 'overlap' && !(c.item.bandId === x.bandId); })) out[x.key] = true; });
    return out;
  }
  function mark(id, size) { var m = A.marks(myBands())[id] || ''; return '<span class="oab-mark' + (size ? ' ' + size : '') + '" aria-hidden="true">' + esc(m) + '</span>'; }
  function whenText(x) { return x.kind === 'gig' ? (x.loadin ? 'Load-in ' + A.clock(x.loadin) : x.sc ? 'Sound check ' + A.clock(x.sc) : x.settime ? 'Show ' + A.clock(x.settime) : 'Time TBD') : (A.clock(x.start) ? A.clock(x.start) + (A.clock(x.end) ? '\u2013' + A.clock(x.end) : '') : 'Time TBD'); }
  function order(x) { var m = A.mins(x.start); return m == null ? 9999 : m; }
  /** Agenda rows: time · title and band · the usual Gig or Rehearsal chip. Upcoming only: past dates belong to each band's own list. */
  function rows() {
    if (W._ootAgendaPast) return [];
    var f = W._evlFilters || {}, bad = clashKeys();
    return visible().filter(function (x) { return f[x.kind] !== false; }).map(function (x) {
      return { id: 'ob-' + x.key, date: x.date, kind: 'otherband', evt: x.kind, title: x.title, time: whenText(x), min: order(x), sub: name(x.bandId), hold: x.hold, clash: !!bad[x.key],
        chip: W.OOT_EVT.chip(x.kind, 'ag-type', 15), bandHtml: mark(x.bandId) + '<span class="oab-bn">' + esc(name(x.bandId)) + '</span>', open: function () { openSheet(x.key); } };
    });
  }
  /** Whether one of this band's own events crosses another of my dates (Agenda and the day). */
  function ownClash(evId) { return !!(on() && clashKeys(itemsOf(here()).filter(function (x) { return String(x.id) === String(evId) && !x.canceled; }))[here() + '/' + evId]); }
  function onDay(ds) { return visible().filter(function (x) { return x.date === ds; }).sort(function (a, b) { return order(a) - order(b); }); }
  /** The day's list takes these beside its own events (js/oot-app.js _ootDayItems). */
  function dayItems(ds) { return onDay(ds).map(function (x) { return { id: 'ob-' + x.key, type: 'otherband', date: ds, title: x.title, _other: x, _min: order(x) }; }); }
  /** Month: a small tile with the band's letters; several that day: the first, and how many. */
  function pip(ds, small) {
    var l = onDay(ds); if (!l.length) return '';
    var label = l.map(function (x) { return name(x.bandId) + ': ' + (x.kind === 'gig' ? 'gig' : 'rehearsal'); }).join(', ');
    return '<div class="oab-pip" role="img" title="' + esc(label) + '" aria-label="' + esc(label) + '">' + mark(l[0].bandId, small ? 'sm' : '') + (l.length > 1 ? '<span class="oab-n">' + l.length + '</span>' : '') + '</div>';
  }
  function card(e) {
    var x = e._other, b = doc.createElement('button'), bad = clashKeys([x])[x.key]; b.type = 'button'; b.className = 'oab-day';
    b.innerHTML = mark(x.bandId, 'lg') + '<span class="oab-dt"><span class="oab-dk">' + esc(name(x.bandId)) + '</span><b>' + esc(x.title) + '</b><span>' + esc(whenText(x)) + '</span></span>' + (bad ? clashTag() : '') + W.OOT_EVT.chip(x.kind, '', 14);
    b.setAttribute('aria-label', [name(x.bandId), x.title, x.kind === 'gig' ? 'Gig' : 'Rehearsal', whenText(x), bad ? 'clashes with another of your dates' : ''].filter(Boolean).join(', '));
    b.onclick = function (ev) { ev.stopPropagation(); openSheet(x.key); };
    return b;
  }
  function clashTag() { return '<span class="oab-clash">Clash</span>'; }
  /** The calendar key names another band's tile only for someone who has one. `off`: signed out or no longer in a band. */
  function key(off) {
    var row = doc.querySelector('#cal-legend-panel .cal-legend-otherband'), after = doc.querySelector('#cal-legend-panel .cal-legend-busy'), want = !off && on() && myBands().length > 1;
    if (row && !want) row.remove(); else if (!row && want && after) after.insertAdjacentHTML('afterend', legend());
  }
  function legend() { return '<span class="cal-legend-item cal-legend-otherband"><span class="cal-legend-ico">' + '<span class="oab-mark" aria-hidden="true">AB</span></span><span class="cal-legend-l">Another band of yours</span></span>'; }

  function openSheet(key) {
    var x = theirs().filter(function (i) { return i.key === key; })[0]; if (!x) { call('toast', 'That date isn\u2019t on the calendar any more.', { tone: 'info' }); return; }
    var bn = name(x.bandId), line = function (k, v) { return v ? '<div class="oab-row"><span>' + k + '</span><b>' + esc(v) + '</b></div>' : ''; };
    var hits = A.clashes(x, itemsOf(here()).concat(theirs(), personal())).filter(function (c) { return c.level === 'overlap'; });
    sheet('oab-date', bn, '<div class="oab-title">' + W.OOT_EVT.icon(x.kind, 20) + '<b>' + esc(x.title) + '</b>' + (x.hold ? '<span class="oab-hold">On hold</span>' : '') + '</div>' +
      line('Date', pretty(x.date)) + (x.kind === 'gig' ? line('Load-in', A.clock(x.loadin)) + line('Sound check', A.clock(x.sc)) + line('Show', A.clock(x.settime)) + (order(x) === 9999 ? line('Time', 'Not set yet') : '') : line('Time', order(x) === 9999 ? 'Not set yet' : A.clock(x.start) + (A.clock(x.end) ? '\u2013' + A.clock(x.end) : ''))) + line('Where', x.venue) +
      hits.map(function (c) { return '<div class="oab-note is-clash">Clash: ' + esc(A.line(c, name)) + '</div>'; }).join('') +
      '<div class="onb-muted oab-line">Only you see this here, not ' + esc(call('_ootBandName') || 'this band') + '.' + stale() + '</div>' +
      '<div class="oot-acts oab-acts">' + call('_ootBtn', 'primary', 'Open in ' + esc(bn), 'oab-open') + '</div>', function (ov) {
      ov.querySelector('.oab-open').onclick = function () { ov.remove(); go(x); };
    });
  }
  function go(x) {
    var b = bandOf(x.bandId); if (!b) return;
    try { call('closeDayDrawer'); } catch (e) {}
    call('toast', 'Switched to ' + b.name, { tone: 'info', duration: 3000 }); call('_ootOnbOpenBand', b);
    var n = 0; (function wait() {
      if (here() === String(x.bandId) && (W.events || []).some(function (e) { return String(e.id) === String(x.id); })) {
        var p = x.date.split('-'); W.CY = +p[0]; W.CM = +p[1] - 1; W._ootCalSelDate = x.date;
        call('_gotoTab', 'cal'); call('rCal'); setTimeout(function () { call('editEv', x.id); }, 250);
      } else if (++n < 80) setTimeout(wait, 250);
    })();
  }

  // ── Before I say yes to a date ──
  function stale() { return W.navigator.onLine && sure(others()) ? '' : ' No fresh signal, so this may be out of date.'; }
  function hits(want) { return on() && myBands().length ? A.clashes(want, theirs().concat(personal())) : []; }
  /** Bandmates and my own dates for one date, as quiet lines. mates: also who's busy here and who has shared nothing. */
  function notes(want, mates) {
    if (!on() || !/^\d{4}-\d\d-\d\d$/.test(want.date || '') || want.date < today()) return '';
    var out = hits(want).map(function (c) { return '<div class="oab-note' + (c.level === 'overlap' ? ' is-clash' : '') + '" data-level="' + c.level + '">' + (c.level === 'overlap' ? '<b>Clash.</b> ' : '') + esc(A.line(c, name)) + '</div>'; });
    if (others().length && !(W.navigator.onLine && sure(others()))) out.push('<div class="oab-note is-quiet">Your other bands\u2019 dates may be out of date (no fresh signal).</div>');
    if (mates && W.OOT_BUSY_MARK) {
      var busy = call('_ootBusyOn', want.date) || [], seen = {}, me = String(W.ME == null ? '' : W.ME);
      busy.forEach(function (b) { seen[String(b.memberId)] = true; out.push('<div class="oab-note is-mate">' + esc(W.OOT_BUSY_MARK.conflictLine(W.OOT_BUSY_MARK.memberOf(W.members, b.memberId), b).replace(' that day', '')) + '</div>'); });
      var rest = (W.members || []).filter(function (m) { return (call('_ootRehVoterIds') || []).map(String).indexOf(String(m.id)) >= 0 && String(m.id) !== me && !seen[String(m.id)]; }).map(function (m) { return String(m.name || '').trim().split(/\s+/)[0]; });
      if (rest.length) out.push('<div class="oab-note is-quiet">' + esc(A.nothingShared(rest)) + '</div>');
    }
    return out.join('');
  }
  var live = [];   // the note boxes on screen: { el, get, mates }
  function watch(el, get, mates) { var n = { el: el, get: get, mates: mates }; live.push(n); el._redraw = function () { draw(n); }; draw(n); return el; }
  function draw(n) { var h = notes(n.get(), n.mates); if (n.html !== h) { n.html = h; n.el.innerHTML = h; n.el.hidden = !h; } }
  function refreshNotes() { live = live.filter(function (n) { return n.el.isConnected; }); live.forEach(draw); }
  function box() { var d = doc.createElement('div'); d.className = 'oab-notes'; d.setAttribute('role', 'status'); return d; }
  /** Under the date of the gig and rehearsal forms; redrawn as the date or a time changes. */
  function form(kind, evId) {
    var g = function (id) { return (doc.getElementById(id) || {}).value || ''; }, gig = kind === 'gig', date = doc.getElementById(gig ? 'gd-date' : 'rh-date'); if (!on() || !date) return;
    var host = date.closest('#gd-body > *') || date.parentNode, old = doc.querySelector('#gd-body .oab-notes'); if (old) old.remove();
    var el = box(); host.parentNode.insertBefore(el, host.nextSibling);
    var get = function () { return Object.assign({ key: evId ? here() + '/' + evId : '', bandId: here(), kind: kind, date: g(date.id) }, gig ? { start: g('gd-loadin') || g('gd-sc') || g('gd-settime'), end: '' } : { start: g('rh-start'), end: g('rh-end') }); };
    watch(el, get, true);
    var body = doc.getElementById('gd-body'); if (body && !body._oab) { body._oab = true; ['input', 'change', 'focusout'].forEach(function (t) { body.addEventListener(t, function () { later('form', 60, refreshNotes); }); }); }
  }
  /** Under one date of a proposal, a vote or a gig offer. */
  function under(get, mates) { var el = box(); return watch(el, get, mates); }
  /**
   * Asks first when the times cross one of my other dates; goes straight on otherwise. wants: one or more dates.
   * Resolves true to go on. o: { ok, cancel }.
   */
  var said = {};
  function check(wants, o) {
    var found = []; o = o || {};
    [].concat(wants).forEach(function (w) { hits(w).forEach(function (c) { if (c.level === 'overlap') found.push({ w: w, c: c }); }); });
    var key = JSON.stringify(found.map(function (f) { return [f.w.date, f.w.start, f.c.item.key, f.c.item.start]; }));
    if (!found.length || said[key]) return Promise.resolve(true);
    var days = {}; found.forEach(function (f) { days[f.w.date] = true; });
    return Promise.resolve(call('appConfirm', { title: Object.keys(days).length === 1 ? 'You\u2019re already booked ' + pretty(found[0].w.date) : 'You\u2019re already booked on ' + Object.keys(days).length + ' of these dates',
      message: found.map(function (f) { return (Object.keys(days).length > 1 ? pretty(f.w.date) + ': ' : '') + A.line(f.c, name); }).join('\n') + (stale() ? '\n\n' + stale().trim() : ''),
      destructive: true, icon: 'conflict', preferCancel: true, okLabel: o.ok || 'Book anyway', cancelLabel: o.cancel || 'Go back' })).then(function (yes) { if (yes) said[key] = true; return !!yes; });
  }

  // ── Looks: the band's letters on a slate-blue tile, so another band is never mistaken for this band's gold or blue ──
  var L = 'body.light ', css = [
    '.oab-mark{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;min-width:20px;height:17px;padding:0 3px;box-sizing:border-box;border-radius:5px;background:#24405f;border:1px solid #8fb4dc;color:#fff;font:800 10.5px/1 "Exo 2",system-ui,sans-serif;letter-spacing:.2px}',
    '.oab-mark.sm{min-width:17px;height:14px;font-size:9px;padding:0 2px;border-radius:4px}.oab-mark.lg{min-width:34px;height:30px;font-size:14px;border-radius:8px}',
    L + '.oab-mark{background:#dfe9f5;border-color:#4b6d94;color:#1d3a5c}',
    '.oab-pip{position:relative;display:inline-flex;align-items:flex-end;gap:1px;line-height:1}.oab-n{font:800 9.5px/1 "Exo 2",system-ui,sans-serif;color:#eef2f7}' + L + '.oab-n{color:#1d3a5c}',
    '#cal-agenda .ag-band{display:flex;align-items:center;gap:5px;min-width:0;flex:1 0 100%;font-size:13px;font-weight:600;color:#bcd2ec}#cal-agenda .ag-k-otherband .ag-n{flex-wrap:wrap;row-gap:3px}.oab-bn{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' + L + '#cal-agenda .ag-band{color:#33506f}',
    'body.oot-band-mode #cal-agenda .ag-dhead.ag-otherband{background:#33567d;color:#fff}' + L + '.oot-band-mode #cal-agenda .ag-dhead.ag-otherband{background:#c9d9eb;color:#17324f}',
    '#cal-agenda .ag-k-otherband .ag-t{color:#dfe9f5}' + L + '#cal-agenda .ag-k-otherband .ag-t{color:#1d3a5c}',
    '.oab-clash{flex:0 0 auto;display:inline-block;font-size:12px;font-weight:700;line-height:1.3;border:1px solid #ff7a86;color:#ffc2c8;background:rgba(255,71,87,.16);border-radius:8px;padding:1px 7px}' + L + '.oab-clash{color:#a00d25;border-color:#c8102e;background:#ffeef0}',
    '.oab-day{display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:9px 11px;margin:0 0 7px;border-radius:10px;border:1px solid #4d7199;background:linear-gradient(135deg,#1b334f,#0c1a2d);color:#fff;cursor:pointer;font-family:inherit}',
    '.oab-dt{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;font-size:13px;color:#d3e0f0}.oab-dt b{font-size:14px;color:#fff;overflow-wrap:anywhere}.oab-dk{font-weight:700;color:#bcd2ec}',
    L + '.oab-day{background:#f2f7fc;border-color:#8aa7c6}' + L + '.oab-dt{color:#40566f}' + L + '.oab-dt b{color:#14263b}' + L + '.oab-dk{color:#33506f}',
    '.oab-head{display:flex;align-items:center;gap:8px}.oab-head .onb-brand{flex:1;margin:0;min-width:0;overflow-wrap:anywhere}.oab-q{font-size:17px;line-height:1.35;font-weight:700;color:#fff;margin:12px 0 4px}.oab-line{font-size:13px !important;line-height:1.45;margin:10px 0 14px !important}',
    '.oab-card .med-check{font-size:15px;min-height:40px;align-items:center}.oab-card .med-check input{width:20px;height:20px;margin:0;flex:0 0 auto}.oab-sub{margin:14px 0 4px;font-size:14px;font-weight:700;color:#f5c518}' + L + '.oab-sub{color:#7a5600}' + '.oab-acts{display:flex;gap:10px;flex-wrap:wrap}.oab-acts>button{flex:1 1 130px}',
    '.oab-title{display:flex;align-items:center;gap:8px;margin:12px 0 8px;font-size:18px;color:#fff}.oab-title b{min-width:0;overflow-wrap:anywhere}.oab-hold{font-size:12px;border:1px solid #ffb020;color:#ffc45c;border-radius:8px;padding:1px 7px}',
    '.oab-row{display:flex;gap:12px;padding:6px 0;border-top:1px solid rgba(143,180,220,.2);font-size:14px;color:#aebfd6}.oab-row span{flex:0 0 92px}.oab-row b{flex:1;color:#fff;font-weight:600;overflow-wrap:anywhere}',
    '.oab-notes{margin:2px 0 10px}.oab-notes[hidden]{display:none}.oab-note{font-size:13px;line-height:1.4;color:#d3e0f0;margin:4px 0}.oab-note.is-clash{color:#ffc2c8;border-left:3px solid #ff4757;padding:2px 0 2px 8px}.oab-note.is-mate{color:#e6eaf0}.oab-note.is-quiet{color:#a9bad1}',
    L + '.oab-note{color:#2b4059}' + L + '.oab-note.is-mate{color:#1d3147}' + L + '.oab-note.is-clash{color:#a00d25}' + L + '.oab-note.is-quiet{color:#526780}',
    L + '.oab-q,' + L + '.oab-title,' + L + '.oab-row b{color:#14263b}' + L + '.oab-row{color:#526780;border-top-color:#cfdbe9}' + L + '.oab-hold{color:#7a4a00;border-color:#b87400}'
  ].join('\n');
  function style() { if (doc.getElementById('oot-oab-css')) return; var st = doc.createElement('style'); st.id = 'oot-oab-css'; st.textContent = css; doc.head.appendChild(st); }
  style();
  ['online', 'offline'].forEach(function (t) { W.addEventListener(t, function () { if (S.uid) changed(); }); });

  W.OOT_ALL_BANDS_UI = { start: start, stop: stop, pref: pref, prefsLoaded: prefsLoaded, opened: opened, rows: rows, ownClash: ownClash, clashTag: clashTag, dayItems: dayItems, card: card, pip: pip, key: key, mark: mark,
    menuItem: menuItem, settings: settings, openSheet: openSheet, form: form, under: under, check: check };
})(window);
