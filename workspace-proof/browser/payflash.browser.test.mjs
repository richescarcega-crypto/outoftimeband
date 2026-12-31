// PAY-OLD-SHEET-FLASH: after "Yes, mark paid" the old balance is never seen again, not for one frame.
//   PF1 A person's sheet (Pay, Band owes, a bandmate, Settle up, Yes) and Undo payment, on a phone and a tablet; Back and × after it.
//   PF2 A gig's payout: Mark paid beside a name, on a phone (its sheet) and a tablet (beside the Pay log); Back after it.
// Every frame the browser draws after Yes is looked at. Shortcuts a customer can't take: the seeded band and its payouts, made-up accounts in the
// emulator, a set clock; read-only page.evaluate watches the frames; a tablet and a phone are window sizes in desktop Chromium.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { lessonBand, CLOCK, reopened } from './lesson-band.mjs';
import { clockScript } from './tutorial-kit.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const J = journeys(() => server);
let testEnv, server, browser, p;
before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv(); server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch(); configureHarness({ browser, origin: server.origin });
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const opts = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: false, timezoneId: 'America/Chicago', locale: 'en-US' }, init = clockScript(CLOCK);
  const pat = await J.phone('pat', [], init, opts), jo = await J.phone('jo', [], init, opts);
  await lessonBand(J, testEnv, { pat, jo }, { trio: false }); p = pat.page;
  // A gig's pay is split and nobody is paid yet, the way a leader does it.
  await p.click('#tb-pay'); await p.click('#pay-actions .ab'); await p.click('#oot-pay-kind .pay-new-split'); await p.waitForSelector('#oot-pay-new #pgig', { state: 'visible' }); await p.selectOption('#pgig', ''); await p.fill('#pv', 'Dockside'); await p.fill('#pg', '1250');
  await p.click('#pf .ps-actions .onb-primary'); await p.waitForSelector('#pay-balances .pb-owed .pb-row', { timeout: 15000 }); await p.waitForTimeout(600); await J.closeOverlays(p);
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

const fresh = async (w, h) => { await p.setViewportSize({ width: w, height: h }); await p.reload(); await reopened(J, p, 'Harbor Street Band'); await p.waitForFunction(() => !document.getElementById('oot-splash'), null, { timeout: 15000 }); await p.waitForTimeout(700); await p.click('#tb-pay'); await p.waitForTimeout(500); };
/** From now on, what each frame shows: is the question up, and the words on the sheet under it. */
const watch = (sheet) => p.evaluate((sheet) => { const f = window.__frames = []; const on = window.__watch = {}; const see = (q) => { const e = document.querySelector(q); return e && e.getClientRects().length ? e.innerText.replace(/\s+/g, ' ') : ''; }; (function look() { if (window.__watch !== on) return; const t = document.getElementById('app-toast'); f.push([see('#oot-pay-mark') ? 1 : 0, see(sheet), t && t.getClientRects().length ? t.textContent : '', see(sheet + ' .pp-settle')]); requestAnimationFrame(look); })(); }, sheet);
const frames = async () => { await p.waitForTimeout(900); return p.evaluate(() => { window.__watch = null; return window.__frames; }); };
const yes = async () => { await p.waitForSelector('#oot-pay-mark .pm-how button'); await p.click('#oot-pay-mark .pm-how button[data-m="cash"]'); };
const go = async () => { await p.locator('#oot-pay-mark :is(.pm-go, .pm-yes):visible').first().click(); await p.waitForSelector('#oot-pay-mark', { state: 'detached', timeout: 15000 }); };
const depth = () => p.evaluate(() => OOT_BACK.depth());

test('PF1 a person: the old balance is never seen after Yes, nor the new one after Undo; Back and × close one level each', { timeout: 240000 }, async () => {
  for (const [w, h] of [[390, 844], [1194, 834]]) {
    await fresh(w, h); const home = await depth();
    await p.click('#pay-balances .pb-owed .pb-row'); await p.locator('#oot-pay-owed .po-row').first().click(); await p.waitForSelector('#oot-pay-person .pp-settle'); await p.waitForTimeout(400); const before = await depth();
    await p.click('#oot-pay-person .pp-settle'); await yes(); await watch('#oot-pay-person'); await go();
    let f = await frames(); const after = f.slice(f.findLastIndex((x) => x[0]) + 1);
    assert.ok(f.some((x) => x[0]) && after.length > 5, 'the frames were seen: ' + f.length); assert.deepEqual(after.filter((x) => x[3] || /^.{0,40}Band owes/.test(x[1])).map((x) => x[1].slice(0, 90))   /* the button and the headline; the history below keeps the words "Settle up" */, [], w + ': the old balance'); assert.equal(after.filter((x) => !x[1]).length, 0, w + ': the sheet is never gone');
    assert.match(after.at(-1)[1], /all square/, w + ': it is open, and paid'); assert.equal(await depth(), before, w + ': one entry for the one sheet');
    // Undo: the moment it says so, the sheet says the band owes again.
    await p.locator('#oot-pay-person .pp-undo[data-what="payment"]').first().click(); await p.waitForSelector('#app-confirm', { state: 'visible' }); await watch('#oot-pay-person'); await p.click('#app-confirm-ok'); await p.waitForSelector('#oot-pay-person .pp-settle', { timeout: 15000 });
    f = await frames(); assert.ok(f.some((x) => /Payment undone/.test(x[2])), w + ': it says so'); assert.equal(f.filter((x) => /Payment undone/.test(x[2]) && /all square/.test(x[1])).length, 0, w + ': "all square" after Payment undone'); assert.equal(await depth(), before);
    if (w < 700) await p.goBack(); else await p.click('#oot-pay-person .ps-close');
    await p.waitForTimeout(700); assert.equal(await p.locator('#oot-pay-person').count(), 0, w + ': closed once'); await J.closeOverlays(p); for (let i = 0; i < 3 && await p.locator('#oot-pay-owed').count(); i++) { await p.goBack(); await p.waitForTimeout(600); }
    assert.deepEqual([await p.locator('#oot-pay-owed, #oot-pay-person').count(), await p.evaluate(() => document.querySelector('.sc.on').id), await depth()], [0, 'sc-pay', home], w + ': back on Pay');
  }
  assert.deepEqual(pageErrors.splice(0), []);
});

test('PF2 a gig\'s payout: the person marked paid is never seen as still owed after Yes', { timeout: 240000 }, async () => {
  for (const [w, h] of [[390, 844], [1194, 834]]) {
    await fresh(w, h); const wide = w > 700, box = wide ? '#pay-pane' : '#oot-pay-split';
    if (!wide) { await p.click('#pay-menu-btn'); await p.click('#pay-action-sheet .pay-menu-log'); } else await p.click('#pay-log-btn[aria-expanded="false"]');   // a tablet's Pay log is closed until its heading is tapped
    await p.waitForSelector('#pl .pay-log-row'); await p.locator('#pl .pay-log-row', { hasText: 'Dockside' }).first().click(); await p.waitForSelector(box + ' .ps-mark'); await p.waitForTimeout(500);
    const n = await p.locator(box + ' .ps-mark').count(), title = await p.locator(box + ' .onb-brand').first().innerText(), before = await depth();
    await p.evaluate((box) => { const f = window.__frames = [], on = window.__watch = {}; (function look() { if (window.__watch !== on) return; f.push([document.getElementById('oot-pay-mark') ? 1 : 0, document.querySelectorAll(box + ' .ps-mark').length, document.querySelector(box + ' .ps-row') ? 1 : 0]); requestAnimationFrame(look); })(); }, box);
    await p.locator(box + ' .ps-mark').first().click(); await yes(); await go();
    const f = await frames(), after = f.slice(f.findLastIndex((x) => x[0]) + 1);
    assert.ok(after.length > 5); assert.equal(after.filter((x) => x[1] >= n).length, 0, w + ': still owed, seen in ' + after.filter((x) => x[1] >= n).length + ' frames'); assert.equal(after.filter((x) => !x[2]).length, 0, w + ': the payout is never gone');
    assert.equal(await p.locator(box + ' .onb-brand').first().innerText(), title, 'the same payout'); assert.equal(await depth(), before);
    if (!wide) { await p.goBack(); await p.waitForTimeout(600); assert.equal(await p.locator('#oot-pay-split').count(), 0, 'Back closes the payout'); }
    await J.closeOverlays(p);
  }
  assert.deepEqual(pageErrors.splice(0), []);
});
