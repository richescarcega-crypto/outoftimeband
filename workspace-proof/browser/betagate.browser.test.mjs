// Browser story GATE1: the private beta's essentials, before outside bands are invited (protection plan, part 6).
// Two fictional bands (Harbor Street Band, Velvet Static Trio), an ordinary member (Sam), a tester Rich removes
// (Lee), a bandleader who had accepted the old opt-in notice (Pat), and Rich's administrator account.
// Proves, through the app's own screens:
//   1. each musician sees one short notice (name, band, screens, features, time; never message text, pay amounts,
//      contacts, location or recordings) and joins or declines for themselves — a bandleader can't for everyone;
//   2. an existing tester who accepted the old notice sees the new terms before anything new is collected;
//   3. activity is collected only after Join beta, and only Rich's administrator account can read it by name;
//   4. one band can't reach the other's data;
//   5. revoking a tester closes the band on their already-signed-in phone, and the server refuses its reads and
//      writes from that phone; removing a band does the same for all its musicians; Leave the beta works.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - Rich's betaAdmins document is created directly in the emulator (his Firebase console step);
//   - Pat's earlier answer to the old opt-in notice (notice 1) is written directly, standing in for a tester who
//     said yes on the previous staging build;
//   - the band codes are copied from the leaders' phones by the test (a leader would text them to Rich);
//   - the stored activity is read with rules disabled (an auditor's read, not an app path);
//   - "a tampered or out-of-date phone": page.evaluate calls the app's own Firestore connection (db) to read and
//     write band data directly, as a modified phone could, to show the server refuses it — not something a
//     musician does through the screens;
//   - `?accounts=1` and the emulator test build stand in for the staging build; phones are emulated.
// OOT_WRITE_BETA_GATE_SAMPLES=1 writes the screenshots to docs/audit/2026-11-29-app-audit/samples/beta-gate/.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { homeMenuItem, journeys, PW } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const WRITE = process.env.OOT_WRITE_BETA_GATE_SAMPLES === '1';
const OUT = WRITE ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'beta-gate') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-betagate-'));
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png') });

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  await testEnv.clearFirestore(); await clearAuthUsers();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

async function homeMenu(page, label) {
  for (let i = 0; i < 30; i++) {
    await J.openTab(page, 'home', '#home-menu-btn');
    await J.openHomeMenu(page);
    const item = await homeMenuItem(page, label);
    if (await item.count()) return item.first();
    await J.closeSheet(page); await page.waitForTimeout(500);
  }
  throw new Error('Home ⋮ never showed ' + label);
}
async function bandCode(page) {
  await (await homeMenu(page, 'About the beta')).click();
  await page.waitForSelector('#oot-beta-notice .bn-code');
  const code = (await page.innerText('#oot-beta-notice .bn-code')).trim();
  await page.click('#oot-beta-notice .bn-close');
  return code;
}
async function uidOf(email) {
  const r = await fetch(`http://${AUTH.host}:${AUTH.port}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-api-key`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PW, returnSecureToken: true }) });
  return (await r.json()).localId;
}
async function activityOf(uid) {
  let out = [];
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('betaActivity/' + uid + '/log').get(); out = qs.docs.map((d) => d.data()); });
  return out;
}
/** A modified phone reading / writing band data directly over its signed-in connection (named shortcut). */
const direct = (page, op, p) => page.evaluate(async ([op, p]) => {
  try {
    if (op === 'read') { const qs = await db.collection(p).get(); return 'ok:' + qs.size; }
    await db.collection(p).add({ name: 'Sneaky setlist', songs: [], createdBy: String(ME) }); return 'ok';
  } catch (e) { return e.code || String(e); }
}, [op, p]);
const dash = (page) => page.locator('#oot-beta-dash');
async function dashCard(page, sel, hasText) { const c = dash(page).locator(sel, { hasText }); await c.first().waitFor({ timeout: 15000 }); return c.first(); }

test('GATE1 the private beta: each musician joins for themselves; collection after joining; admin-only; bands apart; revoke and remove reach a signed-in phone', { timeout: 480000 }, async () => {
  // ── Rich: an ordinary account, made beta administrator in the console (shortcut). ──
  const rich = await J.phone('gate-rich');
  await J.startBand(rich, 'Rich B', 'rich.gate@example.test', 'Beta Office Band');
  const richUid = await uidOf('rich.gate@example.test');
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc('betaAdmins/' + richUid).set({ note: 'console' }); });

  // ── Harbor Street Band: Pat starts it and invites Sam and Lee. Velvet Static Trio: Morgan and Quinn. ──
  const pat = await J.phone('gate-pat');
  await J.startBand(pat, 'Pat Harbor', 'pat.gate@harbor.test', 'Harbor Street Band');
  const samLink = await J.inviteLink(pat.page);
  const leeLink = await J.inviteLink(pat.page);
  const harbor = await bandCode(pat.page);
  const patUid = await uidOf('pat.gate@harbor.test');
  // Pat said yes to the old opt-in study notice on the previous staging build (shortcut: written directly).
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc('betaParticipants/' + patUid).set({ state: 'in', notice: 1, at: new Date(), everIn: true }); });
  const morgan = await J.phone('gate-morgan');
  await J.startBand(morgan, 'Morgan Vale', 'morgan.gate@velvet.test', 'Velvet Static Trio');
  const quinnLink = await J.inviteLink(morgan.page);
  const velvet = await bandCode(morgan.page);
  // BETA-JOIN-ORDER: Quinn joins Velvet BEFORE it is in the beta (the order the guide now warns against).
  const quinn = await J.phone('gate-quinn');
  await J.join(quinn, quinnLink, 'Quinn Ash', 'quinn.gate@velvet.test', 'Velvet Static Trio');

  // ── Rich adds both bands. ──
  await rich.page.reload(); await J.homeShows(rich.page, 'Beta Office Band');
  await (await homeMenu(rich.page, 'Beta dashboard')).click();
  await rich.page.waitForSelector('#oot-beta-dash .bd-code');
  for (const [code, name] of [[harbor, 'Harbor Street Band'], [velvet, 'Velvet Static Trio']]) {
    await rich.page.fill('#oot-beta-dash .bd-code', code);
    await rich.page.click('#oot-beta-dash .bd-add');
    await rich.page.locator('#oot-beta-dash .bd-add-msg', { hasText: name + ' is in the beta.' }).waitFor({ timeout: 15000 });
    // Rich is told who is asked now: Velvet already has Quinn; Harbor only has unused invitations.
    const said = await rich.page.innerText('#oot-beta-dash .bd-add-msg');
    if (name === 'Velvet Static Trio') assert.match(said, /1 musician already uses it and sees Join beta or Decline the next time they open it; until they join, the band stays closed to them\./);
    else assert.doesNotMatch(said, /already uses/);
    // The dashboard redraws its list after an add; wait for the band to show there (as Rich would) before the next one,
    // or a tap during the redraw is lost (CI on c1eeb2d).
    await rich.page.locator('#oot-beta-dash .bd-name', { hasText: name }).first().waitFor({ timeout: 20000 });
    await rich.page.waitForTimeout(400);
  }
  await rich.page.click('#oot-beta-dash .bd-x');

  // ── 2. Pat's open band closes by itself: the new terms come first. Nothing new was collected meanwhile. ──
  await J.waitOnb(pat.page, 'beta-terms', 20000);
  assert.match(await pat.page.innerText('#oot-onboard .onb-title'), /The beta terms have changed/);
  await shot(pat.page, 'gate-1-pat-new-terms');
  assert.equal((await activityOf(patUid)).length, 0, 'nothing collected under the old notice');
  // A bandleader can't accept for everyone: Pat's own screen has no such choice, and the server refuses it.
  assert.doesNotMatch(await pat.page.innerText('#oot-onboard'), /everyone|whole band|all members/i);
  await J.betaGate(pat.page, 'join', 'Harbor Street Band');

  // ── 1 and 3. Sam: the notice on Sam's own phone; nothing is collected until Join beta. ──
  const sam = await J.phone('gate-sam');
  await sam.page.goto(samLink);
  await J.waitOnb(sam.page, 'invite');
  await sam.page.click('#oot-onboard .onb-go-create'); await J.waitOnb(sam.page, 'create-account');
  await J.createAccount(sam.page, 'Sam Rivers', 'sam.gate@harbor.test'); await J.waitOnb(sam.page, 'join');
  await sam.page.click('#oot-onboard .onb-join');
  await J.waitOnb(sam.page, 'beta-terms', 20000);
  const samUid = await uidOf('sam.gate@harbor.test');
  await shot(sam.page, 'gate-2-sam-join-or-decline');
  await sam.page.waitForTimeout(2500);
  assert.equal((await activityOf(samUid)).length, 0, 'reading the notice records nothing');
  // Sam first declines: back to the band list; the band doesn't open.
  await sam.page.click('#oot-onboard .onb-beta-decline');
  await J.waitOnb(sam.page, 'choose-band');
  await shot(sam.page, 'gate-3-sam-declined-band-list');
  assert.equal(await direct(sam.page, 'read', 'bands/' + harbor + '/setlists'), 'permission-denied', 'declined: the server refuses the band');
  assert.equal(await sam.page.evaluate(async (pu) => { try { await db.doc('betaParticipants/' + pu).set({ state: 'in', notice: 2, at: firebase.firestore.FieldValue.serverTimestamp(), everIn: true }); return 'ok'; } catch (e) { return e.code; } }, patUid), 'permission-denied', 'nobody answers for someone else');
  assert.equal((await activityOf(samUid)).length, 0);
  // …then changes their mind: tap the band, Join beta.
  const joinedAt = Date.now();
  await sam.page.locator('#oot-onboard .onb-band', { hasText: 'Harbor Street Band' }).click();
  await J.betaGate(sam.page, 'join', 'Harbor Street Band');
  await J.openTab(sam.page, 'cal', '#sc-cal .dc');
  await sam.page.waitForTimeout(2500);
  await J.openTab(sam.page, 'home', '#home-menu-btn');
  await sam.page.waitForTimeout(1500);
  const samActs = await activityOf(samUid);
  assert.ok(samActs.length > 0, 'collected after joining');
  assert.ok(samActs.every((e) => e.ct >= joinedAt - 1000), 'nothing from before Join beta');
  assert.ok(samActs.every((e) => e.b === harbor));
  const allowed = new Set(['k', 'n', 'sc', 'b', 'sid', 'ct', 'at', 'v', 'a']);
  assert.ok(samActs.every((e) => Object.keys(e).every((k) => allowed.has(k))), 'screen and action names and times only');

  // ── Lee joins and the beta; Quinn joins Velvet and the beta. Both stay signed in. ──
  const lee = await J.phone('gate-lee');
  await J.join(lee, leeLink, 'Lee Park', 'lee.gate@harbor.test', 'Harbor Street Band', 'join');
  await J.openTab(lee.page, 'sets', '#sll');
  // Quinn already had Velvet open: it closed by itself when Rich added it, and the beta terms wait.
  await J.betaGate(quinn.page, 'join', 'Velvet Static Trio');

  // ── 4. The bands are apart: Quinn can't open Harbor's link, and Harbor's data is refused to Quinn's phone. ──
  assert.equal(await direct(quinn.page, 'read', 'bands/' + harbor + '/setlists'), 'permission-denied');
  assert.equal(await direct(quinn.page, 'write', 'bands/' + harbor + '/setlists'), 'permission-denied');
  assert.equal(await direct(sam.page, 'read', 'bands/' + velvet + '/setlists'), 'permission-denied');
  assert.match(await direct(sam.page, 'read', 'bands/' + harbor + '/setlists'), /^ok:/, 'control: Sam reads their own band');

  // ── 3. Only Rich's administrator account reads named activity: not Pat (the bandleader), not Sam. ──
  assert.equal(await direct(pat.page, 'read', 'betaActivity/' + samUid + '/log'), 'permission-denied', 'not the bandleader');
  assert.equal(await direct(lee.page, 'read', 'betaActivity/' + samUid + '/log'), 'permission-denied', 'not a bandmate');
  await J.openTab(pat.page, 'home', '#home-menu-btn'); await pat.page.click('#home-menu-btn');
  assert.equal(await pat.page.locator('#home-menu-popup button', { hasText: 'Beta dashboard' }).count(), 0);
  await J.closeSheet(pat.page);
  await (await homeMenu(rich.page, 'Beta dashboard')).click();
  await (await dashCard(rich.page, '.bd-band', 'Harbor Street Band')).click();
  await (await dashCard(rich.page, '.bd-person', 'Sam Rivers')).click();
  await dashCard(rich.page, '.bd-session', 'Calendar');
  await shot(rich.page, 'gate-4-rich-sees-sam');

  // ── 5a. Rich revokes Lee. Lee's phone (signed in, on Setlists) closes the band by itself. ──
  await rich.page.click('#oot-beta-dash .bd-back');
  await (await dashCard(rich.page, '.bd-person', 'Lee Park')).click();
  await rich.page.click('#oot-beta-dash .bd-revoke');
  await shot(rich.page, 'gate-5-rich-revoke-confirm');
  await rich.page.click('#oot-beta-dash .bd-revoke-yes');
  await rich.page.locator('#oot-beta-dash .bd-restore').waitFor({ timeout: 15000 });
  await J.waitOnb(lee.page, 'beta-revoked', 20000);
  assert.match(await lee.page.innerText('#oot-onboard'), /Your beta access has ended[^]*Nothing more is recorded about you/);
  await shot(lee.page, 'gate-6-lee-access-ended');
  // The same phone, still signed in: the server refuses every read and write of the band.
  assert.ok(await lee.page.evaluate(() => !!firebase.auth().currentUser), 'still signed in');
  assert.equal(await direct(lee.page, 'read', 'bands/' + harbor + '/setlists'), 'permission-denied');
  assert.equal(await direct(lee.page, 'write', 'bands/' + harbor + '/setlists'), 'permission-denied');
  assert.equal(await direct(lee.page, 'read', 'bands/' + harbor + '/members'), 'permission-denied');
  const leeUid = await uidOf('lee.gate@harbor.test');
  const leeCount = (await activityOf(leeUid)).length;
  // Reopening the band brings the same screen back; tapping Join beta can't undo Rich's revocation.
  await lee.page.reload();
  await J.waitOnb(lee.page, 'beta-revoked', 20000);
  assert.equal((await activityOf(leeUid)).length, leeCount, 'nothing more collected');
  // Sam, in the same band, is unaffected.
  assert.match(await direct(sam.page, 'read', 'bands/' + harbor + '/setlists'), /^ok:/);

  // ── 5b. Rich removes Velvet Static Trio: Quinn's phone closes it. Harbor is unaffected. ──
  await rich.page.click('#oot-beta-dash .bd-back'); await rich.page.click('#oot-beta-dash .bd-back');
  await (await dashCard(rich.page, '.bd-band', 'Velvet Static Trio')).click();
  await rich.page.click('#oot-beta-dash .bd-band-remove');
  await rich.page.click('#oot-beta-dash .bd-band-remove-yes');
  await rich.page.locator('#oot-beta-dash .bd-band-restore').waitFor({ timeout: 15000 });
  await J.waitOnb(quinn.page, 'beta-removed', 20000);
  assert.match(await quinn.page.innerText('#oot-onboard'), /Velvet Static Trio’s beta has ended/);
  await shot(quinn.page, 'gate-7-quinn-band-removed');
  assert.equal(await direct(quinn.page, 'read', 'bands/' + velvet + '/setlists'), 'permission-denied');
  assert.match(await direct(sam.page, 'read', 'bands/' + harbor + '/setlists'), /^ok:/);
  await rich.page.click('#oot-beta-dash .bd-back');
  assert.match(await (await dashCard(rich.page, '.bd-band', 'Velvet Static Trio')).innerText(), /Removed from the beta/);
  await (await dashCard(rich.page, '.bd-band', 'Harbor Street Band')).click();
  assert.match(await (await dashCard(rich.page, '.bd-person', 'Lee Park')).innerText(), /Access revoked/);
  await shot(rich.page, 'gate-8-rich-harbor-people');

  // ── 5c. Sam leaves the beta from Home ⋮ → About the beta: the band closes; Join beta brings it back. ──
  await (await homeMenu(sam.page, 'About the beta')).click();
  assert.match(await sam.page.innerText('#oot-beta-notice'), /leaving the beta closes Harbor Street Band on your phones/);
  await shot(sam.page, 'gate-9-sam-about-the-beta');
  await sam.page.click('#oot-beta-notice .bn-leave');
  await J.waitOnb(sam.page, 'beta-terms', 20000);
  assert.match(await sam.page.innerText('#oot-onboard .onb-title'), /You’ve left the beta/);
  assert.equal(await direct(sam.page, 'read', 'bands/' + harbor + '/setlists'), 'permission-denied');
  await J.betaGate(sam.page, 'join', 'Harbor Street Band');

  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), []);
});
