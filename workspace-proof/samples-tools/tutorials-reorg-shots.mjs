// TUTORIALS-REORG pictures: Help & tutorials at phone size (390×844), dark and light, the first time (overview hero,
// Start here open) and after the overview is watched; plus a musician's view. Run from any checkout (before/after).
// Shortcuts a customer can't take: the account and band come from the app's own sign-up in the emulator (nothing
// seeded); light mode is switched with the app's own toggle through page.evaluate; "watched" is set by writing the
// phone's watched list (localStorage) through page.evaluate instead of watching 8 minutes.
// Run: npx firebase emulators:exec --config <cfg> --only firestore,auth --project demo-oot-workspace "node samples-tools/tutorials-reorg-shots.mjs <outdir> <prefix>"
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { startTestAppServer } from '../browser/test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from '../browser/emulator-helpers.mjs';
import { configureHarness } from '../browser/app-page.mjs';
import { journeys } from '../browser/journeys.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const OUT = process.argv[2], PRE = process.argv[3] || 'after'; fs.mkdirSync(OUT, { recursive: true });
const testEnv = await initTestEnv();
const server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
const browser = await chromium.launch();
configureHarness({ browser, origin: server.origin });
const J = journeys(() => server);
await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const pat = await J.phone('REORG-pat', [], null, CTX);
await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
const page = pat.page;
const theme = async (mode) => page.evaluate((m) => { if ((m === 'light') === !!isDarkMode) toggleDarkMode(); }, mode);
async function openHelp() {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await page.waitForSelector('#oot-help .hlp-overview');
  await page.waitForTimeout(700);
}
const close = async () => { await page.click('#oot-help .hlp-close'); await page.waitForSelector('#oot-help', { state: 'detached' }); };
for (const mode of ['dark', 'light']) {
  await theme(mode);
  await page.evaluate(() => { localStorage.removeItem('oot_help_seen'); localStorage.removeItem('oot_help_watched'); sessionStorage.removeItem('oot_help_place'); });
  await openHelp();
  await page.screenshot({ path: path.join(OUT, `${PRE}-1-first-${mode}.png`) });
  await page.locator('#oot-help .hlp-card').evaluate((c) => { c.scrollTop = c.scrollHeight; });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, `${PRE}-3-bottom-${mode}.png`) });
  await close();
  await page.evaluate(() => localStorage.setItem('oot_help_watched', JSON.stringify({ overview: Date.now() })));   // SHORTCUT
  await openHelp();
  if ((await page.getAttribute('#hlp-t-start', 'aria-expanded')) !== 'true') await page.click('#hlp-t-start');
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, `${PRE}-2-watched-${mode}.png`) });
  await close();
}
await browser.close(); await server.close(); await testEnv.cleanup();
console.log('shots in', OUT);
