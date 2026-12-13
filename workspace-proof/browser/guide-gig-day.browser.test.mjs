// Browser story GD-GIGDAY ("Show me" It's gig day: what do I open?): Pat starts Harbor Street Band, invites Sam, adds
// three songs, books tonight's gig on the Calendar (with load-in, show time and an address) and publishes its setlist,
// all through the app. On Sam's phone: Help → Gigs → Show me → Home's Tonight card → load-in and show times → Directions
// → it ends on tonight's setlist.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the account and band are made through the app's own sign-up in the emulator; the invitation link is handed from
//     Pat's phone to Sam's by the test (a person would text it);
//   - the gig is on today's date (the test runs against the real clock); Pat's songs, gig and setlist are made by the
//     test through the app's own screens before the lesson;
//   - Directions is never tapped (it would leave the app for a map);
//   - the voice clips are counted from the browser's requests; page.evaluate only reads positions and colours.
// OOT_GD_SHOTS=<dir> saves every step at 390×844 into <dir>/gig-day/.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { CTX, guideSteps, openShowMe, onStep, cardNotRed, listenVoice } from './guide-walk.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Street Band';
const GIG = 'Pier Street Social';
const SONGS = [['Harbor Lights', 'G'], ['Midnight Ferry', 'E'], ['Last Call', 'D']];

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

async function addSong(page, title, key) {
  await page.click('#songs-menu-btn');
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-key', key);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}

test('GD-GIGDAY Show me: on gig day Sam opens Tonight from Home, finds the times and Directions, and ends on tonight\'s setlist', { timeout: 360000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const TODAY = new Date().getDate();
  const pat = await J.phone('GDG-pat', [], null, CTX), p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const link = await J.inviteLink(p);
  const sam = await J.phone('GDG-sam', [], null, CTX), sp = sam.page;
  const voice = listenVoice(sp);
  await J.join(sam, link, 'Sam Rivers', 'sam@example.test', BAND);
  await J.openTab(p, 'songs', '#songs-menu-btn');
  for (const [t, k] of SONGS) await addSong(p, t, k);
  await J.addGig(p, { months: 0, day: TODAY, name: GIG, venue: 'Pier Street Hall', street: '200 Pier Road', city: 'Port Fiction', loadin: '5:30', settime: '8' });
  await J.closeOverlays(p);
  await J.openTab(p, 'sets', '#setlists-menu-btn');
  await p.click('#setlists-menu-btn');
  await p.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await p.fill('#r636-setlist-name', 'Pier Street Set');
  const opt = await p.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Pier Street Social/.test(x[1])));
  await p.selectOption('#r636-setlist-gig', opt[0]);
  await p.click('#r636-create-save');
  await waitForToast(p, (t) => t.text === 'Linked setlist created');
  await p.click('#r639-empty-add-songs');
  await p.waitForSelector('#song-picker', { state: 'visible' });
  for (const [t] of SONGS) await p.locator('#picker-list > div', { hasText: t }).first().click();
  await p.click('#song-picker button[onclick="addPickedSongs()"]');
  await p.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 3, null, { timeout: 15000 });
  if (await p.locator('.setlist-edit-x-r886').isVisible()) await p.click('.setlist-edit-x-r886');
  await J.openTab(p, 'sets', '#sll .slc');
  const card = p.locator('#sll .slc', { hasText: 'Pier Street Set' }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await p.locator('.setlist-expanded-kebab').first().click();
  await p.locator('button.songs-sheet-btn', { hasText: 'Publish for the gig' }).first().click();
  await p.click('#oot-pub .pub-save');
  await waitForToast(p, (t) => /^Published revision 1/.test(t.text));
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForFunction(() => /^TONIGHT/.test((document.querySelector('#oot-twin .oot-pill-gig .op-k') || {}).innerText || ''), null, { timeout: 20000 });

  const G = guideSteps('gig-day'), S = G.steps.map((x) => x.text);
  assert.ok(await openShowMe(J, sp, 'gigs', 'gig-day'), 'Help has Show me for gig day');
  assert.equal((await sp.innerText('#oot-guide .gd-step')).trim().toUpperCase(), 'GIG DAY · STEP 1 OF 4');
  await onStep(sp, 'gig-day', 1, S[0]);
  await sp.click('#oot-twin .oot-pill-gig');
  await onStep(sp, 'gig-day', 2, S[1], { light: true });
  assert.match((await sp.innerText('#oot-show .sv-grid')).replace(/\s+/g, ' '), /Load-in 5:30 PM.*Show 8:00 PM/i);
  await sp.click('#oot-guide .gd-go');
  await onStep(sp, 'gig-day', 3, S[2]);
  assert.equal((await sp.innerText('#oot-show .sv-maps')).trim(), 'Directions');
  await sp.click('#oot-guide .gd-go');   // Directions itself would open the map app
  await onStep(sp, 'gig-day', 4, S[3]);
  const sl = (await sp.innerText('#oot-show .sv-songs')).replace(/\s+/g, ' ');
  assert.match(sl, /1\. Harbor Lights G 2\. Midnight Ferry E 3\. Last Call D/, 'it ends on tonight\'s setlist with keys: ' + sl);
  await cardNotRed(sp);
  await sp.click('#oot-guide .gd-go');
  await sp.waitForSelector('#oot-guide', { state: 'detached' });
  assert.deepEqual([...new Set(voice)], [1, 2, 3, 4].map((n) => 'gig-day/' + n), voice.join(' '));
});
