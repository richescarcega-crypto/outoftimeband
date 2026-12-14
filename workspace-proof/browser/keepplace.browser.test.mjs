// KP1 (Rich, Windows desktop Chrome, 2026-12-03): Calendar → Agenda → Past, then the Snipping Tool (the window loses
// focus) or Print Screen + coming back sent the app to Home. Switching away and back — a screenshot tool, Alt+Tab,
// another browser tab, another app on a phone — now picks up exactly where the person left off: Agenda still open,
// Past still selected, the same gig in view, and an open gig still open. A fresh launch still opens on Home.
//
// Shortcuts (named, per CLAUDE.md): `?accounts=1` and the emulator test build. SEEDED: 24 past gigs written straight
// into the band (a long Past list to scroll). Leaving and coming back is dispatched in the page (blur/focus for a
// screenshot tool or Alt+Tab; visibility hidden/visible for another tab or app): headless Chromium never loses focus
// or hides a page. PROBES (read-only): which screen, view, list and scroll position are showing.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Fridays';
const DESKTOP = { viewport: { width: 1280, height: 800 } };   // Rich's Windows desktop Chrome
const OUT = process.env.OOT_WRITE_KEEPPLACE_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'keepplace') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-keepplace-'));

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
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

/** The window loses focus (Snipping Tool, Print Screen's overlay, Alt+Tab) and gets it back. */
const blurFocus = async (page, ms) => {
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForTimeout(ms || 1500);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.waitForTimeout(1500);
};
/** The page is hidden and shown again (another browser tab, a minimized window, another app on a phone). */
const hideShow = async (page, ms) => {
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); window.dispatchEvent(new Event('blur')); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })); });
  await page.waitForTimeout(ms || 2000);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); window.dispatchEvent(new Event('focus')); });
  await page.waitForTimeout(1500);
};
const where = (page) => page.evaluate(() => {   // PROBE (read-only)
  const list = document.querySelector('#cal-agenda .ag-list');
  const rows = list ? [...list.querySelectorAll('.ag-row')] : [];
  const lr = list ? list.getBoundingClientRect() : null;
  const firstInView = rows.find((r) => { const b = r.getBoundingClientRect(); return lr && b.top >= lr.top - 1 && b.bottom <= lr.bottom + 1; });
  const gd = document.querySelector('#gig-detail-modal.on');
  return {
    tab: (document.querySelector('.sc.on') || {}).id || '',
    view: (document.querySelector('#cal-viewseg button[aria-pressed="true"]') || {}).getAttribute ? document.querySelector('#cal-viewseg button[aria-pressed="true"]').getAttribute('data-v') : '',
    past: String(((document.querySelector('#cal-agenda .ag-scope') || {}).value) === 'past'),
    scroll: list ? Math.round(list.scrollTop) : -1,
    firstInView: firstInView ? firstInView.innerText.replace(/\s+/g, ' ').trim().slice(0, 60) : '',
    details: gd ? gd.innerText.replace(/\s+/g, ' ').trim().slice(0, 80) : ''
  };
});

test('KP1 switching away and back keeps the place: Calendar → Agenda → Past, the same gig in view, an open gig still open — after a screenshot tool (focus lost), another tab (hidden) and a long time away; a fresh launch opens on Home', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rowan = await J.phone('KP1-rowan', [], null, DESKTOP);
  const page = rowan.page;
  await J.startBand(rowan, 'Rowan', 'rowan@example.test', BAND);
  const bandId = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await testEnv.withSecurityRulesDisabled(async (ctx) => {   // SEEDED: a long Past list
    const db = ctx.firestore(); const b = db.batch();
    for (let i = 1; i <= 24; i++) {
      const d = new Date(); d.setDate(d.getDate() - i * 9);
      const date = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      b.set(db.doc(`bands/${bandId}/events/${7000 + i}`), { id: 7000 + i, type: 'gig', title: 'Past Show ' + i, date });
    }
    await b.commit();
  });
  await page.reload(); await J.homeShows(page, BAND);

  // Calendar → Agenda → Past, scrolled down to an older gig.
  await J.openTab(page, 'cal', '#calendar-hero');
  if (await page.locator('#cal-viewseg button[data-v="agenda"][aria-pressed="false"]').count()) await page.click('#cal-viewseg button[data-v="agenda"]');
  await page.selectOption('#cal-agenda .ag-scope', 'past');
  await page.waitForFunction(() => document.querySelectorAll('#cal-agenda .ag-row').length >= 20, null, { timeout: 15000 });
  await page.locator('#cal-agenda .ag-row', { hasText: 'Past Show 12' }).first().scrollIntoViewIfNeeded();
  await page.locator('#cal-agenda .ag-list').evaluate((l) => { l.scrollTop += 0; });
  await page.waitForTimeout(500);
  const start = await where(page);
  assert.deepEqual([start.tab, start.view, start.past], ['sc-cal', 'agenda', 'true']);
  assert.ok(start.scroll > 0, 'scrolled into the Past list: ' + JSON.stringify(start));
  await page.screenshot({ path: path.join(OUT, 'kp1-a-agenda-past.png') });

  const same = (w, label) => {
    assert.deepEqual([w.tab, w.view, w.past], ['sc-cal', 'agenda', 'true'], label + ': still Calendar → Agenda → Past, not Home: ' + JSON.stringify(w));
    assert.ok(Math.abs(w.scroll - start.scroll) <= 4, label + ': the same place in the list (' + w.scroll + ' vs ' + start.scroll + ')');
    assert.equal(w.firstInView, start.firstInView, label + ': the same gig in view');
  };
  await blurFocus(page);                 same(await where(page), 'Snipping Tool (the window loses focus)');
  await blurFocus(page, 6000);           same(await where(page), 'Print Screen, then a few seconds in another window');
  await hideShow(page);                  same(await where(page), 'another browser tab, then back');
  await hideShow(page, 65000);           same(await where(page), 'a minute in another app');

  // An open gig stays open.
  await page.locator('#cal-agenda .ag-row', { hasText: 'Past Show 12' }).first().click();
  await page.waitForSelector('#gig-detail-modal.on', { timeout: 10000 });
  // The Flyer button settles (Flyer → Make flyer) once the band's flyer state is read: compare after that.
  await page.waitForFunction(() => /Make|View|Update/.test((document.querySelector('#gig-detail-modal.on #r366-gig-flyer .oot-flyer-label') || {}).textContent || ''), null, { timeout: 10000 });
  const opened = (await where(page)).details;
  assert.match(opened, /Past Show 12/);
  await blurFocus(page);
  assert.equal((await where(page)).details, opened, 'the gig\'s details are still open after the screenshot tool');
  await hideShow(page);
  assert.equal((await where(page)).details, opened, 'and after another tab');
  await page.screenshot({ path: path.join(OUT, 'kp1-b-gig-still-open.png') });
  await page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();
  same(await where(page), 'closing the gig');

  // A fresh launch (typing the address, opening a bookmark or the home-screen icon) still opens on Home.
  await page.goto(J.appUrl());
  await J.homeShows(page, BAND);
  await page.waitForTimeout(1500);
  assert.equal((await where(page)).tab, 'sc-home', 'a fresh launch opens on Home');
  await rowan.ctx.close();
});
