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

test('HELP1 Help & tutorials: the overview first, topics closed at first and one open at a time, only playable lessons listed, a lesson plays with captions, back keeps the place, close', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const s = await J.phone('HELP1', [], null, CTX);
  const page = s.page;
  await J.startBand(s, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await page.waitForSelector('#oot-help .hlp-overview');
  assert.equal(await page.locator('#oot-help .hlp-list .hlp-item').first().locator('b').innerText(), 'Watch the overview', 'the overview comes first');
  // Topics: only those with a playable lesson, each closed at first, announced as closed.
  const topics = await page.$$eval('#oot-help .hlp-topic', (ts) => ts.map((t) => ({ t: t.querySelector('.hlp-ttl').textContent, exp: t.querySelector('.hlp-tbtn').getAttribute('aria-expanded'), hidden: t.querySelector('.hlp-panel').hidden })));
  assert.deepEqual(topics, [{ t: 'Start here', exp: 'false', hidden: true }], 'only topics with a playable lesson; closed');
  // Every listed lesson plays (its video and captions are in the build); unrecorded lessons aren't listed.
  const plan = await page.evaluate(() => [OOT_TUTORIALS.overview].concat(...OOT_TUTORIALS.topics.map((t) => t.lessons)));
  const listed = await page.$$eval('#oot-help .hlp-item', (bs) => bs.map((b) => ({ t: b.querySelector('b').textContent, ready: !b.disabled })));
  for (const l of plan) {
    const row = listed.find((x) => x.t === l.title);
    if (l.file) { for (const ext of ['.mp4', '.vtt']) assert.ok(fs.existsSync(path.join(REPO_ROOT, l.file + ext)), l.file + ext + ' is in the build'); assert.ok(row && row.ready, l.title + ' is listed and plays'); }
    else assert.ok(!row, l.title + ' (not recorded) is not listed');
  }
  assert.equal(await page.locator('#oot-help .hlp-jump').count(), 0, 'no "Start here" link until that lesson is recorded');
  // Opening a topic shows its videos and announces it open.
  await page.click('#oot-help .hlp-tbtn');
  assert.equal(await page.getAttribute('#oot-help .hlp-tbtn', 'aria-expanded'), 'true');
  assert.ok(await page.isVisible('#oot-help .hlp-panel .hlp-item'));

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
  assert.equal(await page.getAttribute('#oot-help .hlp-tbtn', 'aria-expanded'), 'true', 'the topic is still open');
  await page.click('#oot-help .hlp-close');
  await page.waitForSelector('#oot-help', { state: 'detached' });
  await s.ctx.close();
});
