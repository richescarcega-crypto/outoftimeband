// Browser story TUT-CAL (TUT-RECUT lesson 17, re-made Dec 13 for Rich; header brought up to date Dec 23): "Your band's
// calendar", live in template 2, paced by tutorial-paced.mjs. The id stays phone-calendar so Help links survive. Sam (a
// musician) tours the band app's Calendar: the key (Gig, Rehearsal, Blackout, Custom, Personal, Holiday, Birthday, in
// on-screen order); the gig on Dec 19 found from its date (its setlist, venue, address and load-in); Sam's own personal
// event (Dentist, Dec 17), opened, Harbor Street Band checked and saved so the band sees only that Sam is busy; then the
// Calendar's ⋮ → Share band schedule (who to send it to, the calendar files, the one-time-copy note), closed, and
// "Next: Find a rehearsal date everyone can make."
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after; the logo and band photo are set off camera with setInputFiles (tutorial-paced.mjs);
//   - off camera through the app's own screens: Pat adds four songs, the gig, its setlist (the gig chosen with
//     selectOption), the rehearsal and a blackout date (Calendar → Blackout); Sam adds a personal event (Dentist)
//     through the day's Personal · only me sheet; times are typed with fill();
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - what bandmates see of a personal event shared as busy (a "Sam Okafor · Busy" row in their List view) is said, not
//     shown: only Sam's phone is filmed (Sam's box is checked and saved on camera);
//   - footage only: the gold ring and dim, tap ripples (page.evaluate), badges in the cut; a toast is waited out, never
//     hidden.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK, CTX2, PIER_REH } from './tutorial-kit.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { setlistBand, GIG, SET } from './tutorial-setlistband.mjs';
import { keepCut } from './tutorial-recut.mjs';
import { richRules } from './tutorial-richrules.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('phone-calendar', { v2: true });
const REH = 'Run-through for Pier Street';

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


const EXPLORE = !!process.env.OOT_CAL_EXPLORE;
const dump = async (page, sel, tag) => { if (EXPLORE) console.log('[EXPLORE ' + tag + ']', await page.evaluate((q) => { const el = document.querySelector(q); if (!el) return 'none'; return Array.from(el.querySelectorAll('*')).filter((e) => e.children.length === 0 && e.textContent.trim()).map((e) => (e.id ? '#' + e.id : '') + '.' + String(e.className).trim().replace(/\s+/g, '.') + ' = ' + e.textContent.trim().slice(0, 60)).join('\n'); }, sel)); };

test('TUT-CAL Your band\'s calendar: the key, a gig, a personal event shared as busy, and Share band schedule', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = L.INIT;   // every phone, filmed or not: the kit's clock and the New here? banner dismissed (kit 8a1f457)
  const pat = await J.phone('TUTCAL-pat', [], init, CTX2);   // Pat isn't filmed in this lesson
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTCAL-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  // Off camera: the band, four songs, the gig on Dec 19 and its setlist (tutorial-setlistband.mjs).
  await setlistBand(J, pat, sam, init, { city: 'Harbor City' });   // review r1-B: a real-sounding fictional city, as in the overview
  await J.addRehearsal(p, { months: 0, day: 15, title: REH, loc: 'The Garage', start: '7:00 PM', end: '9:00 PM', ...PIER_REH });   // a focus and notes: never "No focus, songs or notes yet"
  await J.closeOverlays(p);
  // Off camera: Pat can't play on Dec 22 (Calendar → the day → Blackout → Mark unavailable).
  await J.openTab(p, 'cal', '#sc-cal .dc');
  const cellOf = (page, n) => page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + n + '$') }) }).first();
  await cellOf(p, 22).click();
  await p.waitForSelector('#evm.on');
  await p.locator('#evm button[data-type="blackout"]').click();
  const ED = '#gd-body[data-av-editor] ';
  await p.waitForSelector(ED + '.av-note');
  await p.fill(ED + '.av-note', 'Family wedding');
  await p.click(ED + '.av-save');
  await waitForToast(p, (t) => t.text === 'Saved — you\'re marked unavailable');
  await J.closeOverlays(p);
  await pat.ctx.close();
  // Off camera: Sam's own personal event on Dec 17, through the day's Personal · only me sheet.
  await J.openTab(sp, 'cal', '#sc-cal .dc');
  const dayOf = (n) => cellOf(sp, n);
  await dayOf(17).click();
  await sp.waitForSelector('#evm.on');
  await sp.locator('#evm button[data-type="personal"]').click();   // its label reads Personal
  await sp.waitForSelector('#oot-personal .ps-title');
  await sp.fill('#oot-personal .ps-title', 'Dentist');
  await sp.fill('#oot-personal .ps-start', '2:00 PM'); await sp.locator('#oot-personal .ps-start').blur();
  await sp.fill('#oot-personal .ps-end', '3:00 PM'); await sp.locator('#oot-personal .ps-end').blur();
  await sp.click('#oot-personal .ps-save');
  await waitForToast(sp, (t) => /^Saved — only you see it/.test(t.text));
  await J.closeOverlays(sp);
  await sp.waitForSelector('#sc-cal .dc.has-blackout', { timeout: 20000 });   // Pat's date has reached Sam's phone
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForFunction((g) => (document.getElementById('sc-home') || {}).innerText.includes(g), GIG, { timeout: 20000 });
  await artShows(sp);   // rule 7: the filmed Home has its logo and photo
  if (RECORD) await sp.waitForTimeout(8500);   // the toasts have gone

  const g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'hook');
  await P.show(sam, sp.locator('#tb-cal'));   // rule 18: the opening rings the tab the next line taps
  await P.settle(sam);
  R.say(sam, 'cal');
  await P.tap(sam, '#tb-cal', 'Calendar');
  await sp.waitForSelector('#sc-cal .dc');
  if (await sp.locator('#cal-drawer').isVisible()) await J.closeOverlays(sp);
  // The key first: every icon, ringed as it's named (NAMED-RINGS, calsongs review Dec 14: Holiday was named, not rung).
  R.say(sam, 'key');
  await P.quick(sam, sp.locator('#calendar-hero-menu-btn'));
  const item = (re) => sp.locator('#cal-legend-panel .cal-legend-item', { hasText: re }).first();
  await item(/^Gig$/).waitFor({ state: 'visible', timeout: 10000 });
  await dump(sp, '#cal-legend-panel', 'key');
  R.say(sam, 'kgig');
  await RR.along(sam, 'kgig', [[item(/^Gig$/), 'ticket'], [item(/^Rehearsal$/), 'microphone']]);
  R.say(sam, 'kblack');
  await RR.along(sam, 'kblack', [[item(/^Blackout$/), 'Blackout'], [item(/^Custom$/), 'Custom']]);
  R.say(sam, 'kpers');
  await RR.along(sam, 'kpers', [[item(/^Personal$/), 'Personal']]);
  R.say(sam, 'khol');
  await RR.along(sam, 'khol', [[item(/^Holiday$/), 'Holidays'], [item(/^Birthday$/), 'birthdays']]);
  R.say(sam, 'keyclose');
  await P.quick(sam, sp.locator('#cal-key-sheet .songs-sheet-x'));
  await sp.waitForFunction(() => !document.getElementById('cal-legend-panel').classList.contains('cal-legend-open'), null, { timeout: 10000 });
  // Two ways to a gig (request 113): its date, and the Next gig shortcut, each rung as it's named; the date is taken.
  const nextGig = sp.locator('#cal-next-gig-widget');
  assert.match(flat(await nextGig.innerText()), /Dec 19/, 'the shortcut is the Dec 19 gig');
  R.say(sam, 'ways');
  await RR.along(sam, 'ways', [[dayOf(19), 'its date'], [nextGig, 'Next gig shortcut']]);
  R.say(sam, 'date');
  await P.quick(sam, dayOf(19));
  const gigTitle = sp.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: GIG }).first();
  await gigTitle.waitFor({ state: 'visible', timeout: 10000 });
  await dump(sp, '#cal-drawer', 'drawer19');
  R.say(sam, 'name');
  await P.quick(sam, gigTitle);
  await sp.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title');
  const modal = sp.locator('#gig-detail-modal.on');
  const field = (label) => modal.locator('.r366-gig-label', { hasText: new RegExp('^' + label + '$') }).first().locator('xpath=following-sibling::*[1]');
  // A filled gig (PIER): nothing reads "Not set". No field list read out (TUTORIAL-STYLE §1): four parts, each rung.
  // NO DEAD AIR (first take, Dec 14: 3.6 s here): the line and its rings first, what's on screen checked after.
  const part = (label) => modal.locator('#gd-body .r366-gig-label:visible', { hasText: new RegExp('^' + label + '$') }).first().locator('xpath=..');
  const setBox = modal.locator(':text-is("View setlist")').first().locator('xpath=ancestor::*[self::button or self::a][1]');
  R.say(sam, 'isgig');
  await RR.along(sam, 'isgig', [[setBox, 'setlist'], [part('Venue'), 'venue'], [part('Street address'), 'address'], [part('Load-in'), 'load-in']]);
  const GIG_PARTS = ['Date', 'Venue', 'Street address', 'City', 'Load-in', 'Sound check', 'Set time', 'Notes'];
  assert.deepEqual((await modal.locator('#gd-body .r366-gig-label:visible').allTextContents()).map(flat), GIG_PARTS, 'the gig details shown, top to bottom');
  assert.doesNotMatch(flat(await modal.locator('#gd-body').innerText()), /Not set/, 'no "Not set" shows on the filmed gig');
  assert.deepEqual([flat(await field('Venue').innerText()), flat(await field('Street address').innerText()), flat(await field('Load-in').innerText())], ['Pier Street Hall', '200 Pier Road', '5:30 PM']);
  await P.settle(sam);
  R.say(sam, 'close');
  await P.quick(sam, sp.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first());
  await sp.waitForFunction(() => !document.querySelector('#gig-detail-modal.on'), null, { timeout: 10000 });
  R.say(sam, 'dayclose');
  await P.quick(sam, sp.locator('#cal-drawer .cal-drawer-head button.oot-close'));
  await sp.waitForFunction(() => { const d = document.getElementById('cal-drawer'); return !d || getComputedStyle(d).display === 'none'; }, null, { timeout: 10000 });
  // A personal event (Sam's dentist visit): opened, the band checked, Save lights up and is tapped (calsongs review:
  // "check your band here" was rung but never checked, and Save stayed grey).
  assert.ok(await dayOf(17).evaluate((el) => /personal/.test(el.className + el.innerHTML)), 'Dec 17 shows the personal event');
  // REQUEST 222 (Rich, Dec 14): say what the personal calendar is (inside the band calendar, both seen together) and
  // that its details are never shared, before the dentist visit is opened.
  // Take-1 review (Dec 23): the abstract "personal calendar" line (nothing to look at for 9 s) is cut; the two that
  // stay ring what they name.
  R.say(sam, 'persb');
  await RR.along(sam, 'persb', [[dayOf(19), "band's bookings"], [dayOf(17), 'personal plans']]);
  R.say(sam, 'persc');
  await RR.along(sam, 'persc', [[dayOf(17), 'Their details']]);
  R.say(sam, 'pers');
  await P.quick(sam, dayOf(17));
  const persTitle = sp.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: 'Dentist' }).first();
  await persTitle.waitFor({ state: 'visible', timeout: 10000 });
  R.say(sam, 'pers2');
  await P.quick(sam, persTitle);
  const ps = sp.locator('#oot-personal');
  await ps.locator('.ps-title').waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(await ps.locator('.ps-title').inputValue(), 'Dentist');
  const bandBox = ps.locator('label.med-check', { hasText: 'Harbor Street Band' }).first();
  const save = ps.locator('.ps-save');
  await bandBox.scrollIntoViewIfNeeded();
  assert.equal(await bandBox.locator('input.ps-band').isChecked(), false, 'not shared yet');
  assert.equal(await save.isDisabled(), true, 'Save is dimmed until something changes');
  R.say(sam, 'pers3');
  await P.quick(sam, bandBox);
  assert.equal(await bandBox.locator('input.ps-band').isChecked(), true, 'the band is checked');
  await sp.waitForFunction(() => { const b = document.querySelector('#oot-personal .ps-save'); return b && !b.disabled; }, null, { timeout: 5000 });
  R.say(sam, 'psave');
  const savedNote = sp.locator('#app-toast').filter({ hasText: /sees only that you're busy/ });
  R.afterNextTap(() => savedNote.waitFor({ state: 'visible', timeout: 10000 }));
  await P.tap(sam, save, 'Save');
  assert.match(flat(await savedNote.innerText()), /^Saved — only you see it\. Harbor Street Band sees only that you're busy\.$/);
  R.say(sam, 'psaved');
  await RR.along(sam, 'psaved', [[savedNote, 'green note']]);
  await P.settle(sam);
  R.say(sam, 'pdayclose');
  await P.quick(sam, sp.locator('#cal-drawer .cal-drawer-head button.oot-close'));
  await sp.waitForFunction(() => { const d = document.getElementById('cal-drawer'); return !d || getComputedStyle(d).display === 'none'; }, null, { timeout: 10000 });
  // The export (calsongs review, Dec 14): the Calendar ⋮ is opened and seen whole while one line says it once, nothing
  // listed or ringed (HARD RULE 1); Share band schedule tapped, its sheet shown, and the one-time-copy note rung while it's said.
  const more = sp.locator('#cal-viewbar .cal-more');
  await more.waitFor({ state: 'visible', timeout: 10000 });
  R.say(sam, 'native');
  await P.quick(sam, more);
  await sp.locator('#cal-action-sheet .songs-sheet-btn').first().waitFor({ state: 'visible', timeout: 10000 });
  R.say(sam, 'more');   // MENU-RULE (the bandleader, Dec 17): the open menu is seen, its options neither listed nor ringed
  await P.settle(sam);
  const share = sp.locator('#cal-action-sheet .songs-sheet-btn[data-k="share"]');
  R.say(sam, 'nshare');
  await P.tap(sam, share, 'Share band schedule', share.locator('.songs-sheet-btn-label'));
  const sheet = sp.locator('#oot-schedshare');
  await sheet.locator('.ss-chat').waitFor({ state: 'visible', timeout: 10000 });
  await dump(sp, '#oot-schedshare', 'schedshare');
  R.say(sam, 'sendto');
  await RR.along(sam, 'sendto', [[sheet.locator('.ss-chat'), 'Harbor Street Band chat'], [sheet.locator('.ss-member'), 'a bandmate'], [sheet.locator('.ss-text'), 'text message'], [sheet.locator('.ss-email'), 'email']]);
  R.say(sam, 'files');
  await RR.along(sam, 'files', [[sheet.locator('.ss-ics'), 'Share calendar file'], [sheet.locator('.ss-icsdl'), 'Download calendar file']]);
  const once = sheet.locator('.ss-ics-note');
  assert.equal(flat(await once.innerText()), 'Calendar files: one-time copy. Future changes won’t update automatically.');
  R.say(sam, 'onetime');
  await RR.along(sam, 'onetime', [[once, 'one-time copy']]);
  await P.settle(sam);
  R.say(sam, 'nclose');
  await P.quick(sam, sheet.locator('.ss-close'));
  await sp.waitForFunction(() => !document.getElementById('oot-schedshare'), null, { timeout: 10000 });
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-CAL taps]', JSON.stringify(P.taps()));
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phone closes
  const vs = RECORD ? await sp.video().path() : null;
  await sam.ctx.close();
  if (RECORD) keepCut(L, { sam: vs }, R);   // the footage and cut plan, kept for a later re-cut (recut-kept.mjs)
  if (RECORD) console.log('[TUT-CAL cut]', JSON.stringify(cut2(L, { sam: vs }, R.cues, R.segs, R.zooms)));
});
