// Unit tests for js/oot-chat-store.js with a recording fake Firestore (no emulator).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const CHAT = require(path.join(__dirname, '../../js/oot-chat-store.js'));
const ACCESS = require(path.join(__dirname, '../../js/oot-band-access.js'));
const FieldValue = { serverTimestamp: () => ({ __serverTimestamp: true }) };

function fakeDb(roster) {
  const touched = [];
  const writes = [];
  const listeners = {};
  function query(p) {
    touched.push(p);
    const q = {
      orderBy() { return q; }, limitToLast() { return q; },
      onSnapshot(next) {
        listeners[p] = next;
        const docs = p.endsWith('/members') ? Object.entries(roster).map(([id, d]) => ({ id, data: () => d })) : [];
        setTimeout(() => next({ forEach: (fn) => docs.forEach(fn) }), 0);
        return () => {};
      },
      add(data) { writes.push([p, data]); return Promise.resolve({ id: 'new' + writes.length }); }
    };
    return q;
  }
  return { touched, writes, listeners, collection: query, doc: (p) => { touched.push(p); return { path: p }; } };
}

async function openStore(roster = { a1: { name: 'Avery', status: 'active' }, a2: { name: 'Blake', status: 'active' }, a3: { name: 'Gone', status: 'removed' } }) {
  const db = fakeDb(roster);
  const store = CHAT.create({
    config: { setlists: { mode: 'band', bandId: 'alpha-crew' } },
    getSession: () => Promise.resolve({ bandId: 'alpha-crew', memberId: 'a1', displayName: 'Avery', db }),
    bandAccess: ACCESS, FieldValue
  });
  await store.ready;
  await new Promise((r) => setTimeout(r, 5));
  return { db, store };
}

test('C1 band store loads roster, band chat and only my DM threads; never the shared chat', async () => {
  const { db, store } = await openStore();
  assert.equal(store.status(), 'ready');
  assert.deepEqual(store.roster().map((m) => m.id), ['a1', 'a2'], 'removed members are not recipients');
  assert.ok(db.touched.includes('bands/alpha-crew/dms/a1__a2/messages'));
  assert.ok(!db.touched.some((p) => p.includes('a3')), 'no thread with a removed member');
  assert.ok(db.touched.every((p) => p.startsWith('bands/alpha-crew/')), JSON.stringify(db.touched));
});

test('C2 send: band chat and DMs go to band paths; sender is always this member', async () => {
  const { db, store } = await openStore();
  await store.send({ who: 'SPOOF', to: 'band', txt: 'hi', extra: 'dropped' });
  await store.send({ who: 'SPOOF', to: 'a2', txt: 'dm' });
  assert.deepEqual(db.writes.map((w) => w[0]), ['bands/alpha-crew/messages', 'bands/alpha-crew/dms/a1__a2/messages']);
  assert.ok(db.writes.every((w) => w[1].who === 'a1'));
  assert.ok(!('extra' in db.writes[0][1]));
  assert.equal(db.writes[1][1].to, 'a2');
});

test('C3 send refuses yourself, removed members and people outside the band', async () => {
  const { db, store } = await openStore();
  await assert.rejects(store.send({ to: 'a1', txt: 'x' }), (e) => e.code === 'invalid-recipient');
  await assert.rejects(store.send({ to: 'a3', txt: 'x' }), (e) => e.code === 'invalid-recipient');
  await assert.rejects(store.send({ to: 'b1', txt: 'x' }), (e) => e.code === 'invalid-recipient');
  assert.deepEqual(db.writes, []);
});

test('C4 dmPairId is symmetric and rejects bad ids', () => {
  assert.equal(ACCESS.dmPairId('a2', 'a1'), ACCESS.dmPairId('a1', 'a2'));
  assert.throws(() => ACCESS.dmPairId('a1', 'a1'));
  assert.throws(() => ACCESS.dmPairId('a__1', 'a2'));
});

test('C5 no config is legacy; bad config fails closed', () => {
  assert.equal(CHAT.create({ config: null }).mode, 'legacy');
  const bad = CHAT.create({ config: { setlists: { mode: 'shared' } } });
  assert.equal(bad.status(), 'error');
  assert.deepEqual(bad.roster(), []);
});
