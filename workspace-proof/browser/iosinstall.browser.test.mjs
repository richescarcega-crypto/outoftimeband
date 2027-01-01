// IOSI1 (request 256, Dec 15, the bandleader: "the How To for iphone users should be up front when the app is new on
// their phone … some notice or banner should pop up encouraging the user/member to save to home page … deploy only on
// iphones … so it won't deploy on android").
//
// A new bandleader starts a band on an iPhone in Safari: once Home settles, "Add GigLine to your Home Screen" pops up from
// the bottom with three steps (Share at the bottom of the screen → Add to Home Screen → Add). Not now hides it, and it
// stays hidden after the app is reopened. "I've added it" hides it for good. The same person on a Galaxy (Android) never
// sees it. Opened from the Home Screen (standalone) it never shows. Inside Instagram's browser the steps say to open the
// page in Safari first. In Chrome on iPhone, Share is next to the address bar.
//
// SIMULATED, NOT REAL PHONES: Chromium with an iPhone's or a Galaxy's screen, touch and browser user agent. Whether
// Safari's own Add to Home Screen works, and the icon and name it saves, needs a real iPhone.
// Shortcuts a customer can't take:
//   - accounts are made in the emulator (the band and its people are fictional);
//   - every other test presets the notice off (oot_ios_install_done, app-page.mjs); this one clears that once per phone;
//   - "opened from the Home Screen" is faked by setting navigator.standalone before the app loads;
//   - "a few days later" is faked by rewinding the saved Not now time (localStorage, through page.evaluate);
//   - the light-theme pictures flip body.light (pictures only; nothing is asserted from them).
// Screenshots: OOT_WRITE_IOSI_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/ios-install/.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const OUT = process.env.OOT_WRITE_IOSI_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'ios-install') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-iosi-'));

const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1';
const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0 (iPhone15,2; iOS 18_0; en_US)';
const GALAXY = 'Mozilla/5.0 (Linux; Android 14; SM-S921U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const IPHONE = (ua) => ({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: ua });
const ANDROID = { viewport: { width: 412, height: 800 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true, userAgent: GALAXY };
// SHORTCUT: the shared setup (app-page.mjs) presets the notice off on every load; this clears that preset on every load,
// except once this phone has tapped I've added it (the test marks that in sessionStorage, so the app's own saved choice
// is what's left to read).
const FRESH = () => { try { if (sessionStorage.getItem('iosi-done') !== '1') localStorage.removeItem('oot_ios_install_done'); } catch (e) {} };
const SHEET = '#oot-ios-install';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
async function shots(page, name) {
  for (const light of [false, true]) {
    await page.evaluate((l) => document.body.classList.toggle('light', l), light);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT, name + (light ? '-light' : '-dark') + '.png') });
  }
  await page.evaluate(() => document.body.classList.remove('light'));
}
/** Reopen the app (as tapping its link again would) and wait for Home. */
async function reopen(s, band) { await s.page.reload(); await J.homeShows(s.page, band); }

test('IOSI1 iPhone only: Add GigLine to your Home Screen pops up on a new iPhone in Safari; Not now and I\'ve added it are remembered; never on a Galaxy or from the Home Screen; Instagram and Chrome get their own steps', async () => {
  // 1. Pat starts a band on an iPhone in Safari: the notice rises from the bottom once Home has settled.
  const pat = await J.phone('IOSI-pat', [], FRESH, IPHONE(SAFARI));
  const page = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat-iosi@example.test', 'Harbor Street Band');
  await page.waitForSelector(SHEET + ' .ii-card', { timeout: 15000 });
  await page.waitForTimeout(500);   // it slides up for a quarter of a second
  const text = flat(await page.innerText(SHEET));
  assert.match(text, /^Add GigLine to your Home Screen/);
  assert.match(text, /On iPhone, GigLine needs to be on your Home Screen to send you phone alerts\./);
  assert.match(text, /Tap Share at the bottom of the screen \(on a newer iPhone, tap ⋯ first\)\./);
  assert.match(text, /Scroll down and tap Add to Home Screen\./);
  assert.match(text, /Tap Add\. Then open GigLine from your Home Screen\./);
  // It sits above the tabs, fully on screen, with both buttons at least 44 px tall.
  const box = await page.locator(SHEET + ' .ii-card').boundingBox();
  assert.ok(box.y >= 0 && box.y + box.height <= 664 + 0.5, 'the notice is fully on screen: ' + JSON.stringify(box));
  for (const b of ['.ii-later', '.ii-done']) assert.ok((await page.locator(SHEET + ' ' + b).boundingBox()).height >= 44, b + ' is big enough to tap');
  await shots(page, 'iosi1-1-iphone-safari');

  // 2. Not now: gone, and still gone when Pat opens the app again.
  await page.click(SHEET + ' .ii-later');
  await page.waitForSelector(SHEET, { state: 'detached' });
  await reopen(pat, 'Harbor Street Band');
  await page.waitForTimeout(5000);
  assert.equal(await page.locator(SHEET).count(), 0, 'Not now is remembered when the app is opened again');

  // 3. A few days later (SHORTCUT: the saved time is rewound) it comes back; I've added it ends it for good.
  await page.evaluate(() => localStorage.setItem('oot_ios_install_later', String(Date.now() - 1000)));
  await reopen(pat, 'Harbor Street Band');
  await page.waitForSelector(SHEET + ' .ii-card', { timeout: 15000 })
  await page.click(SHEET + ' .ii-done');
  await page.waitForSelector(SHEET, { state: 'detached' });
  assert.equal(await page.evaluate(() => localStorage.getItem('oot_ios_install_done')), '1', "I've added it is saved on this phone");
  await page.evaluate(() => sessionStorage.setItem('iosi-done', '1'));   // SHORTCUT: keep the preset-clearer away from it
  await reopen(pat, 'Harbor Street Band');
  await page.waitForTimeout(5000);
  assert.equal(await page.locator(SHEET).count(), 0, "I've added it is remembered");
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await pat.ctx.close();

  // 4. Sam on a Galaxy (Android): never.
  const sam = await J.phone('IOSI-sam', [], FRESH, ANDROID);
  await J.startBand(sam, 'Sam Okafor', 'sam-iosi@example.test', 'Night Shift');
  await sam.page.waitForTimeout(6000);
  assert.equal(await sam.page.locator(SHEET).count(), 0, 'Android never sees the iPhone notice');
  // ANDROID-INSTALL-HOME: right after Chrome installs the app, one note says where it is (Samsung may put it only in
  // the apps list). SHORTCUT: Chrome's own install can't run headless, so its "appinstalled" event is dispatched.
  await sam.page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await sam.page.waitForSelector('#oot-android-installed .ii-card', { state: 'visible' });
  assert.equal((await sam.page.innerText('#oot-android-installed')).replace(/\s+/g, ' ').trim(),
    'GigLine is installed Look for its icon on your Home screen. If it isn\'t there, it\'s in your apps list: Swipe up from the bottom of the Home screen to see all your apps. Touch and hold GigLine, then drag it onto your Home screen. On Samsung phones, you can also pinch the Home screen, tap Settings and turn on Add new apps to Home screen. Got it');
  await shots(sam.page, 'iosi-android-installed');
  await sam.page.click('#oot-android-installed .ii-done');
  assert.equal(await sam.page.locator('#oot-android-installed').count(), 0, 'Got it closes it');
  await sam.ctx.close();

  // 5. Opened from the iPhone Home Screen (SHORTCUT: navigator.standalone): never.
  const dana = await J.phone('IOSI-dana', [], () => {
    try { localStorage.removeItem('oot_ios_install_done'); } catch (e) {}
    try { Object.defineProperty(navigator, 'standalone', { get: () => true }); } catch (e) {}
  }, IPHONE(SAFARI));
  await J.startBand(dana, 'Dana Reyes', 'dana-iosi@example.test', 'Fictional Fridays', { icon: true });
  await dana.page.waitForTimeout(6000);
  assert.equal(await dana.page.locator(SHEET).count(), 0, 'not when GigLine is already on the Home Screen');
  await dana.ctx.close();

  // 6. Inside Instagram's browser: open in Safari first.
  const ed = await J.phone('IOSI-ed', [], FRESH, IPHONE(INSTAGRAM));
  await J.startBand(ed, 'Ed Brooks', 'ed-iosi@example.test', 'Ed Brooks Trio');
  await ed.page.waitForSelector(SHEET + ' .ii-card', { timeout: 15000 });
  assert.match(flat(await ed.page.innerText(SHEET)), /This page is open inside another app, which can't add it to your Home Screen\. Tap ⋯ and choose Open in Safari/);
  await shots(ed.page, 'iosi1-2-iphone-instagram');
  await ed.ctx.close();

  // 7. Chrome on iPhone: Share is next to the address bar.
  const jo = await J.phone('IOSI-jo', [], FRESH, IPHONE(CHROME_IOS));
  await J.startBand(jo, 'Jo Marsh', 'jo-iosi@example.test', 'Jo Marsh Quartet');
  await jo.page.waitForSelector(SHEET + ' .ii-card', { timeout: 15000 });
  assert.match(flat(await jo.page.innerText(SHEET)), /Tap Share next to the address bar\./);
  await jo.ctx.close();
});
