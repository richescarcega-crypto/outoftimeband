// Browser story TUT-CAL (TUT-RECUT lesson 17, re-made Dec 13 for Rich; header brought up to date Dec 23): "Your band's
// calendar", live in template 2, paced by tutorial-paced.mjs. The id stays phone-calendar so Help links survive. Sam (a
// musician) tours the band app's Calendar: the key (Gig, Rehearsal, Blackout, Custom, Personal, Holiday, Birthday, in
// on-screen order); the gig on Dec 19 found from its date (its setlist, venue, address and load-in); Sam's own personal
// event (Cousin's birthday dinner, Fri Dec 18, 6–9 PM), opened, its "Let bandmates see you're busy" with Harbor Street
// Band already checked (BUSY-MARK, Dec 24: new personal events start shared as busy; the lesson band's busy time at rest
// is this one), closed with its X; then the
// Calendar's ⋮ → Share band schedule (who to send it to, the calendar files, the one-time-copy note), closed, and
// "Next: Find a rehearsal date everyone can make." It starts from the lesson band (lesson-band.mjs): Harbor Street Band
// with its history, Pier Street Social on Sat Dec 19 and its setlist, and the Run-through for Pier Street on Dec 15.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, gigs, rehearsals, setlists, pay, chat, contacts; not Sam's busy time,
//     which Sam adds off camera here) is written straight to the emulator database with admin access (lesson-band.mjs
//     seedHistory, without busy-sam-dec18); join stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the art and profile photos go to the app's pickers with setInputFiles;
//   - off camera through the app's own screens: Pat adds a personal entry on Dec 22, shared as busy (as the overview has
//     it; request 480, F2); Sam adds a personal
//     event (Cousin's birthday dinner) through the day's Personal sheet, left as it starts (shared as busy with Harbor
//     Street Band); times are typed with fill();
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - what bandmates see of it (a silver busy badge on Dec 18, "Sam Okafor (bass)" with a Busy chip in their Agenda) is
//     neither said nor shown: only Sam's phone is filmed, and the lines say only what Sam's sheet shows;
//   - footage only: the gold ring and dim, tap ripples (page.evaluate), badges in the cut; a toast is waited out, never
//     hidden.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, CTX2, returnedMenu } from './tutorial-kit.mjs';
import { lessonBand, BUSY, PIER, D } from './lesson-band.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { keepCut, toastTap } from './tutorial-recut.mjs';
import { glide } from './tutorial-holddim.mjs';
import { richRules } from './tutorial-richrules.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('phone-calendar', { v2: true });
const GIG = PIER.name;
// Sam's own plan, the night before the gig (lesson-band.mjs BUSY): made off camera; new personal events start shared.
const MINE = BUSY.find((b) => b.rid === 'busy-sam-dec18'), MINE_DAY = D(MINE.n).day;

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
  // Off camera: the lesson band, without Sam's busy time (Sam adds it off camera below).
  await lessonBand(J, testEnv, { pat, sam }, { without: [MINE.rid] });
  await J.closeOverlays(p);
  // Off camera: Pat's own Personal entry on Dec 22 (Calendar → the date → Personal), shared as busy as new entries start,
  // exactly as the overview makes it (request 480, F2: one world; it was a red blackout here and a busy badge there).
  await J.openTab(p, 'cal', '#sc-cal .dc');
  const cellOf = (page, n) => page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + n + '$') }) }).first();
  await cellOf(p, 22).click();
  await p.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 5000 });
  if (!(await p.locator('#evm.on').count())) { await p.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await p.waitForSelector('#evm.on'); }
  await p.click('#evm button[data-type="personal"]');
  await p.waitForSelector('#oot-personal .ps-save');
  await p.fill('#oot-personal .ps-title', 'Dentist');
  await p.fill('#oot-personal .ps-start', '10:00 AM'); await p.fill('#oot-personal .ps-end', '11:00 AM');
  await p.click('#oot-personal .ps-save');
  await p.waitForSelector('#oot-personal', { state: 'detached' });
  await waitForToast(p, (t) => /only you see it/.test(t.text) && /only that you/.test(t.text));
  await J.closeOverlays(p);
  await pat.ctx.close();
  // Off camera: Sam's own personal event on Dec 18, through the day's Personal sheet (sharing left as it starts).
  await J.openTab(sp, 'cal', '#sc-cal .dc');
  const dayOf = (n) => cellOf(sp, n);
  await dayOf(MINE_DAY).click();
  await sp.waitForSelector('#evm.on');
  await sp.locator('#evm button[data-type="personal"]').click();   // its label reads Personal
  await sp.waitForSelector('#oot-personal .ps-title');
  await sp.fill('#oot-personal .ps-title', MINE.title);
  await sp.fill('#oot-personal .ps-start', MINE.start); await sp.locator('#oot-personal .ps-start').blur();
  await sp.fill('#oot-personal .ps-end', MINE.end); await sp.locator('#oot-personal .ps-end').blur();
  await sp.click('#oot-personal .ps-save');
  // TRUTH (BUSY-MARK default): a new personal event starts shared as busy with the band.
  await waitForToast(sp, (t) => /^Saved — only you see it\. Harbor Street Band sees only that you're busy\.$/.test(t.text));
  await J.closeOverlays(sp);
  await cellOf(sp, 22).locator('.cal-pip-busy').waitFor({ state: 'attached', timeout: 20000 });   // Pat's busy time has reached Sam's phone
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
  // Timing review (request 480, 47.6 s): the ring on the title covered half the GIG label above it; the whole card is
  // ringed and tapped (the card itself opens the gig: "Tap to edit").
  await P.quick(sam, gigTitle.locator('xpath=ancestor::*[contains(@class,"cal-event-detail-card")][1]'));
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
  // A personal event (Sam's cousin's birthday dinner): opened, the band checked, Save lights up and is tapped (calsongs review:
  // "check your band here" was rung but never checked, and Save stayed grey).
  assert.ok(await dayOf(MINE_DAY).evaluate((el) => /personal/.test(el.className + el.innerHTML)), 'Dec 18 shows the personal event');
  // REQUEST 222 (Rich, Dec 14): say what the personal calendar is (inside the band calendar, both seen together) and
  // that its details are never shared, before the dinner is opened.
  // Take-1 review (Dec 23): the abstract "personal calendar" line (nothing to look at for 9 s) is cut; the two that
  // stay ring what they name.
  R.say(sam, 'persb');
  await RR.along(sam, 'persb', [[dayOf(19), "band's bookings"], [dayOf(MINE_DAY), 'personal plans']]);
  R.say(sam, 'persc');
  await RR.along(sam, 'persc', [[dayOf(MINE_DAY), 'Your plans']]);
  R.say(sam, 'pers');
  await P.quick(sam, dayOf(MINE_DAY));
  const persTitle = sp.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: MINE.title }).first();
  await persTitle.waitFor({ state: 'visible', timeout: 10000 });
  R.say(sam, 'pers2');
  // Timing review (80.8 s): the ring sliced through "6:00 PM-9:00 PM"; the whole card is ringed and tapped.
  await P.quick(sam, persTitle.locator('xpath=ancestor::*[contains(@class,"cal-event-detail-card")][1]'));
  const ps = sp.locator('#oot-personal');
  await ps.locator('.ps-title').waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(await ps.locator('.ps-title').inputValue(), MINE.title);
  const bandBox = ps.locator('label.med-check', { hasText: 'Harbor Street Band' }).first();
  const save = ps.locator('.ps-save');
  await bandBox.scrollIntoViewIfNeeded();
  assert.equal(await bandBox.locator('input.ps-band').isChecked(), true, 'TRUTH: already shared with the band (the line says so)');
  assert.equal(await save.isDisabled(), true, 'nothing to save: Save stays dimmed');
  const shareHead = ps.locator('.ps-share-head'), shareLine = ps.locator('.ps-share-line');
  assert.equal(flat(await shareHead.innerText()), 'Let bandmates see you\u2019re busy', 'the heading the line names');
  assert.equal(flat(await shareLine.innerText()), 'Bandmates see only that you\u2019re busy and when, never what it is.');
  R.say(sam, 'pers3');
  await RR.along(sam, 'pers3', [[shareHead, "Let bandmates see you're busy"], [bandBox, 'Harbor Street Band']]);
  R.say(sam, 'psaved');
  await RR.along(sam, 'psaved', [[shareLine, 'Bandmates see']]);
  R.say(sam, 'psclose');
  await P.quick(sam, ps.locator('.ps-close'));
  await ps.waitFor({ state: 'detached', timeout: 10000 });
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
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  const share = sp.locator('#cal-action-sheet .songs-sheet-btn[data-k="share"]');
  R.say(sam, 'nshare');
  await P.tap(sam, share, 'Share band schedule', share.locator('.songs-sheet-btn-label'));
  const sheet = sp.locator('#oot-schedshare');
  await sheet.locator('.ss-chat').waitFor({ state: 'visible', timeout: 10000 });
  await dump(sp, '#oot-schedshare', 'schedshare');
  // Truth review of 7e430bd (request 480, must-fix 1): the lesson stopped before the result. Now: Full band schedule,
  // Download calendar file (the one for this phone), its green note, and what to do with the file.
  const full = sheet.locator('.ss-scope button[data-v="full"]');
  R.say(sam, 'full');
  await P.tap(sam, full, 'Full band schedule');
  await sp.waitForFunction(() => /Full band schedule/.test((document.getElementById('oot-schedshare') || {}).innerText || '') && document.querySelector('#oot-schedshare .ss-scope button[data-v="full"]').getAttribute('aria-pressed') === 'true', null, { timeout: 8000 });
  const once = sheet.locator('.ss-ics-note');
  assert.equal(flat(await once.innerText()), 'Calendar files: one-time copy. Future changes won’t update automatically.');
  // Timing review polish (125.5 s): the one-time note is said while it's on the sheet, ringed from its line's start
  // (the sheet closes itself on Download).
  if (RECORD) await glide(sp, once, { margin: 24, ms: 700 });
  R.say(sam, 'onetime');
  await P.show(sam, once);
  await P.settle(sam);
  const dl = sheet.locator('.ss-icsdl');
  if (RECORD) await glide(sp, dl, { margin: 24, ms: 700 });
  R.say(sam, 'dl');
  sp.on('download', () => {});   // the phone saves the file; the test browser takes the download and drops it
  // The button's own words come before its small print ("Save it on this phone"); checked here, as the line says them.
  assert.equal(await dl.evaluate((b) => b.firstChild.textContent.trim()), 'Download calendar file');
  assert.ok(L.LINE.dl.text.includes('Download calendar file'));
  await toastTap(R, P, sam, dl, null, 'dlnote', /^Calendar file downloaded\. Open it to add these \d+ events\.$/);
  await sp.waitForFunction(() => !document.getElementById('oot-schedshare'), null, { timeout: 10000 });
  // The sheet closes itself on Download; nothing is left open over the Calendar.
  assert.equal(await sp.locator('[data-oot-returned]').count(), 0, 'no menu left open after Download');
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
