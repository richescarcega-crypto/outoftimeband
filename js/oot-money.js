/**
 * OOT_MONEY — pay arithmetic in whole cents.
 *
 * Pay entries keep r968's shape ({id, date, venue, gross, exp} with dollar numbers).
 * All arithmetic converts to integer cents first, so $100.10 − $90.05 is exactly
 * $10.05, and a split always adds back to the total: the leftover cents go one each
 * to the first members in roster order.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.OOT_MONEY = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Dollars (number or string like "100.10" / "$1,234.5") → integer cents. */
  function toCents(v) {
    if (v == null || v === '') return 0;
    var n = typeof v === 'number' ? v : Number(String(v).replace(/[$,\s]/g, ''));
    if (!isFinite(n)) return 0;
    return Math.round(n * 100);
  }

  function netCents(entry) {
    return toCents(entry && entry.gross) - toCents(entry && entry.exp);
  }

  /** Cents → "1234.56" (spreadsheet number, no symbol or separators). */
  function plain(cents) {
    var neg = cents < 0;
    var c = Math.abs(Math.round(cents));
    var s = Math.floor(c / 100) + '.' + String(c % 100).padStart(2, '0');
    return (neg ? '-' : '') + s;
  }

  /** Cents → "$1,234.56" / "-$5.00". */
  function format(cents) {
    var neg = cents < 0;
    var c = Math.abs(Math.round(cents));
    var dollars = String(Math.floor(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + '$' + dollars + '.' + String(c % 100).padStart(2, '0');
  }

  /**
   * Split `cents` across `count` members. Returns `count` integer shares in roster
   * order; the first (cents mod count) members get one extra cent. Shares always sum
   * to `cents`. Negative totals split the same way (first members get one cent more
   * of the loss).
   */
  function split(cents, count) {
    count = Math.floor(count);
    if (!(count > 0)) return [];
    var total = Math.round(cents);
    var sign = total < 0 ? -1 : 1;
    var abs = Math.abs(total);
    var base = Math.floor(abs / count);
    var extra = abs - base * count;
    var out = [];
    for (var i = 0; i < count; i++) out.push(sign * (base + (i < extra ? 1 : 0)));
    return out;
  }

  /**
   * Per-member totals for a list of pay entries and a roster (array of {id, name}).
   * Returns { entries: [{entry, netCents, shares:[cents|null...], basis, others}], netTotal, memberTotals:[cents...] }.
   *
   * A payout moved from r968 carries the split r968 showed at the move (entry.split, reconciled to the
   * cent). It is kept whoever joins, leaves or is renamed later:
   *   basis 'kept'          — the stored split; `shares` are the roster members' stored cents (0 if they
   *                           weren't in it) and `others` lists people in it who aren't on the roster now;
   *   basis 'unestablished' — r968's records can't establish who was owed what: no shares (null), net only;
   *   basis 'recalculated'  — the amounts were edited after the move, so the stored split no longer adds
   *                           up: split across today's roster, as for any new payout;
   *   basis 'live'          — every other payout: split across today's roster.
   */
  function payout(entries, roster) {
    roster = roster || [];
    var n = roster.length;
    var memberTotals = [];
    for (var i = 0; i < n; i++) memberTotals.push(0);
    var netTotal = 0;
    var rows = (entries || []).map(function (e) {
      var net = netCents(e);
      netTotal += net;
      var sp = e && e.split;
      var basis = 'live', shares, others = [];
      if (sp && sp.status === 'unestablished') {
        basis = 'unestablished';
        shares = roster.map(function () { return null; });
      } else if (sp && Array.isArray(sp.shares) && sp.netCents === net) {
        basis = 'kept';
        var byId = {};
        sp.shares.forEach(function (x) { byId[String(x.memberId)] = x; });
        shares = roster.map(function (m) { var x = byId[String(m.id)]; if (x) x.__seen = true; return x ? x.cents : 0; });
        sp.shares.forEach(function (x) { if (!x.__seen) others.push({ memberId: x.memberId, name: x.name, cents: x.cents }); delete x.__seen; });
      } else {
        if (sp && Array.isArray(sp.shares)) basis = 'recalculated';
        shares = split(net, n);
      }
      shares.forEach(function (s, idx) { if (typeof s === 'number') memberTotals[idx] += s; });
      return { entry: e, netCents: net, shares: shares, basis: basis, others: others };
    });
    return { entries: rows, netTotal: netTotal, memberTotals: memberTotals };
  }

  return { toCents: toCents, netCents: netCents, plain: plain, format: format, split: split, payout: payout };
});
