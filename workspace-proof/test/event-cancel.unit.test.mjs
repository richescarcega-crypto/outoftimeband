// EC-U: canceling a gig or a rehearsal (js/oot-event-cancel.js): when the gig page shows its sync box, what Home's
// pill shows after a cancel, how Month marks a canceled-only day, and how the bandmate's notice reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const C = require('../../js/oot-event-cancel.js');
const NOW = Date.UTC(2026, 11, 9, 20, 0);

test('EC-U1 the sync box shows only offline, with changes waiting, or when the phone has not checked for a while', () => {
  assert.equal(C.syncShown({ online: true, syncedAt: NOW - 60e3, pending: 0, now: NOW }), false, 'online and fresh: no box');
  assert.equal(C.syncShown({ online: true, syncedAt: undefined, pending: 0, now: NOW }), false, 'nothing to say yet');
  assert.equal(C.syncShown({ online: false, syncedAt: NOW - 60e3, pending: 0, now: NOW }), true, 'offline');
  assert.equal(C.syncShown({ online: true, syncedAt: NOW - 60e3, pending: 1, now: NOW }), true, 'a Got it waiting to sync');
  assert.equal(C.syncShown({ online: true, syncedAt: NOW - C.STALE_MS - 1, pending: 0, now: NOW }), true, 'stale');
  // TONIGHT-SYNC-JUMP: online, a Got it on its way is only mentioned once it has waited PENDING_MS (1.5 s).
  assert.equal(C.PENDING_MS, 1500);
  assert.equal(C.syncShown({ online: true, syncedAt: NOW - 60e3, pending: 1, pendingSince: NOW - 300, now: NOW }), false, 'a Got it just sent: no flash');
  assert.equal(C.syncShown({ online: true, syncedAt: NOW - 60e3, pending: 1, pendingSince: NOW - 1500, now: NOW }), true, 'still waiting after 1.5 s: say so');
  assert.equal(C.syncShown({ online: false, syncedAt: NOW - 60e3, pending: 1, pendingSince: NOW - 10, now: NOW }), true, 'offline: at once');
  assert.equal(C.pendingShown({ online: false, pending: 1, pendingSince: NOW - 10, now: NOW }), true, 'offline: the waiting count shows at once');
  assert.equal(C.pendingShown({ online: true, pending: 1, pendingSince: NOW - 10, now: NOW }), false, 'online and just sent: no count');
  assert.equal(C.pendingShown({ online: true, pending: 0, now: NOW }), false, 'nothing waiting');
  assert.equal(C.pendingShown({ online: true, pending: 1, pendingSince: NOW - 10, shown: true, now: NOW }), true, 'back online: a note already up stays until it lands');
  assert.equal(C.pendingShown({ online: true, pending: 0, shown: true, now: NOW }), false, 'landed: gone');
});

test('EC-U2 Home after a cancel: the canceled pill until its date passes, or the next live one with "N canceled"', () => {
  const T = '2026-12-09';
  const it = (id, date, canceled, over) => ({ id, date, title: id, canceled: !!canceled, over: !!over });
  assert.equal(C.twinState([], T), null);
  assert.equal(C.twinState([it('a', '2026-12-11')], T), null, 'nothing canceled');
  assert.deepEqual(C.twinState([it('a', '2026-12-11', true)], T), { mode: 'canceled', item: it('a', '2026-12-11', true), more: 0 }, 'the only gig was canceled');
  assert.equal(C.twinState([it('b', '2026-12-20', true), it('a', '2026-12-11', true)], T).item.id, 'a', 'the soonest canceled one');
  assert.equal(C.twinState([it('a', '2026-12-11', true), it('b', '2026-12-20', true)], T).more, 1);
  assert.equal(C.twinState([it('a', '2026-12-08', true)], T), null, 'its date has passed');
  assert.deepEqual(C.twinState([it('a', '2026-12-11', true), it('b', '2026-12-18')], T), { mode: 'extra', count: 1 }, 'a later gig: shown with 1 canceled');
  assert.equal(C.twinState([it('b', '2026-12-18'), it('a', '2026-12-19', true)], T), null, 'canceled after the next live one: not mentioned');
  assert.equal(C.twinState([it('b', '2026-12-18'), it('a', '2026-12-18', true)], T), null, 'same day: index.html already counts it');
  assert.equal(C.twinState([it('r', T, false, true), it('x', T, true)], T).mode, 'canceled', 'today\'s ended rehearsal is not live');
});

test('EC-U3 Month: a type whose every event that day is canceled is marked canceled; blackouts never are', () => {
  const e = (type, canceled) => ({ type, canceled });
  assert.deepEqual(C.dayTypes([e('gig', true)]), { live: [], canceled: ['gig'] });
  assert.deepEqual(C.dayTypes([e('gig', true), e('gig', false)]), { live: ['gig'], canceled: [] }, 'one still on');
  assert.deepEqual(C.dayTypes([e('gig', false), e('rehearsal', true), e('blackout', true)]), { live: ['gig', 'blackout'], canceled: ['rehearsal'] });
  assert.deepEqual(C.dayTypes([{ type: 'rehearsal', id: 1 }], (x) => x.id === 1), { live: [], canceled: ['rehearsal'] }, 'canceled per the details, not only the event');
});

test('EC-U4 the bandmate\'s notice: "<Name> is canceled" over "<date> · <reason>"', () => {
  const n = { kind: 'cancel', title: 'Harbor Lights Night is canceled', gigTitle: 'Harbor Lights Night', gigDate: '2026-12-11', note: 'Venue closed for repairs' };
  assert.deepEqual(C.noticeText(n, { bandName: 'Velvet Static', date: 'Fri, Dec 11' }), { head: 'Harbor Lights Night is canceled', sub: 'Fri, Dec 11 · Venue closed for repairs', cancel: true });
  assert.equal(C.noticeText(n, { bandName: 'Velvet Static', otherBand: true, date: 'Fri, Dec 11' }).head, 'Velvet Static: Harbor Lights Night is canceled', 'another band: named');
  assert.equal(C.noticeText({ kind: 'cancel', gigTitle: '', eventType: 'rehearsal' }, { date: 'Sun, Dec 13' }).head, 'Rehearsal is canceled');
  assert.equal(C.noticeText({ kind: 'cancel', gigTitle: 'X' }, { date: 'Sun, Dec 13' }).sub, 'Sun, Dec 13', 'no reason given');
  assert.deepEqual(C.noticeText({ kind: 'change', title: 'Load-in changed: 5:30 PM → 5:00 PM', gigTitle: 'Winter Show' }, { bandName: 'ALPHA', date: 'Fri, Jan 15' }),
    { head: 'ALPHA: Load-in changed: 5:30 PM → 5:00 PM', sub: 'Winter Show · Fri, Jan 15', cancel: false }, 'changes read as before');
});
