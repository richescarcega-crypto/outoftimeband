// Browser story FF1 (FLYER-B-FACE): "The logo may cover someone" speaks up over people, and only over people.
//
// Jordan leads "The Velvet Lanterns" (fictional, made from the sign-up screen), adds the band's logo, books "Harvest
// Night", and tries the flyer with three band photos in turn, dragging the logo across a 5 x 5 grid of the photo's upper
// half (where Fix it applies):
//   - a harbour at dusk (busy lights and boats, no people): the note never shows;
//   - an empty stage with orange, blue and pink spotlights (warm colours, no people): the note never shows;
//   - a concert (the band's faces): the note shows when the logo sits on a face;
//   - a calm harbour with one singer at the mic (the flyer lesson's photo): the note shows over her face.
// Before Dec 23 the check looked only at how busy the photo was, so harbour lights set it off (FLYER-B-FACE).
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the emulator build stands in for staging, and the phone is emulated;
//   - the photo files are handed to the app's own file picker with setInputFiles (the phone's library can't be driven);
//   - a mouse drag stands in for a finger drag;
//   - checks only (no action): the editor's data-face-score mark (detail/skin under the logo) is read to report
//     margins. Nothing is seeded, no sign-in or config is injected, and no app function is called through page.evaluate.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, homeMenuImage } from './journeys.mjs';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
let testEnv, server, browser; const J = journeys(() => server);
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
before(async () => { testEnv = await initTestEnv(); server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port }); browser = await chromium.launch(); configureHarness({ browser, origin: server.origin }); });
after(async () => { await browser?.close(); await server?.close(); await testEnv?.cleanup(); });
const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
async function upload(page, file) { await page.setInputFiles('#oot-media .med-file', path.join(FIX, file)); await page.waitForSelector('#oot-media .med-stage', { state: 'visible' }); await page.click('#oot-media .med-save'); await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 }); }
test('FF1 the logo warning speaks up over faces, not over harbour lights or stage lights', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const jo = await J.phone('FD-j', [], null, CTX), page = jo.page;
  await J.startBand(jo, 'Jordan Vale', 'jordan@example.test', 'The Velvet Lanterns');
  await J.openTab(page, 'home', '#oot-home-photo');
  await homeMenuImage(page, 'logo'); await upload(page, 'round-logo-white-bg.jpg');
  await waitForToast(page, (t) => t.text.startsWith('Band logo saved'), 15000);
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
  const g = plus(6);
  await J.addGig(page, { months: monthsFrom(g), day: g.getDate(), name: 'Harvest Night', venue: 'Copper Kettle Hall', street: '12 Main St', city: 'Springfield', settime: '8:00' });
  let first = true;
  const PEOPLE = { 'flyer-waterfront-mic.jpg': false, 'flyer-empty-stage-lights.jpg': false, 'flyer-stage-crowd-busy.jpg': 5, 'flyer-waterfront-singer.jpg': 1 };   // fewest spots the note must show on (the singer's face is one spot)
  for (const photo of Object.keys(PEOPLE)) {
    await J.openTab(page, 'home', '#oot-home-photo');
    if (first && await page.locator('#oot-home-photo .oot-home-photo-add').count()) await page.click('#oot-home-photo .oot-home-photo-add'); else await homeMenuImage(page, 'home');
    first = false;
    await page.waitForSelector('#oot-media[data-slot="home"]'); await upload(page, photo);
    await waitForToast(page, (t) => t.text.startsWith('Band photo saved'), 15000);
    await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
    await J.openGig(page, { months: monthsFrom(g), day: g.getDate() });
    await page.click('#r366-gig-flyer');
    await page.waitForSelector('#oot-flyer .fly-canvas[data-pieces]', { timeout: 20000 });
    const cv = await page.locator('#oot-flyer .fly-canvas').boundingBox();
    const rows = []; let warned = 0, maxSkin = 0;
    for (const fy of [0.12, 0.2, 0.28, 0.36, 0.44]) { const row = [];
      for (const fx of [0.3, 0.42, 0.5, 0.58, 0.7]) {
        const r = await page.locator('#oot-flyer .fly-piece[data-piece="logo"]').boundingBox();
        const x = r.x + r.width / 2, y = r.y + r.height / 2;
        await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(cv.x + fx * cv.width, cv.y + fy * cv.height, { steps: 8 }); await page.mouse.up();
        await page.waitForTimeout(800);
        const sc = await page.getAttribute('#oot-flyer', 'data-face-score'), w = await page.isVisible('#oot-flyer .fly-face');
        row.push((sc || '-').padStart(6) + (w ? '*' : ' ')); if (w) warned++; if (sc) maxSkin = Math.max(maxSkin, +sc.split('/')[1]);
      } rows.push(fy + ' ' + row.join(' ')); }
    console.log('\n' + photo + '  (detail/skin% under the logo, * = note shown)\n' + rows.join('\n'));
    if (PEOPLE[photo]) assert.ok(warned >= PEOPLE[photo], photo + ': the note shows with the logo on the band\'s faces (' + warned + ' of 25 spots)');
    else assert.equal(warned, 0, photo + ': no people, so no note (most skin tone under the logo: ' + maxSkin + '%)');
    await page.reload(); await page.waitForSelector('#oot-home-photo', { timeout: 30000 });
  }
});
