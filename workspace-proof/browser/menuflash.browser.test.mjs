// Browser test MENU-RETURN-FLASH (the bandleader, Dec 26, on his Android phone): "Open the ⋮ menu, select a menu item;
// when I close that item, it first flashes the tab I'm on (the page of the tab shows for about half a second) and
// then the menu comes up. It almost has a glitch."
//
// Closing a screen opened from a ⋮ menu must show the menu straight away, as if the screen was lifted off it: no frame
// with neither the screen nor the menu on top, and no open animation replayed on the menu. Every animation frame from
// the tap on the screen's × until the menu is back is sampled (on Home, Calendar, Songs, Setlists and Pay ⋮, two rows
// each), at phone size with touch, then again with the CPU slowed four times (his phone is slower than this machine),
// and once more closing with the phone's Back instead of the ×.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; a phone emulated with Playwright (412 × 860, touch); the band is made
//     through the sign-up and Create a band screens, nothing seeded;
//   - the frame sampler is an init script that reads what is on screen each animation frame (OOT_BACK.layers() and
//     computed opacity, read-only), switched on and read back with read-only page.evaluate calls;
//   - the slow phone is Chrome DevTools' CPU throttling (Emulation.setCPUThrottlingRate 4);
//   - the phone's Back is Playwright's page.goBack() (the history step Android's Back takes).
//
// Run with: npm run test:browser:some -- browser/menuflash.browser.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const PHONE = { viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const STRICT = process.env.OOT_MENUFLASH_PHASE !== 'before';   // 'before': measure the previous build, report only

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

// The sampler (read-only): each frame, what is on top over the tab and how opaque it is drawn.
function sampler() {
  const R = window.__mf = { on: false, t0: 0, frames: [] };
  // A ⋮ menu: the standard sheet with rows (a Pay sheet such as Pay report shares the backdrop class, not the rows).
  const isMenu = window.__mfIsMenu = (el) => el.classList.contains('oot-action-backdrop') && !el.classList.contains('oot-sheet-ov') && !!el.querySelector('.oot-action-sheet .songs-sheet-btn, .oot-action-sheet .cal-ev-item');
  const opacityOf = (el) => { let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity); return o; };
  const tick = (t) => {
    if (R.on && window.OOT_BACK && OOT_BACK.layers) {
      const L = OOT_BACK.layers(), top = L[L.length - 1] || null;
      const sheet = top && isMenu(top) ? top.querySelector('.oot-action-sheet') : null;
      let state = 'bare', op = 0, inView = true;
      if (top) {
        const el = sheet || top; op = opacityOf(el);
        const r = el.getBoundingClientRect(); inView = r.top < innerHeight * 0.6 && r.bottom > innerHeight * 0.4;
        const bdOp = sheet ? opacityOf(top) : 1;
        state = sheet ? 'menu' : 'child'; op = Math.min(op, bdOp);
      }
      R.frames.push({ t: Math.round(t), state, op: Math.round(op * 100) / 100, inView, n: L.length, ret: !!(top && top.getAttribute('data-oot-returned')) });
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  document.addEventListener('pointerdown', () => { if (R.on && !R.t0) R.t0 = performance.now(); }, true);
  window.addEventListener('popstate', () => { if (R.on && !R.t0) R.t0 = performance.now(); }, true);
}

// [tab, ready selector, ⋮ button, rows]
const TABS = [
  ['home', '#home-menu-btn', '#home-menu-btn', ['What’s new', 'Announcements']],
  ['cal', '#cal-viewbar .cal-more', '#cal-viewbar .cal-more', ['Gig offers', 'Share band schedule']],   // CAL-MENU-ONE-ROW: one row each
  ['songs', '#songs-menu-btn', '#songs-menu-btn', ['Import or paste songs', 'Song suggestions']],
  ['sets', '#setlists-menu-btn', '#setlists-menu-btn', ['Who can change setlists', 'Lessons for this tab']],
  ['pay', '#pay-menu-btn', '#pay-menu-btn', ['Pay report', 'How to pay me']],
];

/** One row: open the ⋮, tap the row, tap the screen's ×, sample until the menu is back; then close the menu. */
async function measure(p, tab, ready, btn, label, how = 'x') {
  await J.openTab(p, tab, ready);
  await p.locator(btn).first().tap();
  const row = p.locator('.oot-action-backdrop .songs-sheet-btn, .oot-action-backdrop .cal-ev-item').filter({ hasText: label }).first();
  await row.waitFor({ state: 'visible', timeout: 5000 });
  await row.tap();
  // The screen it opened: the top layer, once it is not the menu.
  const opened = await p.waitForFunction(() => { const L = OOT_BACK.layers(); const t = L[L.length - 1]; return t && !__mfIsMenu(t); }, null, { timeout: 8000 }).then(() => true, () => false);
  if (!opened) {
    const seen = await p.evaluate(() => { const fixed = Array.from(document.body.children).filter((e) => getComputedStyle(e).position === 'fixed' && e.getClientRects().length).map((e) => '#' + e.id + '.' + e.className); return { layers: OOT_BACK.layers().map((e) => '#' + e.id + '.' + e.className), fixed }; });
    assert.fail(tab + ' → ' + label + ': no screen opened ' + JSON.stringify(seen));
  }
  await p.waitForTimeout(900);   // let it finish coming in
  const x = await p.evaluate(() => {
    const L = OOT_BACK.layers(), top = L[L.length - 1];
    const vis = (b) => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden';
    const c = Array.from(top.querySelectorAll('.oot-close, [aria-label^="Close"], .songs-sheet-x, .oot-x, .ps-close')).find(vis);
    if (!c) return null;
    const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: top.id || top.className };
  });
  assert.ok(x, tab + ' → ' + label + ': the screen has a ×');
  await p.evaluate(() => { __mf.frames = []; __mf.t0 = 0; __mf.on = true; });
  if (how === 'back') await p.goBack({ waitUntil: 'commit', timeout: 3000 }).catch(() => {});   // the phone's Back
  else await p.touchscreen.tap(x.x, x.y);
  await p.waitForFunction(() => { const f = __mf.frames; return f.length && f[f.length - 1].state === 'menu' && f[f.length - 1].op >= 0.99; }, null, { timeout: 6000 }).catch(() => {});
  await p.waitForTimeout(400);
  const res = await p.evaluate(() => { __mf.on = false; return { t0: __mf.t0, frames: __mf.frames }; });
  const fr = res.frames.filter((f) => f.t >= res.t0 - 1);
  // Covered: the screen still drawn (at least half opaque) or the menu drawn (at least 90%) and in place.
  const covered = (f) => (f.state === 'child' && f.op >= 0.5) || (f.state === 'menu' && f.op >= 0.9 && f.inView);
  const back = fr.findIndex((f) => f.state === 'menu' && f.op >= 0.99 && f.inView);
  const lastChild = fr.reduce((a, f, i) => (f.state === 'child' ? i : a), -1);
  const gapFrames = fr.slice(Math.max(0, lastChild), back < 0 ? fr.length : back).filter((f) => !covered(f));
  const firstMenu = fr.findIndex((f) => f.state === 'menu');
  const out = {
    tab, label: label + (how === 'back' ? ' (phone Back)' : ''), child: x.top, back: back >= 0,
    msToMenu: back >= 0 ? fr[back].t - Math.round(res.t0) : null,
    bareFrames: gapFrames.length, bareMs: gapFrames.length ? gapFrames[gapFrames.length - 1].t - gapFrames[0].t + 16 : 0,
    fadeIn: firstMenu >= 0 && back > firstMenu ? fr[back].t - fr[firstMenu].t : 0,
  };
  // Close the menu (its ×) so the next row starts from the tab.
  const mx = p.locator('.oot-action-backdrop[data-oot-returned] .songs-sheet-x');
  if (await mx.count()) await mx.last().tap().catch(() => {});
  await p.waitForFunction(() => !document.querySelector('.oot-action-backdrop'), null, { timeout: 4000 }).catch(() => {});
  return out;
}

async function run(rate, how = 'x') {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('MF-pat-' + rate + how, [], sampler, PHONE), p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat.mf' + rate + how + '@example.test', 'Harbor Street Band');
  const cdp = await pat.ctx.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  const rows = [];
  for (const [tab, ready, btn, labels] of TABS) for (const label of (how === 'back' ? labels.slice(0, 1) : labels)) rows.push(await measure(p, tab, ready, btn, label, how));
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await pat.ctx.close();
  console.log('MENU-RETURN-FLASH cpu×' + rate + ' ' + how + '\n' + rows.map((r) => [r.tab, r.label, r.child, 'menu back ' + r.back, r.msToMenu + ' ms to menu', r.bareFrames + ' bare frames (' + r.bareMs + ' ms)', 'fade-in ' + r.fadeIn + ' ms'].join(' | ')).join('\n'));
  if (STRICT) for (const r of rows) {
    assert.ok(r.back, r.tab + ' → ' + r.label + ': the menu came back');
    assert.equal(r.bareFrames, 0, r.tab + ' → ' + r.label + ' (cpu×' + rate + '): no frame with neither the screen nor the menu on top');
    assert.ok(r.fadeIn <= 34, r.tab + ' → ' + r.label + ' (cpu×' + rate + '): the menu is simply there, no open animation (' + r.fadeIn + ' ms)');
  }
}

test('MENU-RETURN-FLASH: closing a screen opened from a ⋮ menu shows the menu at once (Home, Calendar, Songs, Setlists, Pay)', { timeout: 400000 }, async () => { await run(1); });
test('MENU-RETURN-FLASH: the same on a slower phone (CPU slowed four times)', { timeout: 600000 }, async () => { await run(4); });
test('MENU-RETURN-FLASH: the same when the screen is closed with the phone\'s Back (one row per tab, CPU slowed four times)', { timeout: 400000 }, async () => { await run(4, 'back'); });
