// Browser story TUT-C (VID-5): the lesson "Create your band & invite your musicians", as a new band leader does it.
// Jo Marsh opens Out of Time for the first time: Create an account → Create account → (Jo's account is approved to
// start a band) → band name → Create my band → Home → Mates → Invite a musician → who it's for → Create invitation
// link → Share… / Copy link → the invitation listed as Pending. Then a band moved over from the original app: Pat opens
// Mates ⋮ → Musicians from the original app → Invite Ed; Ed joins and says it's him; Pat taps Yes, that's Ed → Link this account to Ed Brooks? → Link account.
// The rules run with the real band-start gate: Jo's band is created only because Jo was approved.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/create-band/ and tutorials/.
//
// Shortcuts a band leader can't take (named, per CLAUDE.md):
//   - CONSOLE STAND-IN: Jo and Pat are approved to start a band (bandStarters/<uid>, as Rich adds it in the Firebase
//     console), right after their accounts exist;
//   - SEEDED: Pat's band's roster entry for Ed Brooks is written straight into the band (rules off), standing in for
//     the band's copy from the original app; Pat's band itself is made off camera through the app's own sign-up;
//   - Ed's joining happens off camera through the app's own screens (that's the musician's lesson); his link is
//     handed from Pat's phone to Ed's by the test;
//   - footage only: tap rings, the gold outline, the stand-in navigator.share, the invitation link blurred.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, seed, listDocs, approveBandStarter, uidForEmail } from './emulator-helpers.mjs';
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

test('TUT-C Create your band & invite your musicians: an approved leader signs up, creates the band, sends the first invitation; a moved-over band invites Ed from its roster and confirms him', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules({ bandStartGate: true })); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  const init = RECORD ? FOOTAGE + '\n' + BLUR : null;
  const jo = await J.phone('TUTC-jo', [], init, L.VCTX);
  jo.t0 = Date.now();   // its recording starts with its page
  const ed = await J.phone('TUTC-ed');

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
  await approveBandStarter(testEnv, await uidForEmail('jo@example.test', PW));   // CONSOLE STAND-IN
  await R.settle();
  R.say(jo, 'band');
  await p.locator('#oot-onboard .onb-band-name').click();
  await R.type(jo, '#oot-onboard .onb-band-name', 'Lantern Road');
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

  // ── Off camera: Pat's band, moved over from the original app (Ed is on its roster). ──
  // Pat's phone opens now: a page's recording has no frames while it sits unused, so a phone opened earlier
  // would have a shorter recording than its clock and the cut would miss Pat's part.
  const pat = await J.phone('TUTC-pat', [], init, L.VCTX);
  pat.t0 = Date.now();
  await pat.page.goto(J.appUrl());
  await J.waitOnb(pat.page, 'welcome');
  await pat.page.click('#oot-onboard .onb-go-create');
  await J.waitOnb(pat.page, 'create-account');
  await J.createAccount(pat.page, 'Pat Rivera', 'pat@example.test');
  await J.waitOnb(pat.page, 'create-band');
  await approveBandStarter(testEnv, await uidForEmail('pat@example.test', PW));   // CONSOLE STAND-IN
  await pat.page.fill('#oot-onboard .onb-band-name', 'Harbor Street Band');
  await pat.page.click('#oot-onboard .onb-create-band');
  await J.waitOnb(pat.page, 'none');
  const band = await pat.page.evaluate(() => _ootBandIdNow());   // read-only probe
  await seed(testEnv, [[`bands/${band}/members/r968-2`, { name: 'Ed Brooks', inst: 'Bass', status: 'active', sample: true, r968Id: 2 }]]);   // SEEDED
  await pat.page.reload(); await J.homeShows(pat.page, 'Harbor Street Band');
  await J.openTab(pat.page, 'band', '#band-roster-menu-btn');
  assert.match(await pat.page.innerText('#ml .mc:has-text("Ed Brooks") .mbr-role'), /^Not joined yet$/i);
  if (RECORD) await pat.page.waitForTimeout(800);

  const pp = pat.page;
  const g2 = R.seg.start(pat, 'pat');
  R.say(pat, 'r968');
  await R.quick(pat, pp.locator('#band-roster-menu-btn'));
  await R.tap(pat, '#band-roster-action-sheet .rm-r968', 'Musicians from the original app', 0.9, pp.locator('#band-roster-action-sheet .rm-r968 .songs-sheet-btn-label'));
  await pp.waitForSelector('#oot-r968-links .r968-row[data-n="2"][data-state="not-invited"]');
  await R.settle();
  R.say(pat, 'r968inv');
  await R.tap(pat, '#oot-r968-links .r968-row[data-n="2"] .r968-invite', 'Invite Ed', 0.45);
  const link = await pp.locator('#oot-r968-links .r968-link').inputValue();
  assert.match(await pp.innerText('#oot-r968-links .r968-row[data-n="2"] .r968-history'), /When Ed joins and you confirm their account, Ed's existing band history from the original app is connected to it\./);
  await R.settle();
  R.seg.end(g2, pat);
  await pp.click('#oot-r968-links .r968-close');

  // Off camera: Ed joins with his link and says it's him (the musician's lesson shows this).
  await ed.page.goto(link);
  await J.waitOnb(ed.page, 'invite');
  await ed.page.click('#oot-onboard .onb-go-create');
  await J.waitOnb(ed.page, 'create-account');
  await J.createAccount(ed.page, 'Ed Brooks', 'ed@example.test');
  await J.waitOnb(ed.page, 'join');
  await ed.page.click('#oot-onboard .onb-join');
  await J.waitOnb(ed.page, 'r968-claim');
  await ed.page.click('#oot-onboard .onb-r968-yes');
  await J.waitOnb(ed.page, 'none');

  // Pat: Mates ⋮ → Musicians from the original app shows Ed waiting.
  await pp.click('#band-roster-menu-btn');
  await pp.locator('#band-roster-action-sheet .rm-r968').click();
  await pp.waitForSelector('#oot-r968-links .r968-row[data-n="2"][data-state="claimed"]', { timeout: 15000 });
  if (RECORD) await pp.waitForTimeout(700);
  const g3 = R.seg.start(pat, 'pat');
  R.say(pat, 'r968ok');
  await R.tap(pat, '#oot-r968-links .r968-row[data-n="2"] .r968-confirm', "Yes, that's Ed", 0.3);
  await pp.waitForSelector('#app-confirm-ok', { state: 'visible' });
  // A link, not a delete: the account and the roster entry being matched, a normal Link account button and Cancel.
  assert.equal(await pp.innerText('#app-confirm-title'), 'Link this account to Ed Brooks?');
  assert.equal(await pp.innerText('#app-confirm .lk-acct'), 'Ed Brooks', 'the account');
  assert.equal(await pp.innerText('#app-confirm .lk-roster'), 'Ed Brooks', 'the roster entry');
  assert.match(await pp.innerText('#app-confirm .lk-pair'), /Roster entry from the original app[\s\S]*Bass/);
  assert.equal(await pp.isVisible('#app-confirm-icon'), false, 'no trash icon');
  assert.notEqual(await pp.$eval('#app-confirm-ok', (b) => getComputedStyle(b).backgroundColor), 'rgb(255, 71, 87)', 'not red');
  assert.match(await pp.innerText('#app-confirm-cancel'), /^cancel$/i);
  await R.tap(pat, '#app-confirm-ok', 'Link account', 0.7);
  await pp.waitForSelector('#oot-r968-links .r968-row[data-n="2"][data-state="confirmed"], #oot-r968-links .r968-row[data-n="2"][data-state="linked"]', { timeout: 15000 });
  await R.settle();
  R.seg.end(g3, pat);
  R.allQuotedChecked();

  const links = Object.values(await listDocs(testEnv, `bands/${band}/r968Links`));
  assert.equal(links.length, 1, 'one link, on Ed\'s roster entry');
  assert.equal(links[0].r968Id, 2);
  assert.notEqual(links[0].status, 'claimed', 'Pat confirmed it');
  const eds = Object.values(await listDocs(testEnv, `bands/${band}/memberships`)).filter((m) => m.displayName === 'Ed Brooks');
  assert.equal(eds.length, 1, 'Ed is in the band once');
  for (const s of [jo, pat]) assert.deepEqual(await s.page.evaluate(() => window.__forbiddenSeen.slice()), [], 'nothing of another band');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  const vj = RECORD ? await p.video().path() : null, vp = RECORD ? await pp.video().path() : null;
  await jo.ctx.close(); await pat.ctx.close(); await ed.ctx.close();
  if (RECORD) cut(L, { jo: vj, pat: vp }, R.cues, [{ card: 'prep' }, g1, { card: 'card1' }, g2, g3, { card: 'end' }]);
});
