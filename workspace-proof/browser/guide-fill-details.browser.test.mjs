// Browser story GD-FILL ("Show me" Fill in missing details): Pat starts Harbor Street Band, invites Sam, and pastes four
// songs with Songs ⋮ → Import or paste songs; the import finds every detail but Harbor Lights' BPM. Show me: Find missing
// details (1) → the look-up finds nothing new → See what's still missing → Fill in → BPM typed → Save → Done → the songs.
// Then Show me again, with nothing missing: it says so and ends (REQUEST 230). Sam's Songs show the total.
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
import { CTX, guideSteps, openShowMe, onStep, shot, goControls, cardNotRed, listenVoice, guideEnded } from './guide-walk.mjs';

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
  await songStandIns(pat.ctx, { noTempo: ['Harbor Lights'] });   // SHORTCUT: the lookups answered by the test; one tempo isn't found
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
  // IMPORT-DETAILS: the details box is on by default; the import looks every detail up, and Harbor Lights' tempo isn't
  // found (REQUEST 214), so one blank is left, as the Import lesson ends.
  assert.equal(await p.isChecked('#import-songs-lookup'), true);
  await p.click('#import-songs-commit-btn');
  await p.waitForSelector('#oot-bulk .bk-fill:not([disabled])', { timeout: 60000 });
  await p.click('#oot-bulk .bk-fill');
  await p.waitForSelector('#oot-still .sm-close');
  await p.click('#oot-still .sm-close');
  await p.waitForFunction(() => (document.getElementById('songs-find-missing') || {}).textContent === 'Find missing details (1)', null, { timeout: 15000 });

  const G = guideSteps('fill-details'), S = G.steps.map((x) => x.text);
  assert.ok(await openShowMe(J, p, 'songs', 'fill-details'), 'Help has the walkthrough row for Fill in missing details');
  assert.equal((await p.innerText('#oot-guide .gd-step')).trim().toUpperCase(), 'FILL IN MISSING DETAILS · STEP 1 OF 8');
  await onStep(p, 'fill-details', 1, S[0]);
  assert.ok(await p.locator('#sc-songs.on').count(), 'it went to Songs, as a person would');
  const reds = await goControls(p, 'GD-FILL', ['#songs-find-missing']);
  await p.click('#songs-find-missing');
  // Step 2 (looked up online) shows while the look-up runs; the stand-ins answer fast, so it may pass by.
  await onStep(p, 'fill-details', 3, S[2], { light: true });
  await p.waitForSelector('#oot-bulk .bk-still', { timeout: 30000 });
  assert.equal(flat(await p.innerText('#oot-bulk .bk-prog')), 'Checked 1 of 1 song. Nothing selected.');
  await p.click('#oot-guide .gd-go');   // Next
  // Nothing new was found: the card says so and rings See what's still missing (alt).
  await p.waitForFunction(() => document.getElementById('oot-guide').getAttribute('data-step') === '4', null, { timeout: 10000 });
  await p.waitForFunction(() => /^Nothing new was found online\. Tap See what’s still missing\.$/.test(document.querySelector('#oot-guide .gd-text').textContent), null, { timeout: 5000 });
  await p.click('#oot-bulk .bk-still');
  await onStep(p, 'fill-details', 5, S[4]);
  assert.match(flat(await p.innerText('#oot-still .sm-row')), /^Harbor Lights\s*BPM/);
  await p.click('#oot-still .sm-fill');
  await onStep(p, 'fill-details', 6, S[5]);
  await p.fill('#song-info-modal #si-bpm', '96');
  await p.click('#si-save-btn');
  await onStep(p, 'fill-details', 7, S[6]);
  reds.push(...await goControls(p, 'GD-FILL', ['#oot-still .sm-ok']));
  await p.click('#oot-still .sm-ok');
  await onStep(p, 'fill-details', 8, S[7]);
  assert.equal(await p.locator('#songs-find-missing').isVisible(), false, 'the button is gone: nothing is missing');
  await cardNotRed(p);
  // The last card has one way out, Finish; Exit is for leaving part-way (REQUEST 235).
  assert.equal(await p.locator('#oot-guide .gd-x').isVisible(), false, 'no Exit beside Finish');
  await p.click('#oot-guide .gd-go');
  // Finish returns to Help & tutorials, on Home where Help was opened, with the Songs group still open.
  await p.waitForSelector('#oot-guide', { state: 'detached' });
  await p.waitForSelector('#oot-help .hlp-list');
  assert.ok(await p.locator('#sc-home.on').count(), 'back on Home, where Help was opened');
  assert.equal(await p.getAttribute('#hlp-t-songs', 'aria-expanded'), 'true', 'the Songs group is still open');
  assert.ok(await p.locator('#hlp-p-songs [data-g="fill-details"]').isVisible(), 'the walkthrough row is in view');
  await p.click('#oot-help .hlp-close');
  await p.waitForSelector('#oot-help', { state: 'detached' });

  // REQUEST 230 (Rich, Dec 14): with nothing missing, Show me says so and ends, rather than wait on an empty sheet.
  assert.ok(await openShowMe(J, p, 'songs', 'fill-details'));
  await onStep(p, 'fill-details', 1, S[0]);
  const none = G.steps[0].endIf.text;
  await p.waitForFunction((t) => document.querySelector('#oot-guide .gd-text').textContent === t, none, { timeout: 8000 });
  assert.equal(await p.locator('#oot-guide .gd-go').innerText(), 'Finish');
  await shot(p, 'fill-details', 'nothing-missing');
  await p.click('#oot-guide .gd-go');
  await guideEnded(p, { fromHelp: true });

  // ✕ Exit part-way also returns to Help & tutorials.
  assert.ok(await openShowMe(J, p, 'songs', 'fill-details'));
  assert.ok(await p.locator('#oot-guide .gd-x').isVisible(), 'Exit is on every card before the last');
  await p.click('#oot-guide .gd-x');
  await guideEnded(p, { fromHelp: true });
  const heard = [...new Set(voice)];
  for (const n of [1, 3, 5, 6, 7, 8, 'none']) assert.ok(heard.includes('fill-details/' + n), 'voice ' + n + ': ' + heard.join(' '));

  // Sam's own phone: the songs with their lengths.
  await J.openTab(sp, 'songs', '#song-search');
  await sp.waitForFunction(() => /4 songs · 14:20/.test(document.getElementById('sc-songs').innerText), null, { timeout: 20000 });
  await shot(sp, 'fill-details', 'sam-sees-it');
  assert.deepEqual(reds, [], 'Check, Fill and Done are not red');
});
