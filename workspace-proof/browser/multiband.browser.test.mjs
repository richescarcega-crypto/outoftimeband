// Browser tests: a musician in two bands sends to the band she means, and a load-in change
// reaches the right lineup and is acknowledged (local emulators, fictional bands ALPHA Crew
// and BRAVO Unit; every account, band, membership, gig, message and notice is made through
// the app's screens).
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` stands in for the deploy setting that turns accounts on;
//   - the test build points Firebase at the local emulators;
//   - Calendar months change with a mouse drag (a swipe on phones);
//   - "offline" is Playwright's context.setOffline(true) (the phone losing signal).
//
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, isSuccess, shot, forbiddenSeen } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let testEnv, server, browser;
const J = journeys(() => server);

async function resetEmulators() {
  await loadRules(composeBrowserRules());
  await testEnv.clearFirestore();
  await clearAuthUsers();
}
const composer = (page) => page.inputValue('#cin');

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

/** ALPHA (Avery, owner) and BRAVO (Emery, owner); Dana joins both from her own phone. */
async function twoBands(prefix) {
  const avery = await J.phone(prefix + '-avery');
  await J.startBand(avery, 'Avery Alpha', 'avery@alpha.example.test', 'ALPHA Crew');
  const emery = await J.phone(prefix + '-emery');
  await J.startBand(emery, 'Emery Bravo', 'emery@bravo.example.test', 'BRAVO Unit');
  const dana = await J.phone(prefix + '-dana');
  await J.join(dana, await J.inviteLink(avery.page), 'Dana Both', 'dana@example.test', 'ALPHA Crew');
  await J.join(dana, await J.inviteLink(emery.page), 'Dana Both', 'dana@example.test', 'BRAVO Unit');
  return { avery, emery, dana };
}
async function bandId(name) {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', name).get(); id = qs.docs[0] && qs.docs[0].id; });
  return id;
}
const bar = (page) => page.evaluate(() => { const b = document.getElementById('oot-band-bar'); const n = b.querySelector('.bb-name'); return { name: n.textContent, title: n.title, role: (b.querySelector('.bb-role') || {}).textContent || '', logo: !!b.querySelector('.bb-mark img'), mark: b.querySelector('.bb-mark').textContent.replace(/\+$/, ''), addLogo: !!b.querySelector('.bb-plus'), clipped: n.scrollWidth > n.clientWidth, switchText: (b.querySelector('.bb-switch') || {}).textContent || '', visible: b.getBoundingClientRect().height > 30 }; });

test('MB1 drafts stay with their band and conversation (band chat and DM); switching, signing out and another account never see them', async () => {
  await resetEmulators();
  const { avery, emery, dana } = await twoBands('MB1');
  await J.switchBand(dana.page, 'ALPHA Crew');
  // Band chat and a DM in ALPHA, each with its own unfinished message.
  await J.openBandChat(dana.page);
  assert.equal(await dana.page.getAttribute('#cin', 'placeholder'), 'Message ALPHA Crew');
  await dana.page.fill('#cin', 'ALPHA draft: bring the capo');
  await J.openDm(dana.page, 'Avery Alpha');
  assert.equal(await dana.page.getAttribute('#cin', 'placeholder'), 'Message Avery (ALPHA Crew)');
  assert.equal(await composer(dana.page), '', 'a DM starts empty');
  await dana.page.fill('#cin', 'DM draft: can I borrow your tuner?');
  await J.openBandChat(dana.page);
  assert.equal(await composer(dana.page), 'ALPHA draft: bring the capo');
  // Switch to BRAVO: nothing from ALPHA in BRAVO's composers.
  await J.switchBand(dana.page, 'BRAVO Unit');
  await J.openBandChat(dana.page);
  assert.equal(await dana.page.getAttribute('#cin', 'placeholder'), 'Message BRAVO Unit');
  assert.equal(await composer(dana.page), '', 'BRAVO\'s composer must not hold ALPHA\'s draft');
  await J.openDm(dana.page, 'Emery Bravo');
  assert.equal(await composer(dana.page), '');
  await dana.page.fill('#cin', 'hello BRAVO');
  await dana.page.click('#send-btn');
  await dana.page.waitForFunction(() => /hello BRAVO/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  await shot(dana.page, 'mb1-bravo-dm');
  // Back to ALPHA: both drafts return to their own conversations.
  await J.switchBand(dana.page, 'ALPHA Crew');
  await J.openBandChat(dana.page);
  assert.equal(await composer(dana.page), 'ALPHA draft: bring the capo', 'the band-chat draft comes back in ALPHA');
  await J.openDm(dana.page, 'Avery Alpha');
  assert.equal(await composer(dana.page), 'DM draft: can I borrow your tuner?', 'the DM draft comes back');
  // Nothing written to any band from the drafts; BRAVO holds only Dana's BRAVO message.
  const A = await bandId('ALPHA Crew'), B = await bandId('BRAVO Unit');
  const all = JSON.stringify([await listDocs(testEnv, `bands/${A}/messages`), await listDocs(testEnv, `bands/${B}/messages`)]);
  assert.ok(!/capo|tuner/.test(all), 'drafts are never sent');
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const dms = await ctx.firestore().collectionGroup('messages').get();
    const txt = dms.docs.map((d) => d.ref.path + ' ' + d.data().txt);
    assert.ok(txt.some((t) => t.startsWith(`bands/${B}/dms/`) && t.endsWith('hello BRAVO')));
    assert.ok(!txt.some((t) => t.startsWith(`bands/${A}/`) && /hello BRAVO/.test(t)), 'BRAVO message stays in BRAVO');
  });
  // Drafts live on this phone only, under Dana's account.
  const keys = await dana.page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('oot-draft:')));
  assert.equal(keys.length, 2);
  // Sign out: Dana's drafts are removed; another account on this phone sees none.
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  await dana.page.click('#home-menu-btn');
  await dana.page.locator('button', { hasText: 'Sign Out' }).click();
  await dana.page.click('#app-confirm-ok');
  await J.waitOnb(dana.page, 'welcome');
  assert.deepEqual(await dana.page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('oot-draft:'))), []);
  await dana.page.click('#oot-onboard .onb-go-signin');
  await J.waitOnb(dana.page, 'sign-in');
  await dana.page.fill('#oot-onboard .onb-email', 'avery@alpha.example.test');
  await dana.page.fill('#oot-onboard .onb-password', 'band-pass-123');
  await dana.page.click('#oot-onboard .onb-submit');
  await J.homeShows(dana.page, 'ALPHA Crew');
  await J.openBandChat(dana.page);
  assert.equal(await composer(dana.page), '', 'another account never sees Dana\'s draft');
  for (const s of [avery, emery, dana]) await s.ctx.close();
});

test('MB2 the active band is always named: logo or initials, role per band, long names, Switch; destinations name the band', async () => {
  await resetEmulators();
  const { avery, emery, dana } = await twoBands('MB2');
  // Emery makes Dana an admin of BRAVO (Mates ⋮ → Roles).
  await J.openTab(emery.page, 'band', '#band-roster-menu-btn');
  await emery.page.waitForFunction(() => /Dana Both/.test(document.getElementById('sc-band').innerText), null, { timeout: 15000 });
  await emery.page.click('#band-roster-menu-btn');
  await emery.page.locator('.songs-sheet-btn', { hasText: 'Roles' }).click();
  await emery.page.locator('#oot-roles .roles-row', { hasText: 'Dana Both' }).locator('.roles-set[data-role="admin"]').click();
  await waitForToast(emery.page, (t) => t.text === 'Role updated' && isSuccess(t));
  // Avery adds ALPHA's logo; BRAVO has none.
  await J.openTab(avery.page, 'band', '#band-roster-menu-btn');
  await avery.page.click('#band-roster-menu-btn');
  await avery.page.locator('.songs-sheet-btn', { hasText: 'Band logo' }).click();
  await avery.page.setInputFiles('#oot-media .med-file', new URL('./fixtures/media/alpha-logo-transparent.png', import.meta.url).pathname);
  await avery.page.check('#oot-media .med-rights');
  await avery.page.click('#oot-media .med-save');
  await waitForToast(avery.page, (t) => t.text === 'Band logo saved');

  await J.switchBand(dana.page, 'BRAVO Unit');
  await dana.page.waitForFunction(() => { const b = document.getElementById('oot-band-bar'); return b.querySelector('.bb-name').textContent === 'BRAVO Unit' && /Admin/.test(b.innerText); }, null, { timeout: 15000 });
  let b = await bar(dana.page);
  assert.deepEqual([b.name, b.role, b.logo, b.mark, b.switchText, b.visible], ['BRAVO Unit', 'Admin', false, 'BU', 'Switch', true]);
  for (const tab of ['cal', 'songs', 'sets', 'chat', 'band', 'pay']) {
    await dana.page.click('#tb-' + tab); await dana.page.waitForTimeout(250);
    assert.equal((await bar(dana.page)).visible, true, 'band bar on ' + tab);
  }
  await shot(dana.page, 'mb2-bravo-admin-bar');
  await dana.page.click('#oot-band-bar .bb-switch');
  await J.waitOnb(dana.page, 'choose-band');
  await dana.page.locator('#oot-onboard .onb-band', { hasText: 'ALPHA Crew' }).click();
  await J.homeShows(dana.page, 'ALPHA Crew');
  await dana.page.waitForFunction(() => !!document.querySelector('#oot-band-bar .bb-mark img') && /Member/.test(document.getElementById('oot-band-bar').innerText), null, { timeout: 15000 });
  b = await bar(dana.page);
  assert.deepEqual([b.name, b.role, b.logo], ['ALPHA Crew', 'Member', true]);
  await shot(dana.page, 'mb2-alpha-member-bar');
  // Dana starts a third band with a long name (58 of the 60 characters allowed): the bar keeps the name (shortened on screen, full in the label).
  const LONG = 'The Extraordinarily Long-Named Fictional Harbor Collective';
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  await dana.page.click('#home-menu-btn');
  await dana.page.locator('button:visible', { hasText: 'Create another band' }).click();
  await J.waitOnb(dana.page, 'create-band');
  await dana.page.fill('#oot-onboard .onb-band-name', LONG);
  await dana.page.click('#oot-onboard .onb-create-band');
  await J.homeShows(dana.page, LONG);
  await dana.page.waitForFunction((n) => document.querySelector('#oot-band-bar .bb-name').textContent === n && /Owner/.test(document.getElementById('oot-band-bar').innerText), LONG, { timeout: 15000 });
  b = await bar(dana.page);
  assert.equal(b.title, LONG); assert.equal(b.clipped, true, 'long name shortened with an ellipsis'); assert.equal(b.mark, 'TE'); assert.equal(b.addLogo, true, 'the owner sees the add-logo badge');
  assert.match(await dana.page.getAttribute('#oot-band-bar', 'aria-label'), /Current band: The Extraordinarily Long-Named Fictional Harbor Collective \(Owner\)/);
  await shot(dana.page, 'mb2-long-name-bar');
  for (const s of [avery, emery, dana]) await s.ctx.close();
});
