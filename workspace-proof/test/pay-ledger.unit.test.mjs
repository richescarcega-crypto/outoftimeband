// Unit tests for PAY-SHARES / PAY-REIMB / PAY-SETTLE: shares, fractional shares, flat amounts, reimbursements,
// payments, balances, settle-up and the year's report (js/oot-money.js + js/oot-pay-ledger.js). Fictional band.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const M = require('../../js/oot-money.js');
const L = require('../../js/oot-pay-ledger.js');

const sum = (a) => a.reduce((x, y) => x + y, 0);
const ROSTER = [{ id: 'rich', name: 'Rich' }, { id: 'amy', name: 'Amy' }, { id: 'sam', name: 'Sam' }, { id: 'jo', name: 'Jo' }];

// Saturday's gig: $800 gross; $60 bar tab; Sam paid $40 gas for the PA run (paid back to him); Dee subs for Jo at a flat
// $150; Sam gets 1.5 shares for bringing the PA and running sound.
function harbor(extra) {
  const lineup = [
    { id: 'rich', name: 'Rich', shares: 1 },
    { id: 'amy', name: 'Amy', shares: 1 },
    { id: 'sam', name: 'Sam', shares: 1.5, note: 'PA + sound' },
    { id: 'sub-dee', name: 'Dee', flat: 15000, sub: true }
  ];
  const sp = M.shareSplit(70000, lineup);
  lineup.forEach((p, i) => { p.cents = sp.cents[i]; });
  return Object.assign({ id: 'g1', date: '2026-11-28', venue: 'Harbor Hall', gross: 800, exp: 100, v: 2, lineup,
    costs: [{ label: 'Bar tab', cents: 6000, paidBy: '' }, { label: 'Gas for the PA run', cents: 4000, paidBy: 'sam', paidByName: 'Sam' }] }, extra || {});
}

test('PS1 equal shares give exactly the old equal split (leftover cents one each in roster order)', () => {
  for (let c = -2003; c <= 2003; c += 7) {
    for (let n = 1; n <= 8; n++) {
      const lineup = Array.from({ length: n }, () => ({ shares: 1 }));
      assert.deepEqual(M.shareSplit(c, lineup).cents, M.split(c, n), c + ' over ' + n);
    }
  }
});

test('PS2 fractional shares: 1.5 shares for PA + sound; parts always add back to the exact net', () => {
  const s = M.shareSplit(50000, [{ shares: 1 }, { shares: 1 }, { shares: 1.5 }, { shares: 1 }]);
  assert.deepEqual(s.cents, [11112, 11111, 16666, 11111]);
  assert.equal(sum(s.cents), 50000);
  assert.equal(s.shares, 4.5);
  assert.equal(s.perShare, 11111);
  // Every amount, every mix of shares from ¼ to 3: the parts add up and nobody is more than a cent off their exact part.
  const mixes = [[1, 1.5], [0.5, 1, 1], [0.25, 2, 3, 1], [1, 1, 1, 1, 1.75], [2, 1, 1, 1, 1, 1, 1, 0.5]];
  for (const mix of mixes) {
    for (let c = -5003; c <= 100003; c += 997) {
      const r = M.shareSplit(c, mix.map((x) => ({ shares: x })));
      assert.equal(sum(r.cents), c, mix + ' ' + c);
      const U = sum(mix);
      r.cents.forEach((v, i) => assert.ok(Math.abs(v - c * mix[i] / U) < 1, 'within a cent'));
    }
  }
});

test('PS3 flat amounts come off the top before the share split; zero or blank shares get nothing', () => {
  const s = M.shareSplit(70000, [{ shares: 1 }, { shares: 1 }, { shares: 1.5 }, { flat: 15000 }, { shares: 0 }, { shares: '' }]);
  assert.equal(s.flatTotal, 15000);
  assert.equal(s.pool, 55000);
  assert.deepEqual(s.cents, [15715, 15714, 23571, 15000, 0, 0]);
  assert.equal(sum(s.cents), 70000);
  // Flat amounts bigger than the net: the share-holders carry the loss, still exact.
  const loss = M.shareSplit(10000, [{ flat: 15000 }, { shares: 1 }, { shares: 1 }]);
  assert.deepEqual(loss.cents, [15000, -2500, -2500]);
  // Nobody holds a share: what's left is reported, not handed to anyone.
  const none = M.shareSplit(20000, [{ flat: 15000 }]);
  assert.equal(none.unallocated, 5000);
});

test('PS4 a payout logged with who played keeps its frozen amounts when the roster changes; others (subs, former members) listed', () => {
  const e = harbor();
  const before = M.payout([e], ROSTER);
  assert.equal(before.entries[0].basis, 'lineup');
  assert.deepEqual(before.entries[0].shares, [15715, 15714, 23571, 0]);
  assert.deepEqual(before.entries[0].others, [{ memberId: 'sub-dee', name: 'Dee', cents: 15000, sub: true }]);
  assert.equal(before.netTotal, 70000);
  // Amy leaves and a new member joins: nothing about Saturday moves.
  const after = M.payout([e], [{ id: 'rich' }, { id: 'sam' }, { id: 'new' }]);
  assert.deepEqual(after.entries[0].shares, [15715, 23571, 0]);
  assert.deepEqual(after.entries[0].others.map((x) => [x.memberId, x.cents]), [['amy', 15714], ['sub-dee', 15000]]);
  // Amounts changed afterwards (outside the app): worked out again from the shares, and flagged.
  const edited = M.payout([Object.assign(harbor(), { gross: 900 })], ROSTER).entries[0];
  assert.equal(edited.recomputed, true);
  assert.equal(sum(edited.shares) + 15000, 80000);
});

test('PS5 old r968-shaped payouts read and total exactly as before; payment and reimbursement records are not payouts', () => {
  const old = [{ gross: 100.10, exp: 90.05 }, { gross: 100, exp: 0 }, { gross: 0.01, exp: 0 }];
  const p = M.payout(old.concat([{ kind: 'payment', to: 'a', cents: 500, gross: 0, exp: 0, venue: 'Payment to A' }, { kind: 'adjust', to: 'a', cents: 900, gross: 0, exp: 0, venue: 'Strings' }]), [{}, {}, {}]);
  assert.equal(p.entries.length, 3);
  assert.equal(p.netTotal, 1005 + 10000 + 1);
  assert.deepEqual(p.memberTotals, [335 + 3334 + 1, 335 + 3333, 335 + 3333]);
  assert.deepEqual(p.entries.map((r) => r.basis), ['live', 'live', 'live']);
  // A moved payout still keeps its reconciled split (MIG5b).
  const stored = { basis: 'r968', count: 2, netCents: 1000, shares: [{ memberId: 'a', name: 'Ann', cents: 500 }, { memberId: 'b', name: 'Bo', cents: 500 }] };
  assert.equal(M.payout([{ gross: 10, exp: 0, split: stored }], [{ id: 'a' }]).entries[0].basis, 'kept');
});

test('PS6 balances: pay and reimbursements owed, marking paid, settle up zeroes it', () => {
  const g = harbor();
  let led = L.ledger([g], ROSTER);
  const sam = () => led.byId.sam;
  assert.equal(sam().pay, 23571);
  assert.equal(sam().reimb, 4000, 'the gas is paid back to Sam, apart from his pay');
  assert.equal(sam().balance, 27571);
  assert.equal(L.balanceText(sam()), 'Band owes Sam $275.71');
  assert.equal(led.byId['sub-dee'].balance, 15000);
  assert.equal(led.byId.jo.balance, 0, 'Jo did not play');
  assert.equal(led.pays.g1.status, 'owed');
  assert.equal(led.pays.g1.unpaid, 4);
  // Rich pays Dee and Amy for the gig, and gives Sam $200 cash toward his.
  const pays = [
    { id: 'p1', kind: 'payment', to: 'sub-dee', toName: 'Dee', cents: 15000, method: 'cash', forPay: 'g1', date: '2026-11-28' },
    { id: 'p2', kind: 'payment', to: 'amy', toName: 'Amy', cents: 15714, method: 'venmo', forPay: 'g1', date: '2026-11-29' },
    { id: 'p3', kind: 'payment', to: 'sam', toName: 'Sam', cents: 20000, method: 'cash', forPay: 'g1', date: '2026-11-29' }
  ];
  led = L.ledger([g].concat(pays), ROSTER);
  assert.equal(sam().balance, 7571);
  assert.equal(led.pays.g1.people.find((x) => x.id === 'sam').status, 'part');
  assert.equal(led.pays.g1.people.find((x) => x.id === 'amy').status, 'paid');
  assert.equal(led.pays.g1.status, 'part');
  // A reimbursement not from a gig: Sam bought a mic cable for the band.
  const cable = { id: 'a1', kind: 'adjust', type: 'reimb', to: 'sam', toName: 'Sam', cents: 1000, label: 'Mic cable', venue: 'Mic cable', gross: 0, exp: 0, date: '2026-12-01' };
  led = L.ledger([g, cable].concat(pays), ROSTER);
  assert.equal(sam().balance, 8571);
  assert.equal(sam().reimb, 5000);
  // Settle up: one Zelle for the whole balance zeroes it and marks the gig and the cable paid.
  const settle = { id: 'p4', kind: 'payment', to: 'sam', toName: 'Sam', cents: 8571, method: 'zelle', date: '2026-12-02' };
  led = L.ledger([g, cable, settle].concat(pays), ROSTER);
  assert.equal(sam().balance, 0);
  assert.equal(L.balanceText(sam(), true), 'You’re all square');
  assert.deepEqual(sam().items.map((i) => i.status), ['paid', 'paid']);
  assert.equal(led.byId.rich.balance, 15715, 'Rich has not paid himself yet');
});

test('PS7 a payment with no gig pays off the oldest first; overpaying or a loss shows who owes the band', () => {
  const g2 = Object.assign(harbor(), { id: 'g2', date: '2026-12-05' });
  const led = L.ledger([harbor(), g2, { id: 'x', kind: 'payment', to: 'amy', cents: 20000, date: '2026-12-06' }], ROSTER);
  assert.deepEqual(led.byId.amy.items.map((i) => [i.payId, i.status]), [['g1', 'paid'], ['g2', 'part']]);
  const over = L.ledger([harbor(), { id: 'x', kind: 'payment', to: 'amy', cents: 20000, date: '2026-12-06' }], ROSTER);
  assert.equal(over.byId.amy.balance, -4286);
  assert.equal(L.balanceText(over.byId.amy), 'Amy owes the band $42.86');
  // The member pays it back (a negative payment: from them to the band) → square.
  const back = L.ledger([harbor(), { id: 'x', kind: 'payment', to: 'amy', cents: 20000, date: '2026-12-06' }, { id: 'y', kind: 'payment', to: 'amy', cents: -4286, date: '2026-12-07' }], ROSTER);
  assert.equal(back.byId.amy.balance, 0);
});

test('PS8 older payouts count in reports but owe nothing (paid before tracking)', () => {
  const old = { id: 'o1', date: '2026-03-14', venue: 'Old Mill', gross: 400, exp: 0 };
  const led = L.ledger([old, harbor()], ROSTER);
  assert.equal(led.byId.jo.balance, 0);
  assert.equal(led.byId.rich.balance, 15715);
  const rep = L.report([old, harbor()], ROSTER, { year: 2026 });
  const jo = rep.people.find((p) => p.id === 'jo');
  assert.equal(jo.total.pay, 10000);
  assert.equal(jo.untracked, 10000);
  assert.equal(jo.months[2].pay, 10000);
});

test('PS9 the year report: pay and reimbursements apart, per month and per person, exact to the cent; .csv and text', () => {
  const entries = [harbor(),
    { id: 'p3', kind: 'payment', to: 'sam', toName: 'Sam', cents: 27571, method: 'venmo', forPay: 'g1', date: '2026-11-29' },
    { id: 'a1', kind: 'adjust', type: 'reimb', to: 'sam', toName: 'Sam', cents: 1000, label: 'Mic cable', date: '2026-12-01' },
    { id: 'n1', date: '2025-12-31', venue: 'New Year Eve-ish', gross: 400, exp: 0 }];
  assert.deepEqual(L.years(entries, 2026), [2026, 2025]);
  const rep = L.report(entries, ROSTER, { year: 2026, personId: 'sam' });
  assert.equal(rep.people.length, 1);
  const s = rep.people[0];
  assert.deepEqual(s.total, { pay: 23571, reimb: 5000, paid: 27571 });
  assert.deepEqual(s.months[10], { pay: 23571, reimb: 4000, paid: 27571 });
  assert.deepEqual(s.months[11], { pay: 0, reimb: 1000, paid: 0 });
  const all = L.report(entries, ROSTER, { year: 2026 });
  assert.deepEqual(all.people.map((p) => p.name), ['Rich', 'Amy', 'Sam', 'Dee']);
  assert.equal(all.total.pay, 70000, 'everyone\'s pay adds up to the net');
  assert.equal(all.total.reimb, 5000);
  const csv = L.csv(entries, ROSTER, { year: 2026, personId: 'sam' });
  assert.ok(csv.startsWith('﻿Date,Person,Type,Gig or note,Shares,Amount,How paid\r\n'));
  assert.match(csv, /2026-11-28,Sam,Pay,Harbor Hall \(PA \+ sound\),1\.5 shares,235\.71,\r\n/);
  assert.match(csv, /2026-11-28,Sam,Reimbursement,Gas for the PA run · Harbor Hall,,40\.00,\r\n/);
  assert.match(csv, /2026-11-29,Sam,Payment,,,275\.71,Venmo\r\n/);
  assert.match(csv, /,Sam,235\.71,50\.00,275\.71,10\.00\r\n/);
  const dee = L.csv(entries, ROSTER, { year: 2026, personId: 'sub-dee' });
  assert.match(dee, /2026-11-28,Dee \(sub\),Pay,Harbor Hall,Flat \$150\.00,150\.00,/);
  const text = L.reportText(entries, ROSTER, { year: 2026, personId: 'sam', band: 'Harbor Street Band' });
  assert.match(text, /^Harbor Street Band — Pay report 2026/);
  assert.match(text, /Nov: pay \$235\.71, paid back \$40\.00, paid \$275\.71/);
  assert.match(text, /2026 total: pay \$235\.71, reimbursements \$50\.00, paid \$275\.71/);
  assert.match(text, /Now: Band owes Sam \$10\.00/);
  assert.doesNotMatch(text, /tax|1099|IRS/i, 'no tax advice in the app');
  const gt = L.gigText(harbor(), ROSTER, { dateLabel: 'Sat, Nov 28' });
  assert.match(gt, /Gross \$800\.00 − expenses \$100\.00 = \$700\.00/);
  assert.match(gt, /• Sam: \$235\.71 \(1\.5 shares, PA \+ sound\) \+ \$40\.00 paid back/);
  assert.match(gt, /• Dee \(sub\): \$150\.00 \(Flat \$150\.00\)/);
});

test('PS10 .csv text cells are guarded against spreadsheet formulas', () => {
  const e = Object.assign(harbor(), { venue: '=HYPERLINK("x")' });
  const csv = L.csv([e], ROSTER, { year: 2026, personId: 'rich' });
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
  // PAY-FIX (Dec 10): the Date column is a guarded cell too, and a sub's name with a comma stays one quoted cell.
  const d = Object.assign(harbor(), { date: '2026-11-28,=HYPERLINK("x")' });
  d.lineup[3].name = 'Dee, Jr';
  const all = L.csv([d], ROSTER, { year: 2026 });
  assert.ok(all.includes('"2026-11-28,=HYPERLINK(""x"")",'), 'date quoted as one cell');
  assert.ok(all.includes(',"Dee, Jr (sub)",'), 'sub name quoted whole');
  for (const line of all.replace(/^﻿/, '').trim().split('\r\n').filter((l) => l.startsWith('"2026') || l.startsWith(',"Dee'))) {
    const cells = [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1]).slice(0, line.startsWith(',') ? 6 : 7);
    assert.equal(cells.join(','), line, 'columns intact: ' + line);
    assert.ok(cells.every((c) => !/^=/.test(c)), 'no cell starts with a formula: ' + line);
  }
});

test('PS13 saved amounts can\'t tilt a split; a person listed twice counts once; costs must fit the expenses (PAY-FIX)', () => {
  // Saved cents that add up to the net but favour one person: the shares decide, and it is flagged.
  const tilt = { id: 't1', date: '2026-12-01', venue: 'Pier', gross: 300, exp: 0, v: 2,
    lineup: [{ id: 'rich', name: 'Rich', shares: 1, cents: 29800 }, { id: 'amy', name: 'Amy', shares: 1, cents: 100 }, { id: 'sam', name: 'Sam', shares: 1, cents: 100 }] };
  const lu = M.lineupCents(tilt);
  assert.deepEqual(lu.rows.map((r) => r.cents), [10000, 10000, 10000]);
  assert.equal(lu.recomputed, true);
  assert.equal(L.ledger([tilt], ROSTER).byId.rich.balance, 10000);
  // A musician's payout (no saved amounts): an equal split, not flagged.
  const plain = { ...tilt, id: 't2', lineup: tilt.lineup.map(({ id, name }) => ({ id, name, shares: 1 })) };
  assert.deepEqual(M.lineupCents(plain).rows.map((r) => r.cents), [10000, 10000, 10000]);
  assert.equal(M.lineupCents(plain).recomputed, false);
  // Listed twice: counted once.
  const twice = { ...plain, id: 't3', lineup: [{ id: 'rich', name: 'Rich', shares: 1 }, { id: 'amy', name: 'Amy', shares: 1 }, { id: 'rich', name: 'Rich', shares: 1 }] };
  assert.deepEqual(M.lineupCents(twice).rows.map((r) => [r.id, r.cents]), [['rich', 15000], ['amy', 15000]]);
  // The app's own amounts are unchanged (Harbor Hall, logged by the leader).
  assert.equal(M.lineupCents(harbor()).recomputed, false);
  assert.equal(L.ledger([harbor()], ROSTER).byId.sam.balance, 23571 + 4000);
  // A cost bigger than the expenses taken off the top isn't paid back (the attack: $500 "gas" on a $0-expense gig).
  const claim = { ...plain, id: 't4', costs: [{ label: 'Gas', cents: 50000, paidBy: 'amy' }] };
  assert.equal(L.ledger([claim], ROSTER).byId.amy.balance, 10000);
});

test('PS11 paid-back requests: waiting and declined owe nothing; approved is a reimbursement; added to a payout it rides on that payout', () => {
  const req = (x) => Object.assign({ id: 'rq1', kind: 'request', to: 'amy', toName: 'Amy', cents: 2499, label: 'PA cable', date: '2026-12-01', venue: 'Paid back: PA cable', gross: 0, exp: 0 }, x);
  const all = (r, more) => [harbor(), r].concat(more || []);
  assert.equal(L.ledger(all(req({ status: 'waiting' })), ROSTER).byId.amy.reimb, 0);
  assert.equal(L.requestState(req({ status: 'waiting' })).text, 'Waiting for approval');
  assert.equal(L.ledger(all(req({ status: 'declined', declineReason: 'spare' })), ROSTER).byId.amy.reimb, 0);
  assert.equal(L.requestState(req({ status: 'declined', declineReason: 'we have a spare' })).text, 'Declined: we have a spare');
  // Approve and pay now: owed, then paid by a payment for the request.
  let led = L.ledger(all(req({ status: 'approved' })), ROSTER);
  assert.equal(led.byId.amy.reimb, 2499);
  assert.equal(L.requestState(req({ status: 'approved' }), led, all(req({ status: 'approved' }))).text, 'Approved · owed');
  const paid = all(req({ status: 'approved' }), [{ id: 'pm', kind: 'payment', to: 'amy', cents: 2499, method: 'venmo', forPay: 'rq1', date: '2026-12-02' }]);
  led = L.ledger(paid, ROSTER);
  assert.equal(L.requestState(req({ status: 'approved' }), led, paid).state, 'paid');
  assert.equal(led.byId.amy.balance, 15714, 'only her gig pay left');
  // Approve with the next gig pay: added to the payout as Amy's paid-back line; cleared when that line is paid.
  const g2 = Object.assign(harbor(), { id: 'g2', date: '2026-12-05', exp: 100 + 24.99, costs: harbor().costs.concat([{ label: 'PA cable', cents: 2499, paidBy: 'amy', paidByName: 'Amy', requestId: 'rq1' }]) });
  const sp = M.shareSplit(M.netCents(g2), g2.lineup); g2.lineup.forEach((p, i) => { p.cents = sp.cents[i]; });
  const added = req({ status: 'added', next: true, inPay: 'g2' });
  let list = [g2, added];
  led = L.ledger(list, ROSTER);
  assert.equal(led.byId.amy.reimb, 2499, 'counted once, on the payout');
  assert.equal(led.pays.g2.people.find((x) => x.id === 'amy').reimb, 2499);
  assert.equal(L.requestState(added, led, list).text, 'Approved · added to Harbor Hall pay');
  list = list.concat([{ id: 'pm2', kind: 'payment', to: 'amy', cents: led.pays.g2.people.find((x) => x.id === 'amy').due, method: 'zelle', forPay: 'g2', date: '2026-12-06' }]);
  led = L.ledger(list, ROSTER);
  assert.equal(L.requestState(added, led, list).text, 'Paid back with Harbor Hall');
  // Every report keeps it a reimbursement, never pay.
  const rep = L.report(list, ROSTER, { year: 2026, personId: 'amy' });
  assert.equal(rep.people[0].total.reimb, 2499);
  assert.match(L.csv(list, ROSTER, { year: 2026, personId: 'amy' }), /2026-12-05,Amy,Reimbursement,PA cable · Harbor Hall,,24\.99,/);
});

test('PS12 pay links: Venmo, Cash App and PayPal with the person, amount and note; nothing for Zelle', () => {
  const links = L.payLinks({ venmo: '@sam-drums', cashapp: '$samd', paypal: 'paypal.me/samdrums', zelle: '555-0101' }, 27571, 'Pier St Hall 12/12 + PA cable');
  assert.deepEqual(links.map((l) => [l.method, l.url]), [
    ['venmo', 'https://venmo.com/sam-drums?txn=pay&amount=275.71&note=Pier%20St%20Hall%2012%2F12%20%2B%20PA%20cable'],
    ['cashapp', 'https://cash.app/$samd/275.71'],
    ['paypal', 'https://paypal.me/samdrums/275.71USD']
  ]);
  assert.deepEqual(L.payLinks({ zelle: 'sam@example.test' }, 100, ''), []);
  assert.equal(L.methodLabel('cashapp'), 'Cash App');
});

// ── PAY-PRIVATE (Rich, Dec 24: "Members should only see their own pay") ───────────────────────────────────────────
// Each person's phone reads only their own parts (payShares) and the pay made out to them; from those alone it must
// work out exactly what the bandleader's phone shows for them, and nothing about anyone else.
function bandLog() {
  return [
    harbor({ createdBy: 'rich', createdAt: 10 }),
    { id: 'old1', date: '2026-10-03', venue: 'Elks Lodge', gross: 400, exp: 0 },   // before who-played: today's roster, untracked
    { id: 'pm1', kind: 'payment', to: 'sam', toName: 'Sam', cents: 20000, method: 'cash', forPay: 'g1', date: '2026-11-29', venue: 'Payment to Sam', gross: 0, exp: 0 },
    { id: 'pm2', kind: 'payment', to: 'sub-dee', toName: 'Dee', cents: 15000, method: 'venmo', forPay: 'g1', date: '2026-11-29', venue: 'Payment to Dee', gross: 0, exp: 0 },
    { id: 'aj1', kind: 'adjust', type: 'reimb', to: 'amy', toName: 'Amy', cents: 2500, label: 'Strings', venue: 'Strings', date: '2026-12-01', gross: 0, exp: 0 },
    { id: 'rq1', kind: 'request', status: 'approved', to: 'jo', toName: 'Jo', cents: 1850, label: 'Cable', venue: 'Paid back: Cable', date: '2026-12-02', gross: 0, exp: 0 },
    { id: 'g2', date: '2026-12-05', venue: 'Pier Street', gross: 300, exp: 0, v: 2, createdBy: 'rich', createdAt: 20,
      lineup: [{ id: 'rich', name: 'Rich', shares: 1 }, { id: 'amy', name: 'Amy', shares: 1 }],
      edits: [{ at: 30, by: 'rich', byName: 'Rich', reason: 'Sam left early', changes: { gross: [400, 300] }, cents: { sam: [13333, null], amy: [13333, 15000] } }] }
  ];
}
function ownView(all, personId) {
  const parts = Object.values(L.shareDocs(all, ROSTER)).filter((d) => d.to === personId).map(L.shareEntry);
  return all.filter((e) => e.to === personId).concat(parts);
}

test('PP1 each person\'s own parts and payments give the bandleader\'s numbers for them, to the cent', () => {
  const all = bandLog(), full = L.ledger(all, ROSTER);
  for (const id of ['rich', 'amy', 'sam', 'jo', 'sub-dee']) {
    const mine = L.ledger(ownView(all, id), ROSTER).byId[id], lead = full.byId[id];
    for (const k of ['pay', 'reimb', 'paid', 'balance']) assert.equal(mine[k], lead[k], id + ' ' + k);
    assert.deepEqual(mine.items.map((i) => [i.payId, i.due, i.paid, i.status, i.shares || '', i.why || '']), lead.items.map((i) => [i.payId, i.due, i.paid, i.status, i.shares || '', i.why || '']), id + ' items');
    const yr = 2026, a = L.report(ownView(all, id), ROSTER, { year: yr, personId: id }).people[0], b = L.report(all, ROSTER, { year: yr, personId: id }).people[0];
    assert.deepEqual(a, b, id + ' report');
  }
  assert.equal(full.byId.sam.balance, 23571 + 4000 - 20000, 'Sam: 1.5 shares + gas paid back − $200 cash');
});

test('PP2 a part holds one person\'s own pay and never the gross, the expenses or anyone else\'s amount', () => {
  const docs = L.shareDocs(bandLog(), ROSTER);
  const sam = docs['g1_sam'];
  assert.deepEqual(Object.keys(sam).sort(), ['createdAt', 'createdBy', 'date', 'edits', 'note', 'pay', 'payId', 'reimb', 'shares', 'sub', 'to', 'toName', 'tracked', 'v', 'venue']);
  assert.equal(sam.pay, 23571); assert.equal(sam.shares, '1.5 shares'); assert.equal(sam.note, 'PA + sound');
  assert.deepEqual(sam.reimb, [{ label: 'Gas for the PA run · Harbor Hall', cents: 4000 }]);
  for (const d of Object.values(docs)) {
    const t = JSON.stringify(d);
    assert.ok(!/"gross"|"exp"|"lineup"|"costs"|"split"/.test(t), d.payId + '_' + d.to + ': nothing of the payout\'s totals');
    for (const other of ROSTER.map((m) => m.id).concat('sub-dee').filter((x) => x !== d.to)) assert.ok(!t.includes('"' + other + '"') || d.createdBy === other || (d.edits || []).some((e) => e.by === other), d.payId + '_' + d.to + ' names ' + other + ' only as who logged or changed it');
  }
  // The Bar tab ($60, taken off the top) is in nobody's part.
  assert.ok(!JSON.stringify(docs).includes('Bar tab'));
  // An older payout: everyone on today's roster has a part, untracked (paid before tracking began), as Pay showed it.
  assert.deepEqual(['rich', 'amy', 'sam', 'jo'].map((id) => [docs['old1_' + id].pay, docs['old1_' + id].tracked]), [[10000, false], [10000, false], [10000, false], [10000, false]]);
  // A change that took Sam off a payout reaches him: a part with no pay and only his own line of the change.
  assert.equal(docs['g2_sam'].pay, null);
  assert.deepEqual(docs['g2_sam'].edits, [{ at: 30, by: 'rich', byName: 'Rich', reason: 'Sam left early', cents: { sam: [13333, null] } }]);
  assert.deepEqual(docs['g2_amy'].edits[0].cents, { amy: [13333, 15000] }, 'Amy sees her own change, not Sam\'s');
  assert.equal(docs['g2_jo'], undefined, 'Jo wasn\'t on it');
  // Payments, reimbursements and requests are not parts (each person reads their own directly).
  assert.ok(!Object.keys(docs).some((k) => /^(pm|aj|rq)/.test(k)));
});

test('PP3 a part read back from the database is the same part (no endless rewrites); a changed one is not', () => {
  const d = L.shareDocs(bandLog(), ROSTER)['g1_sam'];
  const back = JSON.parse(JSON.stringify(d)); back.reimb = back.reimb.map((r) => ({ cents: r.cents, label: r.label }));
  assert.ok(L.sameShare(d, Object.fromEntries(Object.entries(back).reverse())));
  assert.ok(!L.sameShare(d, { ...back, pay: 23572 }));
  assert.ok(!L.sameShare(d, undefined));
  assert.equal(L.shareEntry(d).id, 'g1'); assert.equal(L.shareEntry(d).kind, 'share');
});
