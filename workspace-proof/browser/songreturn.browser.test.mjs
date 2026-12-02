// Browser story SR1: from a song's YouTube or lyrics link back to the same place in Songs, in the practice band.
//
// Rich's Galaxy: Genius (lyrics, a browser tab) came back to the song's menu; YouTube (the YouTube app) took three
// swipes and landed on Home. The YouTube app takes over the screen, and Android may close the app behind it, so
// coming back is either a resume (the page was kept) or a cold start (the page reloads). Both must land on the same
// band, tab, search, song row — and for lyrics, the song's menu.
//
// Shortcuts (named, per CLAUDE.md): `?accounts=1`, the emulator test build and `samples=1`; leaving the app and coming
// back is dispatched in the page (headless Chromium never hides a page), as in PB1/HB4 — including Android's YouTube
// return chain (shown, hidden again a few seconds later, shown); Android closing the app is a
// page reload with the phone's storage kept; YouTube and Genius are not reached (the test checks the address each
// opens); the iTunes artwork lookup is answered with a fixture image.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Fridays Practice';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_SONGRETURN_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'songreturn') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-songreturn-'));
const FIXTURE_ART = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media', 'portrait-avery.jpg');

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

const shot = async (page, name) => { await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const leaveApp = (page) => page.evaluate(() => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  window.dispatchEvent(new Event('blur')); document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
});
const comeBack = (page) => page.evaluate(() => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); window.dispatchEvent(new Event('focus'));
});
const where = (page) => page.evaluate(() => {
  const on = document.querySelector('.sc.on');
  const rows = Array.from(document.querySelectorAll('#library-list .song-lib-card'));
  const inView = rows.filter((r) => { const b = r.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight - 54; }).map((r) => r.innerText.replace(/\s+/g, ' ').trim().slice(0, 30));
  const sr = document.querySelector('#song-resources-modal.on') || document.querySelector('#song-info-modal.on');
  return { tab: on ? on.id.replace(/^sc-/, '') : '', band: typeof _ootBandName === 'function' ? _ootBandName() : '', search: (document.getElementById('song-search') || {}).value, rows: rows.length, inView,
    menu: sr && sr.classList.contains('on') ? (sr.innerText.split('\n').map((x) => x.trim()).filter(Boolean)[0] || 'open') : '' };
});
async function toValerie(page) {
  await J.openTab(page, 'songs', '#song-search');
  await page.fill('#song-search', 'e'); await page.waitForTimeout(600);
  for (let i = 0; i < 20; i++) {
    if ((await where(page)).inView.some((t) => /Valerie/.test(t))) break;
    await page.mouse.move(200, 600); await page.mouse.wheel(0, 220); await page.waitForTimeout(250);
  }
  return page.locator('#library-list .song-lib-card', { hasText: 'Valerie' }).first();
}

test('SR1 YouTube and lyrics links come back to the same band, tab, search and song — after a resume and after Android closed the app', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('SR-rich', [], null, CTX);
  const page = rich.page;
  await page.route('https://itunes.apple.com/**', (route) => route.fulfill({ json: { results: [] } }));
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  // A second band, so "the same band" means something.
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('#home-menu-popup button', { hasText: 'Fill practice band' }).click();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  const results = {};

  for (const mode of ['resume', 'cold', 'chain']) {
    // The chain is the YouTube app's (Genius opens in a browser tab and came back in two swipes on Rich's Galaxy).
    for (const link of (mode === 'chain' ? ['youtube'] : ['youtube', 'lyrics'])) {
      const v = await toValerie(page);
      const asked = []; const onReq = (r) => { if (/youtube\.com|genius\.com/.test(r.url())) asked.push(r.url()); };
      rich.ctx.on('request', onReq);
      let ext;
      if (link === 'youtube') {
        // The song's YouTube: its button if shown, else its album art (which plays it on YouTube).
        const yt = (await v.locator('.song-youtube-btn').first().isVisible()) ? v.locator('.song-youtube-btn').first() : v.locator('.song-cover-box, .song-badge-box').first();
        [ext] = await Promise.all([rich.ctx.waitForEvent('page', { timeout: 5000 }), yt.click()]);
      } else {
        await v.locator('.song-lib-title, .song-title').first().click({ timeout: 3000 }).catch(() => v.click());
        // The title opens Song details (approved Songs workflow); its ♪ Lyrics opens the song's lyrics.
        await page.waitForSelector('#song-info-modal.on .sd-lyrics');
        [ext] = await Promise.all([rich.ctx.waitForEvent('page', { timeout: 5000 }), page.click('#song-info-modal .sd-lyrics')]);
      }
      const beforeLeave = await where(page);
      await page.waitForTimeout(400); rich.ctx.off('request', onReq);
      await leaveApp(page);
      await page.waitForTimeout(1800);
      await ext.close();
      if (mode === 'cold') { await page.reload(); await page.waitForTimeout(500); }
      else if (mode === 'chain') {
        // Android's YouTube return chain: the app shows, is hidden again by the in-between browser step a few
        // seconds later (Rich's slow second and third swipes), then shows for good.
        await comeBack(page); await page.waitForTimeout(3000);
        await leaveApp(page); await page.waitForTimeout(1500);
        await comeBack(page);
      } else await comeBack(page);
      await page.waitForTimeout(4000);
      const back = await where(page);
      results[mode + '-' + link] = { asked: asked.slice(0, 1), before: beforeLeave, back };
      await shot(page, 'sr1-' + mode + '-' + link);
      // Close the song menu (if it came back open) before the next round, like a person would.
      if (back.menu) { await page.click('#song-resources-modal.on .song-resources-x').catch(() => {}); if (await page.locator('#song-info-modal.on').count()) await page.locator('#song-info-modal.on button[onclick="clM(\'song-info-modal\')"]').first().click(); }
      await page.fill('#song-search', '').catch(() => {});
    }
  }
  fs.writeFileSync(path.join(OUT, 'sr1-results.json'), JSON.stringify(results, null, 2));
  for (const [k, r] of Object.entries(results)) {
    assert.ok(r.asked.length, k + ': opened the link');
    assert.equal(r.back.band, BAND, k + ': same band');
    assert.equal(r.back.tab, 'songs', k + ': back on Songs, not Home: ' + JSON.stringify(r.back));
    assert.equal(r.back.search, 'e', k + ': same search');
    assert.ok(r.back.inView.some((t) => /Valerie/.test(t)), k + ': Valerie still on screen: ' + JSON.stringify(r.back.inView));
    if (/lyrics/.test(k)) assert.ok(r.back.menu, k + ': the song\'s menu is open again, as on Rich\'s Galaxy');
  }
  await rich.ctx.close();
});
