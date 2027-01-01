// Browser story SOC1 (SOC-1): the Facebook and Instagram buttons on Home open once, and Back comes home.
// Rich's Galaxy: Facebook took two Back swipes to return; Instagram's Back kept showing Instagram pages. Cause found:
// the button opened a browser tab with the link (Instagram's copied link carrying ?igsh=…), Android then handed that tab
// to the app, and the leftover tab sat between the app and Out of Time on the way Back.
// Then (SOC-1) Android opened the apps directly, but inside them Back is theirs: Facebook took three Backs, Instagram's
// Back went to its camera (Rich, staging, Dec 6). A Chrome tab (an intent: link naming Chrome) also took three Backs.
// Now on Android one tap opens the band's page in place of Out of Time, in the same tab, and one Back returns Home. On iPhone, one tap opens the plain link once (iOS hands it to the
// app and shows ◀ Out of Time at the top left). Copied-link tracking extras are dropped when the links are saved.
//
// Pat leads Harbor Street Band on a Galaxy and adds the band's links (Home ⋮ → Add social links), pasting share links
// with their tracking extras. Sam joins on an iPhone.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - phones are Chromium with Playwright's Galaxy S9+ and iPhone 13 settings (screen and user agent), not real phones:
//     what Android or iOS then does with the link (opening the app, Back, ◀ Out of Time) is not simulated;
//   - Galaxy: Back is Playwright's history Back (what the phone's Back gesture does in Chrome); whether Chrome hands
//     facebook.com or instagram.com to the installed app instead is the phone's choice and only a real Galaxy shows it;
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

test('SOC1 Home\'s Facebook and Instagram buttons open once: on Android the band\'s page in the same tab, one Back returns to Home, on iPhone one tab; tracking extras dropped', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('SOC-pat', [], null, GALAXY);
  await standIns(pat.ctx);
  await J.startBand(pat, 'Pat Rivera', 'pat.soc@example.test', 'Harbor Street Band');
  const pp = pat.page;
  // Pat pastes the links as the apps' Share → Copy link gives them.
  await J.openTab(pp, 'home', '#home-menu-btn');
  // On this Galaxy's Home the "New here?" line has no free spot, so the band's buttons step aside until it is dismissed
  // (HOME-CROWDED, js/oot-newhere.js; checked in its own tests). Pat taps its ✕ first, as a person who has seen it would.
  await pp.waitForSelector('#oot-newhere .nh-x', { timeout: 5000 }).then(() => pp.click('#oot-newhere .nh-x'), () => {});
  await pp.click('#home-menu-btn');
  await pp.locator('button:visible', { hasText: 'Add social links' }).click();
  await pp.fill('#oot-links .links-fb', 'https://www.facebook.com/harborstreetband?mibextid=ZbWKwL');
  await pp.fill('#oot-links .links-ig', 'https://www.instagram.com/harborstreetband/?igsh=NTc4MTIwNjQ2YQ==');
  await pp.click('#oot-links .links-save');
  await waitForToast(pp, (t) => t.text === 'Band links saved');
  await pp.waitForSelector('#oot-home-photo .oot-home-links .oot-link-ig');
  assert.equal(await pp.getAttribute('#oot-home-photo .oot-link-fb', 'href'), 'https://www.facebook.com/harborstreetband');
  assert.equal(await pp.getAttribute('#oot-home-photo .oot-link-ig', 'href'), IG, 'saved without ?igsh=');

  // Galaxy: each button opens the band's page in place of Out of Time (no new tab, no app link), and one Back returns
  // to Home, in the same band, with the buttons where they were.
  const tabsBefore = pat.ctx.pages().length;
  for (const [cls, url] of [['oot-link-ig', IG], ['oot-link-fb', 'https://www.facebook.com/harborstreetband']]) {
    const asked = [];
    const onReq = (r) => { if (r.isNavigationRequest() && /facebook|instagram/.test(r.url())) asked.push(r.url()); };
    pp.on('request', onReq);
    await Promise.all([pp.waitForURL(url, { timeout: 10000 }), pp.click('#oot-home-photo .' + cls)]);
    assert.equal(pat.ctx.pages().length, tabsBefore, cls + ': no new tab');
    assert.deepEqual(asked, [url], cls + ': the clean page, asked for once');
    await pp.goBack();   // the phone's Back (one swipe)
    await pp.waitForSelector('#oot-home-photo .oot-home-links .oot-link-ig', { timeout: 20000 });
    pp.off('request', onReq);
    assert.ok(await pp.isVisible('#sc-home') && !(await pp.isVisible('#sc-band')) && !(await pp.isVisible('#sc-chat')), cls + ': one Back lands on Home');
    assert.match(await pp.innerText('body'), /Harbor Street Band/, cls + ': same band');
  }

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
