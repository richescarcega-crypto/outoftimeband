// Browser story TOAST-READ-TIME (Rich, Video 12): a confirmation note stays up long enough to read.
// TT1 Pat (the bandleader) logs a gig's pay. "Pier Street Hall logged. Tap it to mark people paid." (51 characters)
//   is still on screen 4.8 s later (it used to go at 2.5 s; every note now gets at least 5 s) and gone by 9 s.
// TT2 A pointer resting on the note keeps it up past its time; moved off, it goes about 1.5 s later.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the gig is added through Calendar a few days back (as the Help lesson does off camera);
//   - whether the note shows is read (not changed) in the page with getComputedStyle.
// No page.evaluate drives the app, no seeding, no injected sign-in: every write is a tap or typing.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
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

/** Is the note on screen? (read only) */
const showing = (page) => page.evaluate(() => { const t = document.getElementById('app-toast'); if (!t) return false; const c = getComputedStyle(t); return c.display !== 'none' && +c.opacity > 0.5; });
const toastText = (page) => page.locator('#app-toast').textContent();

async function logGig(p, venue) {
  await J.openTab(p, 'pay', '#sc-pay button.ab');
  if (await p.isVisible('#oot-pay-split .ps-close')) await p.click('#oot-pay-split .ps-close');
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  assert.equal(await p.inputValue('#pv'), venue);
  await p.fill('#pg', '600');
  await p.locator('#pg').blur();
  await p.click('#pf button.sb');
  const t = await waitForToast(p, (x) => new RegExp(venue + ' logged').test(x.text));
  return t.at;
}

test('TT1 + TT2 a long confirmation note stays up to be read, and stays while a pointer rests on it', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('TT-pat', [], null, PHONE), p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Lantern Alley Band');
  const d1 = new Date(Date.now() - 3 * 864e5), d2 = new Date(Date.now() - 4 * 864e5);
  await J.addGig(p, { months: months(d1), day: d1.getDate(), name: 'Saturday at the Pier', venue: 'Pier Street Hall', settime: '8:00 PM' });
  await J.closeOverlays(p);
  await J.addGig(p, { months: months(d2), day: d2.getDate(), name: 'Friday on the Porch', venue: 'Back Porch Cafe', settime: '7:00 PM' });
  await J.closeOverlays(p);

  // TT1: read at 4.8 s (the 5 s floor), gone by 9 s.
  const at = await logGig(p, 'Pier Street Hall');
  assert.equal(await toastText(p), 'Pier Street Hall logged. Tap it to mark people paid.', 'wording unchanged');
  await p.waitForTimeout(Math.max(0, at + 4800 - Date.now()));
  assert.equal(await showing(p), true, 'still up at 4.8 s');
  await p.waitForTimeout(Math.max(0, at + 9000 - Date.now()));
  assert.equal(await showing(p), false, 'gone by 9 s');

  // TT2: the next gig's note; the pointer rests on it past its time, then moves off.
  await p.click('#oot-pay-log .ps-close').catch(() => {});
  const at2 = await logGig(p, 'Back Porch Cafe');
  await p.waitForFunction(() => +getComputedStyle(document.getElementById('app-toast')).opacity > 0.9);
  const box = await p.locator('#app-toast').boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 3 });
  await p.waitForTimeout(Math.max(0, at2 + 9000 - Date.now()));
  assert.equal(await showing(p), true, 'held while the pointer rests on it, past its own time');
  await p.mouse.move(box.x + box.width / 2, box.y - 200, { steps: 3 });   // moves off
  const off = Date.now();
  await p.waitForTimeout(1000);
  assert.equal(await showing(p), true, 'still up 1 s after the pointer left');
  await p.waitForFunction(() => { const c = getComputedStyle(document.getElementById('app-toast')); return c.display === 'none' || +c.opacity < 0.1; }, null, { timeout: 4000 });
  const gone = Date.now() - off;
  assert.ok(gone >= 1400 && gone < 2600, 'gone about 1.5 s after the pointer left: ' + gone + ' ms');
  assert.deepEqual(pageErrors, []);
  await pat.ctx.close();
});
