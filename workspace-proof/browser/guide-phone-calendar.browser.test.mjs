// Browser story GD-CAL ("Show me": Put a gig or rehearsal in your phone's native calendar). Pat leads Harbor Street Band and books a gig;
// Sam plays in it. Sam opens Home ⋮ → Help & tutorials → Rehearsals → "Put a gig or rehearsal in your phone's native calendar" (no video
// yet: the row runs the walkthrough). The gig's date on the Month calendar → the gig's name → ⋮ → Download calendar
// file; it ends on the gig (Finish), and the file Sam's phone gets is the gig's calendar entry.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the band and Sam's account are made through the app's own sign-up in the emulator; the invitation link is handed
//     from Pat's phone to Sam's by the test (a person would text it); Pat books the gig through the Calendar's screens;
//   - if the date falls in next month, the Calendar's month is changed with a mouse drag (a swipe on a phone);
//   - the downloaded file is read from the browser's download (a phone hands it to its calendar app);
//   - the ring's and card's positions are read in the page (page.evaluate, read only);
//   - the voice clips are counted from the browser's requests (the test can't listen).
// OOT_GD_SHOTS=<dir> saves every step at 390×844 into <dir>/phone-calendar/, and step 3 in light mode.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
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
const DIR = SHOTS ? path.join(SHOTS, 'phone-calendar') : '';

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

test('GD-CAL Show me: Sam puts Pat\'s gig in his phone\'s calendar, tap by tap, ending on the gig', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('GDCAL-pat', [], null, CTX); const p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  const link = await J.inviteLink(p);
  const sam = await J.phone('GDCAL-sam', [], null, CTX); const sp = sam.page;
  const voice = voiceLog(sp);
  await J.join(sam, link, 'Sam Rivers', 'sam@example.test', 'Harbor Street Band');
  const when = dayAhead(9);
  await J.addGig(p, { months: when.months, day: when.day, name: 'Pier Street Social', venue: 'Pier Street Hall', loadin: '6:00 PM', settime: '8:00 PM' });
  const S = texts('phone-calendar');
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForFunction(() => /Pier Street Social/.test(document.getElementById('sc-home').innerText), null, { timeout: 20000 });

  await openGuide(J, sp, 'reh', 'phone-calendar', DIR);
  assert.match((await sp.innerText('#oot-guide .gd-step')).trim().toUpperCase(), /^GIG IN YOUR NATIVE CALENDAR · STEP 1 OF 5$/);
  await onStep(sp, 1, S[0], '#cgrid-wrap', DIR);
  if (when.months) await J.toMonth(sp, when.months);   // a swipe inside the ring
  await sp.click(`#cgrid-wrap .dc.has-gig[onclick="oDy(${when.day})"]`);
  await onStep(sp, 2, S[1], '#cal-drawer .cal-ev-gig .cal-event-title', DIR);
  assert.match(await sp.innerText('#cal-drawer .cal-ev-gig .cal-event-title'), /Pier Street Social/);
  await sp.click('#cal-drawer .cal-ev-gig .cal-event-title');
  await onStep(sp, 3, S[2], '#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab', DIR);
  await lightShot(sp, DIR, '3-light');
  await sp.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  await onStep(sp, 4, S[3], '#detail-action-sheet .dt-ics', DIR);
  assert.match(await sp.innerText('#detail-action-sheet .dt-ics .songs-sheet-btn-label'), /^Download calendar file$/, 'the card names the button on screen');
  await cardNotRed(sp);
  const [dl] = await Promise.all([sp.waitForEvent('download'), sp.click('#detail-action-sheet .dt-ics')]);
  await waitForToast(sp, (t) => t.text === 'Calendar file downloaded. Open it to add this gig.');
  await onStep(sp, 5, S[4], '#gig-detail-modal.on .r366-gig-title', DIR);
  await finish(sp);
  const ics = fs.readFileSync(await dl.path(), 'utf8');
  assert.match(ics, /SUMMARY:Pier Street Social/);
  assert.match(ics, new RegExp('DTSTART[^:]*:' + when.ymd.replace(/-/g, '') + 'T180000'), 'at load-in on the gig\'s date');
  assert.deepEqual([...new Set(voice)], [1, 2, 3, 4, 5].map((n) => 'phone-calendar/' + n), voice.join(' '));
});
