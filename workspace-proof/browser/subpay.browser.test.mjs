// SUB-OWN-PAY (Dec 24; follows Rich's "Members should only see their own pay"): a sub sees their own pay. The whole
// task, from nothing: Lee starts Harbor Lights Trio; Sam joins; Rosa joins and Lee makes her a sub (Guest). Lee logs
// Friday's Elks Lodge gig: $600, Rosa $150 flat (agreed rate), Lee and Sam split the rest ($225 each).
//   - Before: Rosa (a sub with no pay yet) has no Pay tab.
//   - Rosa's phone: the Pay tab appears with her first paid gig. Only her pay: "$150.00 Your pay", Owed, then Paid ·
//     Cash once Lee marks her paid (her open sheet redraws); her own "Something's wrong with this payout?" report.
//     No band totals, no bandmates' amounts, no New pay entry, no Past gigs.
//   - The database: Rosa reads her own line; Sam's line and the payout are refused.
//   - Sam (a musician) sees only his own $225.00; Lee's screens are unchanged.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test (a person would text them);
//   - the gig is added through Calendar a few days back;
//   - the database checks are read-only probes: listDocs reads the emulator with the rules off, and page.evaluate on
//     Rosa's phone asks the database for Sam's line and the payout to show the rules refuse them (it changes nothing);
//   - screenshots only (OOT_SUBPAY_SHOTS=dir): light mode is switched with page.evaluate for the second picture, and a
//     passing toast is hidden. OOT_SUBPAY_BEFORE=1 stops after the "before" pictures (for an older build).
// No seeding, no injected sign-in, no page.evaluate driving the app: every write is a tap or typing.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors, forbiddenSeen } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Lights Trio';
const PHONE = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };   // a Galaxy's size
const SHOTS = process.env.OOT_SUBPAY_SHOTS || '';
const BEFORE = process.env.OOT_SUBPAY_BEFORE === '1';
const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const months = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };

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

async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  if (await page.isVisible('#app-banner-close')) { await page.click('#app-banner-close'); await page.waitForTimeout(500); }   // the "New gig" alert, tapped away
  await page.addStyleTag({ content: '#app-toast{visibility:hidden!important}' });   // screenshot only
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SHOTS, name + '-dark.png') });
  await page.evaluate(() => document.body.classList.add('light'));   // screenshot only
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, name + '-light.png') });
  await page.evaluate(() => { document.body.classList.remove('light'); document.querySelectorAll('style').forEach((x) => { if (x.textContent.startsWith('#app-toast{visibility:hidden')) x.remove(); }); });
}
async function openLog(page) { if (!(await page.locator('#oot-pay-log').count())) { await page.click('#pay-balances .pb-log-open'); await page.waitForSelector('#oot-pay-log #pl'); } }
async function closeLog(page) { if (await page.locator('#oot-pay-log').count()) { await page.click('#oot-pay-log .ps-close'); await page.waitForSelector('#oot-pay-log', { state: 'detached' }); } }
async function openPay(page) {
  await J.openTab(page, 'pay', '#pay-balances .pb-log-open');
  if (await page.isVisible('#oot-pay-split .ps-close')) await page.click('#oot-pay-split .ps-close');
  await closeLog(page);
}
const row = (page, text) => page.locator('#oot-pay-log #pl .pay-log-row', { hasText: text });
async function waitText(page, sel, re, ms = 20000) {
  const end = Date.now() + ms; let t = '';
  while (Date.now() < end) { t = flat(await page.locator(sel).first().innerText().catch(() => '')); if (re.test(t)) return t; await page.waitForTimeout(200); }
  assert.match(t, re);
}

test('SUBPAY1 a sub sees their own pay: Rosa\'s Pay tab comes with her first paid gig, only her line, Paid after Mark paid, her own report; nobody else\'s line', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const lee = await J.phone('SP-lee', [], null, PHONE), p = lee.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(lee, 'Lee Park', 'lee@example.test', BAND);
  const sam = await J.phone('SP-sam', ['$600.00', '$450.00', '$150.00'], null, PHONE), sp = sam.page;
  await J.join(sam, await J.inviteLink(p), 'Sam Okafor', 'sam@example.test', BAND);
  // Rosa's phone fails the test if the band's totals or a bandmate's pay ever show on it.
  const rosa = await J.phone('SP-rosa', ['$600.00', '$450.00', '$225.00'], null, PHONE), rp = rosa.page;
  await J.join(rosa, await J.inviteLink(p), 'Rosa Diaz', 'rosa@example.test', BAND);
  // Lee makes Rosa a sub: Mates → her ⋮ → Change role… → Guest.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  const rosaRow = p.locator('#ml [data-mid]', { hasText: 'Rosa Diaz' }).first();
  await rosaRow.waitFor({ timeout: 15000 });
  await rosaRow.locator('.oot-pop-kebab').click();
  await p.click('.cal-ev-menu .mbr-role-item');
  await p.locator('#oot-roles .roles-row', { hasText: 'Rosa Diaz' }).locator('.roles-set[data-role="guest"]').click();
  await waitForToast(p, (t) => /^Role updated$/.test(t.text));
  await J.closeOverlays(p);
  // A sub with no pay yet: no Pay tab (as before).
  await rp.waitForFunction(() => document.body.getAttribute('data-band-role') === 'guest', null, { timeout: 15000 });
  await J.openTab(rp, 'home', '#home-menu-btn');
  assert.equal(await rp.isVisible('#tb-pay'), false, 'no Pay tab before her first paid gig');

  // ── Lee logs the Elks Lodge payout: $600, Rosa $150 flat (agreed rate), Lee and Sam $225 each. ──
  const gd = new Date(Date.now() - 3 * 864e5);
  await J.addGig(p, { months: months(gd), day: gd.getDate(), name: 'Friday at the Elks', venue: 'Elks Lodge', settime: '8:00 PM' });
  await J.closeOverlays(p);
  await J.openTab(p, 'pay', '#sc-pay button.ab');
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  assert.equal(await p.inputValue('#pv'), 'Elks Lodge');
  await p.fill('#pg', '600');
  await p.click('#pay-split .psx-change');
  await p.click('#pay-split .psx-addsub');
  await p.locator('#pay-split .psx-pickone', { hasText: 'Rosa Diaz' }).click();
  const rrow = p.locator('#pay-split .psx-p', { hasText: 'Rosa Diaz' });
  await rrow.locator('.psx-flat').fill('150');
  await rrow.locator('.psx-why').selectOption('Agreed flat rate');
  assert.equal(flat(await p.locator('#pay-split .psx-p', { hasText: 'Sam Okafor' }).locator('.psx-amt').innerText()), '$225.00');
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => /Elks Lodge logged/.test(t.text));
  await p.waitForSelector('#oot-pay-new', { state: 'detached' });
  // Lee's Pay is unchanged: the band total, the band's line under the title.
  assert.equal(flat(await p.innerText('#bt')), '$600.00');
  assert.equal(flat(await p.innerText('#sc-pay .fs .fc:first-child .fcl')), 'Band total');
  assert.equal(flat(await p.innerText('#pay-hero .oot-hero-count')), 'Band total · member cuts');

  // "Before" pictures: Sam's Pay (a musician) and Rosa's tab bar (a sub). On an older build Rosa never gets Pay.
  await openPay(sp);
  await waitText(sp, '#mc2', /^\$225\.00$/);
  await shot(sp, (BEFORE ? 'before' : 'after') + '-member-pay');
  if (BEFORE) {
    await rp.waitForTimeout(3000);
    await shot(rp, 'before-sub-home');
    await lee.ctx.close(); await sam.ctx.close(); await rosa.ctx.close();
    return;
  }
  assert.equal(flat(await sp.innerText('#pay-hero .oot-hero-count')), 'Your pay', 'a musician\'s Pay says it is their own');

  // ── Rosa: the Pay tab comes with her first paid gig; only her pay. ──
  await rp.waitForSelector('#tb-pay', { state: 'visible', timeout: 20000 });
  await openPay(rp);
  await waitText(rp, '#mc2', /^\$150\.00$/);
  assert.deepEqual([flat(await rp.innerText('#sc-pay .fs .fc:first-child .fcl')), flat(await rp.innerText('#cs')), flat(await rp.innerText('#pay-hero .oot-hero-count'))], ['This year', 'all gigs', 'Your pay']);
  assert.equal(await rp.isVisible('#pay-actions'), false, 'a sub doesn\'t log pay');
  await waitText(rp, '#pay-balances .pb-mybal', /^Your balance · Band owes you \$150\.00 ›$/);
  await rp.click('#pay-menu-btn');
  assert.deepEqual((await rp.locator('#pay-action-sheet .songs-sheet-btn-label').allInnerTexts()).map(flat), ['My pay report', 'How to pay me', 'Share Pay log', 'Lessons for this tab', 'Send feedback'], 'no New pay entry, Past gigs or band reports');
  await rp.click('#pay-action-sheet .songs-sheet-x');
  await shot(rp, 'after-sub-pay');
  await openLog(rp);
  await waitText(rp, '#oot-pay-log #pl', /Elks Lodge .*Owed \$150\.00 \$150\.00 Your pay$/);
  assert.equal(await rp.locator('#oot-pay-log #pl .pay-log-row').count(), 1);
  await row(rp, 'Elks Lodge').click();
  await rp.waitForSelector('#oot-pay-split .ps-row');
  assert.equal(await rp.locator('#oot-pay-split .ps-row').count(), 1, 'her own line, nobody else\'s');
  assert.match(flat(await rp.innerText('#oot-pay-split .ps-row')), /^Rosa Diaz \(you\) \(sub\) .*\$150\.00 Owed \$150\.00$/);
  assert.doesNotMatch(flat(await rp.innerText('#oot-pay-split')), /Lee Park|Sam Okafor|Gross|\$600|\$450|\$225/);
  assert.equal(flat(await rp.innerText('#oot-pay-split .pe-report-open')), 'Something’s wrong with this payout?');
  await shot(rp, 'after-sub-payout');

  // ── Lee marks Rosa paid (cash); her open sheet says Paid · Cash. ──
  await J.openPayLog(p);
  await p.locator('#oot-pay-log #pl .pay-log-row', { hasText: 'Elks Lodge' }).click();
  await p.waitForSelector('#oot-pay-split .ps-row');
  assert.deepEqual((await p.locator('#oot-pay-split .ps-row .ps-who').allInnerTexts()).map(flat), ['Lee Park (you)', 'Sam Okafor', 'Rosa Diaz (sub)'], 'Lee still sees everyone');
  await p.locator('#oot-pay-split .ps-row', { hasText: 'Rosa Diaz' }).locator('.ps-mark').click();
  await p.waitForSelector('#oot-pay-mark .pm-go');
  await p.click('#oot-pay-mark .pm-go');
  await waitForToast(p, (t) => /Paid: Rosa Diaz \$150\.00 · Cash/.test(t.text));
  await waitText(rp, '#oot-pay-split .ps-row', /^Rosa Diaz \(you\) \(sub\) .*\$150\.00 Paid · Cash$/);

  // ── Rosa reports a problem with it: her own report, to the leaders. ──
  await rp.click('#oot-pay-split .pe-report-open');
  await rp.fill('#pe-rep-note', 'We agreed $175 with the encore');
  await rp.click('#oot-pay-problem .pe-rep-send');
  await waitForToast(rp, (t) => /^Sent to the bandleader$/.test(t.text));
  await rp.waitForFunction(() => /You reported: “We agreed \$175 with the encore”/.test((document.querySelector('#oot-pay-split .pe-report') || {}).innerText || ''), null, { timeout: 15000 });
  await rp.click('#oot-pay-split .ps-close');
  await waitText(rp, '#oot-pay-log #pl', /Elks Lodge .*You’re paid \$150\.00 Your pay$/);
  await closeLog(rp);

  // ── Never on screen, at any moment: the band's totals or a bandmate's pay. ──
  assert.deepEqual(await forbiddenSeen(rp), [], 'Rosa\'s phone never showed the band\'s totals or a bandmate\'s pay');
  assert.deepEqual(await forbiddenSeen(sp), [], 'Sam\'s phone never showed the band\'s totals or Rosa\'s pay');

  // ── The database: Rosa's own line yes; Sam's line and the payout no. (Read-only probes, named above.) ──
  const bandId = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const lines = await listDocs(testEnv, `bands/${bandId}/payShares`);
  const idOf = (n) => Object.keys(lines).find((k) => lines[k].toName === n);
  assert.deepEqual(Object.values(lines).map((d) => [d.toName, d.pay, d.sub]).sort(), [['Lee Park', 22500, false], ['Rosa Diaz', 15000, true], ['Sam Okafor', 22500, false]]);
  const reports = Object.values(await listDocs(testEnv, `bands/${bandId}/payCorrections`));
  assert.deepEqual(reports.map((c) => [c.toName, c.note, c.status]), [['Rosa Diaz', 'We agreed $175 with the encore', 'waiting']]);
  const probe = (page, x) => page.evaluate((y) => db.doc(y).get().then(() => 'read', (e) => e.code), x);
  assert.equal(await probe(rp, `bands/${bandId}/payShares/${idOf('Rosa Diaz')}`), 'read', 'her own line');
  assert.equal(await probe(rp, `bands/${bandId}/payShares/${idOf('Sam Okafor')}`), 'permission-denied', 'not Sam\'s');
  assert.equal(await probe(rp, `bands/${bandId}/payShares/${idOf('Lee Park')}`), 'permission-denied', 'not Lee\'s');
  assert.equal(await probe(rp, `bands/${bandId}/pay/${lines[idOf('Rosa Diaz')].payId}`), 'permission-denied', 'not the payout');
  assert.deepEqual(pageErrors.filter((e) => /oot-pay|OOT_PAY/.test(e)), []);
  await lee.ctx.close(); await sam.ctx.close(); await rosa.ctx.close();
});
