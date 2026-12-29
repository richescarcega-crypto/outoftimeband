// Browser story GD-UNAV ("Show me": Mark a date you can't make). Pat leads Harbor Street Band; Sam plays in it. Sam's
// Calendar is on the Agenda list (it remembers), so the walkthrough first rings Month, then the month grid. Sam opens
// Home ⋮ → Help & tutorials → Rehearsals → "Mark the dates you can't make" (no video yet: the row runs the walkthrough).
// A date → Unavailable → Until date (optional, Next) → From/Until times (optional, Next) → note (optional, Next) → Mark
// unavailable; it ends on the marked date on the calendar (Finish). Pat's Calendar then shows Sam's entry on that date.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the band and Sam's account are made through the app's own sign-up in the emulator; the invitation link is handed
//     from Pat's phone to Sam's by the test (a person would text it);
//   - if the date falls in next month, the Calendar's month is changed with a mouse drag (a swipe on a phone);
//   - the ring's and card's positions and the button colours are read in the page (page.evaluate, read only);
//   - the voice clips are counted from the browser's requests (the test can't listen).
// UNAV-SAVE-RED (fixed Dec 12): "Mark unavailable" was a red button; it is the app's gold go-ahead now, and this checks it.
// OOT_GD_SHOTS=<dir> saves every step at 390×844 into <dir>/unavailable/, and step 2 in light mode.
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
const DIR = SHOTS ? path.join(SHOTS, 'unavailable') : '';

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

test('GD-UNAV Show me: Sam marks a date he can\'t make, tap by tap, ending on the marked date; Pat sees it', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('GDUNAV-pat', [], null, CTX); const p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  const link = await J.inviteLink(p);
  const sam = await J.phone('GDUNAV-sam', [], null, CTX); const sp = sam.page;
  const voice = voiceLog(sp);
  await J.join(sam, link, 'Sam Rivers', 'sam@example.test', 'Harbor Street Band');
  const S = texts('unavailable');
  const when = dayAhead(12);
  // Sam had left the Calendar on the Agenda list.
  await J.openTab(sp, 'cal', '#cal-viewseg');
  await sp.click('#cal-viewseg button[data-v="agenda"]');
  await sp.waitForSelector('#sc-cal.cal-agenda-on');

  await openGuide(J, sp, 'start', 'unavailable', DIR);   // START-HERE (Dec 25): under Your first steps, not Calendar
  assert.match((await sp.innerText('#oot-guide .gd-step')).trim().toUpperCase(), /^MARK A DATE YOU CAN’T MAKE · STEP 1 OF 7$/);
  // On the Agenda list the ring is on Month; once Month shows, on the grid (same step, same words).
  await onStep(sp, 1, S[0], '#cal-viewseg button[data-v="month"]', DIR && path.join(DIR, 'agenda'));
  await sp.click('#cal-viewseg button[data-v="month"]');
  await onStep(sp, 1, S[0], '#cgrid-wrap', DIR);
  if (when.months) await J.toMonth(sp, when.months);
  await dateCell(sp, when.day).click();
  await onStep(sp, 2, S[1], '#evm button[data-type="blackout"]', DIR);
  await lightShot(sp, DIR, '2-light');
  assert.equal((await sp.innerText('#evm button[data-type="blackout"] .evt-pick-l')).trim().toLowerCase(), 'blackout', 'the card names the option on screen');
  await sp.click('#evm button[data-type="blackout"]');
  const ED = '#gd-body[data-av-editor] ';
  await onStep(sp, 3, S[2], ED + '.av-end', DIR);
  assert.equal(await sp.inputValue(ED + '.av-start'), when.ymd, 'the date tapped is filled in');
  await sp.click('#oot-guide .gd-go');   // Next: one day only
  await onStep(sp, 4, S[3], ED + 'div:has(> div > .av-startTime)', DIR);
  await sp.fill(ED + '.av-startTime', '18:00');
  await sp.fill(ED + '.av-endTime', '23:00');
  await sp.click('#oot-guide .gd-go');
  await onStep(sp, 5, S[4], ED + '.av-note', DIR);
  await sp.fill(ED + '.av-note', 'Work trip');
  await sp.click('#oot-guide .gd-go');
  await onStep(sp, 6, S[5], ED + '.av-save', DIR);
  assert.equal((await sp.innerText(ED + '.av-save')).trim(), 'Mark unavailable', 'the card names the button on screen');
  assert.equal(await isRed(sp, ED + '.av-save'), false, 'UNAV-SAVE-RED: Mark unavailable is the gold go-ahead, not red');
  await cardNotRed(sp);
  await sp.click(ED + '.av-save');
  await waitForToast(sp, (t) => t.text === 'Saved — you\'re marked unavailable');
  await onStep(sp, 7, S[6], `#sc-cal .dc.has-blackout[onclick="oDy(${when.day})"]`, DIR);
  await finish(sp);
  assert.deepEqual([...new Set(voice)], [1, 2, 3, 4, 5, 6, 7].map((n) => 'unavailable/' + n), voice.join(' '));

  // What Pat's phone shows: Sam's entry on that date.
  await J.openTab(p, 'cal', '#sc-cal .dc');
  if (when.months) await J.toMonth(p, when.months);
  await p.waitForSelector(`#sc-cal .dc.has-blackout[onclick="oDy(${when.day})"]`, { timeout: 20000 });
  await dateCell(p, when.day).click();
  await p.waitForFunction(() => /Sam Rivers/.test((document.getElementById('cal-drawer') || {}).innerText || ''), null, { timeout: 15000 });
  if (DIR) await p.screenshot({ path: path.join(DIR, 'pat-calendar.png') });
});
