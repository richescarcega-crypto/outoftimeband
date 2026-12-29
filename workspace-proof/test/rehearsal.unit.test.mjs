// Unit tests for js/oot-rehearsal.js (proposal logic, no Firebase) and its parity with
// the backend reminder module in functions/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const R = require(path.join(__dirname, '../../js/oot-rehearsal.js'));
const BACKEND = require(path.join(__dirname, '../../functions/src/bandProposalReminderSweep.js'));
const POLICY = require(path.join(__dirname, '../../functions/src/reminderPolicy.js'));

const H = 3600 * 1000;
const T0 = new Date(2026, 10, 30, 12, 0, 0).getTime(); // Nov 30 2026, local noon
const ROSTER = [{ id: 'a1', name: 'Avery' }, { id: 'a2', name: 'Blake' }, { id: 'a3', name: 'Dana' }];
const IDS = ROSTER.map((m) => m.id);
const OPTS = [{ date: '2026-12-04', startTime: '19:00', endTime: '21:00' }, { date: '2026-12-03', startTime: '19:00', endTime: '21:00' }];
const base = () => R.newProposal({ id: 'p1', by: 'a1', now: T0, title: 'Run-through', location: 'Studio B', options: OPTS, expectedResponderIds: IDS });
const apply = (p, patch) => Object.assign({}, p, patch);

test('RH1 new proposal: dates sorted, proposer counted as responded, accurate count', () => {
  const p = base();
  assert.deepEqual(p.options.map((o) => [o.id, o.date]), [['o1', '2026-12-03'], ['o2', '2026-12-04']]);
  assert.equal(p.date, '2026-12-04', 'reminders run until the last date');
  const s = R.summarize(p, ROSTER);
  assert.equal(s.countText, '1 of 3 responded');
  assert.deepEqual(s.owed, ['a2', 'a3']);
  assert.deepEqual(s.options[0].yes, ['a1']);
  assert.deepEqual(s.options[0].none, ['a2', 'a3']);
  assert.equal(R.optionLabel(p.options[0]), 'Thu, Dec 3 · 7:00 PM–9:00 PM');
  assert.throws(() => R.newProposal({ id: 'x', by: 'a1', options: [] }), /at least one date/);
  assert.throws(() => R.newProposal({ id: 'x', by: 'a1', options: [{ date: '2026-12-03', startTime: '21:00', endTime: '19:00' }] }), /after the start/);
});

test('RH2 votes: every date must be answered; "I can\'t make it" counts; changed vote keeps the count', () => {
  let p = base();
  assert.throws(() => R.votePatch(p, 'a2', { o1: 'yes' }, T0), /Answer every date/);
  p = apply(p, R.votePatch(p, 'a2', R.cantAnswers(p), T0 + 1).patch);
  assert.equal(p.responses.a2, 'cant');
  let s = R.summarize(p, ROSTER);
  assert.equal(s.countText, '2 of 3 responded');
  assert.deepEqual(s.cant, ['a2']);
  const v = R.votePatch(p, 'a2', { o1: 'maybe', o2: 'yes' }, T0 + 2);
  assert.equal(v.changed, true);
  p = apply(p, v.patch);
  s = R.summarize(p, ROSTER);
  assert.equal(s.countText, '2 of 3 responded');
  assert.deepEqual([s.options[0].maybe, s.options[1].yes], [['a2'], ['a1', 'a2']]);
  assert.deepEqual(Object.keys(v.patch).sort(), ['respondedAt', 'responses', 'votes']);
  assert.throws(() => R.votePatch(apply(p, { status: 'canceled' }), 'a3', R.cantAnswers(p), T0), /canceled/);
  assert.throws(() => R.votePatch(p, 'zz', R.cantAnswers(p), T0, IDS), /Guests can't vote/);
  // A vote — even "can't make any" — never closes or cancels the proposal.
  const all = R.votePatch(p, 'a3', R.cantAnswers(p), T0 + 3);
  assert.deepEqual(Object.keys(all.patch).sort(), ['respondedAt', 'responses', 'votes']);
  assert.equal(apply(p, all.patch).status, 'open');
});

test('RH3 edits keep answers for unchanged dates and say who must respond again', () => {
  let p = base();
  p = apply(p, R.votePatch(p, 'a2', { o1: 'yes', o2: 'no' }, T0).patch);
  p = apply(p, R.votePatch(p, 'a3', R.cantAnswers(p), T0).patch);
  // Location only: nobody needs to respond again.
  let e = R.editPatch(p, { location: 'Studio C' }, 'a2', T0 + H);
  assert.deepEqual([e.changed, e.needsNewResponse, e.changes], [true, [], ['Location: Studio B → Studio C']]);
  assert.ok(!('responses' in e.patch) && !('votes' in e.patch));
  // Change the Dec 4 time: that date gets a new id; Dec 3 answers stay.
  e = R.editPatch(p, { options: [{ id: 'o1', ...OPTS[1] }, { id: 'o2', date: '2026-12-04', startTime: '18:00', endTime: '20:00' }] }, 'a2', T0 + 2 * H);
  assert.deepEqual(e.newOptionIds, ['o3']);
  assert.deepEqual(e.changes, ['Changed Fri, Dec 4 · 7:00 PM–9:00 PM → Fri, Dec 4 · 6:00 PM–8:00 PM']);
  assert.deepEqual(e.needsNewResponse.sort(), ['a1', 'a2', 'a3']);
  assert.equal(e.patch.updatedBy, 'a2');
  assert.equal(e.patch.reopenedAt, T0 + 2 * H);
  assert.deepEqual(e.patch.editHistory.at(-1), { by: 'a2', at: T0 + 2 * H, changes: e.changes, needsNewResponse: e.needsNewResponse });
  const q = apply(p, e.patch);
  assert.deepEqual(R.answersFor(q, 'a2'), { o1: 'yes' }, 'unchanged date keeps its answer');
  const s = R.summarize(q, ROSTER);
  assert.equal(s.countText, '0 of 3 responded');
  assert.deepEqual([s.options[1].isNew, s.options[1].replaces], [true, 'Fri, Dec 4 · 7:00 PM–9:00 PM']);
  // Removing a date only: answers for the remaining date still count.
  e = R.editPatch(p, { options: [{ id: 'o1', ...OPTS[1] }] }, 'a1', T0 + 3 * H);
  assert.deepEqual([e.needsNewResponse, e.changes], [[], ['Removed Fri, Dec 4 · 7:00 PM–9:00 PM']]);
  assert.equal(apply(p, e.patch).responses.a3, 'cant');
  assert.throws(() => R.editPatch(apply(p, { status: 'canceled' }), { location: 'x' }, 'a1', T0), /Only open/);
});

test('RH4 reminder timing: 24 h, then every 10 h; edits restart it; stops when answered, canceled, confirmed or past', () => {
  const p = base();
  assert.equal(R.reminderDue(p, 'a2', T0 + 23.9 * H, IDS), null);
  assert.deepEqual(R.reminderDue(p, 'a2', T0 + 24 * H, IDS), { reminderNumber: 1, dueAt: T0 + 24 * H });
  const sent = apply(p, { reminderState: { a2: { count: 1, lastSentAt: T0 + 24 * H } } });
  assert.equal(R.reminderDue(sent, 'a2', T0 + 33 * H, IDS), null);
  // REMINDER-AWAKE (Dec 24): 10 h after noon is 10 PM, so the second one waits for 9 AM (45 h).
  assert.equal(R.reminderDue(sent, 'a2', T0 + 34 * H, IDS), null, 'never overnight');
  assert.equal(R.reminderDue(sent, 'a2', T0 + 45 * H, IDS).reminderNumber, 2);
  // A manual reminder at 2 h pushes the next automatic one to 12 h (midnight), so 9 AM (21 h).
  const manual = apply(p, { reminderState: { a2: { count: 1, lastSentAt: T0 + 2 * H } } });
  assert.equal(R.reminderDue(manual, 'a2', T0 + 12 * H, IDS), null);
  assert.equal(R.reminderDue(manual, 'a2', T0 + 21 * H, IDS).reminderNumber, 2);
  // An edit at 30 h that needs new answers: first reminder for that round at 54 h.
  const edited = apply(sent, { reopenedAt: T0 + 30 * H });
  assert.equal(R.reminderDue(edited, 'a2', T0 + 34 * H, IDS), null);
  assert.equal(R.reminderDue(edited, 'a2', T0 + 54 * H, IDS).reminderNumber, 2);
  assert.equal(R.reminderDue(p, 'a1', T0 + 30 * H, IDS), null, 'proposer has answered');
  assert.equal(R.reminderDue(apply(p, { status: 'canceled' }), 'a2', T0 + 30 * H, IDS), null);
  assert.equal(R.reminderDue(apply(p, { status: 'confirmed' }), 'a2', T0 + 30 * H, IDS), null);
  assert.equal(R.reminderDue(p, 'a2', new Date(2026, 11, 5, 9).getTime(), IDS), null, 'every date has passed');
  assert.equal(R.reminderDue(p, 'a2', T0 + 30 * H, ['a1', 'a3']), null, 'left the band');
  assert.equal(R.reminderStopReason(apply(p, { status: 'canceled' }), IDS, T0), 'canceled');
  assert.equal(R.reminderStopReason(apply(p, { responses: { a1: 'answered', a2: 'cant', a3: 'answered' } }), IDS, T0), 'everyone-responded');
  assert.deepEqual(R.nextReminders(sent, IDS).map((x) => [x.memberId, (x.dueAt - T0) / H]), [['a3', 24], ['a2', 45]]);
});

test('RH5 the app and the backend agree on timing and reminder ids', () => {
  assert.equal(R.REMINDER_FIRST_MS, POLICY.PROPOSAL_REMINDER_FIRST_MS);
  assert.equal(R.REMINDER_REPEAT_MS, POLICY.PROPOSAL_REMINDER_REPEAT_MS);
  const variants = [base(), apply(base(), { reopenedAt: T0 + 5 * H }), apply(base(), { reminderState: { a2: { count: 2, lastSentAt: T0 + 40 * H } } }),
    apply(base(), { responses: { a1: 'answered', a3: 'cant' } }), apply(base(), { status: 'canceled' })];
  for (const p of variants) {
    for (let h = 0; h <= 130; h += 1) {
      for (const mid of IDS) {
        assert.deepEqual(BACKEND.bandReminderDue(p, mid, T0 + h * H, IDS), R.reminderDue(p, mid, T0 + h * H, IDS), `${mid} @${h}h`);
      }
    }
  }
  assert.equal(BACKEND.bandReminderId('1700000000001', 'a2', 3), R.reminderId('1700000000001', 'a2', 3));
});

// BAND-TIMEZONE (Dec 24): the backend (Cloud Functions run in UTC) and every phone use the band's own clock for waking
// hours, so they agree wherever the sweeping phone or server is.
test('RH5b the app and the backend agree on waking hours on the band\'s clock, across zones and daylight-saving changes', () => {
  const ASKS = require(path.join(__dirname, '../../js/oot-asks.js'));
  const zones = ['America/Los_Angeles', 'America/New_York', 'Europe/London', 'Asia/Kolkata', 'Australia/Sydney', 'UTC', '', 'Not/AZone'];
  // Hourly (at :17) through the US and European clock changes of spring and autumn 2026, and the Sydney ones.
  const spans = [[Date.UTC(2026, 2, 6), Date.UTC(2026, 2, 31)], [Date.UTC(2026, 3, 3), Date.UTC(2026, 3, 6)], [Date.UTC(2026, 9, 2), Date.UTC(2026, 10, 3)]];
  for (const tz of zones) {
    for (const [a, b] of spans) {
      for (let t = a + 17 * 60 * 1000; t < b; t += H) assert.equal(BACKEND.awake(t, tz), ASKS.awake(t, tz), `${tz || '(none)'} @ ${new Date(t).toISOString()}`);
    }
  }
  // Due times through the whole chain, with a zone: the same in the app and the backend.
  const LA = 'America/Los_Angeles';
  try {
    ASKS.setBandZone(LA);   // the app uses the open band's zone
    for (const p of [base(), apply(base(), { reminderState: { a2: { count: 2, lastSentAt: T0 + 40 * H } } })]) {
      for (let h = 0; h <= 90; h += 1) {
        for (const mid of IDS) assert.deepEqual(BACKEND.bandReminderDue(p, mid, T0 + h * H, IDS, LA), R.reminderDue(p, mid, T0 + h * H, IDS), `${mid} @${h}h`);
      }
    }
  } finally { ASKS.setBandZone(''); }
  // The backend's "dates passed" uses the band's date too: 6 PM in LA on Dec 4 is already Dec 5 in UTC.
  assert.equal(BACKEND.todayKey(Date.UTC(2026, 11, 5, 2), LA), '2026-12-04');
  assert.equal(BACKEND.todayKey(Date.UTC(2026, 11, 5, 2), 'UTC'), '2026-12-05');
});

test('RH6 reminder plan re-checks at send time and refuses duplicates', () => {
  let p = base();
  const at = T0 + 25 * H;
  assert.equal(R.planReminder(p, 'a2', { mode: 'auto', now: at, by: 'a3', rosterIds: IDS }).send, true);
  assert.equal(R.planReminder(p, 'a3', { mode: 'auto', now: at, by: 'a3', rosterIds: IDS }).reason, 'self');
  assert.equal(R.planReminder(p, 'a2', { mode: 'auto', now: at, by: 'a3', rosterIds: IDS, outboxExists: true }).reason, 'duplicate');
  const m = R.planReminder(p, 'a2', { mode: 'manual', actionId: 'act1', now: T0 + H, by: 'a1', rosterIds: IDS });
  assert.equal(m.notificationId, 'reh-p1-a2-r1-mact1');
  assert.deepEqual([m.outbox.to, m.outbox.mode, m.outbox.push, m.reminderState.lastActionId], ['a2', 'manual', 'disabled', 'act1']);
  p = apply(p, { reminderState: { a2: m.reminderState } });
  assert.equal(R.planReminder(p, 'a2', { mode: 'manual', actionId: 'act1', now: T0 + H, by: 'a1', rosterIds: IDS }).reason, 'duplicate');
  // Someone who answered just before the send is skipped.
  p = apply(p, R.votePatch(p, 'a2', R.cantAnswers(p), T0 + 2 * H).patch);
  assert.equal(R.planReminder(p, 'a2', { mode: 'manual', actionId: 'act2', now: T0 + 2 * H, by: 'a1', rosterIds: IDS }).reason, 'already-responded');
  assert.equal(R.planReminder(apply(p, { status: 'canceled' }), 'a3', { mode: 'manual', actionId: 'act3', now: T0, by: 'a1', rosterIds: IDS }).reason, 'canceled');
  assert.match(R.reminderMessage(base(), 2).message, /^Run-through · 2 dates: Thu, Dec 3, Fri, Dec 4 · Studio B · Reminder #2$/);
});

test('RH7 one "who can vote" list: guests, removed members and "can\'t" answers are never owed; joiners are', () => {
  const roster = [
    { id: 'a1', name: 'Avery', role: 'owner' }, { id: 'a2', name: 'Blake', role: 'member' },
    { id: 'a3', name: 'Dana', role: 'member' }, { id: 'g1', name: 'Guest Gale', role: 'guest' },
    { id: 'r1', name: 'Rory', role: 'member', status: 'removed' }, { id: 'n1', name: 'Noa' } // no role = member
  ];
  assert.deepEqual(R.voterIds(roster), ['a1', 'a2', 'a3', 'n1']);
  let p = apply(base(), { expectedResponderIds: ['a1', 'a2', 'a3', 'r1'] });
  p = apply(p, R.votePatch(p, 'a3', R.cantAnswers(p), T0).patch);
  const s = R.summarize(p, roster);
  assert.deepEqual([s.expected, s.owed, s.countText], [['a1', 'a2', 'a3', 'n1'], ['a2', 'n1'], '2 of 4 responded']);
  const voters = R.voterIds(roster);
  assert.deepEqual(R.owedIds(p, voters), ['a2', 'n1']);
  assert.equal(R.reminderDue(p, 'g1', T0 + 30 * H, voters), null, 'guest');
  assert.equal(R.reminderDue(p, 'r1', T0 + 30 * H, voters), null, 'removed');
  assert.equal(R.reminderDue(p, 'a3', T0 + 30 * H, voters), null, 'answered "can\'t"');
  assert.ok(R.reminderDue(p, 'n1', T0 + 30 * H, voters), 'joined after posting: owes');
  assert.equal(R.planReminder(p, 'g1', { mode: 'manual', actionId: 'x', now: T0, by: 'a1', rosterIds: voters }).reason, 'cannot-vote');
  // Backend uses the same list.
  assert.deepEqual(BACKEND.owedIds(p, voters), R.owedIds(p, voters));
});

test('RH8 conflicts before confirming: the vote and the unavailability are separate facts', () => {
  const roster = [{ id: 'a1', name: 'Avery', role: 'owner' }, { id: 'a2', name: 'Blake' }, { id: 'a3', name: 'Dana' }, { id: 'g1', name: 'Gale', role: 'guest' }];
  let p = base();
  p = apply(p, R.votePatch(p, 'a2', { o1: 'maybe', o2: 'no' }, T0).patch);
  p = apply(p, R.votePatch(p, 'a3', { o1: 'yes', o2: 'yes' }, T0).patch);
  // Dana voted Yes and later marked Thursday evening unavailable; Avery (proposer, Yes) is clear.
  const un = { byMember: { a3: ['6:00 PM–11:00 PM'], g1: ['all day'] }, band: [] };
  const c1 = R.conflictsFor(p, 'o1', roster, un);
  assert.deepEqual(c1.members.map((m) => R.conflictLine(m, m.memberId)), ['a2 — Voted Maybe', 'a3 — Unavailable 6:00 PM–11:00 PM · Voted Yes']);
  assert.deepEqual(c1.members[1], { memberId: 'a3', vote: 'yes', voteText: 'Voted Yes', unavailable: ['6:00 PM–11:00 PM'] });
  const c2 = R.conflictsFor(p, 'o2', roster, { byMember: {}, band: ['all day'] });
  assert.deepEqual([c2.band, c2.members.map((m) => m.voteText)], [['all day'], ['Voted Can\'t']]);
  p = apply(p, R.votePatch(p, 'a2', R.cantAnswers(p), T0).patch);
  assert.equal(R.conflictsFor(p, 'o2', roster, {}).members[0].voteText, 'Can\'t make any of the dates');
  assert.deepEqual(R.conflictsFor(p, 'nope', roster, un), { members: [], band: [] });
});

// PROPOSAL-NEVER-CLOSES: an open proposal whose every date has passed with none
// confirmed is shown as expired, leaves the open list, and takes no votes, edits or reminders.
test('RH-EXP1 status rule: open until the day after the last date, then expired', () => {
  const p = base(); // dates Dec 3 and Dec 4 2026; p.date is the latest
  const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h, 0, 0).getTime();
  assert.equal(R.displayStatus(p, T0), 'open');
  assert.equal(R.displayStatus(p, at(2026, 12, 4, 23)), 'open', 'the last date itself is still open');
  assert.equal(R.isLive(p, at(2026, 12, 4, 23)), true);
  assert.equal(R.displayStatus(p, at(2026, 12, 5, 0)), 'expired', 'expired from midnight after the last date');
  assert.equal(R.isExpired(p, at(2026, 12, 5, 0)), true);
  assert.equal(R.isLive(p, at(2026, 12, 5, 0)), false);
  assert.equal(R.EXPIRED_TEXT, 'Expired: no date confirmed');
  // One date passed but another still ahead: still open.
  assert.equal(R.displayStatus(p, at(2026, 12, 4, 9)), 'open');
});

test('RH-EXP2 confirmed and canceled keep their status after the dates pass', () => {
  const later = new Date(2026, 11, 20, 12).getTime();
  assert.equal(R.displayStatus(apply(base(), { status: 'confirmed' }), later), 'confirmed');
  assert.equal(R.displayStatus(apply(base(), { status: 'canceled' }), later), 'canceled');
  assert.equal(R.isExpired(apply(base(), { status: 'confirmed' }), later), false);
  assert.equal(R.displayStatus(null, later), '');
});

test('RH-EXP3 an expired proposal refuses votes and edits, and its reminders stop', () => {
  const p = base();
  const later = new Date(2026, 11, 6, 12).getTime();
  const all = { o1: 'yes', o2: 'no' };
  assert.throws(() => R.votePatch(p, 'a2', all, later), (e) => e.code === 'expired');
  assert.throws(() => R.editPatch(p, { title: 'New' }, 'a1', later), (e) => e.code === 'expired');
  assert.doesNotThrow(() => R.votePatch(p, 'a2', all, T0 + H));
  assert.equal(R.reminderDue(p, 'a2', later, IDS), null);
  assert.equal(R.reminderStopReason(p, IDS, later), 'dates-passed');
  assert.equal(R.planReminder(p, 'a2', { mode: 'manual', actionId: 'x', now: later, by: 'a1', rosterIds: IDS }).reason, 'dates-passed');
});

test('RH-RP1 Re-propose: asks everyone who still owes again, restarts the 24 h clock, keeps answers; refused when expired or everyone answered', () => {
  let p = base(); // a1 proposed; a2, a3 owe
  const at = T0 + 30 * H;
  p = Object.assign(p, { reminderState: { a2: { count: 1, lastSentAt: T0 + 24 * H, history: [{ mode: 'auto', sentAt: T0 + 24 * H }] } } });
  const rp = R.reproposePatch(p, 'a1', at, IDS);
  assert.deepEqual(rp.owed, ['a2', 'a3']);
  assert.equal(rp.patch.reopenedAt, at);
  assert.match(rp.patch.editHistory.at(-1).changes[0], /^Re-proposed: asked 2 people again$/);
  const after = Object.assign({}, p, rp.patch);
  const plan = R.planReminder(after, 'a2', { mode: 'manual', actionId: 'rp' + at, now: at, by: 'a1', rosterIds: IDS, note: 'Re-proposed: please answer' });
  assert.equal(plan.send, true);
  assert.equal(plan.notificationId, `reh-p1-a2-r2-mrp${at}`);
  const sentState = Object.assign({}, after, { reminderState: Object.assign({}, after.reminderState, { a2: plan.reminderState }) });
  assert.equal(R.reminderDue(sentState, 'a2', at + 24 * H - 1, IDS), null, 'not 10 h after the notice: a new 24 h cycle');
  assert.equal(R.reminderDue(sentState, 'a2', at + 24 * H, IDS).reminderNumber, 3);
  assert.throws(() => R.reproposePatch(p, 'a1', new Date(2026, 11, 6, 12).getTime(), IDS), (e) => e.code === 'expired');
  const all = ['a2', 'a3'].reduce((q, m) => Object.assign(q, R.votePatch(q, m, { o1: 'yes', o2: 'yes' }, T0 + H).patch), Object.assign({}, p));
  assert.throws(() => R.reproposePatch(all, 'a1', at, IDS), (e) => e.code === 'everyone-responded');
});

test('RH-BY1 the optional "Answer by" day (REH-VOTE-BY): stored when set, checked as the gig offer checks its own, named in reminders', () => {
  const by = R.newProposal({ id: 'p1', by: 'a1', now: T0, title: 'Run-through', location: 'Studio B', options: OPTS, expectedResponderIds: IDS, answerBy: '2026-12-02' });
  assert.equal(by.answerBy, '2026-12-02');
  assert.equal('answerBy' in base(), false, 'no field at all when it isn\'t set (the document is as before)');
  assert.equal('answerBy' in R.newProposal({ id: 'p1', by: 'a1', now: T0, options: OPTS, answerBy: '  ' }), false);
  assert.throws(() => R.newProposal({ id: 'p1', by: 'a1', now: T0, options: OPTS, answerBy: 'next Friday' }), (e) => e.code === 'invalid-date');
  assert.throws(() => R.newProposal({ id: 'p1', by: 'a1', now: T0, options: OPTS, answerBy: '2026-12-05' }), (e) => e.code === 'answer-by-late');
  assert.match(R.reminderMessage(by, 2, T0).message, /^Run-through · 2 dates: Thu, Dec 3, Fri, Dec 4 · Studio B · vote by Wed, Dec 2 · Reminder #2$/);
  // An edit never touches it.
  const e = R.editPatch(by, { title: 'Run-through 2' }, 'a1', T0 + 1000);
  assert.equal('answerBy' in e.patch, false);
});

test('RH-BY2 VOTE-BY-PASSED: after the vote-by day automatic reminders stop and no reminder names it; a leader can still nudge', () => {
  const by = R.newProposal({ id: 'p1', by: 'a1', now: T0, title: 'Run-through', options: OPTS, expectedResponderIds: IDS, answerBy: '2026-12-02' });
  const on = new Date('2026-12-02T18:00:00').getTime(), late = new Date('2026-12-03T10:00:00').getTime();
  assert.equal(R.answerByPassed(by, on), false, 'the day itself still counts');
  assert.equal(R.answerByPassed(by, late), true);
  const owes = R.nextReminders(by, IDS)[0].memberId;
  assert.equal(R.reminderDue(by, owes, late, IDS), null);
  assert.equal(R.reminderStopReason(by, IDS, late), 'answer-by-passed');
  assert.doesNotMatch(R.reminderMessage(by, 2, late).message, /vote by/);
  const nudge = R.planReminder(by, owes, { mode: 'manual', actionId: 'n1', now: late, by: 'a1', rosterIds: IDS });
  assert.equal(nudge.send, true); assert.doesNotMatch(nudge.outbox.message, /vote by/);
});
