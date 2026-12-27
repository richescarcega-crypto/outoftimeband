// Browser story GD-GIG ("Show me": Book a gig). Pat leads Harbor Street Band; Sam plays in it. Pat opens Home ⋮ →
// Help & tutorials → Gigs → Show me beside "Book or change a gig". The walkthrough rings one control at a time:
// a date on the Month calendar → Gig → the gig's name → the venue → load-in (optional, Next) → Add gig, and ends on
// the gig on the calendar (Finish). Sam's phone then shows the gig on Home. Only owners and admins book gigs (the
// date chooser has no Gig for a musician), so this walkthrough is for leaders.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the band and Sam's account are made through the app's own sign-up in the emulator; the invitation link is handed
//     from Pat's phone to Sam's by the test (a person would text it);
//   - if the date falls in next month, the Calendar's month is changed with a mouse drag (a swipe on a phone);
//   - the ring's and card's positions and the button colours are read in the page (page.evaluate, read only);
//   - the voice clips are counted from the browser's requests (the test can't listen).
// OOT_GD_SHOTS=<dir> saves every step at 390×844 into <dir>/book-gig/, and step 1 in light mode.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { CTX, SHOTS, texts, voiceLog, openGuide, onStep, lightShot, isRed, cardNotRed, finish, dayAhead, dateCell } from './guide-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const DIR = SHOTS ? path.join(SHOTS, 'book-gig') : '';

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

test('GD-GIG Show me: Book a gig, tap by tap on Pat\'s phone, ending on the gig on the calendar; Sam sees it', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('GDGIG-pat', [], null, CTX); const p = pat.page;
  const voice = voiceLog(p);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  const link = await J.inviteLink(p);
  const sam = await J.phone('GDGIG-sam', [], null, CTX);
  await J.join(sam, link, 'Sam Rivers', 'sam@example.test', 'Harbor Street Band');
  const S = texts('book-gig');
  assert.equal(G_role(), 'leader');
  const when = dayAhead(9);

  await openGuide(J, p, 'gigs', 'book-gig', DIR);
  assert.match((await p.innerText('#oot-guide .gd-step')).trim().toUpperCase(), /^BOOK A GIG · STEP 1 OF 7$/);
  await onStep(p, 1, S[0], '#cgrid-wrap', DIR);
  assert.ok(await p.locator('#sc-cal.on').count(), 'it went to Calendar, as a person would');
  await lightShot(p, DIR, '1-light');
  if (when.months) await J.toMonth(p, when.months);
  await dateCell(p, when.day).click();
  await onStep(p, 2, S[1], '#evm button[data-type="gig"]', DIR);
  await p.click('#evm button[data-type="gig"]');
  await onStep(p, 3, S[2], '#gd-name', DIR);
  await p.fill('#gd-name', 'Pier Street Social');   // then a pause: the step moves on 2 s after the typing stops
  await onStep(p, 4, S[3], '#gd-venue', DIR);
  await p.fill('#gd-venue', 'Pier Street Hall');
  await onStep(p, 5, S[4], '#gd-loadin', DIR);
  await p.fill('#gd-loadin', '6:00'); await p.locator('#gd-loadin').blur();
  await p.click('#oot-guide .gd-go');   // Next (optional step)
  await onStep(p, 6, S[5], '#gig-detail-modal.on #gd-body button.sb', DIR);
  assert.equal((await p.innerText('#gig-detail-modal.on #gd-body button.sb')).trim(), 'Add gig', 'the card names the button on screen');
  assert.equal(await isRed(p, '#gig-detail-modal.on #gd-body button.sb'), false, 'Add gig is not red');
  await cardNotRed(p);
  await p.click('#gig-detail-modal.on #gd-body button.sb');
  const cell = `#sc-cal .dc.has-gig[onclick="oDy(${when.day})"]`;
  await onStep(p, 7, S[6], cell, DIR);
  await finish(p);
  assert.deepEqual([...new Set(voice)], [1, 2, 3, 4, 5, 6, 7].map((n) => 'book-gig/' + n), voice.join(' '));

  // REQUEST 232: Show me again, tapping the date that now has the gig: the day's details open, and the card rings
  // + Add event there and says why; tapping it carries on to Tap Gig.
  await openGuide(J, p, 'gigs', 'book-gig');
  await onStep(p, 1, S[0], '#cgrid-wrap');
  await dateCell(p, when.day).click();
  const ALT = 'That date already has something on it. To add a gig there too, tap + Add event. Or tap the X and pick an empty date.';
  await p.waitForFunction((t) => document.querySelector('#oot-guide .gd-text')?.textContent.trim() === t, ALT, { timeout: 15000 });
  const onAdd = await p.evaluate(() => {   // read-only probe: the ring sits on + Add event
    const r = document.querySelector('#oot-guide .gd-ring').getBoundingClientRect(), b = document.querySelector('#cal-drawer .cal-drawer-add-head').getBoundingClientRect();
    return r.left <= b.left + 2 && r.right >= b.right - 2 && r.top <= b.top + 2 && r.bottom >= b.bottom - 2;
  });
  assert.ok(onAdd, 'the ring is on + Add event');
  await p.click('#cal-drawer .cal-drawer-add-head');
  await onStep(p, 2, S[1], '#evm button[data-type="gig"]');
  await p.click('#oot-guide .gd-x');
  await p.waitForSelector('#oot-guide', { state: 'detached' });

  // What Sam's phone shows. Sam, a musician here, has the video AND Show me (HELP-LEADER-TASK, Dec 22: nobody is
  // locked out). Show me says plainly that booking is a step for the band's owner or admins, and offers the video.
  await J.openTab(sam.page, 'home', '#home-menu-btn');
  await sam.page.click('#home-menu-btn');
  await sam.page.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await sam.page.waitForSelector('#oot-help .hlp-overview');
  if ((await sam.page.getAttribute('#hlp-t-gigs', 'aria-expanded')) !== 'true') await sam.page.click('#hlp-t-gigs');
  assert.equal(await sam.page.locator('#hlp-p-gigs [data-l="book-gig"]').count(), 1, 'the video is there');
  assert.equal(await sam.page.locator('#hlp-p-gigs [data-g="book-gig"]').count(), 1, 'Show me is there for a musician too');
  assert.match(await sam.page.locator('#hlp-p-gigs .hlp-item[data-id="book-gig"]').innerText(), /Bandleader/);
  await sam.page.click('#hlp-p-gigs [data-g="book-gig"]');
  const gate = sam.page.locator('#oot-help .hlp-gate');
  await gate.waitFor();
  assert.match(await gate.innerText(), /owner or admins do[\s\S]*you play as a musician/);
  assert.equal(await sam.page.locator('#oot-guide').count(), 0, 'no walkthrough that would stop at a step Sam lacks');
  await gate.locator('.hlp-gate-watch').click();
  await sam.page.waitForSelector('#oot-help video');
  await sam.page.click('#oot-help .hlp-close').catch(() => {});
  if (await sam.page.locator('#oot-help').count()) await sam.page.click('#oot-help .hlp-close');
  // No greyed-out row for a musician: the leader quick start opens (and explains) like any other lesson.
  // Home ⋮, or the one already back after Help's × (CLOSE-BACK-ALL: closing a screen with its × brings back the ⋮ it was opened from, at once since MENU-RETURN-FLASH).
  if (!(await sam.page.locator('#home-menu-popup').count())) await sam.page.click('#home-menu-btn');
  await sam.page.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await sam.page.waitForSelector('#oot-help .hlp-overview');
  for (const t of await sam.page.$$('#oot-help .hlp-tbtn[aria-expanded="false"]')) await t.click();
  assert.equal(await sam.page.locator('#oot-help .hlp-item[data-g="quick-start"]:not([disabled])').count(), 1, 'quick start is open to a musician');
  assert.equal(await sam.page.locator('#oot-help .hlp-legend').count(), 0, 'START-HERE (Dec 25): no "Every lesson is open to everyone" line; the Bandleader tag speaks for itself');
  if (DIR) { await sam.page.locator('#oot-help .hlp-item[data-g="quick-start"]').scrollIntoViewIfNeeded(); await sam.page.screenshot({ path: path.join(DIR, 'sam-help-dark.png') });
    await sam.page.evaluate(() => document.body.classList.add('light')); await sam.page.screenshot({ path: path.join(DIR, 'sam-help-light.png') }); await sam.page.evaluate(() => document.body.classList.remove('light'));
    await sam.page.click('#oot-help .hlp-item[data-g="quick-start"]'); await sam.page.locator('#oot-help .hlp-gate').waitFor(); await sam.page.screenshot({ path: path.join(DIR, 'sam-gate-dark.png') });
    await sam.page.evaluate(() => document.body.classList.add('light')); await sam.page.screenshot({ path: path.join(DIR, 'sam-gate-light.png') }); await sam.page.evaluate(() => document.body.classList.remove('light')); }
  await sam.page.click('#oot-help .hlp-close');
  const sp = sam.page;
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForFunction(() => /Pier Street Social/.test(document.getElementById('sc-home').innerText), null, { timeout: 20000 });
  if (DIR) await sp.screenshot({ path: path.join(DIR, 'sam-home.png') });
});
function G_role() { return globalThis.window.OOT_GUIDE.GUIDES['book-gig'].role; }
