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
   * canceled dates or past ones, and nothing but the date and times is passed on. Two kinds stay with the musician alone: a gig
   * on hold (nothing is agreed yet) and a date of a band they only sub in (it lists gigs they may not be playing).
   */
  function busyFor(mine, sharing, today) {
    var out = {};
    (sharing || []).forEach(function (b) {
      out[b] = {};
      (mine || []).forEach(function (x) {
        if (!x || !x.bandId || x.canceled || x.hold || x.sub || str(x.bandId) === str(b) || dayNo(x.date) == null || (today && x.date < today)) return;
        out[b][x.key] = { date: x.date, start: str(x.start), end: str(x.end) };
      });
    });
    return out;
  }
  /** "18:00" or "6 PM" as the app writes times: "6:00 PM"; '' when there is no time. */
  function clock(t) { var m = mins(t); if (m == null) return ''; var h = Math.floor(m / 60); return (h % 12 || 12) + ':' + ('0' + m % 60).slice(-2) + (h < 12 ? ' AM' : ' PM'); }
  /** "6:00 PM" → "6 PM"; "from 6 PM", "7–9 PM", or '' when no time is set. A gig never gets a made-up end. */
  function range(start, end) {
    var a = clock(start), b = clock(end), short = function (c) { return c.replace(':00', ''); };
    if (!a) return b ? 'until ' + short(b) : '';
    if (!b) return 'from ' + short(a);
    return (a.slice(-2) === b.slice(-2) ? short(a).slice(0, -3) : short(a)) + '\u2013' + short(b);
  }
  /** The busy records one band should hold, by id. The id is made of the date and times alone, so it says nothing about the band
   *  or event behind it, two dates at the same time are one record, and two phones write the same one. No time yet: 'TBD'. */
  function busyDocs(byKey) {
    var out = {};
    Object.keys(byKey || {}).forEach(function (k) {
      var x = byKey[k], s = clock(x.start), e = clock(x.end); if (!s) { s = 'TBD'; e = ''; }
      var id = 'x' + x.date.replace(/-/g, '') + '-' + (s === 'TBD' ? 'tbd' : mins(s)) + (e ? '-' + mins(e) : '');
      out[id] = { date: x.date, start: s, end: e };
    });
    return out;
  }
  /** Two-letter marks for my bands, different from each other even when the initials match ("Second Set", "Silver Street"). */
  function marks(bands) {
    var out = {}, used = {};
    (bands || []).forEach(function (b) {
      var w = str(b.name).toUpperCase().replace(/[^A-Z0-9\s]/g, '').split(/\s+/).filter(Boolean), flat = w.join(''), tries = [];
      if (w[0] === 'THE' && w.length > 1) { w = w.slice(1); flat = w.join(''); }
      if (w.length > 1) tries.push(w[0][0] + w[1][0]);
      for (var i = 1; i < flat.length; i++) tries.push(flat[0] + flat[i]);
      for (var n = 1; n < 100; n++) tries.push((flat[0] || 'B') + n);
      var m = tries.filter(function (t) { return !used[t]; })[0]; used[m] = true; out[b.bandId] = m;
    });
    return out;
  }
  /** One plain sentence about a clash, for the musician's own screen. `band(id)` gives the band's name. */
  function line(c, band) {
    var x = c.item, r = range(x.start, x.end), what = x.kind === 'personal' ? 'You have ' + (x.title || 'something personal') : band(x.bandId) + ' has a ' + (x.kind === 'gig' ? 'gig' : 'rehearsal') + (x.hold ? ' on hold' : '');
    if (c.level === 'day' && !r) return what + ' that day. No time is set yet, so check if they clash.';
    if (c.level === 'day') return what + ' that day, ' + r + '. Add a time here to check if they clash.';
    return what + (c.level === 'near' ? ' that day too, ' : ' ') + (r || 'all day') + '.';
  }
  /** "Nothing shared for Jo": true whether they said no, never answered or have nothing that day. */
  function nothingShared(names) {
    var n = (names || []).filter(Boolean); if (!n.length) return '';
    var shown = n.length > 4 ? n.slice(0, 3).concat((n.length - 3) + ' others') : n;
    return 'Nothing shared for ' + (shown.length === 1 ? shown[0] : shown.slice(0, -1).join(', ') + ' and ' + shown[shown.length - 1]) + '.';
  }
  return { clock: clock, range: range, busyDocs: busyDocs, marks: marks, line: line, nothingShared: nothingShared, mins: mins, span: span, clashes: clashes, busyFor: busyFor, GIG_HOURS: GIG_HOURS, REHEARSAL_HOURS: REHEARSAL_HOURS };
});
