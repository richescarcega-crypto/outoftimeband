#!/usr/bin/env node
// What can a signed-out stranger do with the original app's collections? Asks the public Firestore API, with no
// sign-in and no key, three questions per collection, built so that no real record is ever read or changed:
//   read    — get a record id that cannot exist            allowed: "not found"     refused: "permission denied"
//   list    — a search no record can match (limit 1)        allowed: an empty answer refused: "permission denied"
//   change  — an update that only applies to an existing    allowed: "not found"     refused: "permission denied"
//             record, aimed at one that cannot exist
// Usage (Rich, on the desktop; no login needed):
//   node production/check-public-access.mjs --project outoftimeband-27c19
// Under FIRESTORE_EMULATOR_HOST it asks the local emulator instead (the switch-over tests).
// Prints one line per collection and a verdict; exits 0 only when every question was refused.
import { R968_LIVE_COLLECTIONS } from './build-rules.mjs';
import { isMain } from '../workspace-proof/migration/is-main.mjs';

const PROBE_ID = 'oot-public-access-probe-never-a-record';

export async function checkPublicAccess(project, { collections = R968_LIVE_COLLECTIONS, fetchFn = fetch } = {}) {
  const emu = process.env.FIRESTORE_EMULATOR_HOST;
  const base = (emu ? 'http://' + emu : 'https://firestore.googleapis.com') + '/v1/projects/' + project + '/databases/(default)/documents';
  const verdict = (status, allowedWhen) => status === 403 ? 'refused' : (allowedWhen(status) ? 'OPEN' : 'unclear (' + status + ')');
  const out = [];
  for (const c of collections) {
    const read = await fetchFn(base + '/' + c + '/' + PROBE_ID);
    const list = await fetchFn(base + ':runQuery', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ structuredQuery: {
      from: [{ collectionId: c }], where: { fieldFilter: { field: { fieldPath: 'ootPublicAccessProbe' }, op: 'EQUAL', value: { stringValue: PROBE_ID } } }, limit: 1 } }) });
    const listBody = list.status === 200 ? await list.json() : null;
    if (listBody && listBody.some((r) => r.document)) throw new Error('the list probe returned a record; stopping');
    const change = await fetchFn(base + '/' + c + '/' + PROBE_ID + '?currentDocument.exists=true&updateMask.fieldPaths=ootPublicAccessProbe', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { ootPublicAccessProbe: { stringValue: PROBE_ID } } }) });
    out.push({ collection: c, read: verdict(read.status, (s) => s === 404), list: verdict(list.status, (s) => s === 200), change: verdict(change.status, (s) => s === 404 || s === 400) });
  }
  return { project, rows: out, closed: out.every((r) => r.read === 'refused' && r.list === 'refused' && r.change === 'refused') };
}

if (isMain(import.meta.url)) {
  const i = process.argv.indexOf('--project'); const project = i > 0 ? process.argv[i + 1] : '';
  if (!project) { console.error('usage: node production/check-public-access.mjs --project <project id>'); process.exit(2); }
  const r = await checkPublicAccess(project);
  console.log('Signed-out access to the original app\'s collections in ' + project + (process.env.FIRESTORE_EMULATOR_HOST ? ' (LOCAL EMULATOR)' : '') + ':');
  for (const row of r.rows) console.log('  ' + row.collection.padEnd(16) + ' read: ' + row.read.padEnd(9) + ' list: ' + row.list.padEnd(9) + ' change: ' + row.change);
  console.log(r.closed ? 'CLOSED: every read, list and change was refused.' : 'NOT CLOSED: see the lines marked OPEN.');
  process.exit(r.closed ? 0 : 1);
}
