// LEAVE-DELETE-ERRORS (Dec 24): deleting a band (BAND-CLOSE) and the automatic error reports (ERROR-REPORTS).
// Run with: firebase emulators:exec --only firestore --project demo-oot-workspace "node --test test/leave-delete.rules.test.mjs"
//
// Each refusal has a matching allowed write shaped exactly as the app makes it (OOT_BAND_ACCESS closeBand,
// OOT_BAND_SETUP joinBand, OOT_ERROR_LOG send). Shortcuts a customer can't take: the test signs in as fixed emulator
// uids, and the fictional band is seeded with the rules switched off.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { PROJECT_ID } from './fixtures.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const ACCESS = require('../../js/oot-band-access.js');
const SETUP = require('../../js/oot-band-setup.js');
const EL = require('../../js/oot-error-log.js');

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Run inside firebase emulators:exec (local emulator only).');
if (!PROJECT_ID.startsWith('demo-')) throw new Error('Refusing to run: project id must start with demo- (emulator-only).');

let testEnv, FV;
before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: fs.readFileSync(process.env.OOT_RULES_FILE || path.join(__dirname, '..', 'firestore.rules'), 'utf8') }
  });
  const fb = (await import('firebase/compat/app')).default;
  await import('firebase/compat/firestore');
  FV = fb.firestore.FieldValue;
});
after(async () => { if (testEnv) await testEnv.cleanup(); });
beforeEach(async () => { await testEnv.clearFirestore(); });

const as = (uid) => testEnv.authenticatedContext(uid).firestore();
const B = 'night-owls-ldx';
const TOKEN = 'tok-ldx-0123456789abcdef';
const PEOPLE = [['uid-pat', 'owner', 'Pat Lane'], ['uid-sam', 'admin', 'Sam Ruiz'], ['uid-jo', 'member', 'Jo Marsh'], ['uid-ed', 'guest', 'Ed Fox'], ['uid-ex', 'member', 'Ex Player', 'removed']];

async function seedBand() {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc(`bands/${B}`).set({ bandId: B, name: 'The Night Owls', ownerUid: 'uid-pat', createdBy: 'uid-pat', createdAt: 1 });
    for (const [uid, role, name, status] of PEOPLE) {
      await db.doc(`bands/${B}/memberships/${uid}`).set({ uid, memberId: uid, role, status: status || 'active', displayName: name, joinedAt: 1 });
      await db.doc(`bands/${B}/members/${uid}`).set({ name, inst: '', color: '#4a9eff', status: status || 'active', order: 1, role, uid });
    }
    await db.doc(`bands/${B}/setlists/s1`).set({ id: 's1', name: 'Friday', songs: [], created: 1 });
    await db.doc(`bands/${B}/pay/p1`).set({ gig: 'Friday', amount: 300 });
    await db.doc(`bands/${B}/invites/${TOKEN}`).set({ bandId: B, bandName: 'The Night Owls', invitedByName: 'Pat Lane', createdBy: 'uid-pat', createdAt: 1, expiresAt: Date.now() + 86400000, status: 'active', role: 'member' });
  });
}
async function raw(p) {
  let out;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const s = await ctx.firestore().doc(p).get(); out = s.exists ? s.data() : null; });
  return out;
}

test('BC-R1 the owner deletes the band the way the app does: everyone is out at once, nothing inside is readable, links stop working', async () => {
  await seedBand();
  // Before: Jo reads the band.
  await assertSucceeds(as('uid-jo').doc(`bands/${B}/setlists/s1`).get());
  const pat = await ACCESS.openBand(as('uid-pat'), { bandId: B, uid: 'uid-pat' });
  const n = await assertSucceeds(pat.closeBand(FV.serverTimestamp()));
  assert.equal(n, 3, 'Sam, Jo and Ed were taken out (Ex had already left)');
  const band = await raw(`bands/${B}`);
  assert.ok(band.closedAt && typeof band.closedAt.toMillis === 'function', 'closedAt is the server time');
  for (const [uid] of PEOPLE) {
    assert.equal((await raw(`bands/${B}/memberships/${uid}`)).status, 'removed', uid);
    assert.equal((await raw(`bands/${B}/members/${uid}`)).status, 'removed', uid + ' roster');
  }
  // Former members (the owner too) read only the band's name record, to be told what happened; nothing inside.
  for (const uid of ['uid-pat', 'uid-jo', 'uid-ed', 'uid-ex']) {
    const s = await assertSucceeds(as(uid).doc(`bands/${B}`).get());
    assert.equal(s.data().name, 'The Night Owls');
    await assertFails(as(uid).doc(`bands/${B}/setlists/s1`).get());
    await assertFails(as(uid).doc(`bands/${B}/members/uid-jo`).get());
    await assertFails(as(uid).doc(`bands/${B}/pay/p1`).get());
  }
  await assertFails(as('uid-stranger').doc(`bands/${B}`).get());
  await assertFails(testEnv.unauthenticatedContext().firestore().doc(`bands/${B}`).get());
  // The unused invitation was canceled in the same batch, so the link says so instead of offering to join.
  assert.equal((await raw(`bands/${B}/invites/${TOKEN}`)).status, 'revoked');
  await assert.rejects(SETUP.joinBand(as('uid-new'), { bandId: B, uid: 'uid-new', token: TOKEN, displayName: 'New Person' }), (e) => e.code === 'invite-revoked');
  // Even a link still marked active (SEEDED with the rules off) lets nobody in: not a newcomer, not a former member.
  const T2 = 'tok-ldx-still-active-0001';
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc(`bands/${B}/invites/${T2}`).set({ bandId: B, bandName: 'The Night Owls', invitedByName: 'Pat Lane', createdBy: 'uid-pat', createdAt: 1, expiresAt: Date.now() + 86400000, status: 'active', role: 'member' }); });
  await assertFails(SETUP.joinBand(as('uid-new'), { bandId: B, uid: 'uid-new', token: T2, displayName: 'New Person' }));
  await assertFails(SETUP.joinBand(as('uid-jo'), { bandId: B, uid: 'uid-jo', token: T2, displayName: 'Jo Marsh' }));
  // And it stays deleted: nobody can clear or move closedAt.
  await assertFails(as('uid-pat').doc(`bands/${B}`).update({ closedAt: FV.delete() }));
  await assertFails(as('uid-pat').doc(`bands/${B}`).update({ closedAt: FV.serverTimestamp() }));
});

test('BC-R2 only the owner deletes, only with the server\'s time, and only by leaving in the same batch', async () => {
  await seedBand();
  // An admin can't (in the app or by hand).
  const sam = await ACCESS.openBand(as('uid-sam'), { bandId: B, uid: 'uid-sam' });
  await assert.rejects(sam.closeBand(FV.serverTimestamp()), (e) => e.code === 'not-owner');
  await assertFails(as('uid-sam').doc(`bands/${B}`).update({ closedAt: FV.serverTimestamp() }));
  const sdb = as('uid-sam'), samBatch = sdb.batch();
  samBatch.update(sdb.doc(`bands/${B}`), { closedAt: FV.serverTimestamp() });
  samBatch.update(sdb.doc(`bands/${B}/memberships/uid-sam`), { status: 'removed' });
  await assertFails(samBatch.commit());
  const pdb = as('uid-pat');
  // The owner alone: stamping closedAt while staying in, a made-up time, or leaving without closing.
  await assertFails(pdb.doc(`bands/${B}`).update({ closedAt: FV.serverTimestamp() }));
  const past = pdb.batch();
  past.update(pdb.doc(`bands/${B}`), { closedAt: new Date('2026-01-01') });
  past.update(pdb.doc(`bands/${B}/memberships/uid-pat`), { status: 'removed' });
  past.set(pdb.doc(`bands/${B}/members/uid-pat`), { uid: 'uid-pat', role: 'owner', status: 'removed' }, { merge: true });
  await assertFails(past.commit());
  const noClose = pdb.batch();
  noClose.update(pdb.doc(`bands/${B}/memberships/uid-pat`), { status: 'removed' });
  noClose.set(pdb.doc(`bands/${B}/members/uid-pat`), { uid: 'uid-pat', role: 'owner', status: 'removed' }, { merge: true });
  await assertFails(noClose.commit());
  // Leaving in the batch, but also changing their role on the way out.
  const sneaky = pdb.batch();
  sneaky.update(pdb.doc(`bands/${B}`), { closedAt: FV.serverTimestamp() });
  sneaky.update(pdb.doc(`bands/${B}/memberships/uid-pat`), { status: 'removed', role: 'admin' });
  await assertFails(sneaky.commit());
  // A musician can't close by leaving with a closedAt either.
  const jdb = as('uid-jo'), jb = jdb.batch();
  jb.update(jdb.doc(`bands/${B}`), { closedAt: FV.serverTimestamp() });
  jb.update(jdb.doc(`bands/${B}/memberships/uid-jo`), { status: 'removed' });
  await assertFails(jb.commit());
  // Nothing changed so far; the app's own path works.
  assert.equal((await raw(`bands/${B}`)).closedAt, undefined);
  const pat = await ACCESS.openBand(pdb, { bandId: B, uid: 'uid-pat' });
  await assertSucceeds(pat.closeBand(FV.serverTimestamp()));
});

test('BC-R3 a band that is still running is untouched by the new rule: the owner can\'t leave it, joining still works', async () => {
  await seedBand();
  const pat = await ACCESS.openBand(as('uid-pat'), { bandId: B, uid: 'uid-pat' });
  await assert.rejects(pat.leaveBand(), (e) => e.code === 'owner-cannot-leave');
  await assertFails(as('uid-stranger').doc(`bands/${B}`).get());
  await assertSucceeds(SETUP.joinBand(as('uid-new'), { bandId: B, uid: 'uid-new', token: TOKEN, displayName: 'New Person' }));
  // Former member Ex (who left before) still can't read the running band's record.
  await assertFails(as('uid-ex').doc(`bands/${B}`).get());
});

const REPORT = () => EL.reportOf({ m: 'TypeError: x is undefined', f: 'oot-app.js:120', s: 'Songs', b: 'band-abc1234', n: 1 },
  { stack: 'TypeError\n    at rSongs (https://app.example.test/js/oot-app.js:120:5)', origin: 'https://app.example.test', ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/120.0 Mobile Safari/537.36' });

test('ER-R1 a signed-in phone sends a report the way the app does; nobody reads, changes or deletes it through the app', async () => {
  const db = as('uid-jo');
  assert.equal(await assertSucceeds(EL.send(db, 'uid-jo', REPORT(), FV.serverTimestamp())), true);
  const gate = await raw('errorGate/uid-jo');
  assert.equal(gate.c, 1);
  const rep = await raw('errorReports/' + gate.last);
  assert.deepEqual(Object.keys(rep).sort(), ['at', 'b', 'br', 'f', 'm', 'n', 's', 'st']);
  assert.equal(rep.br, 'Chrome 120 \u00b7 Android');
  assert.ok(!JSON.stringify(rep).includes('uid-jo'), 'no account id in the report');
  await assertFails(db.doc('errorReports/' + gate.last).get());
  await assertFails(db.collection('errorReports').get());
  await assertFails(db.doc('errorReports/' + gate.last).update({ m: 'changed' }));
  await assertFails(db.doc('errorReports/' + gate.last).delete());
  await assertFails(as('uid-pat').doc('errorGate/uid-jo').get());
  await assertSucceeds(db.doc('errorGate/uid-jo').get());
  await assertFails(db.doc('errorGate/uid-jo').delete());
  // Signed out: nothing.
  await assertFails(EL.send(testEnv.unauthenticatedContext().firestore(), 'uid-jo', REPORT(), FV.serverTimestamp()));
});

test('ER-R2 rate-limited and size-capped: one report per batch, counted per day, at most 20; only the known fields', async () => {
  const db = as('uid-sam');
  const day = EL.utcDay(Date.now());
  const id = () => db.collection('errorReports').doc().id;
  const full = (extra) => Object.assign({}, REPORT(), { at: FV.serverTimestamp() }, extra || {});
  // A report without its gate step, or with a gate that names another report.
  await assertFails(db.doc('errorReports/' + id()).set(full()));
  let a = id(), b = id(), w = db.batch();
  w.set(db.doc('errorReports/' + a), full()); w.set(db.doc('errorGate/uid-sam'), { d: day, c: 1, last: b });
  await assertFails(w.commit());
  // Two reports in one batch with one gate step.
  a = id(); b = id(); w = db.batch();
  w.set(db.doc('errorReports/' + a), full()); w.set(db.doc('errorReports/' + b), full()); w.set(db.doc('errorGate/uid-sam'), { d: day, c: 1, last: a });
  await assertFails(w.commit());
  // A count that skips, a made-up day, another account's gate, a back-dated time, an extra field, an oversize message.
  for (const [rep, gate, gateUid] of [
    [full(), { d: day, c: 5 }, 'uid-sam'], [full(), { d: '2020-1-1', c: 1 }, 'uid-sam'], [full(), { d: day, c: 1 }, 'uid-jo'],
    [full({ at: new Date('2020-01-01') }), { d: day, c: 1 }, 'uid-sam'], [full({ uid: 'uid-sam' }), { d: day, c: 1 }, 'uid-sam'],
    [full({ email: 'sam@example.test' }), { d: day, c: 1 }, 'uid-sam'], [full({ m: 'x'.repeat(201) }), { d: day, c: 1 }, 'uid-sam'],
    [full({ st: 'x'.repeat(1201) }), { d: day, c: 1 }, 'uid-sam'], [full({ n: 0 }), { d: day, c: 1 }, 'uid-sam']
  ]) {
    const r = id(), wb = db.batch();
    wb.set(db.doc('errorReports/' + r), rep); wb.set(db.doc('errorGate/' + gateUid), Object.assign({ last: r }, gate));
    await assertFails(wb.commit());
  }
  // The app's way, 20 times in a day; the 21st is refused by the rules and skipped by the app.
  for (let i = 1; i <= 20; i++) assert.equal(await EL.send(db, 'uid-sam', REPORT(), FV.serverTimestamp()), true, 'report ' + i);
  assert.equal((await raw('errorGate/uid-sam')).c, 20);
  assert.equal(await EL.send(db, 'uid-sam', REPORT(), FV.serverTimestamp()), false, 'the app stops at 20');
  const r = id(), wb = db.batch();
  wb.set(db.doc('errorReports/' + r), full()); wb.set(db.doc('errorGate/uid-sam'), { d: day, c: 21, last: r });
  await assertFails(wb.commit());
  // Another account has its own 20.
  assert.equal(await assertSucceeds(EL.send(as('uid-ed'), 'uid-ed', REPORT(), FV.serverTimestamp())), true);
  // A new day starts again at 1 (the stored day is yesterday's).
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc('errorGate/uid-sam').set({ d: '2020-1-1', c: 20, last: 'x' }); });
  assert.equal(await assertSucceeds(EL.send(db, 'uid-sam', REPORT(), FV.serverTimestamp())), true);
  assert.equal((await raw('errorGate/uid-sam')).c, 1);
});
