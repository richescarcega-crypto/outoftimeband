#!/usr/bin/env node
// READ-ONLY export of r968's collections, for an OFFLINE migration rehearsal. Run by Rich only.
// Never run by tests or by Claude: it talks to the real project. Instructions: docs/audit/.../EXPORT-R968.md.
//
//   OOT_R968_EXPORT=read-only GOOGLE_APPLICATION_CREDENTIALS=~/oot-private/oot-r968-reader.json \
//     node workspace-proof/migration/export-production.mjs --project <project-id> --out ~/oot-private/r968-export-YYYY-MM-DD.json
//
// Guards (each one refuses and exits before connecting):
//  - OOT_R968_EXPORT must be exactly "read-only";
//  - a service-account key must be given (GOOGLE_APPLICATION_CREDENTIALS), meant to hold only the
//    "Cloud Datastore Viewer" role, so even a mistake here can't write;
//  - FIRESTORE_EMULATOR_HOST must NOT be set (this is not the emulator tool);
//  - --out must be outside this Git checkout and must not exist yet (no accidental commit, no overwrite).
// The switch-over test (test/switchover.emulator.test.mjs) runs this same script against a local emulator with
// OOT_LIVE_TOOL_TEST=1 (no key, emulator only — the same rule as live-db.mjs); every other guard still applies.
// The code below only calls .get(). It writes one local file (owner-only permissions) and prints counts, never contents.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { isMain } from './is-main.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..', '..');
/** The minimum r968 needs for a rehearsal (§1 of MIGRATION-R968.md). Logs and usage counters are left out. */
export const MINIMUM = ['members', 'events', 'gigdetails', 'setlists', 'library', 'songdetails', 'songpersonal', 'messages', 'reactions', 'pay', 'contacts',
  'agendas', 'gigdebriefs', 'importantDates', 'announcements', 'suggestions', 'availability', 'proposals'];
export const OPTIONAL = ['notifprefs', 'notiflog', 'activity'];

const expand = (p) => (p && p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p);
/** Every refusal, before anything connects. Returns [] when it may run. */
export function refusals(env, args) {
  const out = [];
  const test = env.OOT_LIVE_TOOL_TEST === '1';
  if (test && !/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(env.FIRESTORE_EMULATOR_HOST || '')) out.push('OOT_LIVE_TOOL_TEST is set but no local emulator: refusing.');
  if (env.OOT_R968_EXPORT !== 'read-only') out.push('Set OOT_R968_EXPORT=read-only to confirm this is a read-only export.');
  if (!test) {
    if (!env.GOOGLE_APPLICATION_CREDENTIALS) out.push('Set GOOGLE_APPLICATION_CREDENTIALS to the read-only service-account key (see EXPORT-R968.md).');
    else if (!fs.existsSync(expand(env.GOOGLE_APPLICATION_CREDENTIALS))) out.push('The key file named in GOOGLE_APPLICATION_CREDENTIALS doesn\'t exist.');
    if (env.FIRESTORE_EMULATOR_HOST) out.push('FIRESTORE_EMULATOR_HOST is set: this script reads the real project; use migrate-r968.mjs for emulators.');
  }
  if (!args.project || args.project === true || (!test && String(args.project).startsWith('demo-'))) out.push('Give --project <the production project id>.');
  const o = expand(args.out);
  if (!o) out.push('Give --out <file outside this repository>, e.g. ~/oot-private/r968-export-2026-12-05.json');
  else {
    // Compare real locations (a symlinked or differently-cased path to the checkout is still the checkout).
    const realOf = (p) => { let d = path.resolve(p), tail = []; while (!fs.existsSync(d) && path.dirname(d) !== d) { tail.unshift(path.basename(d)); d = path.dirname(d); } try { d = fs.realpathSync.native(d); } catch (e) {} return path.join(d, ...tail); };
    const repoReal = realOf(REPO), outReal = realOf(o);
    const rel = path.relative(process.platform === 'win32' ? repoReal.toLowerCase() : repoReal, process.platform === 'win32' ? outReal.toLowerCase() : outReal);
    if (!rel.startsWith('..') && !path.isAbsolute(rel)) out.push('--out is inside the Git checkout (' + REPO + '); keep the export outside it, e.g. ~/oot-private/.');
    if (fs.existsSync(path.resolve(o))) out.push('--out already exists; choose a new file name.');
  }
  return out;
}

async function main(argv) {
  const a = {}; for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); a[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; }
  const no = refusals(process.env, a);
  if (no.length) { console.error('Not exporting:\n - ' + no.join('\n - ')); process.exit(2); }
  const require = createRequire(path.join(REPO, 'functions', 'package.json'));
  const admin = require('firebase-admin');
  const test = process.env.OOT_LIVE_TOOL_TEST === '1';
  if (!test) process.env.GOOGLE_APPLICATION_CREDENTIALS = expand(process.env.GOOGLE_APPLICATION_CREDENTIALS);
  const app = admin.initializeApp(test ? { projectId: a.project } : { credential: admin.credential.applicationDefault(), projectId: a.project }, 'r968-readonly-export');
  console.log('Firebase: ' + (test ? 'LOCAL EMULATOR (test) ' : 'LIVE PROJECT ') + a.project + ' — reading only.');
  const db = app.firestore();
  const plain = (v) => {
    if (v instanceof admin.firestore.Timestamp) return { __ts: v.toMillis() };
    if (Array.isArray(v)) return v.map(plain);
    if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v).sort()) o[k] = plain(v[k]); return o; }
    return v;
  };
  const names = a.all ? [...MINIMUM, ...OPTIONAL] : MINIMUM;
  const collections = {}, counts = {};
  for (const name of names) {
    const qs = await db.collection(name).get();   // read only
    collections[name] = {}; qs.forEach((d) => { collections[name][d.id] = plain(d.data()); });
    counts[name] = qs.size;
  }
  const out = path.resolve(expand(a.out));
  fs.mkdirSync(path.dirname(out), { recursive: true, mode: 0o700 });
  fs.writeFileSync(out, JSON.stringify({ meta: { kind: 'read-only export of r968', project: a.project, at: Date.now(), collections: names }, collections }), { mode: 0o600, flag: 'wx' });
  await app.delete();
  // Only announce success once the file is really there and reads back as the export.
  let back = null; try { back = JSON.parse(fs.readFileSync(out, 'utf8')); } catch (e) {}
  if (!back || !back.collections) { console.error('Not exported: ' + out + ' was not written correctly.'); process.exit(1); }
  console.log('Wrote ' + out + ' (owner-only). Documents per collection:');
  for (const [k, n] of Object.entries(counts)) console.log('  ' + k.padEnd(16) + n);
  console.log('Next: delete the service-account key (EXPORT-R968.md, step 6), then run the offline rehearsal.');
}
if (isMain(import.meta.url)) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
