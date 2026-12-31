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
  const op = set('a/1', { name: 'Harbor Lights', n: 3, tags: ['x'], at: TS });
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

test('DBG-U3 a save survives being kept as text and comes back the same; what can\'t be kept is refused', () => {
  const fs = { Timestamp: class { constructor(s, n) { this.seconds = s; this.nanoseconds = n; } }, FieldValue: { serverTimestamp: () => TS } };
  const d = { name: 'Pat', n: 0, off: false, none: null, list: [1, { a: 'b' }], at: TS };
  assert.deepEqual(G.unpack(JSON.parse(JSON.stringify(pack(d))), fs), d);
  assert.deepEqual(G.unpack(pack({ when: new Date(1500) }), fs).when, new fs.Timestamp(1, 5e8));
  assert.throws(() => pack({ ref: new (class Ref {})() }));
  assert.throws(() => pack({ n: NaN }));
});
