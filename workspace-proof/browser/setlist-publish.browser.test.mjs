// Browser tests: a working setlist vs the published one musicians play; stage exports carry
// their version (local emulators, fictional people; everything through the screens).
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build;
//   - Calendar months change with a mouse drag (a swipe on phones);
//   - setlist reorder uses Playwright's dragTo on the grip (a finger drag on phones);
//   - downloads are saved by Playwright (a phone saves to Files/Downloads);
//   - Printable setlist → Print: window.print is stubbed to record the call (the phone's print screen can't be driven
//     from a test), and page.emulateMedia({ media: 'print' }) shows what the printer gets;
//   - light mode for screenshots is switched with the app's own toggleDarkMode through page.evaluate.
//
// OOT_THREE_SHOTS=<dir> saves dark and light screenshots of the Print button and the print-media screenshot there.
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
  if (label === 'Stage mode') return page.locator('#sll .sl-stage-go').first().click();   // its own button, under the setlist's title
  await page.locator('.setlist-expanded-kebab').first().click();
  // MENU-DIM-FLASH (Dec 24): items that load before their sheet opens keep the menu up until the sheet (or a note) is
  // there: every frame from the tap shows the menu, the sheet or the note, never the bare page. Logged per frame
  // (page code reading the screen; inspection only).
  const watch = /Publish for the gig|Printable setlist|Stage mode/.test(label);
  if (watch) await page.evaluate(() => {
    const L = window.__menuFrames = { frames: 0, bare: 0, done: false }, t0 = performance.now();
    const shown = (el) => !!el && el.isConnected && el.getClientRects().length > 0;
    const tick = () => {
      const menu = document.getElementById('setlist-expanded-action-backdrop');
      const sheet = ['oot-pub', 'oot-stage', 'oot-stagemode'].some((id) => shown(document.getElementById(id)));
      const t = document.getElementById('app-toast'), note = !!t && t.style.display !== 'none';
      L.frames++;
      if (!menu && !sheet && !note) L.bare++;
      if (((sheet || note) && !menu) || performance.now() - t0 > 4000) { L.done = true; return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.locator('button.songs-sheet-btn', { hasText: label }).first().click();
  if (watch) {
    await page.waitForFunction(() => window.__menuFrames.done, null, { timeout: 10000 });
    const L = await page.evaluate(() => window.__menuFrames);
    assert.equal(L.bare, 0, `MENU-DIM-FLASH: no bare frame between the menu and ${label}: ` + JSON.stringify(L));
  }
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
const SHOTS = process.env.OOT_THREE_SHOTS || '';
/** Dark then light screenshots of one element (light via toggleDarkMode, named above), ending in dark. */
async function themeShots(page, sel, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const mode of ['dark', 'light']) {
    await page.evaluate((m) => { if (document.body.classList.contains('light') !== (m === 'light')) window.toggleDarkMode(); for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } }, mode);
    await page.locator(sel).first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS, name + '-' + mode + '.png') });
  }
  await page.evaluate(() => { if (document.body.classList.contains('light')) window.toggleDarkMode(); });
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

  // Publish revision 1 → Dana's Got it.
  await setlistMenu(avery.page, 'Harbor Night Set', 'Publish for the gig');
  await avery.page.waitForSelector('#oot-pub .pub-summary');
  assert.match(await avery.page.innerText('#oot-pub .pub-summary'), /First published version: 24 songs/);
  await avery.page.click('#oot-pub .pub-save');
  await waitForToast(avery.page, (t) => t.text === 'Published revision 1 — sent to 1');
  await J.openTab(dana.page, 'home', '#oot-home-notices');
  assert.match(await dana.page.innerText('#oot-home-notices'), /New setlist: Harbor Night Set \(revision 1\)/);
  await dana.page.click('#oot-home-notices'); await dana.page.click('#oot-notice-sheet .ns-open');
  await dana.page.waitForSelector('#oot-gc-box .gc-ack', { timeout: 20000 });
  // A setlist notice says so; it isn't a gig change. Revision 1 is a new setlist, not an update (appfix-g).
  assert.match(await dana.page.innerText('#oot-gc-box .gc-kicker'), /^NEW SETLIST · FROM /);
  assert.doesNotMatch(await dana.page.innerText('#oot-home-notices'), /Setlist updated/);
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
  // Publish revision 2: the summary in musician language.
  await setlistMenu(avery.page, 'Harbor Night Set', 'Publish for the gig');
  await avery.page.waitForSelector('#oot-pub .pub-summary');
  const summary = await avery.page.innerText('#oot-pub .pub-summary');
  assert.match(summary, /Last Call moved to the opener/);
  assert.match(summary, /Valerie changed from G to A/);
  await shot(avery.page, 'sp1-publish-rev2');
  await avery.page.click('#oot-pub .pub-save');
  await waitForToast(avery.page, (t) => t.text === 'Published revision 2 — sent to 1');
  pubs = Object.values(await listDocs(testEnv, `bands/${A}/setlistPubs`)).sort((a, b) => a.rev - b.rev);
  assert.deepEqual(pubs.map((p) => p.rev), [1, 2]);
  const notices = Object.values(await listDocs(testEnv, `bands/${A}/gigNotices`)).filter((n) => n.kind === 'setlist');
  assert.equal(notices.length, 2);
  assert.ok(notices.find((n) => /revision 1/.test(n.title)).supersededBy, 'rev 1 notice replaced');
  assert.equal(notices.find((n) => /revision 2/.test(n.title)).ackAt, null, 'rev 2 needs its own Got it');
  // Dana sees what changed.
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  await dana.page.waitForFunction(() => /Setlist updated: Harbor Night Set \(revision 2\)/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 15000 });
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
  await setlistMenu(dana.page, 'Harbor Night Set', 'Printable setlist');
  await dana.page.waitForSelector('#oot-stage .stg-canvas');
  assert.match(await dana.page.innerText('#oot-stage .stg-count'), /^2 pages · Published revision 2 · /);
  assert.equal(await dana.page.isChecked('#oot-stage .stg-inc[data-k="myCues"]'), false, 'private cues are off by default');
  await shot(dana.page, 'sp1-stage-preview');
  const pages = await download(dana.page, '#oot-stage .stg-dl', 2);
  assert.equal(pages.length, 2);
  for (const p of pages) { assert.match(path.basename(p), /^ALPHA-Crew-Harbor-Night-Set-revision-2-print-p[12]\.png$/); assert.deepEqual(pngSize(p), { w: 2550, h: 3300 }); }
  const [txt] = await download(dana.page, '#oot-stage .stg-txt');
  const t = fs.readFileSync(txt, 'utf8');
  assert.match(t, /^ALPHA Crew · Harbor Night · Fri, .*\nPublished revision 2 · /);
  assert.match(t, /\n1\. Last Call {2}\[D\]/);
  assert.match(t, /— SET 2 —/); assert.match(t, /— ENCORE —\n24\. Goodnight {2}\[A\]/);
  assert.ok(!/Watch Avery/.test(t), 'no private cue in the band export');
  const [csv] = await download(dana.page, '#oot-stage .stg-csv');
  const c = fs.readFileSync(csv, 'utf8');
  assert.match(c, /^Band,ALPHA Crew\r\nGig,Harbor Night\r\n/); assert.match(c, /Version,"Published revision 2 · /); assert.match(c, /\r\n1,Set 1,Last Call,D,/);
  // STAGE-PRINT: Print opens the phone's print screen (window.print is stubbed to record the call: a test can't
  // press a printer's buttons). The print copy is every song, both set breaks, the band, gig and version on each
  // page, black on white, and none of the app.
  assert.deepEqual(await dana.page.$$eval('#oot-stage .oot-view-actions .oot-view-action', (bs) => bs.map((b) => b.textContent)), ['🖨 Print', 'Save as pictures', 'Text (.txt)', 'Spreadsheet (.csv)']);
  await themeShots(dana.page, '#oot-stage .oot-view-actions', 'stage-print-buttons');
  await dana.page.evaluate(() => { window.__printCalls = 0; window.print = () => { window.__printCalls++; }; });   // shortcut: window.print stubbed (named above)
  await dana.page.click('#oot-stage .stg-print');
  assert.equal(await dana.page.evaluate(() => window.__printCalls), 1, 'Print opened the print screen once');
  await dana.page.emulateMedia({ media: 'print' });
  const pr = await dana.page.evaluate(() => {
    const vis = (el) => !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
    const root = document.getElementById('oot-stage-print');
    const chrome = Array.from(document.body.children).filter((e) => e !== root && vis(e)).map((e) => e.id || e.className || e.tagName);
    const song = root.querySelector('.sp-song');
    const cs = getComputedStyle(song);
    return { visible: vis(root), text: root.innerText, pages: root.querySelectorAll('.sp-page').length, heads: Array.from(root.querySelectorAll('.sp-title')).map((e) => e.textContent), revs: Array.from(root.querySelectorAll('.sp-rev')).map((e) => e.textContent),
      songs: Array.from(root.querySelectorAll('.sp-song')).filter(vis).map((e) => e.querySelector('.sp-t').textContent), sections: Array.from(root.querySelectorAll('.sp-sec')).map((e) => e.textContent),
      chrome, color: cs.color, bg: getComputedStyle(document.body).backgroundColor, fontPx: parseFloat(cs.fontSize) };
  });
  assert.ok(pr.visible, 'the print copy shows in print');
  assert.deepEqual(pr.chrome, [], 'no app chrome in print: only the print copy shows');
  assert.equal(pr.pages, 2);
  assert.deepEqual(pr.songs, pubs[1].songs.filter((x) => !x.divider).map((x) => x.t), 'all 24 songs, in the published (rev 2) order');
  assert.equal(pr.songs[0], 'Last Call');
  assert.equal(pr.songs.length, 24);
  assert.ok(pr.sections.includes('SET 2') && pr.sections.includes('ENCORE'), 'set breaks: ' + pr.sections.join(', '));
  for (const h of pr.heads) assert.match(h, /^ALPHA Crew · Harbor Night · Fri, /);
  for (const r of pr.revs) assert.match(r, /^Published revision 2 · /);
  assert.match(pr.text, /Page 2 of 2 · Published revision 2 · /);
  assert.ok(!/Watch Avery/.test(pr.text), 'no private cue in the printed band copy');
  assert.equal(pr.color, 'rgb(0, 0, 0)'); assert.equal(pr.bg, 'rgb(255, 255, 255)');
  assert.ok(pr.fontPx >= 26, 'large type: ' + pr.fontPx + 'px');
  if (SHOTS) await dana.page.screenshot({ path: path.join(SHOTS, 'stage-print-media.png'), fullPage: true });
  await dana.page.emulateMedia({ media: 'screen' });
  assert.equal(await dana.page.evaluate(() => getComputedStyle(document.getElementById('oot-stage-print')).display), 'none', 'the print copy never shows on screen');
  await dana.page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  assert.equal(await dana.page.evaluate(() => document.body.classList.contains('oot-stage-printing')), false, 'printing over: the app is back for any other print');
  // Her own copy, with her cue, is labelled as hers.
  await dana.page.check('#oot-stage .stg-inc[data-k="myCues"]');
  await dana.page.click('#oot-stage .stg-fmt[data-v="phone"]');
  assert.match(await dana.page.innerText('#oot-stage'), /This copy includes your private cues/);
  const phone = await download(dana.page, '#oot-stage .stg-dl');
  // A multi-page phone export downloads its pages together; their order can vary, so find page 1 by name.
  const p1 = phone.find((f) => /-p1\.png$/.test(f)) || phone[0];
  assert.match(path.basename(p1), /-revision-2-MY-COPY-phone-p1\.png$/);
  assert.deepEqual(pngSize(p1), { w: 1080, h: 1920 });
  // The show view uses the published version.
  await J.openGig(dana.page, F);
  await gigMenu(dana.page, 'Open show view');
  await dana.page.waitForFunction(() => /Published revision 2/.test((document.querySelector('#oot-show .sv-rev') || {}).textContent || ''), null, { timeout: 15000 });
  assert.match(await dana.page.innerText('#oot-show .sv-songs'), /^1\. Last Call D/);
  for (const s of [avery, dana]) await s.ctx.close();
});

// ── SDV1 (SETLIST-DRAFT-VISIBLE): musicians see what was sent, not the leader's unsent edits ──
// Shortcuts beyond the ones named at the top of this file:
//   - page.evaluate only reads the screen (is light mode on?) and hides the toast before a screenshot;
//   - an init script on Sam's phone records the Setlists song counts as they're drawn (observation only:
//     it proves the unsent draft never flashed before the sent version loaded);
//   - SDV_SHOTS=<dir> saves the dark and light screenshots there.
const SDV_SHOTS = process.env.SDV_SHOTS || '';
async function sdvShot(page, name) {
  if (!SDV_SHOTS) return;
  fs.mkdirSync(SDV_SHOTS, { recursive: true });
  await page.evaluate(() => { const t = document.getElementById('app-toast'); if (t) t.style.display = 'none'; });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(SDV_SHOTS, name + '.png') });
  await page.evaluate(() => { const t = document.getElementById('app-toast'); if (t) t.style.display = ''; });
}
async function setLight(page, on) {
  if (await page.evaluate(() => document.body.classList.contains('light')) === on) return;
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('button:visible', { hasText: 'Display mode' }).click();
  await page.click('#mode-btn');
  await page.waitForFunction((v) => document.body.classList.contains('light') === v, on);
  await page.locator('#display-mode-modal.on [onclick*="clM"]').first().click().catch(() => page.keyboard.press('Escape'));
}
/** Setlists → open the named setlist (as a tap would); returns its song titles in order. */
async function openSetlist(page, name) {
  await J.openTab(page, 'sets', '#sll .slc');
  const card = page.locator('#sll .slc', { hasText: name }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await page.waitForSelector('#sll .setlist-expanded-panel .setlist-expanded-title', { timeout: 15000 });
  return page.$$eval('#sll .setlist-expanded-panel .setlist-expanded-title', (els) => els.map((e) => e.textContent.trim()));
}
const sentLine = (page) => page.$$eval('#sll .slc.expanded-setlist-header .sl-sent', (els) => els.map((e) => e.textContent.trim()).join(' | '));

test('SDV1 a musician sees the sent setlist, not the leader\'s unsent reorder, on Setlists, Printable setlist and the show page; after rev 2 the new order; never-sent says so', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday();
  const pat = await J.phone('SDV1-pat');
  await J.startBand(pat, 'Pat Lead', 'pat@sdv.example.test', 'SDV Lanterns');
  const sam = await J.phone('SDV1-sam', [], () => {
    // Observation only: every Setlists song count drawn on Sam's phone.
    window.__slTimes = [];
    document.addEventListener('DOMContentLoaded', () => {
      new MutationObserver(() => { document.querySelectorAll('#sll .sl-time').forEach((e) => window.__slTimes.push(e.textContent)); })
        .observe(document.body, { childList: true, subtree: true });
    });
  });
  await J.join(sam, await J.inviteLink(pat.page), 'Sam Strings', 'sam@sdv.example.test', 'SDV Lanterns');
  const B = await bandId('SDV Lanterns');

  await J.openTab(pat.page, 'songs', '#library-list');
  for (const [t, k] of [['Valerie', 'G'], ['Midnight Ferry', 'E'], ['Harbor Static', 'C'], ['Last Call', 'D'], ['Goodnight', 'A']]) await addSong(pat.page, t, k);
  await J.addGig(pat.page, { months: F.months, day: F.day, name: 'Lantern Night', venue: 'Harbor Lights Supper Club', loadin: '5:30', settime: '8' });
  await J.openTab(pat.page, 'sets', '#setlists-menu-btn');
  await pat.page.click('#setlists-menu-btn');
  await pat.page.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await pat.page.fill('#r636-setlist-name', 'Lantern Set');
  const opt = await pat.page.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Lantern Night/.test(x[1])));
  await pat.page.selectOption('#r636-setlist-gig', opt[0]);
  await pat.page.click('#r636-create-save');
  await waitForToast(pat.page, (t) => t.text === 'Linked setlist created');
  await pat.page.click('#r639-empty-add-songs');
  const REV1 = ['Valerie', 'Midnight Ferry', 'Harbor Static', 'Last Call'];
  await pick(pat.page, REV1);
  await pat.page.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 4, null, { timeout: 15000 });
  await pat.page.click('.setlist-edit-x-r886');

  // Never sent: Sam still sees the songs, clearly labelled as a draft.
  assert.deepEqual(await openSetlist(sam.page, 'Lantern Set'), REV1);
  await sam.page.waitForFunction(() => /Draft · not sent yet — may change/.test((document.querySelector('#sll .slc.expanded-setlist-header .sl-sent') || {}).textContent || ''), null, { timeout: 15000 });
  assert.equal(await sentLine(sam.page), 'Draft · not sent yet — may change');
  await sdvShot(sam.page, 'sdv1-sam-never-sent-dark');
  await setLight(sam.page, true);
  await openSetlist(sam.page, 'Lantern Set');
  await sdvShot(sam.page, 'sdv1-sam-never-sent-light');
  await setLight(sam.page, false);
  // Printable setlist before the first send: the draft, labelled as one (as before).
  await setlistMenu(sam.page, 'Lantern Set', 'Printable setlist');
  await sam.page.waitForSelector('#oot-stage .stg-canvas');
  assert.match(await sam.page.innerText('#oot-stage .stg-count'), /WORKING DRAFT — not published/);
  await sam.page.click('#oot-stage .stg-close');
  // …and Share setlist sends the draft with its label.
  await setlistMenu(sam.page, 'Lantern Set', 'Share setlist');
  await sam.page.waitForSelector('#oot-share-pv .spv-text');
  const unsentText = await sam.page.innerText('#oot-share-pv .spv-text');
  assert.match(unsentText, /\nDraft · not sent yet — may change\n1\. Valerie/);
  await sdvShot(sam.page, 'sdv1-sam-share-never-sent-dark');
  await sam.page.click('#oot-share-pv .spv-close');

  // Pat publishes rev 1.
  await setlistMenu(pat.page, 'Lantern Set', 'Publish for the gig');
  await pat.page.waitForSelector('#oot-pub .pub-summary');
  await pat.page.click('#oot-pub .pub-save');
  await waitForToast(pat.page, (t) => t.text === 'Published revision 1 — sent to 1');
  await sam.page.waitForFunction(() => !document.querySelector('#sll .slc.expanded-setlist-header .sl-sent'), null, { timeout: 15000 });

  // Pat reorders (Last Call to the opener) and adds Goodnight, without publishing.
  await setlistMenu(pat.page, 'Lantern Set', /Rename \/ Reorder|Reorder songs/);
  await pat.page.waitForSelector('#ssl .sr .grip', { state: 'visible' });
  await dragSong(pat.page, 3, 0);
  await pat.page.click('#sl-save-order-icon');
  await waitForToast(pat.page, (t) => isSuccess(t) && t.text === 'Setlist order saved');
  await pat.page.click('.setlist-edit-x-r886').catch(() => {});
  await setlistMenu(pat.page, 'Lantern Set', 'Add Song to Setlist');
  await pick(pat.page, ['Goodnight']);
  await pat.page.waitForTimeout(1200);
  await pat.page.click('.setlist-edit-x-r886').catch(() => {});
  const DRAFT = ['Last Call', 'Valerie', 'Midnight Ferry', 'Harbor Static', 'Goodnight'];
  // Pat (the leader) keeps the working draft, with no line.
  assert.deepEqual(await openSetlist(pat.page, 'Lantern Set'), DRAFT);
  assert.equal(await sentLine(pat.page), '');
  // Pat's Printable setlist offers both versions, the sent one named by its number.
  await setlistMenu(pat.page, 'Lantern Set', 'Printable setlist');
  await pat.page.waitForSelector('#oot-stage .stg-canvas');
  assert.deepEqual(await pat.page.$$eval('#oot-stage .stg-src', (bs) => bs.map((b) => b.textContent)), ['Published revision 1', 'Working draft']);
  await sdvShot(pat.page, 'sdv1-pat-stage-two-versions-dark');
  await pat.page.click('#oot-stage .stg-close');

  // Sam: still rev 1 everywhere, plus the quiet line.
  await sam.page.waitForFunction(() => /is editing/.test((document.querySelector('#sll .slc.expanded-setlist-header .sl-sent') || {}).textContent || ''), null, { timeout: 15000 });
  assert.deepEqual(await openSetlist(sam.page, 'Lantern Set'), REV1);
  assert.equal(await sentLine(sam.page), 'Pat is editing — you\'re seeing revision 1 until the changes are sent.');
  assert.match(await sam.page.innerText('#sll .slc.expanded-setlist-header .sl-time'), /^4 songs/);
  await sdvShot(sam.page, 'sdv1-sam-editing-dark');
  await setLight(sam.page, true);
  await openSetlist(sam.page, 'Lantern Set');
  await sdvShot(sam.page, 'sdv1-sam-editing-light');
  await setLight(sam.page, false);
  // A fresh load: the unsent draft (5 songs) is never drawn on the way to the sent version.
  await sam.page.reload();
  await J.homeShows(sam.page, 'SDV Lanterns');
  assert.deepEqual(await openSetlist(sam.page, 'Lantern Set'), REV1);
  const drawn = await sam.page.evaluate(() => window.__slTimes.slice());
  assert.ok(!drawn.some((t) => /^5 songs/.test(t)), 'the draft never flashed: ' + JSON.stringify(drawn.slice(0, 12)));
  // Printable setlist: rev 1 and no Working draft choice.
  await setlistMenu(sam.page, 'Lantern Set', 'Printable setlist');
  await sam.page.waitForSelector('#oot-stage .stg-canvas');
  assert.equal(await sam.page.locator('#oot-stage .stg-src[data-v="draft"]').count(), 0, 'no Working draft button for a musician');
  assert.match(await sam.page.innerText('#oot-stage .stg-count'), /^1 page · Published revision 1 · /);
  await sdvShot(sam.page, 'sdv1-sam-stage-rev1-dark');
  await sam.page.click('#oot-stage .stg-close');
  // Share setlist (SETLIST-SHARE-DRAFT): the message and band chat carry rev 1, not Pat's unsent order.
  const songOrder = (txt) => txt.split('\n').map((l) => (l.match(/^\d+\. (.+?)(?: \(|$)/) || [])[1]).filter(Boolean);
  await setlistMenu(sam.page, 'Lantern Set', 'Share setlist');
  await sam.page.waitForSelector('#oot-share-pv .spv-text');
  const shared = await sam.page.innerText('#oot-share-pv .spv-text');
  assert.deepEqual(songOrder(shared), REV1, 'the shared text is the sent order: ' + shared);
  assert.ok(!/not sent yet/.test(shared), 'a sent setlist has no draft label');
  assert.match(await sam.page.innerText('#oot-share-pv .spv-scope'), /\(4 songs\)/);
  await sdvShot(sam.page, 'sdv1-sam-share-rev1-dark');
  await sam.page.click('#oot-share-pv .spv-chat');
  await waitForToast(sam.page, (t) => t.text === 'Sent to Band Chat');
  await sam.page.waitForTimeout(800);
  const posted = Object.values(await listDocs(testEnv, `bands/${B}/messages`)).filter((m) => /^setlist:/.test(m.shareType || ''));
  assert.equal(posted.length, 1);
  assert.deepEqual(songOrder(posted[0].txt), REV1, 'band chat gets the sent order');
  // Read-only: the musician's open setlist has no drag grips or editor.
  assert.equal(await sam.page.locator('#sll .grip, #se:visible').count(), 0);
  // The show page agrees.
  await J.openGig(sam.page, F);
  await gigMenu(sam.page, 'Open show view');
  await sam.page.waitForFunction(() => /Published revision 1/.test((document.querySelector('#oot-show .sv-rev') || {}).textContent || ''), null, { timeout: 15000 });
  assert.match(await sam.page.innerText('#oot-show .sv-songs'), /^1\. Valerie/);
  await sdvShot(sam.page, 'sdv1-sam-show-rev1-dark');
  await sam.page.click('#oot-show .sv-close');

  // Pat publishes rev 2: Sam sees the new order, no line, and gets the notice.
  await setlistMenu(pat.page, 'Lantern Set', 'Publish for the gig');
  await pat.page.waitForSelector('#oot-pub .pub-summary');
  await pat.page.click('#oot-pub .pub-save');
  await waitForToast(pat.page, (t) => t.text === 'Published revision 2 — sent to 1');
  await J.openTab(sam.page, 'home', '#home-menu-btn');
  await sam.page.waitForFunction(() => /Setlist updated: Lantern Set \(revision 2\)/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 15000 });
  assert.deepEqual(await openSetlist(sam.page, 'Lantern Set'), DRAFT);
  assert.equal(await sentLine(sam.page), '');
  await sdvShot(sam.page, 'sdv1-sam-rev2-dark');
  await setLight(sam.page, true);
  await openSetlist(sam.page, 'Lantern Set');
  await sdvShot(sam.page, 'sdv1-sam-rev2-light');
  await setlistMenu(sam.page, 'Lantern Set', 'Printable setlist');
  await sam.page.waitForSelector('#oot-stage .stg-canvas');
  assert.match(await sam.page.innerText('#oot-stage .stg-count'), /Published revision 2 · /);
  await sdvShot(sam.page, 'sdv1-sam-stage-rev2-light');
  await sam.page.click('#oot-stage .stg-close');
  await setLight(sam.page, false);
  const pubs = Object.values(await listDocs(testEnv, `bands/${B}/setlistPubs`)).sort((a, b) => a.rev - b.rev);
  assert.deepEqual(pubs.map((p) => p.songs.filter((x) => !x.divider).map((x) => x.t)), [REV1, DRAFT]);
  for (const s of [pat, sam]) await s.ctx.close();
});

// ── SP2: a revision sent to only some bandmates. Everyone sees it on Setlists; only the ticked get the notice. ──
// Shortcuts beyond those at the top of this file: page.evaluate reads light mode, the recorded toasts and hides the
// toast before a screenshot (sdvShot); SDV_SHOTS=<dir> saves the screenshots.
test('SP2 Publish to some bandmates: Pat unticks Sam and publishes revision 2; Sam gets no notice but sees revision 2 on Setlists; Lee, ticked, gets it', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday();
  const pat = await J.phone('SP2-pat');
  await J.startBand(pat, 'Pat Lead', 'pat@sp2.example.test', 'SP2 Harbor');
  const sam = await J.phone('SP2-sam');
  await J.join(sam, await J.inviteLink(pat.page), 'Sam Strings', 'sam@sp2.example.test', 'SP2 Harbor');
  const lee = await J.phone('SP2-lee');
  await J.join(lee, await J.inviteLink(pat.page), 'Lee Drums', 'lee@sp2.example.test', 'SP2 Harbor');
  const B = await bandId('SP2 Harbor');
  const roster = await listDocs(testEnv, `bands/${B}/members`);
  const idOf = (name) => Object.entries(roster).find(([, m]) => m.name === name)[0];

  await J.openTab(pat.page, 'songs', '#library-list');
  for (const [t, k] of [['Valerie', 'G'], ['Midnight Ferry', 'E'], ['Last Call', 'D']]) await addSong(pat.page, t, k);
  await J.addGig(pat.page, { months: F.months, day: F.day, name: 'Pier Night', venue: 'Pier Pavilion', loadin: '6', settime: '9' });
  await J.openTab(pat.page, 'sets', '#setlists-menu-btn');
  await pat.page.click('#setlists-menu-btn');
  await pat.page.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await pat.page.fill('#r636-setlist-name', 'Pier Set');
  const opt = await pat.page.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Pier Night/.test(x[1])));
  await pat.page.selectOption('#r636-setlist-gig', opt[0]);
  await pat.page.click('#r636-create-save');
  await waitForToast(pat.page, (t) => t.text === 'Linked setlist created');
  await pat.page.click('#r639-empty-add-songs');
  await pick(pat.page, ['Valerie', 'Midnight Ferry', 'Last Call']);
  await pat.page.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 3, null, { timeout: 15000 });
  await pat.page.click('.setlist-edit-x-r886');

  // Revision 1: the list says "All 2 bandmates", both ticked.
  await setlistMenu(pat.page, 'Pier Set', 'Publish for the gig');
  await pat.page.waitForSelector('#oot-pub .ow-count');
  assert.equal(await pat.page.innerText('#oot-pub .ow-count'), 'All 2 bandmates');
  assert.equal(await pat.page.innerText('#oot-pub .pub-save'), 'Publish revision 1');
  await pat.page.click('#oot-pub .pub-save');
  await waitForToast(pat.page, (t) => t.text === 'Published revision 1 — sent to 2');

  // Last Call to the opener, then Publish: Select none, then only Lee.
  await setlistMenu(pat.page, 'Pier Set', /Rename \/ Reorder|Reorder songs/);
  await pat.page.waitForSelector('#ssl .sr .grip', { state: 'visible' });
  await dragSong(pat.page, 2, 0);
  await pat.page.click('#sl-save-order-icon');
  await waitForToast(pat.page, (t) => isSuccess(t) && t.text === 'Setlist order saved');
  await pat.page.click('.setlist-edit-x-r886').catch(() => {});
  await setlistMenu(pat.page, 'Pier Set', 'Publish for the gig');
  await pat.page.waitForSelector('#oot-pub .ow-count');
  await pat.page.click('#oot-pub .ow-all[data-all="0"]');
  assert.equal(await pat.page.innerText('#oot-pub .ow-count'), '0 of 2');
  assert.equal(await pat.page.innerText('#oot-pub .pub-save'), 'Publish revision 2 without telling anyone');
  await sdvShot(pat.page, 'sp2-publish-nobody-dark');
  await pat.page.check(`#oot-pub input.gc-r[value="${idOf('Lee Drums')}"]`);
  assert.equal(await pat.page.innerText('#oot-pub .ow-count'), '1 of 2');
  assert.equal(await pat.page.innerText('#oot-pub .pub-save'), 'Publish revision 2');
  assert.equal(await pat.page.isChecked(`#oot-pub input.gc-r[value="${idOf('Sam Strings')}"]`), false);
  await sdvShot(pat.page, 'sp2-publish-lee-only-dark');
  await setLight(pat.page, true);
  await setlistMenu(pat.page, 'Pier Set', 'Publish for the gig');
  await pat.page.waitForSelector('#oot-pub .ow-count');
  await pat.page.uncheck(`#oot-pub input.gc-r[value="${idOf('Sam Strings')}"]`);
  assert.equal(await pat.page.innerText('#oot-pub .ow-count'), '1 of 2');
  await sdvShot(pat.page, 'sp2-publish-lee-only-light');
  await pat.page.click('#oot-pub .pub-save');
  await waitForToast(pat.page, (t) => t.text === 'Published revision 2 — sent to 1');
  await setLight(pat.page, false);

  const notices = Object.values(await listDocs(testEnv, `bands/${B}/gigNotices`)).filter((n) => /revision 2/.test(n.title));
  assert.deepEqual(notices.map((n) => String(n.to)), [idOf('Lee Drums')], 'only Lee is told about revision 2');
  // Lee gets the notice.
  await J.openTab(lee.page, 'home', '#home-menu-btn');
  await lee.page.waitForFunction(() => /Setlist updated: Pier Set \(revision 2\)/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 15000 });
  // Sam: no notice for revision 2, but Setlists has it.
  assert.deepEqual(await openSetlist(sam.page, 'Pier Set'), ['Last Call', 'Valerie', 'Midnight Ferry']);
  assert.equal(await sentLine(sam.page), '');
  await J.openTab(sam.page, 'home', '#home-menu-btn');
  await sam.page.waitForTimeout(1500);
  assert.ok(!/revision 2/.test((await sam.page.locator('#oot-home-notices').innerText().catch(() => '')) || ''), 'no Home notice for Sam');
  const samToasts = await sam.page.evaluate(() => (window.__toasts || []).map((t) => t.text));
  assert.ok(!samToasts.some((t) => /revision 2/.test(t)), 'no notice toast for Sam: ' + JSON.stringify(samToasts));
  for (const s of [pat, sam, lee]) await s.ctx.close();
});

// NOTICE-REPLACE-WRONG (beta plan, Dec 20). Load-in moves, then the setlist is published, then the set time moves. The
// time change must replace the stale load-in notice, not the setlist notice: Dana's Home shows the new setlist and the
// latest gig change, and the old load-in is gone.
test('SP3 a gig change after a setlist publish replaces the earlier gig change, never the setlist notice', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday();
  const avery = await J.phone('SP3-avery');
  await J.startBand(avery, 'Avery Alpha', 'avery@alpha.example.test', 'ALPHA Crew');
  const dana = await J.phone('SP3-dana');
  await J.join(dana, await J.inviteLink(avery.page), 'Dana Both', 'dana@example.test', 'ALPHA Crew');
  const A = await bandId('ALPHA Crew');
  await J.openTab(avery.page, 'songs', '#library-list');
  for (const [t, k] of [['Valerie', 'G'], ['Last Call', 'D']]) await addSong(avery.page, t, k);
  await J.addGig(avery.page, { months: F.months, day: F.day, name: 'Harbor Night', venue: 'Harbor Lights Supper Club', loadin: '5:30', settime: '8' });
  const change = async (field, value, sent) => {
    await J.openGig(avery.page, F);
    await gigMenu(avery.page, 'Send a gig change');
    await avery.page.fill(`#oot-gc .gc-f[data-k="${field}"]`, value);
    await avery.page.locator(`#oot-gc .gc-f[data-k="${field}"]`).blur();
    const t0 = await avery.page.evaluate(() => Date.now());
    await avery.page.click('#oot-gc .gc-save');
    await waitForToast(avery.page, (t) => t.at >= t0 && t.text.startsWith(sent), 20000);
  };
  // 1) Load-in 5:30 → 5:00.
  await change('loadin', '5:00', 'Change saved — notice sent to 1');
  // 2) The setlist is published for the gig.
  await J.openTab(avery.page, 'sets', '#setlists-menu-btn');
  await avery.page.click('#setlists-menu-btn');
  await avery.page.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await avery.page.fill('#r636-setlist-name', 'Harbor Night Set');
  const opt = await avery.page.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Harbor Night/.test(x[1])));
  await avery.page.selectOption('#r636-setlist-gig', opt[0]);
  await avery.page.click('#r636-create-save');
  await waitForToast(avery.page, (t) => t.text === 'Linked setlist created');
  await avery.page.click('#r639-empty-add-songs');
  await pick(avery.page, ['Valerie', 'Last Call']);
  await avery.page.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 2, null, { timeout: 15000 });
  await avery.page.click('.setlist-edit-x-r886');
  await setlistMenu(avery.page, 'Harbor Night Set', 'Publish for the gig');
  await avery.page.waitForSelector('#oot-pub .pub-summary');
  await avery.page.click('#oot-pub .pub-save');
  await waitForToast(avery.page, (t) => t.text === 'Published revision 1 — sent to 1');
  // 3) Set time 8 → 9.
  await change('settime', '9', 'Change saved — notice sent to 1');

  const notices = Object.values(await listDocs(testEnv, `bands/${A}/gigNotices`)).sort((a, b) => a.at - b.at);
  assert.deepEqual(notices.map((n) => [n.kind, !!n.supersededBy]), [['change', true], ['setlist', false], ['change', false]],
    'the load-in notice is replaced; the setlist notice stays; the set-time notice is current');
  await J.openTab(dana.page, 'home', '#oot-home-notices');
  assert.match(await dana.page.innerText('#oot-home-notices'), /NEEDS MY ATTENTION 2/);
  await dana.page.click('#oot-home-notices');
  await dana.page.waitForSelector('#oot-notice-sheet');
  const sheet = await dana.page.innerText('#oot-notice-sheet');
  assert.match(sheet, /New setlist: Harbor Night Set/);
  assert.match(sheet, /Show time changed/);
  assert.doesNotMatch(sheet, /Load-in/i, 'the stale load-in notice is gone');
  await avery.ctx.close(); await dana.ctx.close();
});
