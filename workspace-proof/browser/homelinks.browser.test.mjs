// Browser story HK1: the band's Facebook and Instagram on Home, after the r968 copy carries Out of Time's links in.
//
// Rich leads a fictional stand-in for Out of Time ("Fictional Out of Time") and has already typed the band's Instagram
// himself (Home ⋮ → Add social links). The copy from r968 then carries in r968's two links only where the band's field is
// empty: Facebook arrives, Rich's Instagram stays. A rerun changes nothing. Home shows both buttons to every bandmate;
// each one is tappable and opens the right profile. Sam's band (fictional, another account) shows its own link, never Out of Time's.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones emulated with Playwright (412×770);
//   - the r968 copy's link step is run as the operator's copy tool runs it (pickLinks from migration/migrate-r968.mjs,
//     then the band's branding record written with rules disabled) — the full copy is proven in MIG1–MIG3;
//   - facebook.com and instagram.com are answered by local stand-in pages (no request leaves the machine);
//   - checks read Firestore with rules disabled (listDocs) — the app never does.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { pickLinks, OOT_LINKS } from '../migration/migrate-r968.mjs';

let testEnv, server;
const J = journeys(() => server);
const { chromium } = (await import('node:module')).createRequire(import.meta.url)('playwright');
let browser;
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

const OWNER_IG = 'https://www.instagram.com/fictional_oot_owner_pick/';
async function standIns(ctx) {
  await ctx.route(/^https:\/\/(www\.)?(facebook|instagram)\.com\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>profile (stand-in)</title>' }));
}
async function homeLinks(page) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.waitForSelector('#oot-home-photo .oot-home-links a', { timeout: 15000 });
  return page.$$eval('#oot-home-photo .oot-home-links a', (as) => as.map((a) => [a.className, a.getAttribute('aria-label'), a.href]));
}
async function tapOpens(s, sel) {
  const [p] = await Promise.all([s.ctx.waitForEvent('page'), s.page.click(sel)]);
  await p.waitForLoadState('domcontentloaded').catch(() => {});
  const url = p.url(); await p.close(); return url;
}
/** The copy tool's link step, as migration/migrate-r968.mjs runs it for the band. */
async function carryLinks(bandId) {
  let cur = {};
  await testEnv.withSecurityRulesDisabled(async (c) => { cur = (((await c.firestore().doc(`bands/${bandId}/branding/current`).get()).data() || {}).links) || {}; });
  const links = pickLinks(cur, OOT_LINKS);
  if (links) await testEnv.withSecurityRulesDisabled(async (c) => { await c.firestore().doc(`bands/${bandId}/branding/current`).set({ links: { ...cur, ...links } }, { merge: true }); });
  return links;
}

test('HK1 Home links: carried in only where empty, the owner\'s own link kept, a rerun changes nothing; tappable, the right profiles; another band sees its own', { timeout: 180000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('HK-rich', [], null, CTX); await standIns(rich.ctx);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Out of Time');
  // Rich types the band's Instagram himself first.
  await J.openTab(rich.page, 'home', '#home-menu-btn');
  await rich.page.click('#home-menu-btn');
  await rich.page.locator('button:visible', { hasText: 'Add social links' }).click();
  await rich.page.fill('#oot-links .links-ig', '@fictional_oot_owner_pick');
  await rich.page.click('#oot-links .links-save');
  await waitForToast(rich.page, (t) => t.text === 'Band links saved');
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];

  // The copy carries r968's links in only where the band's field is empty.
  assert.deepEqual(await carryLinks(B), { facebook: OOT_LINKS.facebook }, 'only Facebook is carried in');
  assert.deepEqual(await carryLinks(B), { facebook: OOT_LINKS.facebook }, 'a rerun writes the same value again (no change)');
  const stored = (await listDocs(testEnv, `bands/${B}/branding`)).current.links;
  assert.deepEqual(stored, { facebook: OOT_LINKS.facebook, instagram: OWNER_IG }, 'the owner\'s Instagram is kept');

  // Home, on Rich's phone: both buttons, labelled for the band, each opening the right profile.
  await rich.page.reload(); await J.homeShows(rich.page, 'Fictional Out of Time');
  assert.deepEqual(await homeLinks(rich.page), [
    ['oot-link-fb', 'Fictional Out of Time on Facebook', OOT_LINKS.facebook],
    ['oot-link-ig', 'Fictional Out of Time on Instagram', OWNER_IG]]);
  for (const a of await rich.page.$$('#oot-home-photo .oot-home-links a')) { const r = await a.boundingBox(); assert.ok(r.width >= 32 && r.height >= 32, 'a thumb-sized button'); }
  assert.equal(await tapOpens(rich, '#oot-home-photo .oot-link-fb'), OOT_LINKS.facebook);
  assert.equal(await tapOpens(rich, '#oot-home-photo .oot-link-ig'), OWNER_IG);

  // Dana joins: the same buttons on her phone (a member can't edit them).
  const link = await J.inviteLink(rich.page);
  const dana = await J.phone('HK-dana', [], null, CTX); await standIns(dana.ctx);
  await J.join(dana, link, 'Dana', 'dana@example.test', 'Fictional Out of Time');
  assert.deepEqual((await homeLinks(dana.page)).map((x) => x[2]), [OOT_LINKS.facebook, OWNER_IG]);
  assert.equal(await tapOpens(dana, '#oot-home-photo .oot-link-fb'), OOT_LINKS.facebook);

  // Another band (Sam's) shows its own link only.
  const sam = await J.phone('HK-sam', [], null, CTX); await standIns(sam.ctx);
  await J.startBand(sam, 'Sam', 'sam@example.test', 'Fictional Second Set');
  await J.openTab(sam.page, 'home', '#home-menu-btn');
  await sam.page.click('#home-menu-btn');
  await sam.page.locator('button:visible', { hasText: 'Add social links' }).click();
  await sam.page.fill('#oot-links .links-fb', 'facebook.com/fictionalsecondset');
  await sam.page.click('#oot-links .links-save');
  await waitForToast(sam.page, (t) => t.text === 'Band links saved');
  assert.deepEqual(await homeLinks(sam.page), [['oot-link-fb', 'Fictional Second Set on Facebook', 'https://facebook.com/fictionalsecondset']]);
  for (const s of [rich, dana, sam]) await s.ctx.close();
});
