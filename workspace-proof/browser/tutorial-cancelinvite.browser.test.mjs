// Browser story TUT-CANCELINV (request 141, Dec 13: one of three lessons split from roles): "Cancel an invitation", in
// template 2, paced by tutorial-paced.mjs, on Pat's phone and Lee Chen's. Harbor Street Band has its five people, logo
// and band photo, set up off camera, and Pat has made an invitation for Lee Park (keys) that went to Lee Chen by mistake.
// Pat: Home (the question, the mix-up) → Mates → Mates ⋮ → Invite a musician → Lee Park's Pending row → Cancel invitation
// → the dialog → Cancel invitation (the toast). Lee Chen's phone: the link now says "This invitation was canceled".
// Pat: a pointer to Invite your musicians → X → Next.
// It also proves the invitation is stored as revoked and that the link no longer lets anyone join.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the band is made off camera through the app's screens (band()): the invitation links are handed between phones by
//     the test; Sam, Ed, Jo and Dana join on phones closed straight after;
//   - Lee Park's invitation is made off camera through Mates ⋮ → Invite a musician → Create invitation link;
//   - the link is handed to Lee Chen's phone by the test (page.goto), as if opened from Pat's text;
//   - Lee Chen is a fictional outsider; the whose-phone badge is added to the cast by this test, at run time;
//   - the band's logo and photo are handed to the app's pickers (setInputFiles), off camera;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, badges in the cut (toasts are never hidden: each is said while up).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, CAST } from './tutorial-kit.mjs';
import { paced } from './tutorial-paced.mjs';
import { band, homeHasArt, keepCut, held, toastTap } from './tutorial-recut.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('cancel-invite', { v2: true });
const WRONG = 'Lee Park, keys';   // Rich (request 104): Lee Park (keys) and Lee Chen (a friend)
const CHEN = { name: 'Lee Chen', email: 'leechen@example.test', badge: "FRIEND · Lee Chen's phone", bg: '0x8a94a6', ink: '0xffffff' };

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

test('TUT-CANCELINV Pat cancels the invitation that went to the wrong Lee; the link says it was canceled', { timeout: 480000 }, async () => {
  CAST.chen = CAST.chen || CHEN;   // SHORTCUT: the fictional outsider's badge, added at run time (CAST itself is unchanged)
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  const pat = await J.phone('TUTCI-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const chen = await J.phone('TUTCI-chen', [], L.INIT, L.VCTX);
  chen.t0 = Date.now();
  const c = chen.page;
  await band(J, pat, ['sam', 'ed', 'jo', 'dana']);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  // Off camera, through the app: Pat's invitation for Lee Park.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.click('#band-roster-menu-btn');
  await p.locator('#band-roster-action-sheet .rm-invite').click();
  await p.waitForSelector('#oot-invite .inv-create');
  await p.fill('#oot-invite .inv-for', WRONG);
  await p.click('#oot-invite .inv-create');
  await p.waitForSelector('#oot-invite .inv-link');
  const link = await p.inputValue('#oot-invite .inv-link');
  await p.click('#oot-invite .inv-close');
  await p.waitForSelector('#oot-invite', { state: 'detached' });
  await J.openTab(p, 'home', '#home-menu-btn');
  await homeHasArt(p);
  if (RECORD) await p.waitForTimeout(6500);   // the setup toasts have gone

  // ── Pat: the mix-up, then the invitation canceled. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'hook');
  await P.settle(pat);
  R.say(pat, 'lee');
  await P.settle(pat);
  R.say(pat, 'oops');
  await P.settle(pat);
  R.say(pat, 'hook2');
  await P.tap(pat, '#tb-band', 'Mates');
  await p.waitForSelector('#band-roster-menu-btn', { state: 'visible' });
  R.say(pat, 'dots');
  await P.quick(pat, p.locator('#band-roster-menu-btn'));
  const inv = p.locator('#band-roster-action-sheet .rm-invite');
  await inv.waitFor({ state: 'visible', timeout: 10000 });
  await P.settle(pat);
  R.say(pat, 'invite');
  await P.tap(pat, inv, 'Invite a musician', inv.locator('.songs-sheet-btn-label'));
  const lee = p.locator('#oot-invite .inv-row[data-status="pending"]', { hasText: WRONG });
  await lee.waitFor({ timeout: 15000 });
  assert.match(flat(await lee.innerText()), /^Pending · for Lee Park, keys/);
  R.say(pat, 'pending');
  await P.show(pat, lee);
  await P.settle(pat);
  R.say(pat, 'cancel');
  await P.tap(pat, lee.locator('.inv-revoke'), 'Cancel invitation');
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(flat(await p.innerText('#app-confirm')), /Cancel the invitation for Lee Park, keys\?/);
  assert.equal(flat(await p.innerText('#app-confirm-ok')), 'Cancel invitation', 'the dialog button the line names');
  R.say(pat, 'confirm');
  await held(R, pat, '#app-confirm-card');
  await toastTap(R, P, pat, '#app-confirm-ok', 'Cancel invitation', 'canceled', /^Invitation canceled$/);
  await p.locator('#oot-invite .inv-row[data-status="pending"]', { hasText: WRONG }).waitFor({ state: 'detached', timeout: 15000 });
  R.seg.end(g, pat);

  // ── Lee Chen's phone: the link no longer works. ──
  await c.goto(link);   // SHORTCUT: the link Pat texted, opened by the test
  const title = c.locator('#oot-onboard .onb-title');
  await title.waitFor({ state: 'visible', timeout: 20000 });
  await c.waitForFunction(() => /canceled/.test((document.querySelector('#oot-onboard .onb-title') || {}).textContent || ''), null, { timeout: 20000 });
  assert.equal(flat(await title.innerText()), 'This invitation was canceled');
  if (RECORD) await c.waitForTimeout(800);
  g = R.seg.start(chen, 'chen');
  await P.hold(chen, 1200);
  R.say(chen, 'chen');
  await P.show(chen, title);
  await P.settle(chen);
  R.seg.end(g, chen);

  // ── Pat: finish the job. ──
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1000);
  R.say(pat, 'newlink');
  await P.settle(pat);
  R.say(pat, 'close');
  await P.quick(pat, p.locator('#oot-invite .inv-close'));
  await p.waitForSelector('#oot-invite', { state: 'detached' });
  await P.settle(pat);
  R.say(pat, 'next');
  await P.settle(pat);
  await P.hold(pat, 1500);
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-CANCELINV taps]', JSON.stringify(P.taps()));

  const invs = Object.values(await listDocs(testEnv, `bands/${B}/invites`));
  assert.deepEqual(invs.filter((i) => i.forName === WRONG).map((i) => i.status), ['revoked']);
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));
  const vp = RECORD ? await p.video().path() : null, vc = RECORD ? await c.video().path() : null;
  await pat.ctx.close(); await chen.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, chen: vc }, R);
  if (RECORD) console.log('[TUT-CANCELINV cut]', JSON.stringify(cut2(L, { pat: vp, chen: vc }, R.cues, R.segs)));
});
