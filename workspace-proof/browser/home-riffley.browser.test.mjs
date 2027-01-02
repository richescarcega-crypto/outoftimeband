// HOME-MENU-TOP (the bandleader's picks of Jan 2, requests 638 to 652): the top of Home ⋮ (logo row with search and the ×,
// Riffley's pill, the band's banner), line icons on its rows, and Riffley's button on Home.
// Fictional "Harbor Street Band": Pat starts it, Jo joins by link, Rosa joins by a sub's link. Nothing is seeded.
//
//   HR1 Pat's new band (no photo, no logo): the button is clear of everything on the panel. Pat adds the logo, photo and links;
//       the menu is as picked; search, Riffley, Find's Take me there and the × all work from it.
//   HR2 each person picks the button for their own phone; Jo and Rosa have him too.
//   HR3 it fits: 390 x 844, 375 x 667, 360 x 740, 320 x 640, a tablet both ways, dark and light; a near miss does nothing.
//   HR4 another band's gig today, and the setup line, never touch him.
//   HR5 Riffley off: no pill, no button, no gap, nothing in Display mode; his files late: nothing moves.
//   HR6 long names are never cut; a black logo gets its glow, others don't; no logo leaves no hole.
//   HR7 a phone holding one older file: the menu and Home still work.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1`, the emulator test build, and the staging flag injected (Riffley is offered there); his AI is not called;
//   - each phone is its own browser context; invite links are handed over by the test; turning a tablet is a resize;
//   - pictures are handed to the picker with setInputFiles; HR6's names and test logos are put in the page's own memory;
//   - dark and light are the app's own class switched on the page; sizes are read from the page (read-only).
// Pictures: OOT_HOMERIF_SHOTS=<dir>. OOT_FONTS_CSS=<file> puts the app's real fonts in them.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, PW, homeMenuImage, homeMenuItem, openInvite } from './journeys.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const SHOTS = process.env.OOT_HOMERIF_SHOTS || '', FONTS = process.env.OOT_FONTS_CSS ? fs.readFileSync(process.env.OOT_FONTS_CSS, 'utf8') : '';
const ART = path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'tutorials', 'overview', 'art');
const BAND = 'Harbor Street Band', R = '#oot-home-riffley > button';
const BLEND = 'linear-gradient(100deg, rgb(47, 245, 220), rgb(106, 203, 255), rgb(255, 143, 216))';
const OLD = '060ed541';   // the app just before this menu
const J = journeys(() => server);
let testEnv, server, browser, pat, jo, rosa;

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch(); configureHarness({ browser, origin: server.origin });
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

const phone = async (name, riffley = true, ctx = {}) => {
  const s = await J.phone('HR-' + name, [], riffley ? 'window.OOT_STAGING = true;' : '', { viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, ...ctx });
  if (FONTS) await s.page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: FONTS }));
  return s;
};
/** Pat signs in on another device, as a person does. */
const signIn = async (name, riffley = true, ctx = {}, band = BAND, s0 = null) => {
  const s = s0 || await phone(name, riffley, ctx), t = s.page; await t.goto(J.appUrl()); await J.waitOnb(t, 'welcome'); await t.click('#oot-onboard .onb-go-signin'); await J.waitOnb(t, 'sign-in');
  await t.fill('#oot-onboard .onb-email', 'pat@harbor.example.test'); await t.fill('#oot-onboard .onb-password', PW); await t.click('#oot-onboard .onb-submit');
  // Two bands by then: pick this one, if asked.
  await t.waitForFunction(() => { const o = document.getElementById('oot-onboard'), on = o && o.style.display !== 'none' && o.getAttribute('data-onb'); return !on || on === 'choose-band'; }, null, { timeout: 20000 });
  if (await t.locator('#oot-onboard .onb-band:visible').count()) await t.locator('#oot-onboard .onb-band', { hasText: band }).click();
  await t.waitForFunction(() => !!(document.querySelector('#sc-home .hero-tagline') || {}).textContent && !!document.body.getAttribute('data-band-role'), null, { timeout: 20000 });
  if ((await t.textContent('#sc-home .hero-tagline')) !== band) await J.switchBand(t, band);
  return t;
};
const light = async (p, l) => { await p.evaluate((x) => document.body.classList.toggle('light', x), l); await p.waitForTimeout(120); };
const shot = async (p, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await p.locator('#app-toast').waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {}); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const both = async (p, name) => { if (!SHOTS) return; for (const l of [false, true]) { await light(p, l); await shot(p, name + (l ? '-light' : '-dark')); } await light(p, false); };
/** The whole menu in one picture: the screen made tall enough for it. */
const whole = async (p, name) => { if (!SHOTS) return; const v = p.viewportSize(); await p.setViewportSize({ width: v.width, height: 1900 }); for (const l of [false, true]) { await light(p, l); await p.waitForTimeout(300); await p.locator('#home-action-sheet').screenshot({ path: path.join(SHOTS, name + (l ? '-light' : '-dark') + '.png') }); } await light(p, false); await p.setViewportSize(v); await p.waitForTimeout(300); };
const home = (p) => J.openTab(p, 'home', '#home-menu-btn');
const menu = async (p) => { await home(p); await p.click('#home-menu-btn'); await p.waitForSelector('#home-action-sheet .hm-banner'); await p.waitForTimeout(150); };
const shut = async (p) => { await p.click('#home-action-sheet .songs-sheet-x'); await p.waitForSelector('#home-menu-popup', { state: 'detached' }); };
const gone = (p) => p.waitForSelector('#oot-assist', { state: 'detached' });
const size = async (p, w, h) => { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(700); };
/** Every box that matters on the photo panel, and which of them touch. */
const panel = (p) => p.evaluate(() => {
  const see = (e) => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const row = document.getElementById('home-social-row'), all = [['riffley', '#oot-home-riffley .oot-rif-pill'], ['setup', '#oot-setup'], ['newhere', '#oot-newhere'], ['today', '#oot-tonight-other'], ['addlinks', '.oot-links-add'], ['addphoto', '.oot-home-photo-add'], ['empty', '.oot-home-photo-empty']];
  const found = {}; all.forEach(([k, q]) => { const e = document.querySelector(q); if (see(e) && (k !== 'setup' && k !== 'newhere' || row.contains(e))) found[k] = box(e); });
  document.querySelectorAll('.oot-home-links a svg').forEach((e, i) => { if (see(e)) found['link' + i] = box(e); });
  const f = found.riffley, bad = []; if (f) { Object.keys(found).forEach((k) => { const o = found[k]; if (k !== 'riffley' && o.l < f.r && o.r > f.l && o.t < f.b && o.b > f.t) bad.push(k); });
    const R0 = box(row); if (f.l < R0.l || f.r > R0.r || f.t < R0.t || f.b > R0.b) bad.push('outside the panel');
    const at = document.elementFromPoint((f.l + f.r) / 2, (f.t + f.b) / 2); if (!at || !at.closest('#oot-home-riffley')) bad.push('covered by ' + (at && (at.id || at.className))); }
  return { found, bad, row: box(row) };
});

test('HR1 a new band, then its logo, photo and links: Home and its menu are as picked, and everything in the new top works', { timeout: 420000 }, async () => {
  pat = await phone('pat'); const p = pat.page;
  await J.startBand(pat, 'Pat', 'pat@harbor.example.test', BAND); await home(p); await p.waitForSelector(R); await p.waitForTimeout(1800);
  assert.equal(await p.getAttribute(R, 'aria-label'), 'Riffley, AI assistant');
  let m = await panel(p); assert.deepEqual(m.bad, [], 'no photo, 390: ' + JSON.stringify(m.found)); assert.ok(m.found.addphoto && m.found.addlinks);
  await both(p, 'home-new-band-390');
  for (const [w, h] of [[360, 740], [375, 667]]) { await size(p, w, h); m = await panel(p); assert.deepEqual(m.bad, [], `no photo, ${w}: ` + JSON.stringify(m)); await p.locator('#app-toast').waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {}); const c = await p.evaluate(() => { const r = (q) => { const e = document.querySelector(q); return e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' ? e.getBoundingClientRect() : null; }, a = ['#oot-newhere', '#oot-setup', '.oot-links-add', '.oot-home-photo-add', '#oot-home-riffley > button'].map((q) => [q, r(q)]).filter((x) => x[1]), hit = []; a.forEach((x, i) => a.slice(i + 1).forEach((y) => { if (x[1].left < y[1].right && x[1].right > y[1].left && x[1].top < y[1].bottom && x[1].bottom > y[1].top) hit.push(x[0] + ' on ' + y[0]); })); return { shown: a.map((x) => x[0]), hit }; }); console.log('# [HR1] new band', w, JSON.stringify(c)); assert.deepEqual(c.hit, [], w + ': nothing covers anything'); await shot(p, `home-new-band-${w}-dark`); }
  await size(p, 390, 844);
  await menu(p); assert.equal(await p.locator('#home-action-sheet .hm-bandlogo').count(), 0); const nb = await p.$eval('#home-action-sheet .hm-bandname', (e) => e.getBoundingClientRect().width); assert.ok(nb > 320, 'no logo: the name has the whole banner ' + nb);
  await both(p, 'menu-no-logo'); await shut(p);
  // The band's own logo, photo and links, as a bandleader adds them.
  await homeMenuImage(p, 'logo'); await p.setInputFiles('#oot-media .med-file', path.join(ART, 'harbor-street-logo.png')); await p.waitForSelector('#oot-media .med-stage', { state: 'visible' }); await p.click('#oot-media .med-save'); await p.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 }); await J.closeOverlays(p);
  await homeMenuImage(p, 'home'); await p.setInputFiles('#oot-media .med-file', path.join(ART, 'harbor-street-stage.jpg')); await p.waitForSelector('#oot-media .med-stage', { state: 'visible' }); await p.click('#oot-media .med-save'); await p.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 }); await J.closeOverlays(p);
  await p.waitForSelector('#oot-home-photo img.oot-home-photo-img'); await p.waitForTimeout(1800); m = await panel(p); assert.deepEqual(m.bad, [], 'photo, no links: ' + JSON.stringify(m.found)); await shot(p, 'home-photo-no-links-dark');
  await menu(p); await (await homeMenuItem(p, 'Add social links')).click();
  await p.fill('#oot-links .links-fb', 'facebook.com/harborstreetband'); await p.fill('#oot-links .links-ig', '@harborstreetband'); await p.fill('#oot-links .links-yt', '@harborstreetband'); await p.click('#oot-links .links-save'); await p.waitForSelector('#oot-home-photo .oot-link-yt'); await J.closeOverlays(p);
  // The setup line and New here: clear of him too; then closed, as a person does.
  await p.waitForTimeout(1800); m = await panel(p); assert.deepEqual(m.bad, [], 'setup line: ' + JSON.stringify(m.found)); assert.ok(m.found.setup || m.found.newhere, 'a line is there to keep clear of'); await shot(p, 'home-setup-line-dark');
  if (m.found.setup) assert.ok(m.found.riffley.t - m.found.setup.b >= 8 || m.found.setup.t - m.found.riffley.b >= 8, 'a thumb’s rim between them: ' + JSON.stringify(m.found));
  for (const x of ['#oot-newhere .nh-x', '#oot-setup .su-x']) if (await p.locator(x).count()) await p.click(x);
  await p.waitForTimeout(400); m = await panel(p); assert.deepEqual(m.bad, []);
  const f = m.found; assert.deepEqual([f.riffley.w, f.riffley.h], [131, 46]); assert.ok(Math.abs(f.riffley.t - f.link0.t) < 1 && Math.abs(f.riffley.b - f.link0.b) < 1, 'level with the links: ' + JSON.stringify(f)); assert.ok(Math.abs((f.riffley.l - m.row.l) - (m.row.r - f.link2.r)) < 1.5, 'the same distance from its edge as they have');
  assert.equal(await p.$eval(R + ' .oot-rif-pill', (e) => getComputedStyle(e).backgroundImage), BLEND);

  // ── The menu ──
  await menu(p);
  const t = await p.evaluate(() => { const b = (q) => { const r = document.querySelector('#home-action-sheet ' + q).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }; const S = document.querySelector('#home-action-sheet');
    return { text: S.innerText, mark: b('.hm-glrow img'), find: b('.hm-find'), x: b('.songs-sheet-x'), tap: b('.hm-assist'), pill: b('.oot-rif-pill'), logo: b('.oot-rif-pill img'), banner: b('.hm-banner'), name: b('.hm-bandname'), bl: b('.hm-bandlogo'), help: b('.hm-help'), sheet: S.getBoundingClientRect().toJSON(),
      font: getComputedStyle(S.querySelector('.hm-bandname')).fontSize, ground: getComputedStyle(S.querySelector('.oot-rif-pill')).backgroundImage, glow: S.querySelector('.hm-bandlogo').classList.contains('hm-lit'), src: S.querySelector('.hm-bandlogo').src === _ootBrand.logoSrc,
      svgs: [...S.querySelectorAll('.songs-sheet-btn-icon')].map((i) => [i.nextElementSibling.querySelector('.songs-sheet-btn-label').innerText.trim(), !!i.querySelector('svg'), i.textContent.trim()]), emoji: /\p{Extended_Pictographic}/u.test([...S.querySelectorAll('.songs-sheet-btn:not(.hm-help)')].map((e) => e.textContent).join('')) }; });
  assert.doesNotMatch(t.text, /\bMenu\b|Find anything|Ask Riffley/);
  assert.deepEqual([t.find.w, t.find.h, t.x.w, t.x.h], [40, 40, 40, 40]); assert.ok(t.x.l > t.find.r && Math.abs(t.x.t - t.find.t) < 1, 'search beside the ×');
  assert.deepEqual([t.pill.w, t.pill.h, t.tap.h], [114, 40, 44]); assert.equal(t.ground, BLEND); assert.ok(Math.abs(t.pill.l - t.mark.l) < 1 && Math.abs(t.name.l - t.mark.l) < 1, 'one left edge: ' + JSON.stringify([t.mark.l, t.pill.l, t.name.l]));
  assert.ok(Math.abs(t.banner.l - t.sheet.left - 1) < 1 && Math.abs(t.sheet.right - t.banner.r - 1) < 1, 'edge to edge'); assert.equal(t.banner.h, 82); assert.ok(t.bl.h <= 52 && t.bl.w <= 96 && t.src); assert.equal(t.glow, false); assert.ok(t.font === '25px' || !FONTS, t.font);
  assert.ok(t.help.b < t.sheet.bottom - 40, 'Help in view'); assert.equal(t.emoji, false); t.svgs.forEach(([l, svg, txt]) => assert.deepEqual([svg, txt], l.startsWith('Help') ? [false, '▶'] : [true, ''], l));
  const rows = await p.$$eval('#home-action-sheet .songs-sheet-btn:not(.hm-assist)', (bs) => bs.map((b) => [b.querySelector('.songs-sheet-btn-label').childNodes[0].textContent.trim(), (b.querySelector('.songs-sheet-btn-sub') || {}).textContent || '']));
  const at = (l) => (rows.find((r) => r[0] === l) || [])[1];
  assert.deepEqual(rows.map((r) => r[0]).filter((l) => !/^(Switch account \(staging\)|Fill practice band)$/.test(l)), ['Help & tutorials', 'What’s new', 'Announcements', 'Band activity', 'Change logo', 'Change band photo', 'Words under the logo', 'Band links', 'My notifications', 'Display mode', 'Arrange tabs', 'Privacy & data', 'Create another band', 'App version & updates', 'About the beta', 'Send feedback', 'Sign out']);
  assert.deepEqual([at('Announcements'), at('Band links'), at('Display mode')], ['Every one, even ones you dismissed', 'Facebook, Instagram and YouTube, on Home', 'Light or dark, and your Riffley button']);
  await both(p, 'menu-opens-390'); await whole(p, 'menu-whole-390');
  // Scrolled to the end, search and the × are still there; the last row isn't under anything.
  await p.$eval('#home-action-sheet', (s) => { s.scrollTop = s.scrollHeight; }); await p.waitForTimeout(250); await shot(p, 'menu-scrolled-dark');
  assert.deepEqual(await p.evaluate(() => ['.hm-find', '.songs-sheet-x', '.hm-signout'].map((q) => { const e = document.querySelector('#home-action-sheet ' + q), r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && e.contains(h); })), [true, true, true]);
  for (const [w, h] of [[375, 667], [360, 740], [320, 640]]) { await size(p, w, h); await p.$eval('#home-action-sheet', (s) => { s.scrollTop = 0; }); const o = await p.$eval('#home-action-sheet', (s) => { const g = s.getBoundingClientRect(), b = s.querySelector('.hm-help').getBoundingClientRect(), n = s.querySelector('.hm-bandname'); return { over: s.scrollWidth - s.clientWidth, help: b.bottom < g.bottom, name: n.scrollWidth - n.clientWidth, x: s.querySelector('.songs-sheet-x').getBoundingClientRect().right < g.right }; }); assert.deepEqual(o, { over: 0, help: true, name: 0, x: true }, w + ' wide'); await both(p, `menu-opens-${w}`); }
  await size(p, 390, 844);
  // The banner is a heading, not a button. Search opens Find; Take me there opens Riffley; the × brings the menu or Find back.
  await p.click('#home-action-sheet .hm-banner'); await p.waitForTimeout(250); assert.equal(await p.locator('#home-menu-popup').count(), 1); assert.equal(await p.locator('#oot-media').count(), 0);
  await p.click('#home-action-sheet .hm-find'); await p.waitForSelector('#oot-find #fnd-input'); assert.equal(await p.locator('#home-menu-popup').count(), 0);
  await p.fill('#oot-find #fnd-input', 'riffley'); await p.waitForSelector('#oot-find .fnd-res[data-f="assistant"]');
  assert.match(await p.innerText('#oot-find'), /Ask Riffley\s+Home → Riffley, on the band photo or in ⋮/); await shot(p, 'find-riffley-dark');
  await p.click('#oot-find .fnd-go[data-f="assistant"]'); await p.waitForSelector('#oot-assist .as-find'); await p.click('#oot-assist .as-close'); await gone(p); await J.closeOverlays(p);
  await menu(p); await p.click('#home-action-sheet .hm-assist'); await p.waitForSelector('#oot-assist .as-find'); await shot(p, 'riffley-open-dark'); await p.click('#oot-assist .as-close'); await gone(p);
  await p.waitForSelector('#home-menu-popup[data-oot-returned]'); await p.waitForTimeout(300); await shut(p);
  await p.click(R); await p.waitForSelector('#oot-assist .as-find'); await p.click('#oot-assist .as-close'); await gone(p); await p.waitForTimeout(500); assert.equal(await p.locator('#home-menu-popup').count(), 0, 'opened from Home: back to Home');
  assert.deepEqual(pageErrors, []);
});

test('HR2 each person picks the button for their own phone: Pat just the R, Jo and a sub the whole logo', { timeout: 420000 }, async () => {
  const p = pat.page;
  await menu(p); await (await homeMenuItem(p, 'Display mode')).click(); await p.waitForSelector('#display-mode-modal.on .dm-riffley');
  assert.match((await p.innerText('.dm-riffley')).replace(/\s+/g, ' '), /^Riffley button Whole logo Just the R/); assert.equal(await p.getAttribute('.dm-riffley [data-look="whole"]', 'aria-pressed'), 'true');
  await both(p, 'display-mode'); for (const b of await p.$$('.dm-riffley button')) { const r = await b.boundingBox(); assert.ok(r.height >= 44); }
  await p.click('.dm-riffley [data-look="r"]'); assert.deepEqual(await p.$$eval('.dm-riffley button', (b) => b.map((x) => x.getAttribute('aria-pressed'))), ['false', 'true']); await shot(p, 'display-mode-r-dark');
  await p.click('#display-mode-modal .moh button'); await J.closeOverlays(p);
  const look = (x) => x.$eval(R + ' .oot-rif-pill', (e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return [r.width, r.height, c.borderRadius, c.boxShadow === getComputedStyle(document.querySelector('.oot-home-links svg')).boxShadow]; });
  assert.deepEqual(await look(p), [46, 46, '10px', true]); assert.equal(await p.getAttribute(R, 'aria-label'), 'Riffley, AI assistant'); await both(p, 'home-r-390');
  await p.click(R); await p.waitForSelector('#oot-assist .as-find'); await p.click('#oot-assist .as-close'); await gone(p);
  await menu(p); assert.equal(await p.$eval('#home-action-sheet .oot-rif-pill', (e) => e.getBoundingClientRect().width), 114, 'the menu keeps the whole logo'); await shut(p);
  await p.reload(); await J.homeShows(p, BAND); await p.waitForSelector(R); assert.equal((await look(p))[0], 46, 'kept after the app is opened again');
  jo = await phone('jo'); const q = jo.page; await J.join(jo, await J.inviteLink(p), 'Jo', 'jo@harbor.example.test', BAND); await home(q); await q.waitForSelector(R); await q.waitForSelector('.oot-home-links svg'); assert.equal((await look(q))[0], 131, 'Pat’s choice is Pat’s own'); await q.waitForTimeout(1800);
  assert.deepEqual((await panel(q)).bad, []); await shot(q, 'home-musician-new-dark'); await menu(q); await both(q, 'menu-musician'); await shut(q);
  await J.openTab(p, 'band', '#band-roster-menu-btn'); await openInvite(p); await p.click('#oot-invite .inv-role[data-v="guest"]'); await p.click('#oot-invite .inv-create'); await p.waitForSelector('#oot-invite .inv-link'); const link = await p.inputValue('#oot-invite .inv-link'); await p.click('#oot-invite .inv-close');
  rosa = await phone('rosa'); const r = rosa.page; await J.join(rosa, link, 'Rosa', 'rosa@harbor.example.test', BAND); await home(r); await r.waitForSelector(R); await r.waitForTimeout(1500); assert.deepEqual((await panel(r)).bad, []); await menu(r); await shot(r, 'menu-sub-dark'); await r.click('#home-action-sheet .hm-assist'); await r.waitForSelector('#oot-assist'); await r.click('#oot-assist .as-close'); await gone(r); await rosa.ctx.close();
  await home(p); await menu(p); await (await homeMenuItem(p, 'Display mode')).click(); await p.click('.dm-riffley [data-look="whole"]'); await p.click('#display-mode-modal .moh button'); await J.closeOverlays(p); assert.equal((await look(p))[0], 131);
  assert.deepEqual(pageErrors, []);
});

test('HR3 it fits every size, both ways, dark and light; a near miss opens nothing', { timeout: 420000 }, async () => {
  const p = pat.page; await home(p);
  for (const lk of ['whole', 'r']) {
    await p.evaluate((l) => { _ootRiffleyLook(l); _ootRenderHomeRiffley(); }, lk);   // (shortcut: the choice itself is HR2's)
    for (const [w, h] of [[390, 844], [375, 667], [360, 740], [320, 640]]) {
      await size(p, w, h); const m = await panel(p), f = m.found.riffley; assert.deepEqual(m.bad, [], `${lk} ${w}x${h}: ` + JSON.stringify(m.found));
      assert.deepEqual([f.w, f.h], lk === 'r' || w < 340 ? [46, 46] : w <= 360 ? [114, 40] : [131, 46], `${lk} ${w}`); assert.ok(m.found.link0.l - f.r >= 16, `${lk} ${w}: clear of Facebook by ${m.found.link0.l - f.r}`); assert.ok(Math.abs((f.t + f.b) / 2 - (m.found.link0.t + m.found.link0.b) / 2) < 1, 'level');
      await both(p, `home-${lk}-${w}`);
      for (const [x, y] of [[f.l - 5, (f.t + f.b) / 2], [f.r + 5, (f.t + f.b) / 2], [(f.l + f.r) / 2, f.t - 5], [(f.l + f.r) / 2, f.b + 5]]) { await p.mouse.click(x, y); await p.waitForTimeout(150); assert.equal(await p.locator('#oot-assist, #oot-media, #home-menu-popup').count(), 0, `${lk} ${w}: a near miss at ${Math.round(x)},${Math.round(y)}`); }
    }
  }
  await p.evaluate(() => { _ootRiffleyLook('whole'); _ootRenderHomeRiffley(); }); await size(p, 390, 844);
  const t = await signIn('tablet', true, { viewport: { width: 1280, height: 800 } }); await home(t); await t.waitForSelector('.oot-home-links svg'); await t.waitForTimeout(1500);
  for (const x of ['#oot-newhere .nh-x', '#oot-setup .su-x']) if (await t.locator(x).count()) await t.click(x);
  for (const lk of ['whole', 'r']) { await t.evaluate((l) => { _ootRiffleyLook(l); _ootRenderHomeRiffley(); }, lk);
    for (const [w, h] of [[1280, 800], [800, 1280]]) { await size(t, w, h); const m = await panel(t), f = m.found.riffley; assert.deepEqual(m.bad, [], `tablet ${lk} ${w}: ` + JSON.stringify(m.found)); assert.deepEqual([f.w, f.h], lk === 'r' ? [46, 46] : [131, 46]); assert.ok(Math.abs(f.t - m.found.link0.t) < 1 && Math.abs((f.l - m.row.l) - (m.row.r - m.found.link2.r)) < 1.5, 'level, and as far from its edge: ' + JSON.stringify(m)); await both(t, `home-${lk}-tablet-${w}x${h}`);
      if (lk === 'whole') { await menu(t); const o = await t.$eval('#home-action-sheet', (s) => { const g = s.getBoundingClientRect(); return [s.scrollWidth - s.clientWidth, g.top >= 0 && g.bottom <= innerHeight && g.left >= 0 && g.right <= innerWidth]; }); assert.deepEqual(o, [0, true]); await both(t, `menu-tablet-${w}x${h}`); await shut(t); } } }
  await t.context().close();
  assert.deepEqual(pageErrors, []);
});

test('HR4 another band’s gig today never touches Riffley or the links, and both still open', { timeout: 420000 }, async () => {
  const p = pat.page, sam = await phone('sam'); await J.startBand(sam, 'Sam', 'sam@second.example.test', 'Second Set');
  const day = new Date().getDate(); await J.addGig(sam.page, { months: 0, day, name: 'Late Show', venue: 'Night Owl Club', loadin: '10', settime: '11' });
  await J.join(pat, await J.inviteLink(sam.page), 'Pat', 'pat@harbor.example.test', 'Second Set'); await J.switchBand(p, BAND); await home(p); await p.waitForSelector('#oot-tonight-other .tn-other', { timeout: 20000 }); await p.waitForTimeout(1500);
  const clear = (m, at) => { assert.deepEqual(m.bad, [], at + ': ' + JSON.stringify(m.found)); const o = m.found.today, f = m.found.riffley; assert.ok(o, at + ': the line is there'); const gap = Math.max(o.l - f.r, f.t - o.b, o.t - f.b); assert.ok(gap >= 6, at + ' gap ' + gap); for (const k of ['link0', 'link2']) { const l = m.found[k]; assert.ok(l && (o.r <= l.l || l.b <= o.t), at + ': the line is clear of ' + k + ' ' + JSON.stringify(m.found)); } assert.ok(Math.abs((f.t + f.b) - (m.found.link0.t + m.found.link0.b)) < 2, at + ': level with the links'); };
  for (const [w, h] of [[390, 844], [375, 667], [360, 740]]) { await size(p, w, h); clear(await panel(p), String(w)); await shot(p, `home-also-today-${w}-dark`); }
  // Two gigs of theirs today: two lines.
  await J.addGig(sam.page, { months: 0, day, name: 'After Hours', venue: 'Night Owl Club', loadin: '11:15p', settime: '11:45p' });
  await size(p, 390, 844); await p.reload(); await J.homeShows(p, BAND); await p.waitForFunction(() => document.querySelectorAll('#oot-tonight-other .tn-other').length > 1, null, { timeout: 15000 }).catch(() => {});
  const n = await p.locator('#oot-tonight-other .tn-other').count(); console.log('# [HR4] lines: ' + n); await p.waitForTimeout(600);
  for (const [w, h] of [[390, 844], [375, 667]]) { await size(p, w, h); clear(await panel(p), `${n} lines ${w}`); await shot(p, `home-also-today-lines-${w}-dark`); }
  await size(p, 390, 844); await p.click(R); await p.waitForSelector('#oot-assist .as-find'); await p.click('#oot-assist .as-close'); await gone(p);
  const t = await signIn('tablet-two', true, { viewport: { width: 1280, height: 800 } }, BAND); await home(t); await t.waitForSelector('#oot-tonight-other .tn-other', { timeout: 20000 }); await t.waitForTimeout(1500);
  for (const [w, h] of [[1280, 800], [800, 1280]]) for (const lk of ['whole', 'r']) { await size(t, w, h); await t.evaluate((l) => { _ootRiffleyLook(l); _ootRenderHomeRiffley(); }, lk); await t.waitForTimeout(300); clear(await panel(t), `tablet ${lk} ${w}`); await shot(t, `home-also-today-tablet-${lk}-${w}-dark`); }
  await t.context().close(); await sam.ctx.close(); assert.deepEqual(pageErrors, []);
});

test('HR5 Riffley off: nothing of him and no gap; his files late: nothing moves', { timeout: 300000 }, async () => {
  const o = await signIn('off', false); await home(o); await o.waitForSelector('.oot-home-links svg'); await o.waitForTimeout(1500); assert.equal(await o.locator('#oot-home-riffley').count(), 0); await shot(o, 'home-riffley-off-dark');
  await menu(o); assert.equal(await o.locator('#home-action-sheet .hm-assist').count(), 0); assert.doesNotMatch(await o.innerText('#home-action-sheet'), /Riffley/);
  const gap = await o.evaluate(() => document.querySelector('#home-action-sheet .hm-banner').getBoundingClientRect().top - document.querySelector('#home-action-sheet .hm-glrow img').getBoundingClientRect().bottom); assert.ok(gap >= 8 && gap <= 24, 'the banner follows the logo: ' + gap); await both(o, 'menu-riffley-off');
  await (await homeMenuItem(o, 'Display mode')).click(); await o.waitForSelector('#display-mode-modal.on'); assert.equal(await o.locator('.dm-riffley').count(), 0); await o.context().close();
  // Late: the button is there with Home; only what it opens is waited for.
  const s = await phone('late'), l = s.page; await l.route('**/js/oot-assist-ui.js*', async (r) => { await new Promise((k) => setTimeout(k, 6000)); await r.continue().catch(() => {}); });
  await signIn('late', true, {}, BAND, s); await l.waitForSelector(R, { state: 'attached' }); await l.waitForSelector('#oot-newhere .nh-x'); await l.click('#oot-newhere .nh-x'); await l.waitForTimeout(600); const a = await l.evaluate(() => JSON.stringify([...document.querySelectorAll('#home-social-row, #oot-home-photo, .oot-home-links, #oot-home-riffley')].map((e) => { const r = e.getBoundingClientRect(); return [e.id, r.left, r.width]; })));
  await l.waitForTimeout(7000); assert.equal(await l.evaluate(() => JSON.stringify([...document.querySelectorAll('#home-social-row, #oot-home-photo, .oot-home-links, #oot-home-riffley')].map((e) => { const r = e.getBoundingClientRect(); return [e.id, r.left, r.width]; }))), a); await l.click(R); await l.waitForSelector('#oot-assist .as-find'); await s.ctx.close();
  assert.deepEqual(pageErrors, []);
});

test('HR6 any band: long names whole, a black logo lit, other logos as they are, no logo no hole', { timeout: 300000 }, async () => {
  const p = pat.page; await size(p, 390, 844); await home(p);
  const kept = await p.evaluate(() => _ootBrand.logoSrc);
  const art = await p.evaluate(() => { const mk = (ink, bg) => { const c = document.createElement('canvas'); c.width = 300; c.height = 160; const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, 300, 160); } g.fillStyle = ink; g.font = '900 120px sans-serif'; g.textAlign = 'center'; g.fillText('RVR', 150, 122); return c.toDataURL('image/png'); }; return { black: mk('#000'), white: mk('#fff'), gold: mk('#f5c518'), boxed: mk('#000', '#fff') }; });
  const see = async (name, logo) => { await p.evaluate(([n, l]) => { window.__n = window.__n || window._ootBandName; window._ootBandName = () => n || window.__n(); _ootBrand.logoSrc = l; }, [name, logo]); await menu(p); await p.waitForTimeout(350);
    const r = await p.evaluate(() => { const b = document.querySelector('#home-action-sheet .hm-bandname'), s = b.firstChild, l = document.querySelector('#home-action-sheet .hm-bandlogo'), c = document.querySelector('#home-action-sheet .hm-banner').getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(s); const rs = [...g.getClientRects()]; return { text: s.textContent, px: getComputedStyle(b).fontSize, lines: Math.round(b.getBoundingClientRect().height / parseFloat(getComputedStyle(b).lineHeight)), cut: rs.some((x) => x.right > (l ? l.getBoundingClientRect().left : c.right - 8) || x.bottom > c.bottom || x.left < c.left), lit: !!l && l.classList.contains('hm-lit') }; }); return r; };
  const out = {};
  for (const [k, name, logo] of [['short', 'Ember', art.gold], ['long', 'The Midnight Harbor Ramblers', art.gold], ['longest', 'The Extraordinary Midnight Harbor Street Rhythm & Blues Revue Band', art.black], ['one-word', 'Supercalifragilisticexpialidociousness', art.white], ['long-no-logo', 'The Midnight Harbor Ramblers', ''], ['emoji', 'Harbor 🎸 Street <b>&', art.boxed]]) {
    const r = await see(name, logo); out[k] = r; console.log('# [HR6]', k, JSON.stringify(r)); assert.equal(r.text, name); assert.equal(r.cut, false, k); await both(p, 'name-' + k); await shut(p);
  }
  assert.deepEqual([out.short.px, out.short.lines, out.longest.px], ['25px', 1, '20px']); assert.ok(out.longest.lines >= 2);
  assert.deepEqual([out.short.lit, out.longest.lit, out['one-word'].lit, out.emoji.lit], [false, true, false, false]);
  await p.evaluate(() => document.body.classList.add('light')); assert.equal((await see('Ember', art.black)).lit, true, 'light too'); await shut(p); assert.equal((await see('Ember', art.white)).lit, false); await shut(p); await p.evaluate(() => document.body.classList.remove('light'));
  await see('Ember', 'data:image/png;base64,AAAA'); assert.equal(await p.locator('#home-action-sheet .hm-bandlogo').count(), 0, 'a logo that can’t be drawn leaves no hole'); await shut(p);
  await p.evaluate((l) => { window._ootBandName = window.__n; _ootBrand.logoSrc = l; }, kept); assert.deepEqual(pageErrors, []);
});

test('HR7 a phone holding an older file with the new ones: the menu and Home still work', { timeout: 300000 }, async () => {
  const older = (f) => { try { return execFileSync('git', ['show', OLD + ':' + f], { cwd: REPO_ROOT, maxBuffer: 1 << 26 }); } catch (e) { return null; } };
  if (!older('js/oot-app.js')) { console.log('# [HR7] SKIPPED: ' + OLD + ' is not in this clone'); return; }
  for (const f of ['js/oot-app.js', 'js/oot-assist.js', 'js/oot-assist-ui.js', 'js/oot-find.js', 'js/oot-newhere.js', 'css/oot-app.css']) {
    const s = await phone('old'); await s.page.route('**/' + f + '*', (r) => r.fulfill({ contentType: f.endsWith('.css') ? 'text/css' : 'application/javascript', body: older(f) }));
    const o = await signIn('old', true, {}, BAND, s); await home(o); await o.click('#home-menu-btn'); await o.waitForSelector('#home-action-sheet .hm-assist'); await o.waitForTimeout(300);
    assert.doesNotMatch(await o.innerText('#home-action-sheet'), /undefined/, f); await shot(o, 'older-' + f.replace(/\W/g, '-'));
    if (f !== 'js/oot-app.js') assert.equal(await o.$eval('#home-action-sheet .oot-rif-pill', (e) => e.getBoundingClientRect().width), 114, f);
    await o.click('#home-action-sheet .hm-assist'); await o.waitForSelector('#oot-assist .as-find'); await s.ctx.close();
  }
  assert.deepEqual(pageErrors, []);
});
