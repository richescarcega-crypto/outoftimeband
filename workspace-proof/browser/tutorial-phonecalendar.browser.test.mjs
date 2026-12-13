// Browser story TUT-CAL (TUT-RECUT lesson 17, re-made Dec 13 for Rich): "Your band calendar", about 1:30, live in
// template 2, paced by tutorial-paced.mjs. The id stays phone-calendar so Help links survive. Sam (a musician) tours the
// band app's Calendar: the key first (Gig, Rehearsal, Blackout, Custom, Personal, Holiday, Birthday: on-screen order), then the
// gig on Dec 19 (its time, place and setlist), the rehearsal on Dec 15, Sam's own personal event (Dentist, Dec 17) and
// Pat's blackout date (Dec 22) on the month. Ends on one line ringing the Calendar's ⋮, where the native-calendar
// option lives (not opened), then "Next: Find a rehearsal date everyone can make."
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after; the logo and band photo are set off camera with setInputFiles (tutorial-paced.mjs);
//   - off camera through the app's own screens: Pat adds four songs, the gig, its setlist (the gig chosen with
//     selectOption), the rehearsal and a blackout date (Calendar → Blackout); Sam adds a personal event (Dentist)
//     through the day's Personal · only me sheet; times are typed with fill();
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples (page.evaluate), badges in the cut; a toast is waited out, never
//     hidden.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK, CTX2 } from './tutorial-kit.mjs';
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

test('TUT-CAL Your band calendar: the key, a gig, a rehearsal, a personal event and a blackout date; the native option is pointed at', { timeout: 480000 }, async () => {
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
  await setlistBand(J, pat, sam, init);
  await J.addRehearsal(p, { months: 0, day: 15, title: REH, loc: 'The Garage', start: '7:00 PM', end: '9:00 PM' });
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
  // The key first: every mark, ringed as it's named.
  R.say(sam, 'key');
  await P.quick(sam, sp.locator('#calendar-hero-menu-btn'));
  const item = (re) => sp.locator('#cal-legend-panel .cal-legend-item', { hasText: re }).first();
  await item(/^Gig$/).waitFor({ state: 'visible', timeout: 10000 });
  await dump(sp, '#cal-legend-panel', 'key');
  R.say(sam, 'kgig');
  await P.show(sam, item(/^Gig$/));
  R.say(sam, 'kreh');
  await P.show(sam, item(/^Rehearsal$/));
  R.say(sam, 'kblack');
  await P.show(sam, item(EXPLORE ? /^(Blackout|Unavailable)$/ : /^Blackout$/));
  R.say(sam, 'kimp');
  await P.show(sam, item(EXPLORE ? /^(Custom|Important date)$/ : /^Custom$/));
  R.say(sam, 'kpers');
  await P.show(sam, item(/^Personal$/));
  R.say(sam, 'kpers2');
  await P.show(sam, item(/^Personal$/));   // still Personal: sharing one as busy
  R.say(sam, 'khol');
  await R.showEach(sam, [item(/^Holiday$/), item(/^Birthday$/)], 1300);
  R.say(sam, 'keyclose');
  await P.quick(sam, sp.locator('#cal-key-sheet .songs-sheet-x'));
  await sp.waitForFunction(() => !document.getElementById('cal-legend-panel').classList.contains('cal-legend-open'), null, { timeout: 10000 });
  // A gig: its day, then the gig.
  R.say(sam, 'date');
  await P.quick(sam, dayOf(19));
  const gigTitle = sp.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: GIG }).first();
  await gigTitle.waitFor({ state: 'visible', timeout: 10000 });
  await dump(sp, '#cal-drawer', 'drawer19');
  if (EXPLORE) {   // review pictures of the open day drawer, dark then light (light set through page.evaluate: a review shortcut, never filmed)
    const X = '/tmp/claude-0/-home-user-outoftimeband/7db38f91-6423-5f05-a79c-ae6d521f7131/scratchpad/recutb2/';
    await sp.screenshot({ path: X + 'drawer-dark.png' });
    await sp.evaluate(() => document.body.classList.add('light')); await sp.waitForTimeout(400);
    await sp.screenshot({ path: X + 'drawer-light.png' });
    await sp.evaluate(() => document.body.classList.remove('light')); await sp.waitForTimeout(400);
  }
  R.say(sam, 'name');
  await P.quick(sam, gigTitle);   // one way in: the gig's date, then the gig (the shortcut is the other, below)
  await sp.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title');
  const modal = sp.locator('#gig-detail-modal.on');
  const field = (label) => modal.locator('.r366-gig-label', { hasText: new RegExp('^' + label + '$') }).first().locator('xpath=following-sibling::*[1]');
  // EVERY ITEM, ON-SCREEN ORDER (Rich, Video 20 note, Dec 13): each part of the gig's details named top to bottom and
  // ringed quickly (650 ms) as it's named, then Open in Maps at the foot.
  // The setlist box (its own button), then the fields shown (Contact stays hidden while it's empty), then Open in Maps.
  const GIG_PARTS = ['Date', 'Venue', 'Street address', 'City', 'Load-in', 'Sound check', 'Set time', 'Notes'];
  assert.deepEqual((await modal.locator('#gd-body .r366-gig-label:visible').allTextContents()).map(flat), GIG_PARTS, 'the gig details shown, top to bottom');
  const part = (label) => modal.locator('#gd-body .r366-gig-label:visible', { hasText: new RegExp('^' + label + '$') }).first().locator('xpath=..');
  const setBox = modal.locator(':text-is("View setlist")').first().locator('xpath=ancestor::*[self::button or self::a][1]');
  assert.equal(flat(await field('Venue').innerText()), 'Pier Street Hall');
  assert.equal(flat(await field('Set time').innerText()), '8:00 PM');
  const maps = modal.locator('button:visible, a:visible', { hasText: /^\s*Open in Maps\s*$/ }).first();
  R.say(sam, 'isgig');
  await R.showEach(sam, [setBox, ...GIG_PARTS.slice(0, 2).map(part)], 650);
  await P.settle(sam);
  R.say(sam, 'isgig2');
  await R.showEach(sam, [...GIG_PARTS.slice(2).map(part), maps], 650);
  await P.settle(sam);
  R.say(sam, 'close');
  await P.quick(sam, sp.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first());
  await sp.waitForFunction(() => !document.querySelector('#gig-detail-modal.on'), null, { timeout: 10000 });
  // The day's drawer closes with its X (js/oot-close.js adds it to the drawer header).
  R.say(sam, 'dayclose');
  await P.quick(sam, sp.locator('#cal-drawer .cal-drawer-head button.oot-close'));
  await sp.waitForFunction(() => { const d = document.getElementById('cal-drawer'); return !d || getComputedStyle(d).display === 'none'; }, null, { timeout: 10000 });
  // The other way in (Rich, Dec 13): the next gig's shortcut at the top, pointed at, not tapped. Dec 19 is the next gig.
  const nextGig = sp.locator('#cal-next-gig-widget');
  assert.match(flat(await nextGig.innerText()), /Dec 19/, 'the shortcut is the Dec 19 gig');
  R.say(sam, 'shortcut');
  await P.show(sam, nextGig);
  await P.settle(sam);
  // A rehearsal: its day, then the rehearsal.
  R.say(sam, 'rdate');
  await P.quick(sam, dayOf(15));
  const rehTitle = sp.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: REH }).first();
  await rehTitle.waitFor({ state: 'visible', timeout: 10000 });
  R.say(sam, 'rname');
  await P.quick(sam, rehTitle);
  await modal.locator('.r366-gig-title', { hasText: REH }).waitFor({ state: 'visible', timeout: 10000 });
  assert.deepEqual([flat(await field('Location').innerText()), flat(await field('Start time').innerText()), flat(await field('End time').innerText())], ['The Garage', '7:00 PM', '9:00 PM']);
  R.say(sam, 'isreh');
  await R.showEach(sam, [field('Location'), field('Start time'), field('End time')], 1300);
  R.say(sam, 'rclose');
  await P.quick(sam, sp.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first());
  await sp.waitForFunction(() => !document.querySelector('#gig-detail-modal.on'), null, { timeout: 10000 });
  R.say(sam, 'rdayclose');
  await P.quick(sam, sp.locator('#cal-drawer .cal-drawer-head button.oot-close'));
  await sp.waitForFunction(() => { const d = document.getElementById('cal-drawer'); return !d || getComputedStyle(d).display === 'none'; }, null, { timeout: 10000 });
  // Sam's own personal event, then Pat's blackout date, on the month.
  assert.ok(await dayOf(17).evaluate((el) => /personal/.test(el.className + el.innerHTML)), 'Dec 17 shows the personal event');
  assert.ok(await dayOf(22).evaluate((el) => el.classList.contains('has-blackout')), 'Dec 22 shows Pat as unavailable');
  R.say(sam, 'pers');
  await P.show(sam, dayOf(17));
  R.say(sam, 'black');
  await P.show(sam, dayOf(22));
  // The native-calendar option, pointed at in place and not opened (Rich, Dec 13): the Calendar's ⋮.
  const more = sp.locator('#cal-viewbar .cal-more');
  await more.waitFor({ state: 'visible', timeout: 10000 });
  R.say(sam, 'native');
  await P.show(sam, more);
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
