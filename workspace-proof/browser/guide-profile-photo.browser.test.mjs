// Browser story GD-PHOTO ("Show me": Add your profile photo). Pat Rivera starts Harbor Street Band through the app's own
// sign-up, opens Home ⋮ → Help & tutorials → Your first steps → "Add your profile photo" and follows the walkthrough on her own
// phone: Mates ⋮ → My profile photo → Choose a photo → frame it → Save. It ends on her photo beside her name on Mates.
// Sam Rivers, who joined with an invitation, sees the same photo on his own phone.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - local emulators; both accounts are made through the app's own sign-up screens (nothing seeded, no injected sign-in
//     or config);
//   - the photo "chosen from the phone" is a fictional picture handed to the file picker with setInputFiles
//     (fixtures/media/portrait-avery.jpg);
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
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const ID = 'profile-photo';

test('GD-PHOTO Show me: Add your profile photo, from Help to the photo beside your name on every bandmate\'s phone', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const S = guideSteps(ID).steps.map((x) => x.text);
  assert.ok(S.length >= 4 && S.length <= 9);
  const pat = await J.phone('GD-PHOTO-pat', [], null, PHONE);
  const p = pat.page;
  const voice = listenForVoice(p);
  await J.startBand(pat, 'Pat Rivera', 'pat.photo@example.test', 'Harbor Street Band');
  const sam = await J.phone('GD-PHOTO-sam', [], null, PHONE);
  await J.join(sam, await J.inviteLink(p), 'Sam Rivers', 'sam.photo@example.test', 'Harbor Street Band');

  await openFromHelp(J, p, 'start', ID);
  await onStep(p, ID, 1, S[0]);
  assert.ok(await p.locator('#sc-band.on').count(), 'it went to Mates, as a person would');
  await p.click('#band-roster-menu-btn');
  await onStep(p, ID, 2, S[1]);
  await p.click('#band-roster-action-sheet .rm-photo');
  await onStep(p, ID, 3, S[2]);
  await p.setInputFiles('#oot-media .med-file', path.join(FIX, 'portrait-avery.jpg'));   // SHORTCUT: setInputFiles
  await onStep(p, ID, 4, S[3]);
  await p.click('#oot-guide .gd-go');   // Next
  await onStep(p, ID, 5, S[4]);
  await p.click('#oot-media .med-save');
  await waitForToast(p, (t) => t.text === 'Profile photo saved', 20000);
  await onStep(p, ID, 6, S[5]);
  await p.waitForSelector('#oot-guide .gd-ring');
  const mine = p.locator('#ml .mc:has-text("Pat Rivera") .band-member-photo-tap img[src^="data:image"]');
  await mine.waitFor({ timeout: 20000 });
  const src = await mine.getAttribute('src');
  await finish(p);
  assertVoice(voice, ID, S.length);

  // Sam's own phone: Pat's photo on her Mates card.
  await J.openTab(sam.page, 'band', '#band-roster-menu-btn');
  const onSam = sam.page.locator('#ml .mc:has-text("Pat Rivera") .band-member-photo-tap img[src^="data:image"]');
  await onSam.waitFor({ timeout: 20000 });
  assert.equal(await onSam.getAttribute('src'), src, 'the same photo on a bandmate\'s phone');
  if (SHOTS) await sam.page.screenshot({ path: path.join(SHOTS, ID + '-7-sam-sees.png') });
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await pat.ctx.close(); await sam.ctx.close();
});
