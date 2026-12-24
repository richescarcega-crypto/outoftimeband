// Screen tour for Rich's phone review (before/after screenshots): Agenda, Month, a gig's details card, the Setlists
// list, Song suggestions and flyer import with a raw band photo and a finished poster. Galaxy width (412 × 770).
// Two people (Rich, the leader; Dana, a member), a filled practice band, two gigs, a rehearsal and a rehearsal proposal,
// all made through the screens. Not part of npm test: it only takes pictures.
//
//   OOT_TOUR_OUT=<folder> npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace \
//     "node --test browser/review-tour.browser.test.mjs"
//
// Shortcuts a customer can't take: `?accounts=1` with the emulator test build; phones emulated with Playwright; the
// toast banner is hidden before each picture (page.evaluate).

import { test, before, after } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, openLinkGig } from './app-page.mjs';
import { homeMenuItem, journeys, flyerPanel } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_TOUR_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-tour-'));
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name) => { try { await hideToast(page); await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, name + '.png') }); console.log('shot', name); } catch (e) { console.log('shot failed', name, e.message); } };
let PAGE = null;
const step = async (name, fn) => { try { await fn(); } catch (e) { console.log('STEP FAILED', name, e.message.split('\n')[0]); if (PAGE) await PAGE.screenshot({ path: path.join(OUT, 'zz-failed-' + name.replace(/\W+/g, '-') + '.png') }).catch(() => {}); } };
const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

test('TOUR screens for review', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('TOUR-rich', [], null, CTX);
  const dana = await J.phone('TOUR-dana', [], null, CTX);
  const page = rich.page; PAGE = page;
  await J.startBand(rich, 'Rich', 'rich@example.test', 'OOT Staging Band');
  await step('fill', async () => {
    await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, 'OOT Staging Band');
    await J.openTab(page, 'home', '#home-menu-btn');
    await page.click('#home-menu-btn');
    await (await homeMenuItem(page, 'Fill practice band')).click();
    await page.click('#app-confirm-ok');
    await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  });
  await J.join(dana, await J.inviteLink(page), 'Dana', 'dana@example.test', 'OOT Staging Band');
  const g1 = plus(3), g2 = plus(10), g3 = plus(17), r1 = plus(5);
  await J.addGig(page, { months: monthsFrom(g1), day: g1.getDate(), name: 'November Party', venue: 'The Test Venue', street: '418 Marigold Street', city: 'Fairview, CA', loadin: '5:30', sc: '6:45', settime: '8:00' });
  await J.addGig(page, { months: monthsFrom(g2), day: g2.getDate(), name: 'Holiday Bash', venue: 'Harbor Lights Supper Club', settime: '9:00' });
  await J.addGig(page, { months: monthsFrom(g3), day: g3.getDate(), name: 'Winter Dance', venue: 'Fairview Grange Hall', settime: '7:30' });
  await J.addRehearsal(page, { months: monthsFrom(r1), day: r1.getDate(), title: 'Run-through', loc: 'The Garage', start: '7:00', end: '9:00' });
  // A setlist linked to November Party (so its details card shows the setlist action).
  await step('link setlist', async () => {
    await J.openTab(page, 'sets', '#sll');
    const name = (await page.locator('#sll .slc .sln, #sll .slc b').first().innerText()).trim();
    await openLinkGig(page, name);
    const opt = await page.$$eval('#sl-linked-gig option', (o) => (o.find((x) => /November Party/.test(x.textContent)) || {}).value);
    await page.selectOption('#sl-linked-gig', opt);
    await page.locator('button', { hasText: /^Save/ }).first().click().catch(() => {});
    await page.waitForTimeout(800);
    await J.closeOverlays(page);
  });
  // A rehearsal proposal from Rich (two dates).
  await step('proposal', async () => {
    await J.openTab(page, 'cal', '#calendar-hero');
    await page.click('#cal-viewbar .cal-more');
    await page.click('#cal-more-menu [data-k="proposals"]');
    await page.click('#proposals-list .r828-proposal-add-btn');
    await page.waitForSelector('#reh-sheet .reh-field-title');
    await page.fill('#reh-sheet .reh-field-title', 'Spring Set Run-through');
    await page.fill('#reh-sheet .reh-field-location', 'The Garage');
    await page.click('#reh-sheet .reh-add-date');
    const rows = page.locator('#reh-sheet .reh-date-row');
    for (const [i, d] of [[0, plus(6)], [1, plus(8)]]) {
      await rows.nth(i).locator('.reh-date').fill(ymd(d));
      await rows.nth(i).locator('.reh-startTime').fill('19:00');
      await rows.nth(i).locator('.reh-endTime').fill('21:00');
    }
    await page.click('#reh-sheet .reh-save-proposal');
    await waitForToast(page, (t) => t.text.includes('Proposal posted'));
    if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await page.click('#proposals-list .r828-proposal-close-btn');
    await J.closeOverlays(page);
  });

  // ── Calendar ──
  await step('month', async () => { await J.openTab(page, 'cal', '#calendar-hero'); await shot(page, 'cal-1-month-rich'); });
  await step('agenda', async () => {
    await page.locator('#cal-viewbar button', { hasText: 'Agenda' }).first().click();
    await page.waitForSelector('.ag-list, .ag-day', { timeout: 8000 });
    await shot(page, 'cal-2-agenda-rich');
  });
  await step('agenda dana', async () => {
    await dana.page.reload(); await J.homeShows(dana.page, 'OOT Staging Band');
    await J.openTab(dana.page, 'cal', '#calendar-hero');
    await dana.page.locator('#cal-viewbar button', { hasText: 'Agenda' }).first().click();
    await dana.page.waitForSelector('.ag-list, .ag-day', { timeout: 8000 });
    await shot(dana.page, 'cal-3-agenda-dana-member');
  });
  await step('calendar menu', async () => { await page.click('#cal-viewbar .cal-more'); await shot(page, 'cal-4-calendar-menu'); await page.keyboard.press('Escape'); await J.closeOverlays(page); });
  await step('gig card', async () => {
    await J.openTab(page, 'cal', '#calendar-hero');
    const mb = page.locator('#cal-viewbar button', { hasText: 'Month' }).first(); if (await mb.count()) await mb.click();
    await J.openGig(page, { months: monthsFrom(g1), day: g1.getDate() });
    await shot(page, 'cal-5-gig-details');
    await J.closeOverlays(page);
  });

  // ── Setlists ──
  await step('setlists', async () => { await J.openTab(page, 'sets', '#sll'); await shot(page, 'set-1-list'); });

  // ── Songs: suggestions and Add Song ──
  await step('suggestions', async () => {
    await J.openTab(page, 'songs', '#sc-songs');
    await shot(page, 'song-1-songs');
  });

  // ── Flyer import: a raw band photo, then a finished poster ──
  await step('flyer', async () => {
    await J.openGig(page, { months: monthsFrom(g1), day: g1.getDate() });
    await page.click('#r366-gig-flyer');
    await page.waitForSelector('#oot-flyer .fly-canvas[data-design], #oot-flyer[data-view="saved"] .fly-saved-img');
    await page.waitForTimeout(1200);
    await shot(page, 'fly-1-editor-opens');
    if (await page.locator('#oot-flyer .fly-start').count()) {
      // This build: Use a photo / Use a finished poster open the import (fit whole, Fill & reposition, print check).
      await page.click('#oot-flyer .fly-start[data-start="photo"]');
      await page.waitForSelector('#oot-flyer-import');
      await shot(page, 'fly-3-picker');
      await page.setInputFiles('#oot-flyer-import .fim-file', path.join(FIX, 'group-six-landscape.jpg'));
      await page.waitForSelector('#oot-flyer-import .fim-stage', { state: 'visible' });
      await page.waitForTimeout(800);
      await shot(page, 'fly-4-raw-photo-after-pick');
      await page.click('#oot-flyer-import .fim-use');
      await page.waitForSelector('#oot-flyer-import', { state: 'detached', timeout: 20000 });
      await page.waitForTimeout(1200);
      await shot(page, 'fly-5-raw-photo-on-flyer');
      await page.click('#oot-flyer .fly-start[data-start="finished"]');
      await page.setInputFiles('#oot-flyer-import .fim-file', path.join(FIX, 'bravo-ai-artwork.webp'));
      await page.waitForSelector('#oot-flyer-import .fim-stage', { state: 'visible' });
      await page.click('#oot-flyer-import .fim-format[data-format="print"]');
      await page.waitForTimeout(800);
      await shot(page, 'fly-6-poster-after-pick');
      await page.click('#oot-flyer-import .fim-use');
      await page.waitForSelector('#oot-flyer-import', { state: 'detached', timeout: 20000 });
      await page.waitForTimeout(1200);
      await shot(page, 'fly-7-poster-on-flyer');
      return;
    }
    await flyerPanel(page, 'photo');
    await shot(page, 'fly-2-photo-panel');
    await page.click('#oot-flyer-panel .fly-upload');
    await page.waitForSelector('#oot-media', { state: 'visible' });
    await shot(page, 'fly-3-picker');
    await page.setInputFiles('#oot-media .med-file-any', path.join(FIX, 'group-six-landscape.jpg'));
    await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
    await page.waitForTimeout(800);
    await shot(page, 'fly-4-raw-photo-after-pick');
    await page.click('#oot-media .med-save');
    await page.waitForTimeout(1800);
    await J.closeOverlays(page).catch(() => {});
    await shot(page, 'fly-5-raw-photo-on-flyer');
  });
  await step('poster', async () => {
    if (!(await page.locator('#oot-flyer').count()) || await page.locator('#oot-flyer .fly-start').count()) return;
    await flyerPanel(page, 'photo');
    await page.click('#oot-flyer-panel .fly-upload');
    await page.waitForSelector('#oot-media', { state: 'visible' });
    await page.setInputFiles('#oot-media .med-file-any', path.join(REPO_ROOT, 'workspace-proof', 'browser', 'fixtures', 'stand-ins', 'poster-story.png')   /* PHOTOS-PRIVATE: a fictional poster */);
    await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
    await page.waitForTimeout(800);
    await shot(page, 'fly-6-poster-after-pick');
    await page.click('#oot-media .med-save');
    await page.waitForTimeout(1800);
    await J.closeOverlays(page).catch(() => {});
    await shot(page, 'fly-7-poster-on-flyer');
  });
});
