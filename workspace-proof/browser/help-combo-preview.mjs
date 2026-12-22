// HELP-COMBINATION preview (request 402): the new Help top (paths, Up next, the shelf), a group with Show me strips,
// and a musician who leads another band, in dark and light at 390×844.
// Shortcuts a customer can't take: light mode is switched with the app's own toggle function through page.evaluate;
// the second band's membership comes from the app's own Create band flow (no seeding).
// Run: npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace "node browser/help-combo-preview.mjs <outdir>"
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
const pat = await J.phone('COMBO-pat', [], null, CTX);
await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
const sam = await J.phone('COMBO-sam', [], null, CTX);
await J.join(sam, await J.inviteLink(pat.page), 'Sam Okafor', 'sam@example.test', 'Harbor Street Band');
async function openHelp(page) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await page.waitForSelector('#oot-help .hlp-path .hlp-seg');
  await page.waitForTimeout(600);
}
for (const [who, s] of [['leader', pat], ['musician', sam]]) {
  const page = s.page;
  for (const mode of ['dark', 'light']) {
    if (mode === 'light') await page.evaluate(() => { if (isDarkMode) toggleDarkMode(); });
    else await page.evaluate(() => { if (typeof isDarkMode !== 'undefined' && !isDarkMode) toggleDarkMode(); });
    await openHelp(page);
    if ((await page.getAttribute('#hlp-t-start', 'aria-expanded')) === 'true') await page.click('#hlp-t-start');
    await page.screenshot({ path: path.join(OUT, `${who}-top-${mode}.png`) });
    await page.click('#hlp-t-gigs');
    await page.locator('#hlp-p-gigs').scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT, `${who}-gigs-${mode}.png`) });
    await page.click('#hlp-t-night'); await page.locator('#hlp-p-night').scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT, `${who}-night-${mode}.png`) });
    await page.click('#oot-help .hlp-close');
    await page.evaluate(() => { try { sessionStorage.removeItem('oot_help_place'); } catch (e) {} });
  }
}
await browser.close(); await server.close(); await testEnv.cleanup();
console.log('done');
