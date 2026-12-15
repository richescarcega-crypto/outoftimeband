// Browser story GD-ALERTS ("Show me": Get alerts on your phone). Pat Rivera starts Harbor Street Band; Sam Rivers joins
// with her invitation. On his own phone Sam opens Home ⋮ → Help & tutorials → Start here → "Get alerts on your phone"
// and follows it: Home ⋮ → My notifications → Phone alerts on this phone → Test my alerts. It ends on the settings
// sheet, on what reaches this phone now.
//
// The limit, named: a test browser can't grant real phone notifications, and this build (like production today) has no
// phone-alert service set up, so Phone alerts on this phone says "Not set up in this version yet" and there is no
// Turn on phone alerts button to tap. The walkthrough names that button and the phone's Allow; the test can't show them.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - local emulators; both accounts are made through the app's own sign-up and invitation screens (nothing seeded, no
//     injected sign-in or config); the invitation link is copied from Pat's phone by the test;
//   - read-only page.evaluate probes in guide-lessons-kit.mjs (card and ring positions, the ringed control's colours);
//   - the voice clips are counted from the browser's requests;
//   - the walkthrough is started through page.evaluate (OOT_GUIDE.start): Help doesn't list it until phone alerts are set up.
// OOT_GD_SHOTS=<dir> saves every step at 390×844.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { guideSteps, PHONE, SHOTS, openFromHelp, passIntro, onStep, listenForVoice, assertVoice, finish } from './guide-lessons-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);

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
const ID = 'alerts';

test('GD-ALERTS Show me: Get alerts on your phone, from Help to the alerts settings showing what reaches this phone', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const S = guideSteps(ID).steps.map((x) => x.text);
  assert.ok(S.length >= 4 && S.length <= 9);
  const pat = await J.phone('GD-ALERTS-pat', [], null, PHONE);
  await J.startBand(pat, 'Pat Rivera', 'pat.alerts@example.test', 'Harbor Street Band');
  const sam = await J.phone('GD-ALERTS-sam', [], null, PHONE);
  const p = sam.page;
  const voice = listenForVoice(p);
  await J.join(sam, await J.inviteLink(pat.page), 'Sam Rivers', 'sam.alerts@example.test', 'Harbor Street Band');

  // GUIDE-ALERTS-NOT-SET-UP: no build sets up phone alerts yet, so Help doesn't list this lesson (it would teach a
  // button nobody has). It's still proven step by step, started the one way a customer can't.
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#home-menu-btn');
  await p.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await p.waitForSelector('#oot-help .hlp-overview');
  assert.equal(await p.locator('#oot-help [data-g="alerts"]').count(), 0, 'not listed while phone alerts are not set up');
  await p.click('#oot-help .hlp-close');
  await p.waitForSelector('#oot-help', { state: 'detached' });
  assert.equal(await p.evaluate(() => window.OOT_GUIDE.start('alerts')), true);   // SHORTCUT: started through page.evaluate
  await passIntro(p);
  await onStep(p, ID, 1, S[0]);
  await p.click('#home-menu-btn');
  await onStep(p, ID, 2, S[1]);
  await p.click('#home-menu-popup .hm-notif');
  await onStep(p, ID, 3, S[2]);
  assert.match(await p.innerText('#oot-prefs .np-phone'), /Phone alerts on this phone/);
  assert.equal(await p.getAttribute('#oot-prefs .np-phone', 'data-state'), 'not-set-up', 'the limit: no phone-alert service in this build');
  await p.click('#oot-guide .gd-go');   // Next
  await onStep(p, ID, 4, S[3]);
  await p.click('#oot-prefs .np-test');
  await onStep(p, ID, 5, S[4]);
  const out = await p.innerText('#oot-prefs .np-test-out');
  assert.match(out, /On this phone right now: in-app alerts only/);
  assert.match(out, /Schedule change: would pop up/);
  await finish(p);
  assert.ok(await p.locator('#oot-prefs').isVisible(), 'the settings stay open where the walkthrough ended');
  assertVoice(voice, ID, S.length);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await pat.ctx.close(); await sam.ctx.close();
});
