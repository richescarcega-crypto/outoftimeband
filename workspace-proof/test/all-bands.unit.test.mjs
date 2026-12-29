// ALL-BANDS-CAL: clashes across one musician's bands, and what another band may be told (js/oot-all-bands.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const A = createRequire(import.meta.url)('../../js/oot-all-bands.js');
const it = (key, kind, date, start, end, more) => ({ key, bandId: kind === 'personal' ? '' : 'b' + key[0], kind, date, start: start || '', end: end || '', title: 'T' + key, ...more });
const got = (want, mine) => A.clashes(want, mine).map((c) => c.item.key + ':' + c.level).join(' ');

test('ALLB1 times as the app writes them', () => {
  assert.deepEqual(['6:00 PM', '18:00', '6 PM', '12:15 AM', '12:00 PM', '', 'TBD', '13:00 PM', '25:00', '7'].map(A.mins), [1080, 1080, 1080, 15, 720, null, null, null, null, null]);
});
test('ALLB2 two gigs the same night overlap; a wedding at noon and a club at nine only share the day', () => {
  const gig = it('1a', 'gig', '2027-01-09', '6:00 PM');
  assert.equal(got(gig, [it('2a', 'gig', '2027-01-09', '8:00 PM')]), '2a:overlap');
  assert.equal(got(it('1b', 'gig', '2027-01-09', '11:00 AM'), [it('2b', 'gig', '2027-01-09', '9:00 PM')]), '2b:near');
  assert.equal(got(gig, [it('2c', 'gig', '2027-01-10', '6:00 PM')]), '');
});
test('ALLB3 past midnight: a late set reaches the next morning, and the last day of a month and a year', () => {
  assert.equal(got(it('p1', 'personal', '2027-01-01', '12:30 AM', '2:00 AM'), [it('2a', 'gig', '2026-12-31', '9:00 PM')]), '2a:overlap');
  assert.equal(got(it('1a', 'rehearsal', '2027-01-09', '10:00 PM', '1:00 AM'), [it('2a', 'rehearsal', '2027-01-10', '12:30 AM', '2:00 AM')]), '2a:overlap');
});
test('ALLB4 a missing time is never called a clash or a free day; times that only touch are fine', () => {
  assert.equal(got(it('1a', 'gig', '2027-01-09'), [it('2a', 'gig', '2027-01-09', '8:00 PM')]), '2a:day');
  assert.equal(got(it('1a', 'rehearsal', '2027-01-09', '6:00 PM', '8:00 PM'), [it('2a', 'rehearsal', '2027-01-09', '20:00', '22:00')]), '2a:near');
  assert.equal(got(it('1a', 'gig', '2027-01-09', '6:00 PM'), [it('p1', 'personal', '2027-01-09')]), 'p1:overlap', 'an all-day personal event');
});
test('ALLB5 canceled dates and the date being moved do not count; the worst comes first', () => {
  const moving = it('1a', 'gig', '2027-01-09', '6:00 PM');
  assert.equal(got(moving, [moving, it('2a', 'gig', '2027-01-09', '6:00 PM', '', { canceled: true })]), '');
  assert.equal(got(moving, [it('2a', 'rehearsal', '2027-01-09', '10:00 AM', '11:00 AM'), it('3a', 'gig', '2027-01-09'), it('4a', 'gig', '2027-01-09', '7:00 PM')]), '4a:overlap 3a:day 2a:near');
});
test('ALLB6 another band is given the date and times only: no band, title or kind; not its own dates, canceled or past ones; nothing without a yes', () => {
  const mine = [it('1a', 'gig', '2027-01-09', '6:00 PM'), it('2a', 'rehearsal', '2027-01-10', '7:00 PM', '9:00 PM'), it('2b', 'gig', '2026-12-01', '6:00 PM'), it('2c', 'gig', '2027-02-01', '6:00 PM', '', { canceled: true }), it('p1', 'personal', '2027-01-11')];
  assert.deepEqual(A.busyFor(mine, ['b1', 'b2'], '2026-12-29'), { b1: { '2a': { date: '2027-01-10', start: '7:00 PM', end: '9:00 PM' } }, b2: { '1a': { date: '2027-01-09', start: '6:00 PM', end: '' } } });
  assert.deepEqual(A.busyFor(mine, [], '2026-12-29'), {});
});
