// Browser story PICK1 (CHECKLIST PICK-1): Pick songs is a screen of its own. Found while recording "Build a timed
// setlist": the picker's background was 18% opaque at the top in dark mode and 38% in light mode, so the setlist
// editor behind it (its name, LINKED GIG, + ADD SONGS) showed through the song rows a bandleader taps.
//
// Pat, on a 412×770 phone, in dark and then light mode: a new setlist → Add songs → the picker. Its background is
// fully opaque, nothing of the editor is drawn through it, and every song's title and artist, and the heading, read at 4.5:1 or better (3:1 for large text) against the
// pixels behind it. Screenshots go to docs/.../samples/song-picker/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - light mode is chosen by the saved Display mode setting (localStorage darkMode=0), as Home ⋮ → Display mode saves it;
//   - the picker's background colour and the contrast are read in the page (page.evaluate, contrast.mjs);
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { measure, ratios } from './contrast.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'song-picker');
const SONGS = ['Harbor Lights', 'Neon Tide', 'Last Ferry Home', 'Saltwater Shuffle', 'Pier Street Stomp'];

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

test('PICK1 Pick songs hides the setlist editor behind it, in dark and light mode, and its song rows are readable', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const dec = await browser.newPage();
  for (const mode of ['dark', 'light']) {
    const s = await J.phone('PICK1-' + mode, [], null, CTX);
    if (mode === 'light') await s.ctx.addInitScript(() => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} });
    const page = s.page;
    page.on('dialog', (d) => d.dismiss().catch(() => {}));
    await J.startBand(s, 'Pat Rivera', 'pat.' + mode + '@example.test', 'Harbor Street Band ' + mode);
    assert.equal(await page.evaluate(() => document.body.classList.contains('light')), mode === 'light', mode + ' mode');
    await J.openTab(page, 'songs', '#songs-menu-btn');
    await page.click('#songs-menu-btn'); await page.locator('.songs-sheet-btn', { hasText: 'Import or paste songs' }).first().click();
    await page.fill('#import-songs-textarea', SONGS.map((t) => t + ' - The Tidewaters').join('\n'));
    await page.click('#import-songs-preview-btn'); await page.click('#import-songs-commit-btn');
    await waitForToast(page, (t) => /5 songs/.test(t.text), 20000);
    await J.openTab(page, 'sets', '#sll');
    await page.locator('#sc-sets button', { hasText: /^\+ Add setlist$/ }).first().click();
    await page.fill('#r636-setlist-name', 'Pier Street Social set');
    await page.click('#r636-create-save');
    await page.waitForSelector('#r639-empty-add-songs', { state: 'visible', timeout: 15000 });
    await page.click('#r639-empty-add-songs');
    await page.waitForSelector('#song-picker #picker-list > div');
    await page.locator('#picker-list > div', { hasText: 'Harbor Lights' }).first().click();
    // Opaque: the computed background colour under the gradient has no transparency.
    const bg = await page.$eval('#song-picker', (el) => getComputedStyle(el).backgroundColor);
    assert.match(bg, /^rgb\(\d+, \d+, \d+\)$/, mode + ': the picker\'s background is opaque (' + bg + ')');
    // Nothing of the editor is drawn through it: the editor's words sit under the picker but can't be seen there.
    const m = await measure(page);
    fs.writeFileSync(path.join(OUT, mode + '-pick-songs.png'), m.shotA);
    const r = await ratios(dec, m, CTX.deviceScaleFactor);
    const behind = r.filter((it) => /^(LINKED GIG|\+ ADD SONGS|SETLIST ACTIONS|READY TO BUILD THIS SETLIST)$/i.test(it.text));
    assert.deepEqual(behind.map((it) => it.text), [], mode + ': none of the editor\'s labels show through the picker');
    const rows = r.filter((it) => SONGS.includes(it.text) || it.text === 'The Tidewaters' || /^(PICK SONGS|Add songs to this setlist)$/i.test(it.text));
    assert.equal(rows.length, SONGS.length * 2 + 2, mode + ': every song title, artist and the heading were measured');
    for (const it of rows) assert.ok(it.worst >= it.need, `${mode}: "${it.text}" reads at ${it.worst}:1 (needs ${it.need}:1)`);
    await s.ctx.close();
  }
  await dec.close();
});
