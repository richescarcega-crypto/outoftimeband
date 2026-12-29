// Browser story TUT-PUB (TUT-RECUT lesson 13, Dec 12): "Send the setlist to the band", on two phones, in template 2,
// paced by tutorial-paced.mjs. Made from the first part of the old share-setlist lesson (that test stays for now).
// It starts from the lesson band (lesson-band.mjs): Harbor Street Band with its 44 songs and history, Pier Street Social
// on Saturday Dec 19 and its 12-song Pier Street Set in two sets, not yet sent. Pat is also an Admin in The Low Tide Trio.
// Pat: Home → Setlists → the setlist → ⋮ → Publish for the gig → what's in it and who's told (all 4 ticked) → Publish revision 1.
// Sam: Home → the setlist notice → Open the gig → Got it. Ends: "Next: Change a setlist and send it again."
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
//   - the phones' clock is set by an init script, in the plain run too: to a minute before the revision's time in the
//     shared history (lesson-band.mjs PUBS; request 480, F1), and the band's history is cut there;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut;
//   - footage only (page code; a person would swipe): the ⋮ menu and Sam's song list are glided by easing their scroll
//     position each frame (tutorial-holddim.mjs glide()), the ring moving with the list; each tap that saves or opens a
//     tab is cut to its drawn screen.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, clockScript, trimNextTap, saveCut, imagesReady } from './tutorial-kit.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { toastLine, toastTap, keepCut } from './tutorial-recut.mjs';
import { glide, glideStep, inView } from './tutorial-holddim.mjs';
import { lessonBand, SETLISTS, setRows, setTitles, BANDS, CAST, PUBS, PIER } from './lesson-band.mjs';

const SET = SETLISTS.find((x) => x.rid === 'set-pier').name;   // Pier Street Set
const SONGS = setTitles('set-pier', 1);                        // unsent: revision 1's order, 12 songs
const JOIN_ORDER = BANDS.harbor.members.slice(1).map((k) => CAST[k].name.split(' ')[0]);   // Sam, Eli, Jo, Dana

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('publish-setlist', { v2: true });

/** The ⋮ menu seen to its last option and back (MENU-SEEN, Dec 23), glided as in stage-setlist (its take-22 review):
 *  the shared scrollMenuThrough's wheel steps stuttered, and at the very end of the scroll clipped words of the first
 *  option showed above the sheet's rounded top (CHECKLIST MENU-SCROLL-TOP-CLIP, being fixed in the app). The glide stops
 *  11 px short of the end (the menu's 12 px bottom padding), with the last option still wholly in view, so the clipped
 *  words can't show whichever build is filmed. Footage only (page code; a person would swipe). */
async function glideMenuThrough(p, anyItem, record) {
  const lastItem = anyItem.locator('xpath=../*[contains(@class,"songs-sheet-btn")][last()]');
  const vh0 = p.viewportSize().height, lb0 = await lastItem.boundingBox();
  if (lb0 && lb0.y + lb0.height <= vh0 + 1) { if (record) await p.waitForTimeout(400); return false; }   // it fits
  if (record) await p.waitForTimeout(250);
  // How far the menu's scroll area is from its very end (its scroll area: the nearest parent that scrolls).
  const toEnd = () => lastItem.evaluate((el) => { let sc = el.parentElement; for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; } return sc && sc !== document.body ? { max: sc.scrollHeight - sc.clientHeight, left: Math.round(sc.scrollHeight - sc.clientHeight - sc.scrollTop) } : null; });
  const m0 = await toEnd(), end = m0 ? m0.max - 11 : null;
  assert.ok(end != null && end > 0, 'the menu scrolls');
  const down = await glide(p, lastItem, { ms: record ? 650 : 120, to: end });
  await glideStep(p, record, 'TUT-PUB', 'menu down');
  if (record) await p.waitForTimeout(600);
  const left = (await toEnd()).left;
  assert.ok(await inView(lastItem), 'the menu\'s last option is wholly in view');
  assert.ok(left >= 8, 'TAKE-22: the menu stops short of its very end: ' + left);
  const up = await glide(p, lastItem, { ms: record ? 650 : 120, to: 0 });
  await glideStep(p, record, 'TUT-PUB', 'menu up');
  console.log('[TUT-PUB menu glide px]', down, up, 'short of the end', left);
  return true;
}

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

/** The song list is drawn again just after it opens: true once it has stayed put 0.8 s. */
async function songsStill(page) {
  for (let i = 0; i < 15; i++) if (await page.evaluate(async () => {
    const rows = document.querySelectorAll('#sll .setlist-expanded-song'), last = rows[rows.length - 1];
    if (!last) return false;
    await new Promise((r) => setTimeout(r, 800));
    return last.isConnected && document.querySelectorAll('#sll .setlist-expanded-song').length === rows.length;
  })) return true;
  return false;
}

test('TUT-PUB Send the setlist to the band: Pat publishes the setlist for the gig; Sam opens the notice and says Got it', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  /** The kit's RR.along word timing (each ring on its own word's measured start), as stage-setlist's ringAlong, but the last ring
   *  stays up (no dim lift) for the next line's first ring or tap to take over. */
  const ringAlong = async (id, pairs) => {
    const text = L.LINE[id].text; let from = 0;
    const at = pairs.map(([, w]) => { const i = text.indexOf(w, from); assert.ok(i >= 0, `"${id}" says "${w}"`); from = i + w.length; return i; });
    for (const [l] of pairs) await l.waitFor({ state: 'visible', timeout: 15000 });
    if (!RECORD) return;
    const d = L.dur(id), start = (i) => { const w = L.wordStart ? L.wordStart(id, i) : null; return w != null ? w : d * i / text.length; };
    for (let k = 0; k < pairs.length; k++) { if (k) await R.until(Math.max(0, start(at[k]) - 0.05) / d, 0); await R.spot(pat, pairs[k][0]); }
    await R.until(1, 0);
  };
  const init = L.INIT;   // every phone, filmed or not: the kit's clock and the New here? banner dismissed (kit 8a1f457)
  const pat = await J.phone('TUTPUB-pat', [], L.INIT + '\n' + clockScript(PUBS.rev1), L.VCTX);   // request 480 (F1): filmed at revision 1's time
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTPUB-sam', [], L.INIT + '\n' + clockScript(PUBS.rev1), L.VCTX);   // request 480 (F1): filmed at revision 1's time
  sam.t0 = Date.now();
  const sp = sam.page;
  void init;
  const { bands } = await lessonBand(J, testEnv, { pat, sam }, { without: ['set-pier:pub'], at: PUBS.rev1, gigs: { pier: { loadin: PIER.bookedLoadin } } });   // Pier Street Set not yet sent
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
  // Take-4 review (Dec 24): Setlists was ringed under the opener, which doesn't name it, then went dark 2.2 s before its
  // own line. Nothing is ringed under the opener (as book-gig); Setlists is ringed as its own line starts and stays
  // ringed to its tap.
  R.say(pat, 'hook');
  await P.settle(pat);
  R.say(pat, 'sets');
  { const h = { g }; trimNextTap(R, pat, h, async () => { await p.locator('#sll .slc', { hasText: SET }).first().waitFor({ state: 'visible', timeout: 15000 }); await imagesReady(p); await p.waitForTimeout(150); });
    if (RECORD) await R.spot(pat, p.locator('#tb-sets'));
    await P.quick(pat, p.locator('#tb-sets')); g = h.g; }
  const card = p.locator('#sll .slc', { hasText: SET }).first();
  await card.waitFor({ state: 'visible', timeout: 15000 });
  R.say(pat, 'open');
  assert.equal(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')), false, 'the setlist starts closed, so the open line is a real tap');
  await P.quick(pat, card);
  await p.locator('.setlist-expanded-kebab').first().waitFor({ state: 'visible', timeout: 10000 });
  // Publishing needs a linked gig (js/oot-app.js _ootOpenPublish): the setlist's own gig line shows it.
  { const gl = p.locator('#sll .expanded-setlist-header .sl-gig-line'); assert.match(flat(await gl.innerText()), /Pier Street/, 'TRUTH: the setlist is linked to the gig');
    R.say(pat, 'linked'); await R.show(pat, gl); await R.settle(); }
  // Review (Dec 14): the draft lines are gone (nothing on Pat's screen shows a draft); the next lesson shows it on Sam's.
  R.say(pat, 'dots');
  // Timing review (27.0 s): the menu was still scrolling when "Tap Publish" was said, so its ring and tap came 1.7 s
  // late. The menu is now seen to its end and back in the tap's own hold, before the next line starts.
  const pubB = p.locator('button.songs-sheet-btn', { hasText: 'Publish for the gig' }).first();
  R.afterNextTap(async () => { await pubB.waitFor({ state: 'visible', timeout: 10000 }); await glideMenuThrough(p, pubB, RECORD); });
  await P.quick(pat, p.locator('.setlist-expanded-kebab').first());
  if (!RECORD) { await pubB.waitFor({ state: 'visible', timeout: 10000 }); await glideMenuThrough(p, pubB, false); }
  const pub = p.locator('button.songs-sheet-btn', { hasText: 'Publish for the gig' }).first();
  await pub.waitFor({ state: 'visible', timeout: 10000 });
  // HARD RULE (the bandleader, request 317): the open menu is seen while the menu line is said; nothing is ringed.
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  // Frame review (Dec 23, HARD RULE 1): the sheet is taller than the phone, so its last options (Delete setlist…) were
  // never seen. While the menu line is said, the sheet is scrolled down once and back (as a finger would: SHORTCUT,
  // the mouse wheel), so every option is on screen at some point; nothing is ringed.
  // Take-4 review (Gate F 21): only owners and admins can publish; the line says so, as other lessons do.
  R.say(pat, 'publish'); R.commit();   // TS-QUIET (request 477): the voice starts now, over the still menu
  assert.ok(L.LINE.publish.text.startsWith('Only owners and admins can publish.'), 'the publish line says who can publish');
  // Request 480 (audio check): 4.2 s without words after this tap (the 2 s hold, then the sheet); the next line now
  // starts 0.4 s after the sheet's summary is up.
  R.noSaveCut('Publish for the gig opens the sheet; nothing is saved until Publish revision 1');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-pub .pub-summary'); await p.waitForTimeout(400); });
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
  // Take-4 review (Dec 24): the dim lifted for a moment between "…12 songs." and "Under Who needs to know…"; the last
  // ring now stays up and is handed straight to the next line's first ring, and from there to Publish revision 1.
  await ringAlong('summary', [[p.locator('#oot-pub .onb-label', { hasText: 'What changed' }).first(), 'What changed'], [p.locator('#oot-pub .pub-summary .ns-line').first(), 'First published version']]);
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
  await ringAlong('who', [[p.locator('#oot-pub .onb-label', { hasText: 'Who needs to know' }).first(), 'Who needs to know'], [box.locator('.ow-list'), 'all 4 bandmates']]);
  assert.equal(flat(await p.innerText('#oot-pub .pub-save')), 'Publish revision 1');
  await P.hold(pat, 300);
  R.say(pat, 'send');
  // Timing review (43.6 s): the dim held from the tap showed a dark page with nothing lit for 0.93 s. The film now cuts
  // from the tap to the setlist with the green note up (TAKE-QA S).
  { const h = { g };
    saveCut(R, pat, h, ([src]) => { if (document.querySelector('#oot-pub')) return false; const t = document.getElementById('app-toast'); return !!t && t.getClientRects().length > 0 && +getComputedStyle(t).opacity > 0.99 && new RegExp(src).test(t.textContent.trim()); }, ['^Published revision 1 — sent to 4$']);
    await P.tap(pat, '#oot-pub .pub-save', 'Publish revision 1');
    g = h.g;
    await toastLine(R, P, pat, 'sent', /^Published revision 1 — sent to 4$/, null, { within: true }); }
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
  R.noSaveCut('the app answers Got it with its note over the same screen, and the button turns into Acknowledged with it');
  await toastTap(R, P, sam, '#oot-gc-box .gc-ack', 'Got it', 'acked', /^Acknowledged — Pat Rivera can see you got it$/, undefined, { within: true });
  await sp.waitForSelector('#oot-gc-box .gc-acked');
  // Sam sees the songs themselves: the gig's View setlist opens the setlist on Setlists.
  R.say(sam, 'view');
  const vsl = sp.locator('#gig-detail-modal.on #r366-gig-setlist');
  await R.sameLabel(sam, vsl.locator('b'), 'View setlist');
  // Take of Dec 28: the list was glided under its ring, and the ring's sides cut through songs on their way past. The film
  // cuts from the tap to the settled list; it is glided to its end with nothing ringed; then the songs on screen are ringed.
  { const h = { g }; trimNextTap(R, sam, h, async () => { await sp.waitForFunction((n) => document.querySelectorAll('#sll .setlist-expanded-song').length === n, SONGS.length, { timeout: 15000 }); await songsStill(sp); await imagesReady(sp); });
    await P.quick(sam, vsl); g = h.g; }
  const rowsS = sp.locator('#sll .setlist-expanded-song');
  await sp.waitForFunction((n) => document.querySelectorAll('#sll .setlist-expanded-song').length === n, SONGS.length, { timeout: 15000 });
  assert.deepEqual((await rowsS.locator('.setlist-expanded-title').allInnerTexts()).map(flat), SONGS);
  assert.match(flat(await sp.innerText('#sll')), /SET 2/, 'the set break shows');
  const list = rowsS.first().locator('xpath=..'), lastSong = rowsS.last(), brk = sp.locator('#sll .setlist-expanded-break', { hasText: /^Set 2$/i }).first();
  // The plain run on the committed build caught the list being drawn again just after it opened (the rows checked were
  // no longer on the page, so the glide had nothing to move): the songs line waits until the list has stayed put 0.8 s.
  const still = await songsStill(sp);
  assert.ok(still, 'the song list stops being redrawn');
  console.log('[TUT-PUB songs glide px]', await glide(sp, lastSong, { margin: 24, ms: RECORD ? 1100 : 100, maxMs: 1400 }));
  await glideStep(sp, RECORD, 'TUT-PUB', 'songs');
  assert.ok(await lastSong.evaluate((el) => el.isConnected && el.getBoundingClientRect().height > 0) && await inView(lastSong), 'TRUTH: the 12th song is on screen while the songs line is said');
  assert.equal(flat(await lastSong.locator('.setlist-expanded-title').innerText()), SONGS[SONGS.length - 1]);
  assert.ok(await brk.evaluate((el) => el.isConnected && el.getBoundingClientRect().height > 0) && await inView(brk), 'TRUTH: the Set 2 break is on screen with the last songs');
  R.say(sam, 'songs');
  // Every song on screen in one ring, then the Set 2 break in its own (request 480, S10), each as it's said.
  const seen = []; for (const x of await rowsS.all()) if (await inView(x)) seen.push(x);
  await RR.along(sam, 'songs', [[[seen[0], seen[seen.length - 1]], 'Sam sees the songs'], [brk, 'where Set 2']], 0);   // off as the words end, before the Up next card
  if (RECORD) { await sp.evaluate(() => window.__spot(null, true)); await sp.waitForTimeout(450); }   // the ring is gone before the Up next card fades in
  await R.closing(sam, 'next');   // take-4 review: nothing named, nothing ringed (and no jump back to the list's top)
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
