// Unit tests: song suggestions (js/oot-suggestions.js) — tallies, order, what's waiting for a vote, accept once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const SUG = require('../../js/oot-suggestions.js');

test('SUG-U1 tally, order and what waits for my vote', () => {
  const a = { id: 'a', title: 'A', yes: ['m1', 'm2'], no: ['m3'], status: 'open', createdAt: 1 };
  const b = { id: 'b', title: 'B', yes: ['m1'], no: [], status: 'open', createdAt: 2 };
  const c = { id: 'c', title: 'C', yes: ['m1', 'm2', 'm3'], no: [], status: 'accepted', createdAt: 3 };
  assert.deepEqual(SUG.tally(a, 'm3'), { yes: 2, no: 1, mine: 'no' });
  assert.deepEqual(SUG.tally(b, 'm9'), { yes: 1, no: 0, mine: '' });
  assert.deepEqual(SUG.sorted([c, b, a]).map((x) => x.id), ['b', 'a', 'c'], 'open first (net votes, then newest), then accepted');
  assert.deepEqual(SUG.pendingFor([a, b, c], 'm2').map((x) => x.id), ['b'], 'open and not yet voted');
  assert.equal(SUG.songIdFor('xyz'), 'sug-xyz');
});

test('SUG-U2 accept: one transaction writes the song and marks it accepted; a second accept returns the same song; a lost race reads back "accepted"', async () => {
  const docs = { 'bands/b/suggestions/s1': { title: 'Harbor Moon', artist: 'Juno Vale', ref: 'https://x', note: 'Closer', byName: 'Rachel', status: 'open' } };
  const ref = (p) => ({ path: p, get: async () => ({ exists: !!docs[p], data: () => docs[p] }) });
  const db = {
    doc: ref,
    runTransaction: async (fn) => { const w = []; const r = await fn({ get: (x) => x.get(), set: (x, d) => w.push([x.path, d]), update: (x, d) => w.push([x.path, { ...docs[x.path], ...d }]) }); for (const [p, d] of w) docs[p] = d; return r; }
  };
  const r1 = await SUG.accept(db, 'b', 's1', { memberId: 'u1', now: 5 });
  assert.deepEqual(r1, { songId: 'sug-s1', already: false });
  assert.deepEqual([docs['bands/b/library/sug-s1'].title, docs['bands/b/library/sug-s1'].yt, docs['bands/b/suggestions/s1'].status], ['Harbor Moon', 'https://x', 'accepted']);
  assert.deepEqual(await SUG.accept(db, 'b', 's1', { memberId: 'u2' }), { songId: 'sug-s1', already: true });
  // Lost race: the transaction is refused, but by then it's accepted → same song.
  const raced = { doc: ref, runTransaction: async () => { throw Object.assign(new Error('denied'), { code: 'permission-denied' }); } };
  assert.deepEqual(await SUG.accept(raced, 'b', 's1', { memberId: 'u2' }), { songId: 'sug-s1', already: true });
  docs['bands/b/suggestions/s2'] = { title: 'X', status: 'open' };
  await assert.rejects(SUG.accept(raced, 'b', 's2', { memberId: 'u2' }), /denied/, 'a real refusal still reports');
});
