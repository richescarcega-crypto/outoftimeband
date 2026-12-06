// Browser story SOC1 (SOC-1): the Facebook and Instagram buttons on Home open once, and Back comes home.
// Rich's Galaxy: Facebook took two Back swipes to return; Instagram's Back kept showing Instagram pages. Cause found:
// the button opened a browser tab with the link (Instagram's copied link carrying ?igsh=…), Android then handed that tab
// to the app, and the leftover tab sat between the app and Out of Time on the way Back.
// Then (SOC-1) Android opened the apps directly, but inside them Back is theirs: Facebook took three Backs, Instagram's
// Back went to its camera (Rich, staging, Dec 6). Rich chose A: on Android one tap opens the band's page in Chrome (an
// intent: link naming Chrome, so Android doesn't hand it to the app; the page in place if Chrome is missing), and one
// Back closes it. On iPhone, one tap opens the plain link once (iOS hands it to the
// app and shows ◀ Out of Time at the top left). Copied-link tracking extras are dropped when the links are saved.
//
// Pat leads Harbor Street Band on a Galaxy and adds the band's links (Home ⋮ → Add social links), pasting share links
// with their tracking extras. Sam joins on an iPhone.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - phones are Chromium with Playwright's Galaxy S9+ and iPhone 13 settings (screen and user agent), not real phones:
//     what Android or iOS then does with the link (opening the app, Back, ◀ Out of Time) is not simulated;
//   - Galaxy: the address the app asks the phone to open is recorded by replacing window._ootLaunch through
//     page.evaluate (a browser can't follow an intent: link);
//   - facebook.com and instagram.com are answered by local stand-in pages (no request leaves the machine);
//   - the band-start approval is off (composeBrowserRules default; proved in R24/UPG6).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const GALAXY = devices['Galaxy S9+'], IPHONE = devices['iPhone 13'];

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

const standIns = (ctx) => ctx.route(/^https:\/\/(www\.|m\.)?(facebook|instagram)\.com\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>profile (stand-in)</title>' }));
const IG = 'https://www.instagram.com/harborstreetband/';

test('SOC1 Home\'s Facebook and Instagram buttons open once: on Android the band\'s page in Chrome, not the app (one Back returns), on iPhone one tab; tracking extras dropped', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('SOC-pat', [], null, GALAXY);
  await standIns(pat.ctx);
  await J.startBand(pat, 'Pat Rivera', 'pat.soc@example.test', 'Harbor Street Band');
  const pp = pat.page;
  // Pat pastes the links as the apps' Share → Copy link gives them.
  await J.openTab(pp, 'home', '#home-menu-btn');
  await pp.click('#home-menu-btn');
  await pp.locator('button:visible', { hasText: 'Add social links' }).click();
  await pp.fill('#oot-links .links-fb', 'https://www.facebook.com/harborstreetband?mibextid=ZbWKwL');
  await pp.fill('#oot-links .links-ig', 'https://www.instagram.com/harborstreetband/?igsh=NTc4MTIwNjQ2YQ==');
  await pp.click('#oot-links .links-save');
  await waitForToast(pp, (t) => t.text === 'Band links saved');
  await pp.waitForSelector('#oot-home-photo .oot-home-links .oot-link-ig');
  assert.equal(await pp.getAttribute('#oot-home-photo .oot-link-fb', 'href'), 'https://www.facebook.com/harborstreetband');
  assert.equal(await pp.getAttribute('#oot-home-photo .oot-link-ig', 'href'), IG, 'saved without ?igsh=');

  // Galaxy: each button asks the phone once for the page in Chrome (not the Facebook or Instagram app), the page in place as
  // the fallback; no tab opens here.
  await pp.evaluate(() => { window.__launched = []; window._ootLaunch = (h) => window.__launched.push(h); });   // shortcut (named above)
  const tabsBefore = pat.ctx.pages().length;
  await pp.click('#oot-home-photo .oot-link-ig');
  await pp.click('#oot-home-photo .oot-link-ig');   // a quick second tap
  await pp.click('#oot-home-photo .oot-link-fb');
  await pp.waitForTimeout(1500);
  const launched = await pp.evaluate(() => window.__launched.slice());
  assert.deepEqual(launched, [
    'intent://www.instagram.com/harborstreetband/#Intent;scheme=https;action=android.intent.action.VIEW;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(IG) + ';end',
    'intent://www.facebook.com/harborstreetband#Intent;scheme=https;action=android.intent.action.VIEW;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent('https://www.facebook.com/harborstreetband') + ';end'
  ], 'one launch per button, the page in Chrome (not the app)');
  assert.equal(pat.ctx.pages().length, tabsBefore, 'no browser tab left behind');
  assert.ok(await pp.isVisible('#oot-home-photo .oot-home-links'), 'Out of Time stays on Home');

  // iPhone: Sam joins; one tap (and a quick second one) opens exactly one tab with the clean link.
  const link = await J.inviteLink(pp);
  const sam = await J.phone('SOC-sam', [], null, IPHONE);
  await standIns(sam.ctx);
  await J.join(sam, link, 'Sam Okafor', 'sam.soc@example.test', 'Harbor Street Band');
  const sp = sam.page;
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForSelector('#oot-home-photo .oot-home-links .oot-link-ig', { timeout: 15000 });
  const opened = [];
  sam.ctx.on('page', (p) => opened.push(p));
  await sp.click('#oot-home-photo .oot-link-ig');
  await sp.click('#oot-home-photo .oot-link-ig');
  await sp.waitForTimeout(2000);
  assert.equal(opened.length, 1, 'one tap opens Instagram once');
  await opened[0].waitForLoadState('domcontentloaded').catch(() => {});
  assert.equal(opened[0].url(), IG);
  await opened[0].close();
  await sp.click('#oot-home-photo .oot-link-fb');
  await sp.waitForTimeout(2000);
  assert.equal(opened.length, 2, 'Facebook once');
  assert.equal(opened[1].url(), 'https://www.facebook.com/harborstreetband');
  await opened[1].close();
  await sp.bringToFront();
  assert.ok(await sp.isVisible('#oot-home-photo .oot-home-links'), 'Home is where Sam left it');

  // The original app's own two buttons go the same way, with clean links (checked in the page's source).
  const src = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
  const row = src.slice(src.indexOf('<div id="home-social-row"'), src.indexOf('<div id="home-social-row"') + 3000);
  const anchors = row.match(/<a href="[^"]+"[^>]*>/g).slice(0, 2);
  for (const a of anchors) {
    assert.match(a, /onclick="event\.preventDefault\(\);_ootOpenSocialLink\(this\.href,'(facebook|instagram)'/);
    assert.doesNotMatch(a, /igsh=|mibextid=/, 'no tracking extras');
  }

  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED|intent:/i.test(e)), [], 'no page errors');
  await pat.ctx.close(); await sam.ctx.close();
});
