// HOME-PILL-TITLES (request 492): Home's Next rehearsal and Next gig shortcuts. The title is the biggest text; the name is
// one line; both start at the same height; nothing leaves its box on any phone width, dark or light, booked or empty.
//
// A bandleader starts a band, books a rehearsal and a gig, and a bandmate sees the same two shortcuts on their own phone.
// Shortcuts a customer can't take: `?accounts=1` and the emulator build; phones emulated; window sizes and light mode
// set by the test. The gig and the rehearsal are booked on the Calendar like a customer would. OOT_FONTS_DIR (local only) puts
// in the app's real font, which the test machine can't fetch.
import fs from 'node:fs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';

let testEnv, server, browser;
const J = journeys(() => server);
const { chromium } = (await import('node:module')).createRequire(import.meta.url)('playwright');
const CTX = { viewport: { width: 412, height: 850 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SHOTS = process.env.OOT_VER_SHOTS;

before(async () => {
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

const look = (page) => page.evaluate(() => [...document.querySelectorAll('#oot-twin .oot-pill')].map((b) => {
  const r = b.getBoundingClientRect();
  return { type: b.dataset.type, state: b.dataset.state, top: Math.round(r.top), h: Math.round(r.height), lines: [...b.children].map((e) => {
    const c = getComputedStyle(e), g = document.createRange(); g.selectNodeContents(e); const t = g.getBoundingClientRect();
    return { text: e.textContent, size: parseFloat(c.fontSize), top: Math.round(e.getBoundingClientRect().top - r.top), rows: Math.round(e.getBoundingClientRect().height / parseFloat(c.lineHeight)),
      inside: e.getBoundingClientRect().right <= r.right - 4 && e.getBoundingClientRect().bottom <= r.bottom - 2, cut: t.width > e.getBoundingClientRect().width + 0.6 };
  }) };
}));

async function check(page, where) {
  for (const w of [412, 390, 384, 360]) {
    await page.setViewportSize({ width: w, height: 850 });
    for (const light of [false, true]) {
      await page.evaluate((on) => document.body.classList.toggle('light', on), light);
      await page.waitForTimeout(250);
      const at = `${where} ${w} ${light ? 'light' : 'dark'}`, P = await look(page);
      assert.equal(P.length, 2, at);
      assert.equal(P[0].top, P[1].top, at + ': side by side'); assert.equal(P[0].h, P[1].h, at + ': the same height');
      for (const p of P) {
        assert.equal(p.lines.length, 3, at + ': three lines ' + JSON.stringify(p));
        assert.ok(p.lines[0].size > p.lines[1].size && p.lines[1].size > p.lines[2].size, at + ': title biggest, then the name, then when');
        for (const l of p.lines) assert.ok(l.inside && l.rows === 1, at + ': one line inside the box ' + JSON.stringify(l));
        assert.equal(p.lines[0].cut, false, at + ': the whole title shows: ' + p.lines[0].text);
        assert.equal(p.lines[2].cut, false, at + ': the whole date and time shows: ' + p.lines[2].text);
      }
      P[0].lines.forEach((l, i) => assert.equal(l.top, P[1].lines[i].top, at + ': line ' + (i + 1) + ' at the same height in both'));
      if (SHOTS && w !== 390) await page.screenshot({ path: path.join(SHOTS, `pills-${where}-${w}-${light ? 'light' : 'dark'}.png`) });
    }
  }
  await page.evaluate(() => document.body.classList.remove('light'));
  await page.setViewportSize({ width: 412, height: 850 });
  return look(page);
}

test('HP1 Next rehearsal and Next gig: title first and biggest, the name on one line, then when; the same on every phone width, empty and booked, for the leader and a bandmate', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('HP-pat', [], null, CTX), sam = await J.phone('HP-sam', [], null, CTX);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  await J.join(sam, await J.inviteLink(pat.page), 'Sam Rivers', 'sam@example.test', 'Harbor Street Band');
  for (const s of [pat, sam]) { await J.openTab(s.page, 'home', '#oot-twin .oot-pill-gig[data-state="none"]'); }
  if (process.env.OOT_FONTS_DIR) for (const s of [pat, sam]) {
    const face = (w, n) => `@font-face{font-family:'Exo 2';font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(process.env.OOT_FONTS_DIR, n)).toString('base64')})}`;
    await s.page.addStyleTag({ content: face('100 500', 'Exo2400.woff2') + face(600, 'Exo2600.woff2') + face('700 900', 'Exo2700.woff2') }); await s.page.waitForTimeout(800);
  }
  let P = await check(pat.page, 'empty');
  assert.deepEqual(P.map((p) => p.lines[0].text), ['NO REHEARSAL', 'NO GIG YET']);
  // Every rotating line fits whole, on the narrowest phone.
  await pat.page.setViewportSize({ width: 360, height: 850 });
  const cut = await pat.page.evaluate(() => { const m = document.querySelector('#oot-twin .oot-pill-gig .op-m'), was = m.textContent; const r = document.createRange(), bad = OOT_NO_GIG_LINES.filter((l) => { m.textContent = l; r.selectNodeContents(m); return r.getBoundingClientRect().width > m.getBoundingClientRect().width + 0.6; }); m.textContent = was; return bad; });
  assert.deepEqual(cut, [], 'no-gig lines cut off at 360');
  await pat.page.setViewportSize({ width: 412, height: 850 });

  await J.addRehearsal(pat.page, { months: 1, day: 23, title: 'Run-through for the New Year’s Eve show', loc: 'Garage', start: '12:30', end: '2:30' });
  await J.addGig(pat.page, { months: 1, day: 24, name: 'New Year’s Eve at The Anchor Taproom', venue: 'The Anchor Taproom', loadin: '10:30', settime: '11:30' });
  await J.openTab(pat.page, 'home', '#oot-twin');
  for (const s of [pat, sam]) { await s.page.waitForSelector('#oot-twin .oot-pill-reh[data-state="one"]', { timeout: 20000 }); await s.page.waitForSelector('#oot-twin .oot-pill-gig[data-state="one"]', { timeout: 20000 }); }
  P = await check(pat.page, 'booked');
  assert.deepEqual(P.map((p) => p.lines[0].text), ['NEXT REHEARSAL', 'NEXT GIG']);
  assert.ok(P.every((p) => p.lines[1].cut), 'a long name ends in … on its one line');
  const Q = await check(sam.page, 'bandmate');
  assert.deepEqual(Q.map((p) => p.lines.map((l) => l.text)), P.map((p) => p.lines.map((l) => l.text)), 'Sam sees the same');
  // Tapping opens it with the whole name.
  await sam.page.locator('#oot-twin .oot-pill-gig').tap();
  await sam.page.waitForFunction(() => [...document.querySelectorAll('body *')].some((e) => e.childElementCount === 0 && !e.closest('#oot-twin') && /New Year’s Eve at The Anchor Taproom/.test(e.textContent) && e.getClientRects().length), null, { timeout: 15000 });
});
