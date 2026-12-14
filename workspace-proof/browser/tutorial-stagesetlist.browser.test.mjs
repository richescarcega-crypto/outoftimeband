// Browser story TUT-STAGE (TUT-RECUT lesson 15, Dec 12): "Stage view and other ways to share", in template 2, paced by
// tutorial-paced.mjs. Made from the end of the old share-setlist lesson (that test stays for now). Harbor Street Band
// has its five people, logo and band photo, four songs, the gig Pier Street Social on Saturday Dec 19 and its setlist
// Pier Street Set, sent to the band (all off camera: tutorial-setlistband.mjs).
// Sam: Home → Setlists → the setlist → ⋮ → Stage setlist, marked Published revision 1 → Phone → the download choices → the X
// → ⋮ → Share setlist → the message and the ways to send it. Ends: "Next: Find a rehearsal date everyone can make."
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the band, songs, gig and setlist are made off camera through the app's own screens (tutorial-setlistband.mjs);
//     the invitation links are handed between phones by the test; Ed, Jo and Dana join on phones that are closed
//     straight after; the logo and band photo are set with setInputFiles; the gig is chosen with selectOption; the
//     setlist is published off camera, through the screens the lesson "Send the setlist to the band" shows;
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
import { keepCut } from './tutorial-recut.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, clockScript, CLOCK, CTX2 } from './tutorial-kit.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { SET, SONGS, setlistBand, publishOff, gotItOff } from './tutorial-setlistband.mjs';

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

test('TUT-STAGE Stage view and other ways to share: Sam opens the stage setlist marked with the version sent, picks the phone layout, then the share sheet', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = L.INIT;   // every phone, filmed or not: the kit's clock and the New here? banner dismissed (kit 8a1f457)
  const pat = await J.phone('TUTSTAGE-pat', [], init, CTX2);   // Pat isn't filmed in this lesson
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  // The stand-in navigator.share (the kit's FOOTAGE2, recorded runs only) is added to plain runs too, so both show
  // Other apps… (a desktop browser has no share menu; a phone does). Shortcut a musician can't take: named in the kit.
  const SHARE = "if (!navigator.share) navigator.share = function () { return Promise.resolve(); };";
  const sam = await J.phone('TUTSTAGE-sam', [], RECORD ? L.INIT : L.INIT + '\n' + SHARE, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await setlistBand(J, pat, sam, init);
  await publishOff(J, p, 1);
  await gotItOff(J, sp, 1);
  await pat.ctx.close();
  await artShows(sp);   // rule 7: the filmed Home has its logo and photo
  if (RECORD) await sp.waitForTimeout(6500);   // the toasts have gone

  const g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'hook');
  await P.show(sam, sp.locator('#tb-sets'));   // rule 18: the opening rings the button the next line taps
  await P.settle(sam);
  R.say(sam, 'sets');
  await P.quick(sam, sp.locator('#tb-sets'));
  const card = sp.locator('#sll .slc', { hasText: SET }).first();
  await card.waitFor({ state: 'visible', timeout: 15000 });
  R.say(sam, 'open');
  if (await card.evaluate((el) => el.classList.contains('expanded-setlist-header'))) await P.show(sam, card);
  else await P.quick(sam, card);
  const kebab = sp.locator('.setlist-expanded-kebab').first();
  await kebab.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(flat(await sp.innerText('#sll')), /4 songs · 15:55/, 'every song has its length, and the card shows the total');
  assert.doesNotMatch(flat(await sp.innerText('#sll')), /no time/);
  R.say(sam, 'dots');
  await P.quick(sam, kebab);
  const stage = sp.locator('button.songs-sheet-btn', { hasText: 'Stage setlist' }).first();
  await stage.waitFor({ state: 'visible', timeout: 10000 });
  R.say(sam, 'stage');
  await P.tap(sam, stage, 'Stage setlist', stage.locator('.songs-sheet-btn-label'));
  await sp.waitForSelector('#oot-stage .stg-canvas');
  assert.match(flat(await sp.innerText('#oot-stage .stg-count')), /^1 page · Published revision 1 · /);
  R.say(sam, 'version');
  await R.showEach(sam, [sp.locator('#oot-stage .stg-pages'), sp.locator('#oot-stage .stg-count')]);   // SHOW-EACH (rule 16)
  // Printing is the main path (Rich, Dec 12): Print (Letter) is the layout it opens with; Print (STAGE-PRINT, Dec 13)
  // opens the phone's own print screen, which a browser can't film, so it's pointed at and said, not tapped.
  assert.equal(await sp.getAttribute('#oot-stage .stg-fmt[data-v="print"]', 'aria-pressed'), 'true');
  assert.equal(flat(await sp.innerText('#oot-stage .stg-print')), '🖨 Print');
  assert.equal(flat(await sp.innerText('#oot-stage .stg-dl')), 'Save as pictures');
  R.say(sam, 'print');
  await R.showEach(sam, [sp.locator('#oot-stage .stg-fmt[data-v="print"]'), sp.locator('#oot-stage .stg-print')]);   // SHOW-EACH (rule 16)
  R.say(sam, 'save');
  // SHOW-EACH (rule 16): pictures, plain text, spreadsheet, in the order said.
  await R.showEach(sam, ['.stg-dl', '.stg-txt', '.stg-csv'].map((x) => sp.locator('#oot-stage ' + x)));
  R.say(sam, 'phone');
  await P.tap(sam, sp.locator('#oot-stage .stg-fmt[data-v="phone"]'), 'Phone');
  await sp.waitForSelector('#oot-stage .stg-fmt[data-v="phone"][aria-pressed="true"]');
  await P.settle(sam);
  R.say(sam, 'close');
  await P.quick(sam, sp.locator('#oot-stage .stg-close').first());
  await sp.waitForSelector('#oot-stage', { state: 'detached' });
  R.say(sam, 'dots2');
  await kebab.waitFor({ state: 'visible', timeout: 10000 });
  await P.quick(sam, kebab);
  const share = sp.locator('button.songs-sheet-btn', { hasText: 'Share setlist' }).first();
  await share.waitFor({ state: 'visible', timeout: 10000 });
  R.say(sam, 'share');
  await P.tap(sam, share, 'Share setlist', share.locator('.songs-sheet-btn-label'));
  await sp.waitForSelector('#oot-share-pv .spv-text');
  const text = flat(await sp.innerText('#oot-share-pv .spv-text'));
  SONGS.forEach(([t]) => assert.ok(text.includes(t), 'the message lists ' + t));
  R.say(sam, 'message');
  await P.show(sam, sp.locator('#oot-share-pv .spv-text'));
  await P.settle(sam);
  // SHOW-EACH (rule 16, Rich: name every option on the share sheet and ring each as it's named).
  const pv = (x) => sp.locator('#oot-share-pv ' + x);
  assert.match(flat(await pv('.spv-chat').innerText()), /^Send to Harbor Street Band chat$/);
  assert.deepEqual((await pv('.spv-file').allInnerTexts()).map((t) => flat(t).split(' ')[0]), ['Spreadsheet', 'Word', 'Text']);
  // ON-SCREEN ORDER (Rich, Dec 13): every option named top to bottom, left to right: the message group, then the band
  // app's, then the files.
  R.say(sam, 'ways2');
  await R.showEach(sam, [pv('.spv-sms'), pv('.spv-email')]);
  // Other apps calls navigator.share (the phone's own share menu); Copy text puts the message on the clipboard.
  R.say(sam, 'other');
  await R.showEach(sam, [pv('.spv-other')]);
  R.say(sam, 'copy');
  await R.showEach(sam, [pv('.spv-copy')]);
  R.say(sam, 'ways');
  await R.showEach(sam, [pv('.spv-chat'), pv('.spv-dm')]);
  R.say(sam, 'ways3');
  await R.showEach(sam, [0, 1, 2].map((i) => pv('.spv-file').nth(i)));
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-STAGE taps]', JSON.stringify(P.taps()));
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phone closes
  const vs = RECORD ? await sp.video().path() : null;
  await sam.ctx.close();
  if (RECORD) keepCut(L, { sam: vs }, R);   // the footage and cut plan, kept for a later re-cut (recut-kept.mjs)
  if (RECORD) console.log('[TUT-STAGE cut]', JSON.stringify(cut2(L, { sam: vs }, R.cues, R.segs, R.zooms)));
});
