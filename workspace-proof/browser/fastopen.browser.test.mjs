// Browser tests FAST-OPEN (the bandleader, Dec 27: "Loading the app is lagging… about five whole seconds").
// FO1: reopening the app shows the band's Home, its logo and its photo while the server hasn't answered anything yet;
//      then the answers arrive and Home is the same, with the member's role.
// FO2: a musician removed from the band while the app was closed doesn't stay in it: the check behind the fast opening
//      takes them out. Signing out leaves nothing of the band on the phone for the next person.
// FO3: the logo and photo taken off by the leader are gone on the musician's next opening, not shown from the old copy.
// FO4: SONG-LYRICS-LAG (the bandleader, Dec 27: "this big blue space for about a second… and then the stage lyrics part
//      would populate"): a song's Stage mode lyrics show from the phone's own copy while the server hasn't answered; a
//      song this phone never opened says it is checking, and with no answer it offers another try, not an empty editor.
// Local emulators, fictional bands; everything through the screens unless named.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - "the server hasn't answered" is every request to the local database held by the test (page.route) until released;
//   - closing and reopening the app is a page reload in the same browser profile;
//   - the invitation link is handed between phones by the test; pictures go in with setInputFiles;
//   - FO4's two songs and their lyrics are written straight to the local database (stagelyrics pastes them by hand);
//   - FO2's removal and FO3's cleared pictures are written straight to the local database (both have their own screen
//     tests: leave-delete, mediasheet); what the phone keeps is read with page.evaluate.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, homeMenuItem, openHomeMenu } from './journeys.mjs';
import { bandArt } from './tutorial-paced.mjs';
import { songMenu, songMenuText } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Street Band';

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

const pics = (page) => page.waitForFunction(() => ['logo', 'photo'].every((k) => (document.getElementById('oot-home-' + k) || { getAttribute() {} }).getAttribute('data-state') === k), null, { timeout: 20000 });
/** Everything asked of the database waits until release(). */
async function holdServer(ctx) {
  const held = []; let open = false;
  const at = (u) => u.port === String(FIRESTORE.port);
  const h = (route) => (open ? route.continue() : void held.push(route));
  await ctx.route(at, h);
  return { count: () => held.length, release: async () => { open = true; await Promise.all(held.splice(0).map((r) => r.continue().catch(() => {}))); await ctx.unroute(at, h); } };
}
const kept = (page) => page.evaluate(async () => ({ rec: Object.keys(localStorage).filter((k) => k.startsWith('oot_fast_open:')).length, pics: await caches.has('oot-home-v1') }));

async function bandWithArt(tag) {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone(tag + '-pat');
  await J.startBand(pat, 'Pat Rivera', 'pat.' + tag + '@example.test', BAND);
  await bandArt(J, pat.page);
  const link = await J.inviteLink(pat.page);
  const sam = await J.phone(tag + '-sam');
  await J.join(sam, link, 'Sam Okafor', 'sam.' + tag + '@example.test', BAND);
  await pics(sam.page);
  await sam.page.waitForFunction(() => caches.has('oot-home-v1'));
  return { pat, sam, bandId: await sam.page.evaluate(() => _ootBandIdNow()), uid: await sam.page.evaluate(() => firebase.auth().currentUser.uid) };
}

test('FO1 reopening shows the band\'s Home, logo and photo before the server has answered; its answers then fit in', { timeout: 180000 }, async () => {
  const { pat, sam } = await bandWithArt('fo1');
  const page = sam.page, server2 = await holdServer(sam.ctx);
  await page.reload();
  await page.waitForFunction((n) => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === n, BAND, { timeout: 15000 });
  await pics(page);
  await page.waitForFunction(() => !document.getElementById('oot-splash') && getComputedStyle(document.getElementById('oot-onboard')).display === 'none', null, { timeout: 15000 });
  assert.ok(server2.count() > 0, 'the app did ask the server, and nothing had come back');
  await server2.release();
  await J.homeShows(page, BAND);
  await pics(page);
  assert.notEqual(await page.evaluate(() => document.body.getAttribute('data-band-role')), 'owner');
  await pat.ctx.close(); await sam.ctx.close();
});

test('FO2 removed while the app was closed: the next opening takes them out, and nothing of the band stays on the phone', { timeout: 180000 }, async () => {
  const { pat, sam, bandId, uid } = await bandWithArt('fo2');
  await sam.page.goto('about:blank');
  await testEnv.withSecurityRulesDisabled(async (c) => {
    await c.firestore().doc(`bands/${bandId}/memberships/${uid}`).update({ status: 'removed' });
  });
  await sam.page.goto(server.origin + '/?accounts=1');
  await sam.page.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return o && o.style.display !== 'none' && !['loading', 'opening', null].includes(o.getAttribute('data-onb')); }, null, { timeout: 30000 });
  assert.doesNotMatch(await sam.page.innerText('#oot-onboard'), /Next gig/i);
  assert.deepEqual(await kept(sam.page), { rec: 0, pics: false }, 'nothing of the band is kept');
  // The leader signs out: nothing kept on that phone either.
  await pat.page.reload(); await J.homeShows(pat.page, BAND); await pics(pat.page);
  assert.equal((await kept(pat.page)).rec, 1, 'the phone keeps the shortcut while signed in');
  await pat.page.waitForFunction(() => !document.getElementById('oot-splash'));
  await openHomeMenu(pat.page);
  await (await homeMenuItem(pat.page, 'Sign out')).click();
  await pat.page.click('#app-confirm-ok');
  await J.waitOnb(pat.page, 'welcome', 30000);
  assert.deepEqual(await kept(pat.page), { rec: 0, pics: false }, 'signing out forgets the band');
  await pat.ctx.close(); await sam.ctx.close();
});

test('FO3 the logo and photo taken off are not shown from the old copy', { timeout: 180000 }, async () => {
  const { pat, sam, bandId } = await bandWithArt('fo3');
  await sam.page.goto('about:blank');
  await testEnv.withSecurityRulesDisabled(async (c) => { await c.firestore().doc(`bands/${bandId}/branding/current`).update({ logo: null, homePhoto: null }); });
  const gone = () => sam.page.waitForFunction(() => !document.querySelector('#oot-home-logo[data-state="logo"], #oot-home-photo[data-state="photo"]'), null, { timeout: 20000 });
  await sam.page.goto(server.origin + '/?accounts=1');
  await J.homeShows(sam.page, BAND); await gone();
  await sam.page.waitForFunction(async () => !(await caches.has('oot-home-v1')), null, { timeout: 15000 });
  await pat.ctx.close(); await sam.ctx.close();
});

test('FO4 a song\'s lyrics come from the phone\'s own copy at once; an unanswered check says so and never looks like "no lyrics"', { timeout: 240000 }, async () => {
  const { pat, sam, bandId } = await bandWithArt('fo4');
  const page = sam.page;
  await testEnv.withSecurityRulesDisabled(async (c) => {
    for (const [id, title] of [['901', 'Harbor Lights'], ['902', 'Salt and Rain']]) {
      await c.firestore().doc(`bands/${bandId}/library/${id}`).set({ id, title, artist: 'The Fictionals' });
      await c.firestore().doc(`bands/${bandId}/lyrics/${id}`).set({ songId: id, text: 'Down by the water', parts: [{ label: 'Verse 1', lines: ['Down by the water', 'the harbor lights'] }], updatedBy: 'x' });
    }
  });
  const open = async (title) => {
    await J.openTab(page, 'songs', '#library-list');
    await page.locator('#library-list .song-lib-card', { hasText: title }).first().click();
    await page.waitForSelector('#song-info-modal.on');
  };
  await open('Harbor Lights');
  assert.match(await songMenuText(page, '.sd-lyr-edit'), /^Edit lyrics/);
  await page.click('#song-info-modal [aria-label="Close song details"]');
  await page.waitForTimeout(6000);
  await page.goto('about:blank'); await page.waitForTimeout(3000);
  await page.goto(server.origin + '/?accounts=1');
  await J.homeShows(page, BAND);
  const held = await holdServer(sam.ctx);
  await open('Harbor Lights');
  await songMenu(page);
  await page.waitForSelector('.song-menu .sd-lyr-edit', { timeout: 3000 });
  await page.click('.song-menu .songs-sheet-x');
  await page.click('#song-info-modal [aria-label="Close song details"]');
  await open('Salt and Rain');
  await songMenu(page);
  await page.waitForSelector('.song-menu .sd-lyr-wait', { timeout: 3000 });
  assert.match(await page.innerText('.song-menu .sd-lyr-wait'), /Checking for lyrics/);
  assert.equal(await page.isDisabled('.song-menu .sd-lyr-wait'), true, 'nothing to type into until it is known');
  const tall = await page.$eval('.song-menu', (m) => m.offsetHeight);   // measures the menu (page.evaluate)
  if (process.env.OOT_VER_SHOTS) await page.screenshot({ path: process.env.OOT_VER_SHOTS + '/lyrics-checking.png' });
  await page.waitForFunction(() => /Tap to try again/.test((document.querySelector('.song-menu .sd-lyr-again') || {}).textContent || ''), null, { timeout: 40000 });
  assert.equal(await page.locator('.song-menu .sd-lyr-add').count(), 0, 'no answer is never "no lyrics"');
  await held.release();
  await page.waitForSelector('.song-menu .sd-lyr-edit, .song-menu .sd-lyr-again', { timeout: 5000 });
  if (await page.locator('.song-menu .sd-lyr-again').count()) await page.click('.song-menu .sd-lyr-again');   // the answer may arrive by itself first
  await page.waitForSelector('.song-menu .sd-lyr-edit', { timeout: 40000 });
  assert.equal(await page.$eval('.song-menu', (m) => m.offsetHeight), tall, 'the menu keeps its size when the answer comes');
  await pat.ctx.close(); await sam.ctx.close();
});
