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
import { homeMenuImage, journeys } from './journeys.mjs';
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
  assert.deepEqual(stored, { facebook: OOT_LINKS.facebook, instagram: OWNER_IG, youtube: '' }, 'the owner\'s Instagram is kept');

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

// HK2 SOCIAL-TAP (Rich, Galaxy, 2026-12-06): "the social icons are too small … I tapped the photo by accident and the Band
// Photo editor opened." A leader's Home with a band photo (added through the app's own picker) and both links, at Galaxy
// widths: the buttons are at least 48 px, 16 px or more apart, and a near miss on the pad around
// them opens nothing. Shortcuts (named, per CLAUDE.md): the photo is handed to the picker with setInputFiles; the
// profiles are local stand-in pages; taps are Playwright mouse clicks at the measured spots.
test('HK2 Home social buttons on a leader\'s photo: 48 px or more, apart, inside the photo; a near miss opens neither the photo editor nor a profile', { timeout: 180000 }, async () => {
  const path = (await import('node:path')).default;
  const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('HK2-rich', [], null, { viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await standIns(rich.ctx);
  const p = rich.page;
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Out of Time');
  await J.openTab(p, 'home', '#oot-home-photo');
  await p.click('#oot-home-photo .oot-home-photo-add');
  await p.setInputFiles('#oot-media .med-file', path.join(FIX, 'group-six-landscape.jpg'));
  await p.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await p.click('#oot-media .med-save');
  await waitForToast(p, (t) => t.text.startsWith('Band photo saved'));
  await p.waitForSelector('#oot-home-photo img.oot-home-photo-img');
  await p.click('#home-menu-btn');
  await p.locator('button:visible', { hasText: 'Add social links' }).click();
  await p.fill('#oot-links .links-fb', 'facebook.com/fictionaloot');
  await p.fill('#oot-links .links-ig', '@fictionaloot');
  await p.click('#oot-links .links-save');
  await waitForToast(p, (t) => t.text === 'Band links saved');
  await p.waitForSelector('#oot-home-photo .oot-home-links .oot-link-ig');
  for (const w of [412, 360]) {
    await p.setViewportSize({ width: w, height: 915 }); await p.waitForTimeout(500);
    const m = await p.evaluate(() => {
      const r = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; };
      return { pad: r(document.querySelector('#oot-home-photo .oot-home-links')), fb: r(document.querySelector('#oot-home-photo .oot-link-fb')), ig: r(document.querySelector('#oot-home-photo .oot-link-ig')), slot: r(document.getElementById('oot-home-photo')) };
    });
    for (const k of ['fb', 'ig']) assert.ok(m[k].w >= 48 && m[k].h >= 48, `${w}px: ${k} is at least 48 px: ` + JSON.stringify(m[k]));
    assert.ok(m.ig.l - m.fb.r >= 16, `${w}px: 16 px or more between the buttons: ` + (m.ig.l - m.fb.r));
    assert.ok(m.slot.r - m.pad.r >= 4, `${w}px: the pad keeps clear of the photo's right edge`);
    assert.ok(m.pad.l >= m.slot.l && m.pad.b <= m.slot.b, `${w}px: the pad is inside the photo`);
    // SOCIAL-PAD (the bandleader, Dec 27: "a pill… I can still see something there"): the rim is there for the thumb, never drawn.
    assert.deepEqual(await p.$eval('#oot-home-photo .oot-home-links', (el) => { const c = getComputedStyle(el); return [c.backgroundColor, c.backgroundImage, c.boxShadow]; }), ['rgba(0, 0, 0, 0)', 'none', 'none'], 'no pill behind the buttons');
    // Near misses: the pad's rim beside Facebook, and the gap between the buttons. Neither opens the editor or a profile.
    let opened = 0; const onPage = () => { opened++; }; rich.ctx.on('page', onPage);
    for (const [x, y] of [[m.pad.l + 3, (m.fb.t + m.fb.b) / 2], [(m.fb.r + m.ig.l) / 2, (m.fb.t + m.fb.b) / 2], [(m.fb.l + m.fb.r) / 2, m.pad.t + 2]]) {
      await p.mouse.click(x, y); await p.waitForTimeout(400);
      assert.equal(await p.locator('#oot-media').count(), 0, `${w}px: a near miss at ${Math.round(x)},${Math.round(y)} doesn't open the Band Photo editor`);
    }
    rich.ctx.off('page', onPage);
    if (process.env.OOT_VER_SHOTS && w === 412) await p.screenshot({ path: path.join(process.env.OOT_VER_SHOTS, 'home-links.png') });
    assert.equal(opened, 0, `${w}px: a near miss opens no profile`);
  }
  await p.setViewportSize({ width: 412, height: 915 }); await p.waitForTimeout(400);
  assert.equal(await tapOpens(rich, '#oot-home-photo .oot-link-fb'), 'https://facebook.com/fictionaloot');
  assert.match(await tapOpens(rich, '#oot-home-photo .oot-link-ig'), /^https:\/\/(www\.)?instagram\.com\/fictionaloot\/?$/);
  // No Change photo pill on the photo any more; Home ⋮ → Change band photo opens its editor (HOME-EDIT-MENU).
  assert.equal(await p.locator('#oot-home-photo .oot-home-photo-change').count(), 0);
  await homeMenuImage(p, 'home');
  await rich.ctx.close();
});
