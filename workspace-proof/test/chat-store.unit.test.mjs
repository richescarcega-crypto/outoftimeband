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
  // Roster, then each DM thread's first load (one more hop): ready waits for both (CHAT-OPEN-BANNER).
  for (let i = 0; i < 100 && store.status() !== 'ready'; i++) await new Promise((r) => setTimeout(r, 10));
  return { db, store };
}

test('C1 band store loads roster, band chat and only my DM threads; never the shared chat', async () => {
  const { db, store } = await openStore();
  assert.equal(store.status(), 'ready');
  assert.deepEqual(store.roster().map((m) => m.id), ['a1', 'a2'], 'removed members are not recipients');
  assert.ok(db.touched.includes('bands/alpha-crew/dms/a1__a2/messages'));
  // DM-AFTER-REMOVAL (request 170): my thread with a removed member is still read, for its history (read-only: C3).
  assert.ok(db.touched.includes('bands/alpha-crew/dms/a1__a3/messages'), 'my history with a removed member stays readable');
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

// A fake Firestore whose snapshots the test delivers by hand (path -> deliver(docs)), so the order the app sees on
// a slow phone can be replayed exactly. CHECKLIST CHAT-OPEN-BANNER.
function manualDb() {
  const listeners = {};
  const query = (p) => {
    const q = { orderBy() { return q; }, limitToLast() { return q; }, onSnapshot(next) { listeners[p] = next; return () => {}; } };
    return q;
  };
  const deliver = (p, docs) => listeners[p]({ forEach: (fn) => docs.forEach(([id, d]) => fn({ id, data: () => d })) });
  return { listeners, deliver, collection: query, doc: (p) => ({ path: p }) };
}
async function manualStore(dmWaitMs) {
  const db = manualDb();
  const store = CHAT.create({
    config: { setlists: { mode: 'band', bandId: 'alpha-crew' } }, dmWaitMs,
    getSession: () => Promise.resolve({ bandId: 'alpha-crew', memberId: 'a1', displayName: 'Avery', db }),
    bandAccess: ACCESS, FieldValue
  });
  await store.ready;
  return { db, store };
}
const M = 'bands/alpha-crew/members', BAND_MSGS = 'bands/alpha-crew/messages';
const DM12 = 'bands/alpha-crew/dms/' + ACCESS.dmPairId('a1', 'a2') + '/messages', DM13 = 'bands/alpha-crew/dms/' + ACCESS.dmPairId('a1', 'a3') + '/messages';

test('C6 not ready until every DM thread known then has loaded once; its old messages are first-load history', async () => {
  const { db, store } = await manualStore(60000);
  db.deliver(M, [['a1', { name: 'Avery' }], ['a2', { name: 'Blake' }]]);
  db.deliver(BAND_MSGS, [['b1', { who: 'a2', to: 'band', txt: 'old band' }]]);
  assert.equal(store.status(), 'loading', 'roster + band chat are not enough while a DM thread is still loading');
  db.deliver(DM12, [['d1', { who: 'a2', to: 'a1', txt: 'old dm' }]]);
  assert.equal(store.status(), 'ready');
  assert.ok(store.isFirstLoad('d1') && store.isFirstLoad('b1'), 'everything in a first load is history');
  db.deliver(DM12, [['d1', { who: 'a2', to: 'a1', txt: 'old dm' }], ['d2', { who: 'a2', to: 'a1', txt: 'new dm' }]]);
  assert.equal(store.isFirstLoad('d2'), false, 'a later message is news');
  assert.deepEqual(store.messages().map((m) => m.id).sort(), ['b1', 'd1', 'd2']);
});

test('C7 a thread that opens later (new bandmate) loads silently and does not take chat back to loading', async () => {
  const { db, store } = await manualStore(60000);
  db.deliver(M, [['a1', { name: 'Avery' }], ['a2', { name: 'Blake' }]]);
  db.deliver(BAND_MSGS, []);
  db.deliver(DM12, []);
  assert.equal(store.status(), 'ready');
  db.deliver(M, [['a1', { name: 'Avery' }], ['a2', { name: 'Blake' }], ['a3', { name: 'Casey' }]]);
  assert.equal(store.status(), 'ready', 'still ready while the new thread loads');
  db.deliver(DM13, [['c1', { who: 'a3', to: 'a1', txt: 'from before' }]]);
  assert.ok(store.isFirstLoad('c1'));
});

test('C8 a DM thread that never answers cannot hold chat back past the wait; it loads silently later', async () => {
  const { db, store } = await manualStore(30);
  db.deliver(M, [['a1', { name: 'Avery' }], ['a2', { name: 'Blake' }]]);
  db.deliver(BAND_MSGS, []);
  assert.equal(store.status(), 'loading');
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(store.status(), 'ready', 'ready after the wait');
  db.deliver(DM12, [['d1', { who: 'a2', to: 'a1', txt: 'late but old' }]]);
  assert.ok(store.isFirstLoad('d1'), 'a thread that loads after the wait is still history');
  assert.equal(typeof CHAT.DM_WAIT_MS, 'number');
});

// CHAT-TIME-ZERO (content audit, Dec 24): phones stamp "06:21 PM"; the band's messages read "6:21 PM", like the rest of the app.
test('CS-TIME a message stamped with a leading zero reads without it', () => {
  assert.equal(CHAT.cleanTime('06:21 PM'), '6:21 PM');
  assert.equal(CHAT.cleanTime('09:05 AM'), '9:05 AM');
  assert.equal(CHAT.cleanTime('10:21 PM'), '10:21 PM');
  assert.equal(CHAT.cleanTime('6:21 PM'), '6:21 PM');
  assert.equal(CHAT.cleanTime('18:21'), '18:21');
  assert.equal(CHAT.cleanTime('06:21'), '6:21');
  assert.equal(CHAT.cleanTime(undefined), undefined);
});

// CHAT-SENDER-CLOCK (Dec 30): the time shown is the server's, on the reader's clock, not the text the sender's phone wrote.
test('CS-CLOCK a message shows the server time in the reader\'s own zone, whatever the sender\'s phone said', () => {
  const zone = process.env.TZ, at = Date.UTC(2026, 11, 6, 0, 20) / 1000;   // Dec 5, 6:20 PM in Chicago; Dec 5, 7:20 PM in New York; Dec 6 in London
  const msg = (x) => Object.assign({ txt: 'hi', time: '05:20 PM', day: 'Fri, Dec 4', ts: { seconds: at, nanoseconds: 0 } }, x);
  const now = (at + 60) * 1000, show = (x) => { const r = CHAT.readerClock(msg(x), now); return [r.time.replace(/\u202f/g, ' '), r.day]; };
  try {
    process.env.TZ = 'America/Chicago'; assert.deepEqual(show(), ['6:20 PM', 'Sat, Dec 5']);
    process.env.TZ = 'America/New_York'; assert.deepEqual(show(), ['7:20 PM', 'Sat, Dec 5']);
    process.env.TZ = 'Europe/London'; assert.equal(show()[1], 'Sun, Dec 6');
    process.env.TZ = 'America/Chicago';
    assert.deepEqual(show({ ts: null }), ['5:20 PM', 'Fri, Dec 4'], 'still being sent: the sender\'s own words');
    assert.equal(CHAT.readerClock(msg(), now - 2 * 864e5).time, '5:20 PM', 'this phone\'s clock is days behind: nothing is rewritten');
    assert.equal(CHAT.readerClock(msg(), now - 3600e3).time.replace(/\u202f/g, ' '), '6:20 PM', 'an hour slow is not');
  } finally { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone; }
});
