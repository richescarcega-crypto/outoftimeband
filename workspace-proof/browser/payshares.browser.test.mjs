// Browser stories PAYS1–PAYS2 (Rich, Dec 9): the Pay tab records, pays, calculates and reports equal and unequal pay,
// extra shares, reimbursements and paid-back requests, on the bandleader's phone and a bandmate's own phone.
//
// PAYS1 Pat (the bandleader) logs last Saturday's gig: $800 gross, a $60 bar tab; Sam (the drummer) brought the PA and
//   ran sound, so the band gives him 1.5 shares ("PA + sound"); Dee subs at a flat $150 off the top; Sam paid $40 gas
//   out of pocket, paid back to him apart from his pay. Pat marks Dee paid (cash) and gives Sam $200 cash. Sam, on his
//   own phone, sees his $235.71 pay, $40.00 paid back and "Band owes you $75.71". Pat settles up with Sam through
//   the Venmo link Sam saved under How to pay me ("Did the payment go through?" → Yes, mark paid (Venmo)). Sam's own
//   report and .csv and Pat's everyone report are right to the cent.
// PAYS3 (PAY-NOTICE-DIRECT, Dec 10) A new band: Sam asks to be paid back $18.50 for guitar strings. Pat taps the Home
//   notice and lands on Pay with that request's sheet open (no list in between) → Approve and pay now: with no
//   payment details from Sam, the sheet says no money moves here and that Sam hasn't added any. Sam saves Venmo; the
//   same tap now offers "Pay $18.50 with Venmo" (venmo.com, amount filled in). Pat approves (cash); Sam sees
//   "Approved · paid back".
// PAYS2 Sam asks to be paid back for a PA cable on his phone (with a receipt photo) → Waiting for approval. Pat sees
//   "Paid-back requests (1)" and it in Needs my attention → Approve, add to the next gig pay. Sam gets a notice. Pat logs
//   the next gig: the cable is on Sam's line as "+ $24.99 paid back" → Mark everyone paid. Sam sees "Paid back with …".
//   A second request is declined with a reason; Sam sees the reason. Reports keep it a reimbursement.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation link is handed from Pat's phone to the others by the test (a person would text it);
//   - Ana joins on a third phone only to be in the band, then that phone is closed;
//   - the gigs are added through Calendar a few days back (as the Help lesson does off camera);
//   - the receipt photo is a generated PNG given to the file picker (setInputFiles), as a phone's camera would;
//   - the Venmo link opens a page the test harness blocks (no network): the test reads the address it asked for;
//   - screenshots only (OOT_PAY_SHOTS=dir): light mode is switched with page.evaluate for the second picture;
//     PAYS3's 412-wide pictures (OOT_PAY_NOTICE_SHOTS=dir) hide passing toasts with an added style tag.
//     PAY-CONSISTENCY's Galaxy-size pictures (OOT_PAY_GALAXY_SHOTS=dir) resize the phone to 412 × 915 and back;
//   - colours, positions and what lies under a point are read (not changed) in the page: locator.evaluate and
//     page.evaluate with getComputedStyle / elementFromPoint (the sheets' gold titles and labels, the pinned title row);
// No page.evaluate drives the app, no seeding, no injected sign-in: every write is a tap or typing.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const BRAND = require('../../js/oot-brand.js');   // the product's name (PRODUCT-NAME): tests read it, never type it
const RXB = (src) => new RegExp(src.replace(/@BRAND@/g, BRAND.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Lantern Alley Band';
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SHOTS = process.env.OOT_PAY_SHOTS || '';
const GALAXY_SHOTS = process.env.OOT_PAY_GALAXY_SHOTS || '';   // PAY-CONSISTENCY pictures, Galaxy-size (412 × 915)
const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const key = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const S = {};   // what PAYS1 leaves for PAYS2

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

async function shot(page, name, dir = SHOTS) {
  if (!dir) return;
  fs.mkdirSync(dir, { recursive: true });
  await page.addStyleTag({ content: '#app-toast{visibility:hidden!important}' });   // screenshot only: a passing toast hides the sheet
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(dir, name + '-dark.png') });
  await page.evaluate(() => document.body.classList.add('light'));   // screenshot only
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(dir, name + '-light.png') });
  await page.evaluate(() => { document.body.classList.remove('light'); document.querySelectorAll('style').forEach((x) => { if (x.textContent.startsWith('#app-toast{visibility:hidden')) x.remove(); }); });
}
/** Screenshots only: the same two pictures at a Galaxy's size (412 × 915), then back to the test's phone. */
async function galaxyShot(page, name) {
  if (!GALAXY_SHOTS) return;
  await page.setViewportSize({ width: 412, height: 915 });
  await page.waitForTimeout(200);
  await shot(page, 'after-' + name, GALAXY_SHOTS);
  await page.setViewportSize(PHONE.viewport);
}
/** Pay ⋮ → one of its jobs (Pay report, How to pay me, Record reimbursement), as a musician taps it. */
async function payMenu(page, label) {
  await page.click('#pay-menu-btn');
  await page.locator('#pay-action-sheet .songs-sheet-btn', { hasText: label }).first().click();
}
/** A table's cells as written (the column heads are drawn in capitals by CSS, which innerText would report). */
const tableText = (page, sel) => page.$eval(sel, (t) => [...t.querySelectorAll('th, td')].map((c) => c.textContent.replace(/\s+/g, ' ').trim()).join(' '));
/** Waits until an element's text matches; on timeout the assertion shows what the phone showed. */
async function waitText(page, sel, re, ms = 15000) {
  const end = Date.now() + ms; let t = '';
  while (Date.now() < end) { t = flat(await page.locator(sel).first().innerText().catch(() => '')); if (re.test(t)) return t; await page.waitForTimeout(200); }
  assert.match(t, re);
}
async function scrollTo(page, sel) { await page.locator(sel).first().scrollIntoViewIfNeeded(); }
const months = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
// Dec 11 (Rich: "three tidy pills"): the Pay log is a pill; its list opens as a sheet (#pl moves into #oot-pay-log).
async function openLog(page) { if (!(await page.locator('#oot-pay-log').count())) { await page.click('#pay-balances .pb-log-open'); await page.waitForSelector('#oot-pay-log #pl'); } }
async function closeLog(page) { if (await page.locator('#oot-pay-log').count()) { await page.click('#oot-pay-log .ps-close'); await page.waitForSelector('#oot-pay-log', { state: 'detached' }); } }
async function openPay(page) {
  await J.openTab(page, 'pay', '#sc-pay button.ab');
  if (await page.isVisible('#oot-pay-split .ps-close')) await page.click('#oot-pay-split .ps-close');
  await closeLog(page);
}
const row = (page, text) => page.locator('#oot-pay-log #pl .pay-log-row', { hasText: text });
const splitLine = (page, name) => page.locator('#oot-pay-split .ps-row', { hasText: name });
async function download(page, click) {
  const [dl] = await Promise.all([page.waitForEvent('download'), click()]);
  return { name: dl.suggestedFilename(), text: fs.readFileSync(await dl.path(), 'utf8') };
}

/** A real photo file (a 600×800 striped "receipt" PNG), as a phone's camera roll would hand the file picker. */
function receiptPng() {
  const w = 600, h = 800, raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3, v = (y % 40 < 6 && x > 60 && x < 540) ? 60 : 245 - (x % 7); raw[o] = v; raw[o + 1] = v; raw[o + 2] = v - 5; }
  }
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td) >>> 0); return Buffer.concat([len, td, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

test('PAYS1 Pat logs a gig with 1.5 shares for the PA, a flat-fee sub and Sam\'s gas; marks people paid; Sam sees his pay, paid back and balance; settle up by Venmo; reports to the cent', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('PAYS-pat', [], null, PHONE), p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const sam = await J.phone('PAYS-sam', [], null, PHONE), sp = sam.page;
  await J.join(sam, await J.inviteLink(p), 'Sam Okafor', 'sam@example.test', BAND);
  const ana = await J.phone('PAYS-ana', [], null, PHONE);
  await J.join(ana, await J.inviteLink(p), 'Ana Cruz', 'ana@example.test', BAND);
  await ana.ctx.close();
  const gd = new Date(Date.now() - 3 * 864e5);
  await J.addGig(p, { months: months(gd), day: gd.getDate(), name: 'Saturday at the Pier', venue: 'Pier Street Hall', settime: '8:00 PM' });
  await J.closeOverlays(p);

  // Sam saves how to pay him (Pay → How to pay me): only he and the leaders can see it.
  await openPay(sp);
  // Dec 10 (Rich, third look): one + New pay entry button under the totals; tapping it drops down Split gig pay and
  // Request reimbursement. No nudge line (How to pay me is in Pay ⋮). An empty Pay log says so.
  assert.equal(flat(await sp.innerText('#sc-pay button.ab')), '+ New pay entry ▾');
  assert.equal(await sp.locator('#pay-actions button:visible').count(), 1);
  assert.equal(await sp.locator('#pay-nudge, .pm-nudge').count(), 0);
  assert.equal(flat(await sp.innerText('#pay-balances .pb-log')), 'Pay log · nothing logged yet ›');
  await openLog(sp);
  assert.equal(flat(await sp.innerText('#oot-pay-log #pl')), 'No activity to report yet.');
  await closeLog(sp);
  await sp.click('#sc-pay button.ab');
  assert.deepEqual((await sp.locator('#pay-more button b').allInnerTexts()).map(flat), ['Split gig pay', 'Request reimbursement']);
  await sp.click('#sc-pay button.ab');   // tap again: it closes
  await sp.waitForSelector('#pay-more', { state: 'hidden' });
  // Dec 10 (second look): no collapsed Gig history section under the pay log; past gigs are in Pay ⋮.
  assert.equal(await sp.locator('#sc-pay #gig-history-list').count(), 0);
  await payMenu(sp, 'How to pay me');
  await sp.waitForSelector('#oot-pay-handles .hp-venmo');
  assert.match(flat(await sp.innerText('#oot-pay-handles')), /Only you and the band’s owners and admins can see this\./);
  await sp.fill('#oot-pay-handles .hp-venmo', '@sam-drums-fictional');
  await sp.fill('#oot-pay-handles .hp-zelle', '555-0142');
  await sp.click('#oot-pay-handles .hp-prefer button[data-m="venmo"]');
  // The chosen method reads as chosen (appfix-g): the sheets' filled chip plus a check mark; the others have none.
  // (SHORTCUT: the check mark is drawn by CSS, read with getComputedStyle.)
  const ticks = (pg, sel) => pg.$$eval(sel + ' button', (bs) => bs.map((b) => b.getAttribute('data-m') + ':' + (getComputedStyle(b, '::before').content.includes('✓') ? '✓' : '')));
  assert.deepEqual((await ticks(sp, '#oot-pay-handles .hp-prefer')).filter((x) => x.endsWith('✓')), ['venmo:✓']);
  await shot(sp, 'pay-how-to-pay-me');
  await sp.click('#oot-pay-handles .hp-save');
  await waitForToast(sp, (t) => /Saved: how to pay you/.test(t.text));

  // ── Pat logs the gig. ──
  await openPay(p);
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');   // + New pay entry → Split gig pay
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  assert.equal(await p.inputValue('#pv'), 'Pier Street Hall', 'the form picked the gig');
  // Visible labels on the amount fields (not only "600" placeholders).
  assert.deepEqual(await p.$$eval('#pf label.pay-field-label', (l) => l.map((x) => x.textContent)), ['Venue', 'Gross pay ($)', 'Expenses taken off the top ($)']);
  await p.fill('#pg', '800');
  await p.fill('#pe', '60');
  // PAY-CONSISTENCY (Dec 11): Split gig pay is the standard sheet (.oot-action-backdrop > .oot-action-sheet), like
  // Request reimbursement and a payout's details: gold title top left, round × top right, no ✦ and no spaced-out heading.
  const form = p.locator('.oot-action-backdrop#oot-pay-new > .oot-action-sheet');
  assert.equal(await form.locator('#pf').count(), 1, 'the form is inside the sheet');
  assert.equal(flat(await form.locator('.onb-brand').innerText()), 'Split gig pay');
  assert.doesNotMatch(await form.innerText(), /✦/);
  const fBox = await form.boundingBox(), fTitle = await form.locator('.onb-brand').boundingBox(), fx = await form.locator('.ps-close').boundingBox();
  assert.ok(fTitle.x - fBox.x < 40 && fTitle.y - fBox.y < 40, 'title top left: ' + JSON.stringify([fBox, fTitle]));
  assert.ok(fBox.x + fBox.width - (fx.x + fx.width) < 30 && fx.y - fBox.y < 30 && Math.abs(fx.width - fx.height) < 2, 'round × top right: ' + JSON.stringify([fBox, fx]));
  // Gold field labels in sentence case, the colour of the sheet's title (read only).
  const ink = (loc) => loc.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).textTransform]);
  assert.deepEqual(await ink(form.locator('.onb-brand')), ['rgb(245, 197, 24)', 'none']);
  for (const l of ['label[for="pgig"]', 'label[for="pg"]']) assert.deepEqual(await ink(form.locator(l)), ['rgb(245, 197, 24)', 'none'], l);
  await p.locator('#pe').blur();
  await galaxyShot(p, 'split-gig-pay');
  // The one-tap default: an equal split, said in one line.
  assert.equal(flat(await p.innerText('#pay-split [data-split-line]')), 'Split equally · 3 players');
  assert.equal(flat(await p.innerText('#pay-split [data-split-sub]')), '$246.66 each (leftover cents to the first listed)');
  await scrollTo(p, '#pay-split .psx-change');
  await shot(p, 'pay-log-default');
  await p.click('#pay-split .psx-change');
  // The body scrolls inside the sheet; the title row and its × stay at the top (Change opens who played, so the form is longer than the phone; wheel over it, as a thumb would).
  await p.hover('#pf label.pay-field-label >> nth=2'); for (let i = 0; i < 8; i++) { await p.mouse.wheel(0, 400); await p.waitForTimeout(60); }
  await p.waitForTimeout(400);
  const stuck = await p.evaluate(() => {
    const card = document.querySelector('#oot-pay-new .oot-action-sheet'), x = card.querySelector('.ps-close'), c = card.getBoundingClientRect(), r = x.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { scrolled: card.scrollTop, cardTop: c.top, xTop: r.top, xOnTop: !!hit && (hit === x || x.contains(hit)) };
  });
  assert.ok(stuck.scrolled > 100, 'the form scrolled inside the sheet: ' + JSON.stringify(stuck));
  assert.ok(stuck.xTop - stuck.cardTop < 40 && stuck.xOnTop, 'the title row and × stay at the top: ' + JSON.stringify(stuck));
  await shot(p, 'pay-form-scrolled');
  const samRow = p.locator('#pay-split .psx-p', { hasText: 'Sam Okafor' });
  // + and − step a quarter share, the same as typing (PAY-FIX: they used to step a half and snap 1.25 to 1).
  await samRow.locator('.psx-plus').click();
  assert.equal(await samRow.locator('.psx-shares').inputValue(), '1.25');
  await samRow.locator('.psx-plus').click();
  assert.equal(await samRow.locator('.psx-shares').inputValue(), '1.5');
  // Dec 10 (Rich: "I don't see in the details why Rich's pay is greater"): an uneven share asks why. Save stops until
  // a reason is picked for a bandmate; the list has the usual ones, and Other… takes typed words.
  const why = samRow.locator('.psx-why');
  assert.deepEqual((await why.locator('option').allInnerTexts()).map((t) => t.trim()),
    ['Why? (pick one)', 'Ran sound', 'Brought the PA / gear', 'Sound and gear', 'Hauled gear / drove', 'Booked the gig', 'Bandleader', 'Played part of the night', 'Agreed flat rate', 'Other…']);
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => /Pick why Sam gets 1\.5 shares/.test(t.text));
  assert.equal(await p.locator('#pay-split .psx-why.psx-need').count(), 1, 'the reason menu is highlighted');
  await samRow.locator('.psx-why').selectOption('__other');
  await samRow.locator('.psx-note').fill('PA + sound');
  await p.click('#pay-split .psx-addsub');
  await p.click('#pay-split .psx-subnew');   // SUB-PICK: a sub never paid before is added by name
  const subRow = p.locator('#pay-split .psx-p').last();
  await subRow.locator('.psx-subname').fill('Dee Lane');
  await subRow.locator('.psx-flat').fill('150');
  await p.click('#pay-split .psx-addcost');
  const cost = p.locator('#pay-split .psx-cost').last();
  await cost.locator('.psx-paidby').selectOption({ label: 'Sam Okafor' });
  await cost.locator('.psx-clabel').fill('Gas for the PA run');
  await cost.locator('.psx-camt').fill('40');
  await cost.locator('.psx-camt').blur();
  assert.equal(flat(await p.innerText('#pay-split [data-split-sum]')),
    'Gross $800.00 − Expenses $60.00 − Paid back $40.00 − Flat amounts $150.00 To split · 3.5 shares $550.00 A share $157.14');
  assert.equal(flat(await samRow.locator('.psx-amt').innerText()), '$235.71');
  await scrollTo(p, '#pay-split .psx-p');
  await shot(p, 'pay-log-shares');
  await scrollTo(p, '#pay-split [data-split-sum]');
  await shot(p, 'pay-log-sum');
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => /Pier Street Hall logged/.test(t.text));
  await p.waitForSelector('#oot-pay-new', { state: 'detached' });   // Add closes the sheet
  assert.equal(await p.locator('#pf').isVisible(), false);
  await openLog(p);
  await row(p, 'Pier Street Hall').waitFor();
  assert.equal(flat(await p.innerText('#bt')), '$700.00', 'band total as r968 counts it: $800 gross − $100 expenses (the $60 off the top and Sam’s $40 gas); Dee’s $150 is pay to a player');
  // Saved as logged: who played and each person's amount, frozen on the payout.
  const stored = Object.values(await listDocs(testEnv, 'bands/' + Object.keys(await listDocs(testEnv, 'bands'))[0] + '/pay'))[0];
  assert.equal(stored.exp, 100);
  assert.deepEqual(stored.lineup.map((x) => [x.name, x.shares ?? 'flat', x.flat ?? null, x.cents, x.note ?? '']),
    [['Pat Rivera', 1, null, 15715, ''], ['Sam Okafor', 1.5, null, 23571, 'PA + sound'], ['Ana Cruz', 1, null, 15714, ''], ['Dee Lane', 'flat', 15000, 15000, '']]);
  assert.deepEqual(stored.costs.map((c) => [c.label, c.cents, c.paidByName || '']), [['Expenses', 6000, ''], ['Gas for the PA run', 4000, 'Sam Okafor']]);
  S.bandId = Object.keys(await listDocs(testEnv, 'bands'))[0];

  // The payout sheet: each line, paid back, owed; Pat marks Dee paid (cash) and gives Sam $200 cash.
  await row(p, 'Pier Street Hall').click();
  await p.waitForSelector('#oot-pay-split .ps-basis[data-basis="lineup"]');
  // Pay take-12 review: the expenses off the top read "Expenses: $60.00" (not "Expenses: Expenses $60.00"); a bandmate's
  // own cost keeps its label.
  assert.equal(flat(await p.innerText('#oot-pay-split .ps-costs')), 'Expenses: $60.00 · Gas for the PA run $40.00 (Sam Okafor, paid back)');
  assert.match(flat(await p.innerText('#oot-pay-split .ps-basis')), /^Split by shares: 3\.5 shares at \$157\.14 a share, after \$150\.00 in flat amounts off the top\./);
  assert.match(flat(await splitLine(p, 'Sam Okafor').innerText()), /^Sam Okafor 1\.5 shares Why: PA \+ sound \+ \$40\.00 paid back \(Gas for the PA run\) \$235\.71 Owed \$275\.71 Mark paid$/);
  assert.match(flat(await splitLine(p, 'Dee Lane').innerText()), /^Dee Lane \(sub\) Flat \$150\.00 \$150\.00 Owed \$150\.00 Mark paid$/);
  await shot(p, 'pay-payout-sheet');
  await splitLine(p, 'Dee Lane').locator('.ps-mark').click();
  await p.waitForSelector('#oot-pay-mark .pm-go');
  await shot(p, 'pay-mark-paid');
  await p.click('#oot-pay-mark .pm-go');   // cash (the default with no handle)
  await waitForToast(p, (t) => /Paid: Dee Lane \$150\.00 · Cash/.test(t.text));
  await p.waitForFunction(() => /Paid · Cash/.test((document.querySelector('#oot-pay-split') || {}).innerText || ''), null, { timeout: 10000 });
  await splitLine(p, 'Sam Okafor').locator('.ps-mark').click();
  await p.waitForSelector('#oot-pay-mark .pm-link');
  // Sam saved Venmo: Pay with a tap is offered, and Venmo is the chosen way.
  assert.deepEqual(await p.$$eval('#oot-pay-mark .pm-link', (b) => b.map((x) => x.textContent)), ['Pay $275.71 with Venmo']);
  assert.match(flat(await p.innerText('#oot-pay-mark .pm-zelle')), /Zelle: 555-0142 Copy/);
  assert.match(flat(await p.innerText('#oot-pay-mark .pm-never')), /never moves money and can’t see whether it went through/);
  assert.equal(await p.getAttribute('#oot-pay-mark .pm-how button[data-m="venmo"]', 'aria-pressed'), 'true');
  await shot(p, 'pay-mark-paid-links');
  await p.fill('#oot-pay-mark .pm-amt', '200');
  await p.click('#oot-pay-mark .pm-how button[data-m="cash"]');
  assert.deepEqual((await ticks(p, '#oot-pay-mark .pm-how')).filter((x) => x.endsWith('✓')), ['cash:✓'], 'Settle up → How: only the chosen method is checked');
  await p.click('#oot-pay-mark .pm-go');
  await waitForToast(p, (t) => /Paid: Sam Okafor \$200\.00 · Cash/.test(t.text));
  await p.waitForFunction(() => /\$75\.71 still owed/.test((document.querySelector('#oot-pay-split') || {}).innerText || ''), null, { timeout: 10000 });
  await p.click('#oot-pay-split .ps-close');

  // ── Sam, on his own phone. ──
  await openPay(sp);
  await openLog(sp);
  await row(sp, 'Pier Street Hall').waitFor();
  // PAY-PRIVATE (Rich, Dec 24: "Members should only see their own pay"): Sam's row is his pay, never the gig's net.
  assert.match(flat(await row(sp, 'Pier Street Hall').innerText()), /Owed \$75\.71 \$235\.71 Your pay$/);
  assert.doesNotMatch(flat(await sp.innerText('#oot-pay-log')), /\$700\.00|\$800\.00|Dee Lane|Ana Cruz|Pat Rivera/, 'no net, gross or bandmates\' pay');
  assert.equal(flat(await sp.innerText('#mc2')), '$235.71');
  // PAY-MUSICIAN-SAME-NUMBER (audit Dec 25): one card, Your cut; the band total card is never on his phone.
  assert.equal(await sp.locator('#sc-pay .fs .fc:first-child').isVisible(), false, 'no second card repeating his figure, and never the band total');
  assert.equal(flat(await sp.innerText('#cs')), gd.getFullYear() === new Date().getFullYear() ? 'all gigs' : '$0.00 in ' + new Date().getFullYear());
  assert.match(flat(await sp.innerText('#pay-balances .pb-mybal')), /^Your balance · Band owes you \$75\.71 ›$/);   // Dec 11: the title inside the pill
  await shot(sp, 'pay-tab-member');
  await row(sp, 'Pier Street Hall').click();
  await sp.waitForSelector('#oot-pay-split .ps-row');
  assert.match(flat(await splitLine(sp, 'Sam Okafor').innerText()), /^Sam Okafor \(you\) 1\.5 shares Why: PA \+ sound \+ \$40\.00 paid back \(Gas for the PA run\) \$235\.71 \$75\.71 still owed$/);
  assert.equal(await sp.locator('#oot-pay-split .ps-mark, #oot-pay-split .ps-remove, #oot-pay-split .ps-markall').count(), 0, 'musicians don\'t mark paid or remove');
  // PAY-PRIVATE: his own line only: no gross, no expenses, no bandmate's or sub's amount.
  assert.equal(await sp.locator('#oot-pay-split .ps-row').count(), 1, 'only Sam\'s own line');
  assert.doesNotMatch(flat(await sp.innerText('#oot-pay-split')), /Gross|expenses|Bar tab|\$700\.00|\$800\.00|\$60\.00|Dee Lane|Ana Cruz|Pat Rivera|\$150\.00|\$157\.1/);
  assert.match(flat(await sp.innerText('#oot-pay-split .ps-basis')), /^Your own pay on this gig\. Only the band’s owners and admins see the whole payout\.$/);
  await sp.click('#oot-pay-split .ps-close');
  await closeLog(sp);
  await sp.click('#pay-balances .pb-mybal .pb-row');
  await sp.waitForSelector('#oot-pay-person .ps-big');
  assert.equal(flat(await sp.innerText('#oot-pay-person .ps-big')), 'Band owes you $75.71');
  assert.match(flat(await sp.innerText('#oot-pay-person')), /Pay \$235\.71 · paid back \$40\.00 · paid \$200\.00\./);
  assert.match(flat(await sp.innerText('#oot-pay-person')), /Pier Street Hall .*· 1\.5 shares Why: PA \+ sound/, 'his own history says why');
  assert.equal(await sp.locator('#oot-pay-person .pp-settle').count(), 0);
  await shot(sp, 'pay-person-member');
  await sp.click('#oot-pay-person .ps-close');

  // ── Pat settles up with Sam by Venmo, and marks his own share (kept from the cash). ──
  await openPay(p);
  // Dec 10 (the bandleader: "it dominates that screen"): Who's owed is one row, how many and how much. Dec 11
  // (PAY-CONSISTENCY): its heading sits above its card, as "Pay log" does, and a tap opens a sheet, never a list on the page.
  // Dec 11 (Rich: "three tidy pills, not headings plus lists"): the gold title sits inside each pill, no headings above.
  assert.match(flat(await p.innerText('#pay-balances .pb-owed')), /^Who’s owed · 3 people \$390\.00 ›$/);
  assert.match(flat(await p.innerText('#pay-balances .pb-log')), /^Pay log · 1 entry · last [A-Z][a-z]{2} \d{1,2} ›$/);
  assert.equal(await p.locator('#pay-balances .pb-row[data-person]').count(), 0, 'no list on the page');
  assert.equal(await p.locator('#sc-pay .sh.pay-sec-head:visible').count(), 0, 'no section headings');
  // Even spacing: the gold button, Who's owed and Pay log sit close together.
  const gap = await p.evaluate(() => {
    const b = (s) => document.querySelector(s).getBoundingClientRect();
    const btn = b('#sc-pay #pay-actions button.ab'), owedPill = b('#pay-balances .pb-owed'), logPill = b('#pay-balances .pb-log');
    return [Math.round(owedPill.top - btn.bottom), Math.round(logPill.top - owedPill.bottom)];
  });
  assert.ok(gap.every((g) => g >= 8 && g <= 24), 'pills close together: ' + JSON.stringify(gap));
  const cardLook = (sel) => p.locator(sel).first().evaluate((el) => { const c = getComputedStyle(el); return [c.backgroundColor, c.borderRadius, c.borderTopColor]; });
  assert.deepEqual(await cardLook('#pay-balances .pb-owed'), await cardLook('#pay-balances .pb-log'), 'Who’s owed and Pay log are one card');
  await shot(p, 'pay-tab-leader');
  await galaxyShot(p, 'pay-collapsed');
  await p.click('#sc-pay button.ab');
  await p.waitForSelector('#pay-more .pay-new-split', { state: 'visible' });
  await galaxyShot(p, 'new-pay-entry-open');
  await p.click('#sc-pay button.ab');
  await p.waitForSelector('#pay-more', { state: 'hidden' });
  // The page's order on the bandleader's phone: totals, gold + Log gig pay, Request reimbursement, Who's owed, payouts.
  const order = await p.$$eval('#sc-pay .fs, #sc-pay button.ab, #pay-more, #pay-balances, #pl', (els) => els.map((e) => e.id || e.className.split(' ')[0]));
  assert.deepEqual(order, ['fs', 'ab', 'pay-more', 'pay-balances', 'pl']);
  const ab = await p.locator('#sc-pay button.ab').boundingBox();
  assert.ok(ab.height >= 50 && ab.width > 300, 'one full-width + New pay entry: ' + JSON.stringify(ab));
  // An owner can record one for a bandmate from Request reimbursement (no approval), or from Pay ⋮.
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pm-ask-btn');   // + New pay entry → Request reimbursement
  const ask = p.locator('.oot-action-backdrop#oot-pay-ask > .oot-action-sheet');
  await ask.waitFor();
  assert.deepEqual(await ask.locator('.onb-label').first().evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).textTransform]), ['rgb(245, 197, 24)', 'none'], 'gold sentence-case labels');
  await galaxyShot(p, 'request-reimbursement');
  await p.click('#oot-pay-ask .rq-for [data-for="mate"]');
  await p.waitForSelector('#oot-pay-adjust .aj-who');
  assert.match(flat(await p.innerText('#oot-pay-adjust')), /Record reimbursement[\s\S]*No approval needed\./);
  await p.click('#oot-pay-adjust .ps-close');
  await p.waitForSelector('#oot-pay-adjust', { state: 'detached' });
  // Who's owed opens as the standard sheet every ⋮ menu uses (.oot-action-backdrop > .oot-action-sheet): gold title top
  // left, round × top right, the total, one row per person with their amount and ›.
  await p.click('#pay-balances .pb-toggle');
  const owed = p.locator('.oot-action-backdrop#oot-pay-owed > .oot-action-sheet');
  await owed.waitFor();
  assert.equal(flat(await owed.locator('.onb-brand').innerText()), 'Who’s owed');
  assert.equal(flat(await owed.locator('[data-owed-total]').innerText()), '$390.00');
  assert.deepEqual((await owed.locator('.po-row').allInnerTexts()).map(flat), ['Pat Rivera (you) $157.15 ›', 'Sam Okafor $75.71 ›', 'Ana Cruz $157.14 ›']);
  const [sBox, tBox, oxBox] = [await owed.boundingBox(), await owed.locator('.onb-brand').boundingBox(), await owed.locator('.ps-close').boundingBox()];
  assert.ok(tBox.x - sBox.x < 40 && tBox.y - sBox.y < 40, 'title top left: ' + JSON.stringify([sBox, tBox]));
  assert.ok(sBox.x + sBox.width - (oxBox.x + oxBox.width) < 30 && oxBox.y - sBox.y < 30 && Math.abs(oxBox.width - oxBox.height) < 2, 'round × top right: ' + JSON.stringify([sBox, oxBox]));
  // Read only (no write): the title is the sheet title colour, the same as Pay ⋮'s.
  const titleInk = () => owed.locator('.onb-brand').evaluate((el) => getComputedStyle(el).color);
  assert.equal(await titleInk(), 'rgb(245, 197, 24)', 'gold title in dark');
  await shot(p, 'pay-owed-sheet');
  await galaxyShot(p, 'whos-owed');
  // × closes it; so does a tap on the dimmed page around it.
  await owed.locator('.ps-close').click();
  await p.waitForSelector('#oot-pay-owed', { state: 'detached' });
  await p.click('#pay-balances .pb-toggle');
  await owed.waitFor();
  await p.mouse.click(8, 8);
  await p.waitForSelector('#oot-pay-owed', { state: 'detached' });
  await p.click('#pay-balances .pb-toggle');
  await owed.locator('.po-row', { hasText: 'Sam Okafor' }).click();
  await p.waitForSelector('#oot-pay-owed', { state: 'detached' });
  await p.waitForSelector('#oot-pay-person .pp-settle');
  assert.equal(flat(await p.innerText('#oot-pay-person .pp-settle')), 'Settle up $75.71');
  await shot(p, 'pay-person-leader');
  await p.click('#oot-pay-person .pp-settle');
  await p.waitForSelector('#oot-pay-mark .pm-link');
  const venmo = p.context().waitForEvent('request', (r) => /venmo\.com/.test(r.url()));
  await p.click('#oot-pay-mark .pm-link');
  assert.equal((await venmo).url(), 'https://venmo.com/sam-drums-fictional?txn=pay&amount=75.71&note=Settle%20up%20%C2%B7%20' + encodeURIComponent(BAND));
  await p.bringToFront();
  await p.waitForSelector('#oot-pay-mark .pm-ask:not([hidden])');
  assert.match(flat(await p.innerText('#oot-pay-mark .pm-ask')), RXB('^Did the payment go through\\? You opened Venmo to pay Sam Okafor \\$75\\.71\\. @BRAND@ can’t see whether it went through: check Venmo, then answer here\\. Yes, mark paid \\(Venmo\\) Not yet$'));
  await shot(p, 'pay-did-it-go-through');
  await p.click('#oot-pay-mark .pm-yes');
  await waitForToast(p, (t) => /Paid: Sam Okafor \$75\.71 · Venmo/.test(t.text));
  await p.waitForFunction(() => /Sam Okafor is all square/.test((document.querySelector('#oot-pay-person') || {}).innerText || ''), null, { timeout: 10000 });
  await p.click('#oot-pay-person .ps-close');
  // Closing a person opened from Who's owed goes back to Who's owed, up to date: Sam is off it.
  await owed.waitFor();
  assert.equal(flat(await owed.locator('[data-owed-total]').innerText()), '$314.29');
  assert.deepEqual((await owed.locator('.po-row').allInnerTexts()).map(flat), ['Pat Rivera (you) $157.15 ›', 'Ana Cruz $157.14 ›']);
  await owed.locator('.ps-close').click();
  await p.waitForSelector('#oot-pay-owed', { state: 'detached' });
  await openLog(p);
  await row(p, 'Pier Street Hall').click();
  await p.locator('.oot-action-backdrop#oot-pay-split > .oot-action-sheet').waitFor();
  await galaxyShot(p, 'payout-details');
  await splitLine(p, 'Pat Rivera').locator('.ps-mark').click();
  await p.click('#oot-pay-mark .pm-go');
  await waitForToast(p, (t) => /Paid: Pat Rivera \$157\.15 · Cash/.test(t.text));
  await p.click('#oot-pay-split .ps-close');
  await closeLog(p);
  assert.match(flat(await p.innerText('#pay-balances .pb-owed')), /^Who’s owed · 1 person \$157\.14 ›$/);

  // ── Sam: all square; his report and .csv. ──
  // Dec 10 (Rich): no "all square" card on Pay; once Sam is paid his balance card goes and the gig row says so.
  await sp.waitForFunction(() => !/Band owes you|all square/.test(document.getElementById('pay-balances').innerText), null, { timeout: 15000 });
  await openLog(sp);
  assert.match(flat(await row(sp, 'Pier Street Hall').innerText()), /You’re paid/);
  await closeLog(sp);
  await payMenu(sp, 'My pay report');
  await sp.waitForSelector('#oot-pay-report .pr-table');
  const yr = gd.getFullYear(), mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][gd.getMonth()];
  assert.equal(await sp.locator('#oot-pay-report .pr-who').count(), 0, 'a musician sees only their own report');
  assert.equal(await tableText(sp, '#oot-pay-report .pr-table'), `Month Pay Paid back Paid ${mon} $235.71 $40.00 $275.71 ${yr} $235.71 $40.00 $275.71`);
  await shot(sp, 'pay-report-member');
  const csv = await download(sp, () => sp.click('#oot-pay-report .pr-csv'));
  assert.equal(csv.name, 'Lantern-Alley-Band-Pay-' + yr + '-Sam-Okafor.csv');
  const g = key(gd);
  const lines = csv.text.replace(/^﻿/, '').split('\r\n');
  assert.deepEqual(lines.slice(0, 3), ['Date,Person,Type,Gig or note,Shares,Amount,How paid',
    `${g},Sam Okafor,Pay,Pier Street Hall (PA + sound),1.5 shares,235.71,`, `${g},Sam Okafor,Reimbursement,Gas for the PA run · Pier Street Hall,,40.00,`]);
  assert.ok(lines.includes(`Totals ${yr},Person,Pay,Reimbursements,Paid,Balance now (band owes)`));
  assert.ok(lines.includes(',Sam Okafor,235.71,40.00,275.71,0.00'));
  assert.equal(lines.filter((l) => /,Sam Okafor,Payment,/.test(l)).map((l) => l.split(',').slice(5).join(',')).sort().join(' | '), '200.00,Cash | 75.71,Venmo');
  await sp.click('#oot-pay-report .ps-close');

  // ── Pat's report: everyone, exact to the cent (the pay adds up to the net). ──
  await payMenu(p, 'Pay report');
  await p.waitForSelector('#oot-pay-report .pr-table');
  assert.equal(await tableText(p, '#oot-pay-report .pr-table'),
    'Person Pay Paid back Paid Pat Rivera $157.15 $0.00 $157.15 Sam Okafor $235.71 $40.00 $275.71 Ana Cruz $157.14 $0.00 $0.00 Dee Lane (sub) $150.00 $0.00 $150.00 Everyone $700.00 $40.00 $582.86');
  await shot(p, 'pay-report-leader');
  const all = await download(p, () => p.click('#oot-pay-report .pr-csv'));
  assert.ok(all.text.includes(',Everyone,700.00,40.00,582.86,'));
  assert.ok(all.text.includes(',Ana Cruz,157.14,0.00,0.00,157.14'));
  assert.ok(all.text.includes(`${g},Dee Lane (sub),Pay,Pier Street Hall,Flat $150.00,150.00,`));
  await p.click('#oot-pay-report .ps-close');
  assert.deepEqual(pageErrors.filter((e) => /oot-pay|OOT_PAY/.test(e)), []);
  Object.assign(S, { pat, sam });
});

test('PAYS2 Sam asks to be paid back for a PA cable (receipt photo); Pat approves it into the next gig pay and pays; Sam sees it paid; a second request is declined with a reason', { timeout: 420000 }, async () => {
  assert.ok(S.pat && S.sam, 'PAYS1 must run first (same band)');
  const p = S.pat.page, sp = S.sam.page;
  // ── Sam asks, on his own phone. ──
  await openPay(sp);
  await sp.click('#sc-pay button.ab'); await sp.click('#pay-more .pm-ask-btn');   // + New pay entry → Request reimbursement
  await sp.waitForSelector('#oot-pay-ask .rq-label');
  await sp.fill('#oot-pay-ask .rq-label', 'PA cable');
  await sp.fill('#oot-pay-ask .rq-amt', '24.99');
  await sp.fill('#oot-pay-ask .rq-note', 'Replaced the one that died at the Pier');
  // Two ways to add the receipt (Rich, Dec 10): the camera or the gallery. A test browser has no camera, so the picked
  // file is handed in with setInputFiles (a shortcut a customer can't take); what's proven is that the camera button
  // asks the phone for the back camera and that either button fills the same preview.
  assert.equal(flat(await sp.innerText('#oot-pay-ask .rq-photo-cam-pick')), '📷 Camera');
  assert.equal(flat(await sp.innerText('#oot-pay-ask .rq-photo-gal-pick')), '🖼 Gallery');
  assert.equal(await sp.getAttribute('#oot-pay-ask .rq-photo-cam', 'capture'), 'environment', 'the camera button opens the back camera');
  assert.equal(await sp.getAttribute('#oot-pay-ask .rq-photo', 'capture'), null, 'the gallery button opens the photos');
  await sp.setInputFiles('#oot-pay-ask .rq-photo-cam', { name: 'camera.png', mimeType: 'image/png', buffer: receiptPng() });
  await sp.waitForSelector('#oot-pay-ask .rq-photo-preview:not([hidden])');
  await shot(sp, 'pay-ask-receipt-camera-or-gallery');
  await sp.click('#oot-pay-ask .rq-photo-drop');
  await sp.waitForSelector('#oot-pay-ask .rq-photo-preview[hidden]', { state: 'attached' });
  await sp.setInputFiles('#oot-pay-ask .rq-photo', { name: 'receipt.png', mimeType: 'image/png', buffer: receiptPng() });
  await sp.waitForSelector('#oot-pay-ask .rq-photo-preview:not([hidden])');
  await shot(sp, 'pay-ask-paid-back');
  await sp.click('#oot-pay-ask .rq-go');
  await waitForToast(sp, (t) => /Sent: PA cable \$24\.99\. Waiting for approval\./.test(t.text));
  await sp.waitForSelector('#pay-balances .pb-mine');
  assert.match(flat(await sp.innerText('#pay-balances .pb-mine')), /^PA cable · \$24\.99 Waiting for approval ›/i);
  const reqDoc = Object.values(await listDocs(testEnv, `bands/${S.bandId}/pay`)).find((d) => d.kind === 'request');
  assert.match(reqDoc.photo, /^data:image\/jpeg;base64,/);
  assert.ok(reqDoc.photo.length < 200000);
  // A second one, to be declined.
  await sp.click('#sc-pay button.ab'); await sp.click('#pay-more .pm-ask-btn');   // + New pay entry → Request reimbursement
  await sp.fill('#oot-pay-ask .rq-label', 'Business cards');
  await sp.fill('#oot-pay-ask .rq-amt', '60');
  await sp.click('#oot-pay-ask .rq-go');
  await waitForToast(sp, (t) => /Sent: Business cards/.test(t.text));
  await J.openTab(sp, 'home', '#home-menu-btn');   // Sam puts his phone away

  // ── Pat: Needs my attention and Paid-back requests (2). ──
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForFunction(() => /NEEDS MY ATTENTION 2/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 15000 });
  // The Home card opens its own request straight on Pay (PAYS3); the 🔔 lists both. A tap on a row opens that one.
  await p.click('#oot-band-bar .bb-bell');
  await p.waitForSelector('#oot-notice-sheet .ns-pay');
  assert.match(flat(await p.innerText('#oot-notice-sheet')), /Sam Okafor asks to be paid back \$24\.99 PA cable Review and approve/);
  await shot(p, 'pay-needs-attention-leader');
  await p.locator('#oot-notice-sheet .ns-pay', { hasText: 'PA cable' }).click();
  await p.waitForSelector('#oot-notice-sheet', { state: 'detached' });
  await p.waitForSelector('#oot-pay-req .rq-next');
  assert.equal(await p.locator('#oot-pay-req img.rq-receipt').count(), 1, 'the receipt photo');
  assert.match(flat(await p.innerText('#oot-pay-req')), /\$24\.99 Sam Okafor · paid .* “Replaced the one that died at the Pier” Waiting for approval/);
  await shot(p, 'pay-request-decide');
  await p.click('#oot-pay-req .rq-next');
  await waitForToast(p, (t) => /Approved: Sam Okafor’s PA cable goes in the next gig pay/.test(t.text));
  await openPay(p);
  assert.match(flat(await p.innerText('#pay-balances .pb-requests')), /^Sam Okafor · Business cards \$60\.00 ›$/i);
  await p.locator('#pay-balances .pb-requests .pb-row').click();
  await p.click('#oot-pay-req .rq-decline');
  await p.click('#oot-pay-req .rq-decline-go');
  await waitForToast(p, (t) => /Say why/.test(t.text));
  await p.fill('#oot-pay-req .rq-why', 'The band ordered cards in October');
  await shot(p, 'pay-request-decline');
  await p.click('#oot-pay-req .rq-decline-go');
  await waitForToast(p, (t) => /Declined: Business cards/.test(t.text));

  // ── Sam is told: Needs my attention, and My requests. ──
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForFunction(() => /NEEDS MY ATTENTION 2/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 15000 });
  await sp.click('#oot-home-notices');
  await sp.waitForSelector('#oot-notice-sheet .ns-pay');
  const notes = flat(await sp.innerText('#oot-notice-sheet'));
  assert.match(notes, /Paid-back request: Approved · paid with the next gig pay PA cable · \$24\.99/);
  assert.match(notes, /Paid-back request: Declined: The band ordered cards in October Business cards · \$60\.00/);
  await shot(sp, 'pay-needs-attention-member');
  await sp.click('#oot-notice-sheet .ns-close');

  // ── Pat logs the next gig: the cable rides on Sam's line; Mark everyone paid. ──
  const gd = new Date(Date.now() - 1 * 864e5);
  await J.addGig(p, { months: months(gd), day: gd.getDate(), name: 'Friday at the Lantern', venue: 'Lantern Room', settime: '9:00 PM' });
  await J.closeOverlays(p);
  await openPay(p);
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');   // + New pay entry → Split gig pay
  await p.waitForSelector('#pay-split .psx-locked');
  assert.equal(await p.inputValue('#pv'), 'Lantern Room');
  assert.equal(flat(await p.innerText('#pay-split .psx-locked')), 'Sam Okafor · PA cable Approved paid-back request $24.99');
  await p.fill('#pg', '400');
  await p.fill('#pe', '0');
  assert.equal(flat(await p.innerText('#pay-split [data-split-sub]')), '$125.00 each (leftover cents to the first listed)');   // $400 less the $24.99 cable, three ways
  await scrollTo(p, '#pay-split .psx-locked');
  await shot(p, 'pay-log-with-request');
  await p.click('#pf button.sb');
  await openLog(p);
  await row(p, 'Lantern Room').waitFor();
  await row(p, 'Lantern Room').click();
  await p.waitForSelector('#oot-pay-split .ps-markall');
  assert.match(flat(await splitLine(p, 'Sam Okafor').innerText()), /\+ \$24\.99 paid back \(PA cable\) \$125\.00 Owed \$149\.99/);
  await p.click('#oot-pay-split .ps-markall');
  await p.waitForSelector('#oot-pay-mark .pm-go');
  assert.match(flat(await p.innerText('#oot-pay-mark .ps-rows')), /Pat Rivera \(you\) \$125\.01 Sam Okafor \$149\.99 Ana Cruz \$125\.00 Total \$400\.00/);
  await p.click('#oot-pay-mark .pm-how button[data-m="zelle"]');
  await p.click('#oot-pay-mark .pm-go');
  await waitForToast(p, (t) => /3 people marked paid/.test(t.text));

  // ── Sam sees it paid back with that gig; reports keep it a reimbursement. ──
  await openPay(sp);
  await waitText(sp, '#pay-balances .pb-mine', /PA cable · \$24\.99 (New · )?Paid back with Lantern Room/);
  assert.match(flat(await sp.innerText('#pay-balances .pb-mine')), /Business cards · \$60\.00 (New · )?Declined: The band ordered cards in October/);
  await shot(sp, 'pay-my-requests');
  await sp.locator('#pay-balances .pb-mine .pb-row', { hasText: 'PA cable' }).click();
  await sp.waitForSelector('#oot-pay-req .rq-state[data-state="paid"]');
  assert.equal(await sp.locator('#oot-pay-req .rq-paynow, #oot-pay-req .rq-next, #oot-pay-req .rq-decline').count(), 0);
  await sp.click('#oot-pay-req .ps-close');
  await payMenu(sp, 'My pay report');
  await sp.waitForSelector('#oot-pay-report .pr-table');
  const csv = await download(sp, () => sp.click('#oot-pay-report .pr-csv'));
  assert.ok(csv.text.includes(`${key(gd)},Sam Okafor,Reimbursement,PA cable · Lantern Room,,24.99,`), 'a reimbursement, never pay');
  assert.ok(!/Business cards/.test(csv.text), 'declined: not in the money');
  assert.ok(csv.text.includes(',Sam Okafor,360.71,64.99,425.70,0.00'));
  await sp.click('#oot-pay-report .ps-close');

  // ── PAY-FIX (Dec 10): Sam logs a gig himself. A musician says who played; the split is equal; shares, flat
  //    amounts and out-of-pocket costs are the leaders' (the rules refuse them from a musician), and the form points
  //    him to Request reimbursement instead. Pat sees the equal split on his phone. ──
  await sp.click('#sc-pay button.ab'); await sp.click('#pay-more .pay-new-split');   // + New pay entry → Split gig pay
  await sp.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  await sp.fill('#pv', 'Back Porch Session');
  await sp.fill('#pg', '300');
  await sp.fill('#pe', '0');
  assert.equal(flat(await sp.innerText('#pay-split [data-split-line]')), 'Split equally · 3 players');
  assert.match(flat(await sp.innerText('#pay-split .psx-ask-note')), /Paid for something yourself\? Use \+ New pay entry → Request reimbursement on Pay\./);
  assert.equal(await sp.locator('#pay-split .psx-addcost').count(), 0, 'no out-of-pocket costs from a musician');
  await sp.click('#pay-split .psx-change');
  await sp.waitForSelector('#pay-split .psx-p');
  assert.equal(await sp.locator('#pay-split .psx-plus, #pay-split .psx-flat, #pay-split .psx-mode').count(), 0, 'no shares or flat amounts from a musician');
  await scrollTo(sp, '#pay-split .psx-ask-note');
  await shot(sp, 'pay-log-member');
  await sp.click('#pf button.sb');
  await waitForToast(sp, (t) => /Back Porch Session logged/.test(t.text));
  // PAY-PRIVATE: the payout leaves Sam's phone; his own part of it shows at once (written with it), nobody else's.
  await openLog(sp);
  await row(sp, 'Back Porch Session').waitFor();
  assert.match(flat(await row(sp, 'Back Porch Session').innerText()), /\$100\.00 Your pay$/);
  await closeLog(sp);
  const porch = Object.values(await listDocs(testEnv, `bands/${S.bandId}/pay`)).find((d) => d.venue === 'Back Porch Session');
  assert.deepEqual(porch.lineup.map((x) => Object.keys(x).sort().join('+') + ':' + x.shares), ['id+name+shares:1', 'id+name+shares:1', 'id+name+shares:1']);
  assert.equal(porch.costs, undefined);
  if (await p.isVisible('#oot-pay-split .ps-close')) await p.click('#oot-pay-split .ps-close');   // Pat closes Lantern Room's sheet
  await openPay(p);
  await openLog(p);
  await row(p, 'Back Porch Session').waitFor();
  await row(p, 'Back Porch Session').click();
  await p.waitForSelector('#oot-pay-split .ps-row');
  for (const n of ['Pat Rivera', 'Sam Okafor', 'Ana Cruz']) assert.match(flat(await splitLine(p, n).innerText()), /\$100\.00/);
  await S.pat.ctx.close(); await S.sam.ctx.close();
});

test('PAYS3 a paid-back request notice on Home opens that request on Pay, ready to approve; the pay sheet says what the method buttons do, with and without Sam\'s Venmo', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const GALAXY = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
  const dir = process.env.OOT_PAY_NOTICE_SHOTS || '';
  const pic = async (page, name) => {
    if (!dir) return;
    fs.mkdirSync(dir, { recursive: true });
    await page.addStyleTag({ content: '#app-toast{visibility:hidden!important}' });   // screenshot only
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(dir, name + '.png') });
  };
  const pat = await J.phone('PAYN-pat', [], null, GALAXY), p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Copper Kettle Trio');
  const sam = await J.phone('PAYN-sam', [], null, GALAXY), sp = sam.page;
  await J.join(sam, await J.inviteLink(p), 'Sam Okafor', 'sam@example.test', 'Copper Kettle Trio');

  // Sam asks, on his own phone (no payment details saved).
  await openPay(sp);
  await sp.click('#sc-pay button.ab'); await sp.click('#pay-more .pm-ask-btn');   // + New pay entry → Request reimbursement
  await sp.fill('#oot-pay-ask .rq-label', 'Guitar strings');
  await sp.fill('#oot-pay-ask .rq-amt', '18.50');
  await sp.click('#oot-pay-ask .rq-go');
  await waitForToast(sp, (t) => /Sent: Guitar strings \$18\.50\. Waiting for approval\./.test(t.text));

  // Pat, on Home: the notice → Pay, the request's sheet open. One tap.
  await J.closeOverlays(p);
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForFunction(() => /Sam Okafor asks to be paid back \$18\.50/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 15000 });
  await p.locator('#oot-home-notices').scrollIntoViewIfNeeded();
  await pic(p, '0-home-notice');
  await p.click('#oot-home-notices');
  await p.waitForSelector('#oot-pay-req .rq-paynow');
  assert.equal(await p.locator('#oot-notice-sheet').count(), 0, 'no list in between');
  assert.ok(await p.locator('#sc-pay.on').count(), 'the Pay tab is under the sheet');
  assert.match(flat(await p.innerText('#oot-pay-req')), /^Guitar strings .*\$18\.50 Sam Okafor · paid .* Waiting for approval/);
  await pic(p, '1-notice-tap-opens-request');

  // Approve and pay now, with no payment details from Sam.
  await p.click('#oot-pay-req .rq-paynow');
  await p.waitForSelector('#oot-pay-mark .pm-go');
  await p.waitForSelector('#oot-pay-mark .pm-no-handles');
  assert.equal(flat(await p.innerText('#oot-pay-mark .pm-how-why')), 'No money moves here. Pick how you paid so the band’s records match.');
  assert.equal(flat(await p.innerText('#oot-pay-mark .pm-no-handles')), 'Sam hasn’t added Venmo or other payment details yet.');
  assert.equal(await p.locator('#oot-pay-mark .pm-link').count(), 0);
  await pic(p, '2-approve-sheet-no-handles');
  await p.click('#oot-pay-mark .ps-close');

  // Sam saves his Venmo.
  await payMenu(sp, 'How to pay me');
  await sp.fill('#oot-pay-handles .hp-venmo', '@sam-strings-fictional');
  await sp.click('#oot-pay-handles .hp-save');
  await waitForToast(sp, (t) => /Saved: how to pay you/.test(t.text));
  await J.openTab(sp, 'home', '#home-menu-btn');

  // Pat taps the same notice again: Pay with a tap, Venmo with the amount.
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#oot-home-notices');
  await p.waitForSelector('#oot-pay-req .rq-paynow');
  await p.click('#oot-pay-req .rq-paynow');
  await p.waitForSelector('#oot-pay-mark .pm-link[data-m="venmo"]');
  const url = await p.getAttribute('#oot-pay-mark .pm-link[data-m="venmo"]', 'data-url');
  assert.match(url, /^https:\/\/venmo\.com\/sam-strings-fictional\?txn=pay&amount=18\.50&note=Guitar%20strings$/);
  assert.equal(flat(await p.innerText('#oot-pay-mark .pm-link[data-m="venmo"]')), 'Pay $18.50 with Venmo');
  assert.match(flat(await p.innerText('#oot-pay-mark')), RXB('Pay with a tap .* @BRAND@ never moves money'));
  assert.equal(await p.locator('#oot-pay-mark .pm-how-why, #oot-pay-mark .pm-no-handles').count(), 0);
  await pic(p, '3-approve-sheet-with-venmo');
  await p.click('#oot-pay-mark .pm-how button[data-m="cash"]');
  await p.click('#oot-pay-mark .pm-go');
  await waitForToast(p, (t) => /Paid: Sam Okafor \$18\.50 · Cash/.test(t.text));

  // Sam's own phone: approved, paid back.
  await openPay(sp);
  await waitText(sp, '#pay-balances .pb-mine', /Guitar strings · \$18\.50 (New · )?Approved · paid back/);
  // Dec 10 (Rich): once Sam has seen the outcome, it leaves Pay (and nobody is owed, so no Who's owed card either);
  // his full list is Pay ⋮ → My reimbursement requests.
  await sp.waitForTimeout(2000);   // the outcome is marked seen after it has been on screen for a moment
  await J.openTab(sp, 'home', '#tb-home'); await openPay(sp);
  await sp.waitForFunction(() => !document.querySelector('#pay-balances .pb-mine'), null, { timeout: 8000 });
  assert.doesNotMatch(flat(await sp.innerText('#sc-pay')), /paid up|Who’s owed/i);
  await openPay(pat.page);
  assert.doesNotMatch(flat(await pat.page.innerText('#pay-balances')), /Who’s owed|paid up/i);
  await payMenu(sp, 'My reimbursement requests');
  await waitText(sp, '#oot-pay-myreq', /Guitar strings · \$18\.50 Approved · paid back/);
  await sp.locator('#oot-pay-myreq .mr-row').first().click();
  await sp.waitForSelector('#oot-pay-req .rq-state');
  assert.deepEqual(pageErrors.filter((e) => /oot-pay|OOT_PAY/.test(e)), []);
  await pat.ctx.close(); await sam.ctx.close();
});
