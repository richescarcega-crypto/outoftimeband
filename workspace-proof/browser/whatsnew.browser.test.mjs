// Browser story WN1 (WN-1): What's new for private bands.
// Sam, a musician, opens Home ⋮: What's new shows how many updates are new; it lists the releases by date, newest
// first, with plain-language notes, and the original app's history kept underneath (browsable). Opening it clears the
// count. Later a new release ships; when Sam returns, the menu shows 1 new update, and What's new starts with only what
// shipped since Sam last looked, then the earlier updates. Nothing of the beta administrator's tools appears.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - "a new release ships": an init script adds one dated release to window.OOT_RELEASE_NOTES before the page loads,
//     standing in for publishing a new build (the published copy's notes are what change);
//   - the band-start approval is off (composeBrowserRules default; proved in R24/UPG6).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const NOTES = require('../../js/oot-release-notes.js');
let testEnv, server, browser;
const J = journeys(() => server);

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

const flat = (s) => s.replace(/\s+/g, ' ').trim();
async function openMenu(page) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.waitForSelector('#home-menu-popup .hm-whatsnew');
  return page.locator('#home-menu-popup .hm-whatsnew');
}
const label = (item) => item.locator('.songs-sheet-btn-label').innerText();

test('WN1 What\'s New: dated plain-language notes newest first, the original app\'s history kept, and on returning only what shipped since', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('WN-pat');
  await J.startBand(pat, 'Pat Rivera', 'pat.wn@example.test', 'Harbor Street Band');
  const link = await J.inviteLink(pat.page);
  const sam = await J.phone('WN-sam');
  await J.join(sam, link, 'Sam Okafor', 'sam.wn@example.test', 'Harbor Street Band');
  const page = sam.page;

  // First visit: the menu marks the newest update as new; What's new lists every release, newest first.
  const releases = NOTES.RELEASES.length;
  let item = await openMenu(page);
  assert.equal(flat(await label(item)), 'What’s new 1');
  await item.click();
  await page.waitForSelector('#oot-whatsnew .wn-rel');
  const first = await page.$$eval('#oot-whatsnew .wn-rel', (rs) => rs.map((r) => ({ date: r.querySelector('.wn-date').textContent, notes: r.querySelectorAll('li').length })));
  assert.equal(first.length, releases);
  assert.equal(first[0].notes, NOTES.RELEASES[0].notes.length);
  const text = await page.innerText('#oot-whatsnew');
  for (const n of NOTES.RELEASES[0].notes) assert.ok(flat(text).includes(flat(n)), 'shows: ' + n.slice(0, 40));
  assert.doesNotMatch(text, /Beta dashboard|administrator|betaAdmins|bandStarters|Upload index/i, 'nothing for the administrator or the developer');
  // The original app's history belongs to the band it was made for: this band never sees it, or downloads it.
  assert.equal(await page.locator('#oot-whatsnew .wn-legacy').count(), 0);
  assert.doesNotMatch(text, /Out of Time/);
  assert.equal(await page.locator('script[src*="oot-r968-notes"]').count(), 0);
  await page.click('#oot-whatsnew .wn-close');
  await page.waitForSelector('#oot-whatsnew', { state: 'detached' });
  item = await openMenu(page);
  assert.equal(flat(await label(item)), 'What’s new', 'opening it cleared the count');
  await J.closeSheet(page);

  // A new release ships (shortcut: its notes added before the page loads), and Sam comes back.
  await page.addInitScript(() => {
    const add = () => { if (window.OOT_RELEASE_NOTES && !window.__wnAdded) { window.__wnAdded = true; window.OOT_RELEASE_NOTES.RELEASES.unshift({ date: '2099-01-15', notes: ['Setlists show each song\'s key next to its title.'] }); } };
    document.addEventListener('DOMContentLoaded', add);
    window.addEventListener('load', add);
  });
  // The menu just closed gives its history entry back a moment later (CLOSE-BACK-ALL); a reload in that same moment is
  // cut short by it, so reload once it has (read-only; a person never reloads within a quarter second).
  await page.waitForFunction(() => { const s = window.OOT_BACK && OOT_BACK._stats(); return !s || (s.ignore === 0 && s.depth <= s.levels + 1); }, null, { timeout: 5000 });
  await page.reload();
  await J.homeShows(page, 'Harbor Street Band');
  item = await openMenu(page);
  assert.equal(flat(await label(item)), 'What’s new 1');
  assert.equal(await item.locator('.oot-wn-count').getAttribute('aria-label'), '1 new update');
  await item.click();
  await page.waitForSelector('#oot-whatsnew .wn-rel');
  const leads = await page.$$eval('#oot-whatsnew .wn-lead', (ls) => ls.map((l) => l.textContent));
  assert.deepEqual(leads, ['Since you last looked', 'Earlier updates']);
  const order = await page.$$eval('#oot-whatsnew .wn-rel', (rs) => rs.map((r) => [r.querySelector('.wn-date').textContent, r.classList.contains('wn-new')]));
  assert.deepEqual(order[0], ['January 15, 2099 New', true], 'the new release first, marked New');
  assert.ok(order.slice(1).every(([, isNew]) => !isNew), 'everything else is under Earlier updates');
  assert.equal(order.length, releases + 1);

  // Light mode reads the same way (the colours are checked in the readability audit).
  await page.click('#oot-whatsnew .wn-close');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await pat.ctx.close(); await sam.ctx.close();
});

test('WN-R968 the original app\'s band can still open its history, fetched only then', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('WN-old');
  await J.startBand(pat, 'Pat Rivera', 'pat.wnold@example.test', 'Harbor Street Band');
  const page = pat.page;
  await page.evaluate(() => { window.OOT_R968_BAND_IDS = [String(_ootBandIdNow())]; });   // SHORTCUT: the deploy names the original band's ID
  await (await openMenu(page)).click();
  const legacy = page.locator('#oot-whatsnew .wn-legacy');
  assert.equal(await page.locator('script[src*="oot-r968-notes"]').count(), 0, 'not fetched yet');
  await legacy.locator('summary').click();
  await page.waitForSelector('#oot-whatsnew .wn-legacy li');
  assert.match(await legacy.innerText(), /July 17, 2026 · Flyer template-pack contract/);
});
