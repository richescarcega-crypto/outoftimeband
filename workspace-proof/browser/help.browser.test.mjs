// Browser story HELP1 (VID-1): a musician finds the tutorials. Home ⋮ → Help & tutorials lists Watch the overview
// first, then the lessons in Rich's order (ones not recorded yet say Coming soon and can't be opened); a lesson plays
// in the app with English captions on; ‹ Tutorials goes back to the list; ✕ closes Help.
//
// Shortcuts: the account and band are made through the app's own sign-up in the emulator; the clip's playback is
// read from the <video> element (currentTime, its captions track's cues) through page.evaluate.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };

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

test('HELP1 Help & tutorials: the overview first, the lessons in order, a lesson plays with captions, back and close', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const s = await J.phone('HELP1', [], null, CTX);
  const page = s.page;
  await J.startBand(s, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await page.waitForSelector('#oot-help .hlp-item');
  const items = await page.$$eval('#oot-help .hlp-item', (bs) => bs.map((b) => ({ t: b.querySelector('b').textContent, ready: !b.disabled, soon: /Coming soon/.test(b.textContent) })));
  assert.equal(items[0].t, 'Watch the overview', 'the overview comes first');
  assert.deepEqual(items.slice(1).map((x) => x.t), ['Start your band and invite your first musician', 'Book a gig and tell the band', 'Find the right recording and add a song', 'Build and share a timed setlist', 'Find a rehearsal date everyone can make', 'Make and share a gig flyer', 'Chat and direct messages', 'Pay and contacts']);
  // Every lesson that opens has its video and captions in the build; the rest say Coming soon.
  const files = await page.evaluate(() => [OOT_TUTORIALS.overview].concat(OOT_TUTORIALS.lessons).map((t) => t.file || ''));
  files.forEach((f, i) => {
    if (f) { for (const ext of ['.mp4', '.vtt']) assert.ok(fs.existsSync(path.join(REPO_ROOT, f + ext)), f + ext + ' is in the build'); assert.ok(items[i].ready && !items[i].soon, items[i].t + ' opens'); }
    else assert.ok(!items[i].ready && items[i].soon, items[i].t + ' says Coming soon');
  });
  assert.ok(items[1].ready, 'the approved tutorial opens');

  // The approved lesson plays here with captions showing.
  await page.locator('#oot-help .hlp-item', { hasText: 'Start your band and invite your first musician' }).click();
  await page.waitForSelector('#oot-help .hlp-player:not([hidden]) video');
  assert.equal(await page.innerText('#oot-help .hlp-ptitle'), 'Start your band and invite your first musician');
  await page.waitForFunction(() => { const v = document.querySelector('#oot-help video'); return v && v.readyState >= 1 && v.duration > 60; }, null, { timeout: 15000 });
  await page.evaluate(() => { const v = document.querySelector('#oot-help video'); v.muted = true; return v.play().catch(() => {}); });
  await page.waitForFunction(() => document.querySelector('#oot-help video').currentTime > 1, null, { timeout: 15000 });
  const tr = await page.evaluate(() => { const t = document.querySelector('#oot-help video').textTracks[0]; return { kind: t.kind, lang: t.language, mode: t.mode, cues: t.cues ? t.cues.length : 0, first: t.cues && t.cues.length ? t.cues[0].text : '' }; });
  assert.deepEqual([tr.kind, tr.lang, tr.mode], ['captions', 'en', 'showing'], 'captions on by default');
  assert.ok(tr.cues >= 10, 'the captions loaded: ' + tr.cues + ' cues');
  assert.match(tr.first, /Here's Pat's phone/);

  // ‹ Tutorials → the list again (the clip stops); ✕ closes Help.
  await page.click('#oot-help .hlp-back');
  await page.waitForSelector('#oot-help .hlp-list:not([hidden])');
  assert.equal(await page.locator('#oot-help video source').count(), 0, 'the clip is unloaded');
  await page.click('#oot-help .hlp-close');
  await page.waitForSelector('#oot-help', { state: 'detached' });
  await s.ctx.close();
});
