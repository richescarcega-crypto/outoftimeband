// DB-CRASH: which saves are done again after the database library died (js/oot-db-guard.js). Pure parts only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const G = createRequire(import.meta.url)('../../js/oot-db-guard.js');

const TS = { serverTime: 1 };   // stands in for FieldValue.serverTimestamp()
const pack = (d) => G.pack(d, (v) => (v === TS ? { name: 'serverTimestamp', args: [] } : null));
const set = (p, d) => ({ p, k: 'set', d: pack(d) });
const w = (...ops) => ({ ops });

test('DBG-U1 a save is recognised as already there, missing, or not possible to tell', () => {
  const op = Object.assign({ merge: 1 }, set('a/1', { name: 'Harbor Lights', n: 3, tags: ['x'], at: TS }));
  assert.equal(G.applied(op, { name: 'Harbor Lights', n: 3, tags: ['x'], at: { seconds: 1 }, more: 1 }), true);
  assert.equal(G.applied(op, { name: 'Harbor Light', n: 3, tags: ['x'] }), false);
  assert.equal(G.applied(op, null), false, 'no document');
  assert.equal(G.applied(set('a/1', { at: TS }), { at: { seconds: 1 } }), null, 'only a server time: can\'t tell');
  assert.equal(G.applied({ p: 'a/1', k: 'delete' }, null), true);
  assert.equal(G.applied({ p: 'a/1', k: 'delete' }, {}), false);
  assert.equal(G.applied({ p: 'a/1', k: 'update', d: pack({ 'votes.pat': 'yes' }) }, { votes: { pat: 'yes', sam: 'no' } }), true);
  assert.equal(G.applied({ p: 'a/1', k: 'update', d: pack({ 'votes.pat': 'yes' }) }, { votes: { sam: 'no' } }), false);
});

test('DBG-U2 only what is missing is done again, in order; an older save never overwrites the newer one that replaced it', () => {
  const a1 = w(set('a/1', { v: 1 })), a2 = w(set('a/1', { v: 2 })), b = w(set('b/1', { v: 1 }));
  assert.deepEqual(G.plan([a1, a2], [false, true]), { again: [], unsure: [] });
  assert.deepEqual(G.plan([a1, a2], [true, false]), { again: [1], unsure: [] });
  assert.deepEqual(G.plan([a1, b, a2], [false, true, false]), { again: [0, 2], unsure: [] });
  assert.deepEqual(G.plan([b], [true]), { again: [], unsure: [] }, 'already saved: nothing doubled');
  assert.deepEqual(G.plan([b], [null]), { again: [], unsure: [0] }, 'never on a guess');
  assert.deepEqual(G.plan([Object.assign({ old: 1 }, b)], [false]), { again: [], unsure: [0] }, 'too old: reported, not repeated');
  assert.deepEqual(G.plan([Object.assign({ no: 1 }, b)], [false]), { again: [], unsure: [0] }, 'one that can\'t be repeated safely');
});

test('DBG-U4 taking something away counts as saved only when it is gone', () => {
  const up = (d) => ({ p: 'a/1', k: 'update', d: pack(d) }), merge = (d) => Object.assign(set('a/1', d), { merge: 1 });
  assert.equal(G.applied(set('a/1', { terms: { own: { pat: 200 } } }), { terms: { own: { pat: 200, sam: 100 } } }), false, 'a player\'s pay taken off');
  assert.equal(G.applied(set('a/1', {}), { fire: ['pat'] }), false, 'the last reaction taken back');
  assert.equal(G.applied(set('a/1', { a: 1 }), { a: 1, b: 2 }), false, 'a whole save replaces everything');
  assert.equal(G.applied(up({ responses: { sam: 'yes' } }), { responses: { sam: 'yes', pat: 'no' }, other: 1 }), false, 'a map in an update is replaced whole');
  assert.equal(G.applied(up({ responses: { sam: 'yes' } }), { responses: { sam: 'yes' }, other: 1 }), true, 'other fields don\'t matter to an update');
  assert.equal(G.applied(set('a/1', { l: [{ a: 1 }] }), { l: [{ a: 1, b: 2 }] }), false, 'inside a list too');
  assert.equal(G.applied(merge({ m: { a: 1 } }), { m: { a: 1, b: 2 }, c: 3 }), true, 'a merge leaves the rest alone');
  assert.equal(G.applied(merge({ m: {} }), { m: { b: 2 } }), false, 'but an empty map in a merge empties it');
  assert.equal(G.applied(set('a/1', { a: 1, at: TS }), { a: 1, at: { seconds: 1 } }), true);
});

test('DBG-U5 an earlier save is dropped only when a later one covers all of it; otherwise it is done again, then the later one, so the newest wins', () => {
  const up = (d, p = 'a/1') => ({ p, k: 'update', d: pack(d) }), merge = (d) => Object.assign(set('a/1', d), { merge: 1 });
  const none = { again: [], unsure: [] };
  assert.deepEqual(G.plan([w(up({ inst: 'Steel' })), w(up({ seen: true }))], [false, true]), { again: [0], unsure: [] }, 'other fields: not covered');
  assert.deepEqual(G.plan([w(up({ inst: 'Steel' })), w(up({ inst: 'Bass', x: 1 }))], [false, true]), none, 'the same field: covered');
  assert.deepEqual(G.plan([w(up({ 'm.a': 1 })), w(up({ m: { b: 2 } }))], [false, true]), none, 'the whole map replaced later');
  assert.deepEqual(G.plan([w(up({ m: { b: 2 } })), w(up({ 'm.a': 1 }))], [false, true]), { again: [0, 1], unsure: [] }, 'map first, then the one key again');
  assert.deepEqual(G.plan([w(set('a/1', { n: 1, v: 1 })), w(up({ v: 2 }))], [false, true]), { again: [0, 1], unsure: [] }, 'a whole save, then the later change on top');
  assert.deepEqual(G.plan([w(merge({ m: { a: 1 } })), w(merge({ m: { b: 1 } }))], [false, true]), { again: [0], unsure: [] });
  assert.deepEqual(G.plan([w(up({ v: 1 })), w({ p: 'a/1', k: 'delete' })], [false, true]), none, 'deleted since');
  assert.deepEqual(G.plan([w(up({ v: 1 }), up({ v: 1 }, 'b/1')), w(up({ v: 2 }))], [false, true]), { again: [0, 1], unsure: [] }, 'a batch whose other half is missing');
  assert.deepEqual(G.plan([w(set('a/1', { n: 1 })), Object.assign(w(up({ c: 1 })), { no: 1 })], [false, true]), { again: [], unsure: [0] }, 'the later one can\'t be repeated: neither is, and it is said');
});

test('DBG-U6 "saved" is said only for saves known to be one step', () => {
  assert.equal(G.whole(w(set('bands/b/messages/m', {}))), true);
  assert.equal(G.whole(w(set('bands/b/dms/p/reactions/m', {}))), true);
  assert.equal(G.whole(w(set('users/u/personal/p1', {}), { p: 'bands/b/busy/u__p1', k: 'delete' })), true);
  assert.equal(G.whole(w(set('bands/b/gigTerms/g', {}))), false);
  assert.equal(G.whole(w(set('bands/b/messages/m', {}), set('bands/b/events/e', {}))), false);
});

test('DBG-U7 where in the library it failed: Chrome and Safari stacks, other files left out, short enough for the error log', () => {
  const at = (...n) => n.map((x) => x.toString(36)).join('<');
  assert.equal(G.placeOf('Error: x\n    at Pr (https://h/10.7.1/firebase-firestore-compat.js:1:59590)\n    at go (https://h/js/oot-app.js:3:9)\n    at Ud.su (https://h/10.7.1/firebase-firestore-compat.js:1:291725)'), at(59590, 291725));
  assert.equal(G.placeOf('Pr@https://h/firebase-firestore-compat.js:1:59590\nsu@https://h/firebase-firestore-compat.js:1:291725'), at(59590, 291725));
  assert.equal(G.placeOf('FIRESTORE (10.7.1) INTERNAL ASSERTION FAILED: Unexpected state'), '');
});

test('DBG-U3 a save survives being kept as text and comes back the same; what can\'t be kept is refused', () => {
  const fs = { Timestamp: class { constructor(s, n) { this.seconds = s; this.nanoseconds = n; } }, FieldValue: { serverTimestamp: () => TS } };
  const d = { name: 'Pat', n: 0, off: false, none: null, list: [1, { a: 'b' }], at: TS };
  assert.deepEqual(G.unpack(JSON.parse(JSON.stringify(pack(d))), fs), d);
  assert.deepEqual(G.unpack(pack({ when: new Date(1500) }), fs).when, new fs.Timestamp(1, 5e8));
  assert.throws(() => pack({ ref: new (class Ref {})() }));
  assert.throws(() => pack({ n: NaN }));
});
