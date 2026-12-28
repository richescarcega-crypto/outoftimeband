// Browser test CL1: the app-wide cleanup of repeated controls, labels and menus, with the reference-day rehearsal
// (a Thursday, like Rich's December 3) as the reference: the day card tells you what's happening, tapping its body
// shows the details, ⋮ holds the actions; Edit gives one Save changes and a way back to where you came from.
// Fictional band "Fictional Fridays": Rich (owner) and Dana (member). Galaxy width (412 × 770), touch.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright;
//   - phone Back is page.goBack(); "larger text" is Chrome's 130 % page zoom emulated as a 317 × 592 viewport;
//   - what is on screen is read with read-only page.evaluate (labels, which screen is open);
//   - Firestore is not read or written directly; every record is made through the app's screens (cleanup-shots.mjs).
//
// Screenshots: OOT_WRITE_CLEANUP_SAMPLES=1 writes the "after-*" set beside the "before-*" set in
// docs/audit/2026-11-29-app-audit/samples/cleanup/.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { CTX, buildBand, openDay, shooter, openContacts } from './cleanup-shots.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BIG = { width: 317, height: 592 };
const OUT = process.env.OOT_WRITE_CLEANUP_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'cleanup') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-cleanup-'));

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

const phoneBack = async (page) => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(700); };
/** A moved or retimed rehearsal asks "Tell the band?" a moment after Save: Not now. */
const notNow = async (page) => { try { await page.waitForSelector('#app-confirm', { state: 'visible', timeout: 2500 }); await page.click('#app-confirm-cancel'); await page.waitForTimeout(300); } catch (e) {} };
const lines = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);
const card = (page, title) => page.locator('#cal-drawer .cal-event-detail-card', { has: page.locator('.cal-event-title', { hasText: new RegExp('^' + title + '$') }) });
/** The labels in an open pop-up ⋮ (first line of each item). */
// A row's label: the event ⋮ is the standard sheet (its icon apart, CAL-EV-MENU-NAVY); the other pop-ups' first line.
const popItems = (page) => page.$$eval('.cal-ev-menu .cal-ev-item', (els) => els.map((e) => (e.querySelector('.songs-sheet-btn-label') || e).innerText.split('\n')[0].trim()));
/** The labels in an open bottom-sheet ⋮ (Details, editor). */
const sheetItems = (page) => page.$$eval('#detail-action-sheet .songs-sheet-btn-label', (els) => els.map((e) => e.textContent.trim()));
const screen = (page) => page.evaluate(() => ({
  modal: document.getElementById('gig-detail-modal').classList.contains('on') ? document.getElementById('gd-title').textContent.trim() : null,
  drawer: (() => { const d = document.getElementById('cal-drawer'); return d && getComputedStyle(d).display !== 'none' && d.getClientRects().length > 0 ? (d.querySelector('.cal-drawer-title') || {}).textContent : null; })(),
  menu: !!document.querySelector('.cal-ev-menu, #detail-action-backdrop')
}));
async function setLight(page, on) {
  if (await page.evaluate(() => document.body.classList.contains('light')) === on) return;
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('button:visible', { hasText: 'Display mode' }).click();
  await page.click('#mode-btn');
  await page.waitForFunction((v) => document.body.classList.contains('light') === v, on);
  await page.locator('#display-mode-modal.on [onclick*="clM"]').first().click().catch(() => page.keyboard.press('Escape'));
}

test('CL1 cleanup: the rehearsal day card, Details and the editor; gigs alike; Contacts, Songs, Mates, Home and Chat; calendar-file wording; roles, menus, Back, both themes, larger text', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('CL-rich', [], null, CTX), dana = await J.phone('CL-dana', [], null, CTX);
  const { D, G } = await buildBand(J, { rich, dana }, waitForToast);
  const shot = shooter(OUT, 'after');
  const page = rich.page;

  // ── 1. The day card (leader) ──
  await openDay(J, page, D);
  const plain = card(page, 'Rehearsal'), horn = card(page, 'Horn section run-through');
  assert.equal(await plain.locator('.cal-ev-tag').count(), 0, '"Rehearsal" says Rehearsal once (no REHEARSAL tag above it)');
  assert.equal(await horn.locator('.cal-ev-tag').innerText(), 'REHEARSAL', 'a custom title keeps a compact rehearsal tag');
  assert.match(await plain.innerText(), /7:00 PM – 9:00 PM[\s\S]*The Garage, 12 Elm Street/, 'time and place on the card');
  assert.equal(await page.locator('#cal-drawer .cal-ev-edit, #cal-drawer .cal-ev-sharereh').count(), 0, 'no standalone Edit or Share pills');
  await shot(page, 'a-daycard-leader');
  // ⋮: the dots open it as the ⋮ sheet; its × closes it; Back closes it; the drawer stays.
  const dayBefore = await screen(page);
  await plain.locator('.cal-ev-kebab').tap();
  assert.deepEqual(await popItems(page), ['Edit rehearsal', 'Share rehearsal', 'Cancel rehearsal…', 'Delete rehearsal…'], 'Cancel tells the band; Delete is for mistakes (Dec 9)');
  await shot(page, 'a2-daycard-menu-leader');
  await page.locator('#cal-ev-sheet .songs-sheet-x').tap();
  assert.deepEqual(await screen(page), dayBefore, 'its × closes it; the drawer stays');
  await plain.locator('.cal-ev-kebab').tap(); await phoneBack(page);
  assert.deepEqual(await screen(page), dayBefore, 'Back closes the ⋮; the drawer stays');
  // ⋮ → Delete names the rehearsal and its date in the confirmation (then keep it).
  await plain.locator('.cal-ev-kebab').tap();
  await page.click('.cal-ev-menu .cal-ev-delete');
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await page.innerText('#app-confirm'), /Delete Rehearsal\?[\s\S]*Thu/);
  await page.click('#app-confirm-cancel');
  // ⋮ → Share rehearsal: the rehearsal preview; Back → the same drawer.
  await plain.locator('.cal-ev-kebab').tap();
  await page.click('.cal-ev-menu .cal-ev-share');
  await page.waitForSelector('#oot-schedshare .ss-one');
  assert.equal(await page.innerText('#oot-schedshare .ss-one-title'), 'Rehearsal');
  assert.match(await page.innerText('#oot-schedshare .ss-ics-note'), /^Calendar files: one-time copy\. Future changes won’t update automatically\.$/);
  assert.deepEqual(await page.$$eval('#oot-schedshare .ss-dest button', (bs) => bs.map((b) => b.childNodes[0].textContent.trim())), ['Fictional Fridays chat', 'A bandmate…', 'Text message', 'Email', 'Share calendar file', 'Download calendar file']);
  await shot(page, 'a3-share-rehearsal-preview');
  // CLOSE-BACK-ALL: Back from the preview → the card's ⋮ it was opened from; Back again → the same drawer.
  await phoneBack(page);
  assert.deepEqual(await screen(page), { ...dayBefore, menu: true }, 'Back from the preview → the card’s ⋮, over the same drawer');
  await phoneBack(page);
  assert.deepEqual(await screen(page), dayBefore, 'Back again → the same drawer');

  // ── 2. Details: tap the card body ──
  await plain.locator('.cal-ev-below').click();
  await page.waitForSelector('#gig-detail-modal.on .r382-rh-hero');
  assert.equal(await page.innerText('#gd-title'), 'Rehearsal details');
  assert.equal(await page.locator('#gig-detail-modal .r366-gig-kicker').count(), 0, 'Details: "Rehearsal" once');
  assert.equal(await page.locator('#gig-detail-modal .oot-edit-inline, #gig-detail-modal .oot-share-reh').count(), 0, 'no Edit or Share pills in Details');
  assert.equal(await page.locator('#gig-detail-modal .oot-cal:not([hidden])').count(), 0, 'no calendar card: Download calendar file is in ⋮ (CAL-FILE-NOTICE)');
  await shot(page, 'b-details-leader');
  await page.click('#gig-detail-modal #r366-gig-menu-wrap .oot-detail-kebab');
  assert.deepEqual(await sheetItems(page), ['Edit rehearsal', 'Download calendar file', 'Cancel rehearsal…', 'Delete rehearsal…'], 'Share rehearsal lives in the day card\'s ⋮ only');
  await shot(page, 'b2-details-menu-leader');

  // ── 3. The editor (from Details): one Save changes; ⋮ holds only Delete; Save / × / Back → Details ──
  await page.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Edit rehearsal' }).click();
  await page.waitForSelector('#gig-detail-modal.on .oot-save-changes');
  assert.equal(await page.innerText('#gd-title'), 'Edit rehearsal');
  assert.deepEqual(await page.$$eval('#gig-detail-modal #gd-body button', (bs) => bs.filter((b) => /save|delete|trash/i.test(b.className + ' ' + (b.getAttribute('aria-label') || '') + ' ' + b.textContent)).map((b) => b.textContent.trim())), ['Save changes'], 'one Save changes, no Delete beside it');
  await page.evaluate(() => { const b = document.querySelector('#gig-detail-modal .oot-save-changes'); b.scrollIntoView({ block: 'center' }); });
  await shot(page, 'c-editor-leader');
  await page.click('#gig-detail-modal #r366-gig-menu-wrap .oot-detail-kebab');
  assert.deepEqual(await sheetItems(page), ['Cancel rehearsal…', 'Delete rehearsal…'], 'the editor\'s ⋮: no Edit (it is the editor); Cancel and Delete only');
  await shot(page, 'c3-editor-menu-leader');
  await page.click('#detail-action-sheet .songs-sheet-x');
  // Save changes → Details, showing the change.
  await page.fill('#rh-end', '9:30 PM').catch(async () => { await page.locator('#gig-detail-modal input[id$="end"], #gig-detail-modal input[aria-label*="End"]').first().fill('9:30 PM'); });
  await page.click('#gig-detail-modal .oot-save-changes');
  await page.waitForFunction(() => document.getElementById('gd-title').textContent.trim() === 'Rehearsal details', null, { timeout: 10000 });
  await page.waitForFunction(() => /9:30 PM/.test(document.getElementById('gd-body').innerText), null, { timeout: 10000 });
  await notNow(page);   // "Tell the band?" (Not now)
  // × → Details.
  await page.click('#gig-detail-modal #r366-gig-menu-wrap .oot-detail-kebab');
  await page.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Edit rehearsal' }).click();
  await page.waitForSelector('#gig-detail-modal.on .oot-save-changes');
  // An unsaved edit: × asks Keep editing / Discard changes.
  await page.fill('#rh-loc', 'Somewhere else (unsaved)');
  await page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await page.innerText('#app-confirm'), /Discard changes\?/);
  assert.deepEqual([await page.innerText('#app-confirm-ok'), await page.innerText('#app-confirm-cancel')], ['Discard changes', 'Keep editing']);
  await page.click('#app-confirm-cancel');
  assert.equal(await page.innerText('#gd-title'), 'Edit rehearsal', 'Keep editing: still editing');
  assert.equal(await page.inputValue('#rh-loc'), 'Somewhere else (unsaved)', 'the edit is still there');
  await page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  await page.click('#app-confirm-ok');
  await page.waitForFunction(() => document.getElementById('gd-title').textContent.trim() === 'Rehearsal details', null, { timeout: 5000 }).catch(() => {});
  assert.equal(await page.innerText('#gd-title'), 'Rehearsal details', 'Discard changes → Details');
  assert.ok(!/Somewhere else/.test(await page.innerText('#gd-body')), 'nothing was saved');
  // Unchanged: × returns at once (no question).
  await page.click('#gig-detail-modal #r366-gig-menu-wrap .oot-detail-kebab');
  await page.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Edit rehearsal' }).click();
  await page.waitForSelector('#gig-detail-modal.on .oot-save-changes');
  await page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();
  assert.equal(await page.locator('#app-confirm').isVisible(), false);
  assert.equal(await page.innerText('#gd-title'), 'Rehearsal details', '× → Details');
  // Back → Details; Back again → the same drawer.
  await page.click('#gig-detail-modal #r366-gig-menu-wrap .oot-detail-kebab');
  await page.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Edit rehearsal' }).click();
  await page.waitForSelector('#gig-detail-modal.on .oot-save-changes');
  await phoneBack(page);
  assert.equal(await page.innerText('#gd-title'), 'Rehearsal details', 'Back → Details');
  await phoneBack(page);
  assert.equal((await screen(page)).modal, null);
  assert.ok((await screen(page)).drawer, 'Back from Details → the drawer');
  // From the card's ⋮ → Edit → Save changes → back on the drawer (where it was opened).
  await openDay(J, page, D);
  await card(page, 'Horn section run-through').locator('.cal-ev-kebab').tap();
  await page.click('.cal-ev-menu .cal-ev-edit-item');
  await page.waitForSelector('#gig-detail-modal.on .oot-save-changes');
  assert.ok(await page.isDisabled('#gig-detail-modal .oot-save-changes'), 'Save changes dimmed until something changes (SAVE-WHEN-CHANGED)');
  await page.fill('#rh-end', '10:00 PM').catch(async () => { await page.locator('#gig-detail-modal input[id$="end"], #gig-detail-modal input[aria-label*="End"]').first().fill('10:00 PM'); });
  await page.click('#gig-detail-modal .oot-save-changes');
  await page.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  assert.ok((await screen(page)).drawer, 'Save changes from the card → the drawer');
  await notNow(page);

  // ── 4. A musician (Dana): the card's ⋮ shares; Details ⋮ shares; nothing to edit or delete ──
  const dp = dana.page; await dp.reload(); await J.homeShows(dp, 'Fictional Fridays');
  await openDay(J, dp, D);
  await card(dp, 'Rehearsal').locator('.cal-ev-kebab').tap();
  assert.deepEqual(await popItems(dp), ['Share rehearsal']);
  await dp.locator('#cal-ev-sheet .songs-sheet-x').tap();
  await shot(dp, 'd-daycard-member');
  await card(dp, 'Rehearsal').locator('.cal-ev-below').click();
  await dp.waitForSelector('#gig-detail-modal.on .r382-rh-hero');
  // A musician's Rehearsal Details ⋮ holds only Download calendar file (CAL-FILE-NOTICE); Share is on the day card.
  await dp.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  assert.deepEqual(await dp.$$eval('#detail-action-sheet .songs-sheet-btn-label', (els) => els.map((e) => e.textContent.trim())), ['Download calendar file']);
  await dp.click('#detail-action-sheet .songs-sheet-x');
  await shot(dp, 'd2-details-member');

  // ── 5. The gig card: the same shape (Cancel vs Delete kept distinct and explained) ──
  await openDay(J, page, G);
  const gig = card(page, 'Harbor Night');
  assert.equal(await gig.locator('.cal-ev-edit').count(), 0);
  await gig.locator('.cal-ev-kebab').tap();
  assert.deepEqual(await page.$$eval('.cal-ev-menu .cal-ev-item', (els) => els.map((e) => [...e.querySelectorAll('.songs-sheet-btn-label, .songs-sheet-btn-sub')].map((x) => x.innerText.trim()).join(' — '))),
    ['Edit gig', 'Share gig', 'Send a gig change…', 'Cancel gig… — Stays on the calendar as canceled; tells the band', 'Delete gig… — Removes the record (no notice)']);
  await shot(page, 'e-gig-daycard-menu-leader');
  await page.locator('#cal-ev-sheet .songs-sheet-x').tap();

  // ── 6. Contacts: one ⋮ (Edit, Delete) instead of a pencil and a trash ──
  await openContacts(J, page);
  const row = page.locator('#contacts-list [data-contact-id]').first();
  await row.locator('[data-cid2]').click();
  assert.equal(await row.locator('.oot-contact-edit-icon, .oot-contact-trash-icon').count(), 0);
  await row.locator('.oot-pop-kebab').tap();
  assert.deepEqual(await popItems(page), ['Edit contact', 'Delete contact…']);   // the standard ⋮ sheet (POP-MENUS-NAVY): labels without the icon
  await shot(page, 'f-contact-row');
  await page.click('.cal-ev-menu .oot-contact-delete');
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await page.innerText('#app-confirm'), /Delete Pat Promoter \(fictional\)\?/);
  await page.click('#app-confirm-cancel');
  await row.locator('.oot-pop-kebab').tap();
  await page.click('.cal-ev-menu .oot-contact-edit');
  await page.waitForSelector('#contact-modal.on #ct-name');
  assert.equal(await page.innerText('#contact-save-btn'), 'Save changes');
  await page.locator('#contact-modal.on [onclick*="clM"]').first().click().catch(() => phoneBack(page));
  // CLOSE-BACK-ALL: closing it brings back the contact's ⋮ it was opened from, at once since MENU-RETURN-FLASH (a tap
  // made in the 200 ms before it came back used to go to the page under it): its ×, as a person would.
  await J.closeOverlays(page);
  // Mates ⋮: Invite a musician (always there for leaders; the big panel is only a first-time setup aid), no Add member.
  await page.click('#band-roster-menu-btn');
  const matesItems = await page.$$eval('.songs-sheet-btn-label', (els) => els.map((e) => e.textContent.trim()));
  assert.ok(matesItems.filter((x) => x === 'Invite a musician').length === 1 && !matesItems.includes('Add member'), JSON.stringify(matesItems));
  await phoneBack(page);

  // ── 7. Songs: the editor's one Save; single-song Delete in its ⋮; bulk delete stays in the Songs ⋮ ──
  await J.openTab(page, 'songs', '#songs-menu-btn');
  await page.click('#songs-menu-btn');
  assert.ok((await page.$$eval('.songs-sheet-btn-label', (els) => els.map((e) => e.textContent.trim()))).some((t) => /Delete songs/i.test(t)), 'bulk delete kept');
  await phoneBack(page);
  await page.locator('#library-list .song-lib-card', { hasText: 'Midnight Ferry' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-key');   // the title opens Song details (the approved Songs workflow)
  // Song details leads with the band's key, BPM, lead vocal and length, not r968's read-only rows repeating the fields below.
  assert.equal(await page.locator('#song-info-modal.on #si-facts').count(), 1);
  assert.doesNotMatch(await page.innerText('#si-body'), /Keyboards/, 'no read-only copy of the fields below');
  assert.equal(await page.isVisible('#si-delete-btn'), false, 'no Delete beside Save');
  assert.equal(await page.innerText('#si-save-btn'), 'Save');
  await page.click('#si-more');
  await page.waitForSelector('.song-menu .sd-lyr-add');
  const sheetLabels = await page.$$eval('.song-menu .songs-sheet-btn-label', (els) => els.map((e) => e.textContent.trim()));
  assert.deepEqual(await sheetLabels, ['Add lyrics', 'Import a chord file', 'Practice this song', 'How lyrics work', 'Find missing details', 'Edit name or artist', 'Send feedback', 'Delete song…']);   // request 277: Send feedback in every band
  await page.click('.cal-ev-menu .songs-sheet-x');   // the ⋮ sheet's × (POP-MENUS-NAVY)
  await page.evaluate(() => document.getElementById('si-action-row').scrollIntoView({ block: 'end' }));
  await shot(page, 'h-song-editor');
  await page.locator('#song-info-modal.on [aria-label="Close song details"]').first().click();

  // ── 8. Home ⋮: Band activity once; Chat header says the band once ──
  await J.openTab(page, 'home', '#home-menu-btn');
  const homeItems = await J.homeMenuLabels(page);
  assert.equal(homeItems.filter((t) => /activity/i.test(t)).length, 1, JSON.stringify(homeItems));
  await J.closeSheet(page);
  await J.openBandChat(page);
  assert.match(await page.innerText('#chat-thread-screen'), /Everyone in the band · 2 members/);

  // ── 9. Light theme and larger text: card, Details, editor ──
  await setLight(page, true);
  await openDay(J, page, D);
  await shot(page, 'l-daycard-light');
  await card(page, 'Rehearsal').locator('.cal-ev-below').click();
  await page.waitForSelector('#gig-detail-modal.on .r382-rh-hero');
  await shot(page, 'l2-details-light');
  await page.click('#gig-detail-modal #r366-gig-menu-wrap .oot-detail-kebab');
  await page.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Edit rehearsal' }).click();
  await page.waitForSelector('#gig-detail-modal.on .oot-save-changes');
  await page.evaluate(() => document.querySelector('#gig-detail-modal .oot-save-changes').scrollIntoView({ block: 'center' }));
  await shot(page, 'l3-editor-light');
  await phoneBack(page); await phoneBack(page);
  await setLight(page, false);
  await page.setViewportSize(BIG); await page.waitForTimeout(800);
  await openDay(J, page, D);
  const kb = await card(page, 'Rehearsal').locator('.cal-ev-kebab').boundingBox();
  const cb = await card(page, 'Rehearsal').boundingBox();
  assert.ok(kb.x >= cb.x && kb.x + kb.width <= cb.x + cb.width + 1, 'larger text: ⋮ stays inside the card');
  await shot(page, 'm-daycard-larger-text');
  await card(page, 'Rehearsal').locator('.cal-ev-kebab').tap();
  await shot(page, 'm2-daycard-menu-larger-text');
  await phoneBack(page);
  await card(page, 'Rehearsal').locator('.cal-ev-below').click();
  await page.click('#gig-detail-modal #r366-gig-menu-wrap .oot-detail-kebab');
  await page.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Edit rehearsal' }).click();
  await page.waitForSelector('#gig-detail-modal.on .oot-save-changes');
  await page.evaluate(() => document.querySelector('#gig-detail-modal .oot-save-changes').scrollIntoView({ block: 'center' }));
  const sv = await page.locator('#gig-detail-modal .oot-save-changes').boundingBox();
  await shot(page, 'm3-editor-larger-text');
  const bodyW = await page.evaluate(() => document.getElementById('gd-body').getBoundingClientRect().width);
  assert.ok(sv.height >= 44 && sv.width >= bodyW * 0.8, 'larger text: Save changes stays a full-width, tappable button: ' + JSON.stringify({ sv, bodyW }));
  await page.setViewportSize(CTX.viewport);
  for (const s of [rich, dana]) await s.ctx.close();
});
