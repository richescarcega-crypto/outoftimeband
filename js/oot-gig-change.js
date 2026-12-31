/**
 * OOT_GIG_CHANGE — a material gig change made once, sent to chosen musicians, and acknowledged.
 *
 * Records (private bands):
 *   bands/{b}/gigChanges/{changeId}   written once: what changed (from → to), who it went to,
 *                                     who made it, which earlier change it replaces.
 *   bands/{b}/gigNotices/{changeId}__{memberId}
 *                                     one per recipient: readAt (opened the notice),
 *                                     ackAt (tapped Got it), remindedAt/reminders,
 *                                     supersededBy (a newer change replaced it).
 *   bands/{b}/gigdetails/{gigId}      updated in the same transaction (lastChange).
 *
 * Unread / Read / Acknowledged are different: opening sets readAt, Got it sets ackAt.
 * An acknowledgment belongs to one change; a newer change needs a new one.
 * Pure functions here; the transaction is in apply()/cancel() (Firestore compat API).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_GIG_CHANGE = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // audience: who the value is for. 'band' = musicians only (never printed),
  // 'public' = printed on flyers and posts, 'leader' = owners/admins only (never notified).
  var FIELDS = {
    date:       { label: 'Date',             audience: 'public' },
    loadin:     { label: 'Load-in',          audience: 'band' },
    sc:         { label: 'Sound check',      audience: 'band' },
    settime:    { label: 'Show time',        audience: 'public' },
    venue:      { label: 'Venue',            audience: 'public' },
    street:     { label: 'Street address',   audience: 'public' },
    city:       { label: 'City',             audience: 'public' },
    dayContact: { label: 'Day-of contact',   audience: 'band' }
  };
  var ORDER = ['date', 'loadin', 'sc', 'settime', 'venue', 'street', 'city', 'dayContact'];

  function str(v) { return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
  function newId(now) { return 'chg-' + (now || Date.now()).toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function noticeId(changeId, memberId) { return changeId + '__' + memberId; }

  /** [{field, label, audience, from, to}] for fields whose value changed. */
  function diff(before, after) {
    before = before || {}; after = after || {};
    var out = [];
    ORDER.forEach(function (f) {
      if (!(f in after)) return;
      var a = str(before[f]), b = str(after[f]);
      if (a !== b) out.push({ field: f, label: FIELDS[f].label, audience: FIELDS[f].audience, from: a, to: b });
    });
    return out;
  }
  function line(c) {
    if (c.kind === 'cancel') return 'Gig canceled';
    if (!c.from) return c.label + ': ' + c.to;
    if (!c.to) return c.label + ' removed (was ' + c.from + ')';
    return c.label + ': ' + c.from + ' → ' + c.to;
  }
  function headline(changes) {
    if (!changes || !changes.length) return '';
    if (changes[0].kind === 'cancel') return 'Gig canceled';
    if (changes.length === 1) {
      var c = changes[0];
      return c.label + (c.from && c.to ? ' changed: ' + c.from + ' → ' + c.to : (c.to ? ': ' + c.to : ' removed'));
    }
    return changes.length + ' changes: ' + changes.map(function (c) { return c.label.toLowerCase(); }).join(', ');
  }
  /** NOTICE-ONCE (chat lesson review, Dec 24): the lines to show under a notice's headline, without the one the headline
   *  already says ("Load-in changed: 6:00 PM → 5:30 PM" was followed by "Load-in: 6:00 PM → 5:30 PM"). */
  function bodyLines(title, lines) {
    var said = str(title).replace(/ changed: /, ': ');
    return (lines || []).filter(function (l) { return str(l) !== said; });
  }
  function touchesPublic(changes) { return (changes || []).some(function (c) { return c.audience === 'public' || c.kind === 'cancel'; }); }

  /** Who should hear about it by default: active members and admins (not guests, not me). */
  function defaultRecipients(roster, me) {
    return (roster || []).filter(function (m) { return String(m.id) !== String(me) && m.role !== 'guest' && (m.status || 'active') === 'active' && m.sample !== true; }).map(function (m) { return String(m.id); });
  }

  /** Who a new change on a gig starts from: { at, recipients }: the people its last change went to (at: when), and everyone
   *  a later setlist went to. A setlist adds people, never drops them. null when the gig has had no change. */
  function toldSoFar(notices) {
    var last = null, out = [];
    (notices || []).forEach(function (n) { if (n.kind === 'change' && (!last || Number(n.at) > Number(last.at))) last = n; });
    if (!last) return null;
    [last].concat(notices.filter(function (n) { return n.kind === 'setlist' && Number(n.at) > Number(last.at); })).forEach(function (n) {
      (n.recipients || []).forEach(function (id) { if (out.indexOf(String(id)) < 0) out.push(String(id)); });
    });
    return { at: Number(last.at || 0), recipients: out };
  }
  /**
   * SUB-NOT-TOLD (Dec 31): does this person start ticked under Who needs to know? p: { id, guest }.
   * told: an earlier notice on this gig (OOT_PICKERS.recall): { recipients, joined: [ids who joined the band after it] }, or
   * null when there is none or it couldn't be read.
   *  - copy (Change the gig): the gig's toldSoFar, and anyone who joined since. With none, or none
   *    read, everyone, subs too: a notice too many costs less than a sub who never hears.
   *  - otherwise (Edit gig, Publish): every bandmate; a sub (guest) only when the gig's latest notice went to them.
   */
  function startsTicked(p, told, copy) {
    var has = function (list) { return (list || []).map(String).indexOf(String(p.id)) >= 0; };
    if (copy) return !told || has(told.recipients) || has(told.joined);
    return !p.guest || (!!told && has(told.recipients));
  }

  /** The records for a change. opts: {changeId, gigId, gig:{title,date}, changes, recipients, note, by, now, supersedes, sourceMessageId, kind} */
  function build(opts) {
    var now = opts.now || Date.now();
    var changeId = opts.changeId || newId(now);
    var kind = opts.kind === 'cancel' ? 'cancel' : (opts.kind === 'setlist' ? 'setlist' : 'change');
    var changes = (opts.changes || []).map(function (c) { return { field: c.field, label: c.label, audience: c.audience, from: c.from, to: c.to }; });
    if (kind === 'cancel') changes = [{ field: 'status', label: 'Gig', audience: 'public', from: 'on', to: 'canceled', kind: 'cancel' }];
    var recipients = (opts.recipients || []).map(String).filter(function (id, i, a) { return id && a.indexOf(id) === i && id !== String(opts.by); });
    var gig = opts.gig || {};
    // A cancellation reads "<Name> is canceled" (Rich, Dec 9; it was "Canceled: <Name>").
    var title = opts.title ? str(opts.title) : (kind === 'cancel' ? str(gig.title || (opts.eventType === 'rehearsal' ? 'Rehearsal' : 'Gig')) + ' is canceled' : headline(changes));
    var change = {
      changeId: changeId, gigId: String(opts.gigId), kind: kind, changes: changes, recipients: recipients,
      note: str(opts.note).slice(0, 500), by: String(opts.by), at: now, supersedes: opts.supersedes || null,
      sourceMessageId: opts.sourceMessageId || null, gigTitle: str(gig.title), gigDate: str(gig.date)
    };
    // A rehearsal canceled through the same records (js/oot-event-cancel.js) says so, for its notice's wording and link.
    if (opts.eventType === 'rehearsal') change.eventType = 'rehearsal';
    var notices = recipients.map(function (mid) {
      var n = { id: noticeId(changeId, mid), doc: {
        changeId: changeId, gigId: String(opts.gigId), to: mid, by: String(opts.by), at: now, kind: kind,
        title: title, lines: opts.lines ? opts.lines.map(str) : changes.map(line), note: change.note, byName: str(opts.byName), gigTitle: change.gigTitle, gigDate: change.gigDate,
        readAt: null, ackAt: null, remindedAt: null, reminders: 0, supersededBy: null
      } };
      if (change.eventType) n.doc.eventType = change.eventType;
      return n;
    });
    return { changeId: changeId, change: change, notices: notices };
  }

  /** 'acknowledged' | 'read' | 'waiting' | 'superseded' */
  function state(n) {
    if (!n) return 'waiting';
    if (n.supersededBy) return 'superseded';
    if (n.ackAt) return 'acknowledged';
    if (n.readAt) return 'read';
    return 'waiting';
  }
  /** For one change: { acknowledged:[ids], read:[ids], waiting:[ids] } (read = opened, not yet Got it). */
  function tally(notices, changeId) {
    var t = { acknowledged: [], read: [], waiting: [] };
    (notices || []).forEach(function (n) {
      if (changeId && n.changeId !== changeId) return;
      var s = state(n);
      if (s === 'superseded') return;
      t[s === 'acknowledged' ? 'acknowledged' : s === 'read' ? 'read' : 'waiting'].push(n.to);
    });
    return t;
  }
  /** Still need a follow-up: not acknowledged and not replaced. Read-but-not-acknowledged counts. */
  function outstanding(notices, changeId) {
    var t = tally(notices, changeId);
    return t.read.concat(t.waiting);
  }

  /** Suggests a change from a chat message: "Elks moved load-in from 5:30 to 5:00". */
  function parseChat(text) {
    var s = String(text || '');
    var field = /load[\s-]?in|call time|\bcall\b|arrive|arrival/i.test(s) ? 'loadin' : (/show\s*time|set\s*time|start time|doors|we go on|start at/i.test(s) ? 'settime' : null);
    if (!field) return null;
    var T = '(\\d{1,2}(?::\\d{2})?\\s*(?:[ap]\\.?m\\.?)?)';
    var m = s.match(new RegExp('from\\s+' + T + '\\s+to\\s+' + T, 'i'));
    var to = null, from = null;
    if (m) { from = m[1]; to = m[2]; }
    else {
      var m2 = s.match(new RegExp('(?:to|at|now|is)\\s+' + T, 'i'));
      if (m2) to = m2[1];
    }
    if (!to) return null;
    return { field: field, from: from ? normTime(from) : null, to: normTime(to) };
  }
  /** "5" / "5:00" / "5pm" → "5:00 PM" (bare hours 1–11 are PM: gigs are evenings). */
  function normTime(t) {
    var m = String(t || '').trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])?\.?m?\.?$/);
    if (!m) return str(t);
    var h = Number(m[1]), min = m[2] || '00', ap = m[3] ? (m[3] === 'a' ? 'AM' : 'PM') : (h >= 1 && h <= 11 ? 'PM' : (h === 12 ? 'PM' : 'AM'));
    if (h > 12) { ap = 'PM'; h -= 12; }
    if (h === 0) { h = 12; ap = 'AM'; }
    return h + ':' + min + ' ' + ap;
  }

  /**
   * Flyer review: what printed on the saved flyer no longer matches the gig.
   * savedText/nowText: { date, time, venue, address } (OOT_BAND_FLYER.gigText shape).
   */
  function same(a, b) { var n = function (x) { return String(x || '').toLowerCase().replace(/\s+/g, ' ').trim(); }; return n(a) === n(b); }
  function flyerReasons(savedText, nowText, canceled) {
    var out = [];
    if (canceled) out.push('The gig was canceled');
    var L = { date: 'Date', time: 'Show time', venue: 'Venue', address: 'Address' };
    ['date', 'time', 'venue', 'address'].forEach(function (k) {
      var a = str(savedText && savedText[k]), b = str(nowText && nowText[k]);
      if (!a && !b) return;
      // Capital letters and spacing alone ("PIER HALL" → "Pier Hall") are the same venue, date or address.
      if (same(a, b)) return;
      if (a !== b) out.push(L[k] + ' changed from ' + (a.replace(/^Show /, '') || '—') + ' to ' + (b.replace(/^Show /, '') || '—'));
    });
    return out;
  }

  /**
   * Make the change in one transaction (compat API). Retry-safe: the change id is fixed when
   * the sheet opens, so a retry finds it and does nothing. Concurrency: if someone else changed
   * the gig since the sheet opened (lastChange differs), nothing is written and
   * { conflict: lastChange } is returned.
   * opts: { db, bandId, gigId, expectLastChangeId, built (from build()), gigUpdate (fields for gigdetails), eventUpdate, supersedeNotices: [noticeIds] }
   */
  function apply(opts) {
    var db = opts.db, B = 'bands/' + opts.bandId;
    var built = opts.built;
    var chRef = db.doc(B + '/gigChanges/' + built.changeId);
    var gigRef = db.doc(B + '/gigdetails/' + opts.gigId);
    return db.runTransaction(function (tx) {
      return Promise.all([tx.get(chRef), tx.get(gigRef)]).then(function (r) {
        if (r[0].exists) return { already: true, changeId: built.changeId };
        var cur = r[1].exists ? (r[1].data() || {}) : {};
        var last = cur.lastChange || null;
        if (opts.guard) { var g = opts.guard(cur); if (g) return g; }
        if ((last ? last.id : null) !== (opts.expectLastChangeId || null)) return { conflict: last };
        tx.set(chRef, built.change);
        built.notices.forEach(function (n) { tx.set(db.doc(B + '/gigNotices/' + n.id), n.doc); });
        (opts.supersedeNotices || []).forEach(function (id) { tx.update(db.doc(B + '/gigNotices/' + id), { supersededBy: built.changeId }); });
        var upd = Object.assign({}, opts.gigUpdate || {}, { lastChange: { id: built.changeId, at: built.change.at, by: built.change.by, kind: built.change.kind } });
        tx.set(gigRef, upd, { merge: true });
        if (opts.eventUpdate) tx.set(db.doc(B + '/events/' + opts.gigId), opts.eventUpdate, { merge: true });
        (opts.extraSets || []).forEach(function (x) { tx.set(db.doc(B + '/' + x.path), x.data); });
        return { applied: true, changeId: built.changeId };
      });
    });
  }

  return { FIELDS: FIELDS, ORDER: ORDER, diff: diff, line: line, headline: headline, bodyLines: bodyLines, touchesPublic: touchesPublic, defaultRecipients: defaultRecipients, startsTicked: startsTicked, toldSoFar: toldSoFar,
    build: build, state: state, tally: tally, outstanding: outstanding, parseChat: parseChat, normTime: normTime, flyerReasons: flyerReasons, apply: apply, noticeId: noticeId, newId: newId };
});
