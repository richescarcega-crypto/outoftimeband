// Help previews (VID-5): phone screenshots of Home ⋮ → Help & tutorials as it first opens and with Songs & setlists
// expanded, in dark and light mode, plus the contrast of each label and what a screen reader is told.
// Shortcuts a customer can't take: window.OOT_HELP_SHOW_PLANNED (page.evaluate) lists the planned lessons too;
// light mode is switched with the app's own toggle function through page.evaluate; contrast is read from computed styles.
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
function lum(c) { const m = c.match(/[\d.]+/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); }
async function contrast() {
  const rows = await page.$$eval('#oot-help .hlp-card :is(b,small,.hlp-ttl,.hlp-n,.hlp-chev,.hlp-jump,.hlp-head,.hlp-k,.hlp-soon,.hlp-next>span)', (els) => els.filter((e) => e.offsetParent && e.textContent.trim()).map((e) => {
    let bg = 'rgba(0,0,0,0)', n = e;
    while (n && /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) { bg = getComputedStyle(n).backgroundColor; n = n.parentElement; }
    return { text: e.textContent.trim().slice(0, 40), fg: getComputedStyle(e).color, bg, px: parseFloat(getComputedStyle(e).fontSize) };
  }));
  return rows.map((r) => { const a = lum(r.fg), b = lum(r.bg); return { ...r, ratio: +(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2)) }; });
}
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
  report[mode + '-first'] = { contrast: await contrast(), announce: await announce() };
  await page.click('#hlp-t-songs');
  await page.waitForSelector('#hlp-p-songs:not([hidden])');
  await page.waitForTimeout(400);
  await page.locator('#hlp-t-songs').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(OUT, `help-songs-${mode}.png`) });
  const ax = await page.locator('#oot-help .hlp-card').ariaSnapshot();
  report[mode + '-songs'] = { contrast: await contrast(), announce: await announce(), aria: ax };
  await page.click('#oot-help .hlp-close');
  await page.waitForSelector('#oot-help', { state: 'detached' });
  await page.evaluate(() => { try { sessionStorage.removeItem('oot_help_place'); } catch (e) {} });
}
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
await browser.close(); await server.close(); await testEnv.cleanup();
console.log('done');
