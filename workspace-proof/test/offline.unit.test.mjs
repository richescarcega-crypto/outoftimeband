// OFFLINE-SHOW (SHOW-1, COM-4): js/oot-offline.js on a stand-in browser (no screens): when the copy of the band's
// data on this device is cleared, Firestore's copy turned on before any read, and the plain status lines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const SRC = fs.readFileSync(path.join(ROOT, 'js', 'oot-offline.js'), 'utf8');

function store(init) {
  const m = new Map(Object.entries(init || {}));
  const s = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
  return new Proxy(s, { ownKeys: () => [...m.keys()], getOwnPropertyDescriptor: (t, k) => (m.has(k) ? { enumerable: true, configurable: true, value: m.get(k) } : Object.getOwnPropertyDescriptor(t, k)) });
}
function browser({ local, session, online = true, persist = 'ok', width = 412 } = {}) {
  const deleted = [], calls = [];
  const win = {
    localStorage: store(local), sessionStorage: store(session), navigator: { onLine: online, userAgent: 'Test' },
    screen: { width, height: 900 }, innerWidth: width, innerHeight: 900, location: { protocol: 'file:' },
    indexedDB: { deleteDatabase: (n) => deleted.push(n) }, addEventListener() {}, console
  };
  win.self = win;
  vm.runInNewContext(SRC, win);
  const db = { app: { options: { projectId: 'demo-oot-workspace' } }, enablePersistence(o) { calls.push(o); return persist === 'ok' ? Promise.resolve() : Promise.reject({ code: 'unimplemented' }); } };
  return { win, O: win.OOT_OFFLINE, db, deleted, calls };
}
const DBNAME = 'firestore/[DEFAULT]/demo-oot-workspace/main';

test('OFF1 an ordinary start keeps the copy and turns on Firestore\'s copy for every tab', async () => {
  const b = browser();
  b.O.start(b.db);
  assert.equal(JSON.stringify(b.calls), JSON.stringify([{ synchronizeTabs: false }]));   // one tab keeps the copy (no wait for a closed tab's turn)
  assert.deepEqual(b.deleted, []);
  await new Promise((r) => setImmediate(r));
  assert.equal(b.O._state.persist, 'on');
});

test('OFF2 after sign-out, leaving or losing a band, or deleting the account, the next start clears the copy, once', () => {
  for (const [label, opts] of [
    ['signed out', { local: { oot_offline_wipe: '1', oot_synced_b1: '1', oot_offline_ready: '{}' } }],
    ['left the band', { session: { 'oot-left-band': 'Marigold Static' } }],
    ['removed / band deleted', { session: { 'oot-band-gone': 'b1\u0001Marigold Static' } }],
    ['account deleted', { session: { 'oot-account-deleted': '1' } }]
  ]) {
    const b = browser(opts);
    b.O.start(b.db);
    assert.deepEqual(b.deleted, [DBNAME], label);
    assert.equal(b.win.localStorage.getItem('oot_offline_wipe'), null, label);
    assert.equal(b.win.localStorage.getItem('oot_synced_b1'), null, label + ': last-sync times go too');
    assert.equal(b.win.localStorage.getItem('oot_offline_ready'), null, label);
    // The same note still in this tab (its message not shown yet) doesn't clear it again on the next reload.
    if (opts.session) { assert.equal(b.O._needsWipe(), false, label + ': once'); }
  }
  const b = browser();
  b.O.forgetOnNextStart();
  assert.equal(b.O._needsWipe(), true, 'the sign-out path leaves the flag for the next start');
});

test('OFF3 a browser that can\'t keep a copy works as before and says nothing about being saved', async () => {
  const b = browser({ persist: 'no' });
  b.O.start(b.db);
  await new Promise((r) => setImmediate(r));
  assert.equal(b.O._state.persist, 'memory');
  b.O.markReady({ uid: 'u1', bandId: 'b1', gigId: 'g1' });
  assert.equal(b.O.status({ uid: 'u1', bandId: 'b1', gigId: 'g1', when: 'tonight' }).text, '');
});

test('OFF4 the plain lines: saved for tonight; no signal on a phone or a tablet; another account or gig gets nothing', async () => {
  const b = browser();
  b.O.start(b.db);
  await new Promise((r) => setImmediate(r));
  b.O.markReady({ uid: 'u1', bandId: 'b1', gigId: 'g1' });
  assert.equal(JSON.stringify(b.O.status({ uid: 'u1', bandId: 'b1', gigId: 'g1', when: 'tonight' })), JSON.stringify({ online: true, saved: true, text: 'Saved for tonight · no signal needed' }));
  assert.equal(b.O.status({ uid: 'u2', bandId: 'b1', gigId: 'g1', when: 'tonight' }).text, '', 'another account');
  assert.equal(b.O.status({ uid: 'u1', bandId: 'b1', gigId: 'g2', when: 'tomorrow' }).text, '', 'another gig');
  assert.equal(b.O.status({ uid: 'u1', bandId: 'b1', gigId: '', when: '' }).text, '', 'a setlist with no gig: nothing to claim');
  b.win.navigator.onLine = false;
  assert.equal(b.O.status({ uid: 'u1', bandId: 'b1', gigId: 'g1' }).text, 'No signal · showing what\'s saved on this phone');
  b.win.navigator.onLine = true; b.O.markSynced('b1'); b.win.navigator.onLine = false;
  assert.match(b.O.status({ uid: 'u1', bandId: 'b1', gigId: 'g1' }).text, /^No signal · showing what's saved on this phone \(last updated .+\)$/);
  const t = browser({ width: 820, online: false });
  assert.equal(t.O.device(), 'tablet');
  assert.equal(t.O.status({ bandId: 'b9' }).text, 'No signal · showing what this tablet last loaded');
});

test('OFF5 the last-sync time is only written with a signal (a reload with no signal keeps the real one)', () => {
  const b = browser({ online: false });
  b.O.markSynced('b1');
  assert.equal(b.O.syncedAt('b1'), 0);
});

// OFFLINE-LIVE-STAMP (audit, Dec 25): the published page stamps every script and style link with ?v=<commit>
// (production/build-live.mjs). The service worker skipped every URL with a query string, so the live copy kept only
// the page: a reload with no signal opened a blank app. The stamp is now handled; other query strings still aren't.
test('OFF6 the offline copy keeps the live page\'s ?v= stamped files, and still skips other query strings', () => {
  const SW = fs.readFileSync(path.join(ROOT, 'oot-offline-sw.js'), 'utf8');
  const listeners = {};
  const scope = 'https://app.example.test/';
  const self = { registration: { scope }, location: { href: scope + 'OneSignalSDKWorker.js' }, addEventListener: (t, f) => { listeners[t] = f; } };
  vm.runInNewContext(SW, { self, URL, caches: {}, fetch: () => new Promise(() => {}), setTimeout, clearTimeout, Promise });
  const taken = (url, mode = 'no-cors') => {
    let took = false;
    listeners.fetch({ request: { url, method: 'GET', mode, headers: { get: () => null } }, respondWith: () => { took = true; } });
    return took;
  };
  assert.equal(taken(scope + 'js/oot-app.js'), true, 'the test build\'s plain file');
  assert.equal(taken(scope + 'js/oot-app.js?v=e248203'), true, 'the live build\'s stamped script');
  assert.equal(taken(scope + 'css/oot-app.css?v=0123456789abcdef0123456789abcdef01234567'), true, 'a full-length stamp');
  assert.equal(taken(scope + 'index.html?_v=1735123456789'), false, 'the update check is never answered from the copy');
  assert.equal(taken(scope + 'js/oot-app.js?v=e248203&x=1'), false, 'anything more than the stamp is skipped');
  assert.equal(taken(scope + 'js/oot-app.js?v=../evil'), false, 'only a commit id counts as a stamp');
  assert.equal(taken('https://elsewhere.example/js/a.js?v=e248203'), false, 'other sites are never touched');
  assert.match(SW, /function prune\(html\)/, 'older versions\' stamped files are dropped when a fresh page arrives');
});
