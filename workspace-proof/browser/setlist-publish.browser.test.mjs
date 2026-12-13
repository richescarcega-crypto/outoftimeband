// Browser tests: a working setlist vs the published one musicians play; stage exports carry
// their version (local emulators, fictional people; everything through the screens).
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build;
//   - Calendar months change with a mouse drag (a swipe on phones);
//   - setlist reorder uses Playwright's dragTo on the grip (a finger drag on phones);
//   - downloads are saved by Playwright (a phone saves to Files/Downloads).
//
// Samples: OOT_WRITE_SETLIST_SAMPLES=1 writes the exports to docs/audit/2026-11-29-app-audit/samples/setlists/.
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, isSuccess, shot, dragSong, editorSongIds, gigMenu } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const OUT = process.env.OOT_WRITE_SETLIST_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'setlists') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-setlists-'));

function friday() {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
  d.setDate(d.getDate() + 7);
  return { months: 1, day: d.getDate() };
}
async function bandId(name) {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', name).get(); id = qs.docs[0] && qs.docs[0].id; });
  return id;
}
async function addSong(page, title, key) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-key', key);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
async function setlistMenu(page, name, label) {
  await J.openTab(page, 'sets', '#sll .slc');
  const card = page.locator('#sll .slc', { hasText: name }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.locator('button.songs-sheet-btn', { hasText: label }).first().click();
}
async function pick(page, titles) {
  await page.waitForSelector('#song-picker', { state: 'visible' });
  for (const t of titles) await page.locator('#picker-list > div', { hasText: new RegExp('^\\s*' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b') }).first().click();
  await page.click('#song-picker button[onclick="addPickedSongs()"]');
}
// Waits for the `expect` files the button gives (a multi-page export renders each page in turn, slower on a busy machine).
async function download(page, selector, expect = 1) {
  const files = [];
  const on = (d) => files.push(d);
  page.on('download', on);
  await page.click(selector);
  for (const end = Date.now() + 20000; files.length < expect && Date.now() < end;) await page.waitForTimeout(200);
  await page.waitForTimeout(500);   // nothing extra arrives
  page.off('download', on);
  const out = [];
  for (const d of files) { const p = path.join(OUT, d.suggestedFilename()); await d.saveAs(p); out.push(p); }
  return out;
}
function pngSize(file) { const b = fs.readFileSync(file); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; }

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

test('SP1 publish rev 1 and rev 2 with a musician-language summary and its own Got it; a bandmate exports the stage setlist and can tell its version; private cues stay off band exports', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday();
  const avery = await J.phone('SP1-avery');
  await J.startBand(avery, 'Avery Alpha', 'avery@alpha.example.test', 'ALPHA Crew');
  const dana = await J.phone('SP1-dana');
  await J.join(dana, await J.inviteLink(avery.page), 'Dana Both', 'dana@example.test', 'ALPHA Crew');
  const A = await bandId('ALPHA Crew');

  // A long set: 24 songs, a set break and an encore.
  await J.openTab(avery.page, 'songs', '#library-list');
  const MAIN = [['Valerie', 'G'], ['Midnight Ferry', 'E'], ['Harbor Static', 'C'], ['Last Call', 'D']];
  const MORE = Array.from({ length: 19 }, (_, i) => ['Tune ' + String(i + 1).padStart(2, '0'), ['A', 'B', 'C', 'D', 'E', 'F', 'G'][i % 7]]);
  for (const [t, k] of [...MAIN, ...MORE, ['Goodnight', 'A']]) await addSong(avery.page, t, k);
  await J.addGig(avery.page, { months: F.months, day: F.day, name: 'Harbor Night', venue: 'Harbor Lights Supper Club', loadin: '5:30', settime: '8' });
  await J.openTab(avery.page, 'sets', '#setlists-menu-btn');
  await avery.page.click('#setlists-menu-btn');
  await avery.page.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await avery.page.fill('#r636-setlist-name', 'Harbor Night Set');
  const opt = await avery.page.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Harbor Night/.test(x[1])));
  await avery.page.selectOption('#r636-setlist-gig', opt[0]);
  await avery.page.click('#r636-create-save');
  await waitForToast(avery.page, (t) => t.text === 'Linked setlist created');
  await avery.page.click('#r639-empty-add-songs');
  await pick(avery.page, MAIN.map((x) => x[0]).concat(MORE.slice(0, 8).map((x) => x[0])));
  await avery.page.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 12, null, { timeout: 15000 });
  await avery.page.click('.setlist-edit-x-r886');
  await setlistMenu(avery.page, 'Harbor Night Set', 'Add Song to Setlist');
  await pick(avery.page, MORE.slice(8).map((x) => x[0]));
  await avery.page.waitForTimeout(1200);
  await avery.page.click('.setlist-edit-x-r886').catch(() => {});
  // Add set break → after the 12th song (the break picker), so Set 2 starts with the songs added above.
  await setlistMenu(avery.page, 'Harbor Night Set', 'Add set break');
  await avery.page.locator('#oot-breakpick .bp-song', { hasText: 'After ' + MORE[7][0] }).first().click();
  await waitForToast(avery.page, (t) => t.text === 'Set 2 starts after ' + MORE[7][0]);
  await setlistMenu(avery.page, 'Harbor Night Set', 'Add encore');
  await waitForToast(avery.page, (t) => /^Encore added/.test(t.text));
  await setlistMenu(avery.page, 'Harbor Night Set', 'Add Song to Setlist');
  await pick(avery.page, ['Goodnight']);
  await avery.page.waitForTimeout(1200);
  await avery.page.click('.setlist-edit-x-r886').catch(() => {});
  let sl = Object.values(await listDocs(testEnv, `bands/${A}/setlists`))[0];
  assert.deepEqual(sl.songs.filter((x) => x.divider).map((x) => x.t), ['Set 2', 'Encore']);
  assert.equal(sl.songs.filter((x) => !x.divider).length, 24);
  assert.equal(sl.songs[sl.songs.length - 1].t, 'Goodnight');

  // Publish rev 1 → Dana's Got it.
  await setlistMenu(avery.page, 'Harbor Night Set', 'Publish for the gig');
  await avery.page.waitForSelector('#oot-pub .pub-summary');
  assert.match(await avery.page.innerText('#oot-pub .pub-summary'), /First published version: 24 songs/);
  await avery.page.click('#oot-pub .pub-save');
  await waitForToast(avery.page, (t) => t.text === 'Published rev 1 — sent to 1');
  await J.openTab(dana.page, 'home', '#oot-home-notices');
  assert.match(await dana.page.innerText('#oot-home-notices'), /Setlist updated: Harbor Night Set \(rev 1\)/);
  await dana.page.click('#oot-home-notices'); await dana.page.click('#oot-notice-sheet .ns-open');
  await dana.page.waitForSelector('#oot-gc-box .gc-ack', { timeout: 20000 });
  // A setlist notice says so; it isn't a gig change.
  assert.match(await dana.page.innerText('#oot-gc-box .gc-kicker'), /^SETLIST UPDATED · FROM /);
  await dana.page.click('#oot-gc-box .gc-ack');
  await dana.page.waitForSelector('#oot-gc-box .gc-acked');

  // Working draft: Last Call to the opener (drag), Valerie G → A (song editor).
  await setlistMenu(avery.page, 'Harbor Night Set', /Rename \/ Reorder|Reorder songs/);
  await avery.page.waitForSelector('#ssl .sr .grip', { state: 'visible' });
  const ids = await editorSongIds(avery.page);
  const lastCallIdx = sl.songs.findIndex((x) => x.t === 'Last Call');
  await dragSong(avery.page, lastCallIdx, 0);
  await avery.page.click('#sl-save-order-icon');
  await waitForToast(avery.page, (t) => isSuccess(t) && t.text === 'Setlist order saved');
  await avery.page.click('.setlist-edit-x-r886').catch(() => {});
  await J.openTab(avery.page, 'songs', '#library-list');
  await avery.page.locator('#library-list .song-lib-card', { hasText: 'Valerie' }).first().click();
  // The title opens Song details (the editor) in a private band.
  await avery.page.waitForSelector('#song-info-modal.on #si-key', { state: 'visible' });
  await avery.page.fill('#si-key', 'A');
  await avery.page.click('#si-save-btn');
  await avery.page.waitForTimeout(1000);
  // Musicians still see rev 1 until Avery publishes.
  let pubs = Object.values(await listDocs(testEnv, `bands/${A}/setlistPubs`));
  assert.equal(pubs.length, 1);
  assert.equal(pubs[0].songs.find((x) => x.t === 'Valerie').k, 'G', 'the published version is unchanged by draft edits');
  // Publish rev 2: the summary in musician language.
  await setlistMenu(avery.page, 'Harbor Night Set', 'Publish for the gig');
  await avery.page.waitForSelector('#oot-pub .pub-summary');
  const summary = await avery.page.innerText('#oot-pub .pub-summary');
  assert.match(summary, /Last Call moved to the opener/);
  assert.match(summary, /Valerie changed from G to A/);
  await shot(avery.page, 'sp1-publish-rev2');
  await avery.page.click('#oot-pub .pub-save');
  await waitForToast(avery.page, (t) => t.text === 'Published rev 2 — sent to 1');
  pubs = Object.values(await listDocs(testEnv, `bands/${A}/setlistPubs`)).sort((a, b) => a.rev - b.rev);
  assert.deepEqual(pubs.map((p) => p.rev), [1, 2]);
  const notices = Object.values(await listDocs(testEnv, `bands/${A}/gigNotices`)).filter((n) => n.kind === 'setlist');
  assert.equal(notices.length, 2);
  assert.ok(notices.find((n) => /rev 1/.test(n.title)).supersededBy, 'rev 1 notice replaced');
  assert.equal(notices.find((n) => /rev 2/.test(n.title)).ackAt, null, 'rev 2 needs its own Got it');
  // Dana sees what changed.
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  await dana.page.waitForFunction(() => /Setlist updated: Harbor Night Set \(rev 2\)/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 15000 });
  await dana.page.click('#oot-home-notices');
  const nt = await dana.page.innerText('#oot-notice-sheet');
  assert.match(nt, /Last Call moved to the opener/); assert.match(nt, /Valerie changed from G to A/);
  await dana.page.click('#oot-notice-sheet .ns-close');

  // Dana's private cue on Last Call.
  await J.openTab(dana.page, 'songs', '#library-list');
  await dana.page.locator('#library-list .song-lib-card', { hasText: 'Last Call' }).first().click();
  await dana.page.waitForSelector('#song-info-modal.on #si-key', { state: 'visible' });
  await dana.page.click('#si-notes-tab-mine');
  await dana.page.fill('#si-notes', 'Watch Avery for the cutoff');
  await dana.page.click('#si-save-btn');
  await dana.page.waitForTimeout(800);

  // Dana exports the stage setlist: the published rev 2, with band, gig, date and version on every page.
  await setlistMenu(dana.page, 'Harbor Night Set', 'Stage setlist');
  await dana.page.waitForSelector('#oot-stage .stg-canvas');
  assert.match(await dana.page.innerText('#oot-stage .stg-count'), /^2 pages · Published rev 2 · /);
  assert.equal(await dana.page.isChecked('#oot-stage .stg-inc[data-k="myCues"]'), false, 'private cues are off by default');
  await shot(dana.page, 'sp1-stage-preview');
  const pages = await download(dana.page, '#oot-stage .stg-dl', 2);
  assert.equal(pages.length, 2);
  for (const p of pages) { assert.match(path.basename(p), /^ALPHA-Crew-Harbor-Night-Set-rev2-print-p[12]\.png$/); assert.deepEqual(pngSize(p), { w: 2550, h: 3300 }); }
  const [txt] = await download(dana.page, '#oot-stage .stg-txt');
  const t = fs.readFileSync(txt, 'utf8');
  assert.match(t, /^ALPHA Crew · Harbor Night · Fri, .*\nPublished rev 2 · /);
  assert.match(t, /\n1\. Last Call {2}\[D\]/);
  assert.match(t, /— SET 2 —/); assert.match(t, /— ENCORE —\n24\. Goodnight {2}\[A\]/);
  assert.ok(!/Watch Avery/.test(t), 'no private cue in the band export');
  const [csv] = await download(dana.page, '#oot-stage .stg-csv');
  const c = fs.readFileSync(csv, 'utf8');
  assert.match(c, /^Band,ALPHA Crew\r\nGig,Harbor Night\r\n/); assert.match(c, /Version,"Published rev 2 · /); assert.match(c, /\r\n1,Set 1,Last Call,D,/);
  // Her own copy, with her cue, is labelled as hers.
  await dana.page.check('#oot-stage .stg-inc[data-k="myCues"]');
  await dana.page.click('#oot-stage .stg-fmt[data-v="phone"]');
  assert.match(await dana.page.innerText('#oot-stage'), /This copy includes your private cues/);
  const phone = await download(dana.page, '#oot-stage .stg-dl');
  // A multi-page phone export downloads its pages together; their order can vary, so find page 1 by name.
  const p1 = phone.find((f) => /-p1\.png$/.test(f)) || phone[0];
  assert.match(path.basename(p1), /-rev2-MY-COPY-phone-p1\.png$/);
  assert.deepEqual(pngSize(p1), { w: 1080, h: 1920 });
  // The show view uses the published version.
  await J.openGig(dana.page, F);
  await gigMenu(dana.page, 'Open show view');
  await dana.page.waitForFunction(() => /Published rev 2/.test((document.querySelector('#oot-show .sv-rev') || {}).textContent || ''), null, { timeout: 15000 });
  assert.match(await dana.page.innerText('#oot-show .sv-songs'), /^1\. Last Call D/);
  for (const s of [avery, dana]) await s.ctx.close();
});
