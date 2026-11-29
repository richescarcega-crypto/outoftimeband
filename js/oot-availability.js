/**
 * OOT_AVAILABILITY — personal unavailability and whole-band blackouts (pure helpers).
 *
 * Storage is r968's: Calendar events with type 'blackout', one document per day
 * (a date range is saved as one entry per day). In a private band they live in
 * bands/{b}/events, so each band has its own entries, and a musician in two bands
 * keeps separate availability in each.
 *
 * Entry fields (private bands):
 *   { id, type:'blackout', date:'YYYY-MM-DD', scope:'member'|'band',
 *     memberId, memberName,            (scope 'member': whose unavailability)
 *     startTime?, endTime? 'HH:MM',     (optional; blank = all day; from/until)
 *     title, note, rangeId?,           (note is shown on Calendar, not in conflicts)
 *     createdBy, updatedBy, updatedAt, onBehalf?, history:[{by, at, action, forMember}] }
 * Old entries without `scope` are personal when they name a member, else whole-band.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_AVAILABILITY = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  var DAY = 24 * 60;
  var HISTORY_MAX = 20;
  var RANGE_MAX_DAYS = 60;

  function str(v) { return v == null ? '' : String(v); }
  function mins(t) { return TIME_RE.test(str(t)) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : null; }
  function prettyTime(t) {
    if (!TIME_RE.test(str(t))) return '';
    var h = Number(t.slice(0, 2)), m = t.slice(3);
    return (h % 12 === 0 ? 12 : h % 12) + ':' + m + ' ' + (h >= 12 ? 'PM' : 'AM');
  }

  function scopeOf(ev) {
    if (!ev) return 'member';
    if (ev.scope === 'band' || ev.scope === 'member') return ev.scope;
    return (ev.memberId != null && ev.memberId !== '') || ev.memberName ? 'member' : 'band';
  }
  function isBlackout(ev) { return !!ev && ev.type === 'blackout' && DATE_RE.test(str(ev.date)); }

  /** [start, end) in minutes of the day. Blank start = from midnight; blank end = to midnight. */
  function windowOf(startTime, endTime) {
    var s = mins(startTime), e = mins(endTime);
    return { start: s == null ? 0 : s, end: e == null ? DAY : e, allDay: s == null && e == null };
  }
  /** "all day", "6:00 PM–11:00 PM", "from 6:00 PM", "until 2:00 PM". */
  function timeLabel(startTime, endTime) {
    var a = prettyTime(startTime), b = prettyTime(endTime);
    if (a && b) return a + '–' + b;
    if (a) return 'from ' + a;
    if (b) return 'until ' + b;
    return 'all day';
  }
  /**
   * Does an entry overlap a rehearsal option {date, startTime, endTime}? Same date and the
   * time windows overlap. Touching ends don't count (until 6:00 PM vs a 6:00 PM start).
   * A rehearsal with only a start time is treated as running to the end of the day.
   */
  function overlaps(entry, option) {
    if (!isBlackout(entry) || !option || str(entry.date) !== str(option.date)) return false;
    var a = windowOf(entry.startTime, entry.endTime);
    var b = windowOf(option.startTime, option.endTime);
    return a.start < b.end && b.start < a.end;
  }
  /**
   * Who is unavailable for one rehearsal option.
   * Returns { byMember: { memberId: ['6:00 PM–11:00 PM', ...] }, band: ['all day', ...] }.
   * Only times are returned (notes stay on the Calendar).
   */
  function unavailableFor(option, entries) {
    var out = { byMember: {}, band: [] };
    (entries || []).forEach(function (ev) {
      if (!overlaps(ev, option)) return;
      var label = timeLabel(ev.startTime, ev.endTime);
      if (scopeOf(ev) === 'band') { if (out.band.indexOf(label) < 0) out.band.push(label); return; }
      var mid = str(ev.memberId);
      if (!mid) return;
      out.byMember[mid] = out.byMember[mid] || [];
      if (out.byMember[mid].indexOf(label) < 0) out.byMember[mid].push(label);
    });
    return out;
  }

  /**
   * Who may change an entry: the musician it belongs to, or an owner/admin (who then
   * edits "on behalf"). Whole-band blackouts: owners/admins only.
   * entry: existing entry or the new one; me: my member id; role: my band role.
   */
  function canEdit(entry, me, role) {
    if (role === 'owner' || role === 'admin') return true;
    if (role !== 'member') return false;
    return scopeOf(entry) === 'member' && str(entry && entry.memberId) === str(me);
  }
  function isOnBehalf(entry, me) { return scopeOf(entry) === 'band' ? false : str(entry && entry.memberId) !== str(me); }

  /** Local calendar dates from start to end inclusive (max 60 days). */
  function expandRange(start, end) {
    if (!DATE_RE.test(str(start))) throw Object.assign(new Error('Pick a start date'), { code: 'invalid-date' });
    if (end && !DATE_RE.test(str(end))) throw Object.assign(new Error('End date is not a date'), { code: 'invalid-date' });
    if (end && end < start) throw Object.assign(new Error('End date is before the start date'), { code: 'invalid-date' });
    var out = [];
    var d = new Date(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1, Number(start.slice(8, 10)));
    var last = end || start;
    for (var i = 0; i < RANGE_MAX_DAYS; i++) {
      var key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      if (key > last) break;
      out.push(key);
      d.setDate(d.getDate() + 1);
    }
    return out;
  }

  function validTimes(startTime, endTime) {
    if (startTime && !TIME_RE.test(str(startTime))) throw Object.assign(new Error('From time must look like 18:00'), { code: 'invalid-time' });
    if (endTime && !TIME_RE.test(str(endTime))) throw Object.assign(new Error('Until time must look like 23:00'), { code: 'invalid-time' });
    if (startTime && endTime && endTime <= startTime) throw Object.assign(new Error('"Until" must be after "from"'), { code: 'invalid-time' });
  }

  /**
   * Entry documents to save. input: { ids:[...], dates:[...], scope, member:{id,name}|null,
   * startTime, endTime, note, me, myName, now, previous? (the entry being edited), rangeId }
   */
  function buildEntries(input) {
    validTimes(input.startTime, input.endTime);
    var scope = input.scope === 'band' ? 'band' : 'member';
    var member = scope === 'member' ? (input.member || {}) : null;
    if (scope === 'member' && !member.id) throw Object.assign(new Error('Choose whose unavailability this is'), { code: 'no-member' });
    var me = str(input.me), now = Number(input.now || Date.now());
    return (input.dates || []).map(function (date, i) {
      var prev = input.previous || null;
      var onBehalf = scope === 'member' && str(member.id) !== me;
      var hist = (prev && Array.isArray(prev.history)) ? prev.history.slice() : [];
      hist.push({ by: me, at: now, action: prev ? 'edited' : 'added', forMember: scope === 'member' ? str(member.id) : 'band' });
      if (hist.length > HISTORY_MAX) hist = hist.slice(hist.length - HISTORY_MAX);
      var doc = {
        id: str((input.ids || [])[i] || (prev && prev.id) || (now + i)),
        type: 'blackout', date: date, scope: scope,
        title: (scope === 'band' ? 'Band blackout' : (str(member.name) + ' unavailable')) + ((input.startTime || input.endTime) ? ' · ' + timeLabel(input.startTime, input.endTime) : ''),
        note: str(input.note).trim(),
        startTime: str(input.startTime), endTime: str(input.endTime),
        createdBy: str(prev && prev.createdBy) || me,
        updatedBy: me, updatedByName: str(input.myName), updatedAt: now,
        onBehalf: onBehalf, history: hist
      };
      if (scope === 'member') { doc.memberId = str(member.id); doc.memberName = str(member.name); }
      if (input.rangeId) doc.rangeId = str(input.rangeId);
      return doc;
    });
  }

  return {
    scopeOf: scopeOf, isBlackout: isBlackout, windowOf: windowOf, timeLabel: timeLabel,
    overlaps: overlaps, unavailableFor: unavailableFor, canEdit: canEdit, isOnBehalf: isOnBehalf,
    expandRange: expandRange, buildEntries: buildEntries, prettyTime: prettyTime
  };
});
