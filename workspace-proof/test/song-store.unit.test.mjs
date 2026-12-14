// Unit tests for js/oot-song-store.js (no emulator).
// S1 checks the module's library rules against r968's own listener code from
// commit 41a64c9 (doc → row, numeric ids, details overlay).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const require = createRequire(import.meta.url);
const SONGS = require(path.join(ROOT, 'js/oot-song-store.js'));

/** Runs r968's listenLibrary snapshot body + listenSongDetails overlay against fake docs. */
function r968Library(docs, details) {
  const html = execFileSync('git', ['show', '41a64c9:index.html'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const start = html.indexOf('function listenLibrary(){');
  const body = html.slice(start, html.indexOf('\n}\n', start) + 2);
  assert.ok(body.includes('var idNum = parseInt(doc.id, 10);'), 'r968 listenLibrary found');
  const sandbox = {
    db: { collection: () => ({ onSnapshot: (fn) => fn({ empty: false, forEach: (f) => docs.forEach((d) => f({ id: d.docId, data: () => JSON.parse(JSON.stringify(d.data)) })) }) }) },
    localStorage: { getItem: () => '1', setItem() {} },
    document: { getElementById: () => null },
    songDetails: details,
    library: [],
    parseInt, isNaN, String, Object
  };
  vm.runInNewContext(body + '\nlistenLibrary();', sandbox);
  return sandbox.library;
}

test('S1 doc → library row and details overlay match r968', () => {
  const docs = [
    { docId: '1700000000777', data: { title: 'Numeric Id', key: 'C' } },
    { docId: 'abc', data: { id: 'kept', title: 'Stored id wins' } },
    { docId: 'xyz', data: { title: 'Doc id fallback' } },
    { docId: '0123', data: { title: 'Leading zero stays a string' } }
  ];
  const details = { '1700000000777': { key: 'E', bpm: 120, dur: '3:40', keys: false }, xyz: { vocal: 'Rowan' }, missing: { key: 'Z' } };
  // JSON round-trip: the r968 rows come from another VM realm (different prototypes).
  assert.deepEqual(JSON.parse(JSON.stringify(SONGS.buildLibrary(docs, details))), JSON.parse(JSON.stringify(r968Library(docs, details))));
  assert.strictEqual(SONGS.buildLibrary(docs, details)[0].id, 1700000000777);
});

test('S2 private bands never seed; legacy seeds only an empty library once per device', () => {
  assert.equal(SONGS.shouldSeed('band', true, false), false);
  assert.equal(SONGS.shouldSeed('legacy', true, false), true);
  assert.equal(SONGS.shouldSeed('legacy', true, true), false);
  assert.equal(SONGS.shouldSeed('legacy', false, false), false);
});

test('S3 delete message describes what happens to setlists', () => {
  const sets = [
    { id: 'a', songs: [{ libId: 1700000000777, t: 'X' }] },
    { id: 'b', songs: [{ libId: '1700000000777', t: 'X' }, { libId: 5 }] },
    { id: 'c', songs: [{ libId: null, t: 'X' }] }
  ];
  assert.equal(SONGS.setlistsUsingSong(sets, 1700000000777).length, 2);
  assert.equal(SONGS.deleteMessage('Lantern Light', 0), 'Delete “Lantern Light” from the song library? No setlists include it.');
  assert.equal(SONGS.deleteMessage('Lantern Light', 1), 'Delete “Lantern Light” from the song library? 1 setlist includes it and will keep its copy (title, key and length as added).');
  assert.equal(SONGS.deleteMessage('Lantern Light', 2), 'Delete “Lantern Light” from the song library? 2 setlists include it and will keep their copy (title, key and length as added).');
});

test('S4 band store: starts empty, loads only from the band session, notes are the member\'s own', async () => {
  let songsCb = null, notesCb = null;
  const session = {
    bandId: 'neon-lanterns',
    songs: { listen: (fn) => { songsCb = fn; return () => {}; } },
    notes: { listen: (fn) => { notesCb = fn; return () => {}; }, save: (id, t) => Promise.resolve([id, t]) }
  };
  const store = SONGS.create({ config: { setlists: { mode: 'band', bandId: 'neon-lanterns' } }, getSession: () => Promise.resolve(session) });
  assert.equal(store.status(), 'loading');
  assert.deepEqual(store.library(), []);
  await new Promise((r) => setTimeout(r, 0));
  songsCb({ songs: [{ docId: '1700000000777', data: { title: 'Lantern Light' } }], details: { '1700000000777': { bpm: 120 } } });
  assert.equal(store.status(), 'loading', 'waits for notes too');
  notesCb({ '1700000000777': 'my private note' });
  assert.equal(store.status(), 'ready');
  assert.deepEqual(store.library(), [{ id: 1700000000777, title: 'Lantern Light', bpm: 120 }]);
  assert.deepEqual(store.myNotes(), { '1700000000777': 'my private note' });
  assert.deepEqual(await store.saveMyNote(1700000000777, 'x'), ['1700000000777', 'x']);
  store.dispose();
  assert.deepEqual(store.library(), []);
});

test('S5 band store fails closed: no session, wrong band, or bad config', async () => {
  const none = SONGS.create({ config: { setlists: { mode: 'band', bandId: 'neon-lanterns' } }, getSession: () => Promise.reject(Object.assign(new Error('x'), { code: 'not-a-member' })) });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(none.status(), 'error');
  assert.deepEqual(none.library(), []);
  const wrong = SONGS.create({ config: { setlists: { mode: 'band', bandId: 'neon-lanterns' } }, getSession: () => Promise.resolve({ bandId: 'velvet-static', songs: { listen: () => () => {} }, notes: { listen: () => () => {} } }) });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(wrong.status(), 'error');
  assert.equal(SONGS.create({ config: { setlists: { mode: 'shared' } } }).status(), 'error');
  assert.equal(SONGS.create({ config: null }).mode, 'legacy');
});
