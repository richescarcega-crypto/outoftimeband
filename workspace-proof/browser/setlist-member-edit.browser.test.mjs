// Browser test SME1 (SETLIST-MEMBER-EDIT, Rich, Dec 13): only bandleaders edit setlists unless the band turns on
// "Let everyone edit setlists". Two phones: Pat starts the band (owner), Sam joins by invitation (musician).
// Local emulators and fictional people; everything a person does goes through the screens.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build;
//   - setlist reorder uses Playwright's dragTo on the grip (a finger drag on phones);
//   - RULES CHECK, not a customer path: Sam's own account writes to the setlist straight to the database (the rules
//     test kit signs in as Sam's uid, looked up by signing in with his email and password) to prove the database
//     itself refuses him while the switch is off, not just the hidden buttons;
//   - page.evaluate only reads the screen (is light mode on?) and hides the toast before a screenshot;
//   - SME_SHOTS=<dir> saves the dark and light screenshots there.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, uidForEmail, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, isSuccess, dragSong } from './app-page.mjs';
import { journeys, PW } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const SHOTS = process.env.SME_SHOTS || '';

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
async function pick(page, titles) {
  await page.waitForSelector('#song-picker', { state: 'visible' });
  for (const t of titles) await page.locator('#picker-list > div', { hasText: new RegExp('^\\s*' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b') }).first().click();
  await page.click('#song-picker button[onclick="addPickedSongs()"]');
}
/** Setlists → open the named setlist (as a tap would); returns its song titles in order. */
async function openSetlist(page, name) {
  await J.openTab(page, 'sets', '#sll .slc');
  const card = page.locator('#sll .slc', { hasText: name }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await page.waitForSelector('#sll .setlist-expanded-panel .setlist-expanded-title', { timeout: 15000 });
  return page.$$eval('#sll .setlist-expanded-panel .setlist-expanded-title', (els) => els.map((e) => e.textContent.trim()));
}
/** The open setlist's ⋮: its item labels and any quiet line, as a person reads them. Leaves the sheet open. */
async function setlistMenuRead(page, name) {
  await openSetlist(page, name);
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.waitForSelector('#setlist-expanded-action-sheet');
  return {
    labels: await page.$$eval('#setlist-expanded-action-sheet .songs-sheet-btn-label', (els) => els.map((e) => e.textContent.trim())),
    note: await page.$$eval('#setlist-expanded-action-sheet .sl-ro-note', (els) => els.map((e) => e.textContent.trim()).join(' '))
  };
}
async function setlistMenu(page, name, label) {
  await openSetlist(page, name);
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.locator('#setlist-expanded-action-sheet button.songs-sheet-btn', { hasText: label }).first().click();
}
async function closeSheet(page) {
  const x = page.locator('.oot-action-backdrop .songs-sheet-x');
  if (await x.count()) await x.first().click();
  await page.waitForFunction(() => !document.querySelector('.oot-action-backdrop'));
}
const sentLine = (page) => page.$$eval('#sll .slc.expanded-setlist-header .sl-sent', (els) => els.map((e) => e.textContent.trim()).join(' | '));
async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.evaluate(() => { const t = document.getElementById('app-toast'); if (t) t.style.display = 'none'; });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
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
/** Mates ⋮ → Band options: the "Let everyone edit setlists" row (owners and admins). Leaves the sheet open. */
async function openSwitch(page) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.click('#band-roster-menu-btn');
  await page.waitForSelector('#band-roster-action-sheet .oot-sl-switch');
  return page.locator('#band-roster-action-sheet .oot-sl-switch');
}
async function flipSwitch(page, want) {
  const sw = await openSwitch(page);
  assert.equal(await sw.getAttribute('aria-checked'), String(!want));
  await sw.click();
  await waitForToast(page, (t) => isSuccess(t) && t.text === (want ? 'Everyone in the band can edit setlists' : 'Only bandleaders edit setlists now'));
  await page.waitForFunction((v) => (document.querySelector('#band-roster-action-sheet .oot-sl-switch') || {}).getAttribute && document.querySelector('#band-roster-action-sheet .oot-sl-switch').getAttribute('aria-checked') === String(v), want);
}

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

test('SME1 a musician reads setlists while only bandleaders edit; the leader turns on "Let everyone edit setlists", the musician reorders and the leader sees "Sam is editing"; off again, read-only', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday();
  const pat = await J.phone('SME1-pat');
  await J.startBand(pat, 'Pat Lead', 'pat@sme.example.test', 'SME Harbor Lights');
  const sam = await J.phone('SME1-sam');
  await J.join(sam, await J.inviteLink(pat.page), 'Sam Strings', 'sam@sme.example.test', 'SME Harbor Lights');
  const B = await bandId('SME Harbor Lights');

  // A band with no setting stored behaves as off: Sam has nothing to add from an empty Setlists tab.
  await J.openTab(sam.page, 'sets', '#sll');
  await sam.page.waitForSelector('#sll [data-setlists-state="empty"][data-readonly="1"]', { timeout: 15000 });
  assert.equal(await sam.page.locator('#sll .oot-first-setlist').count(), 0, 'no + Add setlist for a musician');
  assert.match(await sam.page.innerText('#sll'), /Your bandleaders make them/);

  // Pat builds the set for a gig and sends rev 1.
  await J.openTab(pat.page, 'songs', '#library-list');
  for (const [t, k] of [['Valerie', 'G'], ['Midnight Ferry', 'E'], ['Harbor Static', 'C']]) await addSong(pat.page, t, k);
  await J.addGig(pat.page, { months: F.months, day: F.day, name: 'Harbor Night', venue: 'Harbor Lights Supper Club', loadin: '5:30', settime: '8' });
  await J.openTab(pat.page, 'sets', '#setlists-menu-btn');
  await pat.page.click('#setlists-menu-btn');
  await pat.page.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await pat.page.fill('#r636-setlist-name', 'Harbor Set');
  const opt = await pat.page.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Harbor Night/.test(x[1])));
  await pat.page.selectOption('#r636-setlist-gig', opt[0]);
  await pat.page.click('#r636-create-save');
  await waitForToast(pat.page, (t) => t.text === 'Linked setlist created');
  await pat.page.click('#r639-empty-add-songs');
  const REV1 = ['Valerie', 'Midnight Ferry', 'Harbor Static'];
  await pick(pat.page, REV1);
  await pat.page.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 3, null, { timeout: 15000 });
  await pat.page.click('.setlist-edit-x-r886');
  await setlistMenu(pat.page, 'Harbor Set', 'Publish for the gig');
  await pat.page.waitForSelector('#oot-pub .pub-summary');
  await pat.page.click('#oot-pub .pub-save');
  await waitForToast(pat.page, (t) => t.text === 'Published rev 1 — sent to 1');
  const slId = Object.keys(await listDocs(testEnv, `bands/${B}/setlists`))[0];
  assert.ok(slId, 'the setlist exists');

  // ── Switch off (never set): Sam reads, shares and uses Stage setlist; nothing to edit. ──
  assert.deepEqual(await openSetlist(sam.page, 'Harbor Set'), REV1);
  assert.equal(await sam.page.locator('#sll .grip, #se:visible').count(), 0, 'no grips or editor');
  let menu = await setlistMenuRead(sam.page, 'Harbor Set');
  assert.deepEqual(menu.labels, ['Share setlist', 'Stage setlist']);
  assert.equal(menu.note, 'Only bandleaders edit setlists.');
  await shot(sam.page, 'sme1-sam-readonly-menu-dark');
  await closeSheet(sam.page);
  await shot(sam.page, 'sme1-sam-readonly-setlist-dark');
  await setLight(sam.page, true);
  await setlistMenuRead(sam.page, 'Harbor Set');
  await shot(sam.page, 'sme1-sam-readonly-menu-light');
  await closeSheet(sam.page);
  await shot(sam.page, 'sme1-sam-readonly-setlist-light');
  await setLight(sam.page, false);
  // Stage setlist still works: the sent version.
  await setlistMenu(sam.page, 'Harbor Set', 'Stage setlist');
  await sam.page.waitForSelector('#oot-stage .stg-canvas');
  assert.match(await sam.page.innerText('#oot-stage .stg-count'), /Published rev 1/);
  await sam.page.click('#oot-stage .stg-close');
  // Setlists ⋮: Share all setlists, no Add setlist, the same quiet line, no switch (leaders only).
  await J.openTab(sam.page, 'sets', '#setlists-menu-btn');
  await sam.page.click('#setlists-menu-btn');
  await sam.page.waitForSelector('#setlists-action-sheet');
  assert.deepEqual(await sam.page.$$eval('#setlists-action-sheet .songs-sheet-btn-label', (els) => els.map((e) => e.textContent.trim())).then((l) => l.filter((x) => /setlist/i.test(x))), ['Share all setlists']);
  assert.equal(await sam.page.innerText('#setlists-action-sheet .sl-ro-note'), 'Only bandleaders edit setlists.');
  await closeSheet(sam.page);
  // Mates ⋮ has no switch for a musician.
  await J.openTab(sam.page, 'band', '#band-roster-menu-btn');
  await sam.page.click('#band-roster-menu-btn');
  await sam.page.waitForSelector('#band-roster-action-sheet');
  assert.equal(await sam.page.locator('#band-roster-action-sheet .oot-sl-switch').count(), 0);
  await closeSheet(sam.page);

  // RULES CHECK (not a customer path): Sam's own account writing straight to the database is refused.
  const samUid = await uidForEmail('sam@sme.example.test', PW);
  const samDb = testEnv.authenticatedContext(samUid).firestore();
  const ref = samDb.doc(`bands/${B}/setlists/${slId}`);
  await assertSucceeds(ref.get());   // control: he reads it
  await assertFails(ref.update({ name: 'Sam was here', updatedBy: samUid }));
  await assertFails(samDb.doc(`bands/${B}/setlists/sam-new`).set({ name: 'Sam list', songs: [], createdBy: samUid, created: 1 }));
  await assertFails(samDb.doc(`bands/${B}`).update({ membersEditSetlists: true }), 'a musician cannot turn the switch on');

  // ── Pat turns the switch on (Mates ⋮ → Band options). ──
  await openSwitch(pat.page);
  await shot(pat.page, 'sme1-pat-switch-off-dark');
  await closeSheet(pat.page);
  await setLight(pat.page, true);
  await openSwitch(pat.page);
  await shot(pat.page, 'sme1-pat-switch-off-light');
  await closeSheet(pat.page);
  await flipSwitch(pat.page, true);
  await shot(pat.page, 'sme1-pat-switch-on-light');
  await closeSheet(pat.page);
  await setLight(pat.page, false);
  await openSwitch(pat.page);
  await shot(pat.page, 'sme1-pat-switch-on-dark');
  await closeSheet(pat.page);

  // Sam's phone follows at once (no reload): he reorders, as musicians did before.
  for (const end = Date.now() + 15000; ;) {
    menu = await setlistMenuRead(sam.page, 'Harbor Set');
    if (menu.labels.includes('Reorder songs') || Date.now() > end) break;
    await closeSheet(sam.page); await sam.page.waitForTimeout(500);
  }
  assert.ok(menu.labels.includes('Reorder songs') && menu.labels.includes('Add Song to Setlist') && menu.labels.includes('Rename setlist'), JSON.stringify(menu.labels));
  assert.equal(menu.note, '');
  assert.ok(!menu.labels.includes('Publish for the gig'), 'publishing stays with bandleaders');
  await sam.page.locator('#setlist-expanded-action-sheet button.songs-sheet-btn', { hasText: 'Reorder songs' }).click();
  await sam.page.waitForSelector('#ssl .sr .grip', { state: 'visible' });
  await dragSong(sam.page, 2, 0);
  await sam.page.click('#sl-save-order-icon');
  await waitForToast(sam.page, (t) => isSuccess(t) && t.text === 'Setlist order saved');
  const SAMS = ['Harbor Static', 'Valerie', 'Midnight Ferry'];
  assert.deepEqual(await openSetlist(sam.page, 'Harbor Set'), SAMS, 'Sam sees his own working draft');

  // Pat's phone: Sam's order (the working draft) and "Sam is editing".
  await J.openTab(pat.page, 'sets', '#sll .slc');
  await pat.page.waitForFunction(() => /Sam is editing/.test((document.querySelector('#sll .sl-sent') || {}).textContent || ''), null, { timeout: 15000 });
  assert.deepEqual(await openSetlist(pat.page, 'Harbor Set'), SAMS);
  assert.equal(await sentLine(pat.page), 'Sam is editing — not sent to the band yet.');
  await shot(pat.page, 'sme1-pat-sam-is-editing-dark');

  // ── Pat turns it off: Sam is read-only again, back on the sent version, and told his changes wait. ──
  await flipSwitch(pat.page, false);
  await closeSheet(pat.page);
  await J.openTab(sam.page, 'sets', '#sll .slc');
  await sam.page.waitForFunction(() => /Your changes aren.t sent yet/.test((document.querySelector('#sll .sl-sent') || {}).textContent || ''), null, { timeout: 15000 });
  assert.deepEqual(await openSetlist(sam.page, 'Harbor Set'), REV1);
  menu = await setlistMenuRead(sam.page, 'Harbor Set');
  assert.deepEqual(menu.labels, ['Share setlist', 'Stage setlist']);
  assert.equal(menu.note, 'Only bandleaders edit setlists.');
  // Share setlist (SETLIST-SHARE-DRAFT): what Sam shares is the version that was sent, not the unsent draft.
  await sam.page.locator('#setlist-expanded-action-sheet button.songs-sheet-btn', { hasText: 'Share setlist' }).click();
  await sam.page.waitForSelector('#oot-share-pv .spv-text');
  const shared = await sam.page.innerText('#oot-share-pv .spv-text');
  const order = REV1.map((t) => shared.indexOf(t));
  assert.ok(order.every((i) => i >= 0) && order[0] < order[1] && order[1] < order[2], 'shared text lists rev 1 in order: ' + shared);
  await sam.page.click('#oot-share-pv .spv-close');
  await shot(sam.page, 'sme1-sam-readonly-again-dark');
  // The database agrees (rules check again).
  await assertFails(ref.update({ name: 'Sam again', updatedBy: samUid }));
  // Pat still edits (control).
  menu = await setlistMenuRead(pat.page, 'Harbor Set');
  assert.ok(menu.labels.includes('Reorder songs') && menu.labels.includes('Publish for the gig'));
  await closeSheet(pat.page);
  for (const s of [pat, sam]) await s.ctx.close();
});
