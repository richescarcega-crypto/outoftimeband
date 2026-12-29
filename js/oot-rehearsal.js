/**
 * OOT_REHEARSAL — private-band rehearsal scheduling (proposals, votes, edits,
 * cancel/confirm, reminders and the band activity log).
 *
 * Legacy (no config, r968): the app keeps r968's shared `proposals` code; this
 * module is not used for data.
 *
 * Band (private workspace), all through the band session:
 *   proposals  bands/{b}/proposals/{id}
 *   reminders  bands/{b}/reminders/{notificationId}   in-app reminder outbox (one doc per reminder)
 *   activity   bands/{b}/activityLog/{autoId}          who did what (proposal actions)
 *   events     bands/{b}/events/reh-{proposalId}       the confirmed rehearsal (one per proposal)
 *
 * Proposal shape (band):
 *   { id, type:'rehearsal', title, location, notes,
 *     options: [{id, date:'YYYY-MM-DD', startTime:'HH:MM'|'', endTime, addedAt, replaces?}],
 *     votes: { memberId: { optionId: 'yes'|'maybe'|'no' } },   // only the member writes theirs
 *     responses: { memberId: 'answered'|'cant' },               // members who answered every current date
 *     respondedAt: { memberId: ms },
 *     expectedResponderIds: [memberId...],                      // band roster when proposed
 *     date: latest option date (reminders stop once every date has passed),
 *     answerBy?: 'YYYY-MM-DD'                                   // optional "Answer by" day (REH-VOTE-BY), set when
 *                                                               // proposed, as the gig offer's; absent when not set
 *     status: 'open'|'confirmed'|'canceled',
 *     proposedBy, proposedAt, updatedBy, updatedAt, reopenedAt?, editHistory: [...],
 *     canceledBy/At, confirmedBy/At, confirmedOptionId, confirmedEventId,
 *     reminderState: { memberId: {count, lastSentAt, lastMode, lastActionId, history:[...] } } }
 *
 * "I can't make it" (every date answered No) counts as a response. Changing a date
 * or time gives that date a new option id, so earlier answers no longer apply to it
 * and the people who answered must respond again; answers for unchanged dates stay.
 *
 * Reminder timing mirrors functions/src/reminderPolicy.js (r109/r114): first reminder
 * 24 h after the proposal (or after an edit that needs new answers), then every 10 h
 * while the member still owes a response. Reminders stop when the member has
 * answered, every date has passed, or the proposal is canceled or confirmed.
 */
(function (root, factory) {
  // The shared ask rules (js/oot-asks.js): loaded first in the page, required in Node.
  var api = factory(typeof module === 'object' && module.exports ? require('./oot-asks.js') : root.OOT_ASKS);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.OOT_REHEARSAL = api;
  }
})(typeof self !== 'undefined' ? self : this, function (ASKS) {
  'use strict';

  var POLICY = ASKS.POLICY.rehearsal;
  var REMINDER_FIRST_MS = POLICY.firstMs;
  var REMINDER_REPEAT_MS = POLICY.repeatMs;
  var REMINDER_POLICY = POLICY.tag;
  var SWEEP_EVERY_MS = 30 * 60 * 1000;
  var ANSWERS = ['yes', 'maybe', 'no'];
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  var TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
  var HISTORY_MAX = 20;
  var WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function rehError(code, message, cause) {
    var e = new Error(message || code);
    e.code = code;
    if (cause) e.cause = cause;
    return e;
  }
  function str(v) { return v == null ? '' : String(v); }
  function has(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }

  // ── Labels ──────────────────────────────────────────────────────────────
  function prettyTime(t) {
    if (!TIME_RE.test(str(t))) return '';
    var h = Number(t.slice(0, 2)), m = t.slice(3);
    var ap = h >= 12 ? 'PM' : 'AM';
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return h12 + ':' + m + ' ' + ap;
  }
  function prettyDate(d) {
    if (!DATE_RE.test(str(d))) return str(d);
    var dt = new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
    return WEEKDAYS[dt.getDay()] + ', ' + MONTHS[dt.getMonth()] + ' ' + dt.getDate();
  }
  /** "Thu, Dec 3 · 7:00 PM–9:00 PM" */
  function optionLabel(o) {
    if (!o) return '';
    var s = prettyDate(o.date);
    var a = prettyTime(o.startTime), b = prettyTime(o.endTime);
    if (a) s += ' · ' + a + (b ? '–' + b : '');
    return s;
  }
  function todayKey(now) {
    var d = new Date(now == null ? Date.now() : now);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  // ── Options ─────────────────────────────────────────────────────────────
  function optionKey(o) { return str(o.date) + '|' + str(o.startTime) + '|' + str(o.endTime); }
  function cleanOption(o) {
    o = o || {};
    var date = str(o.date).trim();
    if (!DATE_RE.test(date)) throw rehError('invalid-date', 'Pick a date for every option');
    var st = str(o.startTime).trim(), et = str(o.endTime).trim();
    if (st && !TIME_RE.test(st)) throw rehError('invalid-time', 'Start time must look like 19:00');
    if (et && !TIME_RE.test(et)) throw rehError('invalid-time', 'End time must look like 21:00');
    if (st && et && et <= st) throw rehError('invalid-time', 'End time must be after the start time');
    return { date: date, startTime: st, endTime: et };
  }
  function nextOptionNumber(options) {
    var n = 0;
    (options || []).forEach(function (o) { var m = /^o(\d+)$/.exec(str(o.id)); if (m) n = Math.max(n, Number(m[1])); });
    return n + 1;
  }
  function latestDate(options) {
    return (options || []).reduce(function (acc, o) { return o.date > acc ? o.date : acc; }, '');
  }
  function sortOptions(options) {
    return options.slice().sort(function (a, b) { return optionKey(a) < optionKey(b) ? -1 : (optionKey(a) > optionKey(b) ? 1 : 0); });
  }

  // ── Responses ───────────────────────────────────────────────────────────
  function optionIds(p) { return ((p && p.options) || []).map(function (o) { return str(o.id); }); }
  /** A member's answers for the current dates only: { optionId: 'yes'|'maybe'|'no' }. */
  function answersFor(p, memberId) {
    var mine = ((p && p.votes) || {})[str(memberId)] || {};
    var out = {};
    optionIds(p).forEach(function (oid) { if (ANSWERS.indexOf(mine[oid]) >= 0) out[oid] = mine[oid]; });
    return out;
  }
  function responseKind(p, memberId) {
    var ids = optionIds(p);
    if (!ids.length) return '';
    var a = answersFor(p, memberId);
    if (ids.some(function (oid) { return !a[oid]; })) return '';
    return ids.every(function (oid) { return a[oid] === 'no'; }) ? 'cant' : 'answered';
  }
  /**
   * Who can vote in the band right now: active roster profiles that are not guests.
   * roster: [{id, role, status}] (role mirrors the membership; missing role = member).
   */
  function voterIds(roster) {
    return (roster || []).filter(function (m) {
      return m && (m.status == null || m.status === 'active') && m.role !== 'guest' && m.sample !== true;   // sample mates have no account
    }).map(function (m) { return str(m.id); });
  }
  /**
   * Who owes / can give an answer. With `voters` (the band's current voterIds) the live
   * band decides: a guest, a removed member or someone who joined later is handled the
   * same way everywhere (count, names, badge, previews, reminders). Without it, the list
   * stored when the proposal was posted.
   */
  function expectedIds(p, voters) {
    if (Array.isArray(voters)) return voters.map(str);
    return ((p && p.expectedResponderIds) || []).map(str);
  }
  function hasResponded(p, memberId) {
    var r = ((p && p.responses) || {})[str(memberId)];
    return r === 'answered' || r === 'cant';
  }
  function owedIds(p, rosterIds) {
    return expectedIds(p, rosterIds).filter(function (id) { return !hasResponded(p, id); });
  }

  /**
   * Everything the card shows. roster: [{id, name}] in band order.
   * Returns { expected, responded, owed, countText, options:[{...option, label, isNew, yes:[], maybe:[], no:[], none:[]}] }
   */
  function summarize(p, roster) {
    var expected = expectedIds(p, voterIds(roster || []));
    var responded = expected.filter(function (id) { return hasResponded(p, id); });
    var owed = expected.filter(function (id) { return !hasResponded(p, id); });
    var options = ((p && p.options) || []).map(function (o) {
      var row = { id: str(o.id), date: o.date, startTime: o.startTime || '', endTime: o.endTime || '', label: optionLabel(o),
        isNew: !!(o.replaces || (o.addedAt && p.proposedAt && o.addedAt > p.proposedAt)), replaces: o.replaces || '',
        yes: [], maybe: [], no: [], none: [] };
      expected.forEach(function (mid) {
        var a = answersFor(p, mid)[row.id];
        (a ? row[a] : row.none).push(mid);
      });
      return row;
    });
    return {
      expected: expected, responded: responded, owed: owed,
      cant: responded.filter(function (id) { return ((p.responses || {})[id]) === 'cant'; }),
      countText: responded.length + ' of ' + expected.length + ' responded',
      options: options
    };
  }

  // ── Proposal documents ──────────────────────────────────────────────────
  function newProposal(input) {
    input = input || {};
    var by = str(input.by), now = Number(input.now || Date.now());
    if (!by) throw rehError('no-member', 'Sign in to propose a rehearsal');
    var opts = (input.options || []).map(cleanOption);
    if (!opts.length) throw rehError('no-dates', 'Add at least one date');
    var seen = {};
    opts.forEach(function (o) { if (seen[optionKey(o)]) throw rehError('duplicate-date', 'Two options have the same date and time'); seen[optionKey(o)] = true; });
    opts = sortOptions(opts).map(function (o, i) { return { id: 'o' + (i + 1), date: o.date, startTime: o.startTime, endTime: o.endTime, addedAt: now }; });
    // REH-VOTE-BY: the optional "Answer by" day, checked as the gig offer checks its own (js/oot-gig-offer.js newOffer).
    var answerBy = str(input.answerBy).trim();
    if (answerBy && !DATE_RE.test(answerBy)) throw rehError('invalid-date', 'The "answer by" day isn\u2019t a date');
    if (answerBy && answerBy > latestDate(opts)) throw rehError('answer-by-late', 'Ask for answers before the rehearsal date');
    var expected = (input.expectedResponderIds || []).map(str);
    if (expected.indexOf(by) < 0) expected.unshift(by);
    var mine = {};
    opts.forEach(function (o) { mine[o.id] = 'yes'; });       // the proposer can make the dates they proposed
    var votes = {}; votes[by] = mine;
    var responses = {}; responses[by] = 'answered';
    var respondedAt = {}; respondedAt[by] = now;
    var doc = {
      id: str(input.id),
      type: 'rehearsal',
      title: str(input.title).trim() || 'Rehearsal',
      location: str(input.location).trim(),
      notes: str(input.notes).trim(),
      options: opts,
      votes: votes,
      responses: responses,
      respondedAt: respondedAt,
      expectedResponderIds: expected,
      date: latestDate(opts),
      status: 'open',
      proposedBy: by,
      proposedAt: now,
      updatedBy: by,
      updatedAt: now,
      editHistory: [],
      reminderState: {}
    };
    if (answerBy) doc.answerBy = answerBy;
    return doc;
  }

  /** Vote fields for one member. answers: { optionId: 'yes'|'maybe'|'no' } covering every current date. */
  function votePatch(p, memberId, answers, now, voters) {
    var mid = str(memberId);
    if (!p || p.status !== 'open') throw rehError('closed', p && p.status === 'canceled' ? 'This proposal was canceled' : 'This proposal is closed');
    if (isExpired(p, now)) throw rehError('expired', EXPIRED_TEXT);
    if (Array.isArray(voters) && voters.map(str).indexOf(mid) < 0) throw rehError('cannot-vote', 'Guests can\'t vote on rehearsal proposals');
    var clean = {};
    optionIds(p).forEach(function (oid) {
      var v = answers && answers[oid];
      if (ANSWERS.indexOf(v) < 0) throw rehError('incomplete', 'Answer every date (or choose "I can\'t make any of these")');
      clean[oid] = v;
    });
    var after = Object.assign({}, p, { votes: Object.assign({}, p.votes || {}) });
    after.votes[mid] = clean;
    var kind = responseKind(after, mid);
    var responses = Object.assign({}, p.responses || {});
    responses[mid] = kind;
    var respondedAt = Object.assign({}, p.respondedAt || {});
    respondedAt[mid] = Number(now || Date.now());
    // Whole maps (not dotted paths): only this member's key differs; the rules check that.
    return { patch: { votes: after.votes, responses: responses, respondedAt: respondedAt }, kind: kind, changed: hasResponded(p, mid) };
  }
  function cantAnswers(p) {
    var a = {};
    optionIds(p).forEach(function (oid) { a[oid] = 'no'; });
    return a;
  }

  /**
   * Edit fields. edits: {title, location, notes, options:[{id?, date, startTime, endTime}]}.
   * Returns { changed, patch, changes:[text], needsNewResponse:[memberId], newOptionIds:[id] }.
   */
  function editPatch(p, edits, by, now) {
    if (!p || p.status !== 'open') throw rehError('closed', 'Only open proposals can be edited');
    if (isExpired(p, now)) throw rehError('expired', EXPIRED_TEXT + '. Propose new dates instead');
    edits = edits || {};
    now = Number(now || Date.now());
    var changes = [];
    var old = p.options || [];
    var oldById = {};
    old.forEach(function (o) { oldById[str(o.id)] = o; });
    var nextNum = nextOptionNumber(old);
    var keys = {};
    var newOptionIds = [];
    var keptIds = {};
    var next = (edits.options || old).map(function (raw) {
      var c = cleanOption(raw);
      if (keys[optionKey(c)]) throw rehError('duplicate-date', 'Two options have the same date and time');
      keys[optionKey(c)] = true;
      var prev = raw && raw.id != null ? oldById[str(raw.id)] : null;
      if (prev && optionKey(prev) === optionKey(c)) {
        keptIds[str(prev.id)] = true;
        return Object.assign({}, prev);
      }
      var id = 'o' + (nextNum++);
      newOptionIds.push(id);
      var o = { id: id, date: c.date, startTime: c.startTime, endTime: c.endTime, addedAt: now };
      if (prev) {
        keptIds[str(prev.id)] = true;
        o.replaces = optionLabel(prev);
        changes.push('Changed ' + optionLabel(prev) + ' → ' + optionLabel(o));
      } else {
        changes.push('Added ' + optionLabel(o));
      }
      return o;
    });
    if (!next.length) throw rehError('no-dates', 'Keep at least one date');
    old.forEach(function (o) { if (!keptIds[str(o.id)]) changes.push('Removed ' + optionLabel(o)); });
    next = sortOptions(next);

    var patch = {};
    ['title', 'location', 'notes'].forEach(function (f) {
      if (!has(edits, f)) return;
      var v = str(edits[f]).trim();
      if (f === 'title' && !v) v = 'Rehearsal';
      if (v !== str(p[f])) {
        patch[f] = v;
        changes.push((f === 'title' ? 'Title' : f === 'location' ? 'Location' : 'Notes') + ': ' + (str(p[f]) || '(none)') + ' → ' + (v || '(none)'));
      }
    });
    var optionsChanged = newOptionIds.length > 0 || old.length !== next.length;
    if (!changes.length) return { changed: false, patch: {}, changes: [], needsNewResponse: [], newOptionIds: [] };

    // Responses: recompute for members who had responded; drop those who now owe.
    var after = Object.assign({}, p, { options: next });
    var responses = {};
    var needs = [];
    Object.keys(p.responses || {}).forEach(function (mid) {
      var kind = responseKind(after, mid);
      if (kind) responses[mid] = kind; else needs.push(mid);
    });
    if (optionsChanged) {
      patch.options = next;
      patch.date = latestDate(next);
      patch.responses = responses;
    }
    if (newOptionIds.length) patch.reopenedAt = now;
    patch.updatedBy = str(by);
    patch.updatedAt = now;
    var hist = (p.editHistory || []).slice();
    hist.push({ by: str(by), at: now, changes: changes, needsNewResponse: needs });
    if (hist.length > HISTORY_MAX) hist = hist.slice(hist.length - HISTORY_MAX);
    patch.editHistory = hist;
    return { changed: true, patch: patch, changes: changes, needsNewResponse: needs, newOptionIds: newOptionIds };
  }

  /**
   * Re-propose (request 149): ask everyone who hasn't answered again. Starts a new
   * reminder cycle (reopenedAt = now: the next automatic reminder is 24 h later) and
   * is listed in the edit history. Answers already given stay.
   */
  function reproposePatch(p, by, now, rosterIds) {
    now = Number(now || Date.now());
    if (!p || p.status !== 'open') throw rehError('closed', 'Only open proposals can be re-proposed');
    if (isExpired(p, now)) throw rehError('expired', EXPIRED_TEXT + '. Propose new dates instead');
    var owe = owedIds(p, rosterIds).filter(function (m) { return m !== str(by); });
    if (!owe.length) throw rehError('everyone-responded', 'Everyone has already answered');
    var hist = (p.editHistory || []).slice();
    hist.push({ by: str(by), at: now, changes: ['Re-proposed: asked ' + owe.length + (owe.length === 1 ? ' person' : ' people') + ' again'], needsNewResponse: owe });
    if (hist.length > HISTORY_MAX) hist = hist.slice(hist.length - HISTORY_MAX);
    return { owed: owe, patch: { reopenedAt: now, updatedBy: str(by), updatedAt: now, editHistory: hist } };
  }

  // ── Reminders ───────────────────────────────────────────────────────────
  function isOpen(p) { return !!p && p.status === 'open'; }
  function allDatesPassed(p, now) { return !!(p && p.date && str(p.date) < todayKey(now)); }
  /**
   * PROPOSAL-NEVER-CLOSES: an open proposal whose every date has passed with no
   * date confirmed is expired. Nothing is written: the stored status stays 'open'
   * and the status is derived, so it needs no rules change and no sweeping phone.
   * Expired proposals list under history, take no votes or edits, and send no
   * reminders or dots.
   */
  var EXPIRED_TEXT = 'Expired: no date confirmed';
  function isExpired(p, now) { return isOpen(p) && allDatesPassed(p, now); }
  /** 'open' | 'expired' | 'confirmed' | 'canceled' — what the band sees. */
  function displayStatus(p, now) {
    if (!p) return '';
    if (isExpired(p, now)) return 'expired';
    return str(p.status);
  }
  /** VOTE-BY-PASSED: the vote-by day is over (voting itself stays open; only automatic reminders stop, as on a gig offer). */
  function answerByPassed(p, now) { return !!(p && DATE_RE.test(str(p.answerBy)) && str(p.answerBy) < todayKey(now)); }
  /** Still asking the band for answers: open and at least one date not passed. */
  function isLive(p, now) { return isOpen(p) && !allDatesPassed(p, now); }
  /**
   * Due info for an automatic reminder to `memberId`, or null.
   * First reminder 24 h after the proposal (or the last edit that needs new answers),
   * then every 10 h after the most recent reminder (automatic or manual).
   */
  function reminderDue(p, memberId, now, rosterIds) {
    now = Number(now);
    var mid = str(memberId);
    if (!isOpen(p)) return null;
    if (allDatesPassed(p, now) || answerByPassed(p, now)) return null;
    if (owedIds(p, rosterIds).indexOf(mid) < 0) return null;
    return ASKS.reminderDue(POLICY, p, mid, now);
  }
  /** When the next automatic reminder for each owing member is due: [{memberId, dueAt}] sorted. */
  function nextReminders(p, rosterIds) {
    if (!isOpen(p)) return [];
    var base = ASKS.cycleBase(p);
    return owedIds(p, rosterIds).map(function (mid) {
      return { memberId: mid, dueAt: ASKS.nextDue(POLICY, base, (p.reminderState || {})[mid]) };
    }).sort(function (a, b) { return a.dueAt - b.dueAt; });
  }
  /** Why reminders are not running, or '' while they are. */
  function reminderStopReason(p, rosterIds, now) {
    if (!p) return '';
    if (p.status === 'canceled') return 'canceled';
    if (p.status === 'confirmed') return 'confirmed';
    if (allDatesPassed(p, now)) return 'dates-passed';
    if (!owedIds(p, rosterIds).length) return 'everyone-responded';
    if (answerByPassed(p, now)) return 'answer-by-passed';
    return '';
  }
  function sanitizeToken(v) {
    return str(v).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'x';
  }
  /** Deterministic reminder id: one document per (proposal, member, reminder number[, manual action]). */
  function reminderId(propId, memberId, reminderNumber, actionId) {
    return ASKS.reminderId(POLICY, propId, memberId, reminderNumber, actionId);
  }
  function reminderMessage(p, reminderNumber, now) {
    var opts = (p && p.options) || [];
    var msg = str(p && p.title || 'Rehearsal') + ' · ' + (opts.length === 1 ? optionLabel(opts[0]) : opts.length + ' dates: ' + opts.map(function (o) { return prettyDate(o.date); }).join(', '));
    if (p && p.location) msg += ' · ' + p.location;
    // REH-VOTE-BY: as the gig offer's reminder names its "answer by" day.
    if (p && DATE_RE.test(str(p.answerBy)) && !answerByPassed(p, now === undefined ? Date.now() : now)) msg += ' · vote by ' + prettyDate(p.answerBy);
    if (reminderNumber > 1) msg += ' · Reminder #' + reminderNumber;
    return { title: 'Rehearsal proposal waiting for your response', message: msg };
  }

  /**
   * Plans one reminder inside a transaction (pure). fresh = current proposal doc.
   * opts: { mode:'auto'|'manual', actionId, now, by, rosterIds, targetName, outboxExists }
   * Returns { send:false, reason } or { send:true, reminderNumber, notificationId, reminderState, outbox }.
   */
  function planReminder(fresh, memberId, opts) {
    opts = opts || {};
    var mid = str(memberId);
    var now = Number(opts.now || Date.now());
    if (!fresh) return { send: false, reason: 'missing' };
    if (fresh.status === 'canceled') return { send: false, reason: 'canceled' };
    if (fresh.status !== 'open') return { send: false, reason: 'closed' };
    if (allDatesPassed(fresh, now)) return { send: false, reason: 'dates-passed' };
    if (mid === str(opts.by)) return { send: false, reason: 'self' };
    if (expectedIds(fresh, opts.rosterIds).indexOf(mid) < 0) return { send: false, reason: 'cannot-vote' };
    if (hasResponded(fresh, mid)) return { send: false, reason: 'already-responded' };
    var prior = Object.assign({}, (fresh.reminderState || {})[mid] || {});
    var reminderNumber;
    if (opts.mode === 'manual') {
      if (opts.actionId && prior.lastActionId === opts.actionId) return { send: false, reason: 'duplicate' };
      reminderNumber = Number(prior.count || 0) + 1;
    } else {
      var due = reminderDue(fresh, mid, now, opts.rosterIds);
      if (!due) return { send: false, reason: 'not-due' };
      reminderNumber = due.reminderNumber;
    }
    var notificationId = reminderId(fresh.id, mid, reminderNumber, opts.mode === 'manual' ? opts.actionId : '');
    if (opts.outboxExists) return { send: false, reason: 'duplicate' };
    var note = opts.mode === 'manual' ? clip(str(opts.note).trim(), 200) : '';
    var nextState = ASKS.nextState(POLICY, prior, { reminderNumber: reminderNumber, now: now, by: opts.by, mode: opts.mode === 'manual' ? 'manual' : 'auto',
      notificationId: notificationId, note: note, actionId: opts.actionId }, HISTORY_MAX);
    var msg = reminderMessage(fresh, reminderNumber, now);
    var outbox = {
      to: mid, proposalId: str(fresh.id), reminderNumber: reminderNumber,
      mode: opts.mode === 'manual' ? 'manual' : 'auto', title: msg.title, message: msg.message,
      createdBy: str(opts.by), createdAt: now, push: 'disabled'
    };
    if (note) outbox.note = note;
    return {
      send: true,
      reminderNumber: reminderNumber,
      notificationId: notificationId,
      reminderState: nextState,
      outbox: outbox
    };
  }

  /**
   * Everyone with a possible problem on one date, for the confirm step. The vote and the
   * unavailability are separate facts: Dana can have voted Yes and later marked that
   * evening unavailable, and the leader sees both.
   * roster: [{id, role, status}]; unavailable: OOT_AVAILABILITY.unavailableFor(option, entries)
   *   = { byMember: { memberId: ['6:00 PM–11:00 PM'] }, band: ['all day'] }.
   * Returns { members: [{ memberId, vote, voteText, unavailable: [...] }], band: [...] }
   * (members listed only when they voted other than Yes, haven't answered, or are unavailable).
   */
  function conflictsFor(p, optionId, roster, unavailable) {
    var o = ((p && p.options) || []).filter(function (x) { return str(x.id) === str(optionId); })[0];
    var un = unavailable || {};
    var by = un.byMember || {};
    if (!o) return { members: [], band: [] };
    var members = [];
    voterIds(roster).forEach(function (mid) {
      var a = answersFor(p, mid)[o.id] || '';
      var voteText = a === 'yes' ? 'Voted Yes' : a === 'maybe' ? 'Voted Maybe'
        : a === 'no' ? (((p.responses || {})[mid] === 'cant') ? 'Can\'t make any of the dates' : 'Voted Can\'t') : 'No answer yet';
      var una = (by[mid] || []).slice();
      if (a === 'yes' && !una.length) return;
      members.push({ memberId: mid, vote: a, voteText: voteText, unavailable: una });
    });
    return { members: members, band: (un.band || []).slice() };
  }
  /** "Dana Both — Unavailable 6:00 PM–11:00 PM · Voted Yes" */
  function conflictLine(c, name) {
    return name + ' — ' + (c.unavailable.length ? 'Unavailable ' + c.unavailable.join(', ') + ' · ' : '') + c.voteText;
  }

  // ── Activity text ───────────────────────────────────────────────────────
  var ACTIVITY_LABELS = {
    'proposal.create': 'Proposed',
    'proposal.vote': 'Voted',
    'proposal.edit': 'Edited proposal',
    'proposal.cancel': 'Canceled proposal',
    'proposal.confirm': 'Confirmed rehearsal',
    'proposal.remind': 'Reminded',
    'proposal.repropose': 'Re-proposed',
    'proposal.delete': 'Deleted proposal',
    'proposal.autoremind': 'Automatic reminder',
    'rehearsal.cancel': 'Canceled rehearsal',
    'notice.cancel': 'Cancellation notice',
    'availability.correct': 'Corrected availability',
    'availability.remove': 'Removed availability',
    // GIG-OFFER (js/oot-gig-offer.js), in the same band activity list.
    'offer.create': 'Sent a gig offer',
    'offer.answer': 'Answered a gig offer',
    'offer.book': 'Booked a gig offer',
    'offer.decline': 'Declined a gig offer',
    'offer.delete': 'Deleted a gig offer',
    'offer.remind': 'Reminded',
    'offer.autoremind': 'Automatic reminder'
  };
  function clip(s, n) { s = str(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  // ── Band store ──────────────────────────────────────────────────────────
  function createBandStore(bandId, getSession, access, FieldValue, clock) {
    var now = typeof clock === 'function' ? clock : function () { return Date.now(); };
    var session = null, disposed = false, listeners = [], unsubs = [];
    var proposals = null, myReminders = [], myNotices = [], activity = [];
    var state = 'loading', lastError = null;
    var P = access.paths.band(bandId); // throws on an invalid band id

    function notify() { if (!disposed) listeners.slice().forEach(function (fn) { try { fn(); } catch (e) {} }); }
    function fail(err) {
      if (disposed) return;
      lastError = err;
      var code = err && (err.code || (err.cause && err.cause.code));
      state = (code === 'permission-denied' || (err && err.cause && err.cause.code === 'permission-denied')) ? 'denied' : 'error';
      notify();
    }
    function db() { return session.db; }
    function requireId(id) {
      id = str(id);
      if (!/^[A-Za-z0-9._-]{1,120}$/.test(id)) throw rehError('invalid-id', 'Invalid proposal id');
      return id;
    }
    function role() { return session ? session.role : null; }
    function me() { return session ? session.memberId : null; }
    function isManager(p) {
      if (!session || !p) return false;
      return role() === 'owner' || role() === 'admin' || str(p.proposedBy) === str(session.memberId);
    }
    function activityDoc(tx, action, target, summary) {
      var ref = db().collection(P + '/activityLog').doc();
      var data = { who: session.memberId, action: action, target: str(target), summary: clip(summary, 280), ts: FieldValue.serverTimestamp() };
      if (tx) tx.set(ref, data); else return ref.set(data);
      return ref.id;
    }

    var ready = Promise.resolve().then(function () {
      if (typeof getSession !== 'function') throw rehError('no-session', 'Band session is not available');
      return getSession();
    }).then(function (s) {
      if (disposed) return null;
      if (!s || !s.db || s.bandId !== bandId) throw rehError('no-session', 'Band session is not available');
      session = s;
      // Notices (e.g. "rehearsal canceled") go to every bandmate, guests included.
      unsubs.push(s.db.collection(P + '/notices').where('to', '==', s.memberId).onSnapshot(function (qs) {
        if (disposed) return;
        var rows = [];
        qs.forEach(function (doc) { rows.push(Object.assign({}, doc.data() || {}, { id: doc.id })); });
        rows.sort(function (a, b) { return Number(a.createdAt || 0) - Number(b.createdAt || 0); });
        myNotices = rows;
        notify();
      }, function () {}));
      if (s.role === 'guest') { proposals = []; state = 'denied'; notify(); return s; }
      unsubs.push(s.db.collection(P + '/proposals').orderBy('proposedAt', 'desc').onSnapshot(function (qs) {
        if (disposed) return;
        var rows = [];
        qs.forEach(function (doc) { rows.push(Object.assign({}, doc.data() || {}, { id: doc.id })); });
        proposals = rows;
        state = 'ready'; lastError = null;
        notify();
      }, function (err) { fail(rehError('read-failed', 'Could not load rehearsal proposals', err)); }));
      unsubs.push(s.db.collection(P + '/reminders').where('to', '==', s.memberId).onSnapshot(function (qs) {
        if (disposed) return;
        var rows = [];
        qs.forEach(function (doc) { rows.push(Object.assign({}, doc.data() || {}, { id: doc.id })); });
        rows.sort(function (a, b) { return Number(a.createdAt || 0) - Number(b.createdAt || 0); });
        myReminders = rows;
        notify();
      }, function () {}));
      unsubs.push(s.db.collection(P + '/activityLog').orderBy('ts', 'desc').limit(60).onSnapshot(function (qs) {
        if (disposed) return;
        var rows = [];
        qs.forEach(function (doc) { rows.push(Object.assign({}, doc.data() || {}, { id: doc.id })); });
        activity = rows;
        notify();
      }, function () {}));
      return s;
    });
    ready.catch(function (err) { fail(err); });

    function requireSession() {
      if (!session || disposed) throw rehError('no-session', 'Rehearsal proposals are not ready yet');
      return session;
    }
    function find(id) { return (proposals || []).filter(function (p) { return str(p.id) === str(id); })[0] || null; }
    // OFFLINE-SHOW (Dec 25): with the band's data kept on the phone, a transaction can finish before the proposals
    // listener brings its result, so a status sheet reopened right after a vote or an edit showed the old count and
    // dates for a moment (interaction IX2). The change waits (up to 2 s) until the list has it.
    function landed(id, changed) {
      var before = JSON.stringify(find(id));
      return function (r) {
        if (changed && !changed(r)) return r;
        return new Promise(function (res) {
          var t0 = Date.now();
          (function check() {
            if (disposed || JSON.stringify(find(id)) !== before || Date.now() - t0 > 2000) return res(r);
            setTimeout(check, 40);
          })();
        });
      };
    }
    function inTx(fn) {
      return ready.then(function () {
        requireSession();
        return db().runTransaction(fn);
      });
    }
    // Read through a transaction rather than doc.get(): the app also listens to these
    // documents, and a one-time get racing a listener can trip a Firestore 10.7.1 assertion.
    function readFresh(id) {
      var ref = db().doc(P + '/proposals/' + requireId(id));
      return db().runTransaction(function (tx) { return tx.get(ref); }).then(function (snap) {
        return snap.exists ? Object.assign({}, snap.data() || {}, { id: snap.id }) : null;
      });
    }
    function freshOrThrow(tx, ref) {
      return tx.get(ref).then(function (snap) {
        if (!snap.exists) throw rehError('missing', 'This proposal no longer exists');
        return Object.assign({}, snap.data() || {}, { id: snap.id });
      });
    }

    var api = {
      mode: 'band',
      bandId: bandId,
      ready: ready,
      status: function () { return state; },
      error: function () { return lastError; },
      me: me,
      role: role,
      isManager: isManager,
      canPropose: function () { return !!session && ['owner', 'admin', 'member'].indexOf(role()) >= 0; },
      list: function () { return (proposals || []).slice(); },
      get: find,
      reminders: function () { return myReminders.slice(); },
      activity: function () { return activity.slice(); },
      listen: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (x) { return x !== fn; }); }; },

      /** fields: {title, location, notes, options:[{date,startTime,endTime}], answerBy?}; rosterIds: band members. */
      create: function (fields, rosterIds) {
        return ready.then(function () {
          var s = requireSession();
          var id = String(now()) + '-' + Math.random().toString(36).slice(2, 6);
          var doc = newProposal(Object.assign({}, fields, { id: id, by: s.memberId, now: now(), expectedResponderIds: rosterIds }));
          var batch = db().batch();
          batch.set(db().doc(P + '/proposals/' + id), doc);
          batch.set(db().collection(P + '/activityLog').doc(), { who: s.memberId, action: 'proposal.create', target: id,
            summary: clip('proposed ' + doc.title + ' · ' + doc.options.map(optionLabel).join(' / '), 280), ts: FieldValue.serverTimestamp() });
          return batch.commit().then(function () { return id; });
        });
      },

      /** answers: { optionId: 'yes'|'maybe'|'no' } for every current date, or 'cant'. */
      vote: function (id, answers, seenOptionIds) {
        var ref, after = landed(id);
        return inTx(function (tx) {
          ref = db().doc(P + '/proposals/' + requireId(id));
          return freshOrThrow(tx, ref).then(function (fresh) {
            if (seenOptionIds && optionIds(fresh).join('|') !== seenOptionIds.join('|')) {
              throw rehError('dates-changed', 'The dates just changed — check them and vote again');
            }
            var a = answers === 'cant' ? cantAnswers(fresh) : answers;
            var v = votePatch(fresh, session.memberId, a, now());
            tx.update(ref, v.patch);
            activityDoc(tx, 'proposal.vote', fresh.id, (v.kind === 'cant' ? 'can\'t make ' : (v.changed ? 'changed their vote on ' : 'voted on ')) + fresh.title +
              (v.kind === 'cant' ? '' : ' · ' + fresh.options.map(function (o) { return prettyDate(o.date) + ' ' + ({ yes: 'Yes', maybe: 'Maybe', no: 'No' })[a[o.id]]; }).join(', ')));
            return v.kind;
          });
        }).then(after);
      },

      edit: function (id, edits) {
        var after = landed(id, function (e) { return e && e.changed; });
        return inTx(function (tx) {
          var ref = db().doc(P + '/proposals/' + requireId(id));
          return freshOrThrow(tx, ref).then(function (fresh) {
            if (!isManager(fresh)) throw rehError('permission-denied', 'Only the person who proposed it, an owner or an admin can edit this proposal');
            var e = editPatch(fresh, edits, session.memberId, now());
            if (!e.changed) return e;
            tx.update(ref, e.patch);
            activityDoc(tx, 'proposal.edit', fresh.id, 'edited ' + (e.patch.title || fresh.title) + ': ' + e.changes.join('; '));
            return e;
          });
        }).then(after);
      },

      cancel: function (id) {
        return inTx(function (tx) {
          var ref = db().doc(P + '/proposals/' + requireId(id));
          return freshOrThrow(tx, ref).then(function (fresh) {
            if (fresh.status === 'canceled') return { already: true };
            if (fresh.status !== 'open') throw rehError('closed', 'This proposal is already confirmed');
            if (!isManager(fresh)) throw rehError('permission-denied', 'Only the person who proposed it, an owner or an admin can cancel this proposal');
            tx.update(ref, { status: 'canceled', canceledBy: session.memberId, canceledAt: now() });
            activityDoc(tx, 'proposal.cancel', fresh.id, 'canceled ' + fresh.title);
            return { already: false };
          });
        });
      },

      /**
       * Confirm one date. Creates bands/{b}/events/reh-{id} and its agenda once; a
       * repeated or concurrent confirm finds the proposal already confirmed and
       * returns the same event id without writing anything.
       */
      confirm: function (id, optionId) {
        return inTx(function (tx) {
          var ref = db().doc(P + '/proposals/' + requireId(id));
          return freshOrThrow(tx, ref).then(function (fresh) {
            if (fresh.status === 'confirmed') return { already: true, eventId: fresh.confirmedEventId };
            if (fresh.status !== 'open') throw rehError('closed', 'This proposal was canceled');
            if (isExpired(fresh, now())) throw rehError('expired', EXPIRED_TEXT + '. Propose new dates instead');
            if (!isManager(fresh)) throw rehError('permission-denied', 'Only the person who proposed it, an owner or an admin can confirm this rehearsal');
            var o = (fresh.options || []).filter(function (x) { return str(x.id) === str(optionId); })[0];
            if (!o) throw rehError('dates-changed', 'That date is no longer on the proposal');
            var eventId = 'reh-' + fresh.id;
            var evRef = db().doc(P + '/events/' + eventId);
            return tx.get(evRef).then(function (evSnap) {
              if (evSnap.exists) return { already: true, eventId: eventId };
              tx.set(evRef, { id: eventId, type: 'rehearsal', date: o.date, title: fresh.title || 'Rehearsal', note: fresh.location || '',
                startTime: o.startTime || '', endTime: o.endTime || '', focus: '', proposalId: str(fresh.id) });
              tx.set(db().doc(P + '/agendas/' + eventId), { songs: [], notes: fresh.notes || '', startTime: o.startTime || '', endTime: o.endTime || '', focus: '' });
              tx.update(ref, { status: 'confirmed', confirmedBy: session.memberId, confirmedAt: now(), confirmedOptionId: str(o.id), confirmedEventId: eventId });
              activityDoc(tx, 'proposal.confirm', fresh.id, 'confirmed ' + fresh.title + ' for ' + optionLabel(o));
              return { already: false, eventId: eventId, option: o };
            });
          });
        }).catch(function (err) {
          // A second tap (or another admin) racing the first: the rules refuse the loser
          // because the proposal is no longer open. Report the existing rehearsal instead.
          return readFresh(id).then(function (p) {
            if (p && p.status === 'confirmed') return { already: true, eventId: p.confirmedEventId };
            throw err;
          }, function () { throw err; });
        });
      },

      /**
       * Cancel a confirmed rehearsal (owners/admins). One transaction: removes the Calendar
       * event and its agenda, marks the proposal Canceled (keeping its dates, votes and
       * history, plus what was canceled), writes one cancellation notice per affected
       * bandmate (id cancel-{proposalId}-{memberId}) and the activity entry. A second phone
       * canceling at the same moment is refused by the rules (no longer confirmed) and
       * reported as already canceled, so nobody gets two notices.
       * recipientIds: bandmates to notify (the canceler is skipped).
       */
      cancelRehearsal: function (id, recipientIds, opts) {
        // opts.keepEvent (js/oot-event-cancel.js, Dec 9): the Calendar event stays, already marked canceled in an earlier
        // write that also sent the notices; only the proposal is marked Canceled here (opts.notified: how many were told).
        opts = opts || {};
        return inTx(function (tx) {
          var ref = db().doc(P + '/proposals/' + requireId(id));
          return freshOrThrow(tx, ref).then(function (fresh) {
            if (fresh.status === 'canceled') return { already: true };
            if (fresh.status !== 'confirmed') throw rehError('not-confirmed', 'Only a confirmed rehearsal can be canceled here');
            if (role() !== 'owner' && role() !== 'admin') throw rehError('permission-denied', 'Only an owner or admin can cancel a confirmed rehearsal');
            var eventId = str(fresh.confirmedEventId || ('reh-' + fresh.id));
            var evRef = db().doc(P + '/events/' + requireId(eventId));
            return tx.get(evRef).then(function (evSnap) {
              var o = (fresh.options || []).filter(function (x) { return str(x.id) === str(fresh.confirmedOptionId); })[0] || {};
              var ev = evSnap.exists ? (evSnap.data() || {}) : {};
              var what = { title: str(ev.title || fresh.title || 'Rehearsal'), date: str(ev.date || o.date), startTime: str(ev.startTime || o.startTime),
                endTime: str(ev.endTime || o.endTime), location: str(ev.note != null ? ev.note : fresh.location), eventId: eventId };
              var t = now();
              if (opts.keepEvent && !(evSnap.exists && ev.canceled)) throw rehError('not-canceled', 'Mark the rehearsal canceled on the Calendar first');
              if (evSnap.exists && !opts.keepEvent) {
                tx.delete(evRef);
                tx.delete(db().doc(P + '/agendas/' + requireId(eventId)));
              }
              tx.update(ref, { status: 'canceled', canceledBy: session.memberId, canceledAt: t, canceledAfterConfirm: true, canceledRehearsal: what });
              if (opts.keepEvent) recipientIds = [];
              var label = optionLabel({ date: what.date, startTime: what.startTime, endTime: what.endTime });
              var sent = [];
              (recipientIds || []).map(str).forEach(function (mid) {
                if (!mid || mid === str(session.memberId) || sent.indexOf(mid) >= 0) return;
                sent.push(mid);
                tx.set(db().doc(P + '/notices/cancel-' + requireId(fresh.id) + '-' + requireId(mid)), {
                  to: mid, kind: 'rehearsal-canceled', proposalId: str(fresh.id), title: 'Rehearsal canceled: ' + what.title,
                  message: label + (what.location ? ' · ' + what.location : '') + ' is canceled.',
                  date: what.date, startTime: what.startTime, endTime: what.endTime, location: what.location,
                  createdBy: str(session.memberId), createdAt: t, seenAt: null
                });
              });
              var told = opts.keepEvent ? Number(opts.notified || 0) : sent.length;
              activityDoc(tx, 'rehearsal.cancel', fresh.id, 'canceled the confirmed rehearsal ' + what.title + ' (' + label + ')' + (told ? ' · notified ' + told : ''));
              return { already: false, notified: sent, rehearsal: what };
            });
          });
        }).catch(function (err) {
          return readFresh(id).then(function (p) {
            if (p && p.status === 'canceled') return { already: true };
            throw err;
          }, function () { throw err; });
        });
      },
      /** Older name: after the event was deleted from Calendar some other way. */
      cancelConfirmed: function (id, eventId, recipientIds) { return api.cancelRehearsal(id, recipientIds); },
      notices: function () { return myNotices.slice(); },
      /** Band activity entry written as me (e.g. an admin correcting a bandmate's availability). */
      logActivity: function (action, target, summary) {
        return ready.then(function () { requireSession(); return activityDoc(null, action, target, summary); });
      },
      /** The recipient marks a notice seen (on any device), so it is shown once. */
      markNoticeSeen: function (noticeId) {
        return ready.then(function () { return db().doc(P + '/notices/' + requireId(noticeId)).update({ seenAt: now() }); });
      },

      /**
       * Send reminders. Each member is re-checked inside a transaction at send time:
       * someone who has just answered (or a proposal that was just canceled) is skipped.
       * opts: { mode:'manual'|'auto', actionId, rosterIds, names:{id:name} }
       * Resolves [{memberId, sent, reason, notificationId}].
       */
      remind: function (id, memberIds, opts) {
        opts = opts || {};
        var results = [];
        var chain = ready.then(function () { requireSession(); });
        (memberIds || []).forEach(function (mid) {
          chain = chain.then(function () {
            return db().runTransaction(function (tx) {
              var ref = db().doc(P + '/proposals/' + requireId(id));
              return freshOrThrow(tx, ref).then(function (fresh) {
                var pre = planReminder(fresh, mid, { mode: opts.mode, actionId: opts.actionId, now: now(), by: session.memberId, rosterIds: opts.rosterIds, note: opts.note });
                if (!pre.send) return pre;
                var outRef = db().doc(P + '/reminders/' + pre.notificationId);
                return tx.get(outRef).then(function (outSnap) {
                  var plan = planReminder(fresh, mid, { mode: opts.mode, actionId: opts.actionId, now: now(), by: session.memberId, rosterIds: opts.rosterIds, outboxExists: outSnap.exists, note: opts.note });
                  if (!plan.send) return plan;
                  var rs = Object.assign({}, fresh.reminderState || {});
                  rs[str(mid)] = plan.reminderState;
                  tx.update(ref, { reminderState: rs });
                  tx.set(outRef, plan.outbox);
                  return plan;
                });
              });
            }).then(function (r) {
              results.push({ memberId: str(mid), sent: !!r.send, reason: r.send ? 'sent' : r.reason, notificationId: r.notificationId || '' });
            }, function (err) {
              // Lost a race (double tap, another phone): re-check and report why nothing was sent.
              return readFresh(id).then(function (p) {
                var again = planReminder(p, mid, { mode: opts.mode, actionId: opts.actionId, now: now(), by: session.memberId, rosterIds: opts.rosterIds });
                var reason = again.send ? ((err && (err.code || (err.cause && err.cause.code))) || 'failed') : again.reason;
                results.push({ memberId: str(mid), sent: false, reason: reason });
              }, function () {
                results.push({ memberId: str(mid), sent: false, reason: (err && (err.code || (err.cause && err.cause.code))) || 'failed' });
              });
            });
          });
        });
        return chain.then(function () {
          var sent = results.filter(function (r) { return r.sent; }).map(function (r) { return r.memberId; });
          if (!sent.length) return results;
          var names = opts.names || {};
          var p = find(id) || {};
          var who = sent.map(function (m) { return names[m] || m; }).join(', ');
          return activityDoc(null, opts.mode === 'manual' ? 'proposal.remind' : 'proposal.autoremind', id,
            (opts.mode === 'manual' ? 'reminded ' : 'automatic reminder to ') + who + ' about ' + (p.title || 'a rehearsal proposal'))
            .then(function () { return results; }, function () { return results; });
        });
      },

      /**
       * Re-propose: one transaction marks the new cycle and writes a reminder for each
       * person who still owes an answer, all with the same time, so the band sees it at
       * once and the automatic reminders restart 24 h later. Resolves { asked:[memberId], reminderIds:[id] }.
       */
      repropose: function (id, rosterIds, names) {
        var actionId = 'rp' + now();
        return inTx(function (tx) {
          var ref = db().doc(P + '/proposals/' + requireId(id));
          return freshOrThrow(tx, ref).then(function (fresh) {
            if (!isManager(fresh)) throw rehError('permission-denied', 'Only the person who proposed it, an owner or an admin can re-propose this');
            var t = now();
            var rp = reproposePatch(fresh, session.memberId, t, rosterIds);
            var after = Object.assign({}, fresh, rp.patch);
            var plans = rp.owed.map(function (mid) {
              return planReminder(after, mid, { mode: 'manual', actionId: actionId, now: t, by: session.memberId, rosterIds: rosterIds, note: 'Re-proposed: please answer' });
            }).filter(function (pl) { return pl.send; });
            return Promise.all(plans.map(function (pl) { return tx.get(db().doc(P + '/reminders/' + pl.notificationId)); })).then(function (snaps) {
              var rs = Object.assign({}, fresh.reminderState || {});
              var asked = [], reminderIds = [];
              plans.forEach(function (pl, i) {
                if (snaps[i].exists) return;
                rs[pl.outbox.to] = pl.reminderState;
                tx.set(db().doc(P + '/reminders/' + pl.notificationId), pl.outbox);
                asked.push(pl.outbox.to); reminderIds.push(pl.notificationId);
              });
              tx.update(ref, Object.assign({}, rp.patch, { reminderState: rs }));
              var who = asked.map(function (m) { return (names || {})[m] || m; }).join(', ');
              activityDoc(tx, 'proposal.repropose', fresh.id, 're-proposed ' + (fresh.title || 'a rehearsal') + (who ? ' · asked ' + who : ''));
              return { asked: asked, reminderIds: reminderIds };
            });
          });
        });
      },

      /**
       * REH-DELETE (approved Dec 26): delete a proposal for the whole band, votes and all (they are on it), with an
       * activity line naming it, in one transaction. The proposer, an owner or an admin; open (expired too) or canceled;
       * a confirmed one stays (its rehearsal is canceled from the Calendar). Resolves { already, voted } where voted is
       * everyone else who had answered (the question names them before this runs).
       */
      remove: function (id) {
        return inTx(function (tx) {
          var ref = db().doc(P + '/proposals/' + requireId(id));
          return tx.get(ref).then(function (snap) {
            if (!snap.exists) return { already: true, voted: [] };
            var fresh = Object.assign({}, snap.data() || {}, { id: snap.id });
            if (!isManager(fresh)) throw rehError('permission-denied', 'Only the person who proposed it, an owner or an admin can delete this proposal');
            if (fresh.status === 'confirmed') throw rehError('closed', 'This rehearsal is confirmed: cancel it from the Calendar');
            tx.delete(ref);
            var line = activityDoc(tx, 'proposal.delete', fresh.id, 'deleted ' + (fresh.title || 'Rehearsal'));
            return { already: false, activityId: line, voted: Object.keys(fresh.responses || {}).filter(function (m) { return hasResponded(fresh, m) && m !== str(session.memberId); }).sort() };
          });
        });
      },

      /** Delete an expired proposal from history (the proposer, an owner or an admin). */
      removeExpired: function (id) {
        return inTx(function (tx) {
          var ref = db().doc(P + '/proposals/' + requireId(id));
          return freshOrThrow(tx, ref).then(function (fresh) {
            if (!isManager(fresh)) throw rehError('permission-denied', 'Only the person who proposed it, an owner or an admin can delete this');
            if (!isExpired(fresh, now())) throw rehError('not-expired', 'Only an expired proposal can be deleted');
            tx.delete(ref);
            activityDoc(tx, 'proposal.delete', fresh.id, 'deleted expired proposal ' + (fresh.title || 'Rehearsal'));
            return { deleted: true };
          });
        });
      },

      /** Automatic reminders that are due now for every open proposal. */
      sweep: function (rosterIds, names) {
        var t = now();
        var jobs = [];
        (proposals || []).forEach(function (p) {
          if (!isOpen(p)) return;
          var due = owedIds(p, rosterIds).filter(function (mid) { return mid !== str(me()) && reminderDue(p, mid, t, rosterIds); });
          if (due.length) jobs.push({ id: p.id, members: due });
        });
        var all = [];
        var chain = Promise.resolve();
        jobs.forEach(function (j) {
          chain = chain.then(function () { return api.remind(j.id, j.members, { mode: 'auto', rosterIds: rosterIds, names: names }); })
            .then(function (r) { all.push({ id: j.id, results: r }); });
        });
        return chain.then(function () { return all; });
      },

      dispose: function () {
        disposed = true;
        listeners = [];
        unsubs.forEach(function (u) { try { u(); } catch (e) {} });
        unsubs = [];
        proposals = []; myReminders = []; myNotices = []; activity = [];
      }
    };
    return api;
  }

  function createLegacyStore() {
    return { mode: 'legacy', bandId: null, status: function () { return 'ready'; }, listen: function () { return function () {}; }, dispose: function () {} };
  }
  function failedStore(err) {
    var rej = function () { return Promise.reject(err); };
    return {
      mode: 'invalid', bandId: null, ready: Promise.reject(err).catch(function () {}), status: function () { return 'error'; },
      error: function () { return err; }, me: function () { return null; }, role: function () { return null; },
      isManager: function () { return false; }, canPropose: function () { return false; }, list: function () { return []; },
      get: function () { return null; }, reminders: function () { return []; }, activity: function () { return []; },
      listen: function () { return function () {}; }, create: rej, vote: rej, edit: rej, cancel: rej, confirm: rej,
      cancelConfirmed: rej, cancelRehearsal: rej, remove: rej, logActivity: rej, notices: function () { return []; }, markNoticeSeen: rej, remind: rej, sweep: function () { return Promise.resolve([]); }, dispose: function () {}
    };
  }
  function resolveBandId(config) {
    if (config == null) return null;
    var c = config.rehearsals || config.setlists || config;
    if (!c || c.mode !== 'band') return null;
    if (typeof c.bandId !== 'string' || !c.bandId) throw rehError('invalid-config', 'Private band mode needs a bandId');
    return c.bandId;
  }
  /** create({ config, getSession, bandAccess, FieldValue, now }) -> store */
  function create(opts) {
    opts = opts || {};
    var bandId;
    try { bandId = resolveBandId(opts.config); } catch (err) { return failedStore(err); }
    if (!bandId) return createLegacyStore();
    if (!opts.bandAccess || !opts.FieldValue) return failedStore(rehError('no-band-access', 'Band access is not available'));
    return createBandStore(bandId, opts.getSession, opts.bandAccess, opts.FieldValue, opts.now);
  }

  return {
    REMINDER_FIRST_MS: REMINDER_FIRST_MS,
    REMINDER_REPEAT_MS: REMINDER_REPEAT_MS,
    REMINDER_POLICY: REMINDER_POLICY,
    SWEEP_EVERY_MS: SWEEP_EVERY_MS,
    ACTIVITY_LABELS: ACTIVITY_LABELS,
    prettyDate: prettyDate,
    prettyTime: prettyTime,
    optionLabel: optionLabel,
    todayKey: todayKey,
    answersFor: answersFor,
    responseKind: responseKind,
    hasResponded: hasResponded,
    expectedIds: expectedIds,
    voterIds: voterIds,
    conflictsFor: conflictsFor,
    conflictLine: conflictLine,
    owedIds: owedIds,
    summarize: summarize,
    newProposal: newProposal,
    votePatch: votePatch,
    cantAnswers: cantAnswers,
    editPatch: editPatch,
    EXPIRED_TEXT: EXPIRED_TEXT,
    isExpired: isExpired,
    reproposePatch: reproposePatch,
    answerByPassed: answerByPassed, isLive: isLive,
    displayStatus: displayStatus,
    reminderDue: reminderDue,
    nextReminders: nextReminders,
    reminderStopReason: reminderStopReason,
    reminderId: reminderId,
    reminderMessage: reminderMessage,
    planReminder: planReminder,
    create: create
  };
});
