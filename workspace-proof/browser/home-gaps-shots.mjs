// Before/after pictures for Rich's Home gaps (HOME-GAPS, Dec 8): the logo panel, the twin pills and the band photo at
// Galaxy width (412 × 892 CSS px, 2× pictures), dark and light, with the gaps and image shapes measured.
// Run inside the emulators: npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace
//   "node browser/home-gaps-shots.mjs <out-dir> <prefix>"      → <out-dir>/<prefix>-dark.png, <prefix>-light.png,
//   <prefix>-dark-announcement.png, <prefix>-light-announcement.png (an announcement posted from the Home menu, HOME-PILLS-FILL)
// Shortcuts a customer can't take: accounts are made in the emulator; the band ("OOT Staging Band", fictional events)
// is designated as Out of Time's by an injected band ID (as the staging build does); light mode is set through the
// app's saved preference before load; measurements are read with page.evaluate.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { homeGeometry } from './home-geometry.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const OUT = process.argv[2] || 'home-gaps-shots';
const PREFIX = process.argv[3] || 'after';
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const CTX = { viewport: { width: 412, height: 892 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
fs.mkdirSync(OUT, { recursive: true });
const testEnv = await initTestEnv();
const server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
const browser = await chromium.launch();
configureHarness({ browser, origin: server.origin });
const J = journeys(() => server);
const measures = {};
try {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  for (const mode of ['dark', 'light']) {
    const rich = await J.phone('HG-rich-' + mode, [], null, CTX);
    if (mode === 'light') await rich.ctx.addInitScript(() => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} });
    const page = rich.page;
    await J.startBand(rich, 'Rich', 'rich-' + mode + '@example.test', 'OOT Staging Band');
    await J.openTab(page, 'home', '#oot-home-logo');
    await page.click('#oot-home-logo .oot-logo-add');
    await page.waitForSelector('#oot-media .med-band-id code', { state: 'attached' });
    await page.click('#oot-media .med-support > summary');   // BAND-ID-SUPPORT: Rich opens Support details to read it
    const id = await page.innerText('#oot-media .med-band-id code');
    await page.click('#oot-media .med-close');
    await page.addInitScript((x) => { window.OOT_R968_BAND_IDS = [x]; }, id);
    await page.reload(); await page.waitForSelector('#oot-home-logo');
    await page.click('#oot-home-logo .oot-logo-add');
    await page.click('#oot-media .med-oot-original');
    await page.waitForFunction(() => document.querySelector('#oot-media .med-new-only') && getComputedStyle(document.querySelector('#oot-media .med-new-only')).display !== 'none');
    await page.click('#oot-media .med-save');
    await waitForToast(page, (t) => t.text === 'Band logo saved');
    await page.click('#oot-home-photo .oot-home-photo-add');
    await page.setInputFiles('#oot-media .med-file-any', path.join(FIX, 'group-six-landscape.jpg'));
    await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
    await page.click('#oot-media .med-save');
    await page.waitForSelector('#oot-home-photo img.oot-home-photo-img', { timeout: 20000 });
    const T = new Date(); T.setHours(12, 0, 0, 0); T.setDate(T.getDate() + 3);
    const months = (T.getFullYear() - new Date().getFullYear()) * 12 + T.getMonth() - new Date().getMonth();
    await J.addGig(page, { months, day: T.getDate(), name: 'Harbor Night', venue: 'Fictional Ballroom', loadin: '5:30', settime: '8' });
    await J.addRehearsal(page, { months, day: T.getDate(), title: 'Run-through', loc: 'Garage', start: '1', end: '3' });
    await J.openTab(page, 'home', '#oot-band-logo');
    await page.reload(); await J.homeShows(page, 'OOT Staging Band');
    await page.waitForSelector('#oot-twin .oot-pill-reh[data-state="one"]');
    await page.waitForTimeout(1500);
    await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
    measures[mode] = await homeGeometry(page);
    await page.screenshot({ path: path.join(OUT, PREFIX + '-' + mode + '.png') });
    {
      // An announcement posted from the Home menu (HOME-PILLS-FILL): where it sits on Home, dark and light (request 252).
      // OOT_SHOTS_OLD_ANN_BORDER=1 puts back the border it had before request 252 (an injected style: before pictures only).
      if (process.env.OOT_SHOTS_OLD_ANN_BORDER === '1') await page.addStyleTag({ content: '#announce-card .ann-b-card{border:1px solid rgba(245,197,24,.55) !important}' });
      await page.click('#home-menu-btn');
      await page.locator('button:visible, div[role="menuitem"]:visible', { hasText: 'Announcements' }).first().click();
      await page.click('#oot-ann .ann-composer > summary');
      await page.fill('#oot-ann .ann-new', 'Load-in moves to 5:30 on Saturday. Bring the long XLR cables.');
      await page.click('#oot-ann .ann-post');
      await page.locator('#oot-ann .ann-row', { hasText: 'Load-in moves to 5:30' }).waitFor();
      await page.click('#oot-ann .ann-close');
      await page.waitForSelector('#announce-card .ann-b-card');
      await page.waitForTimeout(1500);
      await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
      measures[mode + '-announcement'] = await homeGeometry(page);
      await page.screenshot({ path: path.join(OUT, PREFIX + '-' + mode + '-announcement.png') });
    }
    await rich.ctx.close();
  }
} finally {
  fs.writeFileSync(path.join(OUT, PREFIX + '-measures.json'), JSON.stringify(measures, null, 1));
  await browser.close(); await server.close(); await testEnv.cleanup();
}
console.log(PREFIX, JSON.stringify(measures));
