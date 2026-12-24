// TERMS-AT-SIGNUP (Dec 24): the account record users/{uid} holds which Terms version the account agreed to and when.
// Run with: firebase emulators:exec --only firestore --project demo-oot-workspace "node --test test/terms.rules.test.mjs"
//
// Each refused write has a matching allowed write shaped as the app writes it (js/oot-legal.js record: { termsV,
// termsAt: server time }). Shortcut a customer can't take: the test signs in as fixed emulator uids.
import { test, before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { PROJECT_ID } from './fixtures.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
globalThis.OOT_BRAND = require('../../js/oot-brand.js');
const LEGAL = require('../../js/oot-legal.js');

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

test('TERMS-R1 an account records its own agreement (version + server time) and reads it back', async () => {
  const db = as('uid-pat');
  // As the app writes it: js/oot-legal.js record() through a stand-in db with the same doc().set().
  await assertSucceeds(LEGAL.record({ doc: (p) => db.doc(p) }, 'uid-pat', FV.serverTimestamp()));
  await assertSucceeds(db.doc('users/uid-pat').get());
  // A new version later: the same account updates it.
  await assertSucceeds(db.doc('users/uid-pat').set({ termsV: '2027-02-01', termsAt: FV.serverTimestamp() }, { merge: true }));
  // Account deletion removes it.
  await assertSucceeds(db.doc('users/uid-pat').delete());
});

test('TERMS-R2 nobody else reads, writes, lists or deletes an account record', async () => {
  await assertSucceeds(as('uid-pat').doc('users/uid-pat').set({ termsV: LEGAL.CONFIG.version, termsAt: FV.serverTimestamp() }));
  const jo = as('uid-jo');
  await assertFails(jo.doc('users/uid-pat').get());
  await assertFails(jo.doc('users/uid-pat').set({ termsV: LEGAL.CONFIG.version, termsAt: FV.serverTimestamp() }));
  await assertFails(jo.doc('users/uid-pat').delete());
  await assertFails(jo.collection('users').get());
  await assertFails(as('uid-pat').collection('users').get());
  await assertFails(testEnv.unauthenticatedContext().firestore().doc('users/uid-pat').get());
});

test('TERMS-R3 only the agreement fields, a version-shaped string and the server\'s own time', async () => {
  const db = as('uid-sam');
  const ref = db.doc('users/uid-sam');
  await assertFails(ref.set({ termsV: LEGAL.CONFIG.version, termsAt: new Date('2020-01-01') }));   // a back-dated time
  await assertFails(ref.set({ termsV: 42, termsAt: FV.serverTimestamp() }));
  await assertFails(ref.set({ termsV: 'yes please', termsAt: FV.serverTimestamp() }));
  await assertFails(ref.set({ termsV: LEGAL.CONFIG.version, termsAt: FV.serverTimestamp(), role: 'admin' }));
  await assertFails(ref.set({ termsV: LEGAL.CONFIG.version }));
  await assertSucceeds(ref.set({ termsV: LEGAL.CONFIG.version, termsAt: FV.serverTimestamp() }));
});
