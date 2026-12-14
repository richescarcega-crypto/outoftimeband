// Browser story TUT0: the lesson "Watch the overview", the first video a new band sees, on two phones, in template 2.
// Re-made Dec 14 (the bandleader's review of the 3:40 slide tour): filmed live from today's app, 3:38, the whole
// phone in frame, purpose first, one short line per tap, no option read-outs, ending on Help & tutorials (no Up next).
// Harbor Street Band has its five people, its logo and band photo, and their profile photos.
// Pat: Home (the next rehearsal and gig, the announcement, the red mark on Chat) → the Calendar tab (the month, Dec 19's
// card, Make flyer, the X) → Songs → Setlists (the setlist, ⋮ → Reorder songs, a drag by the gold handle, Save order)
// → Chat (Band Chat, Sam's message; the red mark goes) → Mates (and the Contact list) → Pay (an overview: the totals,
// New pay entry, the Pay log).
// Sam: right after Pat's month, the same December on Sam's own Calendar (Dec 14 review: the bandmate beat belongs with
// the dates, not tacked on after Pay). It ends on Help & tutorials, pointing to the lessons (Dec 14: the overview stands alone, with no Next).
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
//     Announcements), last Saturday's pay (Pay → New pay entry → Split gig pay), and Sam's earlier message in Band
//     Chat (the red mark on Home; the message Pat reads, Sam sends on camera); Sam's phone is moved to Band Chat between cuts;
//     the setlist's gig is chosen with selectOption (a phone shows its own list);
//   - the phones' clock is set to Thursday Dec 10, 6:20 PM by an init script (template 2), in the plain run too, and
//     Home's "New here?" banner starts dismissed (localStorage, as its ✕ leaves it);
//   - off camera, Pat adds the band's sound engineer (Mates → Contact list → Add contact);
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - the cut to Help & tutorials at the end: between the cuts, the Pay log is closed and Home ⋮ → Help & tutorials tapped;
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
const MSG = 'Got it. See you Wednesday!';   // Sam's answer to the new order (short: typed on camera)
const EARLY = 'Can we open with Mustang Sally on Wednesday?';   // off camera: the red mark on Pat's Home; Pat's drag answers it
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
  // The band's sound engineer in the Contact list (Mates → Contact list → Add contact), for the Mates beat.
  await J.openTab(p, 'band', '#contacts-pill');
  await p.click('#contacts-pill');
  await p.click('#contacts-add-btn button');
  await p.waitForSelector('#contact-modal.on #ct-name');
  await p.fill('#ct-name', 'Marco Ruiz');
  await p.fill('#ct-role', 'Sound engineer');
  await p.fill('#ct-org', 'Pier Street Hall');
  await p.fill('#ct-ph', '555-0142');
  await p.click('#contact-save-btn');
  await p.waitForFunction(() => (document.getElementById('contacts-list') || {}).innerText?.includes('Marco Ruiz'), null, { timeout: 15000 });
  await p.click('#contacts-pill');   // closed again, as Mates opens
  await p.waitForSelector('#contacts-add-btn button', { state: 'hidden' });
  await J.openBandChat(sp);
  await sp.fill('#cin', EARLY);   // Sam's earlier message (off camera); the one Pat reads on camera, Sam sends on camera
  await sp.click('#send-btn');
  await sp.locator('#cmsgs', { hasText: EARLY }).waitFor();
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
  // The key first (Dec 14 review): what kinds of event there are, shown and not named; the gig's ticket; then the gig.
  const keyBtn = p.locator('#calendar-hero-menu-btn'), keyRow = p.locator('#cal-key-sheet #cal-legend-panel');   // the key opens as a sheet (oot-menu-consistency.js)
  R.say(pat, 'key');
  if (RECORD) { await R.spot(pat, keyBtn); await p.waitForTimeout(1400); await R.unspot(pat); }
  if (RECORD) R.afterNextTap(async () => { await keyRow.waitFor({ state: 'visible' }); await clearTapRing(p); await p.waitForTimeout(300); });
  await P.quick(pat, keyBtn);
  await keyRow.waitFor({ state: 'visible' });
  assert.equal(await keyRow.locator('.cal-legend-item').count() >= 5, true);
  await R.show(pat, keyRow);   // every kind of event, on screen, unnamed
  await R.settle();
  const keyGig = keyRow.locator('.cal-legend-item[data-evt="gig"]').first();
  assert.equal(await keyGig.locator('use[href="#oot-evt-gig"], svg').count() > 0, true);   // the ticket
  R.say(pat, 'keygig');
  await R.show(pat, keyGig);
  await R.settle();
  R.say(pat, 'keyx');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#cal-key-backdrop', { state: 'detached' }); await clearTapRing(p); await p.waitForTimeout(500); });
  await P.quick(pat, p.locator('#cal-key-sheet .songs-sheet-x'));
  await p.waitForSelector('#cal-key-backdrop', { state: 'detached' });
  R.say(pat, 'cal2');
  await R.show(pat, dateCell(p, DAY));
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
  // Dec 14 review: the three buttons at the top change the background, or bring in the band's own picture or poster.
  const starts = p.locator('#oot-flyer .fly-starts > *');
  assert.equal(await starts.count(), 3);
  R.say(pat, 'flyer3');
  await R.showEach(pat, [starts.nth(0), starts.nth(1), starts.nth(2)], 1300);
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
  // Dec 14 review: the two ways to talk, shown before the message is opened: the whole band, or one member.
  const memberRow = p.locator('#chat-threads .chat-member-row:not(.chat-former-row)').first();
  await memberRow.waitFor({ state: 'visible' });
  R.say(pat, 'chatways');
  await R.showEach(pat, [bandRow, memberRow], 1600);
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam's phone: Sam writes to the whole band (Dec 14 review: show the message being sent, then arriving). ──
  await J.openBandChat(sp);   // off camera: Sam's phone moves from Calendar to Band Chat between the cuts
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  R.say(sam, 'samsend');
  if (RECORD) { await R.spot(sam, sp.locator('#cin')); await sp.waitForTimeout(600); await R.unspot(sam); }
  await R.type(sam, '#cin', MSG, 30);   // brisk, so the silence after the line stays under 3.5 s
  await P.quick(sam, sp.locator('#send-btn'));
  const sent = sp.locator('#cmsgs').getByText(MSG).last();
  await sent.waitFor({ state: 'visible' });
  R.say(sam, 'samsent');
  await R.show(sam, sent);
  await R.settle();
  R.seg.end(g, sam);

  // ── Pat: it has arrived. ──
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  await p.waitForFunction((m) => (document.querySelector('#chat-threads .chat-band-row') || {}).innerText?.includes(m), MSG, { timeout: 15000 });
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
  // Dec 14 review: the Contact list, briefly: the people the band works with, one of them ringed.
  R.say(pat, 'contacts');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#contacts-list [data-contact-id]', { state: 'visible' }); await p.waitForTimeout(700); });
  await P.quick(pat, p.locator('#contacts-pill'));
  const marco = p.locator('#contacts-list [data-contact-id]', { hasText: 'Marco Ruiz' }).first();
  await marco.waitFor({ state: 'visible' });
  assert.match(flat(await marco.innerText()), /Sound engineer/);
  R.say(pat, 'contacts2');
  await R.show(pat, marco);
  await R.settle();

  // ── Pay: an overview (the totals, New pay entry, the Pay log). ──
  // Dec 14 review: the problem first (a bandleader's headache), then the tab that solves it.
  R.say(pat, 'payhook');
  await R.show(pat, p.locator('#tb-pay'));
  await R.settle();
  R.say(pat, 'pay');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#sc-pay.on #pay-balances .pb-owed'); await p.waitForTimeout(900); });
  await P.tap(pat, '#tb-pay', 'Pay');
  await p.waitForSelector('#sc-pay.on #pay-balances .pb-owed');
  assert.match(flat(await p.innerText('#pay-balances .pb-owed')), /^Who’s owed · 5 people \$600\.00 ›$/);
  // Dec 14 review: an overview of Pay, not one task: what's on it, what it records, and that it's kept.
  R.say(pat, 'paytop');
  await R.showEach(pat, [p.locator('#bt').locator('..'), p.locator('#mc2').locator('..'), p.locator('#pay-balances .pb-owed')], 1300);   // whole cards, so the ring clears their small print
  await R.settle();
  const newEntry = p.locator('#sc-pay button.ab').first();
  // Bandleader's review (Dec 14): tap New pay entry so its two options are on screen while each is described.
  const more = p.locator('#pay-more');
  R.say(pat, 'paynew');
  if (RECORD) R.afterNextTap(async () => { await more.waitFor({ state: 'visible' }); await p.waitForTimeout(400); });
  await P.tap(pat, newEntry, 'New pay entry');
  await more.waitFor({ state: 'visible' });
  assert.deepEqual((await more.locator('button b').allInnerTexts()).map(flat), ['Split gig pay', 'Request reimbursement']);
  await R.show(pat, more.locator('.pay-new-split'));
  await R.settle();
  R.say(pat, 'payreimb');
  await R.show(pat, more.locator('.pm-ask-btn'));
  await R.settle();
  const logPill = p.locator('#pay-balances .pb-pill', { hasText: 'Pay log' }).first();
  R.say(pat, 'paylog');
  await P.tap(pat, logPill, 'Pay log', logPill.locator('.pb-pill-t'));
  const logRow = p.locator('#oot-pay-log #pl .pay-log-row').first();
  await logRow.waitFor({ state: 'visible' });
  assert.match(flat(await logRow.innerText()), /Harbor Park/);
  R.say(pat, 'paylog2');
  await R.show(pat, logRow);
  await R.settle();
  R.say(pat, 'settle');   // the ways bands already pay (bandleader's review, Dec 14)
  await R.settle();
  R.say(pat, 'settle2');   // "records" said as the verb (narrate.py PRONOUNCE)
  await R.settle();
  R.seg.end(g, pat);

  // ── The end: the overview stands alone (Dec 14 review), so it ends on the lesson menu, not on "Next: …". ──
  // Bandleader's review (Dec 14, second look): start on Home, say the tutorials exist, then show the way in on camera
  // (Home ⋮ → Help & tutorials), not a cut straight into the menu.
  // Off camera, between the cuts: Pat closes the Pay log and goes to Home.
  await J.closeOverlays(p);
  await J.openTab(p, 'home', '#home-menu-btn');
  // The same phone on both sides of this cut: the Pay segment's end marker (0.3 s after its end, up 0.4 s) must be gone
  // before this segment's 0.5 s pre-roll begins, or VIDEO-DRIFT finds it inside the footage (a fast run, Dec 14).
  if (RECORD) await p.waitForTimeout(1500);
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'end1');
  await R.settle();
  R.say(pat, 'end2');
  await P.quick(pat, p.locator('#home-menu-btn'));
  const helpItem = p.locator('#home-menu-popup .hm-help');
  await helpItem.waitFor({ state: 'visible' });
  R.say(pat, 'end3');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-help .hlp-overview', { state: 'visible' }); await p.waitForTimeout(400); });
  await P.tap(pat, helpItem, 'Help & tutorials', helpItem.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#oot-help .hlp-overview', { state: 'visible' });
  // "sorted by task": the list's own "By task" heading (ringing the whole list scrolled the overview card off the top).
  const byTask = p.locator('#oot-help .hlp-section-title').first();
  await R.closing(pat, 'end4', byTask);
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
