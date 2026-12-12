// Browser story GD-2BAND ("Show me": Start or join a second band, and switch between them). Pat Rivera starts Harbor
// Street Band; Sam Rivers joins it with her invitation (a musician). On his own phone Sam follows the walkthrough:
// Home ⋮ → Create another band (the menu offers an existing member Create another band; joining another band is done
// from its invitation link) → types Lakeside Duo → Create my band → lands on Lakeside Duo's Home → Switch at the top →
// Harbor Street Band. It ends on Harbor Street Band's Home, with its name. Pat's phone still shows only her band.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - page.evaluate OOT_GUIDE.start('second-band'): Help has no row for this lesson yet (it will sit where "Switch
//     between your bands" is), so the test starts the walkthrough directly instead of from Help;
//   - local emulators; both accounts are made through the app's own sign-up and invitation screens (nothing seeded, no
//     injected sign-in or config); the invitation link is copied from Pat's phone by the test;
//   - "closing the keyboard" after typing the band name is a blur of the name box;
//   - read-only page.evaluate probes in guide-lessons-kit.mjs (card and ring positions, the ringed control's colours);
//   - the voice clips are counted from the browser's requests.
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
import { guideSteps, PHONE, SHOTS, openFromHelp, onStep, listenForVoice, assertVoice, finish } from './guide-lessons-kit.mjs';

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
const ID = 'second-band';

test('GD-2BAND Show me: start a second band from Home ⋮, then switch back to the first band\'s Home', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const S = guideSteps(ID).steps.map((x) => x.text);
  assert.ok(S.length >= 4 && S.length <= 9);
  const pat = await J.phone('GD-2BAND-pat', [], null, PHONE);
  await J.startBand(pat, 'Pat Rivera', 'pat.2band@example.test', 'Harbor Street Band');
  const sam = await J.phone('GD-2BAND-sam', [], null, PHONE);
  const p = sam.page;
  const voice = listenForVoice(p);
  await J.join(sam, await J.inviteLink(pat.page), 'Sam Rivers', 'sam.2band@example.test', 'Harbor Street Band');

  await J.openTab(p, 'home', '#home-menu-btn');
  assert.equal(await p.evaluate(() => window.OOT_GUIDE.start('second-band')), true);   // SHORTCUT: no Help row yet
  await onStep(p, ID, 1, S[0]);
  await p.click('#home-menu-btn');
  await onStep(p, ID, 2, S[1]);
  await p.click('#home-menu-popup .hm-new-band');
  await onStep(p, ID, 3, S[2]);
  await p.fill('#oot-onboard .onb-band-name', 'Lakeside Duo');
  await p.locator('#oot-onboard .onb-band-name').blur();   // the keyboard closes
  await onStep(p, ID, 4, S[3]);
  await p.click('#oot-onboard .onb-create-band');
  await onStep(p, ID, 5, S[4]);
  await J.homeShows(p, 'Lakeside Duo');
  assert.equal((await p.innerText('#oot-band-bar .bb-name')).trim(), 'Lakeside Duo', 'on the new band\'s Home');
  await p.click('#oot-band-bar .bb-switch');
  await onStep(p, ID, 6, S[5]);
  assert.deepEqual((await p.locator('#oot-onboard .onb-band b').allInnerTexts()).sort(), ['Harbor Street Band', 'Lakeside Duo']);
  await p.locator('#oot-onboard .onb-band', { hasText: 'Harbor Street Band' }).click();
  await onStep(p, ID, 7, S[6]);
  await J.homeShows(p, 'Harbor Street Band');
  assert.equal((await p.innerText('#sc-home .hero-tagline')).trim(), 'Harbor Street Band', 'it ends on the first band\'s Home, with its name');
  await finish(p);
  assertVoice(voice, ID, S.length);

  // Pat's phone: still only Harbor Street Band, now with Sam in it; Lakeside Duo is Sam's own.
  await pat.page.reload(); await J.homeShows(pat.page, 'Harbor Street Band');
  assert.equal((await pat.page.innerText('#oot-band-bar .bb-switch')).trim(), 'Bands', 'Pat is in one band');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await pat.ctx.close(); await sam.ctx.close();
});
