// EMAIL-VERIFY (Dec 21, beta list): a new email account is sent a "confirm your email" link; until it's tapped, Home
// says so and offers to send it again. The app is never blocked. Google accounts and accounts made before this was
// built are not asked.
//
// Shortcuts a customer can't take, named per CLAUDE.md:
//   - emulator accounts (Firebase Auth emulator), as in every browser test;
//   - the link Firebase emails is read from the Auth emulator's list of sent links (/emulator/v1/projects/…/oobCodes)
//     and opened in another browser page, instead of from a mailbox;
//   - every other browser test switches this notice off with an injected date (app-page.mjs); this test removes that
//     switch with a page init script, so the app runs as built;
//   - page.evaluate only sets dark or light for the optional pictures (OOT_VERIFY_SHOTS).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const PHONE = { viewport: { width: 412, height: 850 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SHOTS = process.env.OOT_VERIFY_SHOTS || '';
const VERIFY_ON = () => { delete window.OOT_VERIFY_FROM; };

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

const links = async (email) => {
  const codes = await (await fetch(`http://${AUTH.host}:${AUTH.port}/emulator/v1/projects/${PROJECT_ID}/oobCodes`)).json();
  return (codes.oobCodes || []).filter((c) => c.requestType === 'VERIFY_EMAIL' && c.email === email);
};

test('EV1 Pat signs up with email: Home asks them to confirm it; Not yet is said plainly; Send again works; after the link, the ask is gone for good', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('EV-pat', [], VERIFY_ON, PHONE);
  const p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat.verify@example.test', 'Harbor Street Band');

  // The link went out at sign-up and comes back to the app.
  let sent = await links('pat.verify@example.test');
  assert.equal(sent.length, 1, 'one confirm link sent at sign-up');
  assert.equal(new URL(sent[0].oobLink).searchParams.get('continueUrl'), server.origin + '/', 'the link returns to the app');

  // Home says so (the app isn't blocked: Pat is on their band's Home).
  const notice = p.locator('#home-verify-notice');
  await notice.waitFor({ state: 'visible', timeout: 15000 });
  assert.equal((await p.innerText('#home-verify-notice-text')).trim(), 'Confirm your email: tap the link we sent you');
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    for (const t of ['dark', 'light']) { await p.evaluate((x) => document.body.classList.toggle('light', x === 'light'), t); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, 'verify-home-' + t + '.png') }); }
    await p.evaluate(() => document.body.classList.remove('light'));
  }

  // The sheet: the address, and a plain "not yet" before the link is tapped.
  await notice.click();
  const sheet = p.locator('#oot-verify');
  await sheet.waitFor({ state: 'visible' });
  assert.match(await sheet.locator('.vf-to').innerText(), /We sent a link to pat\.verify@example\.test\./);
  await sheet.locator('.vf-done').click();
  await p.waitForFunction(() => /Not confirmed yet/.test((document.querySelector('#oot-verify .vf-msg') || {}).textContent || ''), null, { timeout: 15000 });
  if (SHOTS) await p.waitForTimeout(7000);   // the band's welcome toast fades first
  if (SHOTS) for (const t of ['dark', 'light']) { await p.evaluate((x) => document.body.classList.toggle('light', x === 'light'), t); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, 'verify-sheet-' + t + '.png') }); }
  if (SHOTS) await p.evaluate(() => document.body.classList.remove('light'));

  // Send it again: a second link.
  await sheet.locator('.vf-again').click();
  await waitForToast(p, (t) => /^Sent\. Check your email/.test(t.text), 15000);
  sent = await links('pat.verify@example.test');
  assert.equal(sent.length, 2, 'a second link was sent');

  // Pat opens the newest link (as from their mailbox), comes back, and taps I've confirmed it.
  const mail = await browser.newPage(); await mail.goto(sent[sent.length - 1].oobLink); await mail.close();
  await sheet.locator('.vf-done').click();
  await waitForToast(p, (t) => t.text === 'Email confirmed. Thanks!', 15000);
  await sheet.waitFor({ state: 'detached' });
  assert.ok(await notice.isHidden(), 'the ask is gone');

  // Still gone after a reload.
  await p.reload();
  await J.homeShows(p, 'Harbor Street Band');
  await p.waitForTimeout(1500);
  assert.ok(await notice.isHidden(), 'still gone after a reload');
  await pat.ctx.close();
});
