// Browser story GD-QS ("Show me": Bandleader quick start). Pat Rivera starts Harbor Street Band through the app's own
// sign-up, then opens Home ⋮ → Help & tutorials → Start here → "Bandleader quick start" (a leader's lesson). A short
// tour with Next: Songs ⋮ (Add new song, Import or paste songs), today's date on Calendar (a gig), Mates ⋮ (Invite a musician),
// and it ends on the band's Home. Each card rings the real control on the real tab.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - local emulators; the account is made through the app's own sign-up (nothing seeded, no injected sign-in or config);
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
const ID = 'quick-start';

test('GD-QS Show me: Bandleader quick start, a tour of songs, the first gig and invites on the real tabs', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const def = guideSteps(ID), S = def.steps.map((x) => x.text);
  assert.equal(def.role, 'leader');
  assert.ok(S.length >= 4 && S.length <= 9);
  const pat = await J.phone('GD-QS-pat', [], null, PHONE);
  const p = pat.page;
  const voice = listenForVoice(p);
  await J.startBand(pat, 'Pat Rivera', 'pat.qs@example.test', 'Harbor Street Band');

  await openFromHelp(J, p, 'start', ID);
  const tabs = ['songs', 'cal', 'band'];
  for (let i = 0; i < tabs.length; i++) {
    await onStep(p, ID, i + 1, S[i]);
    assert.ok(await p.locator('#sc-' + tabs[i] + '.on').count(), 'step ' + (i + 1) + ' is on ' + tabs[i]);
    await p.click('#oot-guide .gd-go');   // Next
  }
  await onStep(p, ID, 4, S[3]);
  assert.ok(await p.locator('#sc-home.on').count());
  assert.equal((await p.innerText('#sc-home .hero-tagline')).trim(), 'Harbor Street Band');
  await finish(p);
  assertVoice(voice, ID, S.length);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await pat.ctx.close();
});
