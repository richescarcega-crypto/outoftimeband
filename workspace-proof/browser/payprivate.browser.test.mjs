// PAY-PRIVATE (Rich, Dec 24: "Members should only see their own pay"). The whole task, from nothing: a new band, no
// seeded pay. Lee (the bandleader) starts Harbor Lights Trio; Sam and Eli join on their own phones. Lee logs Friday's
// Elks Lodge gig: $600 gross, $60 off the top, Sam 1.5 shares because he ran sound. Lee marks Sam paid by Venmo.
//   - Lee's phone is unchanged: the band total, everyone's part, Who's owed.
//   - Sam's phone shows only Sam's pay: "$231.43 Your pay", You're paid, Paid · Venmo, his own report. Never the gross,
//     the expenses, the net or Lee's or Eli's amount, on any screen, at any moment (the page watches every frame).
//   - Eli's phone shows only Eli's: "$154.28 Your pay", Owed, "Band owes you $154.28".
//   - Lee edits the payout (Sam 2 shares): Sam's own line follows at once ($270.00, owed $38.57).
//   - The database itself: Sam's phone can't read the payout; it can read his own part.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed from Lee's phone to the others by the test (a person would text them);
//   - the gig is added through Calendar a few days back (as the Help lesson does off camera);
//   - the database checks at the end are read-only probes: listDocs reads the emulator with the rules off, and one
//     page.evaluate on Sam's phone asks the database for the payout to show the rules refuse it (it changes nothing).
// No seeding, no injected sign-in, no page.evaluate driving the app: every write is a tap or typing.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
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
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const months = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
// $600 − $60 = $540 over 3.5 shares: Lee $154.29, Sam (1.5 shares) $231.43, Eli $154.28.
const BAND_ONLY = ['$600.00', '$540.00', '$60.00', 'Gross', 'Bar tab'];
const LEE = '$154.29', SAM = '$231.43', ELI = '$154.28';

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

async function openLog(page) { if (!(await page.locator('#oot-pay-log').count())) { await page.click('#pay-balances .pb-log-open'); await page.waitForSelector('#oot-pay-log #pl'); } }
async function closeLog(page) { if (await page.locator('#oot-pay-log').count()) { await page.click('#oot-pay-log .ps-close'); await page.waitForSelector('#oot-pay-log', { state: 'detached' }); } }
async function openPay(page) {
  await J.openTab(page, 'pay', '#sc-pay button.ab');
  if (await page.isVisible('#oot-pay-split .ps-close')) await page.click('#oot-pay-split .ps-close');
  await closeLog(page);
}
const row = (page, text) => page.locator('#oot-pay-log #pl .pay-log-row', { hasText: text });
async function waitText(page, sel, re, ms = 20000) {
  const end = Date.now() + ms; let t = '';
  while (Date.now() < end) { t = flat(await page.locator(sel).first().innerText().catch(() => '')); if (re.test(t)) return t; await page.waitForTimeout(200); }
  assert.match(t, re);
}

test('PP-B1 a new band: Lee logs a payout; Sam\'s phone shows only Sam\'s pay, Eli\'s only Eli\'s; the payout itself is unreadable to them', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const lee = await J.phone('PP-lee', [], null, PHONE), p = lee.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(lee, 'Lee Park', 'lee@example.test', BAND);
  // Each musician's phone fails the test if the band's totals or a bandmate's amount ever show on it.
  const sam = await J.phone('PP-sam', [...BAND_ONLY, LEE, ELI], null, PHONE), sp = sam.page;
  await J.join(sam, await J.inviteLink(p), 'Sam Okafor', 'sam@example.test', BAND);
  const eli = await J.phone('PP-eli', [...BAND_ONLY, LEE, SAM], null, PHONE), ep = eli.page;
  await J.join(eli, await J.inviteLink(p), 'Eli Moss', 'eli@example.test', BAND);
  const gd = new Date(Date.now() - 3 * 864e5);
  await J.addGig(p, { months: months(gd), day: gd.getDate(), name: 'Friday at the Elks', venue: 'Elks Lodge', settime: '8:00 PM' });
  await J.closeOverlays(p);

  // ── Lee logs the payout: $600 gross, $60 off the top, Sam 1.5 shares (ran sound). ──
  await openPay(p);
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  assert.equal(await p.inputValue('#pv'), 'Elks Lodge');
  await p.fill('#pg', '600');
  await p.fill('#pe', '60');
  await p.click('#pay-split .psx-change');
  const samRow = p.locator('#pay-split .psx-p', { hasText: 'Sam Okafor' });
  await samRow.locator('.psx-plus').click(); await samRow.locator('.psx-plus').click();
  await samRow.locator('.psx-why').selectOption('Ran sound');
  assert.equal(flat(await samRow.locator('.psx-amt').innerText()), SAM);
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => /Elks Lodge logged/.test(t.text));
  await p.waitForSelector('#oot-pay-new', { state: 'detached' });

  // ── Lee's phone is as before: the band total, everyone's part; he marks Sam paid by Venmo. ──
  assert.equal(flat(await p.innerText('#bt')), '$540.00');
  assert.equal(flat(await p.innerText('#sc-pay .fs .fc:first-child .fcl')), 'Band total');
  await openLog(p);
  await row(p, 'Elks Lodge').click();
  await p.waitForSelector('#oot-pay-split .ps-row');
  assert.deepEqual((await p.locator('#oot-pay-split .ps-row .ps-who').allInnerTexts()).map(flat), ['Lee Park (you)', 'Sam Okafor', 'Eli Moss']);
  await p.locator('#oot-pay-split .ps-row', { hasText: 'Sam Okafor' }).locator('.ps-mark').click();
  await p.click('#oot-pay-mark .pm-how button[data-m="venmo"]');
  await p.click('#oot-pay-mark .pm-go');
  await waitForToast(p, (t) => /Paid: Sam Okafor \$231\.43 · Venmo/.test(t.text));
  await p.click('#oot-pay-split .ps-close');
  await closeLog(p);
  assert.match(flat(await p.innerText('#pay-balances .pb-owed')), /^Who’s owed · 2 people \$308\.57 ›$/);

  // ── Sam's phone: only Sam's pay. ──
  await openPay(sp);
  await waitText(sp, '#mc2', new RegExp('^\\' + SAM + '$'));
  // PAY-MUSICIAN-SAME-NUMBER (audit Dec 25): one card, Your cut (the "This year" card repeated its figure).
  assert.deepEqual([flat(await sp.innerText('#mc2 >> xpath=..')), await sp.locator('#sc-pay .fs .fc:first-child').isVisible()], ['Your cut ' + SAM + ' all gigs', false]);
  assert.equal(await sp.locator('#pay-balances .pb-mybal').count(), 0, 'Sam is paid: no balance pill');
  await openLog(sp);
  await waitText(sp, '#oot-pay-log #pl', /Elks Lodge .*You’re paid \$231\.43 Your pay$/);
  assert.equal(await sp.locator('#oot-pay-log #pl .pay-log-row').count(), 1);
  await row(sp, 'Elks Lodge').click();
  await sp.waitForSelector('#oot-pay-split .ps-row');
  assert.equal(await sp.locator('#oot-pay-split .ps-row').count(), 1, 'his own line, nobody else\'s');
  assert.match(flat(await sp.innerText('#oot-pay-split .ps-row')), /^Sam Okafor \(you\) 1\.5 shares Why: Ran sound \$231\.43 Paid · Venmo$/);
  assert.doesNotMatch(flat(await sp.innerText('#oot-pay-split')), /Lee Park|Eli Moss|Gross|expenses|\$540/);
  assert.equal(await sp.locator('#oot-pay-split .ps-mark, #oot-pay-split .ps-edit, #oot-pay-split .ps-remove').count(), 0);
  await sp.click('#oot-pay-split .ps-close');
  await closeLog(sp);
  await sp.click('#pay-menu-btn');
  await sp.locator('#pay-action-sheet .songs-sheet-btn', { hasText: 'My pay report' }).first().click();
  await sp.waitForSelector('#oot-pay-report .pr-table');
  const yr = gd.getFullYear(), mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][gd.getMonth()];
  assert.equal(await sp.$eval('#oot-pay-report .pr-table', (t) => [...t.querySelectorAll('th, td')].map((c) => c.textContent.replace(/\s+/g, ' ').trim()).join(' ')),
    `Month Pay Paid back Paid ${mon} $231.43 $0.00 $231.43 ${yr} $231.43 $0.00 $231.43`);
  await sp.click('#oot-pay-report .ps-close');

  // ── Eli's phone: only Eli's. ──
  await openPay(ep);
  await waitText(ep, '#pay-balances .pb-mybal', /^Your balance · Band owes you \$154\.28 ›$/);
  assert.equal(flat(await ep.innerText('#mc2')), ELI);
  await openLog(ep);
  assert.match(flat(await row(ep, 'Elks Lodge').innerText()), /Owed \$154\.28 \$154\.28 Your pay$/);
  await row(ep, 'Elks Lodge').click();
  await ep.waitForSelector('#oot-pay-split .ps-row');
  assert.equal(await ep.locator('#oot-pay-split .ps-row').count(), 1);
  assert.match(flat(await ep.innerText('#oot-pay-split .ps-row')), /^Eli Moss \(you\) 1 share \$154\.28 Owed \$154\.28$/);
  await ep.click('#oot-pay-split .ps-close');
  await closeLog(ep);

  // ── Lee edits the payout: Sam ran sound AND brought the PA, 2 shares. Sam's own line changes with it (the settle-up
  //    lesson found his line stayed at 1.5 shares): $540 over 4 shares, Sam $270.00, paid $231.43, owed $38.57. ──
  // Sam has his payout open on his phone while Lee edits (as in the settle-up lesson).
  await openPay(sp);
  await openLog(sp);
  await row(sp, 'Elks Lodge').click();
  await sp.waitForSelector('#oot-pay-split .ps-row');
  assert.match(flat(await sp.innerText('#oot-pay-split .ps-row')), /1\.5 shares .*\$231\.43/);
  await openPay(p);
  await openLog(p);
  await row(p, 'Elks Lodge').click();
  await p.waitForSelector('#oot-pay-split .ps-edit');
  await p.click('#oot-pay-split .ps-edit');
  await p.locator('#pe-why').waitFor();
  const samEdit = p.locator('#pay-split .psx-p', { hasText: 'Sam Okafor' });
  await samEdit.locator('.psx-plus').click(); await samEdit.locator('.psx-plus').click();
  assert.equal(await samEdit.locator('.psx-shares').inputValue(), '2');
  await p.fill('#pe-why', 'Sam brought the PA too: 2 shares');
  await p.click('#pf .r2 button');
  await waitForToast(p, (t) => /Elks Lodge updated/.test(t.text));
  await J.closeOverlays(p);
  // The open sheet redraws with his new line (not a reopen), and the log and header follow.
  await waitText(sp, '#oot-pay-split .ps-row', /^Sam Okafor \(you\) 2 shares Why: Ran sound \$270\.00 .*\$38\.57/);
  assert.equal(await sp.locator('#oot-pay-split .ps-row').count(), 1);
  await sp.click('#oot-pay-split .ps-close');
  await waitText(sp, '#oot-pay-log #pl', /Elks Lodge .*Owed \$38\.57 \$270\.00 Your pay$/);
  await closeLog(sp);
  await waitText(sp, '#mc2', /^\$270\.00$/);

  // ── Never on screen, at any moment, on either musician's phone. ──
  assert.deepEqual(await forbiddenSeen(sp), [], 'Sam\'s phone never showed the band\'s totals or a bandmate\'s pay');
  assert.deepEqual(await forbiddenSeen(ep), [], 'Eli\'s phone never did either');

  // ── The database: the payout is the leaders'; each part is its person's. (Read-only probes, named above.) ──
  const bandId = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const payout = Object.entries(await listDocs(testEnv, `bands/${bandId}/pay`)).find(([, d]) => d.venue === 'Elks Lodge');
  const parts = await listDocs(testEnv, `bands/${bandId}/payShares`);
  assert.deepEqual(Object.values(parts).map((d) => [d.toName, d.pay, d.shares]).sort(), [['Eli Moss', 13500, '1 share'], ['Lee Park', 13500, '1 share'], ['Sam Okafor', 27000, '2 shares']]);
  const probe = (page, path) => page.evaluate((x) => db.doc(x).get().then(() => 'read', (e) => e.code), path);
  assert.equal(await probe(sp, `bands/${bandId}/pay/${payout[0]}`), 'permission-denied', 'Sam\'s phone can\'t read the payout');
  const samPart = Object.keys(parts).find((k) => parts[k].toName === 'Sam Okafor'), eliPart = Object.keys(parts).find((k) => parts[k].toName === 'Eli Moss');
  assert.equal(await probe(sp, `bands/${bandId}/payShares/${samPart}`), 'read', 'his own part');
  assert.equal(await probe(sp, `bands/${bandId}/payShares/${eliPart}`), 'permission-denied', 'not Eli\'s');
  assert.deepEqual(pageErrors.filter((e) => /oot-pay|OOT_PAY/.test(e)), []);
  await lee.ctx.close(); await sam.ctx.close(); await eli.ctx.close();
});
