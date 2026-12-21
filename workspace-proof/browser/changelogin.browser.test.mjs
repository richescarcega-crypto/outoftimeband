// CHANGE-LOGIN (Dec 21, beta plan): a musician changes their sign-in password and email on their own phone, from
// Home ⋮ → Privacy & data → Sign-in, and then signs in on a second phone with the new ones.
//
// Shortcuts a customer can't take, named per CLAUDE.md:
//   - emulator accounts (Firebase Auth emulator), as in every browser test;
//   - the link Firebase emails to the new address is read from the Auth emulator's list of sent links
//     (/emulator/v1/projects/…/oobCodes) and opened in the browser, instead of from a mailbox.
// No page.evaluate, except to set dark or light for the optional pictures (OOT_LOGIN_SHOTS).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, homeMenuItem, PW } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'The Night Owls';
const PHONE = { viewport: { width: 412, height: 850 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SHEET = '#oot-login-sheet';
const SHOTS = process.env.OOT_LOGIN_SHOTS || '';   // pictures only: dark and light (the theme is set by a page script, a shortcut)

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

async function privacy(page) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Privacy & data')).click();
  await page.locator('#privacy-modal .oot-login').waitFor({ state: 'visible' });
}
async function signInFresh(label, email, password) {
  const s = await J.phone(label, [], null, PHONE);
  await s.page.goto(server.origin + '/?accounts=1');
  await s.page.waitForSelector('#oot-onboard[data-onb="welcome"]', { timeout: 15000 });
  await s.page.click('#oot-onboard .onb-go-signin');
  await s.page.fill('#oot-onboard .onb-email', email);
  await s.page.fill('#oot-onboard .onb-password', password);
  await s.page.click('#oot-onboard .onb-submit');
  return s;
}

test('LOGIN1 Jo changes their password and email from Privacy & data; mistakes are caught; a new phone signs in with the new ones', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const jo = await J.phone('LG-jo', [], null, PHONE);
  const p = jo.page;
  await J.startBand(jo, 'Jo Marsh', 'jo.lg@example.test', BAND);

  // The Sign-in section shows the email in use.
  await privacy(p);
  assert.equal((await p.innerText('#privacy-modal .oot-login .ol-email')).trim(), 'jo.lg@example.test');

  if (SHOTS) {
    for (const [v, tag] of [['1', 'dark'], ['0', 'light']]) {
      await p.evaluate((x) => { try { localStorage.setItem('darkMode', x); } catch (e) {} }, v); await p.reload(); await J.homeShows(p, BAND);
      await privacy(p); await p.locator('#privacy-modal .oot-login').scrollIntoViewIfNeeded(); await p.waitForTimeout(1500);
      await p.screenshot({ path: path.join(SHOTS, 'signin-' + tag + '.png') });
      await p.click('#privacy-modal .ol-chg-email'); await p.locator(SHEET).waitFor({ state: 'visible' }); await p.waitForTimeout(800);
      await p.screenshot({ path: path.join(SHOTS, 'email-sheet-' + tag + '.png') });
      await p.click(SHEET + ' .lg-close');
    }
    await p.evaluate(() => { try { localStorage.setItem('darkMode', '1'); } catch (e) {} }); await p.reload(); await J.homeShows(p, BAND); await privacy(p);
  }
  // Password: mismatched, too short, and a wrong current password are each caught, with nothing changed.
  await p.click('#privacy-modal .ol-chg-pw');
  await p.locator(SHEET).waitFor({ state: 'visible' });
  const err = () => p.innerText(SHEET + ' .lg-err');
  await p.fill(SHEET + ' .lg-new-pw', 'new-pass-456'); await p.fill(SHEET + ' .lg-new-pw2', 'new-pass-457'); await p.fill(SHEET + ' .lg-cur-pw', PW);
  await p.click(SHEET + ' .lg-save'); assert.equal((await err()).trim(), 'The two new passwords don\u2019t match.');
  await p.fill(SHEET + ' .lg-new-pw', 'abc'); await p.fill(SHEET + ' .lg-new-pw2', 'abc');
  await p.click(SHEET + ' .lg-save'); assert.equal((await err()).trim(), 'Use at least 6 characters for the new password.');
  await p.fill(SHEET + ' .lg-new-pw', 'new-pass-456'); await p.fill(SHEET + ' .lg-new-pw2', 'new-pass-456'); await p.fill(SHEET + ' .lg-cur-pw', 'not-my-password');
  await p.click(SHEET + ' .lg-save');
  await p.waitForFunction((s) => /isn\u2019t right/.test((document.querySelector(s + ' .lg-err') || {}).textContent || ''), SHEET, { timeout: 15000 });
  // Then the right one: changed.
  await p.fill(SHEET + ' .lg-cur-pw', PW);
  await p.click(SHEET + ' .lg-save');
  await waitForToast(p, (t) => t.text === 'Password changed.', 15000);
  await p.locator(SHEET).waitFor({ state: 'detached' });

  // Email: the same address is refused; a new one gets a link, and until it's tapped the old email is still shown.
  await p.click('#privacy-modal .ol-chg-email');
  await p.locator(SHEET).waitFor({ state: 'visible' });
  await p.fill(SHEET + ' .lg-new-email', 'jo.lg@example.test'); await p.fill(SHEET + ' .lg-cur-pw', 'new-pass-456');
  await p.click(SHEET + ' .lg-save'); assert.equal((await err()).trim(), 'That\u2019s the email you use now.');
  await p.fill(SHEET + ' .lg-new-email', 'jo.new@example.test');
  await p.click(SHEET + ' .lg-save');
  await waitForToast(p, (t) => t.text === 'Link sent to jo.new@example.test. Your email changes when you tap it.', 15000);

  // The link Firebase sends to the new address (read from the emulator; see the header), opened as Jo would.
  const codes = await (await fetch(`http://${AUTH.host}:${AUTH.port}/emulator/v1/projects/${PROJECT_ID}/oobCodes`)).json();
  const link = codes.oobCodes.find((c) => c.requestType === 'VERIFY_AND_CHANGE_EMAIL' && c.newEmail === 'jo.new@example.test');
  assert.ok(link, 'a confirmation link went to the new email');
  assert.equal(new URL(link.oobLink).searchParams.get('continueUrl'), server.origin + '/', 'the link returns to the app');
  const mail = await browser.newPage(); await mail.goto(link.oobLink); await mail.close();

  // A second phone: the old password and the old email no longer sign in; the new email and password do, into the band.
  const old = await signInFresh('LG-old', 'jo.lg@example.test', 'new-pass-456');
  await old.page.locator('#oot-onboard .onb-error').waitFor({ state: 'visible', timeout: 15000 });
  await old.ctx.close();
  const fresh = await signInFresh('LG-new', 'jo.new@example.test', 'new-pass-456');
  await J.homeShows(fresh.page, BAND);
  await privacy(fresh.page);
  assert.equal((await fresh.page.innerText('#privacy-modal .oot-login .ol-email')).trim(), 'jo.new@example.test');
  await fresh.ctx.close(); await jo.ctx.close();
});
