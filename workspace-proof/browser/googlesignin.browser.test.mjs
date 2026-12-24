// GOOGLE-SIGNIN (Dec 21, beta plan): "Continue with Google" on the Sign in and Create your account screens.
// A bandleader starts a band with Google, invites a bandmate who joins with Google from the invitation link, and
// signing out and back in with Google returns the same account and band (not a new, empty one).
//
// Shortcuts a customer can't take, named per CLAUDE.md:
//   - emulator accounts (Firebase Auth emulator), as in every browser test;
//   - Google's real account window can't load here (its script host is blocked), so the test build opens a stand-in
//     window (/__fake-google on the test server) where the test types a fictional Google account's email and name; the
//     app's own code then signs in to the Auth emulator as that Google account. The real Google window is checked by a
//     person on staging (Rich's phone) — see GOOGLE-SIGNIN in CHECKLIST.md;
//   - ?google=1 installs the stand-in Google window; ?google=0 stands in for switching Google off (index.html);
// No page.evaluate, except to set dark or light for the optional pictures (OOT_GOOGLE_SHOTS).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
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
const BAND = 'The Night Owls';
const PHONE = { viewport: { width: 412, height: 850 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SHOTS = process.env.OOT_GOOGLE_SHOTS || '';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin, accountsBuild: true });   // fresh phones: no original-app name (also in the Google window)
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

const withGoogle = (url) => url + (url.includes('?') ? '&' : '?') + 'google=1';

/** Taps Continue with Google; in the stand-in Google window, chooses a fictional Google account. */
async function google(page, { email, name }) {
  const [pop] = await Promise.all([page.waitForEvent('popup'), page.click('#oot-onboard .onb-google')]);
  await pop.waitForLoadState('domcontentloaded');
  await pop.fill('#email-input', email);
  await pop.fill('#display-name-input', name);
  await pop.click('#sign-in');
  await pop.waitForEvent('close', { timeout: 15000 }).catch(() => {});
}

async function shoot(page, name) {
  if (!SHOTS) return;
  await page.locator('#oot-splash').waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(600);
  for (const theme of ['dark', 'light']) {
    await page.evaluate((t) => { document.body.classList.toggle('light', t === 'light'); }, theme);   // pictures only
    await page.screenshot({ path: path.join(SHOTS, name + '-' + theme + '.png') });
  }
  await page.evaluate(() => document.body.classList.remove('light'));
}

test('GOOGLE1 Pat starts a band with Google; Jo joins with Google from the invitation; signing in again finds the same band', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();

  // Pat: a new bandleader. Create an account → Continue with Google.
  const pat = await J.phone('GG-pat', [], null, PHONE);
  const p = pat.page;
  await p.goto(withGoogle(server.origin + '/?accounts=1'));
  await J.waitOnb(p, 'welcome');
  await p.click('#oot-onboard .onb-go-create');
  await J.waitOnb(p, 'create-account');
  assert.equal(await p.locator('#oot-onboard .onb-google').innerText(), 'Continue with Google');
  assert.match(await p.locator('#oot-onboard .onb-or').innerText(), /or use email/i);
  await shoot(p, 'create-account');
  await p.check('#oot-onboard .onb-terms');   // TERMS-AT-SIGNUP: Google makes the account at once, so the box comes first

  // Changing their mind: closing Google's window leaves the screen as it was, with no error.
  {
    const [pop] = await Promise.all([p.waitForEvent('popup'), p.click('#oot-onboard .onb-google')]);
    await pop.waitForLoadState('domcontentloaded');
    await pop.close();
    await p.waitForFunction(() => !document.querySelector('#oot-onboard .onb-google').disabled, null, { timeout: 15000 });
    assert.equal(await p.locator('#oot-onboard .onb-error').isVisible(), false, 'no error after closing the Google window');
  }

  await google(p, { email: 'pat.gg@example.test', name: 'Pat Rivera' });
  await J.waitOnb(p, 'create-band');
  assert.equal(await p.inputValue('#oot-onboard .onb-my-name'), 'Pat Rivera', 'the name comes from the Google account');
  await p.fill('#oot-onboard .onb-band-name', BAND);
  await p.click('#oot-onboard .onb-create-band');
  await J.waitOnb(p, 'none');
  await J.homeShows(p, BAND);

  // Jo: opens Pat's invitation on their own phone, signs in with Google, joins.
  const link = await J.inviteLink(p);
  const jo = await J.phone('GG-jo', [], null, PHONE);
  const jp = jo.page;
  await jp.goto(withGoogle(link));
  await J.waitOnb(jp, 'invite');
  await jp.click('#oot-onboard .onb-go-create');
  await J.waitOnb(jp, 'create-account');
  assert.match(await jp.innerText('#oot-onboard'), new RegExp('To join ' + BAND));
  await jp.check('#oot-onboard .onb-terms');   // TERMS-AT-SIGNUP
  await google(jp, { email: 'jo.gg@example.test', name: 'Jo Park' });
  await J.waitOnb(jp, 'join');
  await jp.click('#oot-onboard .onb-join');
  await J.waitOnb(jp, 'none');
  await J.homeShows(jp, BAND);

  // Pat's phone: Jo is in Mates under their Google name.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.locator('#sc-band', { hasText: 'Jo Park' }).first().waitFor({ timeout: 15000 });

  // Jo's Privacy & data: no password to change; says it's Google.
  await J.openTab(jp, 'home', '#home-menu-btn');
  await jp.click('#home-menu-btn');
  await (await homeMenuItem(jp, 'Privacy & data')).click();
  await jp.locator('#privacy-modal .oot-login').waitFor({ state: 'visible' });
  const box = await jp.innerText('#privacy-modal .oot-login');
  assert.match(box, /jo\.gg@example\.test/);
  assert.match(box, /You sign in with Google, so there.s no password here/);
  assert.equal(await jp.locator('#privacy-modal .oot-login .ol-chg-pw').count(), 0);

  // Jo on a new phone: Sign in → Continue with Google → picks the same Google account → the same band, not a new one.
  const jo2 = await J.phone('GG-jo2', [], null, PHONE);
  const j2 = jo2.page;
  await j2.goto(withGoogle(server.origin + '/?accounts=1'));
  await J.waitOnb(j2, 'welcome');
  await j2.click('#oot-onboard .onb-go-signin');
  await J.waitOnb(j2, 'sign-in');
  await shoot(j2, 'sign-in');
  await google(j2, { email: 'jo.gg@example.test', name: 'Jo Park' });
  await J.waitOnb(j2, 'none');
  await J.homeShows(j2, BAND);

  // With Google switched off (window.OOT_GOOGLE_SIGNIN = false in index.html), the screens offer email only.
  const plain = await J.phone('GG-plain', [], null, PHONE);
  await plain.page.goto(server.origin + '/?accounts=1&google=0');
  await J.waitOnb(plain.page, 'welcome');
  await plain.page.click('#oot-onboard .onb-go-signin');
  await J.waitOnb(plain.page, 'sign-in');
  assert.equal(await plain.page.locator('#oot-onboard .onb-google').count(), 0);
});
