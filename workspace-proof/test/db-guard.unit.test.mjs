// DB-CRASH: which saves are done again after the database library died (js/oot-db-guard.js). Pure parts only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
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

test('DBG-U8 a save that names its own fields is checked and done again too, and never touches the others', () => {
  const only = (d, keys) => Object.assign(set('bands/b/gigPrivate/g', d), { mf: keys });
  assert.equal(G.applied(only({ contact: 'Lou 555' }, ['contact']), { contact: 'Lou 555', fee: 1 }), true);
  assert.equal(G.applied(only({ contact: 'Lou 555' }, ['contact']), { contact: '', fee: 1 }), false);
  assert.equal(G.applied(only({ m: { a: 1 } }, ['m']), { m: { a: 1, b: 2 } }), false, 'a field named is replaced whole');
  assert.equal(G.applied(only({ contact: 'Lou 555' }, ['contact']), null), false);
  const a = w(only({ contact: 'Lou' }, ['contact'])), b = w(only({ contact: 'Lou 555' }, ['contact'])), c = w(only({ fee: 1 }, ['fee']));
  assert.deepEqual(G.plan([a, b], [false, true]), { again: [], unsure: [] }, 'the newer contact stays');
  assert.deepEqual(G.plan([a, c], [false, true]), { again: [0], unsure: [] }, 'another field is not covered');
});

test('DBG-U9 the change is named only when it is one whole gig, rehearsal, song or setlist', () => {
  const gig = w(set('bands/b/events/e', { type: 'gig' })), det = w(set('bands/b/gigdetails/e', { venue: 'x' })), song = w(set('bands/b/library/1', {}));
  assert.equal(G.thing(gig), 'gig'); assert.equal(G.thing(det), 'gig'); assert.equal(G.thing(song), 'song');
  assert.equal(G.thing(w(set('bands/b/events/e', { type: 'rehearsal' }))), 'rehearsal');
  assert.equal(G.thing(w(set('bands/b/setlists/s', {}))), 'setlist');
  assert.equal(G.thing(w(set('bands/b/events/e', { type: 'blackout' }))), '');
  assert.equal(G.thing(w({ p: 'bands/b/events/e', k: 'delete' })), '', 'a deleted gig was not "just saved"');
  assert.equal(G.thing(w({ p: 'bands/b/events/e', k: 'update', d: pack({ 'votes.pat': 'yes' }) })), '');
  assert.equal(G.oneThing([{ tap: 1, n: 'gig' }, { tap: 1, n: '' }]), 'gig', 'the gig\'s other parts');
  assert.equal(G.oneThing([{ tap: 1, n: 'gig' }, { tap: 2, n: 'song' }]), '');
  assert.equal(G.oneThing([{ tap: 1, n: 'gig' }, { tap: 2, n: '' }]), '', 'another change is waiting too: not only the gig');
  assert.equal(G.oneThing([]), '');
});

/** The guard in a made-up page with a made-up library: get() answers as told. Returns what it kept for the next page. */
async function page(run) {
  const kept = {}, on = {}, el = { style: {}, setAttribute() {}, appendChild() {}, firstChild: {}, lastChild: {} };
  let answers = [], dead = false;
  const boom = () => new Error('FIRESTORE (10.7.1) INTERNAL ASSERTION FAILED: Unexpected state');
  class Doc { constructor(p) { this.path = p; } get() { if (dead === 'throws') throw boom(); return new Promise((ok, no) => answers.push({ ok, no })); } set() { return new Promise((ok, no) => answers.push({ ok, no })); } update() {} delete() {} onSnapshot() {} }
  class Query { get() {} onSnapshot() {} } class Batch { set() {} update() {} delete() {} commit() {} } class Col { doc() {} add() {} }
  class Db { runTransaction() {} onSnapshotsInSync(f) { if (dead) throw boom(); setTimeout(f, 0); return () => {}; } }
  const firestore = Object.assign(() => new Db(), { DocumentReference: Doc, WriteBatch: Batch, CollectionReference: Col, Query, Firestore: Db, FieldValue: {} });
  const document = { addEventListener: (t, f) => { (on[t] = on[t] || []).push(f); }, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: () => el, head: el, body: el };
  let loaded; const reloaded = new Promise((r) => { loaded = r; });
  const g = { firebase: { firestore, auth: () => ({ currentUser: { uid: 'u1' } }) }, document, setTimeout, clearTimeout, setInterval, clearInterval, Promise, URL, console, navigator: { onLine: true },
    sessionStorage: { getItem: (k) => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = v; }, removeItem: (k) => { delete kept[k]; } },
    fetch: (u) => (/slow/.test(u) ? new Promise((r) => setTimeout(() => r({ ok: true }), 900)) : Promise.resolve({ ok: true })), OOT_BAND_PUSH: { url: 'https://push.test/slow' }, addEventListener: (t, f) => { (on[t] = on[t] || []).push(f); }, location: { href: 'http://x/', reload: () => loaded() } };
  g.self = g; vm.runInNewContext(fs.readFileSync(new URL('../../js/oot-db-guard.js', import.meta.url), 'utf8'), g);
  const tap = (cls) => { const b = { id: '', getAttribute: () => cls, closest: (q) => (/oot-dbg/.test(q) ? null : b) }; on.click.forEach((f) => f({ target: b })); };
  await run({ Doc, tap, fetch: (u) => g.fetch(u, { method: 'POST' }), answers, guard: g.OOT_DB_GUARD, boom, die: (how) => { dead = how || true; on.error.forEach((f) => f({ error: boom() })); } });
  await reloaded; return JSON.parse(kept.oot_db_resume);
}
const tick = () => new Promise((r) => setTimeout(r, 5));

test('DBG-U10 a read on its way when the library dies is asked about after Save or Remove, and never for looking around or the app\'s own reads', async () => {
  const at = 'bands/b/memberships/sam';
  assert.equal((await page(async (x) => { x.tap('onb-primary me-save'); new x.Doc(at).get(); await tick(); x.die(); })).check, 'read ' + at);
  assert.equal((await page(async (x) => { x.tap('roles-set'); new x.Doc('first').get().then(() => new x.Doc(at).get()); x.answers[0].ok({}); await tick(); x.die(); })).check, 'read ' + at, 'a second look-up, started by the first one\'s answer');
  assert.equal((await page(async (x) => { x.tap('oot-btn-danger'); new x.Doc(at).get(); x.answers[0].ok({}); await tick(); x.die(); })).check, '', 'answered: nothing is open');
  assert.equal((await page(async (x) => { x.tap('tb'); new x.Doc(at).get(); await tick(); x.die(); })).check, '', 'a tab');
  assert.equal((await page(async (x) => { x.tap('oot-btn-primary'); x.tap('oot-x oot-close'); new x.Doc(at).get(); await tick(); x.die(); })).check, '', 'the last tap was only Close');
  assert.equal((await page(async (x) => { x.tap('onb-primary'); x.guard.background(() => new x.Doc(at).get()); await tick(); x.die(); })).check, '', 'the app\'s own');
});

test('DBG-U11 a read that fails with the crash waits for the new page and is noted by its place; the caller never sees an error', async () => {
  for (const cls of ['oot-btn-danger', 'tb']) {
    let told = null;
    const rec = await page(async (x) => { x.tap(cls); new x.Doc('bands/b').get().then(() => { told = 'answer'; }, (e) => { told = String(e); }); x.die(); x.answers[0].no(x.boom()); await tick(); });
    assert.equal(told, null, 'the caller was told: ' + told);
    assert.equal(rec.check, cls === 'tb' ? '' : 'read bands/b');
  }
});

test('DBG-U12 a save answered a moment ago is a reason to ask only while it may have a next step', async () => {
  const inv = 'bands/b/memberships/i', msg = 'bands/b/messages/m', nap = (ms) => new Promise((r) => setTimeout(r, ms));
  const run = (between, first = inv) => page(async (x) => { x.tap('onb-primary'); new x.Doc(first).set({}); x.answers[0].ok(); await tick(); await between(x); x.tap('send'); new x.Doc(msg).set({ t: 'hi' }); x.die(); });
  const done = await run(() => nap(400));
  assert.equal(done.check, '', 'finished, and they went on to something else'); assert.equal(done.writes.length, 1);
  assert.equal((await run(() => {})).check, 'step ' + inv, 'answered only just now: its next step may be starting');
  assert.equal((await run(async (x) => { new x.Doc('bands/b').get(); await nap(400); })).check, 'step ' + inv + ' then bands/b', 'it looked something up, not answered yet');
  assert.equal((await run(async (x) => { new x.Doc('bands/b').get(); await nap(400); x.answers[1].ok({}); await nap(400); })).check, '', 'answered, and nothing came of it');
  assert.equal((await page(async (x) => { x.tap('onb-primary'); new x.Doc(inv).set({}); x.answers[0].ok(); await nap(400); x.die(); })).check, 'step ' + inv, 'nothing else tapped: still the last thing they did');
  assert.equal((await run(async (x) => { new x.Doc('bands/b').get(); await nap(400); }, 'bands/b/invites/i')).check, '', 'an invitation is done in one save: its list still loading is no reason to ask');
  // The app's own watch on the invitations looks them up again before the save is answered.
  const early = await page(async (x) => { x.tap('onb-primary inv-create'); new x.Doc('bands/b/invites/i').set({ a: 1 }); new x.Doc('bands/b/invites').get(); await tick(); x.answers[0].ok(); await nap(400); x.tap('send'); new x.Doc(msg).set({ t: 'hi' }); x.die(); });
  assert.equal(early.check, '', 'the list was asked for before the save was answered'); assert.equal(early.writes.length, 1);
  // A weak signal: the gig is saved, and the look-up before telling the band takes longer than 3 seconds.
  const weak = (then) => page(async (x) => { x.tap('onb-primary er-save'); new x.Doc('bands/b/events/1').set({ type: 'gig' }); await nap(3050); x.answers[0].ok(); await tick(); new x.Doc('bands/b/gigNotices').get(); await nap(3200); await then(x); x.die(); });
  assert.equal((await weak(() => {})).check, 'step bands/b/events/1 then bands/b/gigNotices', 'the band may never have been told');
  assert.equal((await weak(async (x) => { x.answers[1].ok({}); await tick(); })).check, 'step bands/b/events/1 then bands/b/gigNotices', 'answered only just now');
  assert.equal((await weak(async (x) => { x.answers[1].ok({}); await nap(400); })).check, '', 'answered, and nothing came of it');
});

test('DBG-U17 who a phone alert reached is noted as the app\'s own save, with or without the crash recovery there; a refused note bothers nobody', async () => {
  const src = fs.readFileSync(new URL('../../js/oot-app.js', import.meta.url), 'utf8'), at = src.indexOf('function _ootRecordPhone(');
  const push = { state: 'sent', sent: ['a'], failed: ['b'], muted: ['c'] }, rec = ['a', 'b', 'c', 'd'];
  for (const guard of [true, false]) {
    const saved = {}; let own = false, mine = 0; const g = { db: { doc: (p) => ({ update: (d) => { if (own) mine++; saved[p] = d.phone; return p.endsWith('b') ? Promise.reject(new Error('refused')) : Promise.resolve(); } }) } };
    if (guard) g.OOT_DB_GUARD = { own: (fn) => { own = true; try { return fn(); } finally { own = false; } } };
    g.window = g; vm.runInNewContext(src.slice(at, src.indexOf('\n}\n', at) + 2), g);
    g._ootRecordPhone('band', 'c1', rec, push); await tick();   // a rejection nobody caught would fail this test
    const P = 'bands/band/gigNotices/c1__'; assert.deepEqual(saved, { [P + 'a']: 'sent', [P + 'b']: 'failed', [P + 'c']: 'muted', [P + 'd']: 'unavailable' });
    assert.equal(mine, guard ? 4 : 0);
    g._ootRecordPhone('band', 'c2', ['a'], { state: 'not-configured' }); assert.equal(saved['bands/band/gigNotices/c2__a'], 'not-set-up');
  }
});

test('DBG-U16 a gig added, then a message: its phone alert still going out is no reason to ask; another call is', async () => {
  const gig = 'bands/b/events/1', nap = (ms) => new Promise((r) => setTimeout(r, ms));
  const run = (url) => page(async (x) => { x.tap('oot-btn-primary'); new x.Doc(gig).set({ type: 'gig' }); x.answers[0].ok(); await tick(); x.fetch(url); await nap(400); x.tap('send'); new x.Doc('bands/b/messages/m').set({ t: 'hi' }); x.die(); });
  const rec = await run('https://push.test/slow'); assert.equal(rec.check, ''); assert.equal(rec.writes.length, 1, 'the message is kept');
  assert.equal((await run('https://other.test/slow')).check, 'step ' + gig + ' then call');
});

test('DBG-U13 a save the app makes by itself is kept to be done again, but is never the person\'s', async () => {
  const at = 'bands/b/busy/u1__x1';
  const rec = await page(async (x) => { x.tap('onb-primary'); await x.guard.own(() => { new x.Doc('bands/b/busy').get(); new x.Doc(at).set({ date: '2027-02-01' }); }); x.die(); });
  assert.equal(rec.writes.length, 1); assert.equal(rec.writes[0].own, 1); assert.equal(rec.writes[0].tap, undefined);
  assert.equal(rec.check, ''); assert.equal(rec.named, ''); assert.equal(rec.lost, false);
});

test('DBG-U14 the app open twice: a save refused because the other copy has the phone\'s data is kept and never fails in the person\'s face; the next load leaves the data to the other copy', async () => {
  let told = null; const no = new Error('Failed to obtain exclusive access to the persistence layer. To allow shared access, ...');
  const rec = await page(async (x) => { x.tap('send'); new x.Doc('bands/b/messages/m').set({ t: 'hi' }).then(() => { told = 'saved'; }, (e) => { told = String(e); }); x.answers[0].no(no); await tick(); });
  assert.equal(told, null); assert.equal(rec.taken, true); assert.equal(rec.writes.length, 1);
  const off = (guard) => { let asked = 0; const g = { document: { body: null, addEventListener() {} }, addEventListener() {}, navigator: {}, location: { protocol: 'x' }, sessionStorage: { getItem: () => null }, localStorage: { getItem: () => null }, console, OOT_DB_GUARD: guard };
    g.self = g; vm.runInNewContext(fs.readFileSync(new URL('../../js/oot-offline.js', import.meta.url), 'utf8'), g);
    g.OOT_OFFLINE.start({ enablePersistence: () => { asked++; return Promise.resolve(); } }); return [asked, g.OOT_OFFLINE._state.persist]; };
  assert.deepEqual(off({ noCopy: true }), [0, 'memory']);
  assert.deepEqual(off({ noCopy: false }), [1, 'on']); assert.deepEqual(off(undefined), [1, 'on']);
});

test('DBG-U15 the real library, both ways it dies: noticed once each, never kept busy by its own errors; an error that leaves it alive is no reason to reload', () => {
  // A process of its own: the library's unhandled errors are the point here. No network: nothing is sent.
  const script = `
    const fs = require('node:fs'), vm = require('node:vm');
    const firebase = require('firebase-10-7-1/compat/app').default || require('firebase-10-7-1/compat/app'); require('firebase-10-7-1/compat/firestore');
    console.error = () => {}; firebase.firestore.setLogLevel('silent');
    firebase.initializeApp({ projectId: 'demo-x' }); const db = firebase.firestore(); db.disableNetwork();
    firebase.auth = () => ({ currentUser: null });
    const on = {}, kept = {}; let loads = 0, errors = 0;
    const add = (t, f) => { (on[t] = on[t] || []).push(f); };
    const g = { firebase, document: { addEventListener: add, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null }, setTimeout, clearTimeout, setInterval, clearInterval, Promise, URL, console, navigator: { onLine: true },
      sessionStorage: { getItem: (k) => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = v; }, removeItem: (k) => { delete kept[k]; } },
      fetch: () => Promise.resolve({ ok: true }), addEventListener: add, location: { href: 'http://x/', reload: () => { loads++; } } };
    g.self = g; vm.runInNewContext(fs.readFileSync(process.env.GUARD, 'utf8'), g);
    const event = (e) => { if (++errors > 2000) { process.stdout.write('BUSY FOR EVER'); process.exit(); } on.unhandledrejection.forEach((f) => f({ reason: e })); };
    process.on('unhandledRejection', event); process.on('uncaughtException', event);
    const boom = new Error('FIRESTORE (10.7.1) INTERNAL ASSERTION FAILED: Unexpected state'), q = db._delegate._queue;
    setTimeout(() => { if (process.env.HOW === 'noted') q.enqueueAndForget(() => Promise.reject(boom)); else if (process.env.HOW === 'quiet') q.enqueueAndForget(() => { throw boom; }); else { Promise.reject(boom); setTimeout(() => Promise.reject(boom), 300); } }, 50);
    setTimeout(() => { process.stdout.write(JSON.stringify({ loads, errors, dead: g.OOT_DB_GUARD._stats().dead })); process.exit(); }, 2700);`;
  const run = (HOW) => { const r = spawnSync(process.execPath, ['-e', script], { cwd: new URL('..', import.meta.url), env: { ...process.env, HOW, GUARD: process.env.OOT_GUARD || fileURLToPath(new URL('../../js/oot-db-guard.js', import.meta.url)), NODE_TEST_CONTEXT: '' }, encoding: 'utf8', timeout: 30000 }); assert.doesNotMatch(r.stdout, /BUSY/, HOW); assert.ok(r.stdout, r.stderr); return JSON.parse(r.stdout); };
  for (const how of ['noted', 'quiet']) { const r = run(how); assert.equal(r.dead, true, how); assert.equal(r.loads, 1, how); assert.ok(r.errors < 30, how + ': ' + r.errors); }
  assert.deepEqual([run('alive').dead, run('alive').loads], [false, 0]);
});
