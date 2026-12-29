// Browser story TUT-REPUB (TUT-RECUT lesson 14, Dec 12): "Change the order and send it again", on two phones, in
// template 2, paced by tutorial-paced.mjs. Made from the middle of the old share-setlist lesson and the end of the old
// build-setlist lesson (those tests stay for now). It starts from the lesson band (lesson-band.mjs): Harbor Street Band
// with its 44 songs and history, Pier Street Social on Saturday Dec 19 and its 12-song Pier Street Set, sent once as
// revision 1 (Last Call sixth) and acknowledged by everyone. Pat is also an Admin in The Low Tide Trio.
// Pat: Setlists → the setlist → ⋮ → Reorder songs → drag Last Call to the top → Save order → ⋮ → Publish for the gig →
// "Last Call moved to the opener" → Who needs to know (all 4 ticked; Dana unticked: 3 of 4) → Publish revision 2. Sam: Home → the notice says what moved → Open the gig → Got it.
// Ends: Sam taps View setlist and sees Last Call open the set; "Next: Find everything for tonight's gig."
//
// It also proves what it shows: the second published version opens with Last Call, and Sam's Got it is stored.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, gigs, the Pier Street Set with revision 1 published and every notice
//     acknowledged, pay, chat, contacts) is written straight to the emulator database with admin access (lesson-band.mjs
//     seedHistory); the roster's join stamps rewritten in join order, Sam, Eli, Jo, Dana (joinOrder);
//     the invitation links are handed between phones by the test; Eli, Jo, Dana and Maya join on phones that are
//     closed straight after; the logos and photos are handed to the pickers with setInputFiles;
//   - the reorder is a touch drag on the grip sent through the browser's DevTools protocol (fingerDrag: a finger on a phone);
//   - the phones' clock is set by an init script, in the plain run too: to a minute before the revision's time in the
//     shared history (lesson-band.mjs PUBS; request 480, F1), and the band's history is cut there;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast, dragSong, isSuccess } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, clockScript, trimNextTap, saveCut, imagesReady } from './tutorial-kit.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { toastLine, toastTap, keepCut } from './tutorial-recut.mjs';
import { glide } from './tutorial-holddim.mjs';
import { fingerDrag } from './tutorial-setlistband.mjs';
import { lessonBand, SETLISTS, setRows, setTitles, BANDS, CAST, PUBS, PIER } from './lesson-band.mjs';

const SET = SETLISTS.find((x) => x.rid === 'set-pier').name;   // Pier Street Set
const REV1 = setRows('set-pier', 1), REV2 = setRows('set-pier', 2);   // 12 songs and the break; Last Call sixth, then first
const JOIN_ORDER = BANDS.harbor.members.slice(1).map((k) => CAST[k].name.split(' ')[0]);   // Sam, Eli, Jo, Dana

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('republish-setlist', { v2: true });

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

test('TUT-REPUB Change the order and send it again: Pat moves the closer to the opener and publishes again with what changed; Sam sees what moved and says Got it', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = L.INIT;   // every phone, filmed or not: the kit's clock and the New here? banner dismissed (kit 8a1f457)
  const pat = await J.phone('TUTREPUB-pat', [], L.INIT + '\n' + clockScript(PUBS.rev2), L.VCTX);   // request 480 (F1): filmed at revision 2's time
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTREPUB-sam', [], L.INIT + '\n' + clockScript(PUBS.rev2), L.VCTX);   // request 480 (F1): filmed at revision 2's time
  sam.t0 = Date.now();
  const sp = sam.page;
  void init;
  const { bands } = await lessonBand(J, testEnv, { pat, sam }, { without: ['set-pier:pub2'], at: PUBS.rev2, gigs: { pier: { loadin: PIER.bookedLoadin } } });   // revision 1 sent
  const B = bands.harbor;
  await artShows(sp);
  // Off camera: Sam has the setlist open on Setlists, as it was sent.
  await J.openTab(sp, 'sets', '#sll');
  const scard = sp.locator('#sll .slc', { hasText: SET }).first();
  await scard.waitFor({ state: 'visible', timeout: 15000 });
  if (!(await scard.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await scard.click();
  await sp.locator('#sll .setlist-expanded-song').first().waitFor({ state: 'visible', timeout: 15000 });
  await J.openTab(p, 'sets', '#sll');
  const card = p.locator('#sll .slc', { hasText: SET }).first();
  await card.waitFor({ state: 'visible', timeout: 15000 });
  if (await card.evaluate((el) => el.classList.contains('expanded-setlist-header'))) await card.click();   // closed, as Setlists opens
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // rule 7 and 10: the video starts on Home, with its logo and photo
  if (RECORD) await p.waitForTimeout(6500);   // the toasts have gone

  // ── Pat changes the order. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'hook');   // review (Dec 24): an opening line that names no control rings nothing
  await P.settle(pat);
  R.say(pat, 'lead');   // review (Dec 24): a leader-only step says so
  await P.show(pat, p.locator('#oot-band-bar .bb-role'));   // Pat's own Owner label, as in remove-member
  await P.settle(pat);
  R.say(pat, 'tab');
  { const h = { g }; trimNextTap(R, pat, h, async () => { await card.waitFor({ state: 'visible', timeout: 15000 }); await imagesReady(p); await p.waitForTimeout(150); });
    await P.quick(pat, p.locator('#tb-sets')); g = h.g; }
  await card.waitFor({ state: 'visible', timeout: 15000 });
  R.say(pat, 'open');
  if (await card.evaluate((el) => el.classList.contains('expanded-setlist-header'))) await P.show(pat, card);
  else await P.quick(pat, card);
  await p.locator('.setlist-expanded-kebab').first().waitFor({ state: 'visible', timeout: 10000 });
  R.say(pat, 'dots');
  // Timing review (32.2 s): the scroll through the menu ran into "tap Reorder songs", so its ring and tap came 1.55 s
  // late. The menu is seen to its end and back in the tap's own hold, before the line starts.
  const roB = p.locator('button.songs-sheet-btn', { hasText: /Reorder songs/ }).first();
  const seen = async () => { await roB.waitFor({ state: 'visible', timeout: 10000 }); const last = roB.locator('xpath=../*[contains(@class,"songs-sheet-btn")][last()]'), b = await last.boundingBox(); if (b && b.y + b.height <= p.viewportSize().height + 1) return;
    if (RECORD) await p.waitForTimeout(250); await glide(p, last, { ms: RECORD ? 650 : 100, margin: 1 }); if (RECORD) await p.waitForTimeout(600); await glide(p, last, { ms: RECORD ? 650 : 100, to: 0 }); };
  R.afterNextTap(seen);
  await P.quick(pat, p.locator('.setlist-expanded-kebab').first());
  if (!RECORD) await seen();
  const ro = p.locator('button.songs-sheet-btn', { hasText: /Reorder songs/ }).first();
  await ro.waitFor({ state: 'visible', timeout: 10000 });
  // HARD RULE (the bandleader, request 317): the open menu is seen while the menu line is said; nothing is ringed.
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  // MENU-SEEN (frame review, Dec 23): the sheet is taller than the phone; it's scrolled once so every option is seen.
  R.say(pat, 'reorder');
  await R.sameLabel(pat, ro.locator('.songs-sheet-btn-label'), 'Reorder songs');
  // Request 480 (audio check): 4.0 s without words after this tap; the drag line starts 0.4 s after the list is up.
  // Timing review (34.07 s): one frame of the setlist showed between the menu and the list; the film cuts to the list.
  { const h = { g }; trimNextTap(R, pat, h, async () => { await p.waitForSelector('#ssl .sr .grip', { state: 'visible' }); await p.waitForTimeout(300); });
    await P.quick(pat, ro); g = h.g; }
  await p.waitForSelector('#ssl .sr .grip', { state: 'visible' });
  // Review (Dec 14): the drag itself is shown. Last Call's handle is ringed, then the row lifts and slides up past
  // five songs over about 1.5 s, the way a finger moves it (fingerDrag).
  assert.equal((await p.locator('#ssl .sr').count()), REV1.length, 'twelve songs and the set break');
  const LAST = REV1.indexOf('Last Call');
  assert.match(flat(await p.locator('#ssl .sr').nth(LAST).innerText()), /Last Call/);
  // Lesson band (Dec 24): the app's drag doesn't scroll the list, so the drag must stay on one screen: Last Call is
  // sixth in revision 1, and both it and the first row are on screen as the list opens (checked here).
  const span = await p.evaluate((n) => { const rows = [...document.querySelectorAll('#ssl .sr')], a = rows[0].getBoundingClientRect(), b = rows[n].getBoundingClientRect(), bar = document.getElementById('tb-sets');
    return { first: Math.round(a.top), last: Math.round(b.bottom), bar: bar ? Math.round(bar.getBoundingClientRect().top) : innerHeight }; }, LAST);
  console.log('[TUT-REPUB rows on screen]', JSON.stringify(span));
  assert.ok(span.first >= 0 && span.last <= span.bar, 'TRUTH: the first row and Last Call are both on screen for the drag');
  R.noResultRing('drag', 'the handle is ringed first, then let go while the song is dragged: the move is what to watch');
  R.say(pat, 'drag');
  const grip = p.locator('#ssl .sr .grip').nth(LAST);
  if (RECORD) { await R.spot(pat, p.locator('#ssl .sr').nth(LAST)); await P.hold(pat, 1300); await R.unspot(pat); }   // the whole row: the song and its handle
  await fingerDrag(p, grip, p.locator('#ssl .sr').nth(0), RECORD ? 1500 : 300);   // SHORTCUT: a touch drag sent through DevTools
  assert.match(flat(await p.locator('#ssl .sr').first().innerText()), /Last Call/);
  await P.settle(pat);
  R.say(pat, 'save');
  { const h = { g };
    saveCut(R, pat, h, ([first, src]) => { if (document.querySelector('#ssl .sr .grip') && document.querySelector('#ssl .sr .grip').getClientRects().length) return false; const s = document.querySelector('#sll .setlist-expanded-song'); if (!s || !s.innerText.includes(first)) return false; const t = document.getElementById('app-toast'); return !!t && t.getClientRects().length > 0 && +getComputedStyle(t).opacity > 0.99 && new RegExp(src).test(t.textContent.trim()); }, ['Last Call', '^Setlist order saved$']);
    await P.tap(pat, '#sl-save-order-icon', 'Save order');
    g = h.g;
    await toastLine(R, P, pat, 'saved', /^Setlist order saved$/, null, { within: true }); }
  const kebab = p.locator('.setlist-expanded-kebab').first();
  await kebab.waitFor({ state: 'visible', timeout: 10000 });
  // Rich (Dec 13, no duplicate confirms): the green note's line says it's a draft; no separate "saved as a draft".
  R.say(pat, 'draft2');
  await P.show(pat, p.locator('#sll .slc', { hasText: SET }).first());
  await P.settle(pat);
  R.seg.end(g, pat);

  // ── Sam, before it's sent: still the order Pat sent, and a note that Pat is editing (SETLIST-DRAFT-VISIBLE). ──
  const editing = sp.locator('#sll .slc.expanded-setlist-header .sl-sent[data-sent="editing"]');
  await editing.waitFor({ state: 'visible', timeout: 15000 });
  assert.equal(flat(await editing.innerText()), "Pat is editing — you're seeing revision 1 until the changes are sent.");
  const firstSong = sp.locator('#sll .setlist-expanded-song').first();
  assert.match(flat(await firstSong.innerText()), new RegExp(REV1[0]), 'TRUTH: the song the line names (revision 1\'s opener) opens Sam\'s set');
  assert.ok(L.LINE.samdraft.text.includes(REV1[0]), 'the line names revision 1\'s opener: ' + REV1[0]);
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  // REQUEST 136 (Rich): the order Sam sees and the editing note are two lines, each rung as it's said.
  R.say(sam, 'samdraft');
  await P.show(sam, firstSong);
  await R.until();
  R.say(sam, 'samnote');
  await P.show(sam, sp.locator('#sll .expanded-setlist-header'));   // timing review (59.8 s): the note's own ring cut the line by it; the whole header is ringed
  // NO DEAD AIR: held to the line's end, then straight back to Pat
  R.seg.end(g, sam);
  await J.openTab(sp, 'home', '#home-menu-btn');   // off camera: Sam goes back to Home

  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 600);
  R.say(pat, 'dots2');
  await P.quick(pat, kebab);
  const pub = p.locator('button.songs-sheet-btn', { hasText: 'Publish for the gig' }).first();
  await pub.waitFor({ state: 'visible', timeout: 10000 });
  // Request 345 (Dec 20): the menu line was said earlier in this lesson, so it isn't said again; the menu stays
  // open a moment so the viewer sees it, then the next line taps the item.
  // Take-2/3 reviews: the menu sat still 5.1 s, then 4.2 s. The tap's own hold (P.tap rings the item 1.7 s before
  // tapping) is the moment the menu stays; no settle on top.
  R.say(pat, 'publish');
  // Request 480 (audio check): 4.0 s without words after this tap; the next line starts 0.4 s after the summary is up.
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-pub .pub-summary'); await p.waitForTimeout(400); });
  R.noSaveCut('Publish for the gig opens the sheet; nothing is saved until Publish revision 2');
  await P.tap(pat, pub, 'Publish for the gig', pub.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#oot-pub .pub-summary');
  assert.match(flat(await p.innerText('#oot-pub .pub-summary')), /Last Call moved to the opener/);
  R.say(pat, 'changed');
  // Take-2 review: the box's ring ran through the "What changed" label; the label, then the box's own line.
  await RR.along(pat, 'changed', [[p.locator('#oot-pub .onb-label', { hasText: 'What changed' }).first(), 'What changed'], [p.locator('#oot-pub .pub-summary .ns-line').first(), 'Last Call moved']]);
  await P.settle(pat);
  // Who needs to know (Rich, Dec 13): everyone's ticked to start; a leader can untick someone and send to only some.
  const box = p.locator('#oot-pub .pub-who-box');
  const cnt = box.locator('.ow-count');
  await cnt.waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(flat(await cnt.innerText()), 'All 4 bandmates');
  assert.equal(await box.locator('input.gc-r:checked').count(), 4, 'everyone is ticked to start');
  const rows = box.locator('.ow-row');
  assert.deepEqual((await rows.allInnerTexts()).map((t) => flat(t).split(' ')[0]), JOIN_ORDER, 'the bandmates, in the order said');
  R.say(pat, 'who');
  // ON-SCREEN ORDER (Rich, Dec 13): the names are said in the list's order.
  // Take-4 review: a ring per name was a 0.3 s flash on short names ("Jo"), off the voice; the four names are said
  // in about 1.7 s, so the list is ringed once, as a whole, as they're said.
  await RR.along(pat, 'who', [[p.locator('#oot-pub .onb-label', { hasText: 'Who needs to know' }).first(), 'Who needs to know'], [box.locator('.ow-list'), 'Sam']]);
  const dana = box.locator('.ow-row', { hasText: 'Dana' }).first();
  R.say(pat, 'untick');
  // NO DEAD AIR (4.6 s after a tap at the line's end): Dana's box is rung and cleared as she's named, then the
  // count is rung as "3 of 4" is said.
  const danaBox = dana.locator('input');
  // Take-2 review: the box was cleared 1.2 s before "check mark" was said. Now it's cleared as those words end, and
  // the count is rung as "3 of 4" starts (times by the line's characters, as RR.along does).
  {
    const text = L.LINE.untick.text, d = L.dur('untick');
    if (RECORD) await R.spot(pat, danaBox);
    // Timing review (87.17 s): the tap came 0.4 s late; timed by the measured word now, as the kit's taps are.
    if (RECORD) { R.commit(); const k = text.indexOf('check mark') + 'check mark'.length, e = L.wordEnd ? L.wordEnd('untick', k) : null; await R.until(Math.max(0, (e != null ? e : d * k / text.length) - 0.12) / d, 0); }
    await danaBox.click();
    if (RECORD) { const k = text.indexOf('3 of 4'), e = L.wordStart ? L.wordStart('untick', k) : null; await R.until(Math.max(0, (e != null ? e : d * k / text.length) - 0.1) / d, 0); }
  }
  assert.equal(await danaBox.isChecked(), false);
  assert.equal(flat(await cnt.innerText()), '3 of 4');
  if (RECORD) { await R.spot(pat, cnt); await R.until(); await P.hold(pat, 500); await R.unspot(pat); }   // the new count is seen
  R.say(pat, 'still');
  if (RECORD) await R.spot(pat, box.locator('.ow-list'));
  await P.settle(pat);
  // Rich (Dec 13, no option read-outs): Select all / Select none are not narrated.
  assert.equal(flat(await p.innerText('#oot-pub .pub-save')), 'Publish revision 2');
  R.say(pat, 'send');
  await RR.untilWord(pat, 'send', ' tap');   // the names stay ringed while they're said
  // The green note is said the moment it's up, ringed, and checked still up at the line's end (toastTap).
  { const h = { g };
    saveCut(R, pat, h, ([src]) => { if (document.querySelector('#oot-pub')) return false; const t = document.getElementById('app-toast'); return !!t && t.getClientRects().length > 0 && +getComputedStyle(t).opacity > 0.99 && new RegExp(src).test(t.textContent.trim()); }, ['^Published revision 2 — sent to 3$']);
    await P.tap(pat, '#oot-pub .pub-save', 'Publish revision 2');
    g = h.g;
    await toastLine(R, P, pat, 'sent', /^Published revision 2 — sent to 3$/, null, { within: true }); }
  R.seg.end(g, pat);

  // ── Sam: what moved, Got it. ──
  await sp.waitForFunction(() => /Setlist updated: Pier Street Set \(revision 2\)/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 20000 });
  await artShows(sp);   // rule 7: the filmed Home has its logo and photo
  // Take-2 review: the app's own pop-up for the new notice flashed by as Sam's phone came on. Sam's phone is shown
  // once it has gone (it came while Pat's phone was on screen).
  if (RECORD) {
    await sp.locator('#app-toast').waitFor({ state: 'hidden', timeout: 12000 }).catch(() => {});
    // Take-3 review: the pop-up is its own banner ("Harbor Street Band: Setlist updated…"), still fading for 4 frames.
    await sp.getByText('Harbor Street Band: Setlist updated', { exact: false }).first().waitFor({ state: 'hidden', timeout: 12000 }).catch(() => {});
    await sp.waitForTimeout(400);
  }
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 250);   // review (Dec 14): with Pat's toast held 2.3 s, 600 ms here left 3.6 s with no voice
  R.say(sam, 'sam');
  await P.quick(sam, sp.locator('#oot-home-notices'));
  const it = sp.locator('#oot-notice-sheet .ns-item', { hasText: '(revision 2)' }).first();
  await it.waitFor({ state: 'visible' });
  assert.match(flat(await it.innerText()), /Last Call moved to the opener/);
  R.say(sam, 'rev2');
  // NO RE-WALK (Rich, request 75): Pat's phone already said what moved, so its changes aren't pointed at one by one;
  // take-3 review: one ring on the notice itself while the line names it.
  await RR.along(sam, 'rev2', [[it, 'The notice']]);
  R.say(sam, 'opengig');
  assert.equal(flat(await it.locator('.ns-open').innerText()), 'Open the gig in Harbor Street Band');
  await P.quick(sam, it.locator('.ns-open'));
  await sp.waitForSelector('#oot-gc-box .gc-ack', { timeout: 20000 });
  R.say(sam, 'gotit');
  // What moved is checked here, not pointed at again (request 75), then Got it.
  const moved = sp.locator('#oot-gc-box .gc-mine .gc-line', { hasText: 'Last Call' }).first();
  assert.match(flat(await moved.innerText()), /Last Call moved to the opener/);
  assert.match(flat(await sp.innerText('#oot-gc-box .gc-kicker')), /^SETLIST UPDATED · FROM PAT RIVERA/);
  await R.sameLabel(sam, '#oot-gc-box .gc-ack', 'Got it');
  // The green note is said the moment it's up, ringed, and checked still up at the line's end (toastTap).
  R.noSaveCut('the app answers Got it with its note over the same screen, and the button turns into Acknowledged with it');
  await toastTap(R, P, sam, '#oot-gc-box .gc-ack', 'Got it', 'acked', /^Acknowledged — Pat Rivera can see you got it$/, undefined, { within: true });
  await sp.waitForSelector('#oot-gc-box .gc-acked');
  // Review (Dec 14): Sam sees the new order itself. The gig's View setlist opens the setlist on Setlists.
  R.say(sam, 'view');
  const vsl = sp.locator('#gig-detail-modal.on #r366-gig-setlist');
  await R.sameLabel(sam, vsl.locator('b'), 'View setlist');
  await P.quick(sam, vsl);
  const rowsS = sp.locator('#sll .setlist-expanded-song');
  await sp.waitForFunction((n) => document.querySelectorAll('#sll .setlist-expanded-song').length === n, setTitles('set-pier').length, { timeout: 15000 });
  assert.deepEqual((await rowsS.locator('.setlist-expanded-title').allInnerTexts()).map(flat), setTitles('set-pier'));
  R.say(sam, 'opener');
  await P.show(sam, rowsS.nth(0));   // its ring is gone before the Up next card fades in
  await R.closing(sam, 'next');   // take-2 review: nothing named, so nothing ringed
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-REPUB taps]', JSON.stringify(P.taps()));

  // What it left behind: two published versions, Last Call first in the second; Sam acknowledged both.
  const pubs = Object.values(await listDocs(testEnv, `bands/${B}/setlistPubs`)).sort((a, b) => a.rev - b.rev);
  // The drag on camera gives the fixture's revision 2 (the one every other lesson starts from).
  assert.deepEqual(pubs.map((x) => [x.rev, x.songs.map((s) => s.t)]), [[1, REV1], [2, REV2]]);
  const notes = Object.values(await listDocs(testEnv, `bands/${B}/gigNotices`)).filter((n) => n.kind === 'setlist');
  assert.equal(notes.filter((n) => /revision 1/.test(n.title || '') && n.ackAt).length, 4, 'revision 1: everyone said Got it (history)');
  assert.equal(notes.filter((n) => /revision 2/.test(n.title || '') && n.ackAt).length, 1, 'revision 2: Sam said Got it');
  const r2 = notes.filter((n) => /revision 2/.test(n.title || ''));
  assert.equal(r2.length, 3, 'revision 2 went to the 3 ticked bandmates, not Dana');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, sam: vs }, R);   // the footage and cut plan, kept for a later re-cut (recut-kept.mjs)
  if (RECORD) console.log('[TUT-REPUB cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
