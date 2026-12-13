// Browser story TUT-2BAND (TUT-RECUT lesson 7a, new, Dec 12): "Start or join a second band, and switch between them",
// in template 2, paced by tutorial-paced.mjs, on Sam's phone, with the same taps as its Show me walkthrough
// (js/guides/second-band.js). Harbor Street Band has its five people, logo and band photo (off camera).
// Sam: Harbor Street Band's Home → ⋮ → Create another band → "The Low Tide Trio" → Create my band → the new band's Home
// (bare: it was made a moment ago; joining instead is one line) → Switch → Harbor Street Band → its Home again.
// It also proves one account holds both bands: Sam owns the new band and is still a musician in Harbor Street Band.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test; Ed, Jo and Dana join on phones closed straight after;
//   - the band's logo and photo are handed to the app's pickers (setInputFiles), off camera;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, BAND, CAST } from './tutorial-kit.mjs';
import { paced } from './tutorial-paced.mjs';
import { band, homeHasArt, keepCut, held, toastTap } from './tutorial-recut.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('second-band', { v2: true });
const TRIO = 'The Low Tide Trio';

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

test('TUT-2BAND A second band: Sam starts The Low Tide Trio from Home ⋮, then switches back to Harbor Street Band', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  const pat = await J.phone('TUT2B-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const sam = await J.phone('TUT2B-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  sp.on('dialog', (x) => x.dismiss().catch(() => {}));
  await band(J, pat, ['sam', 'ed', 'jo', 'dana'], { sam });
  await J.openTab(sp, 'home', '#home-menu-btn');
  await homeHasArt(sp);
  if (RECORD) await sp.waitForTimeout(6500);   // the "joined" toast has gone

  const g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'hook');   // rules 10 and 18a: a plain question, on Home
  await P.settle(sam);
  R.say(sam, 'dots');   // Home ⋮ is a long menu: the line names only the tap, and the next line names the row tapped (TUTORIAL-STYLE)
  await P.quick(sam, sp.locator('#home-menu-btn'));
  const mk = sp.locator('#home-menu-popup .hm-new-band');
  await mk.waitFor({ state: 'visible' });
  R.say(sam, 'create');
  await P.tap(sam, mk, 'Create another band', mk.locator('.songs-sheet-btn-label'));
  await J.waitOnb(sp, 'create-band');
  R.say(sam, 'name');
  await sp.locator('#oot-onboard .onb-band-name').click();
  await R.type(sam, '#oot-onboard .onb-band-name', TRIO);
  await held(R, sam, '#oot-onboard .onb-band-name');   // the finished entry, ringed
  // The app's welcome note (with what to do next) is said while it's up, ringed (TOAST-HELD).
  R.seg.badgeAtNextTap(g, sam, "BANDLEADER · Sam's phone");   // from Create my band on, Sam leads The Low Tide Trio (Owner)
  await toastTap(R, P, sam, '#oot-onboard .onb-create-band', 'Create my band', 'welcome', /^Welcome to The Low Tide Trio! Invite your first bandmate from Mates\.$/);
  await J.waitOnb(sp, 'none');
  await J.homeShows(sp, TRIO);
  R.say(sam, 'newhome');
  await P.show(sam, sp.locator('#sc-home .hero-tagline'));
  await P.settle(sam);
  R.say(sam, 'joining');
  await P.show(sam, sp.locator('#oot-band-bar'));
  await P.settle(sam);
  R.say(sam, 'switch');
  await P.tap(sam, '#oot-band-bar .bb-switch', 'Switch');
  await J.waitOnb(sp, 'choose-band');
  const hsb = sp.locator('#oot-onboard .onb-band', { hasText: BAND });
  R.say(sam, 'pick');
  R.seg.badgeAtNextTap(g, sam, "BANDMATE · Sam's phone");   // from the Harbor Street Band tap on, where Sam plays bass (never BANDLEADER on its Home)
  await P.tap(sam, hsb, BAND, hsb.locator('b'));
  await J.waitOnb(sp, 'none');
  await J.homeShows(sp, BAND);
  await homeHasArt(sp);
  R.say(sam, 'back');
  await P.show(sam, sp.locator('#oot-band-logo'));
  await P.settle(sam);
  // Rich (request 131): being removed from one band leaves the others as they were; the band bar's Switch, where they are, is ringed.
  R.say(sam, 'removed');
  await P.show(sam, sp.locator('#oot-band-bar .bb-switch'));
  await P.settle(sam);
  R.say(sam, 'next');
  await P.settle(sam);
  await P.hold(sam, 1500);
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-2BAND taps]', JSON.stringify(P.taps()));

  const bands = await listDocs(testEnv, 'bands');
  const trio = Object.entries(bands).find(([, b]) => b.name === TRIO), hs = Object.entries(bands).find(([, b]) => b.name === BAND);
  assert.ok(trio && hs, 'both bands exist');
  const role = async (id) => Object.values(await listDocs(testEnv, `bands/${id}/memberships`)).filter((m) => m.displayName === CAST.sam.name).map((m) => m.role);
  assert.deepEqual(await role(trio[0]), ['owner'], 'Sam owns the new band');
  assert.deepEqual(await role(hs[0]), ['member'], 'and is still a musician in Harbor Street Band');
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));
  const vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { sam: vs }, R);
  if (RECORD) console.log('[TUT-2BAND cut]', JSON.stringify(cut2(L, { sam: vs }, R.cues, R.segs)));
});
