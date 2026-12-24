// LEAVE-DELETE-ERRORS (Dec 24): Rich's two tools, run as he runs them (node <script> on his PC), against a local
// emulator standing in for the live project. Run with: npm run test:switchover (firebase emulators:exec --only firestore).
//   - purge-closed.mjs: a band its owner deleted in the app is listed (dry run writes nothing), then purged with every
//     record once --confirm matches; a running band and a band deleted today are untouched.
//   - error-reports.mjs: reports sent by phones (through the app's own send, js/oot-error-log.js) are grouped and listed;
//     prune deletes only reports older than 90 days and yesterday's counters.
// Shortcuts a customer can't take: the bands and old reports are SEEDED with the rules off, and the tools reach the
// emulator through OOT_LIVE_TOOL_TEST=1 (live-db.mjs refuses anything but a local emulator then).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import fs from 'node:fs';
import { openLiveDb } from '../migration/live-db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const EL = require('../../js/oot-error-log.js');
const MIG = path.join(__dirname, '..', 'migration');
const PROJECT = 'demo-oot-workspace';
if (!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')) throw new Error('run under firebase emulators:exec');
const TEST_ENV = { ...process.env, OOT_LIVE_TOOL_TEST: '1' }; delete TEST_ENV.GOOGLE_APPLICATION_CREDENTIALS;
const run = (script, args) => { const r = spawnSync(process.execPath, [path.join(MIG, script), ...args], { env: TEST_ENV, encoding: 'utf8', timeout: 120000 }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };

let testEnv, db, FV;
before(async () => {
  testEnv = await initializeTestEnvironment({ projectId: PROJECT, firestore: { rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8') } });
  await testEnv.clearFirestore();
  process.env.OOT_LIVE_TOOL_TEST = '1';
  db = openLiveDb(PROJECT).db;
  const fb = (await import('firebase/compat/app')).default; await import('firebase/compat/firestore');
  FV = fb.firestore.FieldValue;
});
after(async () => { if (testEnv) await testEnv.cleanup(); });

test('PURGE1 deleted bands are listed, then purged with all their records; running bands and recent deletions stay', async () => {
  const now = Date.now(), D = 24 * 3600 * 1000;
  for (const [id, name, closed] of [['ld-old', 'Fictional Gone Band', now - 9 * D], ['ld-new', 'Fictional Fresh Delete', now - 1 * D], ['ld-live', 'Fictional Live Band', null]]) {
    await db.doc(`bands/${id}`).set(Object.assign({ bandId: id, name, ownerUid: id + '-o' }, closed ? { closedAt: new Date(closed) } : {}));
    await db.doc(`bands/${id}/memberships/${id}-o`).set({ uid: id + '-o', role: 'owner', status: closed ? 'removed' : 'active' });
    await db.doc(`bands/${id}/setlists/s1`).set({ name: 'Set' });
    await db.doc(`bands/${id}/messages/m1`).set({ text: 'hello' });
  }
  await db.doc('betaBands/ld-old').set({ name: 'Fictional Gone Band' });
  let r = run('purge-closed.mjs', ['list', '--project', PROJECT]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /DRY RUN/); assert.match(r.out, /Deleted bands: 2 · due to purge \(deleted 7\+ days ago\): 1/);
  assert.match(r.out, /DUE +Fictional Gone Band \(ld-old\): deleted .*, 9 days ago, 4 records/);
  assert.match(r.out, /wait +Fictional Fresh Delete \(ld-new\): deleted .*, 1 day ago/);
  assert.ok(!/Fictional Live Band/.test(r.out));
  assert.ok((await db.doc('bands/ld-old').get()).exists, 'the dry run wrote nothing');
  r = run('purge-closed.mjs', ['purge', '--project', PROJECT, '--apply', '--confirm', '2']);
  assert.equal(r.code, 2, r.out); assert.match(r.out, /--confirm 1 is needed/);
  r = run('purge-closed.mjs', ['purge', '--project', PROJECT, '--apply', '--confirm', '1']);
  assert.equal(r.code, 0, r.out); assert.match(r.out, /Purged 1 deleted band/);
  assert.equal((await db.doc('bands/ld-old').get()).exists, false);
  assert.equal((await db.collection('bands/ld-old/messages').get()).size, 0, 'its records are gone too');
  assert.equal((await db.doc('betaBands/ld-old').get()).exists, false);
  assert.ok((await db.doc('bands/ld-new/setlists/s1').get()).exists, 'deleted yesterday: kept for the week');
  assert.ok((await db.doc('bands/ld-live/messages/m1').get()).exists, 'a running band is untouched');
  r = run('purge-closed.mjs', ['list', '--project', PROJECT, '--days', '45']);
  assert.equal(r.code, 2, r.out); assert.match(r.out, /within 30 days/);
});

test('ERRS1 reports sent the app\'s way are grouped and listed; prune keeps 90 days', async () => {
  const phone = testEnv.authenticatedContext('uid-ld-jo').firestore();
  const rep = EL.reportOf({ m: 'TypeError: x is undefined', f: 'oot-app.js:120', s: 'Songs', b: 'band-abc1234', n: 2 },
    { stack: 'TypeError\n    at rSongs (https://app.example.test/js/oot-app.js:120:5)', origin: 'https://app.example.test', ua: 'Chrome/120 Android' });
  assert.equal(await EL.send(phone, 'uid-ld-jo', rep, FV.serverTimestamp()), true);
  assert.equal(await EL.send(phone, 'uid-ld-jo', Object.assign({}, rep, { n: 1, s: 'Home' }), FV.serverTimestamp()), true);
  // SEEDED: one 100-day-old report and yesterday's counter for another account.
  await db.doc('errorReports/OLDoldOLDoldOLDold12').set({ m: 'Old error', f: 'a.js:1', st: '', s: '', b: '', br: '', n: 1, at: new Date(Date.now() - 100 * 864e5) });
  await db.doc('errorGate/uid-ld-ed').set({ d: '2020-1-1', c: 3, last: 'x' });
  let r = run('error-reports.mjs', ['list', '--project', PROJECT]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /1 different error/);
  assert.match(r.out, /3× in 2 reports {2}TypeError: x is undefined {2}\(oot-app\.js:120\)/);
  assert.match(r.out, /screens: Songs, Home/); assert.match(r.out, /browsers: Chrome 120 · Android/);
  assert.match(r.out, /rSongs \(oot-app\.js:120\)/);
  assert.ok(!/uid-ld-jo/.test(r.out), 'no account in what Rich reads');
  r = run('error-reports.mjs', ['prune', '--project', PROJECT]);
  assert.equal(r.code, 0, r.out); assert.match(r.out, /DRY RUN.*1 report older than 90 days and 1 old daily counter/);
  assert.ok((await db.doc('errorReports/OLDoldOLDoldOLDold12').get()).exists);
  r = run('error-reports.mjs', ['prune', '--project', PROJECT, '--apply']);
  assert.equal(r.code, 0, r.out); assert.match(r.out, /Deleted: 1 report/);
  assert.equal((await db.doc('errorReports/OLDoldOLDoldOLDold12').get()).exists, false);
  assert.equal((await db.doc('errorGate/uid-ld-ed').get()).exists, false);
  assert.ok((await db.doc('errorGate/uid-ld-jo').get()).exists, 'today\'s counter stays');
  assert.equal((await db.collection('errorReports').get()).size, 2, 'recent reports stay');
});
