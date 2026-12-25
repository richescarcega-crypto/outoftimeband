// Browser test (MENU-REOPEN, Dec 24): every tab's ⋮ menu opens again after it was closed by tapping outside, by its ×,
// and after one of its items opened a sheet, including when the ⋮ is tapped again at once, while the menu is still
// handing off to the sheet (the hand-off keeps the menu up until the sheet is in; a second ⋮ used to find that
// menu and close it, so "Share Pay log" or "Publish for the gig" never appeared). Local emulators, a fictional band.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build;
//   - the sheet an item opens is closed with its × (journeys closeOverlays, then any visible Close button).
//
// Run with: npm run test:browser
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, menuCameBack } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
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

// [tab, its ready selector, the ⋮ button, an item that opens a sheet, that sheet]
const TABS = [
  ['pay', '#pay-menu-btn', '#pay-menu-btn', 'Share Pay log', '#share-chooser-overlay'],
  ['songs', '#songs-menu-btn', '#songs-menu-btn', 'Import or paste songs', '#import-songs-modal'],
  ['sets', '#setlists-menu-btn', '#setlists-menu-btn', 'Who can change setlists', '#oot-sl-perms'],
  ['band', '#band-roster-menu-btn', '#band-roster-menu-btn', 'Roles', '#oot-roles'],
];

test('MENU-REOPEN: each tab\'s ⋮ opens three times running: after tapping outside, after ×, after an item\'s sheet (and at once, mid hand-off)', { timeout: 400000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('MR-pat', [], null, PHONE), p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat.mr@example.test', 'Harbor Street Band');
  const items = () => p.locator('.oot-action-backdrop .songs-sheet-btn');
  const menuUp = async (tab, how) => {
    await items().first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    assert.ok(await items().count() > 0, `${tab}: the ⋮ menu opened (${how})`);
  };
  // Close whatever sheet the item opened: its × (any visible Close button), as a person would.
  const closeSheets = async () => {
    await J.closeOverlays(p);
    for (let i = 0; i < 6; i++) {
      const c = p.locator('#share-chooser-overlay [aria-label^="Close"]:visible, #import-songs-modal [aria-label^="Close"]:visible, .ov.on [aria-label^="Close"]:visible, .oot-sheet-ov [aria-label^="Close"]:visible, .ov.on .oot-x:visible, .oot-sheet-ov .inv-close:visible, #import-songs-modal .oot-x:visible, #oot-sl-perms .oot-x:visible, #oot-roles .oot-x:visible');
      if (!(await c.count())) break;
      await c.first().click().catch(() => {});
      await p.waitForTimeout(250);
    }
  };
  const menuGone = () => p.waitForFunction(() => !document.querySelector('.oot-action-backdrop'), null, { timeout: 5000 });
  for (const [tab, ready, btn, label, sheet] of TABS) {
    await J.openTab(p, tab, ready);
    // 1) Tap outside the menu.
    await p.click(btn); await menuUp(tab, 'first time');
    await p.mouse.click(206, 20); await menuGone();
    // 2) Its × (or a tap outside where a menu has none).
    await p.click(btn); await menuUp(tab, 'after tapping outside');
    const x = p.locator('.oot-action-backdrop .songs-sheet-x').first();
    if (await x.isVisible().catch(() => false)) await x.click(); else await p.mouse.click(206, 20);
    await menuGone();
    // 3) An item that opens a sheet; the ⋮ is tapped again at once (mid hand-off), then after the sheet is closed.
    await p.click(btn); await menuUp(tab, 'after ×');
    await items().filter({ hasText: label }).first().click();
    await p.locator(sheet).first().waitFor({ state: 'visible', timeout: 10000 });
    await closeSheets();
    // CLOSE-BACK-ALL: closing the item's sheet brings back the ⋮ it was opened from; its × closes it.
    await menuCameBack(p);
    await menuGone();
    await J.openTab(p, tab, ready);
    await p.click(btn); await menuUp(tab, 'after "' + label + '" opened and closed');
    await items().filter({ hasText: label }).first().click();
    await p.waitForTimeout(30);
    await p.click(btn, { force: true }).catch(() => {});   // a second ⋮ tap at once, while the menu hands off
    await p.waitForTimeout(800);
    await closeSheets();
    await J.openTab(p, tab, ready);
    await p.click(btn); await menuUp(tab, 'after a ⋮ tap mid hand-off');
    await p.mouse.click(206, 20); await menuGone();
  }
  await pat.ctx.close();
});
