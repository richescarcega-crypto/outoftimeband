// PAYTERMS1 (PAY-TERMS, requests 425 / 427 / 428, Dec 24): payment terms on a gig, from booking to paid.
//
// A fictional band, Lantern Row, from sign-up, with no pay seeded. Pat Rivera starts it; Sam Ortiz and Eli Brooks join
// through Pat's invite link. Then, on each person's own phone:
//   1. Pat books "Friday at The Anchor" two days out from Calendar → New gig, and fills in Payment · private: $900 flat,
//      a $200 deposit due tomorrow, balance night of, cash, Pat collects, a payment note, and "Show each player their
//      own pay": Sam $180, Eli $240.
//   2. Sam's Gig details shows "Your pay  $180 · paid night of" and no fee anywhere; Eli's shows only his $240. Neither
//      phone ever shows $900, $200, $700, Eli's or Sam's figure, or the Payment card (watched on every frame).
//   3. Pat's Gig details: the Payment card reads Agreed; Edit → Deposit ✓ Received → Save changes; it reads Deposit in.
//   4. The date moves past the gig (two days after it).
//   5. Pat's Home: Needs my attention, "The Anchor hasn't paid — $700, due <gig day>"; the card reads Overdue.
//      Pay → To collect lists it: Overdue · Waiting on venue · $700 · Mark received.
//   6. Pat taps the notice, then Mark payment received: $700 (pre-filled), cash, "That's everything" → the card reads
//      Received, the booking pill reads Paid, and the notice is gone.
//   7. Pay → To collect reads Ready · Received · $900 → Split gig pay opens with the gig, The Anchor and $900 filled
//      in ("From the gig's payment terms · $900 received") → Add: the gig leaves To collect; the Pay log has 1 entry.
//      Sam's Pay has no To collect. The To collect card says money received shows in the Pay log once it's split.
//   8. Split gig pay for The Anchor again warns "Pay for The Anchor is already logged" (Open it / Log another):
//      Open it shows the payout and logs nothing; Log another adds a second payout.
//   Also: the gig page opened from Home's gig pill shows Pat the same Payment card, and Sam only "Your pay".
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - accounts, the band and the gig are made through the app's own screens in the local emulator, with fill();
//   - step 4 moves this phone's clock with Playwright's page.clock.install and reloads the app (a person waits
//     two days); the dates are worked out in the test from the computer's clock;
//   - light-mode pictures (OOT_PAYTERMS_SHOTS only) call the app's toggleDarkMode (a person uses the menu's Light mode switch);
//   - text and the pill's status are read with innerText / getAttribute; the pills' text size is measured with
//     page.evaluate (getComputedStyle), a check only; the picked gig's id is read from the app's
//     events list with page.evaluate, to compare with the form's choice.
// OOT_PAYTERMS_SHOTS=<dir> saves 412 px wide pictures of each new screen, <name>-dark.png and <name>-light.png.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors, gigMenu } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const SHOTS = process.env.OOT_PAYTERMS_SHOTS || '';
const PHONE = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 };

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
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function dayFromNow(n) {
  const now = new Date(), d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12);
  return { d, key: key(d), months: (d.getFullYear() * 12 + d.getMonth()) - (now.getFullYear() * 12 + now.getMonth()), day: d.getDate(), short: MON[d.getMonth()] + ' ' + d.getDate() };
}
async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.waitForFunction(() => { const sp = document.getElementById('oot-splash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || Number(getComputedStyle(sp).opacity) === 0; }, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(SHOTS, name + '-dark.png') });
  // The same screen in light mode, then back (shortcut: the menu's Light mode switch, called directly).
  await page.evaluate(() => toggleDarkMode()); await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, name + '-light.png') });
  await page.evaluate(() => toggleDarkMode()); await page.waitForTimeout(150);
}
/** The gig's page is drawn again each time something of it arrives (pay, the setlist, a saved copy), so the line found may have just been
 *  replaced: then the new one is scrolled to. Anything else that goes wrong still fails. */
async function scrollTo(page, sel) {
  for (let i = 0; ; i++) {
    try { await page.locator(sel).first().scrollIntoViewIfNeeded({ timeout: 10000 }); break; }
    catch (e) { if (i === 4 || !/not attached to the DOM/.test(e.message)) throw e; }
  }
  await page.waitForTimeout(200);
}
const card = (page) => page.locator('#gd-body .oot-pt-card');
const pill = async (page) => (await card(page).locator('.pt-pill').count()) ? card(page).locator('.pt-pill').getAttribute('data-status') : '';

test('PAYTERMS1 Pat books The Anchor with payment terms; each player sees only their own pay; overdue, then received and Paid', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const GIG = dayFromNow(2), DEP = dayFromNow(1), LATER = dayFromNow(4);
  const SECRET = ['$900', '$200', '$700', 'Payment · private', 'PAYMENT · PRIVATE', 'Mark payment received'];
  const pat = await J.phone('PT1-pat', [], null, PHONE);
  await J.startBand(pat, 'Pat Rivera', 'pat@lanternrow.example.test', 'Lantern Row');
  const sam = await J.phone('PT1-sam', [...SECRET, '$240'], null, PHONE);
  await J.join(sam, await J.inviteLink(pat.page), 'Sam Ortiz', 'sam@lanternrow.example.test', 'Lantern Row');
  const eli = await J.phone('PT1-eli', [...SECRET, '$180'], null, PHONE);
  await J.join(eli, await J.inviteLink(pat.page), 'Eli Brooks', 'eli@lanternrow.example.test', 'Lantern Row');
  const p = pat.page;
  await p.reload(); await J.homeShows(p, 'Lantern Row');   // Pat's roster shows the two who joined

  // 1. Calendar → the gig's day → Show → New gig, with Payment · private.
  await J.openTab(p, 'cal', '#sc-cal .dc');
  await J.toMonth(p, GIG.months);
  await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + GIG.day + '$') }) }).first().click();
  await p.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 5000 }).catch(() => {});
  if (!(await p.locator('#evm.on').count())) { await p.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await p.waitForSelector('#evm.on'); }
  await p.locator('#evm button', { hasText: 'Show, performance' }).click();
  await p.waitForSelector('#gd-name');
  await p.fill('#gd-name', 'Friday at The Anchor');
  await p.fill('#gd-venue', 'The Anchor');
  await p.fill('#gd-city', 'Bayport');
  await scrollTo(p, '#gd-body .oot-pt');
  assert.equal(await p.locator('#gd-body .oot-pt').getAttribute('data-open'), '0', 'empty: collapsed to + Add payment terms');
  await shot(p, '1c-new-gig-collapsed');
  await p.click('#gd-body .oot-pt .pt-add');
  await p.locator('#gd-body .pt-fee button[data-v="flat"]').click();
  await p.fill('#pt-cents', '900');
  assert.equal(await p.locator('#pt-collects option:checked').innerText(), 'Pat Rivera', 'Collects: me, by default');
  await p.fill('#pt-dep', '200');
  await p.fill('#pt-depdue', DEP.key);
  await p.locator('#gd-body .pt-bal button[data-v="night"]').click();
  await p.locator('#gd-body .pt-how button[data-v="cash"]').click();
  await p.fill('#pt-notes', 'Meal and two drinks each. Cancel within 14 days: deposit kept.');
  await p.check('#pt-showown');
  assert.equal(await p.getByLabel('Sam Ortiz ($)').inputValue(), '300', 'turned on: an even split of the flat fee to start');
  await p.getByLabel('Pat Rivera ($)').fill('');
  await p.getByLabel('Sam Ortiz ($)').fill('180');
  await p.getByLabel('Eli Brooks ($)').fill('240');
  await scrollTo(p, '#gd-body .oot-pt .pt-lbl');
  await shot(p, '1a-new-gig-payment');
  await scrollTo(p, '#pt-showown');
  await shot(p, '1b-new-gig-payment-lower');
  // SEG-TEXT-SIZE: every pill in Booking and Payment reads at 13 px or more and its label fits (measured, a check only).
  const segs = await p.evaluate(() => [...document.querySelectorAll('#gd-body .oot-booking .ob-seg button, #gd-body .oot-pt .pt-seg button')]
    .filter((b) => b.getClientRects().length).map((b) => ({ t: b.innerText.trim(), px: parseFloat(getComputedStyle(b).fontSize), fits: b.scrollWidth <= b.clientWidth + 1 })));
  assert.ok(segs.length >= 15, 'the pill rows are on screen: ' + segs.length);
  assert.deepEqual(segs.filter((x) => x.px < 13 || !x.fits), [], 'pills at 13 px or more, labels whole');
  await p.click('#gig-detail-modal #gd-body button.sb');
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });

  // Pat's Gig details: the Payment card.
  await J.openGig(p, GIG);
  await p.waitForSelector('#gd-body .oot-pt-card .pt-pill');
  assert.equal(await pill(p), 'agreed');
  const sum = await card(p).innerText();
  for (const want of ['$900 flat · paid night of · cash', 'Deposit $200 due ' + DEP.short, 'Collects: Pat', 'Meal and two drinks each'])
    assert.ok(sum.includes(want), 'the card says: ' + want + ' — got: ' + sum);

  // 2. Each player's own phone: only their own figure.
  for (const [s, mine, other] of [[sam, '$180 · paid night of', '$240'], [eli, '$240 · paid night of', '$180']]) {
    await J.openGig(s.page, GIG);
    await s.page.waitForFunction(() => { const f = document.querySelector('#gd-body .pt-ownfield'); return f && !f.hidden; }, null, { timeout: 15000 });
    const own = await s.page.locator('#gd-body .pt-ownfield').innerText();
    assert.match(own, /Your pay/i); assert.ok(own.includes(mine), 'own pay: ' + own);
    const all = await s.page.locator('#gd-body').innerText();
    assert.ok(!all.includes(other) && !all.includes('$900') && !/payment · private/i.test(all), 'no fee, no one else\'s pay: ' + all);
    assert.equal(await s.page.locator('#gd-body .oot-pt-card, #gd-body .oot-pt').count(), 0, 'no Payment card or form');
  }
  await scrollTo(sam.page, '#gd-body .pt-ownfield');
  await shot(sam.page, '3-gig-details-player');
  // 2b. The gig page from Home (Home's gig pill): Sam's own line there too, nothing else.
  await J.closeOverlays(sam.page);
  await J.openTab(sam.page, 'home', '#oot-twin .oot-pill-gig');
  await sam.page.click('#oot-twin .oot-pill-gig');
  await sam.page.waitForFunction(() => { const f = document.querySelector('#oot-show .pt-ownfield'); return f && !f.hidden; }, null, { timeout: 15000 });
  assert.match(await sam.page.locator('#oot-show .pt-ownfield').innerText(), /Your pay\s*\$180 · paid night of/i);
  assert.equal(await sam.page.locator('#oot-show .oot-pt-card').count(), 0, 'no Payment card for a player');
  await scrollTo(sam.page, '#oot-show .pt-ownfield');
  await shot(sam.page, '9b-home-gig-page-player');

  // 3. The deposit comes in: Edit → Deposit ✓ Received → Save changes.
  await card(p).locator('.pt-edit').click();
  await p.waitForSelector('#gd-body .oot-pt[data-open="1"]');
  await p.locator('#gd-body .pt-depseg button[data-v="yes"]').click();
  await p.click('#r366-gig-save');
  await waitForToast(p, (t) => t.text === 'Gig saved');
  await p.waitForFunction(() => { const x = document.querySelector('#gd-body .oot-pt-card .pt-pill'); return x && x.getAttribute('data-status') === 'deposit'; }, null, { timeout: 15000 });
  assert.match(await card(p).innerText(), /Deposit \$200 ✓ \w{3} \d+ · balance \$700/);
  await scrollTo(p, '#gd-body .oot-pt-card');
  await shot(p, '2-gig-details-leader');
  // 3b. The gig page from Home: the same Payment card, Deposit in.
  await J.closeOverlays(p);
  await J.openTab(p, 'home', '#oot-twin .oot-pill-gig');
  await p.click('#oot-twin .oot-pill-gig');
  await p.waitForSelector('#oot-show .oot-pt-card .pt-pill[data-status="deposit"]', { timeout: 15000 });
  assert.match(await p.locator('#oot-show .oot-pt-card').innerText(), /\$900 flat · paid night of · cash[\s\S]*Collects: Pat[\s\S]*Mark payment received/);
  await scrollTo(p, '#oot-show .oot-pt-card');
  await shot(p, '9-home-gig-page-leader');
  await J.closeOverlays(p);

  // 4. Two days after the gig (shortcut: this phone's clock, named above).
  await p.clock.install({ time: LATER.d });   // the clock then runs on from there
  await p.reload(); await J.homeShows(p, 'Lantern Row');

  // 5. Home: Needs my attention.
  await p.waitForFunction(() => /hasn.t paid/.test((document.getElementById('oot-home-notices') || {}).innerText || '') || /hasn.t paid/.test((document.getElementById('oot-home-needs') || {}).innerText || ''), null, { timeout: 20000 });
  const notice = await p.evaluate(() => (document.getElementById('oot-home-needs') && document.getElementById('oot-home-needs').offsetParent ? document.getElementById('oot-home-needs') : document.getElementById('oot-home-notices')).innerText);
  assert.ok(notice.includes('The Anchor hasn\u2019t paid \u2014 $700, due ' + GIG.short), 'Home: ' + notice);
  await shot(p, '6-home-needs-attention');

  // 5b. Pay → To collect (leaders): the gig, Overdue, $700 still to come, Mark received.
  await J.openTab(p, 'pay', '#pay-menu-btn');
  await p.waitForSelector('#pay-balances .pt-collect .pt-crow');
  const crow = p.locator('#pay-balances .pt-collect .pt-crow');
  assert.equal(await crow.count(), 1);
  assert.equal(await crow.getAttribute('data-status'), 'overdue');
  assert.match(await crow.innerText(), /The Anchor · \w{3} \d+\s+\$700[\s\S]*Overdue[\s\S]*Waiting on venue[\s\S]*Mark received/);
  assert.match(await p.locator('#pay-balances .pt-collect .pt-ch').innerText(), /To collect\s*1/);
  assert.equal(await p.locator('#pay-balances .pt-collect .pt-chint').innerText(), 'Money received shows in the Pay log once you split it.');
  await shot(p, '4-pay-to-collect');
  await J.openTab(p, 'home', '#oot-home-needs, #oot-home-notices');

  // 6. Tap it → the gig → Mark payment received.
  await p.locator('#oot-home-needs:visible, #oot-home-notices:visible').first().click();
  if (await p.locator('#oot-needs-sheet .nd-item').count()) await p.locator('#oot-needs-sheet .nd-item', { hasText: 'hasn' }).first().click();
  if (await p.locator('#oot-notice-sheet .ns-pt').count()) await p.locator('#oot-notice-sheet .ns-pt').first().click();
  await p.waitForSelector('#gd-body .oot-pt-card .pt-mark', { timeout: 15000 });
  assert.equal(await pill(p), 'overdue');
  await card(p).locator('.pt-mark').click();
  await p.waitForSelector('#oot-pt-recv .pt-ramt');
  assert.equal(await p.inputValue('#oot-pt-recv .pt-ramt'), '700', 'the balance, pre-filled');
  assert.equal(await p.locator('#oot-pt-recv .pt-rhow button[aria-pressed="true"]').innerText(), 'Cash');
  await shot(p, '7-mark-received');
  await p.click('#oot-pt-recv .pt-rsave');
  await waitForToast(p, (t) => /^Payment received · \$700/.test(t.text));
  await p.waitForFunction(() => { const x = document.querySelector('#gd-body .oot-pt-card .pt-pill'); return x && x.getAttribute('data-status') === 'received'; }, null, { timeout: 15000 });
  assert.equal(await p.locator('#gd-body .r366-gig-booking .oot-booking-pill').getAttribute('data-v'), 'paid', 'the booking reads Paid: one "Paid"');
  assert.equal(await card(p).locator('.pt-mark').count(), 0);
  await p.waitForFunction(() => !/hasn.t paid/.test(document.body.innerText), null, { timeout: 15000 });
  await scrollTo(p, '#gd-body .oot-pt-card'); await shot(p, '2b-gig-details-received');

  // 7. Pay → To collect: Ready · Received → Split gig pay, the gig and the $900 received filled in → Add: it leaves.
  await J.closeOverlays(p);
  await J.openTab(p, 'pay', '#pay-menu-btn');
  await p.waitForSelector('#pay-balances .pt-crow[data-status="received"] .pt-csplit');
  assert.match(await crow.innerText(), /\$900[\s\S]*Ready[\s\S]*Received[\s\S]*Split gig pay/);
  await shot(p, '4b-pay-to-collect-ready');
  await crow.locator('.pt-csplit').click();
  await p.waitForSelector('#pf .pt-from');
  assert.equal(await p.inputValue('#pgig'), await p.evaluate(() => String(events.find((e) => e.type === 'gig').id)), 'the gig picked');
  assert.equal(await p.inputValue('#pv'), 'The Anchor');
  assert.equal(await p.inputValue('#pg'), '900', 'gross: the $900 received');
  assert.match(await p.locator('#pf .pt-from').innerText(), /From the gig.s payment terms · \$900 received/);
  await shot(p, '5-split-gig-pay-prefilled');
  await p.click('#pf button.sb');
  await p.waitForFunction(() => !document.querySelector('#pay-balances .pt-collect'), null, { timeout: 15000 });
  await p.waitForFunction(() => document.querySelectorAll('#pl .pay-log-row').length === 1, null, { timeout: 15000 });   // the Pay log (in Pay ⋮) has 1 entry


  // 8. Split gig pay again for The Anchor: "Pay for The Anchor is already logged" → Open it shows the payout;
  //    again → Log another adds a second one.
  const splitAgain = async () => {
    await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
    await p.waitForSelector('#pgig');
    await p.selectOption('#pgig', { label: await p.locator('#pgig option', { hasText: 'The Anchor' }).first().innerText() });
    await p.fill('#pg', '50');
    await p.click('#pf button.sb');
    await p.waitForSelector('#app-confirm-ok', { state: 'visible' });
    assert.equal(await p.locator('#app-confirm-title').innerText(), 'Pay for The Anchor is already logged');
    assert.equal(await p.locator('#app-confirm-message').innerText(), 'Open it instead? Logging another adds a second payout for this gig.');
    assert.deepEqual([await p.locator('#app-confirm-ok').innerText(), await p.locator('#app-confirm-cancel').innerText()].map((x) => x.trim().toLowerCase()), ['open it', 'log another']);
  };
  await splitAgain();
  await shot(p, '10-second-payout-warning');
  await p.click('#app-confirm-ok');
  await p.waitForFunction(() => /\$900/.test(Array.from(document.querySelectorAll('.oot-action-sheet, .oot-sheet-card')).map((x) => x.innerText).join(' ')), null, { timeout: 10000 });
  assert.equal(await p.locator('#pl .pay-log-row').count(), 1, 'Open it logs nothing');
  await shot(p, '10b-second-payout-open-it');
  await p.locator('.oot-pay-sheet .ps-close').first().click();
  await p.waitForFunction(() => !document.querySelector('.oot-pay-sheet'), null, { timeout: 5000 });
  await splitAgain();
  await p.click('#app-confirm-cancel');
  await p.waitForFunction(() => document.querySelectorAll('#pl .pay-log-row').length === 2, null, { timeout: 15000 });

  // Sam's Pay: his own pay only; no To collect.
  await J.openTab(sam.page, 'pay', '#pay-menu-btn');
  await sam.page.waitForTimeout(1500);
  assert.equal(await sam.page.locator('#pay-balances .pt-collect').count(), 0, 'a player has no To collect');

  // Every member's own phone, start to end: nothing secret ever appeared.
  for (const s of [sam, eli]) assert.deepEqual(await s.page.evaluate(() => window.__forbiddenSeen), [], 'a player never saw the fee or another\'s pay');

  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});

// PAYTERMS2: what happens to the terms when the gig changes. Pat books two dates at once with terms (each date gets a
// copy, and Sam's line on each); moves the first date (the terms move with it) and marks its deposit in; tries to delete
// it (money was received: Cancel gig instead is offered) and cancels it with the deposit refunded; deletes the second
// date (no money: the usual delete, and Sam's line goes with it). Shortcuts, besides those named above: the stored
// records are read at the end with the emulator's rules off, to prove `terms` never reached the band-wide gig record.
test('PAYTERMS2 multi-date copies, a date move keeps them, delete with money offers Cancel, cancel asks about the deposit', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const A = dayFromNow(10), A2 = dayFromNow(11), B = dayFromNow(17);
  const pat = await J.phone('PT2-pat', [], null, PHONE);
  await J.startBand(pat, 'Pat Rivera', 'pat@tidewell.example.test', 'Tidewell');
  const sam = await J.phone('PT2-sam', ['$500', '$100', 'Payment · private'], null, PHONE);
  await J.join(sam, await J.inviteLink(pat.page), 'Sam Ortiz', 'sam@tidewell.example.test', 'Tidewell');
  const p = pat.page;
  await p.reload(); await J.homeShows(p, 'Tidewell');

  // Two dates, one form.
  await J.openTab(p, 'cal', '#sc-cal .dc');
  await J.toMonth(p, A.months);
  await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + A.day + '$') }) }).first().click();
  await p.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 5000 }).catch(() => {});
  if (!(await p.locator('#evm.on').count())) { await p.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await p.waitForSelector('#evm.on'); }
  await p.locator('#evm button', { hasText: 'Show, performance' }).click();
  await p.waitForSelector('#gd-name');
  await p.click('#gd-body .oot-moredates-add');
  await p.fill('#gd-body .gd-moredate', B.key);
  await p.fill('#gd-name', 'Tidewell at the Pier');
  await p.fill('#gd-venue', 'Pier Hall');
  await p.click('#gd-body .oot-pt .pt-add');
  await p.fill('#pt-cents', '500');
  await p.fill('#pt-dep', '100');
  await p.check('#pt-showown');
  await p.getByLabel('Pat Rivera ($)').fill('');
  await p.getByLabel('Sam Ortiz ($)').fill('120');
  await p.click('#gig-detail-modal #gd-body button.sb');
  await waitForToast(p, (t) => t.text === 'Added 2 gigs');

  await J.openGig(p, B);
  await p.waitForSelector('#gd-body .oot-pt-card .pt-pill');
  assert.match(await card(p).innerText(), /\$500 flat · paid night of/, 'the second date has its own copy');
  await J.openGig(sam.page, B);
  await sam.page.waitForFunction(() => { const f = document.querySelector('#gd-body .pt-ownfield'); return f && !f.hidden; }, null, { timeout: 15000 });
  assert.match(await sam.page.locator('#gd-body .pt-ownfield').innerText(), /\$120 · paid night of/);

  // Move the first date a day later and mark its deposit in: the terms go with it.
  await J.openGig(p, A);
  await card(p).locator('.pt-edit').click();
  await p.waitForSelector('#gd-body .oot-pt[data-open="1"]');
  await p.fill('#gd-date', A2.key);
  await p.locator('#gd-body .pt-depseg button[data-v="yes"]').click();
  await p.click('#r366-gig-save');
  await p.waitForSelector('#oot-edit-review .er-quiet', { timeout: 10000 });
  await p.click('#oot-edit-review .er-quiet');
  await waitForToast(p, (t) => /^Moved to /.test(t.text) || t.text === 'Gig saved');
  await J.closeOverlays(p);
  await J.openGig(p, A2);
  await p.waitForFunction(() => { const x = document.querySelector('#gd-body .oot-pt-card .pt-pill'); return x && x.getAttribute('data-status') === 'deposit'; }, null, { timeout: 15000 });

  // Delete it: money was received, so Cancel gig is offered instead.
  await gigMenu(p, 'Delete gig');
  await p.waitForSelector('#app-confirm-ok', { state: 'visible' });
  assert.match(await p.locator('#app-confirm-title').innerText(), /Money was received for this gig/);
  assert.match(await p.locator('#app-confirm-message').innerText(), /\$100 is recorded as received/);
  await p.click('#app-confirm-ok');   // Cancel gig instead
  await p.waitForSelector('#oot-gc .pt-cx');
  assert.match(await p.locator('#oot-gc .pt-cx').innerText(), /Deposit \$100/);
  await p.locator('#oot-gc .pt-cx button[data-v="refunded"]').click();
  await shot(p, '8-cancel-deposit');
  await p.click('#oot-gc .gc-save');
  await waitForToast(p, (t) => /^Gig canceled/.test(t.text));
  await J.closeOverlays(p);
  await J.openGig(p, A2);
  await p.waitForFunction(() => /deposit refunded/.test((document.querySelector('#gd-body .oot-pt-card') || {}).innerText || ''), null, { timeout: 15000 });
  assert.equal(await card(p).locator('.pt-mark').count(), 0, 'a canceled gig has nothing to collect');

  // Delete the second date: nothing received, the usual delete; Sam's line on it goes too.
  await J.openGig(p, B);
  await gigMenu(p, 'Delete gig');
  await p.waitForSelector('#app-confirm-ok', { state: 'visible' });
  assert.doesNotMatch(await p.locator('#app-confirm-title').innerText(), /Money/);
  await p.click('#app-confirm-ok');
  await waitForToast(p, (t) => /deleted$/.test(t.text));

  let lines = [], terms = 0, onDetails = 0, termsBesideContact = 0;
  for (let i = 0; i < 20; i++) {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      lines = (await db.collectionGroup('gigPay').get()).docs.map((d) => d.data());
      terms = (await db.collectionGroup('gigTerms').get()).docs.filter((d) => d.data().terms).length;   // PAY-OPEN-SETTING: terms have their own record
      termsBesideContact = (await db.collectionGroup('gigPrivate').get()).docs.filter((d) => d.data().terms).length;
      onDetails = (await db.collectionGroup('gigdetails').get()).docs.filter((d) => 'terms' in d.data()).length;
    });
    if (lines.length === 1) break;
    await p.waitForTimeout(500);
  }
  assert.equal(lines.length, 1, 'one line left: Sam on the canceled first date');
  assert.equal(lines[0].cents, 12000);
  assert.equal(terms, 1, 'the deleted date took its terms with it');
  assert.equal(onDetails, 0, 'terms never on the band-wide gig record');
  assert.equal(termsBesideContact, 0, 'nor beside the booking contact (gigPrivate), which stays leaders-only whatever the band chooses');
  assert.deepEqual(await sam.page.evaluate(() => window.__forbiddenSeen), [], 'Sam never saw the fee or the deposit');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});

// CLOSE-BACK-PAYTERMS (Dec 25, the lead session's overnight call): Gig page → + Add payment terms opens the editor at an
// empty Payment section. Closing it with nothing typed just closes (it asked "Discard changes?"); once an amount is typed,
// closing asks. The whole task from nothing: a new band, a gig booked through Calendar, opened from Home's gig pill.
// Shortcuts: none beyond the harness (emulated phone, ?accounts=1 test build); every step is a tap or typing.
test('PAYTERMS3 + Add payment terms, then close with nothing typed: no Discard changes?; typed, it asks', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('PT3-pat', [], null, PHONE), p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat.pt3@example.test', 'Lantern Row');
  const g = dayFromNow(3);
  await J.addGig(p, { months: g.months, day: g.day, name: 'Saturday at The Anchor', venue: 'The Anchor', settime: '8:00 PM' });
  await J.closeOverlays(p);
  const open = async () => {
    await J.openTab(p, 'home', '#oot-twin .oot-pill-gig');
    await p.click('#oot-twin .oot-pill-gig');
    await p.waitForSelector('#oot-show .oot-pt-card .pt-edit', { timeout: 15000 });
    assert.match(await p.locator('#oot-show .oot-pt-card .pt-edit').innerText(), /\+ Add payment terms/);
    await p.click('#oot-show .oot-pt-card .pt-edit');
    await p.waitForSelector('#gd-body .oot-pt[data-open="1"]');
    await p.waitForTimeout(700);   // past the editor's settle (it takes its baseline after the times format)
  };
  const confirmShown = () => p.locator('#app-confirm-ok').isVisible();
  const CLOSE = '#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]';   // the editor's ×
  await open();
  await shot(p, 'pt3-add-terms-open');
  await p.click(CLOSE);
  await p.waitForFunction(() => !document.querySelector('#gig-detail-modal.on') || !!document.querySelector('#app-confirm-ok:not([hidden])')?.offsetParent, null, { timeout: 5000 }).catch(() => {});   // read-only probe
  await p.waitForTimeout(300);
  assert.equal(await confirmShown(), false, 'nothing typed: no Discard changes?');
  assert.equal(await p.locator('#gig-detail-modal.on').count(), 0, 'the editor closed');
  // Typed an amount: closing asks first; Discard changes closes it, and nothing was saved.
  await open();
  await p.fill('#pt-cents', '500');
  await p.click(CLOSE);
  await p.locator('#app-confirm-ok').waitFor({ state: 'visible', timeout: 5000 });
  assert.match(await p.innerText('#app-confirm'), /Discard changes\?/);
  await p.click('#app-confirm-ok');
  await p.waitForFunction(() => !document.querySelector('#gig-detail-modal.on'), null, { timeout: 5000 });
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});
