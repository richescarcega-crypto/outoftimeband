// Browser story GD-PAYME ("Show me" How to pay me): Pat starts Harbor Street Band and invites Sam. On Sam's phone the
// walkthrough: Pay ⋮ → How to pay me → his Venmo → Venmo preferred → Save → ⋮ → How to pay me again, ending on the
// saved Venmo. What Pat's band now holds for Sam is read back from the emulator.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the account and band are made through the app's own sign-up in the emulator; the invitation link is handed from
//     Pat's phone to Sam's by the test (a person would text it);
//   - the saved handle is read straight from the emulator (listDocs), where Pat would see it in Settle up;
//   - the voice clips are counted from the browser's requests; page.evaluate otherwise only reads positions and colours.
// OOT_GD_SHOTS=<dir> saves every step at 390×844 into <dir>/pay-me/.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { CTX, guideSteps, openShowMe, onStep, goControls, cardNotRed, listenVoice, guideEnded } from './guide-walk.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Street Band';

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

test('GD-PAYME Show me: Sam saves how to pay him (Venmo, preferred), step by step, and it ends on the saved Venmo', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('GDP-pat', [], null, CTX), p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const link = await J.inviteLink(p);
  const sam = await J.phone('GDP-sam', [], null, CTX), sp = sam.page;
  const voice = listenVoice(sp);
  await J.join(sam, link, 'Sam Rivers', 'sam@example.test', BAND);

  const G = guideSteps('pay-me'), S = G.steps.map((x) => x.text);
  assert.equal(G.steps.length, 8);
  assert.ok(await openShowMe(J, sp, 'start', 'pay-me'), 'Tell the band how to pay you is listed in Help under Your first steps (START-HERE, Dec 25)');
  assert.equal((await sp.innerText('#oot-guide .gd-step')).trim().toUpperCase(), 'TELL THE BAND HOW TO PAY YOU · STEP 1 OF 8', 'the card has Help\'s title (START-HERE)');
  await onStep(sp, 'pay-me', 1, S[0]);
  assert.ok(await sp.locator('#sc-pay.on').count(), 'it went to Pay, as a person would');
  await sp.click('#pay-menu-btn');
  await onStep(sp, 'pay-me', 2, S[1]);
  await sp.click('#pay-action-sheet .pay-menu-handles');
  await onStep(sp, 'pay-me', 3, S[2], { light: true });
  await sp.fill('#oot-pay-handles .hp-venmo', '@sam-rivers-fictional');
  await sp.click('#oot-guide .gd-go');   // Next
  await onStep(sp, 'pay-me', 4, S[3]);
  await sp.click('#oot-pay-handles .hp-prefer button[data-m="venmo"]');
  await onStep(sp, 'pay-me', 5, S[4]);
  const reds = await goControls(sp, 'GD-PAYME', ['#oot-pay-handles .hp-save']);
  await sp.click('#oot-pay-handles .hp-save');
  await waitForToast(sp, (t) => t.text === 'Saved: how to pay you');
  await onStep(sp, 'pay-me', 6, S[5]);
  await sp.click('#pay-menu-btn');
  await onStep(sp, 'pay-me', 7, S[6]);
  await sp.click('#pay-action-sheet .pay-menu-handles');
  await onStep(sp, 'pay-me', 8, S[7]);
  assert.equal(await sp.inputValue('#oot-pay-handles .hp-venmo'), 'sam-rivers-fictional', 'it ends on the saved Venmo');
  assert.equal(await sp.getAttribute('#oot-pay-handles .hp-prefer button[data-m="venmo"]', 'aria-pressed'), 'true');
  await cardNotRed(sp);
  await sp.click('#oot-guide .gd-go');
  await guideEnded(sp);
  assert.deepEqual([...new Set(voice)], [1, 2, 3, 4, 5, 6, 7, 8].map((n) => 'pay-me/' + n), voice.join(' '));

  // What the band holds for Sam (Pat sees it when he settles up).
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const h = Object.values(await listDocs(testEnv, `bands/${B}/payHandles`));
  assert.deepEqual(h.map((x) => [x.venmo, x.prefer]), [['sam-rivers-fictional', 'venmo']]);
  assert.deepEqual(reds, [], 'Save is not red');
});

test('GD-PAYME-SUB Show me: a sub who has no Pay tab yet gets there through Mates', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('GDPS-pat', [], null, CTX), p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const rosa = await J.phone('GDPS-rosa', [], null, CTX), rp = rosa.page;
  const voice = listenVoice(rp);
  await J.join(rosa, await J.inviteLink(p), 'Rosa Diaz', 'rosa@example.test', BAND);
  // Pat makes Rosa a sub: Mates → Rosa's ⋮ → Change role → Guest.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.locator('#ml [data-mid]', { hasText: 'Rosa Diaz' }).first().locator('.oot-pop-kebab').click();
  await p.locator('.cal-ev-menu .mbr-role-item').click();
  await p.locator('#oot-roles .roles-row', { hasText: 'Rosa Diaz' }).locator('.roles-set[data-role="guest"]').click();
  await rp.waitForSelector('#tabs #tb-pay', { state: 'hidden', timeout: 20000 });

  const S = guideSteps('pay-me').steps.map((x) => x.text);
  assert.ok(await openShowMe(J, rp, 'start', 'pay-me'), 'a sub is offered the lesson');
  await onStep(rp, 'pay-me', 1, 'Tap ⋮ for the Mates options.');
  assert.ok(await rp.locator('#sc-band.on').count(), 'it went to Mates');
  await rp.click('#band-roster-menu-btn');
  await onStep(rp, 'pay-me', 2, S[1]);
  await rp.click('#band-roster-action-sheet .rm-payme');
  await onStep(rp, 'pay-me', 3, S[2]);
  await rp.fill('#oot-pay-handles .hp-venmo', '@rosa-diaz-fictional');
  await rp.click('#oot-guide .gd-go');
  await onStep(rp, 'pay-me', 4, S[3]);
  await rp.click('#oot-pay-handles .hp-prefer button[data-m="venmo"]');
  await onStep(rp, 'pay-me', 5, S[4]);
  await rp.click('#oot-pay-handles .hp-save');
  await waitForToast(rp, (t) => t.text === 'Saved: how to pay you');
  await onStep(rp, 'pay-me', 6, S[5]);
  await rp.click('#band-roster-menu-btn');
  await onStep(rp, 'pay-me', 7, S[6]);
  await rp.click('#band-roster-action-sheet .rm-payme');
  await onStep(rp, 'pay-me', 8, S[7]);
  assert.equal(await rp.inputValue('#oot-pay-handles .hp-venmo'), 'rosa-diaz-fictional', 'it ends on the saved Venmo');
  await rp.click('#oot-guide .gd-go');
  await guideEnded(rp);
  assert.ok(voice.includes('profile-photo/1') && !voice.includes('pay-me/1'), 'the voice says Mates, not Pay: ' + voice.join(' '));
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  assert.deepEqual(Object.values(await listDocs(testEnv, `bands/${B}/payHandles`)).map((x) => x.venmo), ['rosa-diaz-fictional']);
});
