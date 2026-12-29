/**
 * OOT_ALL_BANDS (ALL-BANDS-CAL): when a musician is in several bands, do two of their dates clash? Pure helpers, no reads.
 *
 * One date of mine, from any of my bands or my personal events:
 *   { key, bandId ('' for personal), kind: 'gig'|'rehearsal'|'personal', date: 'YYYY-MM-DD', start: '6:00 PM' or '18:00' or '',
 *     end: same or '', canceled, title }
 * A gig has no end time in the app, so it is taken to last GIG_HOURS from its first known time (load-in, sound check or show).
 * That is a guess, and the answer says so (sure: false).
 *
 * The title and band are for that musician's own screen. busyFor() is the only thing another band may be given: the date and the
 * times, never the band, title or kind.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_ALL_BANDS = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var DAY = 1440, GIG_HOURS = 5, REHEARSAL_HOURS = 3;

  function str(v) { return v == null ? '' : String(v); }
  /** Minutes of the day for "6:00 PM", "6 PM" or "18:00"; null when there is no time. */
  function mins(t) {
    var m = /^\s*(\d{1,2})(?::(\d{2}))?\s*([AP]M)?\s*$/i.exec(str(t)); if (!m || (!m[2] && !m[3])) return null;
    var h = Number(m[1]), n = Number(m[2] || 0); if (n > 59) return null;
    if (m[3]) { if (h < 1 || h > 12) return null; h = h % 12 + (/p/i.test(m[3]) ? 12 : 0); } else if (h > 23) return null;
    return h * 60 + n;
  }
  function dayNo(date) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(date)); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5) : null; }
  /** [from, to) in minutes counted from a fixed day, so a set that ends after midnight reaches into the next date. */
  function span(x) {
    var d = dayNo(x && x.date); if (d == null) return null;
    var s = mins(x.start), e = mins(x.end), base = d * DAY;
    if (s == null && e == null) return { from: base, to: base + DAY, sure: x.kind === 'personal', timed: false };   // a personal event with no time is all day; a gig's is not known yet
    if (s == null) return { from: base, to: base + e, sure: true, timed: true };
    if (e != null) return { from: base + s, to: base + (e > s ? e : e + DAY), sure: true, timed: true };
    if (x.kind === 'personal') return { from: base + s, to: base + DAY, sure: true, timed: true };
    return { from: base + s, to: base + s + (x.kind === 'rehearsal' ? REHEARSAL_HOURS : GIG_HOURS) * 60, sure: false, timed: true };
  }
  /**
   * My dates that get in the way of `want`: [{ item, level }], 'overlap' first.
   *   overlap   the times cross
   *   day       same date, but a time is missing, so nobody can tell
   *   near      same date and the times don't cross: worth saying, never a warning
   * The date being changed (same key) and canceled ones never count.
   */
  function clashes(want, mine) {
    var w = span(want), out = []; if (!w) return out;
    (mine || []).forEach(function (x) {
      if (!x || x.canceled || (want.key && x.key === want.key)) return;
      var s = span(x); if (!s) return;
      var cross = w.from < s.to && s.from < w.to, same = x.date === want.date;
      if (cross) out.push({ item: x, level: (w.timed || (want.kind === 'personal')) && (s.timed || x.kind === 'personal') ? 'overlap' : 'day' });
      else if (same) out.push({ item: x, level: 'near' });
    });
    var rank = { overlap: 0, day: 1, near: 2 };
    return out.sort(function (a, b) { return rank[a.level] - rank[b.level] || str(a.item.date).localeCompare(str(b.item.date)) || (mins(a.item.start) || 0) - (mins(b.item.start) || 0); });
  }
  /**
   * What each band I share with should hold: { bandId: { itemKey: { date, start, end } } }. A band is never told about its own dates,
   * canceled dates or past ones, and nothing but the date and times is passed on.
   */
  function busyFor(mine, sharing, today) {
    var out = {};
    (sharing || []).forEach(function (b) {
      out[b] = {};
      (mine || []).forEach(function (x) {
        if (!x || !x.bandId || x.canceled || str(x.bandId) === str(b) || dayNo(x.date) == null || (today && x.date < today)) return;
        out[b][x.key] = { date: x.date, start: str(x.start), end: str(x.end) };
      });
    });
    return out;
  }
  return { mins: mins, span: span, clashes: clashes, busyFor: busyFor, GIG_HOURS: GIG_HOURS, REHEARSAL_HOURS: REHEARSAL_HOURS };
});
