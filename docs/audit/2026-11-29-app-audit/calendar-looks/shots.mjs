// Calendar "looks" mockups (Rich, Dec 9: "make this calendar pop"). Builds a fictional band through the app's own
// screens, books one gig/rehearsal/personal/unavailable day in the current month (Christmas brings the holiday flag),
// then screenshots Calendar → Month at 412 px, deviceScaleFactor 2, dark and light: the current look ("before") and
// each concept CSS in this folder, plus a contrast reading of every label in the month panel.
// Run inside the emulators, from workspace-proof:
//   npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace \
//     "node ../docs/audit/2026-11-29-app-audit/calendar-looks/shots.mjs <out-dir> [concept,concept]"
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright;
//   - light mode is set through the app's saved preference (localStorage darkMode=0) before the page loads;
//   - each concept's CSS is injected with page.addStyleTag (mockups: nothing is merged into the app);
//   - Google Fonts (which the app already loads) are let through so the mockups use the app's real typefaces;
//   - toasts are hidden; contrast is read with page.evaluate (contrast-cal.mjs: each label hidden by an inline style
//     for the background screenshot, gradient lettering judged stop by stop).
// Nothing is seeded: every event is made through the app's sheets.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WP = path.resolve(HERE, '../../../../workspace-proof/browser');
const { startTestAppServer } = await import(path.join(WP, 'test-app-server.mjs'));
const { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } = await import(path.join(WP, 'emulator-helpers.mjs'));
const { configureHarness } = await import(path.join(WP, 'app-page.mjs'));
const { journeys } = await import(path.join(WP, 'journeys.mjs'));
const { calContrast } = await import(path.join(HERE, 'contrast-cal.mjs'));
const require = createRequire(path.join(WP, 'x.js'));
const { chromium } = require('playwright');

const OUT = path.resolve(process.argv[2] || 'calendar-looks-shots');
const ONLY = (process.argv[3] || '').split(',').filter(Boolean);
const BAND = 'Velvet Static (fictional)';
const CTX = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const CONCEPTS = ['before'].concat(fs.readdirSync(HERE).filter((f) => f.endsWith('.css')).map((f) => f.replace(/\.css$/, '')).sort())
  .filter((c) => !ONLY.length || ONLY.includes(c));

if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
fs.mkdirSync(OUT, { recursive: true });
const testEnv = await initTestEnv();
const server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
const browser = await chromium.launch();
configureHarness({ browser, origin: server.origin });
const J = journeys(() => server);
const cell = (page, d) => page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + d + '$') }) }).first();
async function month(page) {
  await J.openTab(page, 'cal', '#calendar-hero');
  if (await page.locator('#cal-viewseg button[data-v="month"][aria-pressed="false"]').count()) await page.click('#cal-viewseg button[data-v="month"]');
  await page.waitForSelector('#sc-cal .dc', { state: 'visible' });
}
async function pickerFor(page, d) {
  await month(page);
  await cell(page, d).click();
  await page.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 5000 });
  if (!(await page.locator('#evm.on').count())) { await page.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await page.waitForSelector('#evm.on'); }
}
async function gig(page, d, name, venue) {
  await pickerFor(page, d);
  await page.click('#evm button[data-type="gig"]');
  await page.waitForSelector('#gd-name');
  await page.fill('#gd-name', name); await page.fill('#gd-venue', venue);
  await page.fill('#gd-settime', '8:00 PM'); await page.locator('#gd-settime').blur();
  await page.click('#gig-detail-modal #gd-body button.sb');
  await page.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
}
const report = {};
try {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('CL-rich', [], null, CTX);
  await rich.ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.continue());
  const page = rich.page;
  await J.startBand(rich, 'Rich Fiction', 'rich@example.test', BAND);
  const today = new Date().getDate(), dim = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
  const day = (n) => Math.min(dim, today + n);
  await gig(page, day(3), 'Harbor Lights Night', 'Pier Street Hall');
  await gig(page, day(10), 'Lantern Room', 'The Lantern Room');
  await pickerFor(page, day(7));
  await page.click('#evm button[data-type="rehearsal"]');
  await page.waitForSelector('#rh-title');
  await page.fill('#rh-title', 'Run-through'); await page.fill('#rh-loc', 'Garage');
  await page.fill('#rh-start', '7:00 PM'); await page.locator('#rh-start').blur();
  await page.fill('#rh-end', '9:00 PM'); await page.locator('#rh-end').blur();
  await page.click('#gig-detail-modal #gd-body button.r460-rehearsal-save');
  await page.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  await pickerFor(page, day(13));
  await page.click('#evm button[data-type="personal"]');
  await page.waitForSelector('#oot-personal .ps-save');
  await page.fill('#oot-personal .ps-title', 'Dentist (fictional)');
  await page.fill('#oot-personal .ps-start', '10:00 AM'); await page.fill('#oot-personal .ps-end', '11:00 AM');
  await page.click('#oot-personal .ps-save');
  await page.waitForTimeout(800);
  await pickerFor(page, day(19));
  await page.click('#evm button[data-type="blackout"]');
  await page.waitForSelector('#gd-body[data-av-editor] .av-save');
  await page.fill('#gd-body .av-note', 'Out of town');
  await page.click('#gd-body .av-save');
  await page.waitForTimeout(800);
  await J.closeOverlays(page);

  for (const mode of ['dark', 'light']) {
    await rich.ctx.addInitScript((m) => { try { localStorage.setItem('darkMode', m === 'light' ? '0' : '1'); } catch (e) {} }, mode);
    for (const c of CONCEPTS) {
      await page.goto(J.appUrl()); await J.homeShows(page, BAND);
      await month(page);
      await page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
      if (c !== 'before') await page.addStyleTag({ path: path.join(HERE, c + '.css') });
      await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } scrollTo(0, 0); });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(OUT, `${mode}-${c}.png`) });
      // Contrast: month name, weekday labels, day numbers and event marks in the month panel.
      report[mode + '-' + c] = await calContrast(page);
      if (process.env.SNAPSHOT && c === 'before') {
        const html = await page.evaluate(() => { const d = document.documentElement.cloneNode(true); d.querySelectorAll('script').forEach((s) => s.remove()); return '<!doctype html>' + d.outerHTML; });
        fs.writeFileSync(path.join(OUT, `static-${mode}.html`), html.replace('<head>', '<head><base href="' + process.env.SNAPSHOT + '">'));
      }
      console.log('shot', mode, c);
    }
  }
  fs.writeFileSync(path.join(OUT, 'contrast.json'), JSON.stringify(report, null, 1));
} finally {
  await browser.close(); await server.close(); await testEnv.cleanup();
}
