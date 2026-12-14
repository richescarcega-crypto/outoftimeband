// GIG-TIME-HINT (Dec 13): in a private band the empty time boxes of the New gig sheet, Edit gig and the New rehearsal
// sheet read a plain example ("e.g. 5:30 PM") that fits the half-width box on a 390 px phone, and the shorthand is one
// quiet line under them ("Tip: type 530 for 5:30 PM, 530a for AM."), 4.5:1 or better in dark and light. Before, the
// hint "530 → 5:30 PM · 530a → 5:30 AM" was cut off ("530 → 5:30 PM · 530").
//
// Pat starts a fictional band and books a gig through the app's own screens. Shortcuts a customer can't take: dark and
// light are set through the app's saved setting (localStorage) before a reload; whether a hint fits and the contrast are
// read with page.evaluate (contrast.mjs). OOT_GTH_PHASE=before only takes the screenshots (run against the old
// index.html for the before pictures). Screenshots go to OOT_SCREENSHOT_DIR as gth-<phase>-<form>-<mode>.png.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, shot } from './app-page.mjs';
import { journeys, editFromDetails } from './journeys.mjs';
import { measure, ratios } from './contrast.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const PHASE = process.env.OOT_GTH_PHASE || 'after';
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const TIP = 'Tip: type 530 for 5:30 PM, 530a for AM.';

function dayFromToday(n) {
  const t = new Date(), d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + n);
  return { months: (d.getFullYear() - t.getFullYear()) * 12 + d.getMonth() - t.getMonth(), day: d.getDate() };
}
/** Each time box: its hint, the hint's drawn width and the room inside the box (page.evaluate). */
const hints = (page, ids) => page.evaluate((ids) => ids.map((id) => {
  const el = document.getElementById(id), cs = getComputedStyle(el), ph = getComputedStyle(el, '::placeholder');
  const c = document.createElement('canvas').getContext('2d');
  c.font = [ph.fontStyle, ph.fontWeight, ph.fontSize, ph.fontFamily].join(' ');
  return { id, ph: el.placeholder, w: Math.ceil(c.measureText(el.placeholder).width), room: Math.floor(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) };
}), ids);
async function openNewEvent(page, { months, day }, kind) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, months);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first().click();
  await page.waitForSelector('#evm.on');
  await page.locator('#evm button', { hasText: kind }).click();
}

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

test('GTH1 the time boxes read "e.g. 5:30 PM" in full at 390 px, with the shorthand tip under them (New gig, Edit gig, New rehearsal; dark and light)', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('GTH-pat', [], null, CTX);
  const page = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@gth.example.test', 'Harbor Street Band');
  const G = dayFromToday(3), NEW = dayFromToday(5), REH = dayFromToday(6);
  await J.addGig(page, { ...G, name: 'Pier Street Social', venue: 'Pier Street Hall' });   // no times: the boxes stay empty
  const dec = await pat.ctx.newPage(); await dec.goto('about:blank'); await page.bringToFront();

  const check = async (form, ids, mode) => {
    await page.locator('#' + ids[ids.length - 1]).scrollIntoViewIfNeeded();
    await shot(page, `gth-${PHASE}-${form}-${mode}`);
    if (PHASE === 'before') return;
    for (const h of await hints(page, ids)) {
      assert.match(h.ph, /^e\.g\. \d{1,2}:\d\d PM$/, `${form}: ${h.id} reads a plain example`);
      assert.ok(h.w <= h.room, `${form} (${mode}): ${h.id}'s hint "${h.ph}" fits (${h.w} px in ${h.room} px)`);
    }
    const tip = page.locator('#gig-detail-modal.on .oot-time-tip').first();
    assert.equal((await tip.innerText()).trim(), TIP, `${form}: the shorthand tip`);
    await tip.scrollIntoViewIfNeeded();
    const r = await tip.boundingBox();
    const m = await measure(page);
    const rows = (await ratios(dec, m, CTX.deviceScaleFactor)).filter((it) => it.text.startsWith('Tip: type 530') && Math.abs(it.box.y - r.y) < r.height + 2);
    await page.bringToFront();
    assert.ok(rows.length, `${form} (${mode}): the tip is measured`);
    for (const it of rows) assert.ok(it.ratio >= 4.5, `${form} (${mode}): the tip is ${it.ratio}:1 (${it.fg} on ${it.bg}), 4.5:1 needed`);
  };

  for (const mode of ['dark', 'light']) {
    await page.evaluate((m) => localStorage.setItem('darkMode', m === 'light' ? '0' : '1'), mode);   // SHORTCUT: the app's saved setting
    await page.reload(); await J.homeShows(page, 'Harbor Street Band');
    // New gig sheet.
    await openNewEvent(page, NEW, 'Show, performance');
    await page.waitForSelector('#gd-loadin');
    await check('newgig', ['gd-loadin', 'gd-sc', 'gd-settime'], mode);
    await J.closeOverlays(page);
    // Gig details → ⋮ → Edit gig.
    await J.openGig(page, G);
    await editFromDetails(page);
    await page.waitForSelector('#gig-detail-modal.on #gd-loadin');
    await check('editgig', ['gd-loadin', 'gd-sc', 'gd-settime'], mode);
    await J.closeOverlays(page);
    // New rehearsal sheet.
    await openNewEvent(page, REH, 'Practice, run-through, prep');
    await page.waitForSelector('#rh-start');
    await check('rehearsal', ['rh-start', 'rh-end'], mode);
    await J.closeOverlays(page);
  }
  await pat.ctx.close();
});
