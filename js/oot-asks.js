/**
 * Band asks: anything the band answers (a rehearsal proposal, a song suggestion).
 * One shared rule set for every ask type, used by the app on each phone, by the
 * scheduled reminder worker, and by the push worker, so they agree:
 *
 *  - who still owes an answer           owed(expected, answered)
 *  - the reminder clock per type        POLICY, cycleBase, reminderDue, nextDue
 *  - one id per reminder per person     reminderId (a second phone, a retry or the
 *                                        scheduled worker writing the same reminder
 *                                        finds the id taken and sends nothing)
 *  - when the leader is needed          leaderDue (suggestions; rehearsals use "ready to confirm")
 *  - re-propose                          a new cycle: reopenedAt = now; reminders restart
 *
 * Reminder clock: the first automatic reminder is firstMs after the cycle starts
 * (posted, or re-proposed), then every repeatMs after the latest reminder (automatic
 * or a Nudge), at most maxAuto automatic reminders per cycle (0 = no limit). A time
 * that falls overnight waits until 9 AM on the band's clock (awake, setBandZone).
 * Re-propose writes its notices with sentAt == reopenedAt, so they don't move the
 * clock: the next automatic reminder is still firstMs later.
 *
 * Browser global window.OOT_ASKS; also a CommonJS module (tests, workers).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_ASKS = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var H = 3600 * 1000, DAY = 24 * H;
  function str(v) { return v == null ? '' : String(v); }

  var POLICY = {
    // Unchanged since r114: 24 h after proposing, then every 10 h, until a date is confirmed or every date passes.
    rehearsal: { prefix: 'reh', firstMs: 24 * H, repeatMs: 10 * H, maxAuto: 0, tag: '24h-then-10h-r114' },
    // Rich, request 149: after 1 day and after 2 days; the leader decides at 7 days (or as soon as everyone voted).
    suggestion: { prefix: 'sug', firstMs: DAY, repeatMs: DAY, maxAuto: 2, leaderAfterMs: 7 * DAY, tag: '1d-2d-lead7d-r149' },
    // GIG-OFFER (request 426): a venue is waiting, so sooner than a rehearsal: 12 h after it's sent, then once more a day
    // later. No more than two automatic reminders (no nagging), none after the "answer by" day or the dates.
    gigOffer: { prefix: 'gof', firstMs: 12 * H, repeatMs: DAY, maxAuto: 2, tag: '12h-1d-max2-r426' }
  };

  /** Member ids in `expected` who haven't answered (answered: function(id) or array of ids). */
  function owed(expected, answered) {
    var has = typeof answered === 'function' ? answered : function (id) { return (answered || []).map(str).indexOf(str(id)) >= 0; };
    var seen = {};
    return (expected || []).map(str).filter(function (id) { if (!id || seen[id]) return false; seen[id] = true; return !has(id); });
  }

  /** Start of the current cycle: posted, or the latest re-propose (or an edit that asks again). */
  function cycleBase(ask) {
    if (!ask) return 0;
    return Math.max(Number(ask.proposedAt || ask.createdAt || 0), Number(ask.reopenedAt || 0));
  }

  /** Automatic reminders already sent to this member in this cycle. */
  function autoInCycle(state, base) {
    var hist = (state && Array.isArray(state.history)) ? state.history : [];
    return hist.filter(function (h) { return h && h.mode === 'auto' && Number(h.sentAt || 0) >= base; }).length;
  }

  /**
   * REMINDER-AWAKE (content audit, Dec 24): an automatic reminder never goes out overnight. A time before 9 AM moves to
   * 9 AM that day; 9 PM or later moves to 9 AM the next day ("every 10 h" landed at 4:20 AM).
   * BAND-TIMEZONE (Dec 24): on the band's own clock (bands/{b}.timeZone, an IANA name such as "America/Los_Angeles"),
   * so every phone that sweeps, wherever it is, and the backend agree, and a California band isn't nudged at 1 AM
   * because the sweeping phone or server is in New York or UTC. `tz` is optional: without it, the zone set by
   * setBandZone() (the open band's); without that, or with a name this device doesn't know, the device's own clock.
   */
  var AWAKE = { from: 9, to: 21 };
  var bandZone = '';
  var fmtCache = {};
  /** The open band's time zone ('' = the device's own). Returns the zone now in use. */
  function setBandZone(tz) { bandZone = validZone(tz) ? str(tz) : ''; return bandZone; }
  function getBandZone() { return bandZone; }
  function formatter(tz) {
    if (fmtCache[tz] !== undefined) return fmtCache[tz];
    var f = null;
    try {
      f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    } catch (e) { f = null; }
    fmtCache[tz] = f;
    return f;
  }
  /** Is this an IANA zone this device knows? */
  function validZone(tz) { return !!tz && typeof tz === 'string' && tz.length <= 64 && !!formatter(tz); }
  /** The wall clock in `tz` at `ms`: { y, mo (1-12), d, h, mi, s }. */
  function zoneParts(ms, tz) {
    var out = {};
    formatter(tz).formatToParts(new Date(ms)).forEach(function (p) { if (p.type !== 'literal') out[p.type] = Number(p.value); });
    return { y: out.year, mo: out.month, d: out.day, h: out.hour === 24 ? 0 : out.hour, mi: out.minute, s: out.second };
  }
  /** How far `tz` is ahead of UTC at `ms` (ms). */
  function zoneOffset(ms, tz) {
    var p = zoneParts(ms, tz);
    return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
  }
  /** The moment the wall clock in `tz` reads y-mo-d h:00 (mo 1-12; d may overflow, Date.UTC rolls it over). */
  function zoneTime(y, mo, d, h, tz) {
    var guess = Date.UTC(y, mo - 1, d, h, 0, 0, 0);
    var off = zoneOffset(guess - zoneOffset(guess, tz), tz);
    return guess - off;
  }
  /** The waking-hours rule. `tz`: an IANA zone (see above). */
  function awake(ms, tz) {
    ms = Number(ms) || 0;
    if (!ms) return 0;
    var zone = tz === undefined ? bandZone : (validZone(tz) ? str(tz) : '');
    if (zone) {
      var p = zoneParts(ms, zone);
      if (p.h >= AWAKE.from && p.h < AWAKE.to) return ms;
      return zoneTime(p.y, p.mo, p.d + (p.h >= AWAKE.to ? 1 : 0), AWAKE.from, zone);
    }
    var d = new Date(ms), h = d.getHours();
    if (h >= AWAKE.from && h < AWAKE.to) return ms;
    if (h >= AWAKE.to) d.setDate(d.getDate() + 1);
    d.setHours(AWAKE.from, 0, 0, 0);
    return d.getTime();
  }

  /** When this member's next automatic reminder is due (ms), or 0 for none. */
  function nextDue(policy, base, state, tz) {
    if (!policy || !base) return 0;
    state = state || {};
    if (policy.maxAuto && autoInCycle(state, base) >= policy.maxAuto) return 0;
    var last = Number(state.lastSentAt || 0);
    return awake(last > base ? last + policy.repeatMs : base + policy.firstMs, tz);
  }

  /** { reminderNumber, dueAt } when an automatic reminder is due now, else null. Caller checks open/owed. */
  function reminderDue(policy, ask, memberId, now, tz) {
    var st = ((ask && ask.reminderState) || {})[str(memberId)] || {};
    var base = cycleBase(ask), dueAt = nextDue(policy, base, st, tz);
    if (!dueAt || Number(now) < dueAt) return null;
    // Once it is the leader's call (a week on), this round's automatic reminders are over: no late catch-up.
    if (policy.leaderAfterMs && Number(now) >= base + policy.leaderAfterMs) return null;
    return { reminderNumber: Number(st.count || 0) + 1, dueAt: dueAt };
  }

  function token(v) {
    return str(v).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'x';
  }
  /** Deterministic reminder id: one per (ask, member, reminder number[, manual action]). */
  function reminderId(policy, askId, memberId, reminderNumber, actionId) {
    var id = [policy.prefix, token(askId), token(memberId), 'r' + (Number(reminderNumber) || 1)].join('-');
    if (actionId) id += '-m' + token(actionId);
    return id;
  }

  /**
   * The reminderState entry after one more reminder (pure). entry: { mode, now, by, actionId?, note?, notificationId, reminderNumber }.
   */
  function nextState(policy, prior, entry, historyMax) {
    prior = prior || {};
    var hist = Array.isArray(prior.history) ? prior.history.slice() : [];
    var h = { reminderNumber: entry.reminderNumber, sentAt: entry.now, sentBy: str(entry.by), mode: entry.mode, notificationId: entry.notificationId };
    if (entry.note) h.note = entry.note;
    if (entry.actionId) h.actionId = str(entry.actionId);
    hist.push(h);
    var max = historyMax || 20;
    if (hist.length > max) hist = hist.slice(hist.length - max);
    var s = { count: entry.reminderNumber, lastSentAt: entry.now, lastSentBy: str(entry.by), lastMode: entry.mode === 'auto' ? 'auto' : 'manual', policy: policy.tag, history: hist };
    if (entry.mode !== 'auto' && entry.actionId) s.lastActionId = str(entry.actionId);
    return s;
  }

  /**
   * Suggestions: does the leader need to decide now? 'everyone-voted' | 'week-passed' | ''.
   * The week counts from the current cycle (a re-propose starts a new week).
   */
  function leaderDue(policy, ask, owedIds, now) {
    if (!ask || str(ask.status || 'open') !== 'open') return '';
    if (!(owedIds || []).length) return 'everyone-voted';
    if (policy.leaderAfterMs && Number(now) >= cycleBase(ask) + policy.leaderAfterMs) return 'week-passed';
    return '';
  }

  return { POLICY: POLICY, AWAKE: AWAKE, awake: awake, setBandZone: setBandZone, getBandZone: getBandZone, validZone: validZone, zoneParts: zoneParts, zoneTime: zoneTime, owed: owed, cycleBase: cycleBase, autoInCycle: autoInCycle, nextDue: nextDue,
    reminderDue: reminderDue, reminderId: reminderId, nextState: nextState, leaderDue: leaderDue, token: token };
});
