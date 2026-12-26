// PAY-OPEN-SETTING (Rich, Dec 24, request 433: "payment term visibility should be a selection… in my band… every member
// is a full member that gets to see everything… other bands may be more hierarchical… this should be a toggle option").
// The whole task, from nothing: Pat starts Lantern Row (Create my band shows "Who sees the band's money?", off); Sam
// joins as a musician; Rosa joins and Pat makes her a sub (Guest). Pat books last Friday at The Anchor with payment terms
// ($600 flat, "Cash from Joe at the bar") and logs its payout: Rosa $150 flat, Pat and Sam $225 each.
//   - Off (new bands): Sam's Pay shows his $225 only, "Only you and your bandleaders see your pay…"; his gig page has no
//     Payment card. Pat's New gig says "Bandmates can't see this · Change"; Pat's Pay says "Bandmates see only their own
//     pay · Change".
//   - Pat turns it On (Pay ⋮ → Who sees the band's money → Bandmates see the band's money → the confirm). Without a
//     reload, Sam's open gig page shows the Payment card ($600 flat) and his Pay shows the band total ($600.00), the
//     whole log and the full payout (Pat, Sam and Rosa). The band gets a Home notice: "Pat let bandmates see…".
//   - Pat turns it Off again: Sam's Pay is back to his own line, the card leaves his gig page.
//   - Rosa (sub) sees only her own $150 throughout: her phone never shows the fee, the band total or anyone else's pay.
//   - The owner's one-time Home card (for bands made before the setting): shown once, Got it dismisses it for good.
//   - Help lists the "Show me" for Who sees the band's money; Mates ⋮ has the setting too.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test (a person would text them);
//   - the gig is added through Calendar a few days back (as the Help lessons do off camera);
//   - "a band made before the setting": Pat's own band chose at setup, so the test clears the one-time card's remembered
//     "Got it" on Pat's phone with page.evaluate (localStorage) to show the card an existing band's owner gets;
//   - screenshots only (OOT_PAYOPEN_SHOTS=dir): light mode is switched with page.evaluate for the second picture, and a
//     passing toast is hidden;
//   - read-only probes: listDocs reads the emulator with the rules off (the band record and the notice), and
//     page.evaluate on Rosa's phone asks the database for the payout to show the rules refuse it (it changes nothing).
// No seeding, no injected sign-in, no page.evaluate driving the app: every write is a tap or typing.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors, forbiddenSeen } from './app-page.mjs';
import { journeys, homeMenuItem } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Lantern Row';
const PHONE = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };   // a Galaxy's size
const SHOTS = process.env.OOT_PAYOPEN_SHOTS || '';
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
async function openLog(page) { await J.openPayLog(page); }   // PAY-REWORK: Pay ⋮ → Pay log
async function closeLog(page) { await J.closePayLog(page); }
async function openPay(page) {
  await J.closeOverlays(page);
  await J.openTab(page, 'pay', '#pay-menu-btn');
  if (await page.isVisible('#oot-pay-split .ps-close')) await page.click('#oot-pay-split .ps-close');
  await closeLog(page);
}
const row = (page, text) => page.locator('#oot-pay-log #pl .pay-log-row', { hasText: text });
async function waitText(page, sel, re, ms = 20000) {
  const end = Date.now() + ms; let t = '';
  while (Date.now() < end) { t = flat(await page.locator(sel).first().innerText().catch(() => '')); if (re.test(t)) return t; await page.waitForTimeout(200); }
  assert.match(t, re);
}
/** Pat: Pay ⋮ → Who sees the band's money → a choice → the confirm (shot once) → OK. */
/** PAY-REWORK (Dec 26): a leader reads who sees the money in Pay ⋮ (no line on the page); returns the row's text. */
async function payOpenRow(p) {
  await J.closeOverlays(p);
  await J.openTab(p, 'pay', '#pay-menu-btn');
  assert.equal(await p.locator('#pay-vis').count(), 0, 'not on a leader\'s page: it is in Pay ⋮');
  await p.click('#pay-menu-btn');
  const t = flat(await p.locator('#pay-action-sheet .pay-menu-payopen').innerText()).replace(/^\p{Extended_Pictographic}\s*/u, '');
  await p.click('#pay-action-sheet .songs-sheet-x');
  await p.waitForSelector('#pay-action-backdrop', { state: 'detached' });
  return t;
}
async function choose(p, v, shotName) {
  await J.closeOverlays(p);
  await J.openTab(p, 'pay', '#pay-menu-btn');
  await p.click('#pay-menu-btn');
  const item = p.locator('#pay-action-sheet .pay-menu-payopen');
  assert.match(flat(await item.innerText()), /^(\p{Extended_Pictographic}\s*)?Who sees the band’s money Now: (each person sees their own pay|bandmates see it all)$/u);
  await item.click();
  await p.waitForSelector('#oot-pay-open .slp-opt', { state: 'visible' });
  if (shotName) await shot(p, shotName + '-setting');
  await p.click('#oot-pay-open .slp-opt[data-v="' + v + '"]');
  await p.waitForSelector('#app-confirm-ok', { state: 'visible' });
  if (shotName) await shot(p, shotName + '-confirm');
  const ask = flat(await p.innerText('#app-confirm-card'));
  await p.click('#app-confirm-ok');
  await waitForToast(p, (t) => (v === 'all' ? /bandmates now see the band’s money/ : /each person now sees only their own pay/).test(t.text));
  await p.waitForSelector('#oot-pay-open .slp-opt[data-v="' + v + '"][aria-checked="true"]');
  await p.click('#oot-pay-open .slp-close');
  return ask;
}

test('PAYOPEN1 Who sees the band\'s money: Pat opens it, Sam\'s phone shows the whole payout and the gig fee at once; Pat closes it, Sam sees only his line; Rosa (sub) only hers throughout', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('PO-pat', [], null, PHONE), p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));

  // ── Create my band: the choice is there, off; Pat leaves it off. ──
  await p.goto(J.appUrl());
  await J.waitOnb(p, 'welcome');
  await p.click('#oot-onboard .onb-go-create');
  await J.waitOnb(p, 'create-account');
  await J.createAccount(p, 'Pat Rivera', 'pat@lanternrow.example.test');
  await J.waitOnb(p, 'create-band');
  await p.fill('#oot-onboard .onb-band-name', BAND);
  assert.equal(flat(await p.innerText('#oot-onboard .onb-po')),
    'Who sees the band’s money? Right now each bandmate sees only their own pay. If your band shares everything, turn on Bandmates see the band’s money. Bandmates see the band’s money Gig fees, the Pay log and every payout. Subs still see only their own pay. You can change this later in Pay ⋮ or Mates ⋮ → Who sees the band’s money.');
  assert.equal(await p.isChecked('#oot-onboard .onb-pay-open'), false, 'off by default');
  await p.locator('#oot-onboard .onb-po').scrollIntoViewIfNeeded();
  await shot(p, '1-setup');
  await p.click('#oot-onboard .onb-create-band');
  await J.waitOnb(p, 'none');
  await J.homeShows(p, BAND);
  const bandId = Object.keys(await listDocs(testEnv, 'bands'))[0];
  assert.equal((await listDocs(testEnv, 'bands'))[bandId].payOpen, undefined, 'a new band starts private');
  await p.waitForTimeout(1500);
  assert.equal(await p.locator('#home-payopen-notice').count(), 0, 'Pat chose at setup: no Home card about it');

  // Sam joins (a musician); Rosa joins and Pat makes her a sub. Rosa's phone must never show the fee, the band total or
  // anyone else's pay; Sam's is watched only while the band is private (below).
  const sam = await J.phone('PO-sam', [], null, PHONE), sp = sam.page;
  await J.join(sam, await J.inviteLink(p), 'Sam Okafor', 'sam@lanternrow.example.test', BAND);
  const rosa = await J.phone('PO-rosa', ['$600', '$225', '$450', 'Cash from Joe', 'Band total'], null, PHONE), rp = rosa.page;
  await J.join(rosa, await J.inviteLink(p), 'Rosa Diaz', 'rosa@lanternrow.example.test', BAND);
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  const rosaRow = p.locator('#ml [data-mid]', { hasText: 'Rosa Diaz' }).first();
  await rosaRow.waitFor({ timeout: 15000 });
  await rosaRow.locator('.oot-pop-kebab').click();
  await p.click('.cal-ev-menu .mbr-role-item');
  await p.locator('#oot-roles .roles-row', { hasText: 'Rosa Diaz' }).locator('.roles-set[data-role="guest"]').click();
  await waitForToast(p, (t) => /^Role updated$/.test(t.text));
  await J.closeOverlays(p);
  await rp.waitForFunction(() => document.body.getAttribute('data-band-role') === 'guest', null, { timeout: 15000 });

  // ── New gig with payment terms: "Bandmates can't see this · Change". ──
  const gd = new Date(Date.now() - 3 * 864e5);
  await J.openTab(p, 'cal', '#sc-cal .dc');
  await J.toMonth(p, months(gd));
  await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + gd.getDate() + '$') }) }).first().click();
  await p.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 5000 }).catch(() => {});
  if (!(await p.locator('#evm.on').count())) { await p.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await p.waitForSelector('#evm.on'); }
  await p.locator('#evm button', { hasText: 'Show, performance' }).click();
  await p.waitForSelector('#gd-name');
  await p.fill('#gd-name', 'Friday at The Anchor');
  await p.fill('#gd-venue', 'The Anchor');
  await p.locator('#gd-body .oot-pt').scrollIntoViewIfNeeded();
  assert.match(flat(await p.innerText('#gd-body .oot-pt .pt-head')), /^payment · private$/i);
  assert.equal(flat(await p.innerText('#gd-body .oot-pt .pt-vis')), 'Bandmates can’t see this · Change');
  await p.click('#gd-body .oot-pt .pt-add');
  await p.locator('#gd-body .pt-fee button[data-v="flat"]').click();
  await p.fill('#pt-cents', '600');
  await p.locator('#gd-body .pt-how button[data-v="cash"]').click();
  await p.fill('#pt-notes', 'Cash from Joe at the bar');
  await p.locator('#gd-body .oot-pt .pt-head').scrollIntoViewIfNeeded();
  await shot(p, '2-new-gig-line-off');
  // Change opens the band's setting over the form (and closing it comes back to the form, unchanged).
  await p.click('#gd-body .oot-pt .pt-vis-change');
  await p.waitForSelector('#oot-pay-open .slp-opt[data-v="own"][aria-checked="true"]', { state: 'visible' });
  await p.click('#oot-pay-open .slp-close');
  assert.equal(await p.inputValue('#pt-cents'), '600', 'the form kept what Pat typed');
  await p.click('#gig-detail-modal #gd-body button.sb');
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  await J.closeOverlays(p);

  // ── Pat logs the payout: $600, Rosa $150 flat, Pat and Sam $225 each. ──
  await J.openTab(p, 'pay', '#sc-pay button.ab');
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  await p.fill('#pg', '600');
  await p.click('#pay-split .psx-change');
  await p.click('#pay-split .psx-addsub');
  await p.locator('#pay-split .psx-pickone', { hasText: 'Rosa Diaz' }).click();
  const rrow = p.locator('#pay-split .psx-p', { hasText: 'Rosa Diaz' });
  await rrow.locator('.psx-flat').fill('150');
  await rrow.locator('.psx-why').selectOption('Agreed flat rate');
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => /logged/.test(t.text));
  await p.waitForSelector('#oot-pay-new', { state: 'detached' });
  await J.closeOverlays(p);
  assert.equal(await payOpenRow(p), 'Who sees the band’s money Now: each person sees their own pay');
  await shot(p, '3-pay-line-owner-off');

  // ── Off: Sam sees only his own pay; his gig page has no Payment card. Rosa only hers. ──
  await openPay(sp);
  await waitText(sp, '#mc2', /^\$225\.00$/);
  assert.equal(await sp.locator('#sc-pay .pay-sum-band').isVisible(), false, 'one card for a musician: Your pay this year (PAY-MUSICIAN-SAME-NUMBER)');
  await waitText(sp, '#pay-vis', /^🔒 ?Only you and your bandleaders see your pay\. Your bandleader can change this\.$/);
  assert.equal(await sp.locator('#pay-vis .pay-vis-change').count(), 0, 'no Change for a musician');
  await shot(sp, '4-pay-line-member-off');
  await openPay(rp);
  await waitText(rp, '#mc2', /^\$150\.00$/);
  await waitText(rp, '#pay-vis', /^🔒 ?Only you and the bandleaders see your pay\.$/);
  // Sam keeps the gig open on his phone while Pat changes the setting.
  await J.openGig(sp, { months: months(gd), day: gd.getDate() });
  assert.equal(await sp.locator('#gd-body .oot-pt-card').count(), 0, 'no Payment card while the band\'s money is private');
  assert.doesNotMatch(flat(await sp.innerText('#gd-body')), /\$600|Cash from Joe/);

  // ── Pat turns it On. ──
  const ask = await choose(p, 'all', '5');
  assert.match(ask, /^Let bandmates see the band’s money\? Every musician in Lantern Row will see each gig’s fee, deposit and payment notes, the whole Pay log and every payout\. Subs still see only their own pay\. The band gets a short notice\. Keep it private Let them see it$/i);
  assert.equal((await listDocs(testEnv, 'bands'))[bandId].payOpen, true);
  assert.equal(await payOpenRow(p), 'Who sees the band’s money Now: bandmates see it all');

  // Sam's open gig page gains the Payment card, read only, without a reload.
  await sp.waitForSelector('#gd-body .oot-pt-card', { timeout: 20000 });
  const cardText = flat(await sp.innerText('#gd-body .oot-pt-card'));
  assert.match(cardText, /^PAYMENT|^Payment/i);
  assert.ok(cardText.includes('$600 flat') && cardText.includes('Cash from Joe at the bar'), cardText);
  assert.doesNotMatch(cardText, /private/i);
  assert.equal(await sp.locator('#gd-body .oot-pt-card .pt-mark, #gd-body .oot-pt-card .pt-edit').count(), 0, 'Sam reads the terms; only leaders change them');
  await sp.locator('#gd-body .oot-pt-card').scrollIntoViewIfNeeded();
  await shot(sp, '6-gig-card-member-on');
  // …and his Pay: the band total, the whole log, the full payout.
  await openPay(sp);
  await waitText(sp, '#bt', /^\$600\.00$/);
  assert.equal(flat(await sp.innerText('#sc-pay .pay-sum-band .fcl')), 'Band this year');
  await waitText(sp, '#pay-vis', /^🔒 ?Your band shares its money: you see every payout\. Your bandleader can change this\.$/);
  await shot(sp, '7-pay-member-on');
  await openLog(sp);
  await row(sp, 'The Anchor').click();
  await sp.waitForSelector('#oot-pay-split .ps-row');
  assert.deepEqual((await sp.locator('#oot-pay-split .ps-row .ps-who').allInnerTexts()).map(flat), ['Pat Rivera', 'Sam Okafor (you)', 'Rosa Diaz (sub)'], 'the whole payout');
  assert.equal(await sp.locator('#oot-pay-split .ps-mark, #oot-pay-split .ps-edit, #oot-pay-split .ps-remove').count(), 0, 'no leader controls');
  await sp.click('#oot-pay-split .ps-close');
  await closeLog(sp);
  // The band's notice on Home (an announcement for a week).
  const anns = Object.values(await listDocs(testEnv, `bands/${bandId}/announcements`));
  assert.deepEqual(anns.map((a) => a.text), ['Pat let bandmates see the band’s money: gig fees, the Pay log and every payout.']);
  // Rosa (sub): still only her own.
  await openPay(rp);
  await waitText(rp, '#mc2', /^\$150\.00$/);
  await openLog(rp);
  assert.equal(await rp.locator('#oot-pay-log #pl .pay-log-row').count(), 1, 'her own line only');
  await closeLog(rp);
  const probe = (page, x) => page.evaluate((y) => db.collection(y).get().then(() => 'read', (e) => e.code), x);
  assert.equal(await probe(rp, `bands/${bandId}/pay`), 'permission-denied', 'a sub never reads the pay log');
  assert.equal(await probe(rp, `bands/${bandId}/gigTerms`), 'permission-denied', 'nor the terms');
  assert.equal(await probe(sp, `bands/${bandId}/gigPrivate`), 'permission-denied', 'and the booking contact stays the leaders\' even when the money is open');

  // Pat's Edit gig now says the band sees it.
  await J.openGig(p, { months: months(gd), day: gd.getDate() });
  await p.locator('#gd-body .oot-pt-card .pt-edit').click();
  await p.waitForSelector('#gd-body .oot-pt .pt-vis');
  assert.equal(flat(await p.innerText('#gd-body .oot-pt .pt-vis')), 'Every bandmate sees this · Change');
  await p.locator('#gd-body .oot-pt .pt-head').scrollIntoViewIfNeeded();
  await shot(p, '8-edit-gig-line-on');
  await p.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click().catch(() => {});
  await J.closeOverlays(p);

  // ── Pat turns it Off: Sam's Pay is his own line again, the card leaves his gig page. ──
  await openPay(sp);
  await openLog(sp);
  await choose(p, 'own', '');
  await waitText(sp, '#mc2', /^\$225\.00$/);
  await sp.waitForFunction(() => { const c = document.querySelector('#sc-pay .pay-sum-band'); return c && getComputedStyle(c).display === 'none'; }, null, { timeout: 20000 });   // read-only probe: one card again
  await waitText(sp, '#oot-pay-log #pl', /The Anchor .*\$225\.00 Your pay$/);
  assert.equal(await sp.locator('#oot-pay-log #pl .pay-log-row').count(), 1);
  await row(sp, 'The Anchor').click();
  await sp.waitForSelector('#oot-pay-split .ps-row');
  assert.equal(await sp.locator('#oot-pay-split .ps-row').count(), 1, 'his own line only');
  await sp.click('#oot-pay-split .ps-close');
  await closeLog(sp);
  await J.openGig(sp, { months: months(gd), day: gd.getDate() });
  await sp.waitForTimeout(1500);
  assert.equal(await sp.locator('#gd-body .oot-pt-card').count(), 0, 'no Payment card again');
  assert.deepEqual(Object.values(await listDocs(testEnv, `bands/${bandId}/announcements`)).map((a) => a.text).sort(),
    ['Pat let bandmates see the band’s money: gig fees, the Pay log and every payout.', 'Pat made the band’s money private: each bandmate now sees only their own pay.']);

  // ── An existing band's owner: the one-time Home card (see the named shortcut), Got it, never again. ──
  await J.closeOverlays(p);
  await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('oot_payopen_told_')).forEach((k) => localStorage.removeItem(k)));   // shortcut, named above
  await p.reload(); await J.homeShows(p, BAND);
  await p.waitForSelector('#home-payopen-notice', { timeout: 20000 });
  assert.equal(flat(await p.innerText('#home-payopen-notice')), '$ Who sees the band’s money Right now each bandmate sees only their own pay. If your band shares everything, you can let every bandmate see the band’s money. Change it any time in Pay ⋮ or Mates ⋮ → Who sees the band’s money. Choose who sees it Got it');
  await p.locator('#home-payopen-notice').scrollIntoViewIfNeeded();
  await shot(p, '9-home-card-owner');
  await p.click('#home-payopen-notice .hpo-ok');
  await p.waitForSelector('#home-payopen-notice', { state: 'detached' });
  await p.reload(); await J.homeShows(p, BAND);
  await p.waitForTimeout(2500);
  assert.equal(await p.locator('#home-payopen-notice').count(), 0, 'shown once');
  assert.equal(await sp.locator('#home-payopen-notice').count(), 0, 'only the owner gets it');

  // ── Mates ⋮ has the setting too; Help has its Show me. ──
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.click('#band-roster-menu-btn');
  assert.match(flat(await p.locator('#band-roster-action-sheet [data-action="pay-open"]').innerText()), /Who sees the band’s money.*Now: each person sees their own pay/);
  await p.click('#band-roster-action-sheet .songs-sheet-x');
  await J.closeOverlays(p);
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#home-menu-btn');
  await (await homeMenuItem(p, 'Help & tutorials')).click();
  await p.waitForSelector('#oot-help .hlp-overview');
  const hRow = p.locator('#oot-help [data-g="pay-open"]').first();
  await hRow.waitFor({ state: 'attached', timeout: 10000 });
  if (!(await hRow.isVisible())) {
    const topic = p.locator('#oot-help .hlp-topic', { has: p.locator('[data-g="pay-open"]') }).first().locator('.hlp-tbtn');
    await topic.click();
  }
  await hRow.waitFor({ state: 'visible', timeout: 5000 });
  assert.match(flat(await hRow.innerText()), /Choose who sees the band’s money/);   // TUTORIALS-REORG: the menu's words, action-led
  await hRow.scrollIntoViewIfNeeded();
  await shot(p, '10-help');

  // Rosa's phone never showed the fee, the band total or anyone else's pay, at any moment.
  assert.deepEqual(await forbiddenSeen(rp), [], 'Rosa saw only her own pay');
  assert.deepEqual(pageErrors.filter((e) => /oot-pay|OOT_PAY/.test(e)), []);
  await pat.ctx.close(); await sam.ctx.close(); await rosa.ctx.close();
});
