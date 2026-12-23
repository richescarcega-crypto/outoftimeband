// Browser story TUT-STAGE (TUT-RECUT lesson 15, Dec 12; re-taken Dec 14): "Print or share a setlist" (Help's title), in
// template 2, paced by tutorial-paced.mjs. Harbor Street Band has its five people, logo and band photo, four songs, the
// gig Pier Street Social on Saturday Dec 19 and its setlist Pier Street Set with its set break, sent to the band, then
// reordered (Last Call first) and sent again as revision 2 (all off camera: tutorial-setlistband.mjs).
// Pat (a Bandleader lesson): Home → Setlists → the setlist → ⋮ → Stage setlist → Version, Layout, Include, the page's
// revision, Print and the download buttons → Phone → the X → ⋮ → Share setlist → the message and its nine buttons.
// Ends: "Next: Your band's calendar."
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the band, songs, gig and setlist are made off camera through the app's own screens (tutorial-setlistband.mjs);
//     the invitation links are handed between phones by the test; Ed, Jo and Dana join on phones that are closed
//     straight after; the logo and band photo are set with setInputFiles; the gig is chosen with selectOption; the
//     setlist is published, reordered (a touch drag sent through DevTools: fingerDrag) and published again off camera,
//     through the screens the lessons "Send the setlist to the band" and "Change the order and send it again" show;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - nothing is sent from the share sheet: the line points at its choices;
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { keepCut, scrollMenuThrough } from './tutorial-recut.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, clockScript, CLOCK, CTX2 } from './tutorial-kit.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { SET, SONGS, setlistBand, publishOff, gotItOff, reorderOff } from './tutorial-setlistband.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('stage-setlist', { v2: true });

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

test('TUT-STAGE Print or share a setlist: Pat opens the stage setlist of revision 2, its choices top to bottom, the phone layout, then the share sheet and its nine buttons', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = L.INIT;   // every phone, filmed or not: the kit's clock and the New here? banner dismissed (kit 8a1f457)
  // Review (Dec 14): filmed on Pat's phone (a Bandleader lesson in Help), with revision 2, the order the lesson before
  // sent (Last Call opens the set). Sam's phone only joins the band and is closed, off camera.
  // The stand-in navigator.share (the kit's FOOTAGE2, recorded runs only) is added to plain runs too, so both show
  // Other apps… (a desktop browser has no share menu; a phone does). Shortcut a musician can't take: named in the kit.
  const SHARE = "if (!navigator.share) navigator.share = function () { return Promise.resolve(); };";
  const pat = await J.phone('TUTSTAGE-pat', [], RECORD ? L.INIT : L.INIT + '\n' + SHARE, L.VCTX);   // the filmed phone: Pat's
  pat.t0 = Date.now();
  const sp = pat.page;
  sp.on('dialog', (x) => x.dismiss().catch(() => {}));
  const other = await J.phone('TUTSTAGE-sam', [], init, CTX2);   // Sam's, off camera
  await setlistBand(J, pat, other, init);
  await publishOff(J, sp, 1);
  await gotItOff(J, other.page, 1);
  await reorderOff(J, sp);
  await publishOff(J, sp, 2);
  await other.ctx.close();
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);   // rule 7: the filmed Home has its logo and photo
  if (RECORD) await sp.waitForTimeout(6500);   // the toasts have gone


  const g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  // Review r1 (Dec 17): one opening line, then the tap (REQUEST 220: a few of the many ways are shown).
  R.say(pat, 'hook');
  await P.tap(pat, '#tb-sets', 'Setlists');
  const card = sp.locator('#sll .slc', { hasText: SET }).first();
  await card.waitFor({ state: 'visible', timeout: 15000 });
  R.say(pat, 'open');
  // Language review (request 410): the only setlist opens by itself, and the line says so (no tap is claimed).
  assert.ok(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')), 'the only setlist is already open');
  await P.show(pat, card);
  const kebab = sp.locator('.setlist-expanded-kebab').first();
  await kebab.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(flat(await sp.innerText('#sll')), /4 songs · 15:55/, 'every song has its length, and the card shows the total');
  assert.doesNotMatch(flat(await sp.innerText('#sll')), /no time/);
  R.say(pat, 'dots');
  await P.quick(pat, kebab);
  const stage = sp.locator('button.songs-sheet-btn', { hasText: 'Stage setlist' }).first();
  await stage.waitFor({ state: 'visible', timeout: 10000 });
  // MENU RULE (bandleader, Dec 17): the menu stays open and is seen; no option is listed or rung.
  R.say(pat, 'more');
  await scrollMenuThrough(sp, stage, null, RECORD);   // MENU-SEEN (Dec 23)
  await R.settle();
  R.say(pat, 'stage');
  await P.tap(pat, stage, 'Stage setlist', stage.locator('.songs-sheet-btn-label'));
  await sp.waitForSelector('#oot-stage .stg-canvas');
  assert.match(flat(await sp.innerText('#oot-stage .stg-count')), /^1 page · Published revision 2 · /);
  const st = (x) => sp.locator('#oot-stage ' + x);
  // Top to bottom, one way down the screen (review, Dec 14: it used to scroll down, up and down again), then up once
  // for Phone. BUTTON ROWS (request 65): each row's buttons are named in on-screen order, each ringed as it's named.
  assert.deepEqual((await st('.stg-src').allInnerTexts()).map(flat), ['Published revision 2', 'Working draft']);
  assert.equal(await st('.stg-src').first().getAttribute('aria-pressed'), 'true');
  R.say(pat, 'version');
  // Each ring with its own sentence: "Published revision 2 is chosen." takes about 2 s of the 4.8 s line.
  if (RECORD) { await R.spot(pat, st('.stg-src').nth(0)); await P.hold(pat, 2300); }
  await R.showEach(pat, [st('.stg-src').nth(1)], 1400);
  assert.equal(await st('.stg-fmt[data-v="print"]').getAttribute('aria-pressed'), 'true');
  assert.equal(flat(await st('.stg-fmt[data-v="print"]').innerText()), 'Print (Letter)');
  R.say(pat, 'layout');
  await R.showEach(pat, [st('.stg-fmt[data-v="print"]')], 1500);
  // The Include check marks have no box of their own: one ring drawn around all five, together.
  const incs = st('label.med-check');
  assert.deepEqual((await incs.allInnerTexts()).map(flat), ['Keys', 'Tempos', 'Timings', 'Band song notes', 'My private cues (only on my copy)']);
  R.say(pat, 'include');
  if (RECORD) {
    await incs.first().scrollIntoViewIfNeeded();
    const bs = await incs.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
    const box = { x: Math.min(...bs.map((b) => b[0])), y: Math.min(...bs.map((b) => b[1])), width: Math.max(...bs.map((b) => b[2])) - Math.min(...bs.map((b) => b[0])), height: Math.max(...bs.map((b) => b[3])) - Math.min(...bs.map((b) => b[1])) };
    await sp.evaluate((r) => window.__spot(r), box);
    R.commit(true);   // RING-THEN-SPEAK: the line starts with the ring
    await Promise.all([R.until(1, 0), sp.waitForTimeout(2000)]);
    await sp.waitForTimeout(400);
    await R.unspot(pat);
  }
  assert.match(flat(await st('.stg-count').innerText()), /^1 page · Published revision 2 · /);
  R.say(pat, 'page');
  await R.showEach(pat, [st('.stg-pages'), st('.stg-count')]);   // SHOW-EACH (rule 16)
  // Printing is the main path (Rich, Dec 12); Print (STAGE-PRINT, Dec 13) opens the phone's own print screen, which a
  // browser can't film, so it's pointed at and said, not tapped.
  assert.equal(flat(await st('.stg-print').innerText()), '🖨 Print');
  assert.equal(flat(await st('.stg-dl').innerText()), 'Save as pictures');
  R.say(pat, 'print');
  await R.showEach(pat, [st('.stg-print')]);
  R.say(pat, 'save');
  // SHOW-EACH (rule 16): pictures, plain text, spreadsheet, in the order said (and on screen).
  // Language review: the buttons are named after "Or download the pages:", so each ring meets its own word.
  await RR.along(pat, 'save', [[st('.stg-dl'), 'Save as pictures'], [st('.stg-txt'), 'Text'], [st('.stg-csv'), 'Spreadsheet']]);
  R.say(pat, 'phone');
  await P.tap(pat, st('.stg-fmt[data-v="phone"]'), 'Phone');
  await sp.waitForSelector('#oot-stage .stg-fmt[data-v="phone"][aria-pressed="true"]');
  // The tap already holds the phone layout 2 s; a settle on top left 4.5 s of silence (review, Dec 14).
  // Wording review (Dec 23): "Now the page fits a phone" rings the phone page; the ring moves to the X as "To close" starts.
  R.say(pat, 'close');
  await st('.stg-pages').waitFor({ state: 'visible', timeout: 10000 });
  if (RECORD) { await R.spot(pat, st('.stg-pages')); await RR.untilWord(pat, 'close', ' To close'); }
  await P.quick(pat, st('.stg-close').first());
  await sp.waitForSelector('#oot-stage', { state: 'detached' });
  R.say(pat, 'dots2');
  await kebab.waitFor({ state: 'visible', timeout: 10000 });
  await P.quick(pat, kebab);
  const share = sp.locator('button.songs-sheet-btn', { hasText: 'Share setlist' }).first();
  await share.waitFor({ state: 'visible', timeout: 10000 });
  // Request 345 (Dec 20): the menu line was said earlier in this lesson, so it isn't said again; the menu stays
  // open a moment so the viewer sees it, then the next line taps the item.
  if (RECORD) await new Promise((r) => setTimeout(r, 1200));
  await R.settle();
  R.say(pat, 'share');
  await P.tap(pat, share, 'Share setlist', share.locator('.songs-sheet-btn-label'));
  await sp.waitForSelector('#oot-share-pv .spv-text');
  const text = flat(await sp.innerText('#oot-share-pv .spv-text'));
  SONGS.forEach(([t]) => assert.ok(text.includes(t), 'the message lists ' + t));
  assert.match(text, /1\. Last Call/, 'revision 2: Last Call opens the set');
  R.say(pat, 'message');
  await P.show(pat, sp.locator('#oot-share-pv .spv-text'));
  await P.settle(pat);
  // BUTTON ROWS (request 65; lead, Dec 14): all nine buttons named briskly, in on-screen order, in three lines, each
  // ringed as it's named: the message group, the band app's, then the files.
  const pv = (x) => sp.locator('#oot-share-pv ' + x);
  const label = async (x) => flat(await pv(x).innerText()).replace(/^[^\p{L}]+/u, '').replace(/…$/, '');
  assert.deepEqual([await label('.spv-sms'), await label('.spv-email'), await label('.spv-other'), await label('.spv-copy')], ['Text message', 'Email', 'Other apps', 'Copy text']);
  assert.deepEqual([await label('.spv-chat'), await label('.spv-dm')], ['Send to Harbor Street Band chat', 'Send to a member']);
  assert.deepEqual((await pv('.spv-file').allInnerTexts()).map((t) => flat(t).replace(/ \(.*$/, '')), ['Spreadsheet', 'Word document', 'Text file']);
  assert.equal(await sp.locator('#oot-share-pv .onb-label', { hasText: /^Send as a message$/ }).count(), 1, 'the group is headed Send as a message');
  R.say(pat, 'ways2');
  // Wording review (Dec 23): each button is ringed as its own name is said (measured word starts), in on-screen order.
  await RR.along(pat, 'ways2', [[pv('.spv-sms'), 'Text message'], [pv('.spv-email'), 'Email'], [pv('.spv-other'), 'Other apps'], [pv('.spv-copy'), 'Copy text']]);
  R.say(pat, 'ways');
  await R.showEach(pat, [pv('.spv-chat'), pv('.spv-dm')], 1500);
  R.say(pat, 'ways3');
  await R.showEach(pat, [0, 1, 2].map((i) => pv('.spv-file').nth(i)), 1100);
  await R.closing(pat, 'next');
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-STAGE taps]', JSON.stringify(P.taps()));
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phone closes
  const vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close();
  if (RECORD) keepCut(L, { pat: vs }, R);   // the footage and cut plan, kept for a later re-cut (recut-kept.mjs)
  if (RECORD) console.log('[TUT-STAGE cut]', JSON.stringify(cut2(L, { pat: vs }, R.cues, R.segs, R.zooms)));
});
