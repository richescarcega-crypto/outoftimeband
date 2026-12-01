// Browser story PB1: one connected band workflow in a populated PRACTICE band.
// Rich creates "Fictional Fridays Practice", fills it (Home ⋮ → Fill practice band), invites Dana, and she joins.
// Songs: enough to search and scroll, with album art, YouTube and lyrics links; from a filtered list he opens a
// lyrics link and comes back to the same band, search and row. Setlists: he builds "Story Set", reorders it, saves,
// reopens it (same order), and shares it to band chat and directly to Dana. Dana opens it from chat (Open setlist):
// the same order, and each song's YouTube and lyrics links.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones emulated with Playwright;
//   - `samples=1` stands for the staging build's OOT_STAGING flag (it offers "Fill practice band");
//   - the iTunes artwork lookup is answered with a fixture image (album art), and YouTube/Genius are not reached
//     (the test checks the address each opens);
//   - leaving the app for the lyrics page and coming back is dispatched in the page (headless Chromium never hides
//     a page), as in HB4;
//   - Firestore is not read or written directly.
//
// Screenshots: OOT_WRITE_PRACTICE_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/practice/.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, dragSong, editorSongIds } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_PRACTICE_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'practice') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-practice-'));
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

const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name) => { await hideToast(page); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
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
const songsView = (page) => page.evaluate(() => {
  const sc = document.getElementById('library-list');
  const rows = Array.from(document.querySelectorAll('#library-list .song-lib-card'));
  const inView = rows.filter((r) => { const b = r.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight - 54; }).map((r) => r.innerText.replace(/\s+/g, ' ').trim().slice(0, 40));
  const on = document.querySelector('.sc.on');
  return { tab: on ? on.id.replace(/^sc-/, '') : '', search: (document.getElementById('song-search') || {}).value, rows: rows.length, inView, band: (document.querySelector('#oot-band-bar .obb-name, #oot-band-bar') || {}).textContent || '' };
});
const artRoute = async (page) => {
  await page.route('https://itunes.apple.com/**', (route) => {
    const q = decodeURIComponent(new URL(route.request().url()).searchParams.get('term') || '');
    return route.fulfill({ json: { results: q ? [{ trackName: q.split(' ')[0], artistName: '', artworkUrl100: 'https://art.example.test/' + encodeURIComponent(q) + '/100x100bb.jpg' }] : [] } });
  });
  await page.route('https://art.example.test/**', (route) => route.fulfill({ path: FIXTURE_ART, contentType: 'image/jpeg' }));
};

test('PB1 practice band: fill it, invite Dana; Songs search, scroll, album art, lyrics link and back to the same row; build, reorder, save, reopen and share a setlist; Dana opens it from chat with the same order and links', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('PB-rich', [], null, CTX), dana = await J.phone('PB-dana', [], null, CTX);
  const page = rich.page, dp = dana.page;
  await artRoute(page); await artRoute(dp);

  // 1. The practice band, filled from Home ⋮.
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Fridays Practice');
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, 'Fictional Fridays Practice');
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('#home-menu-popup button', { hasText: 'Fill practice band' }).click();
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await page.innerText('#app-confirm'), /Fill Fictional Fridays Practice\?/);
  await page.click('#app-confirm-ok');
  const filled = await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  assert.match(filled.text, /^Practice band filled — 2[6-9] songs, 2 setlists, 3 sample mates, 3 chat messages, 8 images, 3 portraits$/);
  // Mates: the sample mates are marked as such.
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.waitForFunction(() => (document.getElementById('ml').innerText.match(/Sample · no account/g) || []).length === 3, null, { timeout: 15000 });
  await shot(page, 'pb1-a-mates-with-sample-mates');
  // Dana joins by invitation.
  await J.join(dana, await J.inviteLink(page), 'Dana', 'dana@example.test', 'Fictional Fridays Practice');

  // 2. Songs: search and scroll; album art; open a lyrics link from a filtered list, come back to the same place.
  await J.openTab(page, 'songs', '#song-search');
  const all = (await songsView(page)).rows;
  assert.ok(all >= 26, 'enough songs to scroll (' + all + ')');
  await page.fill('#song-search', 'e'); await page.waitForTimeout(600);
  const filtered = (await songsView(page)).rows;
  assert.ok(filtered > 10 && filtered < all, 'the search filters (' + filtered + ' of ' + all + ')');
  for (let i = 0; i < 20; i++) {
    if ((await songsView(page)).inView.some((t) => /Valerie/.test(t))) break;
    await page.mouse.move(200, 600); await page.mouse.wheel(0, 220); await page.waitForTimeout(250);
  }
  const valerie = page.locator('#library-list .song-lib-card', { hasText: 'Valerie' }).first();
  await valerie.locator('.song-cover-box.has-art').waitFor({ timeout: 10000 });
  await shot(page, 'pb1-b-songs-filtered-with-art');
  const before = await songsView(page);
  await valerie.locator('.song-lib-title, .song-title').first().click().catch(() => valerie.click());
  await page.waitForSelector('#song-resources-modal.on .song-resource-btn[data-kind="lyrics"]');
  assert.match(await page.innerText('#song-resources-modal .song-resource-btn[data-kind="lyrics"]'), /Open saved lyrics link/);
  await shot(page, 'pb1-c-song-links');
  const asked = []; const onReq = (r) => { if (/genius\.com/.test(r.url())) asked.push(r.url()); };
  rich.ctx.on('request', onReq);
  const [lyr] = await Promise.all([rich.ctx.waitForEvent('page', { timeout: 5000 }), page.click('#song-resources-modal .song-resource-btn[data-kind="lyrics"]')]);
  await page.waitForTimeout(400); rich.ctx.off('request', onReq);
  assert.ok(asked.some((u) => /genius\.com\/search\?q=Valerie(%20|\+)Amy(%20|\+)Winehouse/.test(u)), 'the saved lyrics link: ' + asked.join(' '));
  await leaveApp(page); await lyr.close(); await page.waitForTimeout(1500); await comeBack(page); await page.waitForTimeout(2500);
  const after = await songsView(page);
  assert.deepEqual([after.tab, after.search, after.rows], ['songs', 'e', filtered], 'same tab, same search, same list');
  assert.ok(after.band.indexOf('Fictional Fridays Practice') >= 0, 'same band: ' + after.band);
  assert.ok(after.inView.some((t) => /Valerie/.test(t)), 'Valerie still on screen: ' + JSON.stringify(after.inView) + ' before: ' + JSON.stringify(before.inView));
  await shot(page, 'pb1-d-songs-after-lyrics');

  // 3. Setlists: build "Story Set", reorder, save, reopen.
  if (await page.locator('#song-resources-modal.on').count()) await page.click('#song-resources-modal .song-resources-x');   // back where you left it: close the song's links
  await J.openTab(page, 'sets', '#setlists-menu-btn');
  await page.click('#setlists-menu-btn');
  await page.locator('.songs-sheet-btn', { hasText: 'Add Setlist' }).click();
  await page.fill('#r636-setlist-name', 'Story Set');
  await page.click('#r636-create-save');
  await page.waitForSelector('#r639-empty-add-songs', { state: 'visible', timeout: 15000 });
  await page.click('#r639-empty-add-songs');
  for (const t of ['September', 'Valerie', 'Proud Mary', 'Respect']) {
    await page.fill('#picker-search', t);
    await page.locator('#picker-list > div', { hasText: t }).first().click();
  }
  await page.click('#song-picker button.sb');
  await page.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 4, null, { timeout: 10000 });
  await page.click('.setlist-edit-x-r886');
  await page.locator('#sll .slc', { hasText: 'Story Set' }).first().click();
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.locator('button.songs-sheet-btn', { hasText: /Rename \/ Reorder|Reorder songs/ }).click();
  await page.waitForSelector('#ssl .sr .grip', { state: 'visible' });
  const STORY = ['September', 'Valerie', 'Proud Mary', 'Respect'];
  const titlesNow = () => page.$$eval('#ssl .sr', (rs, known) => rs.map((r) => known.find((k) => r.innerText.indexOf(k) >= 0) || '?'), STORY);
  const ids0 = await editorSongIds(page);
  await dragSong(page, 0, 2);
  const order = await titlesNow();
  const ids1 = await editorSongIds(page);
  assert.notDeepEqual(ids1, ids0, 'reordered');
  await page.click('#sl-save-order-icon');
  await waitForToast(page, (t) => t.text === 'Setlist order saved');
  await shot(page, 'pb1-e-story-set-saved');
  await page.reload(); await J.homeShows(page, 'Fictional Fridays Practice');
  await J.openTab(page, 'sets', '#setlists-menu-btn');
  await page.locator('#sll .slc', { hasText: 'Story Set' }).first().click();
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.locator('button.songs-sheet-btn', { hasText: /Rename \/ Reorder|Reorder songs/ }).click();
  await page.waitForSelector('#ssl .sr .grip', { state: 'visible' });
  assert.deepEqual(await editorSongIds(page), ids1, 'reopened: the saved order');
  await page.click('#sl-save-order-icon');
  await page.waitForTimeout(800);

  // 4. Share it to band chat, and directly to Dana.
  const share = async (dest) => {
    await J.openTab(page, 'sets', '#setlists-menu-btn');
    const card = page.locator('#sll .slc', { hasText: 'Story Set' }).first();
    if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
    await page.locator('.setlist-expanded-kebab').first().click();
    await page.locator('button.songs-sheet-btn', { hasText: 'Share Setlist' }).click();
    await page.waitForSelector('#share-chooser-overlay');
    if (dest === 'band') await page.locator('#share-chooser-overlay button', { hasText: 'Send to Fictional Fridays Practice chat' }).click();
    else { await page.locator('#share-chooser-overlay button', { hasText: 'Send to a member' }).click(); await page.locator('#share-chooser-overlay button', { hasText: 'Dana' }).click(); }
    await page.waitForTimeout(800);
  };
  await share('band');
  await share('dana');

  // 5. Dana opens it from band chat: same order, each song's links.
  await dp.reload(); await J.homeShows(dp, 'Fictional Fridays Practice');
  await J.openBandChat(dp);
  await dp.waitForFunction(() => /STORY SET/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  await shot(dp, 'pb1-f-dana-band-chat-setlist');
  await dp.locator('#cmsgs .chat-open-setlist').last().click();
  await dp.waitForSelector('#sll .setlist-expanded-song', { timeout: 10000 });
  const seen = await dp.$$eval('#sll .setlist-expanded-song', (rs) => rs.map((r) => r.getAttribute('data-title') || r.innerText.trim().split('\n')[0]));
  assert.deepEqual(seen, order, 'Dana sees the order Rich saved');
  await shot(dp, 'pb1-g-dana-opened-setlist');
  await dp.locator('#sll .setlist-expanded-song', { hasText: 'Valerie' }).first().locator('.setlist-expanded-info').click();
  await dp.waitForSelector('#song-resources-modal.on .song-resource-btn[data-kind="lyrics"]');
  const links = await dp.$$eval('#song-resources-modal .song-resource-btn', (bs) => bs.map((b) => b.getAttribute('data-kind') + ': ' + b.innerText.replace(/\s+/g, ' ').trim()));
  assert.ok(links.some((l) => /^lyrics: .*Open saved lyrics link/.test(l)), links.join(' | '));
  await shot(dp, 'pb1-h-dana-song-links');
  // …and directly: her conversation with Rich has it too.
  await dp.locator('#song-resources-modal [onclick*="clM"], #song-resources-modal .song-resources-x').first().click();
  await J.openDm(dp, 'Rich');
  await dp.waitForFunction(() => /STORY SET/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  assert.equal(await dp.locator('#cmsgs .chat-open-setlist').count() > 0, true);
  for (const s of [rich, dana]) await s.ctx.close();
});
