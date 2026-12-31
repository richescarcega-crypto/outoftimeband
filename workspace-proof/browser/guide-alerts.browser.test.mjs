// (The file keeps its old name, guide-alerts, so the browser suite list in package.json stays as it is.)
// Browser story GD-PHONE ("Show me": Get GigLine on your phone or tablet; START-HERE, the bandleader, Dec 25: "Go with your
// recommendation"). One walkthrough in place of "Add to your Home Screen" and "Turn on phone alerts". Pat Rivera starts
// Harbor Street Band; each bandmate joins with her invitation and, on their own phone, opens Home ⋮ → Help & tutorials
// → Your first steps → Get GigLine on your phone or tablet:
//   GD-PHONE1 Sam, Android, a build without phone alerts (production until the switch-on): the Home Screen card with
//             Android's steps, ringed; I've added it; it ends on Home ("open the app from its icon"). Your first steps then
//             counts it done.
//   GD-PHONE2 Ana, Android, a build with phone alerts: the Home Screen card, then Home ⋮ → My notifications → Turn on
//             phone alerts → Test my alerts; it ends on the test's answer, not on the settings.
//   GD-PHONE3 Kim, iPhone in Safari, a build with phone alerts: the card with Safari's Share → Add to Home Screen, then
//             it ends by sending her to the new icon (an iPhone browser tab can't get alerts).
//   GD-PHONE4 Lee, iPhone, opened from the Home Screen, a build with phone alerts: no Home Screen step; the walkthrough
//             starts at the menu and counts "step 1 of 5".
//
// The limits, named: a test browser can't add to a Home Screen or grant real phone notifications, so the phone's own
// Share sheet, Install and Allow aren't shown; the test taps the card's "I've added it" and the walkthrough's Next.
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - local emulators; every account is made through the app's own sign-up and invitation screens (nothing seeded, no
//     injected sign-in); the invitation link is copied from Pat's phone by the test;
//   - GD-PHONE2–4 load a stand-in for the phone-alert service (OneSignal) and point the app at a stand-in alert sender
//     (window.OOT_BAND_PUSH) before the page loads, as DUP4 does, so the build has phone alerts switched on;
//   - GD-PHONE3–4 run Chromium with an iPhone's user agent; GD-PHONE4 also sets navigator.standalone (opened from the
//     Home Screen) before the page loads;
//   - read-only page.evaluate probes in guide-lessons-kit.mjs (card and ring positions, the ringed control's colours);
//   - the voice clips are counted from the browser's requests.
// OOT_GD_SHOTS=<dir> saves every step at 390×844.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { guideSteps, PHONE, openFromHelp, onStep, listenForVoice, finish } from './guide-lessons-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser, pat;
const J = journeys(() => server);
const ID = 'phone-setup';
const S = guideSteps(ID).steps.map((x) => x.text);
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  pat = await J.phone('GD-PHONE-pat', [], null, PHONE);
  await J.startBand(pat, 'Pat Rivera', 'pat.phone@example.test', 'Harbor Street Band');
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

/** SHORTCUT: a build with phone alerts switched on: the OneSignal stand-in and a stand-in sender (as DUP4), on a phone
 *  that hasn't been asked to Allow yet (headless Chromium reports notifications as blocked, as AL1 also works around). */
function alertsOn() {
  try { Object.defineProperty(Notification, 'permission', { get: () => 'default', configurable: true }); } catch (e) {}
  const sub = { optedIn: false, async optIn() { sub.optedIn = true; } };
  const OS = { async init() {}, User: { externalId: null, PushSubscription: sub, async getTags() { return {}; }, async addTags() {}, async removeTags() {} },
    async login() {}, async logout() {}, Notifications: { permission: false, permissionNative: 'default', async requestPermission() {}, addEventListener() {} }, Slidedown: { async promptPush() {} } };
  window.OneSignal = OS;
  window.OneSignalDeferred = { push(fn) { try { fn(OS); } catch (e) {} } };
  window.OOT_BAND_PUSH = { url: 'http://127.0.0.1:9/push', appId: '00000000-0000-4000-8000-000000000000' };
}
/** SHORTCUT: opened from the Home Screen icon (iPhone's navigator.standalone), plus phone alerts switched on. */
const homeScreenApp = 'Object.defineProperty(navigator, "standalone", { get: () => true });(' + alertsOn.toString() + ')();';

async function bandmate(label, name, email, init, ua) {
  const s = await J.phone(label, [], init, Object.assign({}, PHONE, ua ? { userAgent: ua } : {}));
  const voice = listenForVoice(s.page);
  await J.join(s, await J.inviteLink(pat.page), name, email, 'Harbor Street Band');   // each invitation is used once
  // With phone alerts in the build, Home may offer them once (4 s after the band opens, when nothing else is up):
  // answered Not now, as a person moving on to Help would.
  if (init && await s.page.locator('#oot-alert-offer .aof-later').waitFor({ timeout: 8000 }).then(() => true, () => false)) {
    await s.page.click('#oot-alert-offer .aof-later');
    await s.page.waitForSelector('#oot-alert-offer', { state: 'detached' });
  }
  return { s, p: s.page, voice };
}
/** The clips the phone fetched (each walkthrough loads its own cards' voices when it opens). */
const heard = (voice) => [...new Set(voice.filter((h) => h.startsWith(ID + '/')))];
const stepLabel = async (p) => (await p.innerText('#oot-guide .gd-step')).trim().toUpperCase();
/** Step 1: the Home Screen card for this phone, ringed; "I've added it" closes it and the walkthrough moves on. */
async function homeScreenStep(p, steps) {
  await onStep(p, ID, 1, S[0]);
  assert.equal(await stepLabel(p), 'GET GIGLINE ON YOUR PHONE OR TABLET · STEP 1 OF ' + steps);
  const card = await p.innerText('#oot-ios-install .ii-card');
  await p.click('#oot-ios-install .ii-done');
  await p.waitForSelector('#oot-ios-install', { state: 'detached' });
  return card.replace(/\s+/g, ' ');
}

test('GD-PHONE1 Android, no phone alerts in this build: Home Screen steps, then open the app from its icon; Your first steps counts it', { timeout: 240000 }, async () => {
  const { s, p, voice } = await bandmate('GD-PHONE1-sam', 'Sam Rivers', 'sam.phone@example.test', null, ANDROID);
  await openFromHelp(J, p, 'start', ID);
  const card = await homeScreenStep(p, 2);
  assert.match(card, /Tap ⋮ at the top right of Chrome[\s\S]*Add to Home screen or Install app[\s\S]*Tap Install\. Then open GigLine from your Home screen/, card);
  assert.doesNotMatch(card, /iPhone|Share/, 'Android gets its own steps: ' + card);
  await onStep(p, ID, 8, S[7]);
  assert.equal(await stepLabel(p), 'GET GIGLINE ON YOUR PHONE OR TABLET · STEP 2 OF 2');
  assert.equal(await p.locator('#oot-prefs').count(), 0, 'no alerts settings in a build without phone alerts');
  await finish(p);
  assert.deepEqual(heard(voice), [ID + '/1', ID + '/8'], 'each card speaks its own line');
  // Back in Help (GUIDE-RETURN, closed by finish): Your first steps counts the walkthrough done.
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#home-menu-btn');
  await p.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await p.waitForSelector('#oot-help .hlp-overview');
  assert.equal(await p.innerText('#hlp-t-start .hlp-tsub'), 'Get set up · 1 of 4 done');
  if ((await p.getAttribute('#hlp-t-start', 'aria-expanded')) !== 'true') await p.click('#hlp-t-start');
  assert.match(await p.innerText('#hlp-p-start [data-g="phone-setup"] .hlp-meta'), /^✓ Done$/);   // HELP-ROW-ONE-TAP: SHOW ME is on the tile
  assert.equal(await p.locator('#hlp-p-start [data-g="phone-setup"] .hlp-gtile .hlp-tick').count(), 1, 'the small green ✓ on the tile');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await s.ctx.close();
});

test('GD-PHONE2 Android with phone alerts: Home Screen, then My notifications → Turn on phone alerts → Test my alerts; it ends on the test', { timeout: 240000 }, async () => {
  const { s, p, voice } = await bandmate('GD-PHONE2-ana', 'Ana Ruiz', 'ana.phone@example.test', alertsOn, ANDROID);
  await openFromHelp(J, p, 'start', ID);
  await homeScreenStep(p, 6);
  await onStep(p, ID, 2, S[1]);
  await p.click('#home-menu-btn');
  await onStep(p, ID, 3, S[2]);
  await p.click('#home-menu-popup .hm-notif');
  await onStep(p, ID, 4, S[3]);
  assert.equal(await p.getAttribute('#oot-prefs .np-phone', 'data-state'), 'off');
  assert.equal((await p.innerText('#oot-prefs .np-phone-on')).trim(), 'Turn on phone alerts', 'the card names the button on screen');
  await p.click('#oot-guide .gd-go');   // Next step (the limit: a test browser can't Allow)
  await onStep(p, ID, 5, S[4]);
  await p.click('#oot-prefs .np-test');
  await onStep(p, ID, 6, S[5]);
  assert.equal(await stepLabel(p), 'GET GIGLINE ON YOUR PHONE OR TABLET · STEP 6 OF 6');
  assert.match(await p.innerText('#oot-prefs .np-test-out'), /Schedule change: would pop up/);
  assert.doesNotMatch(S[5], /preferences|settings|Save/, 'it ends on the test, not on the settings');
  await finish(p);
  assert.deepEqual(heard(voice), [1, 2, 3, 4, 5, 6].map((n) => ID + '/' + n));
  await s.ctx.close();
});

test('GD-PHONE3 iPhone in Safari with phone alerts: Share → Add to Home Screen, then it sends her to the new icon', { timeout: 240000 }, async () => {
  const { s, p, voice } = await bandmate('GD-PHONE3-kim', 'Kim Ash', 'kim.phone@example.test', alertsOn, SAFARI);
  await openFromHelp(J, p, 'start', ID);
  const card = await homeScreenStep(p, 2);
  assert.match(card, /Tap Share[\s\S]*Add to Home Screen[\s\S]*Tap Add/, card);
  await onStep(p, ID, 7, S[6]);
  await finish(p);
  assert.deepEqual(heard(voice), [ID + '/1', ID + '/7']);
  await s.ctx.close();
});

test('GD-PHONE4 iPhone opened from the Home Screen, with phone alerts: no Home Screen step; step 1 of 5 is the menu', { timeout: 240000 }, async () => {
  const { s, p, voice } = await bandmate('GD-PHONE4-lee', 'Lee Park', 'lee.phone@example.test', homeScreenApp, SAFARI);
  await openFromHelp(J, p, 'start', ID);
  await onStep(p, ID, 2, S[1]);
  assert.equal(await stepLabel(p), 'GET GIGLINE ON YOUR PHONE OR TABLET · STEP 1 OF 5');
  assert.equal(await p.locator('#oot-ios-install').count(), 0, 'no Home Screen card in the Home Screen app');
  await p.click('#oot-guide .gd-x');   // Exit: the rest is GD-PHONE2's
  await p.waitForSelector('#oot-guide', { state: 'detached' });
  assert.deepEqual(heard(voice), [2, 3, 4, 5, 6].map((n) => ID + '/' + n), 'its five cards\' voices load (never the Home Screen one)');
  await s.ctx.close();
});
