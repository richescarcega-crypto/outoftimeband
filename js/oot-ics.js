/**
 * OOT_ICS — the calendar file a musician's phone receives (iCalendar, RFC 5545).
 *
 * Dates and times are the bandleader's wall-clock values, written as *floating* local times
 * (no Z, no time zone): a 7:30 PM Saturday show is 7:30 PM Saturday on every phone. Nothing here
 * goes through `new Date('YYYY-MM-DD')` (UTC) or local-time date arithmetic, so a late Los Angeles
 * show, a daylight-saving night or a US time zone can't move the date (the old export's EXP-1 bug).
 *
 * Each event keeps one UID per band and event (`oot-<band>-<event>@outoftime.app`) and a SEQUENCE
 * that grows with each change, so a calendar that honours updates replaces the old copy instead of
 * adding a second one. A canceled event is written with STATUS:CANCELLED.
 * Pure functions: usable in the app, in tests and on a server (a subscribed feed).
 */
(function (root, factory) {
  var node = typeof module === 'object' && module.exports;
  var api = factory(node ? require('./oot-brand.js') : root.OOT_BRAND);   // the product's name (js/oot-brand.js)
  if (node) module.exports = api;
  else root.OOT_ICS = api;
})(typeof self !== 'undefined' ? self : this, function (BRAND) {
  'use strict';

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function str(v) { return v == null ? '' : String(v).trim(); }

  /** "7:30 PM", "7:30pm", "19:30", "7 PM", "7:30" (evening assumed for 1–11 without AM/PM) → minutes, or null. */
  function parseTime(t) {
    t = str(t).toLowerCase().replace(/\./g, '');
    if (!t) return null;
    var m = t.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?$/);
    if (!m) return null;
    var h = parseInt(m[1], 10), min = m[2] ? parseInt(m[2], 10) : 0, ap = m[3] ? m[3].charAt(0) : '';
    if (min > 59 || h > 23) return null;
    if (ap) { if (h < 1 || h > 12) return null; if (ap === 'p' && h !== 12) h += 12; if (ap === 'a' && h === 12) h = 0; }
    else if (h >= 1 && h <= 11 && !/^0/.test(m[1])) h += 12;  // "7:30" or "7" reads as evening, as the app's own time fields do
    return h * 60 + min;
  }
  /** 'YYYY-MM-DD' → { y, m, d } or null. */
  function parseDate(ds) {
    var m = str(ds).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var t = new Date(Date.UTC(y, mo - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
    return { y: y, m: mo, d: d };
  }
  /** Calendar arithmetic in UTC (no daylight saving, no device time zone). */
  function addDays(p, n) {
    var t = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
  }
  function dateVal(p) { return p.y + pad(p.m) + pad(p.d); }
  /** A wall-clock moment: date plus minutes from that midnight (may exceed a day). */
  function local(p, minutes) {
    var day = addDays(p, Math.floor(minutes / 1440)), mm = ((minutes % 1440) + 1440) % 1440;
    return dateVal(day) + 'T' + pad(Math.floor(mm / 60)) + pad(mm % 60) + '00';
  }
  function fmt12(minutes) {
    var h = Math.floor(minutes / 60) % 24, mm = minutes % 60, ap = h >= 12 ? 'PM' : 'AM';
    return ((h % 12) || 12) + ':' + pad(mm) + ' ' + ap;
  }
  function esc(v) {
    return str(v).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }
  /** Fold at 75 octets (UTF-8), continuation lines start with one space. */
  function fold(line) {
    var out = [], cur = '', bytes = 0;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i), code = line.charCodeAt(i);
      if (code >= 0xd800 && code <= 0xdbff && i + 1 < line.length) { ch += line.charAt(++i); }
      var b = unescape(encodeURIComponent(ch)).length;
      if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
      cur += ch; bytes += b;
    }
    out.push(cur);
    return out.join('\r\n ');
  }
  function safeId(v) { return str(v).replace(/[^A-Za-z0-9_-]/g, '-') || 'x'; }

  /**
   * One event → its calendar timing and text.
   * ev: { id, date, type: 'gig'|'rehearsal'|..., title, note, canceled }
   * extra: gig → { venue, street, city, address, loadin, sc, settime, canceled, lastChange:{at} }
   *        rehearsal → { startTime, endTime, location, focus }
   * Returns { allDay, start, end, summary, location, lines[], canceled } with floating local values.
   */
  function timing(ev, extra) {
    extra = extra || {};
    var p = parseDate(ev && ev.date);
    if (!p) return null;
    var type = ev.type || 'event';
    var title = str(ev.title) || (type === 'gig' ? 'Gig' : type === 'rehearsal' ? 'Rehearsal' : 'Event');
    var canceled = !!(ev.canceled || extra.canceled);
    var lines = [], start = null, end = null;
    if (type === 'gig') {
      var li = parseTime(extra.loadin), sc = parseTime(extra.sc), show = parseTime(extra.settime);
      if (li != null) lines.push('Load-in ' + fmt12(li));
      if (sc != null) lines.push('Sound check ' + fmt12(sc));
      lines.push(show != null ? 'Show ' + fmt12(show) : 'Show time TBD');
      var known = [li, sc, show].filter(function (x) { return x != null; });
      if (known.length) {
        start = Math.min.apply(null, known);
        // The end isn't stored: two hours after the show (or after the start without one), said so below.
        end = (show != null ? show : Math.max.apply(null, known)) + 120;
        if (end <= start) end = start + 120;
        lines.push('Calendar end time is an estimate');
      }
    } else if (type === 'rehearsal') {
      var rs = parseTime(extra.startTime), re = parseTime(extra.endTime);
      if (rs != null) {
        start = rs; end = re != null ? (re > rs ? re : re + 1440) : rs + 120;
        lines.push(fmt12(rs) + (re != null ? '–' + fmt12(re) : ''));
      } else lines.push('Time TBD');
      if (str(extra.focus)) lines.push('Focus: ' + str(extra.focus));
    }
    if (str(ev.note) && type !== 'gig') lines.push(str(ev.note));
    var place = '';
    if (type === 'gig') {
      var addr = [str(extra.street), str(extra.city)].filter(Boolean).join(', ') || str(extra.address);
      place = [str(extra.venue), addr].filter(Boolean).join(', ');
    } else place = str(extra.location);
    return {
      allDay: start == null, date: p,
      start: start == null ? null : local(p, start), end: start == null ? null : local(p, end),
      summary: (canceled ? 'CANCELED: ' : '') + title, location: place, lines: lines, canceled: canceled, type: type
    };
  }

  /**
   * The whole file.
   * opts: { bandId, bandName, items: [{ ev, extra }], now: ms, copyNote: string, name: calendar name }
   */
  function build(opts) {
    var now = new Date(opts.now || Date.now());
    var stamp = now.getUTCFullYear() + pad(now.getUTCMonth() + 1) + pad(now.getUTCDate()) + 'T' + pad(now.getUTCHours()) + pad(now.getUTCMinutes()) + pad(now.getUTCSeconds()) + 'Z';
    var out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//' + BRAND.name + '//Band App//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    if (opts.name) out.push('X-WR-CALNAME:' + esc(opts.name));
    (opts.items || []).slice().sort(function (a, b) { return str(a.ev.date).localeCompare(str(b.ev.date)); }).forEach(function (it) {
      var t = timing(it.ev, it.extra);
      if (!t) return;
      var seq = Math.max(0, Math.floor(((it.extra && it.extra.lastChange && it.extra.lastChange.at) || it.ev.updatedAt || 0) / 1000) - 1700000000);
      var desc = [opts.bandName ? opts.bandName + ' · ' + (t.type === 'gig' ? 'Gig' : t.type === 'rehearsal' ? 'Rehearsal' : 'Event') : ''].concat(t.lines).concat(opts.copyNote ? ['', opts.copyNote] : []).filter(function (l, i) { return l || i > 0; });
      out.push('BEGIN:VEVENT');
      out.push('UID:oot-' + safeId(opts.bandId) + '-' + safeId(it.ev.id) + '@outoftime.app');
      out.push('DTSTAMP:' + stamp);
      out.push('SEQUENCE:' + seq);
      if (t.allDay) { out.push('DTSTART;VALUE=DATE:' + dateVal(t.date)); out.push('DTEND;VALUE=DATE:' + dateVal(addDays(t.date, 1))); }
      else { out.push('DTSTART:' + t.start); out.push('DTEND:' + t.end); }
      out.push('SUMMARY:' + esc(t.summary));
      if (t.location) out.push('LOCATION:' + esc(t.location));
      if (desc.length) out.push('DESCRIPTION:' + esc(desc.join('\n')));
      out.push('STATUS:' + (t.canceled ? 'CANCELLED' : 'CONFIRMED'));
      out.push('TRANSP:' + (t.allDay ? 'TRANSPARENT' : 'OPAQUE'));
      out.push('END:VEVENT');
    });
    out.push('END:VCALENDAR');
    return out.map(fold).join('\r\n') + '\r\n';
  }

  /** A minimal reader for tests and checks: unfolds and returns events as { KEY: value } maps. */
  function parse(text) {
    var lines = String(text).replace(/\r\n[ \t]/g, '').split(/\r\n/), evs = [], cur = null;
    lines.forEach(function (l) {
      if (l === 'BEGIN:VEVENT') { cur = {}; return; }
      if (l === 'END:VEVENT') { evs.push(cur); cur = null; return; }
      if (!cur) return;
      var i = l.indexOf(':'); if (i < 0) return;
      var k = l.slice(0, i), v = l.slice(i + 1).replace(/\\n/g, '\n').replace(/\\([,;\\])/g, '$1');
      cur[k] = v;
    });
    return evs;
  }

  /** What this copy says (date, time window) — remembered per phone to tell whether it's still current. */
  function fingerprint(ev, extra) {
    var t = timing(ev, extra);
    if (!t) return '';
    return [t.allDay ? dateVal(t.date) : t.start, t.end || '', t.location, t.canceled ? 'X' : ''].join('|');
  }

  return { parseTime: parseTime, parseDate: parseDate, timing: timing, build: build, parse: parse, fingerprint: fingerprint, fmt12: fmt12 };
});
