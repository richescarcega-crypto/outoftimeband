// SWITCH-OVER DRY RUN, end to end, in the order of SWITCHOVER.md — against a local Firestore emulator standing in
// for the live project (r968's collections and the new band live side by side, as in production).
//   2. lock r968 (the locked rules)  →  3. final export  →  4. verify  →  5. dry-run the copy  →  6. confirm
//   →  7. live copy  →  repeat-safe rerun  →  a band edit is never overwritten  →  rollback report (read-only).
// The tools run as Rich will run them (node … on the command line), through their live path (live-db.mjs).
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//  - OOT_LIVE_TOOL_TEST=1 lets the live tools use the local emulator with no service-account key (live-db.mjs and
//    export-production.mjs refuse it otherwise; SW-U1 and SW1 prove the refusals).
//  - SEEDED: the fictional r968 data (representative-r968.mjs) is loaded straight into r968's collections, and the
//    band "Out of Time" and its owner are written directly (on the day, Rich creates the band in the app).
//  - A band edit "in the new app" is written directly with the Admin SDK.
//  - The r968 phone's write while locked is a rules-unit-testing client with no sign-in, as r968 has none.
// Run with: npm run test:switchover
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, addDoc, collection, query, limit } from 'firebase/firestore';
import { representativeR968 } from '../migration/representative-r968.mjs';
import { loadSource } from '../migration/migrate-r968.mjs';
import { exportTree, exportRootCollections } from '../migration/store.mjs';
import { openLiveDb } from '../migration/live-db.mjs';
import { buildRules, R968_LIVE_COLLECTIONS } from '../../production/build-rules.mjs';
import { loadRules } from '../browser/emulator-helpers.mjs';
import { standInImagesDir } from '../migration/band-images.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIG = path.join(__dirname, '..', 'migration');
const PROJECT = 'demo-oot-workspace';
const BAND = 'out-of-time-sw';
const OWNER_UID = 'rich-uid-sw';
if (!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')) throw new Error('run under firebase emulators:exec (npm run test:switchover)');
const PRIV = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-private-sw-'));   // "~/oot-private" on Rich's PC: outside the repo
// PHOTOS-PRIVATE: fictional stand-ins under the band pictures' names (the real ones are not in the repository).
const TEST_ENV = { ...process.env, OOT_LIVE_TOOL_TEST: '1', OOT_BAND_IMAGES_DIR: standInImagesDir() }; delete TEST_ENV.GOOGLE_APPLICATION_CREDENTIALS;
const run = (script, args, env = TEST_ENV) => { const r = spawnSync(process.execPath, [path.join(MIG, script), ...args], { env, encoding: 'utf8', timeout: 180000 }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
const fp = (out) => (/Plan fingerprint: ([0-9a-f]{16})/.exec(out) || [])[1];
const counts = (out) => { const m = /New (\d+) · updated (\d+) · removed (\d+) · unchanged (\d+) · conflicts (\d+)/.exec(out); return m ? { creates: +m[1], updates: +m[2], deletes: +m[3], unchanged: +m[4], conflicts: +m[5] } : null; };

let testEnv, db;
const SNAP = representativeR968({ today: new Date(2026, 11, 5) });
before(async () => {
  testEnv = await initializeTestEnvironment({ projectId: PROJECT, firestore: { rules: buildRules('open') } });
  await testEnv.clearFirestore();
  process.env.OOT_LIVE_TOOL_TEST = '1';
  db = openLiveDb(PROJECT).db;
});
after(async () => { if (testEnv) await testEnv.cleanup(); });
const r968Now = () => exportRootCollections(db, R968_LIVE_COLLECTIONS);

test('SW1 the whole switch-over in order, on a stand-in for the live project: lock, export, verify, dry run, confirm, copy, rerun, rollback report', async () => {
  // Before: r968 in use (SEEDED), the open rules; the band exists (SEEDED: Rich creates it in the app).
  await loadSource(db, SNAP);
  await db.doc(`bands/${BAND}`).set({ bandId: BAND, name: 'Out of Time', ownerUid: OWNER_UID, createdAt: Date.now(), createdBy: OWNER_UID });
  await db.doc(`bands/${BAND}/memberships/${OWNER_UID}`).set({ uid: OWNER_UID, memberId: OWNER_UID, role: 'owner', status: 'active', displayName: 'Rich', joinedAt: Date.now() });
  await db.doc(`bands/${BAND}/members/${OWNER_UID}`).set({ name: 'Rich', inst: 'Guitar', color: '#4a9eff', status: 'active', order: 0, role: 'owner', uid: OWNER_UID });
  const phone = testEnv.unauthenticatedContext().firestore();   // an r968 phone: no sign-in
  await assertSucceeds(addDoc(collection(phone, 'messages'), { text: 'Before the freeze', from: 'Amy', ts: Date.now() }));
  const beforeLock = await r968Now();

  // 2. LOCK r968: the locked rules. r968 phones can still read, can't add or change anything. The band rules are unchanged.
  await loadRules(buildRules('locked'));
  for (const c of ['messages', 'events', 'setlists', 'pay', 'members']) {
    await assertFails(addDoc(collection(phone, c), { text: 'Typed after the freeze', ts: Date.now() }));
  }
  const anyMsg = Object.keys(beforeLock.messages)[0];
  await assertSucceeds(getDoc(doc(phone, 'messages', anyMsg)));
  await assertFails(setDoc(doc(phone, 'messages', anyMsg), { text: 'edited after the freeze' }));
  await assertFails(getDoc(doc(phone, `bands/${BAND}`)), 'band data still needs a member');
  assert.deepEqual(await r968Now(), beforeLock, 'nothing reached r968 after the lock');

  // 3. FINAL EXPORT (read-only; still works while locked).
  const exportFile = path.join(PRIV, 'r968-export-final.json');
  let r = run('export-production.mjs', ['--project', PROJECT, '--out', exportFile], { ...TEST_ENV, OOT_R968_EXPORT: 'read-only' });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Firebase: LOCAL EMULATOR \(test\) demo-oot-workspace — reading only/);
  const exported = JSON.parse(fs.readFileSync(exportFile, 'utf8'));
  assert.equal(Object.keys(exported.collections.messages).length, Object.keys(beforeLock.messages).length, 'every message, including the last one before the freeze');
  assert.ok(Object.values(exported.collections.messages).some((m) => m.text === 'Before the freeze'));

  // 4. VERIFY.
  r = run('verify-export.mjs', [exportFile]);
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /FAIL/);

  // 5. DRY RUN (the default): nothing written, a plan fingerprint and an audit report naming the project.
  const out = path.join(PRIV, 'switchover');
  const manifest = path.join(PRIV, 'live-manifest.json');
  const base = ['--project', PROJECT, '--band', BAND, '--snapshot', exportFile, '--manifest', manifest, '--out', out];
  const bandBefore = await exportTree(db, `bands/${BAND}`);
  r = run('live-copy.mjs', base);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /DRY RUN \(nothing written\)/);
  assert.match(r.out, /Firebase: LOCAL EMULATOR \(test\) demo-oot-workspace/);
  assert.match(r.out, /Band: Out of Time \(out-of-time-sw\) · owner Rich/);
  const plan1 = fp(r.out), c1 = counts(r.out);
  assert.ok(plan1 && c1.creates > 50 && c1.conflicts === 0, r.out);
  assert.deepEqual(await exportTree(db, `bands/${BAND}`), bandBefore, 'the dry run wrote nothing to the band');
  assert.ok(!fs.existsSync(manifest), 'and no manifest');
  // 6. CONFIRM: the audit report Rich reads.
  const md = fs.readdirSync(out).filter((f) => /^live-copy-dryrun-.*\.md$/.test(f));
  assert.equal(md.length, 1);
  const report = fs.readFileSync(path.join(out, md[0]), 'utf8');
  for (const want of ['**Firebase:** LOCAL EMULATOR (test) demo-oot-workspace', 'Out of Time (`out-of-time-sw`)', 'r968-export-final.json', 'Plan fingerprint:** `' + plan1 + '`',
    '### New, by collection', '- events:', '- messages:', '## Problems to review', '## Payouts whose split is not on record', `--apply --plan ${plan1} --confirm "${PROJECT}/${BAND}"`]) assert.ok(report.includes(want), 'audit report has: ' + want + '\n' + report);
  const audit = JSON.parse(fs.readFileSync(path.join(out, md[0].replace(/\.md$/, '.json')), 'utf8'));
  assert.equal(audit.plan.creates, c1.creates); assert.equal(audit.written, null);
  assert.equal(audit.snapshot.documents.messages, Object.keys(exported.collections.messages).length);

  // 7. LIVE COPY — refused without the typed confirmation, refused with a stale fingerprint, written with both.
  r = run('live-copy.mjs', [...base, '--apply', '--plan', plan1]);
  assert.equal(r.code, 2, r.out); assert.match(r.out, /--confirm "demo-oot-workspace\/out-of-time-sw"/);
  r = run('live-copy.mjs', [...base, '--apply', '--plan', '0000000000000000', '--confirm', `${PROJECT}/${BAND}`]);
  assert.equal(r.code, 1, r.out); assert.match(r.out, /changed|fingerprint/i);
  assert.deepEqual(await exportTree(db, `bands/${BAND}`), bandBefore, 'a refused copy writes nothing');
  r = run('live-copy.mjs', [...base, '--apply', '--plan', plan1, '--confirm', `${PROJECT}/${BAND}`]);
  assert.equal(r.code, 0, r.out); assert.match(r.out, /APPLIED/);
  const after1 = await exportTree(db, `bands/${BAND}`);
  assert.ok(Object.keys(after1).length >= Object.keys(bandBefore).length + c1.creates - 1, 'the plan was written');
  assert.ok(fs.existsSync(manifest), 'the manifest is kept outside the repo');
  assert.ok(fs.readdirSync(out).some((f) => /^live-copy-applied-.*\.md$/.test(f)), 'an audit report of what was written');
  assert.deepEqual(await r968Now(), beforeLock, 'the copy only read r968');
  // PAY-PRIVATE (Dec 24): the debrief's payment notes went to the leaders' record, and each musician has their own line
  // of each payout, so a musician signing in before Rich opens the app sees neither the fee nor a bandmate's pay.
  const debOf = Object.entries(exported.collections.gigdebriefs || {}).filter(([, d]) => d.payment);
  assert.ok(debOf.length > 0, 'the stand-in has a payment note to move');
  for (const [id, d] of debOf) {
    assert.equal(after1[`bands/${BAND}/debriefPay/${id}`].payment, d.payment);
    assert.equal(after1[`bands/${BAND}/gigdebriefs/${id}`].payment, '');
  }
  const lines = Object.keys(after1).filter((k) => k.startsWith(`bands/${BAND}/payShares/`));
  assert.ok(lines.length >= 6, 'each musician\'s own lines: ' + lines.length);
  assert.ok(lines.every((k) => !('gross' in after1[k]) && !('split' in after1[k])));

  // REPEAT-SAFE: the dry run again shows nothing to do; applying it writes nothing new and duplicates nothing.
  r = run('live-copy.mjs', base);
  const c2 = counts(r.out), plan2 = fp(r.out);
  assert.deepEqual([c2.creates, c2.updates, c2.deletes, c2.conflicts], [0, 0, 0, 0], r.out);
  assert.ok(c2.unchanged >= c1.creates - 1);
  r = run('live-copy.mjs', [...base, '--apply', '--plan', plan2, '--confirm', `${PROJECT}/${BAND}`]);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(await exportTree(db, `bands/${BAND}`), after1, 'a second copy changes nothing');

  // A band edit in the new app (moved gig) is never overwritten by a later copy: listed as a conflict.
  const evPath = Object.keys(after1).find((p) => new RegExp(`^bands/${BAND}/events/[^/]+$`).test(p) && after1[p].type === 'gig');
  await db.doc(evPath).update({ venue: 'The Moved Venue' });
  r = run('live-copy.mjs', base);
  const c3 = counts(r.out);
  assert.equal(c3.conflicts, 1, r.out); assert.equal(c3.creates + c3.updates + c3.deletes, 0, r.out);
  r = run('live-copy.mjs', [...base, '--apply', '--plan', fp(r.out), '--confirm', `${PROJECT}/${BAND}`]);
  assert.equal(r.code, 0, r.out);
  assert.equal((await db.doc(evPath).get()).data().venue, 'The Moved Venue', 'the band\'s edit stands');

  // PAY-PRIVATE: a leader changes a debrief's payment notes in the new app (they live in debriefPay now).
  const [noteId] = debOf[0];
  await db.doc(`bands/${BAND}/debriefPay/${noteId}`).update({ payment: 'Cash on the night, $50 short' });

  // ROLLBACK REPORT (live path): reads only, names the project, prints a back-port fingerprint; writing needs both.
  const rec = path.join(PRIV, 'recovery');
  const recArgs = ['--project', PROJECT, '--band', BAND, '--manifest', manifest, '--final', exportFile, '--out', rec];
  r = run('recover-r968.mjs', ['report', ...recArgs]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /LOCAL EMULATOR \(test\) demo-oot-workspace/);
  const recFp = JSON.parse(r.out.split('\n').find((l) => l.startsWith('{"target"'))).fingerprint;
  assert.match(fs.readFileSync(path.join(rec, 'recovery.md'), 'utf8'), new RegExp('Firebase: LOCAL EMULATOR \\(test\\) demo-oot-workspace\\nBack-port fingerprint: ' + recFp));
  assert.deepEqual(await r968Now(), beforeLock, 'the report wrote nothing to r968');
  r = run('recover-r968.mjs', ['apply', ...recArgs]);
  assert.equal(r.code, 1, r.out); assert.match(r.out, /--confirm/);
  r = run('recover-r968.mjs', ['report', ...recArgs.slice(0, -1), path.join(__dirname, '..', '..', 'docs', 'rec')]);
  assert.equal(r.code, 1, r.out); assert.match(r.out, /outside this repository/);
  r = run('recover-r968.mjs', ['apply', ...recArgs, '--plan', '0000000000000000', '--confirm', `${PROJECT}/${BAND}`]);
  assert.equal(r.code, 1, r.out); assert.match(r.out, /changed since the report/);
  assert.deepEqual(await r968Now(), beforeLock, 'a refused back-port writes nothing');
  r = run('recover-r968.mjs', ['apply', ...recArgs, '--plan', recFp, '--confirm', `${PROJECT}/${BAND}`]);
  assert.equal(r.code, 0, r.out);
  const back = await r968Now();
  assert.equal(Object.values(back.events).filter((e) => e.venue === 'The Moved Venue').length, 1, 'the moved gig went back to r968, and only that');
  // The changed note went back onto r968's debrief, with the rest of the debrief as it was; no other debrief changed.
  assert.deepEqual(back.gigdebriefs[noteId], { ...beforeLock.gigdebriefs[noteId], payment: 'Cash on the night, $50 short' });
  for (const id of Object.keys(beforeLock.gigdebriefs)) if (id !== noteId) assert.deepEqual(back.gigdebriefs[id], beforeLock.gigdebriefs[id]);

  // Rollback never reopens r968 (SWITCHOVER.md "Going back"): with the closed rules its phones can neither read nor write.
  await loadRules(buildRules('closed'));
  await assertFails(addDoc(collection(phone, 'messages'), { text: 'Back on the old app', ts: Date.now() }));
  await assertFails(getDocs(query(collection(phone, 'messages'), limit(1))));
  await loadRules(buildRules('open'));
});

test('SW2 without the test switch the live tools refuse the emulator, and with no key they refuse the live project', async () => {
  const env = { ...process.env }; delete env.OOT_LIVE_TOOL_TEST; delete env.GOOGLE_APPLICATION_CREDENTIALS;
  const snap = path.join(PRIV, 'any.json'); fs.writeFileSync(snap, JSON.stringify({ collections: { members: { 1: { id: 1 } } } }));
  const args = ['--band', BAND, '--snapshot', snap, '--manifest', path.join(PRIV, 'm2.json'), '--out', path.join(PRIV, 'o2')];
  let r = run('live-copy.mjs', ['--project', PROJECT, ...args], env);
  assert.equal(r.code, 2, r.out); assert.match(r.out, /FIRESTORE_EMULATOR_HOST is set/);
  const noEmu = { ...env }; delete noEmu.FIRESTORE_EMULATOR_HOST;
  r = run('live-copy.mjs', ['--project', 'outoftimeband-27c19', ...args], noEmu);
  assert.equal(r.code, 2, r.out); assert.match(r.out, /GOOGLE_APPLICATION_CREDENTIALS/);
  r = run('export-production.mjs', ['--project', PROJECT, '--out', path.join(PRIV, 'x.json')], { ...env, OOT_R968_EXPORT: 'read-only' });
  assert.equal(r.code, 2, r.out);
  assert.ok(!fs.existsSync(path.join(PRIV, 'o2')), 'refused before writing anything');
});

// The definite shutdown point (production/SWITCHOVER.md, "Close the old database"): after the final export and the
// copy, the closed rules refuse every signed-out read, list and change of r968's collections; Rich's export key still
// reads them, and the band keeps working in the new app. The signed-out checker Rich runs on the desktop
// (production/check-public-access.mjs) reports OPEN under today's rules and CLOSED under the closed rules, and its
// probes never read or change a record.
// Shortcuts a customer can't take: the r968 records and the band member are SEEDED with rules off; the band
// member's sign-in is a rules-unit-testing context.
test('SW3 closing the old database: signed-out read, list and change refused for all 21 collections; the export still reads them; the band still works', async () => {
  const { checkPublicAccess } = await import('../../production/check-public-access.mjs');
  // The fictional r968 band (SEEDED, as in SW1), fresh.
  await testEnv.clearFirestore();
  await loadSource(db, SNAP);
  const seeded = await r968Now();
  const firstId = (c) => Object.keys(seeded[c] || {})[0] || 'any-id';
  const sensitive = ['pay', 'contacts', 'messages', 'members'];
  for (const c of sensitive) assert.ok(seeded[c] && Object.keys(seeded[c]).length, 'fictional ' + c + ' seeded');
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore();
    await setDoc(doc(d, 'bands/' + BAND + '-closed'), { name: 'Closed Check Band', ownerUid: 'sw3-owner' });
    await setDoc(doc(d, 'bands/' + BAND + '-closed/memberships/sw3-owner'), { role: 'owner', status: 'active', memberId: 'sw3-owner' });
    await setDoc(doc(d, 'bands/' + BAND + '-closed/setlists/s1'), { name: 'Set one', createdBy: 'sw3-owner', songs: [] });
    await setDoc(doc(d, 'bands/sw3-unrelated'), { name: 'Unrelated Fictional Band', ownerUid: 'sw3-other' });
    await setDoc(doc(d, 'bands/sw3-unrelated/memberships/sw3-other'), { role: 'owner', status: 'active', memberId: 'sw3-other' });
  });
  const before = await r968Now();

  await loadRules(buildRules('open'));
  const open = await checkPublicAccess(PROJECT);
  assert.equal(open.closed, false);
  for (const r of open.rows) assert.deepEqual([r.read, r.list, r.change], ['OPEN', 'OPEN', 'OPEN'], 'today: ' + r.collection);

  await loadRules(buildRules('locked'));
  const locked = await checkPublicAccess(PROJECT);
  for (const r of locked.rows) assert.deepEqual([r.read, r.list, r.change], ['OPEN', 'OPEN', 'refused'], 'switch-over day (locked): still readable: ' + r.collection);

  await loadRules(buildRules('closed'));
  const closed = await checkPublicAccess(PROJECT);
  assert.equal(closed.closed, true, JSON.stringify(closed.rows.filter((r) => r.read !== 'refused' || r.list !== 'refused' || r.change !== 'refused')));
  assert.equal(closed.rows.length, R968_LIVE_COLLECTIONS.length);
  const stranger = testEnv.unauthenticatedContext().firestore();
  const someone = testEnv.authenticatedContext('any-signed-in-account').firestore();
  const otherBand = testEnv.authenticatedContext('sw3-other').firestore();   // owner of an unrelated band
  for (const c of R968_LIVE_COLLECTIONS) {
    const id = firstId(c);
    for (const [who, db2] of [['signed out', stranger], ['a signed-in account in no band', someone], ['the owner of an unrelated band', otherBand]]) {
      await assertFails(getDoc(doc(db2, c, id)), who + ' reads ' + c);
      await assertFails(getDocs(query(collection(db2, c), limit(1))), who + ' lists ' + c);
      await assertFails(setDoc(doc(db2, c, 'sw3-new'), { x: 1 }), who + ' writes ' + c);
    }
  }
  await assertSucceeds(getDoc(doc(otherBand, 'bands/sw3-unrelated')), 'the unrelated band still opens its own band');
  // The band keeps working in the new app.
  const owner = testEnv.authenticatedContext('sw3-owner').firestore();
  await assertSucceeds(getDoc(doc(owner, 'bands/' + BAND + '-closed/setlists/s1')));
  // The probes changed nothing, and Rich's export key (the admin path the export uses) still reads every record.
  const after = await r968Now();
  assert.deepEqual(after, before, 'no record read by the probes was changed');
  for (const c of sensitive) assert.ok(after[c] && Object.keys(after[c]).length === Object.keys(seeded[c]).length, 'the admin path still reads every ' + c);
  // The private backup, taken while closed, with the same command Rich runs (export, then verify).
  const backup = path.join(PRIV, 'r968-export-closed.json');
  let r = run('export-production.mjs', ['--project', PROJECT, '--all', '--out', backup], { ...TEST_ENV, OOT_R968_EXPORT: 'read-only' });
  assert.equal(r.code, 0, r.out);
  const exported = JSON.parse(fs.readFileSync(backup, 'utf8'));
  for (const c of sensitive) assert.ok(exported.collections[c] && Object.keys(exported.collections[c]).length, 'the closed-state backup holds ' + c);
  for (const c of R968_LIVE_COLLECTIONS) assert.equal(Object.keys(exported.collections[c] || {}).length, Object.keys(after[c] || {}).length, 'every record in ' + c);
  r = run('verify-export.mjs', [backup]);
  assert.equal(r.code, 0, r.out);
  await loadRules(buildRules('open'));
});

test('SW4 restore one record from a private band backup: a deleted payout, an overwritten setlist and a deleted setlist (song order, break, linked gig) come back, twice-safe; everything else, including a later edit, is untouched', async () => {
  // SEEDED: a band with a few records, as the copy and the band's own use would leave it.
  const B4 = 'out-of-time-sw4', P = `bands/${B4}`;
  await db.doc(P).set({ bandId: B4, name: 'Fictional Four', ownerUid: 'sw4-owner', createdAt: 1 });
  await db.doc(`${P}/memberships/sw4-owner`).set({ uid: 'sw4-owner', memberId: 'sw4-owner', role: 'owner', status: 'active' });
  await db.doc(`${P}/pay/p1`).set({ date: '2026-11-01', venue: 'Fictional Pier', grossCents: 50000 });
  await db.doc(`${P}/pay/p2`).set({ date: '2026-11-08', venue: 'Fictional Beach', grossCents: 40000 });
  await db.doc(`${P}/setlists/s1`).set({ name: 'Fictional Set', songs: [{ t: 'Song A' }, { t: 'Song B' }] });
  await db.doc(`${P}/events/e1`).set({ title: 'Fictional gig', date: '2026-12-20' });
  const SET2 = { name: 'Fictional Saturday', linkedGigId: 'e1', songs: [{ t: 'Third' }, { t: 'First' }, { brk: 'SET 2' }, { t: 'Second' }] };   // a deliberate order and a break
  await db.doc(`${P}/setlists/s2`).set(SET2);

  const file = path.join(PRIV, 'band-backup-sw4.json');
  let r = run('band-backup.mjs', ['backup', '--project', PROJECT, '--band', B4, '--out', path.join(__dirname, '..', 'band-backup.json')]);
  assert.equal(r.code, 2, r.out); assert.match(r.out, /inside the Git checkout/);
  r = run('band-backup.mjs', ['backup', '--project', PROJECT, '--band', B4, '--out', file]);
  assert.equal(r.code, 0, r.out); assert.match(r.out, /pay: 2/); assert.match(r.out, /setlists: 2/);
  if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o077, 0, 'the backup is owner-only');
  r = run('band-backup.mjs', ['list', '--from', file, '--collection', 'pay']);
  assert.equal(r.code, 0, r.out); assert.match(r.out, /pay\/p1 +2026-11-01 · Fictional Pier/);

  // After the backup: a payout is deleted by mistake, the setlist is overwritten, and the gig is edited on purpose.
  await db.doc(`${P}/pay/p1`).delete();
  await db.doc(`${P}/setlists/s1`).set({ name: 'Fictional Set', songs: [] });
  await db.doc(`${P}/setlists/s2`).delete();
  await db.doc(`${P}/events/e1`).set({ title: 'Fictional gig', date: '2026-12-21' });
  const before = await exportTree(db, P);

  const args = (d) => ['restore', '--project', PROJECT, '--band', B4, '--from', file, '--doc', d];
  for (const [d, would, fields] of [['pay/p1', /bring back \(missing/, null], ['setlists/s1', /put back the backup/, /Fields that differ: songs/], ['setlists/s2', /bring back \(missing/, null]]) {
    const pre = await exportTree(db, P);
    r = run('band-backup.mjs', args(d));
    assert.equal(r.code, 0, r.out); assert.match(r.out, /DRY RUN/); assert.match(r.out, would); if (fields) assert.match(r.out, fields);
    assert.deepEqual(await exportTree(db, P), pre, 'the dry run wrote nothing');
    const plan = fp(r.out);
    r = run('band-backup.mjs', [...args(d), '--apply', '--plan', plan, '--confirm', `${PROJECT}/${B4}`]);
    assert.equal(r.code, 2, r.out); assert.match(r.out, /--confirm/);
    r = run('band-backup.mjs', [...args(d), '--apply', '--plan', '0000000000000000', '--confirm', `${PROJECT}/${B4}/${d}`]);
    assert.equal(r.code, 1, r.out); assert.match(r.out, /changed since the dry run/);
    r = run('band-backup.mjs', [...args(d), '--apply', '--plan', plan, '--confirm', `${PROJECT}/${B4}/${d}`]);
    assert.equal(r.code, 0, r.out); assert.match(r.out, /Nothing else was changed/);
  }
  const after = await exportTree(db, P);
  assert.deepEqual(after[`${P}/pay/p1`], { date: '2026-11-01', venue: 'Fictional Pier', grossCents: 50000 });
  assert.equal(after[`${P}/setlists/s1`].songs.length, 2);
  assert.deepEqual(after[`${P}/setlists/s2`], SET2, 'the deleted setlist is back: same song order, break and linked gig');
  const others = (t) => Object.fromEntries(Object.entries(t).filter(([k]) => !/\/(pay\/p1|setlists\/s[12])$/.test(k)));
  assert.deepEqual(others(after), others(before), 'every other record unchanged');
  assert.equal(after[`${P}/events/e1`].date, '2026-12-21', 'the gig edited after the backup keeps its edit');
  // Run twice: the second dry run finds nothing to do, and an apply with its fingerprint writes nothing.
  for (const d of ['pay/p1', 'setlists/s2']) {
    r = run('band-backup.mjs', args(d));
    assert.match(r.out, /nothing to do/);
    r = run('band-backup.mjs', [...args(d), '--apply', '--plan', fp(r.out), '--confirm', `${PROJECT}/${B4}/${d}`]);
    assert.equal(r.code, 0, r.out); assert.match(r.out, /already the same/);
  }
  assert.deepEqual(await exportTree(db, P), after, 'running it again changed nothing');
  r = run('band-backup.mjs', args('pay/nope'));
  assert.equal(r.code, 2, r.out); assert.match(r.out, /no record pay\/nope/);
});

test('SW5 back up every band at once (BACKUP-ALL): one owner-only file per band in a dated folder, each restorable, plus the records outside the bands; refuses a folder in the repo', async () => {
  // SEEDED: two fictional bands, as a beta with several bands would have.
  for (const [id, name, n] of [['sw5-alpha', 'Fictional Alpha', 2], ['sw5-bravo', 'Fictional Bravo', 1]]) {
    await db.doc(`bands/${id}`).set({ bandId: id, name, ownerUid: id + '-owner', createdAt: 1 });
    for (let i = 0; i < n; i++) await db.doc(`bands/${id}/setlists/s${i}`).set({ name: `${name} set ${i}`, songs: [{ t: 'Song' }] });
  }
  await db.doc('users/sw5-person/personal/e1').set({ title: 'Fictional dentist', date: '2027-01-05' });   // SEEDED: one Only-me entry
  let r = run('band-backup.mjs', ['backup-all', '--project', PROJECT, '--dir', path.join(__dirname, '..', 'backups')]);
  assert.equal(r.code, 2, r.out); assert.match(r.out, /inside the Git checkout/);
  const dir = path.join(PRIV, 'all-sw5');
  r = run('band-backup.mjs', ['backup-all', '--project', PROJECT, '--dir', dir]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Fictional Alpha \(sw5-alpha\): \d+ records/); assert.match(r.out, /Fictional Bravo \(sw5-bravo\): \d+ records/);
  const day = fs.readdirSync(dir)[0];
  assert.match(day, /^\d{4}-\d{2}-\d{2}$/);
  for (const id of ['sw5-alpha', 'sw5-bravo']) {
    const f = path.join(dir, day, id + '.json');
    assert.ok(fs.existsSync(f), id + ' has its own file');
    if (process.platform !== 'win32') assert.equal(fs.statSync(f).mode & 0o077, 0, 'owner-only');
  }
  // BACKUP-USERS: a person's Only-me entry (stored outside the bands) is in _outside-bands.json, owner-only.
  const out = JSON.parse(fs.readFileSync(path.join(dir, day, '_outside-bands.json'), 'utf8'));
  assert.equal(out.docs['users/sw5-person/personal/e1'].title, 'Fictional dentist');
  assert.ok(!Object.keys(out.docs).some((k) => k.startsWith('bands/')), 'bands are in their own files');
  if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(dir, day, '_outside-bands.json')).mode & 0o077, 0, 'owner-only');
  assert.match(r.out, /Outside the bands .*: \d+ records/);
  // Each file works with list and restore like a single-band backup.
  r = run('band-backup.mjs', ['list', '--from', path.join(dir, day, 'sw5-alpha.json'), '--collection', 'setlists']);
  assert.equal(r.code, 0, r.out); assert.match(r.out, /setlists\/s1 +Fictional Alpha set 1/);
  await db.doc('bands/sw5-alpha/setlists/s1').delete();
  r = run('band-backup.mjs', ['restore', '--project', PROJECT, '--band', 'sw5-alpha', '--from', path.join(dir, day, 'sw5-alpha.json'), '--doc', 'setlists/s1']);
  assert.equal(r.code, 0, r.out); assert.match(r.out, /bring back \(missing/);
});
