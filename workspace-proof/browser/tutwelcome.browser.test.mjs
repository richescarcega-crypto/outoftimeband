// Browser story TW1 (Dec 12, the bandleader: a one-time welcome on Home pointing every member to the tutorials).
// Pat starts a band: the first time Home settles, a card says the tutorials exist, with ▶ Watch the tutorials and
// Not now. Not now shows where to find them (⋮ at the top of Home → Help & tutorials), Got it closes it, and it never
// comes back, not after a reload either. The band is in the private beta: Sam joins through Pat's invitation, reads the
// beta terms (no card over them), taps Join beta, lands on Home and gets the card; ▶ Watch the tutorials opens Help with
// the overview first; reopening the app shows nothing. The smaller "New here?" line doesn't show as well. The beta
// administrator (and only they) can open the same card again from Home ⋮ → Admin → Preview tutorials welcome, as often as
// they like; previewing saves nothing.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the test harness marks the card as already seen on every phone (so the other tests' screens and tutorial
//     recordings stay as they are); this test clears that mark once per tab with its own start-up script;
//   - the band is put in the beta by writing betaBands/{band} directly in the emulator (Rich adds it from the Beta
//     dashboard), and the band's id is read with page.evaluate;
//   - Pat is made the beta administrator by writing betaAdmins/{uid} in the emulator (the Firebase console, for Rich);
//   - the light-mode pictures switch body.light through page.evaluate (pictures only, no assertions depend on them).
// OOT_TW_SHOTS=<dir> saves both cards in dark and light at 390×844.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, homeMenuItem } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SHOTS = process.env.OOT_TW_SHOTS || '';
/** SHORTCUT: undo the harness's "already seen" mark, once per tab (a reload keeps what the app saved). */
const FRESH = () => { try { if (!sessionStorage.getItem('tw_fresh')) { localStorage.removeItem('oot_tut_welcome'); sessionStorage.setItem('tw_fresh', '1'); } } catch (e) {} };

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

const card = (page) => page.locator('#oot-tutwelcome .tw-card');
const text = async (page) => (await card(page).innerText()).replace(/\s+/g, ' ').trim();
async function shots(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const theme of ['dark', 'light']) {
    await page.evaluate((l) => document.body.classList.toggle('light', l), theme === 'light');   // SHORTCUT (pictures only)
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SHOTS, name + '-' + theme + '.png') });
  }
  await page.evaluate(() => document.body.classList.remove('light'));
}
/** Nothing opens for a few seconds (the card checks every 0.8 s and waits for two settled checks). */
async function staysAway(page, why) {
  await page.waitForTimeout(3500);
  assert.equal(await page.locator('#oot-tutwelcome').count(), 0, why);
}

test('TW1 a one-time tutorials welcome on Home: the leader after starting a band, a bandmate after Join beta; Not now says where Help is; never again', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();

  // ── Pat starts Harbor Street Band; Home settles and the card opens. ──
  const pat = await J.phone('TW1-pat', [], FRESH, CTX);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  await J.openTab(pat.page, 'home', '#home-menu-btn');
  await card(pat.page).waitFor({ timeout: 15000 });
  assert.equal(await text(pat.page), '▶ NEW: VIDEO TUTORIALS Welcome to Harbor Street Band’s app Short videos show you how everything works: gigs, songs and setlists, rehearsals, chat and getting paid. Start with the 2-minute overview. ▶ Watch the tutorials Not now');
  await shots(pat.page, 'tw-1-welcome');

  // Not now → where to find them → Got it.
  await pat.page.click('#oot-tutwelcome .tw-later');
  assert.equal(await text(pat.page), 'ANY TIME YOU LIKE The tutorials are in Help Tap ⋮ at the top of Home, then Help & tutorials. Got it');
  await shots(pat.page, 'tw-2-not-now');
  await pat.page.click('#oot-tutwelcome .tw-ok');
  await pat.page.waitForSelector('#oot-tutwelcome', { state: 'detached' });
  await staysAway(pat.page, 'closed for good');
  await pat.page.reload(); await J.homeShows(pat.page, 'Harbor Street Band');
  await staysAway(pat.page, 'not after reopening the app');
  assert.equal(await pat.page.locator('#oot-newhere').count(), 0, 'the smaller "New here?" line is off too');
  // What the second card says is true: ⋮ at the top of Home → Help & tutorials.
  await pat.page.click('#home-menu-btn');
  await pat.page.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await pat.page.waitForSelector('#oot-help .hlp-overview');
  await pat.page.click('#oot-help .hlp-close'); await pat.page.waitForSelector('#oot-help', { state: 'detached' }).catch(() => {});

  // ── The band goes into the beta; Sam joins through Pat's invitation. ──
  const link = await J.inviteLink(pat.page);
  const bandId = await pat.page.evaluate(() => window._ootBandIdNow());   // SHORTCUT (read only)
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc('betaBands/' + bandId).set({ name: 'Harbor Street Band', addedAt: new Date(), addedBy: 'rowan-console' }); });   // SHORTCUT
  const sam = await J.phone('TW1-sam', [], FRESH, CTX);
  await sam.page.goto(link);
  await J.waitOnb(sam.page, 'invite');
  await sam.page.click('#oot-onboard .onb-go-create'); await J.waitOnb(sam.page, 'create-account');
  await J.createAccount(sam.page, 'Sam Rivers', 'sam@example.test'); await J.waitOnb(sam.page, 'join');
  await sam.page.click('#oot-onboard .onb-join');
  await J.waitOnb(sam.page, 'beta-terms', 20000);
  await staysAway(sam.page, 'never over the beta terms');
  await J.betaGate(sam.page, 'join', 'Harbor Street Band');
  await card(sam.page).waitFor({ timeout: 15000 });
  assert.match(await text(sam.page), /^▶ NEW: VIDEO TUTORIALS Welcome to Harbor Street Band’s app /);
  // ▶ Watch the tutorials → Help & tutorials, the overview first.
  await sam.page.click('#oot-tutwelcome .tw-go');
  await sam.page.waitForSelector('#oot-help .hlp-overview');
  assert.equal(await sam.page.locator('#oot-tutwelcome').count(), 0);
  assert.equal(await sam.page.locator('#oot-help .hlp-overview b').innerText(), 'Watch the overview');
  await sam.page.click('#oot-help .hlp-close'); await sam.page.waitForSelector('#oot-help', { state: 'detached' }).catch(() => {});
  await staysAway(sam.page, 'done after watching');
  await sam.page.reload(); await J.homeShows(sam.page, 'Harbor Street Band');
  await staysAway(sam.page, 'not after reopening the app');
  assert.equal(await sam.page.locator('#oot-newhere').count(), 0, 'no second nudge on the photo');

  // ── Sam has no preview; Pat, made the beta administrator, can open the card again whenever he likes. ──
  await sam.page.click('#home-menu-btn');
  await sam.page.waitForSelector('#home-menu-popup #home-action-sheet');
  assert.equal(await sam.page.locator('#home-menu-popup button', { hasText: 'Preview tutorials welcome' }).count(), 0, 'administrator only');
  const patUid = await pat.page.evaluate(() => firebase.auth().currentUser.uid);   // SHORTCUT (read only)
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc('betaAdmins/' + patUid).set({ note: 'console' }); });   // SHORTCUT
  await pat.page.reload(); await J.betaGate(pat.page, 'join', 'Harbor Street Band');   // his band is in the beta now: he joins too
  await staysAway(pat.page, 'already seen on this phone: not again after Join beta');
  await pat.page.waitForFunction(() => window._ootBetaRun && window._ootBetaRun.admin === true, null, { timeout: 15000 });
  for (let i = 0; i < 2; i++) {
    await J.openTab(pat.page, 'home', '#home-menu-btn');
    await pat.page.click('#home-menu-btn');
    await (await homeMenuItem(pat.page, 'Preview tutorials welcome')).click();
    await card(pat.page).waitFor({ timeout: 5000 });
    assert.match(await text(pat.page), /^▶ NEW: VIDEO TUTORIALS Welcome to Harbor Street Band’s app /);
    await pat.page.click('#oot-tutwelcome .tw-later');
    assert.match(await text(pat.page), /The tutorials are in Help/);
    await pat.page.click('#oot-tutwelcome .tw-ok');
    await pat.page.waitForSelector('#oot-tutwelcome', { state: 'detached' });
  }
  await pat.page.reload(); await J.homeShows(pat.page, 'Harbor Street Band');
  await staysAway(pat.page, 'previewing saves nothing and opens nothing by itself');
});
