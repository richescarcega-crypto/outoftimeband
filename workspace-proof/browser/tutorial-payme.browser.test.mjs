// Browser story TUT-PAYME (TUT-RECUT 26, from pay 16–21): the lesson "How to pay me", on Sam's phone, in template 2.
// Harbor Street Band has its five people, its logo and band photo, and the profile photos.
// Sam: Home → Pay → ⋮ → How to pay me → his Venmo → Venmo, the way he likes → Save. Only he and the band's owners and
// admins can see it; Settle up offers it to the bandleader (the next lesson, "Mark people paid, or report a mistake").
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/pay-me/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after (harborStreet); Pat's phone isn't filmed; the art and profile photos go to the app's pickers
//     with setInputFiles;
//   - the phones' clock is set to Thursday Dec 10, 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK, CTX2 } from './tutorial-kit.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { tapToast, typeInLine } from './tutorial-calfind.mjs';
import { artShows, paced } from './tutorial-paced.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('pay-me', { v2: true });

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

test('TUT-PAYME How to pay me: Sam saves their Venmo as the way they like to be paid', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  const init = clockScript(CLOCK);
  const pat = await J.phone('TUTPM-pat', [], init, CTX2);   // not filmed
  pat.page.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTPM-sam', [], L.INIT, L.VCTX);
  await rollCamera(sam);   // its clock starts at its first frame (tutorial-roll.mjs)
  const sp = sam.page;
  // Dec 14: on a busy machine this phone's camera started ~3 s after the dark page (ROLL failed twice: video 2.7-3.8 s
  // short). Hold the dark page until the camera is rolling, then start the clock; VIDEO-OFFSET trims what's left.
  if (RECORD) { await sp.waitForTimeout(4000); sam.t0 = Date.now(); }
  await harborStreet(J, pat, sam, { init });
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);   // rule 7: the band's logo and photo on the filmed Home
  if (RECORD) await sp.waitForTimeout(6500);   // the "saved" toasts have gone

  const g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  R.say(sam, 'hook');
  await R.until(1, 0.3);
  R.say(sam, 'hook2');   // section 7: the tab introduced from Home, ringed while what it's for is said, then tapped
  await P.quick(sam, sp.locator('#tb-pay'));
  await sp.waitForSelector('#sc-pay.on #pay-menu-btn');
  R.say(sam, 'dots');
  await P.quick(sam, sp.locator('#pay-menu-btn'));
  const hpItem = sp.locator('#pay-action-sheet .songs-sheet-btn', { hasText: 'How to pay me' });
  await hpItem.waitFor({ state: 'visible' });
  const items = sp.locator('#pay-action-sheet .songs-sheet-btn');
  const labels = await items.evaluateAll((els) => els.map((e) => e.querySelector('.songs-sheet-btn-label').innerText.trim()));
  assert.deepEqual(labels.filter((x) => !/^Send feedback/.test(x)), ['My pay report', 'My reimbursement requests', 'How to pay me', 'Past gigs', 'Share Pay log']);
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s (request 163: the menu isn't read out)
  R.say(sam, 'open');
  await P.quick(sam, hpItem);
  await sp.waitForSelector('#oot-pay-handles .hp-venmo');
  assert.match(flat(await sp.innerText('#oot-pay-handles')), /Only you and the band’s owners and admins can see this\./);
  R.say(sam, 'type');
  // Rich's rule: the four fields the line names, ringed in order, before typing in the first.
  // Request 88: the rings don't wait for the line's end (showEach does), so the typing that follows lands inside the line.
  if (RECORD) { for (const c of ['.hp-venmo', '.hp-cashapp', '.hp-paypal', '.hp-zelle']) { await R.spot(sam, sp.locator('#oot-pay-handles ' + c)); await sp.waitForTimeout(600); } await R.unspot(sam); }
  await sp.locator('#oot-pay-handles .hp-venmo').click();
  await typeInLine(R, L, sam, '#oot-pay-handles .hp-venmo', '@sam-okafor-bass');
  await R.showEach(sam, [sp.locator('#oot-pay-handles .hp-venmo')], 900);   // what was typed, held and ringed
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  // Request 163: "Pick your preferred way to be paid. In this example, tap Venmo." (the row isn't read out).
  const pref = sp.locator('#oot-pay-handles .hp-prefer button');
  assert.deepEqual(await pref.evaluateAll((bs) => bs.map((b) => b.innerText.trim())), ['Venmo', 'Cash App', 'PayPal', 'Zelle', 'Cash', 'Check']);
  R.say(sam, 'prefer');
  await P.quick(sam, sp.locator('#oot-pay-handles .hp-prefer button[data-m="venmo"]'));
  assert.equal(await sp.getAttribute('#oot-pay-handles .hp-prefer button[data-m="venmo"]', 'aria-pressed'), 'true');
  // SILENCE (pay-me takes, Dec 13: 5.5 s between "Tap Venmo." and "Tap Save."): the change is said while the pick is ringed.
  R.say(sam, 'prefer3');
  if (RECORD) await R.spot(sam, sp.locator('#oot-pay-handles .hp-prefer button[data-m="venmo"]'));
  await R.settle();   // the line's end + 0.8 s
  if (RECORD) await R.unspot(sam);
  R.say(sam, 'save');
  await tapToast(R, sam, '#oot-pay-handles .hp-save', 'Save', 'saved', /^Saved: how to pay you$/, P);   // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-PAYME taps]', JSON.stringify(P.taps()));

  // What it left behind: Sam's Venmo, preferred.
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const handles = Object.values(await listDocs(testEnv, `bands/${B}/payHandles`));
  assert.deepEqual(handles.map((h) => [h.venmo, h.prefer]), [['sam-okafor-bass', 'venmo']]);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(sam, vs, closedAt);
  if (RECORD) keepTake(L, { sam: vs }, R);
  if (RECORD) console.log('[TUT-PAYME cut]', JSON.stringify(cut2(L, { sam: vs }, R.cues, R.segs, R.zooms)));
});
