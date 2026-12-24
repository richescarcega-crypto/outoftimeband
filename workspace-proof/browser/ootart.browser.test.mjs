// Browser test: Out of Time's own poster art (Flyer 05) in the flyer editor — the band's first working example.
// A bandleader opens November Party, chooses Flyer 05 under Photo, edits the public details, previews Story, Feed and
// Letter, closes without saving (the saved flyer stays), then saves, closes and reopens; Share offers each format at
// its full size and Post to social has Download image and Copy caption. Another band is never offered the art.
// Galaxy width (412 × 770), local emulators, fictional bands and venue; everything else through the screens.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright;
//   - the band is designated as Out of Time's by ID the way the staging and production builds do
//     (window.OOT_R968_BAND_IDS, set here with addInitScript);
//   - `page.evaluate` reads the editor's last layout (_ootFly.lastLayout) to check the text sits in the art's panel;
//   - PHOTOS-PRIVATE: the band's poster art is in its private images, copied in by band-images-private.mjs (run here
//     against the local emulator, as the bandleader runs it on his PC) from FICTIONAL stand-ins, never the real art.
//
// Screenshots: OOT_WRITE_OOTART_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/ootart/.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { standInImagesDir, isPrivateBandImage } from '../migration/band-images.mjs';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, flyerPanel, flyerDone, flyerSize } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_OOTART_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'ootart') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-ootart-'));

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

const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name) => { await hideToast(page); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const canvasShot = (page, name) => page.locator('#oot-flyer .fly-canvas').screenshot({ path: path.join(OUT, name + '.png') });

/** Calendar → the gig → Gig details → Flyer (Make, View or Update). */
async function openFlyer(page, months, day) {
  await J.openGig(page, { months, day });
  await page.waitForSelector('#gig-detail-modal.on #r366-gig-flyer');
  await page.click('#r366-gig-flyer');
  await page.waitForSelector('#oot-flyer .fly-canvas[data-design], #oot-flyer[data-view="saved"] .fly-saved-img');
  await page.waitForTimeout(600);
}
async function closeFlyerAndGig(page) {
  await page.click('#oot-flyer .fly-close');
  // Edits ask first ("Discard your changes? The saved flyer … stays exactly as it is.").
  if (await page.locator('#app-confirm-ok', { hasText: 'DISCARD CHANGES' }).isVisible().catch(() => false)) {
    assert.match(await page.innerText('#app-confirm-message'), /stays exactly as it is/);
    await page.click('#app-confirm-ok');
  }
  await page.waitForSelector('#oot-flyer', { state: 'detached' });
  await J.closeOverlays(page);
}
async function editSaved(page) {
  await page.getByRole('button', { name: 'Flyer options' }).click();
  await page.click('.cal-ev-menu[data-for="saved-flyer"] .fly-edit');
  await page.waitForSelector('#oot-flyer .fly-canvas[data-design]');
  await page.waitForTimeout(600);
}
async function pickFlyer05(page) {
  await flyerPanel(page, 'photo');
  await page.waitForSelector('#oot-flyer-panel .fly-art[data-art="oot-05"]');
  assert.match(await page.innerText('#oot-flyer-panel'), /Out of Time poster art/);
  // Its thumbnail is the band's private copy (a data: image), not a public file.
  await page.waitForFunction(() => /url\("?data:image/.test(getComputedStyle(document.querySelector('#oot-flyer-panel .fly-art[data-art="oot-05"] .med-thumb')).backgroundImage), null, { timeout: 20000 });
  await page.click('#oot-flyer-panel .fly-art[data-art="oot-05"]');
  await page.waitForSelector('#oot-flyer-panel .fly-art[data-art="oot-05"][aria-pressed="true"]');
  assert.equal(await page.locator('#oot-flyer-panel .fly-zoom').count(), 0, 'no photo framing for poster art');
  await flyerDone(page);
  await page.waitForFunction(() => document.querySelector('#oot-flyer .fly-canvas').getAttribute('data-design') === 'band-photo');
  await page.waitForTimeout(500);
}
/** The editor's layout: on poster art, and every line inside the art's panel (Story: off the gold divider). */
const posterLayout = (page) => page.evaluate(() => {
  const L = _ootFly.lastLayout;
  return { poster: L.poster, H: L.H, warnings: L.warnings, panelBox: L.panelBox, items: L.items.map((i) => ({ key: i.key, top: i.y, bottom: i.y + i.lines.length * i.lineH, text: i.lines.join(' ') })) };
});
async function format(page, f) {
  await flyerSize(page, f);
  await page.waitForFunction((x) => document.querySelector('#oot-flyer .fly-canvas').getAttribute('data-format') === x, f);
  await page.waitForTimeout(700);
  assert.equal((await page.innerText('#oot-flyer .fly-warn')).trim(), '', f + ': nothing missing, nothing shortened');
}

test('OA1 Out of Time\'s Flyer 05 in the editor: choose it for November Party, edit the details, preview Story · Feed · Letter, close without saving (the saved flyer stays), save, reopen, share at full size; another band never sees it', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('OA1-rich', [], null, CTX);
  const page = rich.page;
  const asked = [];
  const watch = (p) => p.on('request', (r) => { const f = new URL(r.url()).pathname; if (isPrivateBandImage(f)) asked.push(f); });
  watch(page);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'OOT Staging Band');
  // The band's ID, as a bandleader finds it (Home logo → the band ID line); then designate it as the builds do.
  await J.openTab(page, 'home', '#oot-home-logo');
  await page.click('#oot-home-logo .oot-logo-add');
  await page.waitForSelector('#oot-media .med-band-id code', { state: 'attached' });
  await page.click('#oot-media .med-support > summary');   // BAND-ID-SUPPORT: Rich opens Support details to read it
  const bandId = await page.innerText('#oot-media .med-band-id code');
  await page.click('#oot-media .med-close');

  // Next month's 7th: November Party at a fictional venue.
  await J.addGig(page, { months: 1, day: 7, name: 'November Party', venue: 'The Test Venue', street: '418 Marigold Street', city: 'Fairview, CA', settime: '8:00' });

  // Before the band is designated: no poster art is offered (any band's view).
  await openFlyer(page, 1, 7);
  await flyerPanel(page, 'photo');
  assert.equal(await page.locator('#oot-flyer-panel .fly-art').count(), 0, 'a band that isn\'t Out of Time is never offered its art');
  await flyerDone(page);
  // A first flyer, saved as it opens (this is the flyer that must stay until Save).
  await page.click('#oot-flyer .fly-save');
  await waitForToast(page, (t) => t.text === 'Flyer saved');
  await page.waitForSelector('#oot-flyer[data-view="saved"] .fly-saved-img');
  const firstExport = await page.getAttribute('#oot-flyer .fly-saved-img', 'src');
  await closeFlyerAndGig(page);

  await page.addInitScript((x) => { window.OOT_R968_BAND_IDS = [x]; }, bandId);
  await page.reload(); await J.homeShows(page, 'OOT Staging Band');
  // Designated, but the poster art isn't in the band's private images yet: nothing offered.
  await openFlyer(page, 1, 7);
  await editSaved(page);
  await flyerPanel(page, 'photo');
  assert.equal(await page.locator('#oot-flyer-panel .fly-art').count(), 0, 'no poster art until the band has it privately');
  await flyerDone(page);
  await closeFlyerAndGig(page);
  // The bandleader copies the poster art into the band's private images (PHOTOS-PRIVATE; fictional stand-ins here).
  const IMAGES = standInImagesDir();
  const env = { ...process.env }; delete env.GOOGLE_APPLICATION_CREDENTIALS;
  const tool = (args) => spawnSync(process.execPath, [path.join(REPO_ROOT, 'workspace-proof', 'migration', 'band-images-private.mjs'), ...args, '--project', PROJECT_ID, '--band', bandId, '--images-dir', IMAGES], { env, encoding: 'utf8', timeout: 600000 });
  const dry = tool(['dry-run']); assert.equal(dry.status, 0, dry.stdout + dry.stderr);
  const fp = (/PLAN FINGERPRINT ([0-9a-f]{16})/.exec(dry.stdout) || [])[1];
  const ap = tool(['apply', '--plan', fp, '--undo', path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'oot-oa1-')), 'undo.json')]);
  assert.equal(ap.status, 0, ap.stdout + ap.stderr);
  await page.reload(); await J.homeShows(page, 'OOT Staging Band');

  // ── Choose Flyer 05, edit the public details, preview the three formats ──
  await openFlyer(page, 1, 7);
  await editSaved(page);
  await pickFlyer05(page);
  await flyerPanel(page, 'details');
  await page.fill('#oot-flyer-panel .fly-text[data-key="message"]', 'The November Party');
  await page.fill('#oot-flyer-panel .fly-extra[data-key="doors"]', '7 PM');
  await page.fill('#oot-flyer-panel .fly-extra[data-key="cover"]', '$10 cover');
  await flyerDone(page);
  await format(page, 'phone');
  let L = await posterLayout(page);
  assert.equal(L.poster, true, 'Band spotlight on the poster art');
  assert.deepEqual(L.warnings, []);
  const rule = Math.round(L.H * 0.826);
  for (const it of L.items) {
    assert.ok(it.top >= L.H * 0.705 - 1, `Story: ${it.key} in the art's panel`);
    assert.ok(it.bottom <= rule || it.top >= rule, `Story: ${it.key} off the gold divider`);
  }
  assert.ok(L.items.some((i) => i.key === 'message' && i.text === 'The November Party'));
  assert.ok(L.items.some((i) => i.key === 'details' && /Doors 7 PM/.test(i.text)));
  assert.ok(!L.items.some((i) => i.key === 'band'), 'the band name is in the art, not repeated');
  await canvasShot(page, 'oa1-a-story-preview');
  for (const f of ['feed', 'print']) {
    await format(page, f);
    L = await posterLayout(page);
    assert.equal(L.poster, true); assert.deepEqual(L.warnings, []);
    assert.ok(L.panelBox, f + ': a details panel under the square art');
    for (const it of L.items) assert.ok(it.top >= L.panelBox.y, `${f}: ${it.key} in the panel`);
    await canvasShot(page, 'oa1-b-' + f + '-preview');
  }
  await format(page, 'phone');
  await shot(page, 'oa1-c-editor');

  // ── Close without saving: the saved flyer is unchanged ──
  await closeFlyerAndGig(page);
  await openFlyer(page, 1, 7);
  assert.equal(await page.getAttribute('#oot-flyer .fly-saved-img', 'src'), firstExport, 'the saved flyer stays until Save');
  await closeFlyerAndGig(page);

  // ── Choose it again and Save; close; reopen ──
  await openFlyer(page, 1, 7);
  await editSaved(page);
  await pickFlyer05(page);
  await flyerPanel(page, 'details');
  await page.fill('#oot-flyer-panel .fly-text[data-key="message"]', 'The November Party');
  await flyerDone(page);
  await page.click('#oot-flyer .fly-save');
  await waitForToast(page, (t) => t.text.startsWith('New flyer version saved'));
  await page.waitForSelector('#oot-flyer[data-view="saved"] .fly-saved-img');
  const saved = await page.getAttribute('#oot-flyer .fly-saved-img', 'src');
  assert.notEqual(saved, firstExport);
  await closeFlyerAndGig(page);
  await page.reload(); await J.homeShows(page, 'OOT Staging Band');
  await openFlyer(page, 1, 7);
  assert.equal(await page.getAttribute('#oot-flyer .fly-saved-img', 'src'), saved, 'reopened after a reload: the saved Flyer 05 poster');
  await shot(page, 'oa1-d-saved');

  // ── Share: each format at its full size; Post to social has Download image and Copy caption ──
  await page.click('#oot-flyer .fly-share');
  await page.waitForSelector('#oot-flyer-share .fsh-preview');
  for (const [f, dims] of [['phone', '1080×1920'], ['feed', '1080×1350'], ['print', '2550×3300']]) {
    await page.click(`#oot-flyer-share .fsh-format[data-format="${f}"]`);
    await page.waitForFunction((d) => (document.querySelector('#oot-flyer-share .fsh-dims') || {}).textContent && document.querySelector('#oot-flyer-share .fsh-dims').textContent.includes(d), dims, { timeout: 20000 });
  }
  await page.click('#oot-flyer-share .fsh-format[data-format="feed"]');
  const dl = page.waitForEvent('download');
  await page.click('#oot-flyer-share .fsh-download');
  const file = await dl;
  assert.match(file.suggestedFilename(), /feed/i, 'the Feed image downloads');
  await shot(page, 'oa1-e-share');
  await page.click('#oot-flyer-share .fly-social');
  await page.waitForSelector('.soc-dl');
  assert.ok(await page.isVisible('.soc-copy'), 'Copy caption');
  assert.match(await page.innerText('body'), /The Test Venue/);
  await shot(page, 'oa1-f-post-to-social');

  // ── Another band (a second leader): the art is never offered ──
  const other = await J.phone('OA1-other', [], null, CTX);
  watch(other.page);
  // The same build as Out of Time's phones: Out of Time's band ID is designated for every visitor, not this band's.
  await other.page.addInitScript((x) => { window.OOT_R968_BAND_IDS = [x]; }, bandId);
  await J.startBand(other, 'Dana', 'dana@example.test', 'Night Owls');
  await J.addGig(other.page, { months: 1, day: 7, name: 'Owl Night', venue: 'The Test Venue' });
  await openFlyer(other.page, 1, 7);
  await flyerPanel(other.page, 'photo');
  assert.equal(await other.page.locator('#oot-flyer-panel .fly-art').count(), 0, 'Night Owls: no Out of Time art');
  // PHOTOS-PRIVATE: Dana can't read Out of Time's poster art either (named shortcut: the app's database handle).
  const denied = await other.page.evaluate(async (b) => { try { await db.doc('bands/' + b + '/media/r968-poster-05-story').get(); return 'read'; } catch (e) { return e.code; } }, bandId);
  assert.equal(denied, 'permission-denied');
  // Nobody's phone asked the site for poster art files: it comes only from the band's private images.
  assert.deepEqual(asked, [], 'no request for a public poster file');
});
