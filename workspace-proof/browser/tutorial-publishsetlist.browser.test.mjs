// Browser story TUT-PUB (TUT-RECUT lesson 13, Dec 12): "Send the setlist to the band", on two phones, in template 2,
// paced by tutorial-paced.mjs. Made from the first part of the old share-setlist lesson (that test stays for now).
// It starts from the lesson band (lesson-band.mjs): Harbor Street Band with its 44 songs and history, Pier Street Social
// on Saturday Dec 19 and its 12-song Pier Street Set in two sets, not yet sent. Pat is also an Admin in The Low Tide Trio.
// Pat: Home → Setlists → the setlist → ⋮ → Publish for the gig → what's in it and who's told (all 4 ticked) → Publish revision 1.
// Sam: Home → the setlist notice → Open the gig → Got it. Ends: "Next: Change a sent setlist and send it again."
//
// It also proves what it shows: the published version holds the twelve songs in order, and Sam's Got it is stored.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, gigs, the unsent Pier Street Set, pay, chat, contacts) is written straight
//     to the emulator database with admin access (lesson-band.mjs seedHistory);
//   - the roster's join-order stamps are rewritten in join order (Sam, Eli, Jo, Dana) with an admin write to the
//     emulator (lesson-band.mjs joinOrder): the test clock gives each joining phone its own 'now';
//     the invitation links are handed between phones by the test; Eli, Jo, Dana and Maya join on phones that are closed
//     straight after; the logos and photos are handed to the pickers with setInputFiles;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, clockScript, CLOCK } from './tutorial-kit.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { toastTap, keepCut, scrollMenuThrough } from './tutorial-recut.mjs';
import { lessonBand, SETLISTS, setRows, setTitles, BANDS, CAST } from './lesson-band.mjs';

const SET = SETLISTS.find((x) => x.rid === 'set-pier').name;   // Pier Street Set
const SONGS = setTitles('set-pier', 1);                        // unsent: revision 1's order, 12 songs
const JOIN_ORDER = BANDS.harbor.members.slice(1).map((k) => CAST[k].name.split(' ')[0]);   // Sam, Eli, Jo, Dana

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('publish-setlist', { v2: true });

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

test('TUT-PUB Send the setlist to the band: Pat publishes the setlist for the gig; Sam opens the notice and says Got it', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = L.INIT;   // every phone, filmed or not: the kit's clock and the New here? banner dismissed (kit 8a1f457)
  const pat = await J.phone('TUTPUB-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTPUB-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  void init;
  const { bands } = await lessonBand(J, testEnv, { pat, sam }, { without: ['set-pier:pub'] });   // Pier Street Set not yet sent
  const B = bands.harbor;
  // Language review (request 410): the "open" line taps the setlist, so it starts closed, as Setlists opens
  // (SHORTCUT: closed off camera, before the video starts, as in the republish lesson).
  await J.openTab(p, 'sets', '#sll');
  { const c0 = p.locator('#sll .slc', { hasText: SET }).first(); await c0.waitFor({ state: 'visible', timeout: 15000 });
    if (await c0.evaluate((el) => el.classList.contains('expanded-setlist-header'))) await c0.click(); }
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  if (RECORD) await p.waitForTimeout(6500);   // the toasts have gone

  // ── Pat publishes. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'hook');
  await P.show(pat, p.locator('#tb-sets'));   // rule 18: the opening rings the button the next line taps
  await P.settle(pat);
  R.say(pat, 'sets');
  await P.quick(pat, p.locator('#tb-sets'));
  const card = p.locator('#sll .slc', { hasText: SET }).first();
  await card.waitFor({ state: 'visible', timeout: 15000 });
  R.say(pat, 'open');
  assert.equal(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')), false, 'the setlist starts closed, so the open line is a real tap');
  await P.quick(pat, card);
  await p.locator('.setlist-expanded-kebab').first().waitFor({ state: 'visible', timeout: 10000 });
  // Review (Dec 14): the draft lines are gone (nothing on Pat's screen shows a draft); the next lesson shows it on Sam's.
  R.say(pat, 'dots');
  await P.quick(pat, p.locator('.setlist-expanded-kebab').first());
  const pub = p.locator('button.songs-sheet-btn', { hasText: 'Publish for the gig' }).first();
  await pub.waitFor({ state: 'visible', timeout: 10000 });
  // HARD RULE (the bandleader, request 317): the open menu is seen while the menu line is said; nothing is ringed.
  R.say(pat, 'menu');
  // Frame review (Dec 23, HARD RULE 1): the sheet is taller than the phone, so its last options (Delete setlist…) were
  // never seen. While the menu line is said, the sheet is scrolled down once and back (as a finger would: SHORTCUT,
  // the mouse wheel), so every option is on screen at some point; nothing is ringed.
  await scrollMenuThrough(p, pub, null, RECORD);
  await P.settle(pat);
  R.say(pat, 'publish');
  await P.tap(pat, pub, 'Publish for the gig', pub.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#oot-pub .pub-summary');
  assert.match(flat(await p.innerText('#oot-pub .pub-summary')), new RegExp(`First published version: ${SONGS.length} songs`));
  for (const n of ['Sam Okafor', 'Eli Brooks', 'Jo Marsh', 'Dana Reyes']) assert.match(flat(await p.innerText('#oot-pub')), new RegExp(n));
  assert.equal(await p.locator('#oot-pub .gc-r:checked').count(), 4, 'everyone is ticked');
  assert.equal(flat(await p.innerText('#oot-pub .pub-summary')), `First published version: ${SONGS.length} songs`, 'TRUTH: the count the summary line says');
  R.say(pat, 'summary');
  // Frame review (Dec 23): the ring had cut through the "What changed" heading as it was named: heading, then the box.
  // Take-2 review: the box's ring still covered the heading's lower half, so the box's own line is ringed instead
  // (it sits inside the box's padding, clear of the heading), each as its words are said.
  await RR.along(pat, 'summary', [[p.locator('#oot-pub .onb-label', { hasText: 'What changed' }).first(), 'What changed'], [p.locator('#oot-pub .pub-summary .ns-line').first(), 'first published version']]);
  // Who needs to know (Rich, Dec 13): everyone's ticked to start; unticking is taught in the next lesson.
  const box = p.locator('#oot-pub .pub-who-box');
  assert.equal(flat(await box.locator('.ow-count').innerText()), 'All 4 bandmates');
  // ON-SCREEN ORDER (Rich, Dec 13): the bar (count, Select all, Select none), then each bandmate, top to bottom.
  const rows = box.locator('.ow-row');
  assert.deepEqual((await rows.allInnerTexts()).map((t) => flat(t).split(' ')[0]), JOIN_ORDER, 'the bandmates, in the order said');
  // Review (Dec 14): one ring on the list and one line; Select all and Select none aren't read out (no option tours).
  R.say(pat, 'who');
  // Frame review (Dec 23): the line names the count first, so the count row is ringed, then the list.
  // Take-2 review: each ring as its words are said: the heading, the count, then the checked list.
  await RR.along(pat, 'who', [[p.locator('#oot-pub .onb-label', { hasText: 'Who needs to know' }).first(), 'Who needs to know'], [box.locator('.ow-count'), 'all 4 bandmates'], [box.locator('.ow-list'), 'checked']]);
  assert.equal(flat(await p.innerText('#oot-pub .pub-save')), 'Publish revision 1');
  R.say(pat, 'send');
  await toastTap(R, P, pat, '#oot-pub .pub-save', 'Publish revision 1', 'sent', /^Published revision 1 — sent to 4$/);
  R.seg.end(g, pat);

  // ── Sam: Got it. ──
  await sp.waitForFunction(() => /New setlist: Pier Street Set \(revision 1\)/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 20000 });
  await artShows(sp);   // rule 7: the filmed Home has its logo and photo
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'sam');
  await P.quick(sam, sp.locator('#oot-home-notices'));
  const it = sp.locator('#oot-notice-sheet .ns-item', { hasText: '(revision 1)' }).first();
  await it.waitFor({ state: 'visible' });
  assert.match(flat(await it.innerText()), /New setlist: Pier Street Set \(revision 1\)/);
  R.say(sam, 'opengig');
  assert.equal(flat(await it.locator('.ns-open').innerText()), 'Open the gig in Harbor Street Band');
  await P.quick(sam, it.locator('.ns-open'));
  await sp.waitForSelector('#oot-gc-box .gc-ack', { timeout: 20000 });
  R.say(sam, 'gotit');
  assert.match(flat(await sp.innerText('#oot-gc-box .gc-kicker')), /^NEW SETLIST · FROM PAT RIVERA/);
  await R.sameLabel(sam, '#oot-gc-box .gc-ack', 'Got it');
  // The green note is said the moment it's up, ringed, and checked still up at the line's end (toastTap).
  await toastTap(R, P, sam, '#oot-gc-box .gc-ack', 'Got it', 'acked', /^Acknowledged — Pat Rivera can see you got it$/);
  await sp.waitForSelector('#oot-gc-box .gc-acked');
  // Sam sees the songs themselves: the gig's View setlist opens the setlist on Setlists.
  R.say(sam, 'view');
  const vsl = sp.locator('#gig-detail-modal.on #r366-gig-setlist');
  await R.sameLabel(sam, vsl.locator('b'), 'View setlist');
  await P.quick(sam, vsl);
  const rowsS = sp.locator('#sll .setlist-expanded-song');
  await sp.waitForFunction((n) => document.querySelectorAll('#sll .setlist-expanded-song').length === n, SONGS.length, { timeout: 15000 });
  assert.deepEqual((await rowsS.locator('.setlist-expanded-title').allInnerTexts()).map(flat), SONGS);
  assert.match(flat(await sp.innerText('#sll')), /SET 2/, 'the set break shows');
  R.say(sam, 'songs');
  // Review (Dec 14): one ring on the whole list (songs and the set break), not a two-song tour.
  await R.showEach(sam, [rowsS.first().locator('xpath=..')], 2500);
  await R.closing(sam, 'next', sp.locator('#sll .slc').first());
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-PUB taps]', JSON.stringify(P.taps()));

  // What it left behind: one published version with the four songs; Sam's Got it.
  const pubs = Object.values(await listDocs(testEnv, `bands/${B}/setlistPubs`));
  assert.deepEqual(pubs.map((x) => [x.rev, x.songs.map((s) => s.t)]), [[1, setRows('set-pier', 1)]]);
  const notes = Object.values(await listDocs(testEnv, `bands/${B}/gigNotices`)).filter((n) => n.kind === 'setlist');
  assert.equal(notes.length, 4, 'one notice for each of the four musicians');
  assert.equal(notes.filter((n) => n.ackAt).length, 1, 'Sam said Got it');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 8000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, sam: vs }, R);   // the footage and cut plan, kept for a later re-cut (recut-kept.mjs)
  if (RECORD) console.log('[TUT-PUB cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
