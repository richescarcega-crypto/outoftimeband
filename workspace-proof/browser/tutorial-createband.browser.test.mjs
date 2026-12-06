// Browser story TUT-C (VID-5): the lesson "Create your band & invite your musicians", as a new band leader does it.
// Jo Marsh opens Out of Time for the first time: Create an account → Create account → band name → Create my band →
// "Starting a band is by invitation for now" (Jo isn't approved yet; nothing is created) → Jo's account is approved →
// Back to Create my band → Create my band → Home → Mates → Invite a musician → who it's for → Create invitation link →
// Share… / Copy link → the invitation listed as Pending. The rules run with the real band-start gate.
// (A band moved over from the original app — inviting Ed from its roster and confirming him — is in TUT-M.)
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/create-band/ and tutorials/.
//
// Shortcuts a band leader can't take (named, per CLAUDE.md):
//   - CONSOLE STAND-IN: Jo is approved to start a band (bandStarters/<uid>, as Rich adds it in the Firebase console),
//     off camera, while the "by invitation for now" screen is showing;
//   - footage only: tap rings, the gold outline, the stand-in navigator.share, the invitation link blurred.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs, approveBandStarter, uidForEmail } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, PW } from './journeys.mjs';
import { RECORD, lesson, recorder, FOOTAGE, cut } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('create-band');
const BLUR = `document.addEventListener('DOMContentLoaded', function () { var s = document.createElement('style'); s.textContent = '#oot-invite .inv-link,#oot-r968-links .r968-link{filter:blur(7px)}'; document.head.appendChild(s); });`;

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

test('TUT-C Create your band & invite your musicians: a new leader signs up, is told starting a band needs approval (nothing created), is approved, creates the band and sends the first invitation', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules({ bandStartGate: true })); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  const init = RECORD ? FOOTAGE + '\n' + BLUR : null;
  const jo = await J.phone('TUTC-jo', [], init, L.VCTX);
  jo.t0 = Date.now();   // its recording starts with its page

  // ── Jo: first time in the app ──
  const p = jo.page;
  await p.goto(J.appUrl());
  await J.waitOnb(p, 'welcome');
  if (RECORD) await p.waitForTimeout(800);
  const g1 = R.seg.start(jo, 'jo');
  R.say(jo, 'welcome'); await R.tap(jo, '#oot-onboard .onb-go-create', 'Create an account', 0.85);
  await J.waitOnb(p, 'create-account');
  await R.settle();
  R.say(jo, 'account');
  await R.type(jo, '#oot-onboard .onb-name', 'Jo Marsh');
  await R.type(jo, '#oot-onboard .onb-email', 'jo@example.test');
  await R.type(jo, '#oot-onboard .onb-password', PW);
  await R.tap(jo, '#oot-onboard .onb-submit', 'Create account', 0.95);
  await J.waitOnb(p, 'create-band');
  await R.settle();
  R.say(jo, 'band');
  await p.locator('#oot-onboard .onb-band-name').click();
  await R.type(jo, '#oot-onboard .onb-band-name', 'Lantern Road');
  await R.tap(jo, '#oot-onboard .onb-create-band', 'Create my band', 0.95);
  // Not approved yet: the gate explains, and nothing is created.
  await J.waitOnb(p, 'start-closed');
  await R.settle();
  R.say(jo, 'closed');
  const closed = (await p.innerText('#oot-onboard')).replace(/\s+/g, ' ');
  assert.match(closed, /Starting a band is by invitation for now Out of Time is in a private rollout, so only approved accounts can start a new band\. No band was created\./);
  assert.equal(Object.values(await listDocs(testEnv, 'bands')).length, 0, 'nothing created before approval');
  await R.show(jo, p.locator('#oot-onboard .onb-card, #oot-onboard').first(), 0.6);
  await approveBandStarter(testEnv, await uidForEmail('jo@example.test', PW));   // CONSOLE STAND-IN
  await R.tap(jo, '#oot-onboard .onb-retry-create', 'Back to Create my band', 0.95);
  await J.waitOnb(p, 'create-band');
  await R.settle();
  R.say(jo, 'again');
  assert.equal(await p.inputValue('#oot-onboard .onb-band-name'), 'Lantern Road', 'CREATE-KEEP: the name typed before approval is still there');
  await R.show(jo, p.locator('#oot-onboard .onb-band-name'), 0.5);
  await R.tap(jo, '#oot-onboard .onb-create-band', 'Create my band', 0.95);
  await J.waitOnb(p, 'none');
  await J.homeShows(p, 'Lantern Road');
  await R.settle();
  R.say(jo, 'home');
  for (const t of ['#tb-home', '#tb-cal', '#tb-band', '#tb-chat']) assert.ok(await p.isVisible(t), t + ' is along the bottom');
  await R.settle();
  R.say(jo, 'mates'); await R.tap(jo, '#tb-band', 'Mates', 0.7);
  await p.waitForSelector('#oot-mates-invite .oot-invite-btn');
  await R.settle();
  R.say(jo, 'invite'); await R.tap(jo, '#oot-mates-invite .oot-invite-btn', 'Invite a musician', 0.85);
  await p.waitForSelector('#oot-invite .inv-create');
  await R.settle();
  R.say(jo, 'forwho');
  await p.locator('#oot-invite .inv-for').click();
  await R.type(jo, '#oot-invite .inv-for', 'Dana (drums)');
  await R.tap(jo, '#oot-invite .inv-create', 'Create invitation link', 0.95);
  await p.waitForSelector('#oot-invite .inv-link');
  await R.settle();
  R.say(jo, 'send');
  if (await p.locator('#oot-invite .inv-share').count()) { await R.sameLabel(jo, '#oot-invite .inv-share', 'Share…'); await R.show(jo, p.locator('#oot-invite .inv-share'), 0.3); }
  await R.sameLabel(jo, '#oot-invite .inv-copy', 'Copy link');
  await R.show(jo, p.locator('#oot-invite .inv-copy'), 0.6);
  await R.show(jo, p.locator('#oot-invite .inv-link'), 0.95);
  await R.settle();
  R.say(jo, 'list');
  const pending = p.locator('#oot-invite .inv-row[data-status="pending"]');
  assert.match(await pending.innerText(), /Pending · for Dana \(drums\)/);
  await R.show(jo, pending, 0.9);
  await R.settle();
  R.seg.end(g1, jo);
  await p.click('#oot-invite .inv-close');
  const joBands = Object.values(await listDocs(testEnv, 'bands')).filter((b) => b.name === 'Lantern Road');
  assert.equal(joBands.length, 1, 'the approved leader made exactly one band');

  R.allQuotedChecked();

  for (const s of [jo]) assert.deepEqual(await s.page.evaluate(() => window.__forbiddenSeen.slice()), [], 'nothing of another band');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  const vj = RECORD ? await p.video().path() : null;
  await jo.ctx.close();
  if (RECORD) cut(L, { jo: vj }, R.cues, [{ card: 'prep' }, g1, { card: 'end' }]);
});
