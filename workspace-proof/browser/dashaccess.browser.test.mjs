// Browser story DA1 (SEC-5): the Beta Dashboard is Rich's alone.
// Three accounts on three phones: Rich (the beta administrator, in his own band), Pat (owner of Harbor Street Band, a
// different beta band) and Sam (an ordinary member of Pat's band). Rich finds Beta Dashboard in Home ⋮ and sees both
// bands; Pat's and Sam's Home ⋮ don't list it; when their phones open the dashboard anyway, and ask the database
// directly for what it shows, they get nothing. Pat still invites a musician to his own band.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - CONSOLE STAND-IN: Rich's betaAdmins/{uid} record is written directly (Rich creates it in the Firebase console);
//   - Harbor Street Band is put in the beta by writing betaBands/{band} directly (Rich does this in the dashboard);
//   - "opening it anyway": Pat's and Sam's pages call window.OOT_BETA_DASH.open(db) and read Firestore through
//     page.evaluate — standing in for someone poking at the app from the browser's developer tools (there is no URL
//     that opens the dashboard); the band-start approval is off (composeBrowserRules default; proved in R24/UPG6).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, seed, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, openInvite } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);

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

async function menuItems(page) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.waitForSelector('#home-menu-popup button');
  const items = await page.$$eval('#home-menu-popup button', (bs) => bs.map((b) => b.textContent.replace(/[^\p{L}\p{N}&' ]+/gu, ' ').replace(/\s+/g, ' ').trim()));
  await page.keyboard.press('Escape').catch(() => {});
  await page.click('#home-menu-btn').catch(() => {});
  return items;
}
const uidOf = async (band, name) => Object.values(await listDocs(testEnv, `bands/${band}/memberships`)).find((m) => m.displayName === name).uid;

test('DA1 the Beta Dashboard is Rich\'s alone: another beta band\'s owner and a member neither see it nor read its data; the owner still manages his own musicians', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('DA-rich'), pat = await J.phone('DA-pat'), sam = await J.phone('DA-sam');

  await J.startBand(rich, 'Rich B', 'rich.da@example.test', 'Beta Office Band');
  const richBand = await rich.page.evaluate(() => _ootBandIdNow());   // read-only probe
  const richUid = await uidOf(richBand, 'Rich B');
  await seed(testEnv, [[`betaAdmins/${richUid}`, { note: 'console' }]]);   // CONSOLE STAND-IN

  await J.startBand(pat, 'Pat Harbor', 'pat.da@harbor.test', 'Harbor Street Band');
  const harbor = await pat.page.evaluate(() => _ootBandIdNow());
  const samLink = await J.inviteLink(pat.page);
  await seed(testEnv, [[`betaBands/${harbor}`, { name: 'Harbor Street Band', addedAt: new Date(), addedBy: 'rich' }]]);   // Rich adds it (dashboard stand-in)
  // Pat's open band notices it joined the beta and asks him to accept the terms on his own phone.
  await J.betaGate(pat.page, 'join', 'Harbor Street Band');
  await J.join(sam, samLink, 'Sam Okafor', 'sam.da@harbor.test', 'Harbor Street Band', 'join');
  const samUid = await uidOf(harbor, 'Sam Okafor'), patUid = await uidOf(harbor, 'Pat Harbor');

  // Rich: Home ⋮ → Beta Dashboard, with Pat's band and Sam in it.
  await rich.page.reload(); await J.homeShows(rich.page, 'Beta Office Band');
  // The menu adds it once the app has checked Rich's account (a moment after the band opens).
  let richItems = [];
  for (let i = 0; i < 30 && !richItems.includes('Beta Dashboard'); i++) { richItems = await menuItems(rich.page); if (!richItems.includes('Beta Dashboard')) await rich.page.waitForTimeout(500); }
  assert.ok(richItems.includes('Beta Dashboard'), 'Rich\'s Home ⋮ lists Beta Dashboard: ' + JSON.stringify(await rich.page.evaluate(() => ({ admin: _ootBetaRun.admin, uid: _ootBetaRun.uid, key: _ootBetaRun.key, dash: !!window.OOT_BETA_DASH }))) + ' seeded ' + richUid);
  await J.openTab(rich.page, 'home', '#home-menu-btn');
  await rich.page.click('#home-menu-btn');
  await rich.page.locator('#home-menu-popup button', { hasText: 'Beta Dashboard' }).click();
  await rich.page.waitForFunction(() => /Harbor Street Band/.test((document.getElementById('oot-beta-dash') || {}).innerText || ''), null, { timeout: 20000 });

  // Pat (another beta band's owner) and Sam (a member): not in the menu; opening it anyway shows nothing of anyone.
  for (const [who, s] of [['Pat (owner)', pat], ['Sam (member)', sam]]) {
    // Checked over ten seconds, well past the moment Rich's menu gained it.
    for (let i = 0; i < 10; i++) {
      const items = await menuItems(s.page);
      assert.ok(!items.includes('Beta Dashboard'), who + ': no Beta Dashboard in Home ⋮ (' + items.join(' | ') + ')');
      await s.page.waitForTimeout(1000);
    }
    await s.page.evaluate(() => window.OOT_BETA_DASH.open(db));   // shortcut: the developer-tools attempt
    await s.page.waitForSelector('#oot-beta-dash');
    await s.page.waitForTimeout(2500);
    const shown = await s.page.innerText('#oot-beta-dash');
    for (const secret of ['Beta Office Band', 'Rich B', who.startsWith('Pat') ? 'Sam Okafor' : 'Pat Harbor']) assert.ok(!shown.includes(secret), who + ' sees nothing of ' + secret + ': ' + shown.slice(0, 200));
    // …and asking the database directly for what the dashboard shows is refused.
    const other = who.startsWith('Pat') ? samUid : patUid;   // a bandmate's usage (everyone may read their own)
    const asks = await s.page.evaluate(async ({ other, richBand }) => {
      const tryIt = (p) => p.then(() => 'ALLOWED', (e) => e.code);
      return {
        bands: await tryIt(db.collection('betaBands').get()),
        usage: await tryIt(db.collection('betaActivity/' + other + '/log').get()),
        answer: await tryIt(db.doc('betaParticipants/' + other).get()),
        answers: await tryIt(db.collection('betaParticipants').get()),
        feedback: await tryIt(db.collection('betaFeedback').get()),
        otherRoster: await tryIt(db.collection('bands/' + richBand + '/memberships').get()),
        makeAdmin: await tryIt(db.doc('betaAdmins/' + firebase.auth().currentUser.uid).set({ note: 'me' })),
        approveSelf: await tryIt(db.doc('bandStarters/' + firebase.auth().currentUser.uid).set({ note: 'me' }))
      };
    }, { other, richBand });
    for (const [k, v] of Object.entries(asks)) assert.equal(v, 'permission-denied', who + ': ' + k + ' is refused');
    await s.page.reload();
  }

  // Pat still manages his own musicians: Mates → Invite a musician → a new link, listed as Pending.
  await J.homeShows(pat.page, 'Harbor Street Band');
  await J.openTab(pat.page, 'band', '#band-roster-menu-btn');
  await openInvite(pat.page);
  await pat.page.fill('#oot-invite .inv-for', 'New drummer');
  await pat.page.click('#oot-invite .inv-create');
  await pat.page.waitForSelector('#oot-invite .inv-link');
  assert.match(await pat.page.innerText('#oot-invite'), /Pending · for New drummer/);

  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  for (const s of [rich, pat, sam]) await s.ctx.close();
});
