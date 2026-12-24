// PT-U: payment terms on a gig (js/oot-pay-terms.js): status and due-date maths on local calendar days, what's been
// received, part payments, each player's own line, Needs my attention, and the Split gig pay pre-fill.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const T = require('../../js/oot-pay-terms.js');
const flat = (o) => T.normalize(Object.assign({ fee: 'flat', cents: 90000, depCents: 20000, depDue: '2027-01-02', bal: 'night', how: 'cash', collects: 'm1' }, o || {}));

test('PT-U1 due dates move whole calendar days, whatever the phone\'s time zone', () => {
  const tz = process.env.TZ;
  for (const zone of ['UTC', 'America/Los_Angeles', 'Pacific/Kiritimati', 'America/New_York']) {
    process.env.TZ = zone;
    assert.equal(T.addDays('2026-12-05', 0), '2026-12-05', zone);
    assert.equal(T.addDays('2026-12-05', 30), '2027-01-04', zone + ': across the new year');
    assert.equal(T.addDays('2027-03-13', 1), '2027-03-14', zone + ': across a daylight-saving change');
    assert.equal(T.addDays('2028-02-28', 1), '2028-02-29', zone + ': leap day');
    assert.equal(T.addDays('2027-01-03', -3), '2026-12-31', zone + ': backwards');
  }
  process.env.TZ = tz;
  assert.equal(T.addDays('', 3), '');
  assert.equal(T.todayKey(new Date(2026, 11, 5, 23, 59)), '2026-12-05', 'today is this phone\'s own day, late at night too');
  assert.equal(T.shortDay('2026-12-05'), 'Dec 5');
});

test('PT-U2 when the balance is due: night of, Net N, a mailed check, Other', () => {
  assert.equal(T.dueDay(flat(), '2026-12-05'), '2026-12-05');
  assert.equal(T.dueDay(flat({ bal: 'net', net: 30 }), '2026-12-05'), '2027-01-04');
  assert.equal(T.dueDay(flat({ bal: 'net' }), '2026-12-05'), '2026-12-20', 'Net 15 by default');
  assert.equal(T.dueDay(flat({ bal: 'mailed' }), '2026-12-05'), '2026-12-19', 'a mailed check: two weeks');
  assert.equal(T.dueDay(flat({ bal: 'other' }), '2026-12-05'), '', 'Other: no date, so never overdue');
});

test('PT-U3 the status pill, worked out from the terms and today', () => {
  const s = (t, today, more) => T.status(t, Object.assign({ gigDay: '2026-12-05', today }, more || {})).key;
  assert.equal(T.status(null, {}), null);
  assert.equal(s(flat(), '2026-12-01'), 'agreed');
  assert.equal(s(flat({ depIn: '2026-12-01' }), '2026-12-01'), 'deposit');
  assert.equal(s(flat({ fee: 'tbd' }), '2026-12-01'), 'tbd');
  assert.equal(s(flat(), '2026-12-05'), 'agreed', 'the night of the gig: not late yet');
  assert.equal(s(flat(), '2026-12-06'), 'overdue', 'night of, and the day after: overdue');
  assert.equal(s(flat({ bal: 'net', net: 30 }), '2026-12-06'), 'waiting', 'Net 30: waiting on the venue');
  assert.equal(s(flat({ bal: 'net', net: 30 }), '2027-01-05'), 'overdue');
  assert.equal(s(flat({ bal: 'other' }), '2027-06-01'), 'waiting', 'no due date: never overdue');
  assert.equal(s(flat({ recv: [{ cents: 30000, on: '2026-12-05' }] }), '2026-12-06'), 'overdue', 'part paid: still overdue');
  assert.equal(s(flat({ done: true }), '2026-12-06'), 'received');
  assert.equal(s(flat({ done: true }), '2026-12-06', { paidOut: true }), 'paidout');
  assert.equal(s(flat({ fee: 'none' }), '2026-12-06'), 'nofee');
  assert.equal(T.STATUS.overdue, 'Overdue');
});

test('PT-U4 agreed, received and balance, with a deposit and part payments', () => {
  const t = flat({ depIn: '2026-12-01', recv: [{ cents: 30000, on: '2026-12-05', how: 'cash' }, { cents: 10000, on: '2026-12-09', how: 'venmo' }] });
  assert.equal(T.agreed(t), 90000);
  assert.equal(T.received(t), 60000, '$200 deposit + $300 + $100');
  assert.equal(T.balance(t), 30000);
  assert.equal(T.agreed(flat({ fee: 'each', cents: 20000, players: 4 })), 80000, 'Each: per musician × players');
  assert.equal(T.agreed(flat({ fee: 'door', pct: 70, cents: 0 })), 0, 'a door deal with no guarantee: unknown');
  assert.equal(T.agreed(flat({ fee: 'door', pct: 70, cents: 30000 })), 30000, 'its guarantee');
  assert.equal(T.received(flat({ depCents: 20000 })), 0, 'a deposit not in yet counts for nothing');
  assert.equal(T.balance(flat({ recv: [{ cents: 99900 }] })), 0, 'never below zero');
});

test('PT-U5 normalize keeps only what the rules accept', () => {
  const t = T.normalize({ fee: 'barter', cents: '12.5', notes: 'x'.repeat(600), depCents: 5000, depDue: 'soon', bal: 'whenever', how: 'gold', own: { m1: 18000, m2: 0, 'a/b': 5 }, recv: [{ cents: 0 }, { cents: 100, on: 'bad' }], secret: 1, cancel: { dep: 'stolen' } });
  assert.equal(t.fee, 'flat'); assert.equal(t.cents, 13); assert.equal(t.notes.length, 500);
  assert.equal(t.depDue, ''); assert.equal(t.bal, 'night'); assert.equal(t.how, '');
  assert.deepEqual(t.own, { m1: 18000 }); assert.deepEqual(t.recv, [{ cents: 100, on: '', how: '' }]);
  assert.equal(t.secret, undefined); assert.equal(t.cancel, undefined);
  Object.keys(t).forEach((k) => assert.ok(T.KEYS.includes(k), k + ' is a key the rules allow'));
  assert.equal(T.normalize({ fee: 'tbd', cents: 5000 }).cents, 0, 'TBD has no amount');
  assert.equal(T.normalize({ fee: 'none', depCents: 5000 }).depCents, 0, 'no fee, no deposit');
  assert.equal(T.normalize({ fee: 'flat', cents: 1, depCents: 100, depIn: '2026-12-01', depDue: '2026-12-02' }).depIn, '2026-12-01');
  assert.equal(T.normalize(null), null);
  assert.equal(T.isEmpty(T.normalize({ fee: 'flat' })), true, 'opened and left blank: nothing to keep');
  assert.equal(T.isEmpty(T.normalize({ fee: 'tbd' })), false, 'TBD is an answer');
  assert.equal(T.toCents('$1,200.50'), 120050); assert.equal(T.toCents('-5'), 0); assert.equal(T.toCents('abc'), 0);
  assert.equal(T.money(120000), '$1,200'); assert.equal(T.money(120050), '$1,200.50'); assert.equal(T.inputText(90000), '900');
});

test('PT-U6 each player\'s own line: only theirs, only when it is on, and never the fee', () => {
  const t = flat({ showOwn: true, own: { sam: 18000, eli: 18000 } });
  const lines = T.lineDocs('g1', t);
  assert.deepEqual(Object.keys(lines).sort(), ['eli', 'sam']);
  assert.deepEqual(lines.sam, { gigId: 'g1', to: 'sam', cents: 18000, when: 'paid night of', v: 1 });
  assert.ok(!JSON.stringify(lines.sam).includes('90000'), 'the fee is not on a player\'s line');
  assert.deepEqual(T.lineDocs('g1', flat({ showOwn: false, own: { sam: 18000 } })), {}, 'off: no lines');
  assert.equal(T.ownText(24000, flat()), '$240 · paid night of');
  assert.equal(T.ownText(24000, flat({ bal: 'net', net: 30 })), '$240 · paid within 30 days');
  assert.equal(T.suggestOwn(flat({ cents: 100000 }), 3), 33300, 'an even split of a flat fee, whole dollars');
  assert.equal(T.suggestOwn(flat({ fee: 'each', cents: 20000 }), 5), 20000);
  assert.equal(T.suggestOwn(flat({ fee: 'tbd' }), 3), 0);
});

test('PT-U7 Needs my attention: overdue and deposit due, never for a canceled gig', () => {
  const gig = { id: 'g1', title: 'Harbor Fest', venue: 'Harbor Park', date: '2026-12-05' };
  const t = flat({ cents: 100000, depIn: '2026-11-20' });
  assert.deepEqual(T.attention(t, gig, '2026-12-05'), [], 'the night of: nothing yet');
  const a = T.attention(t, gig, '2026-12-06');
  assert.equal(a.length, 1); assert.equal(a[0].kind, 'overdue');
  assert.equal(a[0].title, 'Harbor Park hasn\u2019t paid \u2014 $800, due Dec 5');
  assert.equal(a[0].sub, 'Harbor Fest · Dec 5 · Waiting on venue');
  assert.deepEqual(T.attention(flat({ done: true }), gig, '2026-12-06'), [], 'received');
  assert.deepEqual(T.attention(t, gig, '2026-12-06', true), [], 'paid out');
  assert.deepEqual(T.attention(t, Object.assign({}, gig, { canceled: true }), '2026-12-06'), [], 'canceled');
  const dep = flat({ depDue: '2026-11-25' });
  assert.deepEqual(T.attention(dep, gig, '2026-11-21'), [], 'more than three days out: quiet');
  assert.equal(T.attention(dep, gig, '2026-11-22')[0].title, 'Deposit due from Harbor Park \u2014 $200, due Nov 25');
  assert.equal(T.attention(dep, gig, '2026-11-27')[0].title, 'Deposit due from Harbor Park \u2014 $200, was due Nov 25');
  assert.deepEqual(T.attention(flat({ depDue: '2026-11-25', depIn: '2026-11-24' }), gig, '2026-11-25'), [], 'deposit in');
});

test('PT-U8 Split gig pay pre-fill: the money received, or what was agreed', () => {
  const gig = { id: 'g1', title: 'Friday at The Anchor', venue: 'The Anchor', date: '2026-12-05' };
  assert.deepEqual(T.prefill(flat(), gig), { gigId: 'g1', venue: 'The Anchor', date: '2026-12-05', grossCents: 90000, from: 'agreed' });
  assert.equal(T.prefill(flat({ depIn: '2026-12-01', recv: [{ cents: 70000 }] }), gig).grossCents, 90000, '$200 deposit + $700');
  assert.equal(T.prefill(flat({ recv: [{ cents: 50000 }] }), gig).from, 'received');
});

test('PT-U9 the Payment card summary', () => {
  const lines = T.summary(flat({ cents: 120000, depCents: 30000, depIn: '2026-12-05', how: 'check', collects: 'm1' }), { gigDay: '2026-12-19', today: '2026-12-10' }, { m1: 'Pat' });
  assert.deepEqual(lines, ['$1,200 flat · paid night of · check', 'Deposit $300 ✓ Dec 5 · balance $900', 'Collects: Pat']);
  const late = T.summary(flat({ depCents: 0 }), { gigDay: '2026-12-05', today: '2026-12-08' }, {});
  assert.ok(late.includes('$900 due Dec 5'));
  assert.ok(T.summary(flat({ cancel: { dep: 'fee', cents: 15000 } }), {}, {}).some((l) => /cancellation fee/.test(l)));
});
