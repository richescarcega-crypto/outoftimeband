// Browser story TUT-C (VID-5): the lesson "Create your band & invite your musicians", as a new band leader does it.
// Pat Rivera opens Out of Time for the first time: Create an account → Create account → band name → Create my band →
// Home → + Add your logo → Save → Add a band photo → Save → Mates → Invite a musician → who it's for → Create invitation link → Share… / Copy link → the invitation listed
// as Pending. No approval step: the rules let any signed-in account start a band (up to 3), and they run as written.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/create-band/ and tutorials/.
//
// Shortcuts a band leader can't take (named, per CLAUDE.md):
//   - the logo and band photo files are handed to the app's picker (setInputFiles), and the logo's shape and size are
//     set off the narration (Circle, the size slider filled directly); a leader picks files from their phone;
//   - footage only: tap rings, the gold outline, the stand-in navigator.share, the invitation link blurred, and the
//     "Band photo saved" toast hidden (page.evaluate) so it doesn't cover Home.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, PW } from './journeys.mjs';
import { RECORD, lesson, recorder, FOOTAGE, cut, ART } from './tutorial-kit.mjs';
import { waitForToast } from './app-page.mjs';
import path from 'node:path';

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

test('TUT-C Create your band & invite your musicians: a new leader signs up, creates the band with no approval step and sends the first invitation', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  const init = RECORD ? FOOTAGE + '\n' + BLUR : null;
  const pat = await J.phone('TUTC-pat', [], init, L.VCTX);
  pat.t0 = Date.now();   // its recording starts with its page

  // ── Pat: first time in the app ──
  const p = pat.page;
  await p.goto(J.appUrl());
  await J.waitOnb(p, 'welcome');
  if (RECORD) await p.waitForTimeout(800);
  const g1 = R.seg.start(pat, 'pat');
  R.say(pat, 'prep');
  await R.settle();
  R.say(pat, 'welcome'); await R.tap(pat, '#oot-onboard .onb-go-create', 'Create an account', 0.85);
  await J.waitOnb(p, 'create-account');
  await R.settle();
  R.say(pat, 'account');
  await R.type(pat, '#oot-onboard .onb-name', 'Pat Rivera');
  await R.type(pat, '#oot-onboard .onb-email', 'pat@example.test');
  await R.type(pat, '#oot-onboard .onb-password', PW);
  await R.tap(pat, '#oot-onboard .onb-submit', 'Create account', 0.95);
  await J.waitOnb(p, 'create-band');
  await R.settle();
  R.say(pat, 'band');
  await p.locator('#oot-onboard .onb-band-name').click();
  await R.type(pat, '#oot-onboard .onb-band-name', 'Harbor Street Band');
  await R.tap(pat, '#oot-onboard .onb-create-band', 'Create my band', 0.95);
  await J.waitOnb(p, 'none');
  await J.homeShows(p, 'Harbor Street Band');
  await R.settle();
  R.say(pat, 'home');
  for (const t of ['#tb-home', '#tb-cal', '#tb-band', '#tb-chat']) assert.ok(await p.isVisible(t), t + ' is along the bottom');
  await R.settle();
  // The band's own look: its logo, then its band photo, through the app's own picker (the files handed to it).
  R.say(pat, 'logo');
  await R.tap(pat, '#oot-home-logo .oot-logo-add', 'Add your logo', 0.6);
  await p.waitForSelector('#oot-media .med-file-any', { state: 'attached' });
  await R.settle();
  R.say(pat, 'logo2');
  await p.setInputFiles('#oot-media .med-file-any', path.join(ART, 'harbor-street-logo.png'));
  await p.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await R.tap(pat, '#oot-media .med-shape[data-v="circle"]', 'Circle', 0.9);
  await p.locator('#oot-media .med-place-size').fill('0.7');
  await R.settle();
  R.say(pat, 'logo3');
  await R.tap(pat, '#oot-media .med-save', 'Save', 0.95);
  await waitForToast(p, (t) => t.text === 'Band logo saved');
  await p.waitForSelector('#oot-band-logo');
  await R.settle();
  R.say(pat, 'photo');
  await R.tap(pat, '#oot-home-photo .oot-home-photo-add', 'Add a band photo', 0.5, '#oot-home-photo .oot-home-photo-add b');
  await p.waitForSelector('#oot-media[data-slot="home"]');
  await R.settle();
  R.say(pat, 'photo2');
  await p.setInputFiles('#oot-media .med-file-any', path.join(ART, 'harbor-street-stage.jpg'));
  await p.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await R.tap(pat, '#oot-media .med-save', 'Save', 0.95);
  await waitForToast(p, (t) => t.text.startsWith('Band photo saved'));
  await p.waitForSelector('#oot-home-photo img.oot-home-photo-img');
  if (RECORD) await p.evaluate(() => { const t = document.getElementById('app-toast'); if (t) { t.style.opacity = '0'; t.style.display = 'none'; } });
  await R.show(pat, p.locator('#sc-home .hero'), 0.95);
  await R.settle();
  R.say(pat, 'mates'); await R.tap(pat, '#tb-band', 'Mates', 0.7);
  await p.waitForSelector('#oot-mates-invite .oot-invite-btn');
  await R.settle();
  R.say(pat, 'invite'); await R.tap(pat, '#oot-mates-invite .oot-invite-btn', 'Invite a musician', 0.85);
  await p.waitForSelector('#oot-invite .inv-create');
  await R.settle();
  R.say(pat, 'forwho');
  await p.locator('#oot-invite .inv-for').click();
  await R.type(pat, '#oot-invite .inv-for', 'Dana (drums)');
  await R.tap(pat, '#oot-invite .inv-create', 'Create invitation link', 0.95);
  await p.waitForSelector('#oot-invite .inv-link');
  await R.settle();
  R.say(pat, 'send');
  if (await p.locator('#oot-invite .inv-share').count()) { await R.sameLabel(pat, '#oot-invite .inv-share', 'Share…'); await R.show(pat, p.locator('#oot-invite .inv-share'), 0.3); }
  await R.sameLabel(pat, '#oot-invite .inv-copy', 'Copy link');
  await R.show(pat, p.locator('#oot-invite .inv-copy'), 0.6);
  await R.show(pat, p.locator('#oot-invite .inv-link'), 0.95);
  await R.settle();
  R.say(pat, 'list');
  const pending = p.locator('#oot-invite .inv-row[data-status="pending"]');
  assert.match(await pending.innerText(), /Pending · for Dana \(drums\)/);
  await R.show(pat, pending, 0.9);
  await R.settle();
  await R.closing(pat, 'end', p.locator('#oot-invite .inv-create'));
  R.seg.end(g1, pat);
  await p.click('#oot-invite .inv-close');
  const patBands = Object.values(await listDocs(testEnv, 'bands')).filter((b) => b.name === 'Harbor Street Band');
  assert.equal(patBands.length, 1, 'the new leader made exactly one band');

  R.allQuotedChecked();

  for (const s of [pat]) assert.deepEqual(await s.page.evaluate(() => window.__forbiddenSeen.slice()), [], 'nothing of another band');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  const vp = RECORD ? await p.video().path() : null;
  await pat.ctx.close();
  if (RECORD) cut(L, { pat: vp }, R.cues, [g1]);
});
