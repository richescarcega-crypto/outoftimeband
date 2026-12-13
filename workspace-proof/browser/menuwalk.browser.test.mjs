// Browser test MW1: walk the menus on Songs, Setlists, Mates and Chat as the leader (Rich) and as a musician (Dana)
// in a populated practice band. Each available Add / Edit / Save / Delete / Share is exercised on throwaway records;
// the test checks what changed after saving and reopening, what the other account sees, where × lands, and that
// each role is only offered what it can actually do (the database rules decide; a refused action is a dead one).
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones emulated; `samples=1` stands for the staging flag;
//   - which tab is on screen is read with a read-only page.evaluate; Firestore is not read or written directly.
//
// The menus each role saw are written to docs/audit/2026-11-29-app-audit/samples/menuwalk/mw1-menus.json when
// OOT_WRITE_MENUWALK_SAMPLES=1 (with screenshots).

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
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_MENUWALK_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'menuwalk') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-menuwalk-'));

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
const tabOn = (page) => page.evaluate(() => ((document.querySelector('.sc.on') || {}).id || '').replace(/^sc-/, ''));
const sheetLabels = (page) => page.$$eval('.songs-sheet-btn-label', (els) => els.filter((e) => e.offsetParent).map((e) => e.textContent.trim()));
const popLabels = (page) => page.$$eval('.cal-ev-menu .cal-ev-item', (els) => els.map((e) => e.querySelector('.songs-sheet-btn-label').textContent.trim()));   // the standard ⋮ sheet (POP-MENUS-NAVY): labels without the icon
const closeSheet = async (page) => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(500); };
const libTitles = (page) => page.$$eval('#library-list .song-lib-card', (rs) => rs.map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
async function addSong(page, title) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  assert.equal(await page.innerText('#si-save-btn'), 'Save');
  assert.equal(await page.getAttribute('#si-save-btn', 'aria-label'), 'Save new song');
  await page.fill('#si-title-edit', title);
  await page.fill('#si-artist-edit', 'Fictional Fridays');
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.toLowerCase().includes(t.toLowerCase())), title, { timeout: 15000 });   // titles are title-cased
}
async function openSongEditor(page, title) {
  await page.fill('#song-search', title); await page.waitForTimeout(400);
  await page.locator('#library-list .song-lib-card', { hasText: title }).first().locator('.song-lib-title, .song-title').first().click().catch(() => page.locator('#library-list .song-lib-card', { hasText: title }).first().click());
  // The title opens Song details (the editor) in a private band.
  await page.waitForSelector('#song-info-modal.on #si-key', { state: 'visible' });
}
async function openSetlistMenu(page, name) {
  await J.openTab(page, 'sets', '#setlists-menu-btn');
  // Another setlist open? Close it first (its header toggles), as a person would.
  const open = page.locator('#sll .slc.expanded-setlist-header');
  if ((await open.count()) && !(await open.first().innerText()).includes(name)) { await open.first().click(); await page.waitForTimeout(400); }
  const card = page.locator('#sll .slc', { hasText: name }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.waitForSelector('#setlist-expanded-action-backdrop');
}

test('MW1 Songs, Setlists, Mates and Chat menus as leader and musician: each Add / Edit / Save / Delete / Share does what it says, the other account sees it, × lands back, and each role sees only what it may do', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('MW-rich', [], null, CTX), dana = await J.phone('MW-dana', [], null, CTX);
  const page = rich.page, dp = dana.page;
  const menus = {};
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Fridays Practice');
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, 'Fictional Fridays Practice');
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  await J.join(dana, await J.inviteLink(page), 'Dana', 'dana@example.test', 'Fictional Fridays Practice');

  // ── Songs (leader): Add, Edit → Save changes → reopen, Share library, Delete (single) ──
  await J.openTab(page, 'songs', '#song-search');
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  menus.songsLeader = await sheetLabels(page);
  await closeSheet(page);
  await addSong(page, 'Throwaway Tune (fictional)');
  await openSongEditor(page, 'Throwaway Tune');
  assert.equal(await page.innerText('#si-save-btn'), 'Save');
  assert.equal(await page.getAttribute('#si-save-btn', 'aria-label'), 'Save changes to this song');
  assert.equal(await page.isVisible('#si-delete-btn'), false, 'no Delete beside Save');
  await page.fill('#si-key', 'G');
  await page.click('#si-save-btn');
  await page.waitForTimeout(800);
  assert.equal(await tabOn(page), 'songs', 'Save changes → back on Songs');
  await openSongEditor(page, 'Throwaway Tune');
  assert.equal(await page.inputValue('#si-key'), 'G', 'reopened: the saved key');
  await page.click('#si-more');
  menus.songEditorLeader = await popLabels(page);
  await page.click('.cal-ev-menu .si-delete-item');
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  await page.click('#app-confirm-ok');
  await page.waitForFunction(() => !Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => /Throwaway Tune/.test(r.innerText)), null, { timeout: 10000 });
  await page.fill('#song-search', '');
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Share library' }).first().click();
  await page.waitForSelector('#oot-share-pv[data-kind="songs"]');
  await page.locator('#oot-share-pv .spv-chat').click();
  await waitForToast(page, (t) => t.text === 'Sent to Band Chat');

  // ── Songs (musician): no bulk or single delete; Add and Edit work ──
  await dp.reload(); await J.homeShows(dp, 'Fictional Fridays Practice');
  await J.openTab(dp, 'songs', '#song-search');
  assert.ok(!(await libTitles(dp)).some((t) => /Throwaway Tune/.test(t)), 'Dana: the deleted song is gone');
  await dp.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  menus.songsMusician = await sheetLabels(dp);
  await closeSheet(dp);
  assert.ok(!menus.songsMusician.includes('Delete songs'), 'a musician isn\'t offered Delete songs (rules: owners/admins)');
  await addSong(dp, 'Dana Tune (fictional)');
  await openSongEditor(dp, 'Dana Tune');
  assert.equal(await dp.isVisible('#si-more'), false, 'no Delete song… for a musician');
  await dp.fill('#si-bpm', '96');
  await dp.click('#si-save-btn');
  await dp.waitForTimeout(800);
  await page.reload(); await J.homeShows(page, 'Fictional Fridays Practice');
  await J.openTab(page, 'songs', '#song-search');
  await openSongEditor(page, 'Dana Tune');
  assert.equal(await page.inputValue('#si-bpm'), '96', 'Rich sees Dana\'s edit');
  await page.locator('#song-info-modal.on [aria-label="Close song details"]').first().click();
  assert.equal(await tabOn(page), 'songs', '× → Songs');
  await shot(page, 'mw1-a-songs-leader');

  // ── Setlists: leader adds and deletes a throwaway; a musician deletes only her own ──
  await J.openTab(page, 'sets', '#setlists-menu-btn');
  await page.click('#setlists-menu-btn');
  menus.setlistsLeader = await sheetLabels(page);
  await page.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await page.fill('#r636-setlist-name', 'Throwaway Set');
  await page.click('#r636-create-save');
  await page.waitForSelector('#r639-empty-add-songs', { state: 'visible', timeout: 15000 });
  await page.click('#r639-empty-actions');
  menus.setlistEditorActionsLeader = await sheetLabels(page);
  assert.ok(!menus.setlistEditorActionsLeader.some((l) => /Add Song to Setlist|Link to Gig|Rename \/ Reorder/.test(l)), 'the editor\'s own menu doesn\'t offer the editor again');
  await closeSheet(page);
  await page.click('.setlist-edit-x-r886');
  assert.equal(await tabOn(page), 'sets', '× → Setlists');
  await openSetlistMenu(page, 'Throwaway Set');
  menus.setlistLeader = await sheetLabels(page);
  await page.locator('.songs-sheet-btn', { hasText: 'Delete' }).last().click();
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await page.innerText('#app-confirm'), /Throwaway Set/);
  await page.click('#app-confirm-ok');
  await page.waitForFunction(() => !/Throwaway Set/.test(document.getElementById('sll').innerText), null, { timeout: 10000 });
  // Dana: Rich's setlist has no Delete for her; her own one does.
  await dp.reload(); await J.homeShows(dp, 'Fictional Fridays Practice');
  await openSetlistMenu(dp, 'Practice Set A');
  menus.setlistOthersMusician = await sheetLabels(dp);
  assert.ok(!menus.setlistOthersMusician.some((l) => /^Delete/.test(l)), 'no Delete on someone else\'s setlist: ' + menus.setlistOthersMusician.join(', '));
  // SETLIST-MEMBER-EDIT: until the band lets everyone edit setlists, Dana only reads, shares and stages them.
  assert.deepEqual(menus.setlistOthersMusician, ['Share setlist', 'Stage setlist']);
  assert.equal(await dp.innerText('#setlist-expanded-action-sheet .sl-ro-note'), 'Only bandleaders edit setlists.');
  await closeSheet(dp);
  await dp.click('#setlists-menu-btn');
  assert.ok(!(await sheetLabels(dp)).includes('Add setlist'), 'no Add setlist for a musician while only bandleaders edit');
  await closeSheet(dp);
  // Rich turns on "Let everyone edit setlists" (Mates ⋮ → Band options); Dana's phone follows.
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.click('#band-roster-menu-btn');
  await page.click('#band-roster-action-sheet .oot-sl-switch');
  await page.waitForFunction(() => document.querySelector('#band-roster-action-sheet .oot-sl-switch').getAttribute('aria-checked') === 'true', null, { timeout: 10000 });
  await closeSheet(page);
  await J.openTab(page, 'sets', '#setlists-menu-btn');
  for (const end = Date.now() + 15000; ;) {
    await dp.click('#setlists-menu-btn');
    const has = (await sheetLabels(dp)).includes('Add setlist');
    if (has || Date.now() > end) break;
    await closeSheet(dp); await dp.waitForTimeout(500);
  }
  await dp.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await dp.fill('#r636-setlist-name', 'Dana Set');
  await dp.click('#r636-create-save');
  await dp.waitForSelector('#r639-empty-add-songs', { state: 'visible', timeout: 15000 });
  await dp.click('.setlist-edit-x-r886');
  await openSetlistMenu(dp, 'Dana Set');
  menus.setlistOwnMusician = await sheetLabels(dp);
  assert.ok(menus.setlistOwnMusician.some((l) => /^Delete/.test(l)), 'her own setlist: Delete offered');
  await closeSheet(dp);
  await shot(dp, 'mw1-b-setlists-musician');

  // ── Mates: menus by role; a contact's ⋮ ──
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.click('#band-roster-menu-btn');
  menus.matesLeader = await sheetLabels(page);
  await closeSheet(page);
  await page.locator('#ml [data-mid]', { hasText: 'Sample Morgan' }).first().locator('.oot-pop-kebab').tap();
  menus.sampleMateLeader = await popLabels(page);
  await page.click('.cal-ev-menu .mbr-remove');
  await page.click('#app-confirm-ok');
  await page.waitForFunction(() => !/Sample Morgan/.test(document.getElementById('ml').innerText), null, { timeout: 10000 });
  if (!(await page.locator('#contacts-add-btn button').isVisible())) await page.click('#contacts-pill');
  await page.click('#contacts-add-btn button');
  await page.fill('#ct-name', 'Pat Promoter (fictional)');
  await page.click('#contact-save-btn');
  await page.waitForFunction(() => /Pat Promoter/.test(document.getElementById('contacts-list').innerText), null, { timeout: 10000 });
  await J.openTab(dp, 'band', '#band-roster-menu-btn');
  await dp.click('#band-roster-menu-btn');
  menus.matesMusician = await sheetLabels(dp);
  await closeSheet(dp);
  assert.ok(!menus.matesMusician.some((l) => /^(Roles|Band photo|Band logo|Add member|Invite a musician)$/.test(l)), 'a musician\'s Mates ⋮: ' + menus.matesMusician.join(', '));
  await dp.locator('#ml [data-mid]', { hasText: 'Dana' }).first().locator('.oot-pop-kebab').tap();
  menus.ownCardMusician = await popLabels(dp);
  assert.deepEqual(menus.ownCardMusician, ['Edit name & instrument', 'Change my profile photo', 'My phone & email']);
  await dp.click('.cal-ev-menu .songs-sheet-x');
  assert.equal(await dp.locator('#ml [data-mid]', { hasText: 'Rich' }).first().locator('.oot-pop-kebab').count(), 0);
  if (!(await dp.locator('#contacts-add-btn button').isVisible())) await dp.click('#contacts-pill');
  await dp.waitForFunction(() => /Pat Promoter/.test(document.getElementById('contacts-list').innerText), null, { timeout: 10000 });
  const crow = dp.locator('#contacts-list [data-contact-id]', { hasText: 'Pat Promoter' }).first();
  await crow.locator('[data-cid2]').click();
  await crow.locator('.oot-pop-kebab').tap();
  menus.contactMusician = await popLabels(dp);
  assert.deepEqual(menus.contactMusician, ['Edit contact'], 'a musician edits contacts but doesn\'t delete them (rules)');
  await dp.click('.cal-ev-menu .songs-sheet-x');
  await shot(dp, 'mw1-c-mates-musician');

  // ── Chat: own message → Delete for everyone; someone else's → Hide only ──
  await J.openBandChat(page);
  await page.fill('#cin', 'throwaway line (fictional)');
  await page.click('#send-btn');
  await page.waitForFunction(() => /throwaway line/.test(document.getElementById('cmsgs').innerText), null, { timeout: 10000 });
  await J.openBandChat(dp);
  await dp.waitForFunction(() => /throwaway line/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  // Songs ⋮ → Share library → Send to <band> chat, on Dana's phone (Rich, Dec 10): a short "Song library · N songs" line
  // and the songs, no "<BAND> - SONG LIBRARY" title in capitals, no ━ rule line that wraps on a phone.
  await dp.waitForFunction(() => /(^|\n)Song library · \d+ songs?\n/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  const libMsg = (await dp.$$eval('#cmsgs [data-msg-id]', (rs) => rs.map((r) => r.innerText))).filter((t) => /Song library · /.test(t)).pop();   // PROBE (read-only)
  assert.match(libMsg, /(^|\n)Song library · \d+ songs?\n\n?1\. [^\n]+/, 'count line, then numbered songs: ' + libMsg);
  assert.ok(!/━/.test(libMsg), 'no rule line: ' + libMsg);
  assert.ok(!/SONG LIBRARY|FICTIONAL FRIDAYS|OUT OF TIME/.test(libMsg) && !libMsg.includes('Fictional Fridays Practice — '), 'no band title line, no ALL CAPS: ' + libMsg);
  assert.match(libMsg, /Share \/ Save/i, 'the message still offers Share / Save');
  await dp.locator('#cmsgs div', { hasText: /^throwaway line \(fictional\)$/ }).last().click();
  menus.othersMessageMusician = await dp.$$eval('[id^="emoji-picker-"] button', (bs) => bs.map((b) => b.innerText.trim()).filter((t) => /[A-Za-z]/.test(t)));
  assert.ok(!menus.othersMessageMusician.some((t) => /DELETE/.test(t)), 'no Delete on someone else\'s message: ' + menus.othersMessageMusician.join(', '));
  await page.locator('#cmsgs div', { hasText: /^throwaway line \(fictional\)$/ }).last().click();
  menus.ownMessageLeader = await page.$$eval('[id^="emoji-picker-"] button', (bs) => bs.map((b) => b.innerText.trim()).filter((t) => /[A-Za-z]/.test(t)));
  await page.locator('[id^="emoji-picker-"] button', { hasText: 'DELETE' }).click();
  if (await page.locator('#app-confirm').isVisible().catch(() => false)) await page.click('#app-confirm-ok');
  await page.waitForFunction(() => !/throwaway line/.test(document.getElementById('cmsgs').innerText), null, { timeout: 10000 });
  await dp.waitForFunction(() => !/throwaway line/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  await shot(page, 'mw1-d-chat-leader');

  fs.writeFileSync(path.join(OUT, 'mw1-menus.json'), JSON.stringify(menus, null, 2));
  for (const s of [rich, dana]) await s.ctx.close();
});
