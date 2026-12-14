// Browser story SF1: the whole setlist workflow in the practice band, with a finger on a Galaxy-sized phone.
//
// Rich fills "Fictional Fridays Practice" and Dana joins. Practice Set A's ⋮ offers Rename setlist and Reorder songs
// as two working actions. In Reorder songs: a tap on Brown Eyed Girl's ≡ (and a touch the phone cancels) leaves no
// floating row and the list where it was; dragging it up moves it; × asks before discarding; Save order keeps it,
// and the order survives a reload. A set break goes after a chosen song, shows as a divider (no number, album art
// or YouTube, not counted), and is moved later with a drag. Shared to band chat, Dana opens it and sees the same
// songs and breaks in the same order. The CSV that would be emailed is checked byte for byte.
//
// Shortcuts (named, per CLAUDE.md): `?accounts=1`, the emulator test build and `samples=1` (stands for the staging
// build's flag that offers Fill practice band); touch is sent through Chrome's touch input (CDP
// Input.dispatchTouchEvent), which produces the same touch and pointer events a finger does; the phone's share sheet
// is replaced by a stand-in that records the file it would hand to Gmail (navigator.share); positions and orders
// are read with page.evaluate.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { homeMenuItem, journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Fridays Practice';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_SETLIST_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'setlistflow') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-setlistflow-'));
const SHARE = () => {
  window.__sent = [];
  navigator.canShare = () => true;
  navigator.share = async (d) => {
    const files = d && d.files ? await Promise.all(d.files.map(async (f) => ({ name: f.name, type: f.type, size: f.size, bytes: Array.from(new Uint8Array(await f.arrayBuffer()).slice(0, 3)), text: new TextDecoder('utf-8', { ignoreBOM: true }).decode(await f.arrayBuffer()) }))) : [];
    window.__sent.push({ title: d.title, text: d.text || '', files });
  };
};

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

const hide = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name) => { await hide(page); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const phoneBack = async (page) => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(700); };
const mark = (page) => page.evaluate(() => window.__toasts.length);
async function nextToast(page, m, pred, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { const hit = (await page.evaluate((k) => window.__toasts.slice(k), m)).find(pred); if (hit) return hit; await page.waitForTimeout(100); }
  throw new Error('toast not shown; saw ' + JSON.stringify(await page.evaluate((k) => window.__toasts.slice(k), m)));
}

/** A finger: down at `from`, moving in steps to `to`, up (or cancelled). */
async function finger(page, from, to, { steps = 14, cancel = false, hold = 120 } = {}) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y }] });
  await page.waitForTimeout(hold);
  if (to) for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (to.x - from.x) * i / steps, y: from.y + (to.y - from.y) * i / steps }] });
    await page.waitForTimeout(30);
  }
  if (to) await page.waitForTimeout(250);
  await cdp.send('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [] });
  await cdp.detach();
  await page.waitForTimeout(300);
}
const center = async (loc) => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
/** The editor as drawn: each row's title (or the break's label), the song numbers, and the list's scroll. */
const editor = (page) => page.evaluate(() => ({
  rows: Array.from(document.querySelectorAll('#ssl .sr')).map((r) => r.classList.contains('sr-break') ? '— ' + r.innerText.replace(/[×\s≡]+/g, ' ').trim() + ' —' : (r.querySelector('span[style*="font-size:16px"]') || r).textContent.trim()),
  nums: Array.from(document.querySelectorAll('#ssl .sr')).map((r) => (r.querySelector('.sn') || {}).textContent || ''),
  clones: document.querySelectorAll('.setlist-reorder-drag-clone-r888').length,
  dragging: document.querySelectorAll('#ssl .sr.dragging').length,
  scroll: document.getElementById('ssl').scrollTop
}));
/** The setlist as the Setlists tab shows it (expanded card): songs and breaks, in order. */
const expanded = (page) => page.evaluate(() => Array.from(document.querySelectorAll('.setlist-expanded-panel .setlist-expanded-song, .setlist-expanded-panel .setlist-expanded-break')).map((r) => r.classList.contains('setlist-expanded-break')
  ? { brk: r.textContent.trim(), art: r.querySelectorAll('.song-cover-box,.song-badge-box').length, yt: r.querySelectorAll('.song-youtube-btn').length }
  : { n: (r.querySelector('.setlist-expanded-num') || {}).textContent, t: r.getAttribute('data-title') }));
async function openSetlistCard(page, name) {
  await J.openTab(page, 'sets', '#setlists-menu-btn');
  const card = page.locator('#sll .slc', { hasText: name }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await page.waitForSelector('.setlist-expanded-panel');
}
async function setlistMenu(page, name) {
  await openSetlistCard(page, name);
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.waitForSelector('button.songs-sheet-btn');
  return page.$$eval('button.songs-sheet-btn .songs-sheet-btn-label', (els) => els.map((e) => e.textContent.trim()));
}
const row = (page, title) => page.locator('#ssl .sr', { hasText: title }).first();

test('SF1 setlist: Rename and Reorder are separate; a tap leaves no floating row; drag, Discard?, Save order, reopen; a set break after a chosen song, moved later; shared and opened by Dana in the same order; the CSV a phone would email', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('SF-rich', [], SHARE, CTX), dana = await J.phone('SF-dana', [], null, CTX);
  const page = rich.page, dp = dana.page;
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  await J.join(dana, await J.inviteLink(page), 'Dana', 'dana@example.test', BAND);

  // 1. Two separate, working actions.
  let items = await setlistMenu(page, 'Practice Set A');
  assert.ok(items.includes('Rename setlist') && items.includes('Reorder songs') && !items.includes('Rename / Reorder'), JSON.stringify(items));
  // Rich's tested order (desktop patch, 2ccd829): Add Song, then Reorder songs and Rename setlist at the top, Delete last.
  assert.deepEqual(items.slice(0, 3), ['Add song to setlist', 'Reorder songs', 'Rename setlist'], 'Reorder and Rename near the top: ' + JSON.stringify(items));
  // Sentence case like the rest of the app (appfix-g): no capital after the first word ("Link to gig", not "Link to Gig").
  for (const l of items) assert.doesNotMatch(l, /\s[A-Z][a-z]/, 'sentence case: ' + JSON.stringify(items));
  assert.ok(items.includes('Link to gig') && items.includes('Remove song from setlist'), JSON.stringify(items));
  assert.equal(items[items.length - 1], 'Delete setlist…', 'Delete last: ' + JSON.stringify(items));
  await shot(page, 'sf1-a-setlist-menu');
  await page.locator('button.songs-sheet-btn', { hasText: 'Rename setlist' }).click();
  await page.waitForSelector('#app-prompt', { state: 'visible' });
  await page.fill('#app-prompt-input', 'Practice Set A · Friday');
  let m = await mark(page);
  await page.click('#app-prompt-ok');
  await nextToast(page, m, (t) => t.text === 'Renamed to "Practice Set A · Friday"');
  await page.waitForSelector('#sll .slc:has-text("Practice Set A · Friday")');
  const SET = 'Practice Set A · Friday';

  // 2. Reorder songs: a tap on ≡ and a cancelled touch leave nothing floating; the list stays put.
  await setlistMenu(page, SET);
  await page.locator('button.songs-sheet-btn', { hasText: 'Reorder songs' }).click();
  await page.waitForSelector('#ssl .sr .grip', { state: 'visible' });
  // Its × is top right like every other sheet's, not centred above the setlist name (appfix-g; positions read in the page).
  const xBox = await page.evaluate(() => { const x = document.querySelector('#se .setlist-edit-x-r886').getBoundingClientRect(), t = document.querySelector('#se .setlist-edit-title-r886').getBoundingClientRect(), h = document.querySelector('#se .setlist-edit-hero-r886').getBoundingClientRect(); return { xRight: Math.round(h.right - x.right), xMid: Math.round(x.left + x.width / 2), heroMid: Math.round(h.left + h.width / 2), xBottom: Math.round(x.bottom), titleTop: Math.round(t.top) }; });
  assert.ok(xBox.xRight >= 0 && xBox.xRight <= 16 && xBox.xMid > xBox.heroMid + 60, 'the × is at the top right: ' + JSON.stringify(xBox));
  const start = await editor(page);
  assert.deepEqual(start.rows.slice(0, 6), ['September', 'Superstition', 'Valerie', 'Proud Mary', 'Mustang Sally', 'Brown Eyed Girl']);
  await row(page, 'Brown Eyed Girl').scrollIntoViewIfNeeded();
  const s0 = (await editor(page)).scroll;
  await finger(page, await center(row(page, 'Brown Eyed Girl').locator('.grip')), null);   // tap
  await page.mouse.click(200, 300).catch(() => {});                                       // tap away
  let e = await editor(page);
  assert.deepEqual([e.clones, e.dragging, e.rows.join('|')], [0, 0, start.rows.join('|')], 'a tap leaves no floating row and no change');
  assert.ok(Math.abs(e.scroll - s0) < 2, 'the list stays where it was: ' + s0 + ' → ' + e.scroll);
  const g = await center(row(page, 'Brown Eyed Girl').locator('.grip'));
  await finger(page, g, { x: g.x, y: g.y - 60 }, { cancel: true });                        // the phone cancels the touch mid-drag
  e = await editor(page);
  assert.deepEqual([e.clones, e.dragging, e.rows.join('|')], [0, 0, start.rows.join('|')], 'a cancelled touch leaves no floating row and no change');
  await shot(page, 'sf1-b-after-tap-and-cancel');

  // 3. Drag Brown Eyed Girl up to second place; × asks; Save order keeps it; it survives a reload.
  const lb = await page.locator('#ssl').boundingBox();
  await page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2); await page.mouse.wheel(0, -3000); await page.waitForTimeout(400);   // swipe the list back to the top
  const from = await center(row(page, 'Brown Eyed Girl').locator('.grip'));
  const to = await center(row(page, 'Superstition'));
  await finger(page, from, { x: from.x, y: to.y - 12 });                                   // drop on the top half of Superstition
  e = await editor(page);
  assert.deepEqual(e.rows.slice(0, 3), ['September', 'Brown Eyed Girl', 'Superstition'], JSON.stringify(e.rows));
  assert.deepEqual(e.nums.slice(0, 7), ['1', '2', '3', '4', '5', '6', '7'], 'renumbered');
  assert.equal(e.clones, 0);
  await shot(page, 'sf1-c-dragged');
  await page.click('#se .setlist-edit-x-r886');
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await page.innerText('#app-confirm'), /Discard the new order\?/);
  await page.click('#app-confirm-cancel');                                                  // Keep editing
  assert.deepEqual((await editor(page)).rows.slice(0, 3), ['September', 'Brown Eyed Girl', 'Superstition'], 'kept while editing');
  const saveBox = await page.locator('#sl-save-order-icon').boundingBox();
  assert.ok(saveBox.height >= 48 && saveBox.width > 300 && saveBox.y + saveBox.height <= 770, 'Save order: the full-width primary at the foot: ' + JSON.stringify(saveBox));
  m = await mark(page);
  await page.click('#sl-save-order-icon');
  await nextToast(page, m, (t) => t.text === 'Setlist order saved');
  await page.reload(); await J.homeShows(page, BAND);
  await openSetlistCard(page, SET);
  let x = await expanded(page);
  assert.deepEqual(x.slice(0, 3).map((r) => r.t), ['September', 'Brown Eyed Girl', 'Superstition'], 'reopened: the saved order');

  // 4. A set break after Mustang Sally (song 6 now): a divider, not a song.
  items = await setlistMenu(page, SET);
  await page.locator('button.songs-sheet-btn', { hasText: 'Add set break' }).click();
  await page.waitForSelector('#oot-breakpick .bp-song');
  await shot(page, 'sf1-d-break-picker');
  m = await mark(page);
  await page.locator('#oot-breakpick .bp-song', { hasText: 'After Mustang Sally' }).click();
  await nextToast(page, m, (t) => t.text === 'Set 2 starts after Mustang Sally');
  await openSetlistCard(page, SET);
  x = await expanded(page);
  const bi = x.findIndex((r) => r.brk);
  assert.equal(x[bi - 1].t, 'Mustang Sally');
  assert.deepEqual(x[bi], { brk: 'SET 2', art: 0, yt: 0 }, 'a divider: no album art, no YouTube');
  assert.equal(x[bi + 1].n, '7', 'numbering continues across the break');
  assert.equal(x.filter((r) => !r.brk).length, 12);
  assert.match(await page.innerText('#sll .slc:has-text("' + SET + '")'), /12 songs/, 'the break isn\'t counted');
  await shot(page, 'sf1-e-break-in-list');
  // Move it later: after Uptown Funk.
  await setlistMenu(page, SET);
  await page.locator('button.songs-sheet-btn', { hasText: 'Reorder songs' }).click();
  await page.waitForSelector('#ssl .sr.sr-break .grip', { state: 'visible' });
  e = await editor(page);
  assert.equal(e.nums[e.rows.findIndex((r) => /SET 2/.test(r))], '', 'the break has no number');
  await row(page, 'Uptown Funk').scrollIntoViewIfNeeded();
  const bf = await center(page.locator('#ssl .sr.sr-break .grip'));
  const bt = await center(row(page, 'Uptown Funk'));
  await finger(page, bf, { x: bf.x, y: bt.y + 12 });                                       // the bottom half of Uptown Funk: after it
  e = await editor(page);
  const k = e.rows.findIndex((r) => /SET 2/.test(r));
  assert.equal(e.rows[k - 1], 'Uptown Funk', JSON.stringify(e.rows));
  m = await mark(page);
  await page.click('#sl-save-order-icon');
  await nextToast(page, m, (t) => t.text === 'Setlist order saved');
  await openSetlistCard(page, SET);
  const richView = await expanded(page);
  assert.equal(richView[richView.findIndex((r) => r.brk) - 1].t, 'Uptown Funk', 'moved and saved');

  // 5. Share to band chat; Dana opens it: the same songs and breaks in the same order.
  await setlistMenu(page, SET);
  await page.locator('button.songs-sheet-btn', { hasText: 'Share setlist' }).click();
  await page.waitForSelector('#oot-share-pv[data-kind="setlist"]');
  const chooser = await page.$$eval('#oot-share-pv button', (bs) => bs.map((b) => b.innerText.replace(/\s+/g, ' ').trim()));
  await page.locator('#oot-share-pv .spv-chat').click();
  await page.waitForTimeout(800);
  await dp.reload(); await J.homeShows(dp, BAND);
  await J.openBandChat(dp);
  await dp.waitForFunction(() => /Practice Set A · Friday · 12 songs/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  const chatText = await dp.$$eval('#cmsgs .chat-open-setlist', (bs) => bs.map((b) => b.closest('div[style*="border-radius"]').innerText).pop());
  // Reads like the share preview on a 412px phone (Rich, Dec 10): name · songs · length first; no band title line
  // (everyone in band chat is in the band), no ━ rule that wraps, no ALL CAPS, the break in sentence case.
  assert.match(chatText, /(^|\n)Practice Set A · Friday · 12 songs( · \d+:\d\d)?( · for [^\n]+)?\n1\. /);
  assert.ok(!/━|PRACTICE SET|— SET 2 —|Songs: |Total time/.test(chatText), 'no rule line, no ALL CAPS, no old header rows: ' + chatText);
  assert.ok(!chatText.includes(BAND + ' — setlist'), 'no band title line in band chat');
  assert.match(chatText, /6\. Mustang Sally[^\n]*\n7\. Uptown Funk[^\n]*\n— Set 2 —\n8\. /, 'the shared text has the break in place');
  await shot(dp, 'sf1-f-dana-chat');
  await dp.locator('#cmsgs .chat-open-setlist').last().click();
  await dp.waitForSelector('.setlist-expanded-panel', { timeout: 10000 });
  assert.deepEqual(await expanded(dp), richView, 'Dana sees the same songs and breaks in the same order');
  await shot(dp, 'sf1-g-dana-opened');

  // 6. The CSV a phone would hand to Gmail (Share setlist → Spreadsheet → Send a file).
  await setlistMenu(page, SET);
  await page.locator('button.songs-sheet-btn', { hasText: 'Share setlist' }).click();
  await page.waitForSelector('#oot-share-pv[data-kind="setlist"]');
  await page.click('#oot-share-pv .spv-file[data-key="csv"]');   // A FILE → Spreadsheet (.csv) → the phone's share menu
  await page.waitForFunction(() => window.__sent.some((s) => s.files.some((f) => /\.csv$/.test(f.name))), null, { timeout: 5000 });
  const csv = (await page.evaluate(() => window.__sent)).flatMap((s) => s.files).find((f) => /\.csv$/.test(f.name));
  fs.writeFileSync(path.join(OUT, csv.name), csv.text);
  assert.equal(csv.name, 'Fictional-Fridays-Practice-Practice_Set_A_Friday.csv');
  assert.equal(csv.type, 'text/csv;charset=utf-8');
  assert.deepEqual(csv.bytes, [0xef, 0xbb, 0xbf], 'UTF-8 mark, as the Pay spreadsheet');
  const lines = csv.text.replace(/^﻿/, '').split('\r\n');
  assert.equal(lines[0], '#,Title,Artist,Key,Lead Vocal,BPM,Length,Notes');
  assert.equal(lines.filter((l) => /^\d+,/.test(l)).length, 12, '12 numbered songs');
  assert.ok(lines.includes(',— SET 2 —,,,,,,'), 'the break as its own row');
  assert.equal(lines[lines.length - 1], '', 'ends with a line break');
  fs.writeFileSync(path.join(OUT, 'sf1-share-chooser.json'), JSON.stringify({ chooser, csv: { name: csv.name, type: csv.type, size: csv.size } }, null, 2));
  for (const s of [rich, dana]) await s.ctx.close();
});
