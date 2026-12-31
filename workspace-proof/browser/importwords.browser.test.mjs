// IMPORT-WORDS: a lyrics file whose sung lines have { }, [ ], # or chords in unusual spellings around them, from the import page to Practice.
//   IW-B1 Dell makes a band and a song with a recording, then Songs ⋮ → Import lyrics files with one ChordPro file: every
//        sung line is there, [RD] is no part, {key change} isn't the key, the page quotes the # line it leaves out; the
//        finish says so again; Practice this song scrolls past every line. The single-song import and Import or paste
//        songs say the same.
// Shortcuts a musician can't take: emulator accounts; the file goes in with setInputFiles instead of the phone's file
// chooser; the YouTube player is a stand-in whose time the test sets (page.evaluate); the theme is switched with
// toggleDarkMode for the pictures. OOT_BEFORE=1 only takes the pictures (used once on the app before this fix).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, songMenu, closeSongPage } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser, dell;
const J = journeys(() => server);
const SHOTS = process.env.OOT_LYRICS_SHOTS || '', BEFORE = !!process.env.OOT_BEFORE;
const ok = (fn) => { if (!BEFORE) fn(); };
const PA = '#oot-playalong';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (dell) await dell.ctx.close().catch(() => {});
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

// The stand-in YouTube player (shortcut, named above): the app's own player code drives it as it would the real one.
const YT_STUB = () => {
  window.__ytT = 0;
  window.YT = { Player: function (el, o) {
    const self = this; self.state = -1; window.__ytPlayer = self;
    self.getCurrentTime = () => window.__ytT; self.getPlayerState = () => self.state; self.getDuration = () => 100;
    self.playVideo = () => { self.state = 1; }; self.pauseVideo = () => { self.state = 2; }; self.seekTo = (s) => { window.__ytT = s; }; self.destroy = () => {};
    const f = document.createElement('div'); f.className = 'yt-stub'; f.style.cssText = 'display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#1a1a1a;color:#aaa';
    f.textContent = '▶ (recording)'; el.appendChild(f);
    setTimeout(() => o.events.onReady({ target: self }), 0);
  } };
};

async function addSong(page, title, artist, o = {}) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-artist-edit', artist);
  if (o.bpm) await page.fill('#si-bpm', String(o.bpm));
  if (o.yt) await page.fill('#si-yt', o.yt);
  if (o.lyrics) await page.fill('#si-lyrics', o.lyrics);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
async function openSong(page, title) {
  await J.openTab(page, 'songs', '#library-list');
  await page.locator('#library-list .song-lib-card', { hasText: title }).first().click();
  await page.waitForSelector('#song-info-modal.on');
}
async function shot(page, name, themes = ['dark', 'light']) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const mode of themes) {
    await page.evaluate((m) => { if (document.body.classList.contains('light') !== (m === 'light')) window.toggleDarkMode(); }, mode);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, name + '-' + mode + '.png') });
  }
  await page.evaluate(() => { if (document.body.classList.contains('light')) window.toggleDarkMode(); });
}
async function openImport(page) {
  await J.openTab(page, 'songs', '#library-list');
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Import lyrics files' }).first().click();
  await page.waitForSelector('#oot-lyrimp .li-choose-files');
}
const IMP = '#oot-lyrimp';
const rowOf = (page, file) => page.locator(IMP + ' .li-row', { has: page.locator('.li-file', { hasText: file }) }).first();

const FILE = ['{title: Harbor Lights}', '{artist: Mira Holt}', '{sov}', '[G]The harbor hums a [D]quiet tune', '{c: HH} Under a borrowed paper moon {STOP}', '[RD]', 'Copper [softly] on the water',
  '{eov}', '', '{soc}', 'Hold on, hold on', '{key change}', '[am]Carry [Dma7]me over the water', '{keywords: slow, harbor}', '# second time louder', '{eoc}'].join('\n');
const SUNG = ['The harbor hums a quiet tune', '{c: HH} Under a borrowed paper moon {STOP}', 'Copper [softly] on the water', 'Hold on, hold on', 'Carry me over the water'];
const LEFT = /Not brought in:?\s*Lines starting with #: “# second time louder”\. If one of them is sung, take off its # and import again\./;
const file = (n) => ({ name: n, mimeType: 'text/plain', buffer: Buffer.from(FILE) });

test('IW-B1 a song with { }, [ ] and # around its sung lines: every line reaches Practice, and the import pages quote what they leave out', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  dell = await J.phone('IW-dell', [], YT_STUB, { viewport: { width: 412, height: 915 } });
  await J.startBand(dell, 'Dell Avery', 'dell@harborstreet.example.test', 'Harbor Street');
  const d = dell.page;
  await J.openTab(d, 'songs', '#library-list');
  await addSong(d, 'Harbor Lights', 'Mira Holt', { bpm: 120, yt: 'https://www.youtube.com/watch?v=hrbrLights1' });
  await openImport(d);
  await d.setInputFiles(IMP + ' .li-files-in', [file('Harbor Lights.cho')]);
  await d.waitForSelector(IMP + ' .li-row');
  await shot(d, '1-import-page');
  const row = await rowOf(d, 'Harbor Lights.cho').innerText();
  ok(() => { assert.match(row, /2 parts · 5 lines · ChordPro/); assert.match(row, LEFT); });
  await d.click(IMP + ' .li-go');
  await d.waitForSelector(IMP + ' .li-done');
  await shot(d, '2-finish');
  const fin = await d.innerText(IMP + ' .li-done-list');
  ok(() => assert.match(fin, /Some text in Harbor Lights wasn't brought in\. Open Edit lyrics to check the words\./));
  await d.click(IMP + ' .li-close');

  await openSong(d, 'Harbor Lights');
  await songMenu(d, '.sd-lyr-play');
  await d.waitForSelector(PA + ' .pa-ask:not([hidden])');
  await d.click(PA + ' .pa-even');
  await d.waitForSelector(PA + ' .pa-line');
  const lines = await d.locator(PA + ' .pa-line').allInnerTexts();
  await d.evaluate(() => { window.__ytT = 25; }); await d.waitForTimeout(700);
  await shot(d, '3-practice');
  if (BEFORE) console.log('PRACTICE BEFORE ' + JSON.stringify(lines)); else assert.deepEqual(lines, SUNG);
  await d.click(PA + ' .pa-x');

  // The single song's own Import a file says the same before anything is saved.
  await songMenu(d, '.sd-lyr-edit');
  await d.click('#oot-lyred .lyr-import');
  await d.setInputFiles('#oot-chopro .cp-input', file('Harbor Lights.cho'));
  await d.waitForSelector('#oot-chopro .cp-sum');
  await d.locator('#oot-chopro .cp-sum').scrollIntoViewIfNeeded();
  if (!BEFORE) await d.locator('#oot-chopro .cp-left').scrollIntoViewIfNeeded();
  await shot(d, '4-one-song');
  if (!BEFORE) assert.match(await d.innerText('#oot-chopro .cp-left'), LEFT);
  await d.click('#oot-chopro .cp-cancel'); await d.click('#oot-lyred .lyr-close');
  await closeSongPage(d);

  // Songs ⋮ → Import or paste songs, with the file.
  await d.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await d.locator('.songs-sheet-btn', { hasText: 'Import or paste songs' }).first().click();
  await d.setInputFiles('#import-songs-file', file('Harbor Lights.cho'));
  await d.waitForSelector('#import-songs-preview-list .ip-row');
  await shot(d, '5-songs-from-files');
  if (!BEFORE) assert.match(await d.innerText('#import-songs-preview-list .ip-left'), LEFT);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});
