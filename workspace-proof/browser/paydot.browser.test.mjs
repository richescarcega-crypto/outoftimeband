// Browser story PD1 (request 167): the red dot on Pay, the bell's "marked you paid" notice, and the phone alert.
// Pat (bandleader) logs last night's gig pay with Sam in it → Sam's Pay tab gets a red dot; Sam opens Pay, it clears.
// Pat settles up with Sam by Venmo → Sam's dot is back, Home's Needs my attention says "Pat marked you paid $100.00",
// and the phone alert "Fictional Fridays: Pat marked you paid $100" opens Sam's Pay tab, which clears both. Sam reports
// a problem with the payout → Pat's Pay tab gets the dot; opening Pay clears it. Nobody gets a dot for their own doing.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; two phones emulated with Playwright;
//   - the phone-alert sender is the real staging/push-worker code on localhost (push-sender.mjs), reading the local
//     emulator as the sender; OneSignal is stood in (the test reads the alerts it would send), and the app is pointed
//     at it by an injected window.OOT_BAND_PUSH (a staging build with staging/push.json sets the same);
//     "tapping the alert" is opening the exact link the alert carries;
//   - the light-mode pictures switch the theme with page.evaluate(toggleDarkMode) (the Home ⋮ switch does the same).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { startPushSender } from './push-sender.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const VENUE = 'Pier Street Hall';
const SHOTS = process.env.OOT_PAYDOT_SHOTS || '';   // a folder: the before/after pictures (dark and light)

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

const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const dot = (page) => page.locator('#tb-pay .tact-dot');
async function tapAlert(page, alert) {
  const link = new URL(alert.url); const u = new URL(J.appUrl());
  for (const [k, v] of link.searchParams) u.searchParams.set(k, v);
  await page.goto(u.href);
}
async function waitAlert(sender, re) {
  const t0 = Date.now();
  while (Date.now() - t0 < 15000) { const a = sender.alerts.find((x) => re.test(x.title)); if (a) return a; await new Promise((r) => setTimeout(r, 200)); }
  throw new Error('no alert ' + re + ' — got: ' + sender.alerts.map((a) => a.title).join(' | ') + ' / requests: ' + JSON.stringify(sender.got.map((g) => [g.body.kind, g.reply])));
}
async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const mode of ['dark', 'light']) {
    if (mode === 'light') await page.evaluate(() => toggleDarkMode());
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, name + '-' + mode + '.png') });
    if (mode === 'light') await page.evaluate(() => toggleDarkMode());
  }
}

test('PD1 the red dot on Pay: a new payout and a payment reach the musician (dot, notice, phone alert), a report reaches the bandleader; opening Pay clears it', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const sender = await startPushSender({ origin: server.origin });
  try {
    const pat = await J.phone('PD1-pat', [], null, CTX), sam = await J.phone('PD1-sam', [], null, CTX);
    for (const p of [pat, sam]) await p.ctx.addInitScript((url) => { window.OOT_BAND_PUSH = { url }; }, sender.url);
    await J.startBand(pat, 'Pat', 'pat@example.test', 'Fictional Fridays');
    await J.join(sam, await J.inviteLink(pat.page), 'Sam', 'sam@example.test', 'Fictional Fridays');
    const pp = pat.page, sp = sam.page;
    pp.on('dialog', (x) => x.dismiss().catch(() => {}));
    const y = new Date(); y.setDate(y.getDate() - 1);
    await J.addGig(pp, { months: y.getMonth() === new Date().getMonth() ? 0 : -1, day: y.getDate(), name: 'Pier Street Social', venue: VENUE, settime: '8:00 PM' });
    await J.closeOverlays(pp);

    // Sam has looked at Pay: nothing new. Then Home.
    await J.openTab(sp, 'pay', '#pay-menu-btn');
    await J.openTab(sp, 'home', '#home-menu-btn');
    await sp.waitForTimeout(800);
    assert.equal(await dot(sp).count(), 0, 'no dot before anything happens');
    await shot(sp, 'before-home-sam');

    // 1. Pat logs the gig's pay, Sam in it → Sam's dot; Pat (who did it) gets none.
    await J.openTab(pp, 'pay', '#sc-pay button.ab');
    await pp.click('#sc-pay button.ab'); await pp.click('#pay-more .pay-new-split');
    await pp.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
    if (!(await pp.inputValue('#pv'))) await pp.fill('#pv', VENUE);
    await pp.fill('#pg', '200');
    await pp.click('#pf button.sb');
    await waitForToast(pp, (t) => new RegExp(VENUE + ' logged').test(t.text));
    await dot(sp).waitFor({ timeout: 15000 });
    await J.openTab(pp, 'home', '#home-menu-btn');
    await pp.waitForTimeout(800);
    assert.equal(await dot(pp).count(), 0, 'no dot for what I did myself');
    await J.openTab(sp, 'pay', '#pay-menu-btn');
    await dot(sp).waitFor({ state: 'detached', timeout: 5000 });
    await J.openTab(sp, 'home', '#home-menu-btn');
    await sp.waitForTimeout(800);
    assert.equal(await dot(sp).count(), 0, 'opening Pay cleared it');

    // 2. Pat settles up with Sam by Venmo.
    await J.openTab(pp, 'pay', '#pay-balances .pb-toggle');
    await pp.click('#pay-balances .pb-toggle');
    await pp.locator('#oot-pay-owed .po-row', { hasText: 'Sam' }).click();
    await pp.click('#oot-pay-person .pp-settle');
    await pp.click('#oot-pay-mark .pm-how button[data-m="venmo"]');
    assert.equal(await pp.inputValue('#oot-pay-mark .pm-amt'), '100.00');
    await pp.click('#oot-pay-mark .pm-go');
    await waitForToast(pp, (t) => /^Paid: Sam .*\$100\.00 · Venmo/.test(t.text));

    // Sam: the dot, Home's Needs my attention, and the phone alert.
    await dot(sp).waitFor({ timeout: 15000 });
    const card = sp.locator('#oot-home-notices');
    await card.waitFor({ timeout: 10000 });
    // RECEIPT-NOT-RED (Dec 27): a receipt needs nothing from Sam: NEW ON PAY on the blue card, no red count, no bell number.
    assert.match(flat(await card.innerText()), /^NEW ON PAY Fictional Fridays: Pat marked you paid \$100\.00 Settle up · Venmo · /);
    assert.equal(await card.getAttribute('data-info'), '1');
    assert.equal(await card.locator('.oot-count').count(), 0, 'no red count over a receipt');
    await shot(sp, 'after-home-sam-dot');
    const alert = await waitAlert(sender, /marked you paid/);
    assert.equal(alert.title, 'Fictional Fridays: Pat marked you paid $100');
    assert.match(alert.message, /^Settle up · Venmo\nTap to see it on Pay\.$/);
    assert.deepEqual(alert.to, [Object.values(await listDocs(testEnv, `bands/${Object.keys(await listDocs(testEnv, 'bands'))[0]}/members`)).find((m) => /Sam/.test(m.name)).uid]);
    assert.equal(sender.alerts.filter((a) => /marked you paid/.test(a.title)).length, 1, 'one alert, to Sam only');

    // The alert opens Sam's Pay tab; the dot and the notice are gone; it stays gone after a reload (kept with Sam).
    await tapAlert(sp, alert);
    await sp.waitForSelector('#sc-pay.on #pay-menu-btn', { timeout: 20000 });
    await dot(sp).waitFor({ state: 'detached', timeout: 10000 });
    await shot(sp, 'after-pay-opened-sam');
    const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
    const samId = Object.entries(await listDocs(testEnv, `bands/${B}/members`)).find(([, m]) => /Sam/.test(m.name))[0];
    const seen = await listDocs(testEnv, `bands/${B}/members/${samId}/settings`);
    assert.ok(seen.seen && seen.seen.pay > 0 && Object.keys(seen.seen).join() === 'pay', 'seen is kept with Sam: ' + JSON.stringify(seen.seen));
    await sp.goto(J.appUrl());
    await J.openTab(sp, 'home', '#home-menu-btn');
    await sp.waitForTimeout(1500);
    assert.equal(await dot(sp).count(), 0, 'still clear after a reload');

    // PAY-DOT-READ-FAIL (Dec 27): the first read of "last seen" fails as the app starts (forced here by a changed copy of
    // the app's own file; on a phone it is a slow or refused first read). What Sam already saw must not turn red again.
    const failFirst = async (route) => {
      const res = await route.fetch(), body = await res.text();
      assert.ok(body.includes('seenRef().onSnapshot('), 'the forced failure still fits the app');
      await route.fulfill({ response: res, body: body.replace('seenRef().onSnapshot(', "(window.__seenReads = (window.__seenReads || 0) + 1, window.__seenReads > 1 ? seenRef() : { onSnapshot: function () { var f = [].slice.call(arguments).filter(function (x) { return typeof x === 'function'; })[1]; setTimeout(function () { f(new Error('forced')); }, 0); return function () {}; } }).onSnapshot(") });
    };
    await sp.context().route(/\/js\/oot-pay\.js/, failFirst);
    await sp.goto(J.appUrl());
    await J.openTab(sp, 'home', '#home-menu-btn');
    await sp.waitForFunction(() => window.__seenReads >= 1, null, { timeout: 15000 });
    await sp.waitForTimeout(1500);
    assert.equal(await dot(sp).count(), 0, 'a failed first read never turns seen pay red again');
    await sp.waitForFunction(() => window.__seenReads >= 2, null, { timeout: 15000 });   // and the app asks again
    await sp.waitForTimeout(1500);
    assert.equal(await dot(sp).count(), 0, 'still clear once the read works');
    await sp.context().unroute(/\/js\/oot-pay\.js/, failFirst);
    await sp.goto(J.appUrl());
    await J.openTab(sp, 'home', '#home-menu-btn');
    assert.equal(await sp.locator('#oot-home-notices').count(), 0, 'the notice went with it');

    // 3. Sam reports a problem with the payout → Pat's Pay dot.
    for (const id of ['oot-pay-person', 'oot-pay-owed']) if (await pp.locator('#' + id + ' .ps-close').count()) await pp.click('#' + id + ' .ps-close').catch(() => {});
    await J.openTab(pp, 'home', '#home-menu-btn');
    await J.openTab(sp, 'pay', '#pay-menu-btn');
    await sp.click('#pay-menu-btn'); await sp.click('#pay-action-sheet .pay-menu-log');
    await sp.locator('#oot-pay-log #pl .pay-log-row', { hasText: VENUE }).first().click();
    await sp.click('#oot-pay-split .pe-report-open');
    await sp.fill('#pe-rep-note', 'I paid $20 for parking');
    await sp.click('#oot-pay-problem .pe-rep-send');
    await waitForToast(sp, (t) => /^Sent to the bandleader$/.test(t.text));
    await dot(pp).waitFor({ timeout: 15000 });
    await shot(pp, 'after-home-pat-report');
    await J.openTab(pp, 'pay', '#pay-menu-btn');
    await dot(pp).waitFor({ state: 'detached', timeout: 5000 });
    assert.equal(await dot(sp).count(), 0, 'no dot for Sam for his own report');
    assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  } finally { await sender.close(); }
});
