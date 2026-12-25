// Unit tests: GIG-OFFER (js/oot-gig-offer.js) — building an offer, answers, the leader's tally, reminders
// (12 h, then a day later, at most two, waking hours, none after the "answer by" day), the band's notice and the
// New gig prefill. Fictional band: Lee (leader), Mo, Ari, Kit (members), Sub (guest).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const GO = require('../../js/oot-gig-offer.js');
const ASKS = require('../../js/oot-asks.js');

const H = 3600e3;
const T0 = Date.parse('2026-12-10T12:00:00-06:00');   // Thu Dec 10, noon in Chicago
const ROSTER = [{ id: 'lee', role: 'owner' }, { id: 'mo', role: 'member' }, { id: 'ari', role: 'member' }, { id: 'kit', role: 'admin' }, { id: 'sub', role: 'guest' }, { id: 'old', role: 'member', status: 'removed' }];
const VOTERS = GO.voterIds(ROSTER);
const offer = (extra = {}) => Object.assign(GO.newOffer({ id: 'g1', by: 'lee', now: T0, venue: 'Elks Lodge', street: '12 Lodge Road', city: 'Harbor City',
  settime: '8:00 PM', loadin: '6:30 PM', dates: ['2027-01-15'], expectedResponderIds: VOTERS }), extra);

test('GO-U1 an offer: dates sorted and checked, the leader In, no money anywhere on it', () => {
  ASKS.setBandZone('America/Chicago');
  const o = GO.newOffer({ id: 'g2', by: 'lee', now: T0, venue: 'Elks Lodge', dates: ['2027-01-16', '2027-01-15'], answerBy: '2027-01-04', notes: 'Two sets', expectedResponderIds: ['mo'], fee: 900, terms: { fee: 'flat', cents: 90000 } });
  assert.deepEqual(o.options, [{ id: 'o1', date: '2027-01-15' }, { id: 'o2', date: '2027-01-16' }]);
  assert.deepEqual(o.dates, ['2027-01-15', '2027-01-16']);
  assert.equal(o.date, '2027-01-16');
  assert.deepEqual(o.expectedResponderIds, ['lee', 'mo']);
  assert.deepEqual(o.answers, { lee: { o1: 'in', o2: 'in' } });
  assert.equal(o.title, 'Elks Lodge');
  assert.equal(o.status, 'open');
  assert.ok(!JSON.stringify(o).match(/900|cents|fee|terms/), 'the fee never lands on the offer members read');
  assert.equal(GO.headline(o), 'Elks Lodge · Fri, Jan 15 or Sat, Jan 16');
  assert.throws(() => GO.newOffer({ by: 'lee', venue: 'X', dates: [] }), /Pick the date/);
  assert.throws(() => GO.newOffer({ by: 'lee', venue: 'X', dates: ['2027-01-15', '2027-01-15'] }), /same date/);
  assert.throws(() => GO.newOffer({ by: 'lee', venue: 'X', dates: ['2027-01-15', '2027-01-16', '2027-01-17', '2027-01-18'] }), /at most 3/);
  assert.throws(() => GO.newOffer({ by: 'lee', dates: ['2027-01-15'] }), /Add the venue/);
  assert.throws(() => GO.newOffer({ by: 'lee', venue: 'X', dates: ['2027-01-15'], answerBy: '2027-01-20' }), /before the gig date/);
});

test('GO-U2 answers: In · Maybe · Out on every date; only my own key changes; a guest can\'t; a closed offer can\'t', () => {
  const o = offer();
  const p = GO.answerPatch(o, 'mo', GO.allAnswers(o, 'in'), T0 + H, VOTERS);
  assert.deepEqual(Object.keys(p.patch.answers).sort(), ['lee', 'mo']);
  assert.deepEqual(p.patch.answers.mo, { o1: 'in' });
  assert.equal(p.changed, false);
  const after = Object.assign({}, o, p.patch);
  assert.equal(GO.hasAnswered(after, 'mo'), true);
  assert.equal(GO.answerPatch(after, 'mo', { o1: 'out' }, T0 + 2 * H, VOTERS).changed, true);
  assert.throws(() => GO.answerPatch(o, 'sub', { o1: 'in' }, T0, VOTERS), /Guests/);
  assert.throws(() => GO.answerPatch(o, 'mo', {}, T0, VOTERS), /every date/);
  assert.throws(() => GO.answerPatch(Object.assign({}, o, { status: 'declined' }), 'mo', { o1: 'in' }, T0), /declined/);
  assert.throws(() => GO.allAnswers(o, 'yes'), /In, Maybe or Out/);
});

test('GO-U3 the leader\'s tally: who\'s In, Maybe, Out and who hasn\'t answered (guests and removed members not counted)', () => {
  let o = offer();
  o = Object.assign({}, o, GO.answerPatch(o, 'mo', { o1: 'in' }, T0 + H).patch);
  o = Object.assign({}, o, GO.answerPatch(o, 'ari', { o1: 'out' }, T0 + H).patch);
  const s = GO.summarize(o, ROSTER);
  assert.deepEqual(s.expected, ['lee', 'mo', 'ari', 'kit']);
  assert.deepEqual(s.options[0]['in'], ['lee', 'mo']);
  assert.deepEqual(s.options[0].out, ['ari']);
  assert.deepEqual(s.options[0].none, ['kit']);
  assert.deepEqual(s.owed, ['kit']);
  assert.equal(s.countText, '3 of 4 answered');
  assert.equal(s.best, 'o1');
});

test('GO-U4 reminders: 12 h after sending, then a day later, then no more; waking hours on the band\'s clock; one id each', () => {
  ASKS.setBandZone('America/Chicago');
  const o = offer();
  assert.equal(GO.reminderDue(o, 'mo', T0 + 11 * H, VOTERS), null, 'not before 12 h');
  // 12 h after noon is midnight: it waits for 9 AM on the band's clock.
  assert.equal(GO.reminderDue(o, 'mo', T0 + 12 * H, VOTERS), null, 'never overnight');
  const nineAm = Date.parse('2026-12-11T09:00:00-06:00');
  const due = GO.reminderDue(o, 'mo', nineAm, VOTERS);
  assert.deepEqual(due, { reminderNumber: 1, dueAt: nineAm });
  const p1 = GO.planReminder(o, 'mo', { mode: 'auto', now: nineAm, by: 'ari', voters: VOTERS });
  assert.equal(p1.send, true);
  assert.equal(p1.notificationId, 'gof-g1-mo-r1');
  assert.deepEqual([p1.outbox.title, p1.outbox.message, p1.outbox.offerId, p1.outbox.to], ['Gig offer: are you in?', 'Elks Lodge · Fri, Jan 15 · Set 8:00 PM · load-in 6:30 PM', 'g1', 'mo']);
  assert.equal(GO.planReminder(o, 'mo', { mode: 'auto', now: nineAm, by: 'ari', voters: VOTERS, outboxExists: true }).reason, 'duplicate', 'a second phone sends nothing');
  const o2 = Object.assign({}, o, { reminderState: { mo: p1.reminderState } });
  assert.equal(GO.reminderDue(o2, 'mo', nineAm + 23 * H, VOTERS), null);
  const p2 = GO.planReminder(o2, 'mo', { mode: 'auto', now: nineAm + 24 * H, by: 'ari', voters: VOTERS });
  assert.equal(p2.reminderNumber, 2);
  assert.match(p2.outbox.message, /Reminder #2$/);
  const o3 = Object.assign({}, o, { reminderState: { mo: p2.reminderState } });
  assert.equal(GO.reminderDue(o3, 'mo', nineAm + 30 * 24 * H, VOTERS), null, 'at most two automatic reminders');
  assert.equal(GO.planReminder(o3, 'mo', { mode: 'manual', actionId: 'n1', now: nineAm + 50 * H, by: 'lee', voters: VOTERS, note: 'Venue needs to know' }).send, true, 'the leader can still nudge');
  assert.equal(GO.planReminder(o, 'lee', { mode: 'manual', now: nineAm, by: 'lee', voters: VOTERS }).reason, 'self');
  assert.equal(GO.planReminder(o, 'sub', { mode: 'manual', now: nineAm, by: 'lee', voters: VOTERS }).reason, 'cannot-answer');
  const answered = Object.assign({}, o, GO.answerPatch(o, 'mo', { o1: 'maybe' }, T0).patch);
  assert.equal(GO.planReminder(answered, 'mo', { mode: 'auto', now: nineAm, by: 'ari', voters: VOTERS }).reason, 'already-answered');
});

test('GO-U5 reminders stop: answer-by passed, every date passed, booked or declined; the leader sees why', () => {
  ASKS.setBandZone('America/Chicago');
  const o = offer({ answerBy: '2026-12-11' });
  const later = Date.parse('2026-12-12T10:00:00-06:00');
  assert.equal(GO.reminderStopReason(o, VOTERS, later), 'answer-by-passed');
  assert.equal(GO.planReminder(o, 'mo', { mode: 'auto', now: later, by: 'ari', voters: VOTERS }).reason, 'answer-by-passed');
  assert.deepEqual(GO.nextReminders(o, VOTERS, later), []);
  assert.equal(GO.reminderStopReason(offer(), VOTERS, Date.parse('2027-01-16T10:00:00-06:00')), 'dates-passed');
  assert.equal(GO.displayStatus(offer(), Date.parse('2027-01-16T10:00:00-06:00')), 'expired');
  assert.equal(GO.reminderStopReason(offer({ status: 'booked' }), VOTERS, T0), 'booked');
  assert.equal(GO.planReminder(offer({ status: 'declined' }), 'mo', { mode: 'manual', now: T0, by: 'lee', voters: VOTERS }).reason, 'closed');
  assert.deepEqual(GO.nextReminders(offer(), VOTERS, T0).map((r) => r.memberId), ['mo', 'ari', 'kit']);
});

test('GO-U6 Book it fills the normal New gig form; Decline tells the band briefly', () => {
  const o = GO.newOffer({ id: 'g3', by: 'lee', now: T0, venue: 'Elks Lodge', street: '12 Lodge Road', city: 'Harbor City', loadin: '6:30 PM', settime: '8:00 PM', notes: 'Two sets', dates: ['2027-01-15', '2027-01-16'] });
  assert.deepEqual(GO.gigPrefill(o, 'o2', { fee: 'flat', cents: 90000 }), { date: '2027-01-16', title: 'Elks Lodge', venue: 'Elks Lodge', street: '12 Lodge Road', city: 'Harbor City', loadin: '6:30 PM', settime: '8:00 PM', notes: 'Two sets', booking: 'confirmed', terms: { fee: 'flat', cents: 90000 } });
  assert.equal(GO.gigPrefill(o, 'o1').terms, undefined);
  assert.deepEqual(GO.declineText(o), { title: 'Gig offer passed: Elks Lodge', message: 'Fri, Jan 15 or Sat, Jan 16 isn\u2019t happening. Thanks for answering.' });
});

test('GO-U7 the store: create (offer + leaders-only fee + activity; a musician\'s with no fee), answer, book, decline and a reminder, as the rules expect', async () => {
  const docs = {}; let auto = 0;
  const ref = (p) => ({ path: p, id: p.split('/').pop(), set: async (d) => { docs[p] = d; } });
  const col = (p) => ({ doc: (id) => ref(p + '/' + (id || ('auto' + (++auto)))), orderBy: () => ({ onSnapshot: (fn) => { fn({ forEach: (cb) => Object.keys(docs).filter((k) => k.startsWith(p + '/')).forEach((k) => cb({ id: k.split('/').pop(), data: () => docs[k] })) }); return () => {}; } }),
    where: () => ({ onSnapshot: (fn) => { fn({ forEach: () => {} }); return () => {}; } }) });
  const db = {
    doc: ref, collection: col,
    batch: () => { const w = []; return { set: (r, d) => w.push([r.path, d]), commit: async () => { for (const [p, d] of w) docs[p] = d; } }; },
    runTransaction: async (fn) => { const w = []; const r = await fn({ get: async (x) => ({ exists: !!docs[x.path], id: x.id, data: () => docs[x.path] }), set: (x, d) => w.push([x.path, d]), update: (x, d) => w.push([x.path, { ...docs[x.path], ...d }]), delete: (x) => w.push([x.path, undefined]) }); for (const [p, d] of w) { if (d === undefined) delete docs[p]; else docs[p] = d; } return r; }
  };
  const FieldValue = { serverTimestamp: () => 'TS' };
  let t = T0;
  const lee = GO.createStore({ getSession: async () => ({ db, bandId: 'b1', memberId: 'lee', role: 'owner' }), FieldValue, now: () => t });
  const id = await lee.create({ venue: 'Elks Lodge', dates: ['2027-01-15'], settime: '8:00 PM' }, VOTERS, { v: 1, fee: 'flat', cents: 90000 });
  assert.equal(docs['bands/b1/gigOffers/' + id].venue, 'Elks Lodge');
  assert.deepEqual(docs['bands/b1/gigOfferPrivate/' + id], { terms: { v: 1, fee: 'flat', cents: 90000 } });
  assert.equal(Object.values(docs).filter((d) => d.action === 'offer.create').length, 1);
  const mo = GO.createStore({ getSession: async () => ({ db, bandId: 'b1', memberId: 'mo', role: 'member' }), FieldValue, now: () => t });
  assert.equal(await mo.readTerms(id), null, 'a member never reads the fee');
  assert.deepEqual(await lee.readTerms(id), { v: 1, fee: 'flat', cents: 90000 });
  await mo.answer(id, 'in', VOTERS);
  assert.deepEqual(docs['bands/b1/gigOffers/' + id].answers.mo, { o1: 'in' });
  t = Date.parse('2026-12-11T09:30:00-06:00');
  const swept = await mo.sweep(VOTERS, { ari: 'Ari', kit: 'Kit' });
  assert.deepEqual(swept[0].results.map((r) => [r.memberId, r.sent]), [['ari', true], ['kit', true]]);
  assert.equal(docs['bands/b1/reminders/gof-' + id.toLowerCase() + '-ari-r1'].offerId, id);
  assert.deepEqual((await mo.sweep(VOTERS, {})).flatMap((j) => j.results).filter((r) => r.sent), [], 'nothing twice (re-checked inside the transaction)');
  await assert.rejects(mo.book(id, 'ev1', '2027-01-15'), /Only the bandleader/);
  await assert.rejects(lee.book(id, 'ev1', '2027-01-16'), /isn’t on the offer/);
  assert.deepEqual(await lee.book(id, 'ev1', '2027-01-15'), { already: false, eventId: 'ev1' });
  assert.equal(docs['bands/b1/gigOffers/' + id].status, 'booked');
  assert.deepEqual(await lee.book(id, 'ev1', '2027-01-15'), { already: true, eventId: 'ev1' });
  await assert.rejects(lee.decline(id), /already booked/);
  const id2 = await lee.create({ venue: 'Moose Hall', dates: ['2027-02-05'] }, VOTERS, null);
  assert.equal(docs['bands/b1/gigOfferPrivate/' + id2], undefined, 'no fee, no private record');
  await lee.decline(id2, 'They booked a DJ');
  assert.deepEqual([docs['bands/b1/gigOffers/' + id2].status, docs['bands/b1/gigOffers/' + id2].declineNote], ['declined', 'They booked a DJ']);
  await assert.rejects(mo.answer(id2, 'in', VOTERS), /declined/);
  // GIG-OFFER-ANY-MEMBER (Dec 25): a musician sends one in their own name (answered In); a fee they pass is never
  // written (the fee is leaders' only); a guest can't send one.
  assert.equal(mo.canSend(), true); assert.equal(lee.canSend(), true);
  const id3 = await mo.create({ venue: 'Harbor Hall', dates: ['2027-02-12'], settime: '9:00 PM' }, VOTERS, { v: 1, fee: 'flat', cents: 50000 });
  assert.equal(docs['bands/b1/gigOffers/' + id3].createdBy, 'mo');
  assert.deepEqual(docs['bands/b1/gigOffers/' + id3].answers, { mo: { o1: 'in' } });
  assert.equal(docs['bands/b1/gigOfferPrivate/' + id3], undefined, 'a musician writes no fee record');
  assert.equal(Object.values(docs).filter((d) => d && d.action === 'offer.create' && d.who === 'mo' && d.target === id3).length, 1);
  const sub = GO.createStore({ getSession: async () => ({ db, bandId: 'b1', memberId: 'sub', role: 'guest' }), FieldValue, now: () => t });
  assert.equal(sub.canSend(), false);
  await assert.rejects(sub.create({ venue: 'X', dates: ['2027-01-15'] }, VOTERS), /a guest can/);
});

test('GO-U8 Delete (GIG-OFFER-DELETE): the question says how many bandmates answered an open offer, that a booked gig stays; the store removes the offer, its fee and logs it, for leaders and the offer\'s sender', async () => {
  const o = GO.newOffer({ by: 'lee', now: T0, venue: 'Elks Lodge', dates: ['2027-01-15'], settime: '8:00 PM', expectedResponderIds: VOTERS });
  let q = GO.deleteText(o, VOTERS, T0, 'lee');
  assert.equal(q.title, 'Delete this gig offer?');
  assert.deepEqual([q.okLabel, q.cancelLabel], ['Delete', 'Keep it']);
  assert.equal(q.message, 'Elks Lodge · Fri, Jan 15 · Set 8:00 PM\n\nIt disappears for everyone in the band, with its answers. This can\u2019t be undone.', 'nobody but Lee answered: no count');
  o.answers.mo = { o1: 'in' }; o.answers.ari = { o1: 'out' };
  assert.match(GO.deleteText(o, VOTERS, T0, 'lee').message, /\n\n2 bandmates have answered it\.$/);
  o.answers.ari = {};
  assert.match(GO.deleteText(o, VOTERS, T0, 'lee').message, /\n\n1 bandmate has answered it\.$/);
  assert.ok(!/answered it/.test(GO.deleteText(o, VOTERS, Date.parse('2027-02-01T12:00:00-06:00'), 'lee').message), 'expired: no count');
  const booked = Object.assign({}, o, { status: 'booked', bookedOptionId: 'o1' });
  assert.match(GO.deleteText(booked, VOTERS, T0, 'lee').message, /The gig on Fri, Jan 15 stays on the Calendar\. Only this offer is deleted\.$/);
  assert.ok(!/answered it/.test(GO.deleteText(booked, VOTERS, T0, 'lee').message));

  const docs = {};
  const ref = (p) => ({ path: p, id: p.split('/').pop() });
  const db = { doc: ref, collection: (p) => ({ doc: () => ref(p + '/a' + Math.random().toString(36).slice(2, 8)), orderBy: () => ({ onSnapshot: () => () => {} }), where: () => ({ onSnapshot: () => () => {} }) }),
    runTransaction: async (fn) => { const w = []; const r = await fn({ get: async (x) => ({ exists: !!docs[x.path], id: x.id, data: () => docs[x.path] }), set: (x, d) => w.push([x.path, d]), delete: (x) => w.push([x.path, undefined]) }); for (const [p, d] of w) { if (d === undefined) delete docs[p]; else docs[p] = d; } return r; } };
  const FieldValue = { serverTimestamp: () => 'TS' };
  docs['bands/b1/gigOffers/gofX'] = Object.assign({}, o, { id: 'gofX' });
  docs['bands/b1/gigOfferPrivate/gofX'] = { terms: { cents: 500 } };
  const mo = GO.createStore({ getSession: async () => ({ db, bandId: 'b1', memberId: 'mo', role: 'member' }), FieldValue, now: () => T0 });
  await assert.rejects(mo.remove('gofX', VOTERS), /Only the person who sent this gig offer, or the bandleader/);
  assert.ok(docs['bands/b1/gigOffers/gofX'], 'a member deletes nothing');
  const lee = GO.createStore({ getSession: async () => ({ db, bandId: 'b1', memberId: 'lee', role: 'owner' }), FieldValue, now: () => T0 });
  assert.deepEqual(await lee.remove('gofX', VOTERS), { already: false, answered: 1 });
  assert.equal(docs['bands/b1/gigOffers/gofX'], undefined);
  assert.equal(docs['bands/b1/gigOfferPrivate/gofX'], undefined);
  const log = Object.values(docs).filter((d) => d.action === 'offer.delete');
  assert.equal(log.length, 1);
  assert.equal(log[0].summary, 'deleted the gig offer Elks Lodge · Fri, Jan 15 · Set 8:00 PM');
  assert.deepEqual(await lee.remove('gofX', VOTERS), { already: true, answered: 0 }, 'twice: nothing more');
  // GIG-OFFER-DELETE-SENDER: whoever sent it may delete it, whatever their role now; another member can't; a guest never.
  docs['bands/b1/gigOffers/gofM'] = Object.assign({}, o, { id: 'gofM', createdBy: 'mo' });
  const ari = GO.createStore({ getSession: async () => ({ db, bandId: 'b1', memberId: 'ari', role: 'member' }), FieldValue, now: () => T0 });
  await ari.ready;
  assert.equal(ari.canDelete(docs['bands/b1/gigOffers/gofM']), false);
  await assert.rejects(ari.remove('gofM', VOTERS), /Only the person who sent this gig offer/);
  await mo.ready;
  assert.equal(mo.canDelete(docs['bands/b1/gigOffers/gofM']), true);
  assert.equal((await mo.remove('gofM', VOTERS)).already, false);
  assert.equal(docs['bands/b1/gigOffers/gofM'], undefined, 'the sender deleted it');
  const sub = GO.createStore({ getSession: async () => ({ db, bandId: 'b1', memberId: 'sub', role: 'guest' }), FieldValue, now: () => T0 });
  await sub.ready.catch(() => {});
  assert.equal(sub.canDelete(Object.assign({}, o, { createdBy: 'sub' })), false, 'a guest never');
});
