// Unit tests for js/oot-setlist-store.js with a recording fake Firestore (no emulator).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const STORE = require(path.join(__dirname, '../../js/oot-setlist-store.js'));
const ACCESS = require(path.join(__dirname, '../../js/oot-band-access.js'));

/** Fake compat Firestore that records every path touched. */
function fakeDb({ docs = {}, failWrites = false } = {}) {
  const touched = [];
  const writes = [];
  function snapOf(p) {
    const d = docs[p];
    return { exists: !!d, id: p.split('/').pop(), data: () => (d ? JSON.parse(JSON.stringify(d)) : undefined) };
  }
  function queryOf(p) {
    return {
      orderBy() { return this; },
      onSnapshot(next) {
        const rows = Object.keys(docs).filter((k) => k.startsWith(p + '/') && k.split('/').length === p.split('/').length + 1).map(snapOf);
        setTimeout(() => next({ forEach: (fn) => rows.forEach(fn) }), 0);
        return () => {};
      },
      get() {
        const rows = Object.keys(docs).filter((k) => k.startsWith(p + '/')).map(snapOf);
        return Promise.resolve({ forEach: (fn) => rows.forEach(fn) });
      }
    };
  }
  function docRef(p) {
    touched.push(p);
    return {
      get: () => Promise.resolve(snapOf(p)),
      set: (data) => {
        writes.push([p, data]);
        if (failWrites) { const e = new Error('denied'); e.code = 'permission-denied'; return Promise.reject(e); }
        docs[p] = data; return Promise.resolve();
      },
      delete: () => { writes.push([p, null]); delete docs[p]; return Promise.resolve(); }
    };
  }
  return {
    touched, writes, docs,
    doc: docRef,
    collection(p) { touched.push(p); return Object.assign(queryOf(p), { doc: (id) => docRef(p + '/' + id) }); }
  };
}

test('S1 no config means r968 legacy mode; a config never silently means legacy', () => {
  assert.deepEqual(STORE.resolveMode(null), { mode: 'legacy' });
  assert.deepEqual(STORE.resolveMode(undefined), { mode: 'legacy' });
  assert.deepEqual(STORE.resolveMode({ setlists: { mode: 'band', bandId: 'neon-lanterns' } }), { mode: 'band', bandId: 'neon-lanterns' });
  assert.throws(() => STORE.resolveMode({ setlists: { mode: 'bnad' } }), /Unknown setlist storage mode/);
  assert.throws(() => STORE.resolveMode({ setlists: { mode: 'band' } }), /needs a bandId/);
});

test('S2 legacy mode reads and writes exactly what r968 did', async () => {
  const sl = { id: 1700000000001, name: 'Old Format', gd: '', songs: [{ id: 1.5, t: 'A' }], created: 1, linkedGigId: '9' };
  const db = fakeDb({ docs: { 'setlists/1700000000001': sl } });
  const store = STORE.create({ db, config: null });
  assert.equal(store.mode, 'legacy');
  const rows = await new Promise((resolve) => store.listen(resolve));
  assert.deepEqual(rows[0], sl, 'stored numeric id wins over the document key, as in r968');
  await store.save(rows[0]);
  assert.deepEqual(db.writes, [['setlists/1700000000001', sl]]);
});

test('S3 band mode never touches the shared setlists collection, even when everything fails', async () => {
  // Not a member: no membership doc.
  const db = fakeDb({ docs: { 'setlists/1': { name: 'shared', songs: [], created: 1 } } });
  const store = STORE.create({ db, config: { setlists: { mode: 'band', bandId: 'neon-lanterns' } }, bandAccess: ACCESS, getUid: () => Promise.resolve('uid-x') });
  const err = await new Promise((resolve) => store.listen(() => resolve(null), resolve));
  assert.equal(err.code, 'not-a-member');
  await assert.rejects(store.save({ id: 'x', name: 'x', songs: [] }));
  await assert.rejects(store.remove('x'));
  assert.ok(db.touched.every((p) => p.startsWith('bands/')), 'only band paths touched: ' + JSON.stringify(db.touched));
  assert.deepEqual(db.writes, []);
});

test('S4 band mode with no signed-in user or no band module fails closed', async () => {
  const db = fakeDb();
  const signedOut = STORE.create({ db, config: { setlists: { mode: 'band', bandId: 'neon-lanterns' } }, bandAccess: ACCESS, getUid: () => Promise.resolve(null) });
  await assert.rejects(signedOut.ready, (e) => e.code === 'not-signed-in');
  const noModule = STORE.create({ db, config: { setlists: { mode: 'band', bandId: 'neon-lanterns' } }, getUid: () => Promise.resolve('u') });
  await assert.rejects(noModule.ready, (e) => e.code === 'no-band-access');
  const badMode = STORE.create({ db, config: { setlists: { mode: 'shared' } } });
  await assert.rejects(badMode.save({ id: 1, name: 'x', songs: [] }), (e) => e.code === 'invalid-config');
  assert.deepEqual(db.touched, []);
});

test('S5 band mode save goes to the band path; a denied write rejects (never reports success)', async () => {
  // A musician in a band whose "Who can change setlists" is Everyone (SETLIST-MEMBER-EDIT; S5b: the default).
  const docs = { 'bands/neon-lanterns/memberships/u1': { uid: 'u1', memberId: 'nl3', role: 'member', status: 'active' }, 'bands/neon-lanterns': { name: 'The Neon Lanterns', setlistEdit: 'everyone' } };
  const ok = fakeDb({ docs: { ...docs } });
  const store = STORE.create({ db: ok, config: { setlists: { mode: 'band', bandId: 'neon-lanterns' } }, bandAccess: ACCESS, getUid: () => Promise.resolve('u1') });
  const saved = await store.save({ id: 1700000000002, name: 'New', songs: [], created: 5, junk: 'dropped' });
  assert.equal(saved.createdBy, 'nl3');
  assert.deepEqual(ok.writes.map((w) => w[0]), ['bands/neon-lanterns/setlists/1700000000002']);
  assert.ok(!('junk' in ok.writes[0][1]));

  const denied = fakeDb({ docs: { ...docs }, failWrites: true });
  const store2 = STORE.create({ db: denied, config: { setlists: { mode: 'band', bandId: 'neon-lanterns' } }, bandAccess: ACCESS, getUid: () => Promise.resolve('u1') });
  await assert.rejects(store2.save({ id: 'x', name: 'x', songs: [] }), (e) => e.code === 'save-failed' && STORE.describeError(e).includes('permission'));
  assert.ok(denied.touched.every((p) => p.startsWith('bands/')));
});

test('S5b a musician\'s save is refused before any write when the band keeps setlists to owners and admins', async () => {
  for (const band of [{ name: 'The Neon Lanterns' }, { name: 'The Neon Lanterns', setlistEdit: 'admins' }]) {
    const db = fakeDb({ docs: { 'bands/neon-lanterns/memberships/u1': { uid: 'u1', memberId: 'nl3', role: 'member', status: 'active' }, 'bands/neon-lanterns': band } });
    const store = STORE.create({ db, config: { setlists: { mode: 'band', bandId: 'neon-lanterns' } }, bandAccess: ACCESS, getUid: () => Promise.resolve('u1') });
    await assert.rejects(store.save({ id: 'x', name: 'x', songs: [] }), (e) => STORE.describeError(e).includes('permission'));
    assert.deepEqual(db.writes, [], 'nothing written');
    assert.equal(store.can('setlist.update'), false);
    // The setting changes while the band is open: the session follows it.
    store.session().setBand({ setlistEdit: 'everyone' });
    assert.equal(store.can('setlist.update'), true);
  }
});
