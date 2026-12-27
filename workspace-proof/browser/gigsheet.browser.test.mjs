// GIG-SHEET step 1 (approved plan, Dec 21): Gig details ⋮ → Print gig sheet. One black-on-white page for the gig:
// when, where, times, the show's notes and the sent setlist. Kit (bandleader) and Rue (musician) start from nothing.
// Shortcuts a customer can't take, named: window.print is stubbed to record the call (a test can't press a printer's
// buttons), and page.emulateMedia({ media: 'print' }) shows what the printer gets.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors, gigMenu } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const SHOTS = process.env.OOT_THREE_SHOTS || '';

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

function friday() {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
  return { months: 1, day: d.getDate() + 7 };
}
async function addSong(page, title, artist, key, note) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-artist-edit', artist);
  await page.fill('#si-key', key);
  if (note) await page.fill('#si-notes', note);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
async function setlistMenu(page, name, label) {
  await J.openTab(page, 'sets', '#sll .slc');
  const card = page.locator('#sll .slc', { hasText: name }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  if (label === 'Stage mode') return page.locator('#sll .sl-stage-go').first().click();   // its own button, under the setlist's title
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.locator('button.songs-sheet-btn', { hasText: label }).first().click();
}
async function pick(page, titles) {
  await page.waitForSelector('#song-picker', { state: 'visible' });
  for (const t of titles) await page.locator('#picker-list > div', { hasText: t }).first().click();
  await page.click('#song-picker button[onclick="addPickedSongs()"]');
}

/** Gig details ⋮ → Print gig sheet; returns what the printer gets. */
async function printSheet(page, F, shot) {
  await J.openGig(page, F);
  await page.evaluate(() => { window.__printCalls = 0; window.print = () => { window.__printCalls++; }; });   // shortcut: print stubbed (named above)
  await gigMenu(page, 'Print gig sheet');
  await page.waitForFunction(() => window.__printCalls === 1, null, { timeout: 10000 });
  await page.emulateMedia({ media: 'print' });
  const pr = await page.evaluate(() => {
    const root = document.getElementById('oot-stage-print');
    const shown = Array.from(document.body.children).filter((e) => e !== root && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0).map((e) => e.id || e.className);
    return { visible: !!root && getComputedStyle(root).display !== 'none', chrome: shown, text: root ? root.innerText : '', bg: getComputedStyle(document.body).backgroundColor, title: document.title };
  });
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, shot + '.png'), fullPage: true }); await page.pdf({ path: path.join(SHOTS, shot + '.pdf'), format: 'Letter' }); }
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  return pr;
}

test("GS1 Print gig sheet: Rue's page has the times, place, notes and sent setlist, no booking contact; Kit's adds it", { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday();
  const kit = await J.phone('GS1-kit');
  await J.startBand(kit, 'Kit Lane', 'kit@copperlane.example.test', 'Copper Lane');
  const rue = await J.phone('GS1-rue');
  await J.join(rue, await J.inviteLink(kit.page), 'Rue Park', 'rue@copperlane.example.test', 'Copper Lane');

  await J.openTab(kit.page, 'songs', '#library-list');
  await addSong(kit.page, 'Harbor Lights', 'Mira Holt', 'G', 'Kit counts in');
  await addSong(kit.page, 'Northbound Train', 'Mira Holt', 'A');
  await addSong(kit.page, 'Salt and Rain', 'The Fictionals', 'Em');
  await J.addGig(kit.page, { months: F.months, day: F.day, name: 'Dockside Friday', venue: 'The Copper Kettle', street: '12 Wharf Road', city: 'Bayport', loadin: '6', sc: '7', settime: '8', contact: 'Lee Moss 555-0199', notes: 'Park behind the kitchen; two 45-minute sets' });
  await J.openTab(kit.page, 'sets', '#setlists-menu-btn');
  await kit.page.click('#setlists-menu-btn');
  await kit.page.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await kit.page.fill('#r636-setlist-name', 'Dockside Set');
  const opt = await kit.page.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Dockside Friday/.test(x[1])));
  await kit.page.selectOption('#r636-setlist-gig', opt[0]);
  await kit.page.click('#r636-create-save');
  await waitForToast(kit.page, (t) => t.text === 'Linked setlist created');
  await kit.page.click('#r639-empty-add-songs');
  await pick(kit.page, ['Harbor Lights', 'Northbound Train', 'Salt and Rain']);
  await kit.page.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 3, null, { timeout: 15000 });
  await kit.page.click('.setlist-edit-x-r886');
  await setlistMenu(kit.page, 'Dockside Set', 'Add set break');
  await kit.page.locator('#oot-breakpick .bp-song', { hasText: 'After Northbound Train' }).first().click();
  await waitForToast(kit.page, (t) => t.text === 'Set 2 starts after Northbound Train');
  await setlistMenu(kit.page, 'Dockside Set', 'Publish for the gig');
  await kit.page.click('#oot-pub .pub-save');
  await waitForToast(kit.page, (t) => /^Published revision 1/.test(t.text));
  await J.closeOverlays(kit.page);

  // Rue (musician): the page the band takes to the gig.
  const r = await printSheet(rue.page, F, 'gig-sheet-musician');
  assert.ok(r.visible, 'the print copy shows in print');
  assert.deepEqual(r.chrome, [], 'no app chrome in print');
  assert.equal(r.bg, 'rgb(255, 255, 255)', 'white paper');
  const tx = r.text.replace(/\s+/g, ' ');
  for (const want of ['Copper Lane', 'Dockside Friday', '6:00 PM', '7:00 PM', '8:00 PM', 'The Copper Kettle', '12 Wharf Road', 'Bayport',
    'Park behind the kitchen; two 45-minute sets', 'Dockside Set', 'Published revision 1', '1. Harbor Lights', 'Kit counts in', '2. Northbound Train', 'SET 2', '3. Salt and Rain', 'Times can change: check the app on the day.'])
    assert.ok(tx.includes(want), 'on the sheet: ' + want + ' — got: ' + tx);
  assert.ok(!/Lee Moss|555-0199|Booking contact/i.test(tx), 'a musician\'s copy has no booking contact');
  assert.ok(!/Only you|My cue/.test(tx), 'no private cues on paper');
  assert.match(r.title, /^Copper-Lane-Dockside-Friday-\d{4}-\d{2}-\d{2}-gig-sheet$/, 'the saved PDF is named for the gig: ' + r.title);
  // Back to the app after printing: the gig is still open and the app looks as before.
  assert.ok(await rue.page.evaluate(() => !document.body.classList.contains('oot-stage-printing')), 'print mode ends');

  // Kit (bandleader): the same page plus the booking contact.
  const k = await printSheet(kit.page, F, 'gig-sheet-leader');
  assert.match(k.text, /Booking contact \(leaders' copy only\)\s*Lee Moss 555-0199/i);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});
