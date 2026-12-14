// Browser story TUT-SETTLE (Dec 12; recut TUT-RECUT 27, the last lesson): the lesson "Mark people paid, or report a
// mistake", on two phones, in template 2, paced by tutorial-paced.mjs; the last line says it's the last lesson. Harbor Street Band has its five people, its logo and band photo, and last Saturday's gig
// at Pier Street Hall, its $600 split equally ($120 each), logged off camera through Split gig pay.
// Pat: Pay → Who’s owed → Sam → (pay Sam first, outside the app) → Settle up → Venmo → Mark paid. Sam: the red dot on
// Pay (request 167) → Pay log → the gig: his line says Paid → Something’s wrong with this payout? → a note → Send to the
// bandleader. Pat: the bell → the report → Edit payout / Not a mistake.
// Rich's settle-up review (requests 164-167, Dec 13): the opener; "still owes ... a total of $600" with the total
// ringed; pay first, then come back to record it; Pick how you paid (no read-out of every method); the Pay dot.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after;
//   - the band's logo and photo are given to the app's pickers with setInputFiles, off camera (tutorial-paced.mjs);
//   - the gig is added through Calendar and its pay logged through Split gig pay, off camera (the lessons "Book a gig"
//     and "Split the gig pay" show those);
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
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK } from './tutorial-kit.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { tapToast, typeInLine } from './tutorial-calfind.mjs';
import { bandArt, artShows, paced } from './tutorial-paced.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('settle-up', { v2: true });
const VENUE = 'Pier Street Hall';
const NOTE = 'I paid $20 for parking at the gig';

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

test('TUT-SETTLE Mark people paid, or report a pay mistake: Pat settles up with Sam by Venmo; Sam sees Paid and reports a problem; Pat gets it under the bell', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  // A toast that ends a phone's part (silence gate, 3.5 s; 3.9 and 4.9 s here before): its line, the 0.3 s check, then
  // 0.8 s on screen instead of the usual 2 s, before the next phone's 1.2 s opening hold.
  const Pend = Object.assign({}, P, { settle: async (s) => { await R.until(1, 0); if (RECORD) await s.page.waitForTimeout(800); } });
  const init = clockScript(CLOCK);
  const pat = await J.phone('TUTSE-pat', [], L.INIT, L.VCTX);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTSE-sam', [], L.INIT, L.VCTX);
  await rollCamera(sam);   // its clock starts at its first frame (tutorial-roll.mjs)
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init });
  await bandArt(J, p);
  await J.addGig(p, { months: 0, day: 5, name: 'Pier Street Social', venue: VENUE, settime: '8:00 PM' });
  await J.closeOverlays(p);
  // Off camera: the gig's pay, split equally (+ New pay entry → Split gig pay → $600 → Add).
  await J.openTab(p, 'pay', '#sc-pay button.ab');
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  assert.equal(await p.inputValue('#pv'), VENUE);
  await p.fill('#pg', '600');
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => new RegExp(VENUE + ' logged').test(t.text));
  await p.waitForSelector('#oot-pay-new', { state: 'detached' });
  await artShows(sp);
  await J.openTab(sp, 'pay', '#pay-balances .pb-log-open');
  await sp.waitForFunction(() => /1 entry/.test((document.querySelector('#pay-balances .pb-log-open') || {}).innerText || ''), null, { timeout: 15000 });
  await J.openTab(sp, 'home', '#home-menu-btn');   // section 7 (show how you got there): Sam's part starts on Home
  await p.waitForSelector('#pay-balances .pb-owed');
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // rule 10: every lesson starts on Home, with the band's logo and photo
  if (RECORD) await p.waitForTimeout(6500);   // the "logged" toast has gone

  // ── Pat settles up with Sam. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  await R.until(1, 0.3);
  R.say(pat, 'hook2');   // section 7: the tab introduced from Home, ringed while what it's for is said, then tapped
  // DEAD-AIR (settle-up take, Dec 14: 3.8 s): a short tap line; the new screen holds 0.6 s once it's up, not the kit's 2 s.
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#sc-pay.on #pay-balances .pb-owed'); await p.waitForTimeout(600); });
  await P.quick(pat, p.locator('#tb-pay'));
  await p.waitForSelector('#sc-pay.on #pay-balances .pb-owed');
  assert.match(flat(await p.innerText('#pay-balances .pb-owed')), /^Who’s owed · 5 people \$600\.00 ›$/);
  // No jumps: the pay logged off camera is said before its result is shown.
  R.say(pat, 'logged0');
  await R.showEach(pat, [p.locator('#pay-balances .pb-owed .pb-sum')], 1500);   // request 164: the $600 total ringed
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  R.say(pat, 'owed');
  await P.tap(pat, '#pay-balances .pb-toggle', 'Who’s owed', '#pay-balances .pb-owed .pb-pill-t');
  await p.waitForSelector('#oot-pay-owed .po-row');
  R.say(pat, 'name');
  await P.quick(pat, p.locator('#oot-pay-owed .po-row', { hasText: 'Sam Okafor' }));
  await p.waitForSelector('#oot-pay-person .pp-settle');
  assert.equal(flat(await p.innerText('#oot-pay-person .pp-settle')), 'Settle up $120.00');
  await R.settle();
  R.say(pat, 'payfirst');   // request 165: the money moves outside the app, first
  await R.until(1, 0.3);
  R.say(pat, 'settle');
  await P.quick(pat, p.locator('#oot-pay-person .pp-settle'));
  await p.waitForSelector('#oot-pay-mark .pm-go');
  // Rich's settle-up flag (Dec 13): "Pick how you paid. In this example, tap Venmo." No read-out of every method.
  const how = p.locator('#oot-pay-mark .pm-how button');
  assert.deepEqual(await how.evaluateAll((bs) => bs.map((b) => b.innerText.trim())), ['Cash', 'Venmo', 'Zelle', 'Cash App', 'PayPal', 'Check', 'Other']);
  R.say(pat, 'how');
  // Silence gate (3.5 s; this take had 4.1 s here): the choice holds 0.8 s, then the line that rings what it records.
  if (RECORD) R.afterNextTap(() => p.waitForTimeout(800));
  await P.tap(pat, '#oot-pay-mark .pm-how button[data-m="venmo"]', 'Venmo');
  // Before Mark paid: ring and say what it records (Rich, Dec 13).
  assert.equal(await p.inputValue('#oot-pay-mark .pm-amt'), '120.00');
  R.say(pat, 'sum');
  await R.showEach(pat, [p.locator('#oot-pay-mark .pm-amt'), p.locator('#oot-pay-mark .pm-how button[data-m="venmo"]'), p.locator('#oot-pay-mark .pm-date')]);
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  R.say(pat, 'mark');   // request 166: "record" said as the verb (narrate.py PRONOUNCE)
  assert.match(flat(await p.innerText('#oot-pay-mark')), /No money moves here\./);
  await tapToast(R, pat, '#oot-pay-mark .pm-go', 'Mark paid', 'paid', /^Paid: Sam Okafor \$120\.00 · Venmo/, Pend);   // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end
  await p.waitForFunction(() => /all square/.test((document.getElementById('oot-pay-person') || {}).innerText || ''), null, { timeout: 10000 });
  R.seg.end(g, pat);

  // ── Sam sees Paid, and reports a problem. ──
  // Request 167: Pat's payment put a red dot on Sam's Pay tab (and "Pat marked you paid" in Needs my attention). Off
  // camera, the toast it raised on Sam's phone has gone before his part starts.
  await sp.locator('#tb-pay .tact-dot').waitFor({ timeout: 15000 });
  await sp.waitForFunction(() => { const t = document.getElementById('app-toast'); return !t || t.style.display === 'none' || getComputedStyle(t).opacity === '0'; }, null, { timeout: 20000 });
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  R.say(sam, 'samdot');
  await R.showEach(sam, [sp.locator('#tb-pay')], 1500);
  await R.settle();
  R.say(sam, 'samlog');
  await P.quick(sam, sp.locator('#tb-pay'));
  await sp.waitForSelector('#pay-balances .pb-log-open', { state: 'visible' });
  await sp.locator('#tb-pay .tact-dot').waitFor({ state: 'detached', timeout: 5000 });   // opening Pay cleared it
  R.say(sam, 'samlog2');
  await P.quick(sam, sp.locator('#pay-balances .pb-log-open'));
  R.say(sam, 'sam');
  await P.quick(sam, sp.locator('#oot-pay-log #pl .pay-log-row').first());
  const mine = sp.locator('#oot-pay-split .ps-row', { hasText: 'Sam Okafor' });
  await mine.waitFor();
  await sp.waitForFunction(() => /Sam Okafor \(you\)[\s\S]*Paid/.test((document.getElementById('oot-pay-split') || {}).innerText || ''), null, { timeout: 15000 });
  // Settle-up review, Dec 13: "now says Paid" was said before the gig opened, then the row was ringed 4.4 s in silence.
  // The Paid line is its own, said with Sam's row ringed.
  R.say(sam, 'sam2');
  await R.showEach(sam, [mine], 1200);
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  R.say(sam, 'wrong');
  assert.equal(flat(await sp.innerText('#oot-pay-split .pe-report-open')), 'Something’s wrong with this payout?');
  await P.quick(sam, sp.locator('#oot-pay-split .pe-report-open'));
  await sp.waitForSelector('#oot-pay-problem #pe-rep-note');
  R.say(sam, 'send');
  await typeInLine(R, L, sam, '#pe-rep-note', NOTE, 0.6);
  await R.showEach(sam, [sp.locator('#pe-rep-note')], 900);   // what was typed, held and ringed, before Send
  await tapToast(R, sam, '#oot-pay-problem .pe-rep-send', 'Send to the bandleader', 'sent', /^Sent to the bandleader$/, Pend);   // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end
  await sp.waitForFunction(() => /You reported/.test((document.querySelector('#oot-pay-split .pe-report') || {}).innerText || ''), null, { timeout: 10000 });
  R.seg.end(g, sam);

  // ── Pat: the bell. ──
  for (const id of ['oot-pay-person', 'oot-pay-owed']) if (await p.locator('#' + id + ' .ps-close').count()) await p.click('#' + id + ' .ps-close');
  await p.waitForFunction(() => /[1-9]/.test((document.querySelector('#oot-band-bar .bb-bell') || {}).innerText || ''), null, { timeout: 20000 });
  if (RECORD) await p.waitForTimeout(1200);
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'bell');
  await P.quick(pat, p.locator('#oot-band-bar .bb-bell'));
  await p.waitForSelector('#oot-notice-sheet .ns-pay');
  assert.match(flat(await p.innerText('#oot-notice-sheet')), new RegExp('Sam Okafor says the ' + VENUE + ' payout is wrong'));
  R.say(pat, 'review');
  await P.tap(pat, p.locator('#oot-notice-sheet .ns-pay').getByRole('button', { name: 'Review it' }), 'Review it');
  const corr = p.locator('.oot-action-backdrop#oot-pay-corr > .oot-action-sheet');
  await corr.waitFor();
  assert.deepEqual((await corr.locator('.ps-actions button').allInnerTexts()).map(flat), ['Edit payout', 'Not a mistake']);
  R.say(pat, 'fix');
  await R.showEach(pat, [corr.locator('.pe-quote'), corr.locator('.pe-dec-edit'), corr.locator('.pe-dec-no')]);
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  await R.closing(pat, 'last');   // the handoff to the next lesson (TUT-RECUT: Start or join a second band)
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-SETTLE taps]', JSON.stringify(P.taps()));

  // What it left behind: Sam's Venmo payment against the payout, and his waiting report.
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const pay = Object.values(await listDocs(testEnv, `bands/${B}/pay`));
  assert.deepEqual(pay.filter((x) => x.kind === 'payment').map((x) => [x.toName, x.cents, x.method]), [['Sam Okafor', 12000, 'venmo']]);
  assert.deepEqual(Object.values(await listDocs(testEnv, `bands/${B}/payCorrections`)).map((c) => [c.toName, c.note, c.status]), [['Sam Okafor', NOTE, 'waiting']]);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt); checkRoll(sam, vs, closedAt);
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-SETTLE cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
