// Browser story TUT-REPUB (TUT-RECUT lesson 14, Dec 12): "Change the order and send it again", on two phones, in
// template 2, paced by tutorial-paced.mjs. Made from the middle of the old share-setlist lesson and the end of the old
// build-setlist lesson (those tests stay for now). Harbor Street Band has its five people, logo and band photo, four
// songs, the gig Pier Street Social on Saturday Dec 19 and its setlist Pier Street Set, published once and acknowledged
// by Sam (all off camera: tutorial-setlistband.mjs).
// Pat: Setlists → the setlist → ⋮ → Reorder songs → drag Last Call to the top → Save order → ⋮ → Publish for the gig →
// "Last Call moved to the opener" → Who needs to know (all 4 ticked; Dana unticked: 3 of 4) → Publish revision 2. Sam: Home → the notice says what moved → Open the gig → Got it.
// Ends: Sam taps View setlist and sees Last Call open the set; "Next: It's gig day: what do I open?"
//
// It also proves what it shows: the second published version opens with Last Call, and Sam's Got it is stored.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the band, songs, gig and setlist are made off camera through the app's own screens (tutorial-setlistband.mjs);
//   - the roster's join-order stamps are rewritten in join order (Sam, Ed, Jo, Dana) with an admin write to the emulator
//     (joinOrder): the test clock gives each joining phone its own 'now', so the Who list would come out in a random order;
//     the invitation links are handed between phones by the test; Ed, Jo and Dana join on phones that are closed
//     straight after; the logo and band photo are set with setInputFiles; the gig is chosen with selectOption; the
//     first version is published and acknowledged off camera, through the same screens the lesson before shows;
//   - the reorder is a touch drag on the grip sent through the browser's DevTools protocol (fingerDrag: a finger on a phone);
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast, dragSong, isSuccess } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, clockScript, CLOCK } from './tutorial-kit.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { toastTap, keepCut, scrollMenuThrough } from './tutorial-recut.mjs';
import { SET, SONGS, setlistBand, publishOff, gotItOff, joinOrder, JOIN_ORDER, fingerDrag } from './tutorial-setlistband.mjs';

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
  const pat = await J.phone('TUTREPUB-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTREPUB-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await setlistBand(J, pat, sam, init);
  await joinOrder(testEnv);   // the roster in join order (see tutorial-setlistband.mjs)
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await publishOff(J, p, 1);
  await gotItOff(J, sp, 1);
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
  R.say(pat, 'hook');
  await P.show(pat, p.locator('#tb-sets'));   // rule 18: the opening rings the button the next line taps
  await P.settle(pat);
  R.say(pat, 'tab');
  await P.quick(pat, p.locator('#tb-sets'));
  await card.waitFor({ state: 'visible', timeout: 15000 });
  R.say(pat, 'open');
  if (await card.evaluate((el) => el.classList.contains('expanded-setlist-header'))) await P.show(pat, card);
  else await P.quick(pat, card);
  await p.locator('.setlist-expanded-kebab').first().waitFor({ state: 'visible', timeout: 10000 });
  R.say(pat, 'dots');
  await P.quick(pat, p.locator('.setlist-expanded-kebab').first());
  const ro = p.locator('button.songs-sheet-btn', { hasText: /Reorder songs/ }).first();
  await ro.waitFor({ state: 'visible', timeout: 10000 });
  // HARD RULE (the bandleader, request 317): the open menu is seen while the menu line is said; nothing is ringed.
  R.say(pat, 'menu');
  // MENU-SEEN (frame review, Dec 23): the sheet is taller than the phone; it's scrolled once so every option is seen.
  await scrollMenuThrough(p, ro, null, RECORD);
  await P.settle(pat);
  R.say(pat, 'reorder');
  await R.sameLabel(pat, ro.locator('.songs-sheet-btn-label'), 'Reorder songs');
  await P.quick(pat, ro);
  await p.waitForSelector('#ssl .sr .grip', { state: 'visible' });
  // Review (Dec 14): the drag itself is shown. Last Call's handle is ringed, then the row lifts and slides up past
  // the set break and three songs over about 1.5 s, the way a finger moves it (fingerDrag).
  assert.equal((await p.locator('#ssl .sr').count()), 5, 'four songs and the set break');
  assert.match(flat(await p.locator('#ssl .sr').nth(4).innerText()), /Last Call/);
  R.say(pat, 'drag');
  const grip = p.locator('#ssl .sr .grip').nth(4);
  if (RECORD) { await R.spot(pat, grip); await P.hold(pat, 1300); await R.unspot(pat); }
  await fingerDrag(p, grip, p.locator('#ssl .sr').nth(0), RECORD ? 1500 : 300);   // SHORTCUT: a touch drag sent through DevTools
  assert.match(flat(await p.locator('#ssl .sr').first().innerText()), /Last Call/);
  await P.settle(pat);
  R.say(pat, 'save');
  await toastTap(R, P, pat, '#sl-save-order-icon', 'Save order', 'saved', /^Setlist order saved$/);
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
  assert.match(flat(await firstSong.innerText()), new RegExp(SONGS[0][0]));
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  // REQUEST 136 (Rich): the order Sam sees and the editing note are two lines, each rung as it's said.
  R.say(sam, 'samdraft');
  await P.show(sam, firstSong);
  await R.until();
  R.say(sam, 'samnote');
  await P.show(sam, editing);   // NO DEAD AIR: held to the line's end, then straight back to Pat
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
    const text = L.LINE.untick.text, d = L.dur('untick'), t0 = Date.now();
    const atEnd = (w) => t0 + d * 1000 * (text.indexOf(w) + w.length) / text.length, atStart = (w) => t0 + (d * text.indexOf(w) / text.length - 0.25) * 1000;
    if (RECORD) await R.spot(pat, danaBox);
    if (RECORD) { const w = atEnd('check mark') - Date.now(); if (w > 0) await p.waitForTimeout(w); }
    await danaBox.click();
    if (RECORD) { const w = atStart('3 of 4') - Date.now(); if (w > 0) await p.waitForTimeout(w); }
  }
  assert.equal(await danaBox.isChecked(), false);
  assert.equal(flat(await cnt.innerText()), '3 of 4');
  if (RECORD) { await R.spot(pat, cnt); await R.until(); await P.hold(pat, 500); await R.unspot(pat); }   // the new count is seen
  R.say(pat, 'still');
  await R.showEach(pat, [box.locator('.ow-list')]);
  // Rich (Dec 13, no option read-outs): Select all / Select none are not narrated.
  assert.equal(flat(await p.innerText('#oot-pub .pub-save')), 'Publish revision 2');
  R.say(pat, 'send');
  // The green note is said the moment it's up, ringed, and checked still up at the line's end (toastTap).
  await toastTap(R, P, pat, '#oot-pub .pub-save', 'Publish revision 2', 'sent', /^Published revision 2 — sent to 3$/);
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
  await toastTap(R, P, sam, '#oot-gc-box .gc-ack', 'Got it', 'acked', /^Acknowledged — Pat Rivera can see you got it$/);
  await sp.waitForSelector('#oot-gc-box .gc-acked');
  // Review (Dec 14): Sam sees the new order itself. The gig's View setlist opens the setlist on Setlists.
  R.say(sam, 'view');
  const vsl = sp.locator('#gig-detail-modal.on #r366-gig-setlist');
  await R.sameLabel(sam, vsl.locator('b'), 'View setlist');
  await P.quick(sam, vsl);
  const rowsS = sp.locator('#sll .setlist-expanded-song');
  await sp.waitForFunction(() => document.querySelectorAll('#sll .setlist-expanded-song').length === 4, null, { timeout: 15000 });
  assert.deepEqual((await rowsS.locator('.setlist-expanded-title').allInnerTexts()).map(flat), ['Last Call', 'Harbor Lights', 'Midnight Ferry', 'Salt Road']);
  R.say(sam, 'opener');
  await R.showEach(sam, [rowsS.nth(0)]);
  await R.closing(sam, 'next');   // take-2 review: nothing named, so nothing ringed
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-REPUB taps]', JSON.stringify(P.taps()));

  // What it left behind: two published versions, Last Call first in the second; Sam acknowledged both.
  const pubs = Object.values(await listDocs(testEnv, `bands/${B}/setlistPubs`)).sort((a, b) => a.rev - b.rev);
  assert.deepEqual(pubs.map((x) => [x.rev, x.songs.map((s) => s.t)]), [[1, ['Harbor Lights', 'Midnight Ferry', 'Set 2', 'Salt Road', 'Last Call']], [2, ['Last Call', 'Harbor Lights', 'Midnight Ferry', 'Set 2', 'Salt Road']]]);
  const notes = Object.values(await listDocs(testEnv, `bands/${B}/gigNotices`)).filter((n) => n.kind === 'setlist');
  assert.equal(notes.filter((n) => n.ackAt).length, 2, 'Sam said Got it to both');
  const r2 = notes.filter((n) => /revision 2/.test(n.title || ''));
  assert.equal(r2.length, 3, 'revision 2 went to the 3 ticked bandmates, not Dana');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, sam: vs }, R);   // the footage and cut plan, kept for a later re-cut (recut-kept.mjs)
  if (RECORD) console.log('[TUT-REPUB cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
