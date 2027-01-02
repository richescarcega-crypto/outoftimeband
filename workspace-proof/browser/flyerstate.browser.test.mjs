// Browser story FS2: the flyer button says what it will do — Make flyer, View flyer, Update flyer — on the Calendar
// day card and in Gig details, straight after Save, after leaving and coming back, and after a reload.
//
// Rich's Galaxy: he made a flyer, came back to the gig's details and still saw MAKE FLYER. That is the path traced
// here: Gig details → MAKE FLYER → Save flyer → × → Gig details. A draft closed without saving leaves MAKE FLYER.
//
// Shortcuts (named, per CLAUDE.md): `?accounts=1` and the emulator test build; phones emulated with Playwright; the
// saved flyer is read with rules disabled only to compare the image the app shows with what was saved.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs, readDoc, seed } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, editFromCard, flyerFill, editorReady } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Flyer State Band';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_FLYERSTATE_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'flyerstate') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-flyerstate-'));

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

const shot = async (page, name) => { await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const dayKey = (months, day) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + months); d.setDate(day); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0'); };
async function openDay(page, months, day) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, months);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first().click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
}
const cardLabel = async (page, want) => {
  if (want) await page.waitForFunction((w) => { const b = document.querySelector('#cal-drawer .r633-flyer-pill'); return b && b.textContent.trim() === w; }, want, { timeout: 15000 }).catch(() => {});
  return (await page.innerText('#cal-drawer .r633-flyer-pill')).trim();
};
const detailsLabel = async (page, want) => {
  if (want) await page.waitForFunction((w) => { const b = document.querySelector('#r366-gig-flyer .oot-flyer-label'); return b && b.textContent.trim() === w; }, want, { timeout: 15000 }).catch(() => {});
  // textContent: the app's word for the state (Gig details draws it in sentence case, the Stage Blue sheets).
  return (await page.textContent('#r366-gig-flyer .oot-flyer-label')).trim();
};
async function openDetails(page) {
  await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first().click();
  await page.waitForSelector('#gig-detail-modal.on #r366-gig-flyer');
}
const closeDetails = (page) => page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();

test('FS2 the flyer button: MAKE before a flyer, after a draft closed unsaved too; VIEW straight after Save (Gig details and the day card), after leaving and after a reload, opening that exact poster with Share; UPDATE after the gig moves', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('FS2-rich', [], null, CTX);
  const page = rich.page;
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  await J.addGig(page, { months: 1, day: 14, name: 'State Check Night', venue: 'Fictional Hall', settime: '8' });

  // No saved flyer: MAKE on the day card and in Gig details.
  await openDay(page, 1, 14);
  assert.equal(await cardLabel(page, 'Make flyer'), 'Make flyer');
  await openDetails(page);
  assert.equal(await detailsLabel(page, 'Make flyer'), 'Make flyer');
  // A draft closed without saving: still MAKE.
  await page.click('#r366-gig-flyer');
  await page.waitForSelector('#oot-flyer .fly-canvas[data-design]');
  await page.click('#oot-flyer .fly-close');
  assert.equal(await detailsLabel(page, 'Make flyer'), 'Make flyer', 'an unsaved draft leaves Make flyer');

  // Rich's path: Gig details → MAKE FLYER → Save flyer → × → back on Gig details.
  await page.click('#r366-gig-flyer');
  await page.waitForSelector('#oot-flyer .fly-canvas[data-design]');
  await page.click('#oot-flyer .fly-save');
  await waitForToast(page, (t) => t.text === 'Flyer saved');
  await page.waitForSelector('#oot-flyer[data-view="saved"]');
  await page.click('#oot-flyer .fly-close');
  assert.equal(await detailsLabel(page, 'View flyer'), 'View flyer', 'straight after Save, back on Gig details');
  await shot(page, 'fs2-a-details-view-flyer');
  // VIEW opens that exact poster, with Share.
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const gigId = Object.entries(await listDocs(testEnv, `bands/${B}/events`)).find(([, e]) => e.title === 'State Check Night')[0];
  const saved = (await listDocs(testEnv, `bands/${B}/flyers`))['gig-' + gigId];
  await page.click('#r366-gig-flyer');
  await page.waitForSelector('#oot-flyer[data-view="saved"] .fly-saved-img');
  assert.equal(await page.getAttribute('#oot-flyer .fly-saved-img', 'src'), saved.export, 'the saved poster');
  assert.equal(await page.isVisible('#oot-flyer .fly-share'), true, 'Share flyer offered');
  await page.click('#oot-flyer .fly-close');
  await closeDetails(page);
  assert.equal(await cardLabel(page, 'View flyer'), 'View flyer', 'the day card too');
  await shot(page, 'fs2-b-daycard-view-flyer');

  // Leave (Home) and come back.
  await J.openTab(page, 'home', '#home-menu-btn');
  await openDay(page, 1, 14);
  assert.equal(await cardLabel(page, 'View flyer'), 'View flyer', 'after leaving and coming back');
  await openDetails(page);
  assert.equal(await detailsLabel(page, 'View flyer'), 'View flyer');
  await closeDetails(page);

  // After a reload (nothing in memory).
  await page.reload(); await J.homeShows(page, BAND);
  await openDay(page, 1, 14);
  assert.equal(await cardLabel(page, 'View flyer'), 'View flyer', 'after a reload');
  await openDetails(page);
  assert.equal(await detailsLabel(page, 'View flyer'), 'View flyer');
  await closeDetails(page);

  // The gig moves: UPDATE on both.
  await openDay(page, 1, 14);
  await editFromCard(page);
  await page.waitForSelector('#gig-detail-modal.on #gd-date'); await editorReady(page);
  await page.fill('#gd-date', dayKey(1, 21));
  await page.click('#gig-detail-modal #r366-gig-save');
  await page.waitForSelector('#oot-edit-review .er-quiet', { timeout: 15000 });
  await page.click('#oot-edit-review .er-quiet');
  await page.waitForTimeout(1000);
  await openDay(page, 1, 21);
  assert.equal(await cardLabel(page, 'Update flyer'), 'Update flyer', 'the moved gig\'s card');
  await openDetails(page);
  assert.equal(await detailsLabel(page, 'Update flyer'), 'Update flyer');
  await shot(page, 'fs2-c-details-update-flyer');
  await page.click('#r366-gig-flyer');
  await page.waitForSelector('#oot-flyer .fly-review');
  await page.click('#oot-flyer .fly-revise');
  await page.click('#oot-flyer .fly-save');
  await waitForToast(page, (t) => /^Revised flyer saved/.test(t.text));
  await page.click('#oot-flyer .fly-close');
  assert.equal(await detailsLabel(page, 'View flyer'), 'View flyer', 'revised: back to View');
  await rich.ctx.close();
});

async function moveAddress(page, months, day, street, city) {
  await openDay(page, months, day);
  await editFromCard(page);
  await page.waitForSelector('#gig-detail-modal.on #gd-street');
  await page.fill('#gd-street', street);
  await page.fill('#gd-city', city);
  await page.click('#gig-detail-modal #r366-gig-save');
  await page.waitForSelector('#oot-edit-review .er-quiet', { timeout: 15000 });
  await page.click('#oot-edit-review .er-quiet');
  await page.waitForTimeout(1000);
}

test('FS3 Rich\'s Galaxy (aeabe08): a new flyer with an address and note typed on the poster reads VIEW FLYER, not Update — after Save, reopening and reload; a real address change to the gig reads UPDATE, and the revision keeps the note; a flyer saved before this fix (his December 10 case) reads VIEW too', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('FS3-rich', [], null, CTX);
  const page = rich.page;
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  // The gig has a venue but no street or city (as Rich's "Second test gig").
  await J.addGig(page, { months: 1, day: 10, name: 'Second test gig', venue: 'Pier Hall', settime: '8' });
  await openDay(page, 1, 10);
  await openDetails(page);
  await page.click('#r366-gig-flyer');
  await page.waitForSelector('#oot-flyer .fly-canvas[data-design]');
  // On the poster: a public address and a note the gig doesn't have.
  await flyerFill(page, 'address', '45 Ocean Blvd, Seaside');
  await flyerFill(page, 'message', 'All ages · free entry');
  await page.click('#oot-flyer .fly-save');
  await waitForToast(page, (t) => t.text === 'Flyer saved');
  await page.click('#oot-flyer .fly-close');
  assert.equal(await detailsLabel(page, 'View flyer'), 'View flyer', 'Gig details straight after Save');
  await closeDetails(page);
  assert.equal(await cardLabel(page, 'View flyer'), 'View flyer', 'day card');
  await page.reload(); await J.homeShows(page, BAND);
  await openDay(page, 1, 10);
  assert.equal(await cardLabel(page, 'View flyer'), 'View flyer', 'day card after reload');
  await openDetails(page);
  assert.equal(await detailsLabel(page, 'View flyer'), 'View flyer', 'Gig details after reload');
  await shot(page, 'fs3-a-typed-address-view-flyer');
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const gigId = Object.entries(await listDocs(testEnv, `bands/${B}/events`)).find(([, e]) => e.title === 'Second test gig')[0];
  let f = await readDoc(testEnv, `bands/${B}/flyers/gig-${gigId}`);
  assert.equal(f.text.address, '45 Ocean Blvd, Seaside', 'the poster keeps the address typed on it');
  assert.equal(f.text.message, 'All ages · free entry', 'and the note');
  assert.equal(f.source.address, '', 'what the gig said: no address');
  await closeDetails(page);

  // A real change: the gig gets an address. UPDATE on both; the revision takes the gig's address and keeps the note.
  await moveAddress(page, 1, 10, '9 Harbor St', 'Seaside');
  await openDay(page, 1, 10);
  assert.equal(await cardLabel(page, 'Update flyer'), 'Update flyer', 'a real address change');
  await openDetails(page);
  assert.equal(await detailsLabel(page, 'Update flyer'), 'Update flyer');
  await page.click('#r366-gig-flyer');
  await page.waitForSelector('#oot-flyer .fly-review');
  assert.match(await page.innerText('#oot-flyer .fly-review'), /Address: — → 9 Harbor St, Seaside/);
  await shot(page, 'fs3-b-real-change');
  await page.click('#oot-flyer .fly-revise');
  await page.click('#oot-flyer .fly-save');
  await waitForToast(page, (t) => /^Revised flyer saved/.test(t.text));
  await page.click('#oot-flyer .fly-close');
  assert.equal(await detailsLabel(page, 'View flyer'), 'View flyer', 'revised: View again');
  await closeDetails(page);
  assert.equal(await cardLabel(page, 'View flyer'), 'View flyer');
  f = await readDoc(testEnv, `bands/${B}/flyers/gig-${gigId}`);
  assert.deepEqual([f.text.address, f.text.message, f.source.address, f.version], ['9 Harbor St, Seaside', 'All ages · free entry', '9 Harbor St, Seaside', 2]);

  // A flyer saved before this fix (no record of what the gig said; its address typed on the poster): VIEW, and
  // from then on a real change is caught. SHORTCUT: the old-format flyer document is written directly.
  await J.addGig(page, { months: 1, day: 12, name: 'December tenth case', venue: 'Pier Hall', settime: '8' });
  const oldId = Object.entries(await listDocs(testEnv, `bands/${B}/events`)).find(([, e]) => e.title === 'December tenth case')[0];
  const ev = (await listDocs(testEnv, `bands/${B}/events`))[oldId];
  const dLabel = new Date(ev.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const owner = (await readDoc(testEnv, `bands/${B}`)).ownerUid;
  await seed(testEnv, [[`bands/${B}/flyers/gig-${oldId}`, { gigId: oldId, design: 'type', text: { band: BAND, date: dLabel, time: 'Show 8:00 PM', venue: 'Pier Hall', address: 'Typed on the poster, 1 Main St', message: 'Old flyer' }, extras: {}, crops: {}, export: f.export, version: 1, updatedBy: owner, updatedAt: 1, approvedBy: owner, approvedAt: 1 }]]);
  await page.reload(); await J.homeShows(page, BAND);
  await openDay(page, 1, 12);
  assert.equal(await cardLabel(page, 'View flyer'), 'View flyer', 'the old flyer is not called out of date');
  await openDetails(page);
  assert.equal(await detailsLabel(page, 'View flyer'), 'View flyer');
  await closeDetails(page);
  await page.waitForTimeout(800);
  assert.ok((await readDoc(testEnv, `bands/${B}/flyers/gig-${oldId}`)).source, 'what the gig says now is recorded for it');
  await moveAddress(page, 1, 12, '77 New Rd', 'Seaside');
  await openDay(page, 1, 12);
  assert.equal(await cardLabel(page, 'Update flyer'), 'Update flyer', 'a later real change is caught');
  await rich.ctx.close();
});
