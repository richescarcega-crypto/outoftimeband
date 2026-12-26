// Browser story GD-VOTE ("Show me": Find a rehearsal date everyone can make — the musician's part, voting). Pat leads
// Harbor Street Band and proposes a rehearsal on two dates; Sam plays in it. Every musician votes on every proposal
// (the leader proposes and confirms once, and the video shows that), so the walkthrough is the vote. Sam opens Home ⋮
// → Help & tutorials → Rehearsals → Show me beside "Find a rehearsal date everyone can make". Calendar ⋮ → Rehearsal
// proposals → Vote → an answer for each date (the ring moves to the next date without one) → Save vote; it ends on
// Sam's vote on the proposal (Finish). Pat's phone then shows everyone has responded, with Sam's answers.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the band and Sam's account are made through the app's own sign-up in the emulator; the invitation link is handed
//     from Pat's phone to Sam's by the test (a person would text it); Pat proposes through Calendar ⋮;
//   - the proposal's dates and times are filled in directly (a phone opens its own date and time pickers);
//   - the ring's and card's positions are read in the page (page.evaluate, read only);
//   - the voice clips are counted from the browser's requests (the test can't listen).
// OOT_GD_SHOTS=<dir> saves every step at 390×844 into <dir>/propose-rehearsal/, and step 4 in light mode.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { CTX, SHOTS, texts, voiceLog, openGuide, onStep, lightShot, isRed, cardNotRed, finish, dayAhead, dateCell } from './guide-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const DIR = SHOTS ? path.join(SHOTS, 'propose-rehearsal') : '';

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

test('GD-VOTE Show me: Sam votes on Pat\'s rehearsal dates, tap by tap, ending on his vote; Pat sees it', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('GDVOTE-pat', [], null, CTX); const p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  const link = await J.inviteLink(p);
  const sam = await J.phone('GDVOTE-sam', [], null, CTX); const sp = sam.page;
  const voice = voiceLog(sp);
  await J.join(sam, link, 'Sam Rivers', 'sam@example.test', 'Harbor Street Band');
  // Pat: Calendar ⋮ → Rehearsal proposals → + New proposal → two dates → Post proposal.
  const d1 = dayAhead(4), d2 = dayAhead(6);
  await J.openTab(p, 'cal', '#cal-viewbar .cal-more');
  await p.click('#cal-viewbar .cal-more');
  await p.click('#cal-more-menu [data-k="proposals"]'); await p.click('#proposals-list .r828-proposal-add-btn');   // CAL-MENU-ONE-ROW: + New proposal tops the list
  await p.waitForSelector('#reh-sheet .reh-field-title');
  await p.fill('#reh-sheet .reh-field-title', 'Run-through');
  const rows = p.locator('#reh-sheet .reh-date-row');
  for (const [i, d] of [[0, d1], [1, d2]]) {
    if (i) { await p.click('#reh-sheet .reh-add-date'); await rows.nth(1).waitFor(); }
    await rows.nth(i).locator('.reh-date').fill(d.ymd);
    await rows.nth(i).locator('.reh-startTime').fill('19:00');
    await rows.nth(i).locator('.reh-endTime').fill('21:00');
  }
  await p.click('#reh-sheet .reh-save-proposal');
  await waitForToast(p, (t) => t.text === 'Proposal posted');
  const S = texts('propose-rehearsal');
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForSelector('#home-rehvote[data-mode="owe"]', { state: 'visible', timeout: 20000 });   // Home asks for Sam's vote (REH-VOTE-HOME-CARD: the blue card, not the old cue)

  await openGuide(J, sp, 'cal', 'propose-rehearsal', DIR);
  assert.match((await sp.innerText('#oot-guide .gd-step')).trim().toUpperCase(), /^VOTE ON REHEARSAL DATES · STEP 1 OF 6$/);
  await onStep(sp, 1, S[0], '#cal-viewbar .cal-more', DIR);
  await sp.click('#cal-viewbar .cal-more');
  await onStep(sp, 2, S[1], '#cal-more-menu [data-k="proposals"]', DIR);
  await sp.click('#cal-more-menu [data-k="proposals"]');
  const VOTE = '#proposals-list .reh-card[data-needs-vote="1"] [data-reh-action="vote"]';
  await onStep(sp, 3, S[2], VOTE, DIR);
  assert.match((await sp.innerText(VOTE)).trim(), /Vote$/, 'the card names the button on screen');
  await sp.click(VOTE);
  const id = await sp.getAttribute('#reh-sheet', 'data-proposal-id');
  const opt = await sp.$$eval('#reh-sheet .reh-vote-row', (r) => r.map((x) => x.getAttribute('data-option-id')));
  assert.equal(opt.length, 2);
  await onStep(sp, 4, S[3], `#reh-sheet .reh-vote-row[data-option-id="${opt[0]}"]`, DIR);
  await lightShot(sp, DIR, '4-light');
  await sp.click(`#reh-sheet .reh-vote-row[data-option-id="${opt[0]}"] .reh-answer[data-answer="no"]`);
  // Same step: the ring moves on to the date without an answer.
  await onStep(sp, 4, S[3], `#reh-sheet .reh-vote-row[data-option-id="${opt[1]}"]`, DIR && path.join(DIR, 'second-date'));
  await sp.click(`#reh-sheet .reh-vote-row[data-option-id="${opt[1]}"] .reh-answer[data-answer="yes"]`);
  // VOTE-PICK-HIDDEN (fixed Dec 12): the answer you picked is filled in its colour; the others stay outlined.
  const fills = await sp.$$eval(`#reh-sheet .reh-vote-row[data-option-id="${opt[1]}"] .reh-answer`, (bs) => bs.map((b) => [b.getAttribute('data-answer'), getComputedStyle(b).backgroundColor]));   // read-only probe
  for (const [ans, bg] of fills) assert.equal(bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent', ans !== 'yes', 'only the picked answer is filled: ' + JSON.stringify(fills));
  await onStep(sp, 5, S[4], '#reh-sheet .reh-save-vote', DIR);
  assert.equal((await sp.innerText('#reh-sheet .reh-save-vote')).trim(), 'Save vote');
  assert.equal(await isRed(sp, '#reh-sheet .reh-save-vote'), false, 'Save vote is not red');
  await cardNotRed(sp);
  await sp.click('#reh-sheet .reh-save-vote');
  const MINE = `#proposals-list .reh-card[data-proposal-id="${id}"] .reh-mine`;
  await onStep(sp, 6, S[5], MINE, DIR);
  assert.match(await sp.innerText(MINE), /^Your response: .+ Can't · .+ Yes$/, 'it ends on Sam\'s vote');
  await finish(sp);
  assert.deepEqual([...new Set(voice)], [1, 2, 3, 4, 5, 6].map((n) => 'propose-rehearsal/' + n), voice.join(' '));

  // REQUEST 231: Show me again with nothing left to vote on: step 3 says so and ends (it used to stop and wait).
  await openGuide(J, sp, 'cal', 'propose-rehearsal');
  await onStep(sp, 1, S[0], '#cal-viewbar .cal-more');
  await sp.click('#cal-viewbar .cal-more');
  await onStep(sp, 2, S[1], '#cal-more-menu [data-k="proposals"]');
  await sp.click('#cal-more-menu [data-k="proposals"]');
  const NONE = 'No rehearsal proposal is waiting for your vote right now. When one is, it shows here and on Home.';
  await sp.waitForFunction((t) => document.querySelector('#oot-guide .gd-text')?.textContent.trim() === t, NONE, { timeout: 15000 });
  await finish(sp);

  // What Pat's phone shows.
  await J.openTab(p, 'cal', '#cal-viewbar .cal-more');
  await J.closeOverlays(p);
  if (!(await p.locator('#proposals-list .reh-card').isVisible().catch(() => false))) { await p.click('#cal-viewbar .cal-more'); await p.click('#cal-more-menu [data-k="proposals"]'); }
  await p.waitForFunction(() => /2 of 2 responded/.test((document.getElementById('proposals-list') || {}).innerText || ''), null, { timeout: 20000 });
  if (DIR) await p.screenshot({ path: path.join(DIR, 'pat-proposals.png') });
});
