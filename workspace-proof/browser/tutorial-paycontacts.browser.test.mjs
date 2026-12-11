// Browser story TUT-P (VID-4g): the lesson "Gig pay and band contacts", on two phones.
// Pat: Pay → + New pay entry → Split gig pay → the form has picked last week's gig and filled its venue → gross and expenses → Add →
// band total and Pat's cut → tap the payout → each musician's share. Sam: Pay → the same total, his own cut, Gig History
// shows the gig as paid. Pat: Mates → Contacts → + Add Contact → name, role, venue, phone, prefers a text → Add contact.
// Sam: Mates → Contacts → the contact, with how to reach them.
//
// It also proves PAY-GIG: pay used to be dated the day it was typed, so a gig paid the next day never showed as paid in
// Gig History; now it is logged against the gig (its date and id), and a missing venue or amount says so. PAY-FIX: a
// payout logged wrong had no way off the screen; an owner or admin now removes it from its breakdown (musicians can't).
// CONTACT-SELF: the person who added a contact got a "New contact added" banner about it.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/pay-contacts/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation link is handed from Pat's phone to Sam's by the test (a person would text it), off camera;
//   - the past gig is added off camera through Calendar (the lesson "Book or change a gig" shows that);
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - if the gig's date falls in last month, Calendar's month is changed with a drag (a swipe on a phone);
//   - footage only: tap rings, the gold outline and the name labels (tutorial-kit.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, FOOTAGE, cut, flat } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('pay-contacts');
const BAND = 'Harbor Street Band';
const GIG = 'Pier Street Social';
const VENUE = 'Pier Street Hall';
const CONTACT = 'Dana Reyes (fictional)';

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

test('TUT-P Gig pay and band contacts: Pat logs last week\'s gig pay against the gig, Sam sees his cut and the gig marked paid; Pat adds a contact and Sam has it', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  const d = new Date(Date.now() - 4 * 864e5), now = new Date();
  const months = (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth();
  const short = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  // Off camera: Pat's band, Sam's invitation and last week's gig, through the app's own screens.
  const pat = await J.phone('TUTP-pat', [], RECORD ? FOOTAGE : null, L.VCTX);
  pat.t0 = Date.now();   // its recording starts with its page
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const link = await J.inviteLink(p);
  const sam = await J.phone('TUTP-sam', [], RECORD ? FOOTAGE : null, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await J.join(sam, link, 'Sam Okafor', 'sam@example.test', BAND);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await J.addGig(p, { months, day: d.getDate(), name: GIG, venue: VENUE, settime: '8:00 PM' });
  await J.closeOverlays(p);
  await J.openTab(p, 'home', '#home-menu-btn');
  // Off camera: the 6-second welcome toast from starting the band has finished.
  if (RECORD) await p.waitForTimeout(6500);

  // ── Pat logs the pay. ──
  let g = R.seg.start(pat, 'pat');
  R.say(pat, 'log');
  await R.quick(pat, p.locator('#tb-pay'));
  await p.locator('#pay-balances .pb-log-open', { hasText: 'Pay log · nothing logged yet' }).waitFor();
  await R.tap(pat, '#sc-pay button.ab', 'New pay entry', 0.6);
  await R.tap(pat, '#pay-more .pay-new-split', 'Split gig pay', 0.6, '#pay-more .pay-new-split b');
  await p.waitForSelector('#pf #pgig', { state: 'visible' });
  // PAY-GIG: the form starts on the gig, its venue filled in.
  assert.equal(await p.inputValue('#pv'), VENUE);
  assert.deepEqual(await p.$$eval('#pgig option', (o) => o.map((x) => x.textContent)), [VENUE + ' · ' + short, 'Not on the calendar (dated today)']);
  await R.show(pat, p.locator('#pgig'), 0.95);
  await R.settle();
  R.say(pat, 'amounts');
  await R.type(pat, '#pg', '600');
  await R.type(pat, '#pe', '100');
  await R.tap(pat, '#pf button.sb', 'Add', 0.9);
  // The log sits behind the "Pay log" pill (Dec 11): it counts the entry and names the latest date.
  const logPill = p.locator('#pay-balances .pb-log-open', { hasText: /Pay log · 1 entry · last / });
  await logPill.waitFor();
  await R.settle();
  R.say(pat, 'split');
  assert.deepEqual([flat(await p.innerText('#bt')), flat(await p.innerText('#mc2')), flat(await p.innerText('#cs'))], ['$500.00', '$250.00', '/ 2 members']);
  await R.show(pat, p.locator('#sc-pay .fs'), 0.35);
  await R.quick(pat, logPill);
  await p.waitForSelector('#oot-pay-log #pl .pay-log-row');
  assert.equal(flat(await p.innerText('#oot-pay-log #pl .pay-log-row')), '$ ' + VENUE + ' ' + short + ' · 2 to pay $500.00 You: $250.00');   // PAY-PAID: who's still to be paid
  await R.quick(pat, p.locator('#oot-pay-log #pl .pay-log-row').first());
  await p.waitForSelector('#oot-pay-split .ps-row');
  assert.deepEqual(await p.$$eval('#oot-pay-split .ps-row', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ').trim())), ['Pat Rivera (you) 1 share $250.00 Owed $250.00 Mark paid', 'Sam Okafor 1 share $250.00 Owed $250.00 Mark paid']);
  assert.match(flat(await p.innerText('#oot-pay-split .onb-muted')), new RegExp('^' + short + ' · Gross \\$600\\.00 − expenses \\$100\\.00 = \\$500\\.00$'));
  assert.equal(flat(await p.innerText('#oot-pay-split .ps-remove')), 'Remove this payout…', 'PAY-FIX: an owner can remove it');
  await R.show(pat, p.locator('#oot-pay-split .oot-sheet-card'), 0.98);
  await R.settle();
  await J.closePayLog(p);
  R.seg.end(g, pat);

  // ── Sam sees his cut, and the gig marked paid. ──
  g = R.seg.start(sam, 'sam');
  R.say(sam, 'sam');
  await R.quick(sam, sp.locator('#tb-pay'));
  await sp.waitForFunction(() => document.getElementById('bt').textContent === '$500.00', null, { timeout: 15000 });
  assert.equal(flat(await sp.innerText('#mc2')), '$250.00');
  await R.show(sam, sp.locator('#sc-pay .fs'), 0.4);
  await R.quick(sam, sp.locator('#pay-menu-btn'));   // Pay ⋮ → Past gigs (Dec 10: no collapsed section on Pay)
  await R.quick(sam, sp.locator('#pay-action-sheet .songs-sheet-btn', { hasText: 'Past gigs' }));
  const hist = sp.locator('#oot-pay-past .pay-gig-history-row').first();
  await hist.waitFor({ state: 'visible' });
  assert.match(flat(await hist.innerText()), new RegExp(VENUE + ' .* \\$500\\.00 net$'));
  await R.show(sam, hist, 0.98);
  await R.settle();
  await sp.click('#oot-pay-past .ps-close');   // closes Past gigs before Sam's next scene
  R.seg.end(g, sam);

  // ── Pat adds a contact. ──
  g = R.seg.start(pat, 'pat');
  R.say(pat, 'contact');
  await R.quick(pat, p.locator('#tb-band'));
  await p.waitForSelector('#contacts-pill', { state: 'visible' });
  await R.quick(pat, p.locator('#contacts-pill'));
  await R.tap(pat, '#contacts-add-btn button', 'Add contact', 0.4);
  await p.waitForSelector('#contact-modal.on #ct-name');
  await R.type(pat, '#ct-name', CONTACT);
  await R.type(pat, '#ct-role', 'Sound engineer');
  await R.type(pat, '#ct-org', VENUE);
  await R.type(pat, '#ct-ph', '555-0142');
  await p.selectOption('#ct-pref', 'text');
  await R.tap(pat, '#contact-save-btn', 'Add contact', 0.95);
  await p.waitForFunction((n) => document.getElementById('contacts-list').innerText.includes(n), CONTACT, { timeout: 15000 });
  await R.settle();
  // CONTACT-SELF: Pat isn't told about the contact Pat just added (Sam is).
  assert.equal(await p.locator('#app-banner:visible', { hasText: 'New contact added' }).count(), 0);
  R.seg.end(g, pat);

  // ── Sam has it. ──
  g = R.seg.start(sam, 'sam');
  R.say(sam, 'samcontact');
  await R.quick(sam, sp.locator('#tb-band'));
  await sp.waitForSelector('#contacts-pill', { state: 'visible' });
  if (!(await sp.locator('#contacts-add-btn button').isVisible())) await R.quick(sam, sp.locator('#contacts-pill'));
  const row = sp.locator('#contacts-list [data-contact-id]', { hasText: CONTACT }).first();
  await row.waitFor({ state: 'visible', timeout: 15000 });
  await R.quick(sam, row.locator('[data-cid2]'));
  await sp.waitForFunction((n) => /Prefers: a text/.test(document.getElementById('contacts-list').innerText), CONTACT, { timeout: 10000 });
  const card = flat(await row.innerText());
  assert.match(card, new RegExp('Sound engineer · ' + VENUE));
  assert.match(card, /555-0142/);
  await R.show(sam, row, 0.98);
  await R.settle();
  R.seg.end(g, sam);
  R.allQuotedChecked();

  // Off camera, PAY-FIX: Sam (a musician) can't remove a payout; Pat removes it, and it comes off Sam's screen too.
  await J.openPayLog(sp);
  await sp.locator('#pl .pay-log-row').first().click();
  await sp.waitForSelector('#oot-pay-split .ps-row');
  assert.equal(await sp.locator('#oot-pay-split .ps-remove').count(), 0, 'a musician has no Remove');
  await J.closePayLog(sp);
  await J.openPayLog(p);
  await p.locator('#pl .pay-log-row').first().click();
  await p.click('#oot-pay-split .ps-remove');
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(flat(await p.innerText('#app-confirm')), new RegExp('Remove this payout\\? ' + VENUE + ' · ' + short + ' · \\$500\\.00 net\\.'));
  await p.click('#app-confirm-cancel');
  assert.equal(await p.locator('#oot-pay-split').count(), 1, 'Cancel keeps it');
  const kept = Object.values(await listDocs(testEnv, `bands/${B}/pay`));
  // A missing amount or venue says so (Add used to do nothing).
  await J.closePayLog(p);
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
  // Every gig on the calendar is paid: the form opens on "Not on the calendar", the paid gig marked.
  assert.equal(await p.inputValue('#pgig'), '');
  assert.equal(await p.inputValue('#pv'), '', 'not on the calendar: no venue filled in');
  assert.deepEqual(await p.$$eval('#pgig option', (o) => o.map((x) => x.textContent)), [VENUE + ' · ' + short + ' (pay logged)', 'Not on the calendar (dated today)'], 'the paid gig is marked');
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => t.text === 'Add the venue');
  await p.fill('#pv', 'Harbor Pub');
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => t.text === 'Add the gross pay');
  await p.fill('#pv', '');
  // Validation keeps the sheet open; its × closes it (PAY-CONSISTENCY: Split gig pay is a Pay sheet).
  assert.equal(await p.locator('.oot-action-backdrop#oot-pay-new > .oot-action-sheet #pf').count(), 1);
  await p.click('#oot-pay-new .ps-close');
  await p.waitForSelector('#oot-pay-new', { state: 'detached' });
  await J.openPayLog(p);
  await p.locator('#pl .pay-log-row').first().click();

  // What it left behind: one payout, logged against the gig with the gig's date; one contact.
  const gig = Object.entries(await listDocs(testEnv, `bands/${B}/events`)).find(([, e]) => e.type === 'gig');
  assert.deepEqual(kept.map((x) => [x.venue, x.gross, x.exp, x.date, x.gigId]), [[VENUE, 600, 100, key(d), String(gig[1].id != null ? gig[1].id : gig[0])]]);
  assert.deepEqual(Object.values(await listDocs(testEnv, `bands/${B}/contacts`)).map((c) => [c.name, c.role, c.org, c.ph]), [[CONTACT, 'Sound engineer', VENUE, '555-0142']]);
  await p.click('#oot-pay-split .ps-remove');
  await p.click('#app-confirm-ok');
  await waitForToast(p, (t) => t.text === 'Payout removed');
  await sp.waitForFunction(() => document.getElementById('bt').textContent === '$0.00', null, { timeout: 15000 });
  assert.deepEqual(Object.keys(await listDocs(testEnv, `bands/${B}/pay`)), []);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) cut(L, { pat: vp, sam: vs }, R.cues, [...R.segs, { card: 'more' }]);
});
