/**
 * OOT_PAY_LEDGER — who is owed what, who has been paid, and the year's report (PAY-SHARES / PAY-REIMB / PAY-SETTLE,
 * Dec 9). Pure functions over the band's pay documents, all in whole cents (js/oot-money.js does the splitting).
 *
 * The pay documents (bands/{b}/pay, every one keeps r968's {id, date, venue, gross, exp}):
 *   gig payout ............ no `kind`. Logged with who played (v:2): lineup [{id, name, shares, flat, note, sub, cents}]
 *                           and costs [{label, cents, paidBy, paidByName}] (out of pocket, paid back to paidBy; they are
 *                           part of `exp`). Older payouts have no lineup and are split as they always were.
 *   payment ............... kind 'payment': to, toName, cents (negative: the person paid the band), method, forPay
 *                           (the payout it was for, optional), note. gross 0, exp 0.
 *   reimbursement / owed .. kind 'adjust': to, toName, cents, type 'reimb' | 'pay', label. gross 0, exp 0.
 *
 * Balances count only what is tracked: payouts logged with who played, payments and reimbursements. Payouts logged
 * before (no lineup) still count in pay totals and reports, but were paid before tracking began, so they owe nothing.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_PAY_LEDGER = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  var M = (typeof module === 'object' && module.exports) ? require('./oot-money.js') : root.OOT_MONEY;

  var METHODS = [['cash', 'Cash'], ['venmo', 'Venmo'], ['zelle', 'Zelle'], ['cashapp', 'Cash App'], ['paypal', 'PayPal'], ['check', 'Check'], ['other', 'Other']];
  function methodLabel(m) { for (var i = 0; i < METHODS.length; i++) if (METHODS[i][0] === m) return METHODS[i][1]; return m ? String(m) : ''; }
  function cents(v) { var n = Number(v); return isFinite(n) ? Math.round(n) : 0; }
  function byDate(a, b) { var d = String(a.date || '').localeCompare(String(b.date || '')); return d || String(a.id).localeCompare(String(b.id)); }
  function sgn(x) { return x < 0 ? -1 : (x > 0 ? 1 : 0); }

  /**
   * Every money movement, one per person: { date, personId, name, sub, type: 'pay'|'reimb'|'paid', cents, label,
   * shares, note, method, payId, tracked }. Pay from older payouts (no lineup) comes from OOT_MONEY.payout, exactly as
   * the Pay tab shows it, with tracked false.
   */
  function movements(entries, roster) {
    roster = roster || [];
    var out = [];
    var list = (entries || []).filter(Boolean).slice().sort(byDate);
    var legacy = M.payout(list.filter(function (e) { return M.isGig(e) && !M.hasLineup(e); }), roster);
    legacy.entries.forEach(function (row) {
      var e = row.entry;
      if (row.basis === 'unestablished') return;
      var how = row.basis === 'kept' ? 'Split as r968 showed it' : 'Equal split';
      roster.forEach(function (m, i) {
        var c = row.shares[i];
        if (typeof c === 'number' && c !== 0) out.push({ date: e.date, personId: String(m.id), name: m.name, type: 'pay', cents: c, label: e.venue || 'Gig', shares: how, note: '', payId: String(e.id), tracked: false });
      });
      (row.others || []).forEach(function (x) { if (x.cents) out.push({ date: e.date, personId: String(x.memberId), name: x.name || 'Former member', type: 'pay', cents: x.cents, label: e.venue || 'Gig', shares: how, note: '', payId: String(e.id), tracked: false }); });
    });
    list.forEach(function (e) {
      if (M.hasLineup(e)) {
        var lu = M.lineupCents(e);
        lu.rows.forEach(function (r) {
          out.push({ date: e.date, personId: r.id, name: r.name, sub: r.sub, type: 'pay', cents: r.cents, label: e.venue || 'Gig', shares: M.shareLabel(r), note: r.note, payId: String(e.id), tracked: true });
        });
        // Paid back only what came off the top: the costs must fit within the payout's expenses (PAY-FIX, Dec 10),
        // so a cost can't make the band owe more than the payout set aside for it.
        var costs = (e.costs || []).filter(function (c) { return c && cents(c.cents) > 0; });
        var costsFit = costs.reduce(function (a, c) { return a + cents(c.cents); }, 0) <= Math.round((Number(e.exp) || 0) * 100);
        (costsFit ? costs : []).forEach(function (c) {
          if (!c.paidBy) return;
          var who = lu.rows.find(function (r) { return r.id === String(c.paidBy); });
          out.push({ date: e.date, personId: String(c.paidBy), name: c.paidByName || (who && who.name) || '', sub: !!(who && who.sub), type: 'reimb', cents: cents(c.cents), label: (c.label || 'Expense') + ' · ' + (e.venue || 'Gig'), shares: '', note: '', payId: String(e.id), tracked: true });
        });
      } else if (e.kind === 'share') {
        // PAY-PRIVATE (Dec 24): a musician's own part of one payout (bands/{b}/payShares, see shareDocs below). Their
        // phone reads only these and their own payments, so it works out the same pay, paid back and balance as the
        // bandleader's phone does from the whole payout.
        if (typeof e.pay === 'number') out.push({ date: e.date, personId: String(e.to), name: e.toName || '', sub: !!e.sub, type: 'pay', cents: cents(e.pay), label: e.venue || 'Gig', shares: e.shares || '', note: e.note || '', payId: String(e.id), tracked: e.tracked !== false });
        (e.reimb || []).forEach(function (r) { if (r && cents(r.cents)) out.push({ date: e.date, personId: String(e.to), name: e.toName || '', sub: !!e.sub, type: 'reimb', cents: cents(r.cents), label: r.label || ('Expense · ' + (e.venue || 'Gig')), shares: '', note: '', payId: String(e.id), tracked: true }); });
      } else if (e.kind === 'adjust' && e.to) {
        out.push({ date: e.date, personId: String(e.to), name: e.toName || '', type: e.type === 'pay' ? 'pay' : 'reimb', cents: cents(e.cents), label: e.label || e.venue || (e.type === 'pay' ? 'Pay' : 'Reimbursement'), shares: '', note: e.note || '', payId: String(e.id), tracked: true, adjust: true });
      } else if (e.kind === 'request' && e.to && e.status === 'approved' && !e.inPay) {
        // An approved paid-back request: owed as a reimbursement until it's paid. Once added to a payout ('added'), the
        // payout's own expense line carries it instead.
        out.push({ date: e.date, personId: String(e.to), name: e.toName || '', type: 'reimb', cents: cents(e.cents), label: e.label || 'Paid back', shares: '', note: e.note || '', payId: String(e.id), tracked: true, adjust: true, request: true });
      } else if (e.kind === 'payment' && e.to) {
        out.push({ date: e.date, personId: String(e.to), name: e.toName || '', type: 'paid', cents: cents(e.cents), label: e.note || (e.forPay ? '' : 'Settle up'), method: e.method || '', forPay: e.forPay ? String(e.forPay) : '', payId: String(e.id), tracked: true });
      }
    });
    return out;
  }

  /**
   * Balances and per-payout status.
   * → { people: [{id, name, sub, member, pay, reimb, paid, balance, items:[...], payments:[...]}] (roster order, then
   *     others by first appearance), byId, pays: {payId: {people: [{id, name, pay, reimb, due, paid, status}], status}} }
   * balance > 0: the band owes them; < 0: they owe the band. An item's status: 'paid' | 'part' | 'owed' | 'none'.
   * Payments for a payout settle it first; the rest (settle up) pays off what is owed, oldest first.
   */
  function ledger(entries, roster) {
    roster = roster || [];
    var byId = {}, order = [];
    function person(id, name, sub) {
      var k = String(id);
      if (!byId[k]) { byId[k] = { id: k, name: name || '', sub: !!sub, member: false, pay: 0, reimb: 0, paid: 0, balance: 0, items: [], payments: [] }; order.push(k); }
      else if (name && !byId[k].name) byId[k].name = name;
      return byId[k];
    }
    roster.forEach(function (m) { var p = person(m.id, m.name); p.member = true; if (m.name) p.name = m.name; });
    var mv = movements(entries, roster).filter(function (x) { return x.tracked; });
    var itemsByKey = {};
    mv.forEach(function (x) {
      var p = person(x.personId, x.name, x.sub);
      if (x.type === 'paid') { p.paid += x.cents; p.payments.push(x); return; }
      if (x.type === 'pay') p.pay += x.cents; else p.reimb += x.cents;
      var key = x.payId + '|' + x.personId;
      var it = itemsByKey[key];
      if (!it) { it = itemsByKey[key] = { payId: x.payId, date: x.date, label: x.adjust ? x.label : String(x.label).replace(/^.* · /, ''), pay: 0, reimb: 0, due: 0, paid: 0, status: 'none', adjust: !!x.adjust }; p.items.push(it); }
      if (x.type === 'pay') { it.pay += x.cents; if (x.shares && !x.adjust && x.shares !== '1 share') it.shares = x.shares; if (x.note && !x.adjust) it.why = x.note; } else it.reimb += x.cents;
      it.due += x.cents;
    });
    order.forEach(function (k) {
      var p = byId[k];
      p.items.sort(byDate);
      var free = 0;
      // Payments for a given payout go to it first; anything over (or not for a payout) is free credit.
      p.payments.forEach(function (pm) {
        var it = pm.forPay ? itemsByKey[pm.forPay + '|' + k] : null;
        if (!it) { free += pm.cents; return; }
        var t = take(it.due - it.paid, pm.cents);
        it.paid += t; free += pm.cents - t;
      });
      p.items.forEach(function (it) { var t = take(it.due - it.paid, free); it.paid += t; free -= t; });
      p.items.forEach(function (it) {
        it.status = it.due === 0 ? 'none' : (it.paid === it.due ? 'paid' : (it.paid !== 0 && sgn(it.paid) === sgn(it.due) ? 'part' : 'owed'));
      });
      p.balance = p.pay + p.reimb - p.paid;
    });
    var pays = {};
    order.forEach(function (k) {
      byId[k].items.forEach(function (it) {
        var g = pays[it.payId] || (pays[it.payId] = { people: [], status: 'paid' });
        g.people.push({ id: k, name: byId[k].name, pay: it.pay, reimb: it.reimb, due: it.due, paid: it.paid, status: it.status });
      });
    });
    Object.keys(pays).forEach(function (id) {
      var ss = pays[id].people.map(function (x) { return x.status; }).filter(function (s) { return s !== 'none'; });
      pays[id].status = !ss.length ? 'none' : ss.every(function (s) { return s === 'paid'; }) ? 'paid' : (ss.some(function (s) { return s !== 'owed'; }) ? 'part' : 'owed');
      pays[id].unpaid = pays[id].people.filter(function (x) { return x.status === 'owed' || x.status === 'part'; }).length;
    });
    return { people: order.map(function (k) { return byId[k]; }), byId: byId, pays: pays };
  }
  /** How much of `credit` goes to `remaining` (same sign only, never more than remaining). */
  function take(remaining, credit) {
    if (!remaining || !credit || sgn(remaining) !== sgn(credit)) return 0;
    return sgn(remaining) * Math.min(Math.abs(remaining), Math.abs(credit));
  }

  /** "Band owes Sam $85.00" / "Sam owes the band $20.00" / "Sam is all square". you: "Band owes you …". */
  function balanceText(p, you) {
    var who = you ? 'you' : (p.name || 'them');
    if (p.balance > 0) return 'Band owes ' + who + ' ' + M.format(p.balance);
    if (p.balance < 0) return (you ? 'You owe' : (p.name || 'They') + ' owes') + ' the band ' + M.format(-p.balance);
    return you ? 'You’re all square' : (p.name || 'They') + ' is all square';
  }

  /** Years that have any money in them, newest first (always includes `thisYear`). */
  function years(entries, thisYear) {
    var s = {}; if (thisYear) s[thisYear] = true;
    (entries || []).forEach(function (e) { var y = e && /^\d{4}/.test(String(e.date)) ? Number(String(e.date).slice(0, 4)) : null; if (y) s[y] = true; });
    return Object.keys(s).map(Number).sort(function (a, b) { return b - a; });
  }

  /**
   * One year's report. opts: { year, personId (optional: one person only) }.
   * → { year, people: [{id, name, sub, months: [{pay, reimb, paid} × 12], total: {pay, reimb, paid}, untracked}],
   *     total: {pay, reimb, paid}, rows: movements in that year (for the .csv) }
   * `untracked` is pay from payouts logged before payments were tracked (paid outside the app's records).
   */
  function report(entries, roster, opts) {
    opts = opts || {};
    var y = String(opts.year);
    var mv = movements(entries, roster).filter(function (x) { return String(x.date || '').slice(0, 4) === y && (!opts.personId || x.personId === String(opts.personId)); });
    var led = ledger(entries, roster);
    var order = led.people.map(function (p) { return p.id; });
    var byId = {}, people = [];
    function row(x) {
      if (!byId[x.personId]) {
        var months = []; for (var i = 0; i < 12; i++) months.push({ pay: 0, reimb: 0, paid: 0 });
        byId[x.personId] = { id: x.personId, name: (led.byId[x.personId] && led.byId[x.personId].name) || x.name, sub: !!(x.sub || (led.byId[x.personId] && led.byId[x.personId].sub)), months: months, total: { pay: 0, reimb: 0, paid: 0 }, untracked: 0 };
      }
      return byId[x.personId];
    }
    var total = { pay: 0, reimb: 0, paid: 0 };
    mv.forEach(function (x) {
      var r = row(x), mi = Number(String(x.date).slice(5, 7)) - 1;
      if (!(mi >= 0 && mi < 12)) mi = 0;
      r.months[mi][x.type] += x.cents; r.total[x.type] += x.cents; total[x.type] += x.cents;
      if (x.type === 'pay' && !x.tracked) r.untracked += x.cents;
    });
    Object.keys(byId).sort(function (a, b) {
      var ia = order.indexOf(a), ib = order.indexOf(b);
      return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib);
    }).forEach(function (k) { people.push(byId[k]); });
    return { year: Number(y), people: people, total: total, rows: mv };
  }

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var TYPE = { pay: 'Pay', reimb: 'Reimbursement', paid: 'Payment' };

  /** Spreadsheet text cell: a leading = + - @ would run as a formula. */
  function cell(v) {
    var t = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  }

  /**
   * The year's report as a .csv: one row per money movement (Date, Person, Type, Gig or note, Shares, Amount, How paid),
   * then each person's totals (Pay, Reimbursements, Paid, Balance now). Amounts are plain numbers. UTF-8 BOM for Excel.
   */
  function csv(entries, roster, opts) {
    var rep = report(entries, roster, opts);
    var led = ledger(entries, roster);
    var lines = [['Date', 'Person', 'Type', 'Gig or note', 'Shares', 'Amount', 'How paid']];
    rep.rows.slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)) || (a.type === 'paid') - (b.type === 'paid'); }).forEach(function (x) {
      var p = rep.people.find(function (q) { return q.id === x.personId; });
      lines.push([cell(x.date || ''), cell(((p && p.name) || x.name) + (x.sub ? ' (sub)' : '')), TYPE[x.type], cell(x.label + (x.note ? ' (' + x.note + ')' : '')), cell(x.shares || ''), M.plain(x.cents), x.type === 'paid' ? methodLabel(x.method) : (x.type === 'pay' && !x.tracked ? 'Before payment tracking' : '')]);
    });
    lines.push([]);
    lines.push(['Totals ' + rep.year, 'Person', 'Pay', 'Reimbursements', 'Paid', 'Balance now (band owes)']);
    rep.people.forEach(function (p) {
      var b = led.byId[p.id] ? led.byId[p.id].balance : 0;
      lines.push(['', cell(p.name + (p.sub ? ' (sub)' : '')), M.plain(p.total.pay), M.plain(p.total.reimb), M.plain(p.total.paid), M.plain(b)]);
    });
    lines.push(['', 'Everyone', M.plain(rep.total.pay), M.plain(rep.total.reimb), M.plain(rep.total.paid), '']);
    return '﻿' + lines.map(function (l) { return l.join(','); }).join('\r\n') + '\r\n';
  }

  /** Plain text of one person's year (or everyone's), for the share menu or a text message. */
  function reportText(entries, roster, opts) {
    opts = opts || {};
    var rep = report(entries, roster, opts);
    var led = ledger(entries, roster);
    var t = (opts.band ? opts.band + ' — ' : '') + 'Pay report ' + rep.year + '\n\n';
    if (!rep.people.length) return t + 'Nothing logged in ' + rep.year + '.\n';
    rep.people.forEach(function (p) {
      t += p.name + (p.sub ? ' (sub)' : '') + '\n';
      p.months.forEach(function (m, i) {
        if (!m.pay && !m.reimb && !m.paid) return;
        t += '  ' + MONTHS[i] + ': pay ' + M.format(m.pay) + (m.reimb ? ', paid back ' + M.format(m.reimb) : '') + (m.paid ? ', paid ' + M.format(m.paid) : '') + '\n';
      });
      t += '  ' + rep.year + ' total: pay ' + M.format(p.total.pay) + ', reimbursements ' + M.format(p.total.reimb) + ', paid ' + M.format(p.total.paid) + '\n';
      if (led.byId[p.id]) t += '  Now: ' + balanceText(led.byId[p.id], false) + '\n';
      t += '\n';
    });
    return t + 'Reimbursements are expenses paid back, kept apart from pay. For your records.\n';
  }

  /** Plain text of one payout: the amounts and each person's part, for the band chat or a text message. */
  function gigText(entry, roster, opts) {
    opts = opts || {};
    var e = entry, t = (e.venue || 'Gig') + (opts.dateLabel ? ' · ' + opts.dateLabel : (e.date ? ' · ' + e.date : '')) + '\n';
    var net = M.netCents(e);
    t += 'Gross ' + M.format(M.toCents(e.gross)) + ' − expenses ' + M.format(M.toCents(e.exp)) + ' = ' + M.format(net) + '\n';
    if (M.hasLineup(e)) {
      var lu = M.lineupCents(e), back = {};
      (e.costs || []).forEach(function (c) { if (c && c.paidBy) back[String(c.paidBy)] = (back[String(c.paidBy)] || 0) + cents(c.cents); });
      if (lu.split.flatTotal) t += 'Flat amounts ' + M.format(lu.split.flatTotal) + ' off the top\n';
      if (lu.split.shares) t += lu.split.shares + ' shares · ' + M.format(lu.split.perShare) + ' a share\n';
      lu.rows.forEach(function (r) {
        t += '• ' + r.name + (r.sub ? ' (sub)' : '') + ': ' + M.format(r.cents) + ' (' + M.shareLabel(r) + (r.note ? ', ' + r.note : '') + ')' + (back[r.id] ? ' + ' + M.format(back[r.id]) + ' paid back' : '') + '\n';
        delete back[r.id];
      });
      Object.keys(back).forEach(function (id) {
        var c = (e.costs || []).find(function (x) { return String(x.paidBy) === id; });
        t += '• ' + ((c && c.paidByName) || 'Bandmate') + ': ' + M.format(back[id]) + ' paid back\n';
      });
    } else {
      var po = M.payout([e], roster).entries[0];
      if (po && po.basis !== 'unestablished') (roster || []).forEach(function (m, i) { t += '• ' + m.name + ': ' + M.format(po.shares[i] || 0) + '\n'; });
    }
    return t;
  }

  /**
   * Where a paid-back request stands, in plain words. → { state: 'waiting'|'declined'|'owed'|'added'|'paid', text }
   * led: ledger(entries, roster); pays: the entries (to name the payout it was added to).
   */
  function requestState(req, led, all) {
    if (!req) return { state: 'waiting', text: 'Waiting for approval' };
    if (req.status === 'declined') return { state: 'declined', text: 'Declined' + (req.declineReason ? ': ' + req.declineReason : '') };
    if (req.status === 'waiting' || !req.status) return { state: 'waiting', text: 'Waiting for approval' };
    var p = led && led.byId[String(req.to)];
    if (req.inPay) {
      var g = (all || []).find(function (e) { return e && String(e.id) === String(req.inPay); });
      var it = p && p.items.find(function (i) { return i.payId === String(req.inPay); });
      var where = g ? (g.venue || 'the gig') : 'a payout';
      if (!g) return { state: 'paid', text: 'Added to a payout that was removed' };
      return it && it.status === 'paid' ? { state: 'paid', text: 'Paid back with ' + where } : { state: 'added', text: 'Approved \u00b7 added to ' + where + ' pay' };
    }
    var own = p && p.items.find(function (i) { return i.payId === String(req.id); });
    if (own && own.status === 'paid') return { state: 'paid', text: 'Approved \u00b7 paid back' };
    if (req.next) return { state: 'owed', text: 'Approved \u00b7 paid with the next gig pay' };
    return { state: 'owed', text: 'Approved \u00b7 owed' };
  }

  // ── PAY-PRIVATE (Rich, Dec 24: "Members should only see their own pay") ───────────────────────────────────────────
  // A payout (bands/{b}/pay/{id}) holds the gross, the expenses and everyone's part, so only owners and admins read it.
  // Each person on it gets their own part as bands/{b}/payShares/{payId}_{personId}, which only they and the leaders
  // read: what they were paid on it, why, what was paid back to them, and the changes made to their part. Their
  // payments, reimbursements and paid-back requests (pay entries with `to` = them) they read as before.
  var SHARE_KEYS = ['payId', 'to', 'toName', 'sub', 'date', 'venue', 'gigId', 'tracked', 'pay', 'shares', 'note', 'reimb', 'edits', 'createdAt', 'createdBy', 'v'];
  function shareId(payId, personId) { return String(payId) + '_' + String(personId); }
  /**
   * Every person's part of every payout, as the payShares documents should be: { docId: doc }. Worked out from the
   * same movements the bandleader's Pay tab shows (so a musician's balance, report and statuses match to the cent).
   * Someone a later edit took off the lineup keeps a part with no pay, so the change reaches them.
   */
  function shareDocs(entries, roster) {
    var list = (entries || []).filter(function (e) { return e && M.isGig(e) && e.id != null && /^[^\/]+$/.test(String(e.id)); });
    var byPay = {}; list.forEach(function (e) { byPay[String(e.id)] = e; });
    var out = {};
    function doc(e, personId, name, sub) {
      var k = shareId(e.id, personId);
      if (!out[k]) {
        out[k] = { payId: String(e.id), to: String(personId), toName: String(name || '').slice(0, 80), sub: !!sub, date: String(e.date || ''), venue: String(e.venue || '').slice(0, 140), tracked: true, pay: null, shares: '', note: '', reimb: [], edits: [], createdAt: Number(e.createdAt) || 0, createdBy: String(e.createdBy || ''), v: 1 };
        if (e.gigId != null && e.gigId !== '') out[k].gigId = String(e.gigId);
      }
      if (name && !out[k].toName) out[k].toName = String(name).slice(0, 80);
      if (sub) out[k].sub = true;
      return out[k];
    }
    movements(list, roster).forEach(function (x) {
      var e = byPay[x.payId]; if (!e || !/^[^\/]+$/.test(x.personId)) return;
      var d = doc(e, x.personId, x.name, x.sub);
      if (x.type === 'pay') { d.pay = (d.pay || 0) + x.cents; d.shares = x.shares || ''; d.note = x.note || ''; d.tracked = !!x.tracked; }
      else if (x.type === 'reimb') d.reimb.push({ label: String(x.label || '').slice(0, 200), cents: x.cents });
    });
    list.forEach(function (e) {
      (Array.isArray(e.edits) ? e.edits : []).forEach(function (ed) {
        if (!ed || !ed.cents) return;
        Object.keys(ed.cents).forEach(function (pid) {
          if (!/^[^\/]+$/.test(pid)) return;
          var k = shareId(e.id, pid);
          if (!out[k]) { var who = (roster || []).find(function (m) { return String(m.id) === pid; }); doc(e, pid, who ? who.name : '', false); }
          var pr = ed.cents[pid] || [];
          out[k].edits.push({ at: Number(ed.at) || 0, by: String(ed.by || ''), byName: String(ed.byName || '').slice(0, 80), reason: String(ed.reason || '').slice(0, 140), cents: (function () { var c = {}; c[pid] = [pr[0] == null ? null : pr[0], pr[1] == null ? null : pr[1]]; return c; })() });
        });
      });
    });
    Object.keys(out).forEach(function (k) { out[k] = JSON.parse(JSON.stringify(out[k])); });
    return out;
  }
  /** A payShares document as the Pay tab uses it: an entry of kind 'share' whose id is the payout's. */
  function shareEntry(d) {
    return Object.assign({}, d, { id: String(d.payId), kind: 'share' });
  }
  /** The same share, read back (key order and Firestore's shape aside): does it need writing? */
  function sameShare(a, b) {
    function stable(v) {
      if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
      if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
      return JSON.stringify(v === undefined ? null : v);
    }
    function norm(d) { var o = {}; if (!d) return null; SHARE_KEYS.forEach(function (k) { if (d[k] !== undefined) o[k] = d[k]; }); return stable(o); }
    return norm(a) === norm(b);
  }

  /** Venmo, Cash App and PayPal links (the app never moves money; the person confirms in their app). */
  function payLinks(h, centsAmt, note) {
    h = h || {};
    var amt = M.plain(Math.abs(centsAmt));
    var clean = function (v, re) { return String(v || '').trim().replace(re, ''); };
    var out = [];
    var v = clean(h.venmo, /^@+/); if (v) out.push({ method: 'venmo', label: 'Venmo', url: 'https://venmo.com/' + encodeURIComponent(v) + '?txn=pay&amount=' + amt + '&note=' + encodeURIComponent(note || '') });
    var c = clean(h.cashapp, /^\$+/); if (c) out.push({ method: 'cashapp', label: 'Cash App', url: 'https://cash.app/$' + encodeURIComponent(c) + '/' + amt });
    var pp = clean(h.paypal, /^(https?:\/\/)?(www\.)?paypal\.me\//i); if (pp) out.push({ method: 'paypal', label: 'PayPal', url: 'https://paypal.me/' + encodeURIComponent(pp) + '/' + amt + 'USD' });
    return out;
  }

  return { shareDocs: shareDocs, shareEntry: shareEntry, shareId: shareId, sameShare: sameShare, SHARE_KEYS: SHARE_KEYS, requestState: requestState, payLinks: payLinks, METHODS: METHODS, methodLabel: methodLabel, movements: movements, ledger: ledger, balanceText: balanceText, years: years, report: report, csv: csv, reportText: reportText, gigText: gigText, MONTHS: MONTHS };
});
