'use strict';

/**
 * Private-band rehearsal reminders (backend). NOT exported from index.js and not
 * scheduled: wiring it to the scheduler is a deploy decision (see the audit checklist).
 *
 * Reuses the r109/r114 timing policy (reminderPolicy.js), the deterministic delivery
 * ids (reminderIdempotency.js) and the live-enablement gates (liveConfig.js).
 *
 * Band layout (mirrors js/oot-rehearsal.js in the app):
 *   bands/{b}/proposals/{id}      options[], votes, responses{memberId:'answered'|'cant'},
 *                                 expectedResponderIds, date (latest option date),
 *                                 proposedAt, reopenedAt?, status, reminderState
 *   bands/{b}/members/{memberId}  roster (status 'active')
 *   bands/{b}/reminders/{id}      in-app reminder outbox; one document per reminder
 *
 * For each due reminder one transaction re-reads the proposal, re-checks that the
 * member still owes a response and the proposal is open, checks that the reminder id
 * is unused, then records reminderState and writes the outbox document. A retry or a
 * phone sweeping at the same moment finds the same id already written and skips.
 * Push is attempted only when liveConfig allows it (never in tests).
 */

const { PROPOSAL_REMINDER_FIRST_MS, PROPOSAL_REMINDER_REPEAT_MS } = require('./reminderPolicy');
const { buildDeterministicIdempotencyUuid } = require('./reminderIdempotency');
const { evaluateLiveEnablement } = require('./liveConfig');

const SENDER = 'backend-scheduler';
const POLICY_TAG = '24h-then-10h-r114';

function str(v) { return v == null ? '' : String(v); }

/** Today's date (YYYY-MM-DD) on the band's clock (tz), or the server's when the band has none stored. */
function todayKey(nowMs, tz) {
  if (validZone(tz)) {
    const p = zoneParts(Number(nowMs), tz);
    return p.y + '-' + String(p.mo).padStart(2, '0') + '-' + String(p.d).padStart(2, '0');
  }
  const d = new Date(nowMs);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function hasResponded(p, mid) {
  const r = ((p && p.responses) || {})[str(mid)];
  return r === 'answered' || r === 'cant';
}

/**
 * Members who owe a response: the band's current voters (active, not guests; see
 * loadVoters) who have not answered. Same rule as OOT_REHEARSAL.owedIds(p, voterIds).
 */
function owedIds(p, voterIds) {
  return (voterIds || []).map(str).filter((id) => !hasResponded(p, id));
}

/**
 * Same rule as OOT_ASKS.awake (REMINDER-AWAKE, Dec 24): never overnight; before 9 AM waits until 9 AM, 9 PM or later
 * until 9 AM the next day. BAND-TIMEZONE (Dec 24): on the band's own clock, bands/{b}.timeZone (an IANA name), never
 * the server's (Cloud Functions run in UTC: a California band would have been nudged at 1 AM). A band with no zone
 * stored yet (its owner or an admin hasn't opened the app since) falls back to the server's clock, as before.
 * Unit-tested for parity with OOT_ASKS.awake across zones and daylight-saving changes (rehearsal.unit.test.mjs RH5b).
 */
const AWAKE_FROM = 9, AWAKE_TO = 21;
const fmtCache = new Map();
function formatter(tz) {
  if (fmtCache.has(tz)) return fmtCache.get(tz);
  let f = null;
  try {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  } catch (e) { f = null; }
  fmtCache.set(tz, f);
  return f;
}
function validZone(tz) { return !!tz && typeof tz === 'string' && tz.length <= 64 && !!formatter(tz); }
function zoneParts(ms, tz) {
  const out = {};
  formatter(tz).formatToParts(new Date(ms)).forEach((p) => { if (p.type !== 'literal') out[p.type] = Number(p.value); });
  return { y: out.year, mo: out.month, d: out.day, h: out.hour === 24 ? 0 : out.hour, mi: out.minute, s: out.second };
}
function zoneOffset(ms, tz) {
  const p = zoneParts(ms, tz);
  return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
}
function zoneTime(y, mo, d, h, tz) {
  const guess = Date.UTC(y, mo - 1, d, h, 0, 0, 0);
  return guess - zoneOffset(guess - zoneOffset(guess, tz), tz);
}
function awake(ms, tz) {
  ms = Number(ms) || 0;
  if (!ms) return 0;
  if (validZone(tz)) {
    const p = zoneParts(ms, tz);
    if (p.h >= AWAKE_FROM && p.h < AWAKE_TO) return ms;
    return zoneTime(p.y, p.mo, p.d + (p.h >= AWAKE_TO ? 1 : 0), AWAKE_FROM, tz);
  }
  const d = new Date(ms), h = d.getHours();
  if (h >= AWAKE_FROM && h < AWAKE_TO) return ms;
  if (h >= AWAKE_TO) d.setDate(d.getDate() + 1);
  d.setHours(AWAKE_FROM, 0, 0, 0);
  return d.getTime();
}

/** Same rule as OOT_REHEARSAL.reminderDue (unit-tested for parity). tz: the band's time zone (see awake). */
function bandReminderDue(p, memberId, nowMs, rosterIds, tz) {
  const mid = str(memberId);
  if (!p || p.status !== 'open') return null;
  if (p.date && str(p.date) < todayKey(nowMs, tz)) return null;
  if (owedIds(p, rosterIds).indexOf(mid) < 0) return null;
  const base = Math.max(Number(p.proposedAt || 0), Number(p.reopenedAt || 0));
  if (!base) return null;
  const st = (p.reminderState || {})[mid] || {};
  const last = Number(st.lastSentAt || 0);
  const dueAt = awake(last >= base ? last + PROPOSAL_REMINDER_REPEAT_MS : base + PROPOSAL_REMINDER_FIRST_MS, tz);
  if (Number(nowMs) < dueAt) return null;
  return { reminderNumber: Number(st.count || 0) + 1, dueAt };
}

function sanitizeToken(v) {
  return str(v).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'x';
}
/** Same id as OOT_REHEARSAL.reminderId for automatic reminders. */
function bandReminderId(propId, memberId, reminderNumber) {
  return ['reh', sanitizeToken(propId), sanitizeToken(memberId), 'r' + (Number(reminderNumber) || 1)].join('-');
}

function bandFromPath(path) {
  const m = /^bands\/([^/]+)\/proposals\/([^/]+)$/.exec(path);
  return m ? { bandId: m[1], proposalId: m[2] } : null;
}

/** Active roster profiles that can vote (role mirrors the membership; guests can't vote). */
async function loadVoters(db, bandId) {
  const qs = await db.collection('bands/' + bandId + '/members').get();
  const ids = [];
  qs.forEach((d) => { const x = d.data() || {}; if ((!x.status || x.status === 'active') && x.role !== 'guest') ids.push(d.id); });
  return ids;
}

/** BAND-TIMEZONE: the band's IANA time zone (bands/{b}.timeZone), or '' when it has none (or one this server doesn't know). */
async function loadBandZone(db, bandId) {
  try {
    const snap = await db.doc('bands/' + bandId).get();
    const tz = snap.exists ? (snap.data() || {}).timeZone : '';
    return validZone(tz) ? String(tz) : '';
  } catch (e) { return ''; }
}

/**
 * options: { db, nowMs, env, sendPush?(outbox) }
 * Returns { mode, push, scanned, sent:[...], skipped:[...] }.
 */
async function runBandProposalReminderSweep(options) {
  options = options || {};
  const db = options.db;
  const nowMs = Number(options.nowMs || Date.now());
  const config = evaluateLiveEnablement(options.env || {});
  const pushMode = config.canSendPush && typeof options.sendPush === 'function' ? 'live' : 'disabled';
  const out = { mode: config.mode, push: pushMode, scanned: 0, sent: [], skipped: [] };
  if (!db) return Object.assign(out, { error: 'no-db' });

  const qs = await db.collectionGroup('proposals').where('status', '==', 'open').get();
  const docs = [];
  qs.forEach((d) => { const where = bandFromPath(d.ref.path); if (where) docs.push({ where, data: Object.assign({}, d.data(), { id: d.id }) }); });
  const rosters = {};
  const zones = {};

  for (const { where, data } of docs) {
    out.scanned++;
    if (!rosters[where.bandId]) rosters[where.bandId] = await loadVoters(db, where.bandId);
    const roster = rosters[where.bandId];
    if (!(where.bandId in zones)) zones[where.bandId] = await loadBandZone(db, where.bandId);
    const tz = zones[where.bandId];
    for (const mid of owedIds(data, roster)) {
      if (!bandReminderDue(data, mid, nowMs, roster, tz)) continue;
      const ref = db.doc('bands/' + where.bandId + '/proposals/' + where.proposalId);
      const result = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) return { send: false, reason: 'missing' };
        const fresh = Object.assign({}, snap.data(), { id: snap.id });
        if (fresh.status !== 'open') return { send: false, reason: fresh.status === 'canceled' ? 'canceled' : 'closed' };
        if (hasResponded(fresh, mid)) return { send: false, reason: 'already-responded' };
        // Re-read the member at send time: a guest or removed member is never nudged.
        const prof = await tx.get(db.doc('bands/' + where.bandId + '/members/' + mid));
        const pd = prof.exists ? (prof.data() || {}) : null;
        if (!pd || (pd.status && pd.status !== 'active') || pd.role === 'guest') return { send: false, reason: 'cannot-vote' };
        const due = bandReminderDue(fresh, mid, nowMs, roster, tz);
        if (!due) return { send: false, reason: 'not-due' };
        const id = bandReminderId(fresh.id, mid, due.reminderNumber);
        const outRef = db.doc('bands/' + where.bandId + '/reminders/' + id);
        if ((await tx.get(outRef)).exists) return { send: false, reason: 'duplicate' };
        const prior = (fresh.reminderState || {})[mid] || {};
        const hist = Array.isArray(prior.history) ? prior.history.slice() : [];
        hist.push({ reminderNumber: due.reminderNumber, sentAt: nowMs, sentBy: SENDER, mode: 'auto', notificationId: id });
        const rs = Object.assign({}, fresh.reminderState || {});
        rs[mid] = { count: due.reminderNumber, lastSentAt: nowMs, lastSentBy: SENDER, lastMode: 'auto', policy: POLICY_TAG, history: hist.slice(-20) };
        const opts = fresh.options || [];
        const outbox = {
          to: mid, proposalId: str(fresh.id), reminderNumber: due.reminderNumber, mode: 'auto',
          title: 'Rehearsal proposal waiting for your response',
          message: str(fresh.title || 'Rehearsal') + ' · ' + opts.length + (opts.length === 1 ? ' date' : ' dates') + (due.reminderNumber > 1 ? ' · Reminder #' + due.reminderNumber : ''),
          createdBy: SENDER, createdAt: nowMs, push: pushMode
        };
        tx.update(ref, { reminderState: rs });
        tx.set(outRef, outbox);
        return { send: true, notificationId: id, reminderNumber: due.reminderNumber, outbox };
      });
      const row = { bandId: where.bandId, proposalId: where.proposalId, memberId: mid };
      if (result.send) {
        row.notificationId = result.notificationId;
        row.reminderNumber = result.reminderNumber;
        row.idempotencyUuid = buildDeterministicIdempotencyUuid(result.notificationId);
        if (pushMode === 'live') {
          try { await options.sendPush(Object.assign({ bandId: where.bandId, idempotencyUuid: row.idempotencyUuid }, result.outbox)); row.push = 'sent'; } catch (e) { row.push = 'failed'; }
        } else {
          row.push = 'disabled';
        }
        out.sent.push(row);
      } else {
        out.skipped.push(Object.assign(row, { reason: result.reason }));
      }
    }
  }
  return out;
}

module.exports = {
  runBandProposalReminderSweep,
  bandReminderDue,
  bandReminderId,
  owedIds,
  loadVoters,
  todayKey,
  awake,
  loadBandZone,
};
