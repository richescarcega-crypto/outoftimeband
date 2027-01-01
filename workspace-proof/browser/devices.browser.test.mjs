// Browser stories DV1 to DV4: Use GigLine on another device (DEVICES-TOLD, the bandleader, Dec 31; js/oot-devices.js). Each
// trip follows only what the screen says, with nothing seeded in the band.
//   DV1 phone → tablet, email: Pat starts a band with a long name on a phone (the create-account screen says one login works on
//       both); Home ⋮ → Use GigLine on another device; the code on her screen, dark and light, is read from a screenshot; the
//       tablet opens it on Sign in; the same band; a chat message goes each way. Then the address she already uses, typed
//       into Create your account, leads to Sign in.
//   DV2 tablet → phone, Google: Jo starts on a tablet; the words say phone; the code reads upright and sideways; an iPhone
//       opens it on the Home Screen steps, signs in once from the icon; two bands, so step 4 names the band to tap. The wrong
//       Google address is told so before it becomes a second account. Android phone too: straight to Sign in.
//   DV3 a sub, with no signal: the same menu item, the code still drawn and readable, Copy; her tablet opens the band.
//   DV4 every size, both themes: the code is big enough, nothing is cut or scrolls sideways, buttons 44 px, Back closes it.
//       Every way an invitation is sent carries the line, and the invitation link itself is unchanged.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - no camera: a screenshot of the screen is read by jsQR (a test-only decoder); the tablet then opens exactly that address,
//     plus ?accounts=1 (and google=1), which stand in for the published build's settings;
//   - a phone and a tablet are separate browser contexts on one machine; the iPhone is Chromium with an iPhone's user agent;
//   - the iPhone's Home Screen app is a third, empty context with navigator.standalone set, opened on the app's start address:
//     it copies Apple's separate storage, it doesn't prove it. Only a real iPhone or iPad can;
//   - Google's account window is the stand-in from googlesignin.browser.test.mjs; accounts are in the Auth emulator;
//   - navigator.share is a stand-in that records what it is given; the clipboard is read back by the test;
//   - DV4 resizes the window; pictures set body.light. OOT_DV_SHOTS=<dir> saves pictures.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, openHomeMenu, openInvite, PW } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const jsQR = require('jsqr');
let testEnv, server, browser, reader;
const J = journeys(() => server);
const PHONE = { viewport: { width: 412, height: 892 }, screen: { width: 412, height: 892 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, appFonts: true };
const TABLET = { viewport: { width: 820, height: 1180 }, screen: { width: 820, height: 1180 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, appFonts: true };
const IPHONE = Object.assign({}, PHONE, { viewport: { width: 393, height: 852 }, screen: { width: 393, height: 852 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' });
const IPAD = Object.assign({}, TABLET, { userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' });
const SHOTS = process.env.OOT_DV_SHOTS || '';
const BAND = 'The Saturday Night Harbor Street Rhythm and Blues Revue';
const LINE = 'Use GigLine on your phone and tablet with one login.';
const ICON = () => { Object.defineProperty(navigator, 'standalone', { get: () => true }); };   // SHORTCUT: opened from the Home Screen icon
const SHARE = () => { window.__shared = []; navigator.share = (d) => { window.__shared.push(d); return Promise.resolve(); }; };   // SHORTCUT

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  reader = await browser.newPage();
  configureHarness({ browser, origin: server.origin, accountsBuild: true });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

const fresh = async () => { await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers(); };
const flat = (t) => t.replace(/\s+/g, ' ').trim();
const say = async (p, s) => flat(await p.locator(s).innerText());
const steps = async (p) => (await p.locator('#oot-devices .dv-steps li').allInnerTexts()).map(flat);
const theme = (p, l) => p.evaluate((x) => document.body.classList.toggle('light', x), l);
/** Reads the code from a picture of the screen around it, as the other device's camera would. */
async function scan(page) {
  const b = await page.locator('#oot-devices .dv-code').boundingBox(), v = page.viewportSize(), m = 24, x = Math.max(0, b.x - m), y = Math.max(0, b.y - m);
  const png = (await page.screenshot({ clip: { x, y, width: Math.min(v.width, b.x + b.width + m) - x, height: Math.min(v.height, b.y + b.height + m) - y } })).toString('base64');
  const px = await reader.evaluate(async (b) => {
    const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode();
    const k = Math.min(1, 900 / Math.max(i.width, i.height));   // a softer picture than the screen, and quick to read
    const c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); const x = c.getContext('2d'); x.drawImage(i, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data; let t = ''; for (let n = 0; n < d.length; n += 32768) t += String.fromCharCode.apply(null, d.subarray(n, n + 32768));
    return { w: c.width, h: c.height, d: btoa(t) };
  }, png);
  const r = jsQR(new Uint8ClampedArray(Buffer.from(px.d, 'base64')), px.w, px.h);
  return r && r.data;
}
async function both(page, name) {
  const out = [];
  for (const l of [false, true]) {
    await theme(page, l); await page.waitForTimeout(250);
    out.push(await scan(page));
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '-' + (l ? 'light' : 'dark') + '.png') }); }
  }
  await theme(page, false);
  return out;
}
async function pic(page, name) {
  if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true });
  await page.locator('#oot-splash').waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  for (const l of [false, true]) { await theme(page, l); await page.waitForTimeout(350); await page.screenshot({ path: path.join(SHOTS, name + '-' + (l ? 'light' : 'dark') + '.png') }); }
  await theme(page, false);
}
/** Home ⋮ → Use GigLine on another device. */
async function openDevices(page, shot) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await openHomeMenu(page);
  const item = page.locator('#home-menu-popup .hm-devices'); await item.scrollIntoViewIfNeeded();
  assert.equal(await page.locator('#home-menu-popup button', { hasText: 'another device' }).count(), 1, 'one way in');
  if (shot) await pic(page, shot);
  await item.click();
  await page.waitForSelector('#oot-devices .dv-code svg');
}
/** The scanned address, with the published build's settings (SHORTCUT). */
const opened = (link, google) => link + '&accounts=1' + (google ? '&google=1' : '');
async function google(page, { email, name }) {
  const [pop] = await Promise.all([page.waitForEvent('popup'), page.click('#oot-onboard .onb-google')]);
  await pop.waitForLoadState('domcontentloaded');
  await pop.fill('#email-input', email); await pop.fill('#display-name-input', name); await pop.click('#sign-in');
  await pop.waitForEvent('close', { timeout: 15000 }).catch(() => {});
}
async function send(page, words) {
  await J.openBandChat(page);
  await page.fill('#cin', words); await page.click('#send-btn');
  await page.locator('#chat-thread-screen', { hasText: words }).waitFor({ timeout: 15000 });
}
const reads = async (page, words) => { await J.openBandChat(page); await page.locator('#chat-thread-screen', { hasText: words }).waitFor({ timeout: 20000 }); };
const app = () => server.origin + '/?signin';

test('DV1 from a phone to a tablet, by email: scan, tap, sign in, the same band; an address already in use leads to Sign in', { timeout: 300000 }, async () => {
  await fresh();
  const pat = await J.phone('DV1-phone', [], SHARE, PHONE), p = pat.page;
  await p.goto(server.origin + '/?accounts=1'); await J.waitOnb(p, 'welcome');
  assert.equal(await p.locator('#oot-onboard .dv-line').count(), 0, 'the first screen stays as it was');
  await p.click('#oot-onboard .onb-go-create'); await J.waitOnb(p, 'create-account');
  assert.equal(await say(p, '#oot-onboard .dv-line'), LINE);
  await pic(p, 'signup-phone');
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await openDevices(p, 'menu-phone');
  assert.deepEqual(await steps(p), ['1 Point your tablet’s camera at this code.',
    '2 Tap the link that comes up. On an iPad, it first shows you how to put GigLine on the Home Screen. Then you sign in there, once.',
    '3 Sign in the same way. Enter pat@example.test and your password, then tap Sign in. Forgot it? Email me a reset link']);
  assert.doesNotMatch(await say(p, '#oot-devices'), /computer|laptop|desktop/i);
  const got = await both(p, 'devices-phone');
  assert.deepEqual(got, [app(), app()], 'the code reads in dark and light, and holds only the address and the mark');
  assert.equal(await p.inputValue('#oot-devices .dv-link'), app());
  await p.click('#oot-devices .dv-copy'); await p.locator('#oot-devices .dv-copy', { hasText: 'Copied' }).waitFor();
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), app());
  await p.click('#oot-devices .dv-share');
  assert.deepEqual(await p.evaluate(() => window.__shared), [{ title: 'GigLine', url: app() }]);
  await p.click('#oot-devices .dv-forgot'); await p.locator('#oot-devices .dv-sent').waitFor();
  assert.match(await say(p, '#oot-devices .dv-sent'), /^We emailed you a link to choose a new password\./);

  // The tablet: a first visit, on Sign in.
  const tab = await J.phone('DV1-tablet', [], null, TABLET), t = tab.page;
  await t.goto(opened(got[0])); await J.waitOnb(t, 'sign-in');
  assert.match(await say(t, '#oot-onboard .onb-sameway'), /Sign in the same way here\.$/);
  await pic(t, 'signin-tablet');
  await t.fill('#oot-onboard .onb-email', 'pat@example.test'); await t.fill('#oot-onboard .onb-password', PW); await t.click('#oot-onboard .onb-submit');
  await J.waitOnb(t, 'none'); await J.homeShows(t, BAND);
  assert.equal(new URL(t.url()).searchParams.has('signin'), false, 'the mark is gone once signed in');
  await pic(t, 'home-tablet');
  await p.click('#oot-devices .dv-close'); await J.closeOverlays(p);
  await send(p, 'Load-in is at 6 tonight'); await reads(t, 'Load-in is at 6 tonight');
  await send(t, 'Got it, from my tablet'); await reads(p, 'Got it, from my tablet');

  // A third device where she starts to create an account with the same address.
  const again = await J.phone('DV1-again', [], null, PHONE), a = again.page;
  await a.goto(opened(got[0])); await J.waitOnb(a, 'sign-in');
  await a.click('#oot-onboard .onb-switch'); await J.waitOnb(a, 'create-account');
  await J.createAccount(a, 'Pat Rivera', 'pat@example.test'); await J.waitOnb(a, 'sign-in');
  assert.equal(await a.inputValue('#oot-onboard .onb-email'), 'pat@example.test');
  assert.match(await say(a, '#oot-onboard .onb-error'), /^You already have an account with this email\. Sign in with your password/);
  await pic(a, 'have-account-phone');
  await a.fill('#oot-onboard .onb-password', PW); await a.click('#oot-onboard .onb-submit');
  await J.waitOnb(a, 'none'); await J.homeShows(a, BAND);
  for (const s of [pat, tab, again]) await s.ctx.close();
});

test('DV2 from a tablet to a phone, with Google: the Home Screen first on an iPhone, one sign-in, the band named', { timeout: 300000 }, async () => {
  await fresh();
  const jo = await J.phone('DV2-tablet', [], SHARE, TABLET), t = jo.page, JO = { email: 'jo.park@example.test', name: 'Jo Park' };
  await t.goto(server.origin + '/?accounts=1&google=1'); await J.waitOnb(t, 'welcome');
  await t.click('#oot-onboard .onb-go-create'); await J.waitOnb(t, 'create-account'); await pic(t, 'signup-tablet');
  await t.check('#oot-onboard .onb-terms'); await google(t, JO); await J.waitOnb(t, 'create-band');
  await t.fill('#oot-onboard .onb-band-name', 'Pier Three'); await t.click('#oot-onboard .onb-create-band'); await J.waitOnb(t, 'none'); await J.homeShows(t, 'Pier Three');
  await J.openTab(t, 'home', '#home-menu-btn'); await openHomeMenu(t); await t.click('#home-menu-popup .hm-new-band'); await J.waitOnb(t, 'create-band');
  await t.fill('#oot-onboard .onb-band-name', BAND); await t.click('#oot-onboard .onb-create-band'); await J.waitOnb(t, 'none'); await J.homeShows(t, BAND);
  await openDevices(t, 'menu-tablet');
  assert.deepEqual(await steps(t), ['1 Point your phone’s camera at this code.',
    '2 Tap the link that comes up. On an iPhone, it first shows you how to put GigLine on the Home Screen. Then you sign in there, once.',
    '3 Sign in the same way. Tap Continue with Google and choose jo.park@example.test.', '4 Tap ' + BAND + '. You’re in 2 bands, so it asks which one to open.']);
  assert.deepEqual(await both(t, 'devices-tablet'), [app(), app()]);
  await t.setViewportSize({ width: 1180, height: 820 }); await t.waitForTimeout(400);
  assert.deepEqual(await both(t, 'devices-tablet-side'), [app(), app()], 'sideways too');
  await t.setViewportSize(TABLET.viewport); await t.click('#oot-devices .dv-close'); await J.closeOverlays(t);

  // The iPhone's browser: the Home Screen comes first; the icon then opens on Sign in.
  const tabbed = await J.phone('DV2-iphone', [], null, IPHONE), s = tabbed.page;
  await s.goto(opened(app(), true)); await J.waitOnb(s, 'home-screen-first');
  assert.match(await say(s, '#oot-onboard'), /Put GigLine on your iPhone first.*Tap Share .*tap Add to Home Screen\..*Then open GigLine from your Home Screen\..*Sign in there, the same way as on your other device\./);
  await pic(s, 'homescreen-iphone');
  const icon = await J.phone('DV2-icon', [], ICON, IPHONE), i = icon.page;
  await i.goto(server.origin + '/?accounts=1&google=1'); await J.waitOnb(i, 'sign-in');
  await google(i, JO);
  await J.waitOnb(i, 'choose-band'); await pic(i, 'choose-iphone');
  await i.locator('#oot-onboard .onb-band', { hasText: BAND }).click(); await J.waitOnb(i, 'none'); await J.homeShows(i, BAND); await pic(i, 'home-iphone');
  await send(i, 'Setlist is up'); await reads(t, 'Setlist is up');

  // In the browser instead; and an Android phone goes straight to Sign in, where the wrong address is caught.
  await s.click('#oot-onboard .dv-here'); await J.waitOnb(s, 'sign-in');
  const droid = await J.phone('DV2-android', [], null, PHONE), d = droid.page;
  await d.goto(opened(app(), true)); await J.waitOnb(d, 'sign-in'); await pic(d, 'signin-phone');
  await google(d, { email: 'other.jo@example.test', name: 'Jo Park' }); await J.waitOnb(d, 'terms-new');
  assert.match(await say(d, '#oot-onboard .onb-newaddr'), /^other\.jo@example\.test is new here\. If you already use GigLine on another device, sign out below/);
  await pic(d, 'wrong-google-phone');
  for (const x of [jo, tabbed, icon, droid]) await x.ctx.close();
});

test('DV3 a sub with no signal: the code is still drawn and reads; an iPad gets its own Home Screen steps', { timeout: 300000 }, async () => {
  await fresh();
  const pat = await J.phone('DV3-pat', [], null, PHONE), p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const rosa = await J.phone('DV3-rosa', [], null, PHONE), r = rosa.page;
  await J.join(rosa, await J.inviteLink(p), 'Rosa Diaz', 'rosa@example.test', BAND);
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.locator('#ml [data-mid]', { hasText: 'Rosa Diaz' }).first().locator('.oot-pop-kebab').click(); await p.locator('.cal-ev-menu .mbr-role-item').click();
  await p.locator('#oot-roles .roles-row', { hasText: 'Rosa Diaz' }).locator('.roles-set[data-role="guest"]').click();
  await r.waitForFunction(() => document.body.getAttribute('data-band-role') === 'guest', null, { timeout: 20000 });
  await rosa.ctx.setOffline(true);
  await openDevices(r);
  assert.equal(await scan(r), app(), 'drawn and readable with no signal');
  assert.match((await steps(r))[2], /^3 Sign in the same way\. Enter rosa@example\.test/);
  await rosa.ctx.setOffline(false);
  const ipad = await J.phone('DV3-ipad', [], null, IPAD), t = ipad.page;
  await t.goto(opened(app())); await J.waitOnb(t, 'home-screen-first');
  assert.match(await say(t, '#oot-onboard'), /Put GigLine on your iPad first.*Tap Share at the top right\./);
  await pic(t, 'homescreen-ipad');
  const icon = await J.phone('DV3-icon', [], ICON, IPAD), i = icon.page;
  await i.goto(server.origin + '/?accounts=1'); await J.waitOnb(i, 'sign-in');
  await i.fill('#oot-onboard .onb-email', 'rosa@example.test'); await i.fill('#oot-onboard .onb-password', PW); await i.click('#oot-onboard .onb-submit');
  await J.waitOnb(i, 'none'); await J.homeShows(i, BAND);
  assert.equal(await i.evaluate(() => document.body.getAttribute('data-band-role')), 'guest', 'still a sub, in the same band');
  for (const x of [pat, rosa, ipad, icon]) await x.ctx.close();
});

test('DV4 every size and theme; the invitation carries the line and its link is unchanged', { timeout: 300000 }, async () => {
  await fresh();
  const pat = await J.phone('DV4-pat', [], SHARE, PHONE), p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat.rivera.long.address.for.the.band@example.test', BAND);
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await openInvite(p); await p.click('#oot-invite .inv-create'); await p.waitForSelector('#oot-invite .inv-link');
  const link = await p.inputValue('#oot-invite .inv-link');
  assert.deepEqual([...new URL(link).searchParams.keys()].filter((k) => k !== 'accounts').sort(), ['join'], 'the invitation link holds what it always did');
  assert.equal(decodeURIComponent((await p.getAttribute('#oot-invite .inv-text', 'href')).slice('sms:?&body='.length)), 'Pat Rivera invited you to join ' + BAND + '. ' + LINE + ' Tap to join: ' + link);
  await p.click('#oot-invite .inv-share');
  assert.deepEqual((await p.evaluate(() => window.__shared)).pop(), { title: 'Join ' + BAND, text: 'Pat Rivera invited you to join ' + BAND + '. ' + LINE, url: link });
  await p.click('#oot-invite .inv-copy'); await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), link, 'Copy link is the link alone');
  await pic(p, 'invite-phone'); await p.click('#oot-invite .inv-close');
  await openDevices(p);
  for (const [w, h, name, min] of [[412, 892, 'phone', 230], [360, 640, 'small-phone', 230], [844, 390, 'phone-side', 210], [820, 1180, 'tablet', 380], [1180, 820, 'tablet-side', 380], [1366, 1024, 'big-tablet-side', 380]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(350);
    await p.locator('#oot-devices .oot-sheet-card').evaluate((c) => { c.scrollTop = 0; });
    const m = await p.evaluate(() => {
      const c = document.querySelector('#oot-devices .oot-sheet-card'), q = document.querySelector('#oot-devices .dv-code').getBoundingClientRect();
      const small = [...c.querySelectorAll('button')].filter((b) => b.getClientRects().length && b.getBoundingClientRect().height < 40).map((b) => b.className);
      const cut = [...c.querySelectorAll('p,small,.onb-brand,.dv-h')].filter((e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).map((e) => e.className || e.textContent);
      return { code: Math.round(q.width), square: Math.abs(q.width - q.height) < 1, on: q.top >= 0 && q.bottom <= innerHeight, side: c.scrollWidth <= c.clientWidth, small, cut };
    });
    assert.ok(m.code >= min && m.square && m.on && m.side, name + ' ' + JSON.stringify(m)); assert.deepEqual([m.small, m.cut], [[], []], name);
    assert.deepEqual(await both(p, 'size-' + name), [app(), app()], name + ' reads in both themes');
  }
  await p.setViewportSize(PHONE.viewport);
  await p.goBack(); await p.waitForSelector('#oot-devices', { state: 'detached' });
  await pat.ctx.close();
});
