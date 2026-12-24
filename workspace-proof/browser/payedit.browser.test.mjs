// Browser story PAYEDIT (Rich, Dec 11: "there should be some way to edit info in case things change or I get the
// payout wrong and someone tells me"): PAY-EDIT-HISTORY and PAY-REPORT-PROBLEM, on the bandleader's phone and two
// bandmates' own phones, from a brand-new band.
//
//   Pat (the bandleader) starts the band; Sam and Ana join from Pat's invitation. Pat adds last Saturday's gig and logs
//   its pay ($600 gross, $60 bar tab: $180.00 each), then marks Sam paid $180 cash. The venue adds $60 for the encore:
//   Pat taps Edit payout (under Share as text), every field is filled in, raises the gross to $660 and says why. The
//   Changes box shows each person ("Sam is paid $180.00 · now owed $200.00 · still owed $20.00"). Saving keeps the
//   same payout (Sam's payment still counts) and adds one entry to its change history.
//   Sam, on his phone: Home says the payout changed (his cut $180.00 → $200.00 and Pat's reason); one tap opens the
//   payout: "Edited … by Pat Rivera · … · See changes (1)", the list, and "Paid $180.00 · still owed $20.00" on his
//   line. A musician has no Edit payout and no Edit on payments.
//   Ana files Report a problem ("Something's wrong with this payout?"): she brought the PA and the band agreed on 1.5
//   shares. She edits her note while it waits. Pat sees it in Needs my attention → Edit payout (Ana's note on top of
//   the form) → Ana 1.5 shares, "Brought the PA / gear". Sam's $180 is now more than his $171.43: the Changes box and
//   his line say overpaid, and his own sheet says he owes the band the difference. Ana sees "fixed", locked.
//   Pat corrects Sam's payment's method (Venmo, not cash): its own history entry. Pat starts to remove the payout:
//   the confirm offers "Also undo the 1 payment" (off), and Cancel keeps both.
//   Then a second report: Ana writes again, Pat answers "Not a mistake" with a reply Ana reads.
//   Sam cannot read Ana's report (rules): proven in workspace-proof/test/band-workspace.rules.test.mjs R9.7.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation link is handed from Pat's phone to the others by the test (a person would text it);
//   - the gig is added through Calendar a few days back (as the Help lesson does off camera);
//   - the stored documents are read with the emulator's admin access (listDocs) to check what was saved: no seeding,
//     no writes; every write is a tap or typing on a phone;
//   - screenshots only (OOT_PAYEDIT_SHOTS=dir): light mode is switched with page.evaluate for the second picture, a
//     style tag hides passing toasts;
//   - colours are read (not changed) with locator.evaluate(getComputedStyle); for the gold + New pay entry in light
//     mode, the app's saved preference (localStorage darkMode) is set with page.evaluate before a reload, instead of
//     tapping Display mode.
// No page.evaluate drives the app (beyond that saved preference), no seeding, no injected sign-in or config.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Copper Kettle Trio';
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SHOTS = process.env.OOT_PAYEDIT_SHOTS || '';
const flat = (s) => String(s).replace(/\s+/g, ' ').trim();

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

/** Screenshots only: dark, then light (page.evaluate switches the theme for the picture). */
async function shot(page, name, extraCss) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.addStyleTag({ content: '#app-toast{visibility:hidden!important}' + (extraCss || '') });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, name + '-dark.png') });
  await page.evaluate(() => document.body.classList.add('light'));   // screenshot only
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(SHOTS, name + '-light.png') });
  await page.evaluate(() => { document.body.classList.remove('light'); document.querySelectorAll('style').forEach((x) => { if (x.textContent.startsWith('#app-toast{visibility:hidden')) x.remove(); }); });
}
async function waitText(page, sel, re, ms = 15000) {
  const end = Date.now() + ms; let t = '';
  while (Date.now() < end) { t = flat(await page.locator(sel).first().innerText().catch(() => '')); if (re.test(t)) return t; await page.waitForTimeout(200); }
  assert.match(t, re);
}
const months = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
/** Pay → the Pay log pill → the payout's row: its sheet. */
async function openPayout(page, venue) {
  await J.openTab(page, 'pay', '#pay-balances .pb-log-open');
  await page.click('#pay-balances .pb-log-open');
  await page.locator('#oot-pay-log #pl .pay-log-row', { hasText: venue }).click();
  await page.waitForSelector('#oot-pay-split .ps-rows');
}
const line = (page, name) => page.locator('#oot-pay-split .ps-row', { hasText: name });
async function closeAll(page) {
  for (const id of ['oot-pay-pmedit', 'oot-pay-person', 'oot-pay-owed', 'oot-pay-problem', 'oot-pay-corr', 'oot-pay-split', 'oot-pay-log']) if (await page.locator('#' + id + ' .ps-close').count()) await page.click('#' + id + ' .ps-close');
}

test('PAYEDIT Pat edits a payout with a reason; Sam is told and sees still owed and the changes; Ana reports a problem and Pat edits from it; musicians can\'t edit', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('PAYEDIT-pat', [], null, PHONE), p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const sam = await J.phone('PAYEDIT-sam', [], null, PHONE), sp = sam.page;
  await J.join(sam, await J.inviteLink(p), 'Sam Okafor', 'sam@example.test', BAND);
  const ana = await J.phone('PAYEDIT-ana', [], null, PHONE), ap = ana.page;
  await J.join(ana, await J.inviteLink(p), 'Ana Cruz', 'ana@example.test', BAND);
  const gd = new Date(Date.now() - 3 * 864e5);
  await J.addGig(p, { months: months(gd), day: gd.getDate(), name: 'Saturday at the Pier', venue: 'Pier Street Hall', settime: '8:00 PM' });
  await J.closeOverlays(p);

  // ── The Pay tab before (Rich's three pills): + New pay entry, then Pay log as a pill with its title inside. ──
  await J.openTab(p, 'pay', '#sc-pay button.ab');
  await shot(p, 'after-pay-tab-empty');
  assert.equal(await p.locator('#sc-pay .sh.pay-sec-head:visible').count(), 0, 'no headings above the pills');
  assert.equal(flat(await p.innerText('#pay-balances .pb-log')), 'Pay log · nothing logged yet ›');
  assert.equal(await p.locator('#sc-pay #pay-actions button.ab .pay-new-ico svg').count(), 1, 'an inline banknote, not an emoji');
  // Pat logs the gig: $600, a $60 bar tab, three players.
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  assert.equal(flat(await p.innerText('#oot-pay-new .onb-brand')), 'Split gig pay');
  await p.fill('#pg', '600'); await p.fill('#pe', '60');
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => /Pier Street Hall logged/.test(t.text));
  await waitText(p, '#pay-balances .pb-log', /^Pay log · 1 entry · last [A-Z][a-z]{2} \d{1,2} ›$/);
  await waitText(p, '#pay-balances .pb-owed', /^Who’s owed · 3 people \$540\.00 ›$/);
  // The pills (Rich, Dec 11): white title inside (sentence case), the rest of the words blue, the amount white.
  const ink = (loc) => loc.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).textTransform]);
  assert.deepEqual(await ink(p.locator('#pay-balances .pb-owed .pb-pill-t')), ['rgb(255, 255, 255)', 'none']);
  assert.deepEqual(await ink(p.locator('#pay-balances .pb-log .pb-pill-t')), ['rgb(255, 255, 255)', 'none']);
  assert.deepEqual(await ink(p.locator('#pay-balances .pb-owed .pb-who')), ['rgb(90, 168, 255)', 'none'], 'the rest of the words blue');
  assert.deepEqual(await ink(p.locator('#pay-balances .pb-owed .pb-amt')), ['rgb(255, 255, 255)', 'none'], 'the amount white');
  assert.equal(await p.locator('#pl').isVisible(), false, 'the list is in the Pay log sheet, not on the page');
  await shot(p, 'after-pay-tab-pills');
  // + New pay entry is a raised gold button (Rich's pick, Dec 11: mock-up B, gold not green); the banknote stays.
  const btnInk = (pg) => pg.locator('#sc-pay #pay-actions button.ab').evaluate((el) => { const c = getComputedStyle(el); return [c.backgroundColor, c.backgroundImage, c.color, el.textContent.replace(/\s+/g, ' ').trim()]; });
  const goldBtn = (v, mode) => { assert.notEqual(v[0], 'rgb(46, 125, 50)', 'not green (' + mode + ')'); assert.deepEqual([v[0], v[2]], ['rgb(245, 197, 24)', 'rgb(11, 24, 48)'], 'gold with navy words (' + mode + ')'); assert.match(v[1], /linear-gradient/, 'gold gradient (' + mode + ')'); };
  const v1 = await btnInk(p); console.log('NEWPAY dark', JSON.stringify(v1)); goldBtn(v1, 'dark');
  assert.equal(v1[3], '+ New pay entry ▾');
  await shot(p, 'after-pay-tab-gold');
  // Light: the same gold button (light mode chosen through the saved preference and a reload: a shortcut).
  const setLight = async (on) => { await p.evaluate((l) => { try { localStorage.setItem('darkMode', l ? '0' : '1'); } catch (e) {} }, on); await p.reload(); await J.homeShows(p, BAND); await J.openTab(p, 'pay', '#sc-pay button.ab'); };
  await setLight(true);
  assert.equal(await p.evaluate(() => document.body.classList.contains('light')), true, 'light mode');
  const v2 = await btnInk(p); console.log('NEWPAY light', JSON.stringify(v2)); goldBtn(v2, 'light');
  await setLight(false);
  // The Pay log sheet: a standard sheet (gold title, round ×), the rows open the payout sheet over it.
  await p.click('#pay-balances .pb-log-open');
  const log = p.locator('.oot-action-backdrop#oot-pay-log > .oot-action-sheet');
  await log.waitFor();
  assert.equal(flat(await log.locator('.onb-brand').innerText()), 'Pay log');
  assert.equal(await log.locator('.ps-close').count(), 1);
  await shot(p, 'after-pay-log-sheet');
  await log.locator('#pl .pay-log-row', { hasText: 'Pier Street Hall' }).click();
  await p.waitForSelector('#oot-pay-split .ps-rows');
  // Order of the payout sheet's buttons: Mark everyone paid, Share as text, Edit payout (outlined), Remove… last.
  assert.deepEqual((await p.locator('#oot-pay-split .ps-actions > button').allInnerTexts()).map(flat), ['Mark everyone paid', 'Share as text', 'Edit payout', 'Remove this payout…']);
  assert.match(await p.getAttribute('#oot-pay-split .ps-edit', 'class'), /onb-secondary/);
  await shot(p, 'after-payout-sheet-unedited');
  await line(p, 'Sam Okafor').locator('.ps-mark').click();
  await p.waitForSelector('#oot-pay-mark .pm-go');
  await p.click('#oot-pay-mark .pm-go');   // cash
  await waitForToast(p, (t) => /Paid: Sam Okafor \$180\.00 · Cash/.test(t.text));
  await waitText(p, '#oot-pay-split', /Sam Okafor 1 share \$180\.00 Paid · Cash/);

  // ── Pat edits: the venue added $60 for the encore. ──
  await p.click('#oot-pay-split .ps-edit');
  const form = p.locator('.oot-action-backdrop#oot-pay-new > .oot-action-sheet');
  await form.locator('#pe-why').waitFor();
  assert.equal(flat(await form.locator('.onb-brand').innerText()), 'Edit payout');
  assert.equal(await p.locator('#oot-pay-split').count(), 0, 'the payout sheet makes way for the form');
  // Every field filled in: gig, date, venue, gross, expenses, who played.
  assert.match(flat(await p.locator('#pgig option:checked').innerText()), /^Pier Street Hall · /);
  assert.equal(await p.inputValue('#pe-date'), (await listDocs(testEnv, 'bands/' + Object.keys(await listDocs(testEnv, 'bands'))[0] + '/pay').then((d) => Object.values(d).find((x) => x.venue === 'Pier Street Hall'))).date);
  assert.equal(await p.inputValue('#pv'), 'Pier Street Hall');
  assert.equal(await p.inputValue('#pg'), '600.00');
  assert.equal(await p.inputValue('#pe'), '60.00');
  assert.equal(await p.locator('#pay-split .psx-p[data-on="1"]').count(), 3, 'who played, open');
  assert.equal(flat(await p.innerText('#pf .r2 button')), 'Save changes');
  assert.deepEqual(await ink(form.locator('label[for="pe-why"]')), ['rgb(245, 197, 24)', 'none'], 'gold sentence-case label');
  assert.equal(await p.getAttribute('#pe-why', 'maxlength'), '140');
  assert.equal(flat(await p.innerText('#pe-changes')), 'Changes Nothing changed yet.');
  // Gross below expenses is refused.
  await p.fill('#pg', '50');
  await waitText(p, '#pe-changes', /Gross pay is less than the expenses\./);
  await p.fill('#pe-why', 'typo');
  await p.click('#pf .r2 button');
  await waitForToast(p, (t) => /Gross pay can’t be less than the expenses/.test(t.text));
  await p.fill('#pe-why', '');
  await p.fill('#pg', '660');
  await waitText(p, '#pe-changes', /^Changes Gross \$600\.00 → \$660\.00 Pat \$180\.00 → \$200\.00 Sam is paid \$180\.00 · now owed \$200\.00 · still owed \$20\.00 Ana \$180\.00 → \$200\.00$/);
  // "What changed?" is required.
  await p.click('#pf .r2 button');
  await waitForToast(p, (t) => /Say what changed/.test(t.text));
  await p.fill('#pe-why', 'The venue added $60 for the encore');
  assert.equal(flat(await p.innerText('#pf .pe-count')), '34/140');
  await p.locator('#pe-changes').scrollIntoViewIfNeeded();
  await shot(p, 'after-edit-form-changes');
  await p.click('#pf .r2 button');
  await waitForToast(p, (t) => /Pier Street Hall updated · 2 bandmates told/.test(t.text));
  await p.waitForSelector('#oot-pay-split .pe-banner');
  assert.match(flat(await p.innerText('#oot-pay-split .pe-banner')), /^Edited [A-Z][a-z]{2} \d{1,2} by Pat Rivera · The venue added \$60 for the encore · See changes \(1\)$/);
  assert.match(flat(await line(p, 'Sam Okafor').innerText()), /\$200\.00 Paid \$180\.00 · still owed \$20\.00 Mark paid$/, 'Mark paid for the remainder');
  // Saved in place: same id, who logged it kept, one history entry; Sam's payment untouched and still linked.
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  let docs = await listDocs(testEnv, `bands/${B}/pay`);
  const payout = Object.values(docs).find((x) => x.venue === 'Pier Street Hall' && !x.kind);
  const payId = Object.keys(docs).find((k) => docs[k] === payout);
  const pm = Object.values(docs).find((x) => x.kind === 'payment');
  assert.equal(Object.values(docs).filter((x) => !x.kind).length, 1, 'still one payout');
  assert.equal(String(pm.forPay), payId); assert.equal(pm.cents, 18000);
  assert.equal(payout.gross, 660); assert.equal(payout.createdByName, 'Pat Rivera');
  assert.equal(payout.editedByName, 'Pat Rivera'); assert.equal(payout.edits.length, 1);
  const e1 = payout.edits[0];
  assert.equal(e1.reason, 'The venue added $60 for the encore');
  assert.deepEqual(e1.changes, { gross: [600, 660] });
  assert.deepEqual(Object.values(e1.cents), [[18000, 20000], [18000, 20000], [18000, 20000]]);
  assert.equal(Object.keys(e1.cents).length, 3);
  await shot(p, 'after-payout-sheet-edited');
  await p.click('#oot-pay-split .pe-see');
  await waitText(p, '#oot-pay-split .pe-list', /Pat Rivera · “The venue added \$60 for the encore” Gross \$600\.00 → \$660\.00 Pat Rivera \$180\.00 → \$200\.00/);
  await closeAll(p);

  // ── Sam, on his phone: the notice, one tap to the payout, the change list and his line. ──
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForFunction(() => /Pier Street Hall payout changed: your cut \$180\.00 → \$200\.00 · The venue added \$60 for the encore/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 20000 });
  await shot(sp, 'after-sam-home-notice');
  await sp.click('#oot-band-bar .bb-bell');
  await sp.waitForSelector('#oot-notice-sheet .ns-pay');
  assert.match(flat(await sp.innerText('#oot-notice-sheet')), /Pier Street Hall payout changed: your cut \$180\.00 → \$200\.00 · The venue added \$60 for the encore Changed by Pat Rivera · [A-Z][a-z]{2} \d{1,2} Open the payout/);
  await sp.click('#oot-notice-sheet .ns-pay');
  await sp.waitForSelector('#oot-pay-split .pe-banner');
  assert.match(flat(await line(sp, 'Sam Okafor').innerText()), /^Sam Okafor \(you\) 1 share \$200\.00 Paid \$180\.00 · still owed \$20\.00$/);
  await sp.click('#oot-pay-split .pe-see');
  // PAY-PRIVATE (Rich, Dec 24): Sam sees the reason and his own change, never the gross or a bandmate's.
  assert.match(flat(await sp.innerText('#oot-pay-split .pe-list')), /Pat Rivera · “The venue added \$60 for the encore” Sam Okafor \$180\.00 → \$200\.00$/);
  assert.doesNotMatch(flat(await sp.innerText('#oot-pay-split .pe-list')), /Gross|\$600|\$660|Pat Rivera \$|Ana Cruz/);
  // A musician can't edit: no Edit payout, no Remove, no Mark paid.
  assert.equal(await sp.locator('#oot-pay-split .ps-edit, #oot-pay-split .ps-remove, #oot-pay-split .ps-mark').count(), 0);
  assert.equal(flat(await sp.innerText('#oot-pay-split .pe-report-open')), 'Something’s wrong with this payout?');
  await shot(sp, 'after-sam-payout-sheet');
  await closeAll(sp);
  // Seen: the notice leaves Needs my attention.
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForFunction(() => !/payout changed/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 10000 });
  // His own sheet: no Edit on his payment.
  await J.openTab(sp, 'pay', '#pay-balances .pb-mybal');
  assert.match(flat(await sp.innerText('#pay-balances .pb-mybal')), /^Your balance · Band owes you \$20\.00 ›$/);
  await sp.click('#pay-balances .pb-mybal .pb-row');
  await sp.waitForSelector('#oot-pay-person .ps-big');
  assert.equal(await sp.locator('#oot-pay-person .pp-edit, #oot-pay-person .pp-undo').count(), 0);
  await closeAll(sp);

  // ── Ana reports a problem: she brought the PA; the band agreed on 1.5 shares. ──
  await openPayout(ap, 'Pier Street Hall');
  await ap.click('#oot-pay-split .pe-report-open');
  const rep = ap.locator('.oot-action-backdrop#oot-pay-problem > .oot-action-sheet');
  await rep.waitFor();
  assert.equal(flat(await rep.locator('.onb-brand').innerText()), 'Something’s wrong?');
  assert.match(flat(await rep.innerText()), /Only the band’s owners and admins see this\./);
  assert.equal(await ap.getAttribute('#pe-rep-note', 'maxlength'), '140');
  await ap.fill('#pe-rep-note', 'I brought the PA');
  await shot(ap, 'after-report-problem');
  await ap.click('#oot-pay-problem .pe-rep-send');
  await waitForToast(ap, (t) => /Sent to the bandleader/.test(t.text));
  await waitText(ap, '#oot-pay-split .pe-report', /^You reported: “I brought the PA” Waiting for the bandleader Edit Withdraw$/);
  // She edits it while it waits.
  await ap.click('#oot-pay-split .pe-report-edit');
  await ap.fill('#pe-rep-note', 'I brought the PA; we agreed on 1.5 shares');
  await ap.click('#oot-pay-problem .pe-rep-send');
  await waitForToast(ap, (t) => /Report updated/.test(t.text));
  await waitText(ap, '#oot-pay-split .pe-report', /You reported: “I brought the PA; we agreed on 1\.5 shares” Waiting/);
  // The phone's Back closes the inner sheet first: open the report, Back → the payout sheet is still there.
  await ap.click('#oot-pay-split .pe-report-edit');
  await rep.waitFor();
  await ap.goBack().catch(() => {});
  await ap.waitForSelector('#oot-pay-problem', { state: 'detached', timeout: 5000 }).catch(async () => { await ap.click('#oot-pay-problem .ps-close'); });
  assert.equal(await ap.locator('#oot-pay-split').count(), 1, 'the payout sheet stays under it');
  await closeAll(ap);

  // ── Pat: Needs my attention → the report → Edit payout, Ana's note on top. ──
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForFunction(() => /Ana Cruz says the Pier Street Hall payout is wrong/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 20000 });
  await p.click('#oot-band-bar .bb-bell');
  await p.waitForSelector('#oot-notice-sheet .ns-pay');
  assert.match(flat(await p.innerText('#oot-notice-sheet')), /Ana Cruz says the Pier Street Hall payout is wrong “I brought the PA; we agreed on 1\.5 shares” Review it/);
  await p.click('#oot-notice-sheet .ns-pay');
  const corr = p.locator('.oot-action-backdrop#oot-pay-corr > .oot-action-sheet');
  await corr.waitFor();
  assert.deepEqual((await corr.locator('.ps-actions button').allInnerTexts()).map(flat), ['Edit payout', 'Not a mistake']);
  await shot(p, 'after-leader-report-sheet');
  await corr.locator('.pe-dec-edit').click();
  await p.waitForSelector('#pf #pe-top');
  assert.equal(flat(await p.innerText('#pf #pe-top')), 'Ana Cruz says “I brought the PA; we agreed on 1.5 shares”');
  const anaRow = p.locator('#pay-split .psx-p', { hasText: 'Ana Cruz' });
  await anaRow.locator('.psx-plus').click(); await anaRow.locator('.psx-plus').click();
  await anaRow.locator('.psx-why').selectOption('Brought the PA / gear');
  await p.fill('#pe-why', 'Ana brought the PA: 1.5 shares, as agreed');
  await waitText(p, '#pe-changes', /Sam is paid \$180\.00 · now owed \$171\.4\d · overpaid \$8\.5\d/);
  await waitText(p, '#pe-changes', /Ana \$200\.00 → \$257\.14/);
  await shot(p, 'after-edit-from-report');
  await p.click('#pf .r2 button');
  await waitForToast(p, (t) => /Pier Street Hall updated/.test(t.text));
  await p.waitForSelector('#oot-pay-split .pe-banner[data-edits="2"]');
  assert.match(flat(await line(p, 'Sam Okafor').innerText()), /Paid \$180\.00 · overpaid \$8\.5\d$/);
  const corrs = Object.values(await listDocs(testEnv, `bands/${B}/payCorrections`));
  assert.equal(corrs.length, 1); assert.equal(corrs[0].status, 'fixed'); assert.equal(corrs[0].decidedByName, 'Pat Rivera');
  // Sam's sheet, from Who’s owed: he owes the band the difference (the existing balance).
  await closeAll(p);
  await J.openTab(p, 'pay', '#pay-balances .pb-owed');
  await p.click('#pay-balances .pb-owed .pb-row');
  await p.locator('#oot-pay-owed .po-row', { hasText: 'Sam Okafor' }).click();
  await p.waitForSelector('#oot-pay-person .ps-big');
  assert.match(flat(await p.innerText('#oot-pay-person .ps-big')), /^Sam Okafor owes the band \$8\.5\d$/);
  // Pat corrects the payment's method: Edit next to Undo.
  assert.deepEqual((await p.locator('#oot-pay-person .pp-pm-acts button').allInnerTexts()).map(flat), ['Edit', 'Undo']);
  await p.click('#oot-pay-person .pp-edit');
  await p.waitForSelector('#oot-pay-pmedit .pe-psave');
  assert.equal(await p.inputValue('#oot-pay-pmedit .pe-amt'), '180.00');
  await p.click('#oot-pay-pmedit .pe-how button[data-m="venmo"]');
  await p.click('#oot-pay-pmedit .pe-psave');
  await waitForToast(p, (t) => /Say what changed/.test(t.text));
  await p.fill('#oot-pay-pmedit .pe-pwhy', 'It was Venmo, not cash');
  await shot(p, 'after-edit-payment');
  await p.click('#oot-pay-pmedit .pe-psave');
  await waitForToast(p, (t) => /Payment updated/.test(t.text));
  await waitText(p, '#oot-pay-person', /Paid · Venmo .* · edited/);
  docs = await listDocs(testEnv, `bands/${B}/pay`);
  const pm2 = Object.values(docs).find((x) => x.kind === 'payment');
  assert.equal(pm2.method, 'venmo'); assert.equal(pm2.cents, 18000); assert.deepEqual(pm2.edits.map((x) => [x.reason, x.changes.method]), [['It was Venmo, not cash', ['cash', 'venmo']]]);
  await closeAll(p);
  // Remove this payout…: the payment can go too, but only if asked (off by default). Cancel keeps both.
  await openPayout(p, 'Pier Street Hall');
  await p.click('#oot-pay-split .ps-remove');
  await p.waitForSelector('#app-confirm .ps-undo-pm-box');
  assert.match(flat(await p.innerText('#app-confirm')), /Also undo the payment/);
  assert.equal(await p.isChecked('#app-confirm .ps-undo-pm-box'), false);
  await shot(p, 'after-remove-confirm');
  await p.click('#app-confirm-cancel');
  assert.equal(Object.values(await listDocs(testEnv, `bands/${B}/pay`)).length, 2, 'Cancel keeps the payout and its payment');
  await closeAll(p);

  // ── Ana: her report is fixed and locked; her cut is told; she reports again and Pat says Not a mistake. ──
  await J.openTab(ap, 'home', '#home-menu-btn');
  await ap.waitForFunction(() => /NEEDS MY ATTENTION/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 20000 });
  await ap.click('#oot-band-bar .bb-bell');
  await ap.waitForSelector('#oot-notice-sheet .ns-pay');
  const an = flat(await ap.innerText('#oot-notice-sheet'));
  assert.match(an, /Your report on Pier Street Hall: fixed The payout was edited/);
  assert.match(an, /Pier Street Hall payout changed: your cut \$200\.00 → \$257\.14 · Ana brought the PA: 1\.5 shares, as agreed/);
  await ap.click('#oot-notice-sheet .ns-close');
  await openPayout(ap, 'Pier Street Hall');
  await waitText(ap, '#oot-pay-split .pe-report', /You reported: “I brought the PA; we agreed on 1\.5 shares” Fixed: the payout was edited by Pat Rivera Something’s wrong with this payout\?/);
  assert.equal(await ap.locator('#oot-pay-split .pe-report-edit, #oot-pay-split .pe-report-withdraw').count(), 0, 'locked once decided');
  await ap.click('#oot-pay-split .pe-report-open');
  await ap.fill('#pe-rep-note', 'Gas money for the PA run?');
  await ap.click('#oot-pay-problem .pe-rep-send');
  await ap.waitForSelector('#oot-pay-problem', { state: 'detached' });
  await waitText(ap, '#oot-pay-split .pe-report', /You reported: “Gas money for the PA run\?” Waiting for the bandleader/);
  await closeAll(ap);
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForFunction(() => /Ana Cruz says the Pier Street Hall payout is wrong/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 20000 });
  await p.click('#oot-home-notices');   // one tap: the report itself
  await corr.waitFor();
  await corr.locator('.pe-dec-no').click();
  await p.fill('#oot-pay-corr .pe-reply', 'Gas comes as a reimbursement request');
  await p.click('#oot-pay-corr .pe-reply-go');
  await waitForToast(p, (t) => /Reply sent to Ana/.test(t.text));
  await J.openTab(ap, 'home', '#home-menu-btn');
  await ap.waitForFunction(() => /not a mistake/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 20000 });
  await openPayout(ap, 'Pier Street Hall');
  await waitText(ap, '#oot-pay-split .pe-report', /You reported: “Gas money for the PA run\?” Not a mistake · Pat Rivera: “Gas comes as a reimbursement request”/);
  await shot(ap, 'after-ana-not-a-mistake');
  await closeAll(ap);

  for (const s of [pat, sam, ana]) await s.ctx.close();
});
