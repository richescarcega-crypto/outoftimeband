/**
 * PAY-TERMS (Rich, Dec 24, requests 425 / 427 / 428): what the venue agreed to pay for a gig, and whether it has.
 *
 *   - Edit gig and New gig: a "Payment · private" section under Booking, for owners and admins only. Collapsed to
 *     "+ Add payment terms" when empty. Fee (Flat · Each · Door % · No fee · TBD), deposit (amount, due, Received),
 *     balance (Night of · Net N · Check mailed · Other), how (Cash · Check · Venmo · Zelle · Invoice · Other), who
 *     collects, payment notes, and an optional "Show each player their own pay" with an amount per person.
 *   - Stored leader-only in bands/{b}/gigPrivate/{gigId}.terms (js/oot-app.js _ootGigDetailsGuard takes `terms` off
 *     every band-wide gig save and writes it here; the rules refuse `terms` on gigdetails). Each player's own figure,
 *     when shown, is bands/{b}/gigPay/{gigId}_{memberId}, which only that player and the leaders can read (the same
 *     pattern as PAY-PRIVATE's payShares). A player never sees the fee, the gross or anyone else's figure.
 *   - Gig details (leaders): a Payment card with a status pill (TBD · Agreed · Deposit in · Waiting on venue ·
 *     Overdue · Received · Paid out), worked out from the terms and today's date (never stored), one summary, and
 *     Mark payment received (amount, date, how; partial payments allowed). Fully received sets the gig's booking to
 *     Paid, so the band has one "Paid".
 *   - Gig details (a player): "Your pay: $240 · paid night of", only when the leader turned it on for them.
 *   - Needs my attention (leaders): "<venue> hasn't paid — $800, due Dec 5" when overdue, and "Deposit due from
 *     <venue>" when a deposit is due within three days or late. In the app only (no scheduled phone alerts on Spark).
 *   - Cancel gig with a deposit in asks what happened to it (Kept · Refunded · Cancellation fee); Delete gig with
 *     money received warns and offers Cancel gig instead.
 *
 * Dates are local calendar days ('YYYY-MM-DD'), compared as strings and moved with UTC arithmetic, so a phone's time
 * zone or a daylight-saving change never shifts a due date. The pure part (top) is unit-tested in
 * workspace-proof/test/pay-terms.unit.test.mjs; the rest uses index.html's globals (events, gigDetails, ME, db, …).
 */
(function (root) {
  'use strict';

  // ── Pure ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  var FEES = [['flat', 'Flat'], ['each', 'Each'], ['door', 'Door %'], ['none', 'No fee'], ['tbd', 'TBD']];
  var BALANCE = [['night', 'Night of'], ['net', 'Net'], ['mailed', 'Check mailed'], ['other', 'Other']];
  // The Pay tab's own method keys (js/oot-pay-ledger.js METHODS), plus Invoice for a venue that pays one.
  var HOW = [['cash', 'Cash'], ['check', 'Check'], ['venmo', 'Venmo'], ['zelle', 'Zelle'], ['invoice', 'Invoice'], ['other', 'Other']];
  var KEYS = ['v', 'fee', 'cents', 'players', 'pct', 'depCents', 'depDue', 'depIn', 'bal', 'net', 'how', 'collects', 'notes', 'showOwn', 'own', 'recv', 'done', 'cancel', 'updatedAt', 'updatedBy'];
  var STATUS = {
    tbd: 'TBD', agreed: 'Agreed', deposit: 'Deposit in', waiting: 'Waiting on venue', overdue: 'Overdue',
    received: 'Received', paidout: 'Paid out', nofee: 'No fee'
  };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function int(v) { var n = Math.round(Number(v)); return isFinite(n) ? n : 0; }
  function isDay(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }
  function label(list, k) { for (var i = 0; i < list.length; i++) if (list[i][0] === k) return list[i][1]; return ''; }
  /** Whole dollars when they are whole: $1,200 · $1,200.50. */
  function money(c) {
    c = int(c);
    var neg = c < 0; c = Math.abs(c);
    var d = String(Math.floor(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + '$' + d + (c % 100 ? '.' + String(c % 100).padStart(2, '0') : '');
  }
  /** "1,200" / "$1200.5" → cents; blank or nonsense → 0. */
  function toCents(v) {
    if (v == null || v === '') return 0;
    var n = typeof v === 'number' ? v : Number(String(v).replace(/[$,\s]/g, ''));
    return isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
  }
  /** Cents → what an amount box shows ("1200", "1200.50", "" for none). */
  function inputText(c) { c = int(c); if (!c) return ''; return Math.floor(c / 100) + (c % 100 ? '.' + String(c % 100).padStart(2, '0') : ''); }
  /** A local calendar day plus n days (UTC arithmetic on the day itself, so no time zone can move it). */
  function addDays(day, n) {
    if (!isDay(day)) return '';
    var t = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10) + int(n));
    return new Date(t).toISOString().slice(0, 10);
  }
  /** 'YYYY-MM-DD' → "Dec 5". */
  function shortDay(day) { return isDay(day) ? MONTHS[+day.slice(5, 7) - 1] + ' ' + (+day.slice(8, 10)) : ''; }
  /** Today on this phone, as its own calendar day. */
  function todayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  /** Terms as saved: known keys only, right types, notes capped at 500. null when there's nothing to keep. */
  function normalize(t) {
    if (!t || typeof t !== 'object') return null;
    var o = { v: 1 };
    o.fee = label(FEES, t.fee) ? t.fee : 'flat';
    o.cents = Math.max(0, int(t.cents));
    if (o.fee === 'each') o.players = Math.max(1, Math.min(99, int(t.players) || 1));
    if (o.fee === 'door') o.pct = Math.max(0, Math.min(100, Math.round(Number(t.pct) * 10) / 10 || 0));
    if (o.fee === 'none' || o.fee === 'tbd') o.cents = 0;
    o.depCents = o.fee === 'none' ? 0 : Math.max(0, int(t.depCents));
    o.depDue = o.depCents && isDay(t.depDue) ? t.depDue : '';
    o.depIn = o.depCents && isDay(t.depIn) ? t.depIn : '';
    o.bal = label(BALANCE, t.bal) ? t.bal : 'night';
    if (o.bal === 'net') o.net = Math.max(1, Math.min(180, int(t.net) || 15));
    o.how = label(HOW, t.how) ? t.how : '';
    o.collects = String(t.collects || '').slice(0, 80);
    o.notes = String(t.notes || '').slice(0, 500);
    o.showOwn = !!t.showOwn;
    o.own = {};
    if (t.own && typeof t.own === 'object') Object.keys(t.own).forEach(function (k) { var c = int(t.own[k]); if (c > 0 && /^[^\/]{1,80}$/.test(k)) o.own[k] = c; });
    o.recv = (Array.isArray(t.recv) ? t.recv : []).filter(function (r) { return r && int(r.cents) > 0; }).slice(-20).map(function (r) {
      return { cents: int(r.cents), on: isDay(r.on) ? r.on : '', how: label(HOW, r.how) ? r.how : '' };
    });
    o.done = !!t.done;
    if (t.cancel && typeof t.cancel === 'object' && /^(kept|refunded|fee)$/.test(t.cancel.dep)) o.cancel = { dep: t.cancel.dep, cents: t.cancel.dep === 'fee' ? Math.max(0, int(t.cancel.cents)) : 0 };
    if (t.updatedAt) o.updatedAt = int(t.updatedAt);
    if (t.updatedBy) o.updatedBy = String(t.updatedBy).slice(0, 80);
    return o;
  }
  /** Nothing a leader typed: no fee, no deposit, no notes, no pay lines, nothing received. */
  function isEmpty(t) {
    if (!t) return true;
    return t.fee !== 'none' && t.fee !== 'tbd' && !int(t.cents) && !int(t.depCents) && !String(t.notes || '').trim() && !(t.recv && t.recv.length) && !(t.showOwn && Object.keys(t.own || {}).length) && !(t.fee === 'door' && Number(t.pct) > 0);
  }
  /** What the venue owes in all (0 when unknown: TBD, a door deal with no guarantee, or no fee). */
  function agreed(t) {
    if (!t) return 0;
    if (t.fee === 'flat' || t.fee === 'door') return int(t.cents);
    if (t.fee === 'each') return int(t.cents) * Math.max(1, int(t.players) || 1);
    return 0;
  }
  /** Received so far: the deposit once it's in, plus every payment marked received. */
  function received(t) {
    if (!t) return 0;
    return (t.depIn ? int(t.depCents) : 0) + (t.recv || []).reduce(function (a, r) { return a + int(r && r.cents); }, 0);
  }
  function balance(t) { return Math.max(0, agreed(t) - received(t)); }
  /** When the balance is due: night of = the gig's day; Net N = N days after; a mailed check = 14 days; Other = no date. */
  function dueDay(t, gigDay) {
    if (!t || !isDay(gigDay)) return '';
    if (t.bal === 'net') return addDays(gigDay, int(t.net) || 15);
    if (t.bal === 'mailed') return addDays(gigDay, 14);
    if (t.bal === 'other') return '';
    return gigDay;
  }
  /**
   * The Payment pill, worked out (never stored): ctx { gigDay, today, paidOut }.
   * → { key, label } or null (no terms).
   */
  function status(t, ctx) {
    if (!t) return null;
    ctx = ctx || {};
    var today = ctx.today || todayKey(), gig = ctx.gigDay || '';
    var k;
    if (ctx.paidOut) k = 'paidout';
    else if (t.done) k = 'received';
    else if (t.fee === 'none') k = 'nofee';
    else if (!isDay(gig) || today <= gig) k = t.fee === 'tbd' ? 'tbd' : (t.depIn ? 'deposit' : 'agreed');
    else { var due = dueDay(t, gig); k = due && today > due ? 'overdue' : 'waiting'; }
    return { key: k, label: STATUS[k] };
  }
  function whenText(t) {
    if (!t) return '';
    if (t.bal === 'night') return 'paid night of';
    if (t.bal === 'net') return 'paid within ' + (int(t.net) || 15) + ' days';
    if (t.bal === 'mailed') return 'check mailed';
    return '';
  }
  function feeText(t) {
    if (!t) return '';
    if (t.fee === 'none') return 'No fee';
    if (t.fee === 'tbd') return 'Fee TBD';
    if (t.fee === 'each') return money(t.cents) + ' each × ' + (int(t.players) || 1) + ' = ' + money(agreed(t));
    if (t.fee === 'door') return (Number(t.pct) || 0) + '% of the door' + (int(t.cents) ? ' · ' + money(t.cents) + ' guaranteed' : '');
    return money(t.cents) + ' flat';
  }
  /**
   * The Payment card's lines (leaders): fee · when · how; the deposit; who collects; what's been received; a cancel.
   * names: { memberId: 'Pat' } for Collects.
   */
  function summary(t, ctx, names) {
    if (!t) return [];
    ctx = ctx || {}; names = names || {};
    var out = [];
    out.push([feeText(t), t.fee === 'none' ? '' : whenText(t), label(HOW, t.how).toLowerCase()].filter(Boolean).join(' · '));
    if (int(t.depCents)) out.push('Deposit ' + money(t.depCents) + (t.depIn ? ' ✓ ' + shortDay(t.depIn) : (t.depDue ? ' due ' + shortDay(t.depDue) : ' not in yet')) + (agreed(t) && !t.done ? ' · balance ' + money(balance(t)) : ''));
    var got = (t.recv || []).reduce(function (a, r) { return a + int(r.cents); }, 0);
    if (got) {
      var last = t.recv[t.recv.length - 1];
      out.push('Received ' + money(got) + (agreed(t) && !t.done && balance(t) ? ' · ' + money(balance(t)) + ' still to come' : '') + (last && last.on ? ' · ' + shortDay(last.on) : ''));
    } else if (!t.done && t.fee !== 'none') {
      var due = dueDay(t, ctx.gigDay);
      if (due && ctx.gigDay && (ctx.today || todayKey()) > ctx.gigDay) out.push((balance(t) ? money(balance(t)) + ' due ' : 'Due ') + shortDay(due));
    }
    if (t.collects) out.push('Collects: ' + (names[t.collects] || 'a former bandmate'));
    if (t.cancel) out.push('Gig canceled · deposit ' + (t.cancel.dep === 'fee' ? 'kept as a ' + money(t.cancel.cents) + ' cancellation fee' : t.cancel.dep));
    if (String(t.notes || '').trim()) out.push(String(t.notes).trim());
    return out;
  }
  /** A player's own line: "$240 · paid night of". */
  function ownText(cents, t) { return [money(cents), whenText(t)].filter(Boolean).join(' · '); }
  /** The per-player lines that should exist: { memberId: { gigId, to, cents, when, v } }. Empty when it's off. */
  function lineDocs(gigId, t) {
    var out = {};
    if (!t || !t.showOwn || !t.own) return out;
    Object.keys(t.own).forEach(function (m) { var c = int(t.own[m]); if (c > 0) out[m] = { gigId: String(gigId), to: String(m), cents: c, when: whenText(t).slice(0, 60), v: 1 }; });
    return out;
  }
  /** Suggested pay per player when the leader turns the lines on: Each = the per-musician fee; Flat = an even split, whole dollars. */
  function suggestOwn(t, n) {
    if (!t || !n) return 0;
    if (t.fee === 'each') return int(t.cents);
    if (t.fee === 'flat' && int(t.cents)) return Math.floor(int(t.cents) / n / 100) * 100;
    return 0;
  }
  /**
   * Needs my attention (leaders): for one gig → [{ kind: 'overdue'|'deposit', title, sub }].
   * gig: { id, title, venue, date, canceled }.
   */
  function attention(t, gig, today, paidOut) {
    if (!t || !gig || gig.canceled || t.fee === 'none') return [];
    today = today || todayKey();
    var who = gig.venue || gig.title || 'The venue', out = [];
    var st = status(t, { gigDay: gig.date, today: today, paidOut: paidOut });
    if (st && st.key === 'overdue') {
      var bal = balance(t);
      out.push({ kind: 'overdue', title: who + ' hasn\u2019t paid \u2014 ' + (bal ? money(bal) + ', ' : '') + 'due ' + shortDay(dueDay(t, gig.date)), sub: [gig.venue && gig.title !== gig.venue ? gig.title : '', shortDay(gig.date), STATUS.waiting].filter(Boolean).join(' · ') });
    }
    if (int(t.depCents) && !t.depIn && isDay(t.depDue) && today >= addDays(t.depDue, -3) && (!isDay(gig.date) || today <= gig.date)) {
      out.push({ kind: 'deposit', title: 'Deposit due from ' + who + ' \u2014 ' + money(t.depCents) + (today > t.depDue ? ', was due ' : ', due ') + shortDay(t.depDue), sub: [gig.title, shortDay(gig.date)].filter(Boolean).join(' · ') });
    }
    return out;
  }
  /** Split gig pay, pre-filled from the gig's terms: the money received, or what was agreed if none is marked yet. */
  function prefill(t, gig) {
    var got = received(t);
    return { gigId: String(gig && gig.id || ''), venue: String((gig && (gig.venue || gig.title)) || ''), date: String(gig && gig.date || ''), grossCents: got || agreed(t), from: got ? 'received' : 'agreed' };
  }

  var api = { FEES: FEES, BALANCE: BALANCE, HOW: HOW, KEYS: KEYS, STATUS: STATUS, money: money, toCents: toCents, inputText: inputText, addDays: addDays, shortDay: shortDay, todayKey: todayKey,
    normalize: normalize, isEmpty: isEmpty, agreed: agreed, received: received, balance: balance, dueDay: dueDay, status: status, whenText: whenText, feeText: feeText, summary: summary,
    ownText: ownText, lineDocs: lineDocs, suggestOwn: suggestOwn, attention: attention, prefill: prefill };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  if (!root || !root.document) return;
  root.OOT_PAY_TERMS = api;

  // ── In the app ───────────────────────────────────────────────────────────────────────────────────────────────────
  var W = root;
  function g(name) { return W[name]; }
  function call(name) { var f = W[name]; if (typeof f !== 'function') return undefined; return f.apply(null, [].slice.call(arguments, 1)); }
  function on() { try { return !!call('_ootIsBandMode'); } catch (e) { return false; } }
  function leader() { try { return on() && !!call('_ootIsBandAdmin'); } catch (e) { return false; } }
  // PAY-OPEN-SETTING (request 433): "Who sees the band's money" (js/oot-pay-open.js). open(): the band's setting;
  // openToMe(): I'm a musician (not a guest) in a band whose money is open, so I read the terms too (never change them).
  function open() { try { return !!(W.OOT_PAY_OPEN && W.OOT_PAY_OPEN.isOpen()); } catch (e) { return false; } }
  function openToMe() { try { return on() && !leader() && !!(W.OOT_PAY_OPEN && W.OOT_PAY_OPEN.openToMe()); } catch (e) { return false; } }
  function seesTerms() { return leader() || openToMe(); }
  /** The Payment section's title: "Payment · private" while only leaders see it, "Payment" when the band sees it. */
  function payTitle() { return open() ? 'Payment' : 'Payment \u00b7 private'; }
  /** New gig / Edit gig (leaders): who sees these terms, and Change (opens the band's setting). */
  function visLine() {
    return '<div class="pt-hint pt-vis" data-open="' + (open() ? 1 : 0) + '"><span class="pt-vis-t">' + esc(open() ? 'Every bandmate sees this' : 'Bandmates can\u2019t see this') + '</span> \u00b7 <button type="button" class="pt-vis-change">Change</button></div>';
  }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function me() { return String(typeof ME !== 'undefined' ? ME : ''); }
  function bandId() { try { return String(call('_ootBandIdNow') || ''); } catch (e) { return ''; } }
  function roster() { try { return call('_ootPayRoster') || []; } catch (e) { return []; } }
  function names() { var o = {}; roster().forEach(function (m) { o[String(m.id)] = String(m.name || '').split(/\s+/)[0] || m.name; }); return o; }
  function details(id) { var d = (typeof gigDetails !== 'undefined' && gigDetails) ? gigDetails[String(id)] : null; return d || {}; }
  function termsOf(id) { var t = details(id).terms; return t && typeof t === 'object' ? normalize(t) : null; }
  function paidOut(id) {
    var list = (typeof pay !== 'undefined' && pay) ? pay : [];
    var isGig = W.OOT_MONEY && OOT_MONEY.isGig ? OOT_MONEY.isGig : function (e) { return !e.kind || e.kind === 'gig'; };
    return list.some(function (e) { return e && isGig(e) && e.gigId != null && String(e.gigId) === String(id); });
  }
  function gigOf(ev) { var d = details(ev.id); return { id: String(ev.id), title: ev.title || 'Gig', venue: d.venue || ev.note || '', date: ev.date || '', canceled: !!(ev.canceled || d.canceled) }; }
  function seg(cls, list, cur, extra) {
    return '<div class="ob-seg fly-seg pt-seg ' + cls + '" role="group">' + list.map(function (x) {
      return '<button type="button" data-v="' + x[0] + '" aria-pressed="' + (cur === x[0]) + '">' + esc(x[1]) + '</button>';
    }).join('') + (extra || '') + '</div>';
  }
  function field(lbl, id, val, ph, attrs) {
    return '<div class="r366-gig-edit-field"><label class="r366-gig-label oot-form-label" for="' + id + '">' + esc(lbl) + '</label><input id="' + id + '" class="mi r366-gig-input" value="' + esc(val) + '" placeholder="' + esc(ph || '') + '"' + (attrs || '') + '></div>';
  }
  function lbl(text, id) { return '<div class="r366-gig-label oot-form-label pt-lbl"' + (id ? ' id="' + id + '"' : '') + '>' + esc(text) + '</div>'; }

  var css = [
    '#gd-body .oot-pt{margin:4px 0 14px;padding-top:12px;border-top:1px solid rgba(169,201,242,.22);}',
    'body.light #gd-body .oot-pt{border-top-color:#cfdcef;}',
    '#gd-body .oot-pt .pt-lbl{display:block;margin:10px 0 4px;}',
    '#gd-body .oot-pt .pt-head{margin-top:0;}',
    // PAY-OPEN-SETTING: "Bandmates can't see this · Change" under the section title (Change: a text button, 44 px tall).
    '#gd-body .oot-pt .pt-vis{display:block;margin:0 0 6px;}',
    // The gig form styles every button (padding, 8 px type): Change reads as a link in the line, at the line's size, and
    // its 44 px tap area comes from padding that doesn't push the line apart.
    '#gd-body .oot-pt button.pt-vis-change:not(#_1){display:inline;background:none!important;border:0!important;box-shadow:none!important;padding:13px 6px!important;margin:-13px -6px!important;min-height:0!important;height:auto!important;width:auto!important;color:var(--sh-link,#8fc1ff)!important;-webkit-text-fill-color:currentColor!important;font:inherit!important;font-weight:700!important;letter-spacing:0!important;text-transform:none!important;text-decoration:underline;text-underline-offset:3px;cursor:pointer;}',
    'body.light #gd-body .oot-pt button.pt-vis-change:not(#_1){color:#1d5fbf!important;}',
    '#gd-body .oot-pt .pt-hint{font-size:13px;line-height:1.35;color:var(--sh-muted,#c3d3ec);margin:2px 0 6px;}',
    'body.light #gd-body .oot-pt .pt-hint{color:var(--sh-muted,#4a5d7e);}',
    '#gd-body .oot-pt .pt-seg{flex-wrap:wrap;margin-top:0;}',
    '#gd-body .oot-pt .pt-seg button{min-height:40px;font-size:13px;flex:1 1 0;min-width:56px;}',
    ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5) #gd-body .oot-pt .pt-seg button[aria-pressed="true"]{background:var(--sh-icon,#b3d0f7) !important;border-color:var(--sh-icon,#b3d0f7) !important;color:var(--sh-bg,#0d2050) !important;-webkit-text-fill-color:var(--sh-bg,#0d2050) !important;}',
    '#gd-body .oot-pt .r366-gig-edit-grid{margin:8px 0 0;}',
    '#gd-body .oot-pt .pt-add{width:100%;min-height:44px;font-size:14px;letter-spacing:.3px;}',
    '#gd-body .oot-pt[data-open="0"] .pt-body,#gd-body .oot-pt[data-open="1"] .pt-closed{display:none;}',
    '#gd-body .oot-pt .pt-net{display:none;}',
    '#gd-body .oot-pt[data-bal="net"] .pt-net{display:block;}',
    '#gd-body .oot-pt[data-fee="none"] .pt-money,#gd-body .oot-pt[data-fee="tbd"] .pt-amt{display:none;}',
    '#gd-body .oot-pt:not([data-fee="each"]) .pt-players,#gd-body .oot-pt:not([data-fee="door"]) .pt-pct{display:none;}',
    '#gd-body .oot-pt select.r366-gig-input{width:100%;}',
    '#gd-body .oot-pt textarea.r366-gig-input{width:100%;box-sizing:border-box;}',
    // The toggle row: its own row, plain text (the gig form's gold small-caps label style is for field names).
    ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5):not(#_6) #gig-detail-modal #gd-body .oot-pt .pt-ownrow{display:flex !important;align-items:flex-start;gap:12px;margin:16px 0 6px !important;padding:12px 0 0 !important;border-top:1px solid rgba(169,201,242,.22);cursor:pointer;font:600 15px/1.35 "Exo 2",sans-serif !important;letter-spacing:0 !important;text-transform:none !important;color:var(--sh-value,#fff) !important;-webkit-text-fill-color:var(--sh-value,#fff) !important;}',
    ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5):not(#_6) #gig-detail-modal #gd-body .oot-pt .pt-ownrow input[type=checkbox]{width:22px !important;height:22px !important;min-height:0 !important;flex:0 0 auto;margin:1px 0 0 !important;padding:0 !important;accent-color:#f5c518;}',
    ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5):not(#_6) #gig-detail-modal #gd-body .oot-pt .pt-ownrow small{display:block;margin-top:2px;font:400 13px/1.35 "Exo 2",sans-serif !important;letter-spacing:0 !important;color:var(--sh-muted,#c3d3ec) !important;-webkit-text-fill-color:var(--sh-muted,#c3d3ec) !important;}',
    'body.light #gig-detail-modal #gd-body .oot-pt .pt-ownrow{border-top-color:#cfdcef;}',
    '#gd-body .oot-pt .pt-how{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;}',
    // Balance: two by two, so "Check mailed" reads whole at 14 px (SEG-TEXT-SIZE).
    '#gd-body .oot-pt .pt-bal{display:grid;grid-template-columns:repeat(2,1fr);gap:6px;}',
    ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5):not(#_6) #gig-detail-modal #gd-body .oot-pt .pt-seg{row-gap:6px !important;margin-bottom:12px !important;}',
    ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5):not(#_6) #gig-detail-modal #gd-body .oot-pt .pt-seg button{margin:0 !important;}',
    '#gd-body .oot-pt .pt-own{display:none;margin-top:4px;}',
    '#gd-body .oot-pt[data-own="1"] .pt-own{display:grid;}',
    '#gd-body .oot-pt .pt-remove{background:none;border:0;padding:10px 0 0;color:inherit;opacity:.85;text-decoration:underline;text-underline-offset:3px;font:600 13px "Exo 2",sans-serif;cursor:pointer;}',
    // Gig details card (leaders)
    '.oot-pt-card .pt-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;}',
    '.oot-pt-card .pt-sum div+div{margin-top:4px;}',
    '.oot-pt-card .pt-acts{display:grid;gap:8px;margin-top:12px;}',
    '.oot-pt-card .pt-acts button{min-height:44px;font-size:12px;}',
    // Mark payment received: the sheets' primary (filled gold) button, the card's one gold action.
    ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5) .oot-pt-card .pt-acts .pt-mark{background:var(--sh-primary-bg,#f5c518) !important;background-image:none !important;color:var(--sh-primary-ink,#0d2050) !important;-webkit-text-fill-color:var(--sh-primary-ink,#0d2050) !important;border:0 !important;box-shadow:none !important;}',
    '.oot-booking-pill[data-v="overdue"]{border-color:#ffb020;color:#ffc45c;background:rgba(255,176,32,.12);}',
    'body.light .oot-booking-pill[data-v="overdue"]{color:#7a4a00;background:#fff3dc;border-color:#c98a00;}',
    '.oot-booking-pill[data-v="waiting"],.oot-booking-pill[data-v="tbd"]{border-color:rgba(169,201,242,.7);color:#d6e4f7;background:transparent;}',
    'body.light .oot-booking-pill[data-v="waiting"],body.light .oot-booking-pill[data-v="tbd"]{border-color:#7b93b8;color:#1e3f74;background:#fff;}',
    // The gig page from Home: the section's label row holds the pill; buttons stacked like Gig details.
    '#oot-show .pt-show{position:relative;}',
    '#oot-show .pt-show>.pt-pill{position:absolute;top:8px;right:10px;font-style:normal;font-size:13px;}',
    '#oot-show .pt-show .pt-sum b{display:block;}',
    '#oot-show .pt-show .pt-sum div{margin-top:2px;}',
    '#oot-show .pt-show .pt-acts{display:grid;gap:8px;margin-top:10px;}',
    '#oot-show .pt-show .pt-acts button{min-height:44px;width:100%;margin:0;font-size:14px;}',
    // Mark payment received sheet
    '#oot-pt-recv .pt-done{display:flex;gap:10px;align-items:flex-start;margin:14px 0 4px;font-size:15px;cursor:pointer;}',
    '#oot-pt-recv .pt-done input{width:22px;height:22px;flex:0 0 auto;margin:1px 0 0;accent-color:#f5c518;}',
    '#oot-pt-recv .fly-seg{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;}',
    '#oot-pt-recv .fly-seg button{min-height:40px;margin:0 !important;}',
    '#oot-gc .pt-cx .fly-seg{flex-wrap:wrap;} #oot-gc .pt-cx .fly-seg button{flex:1 1 0;min-height:40px;}',
    '#oot-gc .pt-cx .pt-cxfee{display:none;} #oot-gc .pt-cx[data-dep="fee"] .pt-cxfee{display:block;}',
    // Pay → To collect (leaders): one card in Pay's card style, a row per gig.
    '#pay-balances .pt-collect{padding-bottom:6px;}',
    '#pay-balances .pt-collect .pt-ch{display:flex;align-items:center;gap:8px;padding:12px 0 4px;font:600 15px "Exo 2",sans-serif;color:#fff;}',
    'body.light #pay-balances .pt-collect .pt-ch{color:#0b1830;}',
    '#pay-balances .pt-collect .pt-ch .pb-pill-t{color:inherit;font-weight:700;}',
    '#pay-balances .pt-collect .pt-n{min-width:22px;height:22px;padding:0 6px;border-radius:11px;background:#e5484d;color:#fff;font:700 12px/22px "Exo 2",sans-serif;text-align:center;box-sizing:border-box;}',
    '#pay-balances .pt-chint{font-size:13px;line-height:1.35;color:#c3d3ec;margin:0 0 6px;}',
    'body.light #pay-balances .pt-chint{color:#4a5d7e;}',
    '#pay-balances .pt-crow{padding:10px 0;border-top:1px solid rgba(255,255,255,.08);}',
    'body.light #pay-balances .pt-crow{border-top-color:#e1e9f5;}',
    '#pay-balances .pt-crow .pt-ct{display:flex;align-items:baseline;gap:10px;font:700 15px "Exo 2",sans-serif;color:#fff;}',
    'body.light #pay-balances .pt-crow .pt-ct{color:#0b1830;}',
    '#pay-balances .pt-crow .pt-ct span:first-child{flex:1;min-width:0;}',
    '#pay-balances .pt-crow .pt-camt{color:#f5c518;white-space:nowrap;}',
    'body.light #pay-balances .pt-crow .pt-camt{color:#8a6100;}',
    '#pay-balances .pt-crow .pt-cs{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px;}',
    '#pay-balances .pt-crow .pt-cs .pt-cw{flex:1;min-width:0;font-size:13px;color:#c3d3ec;}',
    'body.light #pay-balances .pt-crow .pt-cs .pt-cw{color:#4a5d7e;}',
    '#pay-balances .pt-crow .pt-cgo{min-height:40px;padding:0 14px;border-radius:12px;font:700 14px "Exo 2",sans-serif;cursor:pointer;border:1px solid rgba(169,201,242,.55);background:transparent;color:#fff;}',
    'body.light #pay-balances .pt-crow .pt-cgo{border-color:#7b93b8;color:#0b1830;background:#fff;}',
    ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5) #pay-balances .pt-crow .pt-csplit{background:var(--sh-primary-bg,#f5c518) !important;border-color:transparent !important;color:var(--sh-primary-ink,#0d2050) !important;-webkit-text-fill-color:var(--sh-primary-ink,#0d2050) !important;}',
    '#pf .pt-from{display:flex;align-items:center;gap:6px;margin:6px 2px 0;font-size:13px;color:#c3d3ec;}',
    'body.light #pf .pt-from{color:#4a5d7e;}'
  ].join('\n');
  function inject() {
    if (document.getElementById('oot-pt-style')) return;
    var st = document.createElement('style'); st.id = 'oot-pt-style'; st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }

  // ── The form (Edit gig, New gig) ──
  function formHtml(gigId) {
    if (!leader()) return '';
    inject();
    var t = gigId != null && gigId !== '' ? termsOf(gigId) : null;
    var has = !!t && !isEmpty(t);
    t = t || normalize({ fee: 'flat', bal: 'night', how: '', collects: me() });
    var people = roster();
    var coll = t.collects || me();
    var collOpts = people.map(function (m) { return '<option value="' + esc(m.id) + '"' + (String(m.id) === String(coll) ? ' selected' : '') + '>' + esc(m.name || 'Bandmate') + '</option>'; }).join('');
    if (coll && !people.some(function (m) { return String(m.id) === String(coll); })) collOpts += '<option value="' + esc(coll) + '" selected>A former bandmate</option>';
    var own = t.own || {};
    var h = '<div class="oot-pt" data-open="' + (has ? 1 : 0) + '" data-fee="' + t.fee + '" data-bal="' + t.bal + '" data-own="' + (t.showOwn ? 1 : 0) + '">' +
      lbl(payTitle(), '').replace('pt-lbl', 'pt-lbl pt-head') + visLine() +
      '<div class="pt-closed"><button type="button" class="r366-gig-action-btn pt-add">+ Add payment terms</button><div class="pt-hint">Fee, deposit, when and how the band gets paid.</div></div>' +
      '<div class="pt-body"><div class="pt-hint">Never printed on flyers.</div>' +
      // Hidden mirrors of the choices, so the form's unsaved-changes check sees them. CLOSE-BACK-PAYTERMS (Dec 25): with
      // no terms saved, opening the empty section (+ Add payment terms) is not a change by itself (readForm saves nothing
      // for it), so pt-on is left out of the check; what is typed or chosen still counts. With terms saved, Remove counts.
      '<input type="hidden" id="pt-on" value="' + (has ? 1 : 0) + '"' + (has ? '' : ' data-save-ignore="1"') + '><input type="hidden" id="pt-fee" value="' + t.fee + '"><input type="hidden" id="pt-bal" value="' + t.bal + '"><input type="hidden" id="pt-how" value="' + esc(t.how) + '"><input type="hidden" id="pt-depin" value="' + esc(t.depIn) + '">' +
      lbl('Fee') + seg('pt-fee', FEES, t.fee) +
      '<div class="r366-gig-edit-grid">' +
        '<div class="pt-money pt-amt">' + field(t.fee === 'door' ? 'Guarantee ($)' : (t.fee === 'each' ? 'Each ($)' : 'Amount ($)'), 'pt-cents', inputText(t.cents), t.fee === 'door' ? 'Optional' : 'e.g. 900', ' inputmode="decimal"') + '</div>' +
        '<div class="pt-pct">' + field('Door %', 'pt-pctv', t.pct ? String(t.pct) : '', 'e.g. 70', ' inputmode="decimal"') + '</div>' +
        '<div class="pt-players">' + field('Players', 'pt-players', String(t.players || people.length || 1), '', ' inputmode="numeric"') + '</div>' +
        '<div class="r366-gig-edit-field"><label class="r366-gig-label oot-form-label" for="pt-collects">Collects</label><select id="pt-collects" class="mi r366-gig-input">' + collOpts + '</select></div>' +
      '</div>' +
      '<div class="pt-money"><div class="r366-gig-edit-grid">' +
        field('Deposit ($)', 'pt-dep', inputText(t.depCents), 'Optional', ' inputmode="decimal"') +
        '<div class="r366-gig-edit-field"><label class="r366-gig-label oot-form-label" for="pt-depdue">Deposit due</label><input id="pt-depdue" type="date" class="mi r366-gig-input" value="' + esc(t.depDue) + '"></div>' +
      '</div>' +
      lbl('Deposit') + seg('pt-depseg', [['no', 'Not yet'], ['yes', '✓ Received']], t.depIn ? 'yes' : 'no') +
      lbl('Balance') + seg('pt-bal', BALANCE.map(function (b) { return b[0] === 'net' ? ['net', 'Net ' + (t.net || 15)] : b; }), t.bal) +
      '<div class="pt-net">' + field('Days after the gig', 'pt-netv', String(t.net || 15), '15', ' inputmode="numeric"') + '</div>' +
      lbl('How') + seg('pt-how', HOW, t.how) + '</div>' +
      '<div class="r366-gig-edit-field" style="margin-top:10px"><label class="r366-gig-label oot-form-label" for="pt-notes">Payment notes</label><textarea id="pt-notes" class="mi r366-gig-input" rows="2" maxlength="500" placeholder="Meal and drinks, lodging, cancellation terms…">' + esc(t.notes) + '</textarea></div>' +
      '<label class="pt-ownrow"><input type="checkbox" id="pt-showown"' + (t.showOwn ? ' checked' : '') + '><span>Show each player their own pay<small>Each player sees only their own amount on this gig. Never the fee or anyone else\u2019s pay.</small></span></label>' +
      '<div class="pt-own r366-gig-edit-grid">' + people.map(function (m) {
        return field((m.name || 'Bandmate') + ' ($)', 'pt-own-' + String(m.id).replace(/[^A-Za-z0-9_-]/g, '_'), inputText(own[String(m.id)]), 'Not shown', ' inputmode="decimal" data-member="' + esc(m.id) + '"');
      }).join('') + '</div>' +
      '<button type="button" class="pt-remove">Remove payment terms</button>' +
      '</div></div>';
    return h;
  }
  function changed(el) { try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {} }
  function wireForm(root) {
    var box = root && root.querySelector('.oot-pt'); if (!box) return;
    var q = function (s) { return box.querySelector(s); };
    var vc = q('.pt-vis-change'); if (vc) vc.onclick = function () { if (W.OOT_PAY_OPEN) W.OOT_PAY_OPEN.open(); };   // PAY-OPEN-SETTING
    function setHidden(id, v) { var h = q('#' + id); if (h) { h.value = v; changed(h); } }
    box.querySelectorAll('.pt-seg').forEach(function (grp) {
      grp.querySelectorAll('button').forEach(function (b) {
        b.onclick = function () {
          grp.querySelectorAll('button').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
          var v = b.getAttribute('data-v');
          if (grp.classList.contains('pt-fee')) {
            box.setAttribute('data-fee', v); setHidden('pt-fee', v);
            var l = box.querySelector('label[for="pt-cents"]'); if (l) l.textContent = v === 'door' ? 'Guarantee ($)' : (v === 'each' ? 'Each ($)' : 'Amount ($)');
          } else if (grp.classList.contains('pt-bal')) { box.setAttribute('data-bal', v); setHidden('pt-bal', v); }
          else if (grp.classList.contains('pt-how')) setHidden('pt-how', v);
          else if (grp.classList.contains('pt-depseg')) { var cur = q('#pt-depin').value; setHidden('pt-depin', v === 'yes' ? (cur || todayKey()) : ''); }
        };
      });
    });
    var netv = q('#pt-netv'); if (netv) netv.addEventListener('input', function () { var b = q('.pt-bal button[data-v="net"]'); if (b) b.textContent = 'Net ' + (int(netv.value) || 15); });
    q('.pt-add').onclick = function () { box.setAttribute('data-open', '1'); setHidden('pt-on', '1'); var a = q('#pt-cents'); if (a) try { a.focus({ preventScroll: false }); } catch (e) {} };
    q('.pt-remove').onclick = function () { box.setAttribute('data-open', '0'); setHidden('pt-on', '0'); };
    var cb = q('#pt-showown');
    cb.onchange = function () {
      box.setAttribute('data-own', cb.checked ? '1' : '0');
      if (!cb.checked) return;
      // Turned on with nothing filled in: suggest from the fee (an even split of a flat fee, or the per-musician fee).
      var ins = box.querySelectorAll('.pt-own input');
      if (Array.prototype.some.call(ins, function (i) { return i.value.trim(); })) return;
      var s = suggestOwn({ fee: q('#pt-fee').value, cents: toCents(q('#pt-cents').value) }, ins.length);
      if (s) Array.prototype.forEach.call(ins, function (i) { i.value = inputText(s); });
    };
  }
  /**
   * The terms in the open form, on top of what was saved (payments received and a cancel outcome stay).
   * undefined: no form here (a player's phone, r968); null: no terms.
   */
  function readForm(gigId) {
    var box = document.querySelector('#gd-body .oot-pt'); if (!box || !leader()) return undefined;
    var q = function (s) { return box.querySelector(s); };
    var old = gigId != null && gigId !== '' ? termsOf(gigId) : null;
    if (q('#pt-on').value !== '1') return null;
    var own = {};
    box.querySelectorAll('.pt-own input[data-member]').forEach(function (i) { var c = toCents(i.value); if (c) own[i.getAttribute('data-member')] = c; });
    var fee = q('#pt-fee').value;
    var t = normalize(Object.assign({}, old || {}, {
      fee: fee, cents: toCents(q('#pt-cents').value), players: int(q('#pt-players').value), pct: Number(String(q('#pt-pctv').value).replace(/[%\s]/g, '')) || 0,
      depCents: toCents(q('#pt-dep').value), depDue: q('#pt-depdue').value, depIn: q('#pt-depin').value,
      bal: q('#pt-bal').value, net: int(q('#pt-netv').value), how: q('#pt-how').value, collects: q('#pt-collects').value,
      notes: q('#pt-notes').value, showOwn: q('#pt-showown').checked, own: own, updatedAt: Date.now(), updatedBy: me()
    }));
    if (isEmpty(t) && !(old && !isEmpty(old))) return null;
    return t;
  }

  // ── Storage ──
  // PAY-OPEN-SETTING: the terms have their own record (gigTerms), apart from the booking contact (gigPrivate).
  function termsPath(b, id) { return 'bands/' + b + '/gigTerms/' + id; }
  function linesCol(b) { return db.collection('bands/' + b + '/gigPay'); }
  /** PAY-OPEN-SETTING: the band's setting changed: the form's line and the Payment titles follow it in place. */
  function refreshVis() {
    document.querySelectorAll('#gd-body .oot-pt .pt-vis').forEach(function (el) {
      el.setAttribute('data-open', open() ? '1' : '0');
      var t = el.querySelector('.pt-vis-t'); if (t) t.textContent = open() ? 'Every bandmate sees this' : 'Bandmates can\u2019t see this';
    });
    document.querySelectorAll('#gd-body .oot-pt .pt-head').forEach(function (el) { el.textContent = payTitle(); });
    document.querySelectorAll('.oot-pt-card .pt-card-head .r366-gig-label, .oot-pt-card.pt-show > span').forEach(function (el) { el.textContent = payTitle(); });
  }
  /** Write a gig's terms (whole, replacing the old ones) to gigTerms, then its players' own lines. Leaders only. */
  function writeTerms(b, gigId, t) {
    if (!b || !leader()) return Promise.resolve();
    var p = t ? db.doc(termsPath(b, gigId)).set({ terms: t }) : db.doc(termsPath(b, gigId)).delete();
    return Promise.all([p, syncLines(b, gigId, t)]).then(function () {});
  }
  /** Make the gig's gigPay lines match its terms: add or change who's on, remove who's off (or all of them). */
  function syncLines(b, gigId, t) {
    if (!b || !leader()) return Promise.resolve();
    var want = lineDocs(gigId, t);
    return linesCol(b).where('gigId', '==', String(gigId)).get().then(function (qs) {
      var batch = db.batch(), n = 0, have = {};
      qs.forEach(function (d) {
        var x = d.data() || {}; have[x.to] = true;
        var w = want[x.to];
        if (!w) { batch.delete(d.ref); n++; }
        else if (w.cents !== x.cents || w.when !== x.when) { batch.set(d.ref, w); n++; }
      });
      Object.keys(want).forEach(function (m) { if (!have[m]) { batch.set(linesCol(b).doc(String(gigId) + '_' + m), want[m]); n++; } });
      return n ? batch.commit() : null;
    });
  }

  // ── A player's own lines (their phone reads only theirs) ──
  var mine = { key: '', unsub: null, byGig: {}, ready: false };
  function watchMine() {
    var b = bandId(), m = me(), k = on() && b && m && !leader() ? b + '/' + m : '';
    if (k === mine.key) return;
    if (mine.unsub) { try { mine.unsub(); } catch (e) {} }
    mine = { key: k, unsub: null, byGig: {}, ready: false };
    if (!k) return;
    try {
      mine.unsub = linesCol(b).where('to', '==', m).onSnapshot(function (qs) {
        var o = {}; qs.forEach(function (d) { var x = d.data() || {}; if (x.gigId) o[String(x.gigId)] = x; });
        mine.byGig = o; mine.ready = true; paintOwn();
      }, function () { mine.ready = true; });
    } catch (e) {}
  }
  function paintOwn() {
    document.querySelectorAll('#gd-body .pt-ownfield, #cal-drawer .pt-ownfield, #oot-show .pt-ownfield').forEach(function (el) {
      var x = mine.byGig[el.getAttribute('data-gig')];
      el.hidden = !x;
      var v = el.querySelector('.r366-gig-value, b'); if (v) v.textContent = x ? ownText(x.cents, { bal: '' }) + (x.when ? ' · ' + x.when : '') : '';
    });
  }
  /** Gig details grid: "Your pay" for a player whose leader turned it on (filled in when their line arrives). */
  function ownFieldHtml(ev) {
    if (!on() || leader() || !ev) return '';
    watchMine();
    var x = mine.byGig[String(ev.id)];
    return '<div class="r366-gig-field pt-ownfield" data-gig="' + esc(ev.id) + '"' + (x ? '' : ' hidden') + '><div class="r366-gig-label">Your pay</div><div class="r366-gig-value">' + (x ? esc(money(x.cents) + (x.when ? ' · ' + x.when : '')) : '') + '</div></div>';
  }

  // ── The gig page from Home (#oot-show): the same two things, in the page's own section style ──
  function showOwnHtml(ev) {
    if (!on() || leader() || !ev) return '';
    watchMine();
    var x = mine.byGig[String(ev.id)];
    return '<div class="sv-sec pt-ownfield" data-gig="' + esc(ev.id) + '"' + (x ? '' : ' hidden') + '><span>Your pay</span><b>' + (x ? esc(money(x.cents) + (x.when ? ' · ' + x.when : '')) : '') + '</b></div>';
  }
  function showCardHtml(ev) {
    if (!seesTerms() || !ev) return '';
    inject();
    var t = termsOf(ev.id), gig = gigOf(ev), lead = leader();
    if (!t && !lead) return '';   // PAY-OPEN-SETTING: a musician in an open band sees terms when there are some
    if (!t) return '<div class="sv-sec oot-pt-card pt-show" data-gig="' + esc(ev.id) + '"><span>' + esc(payTitle()) + '</span><div class="oot-empty">No payment terms yet</div><div class="pt-acts"><button type="button" class="gc-btn pt-edit">+ Add payment terms</button></div></div>';
    var ctx = { gigDay: gig.date, today: todayKey(), paidOut: paidOut(ev.id) };
    var st = status(t, ctx), lines = summary(t, ctx, names());
    var canMark = lead && !gig.canceled && st && st.key !== 'received' && st.key !== 'paidout' && st.key !== 'nofee';
    return '<div class="sv-sec oot-pt-card pt-show" data-gig="' + esc(ev.id) + '"' + (lead ? '' : ' data-readonly="1"') + '><span>' + esc(payTitle()) + '</span>' +
      (st && st.key !== 'nofee' ? '<i class="oot-booking-pill pt-pill" data-v="' + (st.key === 'received' || st.key === 'paidout' ? 'paid' : st.key) + '" data-status="' + st.key + '">' + (st.key === 'received' || st.key === 'paidout' ? '✓ ' : '') + esc(st.label) + '</i>' : '') +
      '<div class="pt-sum">' + lines.map(function (l, i) { return i ? '<div>' + esc(l) + '</div>' : '<b>' + esc(l) + '</b>'; }).join('') + '</div>' +
      (lead ? '<div class="pt-acts">' + (canMark ? '<button type="button" class="onb-primary pt-mark">Mark payment received</button>' : '') +
      '<button type="button" class="gc-btn pt-edit">Edit</button></div>' : '') + '</div>';
  }
  function wireShow(root, ev) {
    var card = root && root.querySelector('.oot-pt-card.pt-show'); if (!card) return;
    var e = card.querySelector('.pt-edit');
    if (e) e.onclick = function () {
      W._ootEditReturn = { id: ev.id, to: 'show' }; W._ootEditFollow = null;
      call('_r366OpenGigEdit', ev);
      setTimeout(function () {
        var box = document.querySelector('#gd-body .oot-pt'); if (!box) return;
        if (box.getAttribute('data-open') !== '1') { var a = box.querySelector('.pt-add'); if (a) a.click(); }
        try { box.scrollIntoView({ block: 'start' }); } catch (x) {}
      }, 0);
    };
    var m = card.querySelector('.pt-mark'); if (m) m.onclick = function () { receivedSheet(ev); };
  }

  // ── Gig details card (leaders) ──
  function cardHtml(ev) {
    if (!seesTerms() || !ev) return '';
    inject();
    var t = termsOf(ev.id), gig = gigOf(ev), lead = leader();
    if (!t && !lead) return '';   // PAY-OPEN-SETTING: a musician in an open band sees terms when there are some
    if (!t) return '<div class="r366-gig-notes-card oot-pt-card" data-gig="' + esc(ev.id) + '"><div class="pt-card-head"><div class="r366-gig-label">' + esc(payTitle()) + '</div></div><div class="r366-gig-notes oot-empty">No payment terms yet</div><div class="pt-acts"><button type="button" class="r366-gig-action-btn pt-edit">+ Add payment terms</button></div></div>';
    var ctx = { gigDay: gig.date, today: todayKey(), paidOut: paidOut(ev.id) };
    var st = status(t, ctx);
    var lines = summary(t, ctx, names());
    var canMark = lead && !gig.canceled && st && st.key !== 'received' && st.key !== 'paidout' && st.key !== 'nofee';
    return '<div class="r366-gig-notes-card oot-pt-card" data-gig="' + esc(ev.id) + '"' + (lead ? '' : ' data-readonly="1"') + '><div class="pt-card-head"><div class="r366-gig-label">' + esc(payTitle()) + '</div>' +
      (st && st.key !== 'nofee' ? '<span class="oot-booking-pill pt-pill" data-v="' + (st.key === 'received' || st.key === 'paidout' ? 'paid' : st.key) + '" data-status="' + st.key + '">' + (st.key === 'received' || st.key === 'paidout' ? '✓ ' : '') + esc(st.label) + '</span>' : '') + '</div>' +
      '<div class="r366-gig-notes pt-sum">' + lines.map(function (l) { return '<div>' + esc(l) + '</div>'; }).join('') + '</div>' +
      (lead ? '<div class="pt-acts">' + (canMark ? '<button type="button" class="r366-gig-action-btn r366-gig-action-gold pt-mark">Mark payment received</button>' : '') +
      '<button type="button" class="r366-gig-action-btn pt-edit">Edit</button></div>' : '') + '</div>';
  }
  function wireCard(root, ev) {
    var card = root && root.querySelector('.oot-pt-card'); if (!card) return;
    var e = card.querySelector('.pt-edit');
    if (e) e.onclick = function () {
      call('_r366OpenGigEdit', ev);
      setTimeout(function () {
        var box = document.querySelector('#gd-body .oot-pt'); if (!box) return;
        if (box.getAttribute('data-open') !== '1') { var a = box.querySelector('.pt-add'); if (a) a.click(); }
        try { box.scrollIntoView({ block: 'start' }); } catch (x) {}
      }, 0);
    };
    var m = card.querySelector('.pt-mark'); if (m) m.onclick = function () { receivedSheet(ev); };
  }

  // ── Mark payment received ──
  function receivedSheet(ev) {
    var t = termsOf(ev.id); if (!t || !leader()) return;
    inject();
    var bal = balance(t), gig = gigOf(ev);
    var old = document.getElementById('oot-pt-recv'); if (old) old.remove();
    var ov = document.createElement('div'); ov.id = 'oot-pt-recv'; ov.className = 'oot-sheet-ov';
    var close = typeof W._ootCloseBtn === 'function' ? W._ootCloseBtn('inv-close pt-close') : '<button type="button" class="oot-x oot-close pt-close" aria-label="Close">×</button>';
    ov.innerHTML = '<div class="onb-card oot-sheet-card" role="dialog" aria-label="Mark payment received"><div style="display:flex;align-items:center;gap:8px;"><div class="onb-brand" style="flex:1;margin:0">Mark payment received</div>' + close + '</div>' +
      '<div class="gc-gig"><b>' + esc(gig.title) + '</b> · ' + esc(shortDay(gig.date)) + (gig.venue ? ' · ' + esc(gig.venue) : '') + '<br><span class="onb-muted">' + esc(feeText(t)) + (received(t) ? ' · ' + esc(money(received(t))) + ' in so far' : '') + '</span></div>' +
      '<label class="onb-label">Amount received ($)<input class="onb-input pt-ramt" inputmode="decimal" value="' + esc(inputText(bal)) + '" placeholder="e.g. 700"></label>' +
      '<label class="onb-label">Date<input class="onb-input pt-ron" type="date" value="' + esc(todayKey()) + '"></label>' +
      '<div class="onb-label">How</div><div class="fly-seg pt-rhow" role="group">' + HOW.map(function (h) { return '<button type="button" data-v="' + h[0] + '" aria-pressed="' + (h[0] === (t.how || 'cash')) + '">' + esc(h[1]) + '</button>'; }).join('') + '</div>' +
      '<label class="pt-done"><input type="checkbox" class="pt-rdone" checked><span>That\u2019s everything the venue owes<br><span class="onb-muted">Untick for a part payment. The gig\u2019s booking shows Paid once everything is in.</span></span></label>' +
      '<div class="onb-error pt-rerr" style="display:none"></div>' +
      '<button type="button" class="onb-primary pt-rsave">Save</button></div>';
    document.body.appendChild(ov);
    var q = function (s) { return ov.querySelector(s); };
    q('.pt-close').onclick = function () { ov.remove(); };
    ov.querySelectorAll('.pt-rhow button').forEach(function (b) { b.onclick = function () { ov.querySelectorAll('.pt-rhow button').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); }); }; });
    var amt = q('.pt-ramt'), done = q('.pt-rdone');
    amt.oninput = function () { if (bal) done.checked = toCents(amt.value) >= bal; };
    q('.pt-rsave').onclick = function () {
      var c = toCents(amt.value), err = q('.pt-rerr');
      if (!c) { err.style.display = 'block'; err.textContent = 'Enter the amount received.'; return; }
      var hb = ov.querySelector('.pt-rhow button[aria-pressed="true"]');
      var nt = normalize(Object.assign({}, t, { recv: (t.recv || []).concat([{ cents: c, on: q('.pt-ron').value || todayKey(), how: hb ? hb.getAttribute('data-v') : '' }]), done: done.checked, updatedAt: Date.now(), updatedBy: me() }));
      var btn = q('.pt-rsave'); btn.disabled = true;
      markReceived(ev, nt).then(function () {
        ov.remove();
        if (typeof toast === 'function') toast((nt.done ? 'Payment received · ' : 'Part payment received · ') + money(c) + (nt.done ? ' · gig marked Paid' : ''), { tone: 'success' });
      }, function (e) { btn.disabled = false; call('_ootBandWriteFailed', e, 'gig'); });
    };
  }
  /** Save a payment received; everything in → the gig's booking is Paid (one "Paid" for the band). */
  function markReceived(ev, nt) {
    var b = bandId(), id = String(ev.id);
    var d = details(id);
    d.terms = nt;
    if (typeof gigDetails !== 'undefined') gigDetails[id] = d;
    var ws = [db.doc(termsPath(b, id)).set({ terms: nt })];
    if (nt.done && d.booking !== 'paid') { d.booking = 'paid'; ws.push(db.doc('bands/' + b + '/gigdetails/' + id).set({ booking: 'paid' }, { merge: true })); }
    return Promise.all(ws).then(function () {
      try { var m = document.getElementById('gig-detail-modal'); if (m && m.classList.contains('on') && document.querySelector('#gd-body .oot-pt-card[data-gig="' + id + '"]')) call('_r366OpenGigReadOnly', ev); } catch (e) {}
      try { if (call('_ootCalPane')) root.OOT_TABLET_PANES.calFill(); } catch (e) {}
      try { call('_ootRenderNoticeBadges'); } catch (e) {}
      try { renderCollect(); } catch (e) {}
      try { if (document.querySelector('#oot-show .pt-show[data-gig="' + id + '"]')) call('_ootRenderShow'); } catch (e) {}
    });
  }

  // ── Needs my attention (leaders) ──
  function attentionItems() {
    if (!leader()) return [];
    var band = ''; try { band = call('_ootBandName') || ''; } catch (e) {}
    var out = [], today = todayKey();
    ((typeof events !== 'undefined' && events) || []).forEach(function (ev) {
      if (!ev || ev.type !== 'gig') return;
      var t = termsOf(ev.id); if (!t) return;
      attention(t, gigOf(ev), today, paidOut(ev.id)).forEach(function (a) {
        out.push({ id: 'pt-' + ev.id + '-' + a.kind, bandName: band, title: a.title, gigTitle: a.sub, gigDate: '', button: 'Open the gig', at: 0, payTerms: true,
          open: function () { var ns = document.getElementById('oot-notice-sheet'); if (ns) ns.remove(); call('_ootOpenGigWhenLoaded', ev.id, 0); } });
      });
    });
    return out;
  }
  var attnOpen = {};
  function attentionHtml() {
    attnOpen = {};
    return attentionItems().map(function (n) {
      attnOpen[n.id] = n.open;
      return '<div class="ns-item ns-pay ns-pt" data-pt-key="' + esc(n.id) + '"><div class="ns-band">' + esc(n.bandName) + ' · Payment</div><b>' + esc(n.title) + '</b><div class="onb-muted" style="margin:2px 0">' + esc(n.gigTitle) + '</div>' +
        '<button type="button" class="onb-secondary" style="margin-top:6px">' + esc(n.button) + '</button></div>';
    }).join('');
  }
  function wireAttention(ov) {
    ov.querySelectorAll('.ns-pt').forEach(function (row) {
      row.style.cursor = 'pointer';
      row.onclick = function (e) { e.stopPropagation(); var f = attnOpen[row.getAttribute('data-pt-key')]; if (f) f(); };
    });
  }

  // ── Cancel gig: what happened to a deposit that was in ──
  function cancelHtml(ev) {
    var t = leader() && ev ? termsOf(ev.id) : null;
    if (!t || !t.depIn || !int(t.depCents)) return '';
    inject();
    return '<div class="pt-cx" data-dep="kept"><div class="onb-label">Deposit ' + esc(money(t.depCents)) + ' (received ' + esc(shortDay(t.depIn)) + ')</div>' +
      '<div class="fly-seg" role="group">' + [['kept', 'Kept'], ['refunded', 'Refunded'], ['fee', 'Cancellation fee']].map(function (x) { return '<button type="button" data-v="' + x[0] + '" aria-pressed="' + (x[0] === 'kept') + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<label class="onb-label pt-cxfee">Cancellation fee ($)<input class="onb-input pt-cxamt" inputmode="decimal" value="' + esc(inputText(t.depCents)) + '"></label>' +
      '<div class="onb-muted" style="margin-top:4px">Only owners and admins see this. It\u2019s kept with the gig\u2019s payment terms.</div></div>';
  }
  function wireCancel(ov) {
    var box = ov && ov.querySelector('.pt-cx'); if (!box) return;
    box.querySelectorAll('.fly-seg button').forEach(function (b) { b.onclick = function () { box.querySelectorAll('.fly-seg button').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); }); box.setAttribute('data-dep', b.getAttribute('data-v')); }; });
  }
  /** After the cancel is saved: keep what happened to the deposit with the terms. */
  function cancelSave(ev, ov) {
    var box = ov && ov.querySelector('.pt-cx'), t = termsOf(ev.id); if (!box || !t) return Promise.resolve();
    var dep = box.getAttribute('data-dep');
    var nt = normalize(Object.assign({}, t, { cancel: { dep: dep, cents: dep === 'fee' ? toCents(box.querySelector('.pt-cxamt').value) : 0 }, updatedAt: Date.now(), updatedBy: me() }));
    var d = details(ev.id); d.terms = nt;
    return db.doc(termsPath(bandId(), ev.id)).set({ terms: nt }).catch(function (e) { try { console.warn('[pay terms] cancel outcome not saved', e); } catch (_) {} });
  }

  // ── Delete gig: money was received ──
  /** Resolves true to go on to the usual delete; false when the leader chose Cancel gig instead (or kept it). */
  function confirmDelete(ev) {
    var t = leader() && ev && ev.type === 'gig' ? termsOf(ev.id) : null;
    var got = received(t);
    if (!got || typeof appConfirm !== 'function') return Promise.resolve(true);
    return appConfirm({ title: 'Money was received for this gig', message: money(got) + ' is recorded as received for ' + (ev.title || 'this gig') + '. Deleting the gig deletes that record too.\nTo keep it, cancel the gig instead: it stays on the calendar marked Canceled.',
      okLabel: 'Cancel gig instead', cancelLabel: 'Delete anyway', destructive: false }).then(function (cancelInstead) {
      if (cancelInstead) { call('_ootOpenGigChange', ev, { cancel: true }); return false; }
      return true;
    });
  }

  // ── Pay → To collect (leaders) ──
  // Gigs on or before today with payment terms and no payout logged yet: money the band is still collecting from a
  // venue ("Who's owed" is money the band owes its members). Waiting or overdue → Mark received; everything in →
  // Split gig pay, the gig and the amount received filled in. Once the payout is logged the gig leaves the list.
  function collectRows() {
    if (!leader()) return [];
    var today = todayKey(), out = [];
    ((typeof events !== 'undefined' && events) || []).forEach(function (ev) {
      if (!ev || ev.type !== 'gig' || !isDay(ev.date) || ev.date > today) return;
      var gig = gigOf(ev); if (gig.canceled) return;
      var t = termsOf(ev.id); if (!t || t.fee === 'none' || t.cancel) return;
      if (paidOut(ev.id)) return;
      var st = status(t, { gigDay: ev.date, today: today });
      out.push({ ev: ev, gig: gig, t: t, st: st, amt: t.done ? received(t) : (balance(t) || agreed(t)) });
    });
    return out.sort(function (a, b) { return a.gig.date < b.gig.date ? 1 : a.gig.date > b.gig.date ? -1 : 0; });
  }
  function collectHtml(rows) {
    return '<div class="pb-card pt-collect" role="group" aria-label="To collect"><div class="pt-ch"><span class="pb-pill-t">To collect</span><span class="pt-n" aria-label="' + rows.length + ' gigs">' + rows.length + '</span></div>' +
      '<div class="pt-chint">Money received shows in the Pay log once you split it.</div>' +
      rows.map(function (r) {
        var ready = r.st.key === 'received';
        var pill = ready ? 'Ready' : r.st.label;
        var due = dueDay(r.t, r.gig.date);
        var sub = ready ? 'Received' : r.st.key === 'overdue' ? STATUS.waiting : r.st.key === 'waiting' ? (due ? 'Due ' + shortDay(due) : whenText(r.t)) : whenText(r.t);
        return '<div class="pt-crow" data-gig="' + esc(r.ev.id) + '" data-status="' + esc(r.st.key) + '">' +
          '<div class="pt-ct"><span>' + esc(r.gig.venue || r.gig.title) + ' · ' + esc(shortDay(r.gig.date)) + '</span><span class="pt-camt">' + (r.amt ? esc(money(r.amt)) : '') + '</span></div>' +
          '<div class="pt-cs"><span class="oot-booking-pill pt-pill" data-v="' + (ready ? 'paid' : esc(r.st.key)) + '">' + esc(pill) + '</span><span class="pt-cw">' + esc(sub) + '</span>' +
          (ready ? '<button type="button" class="pt-cgo pt-csplit">Split gig pay ›</button>' : '<button type="button" class="pt-cgo pt-cmark">Mark received</button>') + '</div></div>';
      }).join('') + '</div>';
  }
  function renderCollect() {
    var host = document.getElementById('pay-balances');
    var old = document.querySelector('#pay-balances .pt-collect'); if (old) old.remove();
    if (!host || !on()) return;
    var rows = collectRows(); if (!rows.length) return;
    inject();
    var wrap = document.createElement('div'); wrap.innerHTML = collectHtml(rows);
    var card = wrap.firstChild;
    host.insertBefore(card, host.firstChild);
    rows.forEach(function (r) {
      var row = card.querySelector('.pt-crow[data-gig="' + String(r.ev.id).replace(/["\\]/g, '') + '"]'); if (!row) return;
      var m = row.querySelector('.pt-cmark'); if (m) m.onclick = function () { receivedSheet(r.ev); };
      var sp = row.querySelector('.pt-csplit'); if (sp) sp.onclick = function () { splitFor(r.ev); };
    });
  }
  /** Split gig pay for this gig: the existing Pay form, its gig picked and gross filled from the terms. */
  function splitFor(ev) {
    var t = termsOf(ev.id); if (!t || typeof W._ootPayOpenForm !== 'function') return;
    W._ootPayOpenForm();
    var sel = document.getElementById('pgig');
    if (sel && Array.prototype.some.call(sel.options, function (o) { return o.value === String(ev.id); })) { sel.value = String(ev.id); call('_ootPayPickGig'); }
    var pf = prefill(t, gigOf(ev)), g = document.getElementById('pg');
    if (g && pf.grossCents) { g.value = inputText(pf.grossCents); changed(g); }
    var old = document.querySelector('#pf .pt-from'); if (old) old.remove();
    if (g && pf.grossCents) {
      var n = document.createElement('div'); n.className = 'pt-from'; n.setAttribute('role', 'status');
      n.textContent = '\u2713 From the gig\u2019s payment terms \u00b7 ' + money(pf.grossCents) + (pf.from === 'received' ? ' received' : ' agreed');
      var lab = g.closest ? (g.closest('label') || g) : g;
      lab.parentNode.insertBefore(n, lab.nextSibling);
      var drop = function () { n.remove(); g.removeEventListener('input', drop); if (sel) sel.removeEventListener('change', drop); };
      setTimeout(function () { g.addEventListener('input', drop); if (sel) sel.addEventListener('change', drop); }, 0);
    }
  }

  /**
   * Split gig pay → Add for a gig whose pay is already logged: "Pay for X is already logged. Open it instead?"
   * Open it → that payout; Log another → go on (resolves true); closed any other way → back to the form.
   */
  function secondPayout(gig) {
    if (!gig || typeof appConfirm !== 'function') return Promise.resolve(true);
    var venue = gig.venue || 'this gig', another = false;
    var cb = document.getElementById('app-confirm-cancel');
    var mark = function () { another = true; };
    if (cb) cb.addEventListener('click', mark, true);
    return appConfirm({ title: 'Pay for ' + venue + ' is already logged', message: 'Open it instead? Logging another adds a second payout for this gig.', okLabel: 'Open it', cancelLabel: 'Log another', destructive: false, icon: false }).then(function (open) {
      if (cb) cb.removeEventListener('click', mark, true);
      if (open) {
        var e = ((typeof pay !== 'undefined' && pay) || []).find(function (x) { return x && x.gigId != null && String(x.gigId) === String(gig.id) && (!x.kind || x.kind === 'gig'); });
        try { if (W.OOT_PAY_UI && OOT_PAY_UI.closeFormSheet) OOT_PAY_UI.closeFormSheet(); } catch (x) {}
        try { if (e && W.OOT_PAY_UI && OOT_PAY_UI.reopenBreakdown) OOT_PAY_UI.reopenBreakdown(e.id); else if (W.OOT_PAY_UI && OOT_PAY_UI.openLogSheet) OOT_PAY_UI.openLogSheet(); } catch (x) {}
        return false;
      }
      return another;
    });
  }

  root.OOT_PAY_TERMS = Object.assign(api, {
    secondPayout: secondPayout,
    showOwnHtml: showOwnHtml, showCardHtml: showCardHtml, wireShow: wireShow,
    renderCollect: renderCollect, collectRows: collectRows, splitFor: splitFor,
    refreshVis: refreshVis, openToMe: openToMe,
    formHtml: formHtml, wireForm: wireForm, readForm: readForm, writeTerms: writeTerms, syncLines: syncLines, termsOf: termsOf, paidOut: paidOut,
    ownFieldHtml: ownFieldHtml, cardHtml: cardHtml, wireCard: wireCard, receivedSheet: receivedSheet, markReceived: markReceived,
    attention: attentionItems, attentionHtml: attentionHtml, wireAttention: wireAttention,
    cancelHtml: cancelHtml, wireCancel: wireCancel, cancelSave: cancelSave, confirmDelete: confirmDelete, watchMine: watchMine,
    pure: { attention: attention }
  });
})(typeof window !== 'undefined' ? window : this);
