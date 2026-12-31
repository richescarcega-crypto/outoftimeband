// Unit tests for js/oot-gig-change.js (what changed, who hears, read vs acknowledged, flyer review).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const G = require(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../js/oot-gig-change.js'));

test('GC1 diff lists only changed fields, old and new, with who each is for', () => {
  const d = G.diff({ loadin: '5:30 PM', settime: '8:00 PM', venue: 'Elks', contact: 'Morgan 555' }, { loadin: '5:00 PM', settime: '8:00 PM', venue: 'Elks' });
  assert.deepEqual(d, [{ field: 'loadin', label: 'Load-in', audience: 'band', from: '5:30 PM', to: '5:00 PM' }]);
  assert.equal(G.headline(d), 'Load-in changed: 5:30 PM → 5:00 PM');
  assert.equal(G.touchesPublic(d), false, 'load-in is not printed');
  const p = G.diff({ settime: '8:00 PM' }, { settime: '8:30 PM' });
  assert.equal(G.touchesPublic(p), true);
  assert.ok(!('contact' in G.FIELDS), 'the booking contact is never part of a notice');
  assert.deepEqual(G.diff({ notes: 'a' }, { notes: 'b' }), [], 'internal notes don\'t buzz anyone');
});
test('GC1b NOTICE-ONCE: a notice shows a change once, not again under its headline', () => {
  const d = G.diff({ loadin: '6:00 PM' }, { loadin: '5:30 PM' });
  assert.deepEqual(G.bodyLines(G.headline(d), d.map(G.line)), [], '"Load-in: 6:00 PM → 5:30 PM" repeats "Load-in changed: 6:00 PM → 5:30 PM"');
  const two = G.diff({ loadin: '6:00 PM', settime: '8:00 PM' }, { loadin: '5:30 PM', settime: '8:30 PM' });
  assert.deepEqual(G.bodyLines(G.headline(two), two.map(G.line)), ['Load-in: 6:00 PM → 5:30 PM', 'Show time: 8:00 PM → 8:30 PM'], 'two changes: the headline counts them, the lines say each');
  const added = G.diff({ loadin: '' }, { loadin: '5:30 PM' });
  assert.deepEqual(G.bodyLines(G.headline(added), added.map(G.line)), [], '"Load-in: 5:30 PM" is said once');
});
test('GC2 build: one notice per chosen recipient, never the sender, no duplicates', () => {
  const b = G.build({ changeId: 'chg-1', gigId: 'g1', gig: { title: 'Winter Show', date: '2027-01-15' }, changes: G.diff({ loadin: '5:30 PM' }, { loadin: '5:00 PM' }), recipients: ['a2', 'a3', 'a2', 'a1'], by: 'a1', now: 10 });
  assert.deepEqual(b.change.recipients, ['a2', 'a3']);
  assert.deepEqual(b.notices.map((n) => n.id), ['chg-1__a2', 'chg-1__a3']);
  assert.equal(b.notices[0].doc.title, 'Load-in changed: 5:30 PM → 5:00 PM');
  assert.deepEqual(b.notices[0].doc.lines, ['Load-in: 5:30 PM → 5:00 PM']);
  assert.equal(b.notices[0].doc.readAt, null); assert.equal(b.notices[0].doc.ackAt, null);
  const c = G.build({ kind: 'cancel', gigId: 'g1', gig: { title: 'Winter Show' }, recipients: ['a2'], by: 'a1' });
  assert.equal(c.notices[0].doc.title, 'Winter Show is canceled');
  assert.equal(c.notices[0].doc.eventType, undefined, 'a gig\'s notice carries no event type');
  // A rehearsal canceled through the same records (js/oot-event-cancel.js) is labelled so its notice opens the rehearsal.
  const r = G.build({ kind: 'cancel', gigId: 'r1', gig: { title: 'Run-through', date: '2027-01-16' }, recipients: ['a2'], by: 'a1', lines: [], eventType: 'rehearsal' });
  assert.deepEqual([r.notices[0].doc.title, r.notices[0].doc.eventType, r.change.eventType, r.notices[0].doc.lines], ['Run-through is canceled', 'rehearsal', 'rehearsal', []]);
});
test('GC3 unread, read and acknowledged are different; a newer change needs a new acknowledgment', () => {
  const n = (to, extra) => Object.assign({ changeId: 'c1', to, readAt: null, ackAt: null, supersededBy: null }, extra);
  const list = [n('a2', { readAt: 5, ackAt: 6 }), n('a3', { readAt: 5 }), n('a4'), n('a5', { changeId: 'c0', ackAt: 1, supersededBy: 'c1' })];
  assert.deepEqual(G.tally(list, 'c1'), { acknowledged: ['a2'], read: ['a3'], waiting: ['a4'] });
  assert.deepEqual(G.outstanding(list, 'c1'), ['a3', 'a4'], 'opened is not acknowledged');
  assert.deepEqual(G.tally(list, 'c0'), { acknowledged: [], read: [], waiting: [] }, 'an acknowledgment of a replaced change counts for nothing');
  assert.equal(G.state(list[3]), 'superseded');
});
test('GC4 a change suggested from a chat message', () => {
  assert.deepEqual(G.parseChat('Elks moved load-in from 5:30 to 5:00. Use the side entrance.'), { field: 'loadin', from: '5:30 PM', to: '5:00 PM' });
  assert.deepEqual(G.parseChat('Call time is now 4:45pm'), { field: 'loadin', from: null, to: '4:45 PM' });
  assert.deepEqual(G.parseChat('Show time moved to 8:30'), { field: 'settime', from: null, to: '8:30 PM' });
  assert.equal(G.parseChat('See you all at the show'), null);
  assert.equal(G.normTime('12'), '12:00 PM'); assert.equal(G.normTime('9am'), '9:00 AM'); assert.equal(G.normTime('17:30'), '5:30 PM');
});
test('GC5 flyer review: only what is printed; load-in never flags the flyer', () => {
  const saved = { date: 'Friday, January 15', time: 'Show 8:00 PM', venue: 'Elks Lodge', address: '1 Elm St, Port Fiction' };
  assert.deepEqual(G.flyerReasons(saved, { ...saved }), []);
  assert.deepEqual(G.flyerReasons(saved, { ...saved, time: 'Show 8:30 PM' }), ['Show time changed from 8:00 PM to 8:30 PM']);
  assert.deepEqual(G.flyerReasons(saved, { ...saved, address: '9 Side St, Port Fiction' }), ['Address changed from 1 Elm St, Port Fiction to 9 Side St, Port Fiction']);
  // Capital letters and spacing alone are not a change (a migrated flyer typed "PIER HALL"; the gig says "Pier Hall").
  assert.deepEqual(G.flyerReasons({ ...saved, venue: 'PIER  HALL' }, { ...saved, venue: 'Pier Hall' }), []);
  assert.deepEqual(G.flyerReasons({ ...saved, venue: 'Pier Hall' }, { ...saved, venue: 'Pier Hall East' }).length, 1);
  assert.deepEqual(G.flyerReasons(saved, saved, true), ['The gig was canceled']);
});
test('GC6 default recipients: active non-guests except me', () => {
  const r = [{ id: 'a1', role: 'owner' }, { id: 'a2', role: 'member' }, { id: 'a3', role: 'guest' }, { id: 'a4', role: 'admin', status: 'removed' }, { id: 'a5', role: 'admin' }];
  assert.deepEqual(G.defaultRecipients(r, 'a1'), ['a2', 'a5']);
});
test('GC6c SUB-NOT-TOLD who a new change starts from: the last change’s people and everyone a later setlist went to', () => {
  const n = (kind, at, ...recipients) => ({ kind, at, recipients });
  assert.equal(G.toldSoFar([]), null);
  assert.equal(G.toldSoFar([n('setlist', 1, 'sam')]), null, 'only a setlist: everyone');
  assert.deepEqual(G.toldSoFar([n('change', 1, 'sam')]), { at: 1, recipients: ['sam'] });
  assert.deepEqual(G.toldSoFar([n('setlist', 5, 'sam', 'kit', 'rosa'), n('change', 2, 'sam')]), { at: 2, recipients: ['sam', 'kit', 'rosa'] }, 'a setlist adds');
  assert.deepEqual(G.toldSoFar([n('change', 2, 'sam', 'rosa'), n('setlist', 5, 'kit')]), { at: 2, recipients: ['sam', 'rosa', 'kit'] }, 'and never drops');
  assert.deepEqual(G.toldSoFar([n('setlist', 1, 'kit'), n('change', 0, 'kit'), n('change', 2, 'sam')]), { at: 2, recipients: ['sam'] }, 'nothing before the last change counts');
});
test('GC6b SUB-NOT-TOLD who starts ticked, in each place', () => {
  const sub = { id: 'rosa', guest: true }, sam = { id: 'sam' };
  // Edit gig and Publish: every bandmate; a sub only when the gig's latest notice went to them.
  assert.equal(G.startsTicked(sub, null), false, 'no notice on this gig yet, or none read');
  assert.equal(G.startsTicked(sub, { recipients: ['sam'], joined: [] }), false);
  assert.equal(G.startsTicked(sub, { recipients: ['sam', 'rosa'], joined: [] }), true, 'the gig remembers its sub');
  assert.equal(G.startsTicked(sam, null), true);
  assert.equal(G.startsTicked(sam, { recipients: ['rosa'], joined: [] }), true);
  // Cancel gig, a gig's first change, and a change whose last one couldn't be read: everyone, subs too.
  for (const p of [sub, sam]) assert.equal(G.startsTicked(p, null, true), true);
  // A later change: the last change's people and anyone who joined since.
  for (const p of [sub, sam]) {
    assert.equal(G.startsTicked(p, { recipients: ['kit'], joined: [] }, true), false, 'left off stays off');
    assert.equal(G.startsTicked(p, { recipients: ['kit', p.id], joined: [] }, true), true);
    assert.equal(G.startsTicked(p, { recipients: ['kit'], joined: [p.id] }, true), true);
  }
  assert.equal(G.startsTicked({ id: 7 }, { recipients: ['7'] }, true), true, 'ids are compared as text');
});
