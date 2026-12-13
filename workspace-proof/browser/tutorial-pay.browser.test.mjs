// Browser story TUT-PAY (recut TUT-RECUT 25, from pay 1–15 and sub-gig's flat fee): the lesson "Split the gig pay", on
// Pat's phone, in template 2. Harbor Street Band has its five people, its logo and band photo, the profile photos, Rosa
// as a guest (she subbed for Ed), and last Saturday's gig (Dec 5) at Pier Street Hall.
// Pat: Home → Pay → New pay entry → Split gig pay → the form has picked the gig and filled its venue → $1,200 gross and
// $150 expenses → Change → Ed didn't play (untick) → Sam brought the sound gear (+ + : 1.5 shares) and why → tick Rosa →
// Flat amount → $150 and why → Add → Pay log → the gig → each person's pay and why; Edit payout is pointed at.
// How to pay me and Settle up are the next two lessons.
//
// It also proves PAY-GIG: pay is logged against the gig (its date and id), and a missing venue or amount says so;
// PAY-FIX: an owner or admin can edit or remove a payout, a musician can't.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/pay/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test (a person would text them), off camera; Ed, Jo and
//     Dana join on phones that are closed straight after (harborStreet); Rosa joins off camera (J.join) and Pat makes
//     her a guest off camera (Mates → her ⋮ → Change role… → Guest: the lesson "Bring in a sub for a gig");
//   - the art and profile photos are given to the app's pickers with setInputFiles, off camera;
//   - the past gig is added off camera through Calendar (the lesson "Book a gig" shows that);
//   - the phones' clock is set to Thursday Dec 10, 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - the reasons are picked with selectOption (a phone shows its own list for the menu);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK, CAST, CTX2, BAND, setInstruments, myPhoto, PORTRAITS } from './tutorial-kit.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { sayToast } from './tutorial-calfind.mjs';
import { artShows, paced } from './tutorial-paced.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('pay', { v2: true });
const GIG = 'Pier Street Social', VENUE = 'Pier Street Hall', DATE = '2026-12-05', SHORT = 'Sat, Dec 5';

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

test('TUT-PAY Split the gig pay: Pat splits last Saturday\'s gig (Ed sat out, Sam 1.5 shares and why, Rosa a flat fee) and opens the payout', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  const init = clockScript(CLOCK);
  const pat = await J.phone('TUTPAY-pat', [], L.INIT, L.VCTX);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTPAY-sam', [], init, CTX2);   // not filmed in this lesson
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init });
  // Off camera: Rosa joins and is made a guest; she plays bass.
  const rosa = await J.phone('TUTPAY-rosa', [], init, CTX2);
  await J.join(rosa, await J.inviteLink(p), CAST.rosa.name, CAST.rosa.email, BAND);
  if (PORTRAITS.rosa) await myPhoto(J, rosa.page, 'rosa');
  await rosa.ctx.close();
  await setInstruments(J, p, [CAST.rosa.name]);
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  const rosaRow = p.locator('#ml [data-mid]', { hasText: CAST.rosa.name }).first();
  await rosaRow.waitFor({ timeout: 15000 });
  await rosaRow.locator('.oot-pop-kebab').click();
  await p.click('.cal-ev-menu .mbr-role-item');
  await p.locator('#oot-roles .roles-row', { hasText: CAST.rosa.name }).locator('.roles-set[data-role="guest"]').click();
  await waitForToast(p, (t) => /^Role updated$/);
  await J.closeOverlays(p);
  await J.addGig(p, { months: 0, day: 5, name: GIG, venue: VENUE, settime: '8:00 PM' });
  await J.closeOverlays(p);
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // rule 7: the band's logo and photo on the filmed Home
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── Pat splits the gig's pay. ──
  const g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  await P.quick(pat, p.locator('#tb-pay'));
  await p.locator('#pay-balances .pb-log-open', { hasText: 'Pay log · nothing logged yet' }).waitFor();
  R.say(pat, 'new');
  await P.tap(pat, '#sc-pay button.ab', 'New pay entry');
  await p.waitForSelector('#pay-more .pay-new-split', { state: 'visible' });
  R.say(pat, 'split');
  await P.tap(pat, '#pay-more .pay-new-split', 'Split gig pay', '#pay-more .pay-new-split b');
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  // PAY-GIG: the form starts on the gig, its venue filled in.
  assert.equal(await p.inputValue('#pv'), VENUE);
  assert.deepEqual(await p.$$eval('#pgig option', (o) => o.map((x) => x.textContent)), [VENUE + ' · ' + SHORT, 'Not on the calendar (dated today)']);
  R.say(pat, 'split2');
  await R.showEach(pat, [p.locator('#pgig'), p.locator('#pv')]);
  await P.settle(pat);
  R.say(pat, 'amounts');
  await R.type(pat, '#pg', '1200');
  await R.type(pat, '#pe', '150');
  await p.locator('#pe').blur();
  await R.showEach(pat, [p.locator('#pg'), p.locator('#pe')]);   // Rich, Dec 13: what was typed or picked, held and ringed
  await P.settle(pat);
  R.say(pat, 'change');
  assert.equal(flat(await p.innerText('#pay-split [data-split-line]')), 'Split equally · 5 players');
  await P.tap(pat, '#pay-split .psx-change', 'Change');
  const row = (n) => p.locator('#pay-split .psx-p', { hasText: n });
  await row('Ed Brooks').waitFor({ state: 'visible' });
  R.say(pat, 'ed');
  await P.quick(pat, row('Ed Brooks').locator('label.psx-name'));
  assert.equal(await row('Ed Brooks').locator('.psx-on').isChecked(), false);
  await R.showEach(pat, [row('Ed Brooks')]);
  R.say(pat, 'plus');
  await P.quick(pat, row('Sam Okafor').locator('.psx-plus'));
  R.say(pat, 'plus2');
  await P.quick(pat, row('Sam Okafor').locator('.psx-plus'));
  assert.equal(await row('Sam Okafor').locator('.psx-shares').inputValue(), '1.5');
  await R.showEach(pat, [row('Sam Okafor').locator('.psx-shares')]);
  R.say(pat, 'why');
  await P.pick(pat, row('Sam Okafor').locator('.psx-why'), 'Brought the PA / gear');
  await R.showEach(pat, [row('Sam Okafor').locator('.psx-why')]);
  R.say(pat, 'tick');
  assert.match(flat(await row('Rosa Diaz').innerText()), /^Rosa Diaz \(guest\)$/, 'a guest starts unticked');
  await P.quick(pat, row('Rosa Diaz').locator('.psx-on'));
  await R.showEach(pat, [row('Rosa Diaz')]);
  R.say(pat, 'flat');
  await P.tap(pat, row('Rosa Diaz').locator('.psx-mode'), 'Flat amount');
  R.say(pat, 'fee');
  await R.type(pat, row('Rosa Diaz').locator('.psx-flat'), '150');
  await P.pick(pat, row('Rosa Diaz').locator('.psx-why'), 'Agreed flat rate');
  await R.showEach(pat, [row('Rosa Diaz').locator('.psx-flat'), row('Rosa Diaz').locator('.psx-why')]);
  await P.settle(pat);
  // Before Add: ring and say what the split comes to (Rich, Dec 13).
  const sum = flat(await p.innerText('#pay-split [data-split-sum]'));
  console.log('[TUT-PAY sum]', sum);
  assert.match(sum, /A share \$200\.00$/);
  assert.equal(flat(await row('Sam Okafor').locator('.psx-amt').innerText()), '$300.00');
  R.say(pat, 'sum');
  await R.showEach(pat, [p.locator('#pay-split [data-split-sum]'), row('Sam Okafor').locator('.psx-amt'), row('Rosa Diaz')]);
  await P.settle(pat);
  R.say(pat, 'add');
  await P.tap(pat, '#pf button.sb', 'Add');
  await sayToast(R, pat, 'logged', new RegExp('^' + VENUE + ' logged\\. Tap it to mark people paid\\.$'));   // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end
  await p.waitForSelector('#oot-pay-new', { state: 'detached' });
  const logPill = p.locator('#pay-balances .pb-log-open', { hasText: /Pay log · 1 entry · last / });
  await logPill.waitFor();
  R.say(pat, 'log');
  console.log('[TUT-PAY totals]', flat(await p.innerText('#bt')), flat(await p.innerText('#mc2')));
  assert.equal(flat(await p.innerText('#mc2')), '$200.00', 'Pat\'s cut');
  await R.showEach(pat, [p.locator('#bt').locator('xpath=..'), p.locator('#mc2').locator('xpath=..')]);
  await P.quick(pat, logPill);
  await p.waitForSelector('#oot-pay-log #pl .pay-log-row');
  R.say(pat, 'row');
  await P.quick(pat, p.locator('#oot-pay-log #pl .pay-log-row').first());
  await p.waitForSelector('#oot-pay-split .ps-row');
  const lines = await p.$$eval('#oot-pay-split .ps-row', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
  console.log('[TUT-PAY rows]', JSON.stringify(lines));
  assert.match(lines.find((x) => x.startsWith('Sam Okafor')), /1\.5 shares Why: Brought the PA \/ gear \$300\.00/);
  assert.match(lines.find((x) => x.startsWith('Rosa Diaz')), /\$150\.00/);
  assert.ok(!lines.some((x) => x.startsWith('Ed Brooks') && /\$[1-9]/.test(x)), 'Ed is paid nothing');
  assert.equal(flat(await p.innerText('#oot-pay-split .ps-remove')), 'Remove this payout…', 'PAY-FIX: an owner can remove it');
  await R.showEach(pat, [p.locator('#oot-pay-split .ps-row', { hasText: 'Sam Okafor' }).first(), p.locator('#oot-pay-split .ps-row', { hasText: 'Rosa Diaz' }).first()]);
  await P.settle(pat);
  R.say(pat, 'fix');
  assert.equal(flat(await p.innerText('#oot-pay-split .ps-edit')), 'Edit payout');
  await P.show(pat, p.locator('#oot-pay-split .ps-edit'));
  await P.settle(pat);
  await R.closing(pat, 'next');
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-PAY taps]', JSON.stringify(P.taps()));

  // Off camera, PAY-FIX: Sam (a musician) has no Remove and no Edit payout.
  await J.openPayLog(sp);
  await sp.locator('#pl .pay-log-row').first().click();
  await sp.waitForSelector('#oot-pay-split .ps-row');
  assert.equal(await sp.locator('#oot-pay-split .ps-remove').count(), 0, 'a musician has no Remove');
  assert.equal(await sp.locator('#oot-pay-split .ps-edit').count(), 0, 'a musician has no Edit payout');
  // PAY-GIG: a missing venue or amount says so (Add used to do nothing); the paid gig is marked in the list.
  await J.closePayLog(p);
  await J.closeOverlays(p);
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
  assert.deepEqual(await p.$$eval('#pgig option', (o) => o.map((x) => x.textContent)), [VENUE + ' · ' + SHORT + ' (pay logged)', 'Not on the calendar (dated today)'], 'the paid gig is marked');
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => t.text === 'Add the venue');
  await p.fill('#pv', 'Harbor Pub');
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => t.text === 'Add the gross pay');
  await p.click('#oot-pay-new .ps-close');

  // What it left behind: one payout logged against the gig with its date: Ed not paid, Sam 1.5 shares and why, Rosa $150 flat.
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const docs = Object.values(await listDocs(testEnv, `bands/${B}/pay`));
  const gig = Object.entries(await listDocs(testEnv, `bands/${B}/events`)).find(([, e]) => e.type === 'gig');
  const payout = docs.find((x) => x.kind !== 'payment');
  assert.deepEqual([payout.venue, payout.gross, payout.exp, payout.date, payout.gigId], [VENUE, 1200, 150, DATE, String(gig[1].id != null ? gig[1].id : gig[0])]);
  const by = Object.fromEntries(payout.lineup.map((x) => [x.name, x]));
  assert.deepEqual([by['Sam Okafor'].shares, by['Sam Okafor'].cents, by['Sam Okafor'].note], [1.5, 30000, 'Brought the PA / gear']);
  assert.deepEqual([by['Rosa Diaz'].flat, by['Rosa Diaz'].cents, by['Rosa Diaz'].note], [15000, 15000, 'Agreed flat rate']);
  assert.ok(!by['Ed Brooks'] || !by['Ed Brooks'].cents, 'Ed is paid nothing');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt);
  if (RECORD) keepTake(L, { pat: vp }, R);
  if (RECORD) console.log('[TUT-PAY cut]', JSON.stringify(cut2(L, { pat: vp }, R.cues, R.segs, R.zooms)));
});
