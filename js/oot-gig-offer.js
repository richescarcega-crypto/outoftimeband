/**
 * OOT_GIG_OFFER — GIG-OFFER (request 426, Dec 24): a venue offers a date; the leader asks the band "are you in?"
 * before booking it.
 *
 *   Any bandmate (owner, admin or musician; never a guest): Calendar + (Gig offer) or Calendar ⋮ → Gig offer: a date
 *           (or up to three date options), venue, times, notes, an optional "answer by" day and, for leaders only, the
 *           offered fee. Post to the band starts the answers, a notice on each bandmate's phone (Home card, a banner while
 *           the app is open) and the automatic reminders. (GIG-OFFER-ANY-MEMBER, Dec 25: "Any band member can send a gig
 *           proposal or gig offer." Until then owners and admins only.) Booking and declining stay with the leaders.
 *   Member: Home "Gig offer — are you in?" with In · Maybe · Out (one answer per date). The date shows on the Calendar
 *           as a dashed, tentative marker, never as a booked gig.
 *   Leader: who's In, Maybe, Out and who hasn't answered; Book it (the normal New gig form, filled in; its Add gig is the
 *           usual New gig alert, and the offer closes once the gig is saved) or Decline (the band is told, briefly).
 *   Leader: Delete gig offer (GIG-OFFER-DELETE, request 441, Dec 25): one sent by mistake, a duplicate, wrong details.
 *           Owners and admins, and whoever sent it while still in the band, whatever their role now (GIG-OFFER-DELETE-
 *           SENDER, Dec 25: "whoever submitted, should be able to delete. the admin always have full access").
 *           The offer and its answers (they live on the offer) and its fee record go for everyone; a booked offer's gig
 *           stays on the Calendar. Sent reminders stay in the outbox (never rewritten) but nothing reads them once the
 *           offer is gone, and no new ones can be written (the rules read the offer). No phone alert.
 *
 * Records (private bands):
 *   bands/{b}/gigOffers/{id}        the offer: everything members see (no money). Members write only their own answer.
 *   bands/{b}/gigOfferPrivate/{id}  { terms }: the offered fee (js/oot-pay-terms.js shape). Owners and admins only.
 *   bands/{b}/reminders/gof-…       the shared reminder outbox (js/oot-asks.js POLICY.gigOffer: 12 h, then a day later,
 *                                   at most two automatic reminders, waking hours on the band's clock).
 *   bands/{b}/activityLog/…         offer.create / offer.answer / offer.book / offer.decline / offer.delete / offer.remind /
 *                                   offer.autoremind
 *
 * Offer shape:
 *   { id, title, venue, street, city, loadin, sc, settime, notes,
 *     options: [{ id:'o1', date:'YYYY-MM-DD' }], dates: ['YYYY-MM-DD'] (the same days, for the rules),
 *     answerBy: 'YYYY-MM-DD' | '', date: the latest option date,
 *     answers: { memberId: { optionId: 'in'|'maybe'|'out' } }, answeredAt: { memberId: ms },
 *     expectedResponderIds, status: 'open'|'booked'|'declined', createdBy, createdAt, reminderState,
 *     bookedBy/At, bookedOptionId, bookedEventId, declinedBy/At, declineNote }
 *
 * Browser global window.OOT_GIG_OFFER; also a CommonJS module (tests). The screens are js/oot-gig-offer-ui.js.
 */
(function (root, factory) {
  var api = factory(typeof module === 'object' && module.exports ? require('./oot-asks.js') : root.OOT_ASKS);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_GIG_OFFER = api;
})(typeof self !== 'undefined' ? self : this, function (ASKS) {
  'use strict';

  var POLICY = ASKS.POLICY.gigOffer;
  var ANSWERS = ['in', 'maybe', 'out'];
  var LABEL = { 'in': 'In', maybe: 'Maybe', out: 'Out' };
  var MAX_DATES = 3;
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  var WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var HISTORY_MAX = 20;
  var SWEEP_EVERY_MS = 30 * 60 * 1000;

  function str(v) { return v == null ? '' : String(v); }
  function clip(s, n) { s = str(s).trim(); return s.length > n ? s.slice(0, n) : s; }
  function offerError(code, message, cause) { var e = new Error(message || code); e.code = code; if (cause) e.cause = cause; return e; }

  // ── Labels ──────────────────────────────────────────────────────────────
  function prettyDate(d) {
    if (!DATE_RE.test(str(d))) return str(d);
    var dt = new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))));
    return WEEKDAYS[dt.getUTCDay()] + ', ' + MONTHS[dt.getUTCMonth()] + ' ' + dt.getUTCDate();
  }
  function todayKey(now) {
    var d = new Date(now == null ? Date.now() : now);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  /** "Elks Lodge" or the title; never empty. */
  function placeOf(o) { return str(o && (o.venue || o.title)).trim() || 'Gig offer'; }
  /** "Fri, Jan 15" or "Fri, Jan 15 or Sat, Jan 16". */
  function datesText(o) { return ((o && o.options) || []).map(function (x) { return prettyDate(x.date); }).join(' or '); }
  /** "Set 8:00 PM · load-in 6:30 PM" (what's known). */
  function timesText(o) {
    var t = [];
    if (o && o.settime) t.push('Set ' + o.settime);
    if (o && o.loadin) t.push('load-in ' + o.loadin);
    if (o && o.sc) t.push('sound check ' + o.sc);
    return t.join(' · ');
  }
  /** "Elks Lodge · Fri, Jan 15 · Set 8:00 PM" — the one line every screen and reminder uses. */
  function headline(o) { return [placeOf(o), datesText(o), timesText(o)].filter(Boolean).join(' · '); }

  // ── Building an offer ───────────────────────────────────────────────────
  function cleanDates(list) {
    var seen = {}, out = [];
    (list || []).forEach(function (d) {
      d = str(d && typeof d === 'object' ? d.date : d).trim();
      if (!d) return;
      if (!DATE_RE.test(d)) throw offerError('invalid-date', 'Pick a date for every option');
      if (seen[d]) throw offerError('duplicate-date', 'Two options are the same date');
      seen[d] = true; out.push(d);
    });
    if (!out.length) throw offerError('no-dates', 'Pick the date the venue offered');
    if (out.length > MAX_DATES) throw offerError('too-many-dates', 'Offer at most ' + MAX_DATES + ' dates');
    return out.sort();
  }
  /**
   * input: { by, now, id, title, venue, street, city, loadin, sc, settime, notes, dates:[…], answerBy, expectedResponderIds }
   * The leader who sends it is In on every date (as the person who proposes a rehearsal says Yes to its dates).
   */
  function newOffer(input) {
    input = input || {};
    var by = str(input.by), now = Number(input.now || Date.now());
    if (!by) throw offerError('no-member', 'Sign in to send a gig offer');
    var dates = cleanDates(input.dates || (input.date ? [input.date] : []));
    var answerBy = str(input.answerBy).trim();
    if (answerBy && !DATE_RE.test(answerBy)) throw offerError('invalid-date', 'The "answer by" day isn\u2019t a date');
    if (answerBy && answerBy > dates[dates.length - 1]) throw offerError('answer-by-late', 'Ask for answers before the gig date');
    var venue = clip(input.venue, 120);
    if (!venue && !clip(input.title, 120)) throw offerError('no-venue', 'Add the venue');
    var options = dates.map(function (d, i) { return { id: 'o' + (i + 1), date: d }; });
    var expected = (input.expectedResponderIds || []).map(str).filter(Boolean);
    if (expected.indexOf(by) < 0) expected.unshift(by);
    var mine = {};
    options.forEach(function (o) { mine[o.id] = 'in'; });
    var answers = {}; answers[by] = mine;
    var answeredAt = {}; answeredAt[by] = now;
    return {
      id: str(input.id),
      title: clip(input.title, 120) || venue,
      venue: venue,
      street: clip(input.street, 120),
      city: clip(input.city, 60),
      loadin: clip(input.loadin, 12),
      sc: clip(input.sc, 12),
      settime: clip(input.settime, 12),
      notes: clip(input.notes, 1000),
      options: options,
      dates: dates,
      answerBy: answerBy,
      date: dates[dates.length - 1],
      answers: answers,
      answeredAt: answeredAt,
      expectedResponderIds: expected.slice(0, 50),
      status: 'open',
      createdBy: by,
      createdAt: now,
      reminderState: {}
    };
  }

  // ── Answers ─────────────────────────────────────────────────────────────
  function optionIds(o) { return ((o && o.options) || []).map(function (x) { return str(x.id); }); }
  /** A member's answers for the offer's dates: { optionId: 'in'|'maybe'|'out' }. */
  function answersFor(o, memberId) {
    var mine = ((o && o.answers) || {})[str(memberId)] || {};
    var out = {};
    optionIds(o).forEach(function (oid) { if (ANSWERS.indexOf(mine[oid]) >= 0) out[oid] = mine[oid]; });
    return out;
  }
  function hasAnswered(o, memberId) {
    var ids = optionIds(o); if (!ids.length) return false;
    var a = answersFor(o, memberId);
    return ids.every(function (oid) { return !!a[oid]; });
  }
  /** Who can answer: active roster profiles that aren't guests (or sample mates without an account). */
  function voterIds(roster) {
    return (roster || []).filter(function (m) {
      return m && (m.status == null || m.status === 'active') && m.role !== 'guest' && m.sample !== true;
    }).map(function (m) { return str(m.id); });
  }
  function expectedIds(o, voters) {
    if (Array.isArray(voters)) return voters.map(str);
    return ((o && o.expectedResponderIds) || []).map(str);
  }
  function owedIds(o, voters) { return ASKS.owed(expectedIds(o, voters), function (id) { return hasAnswered(o, id); }); }

  /** The answer one person gives when every date gets the same one (Home's In · Maybe · Out). */
  function allAnswers(o, value) {
    if (ANSWERS.indexOf(value) < 0) throw offerError('invalid-answer', 'Answer In, Maybe or Out');
    var a = {}; optionIds(o).forEach(function (oid) { a[oid] = value; }); return a;
  }
  /** The update for one member's answer. answers covers every date. Whole maps: only this member's key differs. */
  function answerPatch(o, memberId, answers, now, voters) {
    var mid = str(memberId);
    if (!o || o.status !== 'open') throw offerError('closed', o && o.status === 'declined' ? 'This gig offer was declined' : 'This gig offer is closed');
    if (allDatesPassed(o, now)) throw offerError('expired', 'Every date of this offer has passed');
    if (Array.isArray(voters) && voters.map(str).indexOf(mid) < 0) throw offerError('cannot-answer', 'Guests don\u2019t answer gig offers');
    var clean = {};
    optionIds(o).forEach(function (oid) {
      var v = answers && answers[oid];
      if (ANSWERS.indexOf(v) < 0) throw offerError('incomplete', 'Answer every date');
      clean[oid] = v;
    });
    var all = Object.assign({}, o.answers || {}); all[mid] = clean;
    var at = Object.assign({}, o.answeredAt || {}); at[mid] = Number(now || Date.now());
    return { patch: { answers: all, answeredAt: at }, changed: hasAnswered(o, mid) };
  }

  /**
   * Everything the leader's view shows. roster: [{id, role, status}].
   * { expected, answered, owed, countText, options:[{ id, date, label, in:[], maybe:[], out:[], none:[] }], best }
   */
  function summarize(o, roster) {
    var expected = expectedIds(o, Array.isArray(roster) ? voterIds(roster) : undefined);
    var answered = expected.filter(function (id) { return hasAnswered(o, id); });
    var owed = expected.filter(function (id) { return !hasAnswered(o, id); });
    var options = ((o && o.options) || []).map(function (x) {
      var row = { id: str(x.id), date: x.date, label: prettyDate(x.date), 'in': [], maybe: [], out: [], none: [] };
      expected.forEach(function (mid) { var a = answersFor(o, mid)[row.id]; (a ? row[a] : row.none).push(mid); });
      return row;
    });
    // The date most people are In for (ties: fewest Out, then the earliest).
    var best = options.slice().sort(function (a, b) { return (b['in'].length - a['in'].length) || (a.out.length - b.out.length) || (a.date < b.date ? -1 : 1); })[0] || null;
    return { expected: expected, answered: answered, owed: owed, options: options, best: best ? best.id : '',
      countText: answered.length + ' of ' + expected.length + ' answered' };
  }

  // ── Status and reminders ────────────────────────────────────────────────
  function isOpen(o) { return !!o && o.status === 'open'; }
  function allDatesPassed(o, now) { return !!(o && o.date && str(o.date) < todayKey(now)); }
  function answerByPassed(o, now) { return !!(o && o.answerBy && str(o.answerBy) < todayKey(now)); }
  /** Still asking the band: open and a date still ahead. */
  function isLive(o, now) { return isOpen(o) && !allDatesPassed(o, now); }
  /** 'open' | 'expired' | 'booked' | 'declined'. */
  function displayStatus(o, now) { if (!o) return ''; if (isOpen(o) && allDatesPassed(o, now)) return 'expired'; return str(o.status); }
  /** Why automatic reminders aren't running, or '' while they are. */
  function reminderStopReason(o, voters, now) {
    if (!o) return '';
    if (o.status !== 'open') return o.status;
    if (allDatesPassed(o, now)) return 'dates-passed';
    if (answerByPassed(o, now)) return 'answer-by-passed';
    if (!owedIds(o, voters).length) return 'everyone-answered';
    return '';
  }
  function reminderDue(o, memberId, now, voters) {
    if (reminderStopReason(o, voters, now)) return null;
    if (owedIds(o, voters).indexOf(str(memberId)) < 0) return null;
    return ASKS.reminderDue(POLICY, o, memberId, now);
  }
  /** [{memberId, dueAt}] for the next automatic reminders (none once two have gone in this round). */
  function nextReminders(o, voters, now) {
    if (reminderStopReason(o, voters, now)) return [];
    var base = ASKS.cycleBase(o);
    return owedIds(o, voters).map(function (mid) { return { memberId: mid, dueAt: ASKS.nextDue(POLICY, base, ((o.reminderState || {})[mid])) }; })
      .filter(function (r) { return r.dueAt; }).sort(function (a, b) { return a.dueAt - b.dueAt; });
  }
  function reminderMessage(o, n, now) {
    var msg = headline(o) + (o && o.answerBy && !answerByPassed(o, now === undefined ? Date.now() : now) ? ' · answer by ' + prettyDate(o.answerBy) : '');
    if (n > 1) msg += ' · Reminder #' + n;
    return { title: 'Gig offer: are you in?', message: msg };
  }
  /**
   * One reminder, planned inside a transaction (pure). opts: { mode:'auto'|'manual', actionId, now, by, voters, outboxExists, note }.
   * Returns { send:false, reason } or { send:true, reminderNumber, notificationId, reminderState, outbox }.
   */
  function planReminder(fresh, memberId, opts) {
    opts = opts || {};
    var mid = str(memberId), now = Number(opts.now || Date.now());
    if (!fresh) return { send: false, reason: 'missing' };
    if (fresh.status !== 'open') return { send: false, reason: 'closed' };
    if (allDatesPassed(fresh, now)) return { send: false, reason: 'dates-passed' };
    if (mid === str(opts.by)) return { send: false, reason: 'self' };
    if (expectedIds(fresh, opts.voters).indexOf(mid) < 0) return { send: false, reason: 'cannot-answer' };
    if (hasAnswered(fresh, mid)) return { send: false, reason: 'already-answered' };
    var manual = opts.mode === 'manual';
    var prior = Object.assign({}, (fresh.reminderState || {})[mid] || {});
    var n;
    if (manual) {
      if (opts.actionId && prior.lastActionId === opts.actionId) return { send: false, reason: 'duplicate' };
      n = Number(prior.count || 0) + 1;
    } else {
      var due = reminderDue(fresh, mid, now, opts.voters);
      if (!due) return { send: false, reason: answerByPassed(fresh, now) ? 'answer-by-passed' : 'not-due' };
      n = due.reminderNumber;
    }
    var nid = ASKS.reminderId(POLICY, fresh.id, mid, n, manual ? opts.actionId : '');
    if (opts.outboxExists) return { send: false, reason: 'duplicate' };
    var note = manual ? clip(opts.note, 200) : '';
    var msg = reminderMessage(fresh, n, now);
    var outbox = { to: mid, offerId: str(fresh.id), reminderNumber: n, mode: manual ? 'manual' : 'auto', title: msg.title, message: msg.message,
      createdBy: str(opts.by), createdAt: now, push: 'disabled' };
    if (note) outbox.note = note;
    return { send: true, reminderNumber: n, notificationId: nid, outbox: outbox,
      reminderState: ASKS.nextState(POLICY, prior, { reminderNumber: n, now: now, by: opts.by, mode: manual ? 'manual' : 'auto', notificationId: nid, note: note, actionId: opts.actionId }, HISTORY_MAX) };
  }

  /** What the band is told when the leader declines: brief and polite. */
  function declineText(o) {
    return { title: 'Gig offer passed: ' + placeOf(o), message: datesText(o) + ' isn\u2019t happening. Thanks for answering.' };
  }
  /** Bandmates (not the sender, not `me`) who have answered every date. */
  function answeredOthers(o, voters, me) {
    var by = str(o && o.createdBy), m = str(me);
    return expectedIds(o, voters).filter(function (id) { return id !== by && id !== m && hasAnswered(o, id); });
  }
  /**
   * The Delete question (GIG-OFFER-DELETE): { title, message, okLabel, cancelLabel }. An open offer says how many
   * bandmates answered; a booked one says its gig stays on the Calendar.
   */
  function deleteText(o, voters, now, me) {
    var lines = [headline(o), '', 'It disappears for everyone in the band, with its answers. This can\u2019t be undone.'];
    var shown = displayStatus(o, now);
    if (shown === 'open') {
      var n = answeredOthers(o, voters, me).length;
      if (n) lines.push('', (n === 1 ? '1 bandmate has' : n + ' bandmates have') + ' answered it.');
    }
    if (o && o.status === 'booked') {
      var opt = ((o.options || []).filter(function (x) { return str(x.id) === str(o.bookedOptionId); })[0] || {});
      lines.push('', 'The gig' + (opt.date ? ' on ' + prettyDate(opt.date) : '') + ' stays on the Calendar. Only this offer is deleted.');
    }
    return { title: 'Delete this gig offer?', message: lines.join('\n'), okLabel: 'Delete', cancelLabel: 'Keep it' };
  }
  /** A prefill for the New gig form (js/oot-assist.js gigPrefill keys) from an offer and one of its dates. */
  function gigPrefill(o, optionId, terms) {
    var opt = ((o && o.options) || []).filter(function (x) { return str(x.id) === str(optionId); })[0] || ((o && o.options) || [])[0] || {};
    var p = { date: opt.date, title: o.title || o.venue, venue: o.venue, street: o.street, city: o.city, loadin: o.loadin, sc: o.sc, settime: o.settime, notes: o.notes, booking: 'confirmed' };
    if (terms && typeof terms === 'object') p.terms = terms;
    Object.keys(p).forEach(function (k) { if (p[k] == null || p[k] === '') delete p[k]; });
    return p;
  }

  // ── Band store ──────────────────────────────────────────────────────────
  /**
   * opts: { getSession() → Promise<{db, bandId, memberId, role}>, FieldValue, now() }.
   * Listens to the band's offers (owners, admins, members; a guest gets none) and to my offer reminders.
   */
  function createStore(opts) {
    opts = opts || {};
    var now = typeof opts.now === 'function' ? opts.now : function () { return Date.now(); };
    var FieldValue = opts.FieldValue;
    var session = null, disposed = false, listeners = [], unsubs = [];
    var offers = null, myReminders = [], state = 'loading', lastError = null, P = '';

    function notify() { if (!disposed) listeners.slice().forEach(function (fn) { try { fn(); } catch (e) {} }); }
    function db() { return session.db; }
    function requireId(id) { id = str(id); if (!/^[A-Za-z0-9._-]{1,120}$/.test(id)) throw offerError('invalid-id', 'Invalid offer id'); return id; }
    function role() { return session ? session.role : null; }
    function me() { return session ? str(session.memberId) : ''; }
    function isLeader() { return role() === 'owner' || role() === 'admin'; }
    /** GIG-OFFER-ANY-MEMBER: owners, admins and musicians send offers (a guest never). */
    function canSend() { return isLeader() || role() === 'member'; }
    /** GIG-OFFER-DELETE-SENDER: owners and admins, or whoever sent the offer (a guest never). */
    function canDelete(o) { return isLeader() || (!!o && !!me() && role() !== 'guest' && str(o.createdBy) === me()); }
    function activity(tx, action, target, summary) {
      var ref = db().collection(P + '/activityLog').doc();
      var data = { who: session.memberId, action: action, target: str(target), summary: clip(summary, 280), ts: FieldValue.serverTimestamp() };
      if (tx) { tx.set(ref, data); return null; }
      return ref.set(data);
    }
    function fresh(tx, ref) {
      return tx.get(ref).then(function (snap) {
        if (!snap.exists) throw offerError('missing', 'This gig offer no longer exists');
        return Object.assign({}, snap.data() || {}, { id: snap.id });
      });
    }

    var ready = Promise.resolve().then(function () {
      if (typeof opts.getSession !== 'function') throw offerError('no-session', 'Band session is not available');
      return opts.getSession();
    }).then(function (s) {
      if (disposed) return null;
      if (!s || !s.db || !s.bandId) throw offerError('no-session', 'Band session is not available');
      session = s; P = 'bands/' + s.bandId;
      if (s.role === 'guest') { offers = []; state = 'denied'; notify(); return s; }
      unsubs.push(s.db.collection(P + '/gigOffers').orderBy('createdAt', 'desc').onSnapshot(function (qs) {
        if (disposed) return;
        var rows = []; qs.forEach(function (d) { rows.push(Object.assign({}, d.data() || {}, { id: d.id })); });
        offers = rows; state = 'ready'; lastError = null; notify();
      }, function (err) { if (disposed) return; lastError = err; state = (err && err.code === 'permission-denied') ? 'denied' : 'error'; notify(); }));
      unsubs.push(s.db.collection(P + '/reminders').where('to', '==', s.memberId).onSnapshot(function (qs) {
        if (disposed) return;
        var rows = []; qs.forEach(function (d) { var x = d.data() || {}; if (x.offerId) rows.push(Object.assign({}, x, { id: d.id })); });
        rows.sort(function (a, b) { return Number(a.createdAt || 0) - Number(b.createdAt || 0); });
        myReminders = rows; notify();
      }, function () {}));
      return s;
    });
    ready.catch(function (err) { lastError = err; state = 'error'; notify(); });

    function inTx(fn) { return ready.then(function () { if (!session || disposed) throw offerError('no-session', 'Gig offers are not ready yet'); return db().runTransaction(fn); }); }
    function find(id) { return (offers || []).filter(function (o) { return str(o.id) === str(id); })[0] || null; }

    var api = {
      ready: ready,
      status: function () { return state; },
      error: function () { return lastError; },
      me: me, role: role, isLeader: isLeader, canSend: canSend, canDelete: canDelete,
      bandId: function () { return session ? session.bandId : ''; },
      list: function () { return (offers || []).slice(); },
      get: find,
      reminders: function () { return myReminders.slice(); },
      listen: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (x) { return x !== fn; }); }; },

      /** fields: newOffer input; voters: the band's current voterIds; terms: the offered fee (leaders only; a musician's
       *  is never written) or null. Any bandmate but a guest (GIG-OFFER-ANY-MEMBER). */
      create: function (fields, voters, terms) {
        return ready.then(function () {
          if (!canSend()) throw offerError('permission-denied', 'Only bandmates can send gig offers (a guest can\u2019t).');
          if (!isLeader()) terms = null;
          var id = 'gof' + String(now()) + Math.random().toString(36).slice(2, 6);
          var doc = newOffer(Object.assign({}, fields, { id: id, by: me(), now: now(), expectedResponderIds: voters }));
          var b = db().batch();
          b.set(db().doc(P + '/gigOffers/' + id), doc);
          if (terms && typeof terms === 'object') b.set(db().doc(P + '/gigOfferPrivate/' + id), { terms: terms });
          b.set(db().collection(P + '/activityLog').doc(), { who: me(), action: 'offer.create', target: id,
            summary: clip('sent a gig offer: ' + headline(doc), 280), ts: FieldValue.serverTimestamp() });
          return b.commit().then(function () { return id; });
        });
      },

      /** answers: { optionId: 'in'|'maybe'|'out' } for every date, or 'in' | 'maybe' | 'out' for all of them. */
      answer: function (id, answers, voters) {
        return inTx(function (tx) {
          var ref = db().doc(P + '/gigOffers/' + requireId(id));
          return fresh(tx, ref).then(function (o) {
            var a = typeof answers === 'string' ? allAnswers(o, answers) : answers;
            var v = answerPatch(o, me(), a, now(), voters);
            tx.update(ref, v.patch);
            activity(tx, 'offer.answer', o.id, (v.changed ? 'changed their answer on ' : 'answered ') + placeOf(o) + ': ' +
              o.options.map(function (x) { return prettyDate(x.date) + ' ' + LABEL[a[x.id]]; }).join(', '));
            return { changed: v.changed, answers: a };
          });
        });
      },

      /** Leaders: the offered fee, or null. */
      readTerms: function (id) {
        return ready.then(function () {
          if (!isLeader()) return null;
          var ref = db().doc(P + '/gigOfferPrivate/' + requireId(id));
          return db().runTransaction(function (tx) { return tx.get(ref); }).then(function (s) { return s.exists ? ((s.data() || {}).terms || null) : null; }, function () { return null; });
        });
      },

      /** After the New gig form saved event `eventId` on one of the offer's dates: the offer is booked (once). */
      book: function (id, eventId, date) {
        return inTx(function (tx) {
          var ref = db().doc(P + '/gigOffers/' + requireId(id));
          return fresh(tx, ref).then(function (o) {
            if (o.status === 'booked') return { already: true, eventId: o.bookedEventId };
            if (o.status !== 'open') throw offerError('closed', 'This gig offer was declined');
            if (!isLeader()) throw offerError('permission-denied', 'Only the bandleader (owner or admin) can book gigs.');
            var opt = (o.options || []).filter(function (x) { return x.date === date; })[0];
            if (!opt) throw offerError('dates-changed', 'That date isn\u2019t on the offer');
            tx.update(ref, { status: 'booked', bookedBy: me(), bookedAt: now(), bookedOptionId: str(opt.id), bookedEventId: str(eventId) });
            activity(tx, 'offer.book', o.id, 'booked ' + placeOf(o) + ' for ' + prettyDate(date) + ' from the gig offer');
            return { already: false, eventId: str(eventId) };
          });
        });
      },

      /** Leaders: say no to the venue; every bandmate's phone shows that the offer passed. */
      decline: function (id, note) {
        return inTx(function (tx) {
          var ref = db().doc(P + '/gigOffers/' + requireId(id));
          return fresh(tx, ref).then(function (o) {
            if (o.status === 'declined') return { already: true };
            if (o.status !== 'open') throw offerError('closed', 'This gig offer is already booked');
            if (!isLeader()) throw offerError('permission-denied', 'Only the bandleader (owner or admin) can decline a gig offer.');
            var patch = { status: 'declined', declinedBy: me(), declinedAt: now() };
            var n = clip(note, 200); if (n) patch.declineNote = n;
            tx.update(ref, patch);
            activity(tx, 'offer.decline', o.id, 'declined the gig offer ' + headline(o));
            return { already: false };
          });
        });
      },

      /**
       * Leaders or its sender: delete the offer for everyone (GIG-OFFER-DELETE): the offer (its answers are on it), its fee record and
       * an activity line, in one transaction. A booked offer's gig is not touched. Resolves { already, answered }.
       */
      remove: function (id, voters) {
        return inTx(function (tx) {
          var oid = requireId(id);
          var ref = db().doc(P + '/gigOffers/' + oid);
          return tx.get(ref).then(function (snap) {
            if (!snap.exists) return { already: true, answered: 0 };
            var o = Object.assign({}, snap.data() || {}, { id: snap.id });
            if (!canDelete(o)) throw offerError('permission-denied', 'Only the person who sent this gig offer, or the bandleader (owner or admin), can delete it.');
            tx.delete(ref);
            tx.delete(db().doc(P + '/gigOfferPrivate/' + oid));
            activity(tx, 'offer.delete', o.id, 'deleted the gig offer ' + headline(o));
            return { already: false, answered: answeredOthers(o, voters, me()).length };
          });
        });
      },

      /** Reminders, each re-checked in its own transaction. opts: { mode, actionId, voters, names, note }. */
      remind: function (id, memberIds, o2) {
        o2 = o2 || {};
        var results = [];
        var chain = ready.then(function () { if (!session) throw offerError('no-session', 'Gig offers are not ready yet'); });
        (memberIds || []).forEach(function (mid) {
          chain = chain.then(function () {
            var ref = db().doc(P + '/gigOffers/' + requireId(id));
            var base = { mode: o2.mode, actionId: o2.actionId, by: me(), voters: o2.voters, note: o2.note };
            return db().runTransaction(function (tx) {
              return fresh(tx, ref).then(function (o) {
                var pre = planReminder(o, mid, Object.assign({ now: now() }, base));
                if (!pre.send) return pre;
                var outRef = db().doc(P + '/reminders/' + pre.notificationId);
                return tx.get(outRef).then(function (snap) {
                  var plan = planReminder(o, mid, Object.assign({ now: now(), outboxExists: snap.exists }, base));
                  if (!plan.send) return plan;
                  var rs = Object.assign({}, o.reminderState || {}); rs[str(mid)] = plan.reminderState;
                  tx.update(ref, { reminderState: rs });
                  tx.set(outRef, plan.outbox);
                  return plan;
                });
              });
            }).then(function (r) { results.push({ memberId: str(mid), sent: !!r.send, reason: r.send ? 'sent' : r.reason, notificationId: r.notificationId || '' }); },
              function (err) { results.push({ memberId: str(mid), sent: false, reason: (err && (err.code || (err.cause && err.cause.code))) || 'failed' }); });
          });
        });
        return chain.then(function () {
          var sent = results.filter(function (r) { return r.sent; }).map(function (r) { return r.memberId; });
          if (!sent.length) return results;
          var names = o2.names || {}, o = find(id) || {};
          return activity(null, o2.mode === 'manual' ? 'offer.remind' : 'offer.autoremind', id,
            (o2.mode === 'manual' ? 'reminded ' : 'automatic reminder to ') + sent.map(function (m) { return names[m] || m; }).join(', ') + ' about the gig offer ' + placeOf(o))
            .then(function () { return results; }, function () { return results; });
        });
      },

      /** Automatic reminders due now on every open offer (any bandmate's phone runs this, as for rehearsals). */
      sweep: function (voters, names) {
        var t = now(), jobs = [];
        (offers || []).forEach(function (o) {
          var due = owedIds(o, voters).filter(function (mid) { return mid !== me() && reminderDue(o, mid, t, voters); });
          if (due.length) jobs.push({ id: o.id, members: due });
        });
        var all = [], chain = Promise.resolve();
        jobs.forEach(function (j) {
          chain = chain.then(function () { return api.remind(j.id, j.members, { mode: 'auto', voters: voters, names: names }); })
            .then(function (r) { all.push({ id: j.id, results: r }); });
        });
        return chain.then(function () { return all; });
      },

      dispose: function () {
        disposed = true; listeners = [];
        unsubs.forEach(function (u) { try { u(); } catch (e) {} });
        unsubs = []; offers = []; myReminders = [];
      }
    };
    return api;
  }

  return {
    POLICY: POLICY, ANSWERS: ANSWERS, LABEL: LABEL, MAX_DATES: MAX_DATES, SWEEP_EVERY_MS: SWEEP_EVERY_MS,
    prettyDate: prettyDate, todayKey: todayKey, placeOf: placeOf, datesText: datesText, timesText: timesText, headline: headline,
    newOffer: newOffer, answersFor: answersFor, hasAnswered: hasAnswered, voterIds: voterIds, owedIds: owedIds,
    allAnswers: allAnswers, answerPatch: answerPatch, summarize: summarize,
    isOpen: isOpen, isLive: isLive, allDatesPassed: allDatesPassed, answerByPassed: answerByPassed, displayStatus: displayStatus,
    reminderStopReason: reminderStopReason, reminderDue: reminderDue, nextReminders: nextReminders, reminderMessage: reminderMessage,
    planReminder: planReminder, declineText: declineText, answeredOthers: answeredOthers, deleteText: deleteText, gigPrefill: gigPrefill,
    createStore: createStore
  };
});
