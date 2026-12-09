// Calendar looks, round 2 (Rich: "stay with the blue and gold… refine it, and in some cases think outside the box").
// Builds a fictional band through the app's own screens, books two gigs, two rehearsals, a personal appointment and
// an unavailable day in the current month (Christmas brings the holiday flag), then for today's calendar ("before")
// and each concept CSS in this folder takes, at 390 px wide, deviceScaleFactor 2:
//   <mode>-<concept>.png   the Calendar tab, Month view (dark and light)
//   close-<concept>.png    month heading + first two weeks (dark)
//   sept360-<concept>.png  the heading at 360 px with the label set to "SEPTEMBER 2026" (longest month)
//   contrast.json          contrast of every label and mark in the month panel (contrast-cal.mjs)
// Run inside the emulators, from the workspace-proof folder of a checkout that has it:
//   npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace \
//     "node <this folder>/shots.mjs <out-dir> [before,concept,…]"
// OOT_WP=<path to workspace-proof/browser> picks the harness when this folder sits in a checkout without one.
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; the phone is emulated by Playwright;
//   - light mode is set through the app's saved preference (localStorage darkMode=0) before the page loads;
//   - each concept's CSS is injected with page.addStyleTag, and shim.js with page.addScriptTag: it adds the classes
//     and venue initials a real rCal() would write (has-gig, has-rehearsal, past, wkend, wk-now, data-ini);
//   - Google Fonts (which the app already loads) are let through;
//   - toasts are hidden; the day drawer is closed with page.evaluate; contrast is read with page.evaluate;
//   - the 360 px check sets the month label's text to "SEPTEMBER 2026" with page.evaluate.
// Nothing is seeded: every event is made through the app's sheets.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WP = process.env.OOT_WP ? path.resolve(process.env.OOT_WP) : path.resolve(HERE, '../../../../workspace-proof/browser');
const { startTestAppServer } = await import(path.join(WP, 'test-app-server.mjs'));
const { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } = await import(path.join(WP, 'emulator-helpers.mjs'));
const { configureHarness } = await import(path.join(WP, 'app-page.mjs'));
const { journeys } = await import(path.join(WP, 'journeys.mjs'));
const { calContrast } = await import(path.join(HERE, 'contrast-cal.mjs'));
const require = createRequire(path.join(WP, 'x.js'));
const { chromium } = require('playwright');

const OUT = path.resolve(process.argv[2] || 'calendar-looks-2-shots');
const ONLY = (process.argv[3] || '').split(',').filter(Boolean);
const BAND = 'Velvet Static (fictional)';
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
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
async function rehearsal(page, d, title) {
  await pickerFor(page, d);
  await page.click('#evm button[data-type="rehearsal"]');
  await page.waitForSelector('#rh-title');
  await page.fill('#rh-title', title); await page.fill('#rh-loc', 'Garage');
  await page.fill('#rh-start', '7:00 PM'); await page.locator('#rh-start').blur();
  await page.fill('#rh-end', '9:00 PM'); await page.locator('#rh-end').blur();
  await page.click('#gig-detail-modal #gd-body button.r460-rehearsal-save');
  await page.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
}
async function boxOf(page) {
  return page.evaluate(() => {
    const top = document.getElementById('calendar-hero-date-row').getBoundingClientRect();
    const cells = [...document.querySelectorAll('#cgrid .dc')];
    const grid = document.getElementById('cgrid-wrap').getBoundingClientRect();
    // the end of the second week row = bottom of the cell in slot 14 (7 weekday labels + 14 slots)
    const slots = [...document.getElementById('cgrid').children].filter((e) => !e.classList.contains('dhdr'));
    const wk2 = slots[13].getBoundingClientRect();
    void cells;
    return { top: Math.max(0, top.top - 6), gridBottom: grid.bottom + 6, wk2Bottom: wk2.bottom + 8 };
  });
}
async function prep(page, c) {
  for (let tries = 0; ; tries++) {
    try { await page.goto(J.appUrl()); await J.homeShows(page, BAND); break; } catch (e) { if (tries >= 2) throw e; }
  }
  await month(page);
  await page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
  if (c !== 'before') {
    await page.addScriptTag({ path: path.join(HERE, 'shim.js') });
    await page.addStyleTag({ path: path.join(HERE, c + '.css') });
  }
  await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } scrollTo(0, 0); });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
}
const report = {};
try {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('CL2-rich', [], null, CTX);
  await rich.ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.continue());
  const page = rich.page;
  await J.startBand(rich, 'Rich Fiction', 'rich@example.test', BAND);
  const today = new Date().getDate(), dim = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
  const day = (n) => Math.max(1, Math.min(dim, today + n));
  await gig(page, day(3), 'Harbor Lights Night', 'Pier Street Hall');
  await gig(page, day(10), 'Lantern Room', 'The Lantern Room');
  await rehearsal(page, day(1), 'Set run-through');
  await rehearsal(page, day(7), 'New songs');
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
      await page.setViewportSize({ width: 390, height: 844 });
      await prep(page, c);
      if (process.env.PROBE) console.log(c, await page.evaluate((sel) => { const out = {}; for (const q of sel.split('|')) { const e = document.querySelector(q); out[q] = e ? (() => { const cs = getComputedStyle(e); return { html: e.outerHTML.slice(0, 300), d: cs.display, gtr: cs.gridTemplateRows, gar: cs.gridAutoRows, h: e.getBoundingClientRect().height }; })() : null; } out.gig = (window.events || []).filter((e) => e.type === 'gig').map((e) => Object.keys(e).join(',') + ' venue=' + e.venue); return out; }, process.env.PROBE));
      const b = await boxOf(page);
      const W = 390;
      await page.screenshot({ path: path.join(OUT, `${mode}-${c}.png`), clip: { x: 0, y: b.top, width: W, height: b.gridBottom - b.top } });
      if (mode === 'dark') await page.screenshot({ path: path.join(OUT, `close-${c}.png`), clip: { x: 0, y: b.top, width: W, height: b.wk2Bottom - b.top } });
      report[mode + '-' + c] = await calContrast(page);
      if (process.env.SNAPSHOT && c === 'before') {
        const html = await page.evaluate(() => { const d = document.documentElement.cloneNode(true); d.querySelectorAll('script').forEach((s) => s.remove()); return '<!doctype html>' + d.outerHTML; });
        fs.writeFileSync(path.join(OUT, `static-${mode}.html`), html.replace('<head>', '<head><base href="' + process.env.SNAPSHOT + '">'));
      }
      if (mode === 'dark') {
        // 360 px: the longest month name must fit
        await page.setViewportSize({ width: 360, height: 780 });
        await page.waitForTimeout(400);
        await page.evaluate(() => { document.getElementById('mlbl').textContent = 'SEPTEMBER 2026'; });
        await page.waitForTimeout(200);
        const b2 = await boxOf(page);
        const fit = await page.evaluate(() => { const m = document.getElementById('mlbl'); const rg = document.createRange(); rg.selectNodeContents(m); const r = rg.getBoundingClientRect(); const fs = parseFloat(getComputedStyle(m).fontSize); return { textLeft: Math.round(r.left), textRight: Math.round(r.right), vw: innerWidth, fontPx: fs, fits: r.left >= 0 && r.right <= innerWidth }; });
        report['fit360-' + c] = fit;
        await page.screenshot({ path: path.join(OUT, `sept360-${c}.png`), clip: { x: 0, y: b2.top, width: 360, height: b2.wk2Bottom - b2.top } });
      }
      console.log('shot', mode, c);
    }
  }
  fs.writeFileSync(path.join(OUT, 'contrast.json'), JSON.stringify(report, null, 1));
} finally {
  await browser.close(); await server.close(); await testEnv.cleanup();
}
