// Help previews (VID-5): phone screenshots of Home ⋮ → Help & tutorials as it first opens and with Songs & setlists
// expanded, in dark and light mode, plus what a screen reader is told (aria-expanded and the accessibility tree).
// Contrast is worked out from the stylesheet colours (a computed-style walk misreads translucent and gradient cards).
// Shortcuts a customer can't take: window.OOT_HELP_SHOW_PLANNED (page.evaluate) lists the planned lessons too;
// light mode is switched with the app's own toggle function through page.evaluate;
// Run: npx firebase emulators:exec --config <cfg> --only firestore,auth --project demo-oot-workspace "node browser/help-preview.mjs <outdir>"
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const OUT = process.argv[2]; fs.mkdirSync(OUT, { recursive: true });
const testEnv = await initTestEnv();
const server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
const browser = await chromium.launch();
configureHarness({ browser, origin: server.origin });
const J = journeys(() => server);
await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const s = await J.phone('HELPPREV', [], null, CTX);
const page = s.page;
await J.startBand(s, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
await page.evaluate(() => { window.OOT_HELP_SHOW_PLANNED = true; });
const report = {};
async function announce() {
  return page.$$eval('#oot-help .hlp-tbtn', (bs) => bs.map((b) => b.querySelector('.hlp-ttl').textContent + ': button, ' + (b.getAttribute('aria-expanded') === 'true' ? 'expanded' : 'collapsed')));
}
for (const mode of ['dark', 'light']) {
  if (mode === 'light') await page.evaluate(() => { if (isDarkMode) toggleDarkMode(); });
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await page.waitForSelector('#oot-help .hlp-topic');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, `help-first-${mode}.png`) });
  report[mode + '-first'] = { announce: await announce() };
  await page.click('#hlp-t-songs');
  await page.waitForSelector('#hlp-p-songs:not([hidden])');
  await page.waitForTimeout(400);
  await page.locator('#hlp-t-songs').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(OUT, `help-songs-${mode}.png`) });
  const ax = await page.locator('#oot-help .hlp-card').ariaSnapshot();
  report[mode + '-songs'] = { announce: await announce(), aria: ax };
  await page.click('#oot-help .hlp-close');
  await page.waitForSelector('#oot-help', { state: 'detached' });
  await page.evaluate(() => { try { sessionStorage.removeItem('oot_help_place'); } catch (e) {} });
}
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
await browser.close(); await server.close(); await testEnv.cleanup();
console.log('done');
