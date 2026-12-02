// The ONLY way the migration tools reach a real Firebase project (switch-over day, run by Rich on his PC).
//
// openLiveDb(projectId) refuses unless:
//  - the project id is given and is not a demo- (offline) project;
//  - a service-account key is given (GOOGLE_APPLICATION_CREDENTIALS) and the file exists;
//  - FIRESTORE_EMULATOR_HOST is NOT set — except in the tools' own tests, which set OOT_LIVE_TOOL_TEST=1 and run
//    against a local emulator (the Admin SDK then cannot reach Google at all).
// It says which it connected to, so every report names the project it read or wrote.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(__dirname, '..', '..', 'functions', 'package.json'));
const admin = require('firebase-admin');
export const REPO = path.resolve(__dirname, '..', '..');
export const expand = (p) => (p && p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p);

/** Why the tools must not connect, or [] when they may. */
export function liveRefusals(projectId, env = process.env) {
  const out = [];
  const test = env.OOT_LIVE_TOOL_TEST === '1';
  if (!projectId || projectId === true) out.push('Give --project <the Firebase project id> (Firebase console → Project settings).');
  if (env.FIRESTORE_EMULATOR_HOST && !test) out.push('FIRESTORE_EMULATOR_HOST is set: unset it to use the real project (or use the offline rehearsal).');
  if (test && !/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(env.FIRESTORE_EMULATOR_HOST || '')) out.push('OOT_LIVE_TOOL_TEST is set but no local emulator: refusing.');
  if (!test) {
    if (String(projectId).startsWith('demo-')) out.push('That is an offline demo project, not the live one.');
    if (!env.GOOGLE_APPLICATION_CREDENTIALS) out.push('Set GOOGLE_APPLICATION_CREDENTIALS to the service-account key for this step (see SWITCHOVER.md).');
    else if (!fs.existsSync(expand(env.GOOGLE_APPLICATION_CREDENTIALS))) out.push('The key file named in GOOGLE_APPLICATION_CREDENTIALS doesn\'t exist.');
  }
  return out;
}

const apps = new Map();
/** -> { db, projectId, target: 'LIVE PROJECT <id>' | 'LOCAL EMULATOR (test) <id>' } */
export function openLiveDb(projectId, env = process.env) {
  const no = liveRefusals(projectId, env);
  if (no.length) { const e = new Error('Not connecting:\n - ' + no.join('\n - ')); e.code = 'refused'; throw e; }
  const test = env.OOT_LIVE_TOOL_TEST === '1';
  if (!apps.has(projectId)) {
    const opts = test ? { projectId } : { credential: admin.credential.applicationDefault(), projectId };
    if (!test) process.env.GOOGLE_APPLICATION_CREDENTIALS = expand(env.GOOGLE_APPLICATION_CREDENTIALS);
    apps.set(projectId, admin.initializeApp(opts, 'live-' + projectId));
  }
  return { db: apps.get(projectId).firestore(), projectId, target: (test ? 'LOCAL EMULATOR (test) ' : 'LIVE PROJECT ') + projectId };
}

/** Real location of a path (through symlinks; case-insensitive on Windows): is it inside the Git checkout? */
export function insideRepo(p) {
  const realOf = (x) => { let d = path.resolve(x), tail = []; while (!fs.existsSync(d) && path.dirname(d) !== d) { tail.unshift(path.basename(d)); d = path.dirname(d); } try { d = fs.realpathSync.native(d); } catch (e) {} return path.join(d, ...tail); };
  const a = realOf(REPO), b = realOf(expand(p));
  const rel = path.relative(process.platform === 'win32' ? a.toLowerCase() : a, process.platform === 'win32' ? b.toLowerCase() : b);
  return !rel.startsWith('..') && !path.isAbsolute(rel);
}
