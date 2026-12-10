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
   *   basis 'live'          — every other payout logged before who-played was recorded: split across today's
   *                           roster (unchanged, so old payouts read and total exactly as they always have);
   *   basis 'lineup'        — logged with who played (PAY-SHARES): the amounts frozen on the entry; people who
   *                           aren't on the roster now (subs, former members) are listed in `others`.
   * Payment and reimbursement records (entries with a `kind`) are not payouts and are left out.
   */
  function payout(entries, roster) {
    roster = roster || [];
    var n = roster.length;
    var memberTotals = [];
    for (var i = 0; i < n; i++) memberTotals.push(0);
    var netTotal = 0;
    var rows = (entries || []).filter(isGig).map(function (e) {
      var net = netCents(e);
      netTotal += net;
      var sp = e && e.split;
      var basis = 'live', shares, others = [];
      var lu = hasLineup(e) ? lineupCents(e) : null;
      if (lu) {
        // A payout logged with who played: its people and amounts are frozen on the entry (PAY-SHARES).
        basis = 'lineup';
        var byPerson = {};
        lu.rows.forEach(function (x) { byPerson[String(x.id)] = x; });
        shares = roster.map(function (m) { var x = byPerson[String(m.id)]; if (x) x.__seen = true; return x ? x.cents : 0; });
        lu.rows.forEach(function (x) { if (!x.__seen) others.push({ memberId: x.id, name: x.name, cents: x.cents, sub: !!x.sub }); delete x.__seen; });
      } else if (sp && sp.status === 'unestablished') {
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
      return { entry: e, netCents: net, shares: shares, basis: basis, others: others, recomputed: !!(lu && lu.recomputed) };
    });
    return { entries: rows, netTotal: netTotal, memberTotals: memberTotals };
  }

  // ── PAY-SHARES: who played, shares, flat amounts (Dec 9) ─────────────────────────────────────────────────────────

  /** A gig payout (not a payment or reimbursement record: those carry `kind`). */
  function isGig(e) { return !e || !e.kind || e.kind === 'gig'; }
  /** Logged with who played (the new form): its people and amounts are frozen on the entry. */
  function hasLineup(e) { return !!e && isGig(e) && Array.isArray(e.lineup) && e.lineup.length > 0; }

  /** Shares → whole hundredths (1.5 → 150). Blank, zero, negative or not a number → 0 (no share). */
  function shareUnits(v) {
    var n = Number(v);
    if (v == null || v === '' || !isFinite(n) || n <= 0) return 0;
    return Math.round(n * 100);
  }
  /** A person's flat amount in cents, or null when they're paid by shares. */
  function flatOf(p) {
    if (!p || p.flat == null || p.flat === '') return null;
    var n = Number(p.flat);
    return isFinite(n) ? Math.round(n) : null;
  }

  /**
   * Split a net (cents) across who played. Flat amounts (cents) come off the top first; the rest (the pool) is split by
   * shares. Each part is rounded down to the cent and the leftover cents go one each to the share-holders in lineup
   * (roster) order, so equal shares give exactly split(); a loss splits the same way. The parts always add back to the
   * net, unless nobody holds a share (then `unallocated` is the part nobody was given).
   * lineup: [{shares, flat}]  →  { cents: [...], pool, flatTotal, shares (total), perShare, unallocated }
   */
  function shareSplit(net, lineup) {
    lineup = lineup || [];
    net = Math.round(net || 0);
    var flats = lineup.map(flatOf);
    var flatTotal = flats.reduce(function (a, f) { return a + (f || 0); }, 0);
    var pool = net - flatTotal;
    var units = lineup.map(function (p, i) { return flats[i] != null ? 0 : shareUnits(p && p.shares); });
    var U = units.reduce(function (a, u) { return a + u; }, 0);
    var out = flats.map(function (f) { return f != null ? f : 0; });
    if (U > 0) {
      var sign = pool < 0 ? -1 : 1, abs = Math.abs(pool), given = 0;
      var base = units.map(function (u) { var x = abs * u; return (x - (x % U)) / U; });   // exact whole-number floor
      base.forEach(function (b) { given += b; });
      var left = abs - given;   // always fewer than the number of share-holders
      units.forEach(function (u, i) {
        if (!u) return;
        out[i] = sign * (base[i] + (left > 0 ? 1 : 0));
        if (left > 0) left--;
      });
    }
    return { cents: out, pool: pool, flatTotal: flatTotal, shares: U / 100, perShare: U > 0 ? Math.round(pool * 100 / U) : 0, unallocated: U > 0 ? 0 : pool };
  }

  /**
   * Each person's pay on a payout logged with who played, worked out from who played, their shares and flat amounts
   * (frozen on the payout when it was logged, so a later roster change never moves them). The amounts saved with each
   * person are a record, not trusted (PAY-FIX, Dec 10): saved cents can't tilt a split, because the shares always
   * decide. If the saved amounts differ from what the shares give (the gross or expenses were changed afterwards, or
   * they were written outside the app), `recomputed` says so. A person listed twice counts once.
   * → { rows: [{id, name, shares, flat, note, sub, cents}], split, recomputed }
   */
  function lineupCents(e) {
    var net = netCents(e), seen = {};
    var lineup = e.lineup.filter(function (p) { var k = p && String(p.id); if (!p || seen[k]) return false; seen[k] = true; return true; });
    var sp = shareSplit(net, lineup);
    var matches = lineup.every(function (p, i) { return p.cents === sp.cents[i]; });
    var rows = lineup.map(function (p, i) {
      var f = flatOf(p);
      return { id: String(p.id), name: p.name || '', shares: f != null ? 0 : (Number(p.shares) || 0), flat: f, note: p.note || '', sub: !!p.sub, cents: sp.cents[i] };
    });
    return { rows: rows, split: sp, recomputed: !matches && lineup.some(function (p) { return typeof p.cents === 'number'; }) };
  }

  /** "1 share", "1.5 shares", "Flat $150.00". */
  function shareLabel(p) {
    var f = flatOf(p);
    if (f != null) return 'Flat ' + format(f);
    var n = Math.round((Number(p && p.shares) || 0) * 100) / 100;
    return String(n) + (n === 1 ? ' share' : ' shares');
  }

  return { toCents: toCents, netCents: netCents, plain: plain, format: format, split: split, payout: payout,
    isGig: isGig, hasLineup: hasLineup, shareUnits: shareUnits, flatOf: flatOf, shareSplit: shareSplit, lineupCents: lineupCents, shareLabel: shareLabel };
});
