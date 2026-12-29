// Browser story GD-QS ("Show me": Bandleader quick start). Pat Rivera starts Harbor Street Band through the app's own
// sign-up, then opens Home ⋮ → Help & tutorials → Your first steps → "Bandleader quick start" (a leader's lesson). A tour that
// moves on by itself (the bandleader's notes, Dec 14): no Next button, Back and Pause instead, and a gold bar while a
// card waits to be read. Inviting comes first and is shown step by step: Mates ⋮ (rung), the menu open on Invite a
// musician, the invitation sheet on Create invitation link; then Songs ⋮ and the menu on Add new song; today's date on
// Calendar; and it ends on the band's Home. The tour opens and closes those menus itself and creates nothing.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - local emulators; the account is made through the app's own sign-up (nothing seeded, no injected sign-in or config);
//   - read-only page.evaluate probes in guide-lessons-kit.mjs (card and ring positions, the ringed control's colours);
//   - a read-only probe in the page notes when each card first shows (window.__gdShown), so a card's time on screen
//     is measured from when it appeared, not from when the test finished checking it;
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
import { lightShot } from './guide-kit.mjs';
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

  const t0 = Date.now();
  await p.evaluate(() => { window.__gdShown = {}; let last = ''; setInterval(() => { const g = document.getElementById('oot-guide'); const k = g ? g.getAttribute('data-step') : ''; if (k && k !== last) window.__gdShown[k] = Date.now(); last = k || ''; }, 50); });   // read-only probe (named above)
  await openFromHelp(J, p, 'band', ID);   // TUTORIALS-REORG: Your band & members
  const seen = {};
  const at = async (n) => { await onStep(p, ID, n, S[n - 1]); seen[n] = seen[n] || Date.now(); if (SHOTS && !shot[n]) { shot[n] = 1; fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, ID + '-' + n + '.png') }); if (n === 1 || n === 3 || n === 7) await lightShot(p, SHOTS, ID + '-' + n + '-light'); } };
  const shot = {};
  const shown = (sel) => p.locator(sel).first().isVisible().catch(() => false);

  // Card 1: Mates ⋮. A tour card has Back (off on the first card) and Pause, and no Next.
  await at(1);
  assert.ok(await p.locator('#sc-band.on').count(), 'card 1 is on Mates');
  assert.equal(await p.locator('#oot-guide .gd-go').count(), 0, 'no Next button');
  assert.ok(!(await p.locator('#oot-guide .gd-back').isDisabled()), 'Back goes to the opening card');
  // Every card's voice is fetched as the tour opens, so no card waits on the network (the silent card, Dec 14).
  for (let k = 0; k < 40 && new Set(voice.filter((h) => h.startsWith(ID + '/'))).size < S.length; k++) await p.waitForTimeout(250);
  assert.equal(new Set(voice.filter((h) => h.startsWith(ID + '/'))).size, S.length, 'every card\'s voice is asked for on card 1: ' + voice.join(' '));
  // Pause holds the card past its reading time; Resume carries on.
  await p.click('#oot-guide .gd-pause');
  assert.equal((await p.innerText('#oot-guide .gd-pause')).trim(), '▶ Resume');
  if (SHOTS) { await p.screenshot({ path: path.join(SHOTS, ID + '-1-paused.png') }); await lightShot(p, SHOTS, ID + '-1-paused-light'); }
  await p.waitForTimeout(9000);
  assert.equal(await p.getAttribute('#oot-guide', 'data-step'), '1', 'paused: still on card 1 after 9 s');
  await p.click('#oot-guide .gd-pause');
  assert.equal((await p.innerText('#oot-guide .gd-pause')).trim(), '❚❚ Pause');

  // Card 2: the tour opens Mates ⋮ and rings Invite a musician.
  await at(2);
  assert.ok(await shown('#band-roster-action-backdrop .rm-invite'), 'the Mates menu is open on Invite a musician');
  // Card 3: the invitation sheet, on Create invitation link (not tapped: nothing is created).
  await at(3);
  assert.ok(await shown('#oot-invite .inv-create'), 'the invitation sheet is open');
  assert.equal(await p.locator('#band-roster-action-backdrop').count(), 0, 'the menu closed behind it');
  // Back: card 2 again, the sheet closed and the menu open; then the tour carries on by itself.
  await p.click('#oot-guide .gd-back');
  delete seen[2]; delete seen[3];
  await at(2);
  assert.equal(await p.locator('#oot-invite').count(), 0, 'Back closed the invitation sheet');
  assert.ok(await shown('#band-roster-action-backdrop .rm-invite'), 'Back reopened the menu');
  await at(3);
  // Card 4: Songs ⋮; card 5: the Songs menu on Add new song.
  await at(4);
  assert.equal(await p.locator('#oot-invite').count(), 0, 'the invitation sheet closed when the tour moved on');
  assert.ok(await p.locator('#sc-songs.on').count());
  await at(5);
  assert.ok(await shown('.songs-options-sheet .ss-add'), 'the Songs menu is open on Add new song');
  // Card 6: today's date on Calendar; card 7: Home, the end.
  await at(6);
  assert.equal(await p.locator('.songs-options-sheet').count(), 0, 'the Songs menu closed');
  assert.ok(await p.locator('#sc-cal.on').count());
  await at(7);
  assert.ok(await p.locator('#sc-home.on').count());
  assert.equal((await p.innerText('#sc-home .hero-tagline')).trim(), 'Harbor Street Band');
  assert.equal(await p.locator('#oot-guide .gd-pause').count(), 0, 'the last card has Finish, not Pause');
  assert.ok(!(await p.locator('#oot-guide .gd-back').isDisabled()), 'Back works on the last card');
  // Each card stays up for its line plus the reading time (at least 3.5 s), never a rush.
  const shownAt = await p.evaluate(() => window.__gdShown);   // read-only probe (named above)
  for (const [n, m] of [[3, 4], [4, 5], [5, 6], [6, 7]]) assert.ok(shownAt[m] - shownAt[n] >= 3400, 'card ' + n + ' stayed ' + (shownAt[m] - shownAt[n]) + ' ms');
  assert.ok(Date.now() - t0 < 180000);
  await finish(p);
  assert.equal(await p.locator('#oot-invite, #band-roster-action-backdrop, .songs-options-sheet').count(), 0, 'nothing left open');
  assertVoice(voice, ID, S.length);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await pat.ctx.close();
});
