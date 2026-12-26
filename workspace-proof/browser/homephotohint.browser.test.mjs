// Browser test HPH (Rich, request 158, Dec 13; reworked for MEDIA-SHEET-SIMPLE / PHOTO-ZOOM-FROM-WHOLE, Dec 26): the
// band photo sheet's one chip under the preview says what to do next.
//   - The whole photo (the smallest zoom, the space around it a soft blurred copy): "Slide Zoom to fill".
//   - Zoomed in: "Drag to move", and a "Whole photo" chip takes it back in one tap.
//   - A photo of about Home's shape fills the frame from the start: "Slide Zoom for a close-up" (nothing to fill or move).
// (The old Fill / Show the whole photo buttons and the shape tip are gone: the photo always starts whole.)
// Light and dark screenshots of each state go to OOT_HINT_SHOTS when it is set (pictures for Rich).
//
// Shortcuts a bandleader can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; the band is started through the app's screens;
//   - each picture is handed to the picker with setInputFiles; the "close to Home's shape" picture is made by the test
//     (ffmpeg, a plain colour) at the preview's own shape, read from the preview's size on screen;
//   - light mode for the screenshots is preset in localStorage (darkMode=0, as the app's own toggle leaves it).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, mediaPick } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const GALAXY = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SHOTS = process.env.OOT_HINT_SHOTS || '';
const SLIDE = 'Slide Zoom to fill';
const DRAG = 'Drag to move';
const CLOSE = 'Slide Zoom for a close-up';   // a photo already the frame's shape: nothing to fill or move yet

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
});


test('HPH the band photo hint follows Zoom: "Slide Zoom to fill" at the whole photo, "Drag to move" once zoomed in; a photo of Home\'s shape fills at once (PHOTO-ZOOM-FROM-WHOLE)', { timeout: 180000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  for (const mode of ['dark', 'light']) {
    const s = await J.phone('HPH-' + mode, [], mode === 'light' ? "try{localStorage.setItem('darkMode','0')}catch(e){}" : null, GALAXY);
    const p = s.page;
    await J.startBand(s, 'Robin Vale', `robin-${mode}@example.test`, 'The Lantern Club');
    if (SHOTS) await p.waitForTimeout(6500);   // pictures only: the welcome note has gone, so it doesn't cover the hint
    const add = p.locator('#oot-home-photo .oot-home-photo-add');
    await add.waitFor({ state: 'visible', timeout: 20000 });
    await add.click();
    await p.waitForSelector('#oot-media[data-slot="home"]');
    const hint = p.locator('#oot-media .med2-hint'), whole = p.locator('#oot-media .med2-whole');
    const shot = async (name) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${name}-${mode}.png`) }); };

    // A wide group photo (2:1): it opens whole, with the soft blurred fill; Zoom fills, then crops.
    await mediaPick(p, path.join(FIX, 'group-six-landscape.jpg'));
    assert.equal((await hint.innerText()).trim(), SLIDE, 'the whole photo: slide Zoom to fill');
    assert.equal(await whole.isVisible(), false, 'no Whole photo chip at the whole photo');
    await shot('whole-wide');
    await p.fill('#oot-media .med-zoom', '600');
    assert.equal((await hint.innerText()).trim(), DRAG, 'zoomed in: drag to move');
    assert.equal(await whole.isVisible(), true, 'the Whole photo chip takes it back');
    await shot('zoomed-wide');
    await whole.click();
    assert.equal(await p.inputValue('#oot-media .med-zoom'), '0');
    assert.equal((await hint.innerText()).trim(), SLIDE);

    // A photo made at the preview's own shape: it fills the frame from the start, so there's nothing to slide for.
    const box = await p.locator('#oot-media .med-preview').boundingBox();
    const w = 1200, h = Math.round(w * box.height / box.width);
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'oot-hph-')), 'home-shaped.png');
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `color=c=0x2a5d8f:s=${w}x${h}`, '-frames:v', '1', f]);
    await mediaPick(p, f);
    await p.waitForFunction((t) => document.querySelector('#oot-media .med2-hint').textContent.trim() === t, CLOSE, { timeout: 10000 });
    assert.equal(await whole.isVisible(), false);
    await shot('fill-matched');
    await s.ctx.close();
  }
});
