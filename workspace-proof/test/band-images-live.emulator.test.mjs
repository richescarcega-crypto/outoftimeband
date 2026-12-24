// PHOTOS-PRIVATE, live step (band-images-live.mjs), proven on the LOCAL EMULATOR with a fictional band and FICTIONAL
// stand-in pictures. It never runs against production here.
//
// The fictional band Lantern Street (owner Lee, member id m-lee) already has Home photo 9 (with a marker that must stay
// exactly as it is), Lee's own logo, and a musician from the original app with no profile photo.
//   BIL1 refusals before connecting: no --confirm / a wrong one, --out or --undo inside the repository, no pictures
//        folder, a live project without a key, an emulator without the test switch.
//   BIL2 dry run (writes nothing, audit report) → stale fingerprint refused → apply adds only the missing pictures, as
//        Lee's uploads, never touching what was there, any profile, the Home photo, logo or flyers → a rerun adds nothing.
//   BIL3 rollback: lists first and removes nothing; with --apply removes only what the run added, keeps a picture the
//        band started using (Lee picked one as the Home photo), and leaves the band exactly as before otherwise.
//
// Shortcuts (named, per CLAUDE.md): the band is SEEDED with the Admin SDK; OOT_LIVE_TOOL_TEST=1 lets the live tool use
// the local emulator with no key (live-db.mjs); the Home-photo change in BIL3 is written directly, standing in for Lee
// choosing it in the app.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openLocalDb } from '../migration/pay-private.mjs';
import { exportTree } from '../migration/store.mjs';
import { standInImagesDir } from '../migration/band-images.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.join(__dirname, '..', 'migration', 'band-images-live.mjs');
const PROJECT = 'demo-oot-workspace';
const BAND = 'lantern-street-bil';
const B = 'bands/' + BAND;
if (!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')) throw new Error('run under firebase emulators:exec (npm run test:switchover)');
const PRIV = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-band-images-live-'));
const IMAGES = standInImagesDir(path.join(PRIV, 'band-images'));
const OUT = path.join(PRIV, 'reports');
const ENV = { ...process.env, OOT_LIVE_TOOL_TEST: '1' }; delete ENV.GOOGLE_APPLICATION_CREDENTIALS; delete ENV.OOT_BAND_IMAGES_DIR;
const run = (args, env = ENV) => { const r = spawnSync(process.execPath, [TOOL, ...args], { env, encoding: 'utf8', timeout: 600000 }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
const fpOf = (out) => (/PLAN FINGERPRINT ([0-9a-f]{16})/.exec(out) || [])[1];
const base = ['--project', PROJECT, '--band', BAND, '--images-dir', IMAGES, '--out', OUT];
const CONFIRM = ['--confirm', `${PROJECT}/${BAND}`];
let db, start;

before(async () => {
  db = await openLocalDb(PROJECT);
  const b = db.batch();
  b.set(db.doc(B), { bandId: BAND, name: 'Lantern Street', ownerUid: 'u-lee' });
  b.set(db.doc(B + '/memberships/u-lee'), { memberId: 'm-lee', role: 'owner', status: 'active' });
  b.set(db.doc(B + '/members/m-lee'), { name: 'Lee Park', status: 'active', order: 0, uid: 'u-lee' });
  b.set(db.doc(B + '/members/r968-2'), { name: 'Sam Okafor', status: 'active', order: 1, sample: true, r968Id: 2 });
  b.set(db.doc(B + '/media/r968-home-09'), { kind: 'photo', mime: 'image/webp', width: 1, height: 1, uploadedBy: 'm-lee', rights: true, parts: 1, createdAt: 1, credit: 'MARKER: keep me' });
  b.set(db.doc(B + '/media/lee-logo'), { kind: 'logo', mime: 'image/png', width: 1, height: 1, uploadedBy: 'm-lee', rights: true, parts: 1, createdAt: 2 });
  b.set(db.doc(B + '/branding/current'), { logo: { assetId: 'lee-logo' }, homePhoto: { assetId: 'r968-home-09' } });
  b.set(db.doc(B + '/flyers/f1'), { design: 'type', backgroundAssetId: null });
  await b.commit();
  start = await exportTree(db, B);
});
after(() => { fs.rmSync(PRIV, { recursive: true, force: true }); });

test('BIL1 refuses before connecting: confirm, folders outside the repository, pictures folder, key, emulator switch', () => {
  let r = run([...base, '--apply', '--plan', 'x', '--undo', path.join(PRIV, 'u0.json')]);
  assert.equal(r.code, 2); assert.match(r.out, /--apply needs --confirm "demo-oot-workspace\/lantern-street-bil"/);
  r = run([...base, '--apply', '--plan', 'x', '--undo', path.join(PRIV, 'u0.json'), '--confirm', 'other/band']);
  assert.equal(r.code, 2); assert.match(r.out, /needs --confirm/);
  r = run(['--project', PROJECT, '--band', BAND, '--images-dir', IMAGES, '--out', path.join(__dirname, 'reports-here')]);
  assert.equal(r.code, 2); assert.match(r.out, /--out is inside the Git checkout/);
  r = run([...base, '--apply', '--plan', 'x', ...CONFIRM, '--undo', path.join(__dirname, 'undo.json')]);
  assert.equal(r.code, 2); assert.match(r.out, /--undo is inside the Git checkout/);
  r = run(['--project', PROJECT, '--band', BAND, '--images-dir', path.join(PRIV, 'nope'), '--out', OUT]);
  assert.equal(r.code, 2); assert.match(r.out, /pictures folder .* doesn't exist/);
  const live = { ...ENV }; delete live.OOT_LIVE_TOOL_TEST; delete live.FIRESTORE_EMULATOR_HOST;
  r = run(['--project', 'oot-live-project', '--band', BAND, '--images-dir', IMAGES, '--out', OUT], live);
  assert.equal(r.code, 2); assert.match(r.out, /GOOGLE_APPLICATION_CREDENTIALS/);
  const noSwitch = { ...ENV }; delete noSwitch.OOT_LIVE_TOOL_TEST;
  r = run(base, noSwitch);
  assert.equal(r.code, 2); assert.match(r.out, /FIRESTORE_EMULATOR_HOST is set/);
  assert.ok(!fs.existsSync(path.join(__dirname, 'reports-here')));
});

test('BIL2 dry run → apply adds only the missing pictures (nothing changed or removed) → rerun adds nothing', async () => {
  const dry = run(base);
  assert.equal(dry.code, 0, dry.out);
  assert.match(dry.out, /LOCAL EMULATOR \(test\) demo-oot-workspace · band lantern-street-bil \(Lantern Street\)/);
  assert.match(dry.out, /19 Home photos, 15 group images, 1 band chat picture, 6 portraits, 33 poster art \(74 in all\)\. Already in the band, left as they are: 1\./);
  assert.match(dry.out, /not touched\. \(1 musicians from the original app have no profile photo/);
  assert.match(dry.out, /DRY RUN: nothing written/);
  assert.deepEqual(await exportTree(db, B), start, 'the dry run wrote nothing');
  assert.ok(fs.readdirSync(OUT).some((f) => /^band-images-dryrun-.*\.md$/.test(f)), 'audit report');
  const fp = fpOf(dry.out); assert.ok(fp);

  const undo = path.join(PRIV, 'undo.json');
  const stale = run([...base, '--apply', '--plan', '0000000000000000', ...CONFIRM, '--undo', undo]);
  assert.equal(stale.code, 2); assert.match(stale.out, /changed since the dry run/);
  assert.ok(!fs.existsSync(undo), 'nothing saved, nothing written');
  assert.deepEqual(await exportTree(db, B), start);

  const ap = run([...base, '--apply', '--plan', fp, ...CONFIRM, '--undo', undo]);
  assert.equal(ap.code, 0, ap.out);
  assert.match(ap.out, /APPLIED: 74 pictures added/);
  const t = await exportTree(db, B);
  // Everything that was there is exactly as it was (profiles, the marker photo, the logo, branding, flyers).
  for (const [p, d] of Object.entries(start)) assert.deepEqual(t[p], d, p + ' unchanged');
  const added = Object.keys(t).filter((p) => !(p in start));
  assert.ok(added.every((p) => p.startsWith(B + '/media/') || p.startsWith(B + '/mediaData/')), 'only pictures added');
  const media = added.filter((p) => p.startsWith(B + '/media/'));
  assert.equal(media.length, 74);
  for (const p of media) { assert.equal(t[p].uploadedBy, 'm-lee', p); assert.equal(t[p].credit, 'From the original app'); }
  assert.equal(t[B + '/media/r968-poster-05-story'].kind, 'poster');
  assert.equal(t[B + '/members/r968-2'].portraitAssetId, undefined, 'no profile touched');
  for (const p of added) if (p.includes('/mediaData/')) assert.ok(t[p].data.length <= 1000000, p);

  const again = run(base);
  assert.equal(again.code, 0, again.out); assert.match(again.out, /Nothing to add\./);
  const again2 = run([...base, '--apply', '--plan', fp, ...CONFIRM, '--undo', path.join(PRIV, 'undo2.json')]);
  assert.equal(again2.code, 0, again2.out); assert.match(again2.out, /APPLIED: nothing to add, nothing written/);
  assert.deepEqual(await exportTree(db, B), t, 'a rerun writes nothing');
});

test('BIL3 rollback lists first, then removes only what the run added, keeping a picture the band now uses', async () => {
  const undo = path.join(PRIV, 'undo.json');
  const rbBase = ['rollback', '--project', PROJECT, '--band', BAND, '--undo', undo, '--out', OUT];
  // Lee picks one of the added pictures as the Home photo (stands in for doing it in the app).
  await db.doc(B + '/branding/current').set({ homePhoto: { assetId: 'r968-home-03' } }, { merge: true });
  const before = await exportTree(db, B);
  const list = run(rbBase);
  assert.equal(list.code, 0, list.out);
  assert.match(list.out, /to remove: 73\./); assert.match(list.out, /Kept: 1: r968-home-03 \(in use\)/);
  assert.match(list.out, /ROLLBACK DRY RUN: nothing removed/);
  assert.deepEqual(await exportTree(db, B), before, 'listing removes nothing');
  const noConfirm = run([...rbBase, '--apply']);
  assert.equal(noConfirm.code, 2); assert.match(noConfirm.out, /needs --confirm/);
  const rb = run([...rbBase, '--apply', ...CONFIRM]);
  assert.equal(rb.code, 0, rb.out); assert.match(rb.out, /ROLLED BACK: 73 pictures/);
  const t = await exportTree(db, B);
  const expected = Object.fromEntries(Object.entries(before).filter(([p]) => !/\/(media|mediaData)\/r968-/.test(p) || p.includes('r968-home-03') || p.includes('r968-home-09')));
  assert.deepEqual(t, expected, 'only the unused added pictures are gone; everything else as it was');
  // Lee puts the original Home photo back; a second rollback then removes the last one, and the band is as it started.
  await db.doc(B + '/branding/current').set({ homePhoto: { assetId: 'r968-home-09' } }, { merge: true });
  const rb2 = run([...rbBase, '--apply', ...CONFIRM]);
  assert.equal(rb2.code, 0, rb2.out); assert.match(rb2.out, /ROLLED BACK: 1 pictures/);
  assert.deepEqual(await exportTree(db, B), start, 'the band is exactly as before the run');
});
