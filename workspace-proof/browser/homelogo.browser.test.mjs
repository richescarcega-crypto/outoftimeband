// Browser tests: the band's Home logo against Out of Time's original (r968) Home, with the same artwork,
// the same event state (no gig) and the same Galaxy viewport. Local emulators, fictional bands.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; r968 is this repo's legacy page, served the same way;
//   - phones are emulated with Playwright (412 × 860 CSS px, Galaxy scale); real phones are Rich's;
//   - image files are handed to the picker with setInputFiles; the artwork is the repo's own Logo.png
//     (Out of Time's round logo on white, as Rich uploaded it) and a fictional wide wordmark;
//   - LF1 removes `place` from the saved branding record (seeding) so the band's logo is exactly what the
//     earlier build saved (no Home placement), as on Rich's staging band;
//   - the saved logo file's corner pixel is read in the page (page.evaluate) to prove transparency.
//
// Screenshots: OOT_WRITE_LOGO_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/homelogo/.
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, newMusicianPage, openApp } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const OOT_LOGO = path.join(REPO_ROOT, 'Logo.png');
const VP = { width: 412, height: 860 };
const GALAXY_CTX = { viewport: VP, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_LOGO_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'homelogo') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-homelogo-'));

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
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

/** The Home panels and the logo artwork as drawn (its box, and how much of the panel it covers). */
const measure = (page) => page.evaluate(() => {
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return b.height > 0 ? { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height) } : null; };
  const vis = (sel) => Array.from(document.querySelectorAll(sel)).find((e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0);
  const hero = r(document.querySelector('#sc-home .hero'));
  // The artwork as drawn: an <img> with object-fit: contain draws inside its box at the image's own shape.
  const drawn = (img) => { const b = r(img); if (!b || !img.naturalWidth) return b; const a = img.naturalWidth / img.naturalHeight; const w = Math.min(b.w, b.h * a), h = w / a; const cx = (b.left + b.right) / 2, cy = (b.top + b.bottom) / 2; return { top: Math.round(cy - h / 2), bottom: Math.round(cy + h / 2), left: Math.round(cx - w / 2), right: Math.round(cx + w / 2), w: Math.round(w), h: Math.round(h) }; };
  const art = drawn(document.getElementById('oot-band-logo')) || drawn(document.querySelector('#sc-home .hero-l img'));
  const cover = hero && art ? Math.round(100 * (Math.max(0, Math.min(art.right, hero.right) - Math.max(art.left, hero.left)) * Math.max(0, Math.min(art.bottom, hero.bottom) - Math.max(art.top, hero.top))) / (hero.w * hero.h)) : 0;
  return { hero, art, cover, gig: r(vis('#next-gig-countdown') || vis('#no-gigs-card')), photo: r(document.getElementById('home-social-row')), tabs: r(document.getElementById('tabs')) };
});
const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name) => { await hideToast(page); await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
/** The saved logo file: its format and whether its top-left corner pixel is transparent. */
const logoFile = (page) => page.evaluate(() => new Promise((res) => {
  const img = document.getElementById('oot-band-logo');
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const px = x.getImageData(2, 2, 1, 1).data;
  const mid = x.getImageData(Math.round(c.width / 2), Math.round(c.height * 0.3), 1, 1).data;
  res({ mime: img.src.slice(5, img.src.indexOf(';')), w: img.naturalWidth, cornerAlpha: px[3], midAlpha: mid[3] });
}));

async function uploadLogo(page, file, shape) {
  await page.click('#oot-home-logo .oot-logo-add, #oot-home-logo .oot-logo-edit');
  await page.waitForSelector('#oot-media .med-file-any', { state: 'attached' });
  await page.setInputFiles('#oot-media .med-file-any', file);
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  if (shape) await page.click('#oot-media .med-shape[data-v="' + shape + '"]');
  await page.check('#oot-media .med-rights');
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await page.waitForSelector('#oot-band-logo');
  await page.waitForTimeout(800);
}

let REF = null;
test('LF1 Rich’s round logo fills the Home panel like the original: tap it → reframe → save in one pass; corners transparent, white inside kept; the panels below don’t move', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  // The original, no gig.
  const r968 = await newMusicianPage('LF1-r968', server.origin, GALAXY_CTX);
  await openApp(r968.page, '', server.origin);
  REF = await measure(r968.page);
  await shot(r968.page, '1-original-r968');
  await r968.ctx.close();

  // A fictional band with the same artwork, saved the way the earlier build saved Rich's: original shape, no placement.
  const rich = await J.phone('LF1-rich', [], null, GALAXY_CTX);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Out of Time Preview');
  const page = rich.page;
  await J.openTab(page, 'home', '#oot-home-logo');
  await uploadLogo(page, OOT_LOGO, 'original');
  const bandId = await page.evaluate(() => _ootBandIdNow());
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const ref = ctx.firestore().doc('bands/' + bandId + '/branding/current');
    const b = (await ref.get()).data();
    delete b.logo.place; await ref.set(b);
  });
  await page.reload(); await J.homeShows(page, 'Out of Time Preview').catch(() => {});
  await J.openTab(page, 'home', '#oot-band-logo'); await page.waitForTimeout(1200);
  const before = await measure(page);
  assert.equal(await page.getAttribute('#oot-home-logo', 'data-autocircle'), '1', 'an un-reframed logo on a white square shows round until it is reframed');
  await shot(page, '2-staging-before-reframe');

  // Rich's retest: tap the logo → it opens ready to reframe (no upload) with Circle on → save → Home.
  const t0 = Date.now();
  await page.click('#oot-band-logo');
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  assert.equal(await page.isVisible('#oot-media .med-rights'), false, 'no rights box: it is the band’s saved logo, not a new upload');
  assert.equal(await page.getAttribute('#oot-media .med-shape[data-v="circle"]', 'aria-pressed'), 'true', 'Circle is on for a round logo with white corners');
  assert.match(await page.innerText('#oot-media .med-note'), /White corners found/);
  const sv = await page.locator('#oot-media .med-save').boundingBox();
  assert.ok(sv && sv.y + sv.height <= 860, 'Use this framing is on screen without scrolling');
  assert.equal(await page.innerText('#oot-media .med-save'), 'Use this framing');
  assert.ok(await page.isVisible('#oot-media .med-other'), 'a different image is one tap away');
  assert.equal(await page.isVisible('#oot-media .med-pick-row'), false, 'upload choices tucked away while reframing');
  await shot(page, '3-reframe-sheet');
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo reframed');
  await page.waitForTimeout(1500);
  const secs = (Date.now() - t0) / 1000;
  const after1 = await measure(page);
  const file = await logoFile(page);
  assert.match(file.mime, /png|webp/, 'saved with transparency (' + file.mime + ')');
  assert.equal(file.cornerAlpha, 0, 'the saved logo’s corners are transparent');
  assert.equal(file.midAlpha, 255, 'inside the circle stays solid (white details kept)');
  assert.ok(file.w >= 1000, 'sharp at ~400 px on a 2.6x screen (' + file.w + ' px)');
  assert.equal(await page.getAttribute('#oot-home-logo', 'data-place'), 'saved');
  // Like the original: the artwork as wide as r968's, covering the panel the same way.
  assert.ok(Math.abs(after1.art.w - REF.art.w) <= 6, 'logo artwork as wide as the original (' + after1.art.w + ' vs ' + REF.art.w + ')');
  assert.ok(after1.cover >= REF.cover - 12, 'covers the panel like the original (' + after1.cover + '% vs ' + REF.cover + '%)');
  // Order and proportions: nothing below moves.
  for (const k of ['hero', 'gig', 'photo', 'tabs']) assert.deepEqual(after1[k], before[k], k + ' unchanged by reframing');
  assert.ok(Math.abs(after1.photo.h - REF.photo.h) <= 2, 'group photo as tall as the original');
  assert.equal(after1.gig.h, REF.gig.h);
  await shot(page, '4-staging-after-reframe');
  console.log('LF1', JSON.stringify({ secs, ref: REF.art, refCover: REF.cover, before: before.art, after: after1.art, cover: after1.cover }));

  // Reframe again: bigger and lower on Home; the band-bar icon framed on its own; both kept.
  await page.click('#oot-band-logo');
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await page.fill('#oot-media .med-place-size', '1.2');
  const cv = await page.locator('#oot-media .med-sizes').boundingBox();
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height * 0.6); await page.mouse.down();
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height * 0.6 + 12, { steps: 4 }); await page.mouse.up();
  await page.click('#oot-media .med-target[data-v="icon"]');
  assert.equal(await page.isVisible('#oot-media .med-place-wrap'), false, 'Home size is only for the Home logo');
  await page.fill('#oot-media .med-zoom', '1.5');
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo reframed');
  await page.waitForTimeout(1500);
  const after2 = await measure(page);
  assert.ok(after2.art.w > after1.art.w + 40, 'bigger on Home (' + after2.art.w + ')');
  for (const k of ['hero', 'gig', 'photo', 'tabs']) assert.deepEqual(after2[k], before[k], k + ' still unchanged');
  await page.click('#oot-band-logo');
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  assert.equal(await page.inputValue('#oot-media .med-place-size'), '1.2', 'Home size kept');
  await page.click('#oot-media .med-target[data-v="icon"]');
  assert.equal(await page.inputValue('#oot-media .med-zoom'), '1.5', 'the icon keeps its own zoom');
  await page.click('#oot-media .med-close');
  assert.ok(await page.isVisible('#oot-home-logo .oot-logo-edit'), '✎ Logo stays discoverable');
  await shot(page, '5-staging-bigger');
  await rich.ctx.close();
});

test('LF2 a fictional band with a wide wordmark: the whole word shows across the panel, transparent, panels unchanged', async () => {
  if (!REF) throw new Error('LF1 runs first');
  const sam = await J.phone('LF2-sam', [], null, GALAXY_CTX);
  await J.startBand(sam, 'Sam', 'sam@example.test', 'Night Shift');
  const page = sam.page;
  await J.openTab(page, 'home', '#oot-home-logo');
  const before = await measure(page);
  await uploadLogo(page, path.join(FIX, 'wide-wordmark.png'));
  assert.equal(await page.getAttribute('#oot-media .med-shape[data-v="circle"]', 'aria-pressed').catch(() => null), null);
  const m = await measure(page);
  assert.equal(await page.getAttribute('#oot-home-logo', 'data-autocircle'), '0');
  assert.ok(m.art.left >= m.hero.left && m.art.right <= m.hero.right && m.art.top >= m.hero.top && m.art.bottom <= m.hero.bottom, 'the whole wordmark is inside the panel');
  assert.ok(m.art.w >= 0.85 * m.hero.w, 'it runs across the panel (' + m.art.w + ' of ' + m.hero.w + ')');
  assert.equal((await logoFile(page)).cornerAlpha, 0, 'transparent PNG keeps its transparency');
  assert.equal(await page.getAttribute('#oot-home-logo', 'data-backdrop'), '0', 'a transparent wordmark sits on the plain panel');
  for (const k of ['hero', 'gig', 'photo', 'tabs']) assert.deepEqual(m[k], before[k], k + ' unchanged by the logo');
  await shot(page, '6-wide-wordmark');
  await sam.ctx.close();
});

test('LF3 Choose from band images with exactly one Home photo: the tap shows at once, the photo appears as a thumbnail marked Current, the note explains it is the only one and points to the upload choices; tapping it reframes', async () => {
  const pat = await J.phone('LF3-pat', [], null, GALAXY_CTX);
  await J.startBand(pat, 'Pat', 'pat@example.test', 'Practice Room');
  const page = pat.page;
  await J.openTab(page, 'home', '#oot-home-photo');
  await page.click('#oot-home-photo .oot-home-photo-add');
  await page.setInputFiles('#oot-media .med-file-any', path.join(FIX, 'group-six-landscape.jpg'));
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await page.check('#oot-media .med-rights');
  await page.click('#oot-media .med-save');
  await page.waitForSelector('#oot-home-photo img.oot-home-photo-img', { timeout: 20000 });
  await page.click('#oot-home-photo .oot-home-photo-change');
  await page.waitForSelector('#oot-media .med-library', { state: 'visible' });
  await page.click('#oot-media .med-library');
  // Visible feedback right away: the list area is open under the button.
  assert.ok(await page.isVisible('#oot-media .med-lib'), 'the tap opens the band images area');
  await page.waitForSelector('#oot-media .med-lib .med-asset-current', { state: 'visible', timeout: 15000 });
  assert.equal(await page.locator('#oot-media .med-lib .med-asset').count(), 1, 'one band image');
  assert.equal(await page.innerText('#oot-media .med-lib .med-badge'), 'Current');
  await page.waitForFunction(() => /url\(/.test(getComputedStyle(document.querySelector('#oot-media .med-lib .med-thumb')).backgroundImage), null, { timeout: 15000 });
  assert.match(await page.innerText('#oot-media .med-lib-only'), /only image so far.*Photo library.*Choose a file/s);
  const box = await page.locator('#oot-media .med-lib').boundingBox();
  assert.ok(box && box.y < 860 && box.y + 40 > 0, 'the list is on screen');
  await shot(page, '7-band-images-one-current');
  await page.click('#oot-media .med-lib .med-asset');
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  assert.equal(await page.innerText('#oot-media .med-save'), 'Use this framing', 'tapping it reframes the current photo');
  await page.click('#oot-media .med-close');
  await pat.ctx.close();
});
