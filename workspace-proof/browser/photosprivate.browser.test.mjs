// Browser story PHOTOS-PRIVATE: the band's original pictures come from the band's private images, never from public files.
// Pat starts Lantern Street and Sam joins (the app's own screens). Ed Brooks came over from the original app with no
// account yet. The bandleader runs band-images-private.mjs (dry run, then apply) as he would on his PC, with fictional
// stand-in pictures. Then, on Sam's phone: Mates shows Ed's original portrait, it opens large, and Chat shows it beside
// Ed's message; no screen asks the site for any of the 42 old picture files. On Pat's phone: Home ⋮ → Change band photo
// → Choose from band images lists the 36 original band pictures (after he adds a Home photo of his own); he picks one
// and Sam's Home shows it. Dana, signed in with her own band, can't read Lantern Street's pictures.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - SEEDED: Ed's roster entry (from the original app) is written straight into the band (rules off), and Ed's message;
//   - STAND-INS: the pictures folder holds fictional stand-ins under the original file names (never the real pictures);
//   - the tool runs against the local emulator (it refuses anything else);
//   - Dana's read attempt is made through page.evaluate with the app's own database handle (a person has no such screen;
//     the rules test R15.3b proves the same without a browser);
//   - the band-start approval is off (composeBrowserRules default).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, seed } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, homeMenuImage } from './journeys.mjs';
import { standInImagesDir, isPrivateBandImage } from '../migration/band-images.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const TOOL = path.join(HERE, '..', 'migration', 'band-images-private.mjs');
const PRIV = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-photos-private-'));
const IMAGES = standInImagesDir(path.join(PRIV, 'band-images'));
let testEnv, server, browser;
const J = journeys(() => server);

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
  fs.rmSync(PRIV, { recursive: true, force: true });
});

const tool = (args) => {
  const env = { ...process.env }; delete env.GOOGLE_APPLICATION_CREDENTIALS;
  const r = spawnSync(process.execPath, [TOOL, ...args, '--project', PROJECT_ID, '--images-dir', IMAGES], { env, encoding: 'utf8', timeout: 600000 });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
};
/** Every request a page makes for one of the old picture files. */
function watchOldPictures(page) {
  const asked = [];
  page.on('request', (r) => { const f = new URL(r.url()).pathname.split('/').pop(); if (isPrivateBandImage(f)) asked.push(f); });
  return asked;
}
const card = (page, name) => page.locator('#ml .mc', { hasText: name }).first();

test('PHOTOS-PRIVATE a bandmate sees the original portraits and band pictures from the band\'s private images; an outsider can\'t read them', { timeout: 900000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const vctx = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const pat = await J.phone('PP-pat', [], null, vctx);
  const patAsked = watchOldPictures(pat.page);
  await J.startBand(pat, 'Pat Rivera', 'pat.pp@example.test', 'Lantern Street');
  const band = await pat.page.evaluate(() => _ootBandIdNow());   // read-only probe: the band id the tool needs
  const link = await J.inviteLink(pat.page);
  const sam = await J.phone('PP-sam', [], null, vctx);
  const samAsked = watchOldPictures(sam.page);
  await J.join(sam, link, 'Sam Okafor', 'sam.pp@example.test', 'Lantern Street');
  await seed(testEnv, [   // SEEDED: Ed came over from the original app (no account, no photo of his own yet)
    [`bands/${band}/members/r968-2`, { name: 'Ed Brooks', inst: 'Bass', status: 'active', sample: true, r968Id: 2, order: 5 }],
    [`bands/${band}/messages/pp-ed-1`, { who: 'r968-2', to: 'band', txt: 'Load-in at five.', ts: new Date(Date.now() - 60000) }]
  ]);

  // The bandleader's run, as on his PC: dry run, then apply with its fingerprint.
  const dry = tool(['dry-run', '--band', band]);
  assert.equal(dry.code, 0, dry.out);
  assert.match(dry.out, /20 Home photos, 15 group images, 1 band chat picture, 6 portraits/);
  assert.match(dry.out, /profiles to link to their portrait: 1\./);
  const fp = (/PLAN FINGERPRINT ([0-9a-f]{16})/.exec(dry.out) || [])[1];
  const ap = tool(['apply', '--band', band, '--plan', fp, '--undo', path.join(PRIV, 'undo.json')]);
  assert.equal(ap.code, 0, ap.out);

  // Sam's phone: Ed's original portrait on Mates, large on a tap, and beside his message in Chat.
  const sp = sam.page;
  await sp.reload(); await J.homeShows(sp, 'Lantern Street');
  await J.openTab(sp, 'band', '#band-roster-menu-btn');
  await sp.waitForSelector('#ml .mc:has-text("Ed Brooks") .band-member-photo-tap img[src^="data:image"]', { timeout: 30000 });
  await card(sp, 'Ed Brooks').locator('.band-member-photo-tap').click();
  await sp.waitForSelector('#oot-portrait-view img.pv-photo[src^="data:image"]', { timeout: 20000 });
  assert.match(await sp.innerText('#oot-portrait-view'), /Ed Brooks/);
  await sp.click('#oot-portrait-view .pv-close');
  await J.openBandChat(sp);
  await sp.waitForFunction(() => [...document.querySelectorAll('#cmsgs img')].some((i) => i.src.startsWith('data:image') && i.closest('.chat-pv-tap')), null, { timeout: 30000 });

  // Pat: he adds a Home photo of his own first (Choose from band images is offered once the band has a Home photo;
  // the live band already has one from the switch-over, see CHECKLIST BAND-IMAGES-NO-HOME). Then Home ⋮ → Change band
  // photo → Choose from band images lists his photo and the band's 36 original pictures (Home 20, group 15, band chat 1;
  // portraits are not band photos). He picks one; Sam's Home shows it.
  const pp = pat.page;
  await pp.reload(); await J.homeShows(pp, 'Lantern Street');
  await J.openTab(pp, 'home', '#oot-home-photo');
  await pp.click('#oot-home-photo .oot-home-photo-add');
  await pp.setInputFiles('#oot-media .med-file-any', path.join(HERE, 'fixtures', 'media', 'group-six-landscape.jpg'));
  await pp.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await pp.click('#oot-media .med-save');
  await pp.waitForSelector('#oot-home-photo img.oot-home-photo-img[src^="data:image"]', { timeout: 30000 });
  const own = await pp.getAttribute('#oot-home-photo img.oot-home-photo-img', 'src');
  await homeMenuImage(pp, 'home');
  await pp.waitForSelector('#oot-media .med-library', { state: 'visible' });
  await pp.click('#oot-media .med-library');
  await pp.waitForSelector('#oot-media .med-lib .med-asset', { timeout: 30000 });
  assert.equal(await pp.locator('#oot-media .med-lib .med-asset').count(), 37, 'his photo and the 36 original band pictures');
  assert.match(await pp.innerText('#oot-media .med-lib'), /Band photo · From the original app/);
  await pp.locator('#oot-media .med-lib .med-asset').nth(8).click();
  await pp.waitForSelector('#oot-media .med-stage', { state: 'visible', timeout: 30000 });
  await pp.click('#oot-media .med-save');
  await pp.waitForSelector('#oot-media', { state: 'detached', timeout: 30000 });
  await pp.waitForFunction((o) => { const i = document.querySelector('#oot-home-photo img.oot-home-photo-img'); return i && i.src.startsWith('data:image') && i.src !== o; }, own, { timeout: 30000 });
  await J.openTab(sp, 'home', '#oot-home-photo');
  await sp.waitForSelector('#oot-home-photo img.oot-home-photo-img[src^="data:image"]', { timeout: 30000 });
  assert.equal(await sp.locator('#home-social-row .home-band-backdrop').count(), 0, 'no bundled picture behind the band\'s photo');

  // No screen asked the site for any of the old picture files.
  assert.deepEqual(samAsked, [], 'Sam\'s phone requested none of the old pictures');
  assert.deepEqual(patAsked, [], 'Pat\'s phone requested none of the old pictures');

  // Dana, signed in with her own band, can't read Lantern Street's pictures.
  const dana = await J.phone('PP-dana', [], null, vctx);
  await J.startBand(dana, 'Dana Cole', 'dana.pp@example.test', 'Dana Trio');
  const denied = await dana.page.evaluate(async (b) => {   // named shortcut: the app's database handle
    const out = [];
    for (const p of [`bands/${b}/media/r968-home-01`, `bands/${b}/mediaData/r968-home-01__home_1`, `bands/${b}/media/r968-portrait-2`]) {
      try { await db.doc(p).get(); out.push('read ' + p); } catch (e) { out.push(e.code); }
    }
    return out;
  }, band);
  assert.deepEqual(denied, ['permission-denied', 'permission-denied', 'permission-denied']);
  for (const s of [pat, sam, dana]) await s.ctx.close();
});
