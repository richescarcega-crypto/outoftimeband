// STAGE-LYRICS (approved Dec 24): the band's own lyrics for a song, and their timing, in bands/{b}/lyrics/{songId}.
// Run with: firebase emulators:exec --only firestore --project demo-oot-workspace "node --test test/stage-lyrics.rules.test.mjs"
//
// Every allowed write is shaped exactly as the app makes it (OOT_LYRICS.record plus the server time). Shortcuts a
// customer can't take: the test signs in as fixed emulator uids, and the fictional band (Copper Lane) and its songs are
// seeded with the rules switched off. The lyrics are invented for this test.
import { test, before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { PROJECT_ID } from './fixtures.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const L = require('../../js/oot-lyrics.js');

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
beforeEach(async () => { await testEnv.clearFirestore(); await seed(); });

const as = (uid) => testEnv.authenticatedContext(uid).firestore();
const B = 'copper-lane-lyr';
const SONG = '1766000000001';
const LYR = `bands/${B}/lyrics/${SONG}`;
const PEOPLE = [['uid-kit', 'owner', 'Kit Lane'], ['uid-sam', 'admin', 'Sam Ruiz'], ['uid-rue', 'member', 'Rue Park'], ['uid-ed', 'guest', 'Ed Fox'], ['uid-ex', 'member', 'Ex Player', 'removed']];
const WORDS = '[Verse 1]\nThe harbor hums a quiet tune\nUnder a borrowed paper moon\n\n[Chorus]\nCopper lights on the water\nHold on, hold on';

async function seed() {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc(`bands/${B}`).set({ bandId: B, name: 'Copper Lane', ownerUid: 'uid-kit', createdBy: 'uid-kit', createdAt: 1 });
    for (const [uid, role, name, status] of PEOPLE) {
      await db.doc(`bands/${B}/memberships/${uid}`).set({ uid, memberId: uid, role, status: status || 'active', displayName: name, joinedAt: 1 });
      await db.doc(`bands/${B}/members/${uid}`).set({ name, inst: '', color: '#4a9eff', status: status || 'active', order: 1, role, uid });
    }
    await db.doc(`bands/${B}/library/${SONG}`).set({ id: Number(SONG), title: 'Harbor Lights', artist: 'Mira Holt' });
    await db.doc('bands/other-band/memberships/uid-out').set({ uid: 'uid-out', memberId: 'uid-out', role: 'owner', status: 'active' });
  });
}
const rec = (by, timing) => Object.assign(L.record(SONG, L.parse(WORDS), by, timing || null), { updatedAt: FV.serverTimestamp() });
const timing = (by) => Object.assign(L.mapFromTaps(12.4, [16.4, 18.9, 21.65, 23.9, 26.4], 96), { src: 'yt', yt: 'abcdefghijk', by, at: 1766000000000 });
async function seedLyrics(by = 'uid-kit', t = null) {
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc(LYR).set(Object.assign(L.record(SONG, L.parse(WORDS), by, t), { updatedAt: new Date() })); });
}

test('LYR-R1 whoever edits songs saves lyrics: the owner, an admin and a musician, as themselves', async () => {
  await assertSucceeds(as('uid-kit').doc(LYR).set(rec('uid-kit')));
  await assertSucceeds(as('uid-sam').doc(LYR).set(rec('uid-sam')));
  await assertSucceeds(as('uid-rue').doc(LYR).set(rec('uid-rue', timing('uid-rue'))));
});

test('LYR-R2 every member reads them, a sub too; a former member and an outsider don\'t', async () => {
  await seedLyrics();
  for (const uid of ['uid-kit', 'uid-sam', 'uid-rue', 'uid-ed']) await assertSucceeds(as(uid).doc(LYR).get());
  await assertFails(as('uid-ex').doc(LYR).get());
  await assertFails(as('uid-out').doc(LYR).get());
  await assertFails(testEnv.unauthenticatedContext().firestore().doc(LYR).get());
});

test('LYR-R3 a sub reads but never writes; a former member and an outsider never write', async () => {
  for (const uid of ['uid-ed', 'uid-ex', 'uid-out']) await assertFails(as(uid).doc(LYR).set(rec(uid)));
  await seedLyrics();
  await assertFails(as('uid-ed').doc(LYR).set(rec('uid-ed')));
  await assertFails(as('uid-ed').doc(LYR).delete());
});

test('LYR-R4 saved as yourself, at the server time, for a song in the band\'s library, with only the lyrics fields', async () => {
  await assertFails(as('uid-rue').doc(LYR).set(rec('uid-kit')), 'not as someone else');
  await assertFails(as('uid-rue').doc(LYR).set(Object.assign(rec('uid-rue'), { updatedAt: 1766000000000 })), 'the server time, not the phone\'s');
  await assertFails(as('uid-rue').doc(`bands/${B}/lyrics/9999`).set(Object.assign(rec('uid-rue'), { songId: '9999' })), 'no such song');
  await assertFails(as('uid-rue').doc(LYR).set(Object.assign(rec('uid-rue'), { songId: 'other' })), 'the record names its own song');
  await assertFails(as('uid-rue').doc(LYR).set(Object.assign(rec('uid-rue'), { public: true })), 'nothing extra');
  await assertFails(as('uid-rue').doc(LYR).set(Object.assign(rec('uid-rue'), { text: 'x'.repeat(20001) })), 'text has a size limit');
  await assertFails(as('uid-rue').doc(LYR).set(Object.assign(rec('uid-rue'), { parts: Array.from({ length: 81 }, () => ({ label: 'Verse', lines: ['la'] })) })), 'parts have a limit');
  await assertFails(as('uid-rue').doc(LYR).set(Object.assign(rec('uid-rue'), { parts: 'not a list' })));
  // The song's count-in (1 or 2 bars; how 6/8 counts; seconds with no BPM) and its get-ready bars (0-4).
  await assertSucceeds(as('uid-rue').doc(LYR).set(Object.assign(L.record(SONG, L.parse(WORDS), 'uid-rue', null, { countBars: 2, countBy: 'each', countSec: 4, settleBars: 0 }), { updatedAt: FV.serverTimestamp() })));
  await assertFails(as('uid-rue').doc(LYR).set(Object.assign(rec('uid-rue'), { countBars: 3 })), 'one or two bars');
  await assertFails(as('uid-rue').doc(LYR).set(Object.assign(rec('uid-rue'), { countBy: 'sixteenths' })), 'pulse or each');
  await assertFails(as('uid-rue').doc(LYR).set(Object.assign(rec('uid-rue'), { countSec: 60 })), 'seconds have a limit');
  await assertFails(as('uid-rue').doc(LYR).set(Object.assign(rec('uid-rue'), { settleBars: 8 })), 'get-ready bars have a limit');
  await assertFails(as('uid-rue').doc(LYR).set(Object.assign(rec('uid-rue'), { settleBars: 1.5 })), 'whole bars');
  await assertFails(as('uid-rue').doc(LYR).set(Object.assign(rec('uid-rue'), { countIn: 4 })), 'no other fields');
});

test('LYR-R5 timing: saved as yourself; someone else\'s timing is kept as it was when the words are edited', async () => {
  await assertFails(as('uid-rue').doc(LYR).set(rec('uid-rue', timing('uid-kit'))), 'new timing in someone else\'s name');
  await assertFails(as('uid-rue').doc(LYR).set(rec('uid-rue', Object.assign(timing('uid-rue'), { extra: 1 }))), 'only timing fields');
  await assertFails(as('uid-rue').doc(LYR).set(rec('uid-rue', Object.assign(timing('uid-rue'), { t: Array(601).fill(1) }))), 'timing size limit');
  await seedLyrics('uid-kit', timing('uid-kit'));
  await assertSucceeds(as('uid-rue').doc(LYR).set(rec('uid-rue', timing('uid-kit'))), 'Kit\'s timing kept unchanged while Rue edits the words');
  await assertFails(as('uid-rue').doc(LYR).set(rec('uid-rue', Object.assign(timing('uid-kit'), { t: [4, 7, 10, 13, 16] }))), 'changed timing must be in Rue\'s own name');
  await assertSucceeds(as('uid-rue').doc(LYR).set(rec('uid-rue', null)), 'clearing the timing');
});

test('LYR-R6 owners and admins delete lyrics (with the song); a musician clears them instead', async () => {
  await seedLyrics();
  await assertFails(as('uid-rue').doc(LYR).delete());
  await assertSucceeds(as('uid-rue').doc(LYR).set(Object.assign(L.record(SONG, [], 'uid-rue', null), { updatedAt: FV.serverTimestamp() })), 'a musician empties them');
  await assertSucceeds(as('uid-sam').doc(LYR).delete());
  await seedLyrics();
  await assertSucceeds(as('uid-kit').doc(LYR).delete());
});
