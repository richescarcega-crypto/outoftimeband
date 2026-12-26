// Browser tests: the Home band photo on a phone-width screen (Galaxy S26 Ultra class).
// Local emulators, fictional bands and images; everything through the screens unless named.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build;
//   - image files are handed to the picker with setInputFiles (a person picks them from the
//     photo library, or from Files → Downloads with "Choose a file");
//   - a phone is emulated with Playwright (412×915 CSS px, touch, device scale 3.5; also 384
//     and 360 wide). Real Galaxy results are recorded separately, not here;
//   - HP2 switches bands with page.evaluate(_ootOnbOpenBand) while the chooser is open: on a
//     phone the chooser covers the band bar, so this stands in for a switch arriving from
//     elsewhere (e.g. a notice);
//   - HP1 turns on the app's light theme with page.evaluate (body.light), as Display mode does.
//   - MEDIA-SWAP (HP1): a requestAnimationFrame log of the sheet is put in the page and read back (page.evaluate) while
//     the photo replaces the PDF error.
//
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, newMusicianPage, openApp } from './app-page.mjs';
import { homeMenuImage, journeys, mediaMenu, mediaMenuItem, mediaPick } from './journeys.mjs';
import { isPrivateBandImage } from '../migration/band-images.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SHEET = require('../../js/oot-brand-sheet.js');
let testEnv, server, browser;
const J = journeys(() => server);
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const GALAXY = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 3.5, isMobile: true, hasTouch: true };
// Screenshots go to a temp folder; OOT_WRITE_HOME_SAMPLES=1 refreshes the reviewed ones in docs/.
const SAMPLES = process.env.OOT_WRITE_HOME_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'homephoto') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-home-'));

const homeLayout = (page) => page.evaluate(() => {
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, right: b.right, bottom: b.bottom }; };
  const slot = document.getElementById('oot-home-photo');
  return { row: r(document.getElementById('home-social-row')), slot: r(slot), img: r(slot && slot.querySelector('img')), fit: slot && slot.getAttribute('data-fit'), src: slot && (slot.querySelector('img') || {}).src };
});
function assertEdgeToEdge(L, label) {
  assert.ok(Math.abs(L.img.x - L.slot.x) < 1 && Math.abs(L.img.right - L.slot.right) < 1, label + ': photo fills the panel edge to edge ' + JSON.stringify(L));
  assert.ok(Math.abs(L.slot.x - L.row.x) < 2 && Math.abs(L.slot.right - L.row.right) < 2, label + ': panel fills its container');
}
/** Colours seen at the far left and far right of the Home photo (from a real screenshot). */
async function edgeColours(page) {
  const L = await homeLayout(page);
  const png = await page.screenshot({ clip: { x: L.slot.x, y: L.slot.y, width: L.slot.w, height: L.slot.h } });
  return page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    // Scan a band across the middle row for the fixture's yellow (left end) and cyan (right end) bars.
    const row = x.getImageData(0, Math.floor(img.height / 2), img.width, 1).data;
    let yellow = -1, cyan = -1;
    for (let i = 0; i < img.width; i++) { const r = row[i * 4], g = row[i * 4 + 1], bl = row[i * 4 + 2]; if (r > 200 && g > 200 && bl < 90 && yellow < 0) yellow = i / img.width; if (r < 90 && g > 200 && bl > 200) cyan = i / img.width; }
    return { yellow, cyan };
  }, png.toString('base64'));
}
async function bandId(name) {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', name).get(); id = qs.docs[0] && qs.docs[0].id; });
  return id;
}
const media = async (b) => Object.keys(await listDocs(testEnv, `bands/${b}/media`)).length;
async function closeChooser(page) {
  await page.click('#oot-media .med-close'); await page.waitForSelector('#oot-media', { state: 'detached' });
  // Opened from Home ⋮: the ⋮ is back (CLOSE-BACK-ALL: closing a screen with its × brings back the ⋮ it was opened from, at once since MENU-RETURN-FLASH); its ×, as a person would.
  const back = page.locator('.oot-action-backdrop[data-oot-returned] .songs-sheet-x');
  if (await back.count()) { await back.last().click(); await page.waitForSelector('.oot-action-backdrop[data-oot-returned]', { state: 'detached' }); }
}

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(SAMPLES, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

test('HP1 Galaxy width: add a six-person photo from a file, whole photo shown edge to edge with nothing over it; tap the photo or Home ⋮ → Change band photo (cancel keeps it); reframe and restore without uploading again; survives reopening', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('HP1-rich', [], null, GALAXY);
  await J.startBand(rich, 'Rich Rocker', 'rich@example.test', 'Out of Time Preview');
  const B = await bandId('Out of Time Preview');
  await J.openTab(rich.page, 'home', '#oot-home-photo');
  assert.match(await rich.page.innerText('#oot-home-photo'), /Add a band photo/, 'a new band starts with Add a band photo');
  await rich.page.click('#oot-home-photo .oot-home-photo-add');
  await rich.page.waitForSelector('#oot-media[data-slot="home"]');
  // MEDIA-SHEET-SIMPLE: an empty preview, Change picture → the ways to add one.
  await mediaMenu(rich.page);
  const chooser = await rich.page.innerText('#oot-media .med2-menu');
  // PHOTO-CHOOSER (Galaxy review, Dec 10): a web page can't open Gallery or Dropbox itself; image/* plus a PDF makes
  // Chrome on Android offer Files, whose ☰ lists Gallery and Dropbox. image/* alone is Google's quick Photo Picker.
  assert.match(chooser, /📷 Take a photo\s+🖼️ Choose from phone\s+Tap Files, then ☰ at the top left, then Gallery\. Dropbox shows with its blue icon\.\s+⚡ Recent photos\s+🗂️ Band images\s+✎ Photo credit/);
  assert.doesNotMatch(chooser, /Gallery or another|Pictures on this phone|Dropbox, Drive or another app/);
  const pickInputs = await rich.page.locator('#oot-media .med2-menu input[type=file]').evaluateAll((is) => is.map((i) => [i.getAttribute('accept'), i.getAttribute('capture')]));   // read-only probe
  assert.deepEqual(pickInputs, [['image/*', 'environment'], ['image/*,application/pdf', null], ['image/*', null]]);
  // Tapping "Choose a photo": the short hint while Files opens; backing out of Files without a file clears it.
  const fc = rich.page.waitForEvent('filechooser');
  await rich.page.click('#oot-media .pc-pick-choose');
  await fc;   // the chooser Chrome would show; nothing is picked
  // PICKER-HINT-BLIP: the hint waits ~0.6 s (a quick pick never flashes it), then shows while Files is open.
  assert.equal(await rich.page.isVisible('#oot-media .pc-hint'), false, 'no hint the instant the picker opens');
  await rich.page.locator('#oot-media .pc-hint').waitFor({ state: 'visible', timeout: 3000 });
  assert.equal(await rich.page.innerText('#oot-media .pc-hint'), 'Files → ☰ → Gallery\nTo leave without picking: ☰ → Recent, then swipe back.');
  await rich.page.locator('#oot-media .pc-file-choose').dispatchEvent('cancel');   // SHORTCUT: the cancel event Chrome fires when the picker closes without a file
  assert.equal(await rich.page.isVisible('#oot-media .pc-hint'), false, 'back from Files without a file: the hint is gone');
  // A PDF picked in Files is turned away with a plain message, and the sheet stays ready for a photo.
  await rich.page.setInputFiles('#oot-media .med-file', { name: 'set-times.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%fictional\n') });   // SHORTCUT: setInputFiles
  assert.equal(await rich.page.innerText('#oot-media .med-error'), 'Please pick a photo (JPG, PNG or WebP).');
  assert.equal(await rich.page.isVisible('#oot-media .med-stage'), false);
  assert.equal(await rich.page.locator('#oot-media input[type=checkbox]').count(), 0, 'no AI or permission boxes');
  // "Choose a file" → the image saved in Downloads.
  // MEDIA-SWAP (band-look take-4 frame review): the error stays until the photo has decoded, then both change in one
  // render; no frame shows neither (the sheet collapsing, then growing).
  await rich.page.evaluate(() => {
    const log = window.__medFrames = [], vis = (el) => !!el && el.getClientRects().length > 0;
    requestAnimationFrame(function f() { if (window.__medFrames !== log) return; log.push({ err: vis(document.querySelector('#oot-media .med-error')), stage: vis(document.querySelector('#oot-media .med-stage')) }); if (log.length < 600) requestAnimationFrame(f); });
  });
  await rich.page.setInputFiles('#oot-media .med-file-any', path.join(FIX, 'group-six-landscape.jpg'));
  await rich.page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await rich.page.waitForTimeout(150);
  const swap = await rich.page.evaluate(() => { const l = window.__medFrames; window.__medFrames = null; return l; });
  assert.ok(swap.length > 3 && swap[0].err && swap[swap.length - 1].stage && !swap[swap.length - 1].err, 'MEDIA-SWAP: from the error to the photo: ' + JSON.stringify(swap.slice(0, 3)));
  swap.forEach((f, i) => assert.ok(f.err || f.stage, `MEDIA-SWAP: frame ${i} has neither the error nor the photo: ${JSON.stringify(swap.slice(Math.max(0, i - 2), i + 2))}`));
  const shape = await rich.page.evaluate(() => { const c = document.querySelector('#oot-media .med-preview'); const r = document.getElementById('oot-home-photo').getBoundingClientRect(); return { preview: c.width / c.height, panel: r.width / r.height }; });
  assert.ok(Math.abs(shape.preview - shape.panel) < 0.02, 'the preview has the Home panel\'s shape: ' + JSON.stringify(shape));
  assert.equal(await rich.page.inputValue('#oot-media .med-zoom'), '0', 'PHOTO-ZOOM-FROM-WHOLE: a new photo opens whole');
  await rich.page.click('#oot-media .med-save');
  await waitForToast(rich.page, (t) => t.text.startsWith('Band photo saved'));
  await rich.page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
  await rich.page.waitForSelector('#oot-home-photo[data-fit="whole"] img.oot-home-photo-img');
  await rich.page.waitForTimeout(600);
  for (const w of [412, 384, 360]) {
    await rich.page.setViewportSize({ width: w, height: Math.round(w * 2.22) });
    await rich.page.waitForTimeout(600);
    assertEdgeToEdge(await homeLayout(rich.page), w + 'px');
  }
  await rich.page.setViewportSize(GALAXY.viewport); await rich.page.waitForTimeout(600);
  const ends = await edgeColours(rich.page);
  assert.ok(ends.yellow >= 0 && ends.cyan >= 0 && ends.yellow < ends.cyan, 'both end musicians (yellow and cyan edges) are visible: ' + JSON.stringify(ends));
  await rich.page.screenshot({ path: path.join(SAMPLES, 'galaxy-412-whole-photo.png') });
  // Light theme: nothing is drawn over the photo (Change band photo is in Home ⋮: HOME-EDIT-MENU).
  await rich.page.evaluate(() => document.body.classList.add('light'));
  assert.equal(await rich.page.locator('#oot-home-photo button').count(), 0, 'no buttons over the photo');
  await rich.page.screenshot({ path: path.join(SAMPLES, 'galaxy-412-light-theme.png') });
  await rich.page.evaluate(() => document.body.classList.remove('light'));
  const before = (await homeLayout(rich.page)).src;

  // Tap the photo itself → the same chooser (never the old 20-image gallery). Cancel keeps the photo.
  await rich.page.click('#oot-home-photo img.oot-home-photo-img');
  await rich.page.waitForSelector('#oot-media[data-slot="home"][data-has-cur] .med-stage');
  assert.equal(await rich.page.locator('#band-image-modal.on').count(), 0, 'old Band image gallery not opened');
  await closeChooser(rich.page);
  assert.equal((await homeLayout(rich.page)).src, before, 'cancel keeps the current photo');
  // Home ⋮ → Change band photo → same chooser. Cancel keeps it.
  await homeMenuImage(rich.page, 'home');
  await rich.page.waitForSelector('#oot-media[data-slot="home"][data-has-cur] .med-stage');
  await closeChooser(rich.page);
  assert.equal((await homeLayout(rich.page)).src, before);

  // Reframe (no upload): the sheet opens on the saved photo, ready to move; Zoom in past filling the frame.
  await rich.page.click('#oot-home-photo img.oot-home-photo-img');
  await rich.page.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  assert.equal(await rich.page.inputValue('#oot-media .med-zoom'), '0', 'it reopens whole, as saved');
  await rich.page.fill('#oot-media .med-zoom', String(SHEET.zoomToSlider(1.6, SHEET.photoMinZoom(+(await rich.page.getAttribute('#oot-media .med-preview', 'width')) / +(await rich.page.getAttribute('#oot-media .med-preview', 'height')), 3000, 1500), SHEET.PHOTO_MAX)));
  assert.equal(await rich.page.innerText('#oot-media .med-save'), 'Save');
  await rich.page.click('#oot-media .med-save');
  await waitForToast(rich.page, (t) => t.text.startsWith('Band photo saved') && t.at > Date.now() - 4000);
  await rich.page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
  await rich.page.waitForSelector('#oot-home-photo[data-fit="fill"]', { timeout: 15000 });
  assert.equal(await media(B), 1, 'reframing made no new upload');
  // Restore the whole photo the same way: the Whole photo chip.
  await homeMenuImage(rich.page, 'home');
  await rich.page.waitForSelector('#oot-media[data-ready] .med2-whole', { state: 'visible' });
  await rich.page.click('#oot-media .med2-whole');
  await rich.page.click('#oot-media .med-save');
  await rich.page.waitForSelector('#oot-home-photo[data-fit="whole"]', { timeout: 15000 });
  assert.equal(await media(B), 1);
  // Reopen the app: photo and framing persist.
  await rich.page.reload();
  await J.homeShows(rich.page, 'Out of Time Preview');
  await rich.page.waitForSelector('#oot-home-photo[data-fit="whole"] img.oot-home-photo-img', { timeout: 20000 });
  await rich.page.waitForTimeout(600);
  assertEdgeToEdge(await homeLayout(rich.page), 'after reopening');
  await rich.ctx.close();
});

test('HP2 a new band sees only its own images; a pending selection can\'t land in the other band after a switch', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('HP2-rich', [], null, GALAXY);
  await J.startBand(rich, 'Rich Rocker', 'rich@example.test', 'Out of Time Preview');
  await rich.page.click('#oot-home-photo .oot-home-photo-add');
  await mediaPick(rich.page, path.join(FIX, 'group-six-landscape.jpg'));
  await rich.page.click('#oot-media .med-save');
  await rich.page.waitForSelector('#oot-home-photo img.oot-home-photo-img', { timeout: 20000 });
  // A second band, started from the Home menu: neutral, Add band photo.
  await J.openTab(rich.page, 'home', '#home-menu-btn');
  await rich.page.click('#home-menu-btn');
  await rich.page.locator('button:visible', { hasText: 'Create another band' }).click();
  await J.waitOnb(rich.page, 'create-band');
  await rich.page.fill('#oot-onboard .onb-band-name', 'Fresh Test Band');
  await rich.page.click('#oot-onboard .onb-create-band');
  await J.homeShows(rich.page, 'Fresh Test Band');
  await rich.page.waitForSelector('#oot-home-photo .oot-home-photo-add');
  const P = await bandId('Out of Time Preview'), F = await bandId('Fresh Test Band');
  // Its first upload, then "Choose from band images" lists only its own.
  await rich.page.click('#oot-home-photo .oot-home-photo-add');
  await mediaPick(rich.page, path.join(FIX, 'alpha-band-photo.jpg'));
  await rich.page.click('#oot-media .med-save');
  await rich.page.waitForSelector('#oot-home-photo img.oot-home-photo-img', { timeout: 20000 });
  await rich.page.click('#oot-home-photo img.oot-home-photo-img');
  await mediaMenuItem(rich.page, '.med-library');   // Change picture → Band images
  await rich.page.waitForSelector('#oot-media .med-asset');
  assert.equal(await rich.page.locator('#oot-media .med-asset').count(), 1, 'only this band\'s image');
  // The chooser shows it as a thumbnail marked Current (its size is in the label read aloud).
  assert.equal(await rich.page.innerText('#oot-media .med-asset .med-badge'), 'Current');
  assert.match(await rich.page.getAttribute('#oot-media .med-asset', 'aria-label'), /^Current band photo, (3000 by 2000|2400 by 1600)$/);
  // Pending selection, then a switch to the other band: the chooser closes; nothing lands there.
  await rich.page.click('#oot-media .med2-back');
  await mediaPick(rich.page, path.join(FIX, 'portrait-avery.jpg'));
  const beforeP = await listDocs(testEnv, `bands/${P}/branding`);
  await rich.page.evaluate((pid) => { const b = OOT_ONB.bands.find((x) => x.bandId === pid); _ootOnbOpenBand(b); }, P);
  await J.homeShows(rich.page, 'Out of Time Preview');
  assert.equal(await rich.page.locator('#oot-media').count(), 0, 'the chooser closed with the switch');
  assert.equal(await rich.page.evaluate(() => _ootMedia), null, 'no pending selection kept');
  assert.equal(await media(P), 1, 'nothing saved into the other band');
  assert.deepEqual(await listDocs(testEnv, `bands/${P}/branding`), beforeP);
  assert.equal(await media(F), 1, 'and nothing extra in the first band');
  await rich.ctx.close();
});

test('HL1 PHOTOS-PRIVATE: the original no-sign-in page bundles no pictures of the band\'s members: its gallery is empty and it requests none', async () => {
  const p = await newMusicianPage('HL1', server.origin);
  const asked = [];
  p.page.on('request', (r) => { const f = new URL(r.url()).pathname.split('/').pop(); if (isPrivateBandImage(f)) asked.push(f); });
  await openApp(p.page, '', server.origin);
  await p.page.click('#home-menu-btn');
  await p.page.locator('button', { hasText: 'Band image' }).first().click();
  await p.page.waitForSelector('#band-image-modal.on');
  await p.page.waitForTimeout(1500);
  assert.equal(await p.page.locator('#band-image-modal button[data-pref]').count(), 0, 'no bundled band pictures offered');
  assert.equal(await p.page.locator('#home-social-row .home-band-backdrop').count(), 0, 'no bundled Home photo');
  assert.deepEqual(asked, [], 'none of the band members\' pictures was requested');
  await p.ctx.close();
});

// HP-GPS (BRD-4, beta plan Dec 20): a phone photo carries where it was taken (GPS in its EXIF). Pat picks one for the
// band photo; nothing the app stores, neither the kept original nor the Home version, has EXIF or GPS left.
// Shortcuts: the photo is handed to the picker with setInputFiles; the stored images are read back from the emulator
// (an auditor's read, rules off). The fixture gps-tagged-photo.jpg is alpha-band-photo.jpg with fictional GPS added.
test('HP-GPS a band photo with GPS location: nothing stored keeps EXIF or the location', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const fixture = fs.readFileSync(path.join(FIX, 'gps-tagged-photo.jpg'));
  assert.ok(fixture.includes(Buffer.from('Exif\0\0')), 'the fixture really carries EXIF');
  const pat = await J.phone('HPG-pat', [], null, GALAXY);
  await J.startBand(pat, 'Pat Example', 'pat.hpg@example.test', 'Harbor Street Band');
  const B = await bandId('Harbor Street Band');
  await J.openTab(pat.page, 'home', '#oot-home-photo');
  await pat.page.click('#oot-home-photo .oot-home-photo-add');
  await pat.page.waitForSelector('#oot-media[data-slot="home"]');
  await mediaPick(pat.page, path.join(FIX, 'gps-tagged-photo.jpg'));   // SHORTCUT: setInputFiles
  await pat.page.click('#oot-media .med-save');
  await waitForToast(pat.page, (t) => t.text.startsWith('Band photo saved'));
  await pat.page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
  const entries = Object.entries(await listDocs(testEnv, `bands/${B}/mediaData`));
  const groups = {};   // the original's parts joined in order; each display version on its own
  for (const [id, d] of entries) { const k = /__orig__/.test(id) ? d.assetId + '/orig' : id; (groups[k] ||= []).push(d); }
  let images = 0;
  for (const [k, parts] of Object.entries(groups)) {
    const url = parts.sort((a, b) => a.part - b.part).map((x) => x.data).join('');
    const bytes = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    images++;
    assert.ok(bytes.length > 1000, k + ' is a real image');
    assert.ok(!bytes.includes(Buffer.from('Exif\0\0')), 'no EXIF block in ' + k);
    assert.ok(!bytes.includes(Buffer.from('FictionalCam')), 'no camera details in ' + k);
  }
  assert.ok(images >= 2, 'checked every stored image');
  await pat.ctx.close();
});
