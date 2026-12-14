// Browser story TUT-CAL (TUT-RECUT lesson 17, re-made Dec 13 for Rich): "Your band calendar", about 1:30, live in
// template 2, paced by tutorial-paced.mjs. The id stays phone-calendar so Help links survive. Sam (a musician) tours the
// band app's Calendar: the key first (Gig, Rehearsal, Blackout, Custom, Personal, Holiday, Birthday: on-screen order), then the
// gig on Dec 19 (its time, place and setlist), the rehearsal on Dec 15, Sam's own personal event (Dentist, Dec 17: opened, its
// Show me as unavailable box pointed at) and Pat's blackout date (Dec 22) on the month. Ends on one line ringing the Calendar's ⋮, where the native-calendar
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
//   - what bandmates see of a personal event shared as busy (a "Sam Okafor · Busy" row in their List view) is said, not
//     shown: only Sam's phone is filmed, and Sam's box is pointed at, not ticked;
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
  R.afterNextTap(() => sp.waitForTimeout(RECORD ? 900 : 0));   // NO DEAD AIR: the gig opens, then its line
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
  // The other way in (Rich, requests 83-84): the next gig's shortcut in the header, ringed and tapped. Dec 19 is the
  // next gig. It opens that gig's card on its own (the Event details drawer). Its ⋮ is pointed at, not opened: on a
  // musician's phone it holds Share gig only (Edit, Send a gig change, Cancel and Delete are for owners and admins), so
  // leaders are pointed to the Help lesson "Change or cancel a gig". Then the drawer's X.
  const nextGig = sp.locator('#cal-next-gig-widget');
  assert.match(flat(await nextGig.innerText()), /Dec 19/, 'the shortcut is the Dec 19 gig');
  R.say(sam, 'shortcut');
  await P.quick(sam, nextGig);
  await gigTitle.waitFor({ state: 'visible', timeout: 10000 });
  await dump(sp, '#cal-drawer', 'drawer-shortcut');
  if (EXPLORE) await sp.screenshot({ path: '/tmp/claude-0/-home-user-outoftimeband/7db38f91-6423-5f05-a79c-ae6d521f7131/scratchpad/recutb2/shortcut-drawer.png' });
  assert.equal(await sp.locator('#cal-drawer .cal-event-detail-card').count(), 1, 'the shortcut opens the next gig on its own');
  const kebab = sp.locator('#cal-drawer .cal-event-detail-card .cal-ev-kebab').first();
  assert.equal(await kebab.getAttribute('aria-label'), 'Gig options: ' + GIG);
  R.say(sam, 'nextgig');
  await P.show(sam, kebab);
  R.say(sam, 'leaders');
  await P.show(sam, kebab);   // still the ⋮: where leaders change or cancel it
  R.say(sam, 'sclose');
  await P.quick(sam, sp.locator('#cal-drawer .cal-drawer-head button.oot-close'));
  await sp.waitForFunction(() => { const d = document.getElementById('cal-drawer'); return !d || getComputedStyle(d).display === 'none'; }, null, { timeout: 10000 });
  // A rehearsal: why we move on, then its day (by its microphone icon), then the rehearsal.
  R.say(sam, 'rwhy');
  await P.settle(sam);
  const mic = dayOf(15).locator('.pips .cal-marker').first();
  assert.match(await mic.getAttribute('title') || '', /rehearsal/i, 'the 15th shows the rehearsal icon');
  R.say(sam, 'rdate');
  await P.quick(sam, mic);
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
  // Sam's own personal event, opened (Rich, request 82: shown, not just said): its "Show me as unavailable for" box is
  // pointed at, not ticked. What bandmates see (a "Sam Okafor · Busy" row in their List view) is said, not shown: this
  // lesson films Sam's phone only.
  // Request 86: a reason line before each move, and each event's own page shown.
  R.say(sam, 'pwhy');
  await P.settle(sam);
  R.say(sam, 'pers');
  await P.quick(sam, dayOf(17));
  const persTitle = sp.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: 'Dentist' }).first();
  await persTitle.waitFor({ state: 'visible', timeout: 10000 });
  R.say(sam, 'pers2');
  await P.quick(sam, persTitle);
  const ps = sp.locator('#oot-personal');
  await ps.locator('.ps-title').waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(await ps.locator('.ps-title').inputValue(), 'Dentist');
  // Its page, each part ringed as it's named: what it is, the date, the time (From and To), the note.
  const up = (sel) => ps.locator(sel).locator('xpath=ancestor::label[1]');
  R.say(sam, 'pdet');
  await R.showEach(sam, [up('.ps-title'), up('.ps-date'), ps.locator('.fly-row').first(), up('.ps-note')], 900);
  const unav = ps.locator('.onb-label', { hasText: /^Show me as unavailable for \(optional\)$/ }).first();
  const bandBox = ps.locator('label.med-check', { hasText: 'Harbor Street Band' }).first();
  const bandSees = ps.locator('.onb-muted', { hasText: /^The band sees only that you're busy then — never what it is\.$/ }).first();
  await bandBox.scrollIntoViewIfNeeded();
  if (EXPLORE) await sp.screenshot({ path: '/tmp/claude-0/-home-user-outoftimeband/7db38f91-6423-5f05-a79c-ae6d521f7131/scratchpad/recutb2/personal-sheet.png' });
  assert.equal(await bandBox.locator('input.ps-band').isChecked(), false, 'not shared yet: the box is pointed at, not ticked');
  R.say(sam, 'pers3');
  await R.showEach(sam, [unav, bandBox], 1300);
  R.say(sam, 'pers4');
  await P.show(sam, bandSees);
  R.say(sam, 'pclose');
  await P.quick(sam, ps.locator('.ps-close'));
  await sp.waitForFunction(() => !document.getElementById('oot-personal'), null, { timeout: 10000 });
  R.say(sam, 'pdayclose');
  await P.quick(sam, sp.locator('#cal-drawer .cal-drawer-head button.oot-close'));
  await sp.waitForFunction(() => { const d = document.getElementById('cal-drawer'); return !d || getComputedStyle(d).display === 'none'; }, null, { timeout: 10000 });
  // Pat's blackout date: its day, then the blackout, its page held, then the X twice.
  R.say(sam, 'bwhy');
  await P.settle(sam);
  R.say(sam, 'black');
  await P.quick(sam, dayOf(22));
  const blk = sp.locator('#cal-drawer .cal-event-detail-card', { hasText: /Pat/ }).first();
  await blk.waitFor({ state: 'visible', timeout: 10000 });
  await dump(sp, '#cal-drawer', 'drawer22');
  R.say(sam, 'black2');
  await P.quick(sam, blk.locator('.cal-event-title').first());
  await sp.waitForSelector('#gig-detail-modal.on #gd-body', { timeout: 10000 });
  await dump(sp, '#gig-detail-modal.on', 'blackout-page');
  if (EXPLORE) await sp.screenshot({ path: '/tmp/claude-0/-home-user-outoftimeband/7db38f91-6423-5f05-a79c-ae6d521f7131/scratchpad/recutb2/blackout-page.png' });
  // What it shows: who (Pat Rivera) and why (the note). Held, no rings (request 86).
  // BLACKOUT-VIEW: Sam can't change Pat's entry, so it opens read-only: who, date, time, note; no inputs, no Save.
  await sp.waitForSelector('#gig-detail-modal.on #gd-body[data-av-view]');
  assert.equal(flat(await sp.innerText('#gd-body .r366-gig-title')), "Pat Rivera can't play");
  assert.equal(flat(await sp.innerText('#gd-body .av-view-note')), 'Family wedding');
  assert.equal(await sp.locator('#gd-body input, #gd-body select, #gig-detail-modal .av-save').count(), 0);
  if (EXPLORE) {   // review pictures (BLACKOUT-VIEW): the new view, then the old form redrawn by its own render, dark and light (page.evaluate: review only, never filmed)
    const X = '/tmp/claude-0/-home-user-outoftimeband/7db38f91-6423-5f05-a79c-ae6d521f7131/scratchpad/recutb2/bv-';
    const both = async (tag) => { await sp.screenshot({ path: X + tag + '-dark.png' }); await sp.evaluate(() => document.body.classList.add('light')); await sp.waitForTimeout(400); await sp.screenshot({ path: X + tag + '-light.png' }); await sp.evaluate(() => document.body.classList.remove('light')); await sp.waitForTimeout(300); };
    await both('new');
    await sp.evaluate(() => { const ev = events.find((e) => e.type === 'blackout' && e.date === '2026-12-22'); _ootAvEditor = { ev, roleAtOpen: _ootMyBandRole(), draft: { who: String(ev.memberId), start: ev.date, end: '', startTime: ev.startTime || '', endTime: ev.endTime || '', note: ev.note || '' } }; document.getElementById('gd-title').textContent = 'Edit blackout'; document.getElementById('gd-body').removeAttribute('data-av-view'); _ootAvRender(); });
    await sp.waitForTimeout(300);
    await both('old');
  }
  R.say(sam, 'bdet');
  await R.until();   // NO-OVERLAP: the line runs 3.5 s, longer than the old fixed 2.5 s hold
  await P.hold(sam, 600);
  R.say(sam, 'bclose');
  await P.quick(sam, sp.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first());
  await sp.waitForFunction(() => !document.querySelector('#gig-detail-modal.on'), null, { timeout: 10000 });
  R.say(sam, 'bdayclose');
  await P.quick(sam, sp.locator('#cal-drawer .cal-drawer-head button.oot-close'));
  await sp.waitForFunction(() => { const d = document.getElementById('cal-drawer'); return !d || getComputedStyle(d).display === 'none'; }, null, { timeout: 10000 });
  // The native-calendar option: the Calendar's ⋮, opened, and its Share band schedule rung (request 87).
  const more = sp.locator('#cal-viewbar .cal-more');
  await more.waitFor({ state: 'visible', timeout: 10000 });
  // Request 87: the ⋮ opened, the item that exports rung by its real label (not tapped through to the file), then closed.
  R.say(sam, 'native');
  await P.quick(sam, more);
  const share = sp.locator('#cal-action-sheet .songs-sheet-btn[data-k="share"]');
  await share.waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(flat(await share.locator('.songs-sheet-btn-label').innerText()), 'Share band schedule');   // named in the next line
  await P.show(sam, share);   // said as the ⋮ opens: Share band schedule ringed
  R.say(sam, 'nshare');
  await P.show(sam, share);
  R.say(sam, 'nclose');
  await P.quick(sam, sp.locator('#cal-action-sheet .songs-sheet-x'));
  await sp.waitForFunction(() => !document.getElementById('cal-more-menu'), null, { timeout: 10000 });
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
