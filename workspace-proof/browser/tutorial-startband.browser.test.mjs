// Browser story TUT-START (TUT-RECUT lesson 3, Dec 12): "Create your band", in template 2, paced by tutorial-paced.mjs,
// on Pat's phone. Made from create-band 1–5: Pat opens Out of Time for the first time → Create an account → Create
// account → band name → Create my band → the new band's Home. It stops there: inviting, the logo and the band photo are
// their own lessons. The only lesson whose Home has no logo or photo (TUT-RECUT rule 7): the band is a minute old.
// It also proves there is no approval step: the account starts the band, and is its owner.
//
// Shortcuts a bandleader can't take (named, per CLAUDE.md):
//   - the phone's clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, PW } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, BAND, CAST } from './tutorial-kit.mjs';
import { keepCut, held, toastLine } from './tutorial-recut.mjs';
import { paced } from './tutorial-paced.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('start-band', { v2: true });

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

test('TUT-START Create your band: a new leader signs up and starts the band, with no approval step, and lands on its Home', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  const pat = await J.phone('TUTSB-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  await p.goto(J.appUrl());
  await J.waitOnb(p, 'welcome');
  if (RECORD) await p.waitForTimeout(800);

  const g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'prep');
  await P.settle(pat);
  R.say(pat, 'welcome');
  await P.tap(pat, '#oot-onboard .onb-go-create', 'Create an account');
  await J.waitOnb(p, 'create-account');
  R.say(pat, 'account');
  await R.type(pat, '#oot-onboard .onb-name', CAST.pat.name);
  await held(R, pat, '#oot-onboard .onb-name');   // the finished entry, ringed
  await R.type(pat, '#oot-onboard .onb-email', CAST.pat.email);
  await held(R, pat, '#oot-onboard .onb-email');   // the finished entry, ringed
  await R.type(pat, '#oot-onboard .onb-password', PW);
  await held(R, pat, '#oot-onboard .onb-password');   // the finished entry, ringed
  await P.tap(pat, '#oot-onboard .onb-submit', 'Create account');
  await J.waitOnb(p, 'create-band');
  R.say(pat, 'band');
  await p.locator('#oot-onboard .onb-band-name').click();
  await R.type(pat, '#oot-onboard .onb-band-name', BAND);
  await held(R, pat, '#oot-onboard .onb-band-name');   // the finished entry, ringed
  await held(R, pat, '#oot-onboard .onb-my-name');   // style: what's already filled in is named and ringed
  await P.tap(pat, '#oot-onboard .onb-create-band', 'Create my band');
  await J.waitOnb(p, 'none');
  await toastLine(R, P, pat, 'made', /^Welcome to Harbor Street Band! Invite your first bandmate from Mates\.$/);   // Rich: said while it's up
  await J.homeShows(p, BAND);
  R.say(pat, 'home');
  for (const t of ['#tb-home', '#tb-cal', '#tb-band', '#tb-chat']) assert.ok(await p.isVisible(t), t + ' is along the bottom');
  await P.show(pat, p.locator('#tb-home').locator('xpath=..'));
  await P.settle(pat);
  R.say(pat, 'overview');   // Rich: every note on screen is spoken about
  await P.show(pat, p.locator('#oot-newhere .nh-go'));
  await P.settle(pat);
  R.say(pat, 'next');
  await P.settle(pat);
  await P.hold(pat, 1500);
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-START taps]', JSON.stringify(P.taps()));

  const bands = Object.values(await listDocs(testEnv, 'bands')).filter((b) => b.name === BAND);
  assert.equal(bands.length, 1, 'the new leader made exactly one band');
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));
  const vp = RECORD ? await p.video().path() : null;
  await pat.ctx.close();
  if (RECORD) keepCut(L, { pat: vp }, R);
  if (RECORD) console.log('[TUT-START cut]', JSON.stringify(cut2(L, { pat: vp }, R.cues, R.segs)));
});
