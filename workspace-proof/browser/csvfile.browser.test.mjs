// Browser test CF1 (CSV-FILE): Songs ⋮ → Import or paste songs → Choose a file (.csv). A bandleader picks a spreadsheet saved as
// CSV; its rows land in the same preview a pasted list gets (the song already in Songs flagged and left out), "Add 3
// songs" adds them, and a bandmate's phone shows them in Songs with the key and length from the file.
//
// Pat Rivera leads "Fictional Tidewater Four" (fictional); Sam Ortiz joins with the invitation link.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones emulated with Playwright (412×770);
//   - the file is handed to the phone's file picker with Playwright's setInputFiles (here the file chooser's setFiles,
//     the same call once the picker has opened): a person picks it in Files;
//   - light mode is switched with the app's own toggleDarkMode through page.evaluate (screenshots only), and the
//     screenshots hide the toast;
//   - checks read Firestore with rules disabled (listDocs) to prove what was written: the app never does.
//
// OOT_THREE_SHOTS=<dir> saves dark and light screenshots of the button and the preview there.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Tidewater Four';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SHOTS = process.env.OOT_THREE_SHOTS || '';

// A spreadsheet saved as CSV: a header row, a title with a comma (quoted), one song already in Songs.
const CSV = [
  'Title,Artist,Key,BPM,Length',
  'Harbor Lights,Mira Holt,G,96,3:42',
  '"Salt, Smoke and Rain",The Fictionals,Em,120,4:05',
  'Northbound Train,Mira Holt,A,132,2:58',
  'Paper Moon Waltz,Juniper Vale,D,88,3:30',
].join('\r\n') + '\r\n';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

async function bandId() {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', BAND).get(); id = qs.docs[0] && qs.docs[0].id; });
  return id;
}
async function songsMenu(page, label) {
  await J.openTab(page, 'songs', '#songs-menu-btn');
  await page.click('#songs-menu-btn');
  await page.locator('.songs-sheet-btn', { hasText: label }).first().click();
}
/** Dark, then light, then back to dark: one screenshot each of the sheet (shortcut: toggleDarkMode, named above). */
async function themeShots(page, name) {
  if (!SHOTS) return;
  for (const mode of ['dark', 'light']) {
    await page.evaluate((m) => { if (document.body.classList.contains('light') !== (m === 'light')) window.toggleDarkMode(); for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } }, mode);
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS, name + '-' + mode + '.png') });
  }
  await page.evaluate(() => { if (document.body.classList.contains('light')) window.toggleDarkMode(); });
}

test('CF1 Import or paste songs → Choose a file (.csv): the file\'s songs in the paste preview, the duplicate left out, Add 3 songs, and a bandmate sees them with the key and length', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('CF-pat', [], null, CTX);
  const page = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@tidewater.example.test', BAND);
  const sam = await J.phone('CF-sam', [], null, CTX);
  await J.join(sam, await J.inviteLink(page), 'Sam Ortiz', 'sam@tidewater.example.test', BAND);
  const B = await bandId();

  // One song is already in Songs (pasted, as a leader starting out would).
  await songsMenu(page, 'Import or paste songs');
  await page.waitForSelector('#import-songs-textarea', { state: 'visible' });
  await page.fill('#import-songs-textarea', 'Northbound Train - Mira Holt');
  await page.click('#import-songs-preview-btn');
  await page.click('#import-songs-commit-btn');
  await waitForToast(page, (t) => t.text === 'Added 1 song');

  // The sheet: the dead "Songs ⋮ → Import File" pointer is gone; a real button sits under the paste box.
  await songsMenu(page, 'Import or paste songs');
  await page.waitForSelector('#import-songs-file-btn', { state: 'visible' });
  const help = await page.innerText('#import-songs-help');
  assert.ok(!/Import File|Have a CSV/.test(help), 'no pointer to a menu item that isn\'t there: ' + help);
  assert.equal(await page.innerText('#import-songs-file-btn'), 'Choose a file (.csv)');
  assert.equal(await page.getAttribute('#import-songs-file', 'accept'), '.csv,text/csv,text/plain');
  assert.ok(await page.locator('#import-songs-file-btn').evaluate((b) => b.classList.contains('cb')), 'the app\'s secondary button style');
  const geo = await page.$eval('#import-songs-file-btn', (b) => { const r = b.getBoundingClientRect(); return { h: r.height, right: r.right, left: r.left }; });
  assert.ok(geo.h >= 36 && geo.left >= 0 && geo.right <= 412, 'a full, tappable button inside the sheet: ' + JSON.stringify(geo));
  await themeShots(page, 'csv-file-button');

  // Tapping the button opens the phone's file picker; the person picks tidewater-songs.csv.
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#import-songs-file-btn')]);
  assert.equal(chooser.isMultiple(), false);
  await chooser.setFiles({ name: 'tidewater-songs.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV, 'utf8') });   // shortcut: setInputFiles (named above)
  await page.waitForSelector('#import-songs-preview-list .ip-row');
  const rows = await page.$$eval('#import-songs-preview-list .ip-row', (els) => els.map((r) => ({
    title: r.querySelector('.ip-title').value, artist: r.querySelector('.ip-artist').value, on: r.querySelector('.import-song-check').checked, st: r.querySelector('.ip-st').textContent })));
  assert.deepEqual(rows, [
    { title: 'Harbor Lights', artist: 'Mira Holt', on: true, st: 'Ready' },
    { title: 'Salt, Smoke and Rain', artist: 'The Fictionals', on: true, st: 'Ready' },
    { title: 'Northbound Train', artist: 'Mira Holt', on: false, st: 'Already in Songs · left out' },
    { title: 'Paper Moon Waltz', artist: 'Juniper Vale', on: true, st: 'Ready' },
  ]);
  assert.equal(await page.innerText('#import-songs-preview-summary'), 'tidewater-songs.csv · 4 songs · 3 to add · 1 already in Songs');
  assert.equal(await page.innerText('#import-songs-commit-btn'), 'Add 3 songs');
  await themeShots(page, 'csv-file-preview');

  await page.click('#import-songs-commit-btn');
  await waitForToast(page, (t) => t.text === 'Added 3 songs');
  await page.waitForSelector('#import-songs-modal', { state: 'hidden' });

  // Pat's Songs: all four, Northbound Train once.
  await J.openTab(page, 'songs', '#library-list');
  const titles = async (p) => p.$$eval('#library-list .song-lib-card', (els) => els.map((e) => e.innerText));
  await page.waitForFunction(() => document.querySelectorAll('#library-list .song-lib-card').length === 4, null, { timeout: 15000 });
  const mine = (await titles(page)).join('\n');
  for (const t of ['Harbor Lights', 'Salt, Smoke and Rain', 'Northbound Train', 'Paper Moon Waltz']) assert.ok(mine.includes(t), t + ' in Pat\'s Songs');

  // What was written: the band's library, with the key and length from the file in Song details.
  // The screen updates before the server has every write, so wait for all four to land.
  let lib = [];
  for (let i = 0; i < 40 && lib.length < 4; i++) { lib = Object.values(await listDocs(testEnv, `bands/${B}/library`)); if (lib.length < 4) await page.waitForTimeout(250); }
  assert.deepEqual(lib.map((s) => s.title).sort(), ['Harbor Lights', 'Northbound Train', 'Paper Moon Waltz', 'Salt, Smoke and Rain']);
  const salt = lib.find((s) => s.title === 'Salt, Smoke and Rain');
  assert.deepEqual([salt.artist, salt.key, salt.dur, salt.bpm], ['The Fictionals', 'Em', '4:05', 120]);
  const det = await listDocs(testEnv, `bands/${B}/songdetails`);
  assert.deepEqual([det[String(salt.id)].key, det[String(salt.id)].bpm, det[String(salt.id)].dur], ['Em', 120, '4:05']);

  // Sam's phone: the same songs in Songs, and the key from the file in Song details.
  await J.openTab(sam.page, 'songs', '#library-list');
  await sam.page.waitForFunction(() => document.querySelectorAll('#library-list .song-lib-card').length === 4, null, { timeout: 20000 });
  const his = (await titles(sam.page)).join('\n');
  for (const t of ['Harbor Lights', 'Salt, Smoke and Rain', 'Northbound Train', 'Paper Moon Waltz']) assert.ok(his.includes(t), t + ' on Sam\'s phone');
  await sam.page.locator('#library-list .song-lib-card', { hasText: 'Salt, Smoke and Rain' }).first().click();
  await sam.page.waitForSelector('#song-info-modal.on #si-key', { state: 'visible' });
  assert.equal(await sam.page.inputValue('#si-key'), 'Em');
  if (SHOTS) await sam.page.screenshot({ path: path.join(SHOTS, 'csv-file-sam-song.png') });

  await pat.ctx.close(); await sam.ctx.close();
});

// CF2 (UNT-5): Songs ⋮ → Delete songs in a private band. Pat ticks two of three songs, the confirm says none are on a
// setlist, Delete removes them from the band's library, and Sam's phone drops them too. Sam, a musician, has no
// Delete songs in his Songs ⋮. Same shortcuts as CF1 (no screenshots).
test('CF2 Delete songs: two ticked songs leave the band library, Pat and Sam see one left, and a musician has no Delete songs', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('CF2-pat', [], null, CTX);
  const page = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@tidewater.example.test', BAND);
  const sam = await J.phone('CF2-sam', [], null, CTX);
  await J.join(sam, await J.inviteLink(page), 'Sam Ortiz', 'sam@tidewater.example.test', BAND);
  const B = await bandId();

  await songsMenu(page, 'Import or paste songs');
  await page.waitForSelector('#import-songs-textarea', { state: 'visible' });
  await page.fill('#import-songs-textarea', 'Harbor Lights - Mira Holt\nNorthbound Train - Mira Holt\nPaper Moon Waltz - Juniper Vale');
  await page.click('#import-songs-preview-btn');
  await page.click('#import-songs-commit-btn');
  await waitForToast(page, (t) => t.text === 'Added 3 songs');
  await J.openTab(sam.page, 'songs', '#library-list');
  await sam.page.waitForFunction(() => document.querySelectorAll('#library-list .song-lib-card').length === 3, null, { timeout: 20000 });

  // Sam's Songs ⋮ has no Delete songs.
  await sam.page.click('#songs-menu-btn');
  await sam.page.waitForSelector('.songs-sheet-btn', { state: 'visible' });
  const samItems = await sam.page.$$eval('.songs-sheet-btn', (els) => els.map((e) => e.innerText));
  assert.ok(!samItems.some((t) => /Delete songs/.test(t)), 'no Delete songs for a musician: ' + samItems.join(' | '));
  await sam.page.keyboard.press('Escape');

  await songsMenu(page, 'Delete songs');
  await page.waitForSelector('#delete-songs-list input[type=checkbox]');
  const listed = await page.$$eval('#delete-songs-list label', (els) => els.map((e) => e.innerText.split('\n')[0].trim()));
  assert.deepEqual(listed, ['Harbor Lights', 'Northbound Train', 'Paper Moon Waltz']);
  for (const t of ['Harbor Lights', 'Paper Moon Waltz']) await page.locator('#delete-songs-list label', { hasText: t }).locator('input').check();
  const t0 = await page.evaluate(() => Date.now());
  await page.click('#delete-songs-modal .sb');
  await page.waitForSelector('#app-confirm-ok', { state: 'visible' });
  assert.equal(await page.innerText('#app-confirm-message'), 'Delete 2 songs from the song library? None of them are on a setlist.');
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.at >= t0 && t.text === 'Deleted 2 songs');

  let lib = [];
  for (let i = 0; i < 40; i++) { lib = Object.values(await listDocs(testEnv, `bands/${B}/library`)); if (lib.length <= 1) break; await page.waitForTimeout(250); }
  assert.deepEqual(lib.map((s) => s.title), ['Northbound Train']);
  await J.openTab(page, 'songs', '#library-list');
  await page.waitForFunction(() => document.querySelectorAll('#library-list .song-lib-card').length === 1, null, { timeout: 15000 });
  await sam.page.waitForFunction(() => document.querySelectorAll('#library-list .song-lib-card').length === 1, null, { timeout: 20000 });
  assert.match(await sam.page.innerText('#library-list'), /Northbound Train/);

  await pat.ctx.close(); await sam.ctx.close();
});
