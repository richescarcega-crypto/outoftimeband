// Consistency across the seven tabs, in the practice band (fictional), as a leader and as a musician.
//
// CS0 (OOT_CONSISTENCY_TAG=before|after) captures the visual inventory: every editor's primary button, every ⋮ menu,
// Close and Back, in both themes and at larger text, to docs/audit/2026-11-29-app-audit/samples/consistency/.
//
// Shortcuts (named, per CLAUDE.md): `?accounts=1` and the emulator test build; `samples=1` stands for the staging
// build's flag (Fill practice band); phones emulated with Playwright; computed styles read with page.evaluate;
// phone Back is page.goBack(); larger text is Chrome's 130 % zoom emulated as a 317×592 viewport.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { homeMenuImage, homeMenuItem, journeys } from './journeys.mjs';
import { CTX, BIG, BAND, capture, phoneBack, menuItems, kebabs } from './consistency-capture.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const TAG = process.env.OOT_CONSISTENCY_TAG || '';
const OUT = TAG ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'consistency') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-consistency-'));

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

async function fillPractice(page) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
}
async function setLight(page, on) {
  if (await page.evaluate(() => document.body.classList.contains('light')) === on) return;
  await J.openTab(page, 'home', '#home-menu-btn');
  try { await page.click('#home-menu-btn'); } catch (e) {
    await page.screenshot({ path: path.join(OUT, 'debug-setlight.png') });
    throw new Error('setLight: ' + String(e.message).split('\n').filter((l) => /intercepts/.test(l)).slice(0, 1).join('') + ' ' + e.message.split('\n')[0]);
  }
  await page.locator('button:visible', { hasText: 'Display mode' }).click();
  await page.click('#mode-btn');
  await page.waitForFunction((v) => document.body.classList.contains('light') === v, on);
  await page.locator('#display-mode-modal.on [onclick*="clM"]').first().click().catch(() => page.keyboard.press('Escape'));
}
const close = (page) => J.closeOverlays(page);

/** The four reference editors and their neighbours, from the screens a person uses. */
async function editors(page, C, sfx = '', opts = {}) {
  const errs = [];
  const step = async (name, fn) => {
    try { await fn(); } catch (e) { errs.push(name + ': ' + String(e.message).split('\n')[0]); }
    await phoneBack(page).catch(() => {});
    // Back should have closed the top layer; record any sheet it left open, then close it with its ×.
    const left = await page.evaluate(() => Array.from(document.querySelectorAll('.oot-sheet-ov, #share-chooser-overlay, #r636-setlist-create-backdrop')).filter((e) => e.getClientRects().length).map((e) => e.id || e.className));
    if (left.length) { errs.push(name + ': Back left open ' + left.join(', ')); await page.evaluate(() => document.querySelectorAll('.oot-sheet-ov, #share-chooser-overlay, #r636-setlist-create-backdrop').forEach((e) => { const x = e.querySelector('[aria-label="Close"], [class$="-close"]'); if (x) x.click(); else e.remove(); })); }
    await close(page).catch(() => {});
  };
  // 1. Songs → a song → its links → Edit Song Links → the song editor.
  await step('song-editor', async () => {
    await J.openTab(page, 'songs', '#song-search');
    await page.fill('#song-search', 'Valerie'); await page.waitForTimeout(500);
    const v = page.locator('#library-list .song-lib-card', { hasText: 'Valerie' }).first();
    await v.waitFor();
    await v.locator('.song-lib-title, .song-title').first().click({ timeout: 3000 }).catch(() => v.click());
    await page.waitForSelector('#song-resources-modal.on .song-resource-btn[data-kind="edit"]');
    if (!sfx) await C.shot(page, 'song-links' + sfx, null);
    await page.click('#song-resources-modal .song-resource-btn[data-kind="edit"]');
    await page.waitForSelector('#song-info-modal.on #si-save-btn', { state: 'visible' });
    await C.shot(page, 'song-editor' + sfx, '#si-save-btn');
    await page.fill('#song-search', '').catch(() => {});
  });
  // 2. Setlists → Practice Set A → ⋮ → Rename / Reorder.
  await step('setlist-reorder', async () => {
    await J.openTab(page, 'sets', '#setlists-menu-btn');
    const card = page.locator('#sll .slc', { hasText: 'Practice Set A' }).first();
    if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
    await page.locator('.setlist-expanded-kebab').first().click();
    await page.waitForTimeout(300);
    if (!sfx) await C.shot(page, 'setlist-menu', null, { items: await menuItems(page) });
    await page.locator('button.songs-sheet-btn', { hasText: /Reorder/ }).first().click();
    await page.waitForSelector('#ssl .sr', { state: 'visible' });
    await C.shot(page, 'setlist-reorder' + sfx, '#sl-save-order-icon');
  });
  // 3. Calendar → a free day → Show → the new gig.
  await step('add-gig', async () => {
    await J.openTab(page, 'cal', '#sc-cal .dc');
    await J.toMonth(page, 1);
    await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: /^9$/ }) }).first().click();
    await page.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 5000 });
    if (!(await page.locator('#evm.on').count())) await page.locator('#cal-drawer .cal-drawer-add-btn').first().click();
    if (!sfx) await C.shot(page, 'event-kind', null);
    await page.locator('#evm button', { hasText: 'Show, performance' }).click();
    await page.waitForSelector('#gd-name');
    await C.shot(page, 'add-gig' + sfx, '#gig-detail-modal .oot-save-changes');
  });
  // 4. Mates → a mate's ⋮ → Edit name & instrument.
  await step('edit-mate', async () => {
    await J.openTab(page, 'band', '#band-roster-menu-btn');
    const row = page.locator('#ml [data-mid]', { hasText: opts.mate || 'Sample Jordan' }).first();
    await row.locator('.oot-pop-kebab').tap();
    if (!sfx) await C.shot(page, 'member-menu' + (opts.role || ''), null, { items: await menuItems(page) });
    await page.click('.cal-ev-menu .mbr-edit');
    await page.waitForSelector('#oot-mbr-edit .me-save');
    await C.shot(page, 'edit-mate' + sfx, '#oot-mbr-edit .me-save');
  });
  if (sfx) return errs;
  // Neighbours: contact, new setlist, band photo, rehearsal, edit gig, setlist editor (songs).
  await step('add-contact', async () => {
    await J.openTab(page, 'band', '#band-roster-menu-btn');
    if (!(await page.locator('#contacts-add-btn button').isVisible())) await page.click('#contacts-pill');
    await page.locator('#contacts-add-btn button').click();
    await page.waitForSelector('#contact-modal.on #ct-name');
    await C.shot(page, 'add-contact', '#contact-save-btn');
  });
  await step('add-setlist', async () => {
    await J.openTab(page, 'sets', '#setlists-menu-btn');
    await page.click('#setlists-menu-btn');
    await page.waitForTimeout(300);
    await C.shot(page, 'setlists-menu', null, { items: await menuItems(page) });
    await page.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
    await page.waitForSelector('#r636-setlist-name');
    await C.shot(page, 'add-setlist', '#r636-create-save');
  });
  await step('add-rehearsal', async () => {
    await J.openTab(page, 'cal', '#sc-cal .dc');
    await J.toMonth(page, 1);
    await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: /^10$/ }) }).first().click();
    await page.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 5000 });
    if (!(await page.locator('#evm.on').count())) await page.locator('#cal-drawer .cal-drawer-add-btn').first().click();
    await page.locator('#evm button', { hasText: 'Practice, run-through, prep' }).click();
    await page.waitForSelector('#rh-title');
    await C.shot(page, 'add-rehearsal', '#gig-detail-modal .oot-save-changes');
  });
  await step('band-photo', async () => {
    await J.openTab(page, 'home', '#oot-home-photo');
    if (await page.locator('#oot-home-photo .oot-home-photo-add').count()) await page.click('#oot-home-photo .oot-home-photo-add'); else await homeMenuImage(page, 'home');
    await page.waitForSelector('#oot-media .med-save');
    await C.shot(page, 'band-photo', '#oot-media .med-save');
  });
  // Menus on each tab.
  for (const [tab, ready, btn, name] of [['home', '#home-menu-btn', '#home-menu-btn', 'home-menu'], ['songs', '#song-search', '#songs-menu-btn', 'songs-menu'], ['band', '#band-roster-menu-btn', '#band-roster-menu-btn', 'mates-menu'], ['pay', '#pay-menu-btn', '#pay-menu-btn', 'pay-menu'], ['cal', '#sc-cal .dc', '#cal-viewbar .cal-more', 'calendar-menu']]) {
    await step(name, async () => {
      await J.openTab(page, tab, ready);
      await page.click(btn); await page.waitForTimeout(400);
      await C.shot(page, name + (opts.role || ''), null, { items: await menuItems(page) });
    });
  }
  // Each tab as it opens.
  for (const [tab, ready] of [['home', '#home-menu-btn'], ['cal', '#sc-cal .dc'], ['songs', '#song-search'], ['sets', '#setlists-menu-btn'], ['chat', '#chat-threads .chat-band-row'], ['band', '#band-roster-menu-btn'], ['pay', '#pay-menu-btn']]) {
    await step('tab-' + tab, async () => {
      await J.openTab(page, tab, ready);
      if (tab === 'sets') { const c = page.locator('#sll .slc').first(); if (await c.count()) await c.click(); }   // an open setlist card shows its ⋮
      if (tab === 'band') { const r = page.locator('#ml [data-mid]').first(); if (await r.count()) await r.scrollIntoViewIfNeeded(); }
      await C.shot(page, 'tab-' + tab + (opts.role || ''), null, { kebabs: await kebabs(page) });
    });
  }
  return errs;
}

test('CS0 visual inventory (before / after): editors, menus, Close and Back, both themes, larger text, leader and musician', { skip: !TAG }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rowan = await J.phone('CS-rowan', [], null, CTX), dana = await J.phone('CS-dana', [], null, CTX);
  const page = rowan.page;
  await J.startBand(rowan, 'Rowan', 'rowan@example.test', BAND);
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await fillPractice(page);
  page.setDefaultTimeout(8000); dana.page.setDefaultTimeout(8000);
  await J.join(dana, await J.inviteLink(page), 'Dana', 'dana@example.test', BAND);
  const C = capture(OUT, TAG);
  const errs = [];
  errs.push(...await editors(page, C));
  console.log('CS0 errors so far:', JSON.stringify(errs, null, 1));
  await setLight(page, true);
  errs.push(...await editors(page, C, '-light'));
  await setLight(page, false);
  await page.setViewportSize(BIG); await page.waitForTimeout(600);
  errs.push(...await editors(page, C, '-large'));
  await page.setViewportSize(CTX.viewport);
  // The musician: the same screens where she can reach them.
  const D = capture(OUT, TAG + '-musician');
  await dana.page.reload(); await J.homeShows(dana.page, BAND);
  errs.push(...(await editors(dana.page, D, '', { mate: 'Dana', role: '' })).map((e) => 'musician ' + e));
  C.rec.errors = errs; C.save(); D.save();
  for (const s of [rowan, dana]) await s.ctx.close();
  console.log('CS0 errors:', JSON.stringify(errs, null, 1));
});
