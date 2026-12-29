// Emulator helpers for the browser tests: rules, made-up users, seed data.
// Only talks to 127.0.0.1 emulators for the demo-oot-workspace project.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { TEST_PASSWORD } from './test-app-server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ID = 'demo-oot-workspace';

// r968's top-level collections (the ones r968 reads/writes).
export const LEGACY_COLLECTIONS = [
  'members', 'proposals', 'gigdetails', 'announcements', 'library', 'agendas', 'suggestions',
  'songdetails', 'messages', 'reactions', 'notiflog', 'importantDates', 'events', 'notifprefs',
  'songpersonal', 'setlists', 'gigdebriefs', 'contacts', 'availability', 'pay', 'activity'
];

function hostPort(envName, fallback) {
  const v = process.env[envName] || fallback;
  const [host, port] = v.split(':');
  if (host !== '127.0.0.1' && host !== 'localhost') throw new Error(`${envName} must point at a local emulator, got ${v}`);
  return { host, port: Number(port) };
}
export const FIRESTORE = hostPort('FIRESTORE_EMULATOR_HOST', '127.0.0.1:8085');
export const AUTH = hostPort('FIREBASE_AUTH_EMULATOR_HOST', '127.0.0.1:9099');

/**
 * Workspace rules + a TEST-ONLY stand-in for today's open production rules on the
 * r968 collections. Keeping the shared `setlists` collection open makes any
 * fallback from private-band mode visible in the tests instead of hidden by a denial.
 * `legacySetlistWrites: false` denies writes to the shared setlists (to test failed saves).
 */
// Starting a band runs on the real rules (any signed-in account, up to 3 bands each), so no test needs a stand-in
// for it any more.
export function composeBrowserRules({ legacySetlistWrites = true } = {}) {
  const base = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8');
  const list = LEGACY_COLLECTIONS.map((c) => `'${c}'`).join(', ');
  const legacy = [
    '',
    '    // TEST ONLY — stands in for the current open production rules on r968 collections.',
    '    match /{legacyCollection}/{docId} {',
    `      allow read: if legacyCollection in [${list}];`,
    `      allow write: if legacyCollection in [${list}]` + (legacySetlistWrites ? ';' : " && legacyCollection != 'setlists';"),
    '    }',
    ''
  ].join('\n');
  const idx = base.lastIndexOf('}', base.lastIndexOf('}') - 1);
  return base.slice(0, idx) + legacy + base.slice(idx);
}

export async function loadRules(rules) {
  const res = await fetch(`http://${FIRESTORE.host}:${FIRESTORE.port}/emulator/v1/projects/${PROJECT_ID}:securityRules`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: rules }] } })
  });
  if (!res.ok) throw new Error(`loading rules failed: ${res.status} ${await res.text()}`);
}

export async function initTestEnv() {
  const env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { host: FIRESTORE.host, port: FIRESTORE.port, rules: composeBrowserRules() }
  });
  // The emulator can answer 409 "Transaction lock timeout" when the test before still has a write in flight (Dec 29).
  // Only that answer is tried again; anything else fails at once.
  const clear = env.clearFirestore.bind(env);
  env.clearFirestore = async () => {
    for (let i = 1; ; i++) {
      try { return await clear(); } catch (e) {
        if (i >= 5 || !/Transaction lock timeout/.test(String((e && e.message) || e))) throw e;
        await new Promise((r) => setTimeout(r, 1000 * i));
      }
    }
  };
  return env;
}

export async function clearAuthUsers() {
  const res = await fetch(`http://${AUTH.host}:${AUTH.port}/emulator/v1/projects/${PROJECT_ID}/accounts`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`clearing auth emulator failed: ${res.status}`);
}

/** Creates an Auth emulator user and returns its uid. */
export async function createUser(email) {
  const res = await fetch(`http://${AUTH.host}:${AUTH.port}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: TEST_PASSWORD, returnSecureToken: true })
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`creating ${email} failed: ${JSON.stringify(body)}`);
  return body.localId;
}

/** The account's uid, looked up by signing in to the Auth emulator with its email and password (test lookup only). */
export async function uidForEmail(email, password = TEST_PASSWORD) {
  const res = await fetch(`http://${AUTH.host}:${AUTH.port}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-api-key`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true })
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`looking up ${email} failed: ${JSON.stringify(body)}`);
  return body.localId;
}

/** SHORTCUT (stands in for Rich adding bandStarters/<uid> in the Firebase console): lift an account's 3-band cap. */
export async function liftBandCap(testEnv, uid) {
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc('bandStarters/' + uid).set({ note: 'cap lifted in the console' }); });
}

/** Reads one document with rules bypassed (test inspection only). */
export async function readDoc(testEnv, docPath) {
  let out = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const snap = await ctx.firestore().doc(docPath).get();
    out = snap.exists ? snap.data() : null;
  });
  return out;
}

/** Polls until predicate(doc) is true (the screen can show a local write before the server has it). */
export async function waitForDoc(testEnv, docPath, predicate, timeout = 10000) {
  const start = Date.now();
  let d = null;
  while (Date.now() - start < timeout) {
    d = await readDoc(testEnv, docPath);
    if (predicate(d)) return d;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`waitForDoc ${docPath}: condition not met; last value ${JSON.stringify(d)}`);
}

export async function listDocs(testEnv, collectionPath) {
  const out = {};
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const qs = await ctx.firestore().collection(collectionPath).get();
    qs.forEach((d) => { out[d.id] = d.data(); });
  });
  return out;
}

export async function seed(testEnv, writes) {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [docPath, data] of writes) await db.doc(docPath).set(data);
  });
}
