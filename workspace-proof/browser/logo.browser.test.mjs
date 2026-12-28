// Browser tests: band logo framing on a phone-width screen — a round logo on a white JPEG
// square, and a transparent PNG wordmark. Local emulators, fictional images; through the screens.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build;
//   - image files are handed to the picker with setInputFiles;
//   - a phone is emulated with Playwright (412×915, touch, scale 3.5);
//   - saved logo pixels are read back by decoding the stored image in the page (page.evaluate);
//   - light theme is switched through Home ⋮ → Display mode (the real control).
//
// Screenshots: OOT_WRITE_LOGO_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/logo/.
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, mediaMenu, mediaMenuItem, mediaPick } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const GALAXY = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 3.5, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_LOGO_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'logo') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-logo-'));

async function bandId(name) {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', name).get(); id = qs.docs[0] && qs.docs[0].id; });
  return id;
}
/** The stored logo version: type, size, and pixels at named points (fractions of width/height). */
async function storedLogo(page, B) {
  const media = await listDocs(testEnv, `bands/${B}/media`);
  const id = Object.keys(media).find((k) => media[k].kind === 'logo');
  const data = (await listDocs(testEnv, `bands/${B}/mediaData`))[media[id].renditions.logo].data;
  const px = await page.evaluate(async (src) => {
    const img = new Image(); img.src = src; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const at = (fx, fy) => Array.from(x.getImageData(Math.min(img.width - 1, Math.floor(fx * img.width)), Math.min(img.height - 1, Math.floor(fy * img.height)), 1, 1).data);
    return { w: img.width, h: img.height, corner: at(0.02, 0.02), centre: at(0.5, 0.5), ringTop: at(0.5, 0.2), edgeMid: at(0.96, 0.5) };
  }, data);
  return { id, count: Object.keys(media).length, mime: data.slice(5, data.indexOf(';')), crop: media[id].crops.logo, ...px };
}
async function lightTheme(page, on) {
  const isLight = await page.evaluate(() => document.body.classList.contains('light'));
  if (isLight === on) return;
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('button:visible', { hasText: 'Display mode' }).click();
  await page.click('#mode-btn');
  await page.waitForFunction((v) => document.body.classList.contains('light') === v, on);
  await page.locator('#display-mode-modal.on [onclick*="clM"]').first().click().catch(() => {});
}
async function barShot(page, name) {
  const b = await page.locator('#oot-band-bar').boundingBox();
  await page.screenshot({ path: path.join(OUT, name + '-bar.png'), clip: { x: 0, y: 0, width: b.width, height: b.height } });
  await page.screenshot({ path: path.join(OUT, name + '-home.png') });
}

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

test('LG1 a round logo on a white square: cut the saved one round, fitted to the artwork, with no white corners; cancel keeps it; white details inside stay; survives reopening; light and dark', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('LG1-rich', [], null, GALAXY);
  await J.startBand(rich, 'Rich Rocker', 'rich@example.test', 'Out of Time Preview');
  const B = await bandId('Out of Time Preview');
  // What Rich did: add the round logo as it is.
  await J.openTab(rich.page, 'home', '#oot-home-logo');
  await rich.page.click('#oot-home-logo .oot-logo-add');
  await mediaPick(rich.page, path.join(FIX, 'round-logo-white-bg.jpg'));
  // Today a round logo on white is cut round by itself (MEDIA-SHEET-SIMPLE); the earlier build saved it as it was.
  // Change picture → Undo round cut-out stands for that earlier upload.
  await mediaMenu(rich.page);
  assert.equal(await rich.page.getAttribute('#oot-media .med2-m-uncut', 'data-cut'), '1', 'cut round for white corners');
  await rich.page.click('#oot-media .med2-m-uncut');
  await rich.page.click('#oot-media .med-save');
  await waitForToast(rich.page, (t) => t.text === 'Band logo saved');
  await rich.page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save done (the toast log keeps earlier ones)
  await rich.page.waitForSelector('#oot-band-bar .bb-mark img');
  let L = await storedLogo(rich.page, B);
  // Reproduced: a JPEG keeps its white square, so the round artwork sits small in white corners.
  assert.equal(L.mime, 'image/jpeg');
  assert.deepEqual(L.corner.slice(0, 3).map((v) => v > 240), [true, true, true], 'white corner (the reported square)');
  await barShot(rich.page, 'before');
  const before = L;

  // The band-bar logo → the Band logo sheet → Cut out round → close (×): nothing changes.
  await rich.page.click('#oot-band-bar .bb-mark');
  await rich.page.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  assert.ok(await rich.page.isVisible('#oot-media .med2-hero'), 'the preview is the Home logo panel');
  await mediaMenuItem(rich.page, '.med2-m-uncut');
  await rich.page.fill('#oot-media .med-zoom', '700');
  await rich.page.click('#oot-media .med-close');
  await rich.page.click('#app-confirm-ok');   // PHOTO-DISCARD: it asks first; Discard changes keeps the saved logo
  await rich.page.waitForSelector('#oot-media', { state: 'detached' });
  L = await storedLogo(rich.page, B);
  assert.deepEqual([L.mime, L.corner], [before.mime, before.corner], 'cancel keeps the saved framing');

  // For real: Cut out round (fitted to the red disc by itself); no new upload.
  await rich.page.click('#oot-band-bar .bb-mark');
  await rich.page.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  await mediaMenuItem(rich.page, '.med2-m-uncut');
  await rich.page.evaluate(() => { const t = document.getElementById('app-toast'); if (t) t.style.display = 'none'; });
  await rich.page.locator('#oot-media .oot-sheet-card').screenshot({ path: path.join(OUT, 'reframe-sheet.png') });
  assert.equal(await rich.page.innerText('#oot-media .med-save'), 'Save');
  await rich.page.click('#oot-media .med-save');
  await waitForToast(rich.page, (t) => t.text === 'Band logo saved');
  await rich.page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save done (the toast log keeps earlier ones)
  await rich.page.waitForFunction((src) => { const i = document.querySelector('#oot-band-bar .bb-mark img'); return i && i.src !== src; }, null, { timeout: 15000 }).catch(() => {});
  L = await storedLogo(rich.page, B);
  assert.equal(L.count, 1, 'no new upload');
  assert.equal(L.mime, 'image/png', 'a circle keeps transparent corners');
  assert.equal(L.w, L.h, 'square canvas for the circle');
  assert.equal(L.corner[3], 0, 'no white corner: transparent');
  assert.ok(L.centre[0] > 240 && L.centre[1] > 240 && L.centre[2] > 240 && L.centre[3] === 255, 'white details inside the logo are kept: ' + L.centre);
  assert.ok(L.edgeMid[0] > 150 && L.edgeMid[1] < 80 && L.edgeMid[3] === 255, 'the red disc reaches the edge of the circle (fitted to it: its outer red band, 0.94 to 1.0 of the width, past the white ring): ' + L.edgeMid);
  assert.equal(L.crop.shape, 'circle');
  // Home and band bar, dark then light; then reopen.
  for (const theme of ['dark', 'light']) {
    await lightTheme(rich.page, theme === 'light');
    await J.openTab(rich.page, 'home', '#oot-home-logo');
    await rich.page.waitForSelector('#oot-home-logo #oot-band-logo');
    await rich.page.evaluate(() => { const t = document.getElementById('app-toast'); if (t) t.style.display = 'none'; });
    await barShot(rich.page, 'after-circle-' + theme);
  }
  await rich.page.reload();
  await J.homeShows(rich.page, 'Out of Time Preview');
  await rich.page.waitForSelector('#oot-band-bar .bb-mark img', { timeout: 15000 });
  const src = await rich.page.getAttribute('#oot-band-bar .bb-mark img', 'src');
  assert.ok(src.startsWith('data:image/png'), 'the reframed circle logo after reopening');
  // Reopening the editor starts from the saved framing.
  await rich.page.click('#oot-band-bar .bb-mark');
  await rich.page.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  await mediaMenu(rich.page);
  assert.equal(await rich.page.getAttribute('#oot-media .med2-m-uncut', 'data-cut'), '1', 'still cut round');
  assert.equal(await rich.page.isDisabled('#oot-media .med-save'), true, 'opens as saved: nothing to save');
  await rich.page.click('#oot-media .med2-scrim', { position: { x: 12, y: 12 } });   // a tap outside the menu closes it
  await rich.page.click('#oot-media .med-close');
  await rich.ctx.close();
});

test('LG2 a transparent PNG wordmark keeps its transparency and shape through upload and reframing', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('LG2-rich', [], null, GALAXY);
  await J.startBand(rich, 'Rich Rocker', 'rich@example.test', 'Wordmark Band');
  const B = await bandId('Wordmark Band');
  await rich.page.click('#oot-band-bar .bb-mark');
  await mediaPick(rich.page, path.join(FIX, 'alpha-logo-transparent.png'));
  await rich.page.click('#oot-media .med-save');
  await waitForToast(rich.page, (t) => t.text === 'Band logo saved');
  await rich.page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save done (the toast log keeps earlier ones)
  let L = await storedLogo(rich.page, B);
  assert.equal(L.mime, 'image/png'); assert.equal(L.corner[3], 0, 'transparent corner');
  assert.ok(L.w / L.h > 2, 'a wide wordmark stays wide');
  // Reframe: never cut round; bigger on Home: still transparent and wide.
  await rich.page.click('#oot-band-bar .bb-mark');
  await rich.page.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  await mediaMenu(rich.page);
  assert.equal(await rich.page.isVisible('#oot-media .med2-m-uncut'), false, 'a wordmark is never offered a round cut-out');
  await rich.page.click('#oot-media .med2-scrim', { position: { x: 12, y: 12 } });
  await rich.page.fill('#oot-media .med-zoom', '650');
  await rich.page.click('#oot-media .med-save');
  await waitForToast(rich.page, (t) => t.text === 'Band logo saved');
  await rich.page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save done (the toast log keeps earlier ones)
  await rich.page.waitForTimeout(800);
  L = await storedLogo(rich.page, B);
  assert.equal(L.mime, 'image/png'); assert.equal(L.count, 1);
  assert.ok(Math.abs(L.w / L.h - 1400 / 600) < 0.05, 'shape kept: ' + L.w + '×' + L.h);
  await J.openTab(rich.page, 'home', '#oot-home-logo');
  await rich.page.evaluate(() => { const t = document.getElementById('app-toast'); if (t) t.style.display = 'none'; });
  await barShot(rich.page, 'wordmark');
  await rich.ctx.close();
});
