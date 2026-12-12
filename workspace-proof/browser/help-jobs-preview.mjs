// HELP-JOBS preview: Help & tutorials today (by tab) next to the proposed layout (by task), dark and light, as it first
// opens, with one group open, and with Open all. Phone size 390×844.
// Shortcuts a customer can't take: window.OOT_HELP_LAYOUT = 'jobs' (page.evaluate) turns on the proposed layout,
// which is off in the app; light mode is switched with the app's own toggle function through page.evaluate;
// sessionStorage is cleared through page.evaluate between shots.
// Run: npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace "node browser/help-jobs-preview.mjs <outdir>"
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
const s = await J.phone('HELPJOBS', [], null, CTX);
const page = s.page;
await J.startBand(s, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
async function openHelp() {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await page.waitForSelector('#oot-help .hlp-topic');
  await page.waitForTimeout(400);
}
async function closeHelp() {
  await page.click('#oot-help .hlp-close');
  await page.waitForSelector('#oot-help', { state: 'detached' });
  await page.evaluate(() => { try { sessionStorage.removeItem('oot_help_place'); } catch (e) {} });
}
const shot = (n) => page.screenshot({ path: path.join(OUT, n + '.png') });
for (const mode of ['dark', 'light']) {
  if (mode === 'light') await page.evaluate(() => { if (isDarkMode) toggleDarkMode(); });
  for (const layout of ['today', 'jobs']) {
    await page.evaluate((l) => { window.OOT_HELP_LAYOUT = l === 'jobs' ? 'jobs' : undefined; }, layout);
    await openHelp();
    // Closed: as a returning member sees it.
    const startOpen = await page.getAttribute('#hlp-t-start', 'aria-expanded');
    if (startOpen === 'true') await page.click('#hlp-t-start');
    await page.waitForTimeout(300);
    await shot(`${layout}-closed-${mode}`);
    const grp = layout === 'jobs' ? 'gigs' : 'cal';
    await page.click('#hlp-t-' + grp);
    await page.waitForSelector(`#hlp-p-${grp}:not([hidden])`);
    await page.waitForTimeout(700);
    await shot(`${layout}-one-open-${mode}`);
    if (layout === 'jobs') {
      await page.evaluate(() => { document.querySelector('#oot-help .hlp-card').scrollTop = 0; });
      await page.click('#oot-help .hlp-all');
      await page.waitForTimeout(300);
      await shot(`jobs-all-open-${mode}`);
      if ((await page.textContent('#oot-help .hlp-all')) !== 'Close all') throw new Error('Open all did not flip to Close all');
    }
    await closeHelp();
  }
}
await browser.close(); await server.close(); await testEnv.cleanup();
console.log('done');
