// YOUTUBE-LINK (request of Dec 31): the band's YouTube page, a third link beside Facebook and Instagram on Home.
// Kit starts a band on an Android phone, adds a band photo and pastes the channel's link; Rue joins on an iPhone and opens it.
// Shortcuts a customer can't take, named: `?accounts=1` and the emulator test build; phones are Chromium with a Galaxy's and
// an iPhone's settings, so whether Android hands the page to an installed YouTube app, and how many Backs that takes, only a
// real phone shows; Back is Playwright's history Back; the photo goes to the picker with setInputFiles; youtube.com, facebook.com
// and instagram.com are local stand-in pages (nothing leaves the machine); light mode is set by the test.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys, mediaPick, mediaFill } from './journeys.mjs';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const PHOTO = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'media', 'alpha-band-photo.jpg');
let testEnv, server, browser;
const J = journeys(() => server);
const SHOTS = process.env.OOT_LINK_SHOTS || '';
const YT = 'https://www.youtube.com/@copperlane';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });
const standIns = (ctx) => ctx.route(/^https:\/\/(www\.|m\.)?(facebook|instagram|youtube)\.com\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>page (stand-in)</title>' }));
const links = (page) => page.$$eval('#oot-home-photo .oot-home-links a', (as) => as.map((a) => [a.className, a.getAttribute('aria-label'), a.getAttribute('href')]));
async function openLinks(page, label) {
  await J.openTab(page, 'home', '#home-menu-btn'); await page.click('#home-menu-btn');
  await page.locator('button:visible', { hasText: label }).click(); await page.waitForSelector('#oot-links .links-yt');
}
const sayErr = (page, re) => page.waitForFunction((r) => new RegExp(r).test(document.querySelector('#oot-links .links-err').textContent), re, { timeout: 5000 });

test('YT1 the band\'s YouTube page: added by the leader, three buttons a thumb can hit, opened and back to Home, on every bandmate\'s phone', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const G = devices['Galaxy S9+'];
  const kit = await J.phone('YT1-kit', [], null, { ...G, viewport: { width: 412, height: 915 }, deviceScaleFactor: SHOTS ? 2 : 1, appFonts: !!SHOTS }), k = kit.page; await standIns(kit.ctx);
  await J.startBand(kit, 'Kit Lane', 'kit@copperlane.example.test', 'Copper Lane');
  await k.waitForSelector('#oot-newhere .nh-x', { timeout: 5000 }).then(() => k.click('#oot-newhere .nh-x'), () => {});
  await k.click('#oot-home-photo .oot-home-photo-add'); await mediaPick(k, PHOTO); await mediaFill(k); await k.click('#oot-media .med-save');
  await k.waitForSelector('#oot-home-photo img.oot-home-photo-img');

  // A single video isn't the band's page: it says so, and nothing is saved.
  await openLinks(k, 'Add social links');
  if (SHOTS) await k.screenshot({ path: path.join(SHOTS, 'phone-band-links-form-dark.png') });
  await k.fill('#oot-links .links-yt', 'https://youtu.be/abc123?si=xyz'); await k.click('#oot-links .links-save');
  await sayErr(k, 'isn.t a YouTube channel link'); assert.equal(await k.locator('#oot-links').count(), 1);
  // The channel's link as YouTube's Share gives it: kept without the tracking extra. YouTube alone is enough.
  await k.fill('#oot-links .links-yt', YT + '?si=AbCdEf'); await k.click('#oot-links .links-save');
  await waitForToast(k, (t) => t.text === 'Band links saved'); await k.waitForSelector('#oot-home-photo .oot-link-yt');
  assert.deepEqual(await links(k), [['oot-link-yt', 'Copper Lane on YouTube', YT]]);
  // Then Facebook and Instagram beside it, from the menu's Band links.
  await openLinks(k, 'Band links (Facebook, Instagram, YouTube)');
  assert.equal(await k.inputValue('#oot-links .links-yt'), YT, 'the saved link is there to change');
  await k.fill('#oot-links .links-fb', 'facebook.com/copperlane'); await k.fill('#oot-links .links-ig', '@copperlane'); await k.click('#oot-links .links-save');
  await k.waitForSelector('#oot-home-photo .oot-link-fb');
  assert.deepEqual((await links(k)).map((x) => x[0]), ['oot-link-fb', 'oot-link-ig', 'oot-link-yt']);

  // HK2's sizes hold with three: 48 px or more, 16 px apart, all on the photo, and the pad around them opens nothing.
  for (const w of [412, 360, 320]) {
    await k.setViewportSize({ width: w, height: 915 }); await k.waitForTimeout(500);
    const m = await k.evaluate(() => { const b = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; };
      return { a: Array.from(document.querySelectorAll('#oot-home-photo .oot-home-links a')).map(b), pad: b(document.querySelector('#oot-home-photo .oot-home-links')), slot: b(document.getElementById('oot-home-photo')) }; });
    assert.equal(m.a.length, 3);
    m.a.forEach((x, i) => { assert.ok(x.w >= 48 && x.h >= 48, w + ': ' + JSON.stringify(x)); if (i) assert.ok(x.l - m.a[i - 1].r >= 16, w + ': apart'); });
    assert.ok(m.pad.l >= m.slot.l && m.pad.r <= m.slot.r && m.pad.t >= m.slot.t && m.pad.b <= m.slot.b, w + ': on the photo');
    await k.mouse.click((m.a[1].r + m.a[2].l) / 2, (m.a[1].t + m.a[1].b) / 2); await k.waitForTimeout(400);
    assert.equal(await k.locator('#oot-media').count(), 0, w + ': a near miss doesn\'t open the photo editor'); assert.ok(await k.isVisible('#sc-home'));
  }
  await k.setViewportSize({ width: 412, height: 915 }); await k.waitForTimeout(400);
  // HOME-LINK-TILES: the three pictures fill their buttons (an older rule had held every mark at 16 px), with no circle behind them.
  const marks = await k.$$eval('#oot-home-photo .oot-home-links a', (as) => as.map((a) => { const r = a.querySelector('svg').getBoundingClientRect(), c = getComputedStyle(a); return [Math.round(r.width), Math.round(r.height), c.backgroundColor, c.backgroundImage]; }));
  assert.deepEqual(marks, [[46, 46, 'rgba(0, 0, 0, 0)', 'none'], [46, 46, 'rgba(0, 0, 0, 0)', 'none'], [60, 42, 'rgba(0, 0, 0, 0)', 'none']]);
  // Android: in place of the app, asked for once; one Back is Home again.
  const tabs = kit.ctx.pages().length;
  await Promise.all([k.waitForURL(YT), k.click('#oot-home-photo .oot-link-yt')]);
  assert.equal(kit.ctx.pages().length, tabs, 'no new tab');
  await k.goBack(); await k.waitForSelector('#oot-home-photo .oot-link-yt', { timeout: 20000 });
  assert.ok(await k.isVisible('#sc-home')); assert.match(await k.innerText('body'), /Copper Lane/);

  // Rue's iPhone: the same three; one new tab, once, however fast she taps, and Home is where she left it.
  const link = await J.inviteLink(k);
  const rue = await J.phone('YT1-rue', [], null, devices['iPhone 13']), r = rue.page; await standIns(rue.ctx);
  await J.join(rue, link, 'Rue Park', 'rue@copperlane.example.test', 'Copper Lane');
  await J.openTab(r, 'home', '#home-menu-btn');
  await r.waitForSelector('#oot-newhere .nh-x', { timeout: 5000 }).then(() => r.click('#oot-newhere .nh-x'), () => {});
  await r.waitForSelector('#oot-home-photo .oot-link-yt', { state: 'visible' });
  assert.deepEqual((await links(r)).map((x) => x[2]), ['https://facebook.com/copperlane', 'https://www.instagram.com/copperlane/', YT]);
  const opened = []; rue.ctx.on('page', (p) => opened.push(p));
  await r.click('#oot-home-photo .oot-link-yt'); await r.click('#oot-home-photo .oot-link-yt'); await r.waitForTimeout(1800);
  assert.equal(opened.length, 1); await opened[0].waitForLoadState('domcontentloaded').catch(() => {}); assert.equal(opened[0].url(), YT); await opened[0].close();
  assert.ok(await r.isVisible('#oot-home-photo .oot-home-links'));

  // Taken away again: it leaves Rue's Home by itself.
  await openLinks(k, 'Band links (Facebook, Instagram, YouTube)'); await k.fill('#oot-links .links-yt', ''); await k.click('#oot-links .links-save');
  await r.waitForSelector('#oot-home-photo .oot-link-yt', { state: 'detached', timeout: 15000 }).catch(async () => { await r.reload(); await J.homeShows(r, 'Copper Lane'); await r.waitForSelector('#oot-home-photo .oot-link-ig'); });
  assert.deepEqual((await links(r)).map((x) => x[0]), ['oot-link-fb', 'oot-link-ig']);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');
  await kit.ctx.close(); await rue.ctx.close();
});
