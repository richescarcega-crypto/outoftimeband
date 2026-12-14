// TOAST-CLEAR (Dec 13, from the GUEST-UI pictures, where "You joined Harbor Street Band." was still up long after the
// join): the join toast clears by itself, on the real clock with no init script (as a person sees it) and with the
// lessons' frozen-clock init script. Both pass (Dec 13), so the stuck toast came from that test's own steps.
// Fictional band, emulators only. Shortcuts a customer can't take: the band is set up off camera (harborStreet);
// the invite link is read off Pat's phone (J.inviteLink); the toast's state is read with page.evaluate.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { lesson, harborStreet, clockScript, CLOCK, CAST, CTX2, BAND } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('sub-gig', { v2: true });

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

const state = (page) => page.evaluate(() => {
  const t = document.getElementById('app-toast'); if (!t) return 'none';
  const cs = getComputedStyle(t);
  return (cs.display === 'none' || cs.opacity === '0' || t.style.opacity === '0') ? 'hidden' : 'up: ' + t.textContent.trim();
});

for (const [name, initOf] of [['real clock, no init script', () => null], ['the lessons\' init script (L.INIT)', () => L.INIT]]) {
  test('TOAST-CLEAR the join toast clears by itself: ' + name, { timeout: 300000 }, async () => {
    await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
    const init = clockScript(CLOCK);
    const pat = await J.phone('TC-pat', [], init, CTX2), p = pat.page;
    const sam = await J.phone('TC-sam', [], init, CTX2);
    await harborStreet(J, pat, sam, { init });
    await sam.ctx.close();
    const rosa = await J.phone('TC-rosa', [], initOf(), CTX2), rp = rosa.page;
    await J.join(rosa, await J.inviteLink(p), CAST.rosa.name, CAST.rosa.email, BAND);
    const seen = [];
    for (let i = 0; i < 24; i++) { seen.push((await state(rp)).slice(0, 40)); await rp.waitForTimeout(500); }
    const mouse = await rp.evaluate(() => window.__lastPointer || null);
    console.log('[TOAST-CLEAR ' + name + ']', JSON.stringify(seen), 'pointer', JSON.stringify(mouse));
    assert.ok(seen.some((x) => /^up: You joined/.test(x)), 'the join toast shows');
    assert.equal(seen[seen.length - 1], 'hidden', 'and it has cleared 12 s later');
  });
}
