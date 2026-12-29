// PAY-REWORK (Dec 26, the bandleader's pick: P1 option A with one button). A fictional band, The Night Owls, built
// through the screens on local emulators: no seeded users, roles or records. Pat (the bandleader) starts the band, three
// bandmates join by invite link, Pat books a gig, then on Pay:
//   - a new band sees a dashed first-time card holding the one + New transaction button;
//   - + New transaction asks "What kind of transaction?" (Split gig pay, Reimbursement, Other income); each is used;
//   - the summary card shows Band this year and Your pay this year (with shares), not "Your cut / N members";
//   - Who's owed is a slim "3 bandmates to pay" notice, not counting Pat himself; a tap opens the Who's owed sheet;
//   - Pat, the only owner, records his own reimbursement: approved straight away, "Recorded — $35.00 for cables I bought"
//     (PAY-SOLE-APPROVER); once Jo is an admin, his next one waits for her OK and shows once, under Needs your OK,
//     marked You (not again under My requests);
//   - the Pay log is reached from Pay ⋮; Who sees the band's money is in ⋮, not on the page;
//   - Sam, a musician, sees one card (Band owes you), his pay this year, a lock line and one button, + Ask to be paid
//     back; Split gig pay and Other income are the leaders' (ONLY-LEADER-SPLITS), nowhere on his Pay tab or its ⋮.
// Shortcuts a customer can't take: none in the steps. Pictures (PAY_SHOTS=<folder>) switch light mode with
// page.evaluate, for the screenshots only.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser; const J = journeys(() => server);
const BAND = 'The Night Owls';
const OUT = process.env.PAY_SHOTS || '';
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();

before(async () => { testEnv = await initTestEnv(); server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port }); browser = await chromium.launch(); configureHarness({ browser, origin: server.origin }); });
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

/** Pictures for the bandleader (only with PAY_SHOTS): dark and light at 390 px, and at 360 px for the narrow check. */
async function shot(page, name) {
  if (!OUT) return;
  fs.mkdirSync(OUT, { recursive: true });
  await page.addStyleTag({ content: '#app-toast{visibility:hidden!important}' });
  for (const w of [390, 360]) {
    await page.setViewportSize({ width: w, height: 844 }); await page.waitForTimeout(350);
    const suf = w === 390 ? '' : '-360';
    await page.screenshot({ path: path.join(OUT, name + '-dark' + suf + '.png') });
    await page.evaluate(() => document.body.classList.add('light')); await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT, name + '-light' + suf + '.png') });
    await page.evaluate(() => document.body.classList.remove('light'));
  }
  await page.setViewportSize({ width: 390, height: 844 });
}
const months = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
async function openPay(page) { await J.openTab(page, 'pay', '#sc-pay #pay-actions button.ab'); }

test('Pay rework: one button, a calm summary, the owed notice, the log in ⋮, the musician view', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('pr-pat', [], null, PHONE), p = pat.page; p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Lowell', 'pat@example.test', BAND);
  await J.closeOverlays(p);

  // A new band: the dashed first-time card, the one button inside it; no empty totals.
  await openPay(p);
  await p.waitForSelector('#pay-actions.pay-first .pay-first-t');
  assert.match(flat(await p.innerText('#pay-actions')), /^No pay yet\. After a gig, tap \+ New transaction, then Split gig pay\..*\+ New transaction$/);
  assert.equal(await p.isVisible('#pay-sum'), false, 'no $0.00 totals on a new band');
  assert.equal(await p.locator('#sc-pay button.ab').count(), 1, 'one button');
  await shot(p, 'empty');

  // Bandmates join by invite link; Pat books a gig three days ago.
  const sam = await J.phone('pr-sam', [], null, PHONE), sp = sam.page;
  await J.join(sam, await J.inviteLink(p), 'Sam Ortiz', 'sam@example.test', BAND);
  for (const [n, e] of [['Jo Kim', 'jo@example.test'], ['Alex Reyes', 'alex@example.test']]) { const x = await J.phone('pr-' + n, [], null, PHONE); await J.join(x, await J.inviteLink(p), n, e, BAND); await x.ctx.close(); }
  const gd = new Date(Date.now() - 3 * 864e5);
  await J.addGig(p, { months: months(gd), day: gd.getDate(), name: 'Friday at the Elm Room', venue: 'Elm Room', settime: '8:00 PM' });
  await J.closeOverlays(p);

  // + New transaction → What kind of transaction? → Split gig pay.
  await openPay(p);
  assert.equal(flat(await p.innerText('#sc-pay button.ab')), '+ New transaction');
  await p.click('#sc-pay button.ab');
  await p.waitForSelector('#oot-pay-kind .pk-row');
  assert.equal(flat(await p.innerText('#oot-pay-kind .onb-brand')), 'What kind of transaction?');
  assert.deepEqual((await p.locator('#oot-pay-kind .pk-row b').allInnerTexts()).map(flat), ['Split gig pay', 'Reimbursement', 'Other income']);
  await shot(p, 'kind');
  await p.click('#oot-pay-kind .pay-new-split');
  await p.waitForSelector('#oot-pay-kind', { state: 'detached' });
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  await p.fill('#pg', '520'); await p.fill('#pe', '50'); await p.locator('#pe').blur();
  await p.click('#pay-split .psx-change');
  const patRow = p.locator('#pay-split .psx-p', { hasText: 'Pat Lowell' });
  await patRow.locator('.psx-plus').click(); await patRow.locator('.psx-plus').click();
  await patRow.locator('.psx-why').selectOption({ label: 'Bandleader' });
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => /Elm Room logged/.test(t.text));
  await p.waitForSelector('#oot-pay-new', { state: 'detached' });

  // The summary card and the slim notice. Pat isn't counted as owed to himself (PAY-OWED-SELF).
  await p.waitForFunction(() => /bandmates to pay/.test((document.querySelector('#pay-balances .pb-owed') || {}).innerText || ''), null, { timeout: 15000 });
  assert.equal(flat(await p.innerText('#pay-balances .pb-owed')), '💵 3 bandmates to pay $313.33 ›');
  assert.equal(await p.isVisible('#pay-actions.pay-first'), false, 'the first-time card is gone');
  assert.equal(flat(await p.innerText('#bt')), '$470.00');
  assert.match(flat(await p.innerText('#bt >> xpath=..')), /^Band this year \$470\.00 1 payout$/i);
  assert.match(flat(await p.innerText('#mc2 >> xpath=..')), /^Your pay this year \$156\.67 1 payout · 1\.5 shares$/i);
  assert.equal(await p.locator('#sc-pay', { hasText: /Your cut|member cuts|Band total/ }).count(), 0, 'no "Your cut / N members"');
  assert.equal(await p.locator('#pay-vis').count(), 0, 'who sees the money is in ⋮, not on the page');
  assert.equal(await p.isVisible('#pl'), false, 'the Pay log is not on the page');
  assert.equal(await p.locator('#pay-balances .po-row, #pay-balances [data-person]').count(), 0, 'no per-person list on the page');

  // Reimbursement: Pat bought cables. He is the only owner and there's no admin, so nobody else could approve it:
  // it is recorded as approved straight away (PAY-SOLE-APPROVER, the bandleader's option A, Dec 26).
  const ask = async (what, amt) => {
    await p.click('#sc-pay button.ab'); await p.click('#oot-pay-kind .pm-ask-btn');
    await p.waitForSelector('#oot-pay-ask .rq-label');
    assert.equal(flat(await p.innerText('#oot-pay-ask .onb-brand')), 'Reimbursement');
    await p.fill('#oot-pay-ask .rq-label', what); await p.fill('#oot-pay-ask .rq-amt', amt);
    await p.click('#oot-pay-ask .rq-go');
    await p.waitForSelector('#oot-pay-ask', { state: 'detached' });
  };
  await ask('Cables I bought', '35');
  await waitForToast(p, (t) => t.text === 'Recorded \u2014 $35.00 for cables I bought');
  await p.waitForTimeout(400);
  assert.equal(await p.locator('#pay-balances .pb-requests').count(), 0, 'nothing waits for his own OK');
  assert.ok(await p.locator('#sc-pay .pb-row', { hasText: 'Cables I bought' }).count() <= 1, 'Cables I bought at most once on the page');
  await p.click('#pay-menu-btn'); await p.click('#pay-action-sheet .pay-menu-myreq');
  await p.waitForSelector('#oot-pay-myreq');
  assert.match(flat(await p.innerText('#oot-pay-myreq')), /Cables I bought .*\$35\.00/);
  assert.doesNotMatch(flat(await p.innerText('#oot-pay-myreq')), /Waiting/i);
  await p.click('#oot-pay-myreq .ps-close'); await J.closeOverlays(p);

  // Pat makes Jo an admin (Mates ⋮ → Roles). Now someone else can approve, so his next request waits for her, and on
  // his phone it shows once, under Needs your OK, marked You (PAY-OWNER-DUP).
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.click('#band-roster-menu-btn');
  await p.locator('#band-roster-action-sheet button', { hasText: 'Roles' }).first().click();
  await p.locator('#oot-roles .roles-row', { hasText: 'Jo Kim' }).locator('.roles-set[data-role="admin"]').click();
  await waitForToast(p, (t) => t.text === 'Role updated');
  if (await p.locator('#oot-roles .roles-close').count()) await p.click('#oot-roles .roles-close').catch(() => {});
  await J.closeOverlays(p);
  await openPay(p);
  await ask('Strings', '12');
  await waitForToast(p, (t) => /^Sent: Strings \$12\.00\. Waiting for approval\.$/.test(t.text));
  await p.waitForSelector('#pay-balances .pb-requests');
  assert.equal(flat(await p.innerText('#pay-balances .pay-sec-head')), 'Needs your OK1');
  assert.equal(flat(await p.innerText('#pay-balances .pb-requests')), 'You Strings $12.00 ›');
  assert.equal(await p.locator('#pay-balances .pb-mine', { hasText: 'Strings' }).count(), 0, 'not listed a second time under My requests');
  assert.equal(await p.locator('#sc-pay .pb-row', { hasText: 'Strings' }).count(), 1, 'Strings once on the page');
  await J.closeOverlays(p);
  await shot(p, 'owner');

  // The notice opens Who's owed: Sam, Jo and Alex, not Pat.
  await p.click('#pay-balances .pb-owed .pb-row');
  await p.waitForSelector('#oot-pay-owed .po-row');
  assert.deepEqual((await p.locator('#oot-pay-owed .po-who').allInnerTexts()).map(flat), ['Sam Ortiz', 'Jo Kim', 'Alex Reyes']);
  assert.equal(flat(await p.innerText('#oot-pay-owed .po-total')), '3 bandmates · band owes $313.33');
  await shot(p, 'owed');
  await p.click('#oot-pay-owed .ps-close');

  // Pay ⋮: the Pay log first, then the report, who sees the money, my paid-back requests…; nothing on the page twice.
  await p.click('#pay-menu-btn');
  await p.waitForSelector('#pay-action-sheet .pay-menu-log');
  const labels = (await p.locator('#pay-action-sheet .songs-sheet-btn-label').allInnerTexts()).map(flat);
  assert.deepEqual(labels.slice(0, 6), ['Pay log', 'Pay report', 'Who sees the band’s money', 'My paid-back requests', 'How to pay me', 'Past gigs']);
  assert.ok(!labels.includes('Record reimbursement'), 'recorded for a bandmate from + New transaction → Reimbursement');
  assert.match(flat(await p.innerText('#pay-action-sheet .pay-menu-log')), /Pay log 1 payout · last .+ · newest first/);
  await shot(p, 'menu');
  await p.click('#pay-action-sheet .pay-menu-log');
  await p.waitForSelector('#oot-pay-log #pl .pay-log-row');
  assert.match(flat(await p.innerText('#oot-pay-log #pl')), /Elm Room .* 3 to pay \$470\.00/);
  await J.closePayLog(p);

  // Sam, a musician: one card (Band owes you), his pay this year, the lock line, one button.
  await openPay(sp);
  await sp.waitForSelector('#pay-owe');
  assert.match(flat(await sp.innerText('#pay-owe')), /^Band owes you \$104\.45 Elm Room, .+ · not paid yet ›$/i);
  assert.match(flat(await sp.innerText('#mc2 >> xpath=..')), /^Your pay this year \$104\.45 1 payout$/i);
  assert.equal(await sp.isVisible('#bt'), false, 'the band’s figure is the leaders’');
  assert.match(flat(await sp.innerText('#pay-vis')), /^🔒 Only you and your bandleaders see your pay\./);
  assert.equal(await sp.locator('#sc-pay button.ab').count(), 1);
  // ONLY-LEADER-SPLITS (the bandleader, Dec 26): his one button is Ask to be paid back, straight to its sheet.
  assert.equal(flat(await sp.innerText('#sc-pay button.ab')), '+ Ask to be paid back');
  assert.doesNotMatch(flat(await sp.innerText('#sc-pay')), /Split gig pay|Other income|New transaction/);
  await shot(sp, 'musician');
  await sp.click('#sc-pay button.ab');
  await sp.waitForSelector('#oot-pay-ask .rq-label');
  assert.equal(await sp.locator('#oot-pay-kind').count(), 0, 'no kind sheet with one kind');
  assert.equal(flat(await sp.innerText('#oot-pay-ask .onb-brand')), 'Ask to be paid back');
  await sp.click('#oot-pay-ask .ps-close');
  await sp.click('#pay-menu-btn');
  await sp.waitForSelector('#pay-action-sheet .pay-menu-log');
  assert.doesNotMatch(flat(await sp.innerText('#pay-action-sheet')), /Split gig pay|Other income|Record reimbursement/);
  assert.match(flat(await sp.innerText('#pay-action-sheet')), /Your pay log, your report and how to pay you/);
  assert.doesNotMatch(flat(await sp.innerText('#pay-action-sheet')), /who sees the money/i, 'a leader’s choice isn’t promised to a musician');
  await sp.click('#pay-action-sheet .songs-sheet-x');
  await sp.waitForSelector('#pay-action-backdrop', { state: 'detached' });
  await sp.click('#pay-owe');
  await sp.waitForSelector('#oot-pay-person');
  await sp.click('#oot-pay-person .ps-close');

  // Pat pays everyone (Who's owed → each person → Settle up): no notice, a quiet ✓ Everyone's paid.
  for (let i = 0; i < 3; i++) {
    await p.click('#pay-balances .pb-owed .pb-row');
    await p.locator('#oot-pay-owed .po-row').first().click();
    await p.click('#oot-pay-person .pp-settle');
    await p.waitForSelector('#oot-pay-mark .pm-how button');
    await p.click('#oot-pay-mark .pm-how button[data-m="cash"]');
    await p.locator('#oot-pay-mark .pm-go, #oot-pay-mark .pm-yes').first().click();
    await p.waitForSelector('#oot-pay-mark', { state: 'detached' });
    await J.closeOverlays(p);
    for (const id of ['oot-pay-person', 'oot-pay-owed']) if (await p.locator('#' + id + ' .ps-close').count()) await p.click('#' + id + ' .ps-close');
  }
  await p.waitForSelector('#pay-balances .pb-settled');
  assert.equal(flat(await p.innerText('#pay-balances .pb-settled')), '✓ Everyone’s paid');
  assert.equal(await p.locator('#pay-balances .pb-owed').count(), 0);
  await shot(p, 'settled');

  // Other income (the bandleader's third type, Dec 26): tips from the jar, $60, split between the four the same way.
  await p.click('#sc-pay button.ab'); await p.click('#oot-pay-kind .pay-new-income');
  await p.waitForSelector('#oot-pay-new #pf .pay-income-note');
  assert.equal(flat(await p.innerText('#oot-pay-new .onb-brand')), 'Other income');
  assert.equal(await p.isVisible('#pgig'), false, 'no gig to pick');
  assert.equal(flat(await p.innerText('label[for="pv"]')), 'What was it?');
  assert.equal(flat(await p.innerText('label[for="pg"]')), 'Amount ($)');
  await p.fill('#pv', 'Tips jar'); await p.fill('#pg', '60'); await p.fill('#pe', '0'); await p.locator('#pe').blur();
  assert.equal(flat(await p.innerText('#pay-split [data-split-line]')), 'Split equally · 4 people');
  assert.equal(await p.locator('#pay-split .psx-costs').isVisible(), false, 'no out-of-pocket costs on tips: those are Reimbursement');
  await shot(p, 'income');
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => /Tips jar logged/.test(t.text));
  await p.waitForSelector('#oot-pay-new', { state: 'detached' });
  await p.waitForFunction(() => /\$530\.00/.test(document.getElementById('bt').innerText), null, { timeout: 15000 });
  assert.equal(flat(await p.innerText('#pay-balances .pb-owed')), '💵 3 bandmates to pay $45.00 ›');
  // The next Split gig pay is a gig form again (Which gig?, Venue).
  await p.click('#sc-pay button.ab'); await p.click('#oot-pay-kind .pay-new-split');
  await p.waitForSelector('#oot-pay-new #pgig', { state: 'visible' });
  assert.equal(flat(await p.innerText('#oot-pay-new .onb-brand')), 'Split gig pay');
  assert.equal(flat(await p.innerText('label[for="pv"]')), 'Venue');
  assert.equal(await p.locator('#pf .pay-income-note').count(), 0);
  await p.click('#oot-pay-new .ps-close');

  // PAY-REQ-DELETE (the bandleader, Dec 26: "there should always be a delete… a trash can"). Sam asks for a drum key;
  // on his phone the request has no delete (the rules let only owners and admins delete pay entries: CHECKLIST).
  await openPay(sp);
  await sp.click('#sc-pay button.ab');
  await sp.fill('#oot-pay-ask .rq-label', 'Drum key'); await sp.fill('#oot-pay-ask .rq-amt', '8');
  await sp.click('#oot-pay-ask .rq-go');
  await waitForToast(sp, (t) => /^Sent: Drum key \$8\.00\. Waiting for approval\.$/.test(t.text));
  await sp.locator('#pay-balances .pb-mine .pb-row', { hasText: 'Drum key' }).click();
  await sp.waitForSelector('#oot-pay-req .rq-state');
  assert.equal(await sp.locator('#oot-pay-req .rq-delete').count(), 0, 'a musician has no delete');
  await sp.click('#oot-pay-req .ps-close');
  // Pat opens his own Strings request: the round red trash sits beside ×; it asks first (Keep keeps it), then deletes.
  await openPay(p);
  await p.locator('#pay-balances .pb-requests .pb-row', { hasText: 'Strings' }).click();
  await p.waitForSelector('#oot-pay-req .rq-delete');
  assert.equal(await p.getAttribute('#oot-pay-req .rq-delete', 'aria-label'), 'Delete reimbursement request');
  // SHEET-ACTIONS (approved Dec 26): a centred equal pair (140 x 44), the solid primary on the left, Decline solid grey
  // (no red: red is only for delete); the extra choice a quiet link; the standard 40 px can centred at the bottom.
  assert.deepEqual((await p.locator('#oot-pay-req .ps-actions > button').allInnerTexts()).map(flat), ['Approve and pay', 'Decline…']);
  assert.deepEqual((await p.locator('#oot-pay-req .ps-links > button').allInnerTexts()).map(flat), ['Approve, add to the next gig pay']);
  assert.equal(await p.locator('#oot-pay-req .oot-trash-foot .rq-delete.oot-trash').count(), 1, 'the can in the foot');
  const geo = await p.evaluate(() => {
    const r = (q) => document.querySelector(q).getBoundingClientRect(), card = r('#oot-pay-req .oot-sheet-card'), t = r('#oot-pay-req .rq-delete'), pn = r('#oot-pay-req .rq-paynow'), dc = r('#oot-pay-req .rq-decline');
    const mid = (b) => b.left + b.width / 2, dcs = getComputedStyle(document.querySelector('#oot-pay-req .rq-decline'));
    return { centred: Math.abs(mid(t) - mid(card)) < 2, pairCentred: Math.abs((pn.left + dc.right) / 2 - mid(card)) < 2, last: t.top >= r('#oot-pay-req .ps-links').bottom,
      can: Math.round(t.width), w: [Math.round(pn.width), Math.round(dc.width)], h: Math.round(pn.height), gap: Math.round(dc.left - pn.right), primaryLeft: pn.left < dc.left, grey: dcs.backgroundColor };
  });
  assert.deepEqual(geo, { centred: true, pairCentred: true, last: true, can: 40, w: [140, 140], h: 44, gap: 10, primaryLeft: true, grey: 'rgb(79, 102, 136)' });
  const trash = await p.locator('#oot-pay-req .rq-delete').evaluate((el) => { const c = getComputedStyle(el), r = el.getBoundingClientRect(); return [c.borderTopColor, Math.round(r.width), Math.round(r.height), !!el.querySelector('svg path')]; });
  assert.deepEqual(trash, ['rgb(255, 71, 87)', 40, 40, true], 'the app’s standard red can (40 px, as the ×)');
  await shot(p, 'request');
  await p.click('#oot-pay-req .rq-delete');
  await p.waitForSelector('#app-confirm-ok', { state: 'visible' });
  assert.match(flat(await p.innerText('#app-confirm-card')), /^Delete this reimbursement request\? Pat Lowell \(you\) · Strings · \$12\.00\. This can’t be undone\./);
  assert.equal(flat(await p.innerText('#app-confirm-ok')), 'Delete');
  assert.equal(flat(await p.innerText('#app-confirm-cancel')), 'Keep it');
  await p.click('#app-confirm-cancel');
  assert.equal(await p.locator('#oot-pay-req').count(), 1, 'Keep keeps it');
  await p.click('#oot-pay-req .rq-delete');
  await p.click('#app-confirm-ok');
  await waitForToast(p, (t) => t.text === 'Reimbursement request deleted');
  await p.waitForSelector('#oot-pay-req', { state: 'detached' });
  await p.waitForFunction(() => !/Strings/.test(document.getElementById('pay-balances').innerText), null, { timeout: 10000 });
  // Drum key still waits for the leaders.
  assert.match(flat(await p.innerText('#pay-balances .pb-requests')), /Sam Ortiz · Drum key \$8\.00/);
});
