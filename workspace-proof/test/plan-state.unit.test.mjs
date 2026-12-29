import test from 'node:test';
import assert from 'node:assert/strict';
import { bandState, price, addDays, addMonths } from '../billing/plan-state.mjs';

const at = (p, d) => { const s = bandState(p, d); return [s.state, s.can.see, s.can.change, s.can.download, s.until]; };

test('PLAN1 the price: first band $9, each extra $3; by the year $90 and $30', () => {
  assert.deepEqual([0, 1, 2, 3, 5].map((n) => price(n)), [0, 9, 12, 15, 21]);
  assert.deepEqual([1, 2, 5].map((n) => price(n, 'year')), [90, 120, 210]);
  for (const bad of [[-1], [1.5], [1, 'week']]) assert.throws(() => price(...bad));
});

test('PLAN2 paid through its last day, then 90 days read-only, then hidden until 12 months; the owner can still download', () => {
  const p = { paidThrough: '2027-01-31' };
  assert.deepEqual(at(p, '2027-01-31'), ['paid', true, true, true, '2027-01-31']);
  assert.deepEqual(at(p, '2027-02-01'), ['read-only', true, false, true, '2027-05-01']);
  assert.deepEqual(at(p, '2027-05-01').slice(0, 2), ['read-only', true]);
  assert.deepEqual(at(p, '2027-05-02'), ['hidden', false, false, true, '2028-01-31']);
  assert.equal(bandState(p, '2028-02-01').state, 'past-keeping');
});

test('PLAN3 paying again brings the band back exactly as it was, from any ended state', () => {
  for (const d of ['2027-03-01', '2027-09-01', '2028-02-01']) assert.equal(bandState({ paidThrough: addMonths(d, 1) }, d).state, 'paid');
});

test('PLAN4 the trial: 30 days, 30 more if no gig was played; paying during it loses no days', () => {
  const t = { trialStart: '2027-03-01', gigPlayed: true };
  assert.equal(bandState(t, '2027-03-30').state, 'trial'); assert.equal(bandState(t, '2027-03-31').state, 'read-only');
  assert.equal(bandState({ trialStart: '2027-03-01' }, '2027-04-29').state, 'trial');
  assert.equal(bandState({ trialStart: '2027-03-01' }, '2027-04-30').state, 'read-only');
  assert.equal(bandState({ trialStart: '2027-03-01', paidThrough: '2027-03-10' }, '2027-03-20').state, 'trial');
});

test('PLAN5 the owner is told 30 and 7 days before; the original band never ends; bad dates stop', () => {
  const p = { paidThrough: '2027-01-31' };
  assert.deepEqual(['2027-12-31', '2028-01-01', '2028-01-24', '2028-01-31'].map((d) => bandState(p, d).notice), ['', 'delete-in-30', 'delete-in-7', 'delete-in-7']);
  assert.equal(bandState({ free: true }, '2040-01-01').state, 'free');
  for (const bad of [[{}, '2027-01-01'], [p, '2027-02-30'], [{ paidThrough: 'soon' }, '2027-01-01']]) assert.throws(() => bandState(...bad));
  assert.deepEqual([addMonths('2027-01-31', 1), addMonths('2028-02-29', 12), addDays('2027-12-31', 1)], ['2027-02-28', '2029-02-28', '2028-01-01']);
});
