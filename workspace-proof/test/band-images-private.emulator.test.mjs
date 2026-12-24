// PHOTOS-PRIVATE migration (workspace-proof/migration/band-images-private.mjs), end to end on a local Firestore
// emulator with a fictional band and FICTIONAL STAND-IN pictures (never the band's real ones): refuses anything but a
// local emulator and a demo- project; the dry run writes nothing; apply needs the dry run's fingerprint, saves an undo
// file, adds every picture to the band's private images (each part under the 1 MB limit) and links the musicians'
// portraits; a second run adds nothing; rollback puts the band back exactly as it was.
// The tool runs as a person would run it (node … on the command line).
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//  - SEEDED: the fictional band Lantern Street, its roster (two musicians moved from the original app) and one picture
//    it already has are written straight into the emulator with the Admin SDK.
//  - STAND-INS: the pictures folder holds fictional stand-ins under the original file names (band-images.mjs).
// Run with: npm run test:switchover
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openLocalDb } from '../migration/pay-private.mjs';
import { exportTree } from '../migration/store.mjs';
import { standInImagesDir, privateBandImages, isPrivateBandImage, standInFor, privatePosterArt, privateArtFiles } from '../migration/band-images.mjs';
import { assetIdFor } from '../migration/band-images-private.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.join(__dirname, '..', 'migration', 'band-images-private.mjs');
const PROJECT = 'demo-oot-workspace';
const BAND = 'lantern-street-bip';
const B = 'bands/' + BAND;
if (!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')) throw new Error('run under firebase emulators:exec (npm run test:switchover)');
const PRIV = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-band-images-'));
const IMAGES = standInImagesDir(path.join(PRIV, 'band-images'));
const ENV = { ...process.env }; delete ENV.GOOGLE_APPLICATION_CREDENTIALS; delete ENV.OOT_BAND_IMAGES_DIR;
const run = (args, env = ENV) => { const r = spawnSync(process.execPath, [TOOL, ...args], { env, encoding: 'utf8', timeout: 600000 }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
const fpOf = (out) => (/PLAN FINGERPRINT ([0-9a-f]{16})/.exec(out) || [])[1];
let db;

before(async () => {
  db = await openLocalDb(PROJECT);
  const b = db.batch();
  b.set(db.doc(B), { bandId: BAND, name: 'Lantern Street', ownerUid: 'u-lee' });
  b.set(db.doc(B + '/members/u-lee'), { name: 'Lee Park', status: 'active', order: 0, uid: 'u-lee' });
  b.set(db.doc(B + '/members/r968-1'), { name: 'Sam Okafor', status: 'active', order: 1, sample: true, r968Id: 1 });
  b.set(db.doc(B + '/members/r968-3'), { name: 'Eli Moss', status: 'active', order: 2, sample: true, r968Id: 3, portraitAssetId: 'own-photo' });
  // Home photo 9 came over with the first copy: kept as it is.
  b.set(db.doc(B + '/media/r968-home-09'), { kind: 'photo', mime: 'image/webp', width: 1, height: 1, uploadedBy: 'u-lee', rights: true, parts: 1, createdAt: 1 });
  await b.commit();
});
after(() => { fs.rmSync(PRIV, { recursive: true, force: true }); });

test('BIP1 stand-ins only: every original picture has a fictional stand-in of the same name, and none is in the repository', () => {
  const all = privateBandImages();
  assert.equal(all.filter((i) => i.kind === 'home').length, 20);
  assert.equal(all.filter((i) => i.kind === 'group').length, 15);
  assert.equal(all.filter((i) => i.kind === 'chat').length, 1);
  assert.equal(all.filter((i) => i.kind === 'portrait').length, 6);
  assert.equal(privatePosterArt().length, 33);
  for (const i of privateArtFiles()) {
    assert.ok(fs.existsSync(path.join(IMAGES, i.file)), i.file);
    assert.ok(isPrivateBandImage(i.file + '?v=r1'));
    assert.ok(!fs.existsSync(path.join(__dirname, '..', '..', i.repoPath)), i.repoPath + ' is no longer in the repository');
    assert.match(standInFor(i.file), /fixtures[\\/]stand-ins/);
  }
  assert.equal(isPrivateBandImage('logo.jpg'), false);
  assert.equal(assetIdFor({ kind: 'home', n: 9 }), 'r968-home-09');
  assert.equal(assetIdFor({ kind: 'portrait', n: 4 }), 'r968-portrait-4');
});

test('BIP2 local only: refuses a live project and a missing emulator', () => {
  const live = run(['dry-run', '--project', 'oot-live-project', '--band', BAND, '--images-dir', IMAGES]);
  assert.equal(live.code, 2); assert.match(live.out, /Not connecting[\s\S]*never runs against production/);
  const noEmu = { ...ENV }; delete noEmu.FIRESTORE_EMULATOR_HOST;
  assert.equal(run(['dry-run', '--project', PROJECT, '--band', BAND, '--images-dir', IMAGES], noEmu).code, 2);
});

test('BIP3 dry run → apply (fingerprint, undo file) → private pictures and portraits → rerun adds nothing → rollback restores the band exactly', async () => {
  const start = await exportTree(db, B);
  const dry = run(['dry-run', '--project', PROJECT, '--band', BAND, '--images-dir', IMAGES]);
  assert.equal(dry.code, 0, dry.out);
  assert.match(dry.out, /19 Home photos, 15 group images, 1 band chat picture, 6 portraits, 33 poster art\. Already in the band: 1\./);
  assert.match(dry.out, /profiles to link to their portrait: 1\./, 'Sam gets portrait 1; Eli keeps his own photo');
  assert.match(dry.out, /DRY RUN: nothing written/);
  assert.deepEqual(await exportTree(db, B), start, 'the dry run wrote nothing');
  const fp = fpOf(dry.out); assert.ok(fp, dry.out);

  const undo = path.join(PRIV, 'undo.json');
  const stale = run(['apply', '--project', PROJECT, '--band', BAND, '--images-dir', IMAGES, '--plan', '0000000000000000', '--undo', undo]);
  assert.equal(stale.code, 2); assert.match(stale.out, /changed since the dry run/);
  assert.ok(!fs.existsSync(undo));

  const ap = run(['apply', '--project', PROJECT, '--band', BAND, '--images-dir', IMAGES, '--plan', fp, '--undo', undo]);
  assert.equal(ap.code, 0, ap.out);
  assert.match(ap.out, /APPLIED/);
  assert.ok(fs.existsSync(undo));
  const t = await exportTree(db, B);
  const media = Object.keys(t).filter((p) => p.startsWith(B + '/media/')).map((p) => p.split('/').pop()).sort();
  assert.equal(media.length, 75, media.join(','));
  for (const id of ['r968-home-01', 'r968-home-20', 'r968-group-01', 'r968-group-15', 'r968-chat', 'r968-portrait-1', 'r968-portrait-6', 'r968-poster-05-story', 'r968-poster-05-square', 'r968-flyer-square-01', 'r968-flyer-story-15', 'r968-flyer-disco-square']) assert.ok(media.includes(id), id);
  assert.deepEqual(t[B + '/media/r968-home-09'], start[B + '/media/r968-home-09'], 'the picture the band had is untouched');
  // Every added picture: the app's own format (an original in parts plus a display version), each part under 1 MB.
  const h = t[B + '/media/r968-home-03'];
  assert.equal(h.kind, 'photo'); assert.equal(h.uploadedBy, 'u-lee'); assert.equal(h.rights, true); assert.equal(h.credit, 'From the original app');
  assert.ok(h.renditions.home && t[B + '/mediaData/' + h.renditions.home]);
  assert.equal(t[B + '/media/r968-portrait-2'].kind, 'portrait');
  // Poster art: kind 'poster' (the photo choosers don't list it), its original only, at its own size.
  const ps = t[B + '/media/r968-poster-05-story'];
  assert.equal(ps.kind, 'poster'); assert.deepEqual(ps.renditions, {}); assert.equal(ps.width, 1080); assert.equal(ps.height, 1920);
  for (const [p, d] of Object.entries(t)) if (p.startsWith(B + '/mediaData/')) {
    assert.ok(typeof d.data === 'string' && d.data.startsWith('data:image/'), p);
    assert.ok(d.data.length <= 1000000, p + ' is under the 1 MB limit');
  }
  assert.equal(t[B + '/members/r968-1'].portraitAssetId, 'r968-portrait-1');
  assert.equal(t[B + '/members/r968-3'].portraitAssetId, 'own-photo');

  const again = run(['dry-run', '--project', PROJECT, '--band', BAND, '--images-dir', IMAGES]);
  assert.equal(again.code, 0, again.out);
  assert.match(again.out, /Nothing to change\./);

  const rb = run(['rollback', '--project', PROJECT, '--band', BAND, '--undo', undo]);
  assert.equal(rb.code, 0, rb.out);
  assert.match(rb.out, /ROLLED BACK: 74 pictures/);
  assert.deepEqual(await exportTree(db, B), start, 'the band is exactly as before');
});

test('BIP4 a pictures folder that lacks some pictures: the dry run says how many, and adds the rest', async () => {
  const part = path.join(PRIV, 'some');
  fs.mkdirSync(part);
  fs.copyFileSync(path.join(IMAGES, 'band_group_chat.png'), path.join(part, 'band_group_chat.png'));
  const dry = run(['dry-run', '--project', PROJECT, '--band', BAND, '--images-dir', part]);
  assert.equal(dry.code, 0, dry.out);
  assert.match(dry.out, /0 Home photos, 0 group images, 1 band chat picture, 0 portraits, 0 poster art/);
  assert.match(dry.out, /Not in the pictures folder \(skipped\): 74\./);
});
