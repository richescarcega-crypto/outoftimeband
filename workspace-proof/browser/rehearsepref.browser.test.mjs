// REH-P1: the offline rehearsal (migration/rehearse-offline.mjs — the script Rich runs) on a fictional export shaped
// like his real one: numbered musicians plus a `members` document named after a musician whose only field is
// bandImagePref. Every check passes; the band gets no extra musician; the preference is in the archive with its owner.
// Shortcuts (named): none beyond the script's own (it seeds the stand-in r968 and makes the band directly; see its header).
// Local emulators only (demo-* projects).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PROJECT_ID, FIRESTORE, initTestEnv, clearAuthUsers } from './emulator-helpers.mjs';
import { rehearse } from '../migration/rehearse-offline.mjs';
import { buildRepresentativeSnapshot } from '../migration/migrate-r968.mjs';
import { standInImagesDir } from '../migration/band-images.mjs';
// PHOTOS-PRIVATE: the band's pictures are fictional stand-ins (same names and sizes); the real ones are not in the
// repository (on the bandleader's PC they are in ~/oot-private/band-images, which a test machine doesn't have).
process.env.OOT_BAND_IMAGES_DIR = standInImagesDir();
import { openDb, exportTree } from '../migration/store.mjs';

let testEnv;
before(async () => {
  if (!PROJECT_ID.startsWith('demo-') || !process.env.FIRESTORE_EMULATOR_HOST) throw new Error('local emulators only');
  testEnv = await initTestEnv();
});
after(async () => { if (testEnv) await testEnv.cleanup(); });

test('REH-P1 the offline rehearsal on an export with a bandImagePref member document: every check passes, no 7th musician, the preference archived with its owner', async () => {
  await testEnv.clearFirestore(); await clearAuthUsers();
  await fetch(`http://${FIRESTORE.host}:${FIRESTORE.port}/emulator/v1/projects/demo-oot-r968/databases/(default)/documents`, { method: 'DELETE' });
  const FICTIONAL = ['Avery Stone', 'Blake Rivers', 'Casey Moon', 'Dakota Reyes', 'Emery Vale', 'Jordan Sub', 'Former Fiddler'];
  const snap = await buildRepresentativeSnapshot(new Date());
  for (const m of Object.values(snap.collections.members)) m.name = FICTIONAL[Number(m.id) - 1];
  snap.collections.members['Casey Moon'] = { bandImagePref: '9' };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-rehp-'));
  fs.writeFileSync(path.join(dir, 'export.json'), JSON.stringify(snap));
  const out = path.join(dir, 'rehearsal');
  const { report, bandId } = await rehearse({ snapshot: path.join(dir, 'export.json'), out, owner: 3, ownerEmail: 'owner-rehp@example.test' });
  assert.deepEqual(report.checks.filter((c) => !c.ok), [], JSON.stringify(report.checks, null, 1));
  const tree = await exportTree(openDb(PROJECT_ID), 'bands/' + bandId);
  const roster = Object.keys(tree).filter((p) => /^bands\/[^/]+\/members\/[^/]+$/.test(p));
  assert.equal(roster.length, 7, 'the owner + five current stand-ins + the former member: ' + roster.join(', '));
  const pref = tree[`bands/${bandId}/r968Archive/memberPrefs__Casey Moon`];
  assert.deepEqual([pref.kind, pref.ownerR968Id, pref.data.bandImagePref], ['member-preference', 3, '9']);
  assert.equal(report.identity.length, 7, 'seven r968 musicians listed for linking, not eight');
});
