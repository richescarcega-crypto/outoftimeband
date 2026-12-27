// Browser story TUT-SETTLE (Dec 12; recut TUT-RECUT 27, the last lesson; re-taken Dec 14): the lesson "Mark people
// paid, or report a pay mistake", on two phones, in template 2, paced by tutorial-paced.mjs. One story with the two
// lessons before it (Dec 14), from the lesson band (lesson-band.mjs) on Monday Dec 21, 7:00 PM: Harbor Street Band with
// its history (every earlier gig paid out), Rosa (the sub drummer, a guest), and Saturday's Pier Street Social at Pier
// Street Hall, split as "Split the gig pay" shows ($1,200 less $150 expenses; Eli sat out;
// Sam 1.5 shares, $300; Rosa $150 flat; $1,050 owed to five), and Sam's Venmo saved as "How to pay me" shows.
// Pat: Pay → Who’s owed → Sam → Settle up → Open Venmo to pay $300.00 (ringed, not tapped: it opens Venmo) → How: Venmo →
// Mark paid. Sam: the "Pat marked you paid" banner and the red dot on Pay (request 167) → Pay log → the gig: Sam's line
// says Paid → Something’s wrong with this payout? → Sam's reason → Send to the bandleader. Pat: the bell →
// Review it → Not a mistake (said) → Edit payout → Sam's shares 2 → What changed → Save changes. Sam: the report says
// Fixed. Ends on Sam's phone: "Next: Read reminders and choose your alerts." 
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - Sam's phone is taken offline (setOffline) off camera while Pat saves the fix, so Sam's note arrives when Sam's
//     part starts (on a real phone it arrives whenever the phone is next online);
//   - SEEDED DATA: the bands' history to Monday Dec 21 (songs, gigs, setlists, every earlier payout and payment, chat,
//     contacts) is written straight to the emulator database with admin access (lesson-band.mjs seedHistory); join
//     stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the art and profile photos go to the app's pickers with setInputFiles;
//   - Rosa joins off camera (J.join) and Pat makes her a guest off camera (Mates → her ⋮ → Change role… → Guest);
//   - the gig's pay is logged through Split gig pay, and Sam's Venmo saved through Pay ⋮ →
//     How to pay me, off camera (the lessons "Split the gig pay" and "How to pay me" show those);
//     the reasons are picked with selectOption (a phone shows its own list);
//   - Open Venmo to pay $300.00 is ringed, not tapped (it opens the Venmo app, which a test browser doesn't have);
//   - the phones' clock is set to Monday Dec 21, 7:00 PM by an init script (template 2's Thursday, moved on), in the
//     plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, clockScript, CTX2 } from './tutorial-kit.mjs';
import { lessonBand, myPhoto, setInstruments, CAST, BANDS, PIER, D } from './lesson-band.mjs';
const BAND = BANDS.harbor.name;
// Monday after Pier Street Social (Sat Dec 19), 7:00 PM: the pay is split and settled.
const PAYDAY = D(11).ymd + 'T19:00:00-06:00';
const SUB_FOR = CAST.eli.name;   // Eli Brooks sat Pier Street Social out; Rosa covered

import { richRules } from './tutorial-richrules.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { tapToast, typeInLine } from './tutorial-calfind.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { toastLine } from './tutorial-recut.mjs';

const require = createRequire(import.meta.url);
const BRAND = require('../../js/oot-brand.js');   // the product's name (PRODUCT-NAME): tests read it, never type it
const RXB = (src) => new RegExp(src.replace(/@BRAND@/g, BRAND.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('settle-up', { v2: true });
// Review r1-D: the kit's toastsGone treats a fixed toast (offsetParent null) as gone, so it never waits; this waits for
// the app's toast to fade for real (display none or opacity 0). Recording only.
const toastFaded = (pg) => (RECORD ? pg.waitForFunction(() => { const t = document.getElementById('app-toast'); return !t || t.style.display === 'none' || getComputedStyle(t).opacity === '0'; }, null, { timeout: 12000 }).catch(() => {}) : Promise.resolve());

const VENUE = PIER.venue;
// The app's own example (the box's placeholder): a mistake in the payout, not an expense (review, Dec 14).
// Settle-up review (Dec 23): the note agrees with the PA story (Sam's 1.5 shares were for bringing the PA).
const NOTE = 'We agreed two shares for bringing the PA';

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
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  // A toast that ends a phone's part (silence gate, 3.5 s; 3.9 and 4.9 s here before): its line, the 0.3 s check, then
  // 0.8 s on screen instead of the usual 2 s, before the next phone's 1.2 s opening hold.
  const Pend = Object.assign({}, P, { settle: async (s) => { await R.until(1, 0); if (RECORD) await s.page.waitForTimeout(800); } });
  const init = clockScript(PAYDAY);
  const pat = await J.phone('TUTSE-pat', [], L.INIT + '\n' + init, L.VCTX);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTSE-sam', [], L.INIT + '\n' + init, L.VCTX);
  await rollCamera(sam);   // its clock starts at its first frame (tutorial-roll.mjs)
  const sp = sam.page;
  const { bands } = await lessonBand(J, testEnv, { pat, sam }, { at: PAYDAY });
  // Off camera: Rosa joins and is made a guest (she subbed for Eli), as in "Split the gig pay".
  const rosa = await J.phone('TUTSE-rosa', [], init, CTX2);
  await J.join(rosa, await J.inviteLink(p), CAST.rosa.name, CAST.rosa.email, BAND);
  await myPhoto(J, rosa.page, 'rosa');
  await rosa.ctx.close();
  await setInstruments(J, p, 'harbor');   // Rosa's instrument too (Drums)
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  const rosaRow = p.locator('#ml [data-mid]', { hasText: CAST.rosa.name }).first();
  await rosaRow.waitFor({ timeout: 15000 });
  await rosaRow.locator('.oot-pop-kebab').click();
  await p.click('.cal-ev-menu .mbr-role-item');
  await p.locator('#oot-roles .roles-row', { hasText: CAST.rosa.name }).locator('.roles-set[data-role="guest"]').click();
  await waitForToast(p, (t) => /^Role updated$/.test(t.text));
  await J.closeOverlays(p);
  // Off camera: the gig's pay, split as "Split the gig pay" shows: $1,200, $150 expenses, Eli sat out, Sam 1.5 shares
  // (brought the gear), Rosa $150 flat (agreed rate).
  await J.openTab(p, 'pay', '#sc-pay button.ab');
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  assert.equal(await p.inputValue('#pv'), VENUE, 'TRUTH: the most recent gig, Pier Street Social, is picked');
  await p.fill('#pg', '1200');
  await p.fill('#pe', '150');
  await p.locator('#pe').blur();
  await p.click('#pay-split .psx-change');
  const row = (n) => p.locator('#pay-split .psx-p', { hasText: n });
  await row(SUB_FOR).locator('label.psx-name').click();
  await row('Sam Okafor').locator('.psx-plus').click();
  await row('Sam Okafor').locator('.psx-plus').click();
  await row('Sam Okafor').locator('.psx-why').selectOption('Brought the PA / gear');
  // A sub is added with + Add a sub (the pay screen, Dec 15) and starts on a flat fee.
  await p.click('#pay-split .psx-addsub');
  await p.locator('#pay-split .psx-pickone', { hasText: 'Rosa Diaz' }).click();
  await row('Rosa Diaz').locator('.psx-flat').fill('150');
  await row('Rosa Diaz').locator('.psx-why').selectOption('Agreed flat rate');
  assert.equal(flat(await row('Sam Okafor').locator('.psx-amt').innerText()), '$300.00');
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => new RegExp(VENUE + ' logged').test(t.text));
  await p.waitForSelector('#oot-pay-new', { state: 'detached' });
  // Off camera: Sam saves Venmo, preferred (Pay ⋮ → How to pay me), as "How to pay me" shows.
  await J.openTab(sp, 'pay', '#pay-menu-btn');
  await sp.click('#pay-menu-btn');
  await sp.locator('#pay-action-sheet .songs-sheet-btn', { hasText: 'How to pay me' }).click();
  await sp.fill('#oot-pay-handles .hp-venmo', '@sam-okafor-bass');
  await sp.click('#oot-pay-handles .hp-prefer button[data-m="venmo"]');
  await sp.click('#oot-pay-handles .hp-save');
  await waitForToast(sp, (t) => t.text === 'Saved: how to pay you');
  await J.closeOverlays(sp);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  await J.openTab(sp, 'pay', '#pay-menu-btn');
  // TRUTH: Sam's phone has the new payout: his Pay log (Pay ⋮ → Pay log) has as many payouts as Pat's.
  await p.waitForFunction(() => document.querySelectorAll('#pl .pay-log-row').length > 0, null, { timeout: 15000 });
  const patLog = await p.locator('#pl .pay-log-row').count();
  await sp.waitForFunction((n) => document.querySelectorAll('#pl .pay-log-row').length === n, patLog, { timeout: 15000 });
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
  assert.match(flat(await p.innerText('#pay-balances .pb-owed')), /^💵 4 bandmates to pay \$850\.00 ›$/);   // not Pat's own $200 (PAY-OWED-SELF)
  // No jumps: the pay logged off camera is said before its result is shown.
  R.say(pat, 'logged0');   // review: no venue here (it isn't on this screen); the people and the total, each ringed
  await RR.along(pat, 'logged0', [[p.locator('#pay-balances .pb-owed'), 'notice'], [p.locator('#pay-balances .pb-owed .pb-who'), '4 bandmates'], [p.locator('#pay-balances .pb-owed .pb-sum'), '$850']]);
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  R.say(pat, 'owed');
  await P.tap(pat, '#pay-balances .pb-toggle', '4 bandmates to pay', '#pay-balances .pb-owed .pb-who');   // PAY-REWORK: the owed notice
  await p.waitForSelector('#oot-pay-owed .po-row');
  R.say(pat, 'name');
  await P.quick(pat, p.locator('#oot-pay-owed .po-row', { hasText: 'Sam Okafor' }));
  await p.waitForSelector('#oot-pay-person .pp-settle');
  assert.equal(flat(await p.innerText('#oot-pay-person .pp-settle')), 'Settle up $300.00');
  await R.settle();
  R.say(pat, 'settle');
  await P.quick(pat, p.locator('#oot-pay-person .pp-settle'));   // the button reads "Settle up $300.00" (asserted above)
  await p.waitForSelector('#oot-pay-mark .pm-go');
  // Review (Dec 14): Sam saved Venmo, so the sheet offers one-tap pay (js/oot-pay.js). Ringed and said, not tapped.
  const link = p.locator('#oot-pay-mark .pm-link[data-m="venmo"]');
  assert.equal(flat(await link.innerText()), 'Open Venmo to pay $300.00');
  R.say(pat, 'venmo');
  await R.showEach(pat, [link], 1500);
  await R.settle();
  const never = p.locator('#oot-pay-mark .pm-never');
  assert.match(flat(await never.innerText()), RXB('^Opens the app with Sam, the amount and a note filled in\\. @BRAND@ never moves money'));
  R.say(pat, 'venmo2');
  await R.showEach(pat, [never], 1500);
  await R.settle();
  // How is already Venmo, Sam's preferred way (with its check mark); the methods aren't read out.
  const how = p.locator('#oot-pay-mark .pm-how button');
  assert.deepEqual(await how.evaluateAll((bs) => bs.map((b) => b.innerText.replace(/^\u2713\u00a0/, '').trim())), ['Cash', 'Venmo', 'Zelle', 'Cash App', 'PayPal', 'Check', 'Other']);
  assert.equal(await p.getAttribute('#oot-pay-mark .pm-how button[data-m="venmo"]', 'aria-pressed'), 'true');
  R.say(pat, 'how');
  await R.showEach(pat, [p.locator('#oot-pay-mark .pm-how button[data-m="venmo"]')], 1500);
  await R.settle();
  // Before Mark paid: ring and say what it records (Rich, Dec 13).
  assert.equal(await p.inputValue('#oot-pay-mark .pm-amt'), '300.00');
  R.say(pat, 'sum');
  await R.showEach(pat, [p.locator('#oot-pay-mark .pm-amt'), p.locator('#oot-pay-mark .pm-how button[data-m="venmo"]'), p.locator('#oot-pay-mark .pm-date')]);
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  R.say(pat, 'mark');   // request 166: "record" said as the verb (narrate.py PRONOUNCE)
  await tapToast(R, pat, '#oot-pay-mark .pm-go', 'Mark paid', 'paid', /^Paid: Sam Okafor \$300\.00 · Venmo/, Pend);   // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end
  await p.waitForFunction(() => /all square/.test((document.getElementById('oot-pay-person') || {}).innerText || ''), null, { timeout: 10000 });
  R.seg.end(g, pat);

  // ── Sam sees Paid, and reports a problem. ──
  // Request 167: Pat's payment put a red dot on Sam's Pay tab (and "Pat marked you paid" in Needs my attention). Off
  // camera, the toast it raised on Sam's phone has gone before his part starts.
  await sp.locator('#tb-pay .tact-dot').waitFor({ timeout: 15000 });
  await sp.waitForFunction(() => { const t = document.getElementById('app-toast'); return !t || t.style.display === 'none' || getComputedStyle(t).opacity === '0'; }, null, { timeout: 20000 });
  const banner = sp.locator('#oot-home-notices');
  await sp.waitForFunction(() => /Pat Rivera marked you paid \$300\.00|Pat marked you paid \$300\.00/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 15000 });
  // RECEIPT-NOT-RED (request 479): a receipt is the blue NEW ON PAY card, as the line says.
  assert.match(flat(await banner.innerText()), /^NEW ON PAY/);
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  // Review (Dec 14): the banner on Sam's Home is said and ringed, then the red dot.
  R.say(sam, 'samhome');
  await R.showEach(sam, [banner], 1800);
  await R.settle();
  R.say(sam, 'samdot');
  await R.showEach(sam, [sp.locator('#tb-pay')], 1500);
  await R.settle();
  R.say(sam, 'samlog');
  await P.quick(sam, sp.locator('#tb-pay'));
  await sp.waitForSelector('#pay-menu-btn', { state: 'visible' });
  await sp.locator('#tb-pay .tact-dot').waitFor({ state: 'detached', timeout: 5000 });   // opening Pay cleared it
  // PAY-REWORK (Dec 26): the Pay log is in Pay ⋮; HARD RULE 1: the menu is seen while the menu line is said, then Pay log.
  R.say(sam, 'samlog2');
  const samLogItem = sp.locator('#pay-action-sheet .pay-menu-log');
  if (RECORD) R.afterNextTap(async () => { await samLogItem.waitFor({ state: 'visible' }); await sp.waitForTimeout(400); });
  await P.quick(sam, sp.locator('#pay-menu-btn'));
  await samLogItem.waitFor({ state: 'visible' });
  // MENU LINE DROPPED (the bandleader, Dec 27): no menu line; the open menu is seen during the tap's own hold, then the
  // item is tapped (no extra wait: rule 14, no silence over 3.5 s).
  R.say(sam, 'samlog3');
  await P.tap(sam, samLogItem, 'Pay log', samLogItem.locator('.songs-sheet-btn-label'));
  R.say(sam, 'sam');
  await P.quick(sam, sp.locator('#oot-pay-log #pl .pay-log-row', { hasText: VENUE }).first());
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
  assert.match(await sp.getAttribute('#pe-rep-note', 'placeholder'), /^e\.g\. /);   // the app's example; Sam writes Sam's own
  R.say(sam, 'send');
  await typeInLine(R, L, sam, '#pe-rep-note', NOTE, 0.5);
  await R.showEach(sam, [sp.locator('#pe-rep-note')], 900);   // what was typed, held and ringed, before Send
  // Review (Dec 23): Send was tapped 2.6 s after its words, in silence; its own line now, tapped as it ends.
  R.say(sam, 'send2');
  await tapToast(R, sam, '#oot-pay-problem .pe-rep-send', 'Send to the bandleader', 'sent', /^Sent to the bandleader$/, Pend);   // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end
  await sp.waitForFunction(() => /You reported/.test((document.querySelector('#oot-pay-split .pe-report') || {}).innerText || ''), null, { timeout: 10000 });
  // Review r1-D: the toast lay over the status under it; once it has faded, the status is said and ringed.
  await toastFaded(sp);
  const repBox = sp.locator('#oot-pay-split .pe-rep-box');
  assert.match(flat(await repBox.innerText()), /Waiting for the bandleader$/);
  R.say(sam, 'waiting');
  await R.showEach(sam, [repBox], 1500);
  await R.settle();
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
  assert.match(flat(await corr.locator('.pe-quote').innerText()), new RegExp(NOTE));
  // Review r1-D: the lesson said "Tap Edit payout, or Not a mistake" and stopped. Now Not a mistake is explained, and
  // Edit payout is shown through to what Sam sees.
  R.say(pat, 'fix');
  await RR.along(pat, 'fix', [[corr.locator('.pe-quote'), 'note'], [[corr.locator('.pe-dec-edit'), corr.locator('.pe-dec-no')], 'two buttons']]);
  // Language review (Dec 23): both buttons, in screen order, each ringed as it's named.
  R.say(pat, 'fixb');
  await RR.along(pat, 'fixb', [[corr.locator('.pe-dec-edit'), 'Edit payout'], [corr.locator('.pe-dec-no'), 'Not a mistake']]);
  R.say(pat, 'edit');
  await P.tap(pat, corr.locator('.pe-dec-edit'), 'Edit payout');
  const top = p.locator('#pf #pe-top');
  await top.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(flat(await top.innerText()), new RegExp('Sam Okafor says.*' + NOTE));
  R.say(pat, 'editopen');
  await P.show(pat, top);
  const shares = p.locator('#pay-split .psx-p', { hasText: 'Sam Okafor' }).locator('.psx-shares');
  await shares.waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(await shares.inputValue(), '1.5');
  // Review: the form snapped to Sam's row with 2 already in; now it glides there showing 1.5, then 2 is typed.
  await shares.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'smooth' }));   // SHORTCUT: a finger scroll
  if (RECORD) await p.waitForTimeout(700);
  R.say(pat, 'shares');
  if (RECORD) await R.spot(pat, shares);
  await shares.fill('');
  await typeInLine(R, L, pat, shares, '2');
  await RR.done(pat, shares);
  await R.settle();
  // Review r2-D: two shares for Sam split the same pot, so Pat, Dana and Jo drop from $200 to $180. The Changes box
  // shows it; the line says it, with the box ringed.
  const chg = p.locator('#pe-changes');
  await p.waitForFunction(() => /Pat \$200\.00 → \$180\.00/.test((document.getElementById('pe-changes') || {}).innerText || ''), null, { timeout: 10000 });
  const chgText = flat(await chg.innerText());
  for (const n of ['Pat', 'Dana', 'Jo']) assert.match(chgText, new RegExp(n + ' \\$200\\.00 → \\$180\\.00'));
  // Take-6 review: one ring on the whole box also took in Sam's line while only Pat, Dana and Jo were named. Sam's
  // line is ringed on "Sam's share", then the three others together on their names.
  const chRow = (n) => chg.locator('.pe-ch[data-person]', { hasText: n }).first();
  R.say(pat, 'pot');
  await RR.along(pat, 'pot', [[chRow('Sam'), "Sam's share"], [[chRow('Pat'), chRow('Jo'), chRow('Dana')], 'Pat, Jo and Dana']]);
  // Take-2 film: the scroll's 0.6 s came out of the typing's time and the words ran 0.12 s past the line, so the box
  // is brought up before the line starts.
  const why = p.locator('#pe-why');
  await why.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'smooth' }));   // SHORTCUT: a finger scroll
  if (RECORD) await p.waitForTimeout(600);
  R.say(pat, 'why');
  if (RECORD) await R.spot(pat, why);
  await typeInLine(R, L, pat, why, 'Two shares for the PA');
  await RR.done(pat, why);
  // Take-5 film: Sam's "payout changed" note (up ~8 s) arrived during Pat's lines and was gone by Sam's. Sam's phone,
  // off camera, is offline until Sam's part starts, so the note arrives as it begins (SHORTCUT: setOffline).
  await sp.context().setOffline(true);
  R.say(pat, 'save');
  await tapToast(R, pat, p.locator('#pf .r2 button').first(), 'Save changes', 'saved', new RegExp('^' + VENUE + ' updated · \\d+ bandmates? told'), Pend);
  R.seg.end(g, pat);
  await sp.context().setOffline(false);

  // ── Sam: the report says Fixed. ──
  const st = sp.locator('#oot-pay-split .pe-rep-st');
  // Review (Dec 23): Sam's "payout changed" note flashed by in the switch; now the switch waits for it and it is said.
  // Take-4 film: waiting for "Fixed" first spent the note's 8 s before the line, so the switch starts the moment the
  // note shows ("Fixed" is checked on its own line below).
  const chgNote = sp.locator('#app-toast').filter({ hasText: /payout changed/ });
  await chgNote.waitFor({ state: 'visible', timeout: 20000 });
  // Take-6 review: Sam's part opened on the old amounts, then the sheet re-drew; it now opens once Sam's row is new.
  try { await sp.waitForFunction(() => /\$360\.00/.test([...document.querySelectorAll('#oot-pay-split .ps-row')].map((e) => e.innerText).join(' ')), null, { timeout: 20000 }); }
  catch (e) { console.log('[TUT-SETTLE Sam split]', JSON.stringify(await sp.evaluate(() => (document.getElementById('oot-pay-split') || {}).innerText || 'no sheet'))); throw e; }
  // Take-7 review: 0.2 s of the old amounts still made the cut (the picture runs a beat behind the page): 700 ms now.
  if (RECORD) await sp.waitForTimeout(700);
  g = R.seg.start(sam, 'sam');
  await toastLine(R, P, sam, 'samnote', /payout changed/);
  await sp.waitForFunction(() => { const t = document.getElementById('app-toast'); return !t || t.style.display === 'none' || getComputedStyle(t).opacity === '0'; }, null, { timeout: 20000 });
  await sp.waitForFunction(() => /Fixed: the payout was edited/.test((document.querySelector('#oot-pay-split .pe-rep-st') || {}).innerText || ''), null, { timeout: 20000 });
  R.say(sam, 'samfixed');
  await R.showEach(sam, [st], 1500);
  // Language review (Dec 23): the fix's payoff, said: Sam's new pay and what's still owed.
  const samNow = sp.locator('#oot-pay-split .ps-row', { hasText: 'Sam Okafor' }).first();
  assert.match(flat(await samNow.innerText()), /\$360\.00[\s\S]*\$60\.00 still owed/, 'Sam is now $360, $60 still owed');
  R.say(sam, 'samowed');
  await R.showEach(sam, [samNow], 1500);
  await R.settle();
  // The last lesson in Help's order before second-band: its Next line, on Sam's phone (what the bandmate sees).
  await R.closing(sam, 'last');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-SETTLE taps]', JSON.stringify(P.taps()));

  // What it left behind: Sam's Venmo payment against the payout, and his waiting report.
  const B = bands.harbor;
  const pay = Object.values(await listDocs(testEnv, `bands/${B}/pay`));
  assert.deepEqual(pay.filter((x) => x.kind === 'payment' && x.date === D(11).ymd).map((x) => [x.toName, x.cents, x.method]), [['Sam Okafor', 30000, 'venmo']]);
  assert.deepEqual(Object.values(await listDocs(testEnv, `bands/${B}/payCorrections`)).map((c) => [c.toName, c.note, c.status]), [['Sam Okafor', NOTE, 'fixed']]);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt, { marked: true }); checkRoll(sam, vs, closedAt, { marked: true });   // the drift markers decide (an idle phone can lose its tail)
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-SETTLE cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
