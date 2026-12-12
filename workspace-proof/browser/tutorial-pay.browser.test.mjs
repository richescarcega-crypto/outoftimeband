// Browser story TUT-PAY: the lesson "Gig pay", on two phones (split from "Gig pay and band contacts", Dec 12).
// Pat: Pay → + New pay entry → Split gig pay → the form has picked last week's gig and filled its venue → gross and
// expenses → Change → Ed didn't play (untick) → Sam brought the sound gear (+ + : 1.5 shares) → why → Flat amount is
// pointed at → Add → Pay log → the gig → each person's pay and why, and Edit payout. Sam: Pay ⋮ → How to pay me → his
// Venmo, Venmo preferred → Save. Pat: Who's owed → Sam → Settle up → Pay with Venmo is offered (never tapped: it would
// leave the app) → Venmo already picked → Mark paid → Sam's sheet shows the payment, by Venmo, and nothing owed.
//
// It also proves PAY-GIG: pay is logged against the gig (its date and id), and a missing venue or amount says so.
// PAY-FIX: a payout logged wrong can be removed from its breakdown by an owner or admin (musicians can't).
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/pay/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed from Pat's phone to Sam's and Ed's by the test (a person would text them), off camera;
//   - the past gig is added off camera through Calendar (the lesson "Book or change a gig" shows that);
//   - the band's logo and Home photo are set off camera through the app's own pickers (bandArt);
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - if the gig's date falls in last month, Calendar's month is changed with a drag (a swipe on a phone);
//   - the reason is picked with selectOption (a phone shows its own list for the menu);
//   - footage only: tap rings, the gold outline and the name labels (tutorial-kit.mjs), and a toast lying over what a
//     line points at is hidden (page.evaluate in the kit).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, bandArt, FOOTAGE, cut, flat } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('pay');
const BAND = 'Harbor Street Band';
const GIG = 'Pier Street Social';
const VENUE = 'Pier Street Hall';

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

const key = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

test('TUT-PAY Gig pay: Pat splits last week\'s gig (Ed sat out, Sam gets 1.5 shares and why), Sam saves his Venmo, Pat settles up with Sam by Venmo', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  const d = new Date(Date.now() - 4 * 864e5), now = new Date();
  const months = (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth();
  const short = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  // Off camera: Pat's band, Sam's and Ed's invitations and last week's gig, through the app's own screens.
  const pat = await J.phone('TUTPAY-pat', [], RECORD ? FOOTAGE : null, L.VCTX);
  pat.t0 = Date.now();   // its recording starts with its page
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await bandArt(J, p);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const sam = await J.phone('TUTPAY-sam', [], RECORD ? FOOTAGE : null, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await J.join(sam, await J.inviteLink(p), 'Sam Okafor', 'sam@example.test', BAND);
  await J.openTab(sp, 'home', '#home-menu-btn');
  const ed = await J.phone('TUTPAY-ed', [], null, L.VCTX);
  await J.join(ed, await J.inviteLink(p), 'Ed Marsh', 'ed@example.test', BAND);
  await ed.ctx.close();
  await J.addGig(p, { months, day: d.getDate(), name: GIG, venue: VENUE, settime: '8:00 PM' });
  await J.closeOverlays(p);
  await J.openTab(p, 'home', '#home-menu-btn');
  if (RECORD) await p.waitForTimeout(6500);   // off camera: the welcome toast from starting the band has finished

  // ── Pat splits the gig's pay. ──
  let g = R.seg.start(pat, 'pat');
  R.say(pat, 'pay');
  await R.quick(pat, p.locator('#tb-pay'));
  await p.locator('#pay-balances .pb-log-open', { hasText: 'Pay log · nothing logged yet' }).waitFor();
  await R.settle();
  R.say(pat, 'new');
  await R.tap(pat, '#sc-pay button.ab', 'New pay entry');
  await p.waitForSelector('#pay-more .pay-new-split', { state: 'visible' });
  await R.settle();
  R.say(pat, 'split');
  await R.tap(pat, '#pay-more .pay-new-split', 'Split gig pay', 0.6, '#pay-more .pay-new-split b');
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  // PAY-GIG: the form starts on the gig, its venue filled in.
  assert.equal(await p.inputValue('#pv'), VENUE);
  assert.deepEqual(await p.$$eval('#pgig option', (o) => o.map((x) => x.textContent)), [VENUE + ' · ' + short, 'Not on the calendar (dated today)']);
  await R.settle();
  R.say(pat, 'split2');
  await R.show(pat, p.locator('#pgig'));
  await R.settle();
  R.say(pat, 'amounts');
  await R.type(pat, '#pg', '600');
  await R.type(pat, '#pe', '100');
  await p.locator('#pe').blur();
  await R.settle();
  R.say(pat, 'change');
  assert.equal(flat(await p.innerText('#pay-split [data-split-line]')), 'Split equally · 3 players');
  await R.tap(pat, '#pay-split .psx-change', 'Change');
  const row = (n) => p.locator('#pay-split .psx-p', { hasText: n });
  await row('Ed Marsh').waitFor({ state: 'visible' });
  await R.settle();
  R.say(pat, 'ed');
  await R.quick(pat, row('Ed Marsh').locator('label.psx-name'));
  await p.waitForSelector('#pay-split .psx-p[data-on="0"]');
  assert.equal(await row('Ed Marsh').locator('.psx-on').isChecked(), false);
  await R.settle();
  R.say(pat, 'plus');
  await R.quick(pat, row('Sam Okafor').locator('.psx-plus'));
  await R.settle();
  R.say(pat, 'plus2');
  await R.quick(pat, row('Sam Okafor').locator('.psx-plus'));
  assert.equal(await row('Sam Okafor').locator('.psx-shares').inputValue(), '1.5');
  await R.settle();
  R.say(pat, 'why');
  const why = row('Sam Okafor').locator('.psx-why');
  await R.show(pat, why, 0.5);
  await why.selectOption('Brought the PA / gear');
  await R.settle();
  R.say(pat, 'flat');
  await R.show(pat, row('Sam Okafor').locator('.psx-mode'));
  assert.equal(flat(await row('Sam Okafor').locator('.psx-mode').innerText()), 'Flat amount');
  await R.settle();
  R.say(pat, 'add');
  assert.equal(flat(await row('Sam Okafor').locator('.psx-amt').innerText()), '$300.00');
  await R.tap(pat, '#pf button.sb', 'Add');
  await waitForToast(p, (t) => t.text.startsWith(VENUE + ' logged'));
  const logPill = p.locator('#pay-balances .pb-log-open', { hasText: /Pay log · 1 entry · last / });
  await logPill.waitFor();
  await R.settle();
  R.say(pat, 'log');
  assert.deepEqual([flat(await p.innerText('#bt')), flat(await p.innerText('#mc2'))], ['$500.00', '$200.00']);
  await R.show(pat, p.locator('#sc-pay .fs'), 0.35);
  await R.quick(pat, logPill);
  await p.waitForSelector('#oot-pay-log #pl .pay-log-row');
  await R.settle();
  R.say(pat, 'row');
  await R.quick(pat, p.locator('#oot-pay-log #pl .pay-log-row').first());
  await p.waitForSelector('#oot-pay-split .ps-row');
  const lines = await p.$$eval('#oot-pay-split .ps-row', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
  assert.match(lines.find((x) => x.startsWith('Pat Rivera')), /^Pat Rivera \(you\) 1 share \$200\.00 Owed \$200\.00 Mark paid$/);
  assert.match(lines.find((x) => x.startsWith('Sam Okafor')), /^Sam Okafor 1\.5 shares Why: Brought the PA \/ gear \$300\.00 Owed \$300\.00 Mark paid$/);
  assert.ok(!lines.some((x) => x.startsWith('Ed Marsh') && /\$[1-9]/.test(x)), 'Ed is paid nothing: ' + lines.join(' | '));
  assert.equal(flat(await p.innerText('#oot-pay-split .ps-remove')), 'Remove this payout…', 'PAY-FIX: an owner can remove it');
  await R.show(pat, p.locator('#oot-pay-split .ps-rows'));
  await R.settle();
  R.say(pat, 'fix');
  assert.equal(flat(await p.innerText('#oot-pay-split .ps-edit')), 'Edit payout');
  await R.show(pat, p.locator('#oot-pay-split .ps-edit'));
  await R.settle();
  R.seg.end(g, pat);
  await p.click('#oot-pay-split .ps-close');   // off camera: back to Pay for Pat's next scene
  await J.closePayLog(p);

  // ── Sam says how to pay him. ──
  g = R.seg.start(sam, 'sam');
  R.say(sam, 'sam');
  await R.quick(sam, sp.locator('#tb-pay'));
  await sp.waitForFunction(() => document.getElementById('bt').textContent === '$500.00', null, { timeout: 15000 });
  assert.equal(flat(await sp.innerText('#mc2')), '$300.00');
  await R.settle();
  R.say(sam, 'sam2');
  await R.quick(sam, sp.locator('#pay-menu-btn'));
  const hpItem = sp.locator('#pay-action-sheet .songs-sheet-btn', { hasText: 'How to pay me' });
  await hpItem.waitFor({ state: 'visible' });
  await R.settle();
  R.say(sam, 'sam3');
  await R.quick(sam, hpItem);
  await sp.waitForSelector('#oot-pay-handles .hp-venmo');
  assert.match(flat(await sp.innerText('#oot-pay-handles')), /Only you and the band’s owners and admins can see this\./);
  await R.settle();
  R.say(sam, 'sam4');
  await sp.locator('#oot-pay-handles .hp-venmo').click();
  await R.type(sam, '#oot-pay-handles .hp-venmo', '@sam-okafor-fictional');
  await R.settle();
  R.say(sam, 'sam5');
  await R.quick(sam, sp.locator('#oot-pay-handles .hp-prefer button[data-m="venmo"]'));
  assert.equal(await sp.getAttribute('#oot-pay-handles .hp-prefer button[data-m="venmo"]', 'aria-pressed'), 'true');
  await R.settle();
  R.say(sam, 'sam6');
  await R.tap(sam, '#oot-pay-handles .hp-save', 'Save');
  await waitForToast(sp, (t) => t.text === 'Saved: how to pay you');
  await R.settle();
  R.seg.end(g, sam);

  // ── Pat settles up with Sam. ──
  g = R.seg.start(pat, 'pat');
  R.say(pat, 'owed');
  const owedPill = p.locator('#pay-balances .pb-owed .pb-row');
  await owedPill.waitFor({ state: 'visible' });
  assert.match(flat(await owedPill.innerText()), /^Who’s owed · 2 people \$500\.00/);
  await R.quick(pat, owedPill);
  const samOwed = p.locator('#oot-pay-owed .po-row', { hasText: 'Sam Okafor' });
  await samOwed.waitFor({ state: 'visible' });
  await R.settle();
  R.say(pat, 'owed2');
  await R.quick(pat, samOwed);
  const settle = p.locator('#oot-pay-person .pp-settle');
  await settle.waitFor({ state: 'visible' });
  assert.equal(flat(await settle.innerText()), 'Settle up $300.00');
  await R.settle();
  R.say(pat, 'settle');
  await R.quick(pat, settle);
  const link = p.locator('#oot-pay-mark .pm-link');
  await link.waitFor({ state: 'visible' });
  assert.equal(flat(await link.innerText()), 'Pay $300.00 with Venmo');
  assert.match(await link.getAttribute('data-url'), /venmo\.com\/.*sam-okafor-fictional/i);
  assert.match(flat(await p.innerText('#oot-pay-mark .pm-never')), /never moves money/);
  assert.equal(await p.getAttribute('#oot-pay-mark .pm-how button[data-m="venmo"]', 'aria-pressed'), 'true', 'Sam’s preferred way is picked');
  await R.settle();
  R.say(pat, 'link');
  await R.show(pat, link);
  await R.settle();
  R.say(pat, 'paid');
  await R.tap(pat, '#oot-pay-mark .pm-go', 'Mark paid');
  await waitForToast(p, (t) => t.text === 'Paid: Sam Okafor $300.00 · Venmo');
  const paidRow = p.locator('#oot-pay-person .ps-row[data-payment]');
  await paidRow.waitFor({ state: 'visible' });
  assert.match(flat(await paidRow.innerText()), /^Paid · Venmo /);
  assert.equal(await p.getAttribute('#oot-pay-person .ps-big', 'data-balance'), '0');
  await R.closing(pat, 'done', paidRow);
  R.seg.end(g, pat);
  R.allQuotedChecked();

  // Off camera, PAY-FIX: Sam (a musician) can't remove a payout; Pat can (Cancel keeps it).
  await J.closeOverlays(sp);
  await J.openPayLog(sp);
  await sp.locator('#pl .pay-log-row').first().click();
  await sp.waitForSelector('#oot-pay-split .ps-row');
  assert.equal(await sp.locator('#oot-pay-split .ps-remove').count(), 0, 'a musician has no Remove');
  assert.equal(await sp.locator('#oot-pay-split .ps-edit').count(), 0, 'a musician has no Edit payout');
  await p.click('#oot-pay-person .ps-close');   // back to Who's owed, now Pat alone
  await p.locator('#oot-pay-owed .po-row', { hasText: 'Pat Rivera' }).waitFor();
  assert.equal(await p.locator('#oot-pay-owed .po-row', { hasText: 'Sam Okafor' }).count(), 0, 'Sam is off Who’s owed');
  await p.click('#oot-pay-owed .ps-close');
  await p.waitForSelector('#oot-pay-owed', { state: 'detached' });
  await J.openPayLog(p);
  await p.locator('#pl .pay-log-row').first().click();
  await p.waitForSelector('#oot-pay-split .ps-row');
  assert.match(flat(await p.locator('#oot-pay-split .ps-row', { hasText: 'Sam Okafor' }).innerText()), / Paid$/, 'settled through Settle up: the payout line says Paid (the method is on Sam’s sheet)');
  await p.click('#oot-pay-split .ps-remove');
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(flat(await p.innerText('#app-confirm')), new RegExp('Remove this payout\\? ' + VENUE + ' · ' + short + ' · \\$500\\.00 net\\.'));
  await p.click('#app-confirm-cancel');
  assert.equal(await p.locator('#oot-pay-split').count(), 1, 'Cancel keeps it');
  await J.closePayLog(p);
  // A missing venue or amount says so (Add used to do nothing); the paid gig is marked in the list.
  await J.closeOverlays(p);
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
  assert.deepEqual(await p.$$eval('#pgig option', (o) => o.map((x) => x.textContent)), [VENUE + ' · ' + short + ' (pay logged)', 'Not on the calendar (dated today)'], 'the paid gig is marked');
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => t.text === 'Add the venue');
  await p.fill('#pv', 'Harbor Pub');
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => t.text === 'Add the gross pay');
  await p.click('#oot-pay-new .ps-close');
  await p.waitForSelector('#oot-pay-new', { state: 'detached' });

  // What it left behind: one payout logged against the gig with its date (Ed not paid, Sam 1.5 shares and why),
  // Sam's Venmo, and one payment to Sam by Venmo.
  const docs = Object.values(await listDocs(testEnv, `bands/${B}/pay`));
  const gig = Object.entries(await listDocs(testEnv, `bands/${B}/events`)).find(([, e]) => e.type === 'gig');
  const payout = docs.find((x) => x.kind !== 'payment');
  assert.deepEqual([payout.venue, payout.gross, payout.exp, payout.date, payout.gigId], [VENUE, 600, 100, key(d), String(gig[1].id != null ? gig[1].id : gig[0])]);
  assert.deepEqual(payout.lineup.map((x) => [x.name, x.shares, x.cents, x.note || '']), [['Pat Rivera', 1, 20000, ''], ['Sam Okafor', 1.5, 30000, 'Brought the PA / gear']]);
  assert.deepEqual(docs.filter((x) => x.kind === 'payment').map((x) => [x.toName, x.cents, x.method]), [['Sam Okafor', 30000, 'venmo']]);
  const handles = Object.values(await listDocs(testEnv, `bands/${B}/payHandles`));
  assert.deepEqual(handles.map((h) => [h.venmo, h.prefer]), [['sam-okafor-fictional', 'venmo']]);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) cut(L, { pat: vp, sam: vs }, R.cues, R.segs);
});
