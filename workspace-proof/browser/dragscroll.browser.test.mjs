// Browser story DRAGSCROLL (SETLIST-DRAG-SCROLL, Dec 24), phone size 412×860.
//
// Dragging a setlist row didn't scroll the list: with 13 rows on an 850-px phone a bandleader couldn't drag the last
// song to the top. Now, while a row is dragged, holding it near the top or bottom edge of the list's scroll area scrolls
// the list (faster the closer to the edge), for a finger and for a mouse.
//
// Pat starts a band from nothing, pastes 14 songs into Songs (Import or paste songs), makes a setlist with all of them
// and opens ⋮ → Reorder songs. The list is taller than the phone.
//   DS1 finger: Pat drags the last song up to the top edge and holds it there: the list scrolls by itself to the top,
//       and the song drops in first place. No scrolling by hand.
//   DS2 mouse: the same with a mouse (the new last song to first place).
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the account, band, songs and setlist are made through the app's own screens in the emulator, with fill();
//   - the finger is a touch sent through the browser's devtools input (Input.dispatchTouchEvent), as a phone sends it;
//   - where the list's scroll area is, and the order of the rows, are read with page.evaluate (inspection only).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, editorSongIds } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Street Band';
const SET = 'Friday at the Pier';
const TITLES = ['Harbor Lights', 'Neon Tide', 'Last Ferry Home', 'Salt Road', 'Midnight Pier', 'Lantern Bay', 'Driftwood', 'Northbound Train',
  'Copper Moon', 'Low Tide Blues', 'Seawall Dance', 'Breakwater', 'Gull Song', 'Closing Time at the Dock'];
const PHONE = { viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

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

/** The list's scroll area (the first scrolling ancestor of the rows) and where the rows are. Inspection only. */
const area = (p) => p.evaluate(() => {
  const first = document.querySelector('#ssl .sr');
  let sc = first && first.parentElement;
  for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
  const b = sc && sc !== document.body ? sc.getBoundingClientRect() : { top: 0, bottom: innerHeight };
  return { top: Math.max(0, b.top), bottom: Math.min(innerHeight, b.bottom), scrollTop: sc && sc !== document.body ? sc.scrollTop : null, scrollH: sc ? sc.scrollHeight : 0, clientH: sc ? sc.clientHeight : 0 };
});

/** Drag the last row to first place, holding near the top edge until the list has scrolled to its top. */
async function dragLastToFirst(p, kind) {
  const grips = p.locator('#ssl .sr .grip');
  const n = await grips.count();
  await grips.nth(n - 1).scrollIntoViewIfNeeded();   // the list opens at the top; the last row is reached the way a person would, by scrolling first
  const g = await grips.nth(n - 1).boundingBox();
  const a0 = await area(p);
  assert.ok(a0.scrollTop > 0, 'the list starts scrolled down, the first row out of view: ' + JSON.stringify(a0));
  const x = g.x + g.width / 2, y0 = g.y + g.height / 2, yEdge = a0.top + 12;
  let cdp = null;
  const touch = async (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  if (kind === 'finger') { cdp = await p.context().newCDPSession(p); await touch('touchStart', y0); } else { await p.mouse.move(x, y0); await p.mouse.down(); }
  const to = async (y) => { if (kind === 'finger') await touch('touchMove', y); else await p.mouse.move(x, y); };
  for (let i = 1; i <= 16; i++) { await to(y0 + (yEdge - y0) * i / 16); await p.waitForTimeout(30); }
  const t0 = Date.now();
  let a = await area(p);
  while (a.scrollTop > 0 && Date.now() - t0 < 8000) { await to(yEdge + (Date.now() % 2)); await p.waitForTimeout(100); a = await area(p); }   // held near the edge (a finger never holds perfectly still)
  const took = Date.now() - t0;
  assert.equal(a.scrollTop, 0, `${kind}: holding the row near the top edge scrolled the list to its top by itself (${took} ms): ` + JSON.stringify(a));
  const f = await p.locator('#ssl .sr').first().boundingBox();
  await to(f.y + f.height * 0.3); await p.waitForTimeout(120);
  if (kind === 'finger') { await touch('touchEnd', f.y + f.height * 0.3); await cdp.detach(); } else await p.mouse.up();
  return took;
}

test('DRAGSCROLL: a long setlist scrolls while a row is dragged near its edge, by finger and by mouse; the last song goes first', { timeout: 400000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('DRAGSCROLL-pat', [], null, PHONE), p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat.dragscroll@example.test', BAND);
  await J.openTab(p, 'songs', '#songs-menu-btn');
  await p.click('#songs-menu-btn');
  await p.locator('.songs-sheet-btn', { hasText: 'Import or paste songs' }).first().click();
  await p.waitForSelector('#import-songs-textarea', { state: 'visible' });
  await p.fill('#import-songs-textarea', TITLES.map((t) => t + ' - The Tidewaters').join('\n'));
  await p.click('#import-songs-preview-btn');
  await p.click('#import-songs-commit-btn');
  await waitForToast(p, (t) => /^Added 14 songs/.test(t.text));

  await J.openTab(p, 'sets', '#setlists-menu-btn');
  await p.click('#setlists-menu-btn');
  await p.locator('#setlists-action-sheet .songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await p.fill('#r636-setlist-name', SET);
  await p.click('#r636-create-save');
  await p.click('#r639-empty-add-songs');
  for (const t of TITLES) await p.locator('#picker-list > div', { hasText: t }).first().click();
  await p.click('#song-picker button[onclick="addPickedSongs()"]');
  await p.waitForFunction((n) => document.querySelectorAll('#ssl .sr').length === n, TITLES.length, { timeout: 15000 });
  await p.click('#se .setlist-edit-x-r886');

  await J.openTab(p, 'sets', '#sll');
  const card = p.locator('#sll .slc', { hasText: SET }).first();
  await card.waitFor({ state: 'visible', timeout: 15000 });
  if (!(await p.locator('.setlist-expanded-kebab').first().isVisible())) await card.click();
  await p.locator('.setlist-expanded-kebab').first().click();
  await p.locator('button.songs-sheet-btn', { hasText: /Rename \/ Reorder|Reorder songs/ }).first().click();
  await p.waitForSelector('#ssl .sr .grip', { state: 'visible' });
  const a = await area(p);
  assert.ok(a.scrollH > a.clientH + 200, 'the list is taller than its area on the phone: ' + JSON.stringify(a));

  // DS1: a finger.
  let ids = await editorSongIds(p);
  const last1 = ids[ids.length - 1];
  const t1 = await dragLastToFirst(p, 'finger');
  let now = await editorSongIds(p);
  assert.equal(now[0], last1, 'finger: the last song is now first: ' + JSON.stringify(now));
  assert.equal(now.length, ids.length);
  console.log('[DRAGSCROLL finger] reached the top in', t1, 'ms');

  // DS2: a mouse (the new last song to first place).
  ids = now;
  const last2 = ids[ids.length - 1];
  const t2 = await dragLastToFirst(p, 'mouse');
  now = await editorSongIds(p);
  assert.equal(now[0], last2, 'mouse: the last song is now first: ' + JSON.stringify(now));
  assert.equal(now[1], last1);
  console.log('[DRAGSCROLL mouse] reached the top in', t2, 'ms');
  await pat.ctx.close();
});
