// Unit tests for js/oot-availability.js (personal unavailability and band blackouts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const AV = require(path.join(__dirname, '../../js/oot-availability.js'));
const blk = (date, extra) => Object.assign({ type: 'blackout', date, scope: 'member', memberId: 'a3' }, extra || {});
const opt = (date, startTime, endTime) => ({ date, startTime, endTime });

test('AV1 overlaps: same date; all-day vs timed; touching ends do not overlap', () => {
  assert.equal(AV.overlaps(blk('2026-12-03'), opt('2026-12-03', '19:00', '21:00')), true, 'all day');
  assert.equal(AV.overlaps(blk('2026-12-02'), opt('2026-12-03', '19:00', '21:00')), false, 'day before');
  assert.equal(AV.overlaps(blk('2026-12-04'), opt('2026-12-03', '19:00', '21:00')), false, 'day after');
  assert.equal(AV.overlaps(blk('2026-12-03', { startTime: '18:00', endTime: '23:00' }), opt('2026-12-03', '19:00', '21:00')), true, 'evening');
  assert.equal(AV.overlaps(blk('2026-12-03', { endTime: '19:00' }), opt('2026-12-03', '19:00', '21:00')), false, 'until 7 PM, rehearsal at 7 PM');
  assert.equal(AV.overlaps(blk('2026-12-03', { startTime: '21:00' }), opt('2026-12-03', '19:00', '21:00')), false, 'from 9 PM, rehearsal ends 9 PM');
  assert.equal(AV.overlaps(blk('2026-12-03', { startTime: '20:59' }), opt('2026-12-03', '19:00', '21:00')), true, 'one minute of overlap');
  assert.equal(AV.overlaps(blk('2026-12-03', { endTime: '12:00' }), opt('2026-12-03', '', '')), true, 'rehearsal without a time = all day');
  assert.equal(AV.overlaps(blk('2026-12-03', { startTime: '22:00' }), opt('2026-12-03', '19:00', '')), true, 'start only = to end of day');
  assert.equal(AV.overlaps({ type: 'gig', date: '2026-12-03' }, opt('2026-12-03', '19:00', '21:00')), false, 'not a blackout');
});

test('AV2 unavailableFor: personal vs whole-band, times only, no notes', () => {
  const entries = [
    blk('2026-12-03', { startTime: '18:00', endTime: '23:00', note: 'private reason' }),
    blk('2026-12-03', { memberId: 'a2', endTime: '12:00' }),
    { type: 'blackout', date: '2026-12-03', scope: 'band', title: 'Band blackout' },
    { type: 'blackout', date: '2026-12-03', title: 'Old entry', memberName: 'Blake Alpha', memberId: 'a2' }
  ];
  assert.deepEqual(AV.unavailableFor(opt('2026-12-03', '19:00', '21:00'), entries), { byMember: { a3: ['6:00 PM–11:00 PM'], a2: ['all day'] }, band: ['all day'] });
  assert.equal(AV.scopeOf({ type: 'blackout', title: 'x' }), 'band');
  assert.equal(AV.scopeOf({ type: 'blackout', memberName: 'Dana' }), 'member');
});

test('AV3 who may change an entry; on-behalf edits are marked and recorded', () => {
  const dana = blk('2026-12-03');
  assert.equal(AV.canEdit(dana, 'a3', 'member'), true);
  assert.equal(AV.canEdit(dana, 'a2', 'member'), false);
  assert.equal(AV.canEdit(dana, 'a1', 'admin'), true);
  assert.equal(AV.canEdit(dana, 'a1', 'owner'), true);
  assert.equal(AV.canEdit(dana, 'a3', 'guest'), false);
  assert.equal(AV.canEdit({ scope: 'band' }, 'a3', 'member'), false);
  assert.equal(AV.canEdit({ scope: 'band' }, 'a1', 'admin'), true);
  const [own] = AV.buildEntries({ ids: ['1'], dates: ['2026-12-03'], scope: 'member', member: { id: 'a3', name: 'Dana Both' }, startTime: '18:00', endTime: '23:00', me: 'a3', now: 5 });
  assert.deepEqual([own.onBehalf, own.updatedBy, own.title, own.history], [false, 'a3', 'Dana Both unavailable · 6:00 PM–11:00 PM', [{ by: 'a3', at: 5, action: 'added', forMember: 'a3' }]]);
  const [fixed] = AV.buildEntries({ dates: ['2026-12-03'], scope: 'member', member: { id: 'a3', name: 'Dana Both' }, startTime: '18:00', endTime: '19:00', me: 'a1', now: 9, previous: own });
  assert.deepEqual([fixed.id, fixed.onBehalf, fixed.createdBy, fixed.updatedBy, fixed.history.map((h) => h.action + ':' + h.by)], ['1', true, 'a3', 'a1', ['added:a3', 'edited:a1']]);
  const [band] = AV.buildEntries({ ids: ['2'], dates: ['2026-12-05'], scope: 'band', me: 'a1', now: 1 });
  assert.deepEqual([band.scope, band.memberId, band.onBehalf, band.title], ['band', undefined, false, 'Band blackout']);
  assert.throws(() => AV.buildEntries({ dates: ['2026-12-03'], scope: 'member', member: {}, me: 'a1' }), /Choose whose/);
  assert.throws(() => AV.buildEntries({ dates: ['2026-12-03'], scope: 'member', member: { id: 'a3' }, startTime: '23:00', endTime: '18:00', me: 'a3' }), /after "from"/);
});

test('AV4 date ranges use local calendar days, inclusive, month and year boundaries', () => {
  assert.deepEqual(AV.expandRange('2026-12-30', '2027-01-02'), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  assert.deepEqual(AV.expandRange('2027-02-27', '2027-03-01'), ['2027-02-27', '2027-02-28', '2027-03-01']);
  assert.deepEqual(AV.expandRange('2026-12-03', ''), ['2026-12-03']);
  assert.throws(() => AV.expandRange('2026-12-05', '2026-12-03'), /before the start/);
  assert.equal(AV.expandRange('2026-01-01', '2026-12-31').length, 60, 'capped at 60 days like r968');
});
