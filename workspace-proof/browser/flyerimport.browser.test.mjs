// Browser story FI1: the three ways to start a flyer, on a narrow Galaxy-sized phone.
//
// Rich leads "Fictional Harbor Five" (fictional, made in the test from the sign-up screen) and books "November Party".
// Make flyer (FLYER-B) shows the poster first; ⋮ → Flyer options holds the three starting points (Change the look · Change
// photo · Use a finished poster) and Size ▾ lists Post 4:5 · Story 9:16 · Print 8½ × 11 with their shapes. He tries a finished poster: an iPhone HEIC
// file is refused with what to do instead; a small screenshot shows its orientation, fits whole by default, can Fill &
// reposition, and warns it will be soft in print; Discard leaves the flyer unchanged. The full-size poster is sharp
// enough for print; Use this image puts it on the flyer as it is (no logo stamp, no lettering over it). Closing before
// Save asks first; Save keeps it, with the confirmation by the header. Editing it to a photo and leaving without
// saving keeps the saved poster. All three formats export at the usual sizes.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; the phone is emulated with Playwright (412×770);
//   - image files are handed to the picker with setInputFiles (a person chooses them in Gallery or Files);
//   - WhatsApp is answered by a local stand-in page (no request leaves the machine); the clipboard is read back to check it;
//   - checks read Firestore with rules disabled (listDocs) to prove what was or wasn't saved — the app never does.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, flyerOption, flyerMadeFor } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Harbor Five';
const CTX = { viewport: { width: 360, height: 760 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const OUT = process.env.OOT_FI_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-fi-'));

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const shot = async (page, name) => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
/** Which starting point the editor uses now (FLYER-B: the ⋮ rows show it pressed; the editor carries it as data-start). */
const startNow = (page) => page.getAttribute('#oot-flyer', 'data-start');
const pressed = (page, sel) => page.$$eval(sel, (bs) => bs.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.getAttribute('data-start') || b.getAttribute('data-format') || b.getAttribute('data-v')));
const pick = async (page, file) => { await page.setInputFiles('#oot-flyer-import .fim-file', path.join(FIX, file)); };

async function openFlyer(page, d) {
  await J.openGig(page, { months: monthsFrom(d), day: d.getDate() });
  await page.click('#r366-gig-flyer');
  await page.waitForSelector('#oot-flyer .fly-canvas, #oot-flyer[data-view="saved"] .fly-saved-img');
  await page.waitForFunction(() => { const c = document.querySelector('#oot-flyer .fly-canvas'); return !c || c.getAttribute('data-design'); }, null, { timeout: 15000 });
}
async function confirmDialog(page) {
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  return { title: flat(await page.innerText('#app-confirm-title')), message: flat(await page.innerText('#app-confirm-message')), ok: flat(await page.innerText('#app-confirm-ok')), cancel: flat(await page.innerText('#app-confirm-cancel')) };
}

test('FI1 flyer starting points: design, photo or a finished poster; fitting, print warning, Use or Discard; the saved version kept until Save; one Format control', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('FI-rich', [], null, CTX);
  const page = rich.page;
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const g = plus(5);
  await J.addGig(page, { months: monthsFrom(g), day: g.getDate(), name: 'November Party', venue: 'The Test Venue', settime: '8:00' });
  await openFlyer(page, g);

  // 1. FLYER-B: the poster first. The three starting points are in ⋮ → Flyer options (Change photo · Change the look ·
  //    Use a finished poster), a status by Save, and one Size ▾ control listing each size with its shape.
  assert.equal(await startNow(page), 'design', 'a new flyer starts from a design made from the gig');
  assert.equal(flat(await page.innerText('#oot-flyer .fly-edit-status')), 'Not saved yet');
  assert.equal(flat(await page.innerText('#oot-flyer .fly-size')), 'Story');
  await page.click('#oot-flyer .fly-more');
  assert.deepEqual(await page.$$eval('.cal-ev-menu[data-for="flyer-editor"] .fly-start .songs-sheet-btn-label', (bs) => bs.map((b) => b.textContent)), ['Change photo', 'Change the look', 'Use a finished poster']);
  assert.deepEqual(await page.$$eval('.cal-ev-menu[data-for="flyer-editor"] .fly-start[aria-pressed="true"]', (bs) => bs.map((b) => b.getAttribute('data-start'))), ['design']);
  await page.click('.cal-ev-menu[data-for="flyer-editor"] .songs-sheet-x');
  await page.click('#oot-flyer .fly-size');
  assert.deepEqual(await page.$$eval('.cal-ev-menu[data-for="flyer-size"] .fly-format .songs-sheet-btn-label', (bs) => bs.map((b) => b.textContent)), ['Post · 4:5', 'Story · 9:16', 'Print · 8½ × 11']);
  assert.deepEqual(await page.$$eval('.cal-ev-menu[data-for="flyer-size"] .fly-format .songs-sheet-btn-sub', (bs) => bs.map((b) => b.textContent.replace(/^.* · /, ''))), ['1080×1350', '1080×1920', '2550×3300']);
  assert.equal(await page.getAttribute('.cal-ev-menu[data-for="flyer-size"] .fly-format[aria-pressed="true"]', 'data-format'), 'phone');
  await page.click('.cal-ev-menu[data-for="flyer-size"] .songs-sheet-x');
  const shape = await page.$eval('#oot-flyer .fly-size .fly-fshape', (s) => s.offsetWidth / s.offsetHeight);
  assert.ok(shape < 0.7, 'the Size button shows the tall Story shape: ' + shape);
  for (const b of await page.$$('#oot-flyer .fly-fbtn, #oot-flyer .fly-photo, #oot-flyer .fly-save')) { const r = await b.boundingBox(); assert.ok(r.height >= 44 && r.width >= 44, 'touch area ≥ 44px'); }
  const sw = await page.evaluate(() => document.documentElement.scrollWidth); assert.ok(sw <= 360, 'nothing wider than the phone');
  await shot(page, 'fi1-a-start');

  // 2. Use a finished poster: the real file types are listed; a HEIC is refused with what to do instead.
  await flyerOption(page, 'fly-opt-finished');
  await page.waitForSelector('#oot-flyer-import[data-kind="finished"]');
  assert.match(flat(await page.innerText('#oot-flyer-import .fim-types')), /JPEG, PNG or WebP, up to 25 MB\. HEIC \(iPhone camera\) and PDF can't be read here/);
  await pick(page, 'phone-photo.heic');
  assert.match(flat(await page.innerText('#oot-flyer-import .fim-error')), /HEIC format/);
  assert.equal(await page.isVisible('#oot-flyer-import .fim-stage'), false, 'nothing to use yet');

  // A small screenshot of the poster: orientation, fit whole by default, Fill & reposition, soft in print, Discard.
  await pick(page, 'portrait-avery.jpg');
  await page.waitForSelector('#oot-flyer-import .fim-stage', { state: 'visible' });
  assert.equal(await page.isVisible('#oot-flyer-import .fim-error'), false);
  assert.equal(flat(await page.innerText('#oot-flyer-import .fim-orient')), 'Portrait poster · 900×1200 · shown as Full-screen story');
  assert.deepEqual(await pressed(page, '#oot-flyer-import .fim-fit'), ['fit']);
  assert.equal(await page.getAttribute('#oot-flyer-import .fim-canvas', 'data-fit'), 'fit');
  await page.click('#oot-flyer-import .fim-format[data-format="print"]');
  assert.match(flat(await page.innerText('#oot-flyer-import .fim-print')), /^⚠ Soft in print: on an 8½ × 11 poster this image prints at about 109 dpi/);
  await page.click('#oot-flyer-import .fim-fit[data-v="fill"]');
  assert.equal(await page.isVisible('#oot-flyer-import .fim-zoom'), true, 'Fill & reposition: zoom and drag');
  assert.equal(await page.getAttribute('#oot-flyer-import .fim-canvas', 'data-fit'), 'fill');
  await shot(page, 'fi1-b-soft-print');
  await page.click('#oot-flyer-import .fim-discard');
  await waitForToast(page, (t) => t.text === 'Image discarded — the flyer is unchanged');
  assert.equal(await startNow(page), 'design', 'Discard: the flyer is as it was');

  // The full-size poster: sharp enough to print; Use this image.
  await flyerOption(page, 'fly-opt-finished');
  await pick(page, 'bravo-ai-artwork.webp');
  await page.waitForSelector('#oot-flyer-import .fim-stage', { state: 'visible' });
  assert.equal(flat(await page.innerText('#oot-flyer-import .fim-orient')), 'Portrait poster · 1600×2400 · shown as ' + 'Full-screen story');
  await page.click('#oot-flyer-import .fim-format[data-format="print"]');
  assert.match(flat(await page.innerText('#oot-flyer-import .fim-print')), /^✓ Sharp enough for print \(about 218 dpi on an 8½ × 11 poster\)\.$/);
  await page.click('#oot-flyer-import .fim-format[data-format="phone"]');
  await shot(page, 'fi1-c-poster-preview');
  await page.click('#oot-flyer-import .fim-use');
  await waitForToast(page, (t) => t.text === 'Poster added to this flyer — Save to keep it');
  await page.waitForFunction(() => document.querySelector('#oot-flyer .fly-canvas[data-design="finished"]'));
  assert.equal(await startNow(page), 'finished');
  assert.equal(await page.getAttribute('#oot-flyer .fly-canvas', 'data-logo'), 'none', 'a finished poster gets no logo stamp or lettering over it');
  await shot(page, 'fi1-d-poster-on-flyer');

  // 3. Closing before Save asks first; Keep editing keeps everything.
  await page.click('#oot-flyer .fly-close');
  assert.deepEqual(await confirmDialog(page), { title: 'Close without saving?', message: 'This flyer isn\'t saved yet. Your choices will be lost.', ok: 'Discard changes', cancel: 'Keep editing' });
  await page.click('#app-confirm-cancel');
  assert.equal(await page.isVisible('#oot-flyer .fly-canvas[data-design="finished"]'), true, 'still editing');
  await page.click('#oot-flyer .fly-save');
  await waitForToast(page, (t) => t.text === 'Flyer saved');
  await page.waitForSelector('#oot-flyer[data-view="saved"] .fly-saved-img');
  assert.equal(flat(await page.innerText('#oot-flyer .fly-status')), '✓ Saved · by Rich · your finished poster Tap Share to send it to the band chat or other apps.');
  const head = await page.$eval('#oot-flyer .fly-head', (h) => h.getBoundingClientRect().bottom);
  const status = await page.$eval('#oot-flyer .fly-status', (h) => h.getBoundingClientRect());
  const art = await page.$eval('#oot-flyer .fly-saved-img', (h) => h.getBoundingClientRect().top);
  assert.ok(status.top >= head - 1 && status.bottom <= art + 1, 'the confirmation sits under the header, not over the art');
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const flyerDoc = async () => Object.entries(await listDocs(testEnv, `bands/${B}/flyers`)).find(([id]) => !id.includes('__v'))[1];
  assert.equal((await flyerDoc()).design, 'finished');
  assert.ok((await flyerDoc()).backgroundAssetId, 'the poster image is kept');

  // All three formats export at the usual sizes from the saved poster (FLYER-SHARE-SHEET: Made for ▾ names places).
  await page.click('#oot-flyer .fly-share');
  await page.waitForSelector('#oot-flyer-share .fsh-preview');
  await page.click('#oot-flyer-share .fsh-madefor');
  assert.deepEqual(await page.$$eval('.cal-ev-menu[data-for="flyer-made-for"] .fsh-dest', (bs) => bs.map((b) => b.innerText.replace(/\s+/g, ' ').trim())), ['Instagram post', 'Facebook post', 'Instagram or Facebook story', 'Text or WhatsApp', 'Paper flyer to print 8½ × 11']);
  await page.click('.cal-ev-menu[data-for="flyer-made-for"] .songs-sheet-x');
  const dims = {};
  for (const f of ['feed', 'phone', 'print']) dims[f] = await flyerMadeFor(page, f);
  assert.deepEqual(dims, { feed: '1080×1350', phone: '1080×1920', print: '2550×3300' });

  // Sharing: edit the caption, copy it; Other apps (this browser can't hand files over) offers WhatsApp, which gets the
  // caption with the image saved to attach; Print it opens (Paper flyer chosen).
  const capOpen = page.locator('#oot-flyer-share .fsh-caption-open');
  assert.match(flat(await capOpen.innerText()), /^Caption Fictional Harbor Five at The Test Venue/);
  await capOpen.click();
  const cap = await page.inputValue('#oot-flyer-caption .fsh-caption-text');
  assert.match(cap, /^Fictional Harbor Five at The Test Venue/);
  await page.fill('#oot-flyer-caption .fsh-caption-text', cap + '\nNo cover before 9');
  await page.click('#oot-flyer-caption .fsh-caption');
  await waitForToast(page, (t) => t.text === 'Caption copied: paste it with the image');
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), cap + '\nNo cover before 9', 'the edited caption is what is copied');
  await page.click('#oot-flyer-caption .fsh-caption-done');
  await page.waitForSelector('#oot-flyer-caption', { state: 'detached' });
  await flyerMadeFor(page, 'text');
  await rich.ctx.route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>WhatsApp (stand-in)</title>' }));
  await page.click('#oot-flyer-share .fsh-apps');
  await page.waitForSelector('.cal-ev-menu[data-for="flyer-send-message"] .fsh-wa');
  const [dl, pop] = await Promise.all([page.waitForEvent('download'), rich.ctx.waitForEvent('page'), page.click('.cal-ev-menu[data-for="flyer-send-message"] .fsh-wa')]);
  assert.match(dl.suggestedFilename(), /^Fictional-Harbor-Five-The-Test-Venue-.*-phone\.jpg$/);
  assert.equal(decodeURIComponent(pop.url().replace(/^https:\/\/wa\.me\/\?text=/, '')), cap + '\nNo cover before 9');
  await pop.close();
  await waitForToast(page, (t) => /^WhatsApp opened with the caption\. The image is saved to your phone/.test(t.text));
  assert.ok(await page.locator('#oot-flyer-share .fsh-print').isHidden(), 'Print it shows only for a paper flyer');
  await flyerMadeFor(page, 'paper');
  await page.click('#oot-flyer-share .fsh-print');
  await waitForToast(page, (t) => /^Print opened|print file was saved/.test(t.text), 15000);
  await shot(page, 'fi1-e-share');
  await page.click('#oot-flyer-share .fsh-close');

  // 4. Edit → Use a photo, then leave without saving: asked first; the saved poster stays.
  await page.click('#oot-flyer .oot-pop-kebab');
  await page.locator('.fly-edit').click();
  await page.waitForSelector('#oot-flyer[data-view="edit"] .fly-canvas[data-design="finished"]');
  assert.equal(flat(await page.innerText('#oot-flyer .fly-edit-status')), 'Editing version 1');
  await page.click('#oot-flyer .fly-photo');
  await page.waitForSelector('#oot-flyer-import[data-kind="photo"]');
  await pick(page, 'group-six-landscape.jpg');
  await page.waitForSelector('#oot-flyer-import .fim-stage', { state: 'visible' });
  assert.equal(flat(await page.innerText('#oot-flyer-import .fim-orient')), 'Landscape photo · 3000×1500 · shown as Full-screen story');
  assert.match(flat(await page.innerText('#oot-flyer-import .fim-hint')), /Everyone stays in/);
  await page.click('#oot-flyer-import .fim-use');
  await waitForToast(page, (t) => t.text === 'Photo added to this flyer — Save to keep it');
  await page.waitForFunction(() => document.querySelector('#oot-flyer .fly-canvas[data-design="band-photo"]'));
  assert.equal(flat(await page.innerText('#oot-flyer .fly-edit-status')), 'Unsaved changes');
  assert.equal(flat(await page.innerText('#oot-flyer .fly-hint')), 'Version 1 stays until you save');
  await page.click('#oot-flyer .fly-close');
  assert.deepEqual(await confirmDialog(page), { title: 'Discard your changes?', message: 'The saved flyer (version 1) stays exactly as it is. Your changes since then will be lost.', ok: 'Discard changes', cancel: 'Keep editing' });
  await page.click('#app-confirm-ok');
  await page.waitForSelector('#oot-flyer', { state: 'detached' });
  assert.equal((await flyerDoc()).design, 'finished', 'nothing saved');
  assert.equal((await flyerDoc()).version, 1);
  await J.closeOverlays(page);
  await openFlyer(page, g);
  assert.equal(flat(await page.innerText('#oot-flyer .fly-status')), '✓ Saved · by Rich · your finished poster Tap Share to send it to the band chat or other apps.', 'the saved poster is what opens');
  assert.deepEqual(errors, []);
  await rich.ctx.close();
});
