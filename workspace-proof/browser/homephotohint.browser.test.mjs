// Browser test HPH (Rich, request 158, Dec 13): the band photo editor says what each fit does, under the preview, and
// adds one tip only when the picked photo's shape is clearly unlike Home's.
//   - Fill the frame: "Drag the picture to choose what shows. The preview has the same shape as Home on this phone."
//   - Show the whole photo: "The whole photo shows. The space around it is a soft, blurred copy of the photo."
//   - Either, when the photo's shape is more than about 15% off the preview's: "Tip: a photo about the shape of this
//     preview fills Home with nothing cut and no blur." A photo close to the preview's shape gets no tip.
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
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const GALAXY = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SHOTS = process.env.OOT_HINT_SHOTS || '';
const FILL = 'Drag the picture to choose what shows. The preview has the same shape as Home on this phone.';
const WHOLE = 'The whole photo shows. The space around it is a soft, blurred copy of the photo.';
const TIP = 'Tip: a photo about the shape of this preview fills Home with nothing cut and no blur.';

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

const shown = async (loc) => (await loc.count()) > 0 && loc.first().isVisible();

test('HPH the band photo hint follows Fill / Show the whole photo, with a shape tip only for a photo unlike Home\'s', { timeout: 180000 }, async () => {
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
    const hint = p.locator('#oot-media .med-drag-hint'), tip = p.locator('#oot-media .med-shape-tip');
    const shot = async (name) => { if (SHOTS) { await p.locator('#oot-media .med-stage').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SHOTS, `${name}-${mode}.png`) }); } };

    // A wide group photo (2:1): Fill, then Show the whole photo; the tip shows in both.
    await p.setInputFiles('#oot-media .med-file', path.join(FIX, 'group-six-landscape.jpg'));
    await p.waitForSelector('#oot-media .med-stage', { state: 'visible' });
    assert.equal((await hint.innerText()).trim(), FILL, 'Fill the frame: the drag hint');
    assert.ok(await shown(tip), 'a 2:1 photo is clearly unlike Home: the tip shows');
    assert.equal((await tip.innerText()).trim(), TIP);
    await shot('fill-wide');
    await p.click('#oot-media .med-fit[data-v="fit"]');
    assert.equal((await hint.innerText()).trim(), WHOLE, 'Show the whole photo: what fills the space');
    assert.ok(await hint.isVisible(), 'the hint stays under the preview in this mode too');
    assert.ok(await shown(tip), 'the tip shows here too');
    await shot('whole-wide');
    await p.click('#oot-media .med-fit[data-v="fill"]');
    assert.equal((await hint.innerText()).trim(), FILL);

    // A photo made at the preview's own shape: no tip, in either mode.
    const box = await p.locator('#oot-media .med-preview').boundingBox();
    const w = 1200, h = Math.round(w * box.height / box.width);
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'oot-hph-')), 'home-shaped.png');
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `color=c=0x2a5d8f:s=${w}x${h}`, '-frames:v', '1', f]);
    await p.setInputFiles('#oot-media .med-file', f);
    await p.waitForFunction(() => { const t = document.querySelector('#oot-media .med-shape-tip'); return !t || getComputedStyle(t).display === 'none'; }, null, { timeout: 10000 });
    assert.equal((await hint.innerText()).trim(), FILL);
    assert.equal(await shown(tip), false, 'a photo of about Home\'s shape: no tip');
    await shot('fill-matched');
    await p.click('#oot-media .med-fit[data-v="fit"]');
    assert.equal((await hint.innerText()).trim(), WHOLE);
    assert.equal(await shown(tip), false, 'still no tip with the whole photo shown');
    await s.ctx.close();
  }
});
