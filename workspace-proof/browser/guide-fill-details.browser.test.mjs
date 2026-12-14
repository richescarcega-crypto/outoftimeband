// Browser story GD-FILL ("Show me" Fill in missing details): Pat starts Harbor Street Band, invites Sam, and pastes four
// songs with Songs ⋮ → Import or paste songs (with "Also find a YouTube recording for each"). Help → Songs & setlists → the
// "Fill in missing details & fix capitals" row (a walkthrough, no video): Songs ⋮ → Find missing details → Check →
// the results, checked → Fill details → Done → it ends on the songs with their lengths. Sam's Songs show the total.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the account and band are made through the app's own sign-up in the emulator; the invitation link is handed from
//     Pat's phone to Sam's by the test (a person would text it);
//   - MusicBrainz, GetSongBPM and YouTube are answered by the test (tutorial-songfakes.mjs stand-ins, context.route)
//     with fictional songs, and their keys are injected (addInitScript); nothing leaves the machine;
//   - the song list is typed into Import or paste songs by the test (a person pastes it), before the lesson;
//   - the voice clips are counted from the browser's requests; page.evaluate only reads positions and colours.
// OOT_GD_SHOTS=<dir> saves every step at 390×844 into <dir>/fill-details/.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, toasts } from './app-page.mjs';
import { journeys } from './journeys.mjs';
const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();
import { SONGS, songStandIns } from './tutorial-songfakes.mjs';
import { CTX, guideSteps, openShowMe, onStep, shot, goControls, cardNotRed, listenVoice } from './guide-walk.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Street Band';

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

test('GD-FILL Show me: Pat fills the songs\' missing lengths, BPM and lyrics pages step by step, ending on the songs; Sam sees the lengths', { timeout: 360000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('GDF-pat', [], null, CTX), p = pat.page;
  await songStandIns(pat.ctx);   // SHORTCUT: the lookups answered by the test
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const voice = listenVoice(p);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const link = await J.inviteLink(p);
  const sam = await J.phone('GDF-sam', [], null, CTX), sp = sam.page;
  await J.join(sam, link, 'Sam Rivers', 'sam@example.test', BAND);
  await J.openTab(p, 'songs', '#songs-menu-btn');
  await p.click('#songs-menu-btn');
  await p.locator('#songs-action-sheet .songs-sheet-btn', { hasText: 'Import or paste songs' }).first().click();
  await p.fill('#import-songs-textarea', SONGS.map((s) => s.title + ' - ' + s.artist).join('\n'));
  await p.click('#import-songs-preview-btn');
  await p.check('#import-songs-lookup');
  await p.click('#import-songs-commit-btn');
  await waitForToast(p, (t) => t.text === 'Found recordings for 4 songs. Check them in Song details.', 30000);
  assert.match(flat(await p.innerText('#sc-songs')), /4 songs · lengths needed/);

  const G = guideSteps('fill-details'), S = G.steps.map((x) => x.text);
  assert.ok(await openShowMe(J, p, 'songs', 'fill-details'), 'Help has the walkthrough row for Fill in missing details');
  assert.equal((await p.innerText('#oot-guide .gd-step')).trim().toUpperCase(), 'FILL IN MISSING DETAILS · STEP 1 OF 8');
  await onStep(p, 'fill-details', 1, S[0]);
  assert.ok(await p.locator('#sc-songs.on').count(), 'it went to Songs, as a person would');
  await p.click('#songs-menu-btn');
  await onStep(p, 'fill-details', 2, S[1]);
  await p.click('#songs-action-sheet .ss-findmissing');
  await onStep(p, 'fill-details', 3, S[2], { light: true });
  assert.equal((await p.innerText('#oot-bulk .bk-go')).trim(), 'Check 4 songs');
  const reds = await goControls(p, 'GD-FILL', ['#oot-bulk .bk-go']);
  await p.click('#oot-bulk .bk-go');
  // Step 4 (Each song is being looked up) shows while the lookups run; the stand-ins answer fast, so it may pass by.
  await p.waitForFunction(() => +document.getElementById('oot-guide').getAttribute('data-step') >= 4, null, { timeout: 15000 });
  await onStep(p, 'fill-details', 5, S[4]);
  assert.match((await p.innerText('#oot-bulk .bk-prog')).trim(), /^Checked 4 of 4 songs\. 12 details selected in 4 songs\.$/);
  await p.click('#oot-guide .gd-go');   // Next
  await onStep(p, 'fill-details', 6, S[5]);
  reds.push(...await goControls(p, 'GD-FILL', ['#oot-bulk .bk-fill']));
  await p.click('#oot-bulk .bk-fill');
  // FILL-STALE: the sheet's first words are already the final answer (it used to say "3 songs still need something"
  // for about a second, then flip).
  await p.waitForSelector('#oot-still .sm-head');
  assert.equal(flat(await p.innerText('#oot-still .sm-head')), 'Filled 12 details in 4 songs · every song has its details.', 'Still missing is right the moment it opens');
  // FILL-TOAST (Dec 13): no toast repeats the headline on top of it.
  await p.waitForTimeout(800);
  assert.deepEqual((await toasts(p)).filter((t) => /^Filled \d+ details? in \d+ songs?/.test(t.text)), [], 'no "Filled" toast over the Still missing headline');
  assert.equal(await p.locator('#app-toast').filter({ hasText: /^Filled \d+ details? in \d+ songs?/ }).isVisible(), false, 'the headline is not covered');
  await onStep(p, 'fill-details', 7, S[6]);
  reds.push(...await goControls(p, 'GD-FILL', ['#oot-still .sm-ok']));
  await p.click('#oot-still .sm-ok');
  await onStep(p, 'fill-details', 8, S[7]);
  await p.waitForFunction(() => /4 songs · 14:20/.test(document.getElementById('sc-songs').innerText), null, { timeout: 15000 });
  await cardNotRed(p);
  await p.click('#oot-guide .gd-go');
  await p.waitForSelector('#oot-guide', { state: 'detached' });
  const heard = [...new Set(voice)];
  for (const n of [1, 2, 3, 5, 6, 7, 8]) assert.ok(heard.includes('fill-details/' + n), 'voice ' + n + ': ' + heard.join(' '));

  // Sam's own phone: the songs with their lengths.
  await J.openTab(sp, 'songs', '#song-search');
  await sp.waitForFunction(() => /4 songs · 14:20/.test(document.getElementById('sc-songs').innerText), null, { timeout: 20000 });
  await shot(sp, 'fill-details', 'sam-sees-it');
  assert.deepEqual(reds, [], 'Check, Fill and Done are not red');
});
