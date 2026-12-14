// Browser story TUT0: the lesson "Watch the overview", the first video a new band sees, on two phones, in template 2.
// Re-made Dec 14 (the bandleader's review of the 3:40 slide tour): filmed live from today's app, about 2:30, the whole
// phone in frame, purpose first, one short line per tap, no option read-outs, ending on the standard Up next card.
// Harbor Street Band has its five people, its logo and band photo, and their profile photos.
// Pat: Home (the next rehearsal and gig, the announcement, the red mark on Chat) → the Calendar tab (the month, Dec 19's
// card, Make flyer, the X) → Songs → Setlists (the setlist, ⋮ → Reorder songs, a drag by the gold handle, Save order)
// → Chat (Band Chat, Sam's message; the red mark goes) → Mates → Pay (Who's owed → Sam → Settle up, not tapped).
// Sam: right after Pat's month, the same December on Sam's own Calendar (Dec 14 review: the bandmate beat belongs with
// the dates, not tacked on after Pay). It ends on Pat's Settle up: Next: Add your profile photo (Help's order, js/oot-help.js).
// It replaces the Dec 6 story test of the same name (Friday at Marigold Hall); the song suggestion, rehearsal and gig
// change it walked through are taught, and tested, in their own lessons.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/overview/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test (a person would text them), off camera; Ed, Jo and
//     Dana join on phones that are closed straight after (harborStreet);
//   - the band's logo and photo, and the profile photos, are given to the app's pickers with setInputFiles, off camera;
//   - off camera, through the app's own screens: Pat's five songs (Songs ⋮ → Add new song), the two gigs and the
//     rehearsal (Calendar), the setlist (Setlists ⋮ → Add setlist → Add songs), the announcement (Home ⋮ →
//     Announcements), last Saturday's pay (Pay → New pay entry → Split gig pay), and Sam's message in Band Chat;
//     the setlist's gig is chosen with selectOption (a phone shows its own list);
//   - the phones' clock is set to Thursday Dec 10, 6:20 PM by an init script (template 2), in the plain run too, and
//     Home's "New here?" banner starts dismissed (localStorage, as its ✕ leaves it);
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - the reorder is Playwright's drag on the grip (a finger drag on a phone);
//   - footage only: the gold ring and dim, tap ripples (cleared with page.evaluate once the screen under them is gone),
//     badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast, dragSong } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK, clearTapRing } from './tutorial-kit.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { toastTap } from './tutorial-recut.mjs';
import { artShows, paced } from './tutorial-paced.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('overview', { v2: true });
const GIG = 'Pier Street Social', DAY = 19, SET = 'Pier Street Set';
const SONGS = [['September', 'Earth, Wind & Fire', 'A', '3:35'], ['Superstition', 'Stevie Wonder', 'Eb', '4:26'], ['Valerie', 'Amy Winehouse', 'Eb', '3:39'], ['Proud Mary', 'Creedence Clearwater Revival', 'D', '3:07'], ['Mustang Sally', 'Wilson Pickett', 'C', '3:07']];
const MSG = 'Got the setlist. See everyone Wednesday!';
const ANN = 'Pier Street Social is confirmed for Saturday. Load-in at 6.';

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

async function addSong(page, [title, artist, key, dur]) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-artist-edit', artist);
  await page.fill('#si-key', key);
  await page.fill('#si-dur', dur);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
const dateCell = (pg, d) => pg.locator('#sc-cal .dc', { has: pg.locator('.dn', { hasText: new RegExp('^' + d + '$') }) }).first();
const toastsOff = (pg) => pg.waitForFunction(() => { const t = document.getElementById('app-toast'); return !t || t.style.display === 'none' || getComputedStyle(t).opacity === '0' || !t.offsetParent; }, null, { timeout: 20000 }).catch(() => {});

test('TUT0 Watch the overview: Pat tours Home, Calendar, Songs, Setlists, Chat, Mates and Pay; Sam\'s Home has the same plan', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  const pat = await J.phone('TUT0-pat', [], L.INIT, L.VCTX);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const sam = await J.phone('TUT0-sam', [], L.INIT, L.VCTX);
  await rollCamera(sam);
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init: clockScript(CLOCK) });

  // ── Off camera, through the app's own screens. ──
  await J.openTab(p, 'songs', '#library-list');
  for (const s of SONGS) await addSong(p, s);
  await J.addGig(p, { months: 0, day: 5, name: 'Harbor Fest', venue: 'Harbor Park', settime: '7:00 PM' });
  await J.closeOverlays(p);
  await J.addGig(p, { months: 0, day: DAY, name: GIG, venue: 'Pier Street Hall', loadin: '6:00 PM', settime: '8:00 PM' });
  await J.closeOverlays(p);
  await J.addRehearsal(p, { months: 0, day: 16, title: 'Run-through', loc: 'Harbor Rehearsal Room', start: '7:00 PM', end: '9:00 PM' });
  await J.closeOverlays(p);
  await J.openTab(p, 'sets', '#setlists-menu-btn');
  await p.click('#setlists-menu-btn');
  await p.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await p.fill('#r636-setlist-name', SET);
  const opt = await p.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Pier Street Social/.test(x[1])));
  await p.selectOption('#r636-setlist-gig', opt[0]);   // SHORTCUT: selectOption
  await p.click('#r636-create-save');
  await waitForToast(p, (t) => t.text === 'Linked setlist created');
  await p.click('#r639-empty-add-songs');
  await p.waitForSelector('#song-picker', { state: 'visible' });
  for (const [t] of SONGS) { await p.fill('#picker-search', t); await p.locator('#picker-list > div', { hasText: t }).first().click(); }
  await p.click('#song-picker button[onclick="addPickedSongs()"]');
  await p.waitForFunction((n) => document.querySelectorAll('#ssl .sr').length === n, SONGS.length, { timeout: 15000 });
  if (await p.locator('.setlist-edit-x-r886').isVisible()) await p.click('.setlist-edit-x-r886');
  await J.closeOverlays(p);
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#home-menu-btn');
  await p.locator('#home-menu-popup .songs-sheet-btn', { hasText: 'Announcements' }).first().click();
  await p.waitForSelector('#oot-ann .ann-composer');
  await p.click('#oot-ann .ann-composer summary');
  await p.fill('#oot-ann .ann-new', ANN);
  await p.click('#oot-ann .ann-post');
  await waitForToast(p, (t) => /^Posted to the band/.test(t.text));
  await p.click('#oot-ann .ann-close');
  await J.openTab(p, 'pay', '#sc-pay button.ab');
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  assert.equal(await p.inputValue('#pv'), 'Harbor Park');
  await p.fill('#pg', '600');
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => /Harbor Park logged/.test(t.text));
  await p.waitForSelector('#oot-pay-new', { state: 'detached' });
  await J.openBandChat(sp);
  await sp.fill('#cin', MSG);
  await sp.click('#send-btn');
  await sp.locator('#cmsgs', { hasText: MSG }).waitFor();
  await J.openTab(sp, 'home', '#home-menu-btn');
  // The setlist card starts closed, as Setlists opens.
  await J.openTab(p, 'sets', '#sll .slc');
  const card = p.locator('#sll .slc', { hasText: SET }).first();
  if (await card.evaluate((el) => el.classList.contains('expanded-setlist-header'))) await card.click();
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p); await artShows(sp);   // rule 7: every Home on camera has the band's logo and photo
  const chatDot = p.locator('#tb-chat .tact-dot');
  await chatDot.waitFor({ state: 'visible', timeout: 20000 });   // Sam's message: a red mark on Pat's Chat tab
  await toastsOff(p); await toastsOff(sp);
  // Sam got the band's plan: the gig and the announcement on Home (checked here, off camera), then Calendar, where Sam's
  // phone is filmed. The gig's ticket is on Dec 19 and the rehearsal's mark on Dec 16, as on Pat's.
  assert.match(flat(await sp.locator('#oot-twin .oot-pill-gig').first().innerText()), new RegExp('^NEXT GIG ' + GIG + ' Sat, Dec ' + DAY + ' · Load-in 6:00 PM$'));
  assert.equal(flat(await sp.locator('#announce-card .ann-b-card .ann-b-text').innerText()), ANN);
  await J.openTab(sp, 'cal', '#sc-cal.on .dc');
  await dateCell(sp, DAY).locator('[data-evt="gig"], .cal-evt-gig, svg').first().waitFor({ state: 'attached', timeout: 10000 });
  if (RECORD) await p.waitForTimeout(1500);

  // ── Pat: Home. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'intro');
  await R.show(pat, p.locator('#oot-home-logo'));   // the band's own logo: "your band"
  await R.settle();
  const reh = p.locator('#oot-twin .oot-pill-reh').first(), gigPill = p.locator('#oot-twin .oot-pill-gig').first();
  assert.match(flat(await reh.innerText()), /^NEXT REHEARSAL Run-through Wed, Dec 16 · 7:00 PM$/);
  assert.match(flat(await gigPill.innerText()), new RegExp('^NEXT GIG ' + GIG + ' Sat, Dec ' + DAY + ' · Load-in 6:00 PM$'));
  R.say(pat, 'home');
  await R.showEach(pat, [reh, gigPill], 1500);
  await R.settle();
  const banner = p.locator('#announce-card .ann-b-card');
  assert.equal(flat(await banner.locator('.ann-b-text').innerText()), ANN);
  R.say(pat, 'ann');
  await R.show(pat, banner);
  await R.settle();
  R.say(pat, 'marks');
  await R.show(pat, p.locator('#tb-chat'));
  await R.settle();

  // ── Calendar. ──
  R.say(pat, 'cal');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#sc-cal.on .dc'); await p.waitForTimeout(900); });
  await P.quick(pat, p.locator('#tb-cal'));
  await p.waitForSelector('#sc-cal.on .dc');
  R.say(pat, 'cal2');
  await R.showEach(pat, [dateCell(p, DAY), dateCell(p, 16)], 1500);
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam's phone: the same month. ──
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  R.say(sam, 'samcal');   // every bandmate, then one bandmate's phone
  await R.showEach(sam, [dateCell(sp, DAY), dateCell(sp, 16)], 1300);
  await R.settle();
  R.seg.end(g, sam);

  // ── Pat: back to the month. ──
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'day');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' }); await p.waitForTimeout(250); await clearTapRing(p); await p.waitForTimeout(900); });
  await P.quick(pat, dateCell(p, DAY));
  const dcard = p.locator('#cal-drawer .cal-event-detail-card').first();
  await dcard.waitFor({ state: 'visible' });
  assert.match(flat(await dcard.innerText()), /Load-in 6:00 PM · Show 8:00 PM/);
  const make = p.locator('#cal-drawer .r633-flyer-pill').first();
  await p.waitForFunction(() => { const b = document.querySelector('#cal-drawer .r633-flyer-pill'); return b && b.getAttribute('data-flyer-state') === 'make'; }, null, { timeout: 15000 });
  R.say(pat, 'flyer');
  if (RECORD) { await R.spot(pat, dcard.getByText(/Load-in 6:00 PM/).first()); await p.waitForTimeout(1600); await R.unspot(pat); }
  await P.tap(pat, make, 'Make flyer');
  await p.waitForSelector('#oot-flyer .fly-canvas', { state: 'visible', timeout: 15000 });
  R.say(pat, 'flyer2');
  await R.show(pat, p.locator('#oot-flyer .fly-canvas'));
  await R.settle();
  R.say(pat, 'xfly');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-flyer .fly-canvas', { state: 'detached', timeout: 10000 }).catch(() => {}); await clearTapRing(p); await p.waitForTimeout(1200); });
  await P.quick(pat, p.locator('#oot-flyer .fly-close'));
  await p.waitForFunction(() => !document.querySelector('#oot-flyer .fly-canvas') || !document.querySelector('#oot-flyer .fly-canvas').offsetParent, null, { timeout: 10000 });
  await toastsOff(p);

  // ── Songs. ──
  R.say(pat, 'songs');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#sc-songs.on #library-list .song-lib-card'); await p.waitForTimeout(900); });
  await P.tap(pat, '#tb-songs', 'Songs');
  await p.waitForSelector('#sc-songs.on #library-list .song-lib-card');
  assert.equal(await p.locator('#library-list .song-lib-card').count(), SONGS.length);
  R.say(pat, 'songs2');
  const row = p.locator('#library-list .song-lib-card').first();
  await R.showEach(pat, [row, p.locator('#library-list .song-lib-card').nth(1)], 1500);
  await R.settle();

  // ── Setlists: the gold handles. ──
  R.say(pat, 'sets');
  if (RECORD) R.afterNextTap(async () => { await card.waitFor({ state: 'visible' }); await p.waitForTimeout(900); });
  await P.tap(pat, '#tb-sets', 'Setlists');
  await card.waitFor({ state: 'visible', timeout: 15000 });
  R.say(pat, 'open');
  await P.quick(pat, card);
  const kebab = p.locator('.setlist-expanded-kebab').first();
  await kebab.waitFor({ state: 'visible', timeout: 10000 });
  R.say(pat, 'dots');
  await P.quick(pat, kebab);
  const ro = p.locator('button.songs-sheet-btn', { hasText: /Reorder songs/ }).first();
  await ro.waitFor({ state: 'visible', timeout: 10000 });
  R.say(pat, 'reorder');
  await P.tap(pat, ro, 'Reorder songs', ro.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#ssl .sr .grip', { state: 'visible' });
  R.say(pat, 'drag');
  await P.show(pat, p.locator('#ssl .sr .grip').nth(4), 1200);
  await dragSong(p, 4, 0);   // SHORTCUT: Playwright's drag on the grip
  assert.match(flat(await p.locator('#ssl .sr').first().innerText()), /Mustang Sally/);
  await P.settle(pat);
  R.say(pat, 'save');
  await toastTap(R, P, pat, '#sl-save-order-icon', 'Save order', 'saved', /^Setlist order saved$/);
  await kebab.waitFor({ state: 'visible', timeout: 10000 });

  // ── Chat: Sam's message, and the red mark goes. ──
  R.say(pat, 'chat');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#chat-threads .chat-band-row', { state: 'visible' }); await p.waitForTimeout(900); });
  await P.tap(pat, '#tb-chat', 'Chat');
  const bandRow = p.locator('#chat-threads .chat-band-row').first();
  await bandRow.waitFor({ state: 'visible' });
  assert.match(flat(await bandRow.innerText()), new RegExp('Band Chat .*Sam: ' + MSG.replace(/[.!?]/g, '.')));
  R.say(pat, 'chat2');
  await P.quick(pat, bandRow.locator('.chat-thread-open'));
  await p.waitForSelector('#chat-thread-screen', { state: 'visible' });
  const msg = p.locator('#cmsgs').getByText(MSG).first();
  await msg.waitFor({ state: 'visible' });
  await chatDot.waitFor({ state: 'hidden', timeout: 15000 });   // read: the red mark is gone
  R.say(pat, 'chat3');
  await R.showEach(pat, [msg, p.locator('#tb-chat')], 1500);
  await R.settle();

  // ── Mates. ──
  R.say(pat, 'mates');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#sc-band.on #ml [data-mid]'); await p.waitForTimeout(900); });
  await P.tap(pat, '#tb-band', 'Mates');
  await p.waitForSelector('#sc-band.on #ml [data-mid]');
  const mates = p.locator('#sc-band.on #ml [data-mid]:has(.oot-pop-kebab)');   // each person's whole row (the photo has a data-mid too)
  const roster = flat(await p.innerText('#sc-band.on #ml'));
  for (const n of ['Pat Rivera', 'Sam Okafor', 'Ed Brooks', 'Jo Marsh', 'Dana Reyes']) assert.ok(roster.includes(n), n + ' is on Mates');
  assert.match(flat(await mates.first().innerText()), /Pat Rivera .*Guitar & vocals/);
  R.say(pat, 'mates2');
  await R.showEach(pat, [mates.nth(0), mates.nth(1)], 1500);
  await R.settle();

  // ── Pay: Who's owed → Sam → Settle up. ──
  R.say(pat, 'pay');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#sc-pay.on #pay-balances .pb-owed'); await p.waitForTimeout(900); });
  await P.tap(pat, '#tb-pay', 'Pay');
  await p.waitForSelector('#sc-pay.on #pay-balances .pb-owed');
  assert.match(flat(await p.innerText('#pay-balances .pb-owed')), /^Who’s owed · 5 people \$600\.00 ›$/);
  R.say(pat, 'owed');
  if (RECORD) { await R.spot(pat, p.locator('#pay-balances .pb-owed .pb-sum')); await p.waitForTimeout(1500); await R.unspot(pat); }
  await P.tap(pat, '#pay-balances .pb-toggle', 'Who’s owed', '#pay-balances .pb-owed .pb-pill-t');
  await p.waitForSelector('#oot-pay-owed .po-row');
  R.say(pat, 'sam');
  await P.quick(pat, p.locator('#oot-pay-owed .po-row', { hasText: 'Sam Okafor' }));
  const settle = p.locator('#oot-pay-person .pp-settle');
  await settle.waitFor({ state: 'visible' });
  assert.equal(flat(await settle.innerText()), 'Settle up $120.00');
  R.say(pat, 'settle');   // "records" said as the verb (narrate.py PRONOUNCE)
  await R.show(pat, settle);
  await R.settle();
  await R.closing(pat, 'next');   // on Pat's Settle up, with the UP NEXT card
  R.seg.end(g, pat);
  R.allQuotedChecked();

  // What it left behind: the new order saved, Sam's message read.
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  assert.ok(B);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt); checkRoll(sam, vs, closedAt);
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT0 cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
