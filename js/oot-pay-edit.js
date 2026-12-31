/**
 * Edit a payout or a payment, with its change history; Report a problem with a payout (Rich, Dec 11: "there should be
 * some way to edit info in case things change or I get the payout wrong and someone tells me").
 *
 *   PAY-EDIT-HISTORY  Owners and admins: Edit payout (the payout sheet, under Share as text) opens the Split gig pay
 *                     form titled "Edit payout", every field filled in, with a required "What changed?" (140) and a
 *                     Changes preview (one line per person affected). Saving keeps the payout's id (payments stay
 *                     linked by forPay), adds editedAt / editedBy / editedByName and one entry to edits[] (at most 20):
 *                     {at, by, byName, reason, changes: {gross, exp, venue, date}, cents: {memberId: [old, new]}}.
 *                     Payments are never rewritten or removed by an edit: a balance is the new cut − the payments.
 *                     Two leaders at once: it saves only if editedAt hasn't changed since the form opened.
 *                     A payment (a person's sheet → Edit) changes its amount, how, date and note the same way.
 *   Notices           Anyone whose cut, payment or place in the lineup changed gets a Needs my attention notice
 *                     ("<Venue> payout changed: your cut $A → $B · <reason>"); a venue- or date-only change tells nobody.
 *   PAY-REPORT-PROBLEM A musician who played: "Something's wrong with this payout?" → a note (140) to the leaders
 *                     (bands/{b}/payCorrections, readable only by the leaders and the reporter). They edit or withdraw
 *                     it while it waits. A leader: Edit payout (the note at the top of the form) or Not a mistake (a
 *                     short reply the musician sees). Decided reports are locked.
 *
 * js/oot-pay.js calls the hooks below (OOT_PAY_EDIT.*) and lends its form, sums and sheets through OOT_PAY_UI._k.
 */
(function () {
  'use strict';
  var U = function () { return window.OOT_PAY_UI; };
  var K = function () { return window.OOT_PAY_UI._k; };
  var M = function () { return window.OOT_MONEY; };
  var MAX_EDITS = 20;
  var edit = null;   // the open Edit payout form: { id, old, oldCents, oldReimb, openEditedAt, legacy, correction, saving }

  function esc(v) { return K().esc(v); }
  function fmt(c) { return M().format(c); }
  function me() { return K().me(); }
  function nameNow() { try { return String((typeof myName !== 'undefined' && myName) || ''); } catch (e) { return ''; } }
  function admin() { return K().admin(); }
  function entries() { return K().entries(); }
  function byId(id) { return entries().find(function (e) { return e && String(e.id) === String(id); }); }
  function toast_(m, tone) { try { toast(m, { tone: tone || 'info' }); } catch (e) {} }
  function dayKey(ms) { var d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function when(ms) { return K().shortDate(dayKey(ms)); }
  function clean(o) { return JSON.parse(JSON.stringify(o)); }
  function same(a, b) { return JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b); }

  // ── Styles (Option E tokens: css/oot-sheets.css, css/oot-colour-e.css) ────────────────────────────────────────────
  var css = [
    '.oot-pay-sheet .pe-banner{margin:2px 0 10px;padding:10px 12px;border-radius:12px;background:var(--sh-card,#244a85);border:1px solid var(--sh-card-edge,transparent);font-size:13.5px;line-height:1.45;color:var(--sh-muted);}',
    '.oot-pay-sheet .pe-banner b{color:var(--sh-value);font-weight:600;}',
    '.oot-pay-sheet .pe-see{background:none;border:0;padding:4px 0;color:var(--sh-quiet-ink);font:600 13.5px "Exo 2",sans-serif;text-decoration:underline;text-underline-offset:3px;cursor:pointer;}',
    '.oot-pay-sheet .pe-list{margin-top:8px;display:flex;flex-direction:column;gap:8px;}',
    '.oot-pay-sheet .pe-list[hidden]{display:none;}',
    '.oot-pay-sheet .pe-entry{border-top:1px solid var(--sh-line);padding-top:8px;}',
    '.oot-pay-sheet .pe-entry .pe-when{color:var(--sh-label);font-weight:700;font-size:13px;}',
    '.oot-pay-sheet .pe-entry .pe-line{color:var(--sh-value);font-size:13.5px;margin-top:2px;font-variant-numeric:tabular-nums;}',
    '#pf .pe-top{margin:0 0 12px;padding:10px 12px;border-radius:12px;background:var(--sh-card,#244a85);border:1px solid var(--sh-card-edge,transparent);color:var(--sh-value);font-size:14px;line-height:1.45;}',
    '#pf .pe-top .pe-note-from{color:var(--sh-label);font-weight:700;font-size:13px;display:block;margin-bottom:2px;}',
    '#pf .pe-top .pe-legacy{color:var(--sh-muted);font-size:13px;display:block;margin-top:6px;}',
    '#pf .pe-top .pe-legacy:first-child{margin-top:0;}',
    '#pf .pe-count{font-size:12px;color:var(--sh-muted);text-align:right;margin-top:4px;}',
    '#pf .pe-changes{margin:12px 0 4px;padding:10px 12px;border-radius:12px;background:var(--sh-card,#244a85);border:1px solid var(--sh-card-edge,transparent);}',
    '#pf .pe-changes .pe-ch-t{color:var(--sh-label);font-weight:700;font-size:14px;margin-bottom:4px;}',
    '#pf .pe-changes .pe-ch{color:var(--sh-value);font-size:14px;padding:3px 0;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;}',
    '#pf .pe-changes .pe-ch.pe-none{color:var(--sh-muted);}',
    '#pf .pe-changes .pe-ch.pe-bad{color:var(--sh-bad);font-weight:600;}',
    '.oot-pay-sheet .pe-report{margin-top:14px;padding-top:12px;border-top:1px solid var(--sh-line);}',
    '.oot-pay-sheet .pe-report .pe-rep-box{padding:10px 12px;border-radius:12px;background:var(--sh-card,#244a85);border:1px solid var(--sh-card-edge,transparent);color:var(--sh-value);font-size:14px;line-height:1.45;}',
    '.oot-pay-sheet .pe-report .pe-rep-st{display:block;font-size:13px;color:var(--sh-muted);margin-top:4px;}',
    '.oot-pay-sheet .pe-report .pe-rep-acts{display:flex;gap:14px;margin-top:6px;}',
    '.oot-pay-sheet .pe-note-in{width:100%;box-sizing:border-box;min-height:84px;resize:vertical;font:16px "Exo 2",sans-serif;}',
    '.oot-pay-sheet .pe-quote{padding:10px 12px;border-radius:12px;background:var(--sh-card,#244a85);border:1px solid var(--sh-card-edge,transparent);color:var(--sh-value);font-size:15px;line-height:1.45;margin:6px 0 4px;overflow-wrap:anywhere;}',
    '.oot-pay-sheet .ps-row.pe-gone .ps-who{color:var(--sh-muted);}'
  ].join('\n');
  function injectCss() {
    if (document.getElementById('oot-pay-edit-style')) return;
    var st = document.createElement('style'); st.id = 'oot-pay-edit-style'; st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }

  // ── What a payout gave each person, then and now ─────────────────────────────────────────────────────────────────
  /** Each person's cut (cents) as the payout stands: its lineup, or (older payouts) the split as logged. */
  function centsOf(g) {
    var out = {};
    if (M().hasLineup(g)) { M().lineupCents(g).rows.forEach(function (r) { out[String(r.id)] = r.cents; }); return out; }
    var rost = K().roster(), row = M().payout([g], rost).entries[0];
    if (!row || row.basis === 'unestablished') return out;
    rost.forEach(function (m, i) { var c = row.shares[i]; if (typeof c === 'number' && c !== 0) out[String(m.id)] = c; });
    (row.others || []).forEach(function (x) { if (x.cents) out[String(x.memberId)] = x.cents; });
    return out;
  }
  /** Out-of-pocket costs paid back to each person on this payout. */
  function reimbOf(costs) {
    var out = {}; (costs || []).forEach(function (k) { if (k && k.paidBy && k.cents) out[String(k.paidBy)] = (out[String(k.paidBy)] || 0) + Math.round(Number(k.cents) || 0); }); return out;
  }
  /** What has been paid to a person toward this payout (payments with forPay). */
  function paidFor(payId, personId) {
    return entries().reduce(function (a, e) { return a + (e && e.kind === 'payment' && String(e.forPay) === String(payId) && String(e.to) === String(personId) ? Math.round(Number(e.cents) || 0) : 0); }, 0);
  }
  function payeesOf(payId) {
    var s = {}; entries().forEach(function (e) { if (e && e.kind === 'payment' && String(e.forPay) === String(payId) && e.to) s[String(e.to)] = e.toName || ''; }); return s;
  }
  function nameFor(id, g) {
    id = String(id);
    var r = (g && g.lineup || []).find(function (x) { return x && String(x.id) === id; }); if (r && r.name) return r.name;
    var m = K().roster().find(function (x) { return String(x.id) === id; }); if (m && m.name) return m.name;
    if (edit && edit.names && edit.names[id]) return edit.names[id];
    var pm = entries().find(function (e) { return e && e.kind === 'payment' && String(e.to) === id && e.toName; }); if (pm) return pm.toName;
    return 'A bandmate';
  }
  function first(n) { return String(n || '').split(' ')[0] || n; }

  // ── The payout sheet: "Edited … · See changes (N)", each person's paid / still owed / overpaid, Report a problem ──
  function bannerHtml(g) {
    injectCss();
    var list = Array.isArray(g.edits) ? g.edits : [];
    if (!list.length) return '';
    var last = list[list.length - 1];
    // A live redraw of the same payout (a part or payment arriving) keeps "See changes" open if it was open.
    var was = document.getElementById('oot-pay-split'), open = !!(was && was.getAttribute('data-pay-id') === String(g.id) && was.querySelector('.pe-list:not([hidden])'));
    return '<div class="pe-banner" data-edits="' + list.length + '">Edited ' + esc(when(last.at || g.editedAt)) + ' by <b>' + esc(last.byName || g.editedByName || 'a bandleader') + '</b> · ' + esc(last.reason || '') +
      ' · <button type="button" class="pe-see" aria-expanded="' + open + '">See changes (' + list.length + ')</button>' +
      '<div class="pe-list"' + (open ? '' : ' hidden') + '>' + list.slice().reverse().map(function (e) { return '<div class="pe-entry"><div class="pe-when">' + esc(when(e.at)) + ' · ' + esc(e.byName || 'A bandleader') + ' · “' + esc(e.reason || '') + '”</div>' + changeLines(e, g).map(function (t) { return '<div class="pe-line">' + esc(t) + '</div>'; }).join('') + '</div>'; }).join('') + '</div></div>';
  }
  var FIELD = { gross: 'Gross', exp: 'Expenses', venue: 'Venue', date: 'Date', cents: 'Amount', method: 'How', note: 'Note' };
  function fieldText(k, v) {
    if (v == null || v === '') return 'none';
    if (k === 'gross' || k === 'exp') return fmt(M().toCents(v));
    if (k === 'cents') return fmt(v);
    if (k === 'date') return K().shortDate(v);
    if (k === 'method') return L().methodLabel(v);
    return String(v);
  }
  function L() { return window.OOT_PAY_LEDGER; }
  /** One change-history entry in words: "Gross $600.00 → $700.00", "Ana $157.14 → $170.00". */
  function changeLines(e, g) {
    var out = [];
    Object.keys(e.changes || {}).forEach(function (k) { var p = e.changes[k] || []; out.push((FIELD[k] || k) + ' ' + fieldText(k, p[0]) + ' → ' + fieldText(k, p[1])); });
    Object.keys(e.cents || {}).forEach(function (id) {
      var p = e.cents[id] || [];
      out.push(nameFor(id, g) + ' ' + (p[0] == null ? 'not in the lineup' : fmt(p[0])) + ' → ' + (p[1] == null ? 'not in the lineup' : fmt(p[1])));
    });
    return out;
  }
  /** After an edit: "Paid $X · still owed $Y" or "Paid $X · overpaid $Z" on a person's line ('' = the usual status). */
  function rowStatus(g, id, s) {
    if (!(Array.isArray(g.edits) && g.edits.length) || !s) return '';
    var paid = paidFor(g.id, id), due = s.due || 0;
    if (!paid || paid === due) return '';
    if (paid < due) return '<span class="ps-st owed"><span class="pl-dot"></span>Paid ' + fmt(paid) + ' · still owed ' + fmt(due - paid) + '</span>';
    return '<span class="ps-st neg"><span class="pl-dot"></span>Paid ' + fmt(paid) + ' · overpaid ' + fmt(paid - due) + '</span>';
  }
  /** Someone paid for this payout who is no longer in its lineup: their line, so the overpayment shows. */
  function extraRows(g, shown) {
    var who = payeesOf(g.id);
    return Object.keys(who).filter(function (id) { return (shown || []).indexOf(id) < 0; }).map(function (id) {
      var paid = paidFor(g.id, id); if (!paid) return '';
      return '<div class="ps-row pe-gone" data-member="' + esc(id) + '"><div><div class="ps-who">' + esc(nameFor(id, g)) + (id === me() ? ' (you)' : '') + '</div><div class="ps-how">Not in the lineup now</div></div>' +
        '<div class="ps-right"><b>' + fmt(0) + '</b><span class="ps-st neg"><span class="pl-dot"></span>Paid ' + fmt(paid) + ' · overpaid ' + fmt(paid) + '</span></div></div>';
    }).join('');
  }
  function played(g) {
    var mine = me();
    if (g && g.kind === 'share') return String(g.to) === mine;   // PAY-PRIVATE: a musician's own part of the payout
    if ((g.lineup || []).some(function (r) { return r && String(r.id) === mine; })) return true;
    if (!M().hasLineup(g) && centsOf(g)[mine]) return true;
    return (g.edits || []).some(function (e) { return e && e.cents && Object.prototype.hasOwnProperty.call(e.cents, mine); });
  }
  /** A musician's view of their report on this payout, or the link to make one. */
  function reportHtml(g) {
    injectCss();
    if (admin() || !corr.ready || !played(g)) return '';
    var mine = myReports(g.id), c = mine[0];
    var link = '<button type="button" class="ps-quiet pe-report-open">Something’s wrong with this payout?</button>';
    if (!c) return '<div class="pe-report">' + link + '</div>';
    if (c.status === 'waiting') return '<div class="pe-report" data-report="' + esc(c.id) + '"><div class="pe-rep-box">You reported: “' + esc(c.note) + '”<span class="pe-rep-st">Waiting for the bandleader</span></div>' +
      '<div class="pe-rep-acts"><button type="button" class="ps-quiet pe-report-edit">Edit</button><button type="button" class="ps-quiet pe-report-withdraw">Withdraw</button></div></div>';
    var outcome = c.status === 'declined' ? 'Not a mistake' + (c.decidedByName ? ' · ' + esc(c.decidedByName) : '') + ': “' + esc(c.reply || '') + '”' : 'Fixed: the payout was edited' + (c.decidedByName ? ' by ' + esc(c.decidedByName) : '');
    return '<div class="pe-report" data-report="' + esc(c.id) + '"><div class="pe-rep-box">You reported: “' + esc(c.note) + '”<span class="pe-rep-st" data-state="' + esc(c.status) + '">' + outcome + '</span></div>' + link + '</div>';
  }
  function wireBreakdown(ov, g) {
    injectCss();
    var see = ov.querySelector('.pe-see');
    if (see) see.onclick = function () { var l = ov.querySelector('.pe-list'); l.hidden = !l.hidden; see.setAttribute('aria-expanded', String(!l.hidden)); };
    var ed = ov.querySelector('.ps-edit'); if (ed) ed.onclick = function () { editPayout(g.id); };
    var op = ov.querySelector('.pe-report-open'); if (op) op.onclick = function () { reportSheet(g); };
    var re = ov.querySelector('.pe-report-edit'); if (re) re.onclick = function () { reportSheet(g, myReports(g.id)[0]); };
    var wd = ov.querySelector('.pe-report-withdraw'); if (wd) wd.onclick = function () { withdraw(myReports(g.id)[0], g); };
    // Opening the payout is seeing what changed: its notices for me leave Needs my attention.
    var see1 = function () {
      var changed = false;
      attentionRaw().forEach(function (n) { if (n.payId === String(g.id) && !n.decide) { markSeen(n.id); changed = true; } });
      if (changed) setTimeout(function () { try { _ootRenderNoticeBadges(); } catch (e) {} }, 0);
    };
    // A tablet shows the newest payout beside the log without a tap: it counts once it has been in front for a moment.
    if (_ootTab() && OOT_TABLET_PANES.payPassing(ov)) setTimeout(function () { if (_ootTab() && OOT_TABLET_PANES.payHere() && ov.isConnected && !document.hidden) see1(); }, 1500);
    else see1();
  }

  // ── Edit payout ──────────────────────────────────────────────────────────────────────────────────────────────────
  function active() { return !!edit; }
  function editPayout(id, opts) {
    opts = opts || {};
    if (!admin()) return;
    var g = byId(id); if (!g || !M().isGig(g)) { toast_('That payout is no longer on Pay.'); return; }
    injectCss();
    var legacy = !M().hasLineup(g), rost = K().roster();
    var names = {}; (g.lineup || []).forEach(function (r) { if (r) names[String(r.id)] = r.name; });
    var row = legacy ? M().payout([g], rost).entries[0] : null;
    edit = { id: String(g.id), old: clean(g), oldCents: centsOf(g), oldReimb: reimbOf(g.costs), openEditedAt: g.editedAt || null, legacy: legacy, unestablished: !!(row && row.basis === 'unestablished'), correction: opts.correction || null, names: names };
    var split = document.getElementById('oot-pay-split'); if (split && !split.classList.contains('oot-docked')) split.remove();   // beside the log on a tablet: it stays, under the form
    // The gig: the payout's own (even if it's older than the list), the past gigs, or not on the calendar.
    var sel = document.getElementById('pgig'), gigs = [];
    try { gigs = _ootPayPastGigs(); } catch (e) {}
    var opt = function (v, t) { return '<option value="' + esc(v) + '">' + esc(t) + '</option>'; };
    var html = '';
    if (g.gigId && !gigs.some(function (x) { return String(x.id) === String(g.gigId); })) html += opt(g.gigId, (g.venue || 'Gig') + ' · ' + K().dateLabel(g.date));
    html += gigs.map(function (x) { return opt(x.id, x.venue + ' · ' + K().dateLabel(x.date) + (x.paid && String(x.id) !== String(g.gigId) ? ' (pay logged)' : '')); }).join('') + opt('', 'Not on the calendar');
    sel.innerHTML = html; sel.value = g.gigId ? String(g.gigId) : '';
    document.getElementById('pv').value = g.venue || '';
    document.getElementById('pg').value = M().plain(M().toCents(g.gross));
    var oop = (g.costs || []).reduce(function (a, k) { return a + (k && k.paidBy ? Math.round(Number(k.cents) || 0) : 0); }, 0);
    document.getElementById('pe').value = M().plain(Math.max(0, M().toCents(g.exp) - oop));
    U().openFormSheet('Edit payout', closed);
    var pf = document.getElementById('pf'); pf.style.display = 'flex'; pf.style.flexDirection = 'column';
    U().formOpened();
    K().setForm(prefill(g));
    buildEditUi(g);
    K().drawForm();
    var w = document.getElementById('pe-why'); if (w && edit.correction) w.value = '';
  }
  /** The form's people and costs as the payout has them. */
  function prefill(g) {
    var rost = K().roster(), mine = {}, people = [], cents = edit.oldCents;
    (g.lineup || []).forEach(function (r) { if (r) mine[String(r.id)] = r; });
    rost.forEach(function (m) {
      var id = String(m.id), r = mine[id];
      var on = edit.legacy ? (edit.unestablished ? m.role !== 'guest' : !!cents[id]) : !!r;
      var p = { id: id, name: m.name || 'Bandmate', on: on, shares: 1, flat: null, mode: 'shares', note: '', sub: false, unavailable: false, guest: m.role === 'guest' };
      if (r) { if (r.flat != null) { p.mode = 'flat'; p.flat = Math.round(Number(r.flat) || 0); } else p.shares = Number(r.shares) > 0 ? Number(r.shares) : 1; p.note = r.note || ''; }
      people.push(p); delete mine[id];
    });
    // Subs and anyone no longer on the roster keep their line.
    (g.lineup || []).forEach(function (r) {
      if (!r || !mine[String(r.id)]) return;
      var p = { id: String(r.id), name: r.name || 'Bandmate', on: true, shares: 1, flat: null, mode: 'shares', note: r.note || '', sub: true };
      if (r.flat != null) { p.mode = 'flat'; p.flat = Math.round(Number(r.flat) || 0); } else p.shares = Number(r.shares) > 0 ? Number(r.shares) : 1;
      people.push(p);
    });
    var costs = (g.costs || []).filter(function (k) { return k && k.paidBy; }).map(function (k) {
      return { paidBy: String(k.paidBy), name: k.paidByName || nameFor(k.paidBy, g), label: k.label || '', cents: Math.round(Number(k.cents) || 0), requestId: k.requestId || undefined, locked: !!k.requestId };
    });
    return { open: true, costs: costs, people: people };
  }
  function buildEditUi(g) {
    var pf = document.getElementById('pf'), sel = document.getElementById('pgig'), actions = pf.querySelector('.r2');
    var top = document.createElement('div'); top.className = 'pe-top'; top.id = 'pe-top';
    var t = '';
    if (edit.correction) t += '<span class="pe-note-from">' + esc(edit.correction.toName || 'A bandmate') + ' says</span>“' + esc(edit.correction.note) + '”';
    if (edit.legacy) t += '<span class="pe-legacy">This payout was logged before who played was saved. Saving keeps the split as logged' + (edit.unestablished ? ' (it isn’t on record, so check who played)' : '') + ', and it stays that way when someone joins or leaves.</span>';
    if (t) { top.innerHTML = t; pf.insertBefore(top, pf.firstChild); }
    // A date of its own (the gig sets it; Not on the calendar keeps the payout's date).
    var dl = document.createElement('label'); dl.className = 'onb-label pe-date-l'; dl.setAttribute('for', 'pe-date'); dl.textContent = 'Date';
    var di = document.createElement('input'); di.type = 'date'; di.id = 'pe-date'; di.className = 'fi2 onb-input'; di.value = g.date || '';
    sel.parentNode.insertBefore(di, sel.nextSibling); sel.parentNode.insertBefore(dl, di);
    sel.addEventListener('change', gigChanged);
    var ex = document.createElement('div'); ex.id = 'pe-extra';
    ex.innerHTML = '<label class="onb-label" for="pe-why">What changed?</label><input id="pe-why" class="fi2 onb-input" maxlength="140" autocomplete="off" placeholder="e.g. The venue paid $100 more">' +
      '<div class="pe-count" aria-live="polite">0/140</div><div class="pe-changes" id="pe-changes" aria-live="polite"><div class="pe-ch-t">Changes</div></div>';
    pf.insertBefore(ex, actions);
    var why = ex.querySelector('#pe-why');
    why.oninput = function () { ex.querySelector('.pe-count').textContent = why.value.length + '/140'; };
    ['pv', 'pe-date'].forEach(function (id) { var el = document.getElementById(id); if (el) el.addEventListener('input', formChanged); });
    var btn = actions.querySelector('button'); btn.textContent = 'Save changes'; btn.onclick = function () { save(btn); };
  }
  function gigChanged() {
    if (!edit) return;
    var sel = document.getElementById('pgig'), pv = document.getElementById('pv'), di = document.getElementById('pe-date');
    var g = null; try { g = _ootPayPastGigs().find(function (x) { return String(x.id) === sel.value; }); } catch (e) {}
    if (g && di) di.value = g.date;
    if (!sel.value || String(sel.value) === String(edit.old.gigId)) { if (!pv.value) pv.value = edit.old.venue || ''; if (String(sel.value) === String(edit.old.gigId) && di) di.value = edit.old.date; }
    formChanged();
  }
  /** Close: put the form back as Split gig pay found it. Cancel (no save) goes back to the payout sheet. */
  function closed() {
    var e = edit; edit = null;
    ['pe-top', 'pe-extra', 'pe-date'].forEach(function (id) { var el = document.getElementById(id); if (el) el.remove(); });
    var dl = document.querySelector('#pf .pe-date-l'); if (dl) dl.remove();
    var sel = document.getElementById('pgig'); if (sel) sel.removeEventListener('change', gigChanged);
    var btn = document.querySelector('#pf .r2 button'); if (btn) { btn.textContent = 'Add'; btn.disabled = false; btn.onclick = function () { adPay(); }; }
    ['pv', 'pg', 'pe'].forEach(function (id) { var el = document.getElementById(id); if (el) el.value = ''; });
    K().setForm(null);
    var host = document.getElementById('pay-split'); if (host) host.innerHTML = '';
    if (e && !e.saved) setTimeout(function () { U().reopenBreakdown(e.id); }, 0);
  }

  /** The preview: one line per field and per person the change touches. */
  function diffNow() {
    var c = K().compute(), o = edit.old, out = { fields: {}, people: [], c: c };
    var di = document.getElementById('pe-date'), pv = document.getElementById('pv');
    var now = { gross: c.gross, exp: c.other + c.oop, venue: (pv && pv.value.trim()) || '', date: (di && di.value) || o.date };
    if (M().toCents(o.gross) !== now.gross) out.fields.gross = [Number(o.gross) || 0, now.gross / 100];
    if (M().toCents(o.exp) !== now.exp) out.fields.exp = [Number(o.exp) || 0, now.exp / 100];
    if ((o.venue || '') !== now.venue) out.fields.venue = [o.venue || '', now.venue];
    if ((o.date || '') !== now.date) out.fields.date = [o.date || '', now.date];
    var nowCents = {}; c.playing.forEach(function (p) { if (p.id) nowCents[p.id] = c.by[p.id] || 0; });
    var reimb = {}; (K().getForm().costs || []).forEach(function (k) { if (k.paidBy && k.cents) reimb[k.paidBy] = (reimb[k.paidBy] || 0) + k.cents; });
    var ids = Object.keys(edit.oldCents).concat(Object.keys(nowCents).filter(function (k) { return !(k in edit.oldCents); }));
    ids.forEach(function (id) {
      var a = id in edit.oldCents ? edit.oldCents[id] : null, b = id in nowCents ? nowCents[id] : null;
      if (a === b) return;
      var p = K().getForm().people.find(function (x) { return x.id === id; });
      out.people.push({ id: id, name: (p && p.name) || nameFor(id, o), from: a, to: b, paid: paidFor(o.id, id), due: (b || 0) + (reimb[id] || 0) });
    });
    out.now = now;
    return out;
  }
  function personLine(x) {
    var n = first(x.name);
    if (x.paid) return n + ' is paid ' + fmt(x.paid) + ' · now owed ' + fmt(x.due) + (x.paid > x.due ? ' · overpaid ' + fmt(x.paid - x.due) : x.paid < x.due ? ' · still owed ' + fmt(x.due - x.paid) : ' · all square');
    return n + ' ' + (x.from == null ? 'not playing' : fmt(x.from)) + ' → ' + (x.to == null ? 'not playing' : fmt(x.to));
  }
  function formChanged() {
    if (!edit || !K().getForm()) return;
    var box = document.getElementById('pe-changes'); if (!box) return;
    var d = diffNow(), lines = [];
    Object.keys(d.fields).forEach(function (k) { lines.push('<div class="pe-ch" data-field="' + k + '">' + esc((FIELD[k] || k) + ' ' + fieldText(k, d.fields[k][0]) + ' → ' + fieldText(k, d.fields[k][1])) + '</div>'); });
    d.people.forEach(function (x) { lines.push('<div class="pe-ch" data-person="' + esc(x.id) + '">' + esc(personLine(x)) + '</div>'); });
    if (d.now.gross < d.now.exp) lines.push('<div class="pe-ch pe-bad">Gross pay is less than the expenses.</div>');
    box.innerHTML = '<div class="pe-ch-t">Changes</div>' + (lines.join('') || '<div class="pe-ch pe-none">Nothing changed yet.</div>');
  }

  function save(btn) {
    if (!edit || edit.saving) return;
    var why = document.getElementById('pe-why'), reason = (why.value || '').trim();
    var v = document.getElementById('pv').value.trim(), gross = parseFloat(document.getElementById('pg').value) || 0, exp = parseFloat(document.getElementById('pe').value) || 0;
    if (!v) { toast_('Add the venue', 'error'); return; }
    if (!gross) { toast_('Add the gross pay', 'error'); return; }
    var d = diffNow();
    if (d.now.gross < d.now.exp) { toast_('Gross pay can’t be less than the expenses', 'error'); return; }
    if (!reason) { toast_('Say what changed (your bandmates see it)', 'error'); why.focus(); return; }
    var di = document.getElementById('pe-date'), date = (di && di.value) || edit.old.date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast_('Pick the date', 'error'); return; }
    var sel = document.getElementById('pgig'), gigId = sel && sel.value ? sel.value : '';
    var p = { id: edit.old.id, date: date, venue: v, gross: gross, exp: exp }; if (gigId) p.gigId = gigId;
    var e = edit, out = K().decorate(p);   // the same checks and split as Add (why a share, who paid…)
    if (!out) return;
    var o = e.old, doc = Object.assign({}, o, out);
    ['createdBy', 'createdByName', 'createdAt'].forEach(function (k) { if (k in o) doc[k] = o[k]; else delete doc[k]; });
    if (!gigId) delete doc.gigId;
    var at = Date.now(), cents = {};
    d.people.forEach(function (x) { cents[x.id] = [x.from, x.to]; });
    var entry = { at: at, by: me(), byName: nameNow().slice(0, 80), reason: reason.slice(0, 140), changes: d.fields, cents: cents };
    doc.edits = (Array.isArray(o.edits) ? o.edits : []).concat([entry]).slice(-MAX_EDITS);
    doc.editedAt = at; doc.editedBy = me(); doc.editedByName = entry.byName;
    doc = clean(doc);
    e.saving = true; btn.disabled = true;
    var ref = K().col().doc(String(e.id));
    var corrRef = e.correction ? corrCol().doc(String(e.correction.id)) : null;
    var told = d.people.filter(function (x) { return x.id !== me() && !/^sub-/.test(x.id); }).length;
    // PAY-PRIVATE: each player's own part of the payout is rewritten in the same transaction, so a musician's line
    // changes with the payout (retried without the parts where the rules have none yet).
    var UI = window.OOT_PAY_UI, parts = [];
    try { if (UI && UI.partOps) parts = UI.partOps(K().entries().map(function (x) { return x && String(x.id) === String(e.id) ? doc : x; }), e.id); } catch (_) { parts = []; }
    var run = function (withParts) {
      return db.runTransaction(function (tx) {
        return tx.get(ref).then(function (cur) {
          if (!cur.exists) { var gone = new Error('gone'); gone.code = 'oot-gone'; throw gone; }
          var now = cur.data() || {};
          if ((now.editedAt || null) !== e.openEditedAt) { var x = new Error('conflict'); x.code = 'oot-conflict'; x.who = now.editedByName || 'Another bandleader'; throw x; }
          tx.set(ref, doc);
          if (corrRef) tx.update(corrRef, { status: 'fixed', decidedBy: me(), decidedByName: entry.byName, decidedAt: at, editAt: at });
          if (withParts) UI.writeParts(tx, parts);
        });
      });
    };
    run(parts.length > 0).catch(function (err) { if (parts.length && err && err.code === 'permission-denied') return run(false); throw err; })
      .then(function () { return whenShown(e.id, function (g) { return g.editedAt === at; }); }).then(function () {
      e.saved = true;
      var ov = document.getElementById('oot-pay-new'); if (ov) ov.remove();
      U().closeFormSheet(); closed();
      toast_(v + ' updated' + (told ? ' · ' + told + (told === 1 ? ' bandmate' : ' bandmates') + ' told' : ''), 'success');
      reopenWhen(e.id, function (g) { return g.editedAt === at; });
    }, function (err) {
      e.saving = false; btn.disabled = false;
      var ov = document.getElementById('oot-pay-new'); if (ov) ov.remove();
      U().closeFormSheet(); e.saved = true; closed();
      if (err && err.code === 'oot-conflict') {
        appConfirm({ title: 'Changed a moment ago', message: err.who + ' changed this a moment ago — reload.', okLabel: 'Reload', destructive: false, icon: false }).then(function (ok) { if (ok) reopenWhen(e.id, function () { return true; }, function () { editPayout(e.id, { correction: e.correction }); }); });
      } else if (err && err.code === 'oot-gone') toast_('That payout was removed a moment ago.', 'error');
      else { try { _ootBandWriteFailed(err, 'payout'); } catch (_) { toast_('Not saved', 'error'); } }
    });
  }
  /**
   * OFFLINE-SHOW (Dec 25): with the band's data kept on the phone, a save can finish a few seconds before the pay log
   * shows it. The edit sheet waits for that (its Save stays busy, up to 4 s) and then closes, so the payout reopens at
   * once with the new figures instead of popping up later over whatever the leader did next (payprivate PP-B1: it came
   * back over the log as it was being closed).
   */
  function whenShown(id, ok) {
    return new Promise(function (res) {
      var t0 = Date.now();
      (function check() { var g = byId(id); if ((g && ok(g)) || Date.now() - t0 > 4000) return res(); setTimeout(check, 80); })();
    });
  }
  /** Once the pay log shows the saved version, open the payout sheet again (or run then()). */
  function reopenWhen(id, ok, then, tries) {
    tries = tries || 0;
    var g = byId(id);
    if ((!g || !ok(g)) && tries < 40) { setTimeout(function () { reopenWhen(id, ok, then, tries + 1); }, 100); return; }
    if (then) then(); else U().reopenBreakdown(id);
  }

  // ── Edit a payment (a person's sheet → Edit) ─────────────────────────────────────────────────────────────────────
  function paymentEdited(id) { var e = byId(id); return !!(e && Array.isArray(e.edits) && e.edits.length); }
  function editPayment(id, back) {
    if (!admin()) return;
    var pm = byId(id); if (!pm || pm.kind !== 'payment') return;
    injectCss();
    var neg = Number(pm.cents) < 0, openAt = pm.editedAt || null;
    var body = '<div class="onb-muted" style="margin:0 0 6px">' + esc((neg ? 'Payment from ' : 'Payment to ') + nameFor(pm.to)) + (pm.forPay && byId(pm.forPay) ? ' · ' + esc(byId(pm.forPay).venue || '') : '') + '</div>' +
      '<label class="onb-label">Amount ($)<input class="onb-input pe-amt" type="number" inputmode="decimal" step="0.01" min="0" value="' + M().plain(Math.abs(Number(pm.cents) || 0)) + '"></label>' +
      '<div class="onb-label">How</div><div class="fly-seg pe-how" role="group" aria-label="How it was paid">' + L().METHODS.map(function (m) { return '<button type="button" data-m="' + m[0] + '" aria-pressed="' + (m[0] === pm.method) + '">' + m[1] + '</button>'; }).join('') + '</div>' +
      '<label class="onb-label">Date<input class="onb-input pe-pdate" type="date" value="' + esc(pm.date || '') + '"></label>' +
      '<label class="onb-label">Note (optional)<input class="onb-input pe-pnote" maxlength="140" value="' + esc(pm.note || '') + '"></label>' +
      '<label class="onb-label">What changed?<input class="onb-input pe-pwhy" maxlength="140" autocomplete="off" placeholder="e.g. It was $180, not $200"></label>' +
      '<div class="ps-actions"><button type="button" class="onb-primary pe-psave">Save changes</button></div>';
    var ov = K().sheet('oot-pay-pmedit', 'Edit payment', body, { z: 10020 });
    var method = pm.method || 'cash';
    ov.querySelectorAll('.pe-how button').forEach(function (b) { b.onclick = function () { method = b.getAttribute('data-m'); ov.querySelectorAll('.pe-how button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); }; });
    ov.querySelector('.pe-psave').onclick = function () {
      var btn = this, amt = M().toCents(ov.querySelector('.pe-amt').value) * (neg ? -1 : 1), date = ov.querySelector('.pe-pdate').value || pm.date;
      var note = ov.querySelector('.pe-pnote').value.trim(), reason = ov.querySelector('.pe-pwhy').value.trim();
      if (!amt) { toast_('Add the amount', 'error'); return; }
      var changes = {}, cents = {};
      if (method !== (pm.method || '')) changes.method = [pm.method || '', method];
      if (date !== (pm.date || '')) changes.date = [pm.date || '', date];
      if (note !== (pm.note || '')) changes.note = [pm.note || '', note];
      if (amt !== Math.round(Number(pm.cents) || 0)) cents[String(pm.to)] = [Math.round(Number(pm.cents) || 0), amt];
      if (!Object.keys(changes).length && !Object.keys(cents).length) { toast_('Nothing changed yet'); return; }
      if (!reason) { toast_('Say what changed (' + first(nameFor(pm.to)) + ' sees it)', 'error'); ov.querySelector('.pe-pwhy').focus(); return; }
      var at = Date.now(), entry = { at: at, by: me(), byName: nameNow().slice(0, 80), reason: reason.slice(0, 140), changes: changes, cents: cents };
      var doc = clean(Object.assign({}, pm, { cents: amt, method: method, date: date, note: note, edits: (Array.isArray(pm.edits) ? pm.edits : []).concat([entry]).slice(-MAX_EDITS), editedAt: at, editedBy: me(), editedByName: entry.byName }));
      var ref = K().col().doc(String(pm.id));
      btn.disabled = true;
      db.runTransaction(function (tx) {
        return tx.get(ref).then(function (cur) {
          if (!cur.exists) { var g = new Error('gone'); g.code = 'oot-gone'; throw g; }
          if (((cur.data() || {}).editedAt || null) !== openAt) { var x = new Error('conflict'); x.code = 'oot-conflict'; x.who = (cur.data() || {}).editedByName || 'Another bandleader'; throw x; }
          tx.set(ref, doc);
        });
      }).then(function () { return whenShown(pm.id, function (g) { return g.editedAt === at; }); }).then(function () {
        ov.remove(); toast_('Payment updated', 'success');
        reopenWhen(pm.id, function (g) { return g.editedAt === at; }, back || function () {});
      }, function (err) {
        btn.disabled = false;
        if (err && err.code === 'oot-conflict') { ov.remove(); appConfirm({ title: 'Changed a moment ago', message: err.who + ' changed this a moment ago — reload.', okLabel: 'Reload', destructive: false, icon: false }).then(function (ok) { if (ok) reopenWhen(pm.id, function () { return true; }, function () { editPayment(pm.id, back); }); }); }
        else if (err && err.code === 'oot-gone') { ov.remove(); toast_('That payment was undone a moment ago.', 'error'); }
        else { try { _ootBandWriteFailed(err, 'payment'); } catch (_) {} }
      });
    };
    // Save dims until the payment changes (the "What changed?" line alone is not a change).
    if (window._ootSaveWatch) window._ootSaveWatch(ov, { save: '.pe-psave', close: '.ps-close', what: 'payment', skip: '.pe-pwhy' });
  }

  // ── Report a problem (bands/{b}/payCorrections) ──────────────────────────────────────────────────────────────────
  var corr = { list: [], key: '', unsub: null, ready: false };
  function corrCol() { return db.collection('bands/' + K().bandId() + '/payCorrections'); }
  /** Listen to the reports this phone may read: every one for owners and admins, a musician's own. */
  function ensure() {
    var b = K().bandId(), m = me(); if (!b || !m) return;
    var role = ''; try { role = _ootMyBandRole(); } catch (e) {}
    var key = b + '|' + m + '|' + role;
    if (key === corr.key) return;
    if (corr.unsub) { try { corr.unsub(); } catch (e) {} corr.unsub = null; }
    corr.key = key; corr.list = []; corr.ready = false;
    if (role !== 'owner' && role !== 'admin' && role !== 'member' && role !== 'guest') return;   // SUB-OWN-PAY: a sub's own reports too
    var q = admin() ? corrCol() : corrCol().where('to', '==', m);
    try {
      corr.unsub = q.onSnapshot(function (snap) {
        var l = []; snap.forEach(function (d) { l.push(Object.assign({ id: d.id }, d.data())); });
        corr.list = l; corr.ready = true;
        try { _ootRenderNoticeBadges(); } catch (e) {}
        var ov = document.getElementById('oot-pay-split'); if (ov && !document.getElementById('oot-pay-problem') && !document.getElementById('oot-pay-new') && !(_ootTab() && OOT_TABLET_PANES.payAway())) U().reopenBreakdown(ov.getAttribute('data-pay-id'));
      }, function (err) { corr.ready = false; try { console.warn('[pay] reports', err && err.code); } catch (e) {} });
    } catch (e) { corr.ready = false; }
  }
  function myReports(payId) {
    return corr.list.filter(function (c) { return String(c.to) === me() && (payId == null || String(c.payId) === String(payId)); }).sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
  }
  function reportSheet(g, existing) {
    var body = '<div class="onb-muted" style="margin:0 0 6px">' + esc((g.venue || 'Payout') + ' · ' + K().dateLabel(g.date)) + '. Tell the bandleader what looks wrong. Only the band’s owners and admins see this.</div>' +
      '<label class="onb-label" for="pe-rep-note">What’s wrong?</label><textarea id="pe-rep-note" class="onb-input pe-note-in" maxlength="140" placeholder="e.g. I played all three sets, not two">' + esc(existing ? existing.note : '') + '</textarea>' +
      '<div class="pe-count" style="font-size:12px;color:var(--sh-muted);text-align:right;margin-top:4px">' + (existing ? existing.note.length : 0) + '/140</div>' +
      '<div class="ps-actions"><button type="button" class="onb-primary pe-rep-send">' + (existing ? 'Save' : 'Send to the bandleader') + '</button>' +
      (existing ? '<button type="button" class="ps-remove pe-rep-withdraw">Withdraw report</button>' : '') + '</div>';
    var ov = K().sheet('oot-pay-problem', existing ? 'Your report' : 'Something’s wrong?', body, { z: 10010 });
    var ta = ov.querySelector('#pe-rep-note'), cnt = ov.querySelector('.pe-count');
    ta.oninput = function () { cnt.textContent = ta.value.length + '/140'; };
    setTimeout(function () { try { ta.focus(); } catch (e) {} }, 50);
    ov.querySelector('.pe-rep-send').onclick = function () {
      var note = ta.value.trim(), btn = this;
      if (!note) { toast_('Say what looks wrong', 'error'); ta.focus(); return; }
      btn.disabled = true;
      var w;
      if (existing) w = corrCol().doc(String(existing.id)).update({ note: note.slice(0, 140), updatedAt: Date.now() });
      else {
        var id = K().newId('pc-');
        w = corrCol().doc(id).set({ id: id, kind: 'correction', payId: String(g.id), venue: String(g.venue || '').slice(0, 140), date: String(g.date || '').slice(0, 10), to: me(), toName: nameNow().slice(0, 80), note: note.slice(0, 140), status: 'waiting', createdBy: me(), createdAt: Date.now() });
      }
      _ootAfterWrite(_ootBandWrite(function () { return w; }, 'report'), function () { ov.remove(); toast_(existing ? 'Report updated' : 'Sent to the bandleader', 'success'); refreshPayout(g.id); });
      w.catch(function () { btn.disabled = false; });
    };
    var wd = ov.querySelector('.pe-rep-withdraw'); if (wd) wd.onclick = function () { ov.remove(); withdraw(existing, g); };
    if (existing && window._ootSaveWatch) window._ootSaveWatch(ov, { save: '.pe-rep-send', close: '.ps-close', what: 'report' });   // Save dims until the report changes
  }
  /** The payout's sheet, if it is open, drawn again (a report sent, changed or withdrawn shows at once). */
  function refreshPayout(id) {
    var ov = document.getElementById('oot-pay-split');
    if (ov && (id == null || ov.getAttribute('data-pay-id') === String(id)) && !(_ootTab() && OOT_TABLET_PANES.payAway())) U().reopenBreakdown(ov.getAttribute('data-pay-id'));
  }
  function withdraw(c, g) {
    if (!c) return;
    appConfirm({ title: 'Withdraw your report?', message: 'The bandleader won’t see it any more.', okLabel: 'Withdraw' }).then(function (ok) {
      if (!ok) return;
      _ootAfterWrite(_ootBandWrite(function () { return corrCol().doc(String(c.id)).delete(); }, 'report'), function () { toast_('Report withdrawn'); refreshPayout(g && g.id); });
    });
  }
  /** A leader: the report, then Edit payout (the note on top of the form) or Not a mistake (a short reply). */
  function correctionSheet(id) {
    var c = corr.list.find(function (x) { return String(x.id) === String(id); });
    if (!c) { toast_('That report is no longer waiting.'); return; }
    var g = byId(c.payId);
    var waiting = c.status === 'waiting';
    var body = '<div class="onb-muted">' + esc((c.venue || (g && g.venue) || 'Payout') + (c.date ? ' · ' + K().dateLabel(c.date) : '')) + '</div>' +
      '<div class="onb-label">' + esc(c.toName || 'A bandmate') + ' says</div><div class="pe-quote">“' + esc(c.note) + '”</div>' +
      (waiting ? '<div class="ps-actions pe-dec">' + (g ? '<button type="button" class="onb-primary pe-dec-edit">Edit payout</button>' : '') + '<button type="button" class="onb-secondary pe-dec-no">Not a mistake</button></div>'
        : '<div class="onb-muted" style="margin-top:8px">' + esc(c.status === 'declined' ? 'Not a mistake: “' + (c.reply || '') + '”' : 'Fixed: the payout was edited') + '</div>');
    var ov = K().sheet('oot-pay-corr', 'Report a problem', body);
    var ed = ov.querySelector('.pe-dec-edit'); if (ed) ed.onclick = function () { ov.remove(); editPayout(c.payId, { correction: c }); };
    var no = ov.querySelector('.pe-dec-no'); if (no) no.onclick = function () {
      var acts = ov.querySelector('.pe-dec');
      acts.innerHTML = '<label class="onb-label">Your reply (' + esc(first(c.toName || 'they')) + ' sees this)<input class="onb-input pe-reply" maxlength="140" placeholder="e.g. You left after the second set"></label><button type="button" class="onb-primary pe-reply-go">Send reply</button><button type="button" class="onb-secondary pe-reply-back">Back</button>';
      acts.querySelector('.pe-reply').focus();
      acts.querySelector('.pe-reply-back').onclick = function () { correctionSheet(id); };
      acts.querySelector('.pe-reply-go').onclick = function () {
        var reply = acts.querySelector('.pe-reply').value.trim();
        if (!reply) { toast_('Say why, so ' + first(c.toName || 'they') + ' knows', 'error'); return; }
        _ootAfterWrite(_ootBandWrite(function () { return corrCol().doc(String(c.id)).update({ status: 'declined', reply: reply.slice(0, 140), decidedBy: me(), decidedByName: nameNow().slice(0, 80), decidedAt: Date.now() }); }, 'report'),
          function () { ov.remove(); toast_('Reply sent to ' + first(c.toName || 'them'), 'success'); });
      };
    };
  }

  // ── Needs my attention ───────────────────────────────────────────────────────────────────────────────────────────
  function seenKey() { return 'oot_payedit_seen_' + K().bandId() + '_' + me(); }
  function seenMap() { try { return JSON.parse(localStorage.getItem(seenKey()) || '{}') || {}; } catch (e) { return {}; } }
  function markSeen(id) { try { var m = seenMap(); m[id] = Date.now(); localStorage.setItem(seenKey(), JSON.stringify(m)); } catch (e) {} }
  function goPay() {
    var ns = document.getElementById('oot-notice-sheet'); if (ns) ns.remove();
    var sc = document.getElementById('sc-pay');
    if (!(sc && sc.classList.contains('on'))) { try { window._ootUserNavAt = Date.now(); _gotoTab('pay'); } catch (e) {} }
  }
  function openPayout(payId, tries) {
    tries = tries || 0;
    if (!tries) goPay();
    if (!byId(payId)) { if (tries < 30) setTimeout(function () { openPayout(payId, tries + 1); }, 150); else toast_('That payout is no longer on Pay.'); return; }
    U().reopenBreakdown(payId);
  }
  /** Every Pay notice this module raises, seen or not (wireBreakdown marks a payout's as seen). */
  function attentionRaw(band) {
    if (!K().on() || !me()) return [];
    var out = [], mine = me(), since = Date.now() - 60 * 864e5;
    entries().forEach(function (e) {
      if (!e || !Array.isArray(e.edits)) return;
      e.edits.forEach(function (ed) {
        if (!ed || ed.by === mine || !(ed.at > since) || !ed.cents || !Object.prototype.hasOwnProperty.call(ed.cents, mine)) return;
        var pr = ed.cents[mine] || [], a = pr[0], b = pr[1];
        if (a === b) return;
        var id = 'payedit-' + e.id + '-' + ed.at, title, payId = String(e.id), open;
        if (e.kind === 'payment') {
          var g = e.forPay ? byId(e.forPay) : null;
          payId = g ? String(g.id) : '';
          title = (g ? (g.venue || 'Gig') + ' payment' : 'A payment to you') + ' changed: ' + fmt(a || 0) + ' → ' + fmt(b || 0) + ' · ' + (ed.reason || '');
          open = function () { markSeen(id); goPay(); setTimeout(function () { K().personSheet(mine, null); }, 200); };
        } else {
          title = (e.venue || 'Gig') + ' payout changed: ' + (a == null ? 'you’re in the lineup now, your cut ' + fmt(b || 0) : b == null ? 'you’re no longer in the lineup (your cut was ' + fmt(a) + ')' : 'your cut ' + fmt(a) + ' → ' + fmt(b)) + ' · ' + (ed.reason || '');
          open = function () { markSeen(id); openPayout(e.id); };
        }
        out.push({ id: id, payId: payId, bandName: band || '', title: title, gigTitle: 'Changed by ' + (ed.byName || 'the bandleader') + ' · ' + when(ed.at), gigDate: '', button: 'Open the payout', open: open, at: ed.at });
      });
    });
    corr.list.forEach(function (c) {
      if (admin() && c.status === 'waiting') {
        out.push({ id: 'paycorr-' + c.id, payId: String(c.payId), decide: true, bandName: band || '', title: (c.toName || 'A bandmate') + ' says the ' + (c.venue || 'gig') + ' payout is wrong', gigTitle: '“' + (c.note || '') + '”', gigDate: '', button: 'Review it', at: c.createdAt || 0,
          open: function () { goPay(); if (_ootTab()) U().reopenBreakdown(c.payId); setTimeout(function () { correctionSheet(c.id); }, 150); } });   // a tablet: with that payout beside the log
      } else if (String(c.to) === mine && c.status !== 'waiting') {
        var nid = 'paycorr-' + c.id + '-' + c.status;
        out.push({ id: nid, payId: String(c.payId), bandName: band || '', title: 'Your report on ' + (c.venue || 'the payout') + ': ' + (c.status === 'declined' ? 'not a mistake' : 'fixed'), gigTitle: c.status === 'declined' ? '“' + (c.reply || '') + '” · ' + (c.decidedByName || 'the bandleader') : 'The payout was edited', gigDate: '', button: 'Open the payout', at: c.decidedAt || 0,
          open: function () { markSeen(nid); openPayout(c.payId); } });
      }
    });
    return out.sort(function (x, y) { return (y.at || 0) - (x.at || 0); });
  }
  function attention(band) { var seen = seenMap(); return attentionRaw(band).filter(function (n) { return n.decide || !seen[n.id]; }); }

  window.OOT_PAY_EDIT = { active: active, formChanged: formChanged, bannerHtml: bannerHtml, rowStatus: rowStatus, extraRows: extraRows, reportHtml: reportHtml, wireBreakdown: wireBreakdown,
    editPayout: editPayout, editPayment: editPayment, paymentEdited: paymentEdited, attention: attention, ensure: ensure, correctionSheet: correctionSheet, reportSheet: reportSheet };
})();
